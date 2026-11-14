/*
 * backend/gateway/pull.js - Pull provider config from OpenChamber with a preview.
 *
 * Pull is read-only on the source side: it reads the OpenChamber/OpenCode
 * provider definitions and credentials, diffs them against the accounts table,
 * and returns what would be added, changed, conflicting or ignored. Applying it
 * writes in one transaction, so a failure leaves the previous state intact;
 * Undo restores the snapshot captured first.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

/**
 * Strips JSONC comments and trailing commas so opencode.jsonc can be parsed.
 * @param {string} text - Raw file contents.
 * @returns {string} Cleaned JSON text.
 */
function stripJsonc(text) {
  let out = "";
  let i = 0;
  const n = text.length;
  let inString = false;
  while (i < n) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\" && i + 1 < n) {
        out += text[i + 1];
        i += 2;
        continue;
      }
      if (c === '"') inString = false;
      i += 1;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
      i += 1;
      continue;
    }
    if (c === "/" && i + 1 < n && text[i + 1] === "/") {
      while (i < n && text[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && i + 1 < n && text[i + 1] === "*") {
      i += 2;
      while (i < n && !(text[i] === "*" && i + 1 < n && text[i + 1] === "/"))
        i += 1;
      i += 2;
      continue;
    }
    out += c;
    i += 1;
  }
  out = out.replace(/,\s*([}\]])/g, "$1");
  return out;
}

/**
 * Loads provider definitions from opencode.jsonc and the models-dev catalog.
 * Returns a map: providerId -> { id, name, base_url, type, models, enabled }.
 * @returns {Map<string, object>}
 */
function loadProviderDefs() {
  const defs = new Map();

  // 1. models-dev catalog (235+ providers)
  const dbPath = path.join(
    os.homedir(),
    ".local",
    "share",
    "opencode",
    "opencode.db"
  );
  if (fs.existsSync(dbPath)) {
    const tmp = path.join(os.tmpdir(), `ollasieve-defs-${Date.now()}.db`);
    try {
      fs.copyFileSync(dbPath, tmp);
      const Database = require("better-sqlite3");
      const db = new Database(tmp, { readonly: true });
      const row = db
        .prepare("SELECT value FROM kv WHERE key = 'models-dev:v2:catalog'")
        .get();
      db.close();
      try {
        fs.unlinkSync(tmp);
      } catch (e) {
        /* best effort */
      }
      if (row && row.value) {
        const parsed = JSON.parse(row.value);
        const body =
          typeof parsed.body === "string"
            ? JSON.parse(parsed.body)
            : parsed.body;
        if (body && typeof body === "object") {
          for (const [id, spec] of Object.entries(body)) {
            if (!spec || typeof spec !== "object") continue;
            const api = spec.api || {};
            defs.set(id, {
              id,
              name: spec.name || id,
              base_url: api.baseURL || api.baseUrl || null,
              type: "llm",
              models: spec.models || null,
              enabled: true,
            });
          }
        }
      }
    } catch (e) {
      try {
        fs.unlinkSync(tmp);
      } catch (_) {
        /* best effort */
      }
    }
  }

  // 2. opencode.jsonc (custom providers override catalog)
  const configPath = path.join(
    os.homedir(),
    ".config",
    "opencode",
    "opencode.jsonc"
  );
  if (fs.existsSync(configPath)) {
    try {
      const raw = JSON.parse(stripJsonc(fs.readFileSync(configPath, "utf8")));
      const disabled = new Set(raw.disabled_providers || []);
      for (const [id, spec] of Object.entries(raw.providers || {})) {
        if (!spec || typeof spec !== "object") continue;
        const s = spec.settings || {};
        defs.set(id, {
          id,
          name: spec.name || id,
          base_url: s.baseURL || s.baseUrl || defs.get(id)?.base_url || null,
          type: "llm",
          models: spec.models || defs.get(id)?.models || null,
          enabled: !disabled.has(id),
        });
      }
    } catch (e) {
      /* ignore parse errors */
    }
  }

  return defs;
}

/**
 * Reads provider definitions and credentials from a Pull source.
 *
 * Supports:
 *   - OpenCode DB (path ends with .db): reads credential table + catalog defs
 *   - opencode.jsonc: reads providers map
 *   - OllaSieve format: { providers: [ { id, name, auth, enabled } ] }
 *
 * @param {string} sourcePath - Path of the source file.
 * @returns {{providers: Array<object>, accounts: Array<object>}} Normalised data.
 */
