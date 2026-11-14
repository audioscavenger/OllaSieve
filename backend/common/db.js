/*
 * src/db.js - SQLite storage for OllaSieve.
 *
 * One database per entity, no foreign keys. Each entity gets its own file, a
 * schema version integer, and an opener that creates the file and runs its
 * migrations on open. Referential integrity is the application's job: rows
 * carry denormalised provider ids and labels so they read without a join.
 *
 * Rebuild entry (see docs/adr/0001-gateway-rebuild.md and
 * docs/project/gateway-page.md). The old single-file providers/caps/usage
 * schema is gone; the usage ledger is re-added against the pools + per-model
 * cap model as the proxy is rebuilt.
 *
 * Entities:
 *   settings.db  - gateway settings, autostart, snapshots
 *   accounts.db  - provider accounts and credential metadata (pointer only)
 *   usage.db     - usage events, provider state, daily summaries (replaceable)
 *   catalog.db   - pulled provider/model catalog + curated cap catalog
 */

const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

/**
 * Schema version each entity DB stamps into a `meta` table on creation. Bumped
 * only when a migration is added; the opener runs migrations up to this number.
 *
 * @constant {object<string, number>}
 */
const ENTITY_VERSIONS = {
  settings: 2,
  accounts: 2,
  usage: 2,
  catalog: 1,
};

/**
 * Columns added to an existing entity schema after its first release. The
 * opener adds any that a database is missing, so an old file migrates without
 * losing rows.
 *
 * @constant {object<string, Array<{table: string, column: string, definition: string}>>}
 */
const ENTITY_ADDED_COLUMNS = {
  usage: [
    { table: "usage_events", column: "turn_id", definition: "TEXT" },
    { table: "usage_events", column: "request_id", definition: "TEXT" },
    { table: "usage_events", column: "session_id", definition: "TEXT" },
    {
      table: "usage_events",
      column: "is_sub_agent",
      definition: "INTEGER DEFAULT 0",
    },
  ],
  accounts: [
    { table: "accounts", column: "integration_id", definition: "TEXT" },
  ],
};

/**
 * Per-entity CREATE TABLE statements, executed idempotently (IF NOT EXISTS).
 * No FOREIGN KEY constraints anywhere; rows carry their own denormalised ids.
 *
 * @constant {object<string, string>}
 */
const ENTITY_SCHEMAS = {
  settings: `
    CREATE TABLE IF NOT EXISTS meta (entity TEXT PRIMARY KEY, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS pools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      model TEXT NOT NULL,
      provider TEXT NOT NULL,
      account TEXT NOT NULL,
      rank INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
  `,
  accounts: `
    CREATE TABLE IF NOT EXISTS meta (entity TEXT PRIMARY KEY, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_url TEXT,
      type TEXT NOT NULL DEFAULT 'llm',
      models TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      integration_id TEXT,
      label TEXT NOT NULL,
      credential TEXT,
      status TEXT NOT NULL DEFAULT 'unknown',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
  `,
  usage: `
    CREATE TABLE IF NOT EXISTS meta (entity TEXT PRIMARY KEY, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS usage_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider_id TEXT NOT NULL,
      model TEXT,
      tokens_in INTEGER DEFAULT 0,
      tokens_out INTEGER DEFAULT 0,
      cost_usd REAL DEFAULT 0,
      status INTEGER,
      latency_ms INTEGER,
      turn_id TEXT,
      request_id TEXT,
      session_id TEXT,
      is_sub_agent INTEGER DEFAULT 0,
      ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS turn_events (
      id TEXT PRIMARY KEY,
      session_id TEXT,
      category TEXT,
      provider TEXT,
      model TEXT,
      requests INTEGER DEFAULT 0,
      tokens_in INTEGER DEFAULT 0,
      tokens_out INTEGER DEFAULT 0,
      cost_usd REAL DEFAULT 0,
      duration_ms INTEGER DEFAULT 0,
      switches INTEGER DEFAULT 0,
      outcome TEXT,
      ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS class_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT,
      confidence REAL,
      latency_ms INTEGER,
      session_id TEXT,
      ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
  `,
  catalog: `
    CREATE TABLE IF NOT EXISTS meta (entity TEXT PRIMARY KEY, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      label TEXT,
      verdict TEXT,
      digest TEXT,
      captured_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS models (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      canonical_id TEXT,
      name TEXT,
      pool TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
  `,
};

/**
 * Opens one entity database, creating it and running migrations on first use.
 *
 * @param {string} entity - One of settings, accounts, usage, catalog.
 * @param {string} dbPath - Absolute or relative path to the .db file.
 * @returns {Database} better-sqlite3 Database instance ready for use.
 */
