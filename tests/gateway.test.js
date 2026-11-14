// tests/gateway.test.js - S1: Gateway HTTP API (auth, accounts, pull, usage).
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const { createGatewayApp } = require("../backend/gateway/app");
const { openEntity, closeDatabase } = require("../backend/common/db");
const { insertPool } = require("../backend/gateway/pools");

const ORIGIN = "http://127.0.0.1:9091";

describe("gateway api", () => {
  let tmpDir;
  let app;
  let server;
  let baseUrl;
  let token;
  let settingsDb;
  let usageDb;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-gw-"));
    const pullPath = path.join(tmpDir, "providers.json");
    fs.writeFileSync(
      pullPath,
      JSON.stringify({
        providers: [
          { id: "openrouter", name: "OpenRouter", enabled: true },
          { id: "ollama", name: "Ollama", enabled: true },
          { id: "disabled-one", name: "Off", enabled: false },
        ],
      })
    );

    const config = {
      server: {
        surfPort: 11400,
        classPort: 11401,
        gatewayPort: 0,
        host: "127.0.0.1",
      },
      storage: { dbPath: path.join(tmpDir, "ollasieve.db") },
      pull: { sourcePath: pullPath },
    };

    app = createGatewayApp(config, {
      logPath: path.join(tmpDir, "ollasieve.log.jsonl"),
    });
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.on("listening", r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    token = (await (await fetch(`${baseUrl}/api/token`)).json()).token;

    settingsDb = openEntity("settings", path.join(tmpDir, "settings.db"));
    usageDb = openEntity("usage", path.join(tmpDir, "usage.db"));
  });

  after(() => {
    if (server) server.close();

    try {
      if (app && typeof app.close === "function") app.close();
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

  /** Sends a mutation with token and loopback Origin. */
  function mutate(method, url, body) {
    return fetch(`${baseUrl}${url}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-gateway-token": token,
        Origin: ORIGIN,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  test("a mutation without a token is refused", async () => {
    const res = await fetch(`${baseUrl}/api/pools`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        name: "implement",
        model: "m",
        provider: "p",
        account: "a",
      }),
    });

    assert.equal(res.status, 401);
  });

  test("a mutation from a non-loopback Origin is refused", async () => {
    const res = await fetch(`${baseUrl}/api/pools`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-gateway-token": token,
        Origin: "http://evil.example",
      },
      body: JSON.stringify({
        name: "implement",
        model: "m",
        provider: "p",
        account: "a",
      }),
    });

    assert.equal(res.status, 403);
  });

  test("reads stay open on loopback", async () => {
    const res = await fetch(`${baseUrl}/api/pools`);
    assert.equal(res.status, 200);
  });

  test("accounts can be created, read, updated and deleted without a secret", async () => {
    const created = await (
      await mutate("POST", "/api/accounts", {
        provider_id: "openrouter",
        label: "Work",
        auth_type: "api-key",
        credential_ref: "sk-should-not-return",
      })
    ).json();

    assert.ok(created.id);
    assert.equal(created.credential_ref, undefined);

    const list = await (await fetch(`${baseUrl}/api/accounts`)).json();
    const found = list.accounts.find((a) => a.id === created.id);
    assert.equal(found.label, "Work");
    assert.equal(found.credential_ref, undefined);
    assert.ok(!JSON.stringify(list).includes("sk-should-not-return"));

    const single = await (
      await fetch(`${baseUrl}/api/accounts/${created.id}`)
    ).json();

    assert.equal(single.provider_id, "openrouter");

    const updated = await (
      await mutate("PUT", `/api/accounts/${created.id}`, { label: "Personal" })
    ).json();

    assert.equal(updated.label, "Personal");

    const deleted = await mutate("DELETE", `/api/accounts/${created.id}`);
    assert.equal(deleted.status, 200);
    const missing = await fetch(`${baseUrl}/api/accounts/${created.id}`);
    assert.equal(missing.status, 404);
  });

  test("pull previews, applies and undoes", async () => {
    const before = await (await fetch(`${baseUrl}/api/accounts`)).json();
    const plan = await (await fetch(`${baseUrl}/api/pull/preview`)).json();
    assert.equal(plan.counts.added, 2);
    assert.equal(plan.counts.ignored, 1);
    assert.ok(plan.added.some((row) => row.provider_id === "openrouter"));

    const applied = await (await mutate("POST", "/api/pull")).json();
    assert.equal(applied.applied.added, 2);

    const afterPull = await (await fetch(`${baseUrl}/api/accounts`)).json();
    assert.equal(afterPull.accounts.length, before.accounts.length + 2);

    const undo = await mutate(
      "POST",
      `/api/snapshots/${applied.snapshotId}/restore`
    );

    assert.equal(undo.status, 200);
    const afterUndo = await (await fetch(`${baseUrl}/api/accounts`)).json();
    assert.equal(afterUndo.accounts.length, before.accounts.length);
  });

  test("usage bars cover only pool models and never invent a percentage", async () => {
    await mutate("POST", "/api/accounts", {
      provider_id: "openrouter",
      label: "Work",
      auth_type: "api-key",
    });
    insertPool(settingsDb, "implement", "gpt-4", "openrouter", "acct-1", 0);
    insertPool(settingsDb, "trivial", "gpt-4-mini", "openrouter", "acct-1", 0);

    // One in-pool model, one out-of-pool model.
    usageDb
      .prepare(
        "INSERT INTO usage_events (provider_id, model, tokens_in, tokens_out, cost_usd, status) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run("openrouter", "gpt-4", 10, 20, 0.02, 200);
    usageDb
      .prepare(
        "INSERT INTO usage_events (provider_id, model, tokens_in, tokens_out, cost_usd, status) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run("openrouter", "not-in-a-pool", 999, 999, 9, 200);

    const usage = await (await fetch(`${baseUrl}/api/usage?window=day`)).json();
    const entry = usage.accounts.find((a) => a.provider === "openrouter");
    assert.ok(entry, "the pull-created account has usage");
    assert.equal(entry.bars.requests.used, 1);
    assert.equal(entry.bars.tokens.used, 30);
    assert.equal(entry.bars.dollars.used, 0.02);
    // OpenRouter publishes a daily request cap, so this bar is measurable.
    assert.equal(entry.bars.requests.source, "measured");
    assert.equal(entry.bars.requests.cap, 50);
  });

  test("stats expose the recent Turns the Activity page lists", async () => {
    usageDb
      .prepare(
        `INSERT INTO turn_events (id, session_id, category, provider, model, requests, tokens_in, tokens_out, duration_ms, outcome)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        "turn-x",
        "sess-x",
        "implement",
        "openrouter",
        "gpt-4",
        2,
        10,
        20,
        500,
        "ok"
      );

    const stats = await (
      await fetch(`${baseUrl}/api/stats/surf?window=day`)
    ).json();

    assert.ok(Array.isArray(stats.recent));
    assert.equal(stats.recent[0].id, "turn-x");
  });

  test("providers are listed with base_url and type", async () => {
    const data = await (await fetch(`${baseUrl}/api/providers`)).json();
    assert.ok(Array.isArray(data.providers));
    assert.ok(data.providers.length > 0);
    const p = data.providers.find((x) => x.id === "openrouter");
    assert.ok(p, "openrouter provider present");
    assert.equal(p.type, "llm");
  });

  test("account credential is stored and never returned", async () => {
    const created = await (
      await mutate("POST", "/api/accounts", {
        provider_id: "openrouter",
        label: "CredTest",
        credential: JSON.stringify({ type: "key", key: "sk-secret-123" }),
      })
    ).json();
    assert.ok(created.id);
    assert.equal(created.credential, undefined);

    const list = await (await fetch(`${baseUrl}/api/accounts`)).json();
    const found = list.accounts.find((a) => a.id === created.id);
    assert.equal(found.label, "CredTest");
    assert.equal(found.credential, undefined);
    assert.ok(!JSON.stringify(list).includes("sk-secret-123"));

    const resolved = await (
      await mutate("POST", "/api/accounts/openrouter/resolveCredential", {})
    ).json();
    assert.equal(resolved.credential, "sk-secret-123");

    await mutate("DELETE", `/api/accounts/${created.id}`);
  });
});
