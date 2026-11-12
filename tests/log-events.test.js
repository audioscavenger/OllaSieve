// tests/log-events.test.js - log event registry drift check.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const events = require("../backend/common/log-events");

function parseRegistry() {
  return events.map((e) => ({
    type: e.type,
    service: e.service,
    levels: [...e.levels].sort().join(", "),
    fields: e.fields && e.fields.length ? e.fields.join(", ") : "none",
    example: JSON.stringify(e.example),
  }));
}

function parseDoc() {
  const text = fs.readFileSync(
    path.join(__dirname, "..", "docs", "api", "log-events.md"),
    "utf8"
  );

  const entries = [];

  const row =
    /^\|\s*`([^`]+)`\s*\|\s*([^|]+?)\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|$/gm;

  let match;

  while ((match = row.exec(text)) !== null) {
    entries.push({
      type: match[1].trim(),
      service: match[2].trim(),
      levels: match[3].trim().split(/,\s*/).sort().join(", "),
      fields: match[4].trim(),
      example: match[5].trim(),
    });
  }

  return entries;
}

describe("log events", () => {
  test("registry and document agree", () => {
    const reg = parseRegistry();
    const doc = parseDoc();
    assert.equal(reg.length, 13, "thirteen event types");
    assert.equal(doc.length, reg.length, "doc row count matches registry");
    const byType = new Map(doc.map((e) => [e.type, e]));

    for (const r of reg) {
      const d = byType.get(r.type);
      assert.ok(d, `doc has ${r.type}`);
      assert.equal(d.service, r.service, `${r.type} service`);
      assert.equal(d.levels, r.levels, `${r.type} levels`);
      assert.equal(d.fields, r.fields, `${r.type} fields`);
      assert.equal(d.example, r.example, `${r.type} example`);
    }

    // no extra doc rows
    assert.equal(
      new Set(doc.map((e) => e.type)).size,
      doc.length,
      "unique types"
    );
  });

  test("access is service-agnostic", () => {
    const access = events.find((e) => e.type === "access");
    assert.equal(access.service, "all");
    assert.deepEqual([...access.levels].sort(), ["debug", "error", "warn"]);
  });

  test("isDeclared rejects unknown types and levels", () => {
    assert.equal(events.isDeclared("prompt_sent", "info"), true);
    assert.equal(events.isDeclared("prompt_sent", "debug"), false);
    assert.equal(events.isDeclared("nope", "info"), false);
    assert.equal(events.isDeclared("nope"), false);
  });
});
