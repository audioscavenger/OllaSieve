// tests/rerank.test.js - a pool reorder changes the next routing decision.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const { openEntity, closeDatabase } = require("../backend/common/db");
const { createSurfApp } = require("../backend/surf/app");
const { MockAdapter } = require("../backend/common/adapter");

const {
  getPools,
  insertPool,
  updatePoolRank,
} = require("../backend/gateway/pools");

/**
 * Builds a classifier reply for one surf request.
 * @returns {object} Mock response.
 */
function classifyReply() {
  return {
    status: 200,
    body: {
      answers: {
        intent_category: {
          type: "choice",
          choice: "implement",
          probabilities: { implement: 0.9 },
          confidence: 0.9,
        },
        is_clear: { type: "noul", noul: 0.8 },
      },
    },
    usage: null,
    latencyMs: 1,
  };
}

/**
 * Builds a provider reply.
 * @returns {object} Mock response.
 */
function providerReply() {
  return {
    status: 200,
    body: {
      choices: [{ message: { content: "ok" } }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    },
    usage: { tokensIn: 1, tokensOut: 1, costUsd: null },
    latencyMs: 5,
  };
}

describe("rerank", () => {
  let tmpDir;
  let settingsDb;
  let usageDb;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-rerank-"));
    settingsDb = openEntity("settings", path.join(tmpDir, "settings.db"));
    usageDb = openEntity("usage", path.join(tmpDir, "usage.db"));

    // Two entries in one pool: gpt-4 first, gpt-4o second.
    insertPool(settingsDb, "implement", "gpt-4", "openai", "acct-1", 0);
    insertPool(settingsDb, "implement", "gpt-4o", "openai", "acct-2", 1);

    const config = {
      server: {
        surfPort: 0,
        classPort: 11401,
        gatewayPort: 9091,
        host: "127.0.0.1",
      },
      storage: { dbPath: path.join(tmpDir, "ollasieve.db") },
      class: {
        tev1Endpoint: "http://127.0.0.1:11433/v1/systemone",
        tev1Model: "tev1:0.8b",
        categories: ["trivial", "research", "implement", "hard_reasoning"],
        confidenceThreshold: 0.6,
        fallbackCategory: "implement",
      },
    };

    const adapter = new MockAdapter([
      classifyReply(),
      providerReply(),
      classifyReply(),
      providerReply(),
    ]);

    const app = createSurfApp(
      config,
      adapter,
      { settings: settingsDb, usage: usageDb },
      { debug: false }
    );

    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.on("listening", r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    if (server) server.close();
    closeDatabase(settingsDb);
    closeDatabase(usageDb);

    try {
      fs.rmSync(tmpDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 50,
      });
    } catch (_) {
      /* temp cleanup is best effort */
    }
  });

  /** Sends one chat completion. */
  async function ask() {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "do it" }] }),
    });

    assert.equal(res.status, 200);
  }

  /** Returns the model of the most recent usage event. */
  function lastModel() {
    return usageDb
      .prepare("SELECT model FROM usage_events ORDER BY id DESC LIMIT 1")
      .get().model;
  }

  test("the next request follows the new rank", async () => {
    await ask();
    assert.equal(lastModel(), "gpt-4");

    const gpt4o = getPools(settingsDb).find(
      (entry) => entry.model === "gpt-4o"
    );

    updatePoolRank(settingsDb, gpt4o.id, -1);

    await ask();
    assert.equal(lastModel(), "gpt-4o");
  });
});
