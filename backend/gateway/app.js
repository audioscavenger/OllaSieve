/*
 * src/gateway-server.js - OllaSieve Gateway Express app factory.
 *
 * The Gateway is the in-process control plane on :9091. It owns settings.db
 * (gateway settings, autostart, snapshots), generates a cryptographic gateway
 * token on first boot and persists it, enforces token + loopback-Origin auth on
 * every mutation, and exposes /api/health plus a snapshot store for undo.
 *
 * Dependency graph:
 *   index.js -> createGatewayApp() -> openEntity("settings", dbPath) -> db.js
 *   backend/db.js, backend/config.js, backend/logger.js, backend/request-log.js
 *
 * Conventions mirrored from class-server.js: an Express app factory, injected
 * logger + request-log middleware, only HTTP concerns here (no business logic).
 */

const express = require("express");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { openEntity, closeDatabase } = require("../common/db");

const {
  createAccount,
  getAccount,
  listAccounts,
  updateAccount,
  deleteAccount,
  resolveCredential,
} = require("./accounts");

const { createLogger } = require("../common/logger");
const { createRequestLogger } = require("../common/request-log");
const { getPools, insertPool, updatePoolRank, deletePool } = require("./pools");
const { buildOpenApiSpec } = require("./openapi");
const { apiReference } = require("@scalar/express-api-reference");
const supervisor = require("./supervisor");
const { collectUsage } = require("./usage");
const { collectStats } = require("./stats");
const { getEvents, getCursor, subscribe } = require("../common/log-buffer");
const { buildManifest } = require("./sounds");
const pull = require("./pull");

/** Setting key under which the generated gateway token lives. */
const TOKEN_KEY = "gateway.token";

/** Default primary table per entity used by snapshots when a request omits it. */
const ENTITY_PRIMARY_TABLE = {
  settings: "settings",
  accounts: "accounts",
  usage: "usage_events",
  catalog: "providers",
};

/** Allowed user tables per entity (meta excluded; snapshots live in settings.db). */
const ENTITY_TABLES = {
  settings: ["settings", "meta"],
  accounts: ["accounts", "meta"],
  usage: ["usage_events", "meta"],
  catalog: ["providers", "models", "meta"],
};

/**
 * Captures all rows from one table in an entity DB. Returns rows keyed by their
 * column names so the snapshot payload can be replayed verbatim on restore.
 *
 * @param {import("better-sqlite3").Database} db - Opened entity DB.
 * @param {string} entity - Entity name ("settings", "accounts", ...).
 * @param {string} table - Table name to capture. Must already be whitelisted.
 * @returns {Array<Record<string, any>>} Array of row objects.
 */
function captureTable(db, entity, table) {
  // Defensive: validate against the whitelist even though callers do too.
  if (!ENTITY_TABLES[entity] || !ENTITY_TABLES[entity].includes(table)) {
    throw new Error(`Disallowed table "${table}" for entity "${entity}"`);
  }

  return db.prepare(`SELECT * FROM ${quoteIdent(table)}`).all();
}

/**
 * Restores rows captured against a table by deleting its current rows and
 * re-inserting them. Insert list columns are derived from the first captured
 * row so old deleted rows' types don't matter.
 *
 * @param {import("better-sqlite3").Database} db - Opened entity DB.
 * @param {string} table - Table to restore.
 * @param {Array<Record<string, any>>} rows - Previously captured rows.
 * @returns {number} Number of rows restored.
 */
function restoreSnapshotRows(db, table, rows) {
  const rowsToRestore = rows || [];
  // An empty snapshot is a real state: the table was empty before the capture,
  // so restoring it must clear whatever the last action wrote.
  const del = db.prepare(`DELETE FROM ${quoteIdent(table)}`);

  if (rowsToRestore.length === 0) {
    db.transaction(() => del.run())();

    return 0;
  }

  const cols = Object.keys(rowsToRestore[0]);
  const colList = cols.map((c) => quoteIdent(c)).join(", ");
  const placeholders = cols.map(() => "?").join(", ");

  const insert = db.prepare(
    `INSERT INTO ${quoteIdent(table)} (${colList}) VALUES (${placeholders})`
  );

  const run = db.transaction((toInsert) => {
    del.run();

    for (const row of toInsert) {
      insert.run(...cols.map((c) => row[c]));
    }
  });

  run(rowsToRestore);

  return rowsToRestore.length;
}

