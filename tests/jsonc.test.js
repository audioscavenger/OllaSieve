const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseJsonc } = require("../backend/common/jsonc");

test("parseJsonc handles // comments", () => {
  const r = parseJsonc('{ "a": 1 // trailing comment\n }');
  assert.equal(r.a, 1);
});

test("parseJsonc handles /* */ comments", () => {
  const r = parseJsonc('{ /* block */ "a": 2 }');
  assert.equal(r.a, 2);
});

test("parseJsonc handles trailing commas", () => {
  const r = parseJsonc('{ "a": 3, "b": [1, 2,], }');
  assert.equal(r.a, 3);
  assert.deepEqual(r.b, [1, 2]);
});

test("parseJsonc preserves // inside strings", () => {
  const r = parseJsonc('{ "url": "https://example.com/path" }');
  assert.equal(r.url, "https://example.com/path");
});

test("parseJsonc parses nested objects", () => {
  const r = parseJsonc('{ "x": { "y": 5 } }');
  assert.equal(r.x.y, 5);
});