function openEntity(entity, dbPath) {
  if (!ENTITY_SCHEMAS[entity]) {
    throw new Error(`Unknown entity "${entity}"`);
  }

  const dir = path.dirname(dbPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  db.exec(ENTITY_SCHEMAS[entity]);
  ensureAddedColumns(db, entity);

  const version = ENTITY_VERSIONS[entity];

  const meta = db
    .prepare("SELECT version FROM meta WHERE entity = ?")
    .get(entity);

  if (!meta) {
    db.prepare("INSERT INTO meta (entity, version) VALUES (?, ?)").run(
      entity,
      version
    );
  } else if (meta.version < version) {
    runMigrations(db, entity, meta.version, version);
    db.prepare("UPDATE meta SET version = ? WHERE entity = ?").run(
      version,
      entity
    );
  }

  return db;
}

/**
 * Adds any column an older database file is missing. Safe to run on every
 * open: existing columns are left untouched, so rows survive.
 *
 * @param {Database} db - Open entity database.
 * @param {string} entity - Entity name.
 * @returns {void}
 */
function ensureAddedColumns(db, entity) {
  const added = ENTITY_ADDED_COLUMNS[entity];

  if (!added) return;

  for (const { table, column, definition } of added) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all();

    if (columns.length === 0) continue;

    if (columns.some((c) => c.name === column)) continue;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/**
 * Rebuilds `pools` when an older file still carries the UNIQUE(name) constraint
 * that allowed only one entry per pool. Rows are copied across, so no entry is
 * lost; the four pools can then hold as many ranked entries as needed.
 *
 * @param {Database} db - Open settings database.
 * @returns {void}
 */
function dropPoolsNameUnique(db) {
  const indexes = db.prepare("PRAGMA index_list('pools')").all();

  const uniqueOnName = indexes.some((index) => {
    if (!index.unique) return false;
    const columns = db.prepare(`PRAGMA index_info('${index.name}')`).all();

    return columns.length === 1 && columns[0].name === "name";
  });

  if (!uniqueOnName) return;

  db.exec(`
    BEGIN;
    CREATE TABLE pools_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      model TEXT NOT NULL,
      provider TEXT NOT NULL,
      account TEXT NOT NULL,
      rank INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    INSERT INTO pools_new (id, name, model, provider, account, rank, created_at, updated_at)
      SELECT id, name, model, provider, account, rank, created_at, updated_at FROM pools;
    DROP TABLE pools;
    ALTER TABLE pools_new RENAME TO pools;
    COMMIT;
  `);
}

/**
 * Runs migrations between two schema versions for an entity. Column additions
 * are handled by ensureAddedColumns on every open; this seam stays for changes
 * that need data movement.
 *
 * @param {Database} db - Open entity database.
 * @param {string} entity - Entity name.
 * @param {number} _from - Current version.
 * @param {number} _to - Target version.
 * @returns {void}
 */
/**
 * Migrates the accounts entity to the v2 schema: splits provider definitions
 * into a providers table and stores credentials on accounts. Rebuilds the
 * accounts table when an older schema (auth_type / credential_ref) is present,
 * preserving rows.
 *
 * @param {import("better-sqlite3").Database} db - Accounts database.
 * @returns {void}
 */
function migrateAccountsSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_url TEXT,
      type TEXT NOT NULL DEFAULT 'llm',
      models TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
  `);

  const columns = db.prepare("PRAGMA table_info(accounts)").all();
  const hasOldColumns =
    columns.some((c) => c.name === "auth_type") ||
    columns.some((c) => c.name === "credential_ref");
  const hasCredential = columns.some((c) => c.name === "credential");

  if (columns.length > 0 && (hasOldColumns || !hasCredential)) {
    db.exec(`
      BEGIN;
      CREATE TABLE accounts_new (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL,
        integration_id TEXT,
        label TEXT NOT NULL,
        credential TEXT,
        status TEXT NOT NULL DEFAULT 'unknown',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
      );
      INSERT INTO accounts_new (id, provider_id, integration_id, label, credential, status, created_at, updated_at)
        SELECT id, provider_id, provider_id, NULL, status, created_at, updated_at FROM accounts;
      DROP TABLE accounts;
      ALTER TABLE accounts_new RENAME TO accounts;
      COMMIT;
    `);
  }

  // Seed a provider row for every distinct provider_id already in accounts.
  const providers = db
    .prepare("SELECT DISTINCT provider_id FROM accounts")
    .all();
  const insert = db.prepare(
    "INSERT OR IGNORE INTO providers (id, name, base_url, type, models, enabled) VALUES (?, ?, NULL, 'llm', NULL, 1)"
  );
  for (const p of providers) {
    insert.run(p.provider_id, p.provider_id);
  }
}

function runMigrations(db, entity, _from, _to) {
  ensureAddedColumns(db, entity);

  if (entity === "settings") dropPoolsNameUnique(db);
  if (entity === "accounts") migrateAccountsSchema(db);
}

/**
 * Safely closes a database connection if open.
 *
 * @param {Database} db - better-sqlite3 Database instance.
 */
function closeDatabase(db) {
  if (db && db.open) {
    db.close();
  }
}

module.exports = {
  openEntity,
  closeDatabase,
  ENTITY_SCHEMAS,
  ENTITY_VERSIONS,
  ENTITY_ADDED_COLUMNS,
};
