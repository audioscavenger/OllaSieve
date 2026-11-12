/*
 * backend/gateway/pull.js - Pull provider config from OpenChamber with a preview.
 *
 * Pull is read-only on the source side: it reads the OpenChamber providers file,
 * diffs it against the accounts table, and returns what would be added, changed,
 * conflicting or ignored. Applying it writes in one transaction, so a failure
 * leaves the previous state intact; Undo restores the snapshot captured first.
 */

const fs = require("fs");
const crypto = require("crypto");

/**
 * Reads the provider list from a Pull source file.
 * @param {string} sourcePath - Path of the OpenChamber providers JSON.
 * @returns {{providers: Array<object>}} Parsed source.
 */
function readSource(sourcePath) {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return { providers: [] };
  }

  const raw = JSON.parse(fs.readFileSync(sourcePath, "utf8"));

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
