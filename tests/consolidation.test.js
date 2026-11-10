const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const {
  isDashboardRoute,
  isSurfRoute,
} = require("../backend/gateway/consolidation");

describe("consolidation", () => {
  test("dashboard routes identified", () => {
    assert.equal(isDashboardRoute("/api/health"), true);
    assert.equal(isDashboardRoute("/dashboard"), true);
  });

  test("surf routes identified", () => {
    assert.equal(isSurfRoute("/health"), true);
    assert.equal(isSurfRoute("/v1/chat/completions"), true);
    assert.equal(isSurfRoute("/api/health"), false);
  });
});
