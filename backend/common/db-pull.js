/*
 * backend/common/db-pull.js - Read from a locked SQLite database.
 *
 * Copies the source file to a temp location (so a WAL-locked DB can be read),
 * opens it read-only, runs a query callback, closes, and cleans up.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");

/**
 * Reads from a (possibly locked) SQLite database by copying it first.
 * @param {string} sourcePath - Path to the source .db file.
 * @param {Function} queryFn - (db) => result. Receives a better-sqlite3 Database.
 * @returns {any} The result of queryFn, or null if source missing/unreadable.
 */
function readFromLockedDb(sourcePath, queryFn) {
  if (!sourcePath || !fs.existsSync(sourcePath)) return null;

  const tmp = path.join(
    os.tmpdir(),
    `ollasieve-dbpull-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );
  try {
    fs.copyFileSync(sourcePath, tmp);
    const Database = require("better-sqlite3");
    const db = new Database(tmp, { readonly: true });
    let result;
    try {
      result = queryFn(db);
    } finally {
      db.close();
    }
    return result;
  } catch (e) {
    return null;
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch (_) {
      /* best effort */
    }
  }
}

module.exports = { readFromLockedDb };