// tests/classifier.test.js - Deep module classification tests.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const { classify } = require("../backend/class/classifier");
const { MockAdapter } = require("../backend/common/adapter");

const CONFIG = {
  server: { classPort: 11401 },
  class: {
    tev1Endpoint: "http://127.0.0.1:11433/v1/systemone",
    tev1Model: "tev1:0.8b",
    categories: ["trivial", "research", "implement", "hard_reasoning"],
    confidenceThreshold: 0.6,
    fallbackCategory: "implement",
  },
};

describe("classifier", () => {
  test("parses tev1 native response shape", async () => {
    const adapter = new MockAdapter([
      {
        status: 200,
        body: {
          answers: {
            intent_category: {
              type: "choice",
              choice: "research",
              probabilities: { research: 0.9, implement: 0.1 },
              confidence: 0.9,
            },
            is_clear: { type: "noul", noul: 0.8 },
          },
          usage: { input_tokens: 10, output_tokens: 0 },
        },
        usage: null,
        latencyMs: 0,
      },
    ]);

    const reply = await classify(
      "explain foo",
      "research",
      {},
      CONFIG,
      adapter
    );

    assert.equal(reply.category, "research");
    assert.equal(reply.confidence, 0.9);
    assert.equal(reply.low_confidence, false);
    assert.deepEqual(reply.probabilities, { research: 0.9, implement: 0.1 });
  });

  test("parses OpenAI-compat response shape", async () => {
    const adapter = new MockAdapter([
      {
        status: 200,
        body: {
          choices: [
            {
              choice: "implement",
              probabilities: { implement: 0.7 },
              confidence: 0.7,
              is_clear: 0.6,
            },
          ],
          usage: { input_tokens: 5, output_tokens: 0 },
        },
        usage: null,
        latencyMs: 0,
      },
    ]);

    const reply = await classify(
      "add a function",
      "implement",
      {},
      CONFIG,
      adapter
    );

    assert.equal(reply.category, "implement");
    assert.equal(reply.confidence, 0.7);
    assert.equal(reply.low_confidence, false);
  });

  test("parses flat legacy response shape", async () => {
    const adapter = new MockAdapter([
      {
        status: 200,
        body: {
          intent_category: "trivial",
          intent_category_probabilities: { trivial: 1.0 },
          confidence: 0.95,
          is_clear: 0.9,
          usage: { input_tokens: 3, output_tokens: 0 },
        },
        usage: null,
        latencyMs: 0,
      },
    ]);

    const reply = await classify("rename x", "trivial", {}, CONFIG, adapter);
    assert.equal(reply.category, "trivial");
    assert.equal(reply.confidence, 0.95);
    assert.equal(reply.low_confidence, false);
  });

  test("applies confidence gating to fallback", async () => {
    const adapter = new MockAdapter([
      {
        status: 200,
        body: {
          answers: {
            intent_category: {
              choice: "research",
              probabilities: {},
              confidence: 0.3,
            },
            is_clear: { noul: 0.2 },
          },
          usage: null,
        },
        usage: null,
        latencyMs: 0,
      },
    ]);

    const reply = await classify("ambiguous", "implement", {}, CONFIG, adapter);
    assert.equal(reply.category, "implement");
    assert.equal(reply.low_confidence, true);
  });

  test("forwards OpenChamber pass-through payload", async () => {
    const adapter = new MockAdapter([
      {
        status: 200,
        body: {
          answers: {
            probe: {
              choice: "blue",
              probabilities: { blue: 0.9 },
              confidence: 0.8,
            },
          },
          usage: { input_tokens: 1, output_tokens: 0 },
        },
        usage: null,
        latencyMs: 0,
      },
    ]);

    const body = {
      state: { request: "Which colour?", action: "implement" },
      questions: { probe: { type: "choice", criteria: { blue: "A colour" } } },
      model: "auto",
    };

    const reply = await classify(
      "Which colour?",
      "implement",
      body,
      CONFIG,
      adapter
    );

    assert.equal(reply.category, "blue");
  });

  test("throws 503 when tev1 unavailable", async () => {
    // force failure via an adapter that throws
    const throwing = {
      async call() {
        throw new Error("boom");
      },
    };

    await assert.rejects(
      () => classify("x", "implement", {}, CONFIG, throwing),
      (err) => err.status === 503 && /unavailable/i.test(err.message)
    );
  });

  test("throws on non-200 tev1 response", async () => {
    const adapter = new MockAdapter([
      { status: 429, body: { error: "rate" }, usage: null, latencyMs: 0 },
    ]);

    await assert.rejects(
      () => classify("x", "implement", {}, CONFIG, adapter),
      (err) => err.status === 429
    );
  });
});