/**
 * Double-quotes a SQL identifier, doubling internal quotes so the result is
 * safe to interpolate into an identifier position. Identifiers are not
 * parameterizable in SQLite; this is the standard SQL-identifier escape.
 *
 * @param {string} ident - Raw identifier.
 * @returns {string} Safe double-quoted identifier.
 */
function quoteIdent(ident) {
  return `"${String(ident).replace(/"/g, '""')}"`;
}

/**
 * Matches a URL origin against loopback hosts. Accepts localhost / 127.0.0.1 /
 * [::1] on any port, so any page bound to 127.0.0.1 may call mutations.
 *
 * @param {string?} origin - Origin header value, or null when absent.
 * @returns {boolean} True when the origin is loopback.
 */
function isLoopbackOrigin(origin) {
  if (!origin) return false;

  return /^(https?:)?\/\/(localhost|127\.0\.0\.1|\[::1\])(?::[\d]+)?$/i.test(
    origin
  );
}

/**
 * Constant-time comparison of two strings, returning false on type mismatch
 * or length difference so an attacker cannot leak token length via timing.
 *
 * @param {string} a - Expected token.
 * @param {string} b - Provided token from the client.
 * @returns {boolean} Equal, or both empty/missing when either side is falsy.
 */
function safeTokenEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;

  if (a.length !== b.length) return false;

  try {
    return crypto.timingSafeEqual(
      Buffer.from(a, "utf8"),
      Buffer.from(b, "utf8")
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the settings.db path by placing settings.db alongside the configured
 * storage dbPath. Keeps the single-process model: one file per entity, so
 * settings.db sits at <dataDir>/settings.db.
 *
 * @param {object} config - Full config (requires storage.dbPath).
 * @returns {string} Absolute settings.db path.
 */
function settingsDbPath(config) {
  const base = config && config.storage && config.storage.dbPath;

  if (!base)
    throw new Error("config.storage.dbPath is required for the gateway");

  return path.join(path.dirname(base), "settings.db");
}

/**
 * Resolves one entity's db path from config (same derivation as settings.db).
 *
 * @param {object} config - Full config (requires storage.dbPath).
 * @param {string} entity - Entity name.
 * @returns {string} Absolute entity db path.
 */
function entityDbPath(config, entity) {
  const base = config && config.storage && config.storage.dbPath;

  if (!base)
    throw new Error("config.storage.dbPath is required for the gateway");

  return path.join(path.dirname(base), `${entity}.db`);
}

/**
 * Generates a cryptographically random 256-bit gateway token as a hex string.
 *
 * @returns {string} Newly generated token.
 */
function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Ensures the gateway token exists in settings.db; generates + persists it on
 * first boot. Idempotent thereafter (rotated only on explicit change).
 *
 * @param {import("better-sqlite3").Database} settingsDb - Opened settings DB.
 * @returns {string} The persisted gateway token.
 */
function ensureGatewayToken(settingsDb) {
  const row = settingsDb
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(TOKEN_KEY);

  if (row && String(row.value)) return row.value;
  const token = generateToken();
  settingsDb
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
    )
    .run(TOKEN_KEY, token);

  return token;
}

/**
 * Express middleware that rejects mutations whose gateway token does not match.
 * Accepts `x-gateway-token` or `authorization: Bearer <token>`.
 *
 * @param {string} expectedToken - Token held in app.locals.
 * @returns {Function} Express middleware.
 */
function requireToken(expectedToken) {
  return function requireTokenMiddleware(req, res, next) {
    const provided =
      req.headers["x-gateway-token"] ||
      (req.headers.authorization || "").replace(/^Bearer\s+/i, "");

    if (!expectedToken || !safeTokenEqual(provided, expectedToken)) {
      return res.status(401).json({
        error: "Unauthorized",
        detail: "Invalid or missing gateway token",
      });
    }

    next();
  };
}

/**
 * Express middleware that rejects mutations whose Origin is not loopback.
 *
 * @param {Function} [next] - Unused (kept signature alongside requireToken).
 * @returns {Function} Express middleware.
 */
function requireLoopbackOrigin() {
  return function requireOriginMiddleware(req, res, next) {
    if (!isLoopbackOrigin(req.headers["origin"])) {
      return res
        .status(403)
        .json({ error: "Forbidden", detail: "Origin must be loopback" });
    }

    next();
  };
}

/**
 * Creates the Gateway Express application.
 *
 * On creation the app opens settings.db, generates the gateway token if absent
 * and stores it, and binds loopback routes. Mutations under /api/snapshots
 * require token + loopback Origin before the handler runs.
 *
 * @param {object} config - Full config (surfPort, classPort, gatewayPort, storage).
 * @param {object} [options] - Optional flags; { debug, sink, logPath, maxBytes } enables deep debug tracing.
 * @returns {express.Application & { close: Function }} Configured gateway app; also closes settings.db on close().
 */
function createGatewayApp(config, options = {}) {
  const app = express();
  const opts = options || {};
  const debug = Boolean(opts.debug);

  const _log = createLogger("Gateway", {
    debug,
    sink: opts.sink,
    logPath: opts.logPath,
    maxBytes: opts.maxBytes,
  });

  app.use(createRequestLogger("Gateway", { debug }));
  app.use(express.json({ limit: "50mb" }));

  const settingsPath = settingsDbPath(config);
  const settingsDb = openEntity("settings", settingsPath);

  const usageDb = openEntity(
    "usage",
    path.join(path.dirname(settingsPath), "usage.db")
  );

  const accountsDb = openEntity("accounts", entityDbPath(config, "accounts"));
  const token = ensureGatewayToken(settingsDb);
  app.locals.gatewayToken = token;
  app.locals.settingsDb = settingsDb;
  app.locals.usageDb = usageDb;
  app.locals.accountsDb = accountsDb;
  supervisor.setSettingsDb(settingsDb);

  /**
   * Guards every mutation surface with token + loopback Origin. Reads stay open
   * on loopback, so the page can poll without a token in the URL.
   */
  const requireMutationAuth = (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD") return next();

    return requireToken(token)(req, res, () =>
      requireLoopbackOrigin()(req, res, next)
    );
  };

  for (const surface of [
    "/api/snapshots",
    "/api/pools",
    "/api/components",
    "/api/settings",
    "/api/accounts",
    "/api/pull",
  ]) {
    app.use(surface, requireMutationAuth);
  }

  /**
   * @openapi
   * /api/health:
   *   get:
   *     operationId: getGatewayHealth
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      service: "Gateway",
      port: config.server.gatewayPort,
      hasToken: Boolean(token),
    });
  });

  /**
   * @openapi
   * /api/token:
   *   get:
   *     operationId: getGatewayToken
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/token", (req, res) => {
    res.json({ token });
  });

  /**
   * @openapi
   * /api/status:
   *   get:
   *     operationId: getGatewayStatus
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/status", (req, res) => {
    res.json({ components: supervisor.getStatus(config) });
  });

  /**
   * @openapi
   * /api/components/{id}/start:
   *   post:
   *     operationId: postGatewayComponentStart
   *     responses:
   *       '200':
   *         description: OK
   */
  app.post("/api/components/:id/start", async (req, res) => {
    const result = await supervisor.startComponent(config, req.params.id);
    res.json({ component: result });
  });

  /**
   * @openapi
   * /api/components/{id}/stop:
   *   post:
   *     operationId: postGatewayComponentStop
   *     responses:
   *       '200':
   *         description: OK
   */
  app.post("/api/components/:id/stop", async (req, res) => {
    const result = await supervisor.stopComponent(config, req.params.id);
    res.json({ component: result });
  });

  /**
   * @openapi
   * /api/settings:
   *   get:
   *     operationId: getGatewaySettings
   *     responses:
   *       '200':
   *         description: OK
   *   put:
   *     operationId: putGatewaySettings
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/settings", (req, res) => {
    res.json({
      autoMode: supervisor.getAutoMode(),
      logWidth: supervisor.getLogWidth(),
    });
  });

  app.put("/api/settings", (req, res) => {
    const body = req.body || {};

    if (body.autoMode !== undefined)
      supervisor.setAutoMode(Boolean(body.autoMode));

    if (body.logWidth !== undefined) supervisor.setLogWidth(body.logWidth);
    res.json({
      autoMode: supervisor.getAutoMode(),
      logWidth: supervisor.getLogWidth(),
    });
  });

  /**
   * @openapi
   * /api/usage:
   *   get:
   *     operationId: getGatewayUsage
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/usage", (req, res) => {
    const window = req.query.window || "day";
    const accounts = collectUsage(settingsDb, usageDb, accountsDb, window);
    res.json({ accounts });
  });

  /**
   * @openapi
   * /api/usage/{account}/models:
   *   get:
   *     operationId: getGatewayUsageModels
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/usage/:account/models", (req, res) => {
    const window = req.query.window || "day";
    const accounts = collectUsage(settingsDb, usageDb, accountsDb, window);

    const found = accounts.find(
      (a) => a.account === decodeURIComponent(req.params.account)
    );

    res.json({ models: found ? found.models : [] });
  });

  /**
   * @openapi
   * /api/stats/{component}:
   *   get:
   *     operationId: getGatewayStats
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/stats/:component", (req, res) => {
    const window = req.query.window || "day";
    const component = String(req.params.component || "").toLowerCase();

    if (component !== "surf" && component !== "class") {
      return res.status(404).json({ error: "Unknown component" });
    }

    res.json(collectStats(component, usageDb, window));
  });

  /**
   * @openapi
   * /api/logs:
   *   get:
   *     operationId: getGatewayLogs
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/logs", (req, res) => {
    const since = Number(req.query.since) || 0;
    const limit = Number(req.query.limit) || 200;
    res.json({ events: getEvents(since, limit), cursor: getCursor() });
  });

  /**
   * @openapi
   * /api/logs/stream:
   *   get:
   *     operationId: getGatewayLogStream
   *     responses:
   *       '200':
   *         description: Server-Sent Events stream of log events
   */
  app.get("/api/logs/stream", (req, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.flushHeaders?.();

    // Replay what the client missed, then follow live events.
    const since = Number(req.query.since) || 0;

    for (const event of getEvents(since, 200)) {
      res.write(`event: log\ndata: ${JSON.stringify(event)}\n\n`);
    }

    const unsubscribe = subscribe((event) => {
      res.write(`event: log\ndata: ${JSON.stringify(event)}\n\n`);
    });

    const keepAlive = setInterval(() => res.write(": keep-alive\n\n"), 15000);

    const close = () => {
      clearInterval(keepAlive);
      unsubscribe();

      try {
        res.end();
      } catch (_) {
        /* best effort */
      }
    };

    req.on("close", close);
    req.on("aborted", close);
    app.locals.logStreamClosers = app.locals.logStreamClosers || [];
    app.locals.logStreamClosers.push(close);
  });

  /**
   * @openapi
   * /api/openapi.json:
   *   get:
   *     operationId: getGatewayOpenApi
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/openapi.json", (req, res) => {
    res.json(buildOpenApiSpec());
  });

  /**
   * @openapi
   * /api/docs:
   *   get:
   *     operationId: getGatewayDocs
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/docs", apiReference({ url: "/api/openapi.json" }));

  /**
   * @openapi
   * /api/snapshots:
   *   get:
   *     operationId: getGatewaySnapshots
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/snapshots", (req, res) => {
    const rows = settingsDb
      .prepare("SELECT id, action, created_at FROM snapshots ORDER BY id DESC")
      .all();

    res.json({ snapshots: rows });
  });

  /**
   * @openapi
   * /api/snapshots:
   *   post:
   *     operationId: postGatewaySnapshot
   *     responses:
   *       '201':
   *         description: Created
   */
  app.post("/api/snapshots", (req, res) => {
    const body = req.body || {};
    const entity = body.entity;
    const table = body.table || ENTITY_PRIMARY_TABLE[entity];

    if (!entity || !ENTITY_TABLES[entity]) {
      return res.status(400).json({ error: "Unknown entity", detail: entity });
    }

    if (!table || !ENTITY_TABLES[entity].includes(table)) {
      return res.status(400).json({ error: "Unknown table", detail: table });
    }

    const entityDb = openEntity(entity, entityDbPath(config, entity));
    let info;
    let rows;

    try {
      rows = captureTable(entityDb, entity, table);

      const payload = JSON.stringify({
        entity,
        table,
        rows,
        capturedAt: new Date().toISOString(),
      });

      info = settingsDb
        .prepare("INSERT INTO snapshots (action, payload) VALUES (?, ?)")
        .run(body.action || "capture", payload);
    } finally {
      closeDatabase(entityDb);
    }

    res.status(201).json({
      id: info.lastInsertRowid,
      action: body.action || "capture",
      entity,
      table,
      rowCount: rows.length,
    });
  });

  /**
   * @openapi
   * /api/snapshots/{id}/restore:
   *   post:
   *     operationId: postGatewaySnapshotRestore
   *     responses:
   *       '200':
   *         description: OK
   */
  app.post("/api/snapshots/:id/restore", (req, res) => {
    const id = Number(req.params.id);

    const row = settingsDb
      .prepare("SELECT * FROM snapshots WHERE id = ?")
      .get(id);

    if (!row) {
      return res.status(404).json({ error: "Snapshot not found" });
    }

    let data;

    try {
      data = JSON.parse(row.payload);
    } catch {
      return res
        .status(500)
        .json({ error: "Corrupt snapshot", detail: row.payload });
    }

    const entityDb = openEntity(data.entity, entityDbPath(config, data.entity));
    let restoredCount;

    try {
      restoredCount = restoreSnapshotRows(entityDb, data.table, data.rows);
    } finally {
      closeDatabase(entityDb);
    }

    res.json({
      restored: true,
      id,
      entity: data.entity,
      table: data.table,
      rowCount: restoredCount,
    });
  });

  /**
   * @openapi
   * /api/snapshots/{id}:
   *   delete:
   *     operationId: deleteGatewaySnapshot
   *     responses:
   *       '200':
   *         description: OK
   */
  app.delete("/api/snapshots/:id", (req, res) => {
    const id = Number(req.params.id);

    const info = settingsDb
      .prepare("DELETE FROM snapshots WHERE id = ?")
      .run(id);

    if (info.changes === 0) {
      return res.status(404).json({ error: "Snapshot not found" });
    }

    res.json({ deleted: true, id });
  });

  /**
   * @openapi
   * /api/accounts:
   *   get:
   *     operationId: getGatewayAccounts
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/accounts", (req, res) => {
    res.json({ accounts: listAccounts(accountsDb) });
  });

  /**
   * @openapi
   * /api/accounts:
   *   post:
   *     operationId: postGatewayAccount
   *     responses:
   *       '201':
   *         description: Created
   */
  app.post("/api/accounts", (req, res) => {
    try {
      res.status(201).json(createAccount(accountsDb, req.body || {}));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  /**
   * @openapi
   * /api/accounts/{id}:
   *   get:
   *     operationId: getGatewayAccount
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/accounts/:id", (req, res) => {
    const account = getAccount(accountsDb, req.params.id);

    if (!account) {
      return res.status(404).json({ error: "Account not found" });
    }

    res.json(account);
  });

  /**
   * @openapi
   * /api/accounts/{id}:
   *   put:
   *     operationId: putGatewayAccount
   *     responses:
   *       '200':
   *         description: OK
   */
  app.put("/api/accounts/:id", (req, res) => {
    try {
      const account = updateAccount(accountsDb, req.params.id, req.body || {});

      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }

      res.json(account);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  /**
   * @openapi
   * /api/accounts/{id}:
   *   delete:
   *     operationId: deleteGatewayAccount
   *     responses:
   *       '200':
   *         description: OK
   */
  app.delete("/api/accounts/:id", (req, res) => {
    if (!deleteAccount(accountsDb, req.params.id)) {
      return res.status(404).json({ error: "Account not found" });
    }

    res.json({ deleted: true, id: req.params.id });
  });

  /**
   * @openapi
   * /api/providers:
   *   get:
   *     operationId: getGatewayProviders
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/providers", (req, res) => {
    const providers = accountsDb
      .prepare("SELECT * FROM providers ORDER BY id")
      .all();
    res.json({ providers });
  });

  /**
   * @openapi
   * /api/providers/{id}:
   *   get:
   *     operationId: getGatewayProvider
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/providers/:id", (req, res) => {
    const provider = accountsDb
      .prepare("SELECT * FROM providers WHERE id = ?")
      .get(req.params.id);
    if (!provider) {
      return res.status(404).json({ error: "Provider not found" });
    }
    res.json(provider);
  });

  /**
   * @openapi
   * /api/accounts/{providerId}/resolveCredential:
   *   post:
   *     operationId: postGatewayResolveCredential
   *     responses:
   *       '200':
   *         description: OK
   */
  app.post("/api/accounts/:providerId/resolveCredential", (req, res) => {
    res.json({
      credential: resolveCredential(accountsDb, req.params.providerId),
    });
  });

  /** Pull source path: config override, else OpenCode's provider config, else the repo export. */
  const opencodeDbPath =
    (config.opencode && config.opencode.dbPath) ||
    path.join(os.homedir(), ".local", "share", "opencode", "opencode.db");

  const opencodeConfigPath =
    (config.opencode && config.opencode.configPath) ||
    path.join(os.homedir(), ".config", "opencode", "opencode.jsonc");

  const pullSourcePath =
    (config.pull && config.pull.sourcePath) ||
    (fs.existsSync(opencodeDbPath)
      ? opencodeDbPath
      : fs.existsSync(opencodeConfigPath)
        ? opencodeConfigPath
        : path.join(__dirname, "..", "..", "openchamber-providers.json"));

  /**
   * @openapi
   * /api/pull/preview:
   *   get:
   *     operationId: getGatewayPullPreview
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/pull/preview", (req, res) => {
    const source = pull.readSource(pullSourcePath);
    res.json(pull.preview(accountsDb, source));
  });

  /**
   * @openapi
   * /api/pull:
   *   post:
   *     operationId: postGatewayPull
   *     responses:
   *       '200':
   *         description: OK
   */
  app.post("/api/pull", (req, res) => {
    const source = pull.readSource(pullSourcePath);
    const plan = pull.preview(accountsDb, source);

    // Upsert provider definitions so accounts can reference them.
    const upsertProvider = accountsDb.prepare(
      `INSERT INTO providers (id, name, base_url, type, models, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now'))
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         base_url = excluded.base_url,
         type = excluded.type,
         models = excluded.models,
         enabled = excluded.enabled,
         updated_at = strftime('%Y-%m-%d %H:%M:%f', 'now')`
    );
    for (const p of source.providers || []) {
      upsertProvider.run(
        p.id,
        p.name || p.id,
        p.base_url || null,
        p.type || "llm",
        p.models ? JSON.stringify(p.models) : null,
        p.enabled === false ? 0 : 1
      );
    }

    // Capture the pre-pull rows so Undo can restore them.
    const captured = captureTable(accountsDb, "accounts", "accounts");

    const payload = JSON.stringify({
      entity: "accounts",
      table: "accounts",
      rows: captured,
      capturedAt: new Date().toISOString(),
    });

    const info = settingsDb
      .prepare("INSERT INTO snapshots (action, payload) VALUES (?, ?)")
      .run("pull", payload);

    const applied = pull.apply(accountsDb, plan);
    res.json({
      applied,
      counts: plan.counts,
      snapshotId: Number(info.lastInsertRowid),
    });
  });

  /**
   * @openapi
   * /api/pools:
   *   get:
   *     operationId: getGatewayPools
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/pools", (req, res) => {
    const pools = getPools(settingsDb);
    res.json({ pools });
  });

  /**
   * @openapi
   * /api/pools:
   *   post:
   *     operationId: postGatewayPool
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [name, model, provider, account]
   *             properties:
   *               name:
   *                 type: string
   *               model:
   *                 type: string
   *               provider:
   *                 type: string
   *               account:
   *                 type: string
   *               rank:
   *                 type: integer
   *     responses:
   *       '201':
   *         description: Created
   *       '400':
   *         description: Bad request
   */
  app.post("/api/pools", (req, res) => {
    const body = req.body || {};

    if (!body.name || !body.model || !body.provider || !body.account) {
      return res.status(400).json({
        error: "Missing required fields: name, model, provider, account",
      });
    }

    const rank = body.rank !== undefined ? body.rank : 0;

    const id = insertPool(
      settingsDb,
      body.name,
      body.model,
      body.provider,
      body.account,
      rank
    );

    res.status(201).json({
      id,
      name: body.name,
      model: body.model,
      provider: body.provider,
      account: body.account,
      rank,
    });
  });

  /**
   * @openapi
   * /api/pools/{id}:
   *   put:
   *     operationId: putGatewayPool
   *     responses:
   *       '200':
   *         description: OK
   */
  app.put("/api/pools/:id", (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};

    if (body.rank === undefined) {
      return res.status(400).json({ error: "Missing required field: rank" });
    }

    updatePoolRank(settingsDb, id, body.rank);
    res.json({
      id,
      rank: body.rank,
      updated: true,
    });
  });

  /**
   * @openapi
   * /api/pools/{id}:
   *   delete:
   *     operationId: deleteGatewayPool
   *     responses:
   *       '200':
   *         description: OK
   */
  app.delete("/api/pools/:id", (req, res) => {
    const id = Number(req.params.id);
    const changes = deletePool(settingsDb, id);

    if (changes === 0) {
      return res.status(404).json({ error: "Pool not found" });
    }

    res.json({ deleted: true, id });
  });

  /**
   * GET / - serve the built frontend (frontend/dist/) when present.
   * Falls back to index.html so client-side routes resolve to the app shell.
   * (Frontend must be built via `npm run build` in frontend/ first.)
   */
  app.get("/", (req, res) => {
    const distDir = path.join(__dirname, "..", "..", "frontend", "dist");
    const indexPath = path.join(distDir, "index.html");

    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath, (err) => {
        if (err) {
          res.status(500).json({ error: "Frontend build not found" });
        }
      });

      return;
    }

    res.status(503).json({ error: "Frontend build not found" });
  });

  // Sound files live on disk and are served by URL, never bundled or preloaded.
  // Registered before the frontend bundle so /assets/sounds wins.
  const soundsDir = path.join(__dirname, "..", "..", "assets", "sounds");
  app.use("/assets/sounds", express.static(soundsDir));

  /**
   * @openapi
   * /api/sounds:
   *   get:
   *     operationId: getGatewaySounds
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/api/sounds", (req, res) => {
    res.json(buildManifest(soundsDir));
  });

  // Serve static assets (JS/CSS/images) from frontend/dist/ with cache headers.
  // Must be registered before the SPA fallback so real files win.
  app.use(
    "/assets",
    express.static(
      path.join(__dirname, "..", "..", "frontend", "dist", "assets")
    )
  );

  /**
   * SPA fallback: any unmatched non-API route serves the frontend index.html.
   * (Registered last so API 404s and static assets behave correctly.)
   */
  app.get(/^(?!\/api\/).*/, (req, res) => {
    const distDir = path.join(__dirname, "..", "..", "frontend", "dist");
    const indexPath = path.join(distDir, "index.html");

    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath, (err) => {
        if (err) {
          res.status(500).json({ error: "Frontend build not found" });
        }
      });

      return;
    }

    res.status(503).json({ error: "Frontend build not found" });
  });

  /** Clean up the settings.db connection when the server shuts down. */
  app.close = () => {
    for (const close of app.locals.logStreamClosers || []) {
      try {
        close();
      } catch (_) {
        /* best effort */
      }
    }

    app.locals.logStreamClosers = [];

    try {
      closeDatabase(settingsDb);
    } catch (_) {
      /* best effort */
    }

    try {
      closeDatabase(usageDb);
    } catch (_) {
      /* best effort */
    }

    try {
      closeDatabase(accountsDb);
    } catch (_) {
      /* best effort */
    }
  };

  return app;
}

module.exports = {
  createGatewayApp,
  ensureGatewayToken,
  captureTable,
  restoreSnapshotRows,
  requireToken,
  requireLoopbackOrigin,
  isLoopbackOrigin,
  settingsDbPath,
  entityDbPath,
  generateToken,
  TOKEN_KEY,
};
