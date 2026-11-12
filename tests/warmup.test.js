// tests/warmup.test.js - Classifier warm-up loop tests.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const {
  startClassWarmup,
  buildWarmupRequest,
  WARMUP_QUESTION,
} = require("../backend/class/warmup");

const { MockAdapter } = require("../backend/common/adapter");

/**
 * Collects logger events from an injected sink.
 *
 * @returns {{events: object[], sink: Function}} Collected events plus sink.
 */
function collector() {
  const events = [];

  return { events, sink: (event) => events.push(event) };
}

const CONFIG = {
  class: {
    tev1Endpoint: "http://127.0.0.1:11433/v1/systemone",
    tev1Model: "tev1:0.8b",
    warmupEnabled: true,
    warmupIntervalMs: 60000,
  },
};

describe("warmup", () => {
  test("buildWarmupRequest targets the configured tev1 endpoint and model", () => {
    const request = buildWarmupRequest(CONFIG);
    assert.equal(request.method, "POST");
    assert.equal(request.url, CONFIG.class.tev1Endpoint);
    assert.equal(request.body.model, "tev1:0.8b");
    assert.deepEqual(request.body.state, WARMUP_QUESTION.state);
    assert.ok(request.body.questions.warmup);
  });

  test("startClassWarmup pings once on start and logs a warm line", async () => {
    const { events, sink } = collector();
    const adapter = new MockAdapter([{ status: 200, body: {} }]);
    const handle = startClassWarmup(CONFIG, adapter, { sink });
    await new Promise((resolve) => setImmediate(resolve));
    handle.stop();

    assert.equal(adapter.callCount, 1);
    const line = events.find((e) => e.type === "classifier_warmup");
    assert.ok(line, "warm-up event emitted");
    assert.match(line.message, /tev1 warm/);
  });

  test("startClassWarmup logs a failure without throwing", async () => {
    const { events, sink } = collector();
    const adapter = new MockAdapter([{ status: 503, body: {} }]);
    const handle = startClassWarmup(CONFIG, adapter, { sink });
    await new Promise((resolve) => setImmediate(resolve));
    handle.stop();

    const line = events.find((e) => e.type === "classifier_warmup");
    assert.ok(line, "warm-up event emitted");
    assert.equal(line.level, "warn");
    assert.match(line.message, /status 503/);
  });

  test("startClassWarmup does nothing when disabled", async () => {
    const adapter = new MockAdapter([{ status: 200, body: {} }]);

    const handle = startClassWarmup(
      { class: { ...CONFIG.class, warmupEnabled: false } },
      adapter
    );

    await new Promise((resolve) => setImmediate(resolve));
    handle.stop();
    assert.equal(adapter.callCount, 0);
  });

  test("interval pings again while running", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const adapter = new MockAdapter([{ status: 200, body: {} }]);
    const handle = startClassWarmup(CONFIG, adapter);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(adapter.callCount, 1);

    t.mock.timers.tick(60000);
    await new Promise((resolve) => setImmediate(resolve));
    handle.stop();
    assert.equal(adapter.callCount, 2);
  });
});