function readSource(sourcePath) {
  const defs = loadProviderDefs();

  // OpenCode DB: read credentials, enrich with defs
  if (sourcePath && sourcePath.toLowerCase().endsWith(".db")) {
    if (!fs.existsSync(sourcePath)) return { providers: [], accounts: [] };
    const tmp = path.join(os.tmpdir(), `ollasieve-pull-${Date.now()}.db`);
    try {
      fs.copyFileSync(sourcePath, tmp);
      const Database = require("better-sqlite3");
      const db = new Database(tmp, { readonly: true });

      // providers: from defs, filtered to LLM (in defs or ollama prefix)
      const providers = [];
      for (const [id, def] of defs) {
        if (id.startsWith("mcp_")) continue;
        providers.push(def);
      }

      // accounts: one per credential row
      const rows = db
        .prepare("SELECT integration_id, label, value, active FROM credential")
        .all();
      db.close();
      try {
        fs.unlinkSync(tmp);
      } catch (e) {
        /* best effort */
      }

      const seen = new Set();
      const accounts = [];
      for (const r of rows) {
        if (!r.integration_id) continue;
        const key = `${r.integration_id}::${r.label}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // Only import LLM providers
        const def = defs.get(r.integration_id);
        const isLlm =
          defs.size === 0 ||
          defs.has(r.integration_id) ||
          r.integration_id.startsWith("ollama");
        if (!isLlm) continue;
        accounts.push({
          provider_id: r.integration_id,
          integration_id: r.integration_id,
          label: r.label || r.integration_id,
          credential: r.value,
          enabled: r.active === 1,
        });
      }

      return { providers, accounts };
    } catch (e) {
      try {
        fs.unlinkSync(tmp);
      } catch (_) {
        /* best effort */
      }
      return { providers: [], accounts: [] };
    }
  }

  // opencode.jsonc
  if (sourcePath && sourcePath.toLowerCase().endsWith(".jsonc")) {
    try {
      const raw = JSON.parse(stripJsonc(fs.readFileSync(sourcePath, "utf8")));
      const disabled = new Set(raw.disabled_providers || []);
      const providers = [];
      for (const [id, spec] of Object.entries(raw.providers || {})) {
        if (!spec || typeof spec !== "object") continue;
        const s = spec.settings || {};
        providers.push({
          id,
          name: spec.name || id,
          base_url: s.baseURL || s.baseUrl || null,
          type: "llm",
          models: spec.models || null,
          enabled: !disabled.has(id),
        });
      }
      return { providers, accounts: [] };
    } catch (e) {
      return { providers: [], accounts: [] };
    }
  }

  // OllaSieve format: { providers: [...] } (legacy) or { providers: [...], accounts: [...] }.
  if (!fs.existsSync(sourcePath)) return { providers: [], accounts: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
    const providers = Array.isArray(raw.providers) ? raw.providers : [];
    let accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
    // Legacy compat: generate one account per enabled provider.
    if (accounts.length === 0 && providers.length > 0) {
      accounts = providers.map((p) => ({
        provider_id: p.id,
        label: p.name || p.id,
        credential: p.auth || null,
        enabled: p.enabled !== false,
      }));
    }
    return { providers, accounts };
  } catch (e) {
    return { providers: [], accounts: [] };
  }
}

/**
 * Diffs the source against the accounts table.
 * @param {import("better-sqlite3").Database} accountsDb - Accounts entity.
 * @param {{providers: Array, accounts: Array}} source - Pull source.
 * @returns {{added: Array, changed: Array, conflicting: Array, ignored: Array, counts: object}}
 */
function preview(accountsDb, source) {
  const accounts = accountsDb
    .prepare("SELECT id, provider_id, label, credential FROM accounts")
    .all();

  const byKey = new Map();
  for (const a of accounts) {
    byKey.set(`${a.provider_id}::${a.label}`, a);
  }

  const added = [];
  const changed = [];
  const conflicting = [];
  const ignored = [];
  const seen = new Set();

  for (const acct of source.accounts || []) {
    const id = acct.provider_id;
    if (!id) {
      ignored.push({ provider: null, reason: "missing id" });
      continue;
    }
    const key = `${id}::${acct.label}`;
    if (seen.has(key)) {
      conflicting.push({ provider: id, reason: "duplicate in source" });
      continue;
    }
    seen.add(key);

    if (acct.enabled === false) {
      ignored.push({ provider: id, reason: "disabled" });
      continue;
    }

    const existing = byKey.get(key);
    if (!existing) {
      added.push({
        provider_id: id,
        integration_id: acct.integration_id || id,
        label: acct.label,
        credential: acct.credential || null,
      });
      continue;
    }

    if ((existing.credential || null) !== (acct.credential || null)) {
      changed.push({
        id: existing.id,
        provider_id: id,
        from: { label: existing.label, credential: existing.credential },
        to: { label: acct.label, credential: acct.credential },
      });
    }
  }

  return {
    added,
    changed,
    conflicting,
    ignored,
    counts: {
      added: added.length,
      changed: changed.length,
      conflicting: conflicting.length,
      ignored: ignored.length,
    },
  };
}

/**
 * Applies a preview in one transaction.
 * @param {import("better-sqlite3").Database} accountsDb - Accounts entity.
 * @param {object} plan - Preview result.
 * @returns {{added: number, changed: number}} Applied counts.
 */
function apply(accountsDb, plan) {
  const now = new Date().toISOString();

  const insert = accountsDb.prepare(
    `INSERT INTO accounts (id, provider_id, integration_id, label, credential, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'unknown', ?, ?)`
  );

  const run = accountsDb.transaction(() => {
    for (const row of plan.added || []) {
      insert.run(
        crypto.randomUUID(),
        row.provider_id,
        row.integration_id || row.provider_id,
        row.label,
        row.credential || null,
        now,
        now
      );
    }
    // Re-pull never overwrites an existing account's credential or label;
    // user edits are preserved. "changed" entries are informational only.
  });

  run();

  return {
    added: (plan.added || []).length,
    changed: (plan.changed || []).length,
  };
}

module.exports = { readSource, preview, apply };