const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const { isSubAgent, selectSpreadPool } = require("../backend/gateway/swarm");

describe("swarm", () => {
  test("isSubAgent detects parent session header", () => {
    assert.equal(
      isSubAgent({ "x-opencode-parent-session-id": "abc" }, false),
      true
    );
  });

  test("isSubAgent detects fallback toggle", () => {
    assert.equal(isSubAgent({ "x-ollasieve-swarm": "1" }, true), true);
  });

  test("isSubAgent returns false for unknown", () => {
    assert.equal(isSubAgent({}, false), false);
  });

  test("selectSpreadPool prefers account without in-flight", () => {
    const pools = [
      { id: 1, name: "implement", account: "acct-1", exhausted: false },
      { id: 2, name: "research", account: "acct-2", exhausted: false },
    ];

    const selected = selectSpreadPool(
      pools,
      ["implement", "research"],
      new Set(["acct-1"])
    );

    assert.equal(selected.id, 2);
  });
});
