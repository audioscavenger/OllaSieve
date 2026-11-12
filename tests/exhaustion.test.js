const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const {
  exhaustAccount,
  exhaustEntry,
  getFallbackChain,
  getNextPool,
} = require("../backend/gateway/exhaustion");

describe("exhaustion", () => {
  const pools = [
    {
      id: 1,
      name: "hard_reasoning",
      model: "gpt-4",
      provider: "openai",
      account: "acct-1",
      exhausted: false,
    },
    {
      id: 2,
      name: "implement",
      model: "gpt-3.5",
      provider: "openai",
      account: "acct-1",
      exhausted: false,
    },
    {
      id: 3,
      name: "research",
      model: "claude-3",
      provider: "anthropic",
      account: "acct-2",
      exhausted: false,
    },
    {
      id: 4,
      name: "trivial",
      model: "gpt-3.5",
      provider: "openai",
      account: "acct-3",
      exhausted: false,
    },
  ];

  test("account-level breach propagates to siblings", () => {
    const result = exhaustAccount(pools, "acct-1");
    const exhausted = result.filter((p) => p.exhausted);
    assert.equal(exhausted.length, 2);
    assert.ok(exhausted.every((p) => p.account === "acct-1"));
  });

  test("per-model breach isolated", () => {
    const result = exhaustEntry(pools, 1);
    const exhausted = result.filter((p) => p.exhausted);
    assert.equal(exhausted.length, 1);
    assert.equal(exhausted[0].id, 1);
  });

  test("fallback chain walks in order", () => {
    const chain = getFallbackChain("hard_reasoning");
    assert.deepEqual(chain, ["implement", "research", "trivial"]);
  });

  test("fallback chain is overridable", () => {
    const chain = getFallbackChain("hard_reasoning", {
      hard_reasoning: ["trivial"],
    });

    assert.deepEqual(chain, ["trivial"]);
  });

  test("getNextPool finds next available", () => {
    const exhaustedPools = exhaustAccount([...pools], "acct-1");
    const next = getNextPool("hard_reasoning", exhaustedPools);
    assert.equal(next, "research");
  });
});
