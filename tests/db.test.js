// tests/db.test.js - SQLite per-entity storage tests.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const {
  openEntity,
  closeDatabase,
  ENTITY_SCHEMAS,
  ENTITY_VERSIONS,
} = require("../backend/common/db");

describe("db", () => {
  let tmpDir;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-db-"));
  });

  after(() => {
    // Windows can hold a WAL handle briefly after close; retry, then give up.
    try {
      fs.rmSync(tmpDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 50,
      });
    } catch (_) {
      /* temp dir cleanup is best effort */
    }
  });

  test("exposes one opener schema per entity", () => {
    assert.deepEqual(Object.keys(ENTITY_SCHEMAS).sort(), [
      "accounts",
      "catalog",
      "settings",
      "usage",
    ]);
  });

  test("opens each entity in WAL mode and creates its meta row", () => {
    for (const entity of ["settings", "accounts", "usage", "catalog"]) {
      const db = openEntity(entity, path.join(tmpDir, `${entity}.db`));
      assert.equal(db.pragma("journal_mode", { simple: true }), "wal");

      const row = db
        .prepare("SELECT version FROM meta WHERE entity = ?")
        .get(entity);

      assert.ok(row, `${entity} has a meta version row`);
      assert.equal(row.version, ENTITY_VERSIONS[entity]);
      closeDatabase(db);
    }
  });

  test("declares no foreign keys (plan constraint)", () => {
    const db = openEntity("usage", path.join(tmpDir, "usage2.db"));

    const fkTables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND sql LIKE '%FOREIGN KEY%'"
      )
      .all();

    assert.equal(fkTables.length, 0);
    closeDatabase(db);
  });

  test("creates parent directory if missing", () => {
    const nested = path.join(tmpDir, "nested", "deep", "settings.db");
    const db = openEntity("settings", nested);
    assert.ok(fs.existsSync(nested));
    closeDatabase(db);
  });

  test("rejects an unknown entity", () => {
    assert.throws(() => openEntity("nope", path.join(tmpDir, "nope.db")));
  });
});
