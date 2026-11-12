// tests/logs.test.js - log buffer, redaction, cursor resume and the SSE stream.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const { createGatewayApp } = require("../backend/gateway/app");
const { createLogger } = require("../backend/common/logger");
const buffer = require("../backend/common/log-buffer");

describe("logs", () => {
  let tmpDir;
  let app;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-logs-"));

    const config = {
      server: {
        surfPort: 11400,
        classPort: 11401,
        gatewayPort: 0,
        host: "127.0.0.1",
      },
      storage: { dbPath: path.join(tmpDir, "ollasieve.db") },
    };

    app = createGatewayApp(config, {
      debug: false,
      logPath: path.join(tmpDir, "ollasieve.log.jsonl"),
    });
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.on("listening", r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    if (server) server.close();

    try {
      if (app && typeof app.close === "function") app.close();
    } catch (_) {
      /* best effort */
    }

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

  /** Builds a logger writing into the temp dir. */
  function testLogger(service = "OllaSurf") {
    return createLogger(service, {
      logPath: path.join(tmpDir, `${service}.log.jsonl`),
    });
  }

  test("a poll resumes after a cursor", async () => {
    buffer.reset();
    const log = testLogger();
    log.log("prompt_sent", "first", { requestId: "r1" });
    log.log("prompt_sent", "second", { requestId: "r2" });

    const first = await (await fetch(`${baseUrl}/api/logs?since=0`)).json();
    assert.equal(first.events.length, 2);
    const cursor = first.cursor;
    assert.ok(cursor >= 2);

    log.log("prompt_sent", "third", { requestId: "r3" });

    const second = await (
      await fetch(`${baseUrl}/api/logs?since=${cursor}`)
    ).json();

    assert.equal(second.events.length, 1);
    assert.equal(second.events[0].message, "third");
  });

  test("secret headers are redacted before an event leaves the process", async () => {
    buffer.reset();
    const log = testLogger("OllaClass");
    log.log("provider_attempt", "attempt", {
      requestId: "r9",
      headersSent: {
        authorization: "Bearer sk-super-secret",
        "x-api-key": "sk-live-123",
        "x-gateway-token": "gw-token-value",
        "content-type": "application/json",
      },
      headersReceived: { cookie: "session=abc", "x-request-id": "ok" },
    });

    const body = await (await fetch(`${baseUrl}/api/logs?since=0`)).json();
    const serialised = JSON.stringify(body);

    for (const secret of [
      "sk-super-secret",
      "sk-live-123",
      "gw-token-value",
      "session=abc",
    ]) {
      assert.ok(
        !serialised.includes(secret),
        `response must not contain ${secret}`
      );
    }

    const event = body.events[0];
    assert.equal(event.headersSent.authorization, "[redacted]");
    assert.equal(event.headersSent["x-api-key"], "[redacted]");
    assert.equal(event.headersSent["content-type"], "application/json");
    assert.equal(event.headersReceived.cookie, "[redacted]");
    assert.equal(event.headersReceived["x-request-id"], "ok");
  });

  test("events carry the live-panel fields", async () => {
    buffer.reset();
    const log = testLogger();
    log.log("request_summary", "summary", {
      requestId: "r1",
      turnId: "t1",
      sessionId: "s1",
      category: "implement",
      provider: "openai",
      model: "gpt-4",
      tokensIn: 5,
      tokensOut: 7,
      latencyMs: 120,
      prompt: "do it",
      body: { model: "gpt-4" },
    });

    const { events } = await (
      await fetch(`${baseUrl}/api/logs?since=0`)
    ).json();

    const e = events[0];

    for (const key of [
      "id",
      "ts",
      "level",
      "service",
      "type",
      "category",
      "turnId",
      "requestId",
      "sessionId",
      "message",
      "provider",
      "model",
      "tokensIn",
      "tokensOut",
      "costUsd",
      "latencyMs",
      "prompt",
      "body",
      "headersSent",
      "headersReceived",
    ]) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(e, key),
        `event has ${key}`
      );
    }

    assert.equal(e.turnId, "t1");
    assert.equal(e.tokensIn, 5);
  });

  test("the stream delivers new events as they happen", async () => {
    buffer.reset();
    const controller = new AbortController();

    const res = await fetch(`${baseUrl}/api/logs/stream?since=0`, {
      signal: controller.signal,
    });

    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/event-stream/);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    setTimeout(() => {
      testLogger().log("prompt_sent", "streamed", { requestId: "r-stream" });
    }, 50);

    let text = "";
    const deadline = Date.now() + 3000;

    while (Date.now() < deadline && !text.includes("streamed")) {
      const { value, done } = await reader.read();

      if (done) break;
      text += decoder.decode(value, { stream: true });
    }

    controller.abort();
    assert.match(text, /event: log/);
    assert.match(text, /streamed/);
  });

  test("the buffer is bounded", () => {
    buffer.reset();
    const log = testLogger();

    for (let i = 0; i < buffer.BUFFER_LIMIT + 25; i += 1) {
      log.log("noise", `event ${i}`);
    }

    const events = buffer.getEvents(0, buffer.BUFFER_LIMIT + 100);
    assert.equal(events.length, buffer.BUFFER_LIMIT);
    assert.match(events[events.length - 1].message, /event \d+$/);
    assert.ok(!events.some((e) => e.message === "event 0"));
  });
});
