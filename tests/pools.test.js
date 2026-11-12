// tests/pools.test.js - Pool management tests.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const { openEntity, closeDatabase } = require("../backend/common/db");

const {
  getPools,
  insertPool,
  updatePoolRank,
  deletePool,
} = require("../backend/gateway/pools");

describe("pools", () => {
  let tmpDir;
  let settingsDb;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-pools-"));
    const settingsPath = path.join(tmpDir, "settings.db");
    settingsDb = openEntity("settings", settingsPath);
  });

  after(() => {
    closeDatabase(settingsDb);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test("pools table exists after opening settings entity", () => {
    const tables = settingsDb
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='pools'"
      )
      .all();

    assert.equal(tables.length, 1);
  });

  test("getPools returns empty array initially", () => {
    const pools = getPools(settingsDb);
    assert.deepEqual(pools, []);
  });

  test("insertPool adds a pool entry with all fields", () => {
    const id = insertPool(
      settingsDb,
      "hard_reasoning",
      "gpt-4",
      "openai",
      "acct-1",
      0
    );

    assert.ok(id > 0);

    const pools = getPools(settingsDb);
    assert.equal(pools.length, 1);
    assert.equal(pools[0].name, "hard_reasoning");
    assert.equal(pools[0].model, "gpt-4");
    assert.equal(pools[0].provider, "openai");
    assert.equal(pools[0].account, "acct-1");
    assert.equal(pools[0].rank, 0);
    assert.ok(pools[0].created_at);
    assert.ok(pools[0].updated_at);
  });

  test("insertPool assigns rank 0 when not provided", () => {
    settingsDb.prepare("DELETE FROM pools").run();
    insertPool(settingsDb, "trivial", "gpt-3.5", "openai", "acct-1");
    insertPool(settingsDb, "research", "claude-3", "anthropic", "acct-2");

    const pools = getPools(settingsDb);
    assert.equal(pools.length, 2);
    assert.equal(pools[0].rank, 0);
    assert.equal(pools[1].rank, 0);
  });

  test("a pool holds several ranked entries", () => {
    settingsDb.prepare("DELETE FROM pools WHERE name = 'trivial'").run();
    // One row per entry: the pool name repeats, the rank orders the entries.
    insertPool(settingsDb, "trivial", "gpt-4", "openai", "acct-1", 1);
    insertPool(settingsDb, "trivial", "gpt-4o", "openai", "acct-2", 2);

    const entries = getPools(settingsDb).filter(
      (entry) => entry.name === "trivial"
    );

    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((entry) => entry.model),
      ["gpt-4", "gpt-4o"]
    );
  });

  test("getPools returns pools ordered by rank ascending", () => {
    settingsDb.prepare("DELETE FROM pools").run();

    insertPool(
      settingsDb,
      "implement",
      "model-a",
      "provider-a",
      "account-a",
      2
    );
    insertPool(settingsDb, "trivial", "model-b", "provider-b", "account-b", 0);
    insertPool(settingsDb, "research", "model-c", "provider-c", "account-c", 1);

    const pools = getPools(settingsDb);
    assert.equal(pools.length, 3);
    assert.equal(pools[0].name, "trivial");
    assert.equal(pools[0].rank, 0);
    assert.equal(pools[1].name, "research");
    assert.equal(pools[1].rank, 1);
    assert.equal(pools[2].name, "implement");
    assert.equal(pools[2].rank, 2);
  });

  test("updatePoolRank changes rank and updated_at", () => {
    const poolsBefore = getPools(settingsDb);
    const targetId = poolsBefore.find((p) => p.name === "trivial").id;

    const beforeUpdated = new Date().toISOString();
    updatePoolRank(settingsDb, targetId, 5);

    const poolsAfter = getPools(settingsDb);
    const updated = poolsAfter.find((p) => p.id === targetId);
    assert.equal(updated.rank, 5);
    assert.ok(new Date(updated.updated_at) >= new Date(beforeUpdated));
  });

  test("updatePoolRank throws when id is missing", () => {
    assert.throws(
      () => updatePoolRank(settingsDb, null, 1),
      /Pool ID required/
    );
    assert.throws(
      () => updatePoolRank(settingsDb, undefined, 1),
      /Pool ID required/
    );
  });

  test("deletePool removes a pool entry", () => {
    const poolsBefore = getPools(settingsDb);
    const targetId = poolsBefore.find((p) => p.name === "trivial").id;

    const changes = deletePool(settingsDb, targetId);
    assert.equal(changes, 1);

    const poolsAfter = getPools(settingsDb);
    assert.equal(poolsAfter.length, 2);
    assert.ok(!poolsAfter.find((p) => p.id === targetId));
  });

  test("deletePool throws when id is missing", () => {
    assert.throws(() => deletePool(settingsDb, null), /Pool ID required/);
    assert.throws(() => deletePool(settingsDb, undefined), /Pool ID required/);
  });

  test("all four classifier pools can be inserted", () => {
    settingsDb.prepare("DELETE FROM pools").run();

    const pools = ["hard_reasoning", "trivial", "research", "implement"];
    pools.forEach((name, i) => {
      insertPool(
        settingsDb,
        name,
        `model-${i}`,
        `provider-${i}`,
        `account-${i}`,
        i
      );
    });

    const result = getPools(settingsDb);
    assert.equal(result.length, 4);
    const names = result.map((p) => p.name).sort();
    assert.deepEqual(names, [
      "hard_reasoning",
      "implement",
      "research",
      "trivial",
    ]);
  });

  test("pools persist across reopen", () => {
    settingsDb.prepare("DELETE FROM pools").run();
    insertPool(settingsDb, "hard_reasoning", "gpt-4", "openai", "acct-1", 0);

    closeDatabase(settingsDb);
    settingsDb = openEntity("settings", path.join(tmpDir, "settings.db"));

    const pools = getPools(settingsDb);
    assert.equal(pools.length, 1);
    assert.equal(pools[0].name, "hard_reasoning");
  });
});
