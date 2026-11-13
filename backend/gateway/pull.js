/*
 * backend/gateway/pull.js - Pull provider config from OpenChamber with a preview.
 *
 * Pull is read-only on the source side: it reads the OpenChamber providers file,
 * diffs it against the accounts table, and returns what would be added, changed,
 * conflicting or ignored. Applying it writes in one transaction, so a failure
 * leaves the previous state intact; Undo restores the snapshot captured first.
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

  // drop trailing commas before } or ]
  out = out.replace(/,\s*([}\]])/g, "$1");

  return out;
}

/**
 * Reads the provider list from a Pull source file.
 *
 * Supports two shapes:
 *   - OllaSieve's own: { providers: [ { id, name, auth, enabled } ] }
 *   - OpenCode's opencode.jsonc: { providers: { id: { name, settings: { baseURL }, ... } }, disabled_providers: [...] }
 *
 * @param {string} sourcePath - Path of the source file.
 * @param {import("better-sqlite3").Database} [accountsDb] - Accounts DB for credential lookup.
 * @returns {{providers: Array<object>}} Normalised provider list.
 */
function readSource(sourcePath, accountsDb) {
  // OpenCode stores its provider credentials in a SQLite DB. Read from a copy
  // so the live, locked file is never touched.
  if (sourcePath && sourcePath.toLowerCase().endsWith(".db")) {
    if (!fs.existsSync(sourcePath)) return { providers: [] };

    const tmpPath = path.join(os.tmpdir(), `ollasieve-pull-${Date.now()}.db`);

    try {
      fs.copyFileSync(sourcePath, tmpPath);
      const Database = require("better-sqlite3");
      const db = new Database(tmpPath, { readonly: true });

      const rows = db
        .prepare(
          "SELECT integration_id, label FROM credential WHERE active = 1"
        )
        .all();

      // Only import LLM providers: those present in OpenCode's model catalog,
      // plus local ollama instances (which are not in the public catalog).
      let catalogIds = new Set();

      try {
        const catRow = db
          .prepare("SELECT value FROM kv WHERE key = 'models-dev:v2:catalog'")
          .get();

        if (catRow && catRow.value) {
          const parsed = JSON.parse(catRow.value);

          const body =
            typeof parsed.body === "string"
              ? JSON.parse(parsed.body)
              : parsed.body;

          if (body && typeof body === "object")
            catalogIds = new Set(Object.keys(body));
        }
      } catch (e) {
        /* catalog unavailable; fall back to all credentials */
      }

      db.close();

      try {
        fs.unlinkSync(tmpPath);
      } catch (e) {
        /* best effort */
      }

      const seen = new Set();
      const providers = [];

      for (const r of rows) {
        if (!r.integration_id || seen.has(r.integration_id)) continue;

        const isLlm =
          catalogIds.size === 0 ||
          catalogIds.has(r.integration_id) ||
          r.integration_id.startsWith("ollama");

        if (!isLlm) continue;
        seen.add(r.integration_id);
        providers.push({
          id: r.integration_id,
          name: r.label || r.integration_id,
          auth: r.integration_id,
          enabled: true,
        });
      }

      return { providers };
    } catch (e) {
      try {
        fs.unlinkSync(tmpPath);
      } catch (_) {
        /* best effort */
      }

      return { providers: [] };
    }
  }

  // helper to resolve auth_type for a provider id from the credential store
  function resolveAuth(id) {
    if (!accountsDb) return null;

    try {
      const row = accountsDb
        .prepare(
          "SELECT integration_id FROM credential WHERE integration_id = ? AND active = 1 LIMIT 1"
        )
        .get(id);

      return row ? row.integration_id : null;
    } catch (e) {
      return null;
    }
  }

  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return { providers: [] };
  }

  let raw;

  try {
    raw = JSON.parse(stripJsonc(fs.readFileSync(sourcePath, "utf8")));
  } catch (e) {
    return { providers: [] };
  }

  // OpenCode / opencode.jsonc shape: providers is an object keyed by id.
  if (raw.providers && !Array.isArray(raw.providers)) {
    const disabled = new Set(raw.disabled_providers || []);
    const providers = [];

    for (const [id, spec] of Object.entries(raw.providers)) {
      if (!spec || typeof spec !== "object") continue;
      providers.push({
        id,
        name: spec.name || id,
        auth: resolveAuth(id),
        enabled: !disabled.has(id),
      });
    }

    return { providers };
  }

  return { providers: Array.isArray(raw.providers) ? raw.providers : [] };
}

/**
 * Diffs the source against the accounts table.
 *
 * @param {import("better-sqlite3").Database} accountsDb - Accounts entity.
 * @param {{providers: Array<object>}} source - Pull source.
 * @returns {{added: Array, changed: Array, conflicting: Array, ignored: Array, counts: object}}
 */
function preview(accountsDb, source) {
  const accounts = accountsDb
    .prepare("SELECT id, provider_id, label, auth_type FROM accounts")
    .all();

  const byProvider = new Map();

  for (const account of accounts) {
    if (!byProvider.has(account.provider_id))
      byProvider.set(account.provider_id, []);
    byProvider.get(account.provider_id).push(account);
  }

  const added = [];
  const changed = [];
  const conflicting = [];
  const ignored = [];
  const seen = new Set();

  for (const provider of source.providers || []) {
    const id = provider && provider.id;

    if (!id) {
      ignored.push({ provider: null, reason: "missing id" });
      continue;
    }

    if (seen.has(id)) {
      conflicting.push({ provider: id, reason: "duplicate in source" });
      continue;
    }

    seen.add(id);

    if (provider.enabled === false) {
      ignored.push({ provider: id, reason: "disabled" });
      continue;
    }

    const existing = byProvider.get(id) || [];
    const label = provider.name || id;

    if (existing.length === 0) {
      added.push({ provider_id: id, label, auth_type: provider.auth || null });
      continue;
    }

    const match = existing[0];

    if (
      match.label !== label ||
      (match.auth_type || null) !== (provider.auth || null)
    ) {
      changed.push({
        id: match.id,
        provider_id: id,
        from: { label: match.label, auth_type: match.auth_type },
        to: { label, auth_type: provider.auth || null },
      });
      continue;
    }

    if (existing.length > 1) {
      conflicting.push({
        provider: id,
        reason: "multiple accounts share this provider",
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
    `INSERT INTO accounts (id, provider_id, label, auth_type, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'unknown', ?, ?)`
  );

  const update = accountsDb.prepare(
    "UPDATE accounts SET label = ?, auth_type = ?, updated_at = ? WHERE id = ?"
  );

  const run = accountsDb.transaction(() => {
    for (const row of plan.added || []) {
      insert.run(
        crypto.randomUUID(),
        row.provider_id,
        row.label,
        row.auth_type,
        now,
        now
      );
    }

    for (const row of plan.changed || []) {
      update.run(row.to.label, row.to.auth_type, now, row.id);
    }
  });

  run();

  return {
    added: (plan.added || []).length,
    changed: (plan.changed || []).length,
  };
}

module.exports = { readSource, preview, apply };
