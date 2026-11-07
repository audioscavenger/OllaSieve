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
  settings: 1,
  accounts: 1,
  usage: 1,
  catalog: 1,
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
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `,
  accounts: `
    CREATE TABLE IF NOT EXISTS meta (entity TEXT PRIMARY KEY, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      label TEXT NOT NULL,
      auth_type TEXT,
      credential_ref TEXT,
      status TEXT NOT NULL DEFAULT 'unknown',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
      ts TEXT NOT NULL DEFAULT (datetime('now'))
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
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS models (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      canonical_id TEXT,
      name TEXT,
      pool TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
  db.exec(ENTITY_SCHEMAS[entity]);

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
 * Runs migrations between two schema versions for an entity. Placeholder until
 * a real migration exists; the plan defers schema evolution to the cap-model
 * work. Exists so the version gate above has a defined seam.
 *
 * @param {Database} db - Open entity database.
 * @param {string} entity - Entity name.
 * @param {number} _from - Current version.
 * @param {number} _to - Target version.
 * @returns {void}
 */
function runMigrations(db, entity, _from, _to) {
  // No migrations yet for any entity at version 1. Kept as an explicit seam.
  void db;
  void entity;
}

/**
 * Opens a settings database at the given path.
 * @param {string} dbPath - Path to settings.db.
 * @returns {Database}
 */
function openSettings(dbPath) {
  return openEntity("settings", dbPath);
}

/**
 * Opens an accounts database at the given path.
 * @param {string} dbPath - Path to accounts.db.
 * @returns {Database}
 */
function openAccounts(dbPath) {
  return openEntity("accounts", dbPath);
}

/**
 * Opens a usage database at the given path.
 * @param {string} dbPath - Path to usage.db.
 * @returns {Database}
 */
function openUsage(dbPath) {
  return openEntity("usage", dbPath);
}

/**
 * Opens a catalog database at the given path.
 * @param {string} dbPath - Path to catalog.db.
 * @returns {Database}
 */
function openCatalog(dbPath) {
  return openEntity("catalog", dbPath);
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
  openSettings,
  openAccounts,
  openUsage,
  openCatalog,
  closeDatabase,
  ENTITY_SCHEMAS,
  ENTITY_VERSIONS,
};
