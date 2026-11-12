// tests/turns.test.js - Turn identity, the Turn ledger and the stats endpoint.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const { openEntity, closeDatabase } = require("../backend/common/db");
const { createSurfApp } = require("../backend/surf/app");
const { createGatewayApp } = require("../backend/gateway/app");
const { MockAdapter } = require("../backend/common/adapter");
const { insertPool } = require("../backend/gateway/pools");

/**
 * Builds a provider-shaped MockAdapter reply.
 * @param {number} tokensIn - Prompt tokens.
 * @param {number} tokensOut - Completion tokens.
 * @returns {object} Mock response.
 */
function providerReply(tokensIn, tokensOut) {
  return {
    status: 200,
    body: {
      choices: [{ message: { content: "ok" } }],
      usage: { prompt_tokens: tokensIn, completion_tokens: tokensOut },
    },
    usage: { tokensIn, tokensOut, costUsd: 0.01 },
    latencyMs: 5,
  };
}

describe("turns", () => {
  let tmpDir;
  let settingsDb;
  let usageDb;
  let surfServer;
  let gatewayServer;
  let gatewayApp;
  let surfUrl;
  let gatewayUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-turns-"));
    settingsDb = openEntity("settings", path.join(tmpDir, "settings.db"));
    usageDb = openEntity("usage", path.join(tmpDir, "usage.db"));
    insertPool(settingsDb, "implement", "gpt-4", "openai", "acct-1", 0);

    const config = {
      server: {
        surfPort: 0,
        classPort: 11401,
        gatewayPort: 0,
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

    // Two classification replies (one per surf request) then provider replies.
    const adapter = new MockAdapter([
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
        },
        usage: null,
        latencyMs: 1,
      },
      providerReply(5, 10),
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
        },
        usage: null,
        latencyMs: 1,
      },
      providerReply(7, 11),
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
        },
        usage: null,
        latencyMs: 1,
      },
      providerReply(3, 4),
    ]);

    const surfApp = createSurfApp(
      config,
      adapter,
      { settings: settingsDb, usage: usageDb },
      { debug: false }
    );

    surfServer = surfApp.listen(0, "127.0.0.1");
    await new Promise((r) => surfServer.on("listening", r));
    surfUrl = `http://127.0.0.1:${surfServer.address().port}`;

    gatewayApp = createGatewayApp(config, { debug: false });
    gatewayServer = gatewayApp.listen(0, "127.0.0.1");
    await new Promise((r) => gatewayServer.on("listening", r));
    gatewayUrl = `http://127.0.0.1:${gatewayServer.address().port}`;
  });

  after(() => {
    if (surfServer) surfServer.close();

    if (gatewayServer) gatewayServer.close();

    try {
      if (gatewayApp && typeof gatewayApp.close === "function")
        gatewayApp.close();
    } catch (_) {
      /* best effort */
    }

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

  /** Sends one chat completion with optional session headers. */
  async function ask(headers = {}) {
    const res = await fetch(`${surfUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ messages: [{ role: "user", content: "do it" }] }),
    });

    assert.equal(res.status, 200);

    return res;
  }

  test("requests from one agent session group into one Turn", async () => {
    await ask({ "x-opencode-session-id": "sess-a" });
    await ask({ "x-opencode-session-id": "sess-a" });

    const turns = usageDb
      .prepare("SELECT * FROM turn_events WHERE id = ?")
      .all("sess-a");

    assert.equal(turns.length, 1);
    assert.equal(turns[0].requests, 2);
    assert.equal(turns[0].session_id, "sess-a");
    assert.ok(turns[0].tokens_in >= 12);
    assert.ok(turns[0].tokens_out >= 21);
    assert.equal(turns[0].outcome, "ok");
  });

  test("each usage event carries Turn, Request and session ids", async () => {
    const rows = usageDb
      .prepare("SELECT * FROM usage_events WHERE session_id = ?")
      .all("sess-a");

    assert.equal(rows.length, 2);

    for (const row of rows) {
      assert.equal(row.turn_id, "sess-a");
      assert.ok(row.request_id, "request id is stored");
      assert.equal(row.is_sub_agent, 0);
    }
  });

  test("without a session header each Request is its own Turn", async () => {
    await ask();

    const before = usageDb
      .prepare("SELECT COUNT(*) AS n FROM turn_events")
      .get().n;

    await ask();

    const after = usageDb
      .prepare("SELECT COUNT(*) AS n FROM turn_events")
      .get().n;

    assert.equal(after, before + 1);

    const anonymous = usageDb
      .prepare("SELECT COUNT(*) AS n FROM turn_events WHERE session_id IS NULL")
      .get().n;

    assert.equal(anonymous, 2);
  });

  test("stats endpoint reports surf Turns and Requests", async () => {
    const res = await fetch(`${gatewayUrl}/api/stats/surf?window=day`);
    assert.equal(res.status, 200);
    const stats = await res.json();
    assert.equal(stats.component, "surf");
    // One session Turn holding two Requests, plus two anonymous Turns.
    assert.equal(stats.turns, 3);
    assert.equal(stats.requests, 4);
    assert.ok(stats.categories.some((c) => c.category === "implement"));
  });

  test("stats endpoint reports class classifications", async () => {
    usageDb
      .prepare(
        "INSERT INTO class_events (category, confidence, latency_ms, ts) VALUES (?, ?, ?, datetime('now'))"
      )
      .run("implement", 0.9, 600);
    const res = await fetch(`${gatewayUrl}/api/stats/class?window=day`);
    assert.equal(res.status, 200);
    const stats = await res.json();
    assert.equal(stats.component, "class");
    assert.equal(stats.classifications, 1);
    assert.equal(stats.avgConfidence, 0.9);
    assert.equal(stats.avgLatencyMs, 600);
  });

  test("an existing usage database migrates without data loss", () => {
    const legacyPath = path.join(tmpDir, "legacy-usage.db");
    const Database = require("better-sqlite3");
    const legacy = new Database(legacyPath);
    legacy.exec(`
      CREATE TABLE meta (entity TEXT PRIMARY KEY, version INTEGER NOT NULL);
      INSERT INTO meta (entity, version) VALUES ('usage', 1);
      CREATE TABLE usage_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider_id TEXT NOT NULL,
        model TEXT,
        tokens_in INTEGER DEFAULT 0,
        tokens_out INTEGER DEFAULT 0,
        cost_usd REAL DEFAULT 0,
        status INTEGER,
        latency_ms INTEGER,
        ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
      );
      INSERT INTO usage_events (provider_id, model, tokens_in, tokens_out, status)
      VALUES ('openai', 'gpt-4', 1, 2, 200);
    `);
    legacy.close();

    const migrated = openEntity("usage", legacyPath);
    const row = migrated.prepare("SELECT * FROM usage_events").get();
    assert.equal(row.provider_id, "openai");
    assert.equal(row.tokens_in, 1);
    assert.equal(row.turn_id, null);

    const columns = migrated
      .prepare("PRAGMA table_info(usage_events)")
      .all()
      .map((c) => c.name);

    for (const col of ["turn_id", "request_id", "session_id", "is_sub_agent"]) {
      assert.ok(columns.includes(col), `migrated usage_events has ${col}`);
    }

    const version = migrated
      .prepare("SELECT version FROM meta WHERE entity = 'usage'")
      .get();

    assert.equal(version.version, 2);
    closeDatabase(migrated);
  });
});
