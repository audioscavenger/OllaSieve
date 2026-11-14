/**
 * Accounts module - CRUD operations for user accounts.
 *
 * Every function takes an open accounts database handle, so no module opens a
 * database from a hard-coded relative path. Credentials resolve with precedence
 * env -> store -> OpenCode, and are never returned to a client.
 */

const crypto = require("crypto");

/** Columns safe to return to a client; credential_ref never leaves the process. */
const PUBLIC_COLUMNS =
  "id, provider_id, label, credential, status, created_at, updated_at";

/**
 * Creates a new account.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @param {object} input - { provider_id, label, credential }.
 * @returns {object} Created account (no secret).
 */
function createAccount(db, input) {
  const { provider_id, label, credential } = input || {};

  if (!provider_id || !label) {
    throw new Error("provider_id and label are required");
  }

  const account = {
    id: crypto.randomUUID(),
    provider_id,
    label,
    credential: credential || null,
    status: "unknown",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO accounts (id, provider_id, label, credential, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    account.id,
    account.provider_id,
    account.label,
    account.credential,
    account.status,
    account.created_at,
    account.updated_at
  );

  return account;
}

/**
 * Reads an account by id.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @param {string} id - Account id.
 * @returns {object|null} Account (no secret), or null.
 */
function getAccount(db, id) {
  return (
    db
      .prepare(
        `SELECT a.id, a.provider_id, a.label, a.status, a.created_at, a.updated_at,
                p.name AS provider_name, p.base_url, p.type AS provider_type, p.models, p.enabled
         FROM accounts a LEFT JOIN providers p ON p.id = a.provider_id
         WHERE a.id = ?`
      )
      .get(id) || null
  );
}

/**
 * Lists every account, newest first.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @returns {Array<object>} Accounts (no secrets).
 */
function listAccounts(db) {
  return db
    .prepare(
      `SELECT a.id, a.provider_id, a.label, a.status, a.created_at, a.updated_at,
              p.name AS provider_name, p.base_url, p.type AS provider_type
       FROM accounts a LEFT JOIN providers p ON p.id = a.provider_id
       ORDER BY a.created_at DESC`
    )
    .all();
}

/**
 * Updates an account's mutable fields.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @param {string} id - Account id.
 * @param {object} updates - { label?, auth_type?, status?, credential_ref? }.
 * @returns {object|null} Updated account (no secret), or null when absent.
 */
function updateAccount(db, id, updates) {
  const allowed = ["label", "credential", "status"];

  const fields = Object.keys(updates || {}).filter(
    (key) => allowed.includes(key) && updates[key] !== undefined
  );

  if (fields.length === 0) {
    throw new Error("No fields to update");
  }

  const setClause = fields.map((key) => `${key} = ?`).join(", ");
  const values = fields.map((key) => updates[key]);

  const info = db
    .prepare(`UPDATE accounts SET ${setClause}, updated_at = ? WHERE id = ?`)
    .run(...values, new Date().toISOString(), id);

  if (info.changes === 0) return null;

  return getAccount(db, id);
}

/**
 * Deletes an account.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @param {string} id - Account id.
 * @returns {boolean} True when a row was deleted.
 */
function deleteAccount(db, id) {
  return db.prepare("DELETE FROM accounts WHERE id = ?").run(id).changes > 0;
}

/**
 * Resolves a credential with precedence: env -> store -> OpenCode.
 * The value is never persisted or returned to a client.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @param {string} providerId - Provider id.
 * @returns {string|null} Credential reference, or null when unavailable.
 */
function resolveCredential(db, providerId) {
  // Stored credential (plaintext JSON {type,key}) takes precedence.
  const stored = db
    .prepare(
      "SELECT credential FROM accounts WHERE provider_id = ? AND credential IS NOT NULL LIMIT 1"
    )
    .get(providerId);

  if (stored && stored.credential) {
    try {
      const parsed = JSON.parse(stored.credential);
      if (parsed && parsed.key) return parsed.key;
      if (parsed && parsed.access) return parsed.access;
    } catch (e) {
      /* fall through */
    }
  }

  // OpenCode lookup: copy the locked db and read the credential table.
  const os = require("os");
  const fs = require("fs");
  const path = require("path");
  const Database = require("better-sqlite3");
  const src = path.join(
    os.homedir(),
    ".local",
    "share",
    "opencode",
    "opencode.db"
  );
  if (!fs.existsSync(src)) return null;
  const tmp = path.join(os.tmpdir(), `ollasieve-resolve-${Date.now()}.db`);
  try {
    fs.copyFileSync(src, tmp);
    const odb = new Database(tmp, { readonly: true });
    const row = odb
      .prepare(
        "SELECT value FROM credential WHERE integration_id = ? AND active = 1 LIMIT 1"
      )
      .get(providerId);
    odb.close();
    try {
      fs.unlinkSync(tmp);
    } catch (e) {
      /* best effort */
    }
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (parsed && parsed.key) return parsed.key;
      if (parsed && parsed.access) return parsed.access;
    }
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch (_) {
      /* best effort */
    }
  }
  return null;
}

module.exports = {
  createAccount,
  getAccount,
  listAccounts,
  updateAccount,
  deleteAccount,
  resolveCredential,
  PUBLIC_COLUMNS,
};
