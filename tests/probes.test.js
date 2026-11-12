const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const { reconcile, isStale, barState } = require("../backend/gateway/probes");

describe("probes", () => {
  test("probe takes precedence", () => {
    const result = reconcile(
      { remaining: 100, as_of: "2026-01-01T00:00:00Z" },
      { remaining: 50 },
      { remaining: 25 }
    );

    assert.equal(result.value, 100);
    assert.equal(result.source, "measured");
  });

  test("ledger fallback when no probe", () => {
    const result = reconcile(null, { remaining: 50 }, { remaining: 25 });
    assert.equal(result.value, 50);
    assert.equal(result.source, "measured");
  });

  test("openCode fallback when no probe or ledger", () => {
    const result = reconcile(null, null, { remaining: 25 });
    assert.equal(result.value, 25);
    assert.equal(result.source, "estimated");
  });

  test("none when all null", () => {
    const result = reconcile(null, null, null);
    assert.equal(result.value, null);
    assert.equal(result.source, "none");
  });

  test("isStale returns true for old timestamp", () => {
    const old = new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString();
    assert.equal(isStale(old), true);
  });

  test("isStale returns false for recent timestamp", () => {
    const recent = new Date().toISOString();
    assert.equal(isStale(recent), false);
  });

  test("barState returns show:false for none source", () => {
    const state = barState("none", null, 100);
    assert.equal(state.show, false);
  });

  test("barState returns 0/ceiling for estimated with zero", () => {
    const state = barState("estimated", 0, 100);
    assert.equal(state.value, 0);
    assert.equal(state.ceiling, 100);
  });
});
