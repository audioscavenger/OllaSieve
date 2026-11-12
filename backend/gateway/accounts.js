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
  "id, provider_id, label, auth_type, status, created_at, updated_at";

/**
 * Creates a new account.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @param {object} input - { provider_id, label, auth_type }.
 * @returns {object} Created account (no secret).
 */
function createAccount(db, input) {
  const { provider_id, label, auth_type } = input || {};

  if (!provider_id || !label) {
    throw new Error("provider_id and label are required");
  }

  const account = {
    id: crypto.randomUUID(),
    provider_id,
    label,
    auth_type: auth_type || null,
    status: "unknown",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO accounts (id, provider_id, label, auth_type, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    account.id,
    account.provider_id,
    account.label,
    account.auth_type,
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
    db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM accounts WHERE id = ?`).get(id) ||
    null
  );
}

/**
 * Lists every account, newest first.
 * @param {import("better-sqlite3").Database} db - Accounts entity database.
 * @returns {Array<object>} Accounts (no secrets).
 */
function listAccounts(db) {
  return db
    .prepare(`SELECT ${PUBLIC_COLUMNS} FROM accounts ORDER BY created_at DESC`)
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
  const allowed = ["label", "auth_type", "status", "credential_ref"];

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
  const envValue = process.env[providerId];

  if (envValue) return envValue;

  const stored = db
    .prepare(
      "SELECT credential_ref FROM accounts WHERE provider_id = ? AND credential_ref IS NOT NULL LIMIT 1"
    )
    .get(providerId);

  if (stored && stored.credential_ref) return stored.credential_ref;

  // OpenCode lookup is not wired yet; report absence rather than a fake value.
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
