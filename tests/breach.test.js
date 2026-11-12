const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const {
  createBreachResponse,
  hasLeakedBreach,
  railFlashMessage,
} = require("../backend/gateway/breach");

describe("breach", () => {
  test("createBreachResponse returns structured non-2xx", () => {
    const breach = createBreachResponse({
      status: 429,
      message: "Cap exceeded",
      model: "gpt-4",
      provider: "openai",
      remaining: 0,
    });

    assert.equal(breach.status, 429);
    assert.equal(breach.body.error, "cap_breached");
    assert.equal(breach.body.outOfBand, true);
  });

  test("hasLeakedBreach detects breach in body", () => {
    const body = { error: "cap_breached", detail: "Cap exceeded" };
    assert.equal(hasLeakedBreach(body), true);
  });

  test("hasLeakedBreach returns false for clean body", () => {
    const body = { choices: [{ message: { content: "Hello" } }] };
    assert.equal(hasLeakedBreach(body), false);
  });

  test("railFlashMessage returns N left for low remaining", () => {
    assert.equal(railFlashMessage(3), "3 left!");
  });

  test("railFlashMessage returns null for high remaining", () => {
    assert.equal(railFlashMessage(10), null);
  });
});
