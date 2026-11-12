// tests/adapter.test.js - Provider adapter tests.
const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const {
  ProviderAdapter,
  MockAdapter,
  RealAdapter,
} = require("../backend/common/adapter");

describe("adapter", () => {
  describe("ProviderAdapter (base interface)", () => {
    test("base class throws on call", async () => {
      const adapter = new ProviderAdapter();
      await assert.rejects(() => adapter.call({}), {
        message: /Not implemented/,
      });
    });
  });

  describe("MockAdapter", () => {
    test("returns configured canned response on first call", async () => {
      const adapter = new MockAdapter([
        {
          status: 200,
          body: { choices: [{ message: { content: "hi" } }] },
          usage: { tokensIn: 5, tokensOut: 10 },
          latencyMs: 42,
        },
      ]);

      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, { choices: [{ message: { content: "hi" } }] });
      assert.deepEqual(res.usage, { tokensIn: 5, tokensOut: 10 });
      assert.equal(res.latencyMs, 42);
    });

    test("returns successive responses for successive calls", async () => {
      const adapter = new MockAdapter([
        {
          status: 200,
          body: { choices: [{ message: { content: "first" } }] },
          usage: null,
          latencyMs: 0,
        },
        {
          status: 200,
          body: { choices: [{ message: { content: "second" } }] },
          usage: { tokensIn: 1, tokensOut: 2 },
          latencyMs: 10,
        },
      ]);

      const r1 = await adapter.call({ url: "http://example.com" });
      const r2 = await adapter.call({ url: "http://example.com" });
      assert.equal(r1.body.choices[0].message.content, "first");
      assert.equal(r2.body.choices[0].message.content, "second");
      assert.equal(adapter.callCount, 2);
    });

    test("falls back to default when no responses configured", async () => {
      const adapter = new MockAdapter([]);
      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 200);
      assert.equal(adapter.callCount, 1);
    });

    test("simulates error status codes", async () => {
      const adapter = new MockAdapter([
        {
          status: 429,
          body: { error: { message: "rate limited" } },
          headers: { "retry-after": "60" },
          usage: null,
          latencyMs: 50,
        },
      ]);

      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 429);
    });

    test("returns headers on the response object", async () => {
      const adapter = new MockAdapter([
        {
          status: 429,
          body: { error: { message: "rate limited" } },
          headers: { "retry-after": "60" },
          usage: null,
          latencyMs: 50,
        },
      ]);

      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 429);
      assert.deepEqual(res.headers, { "retry-after": "60" });
    });

    test("defaults headers to an empty object", async () => {
      const adapter = new MockAdapter([
        {
          status: 200,
          body: { choices: [{ message: { content: "hi" } }] },
        },
      ]);

      const res = await adapter.call({ url: "http://example.com" });
      assert.deepEqual(res.headers, {});
    });
  });

  describe("RealAdapter returns status on non-2xx (does not throw)", () => {
    let fetchSpy;
    beforeEach(() => {
      fetchSpy = globalThis.fetch;
    });
    afterEach(() => {
      globalThis.fetch = fetchSpy;
    });

    test("returns 429 with status, headers, body without throwing", async () => {
      globalThis.fetch = async () => ({
        status: 429,
        headers: new Headers({
          "content-type": "application/json",
          "retry-after": "30",
        }),
        json: async () => ({ error: { message: "rate limited" } }),
        text: async () => "",
      });
      const adapter = new RealAdapter();
      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 429);
      assert.deepEqual(res.headers, {
        "content-type": "application/json",
        "retry-after": "30",
      });
      assert.deepEqual(res.body, { error: { message: "rate limited" } });
    });

    test("returns 403 with status and headers", async () => {
      globalThis.fetch = async () => ({
        status: 403,
        headers: new Headers({
          "content-type": "application/json",
          content: "application/json",
        }),
        json: async () => ({ detail: "forbidden" }),
        text: async () => "",
      });
      const adapter = new RealAdapter();
      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 403);
      assert.deepEqual(res.headers, {
        "content-type": "application/json",
        content: "application/json",
      });
    });

    test("returns 5xx with usage parsed from body when present", async () => {
      globalThis.fetch = async () => ({
        status: 503,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          error: "service unavailable",
          usage: { prompt_tokens: 5, completion_tokens: 10 },
        }),
        text: async () => "",
      });
      const adapter = new RealAdapter();
      const res = await adapter.call({ url: "http://example.com" });
      assert.equal(res.status, 503);
      assert.deepEqual(res.usage, {
        tokensIn: 5,
        tokensOut: 10,
        costUsd: null,
      });
    });

    test("only throws on network failure, not on 4xx/5xx", async () => {
      let callCount = 0;
      globalThis.fetch = async () => {
        callCount++;
        throw new TypeError("fetch failed");
      };

      const adapter = new RealAdapter();
      await assert.rejects(() => adapter.call({ url: "http://example.com" }), {
        message: /fetch failed/,
      });
      assert.equal(callCount, 1);
    });
  });

  describe("RealAdapter stats", () => {
    test("tracks call count and errors", () => {
      const adapter = new RealAdapter();
      assert.equal(adapter.stats.calls, 0);
      assert.equal(adapter.stats.errors, 0);
    });
  });
});
