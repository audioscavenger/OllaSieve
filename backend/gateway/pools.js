/*
 * src/pools.js - Pool management for OllaSieve.
 *
 * Stores ranked per-pool entries (model, provider, account) in settings.db
 * under the `pools` table. Exposes CRUD operations for:
 *   GET  /api/pools        -> list all pools (ranked desc)
 *   POST /api/pools        -> add a new pool entry
 *   PUT  /api/pools/:id    -> reorder a single pool (change its rank)
 *   DELETE /api/pools/:id  -> remove a pool entry
 *
 * The four classifier categories map to pool names:
 *   hard_reasoning, trivial, research, implement
 *
 * Dependency graph:
 *   backend/gateway-server.js -> createGatewayApp() -> openEntity("settings", dbPath)
 *   backend/db.js              -> openEntity(entity, dbPath)
 *   backend/pools.js           -> new module
 */

/**
 * Quote a SQL identifier for safe interpolation.
 * @param {string} ident - Raw identifier.
 * @returns {string} Safe double-quoted identifier.
 */
function quoteIdent(ident) {
  return `"${String(ident).replace(/"/g, '""')}"`;
}

/**
 * Returns all pool rows, sorted by rank ascending (lowest rank = highest priority).
 * @param {import("better-sqlite3").Database} db - Opened settings DB.
 * @returns {Array<{id: number, name: string, model: string, provider: string, account: string, rank: number, created_at: string, updated_at: string}>}
 */
function getPools(db) {
  const rows = db
    .prepare(
      "SELECT id, name, model, provider, account, rank, created_at, updated_at FROM pools ORDER BY rank ASC, created_at DESC"
    )
    .all();

  return rows;
}

/**
 * Insert a new pool entry into the settings entity's `pools` table.
 * @param {import("better-sqlite3").Database} db - Opened settings DB.
 * @param {string} name - Pool name (e.g., "hard_reasoning").
 * @param {string} model - Model identifier.
 * @param {string} provider - Provider identifier.
 * @param {string} account - Account identifier.
 * @param {number} rank - Rank position (lower = higher priority).
 * @returns {number} The id of the newly inserted row.
 */
function insertPool(db, name, model, provider, account, rank = 0) {
  const insert = db.prepare(
    `INSERT INTO ${quoteIdent("pools")} (name, model, provider, account, rank, created_at, updated_at) VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now'), strftime('%Y-%m-%d %H:%M:%f', 'now'))`
  );

  const result = insert.run(name, model, provider, account, rank);

  return result.lastInsertRowid;
}

/**
 * Reorder a single pool entry by updating its `rank` field.
 * @param {import("better-sqlite3").Database} db - Opened settings DB.
 * @param {number} id - The pool row's id.
 * @param {number} newRank - The new rank position.
 * @returns {void}
 */
function updatePoolRank(db, id, newRank) {
  if (!id) throw new Error("Pool ID required");

  const update = db.prepare(
    `UPDATE ${quoteIdent("pools")} SET rank = ?, updated_at = strftime('%Y-%m-%d %H:%M:%f', 'now') WHERE id = ?`
  );

  update.run(newRank, id);
}

/**
 * Delete a pool entry by its id.
 * @param {import("better-sqlite3").Database} db - Opened settings DB.
 * @param {number} id - The pool row's id.
 * @returns {number} Number of rows deleted.
 */
function deletePool(db, id) {
  if (!id) throw new Error("Pool ID required");
  const del = db.prepare(`DELETE FROM ${quoteIdent("pools")} WHERE id = ?`);

  return del.run(id).changes;
}

module.exports = {
  getPools,
  insertPool,
  updatePoolRank,
  deletePool,
};
