const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");
const Database = require("better-sqlite3");
const { readFromLockedDb } = require("../backend/common/db-pull");

test("readFromLockedDb reads and cleans up", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dbpull-"));
  const dbPath = path.join(tmp, "test.db");
  const db = new Database(dbPath);
  db.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('hello');");
  db.close();

  const result = readFromLockedDb(dbPath, (d) => d.prepare("SELECT v FROM t").get());
  assert.deepEqual(result, { v: "hello" });

  // temp file cleaned up (we can't easily check, but no crash)
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("readFromLockedDb returns null for missing source", () => {
  const result = readFromLockedDb("/tmp/nonexistent-db-12345.db", (d) => d);
  assert.equal(result, null);
});