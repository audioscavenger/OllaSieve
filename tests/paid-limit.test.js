const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const {
  shouldActivatePaidPhase,
  isWithinLimit,
  remainingBudget,
} = require("../backend/gateway/paid-limit");

describe("paid-limit", () => {
  test("paid phase activates after free exhaustion for paid accounts", () => {
    assert.equal(shouldActivatePaidPhase(true, false), true);
  });

  test("free accounts skip paid phase", () => {
    assert.equal(shouldActivatePaidPhase(true, true), false);
  });

  test("paid phase not active before free exhaustion", () => {
    assert.equal(shouldActivatePaidPhase(false, false), false);
  });

  test("isWithinLimit checks ceiling", () => {
    assert.equal(isWithinLimit(5, 10), true);
    assert.equal(isWithinLimit(10, 10), false);
    assert.equal(isWithinLimit(5, null), true);
  });

  test("remainingBudget calculates correctly", () => {
    assert.equal(remainingBudget(3, 10), 7);
    assert.equal(remainingBudget(10, 10), 0);
  });
});
