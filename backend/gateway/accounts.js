/**
 * Accounts module - CRUD operations for user accounts.
 * Implements resolveCredential with precedence: env -> store -> OpenCode (never persisted).
 */

const crypto = require("crypto");
const path = require("path");
const { openEntity } = require("../common/db");

/**
 * Creates a new account.
 * @param {Object} req - Express request object
 * @param {string} req.body.provider_id - Provider ID for the account
 * @param {string} req.body.label - Account label
 * @param {string} req.body.auth_type - Authentication type (e.g., "openai", "ollama")
 * @returns {Promise<Object>} Created account object
 */
async function createAccount(req) {
  const { provider_id, label, auth_type } = req.body;
  if (!provider_id || !label) {
    throw new Error("provider_id and label are required");
  }

  const entityDb = openEntity(
    "accounts",
    path.join(process.cwd(), "accounts.db")
  );
  const account = {
    id: crypto.randomUUID(),
    provider_id,
    label,
    auth_type,
    status: "unknown",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await entityDb
    .prepare(
      "INSERT INTO accounts (id, provider_id, label, auth_type, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .run(account);

  return account;
}

/**
 * Reads an account by ID.
 * @param {string} id - Account ID
 * @returns {Promise<Object>} Account object
 */
async function getAccount(id) {
  const entityDb = openEntity(
    "accounts",
    path.join(process.cwd(), "accounts.db")
  );
  const row = await entityDb
    .prepare("SELECT * FROM accounts WHERE id = ?")
    .run(id);
  return row;
}

/**
 * Updates an account.
 * @param {string} id - Account ID
 * @param {Object} updates - Fields to update
 * @returns {Promise<Object>} Updated account object
 */
async function updateAccount(id, updates) {
  const entityDb = openEntity(
    "accounts",
    path.join(process.cwd(), "accounts.db")
  );
  const setClauses = [];
  const values = [];
  for (const [key, value] of Object.entries(updates)) {
    if (key !== "id") {
      setClauses.push(`UPDATE accounts SET ${key} = ? WHERE id = ?`);
      values.push(value);
    }
  }
  if (setClauses.length === 0) {
    throw new Error("No fields to update");
  }
  const query = {
    ...setClauses,
    values: [...values, id],
  };
  const result = await entityDb
    .prepare("SELECT * FROM accounts WHERE id = ?")
    .run(...query);
  return result[0];
}

/**
 * Deletes an account.
 * @param {string} id - Account ID
 * @returns {Promise<number>} Number of rows deleted
 */
async function deleteAccount(id) {
  const entityDb = openEntity(
    "accounts",
    path.join(process.cwd(), "accounts.db")
  );
  const result = await entityDb
    .prepare("DELETE FROM accounts WHERE id = ?")
    .run(id);
  return result.changes;
}

/**
 * Resolves credential for a provider with precedence: env -> store -> OpenCode (never persisted).
 * @param {string} providerId - Provider ID
 * @returns {string} Resolved credential reference
 */
async function resolveCredential(providerId) {
  // 1. Check environment variable first (highest precedence)
  const envValue = process.env[providerId] || null;
  if (envValue) {
    return envValue;
  }

  // 2. Check stored value in the accounts table (second precedence)
  const entityDb = openEntity(
    "accounts",
    path.join(process.cwd(), "accounts.db")
  );
  const storedRow = await entityDb
    .prepare("SELECT credential_ref FROM accounts WHERE provider_id = ?")
    .run(providerId);
  if (storedRow.length > 0) {
    return storedRow[0].credential_ref;
  }

  // 3. Fallback to OpenCode (third precedence) - never persisted
  // This is where we would look up credentials from OpenCode's system
  // For now, return a placeholder indicating OpenCode lookup
  return "opencode_credential_lookup";
}

module.exports = {
  createAccount,
  getAccount,
  updateAccount,
  deleteAccount,
  resolveCredential,
};
