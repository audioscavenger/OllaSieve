// tests/surf.test.js - OllaSurf proxy routing tests.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");
// http not needed

const { openEntity, closeDatabase } = require("../backend/common/db");
const { createSurfApp } = require("../backend/surf/app");
const { MockAdapter } = require("../backend/adapters/adapter");
const { insertPool } = require("../backend/gateway/pools");

describe("surf", () => {
  let tmpDir;
  let settingsDb;
  let usageDb;
  let app;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-surf-"));
    const settingsPath = path.join(tmpDir, "settings.db");
    const usagePath = path.join(tmpDir, "usage.db");
    settingsDb = openEntity("settings", settingsPath);
    usageDb = openEntity("usage", usagePath);

    // Insert a pool entry
    insertPool(settingsDb, "implement", "gpt-4", "openai", "acct-1", 0);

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
      // Classification response (tev1 shape)
      {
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
          usage: { input_tokens: 10, output_tokens: 0 },
        },
        usage: null,
        latencyMs: 0,
      },
      // Provider response (OpenAI shape)
      {
        status: 200,
        body: {
          choices: [{ message: { content: "Hello!" } }],
          usage: { prompt_tokens: 5, completion_tokens: 10 },
        },
        usage: { tokensIn: 5, tokensOut: 10, costUsd: null },
        latencyMs: 50,
      },
    ]);

    app = createSurfApp(
      config,
      adapter,
      { settings: settingsDb, usage: usageDb },
      { debug: false }
    );

    server = app.listen(0, "127.0.0.1", () => {});
    await new Promise((resolve) => server.on("listening", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(() => {
    if (server) server.close();
    closeDatabase(settingsDb);
    closeDatabase(usageDb);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test("request returns a provider response end to end", async () => {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "implement a function" }],
      }),
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.ok(body.choices);
  });

  test("usage recorded per request", async () => {
    const rows = usageDb.prepare("SELECT * FROM usage_events").all();
    assert.ok(rows.length > 0);
  });
});
