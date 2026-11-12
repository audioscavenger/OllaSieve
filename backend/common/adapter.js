/*
 * backend/adapter.js - Provider client adapters for OllaSieve.
 *
 * Defines the adapter seam (ProviderAdapter) and its two implementations:
 *   MockAdapter - deterministic test double
 *   RealAdapter - production fetch() implementation
 *
 * Consumers (class-server, tests) import from here:
 *
 *   const { ProviderAdapter, MockAdapter, RealAdapter } = require('./backend/adapter');
 */

/**
 * Abstract base class for all provider adapters.
 * Subclasses must implement call() to perform the actual HTTP request.
 */
class ProviderAdapter {
  /**
   * Makes an HTTP call to an upstream provider.
   *
   * @param {object} request - Request descriptor.
   * @param {string} request.method - HTTP method (default POST).
   * @param {string} request.url - Full URL including path.
   * @param {object} request.headers - HTTP headers (Authorization, etc.).
   * @param {object} [request.body] - Request body (JSON-serialized).
   * @returns {Promise<{status: number, body: any, headers: object, usage: object|null, latencyMs: number}>}
   * @throws {Error} On network failure or timeout (caller handles retries).
   */
  async call(_request) {
    throw new Error("Not implemented: extend ProviderAdapter");
  }
}

/**
 * Mock provider adapter for deterministic testing.
 */
class MockAdapter extends ProviderAdapter {
  /**
   * @param {Array<object>} [responses=[]] - Pre-canned responses to return in sequence.
   */
  constructor(responses = []) {
    super();
    this.responses = responses;
    this.callCount = 0;
  }

  /**
   * Returns the next canned response (or default) and increments callCount.
   *
   * @param {object} request - Request descriptor (ignored, but accepted for interface compat).
   * @returns {Promise<{status: number, body: any, headers: object, usage: object|null, latencyMs: number}>}
   */
  async call(_request) {
    this.callCount++;

    const defaultResponse = {
      status: 200,
      body: { choices: [{ message: { content: "" } }], usage: null },
      headers: {},
      usage: null,
      latencyMs: 0,
    };

    const response =
      this.responses[this.callCount - 1] ||
      this.responses[0] ||
      defaultResponse;

    // Ensure headers exists on response
    const merged = { ...defaultResponse, ...response };

    return {
      status: merged.status,
      body: merged.body,
      headers: merged.headers,
      usage: merged.usage,
      latencyMs: merged.latencyMs,
    };
  }
}

/**
 * Real HTTP adapter using global fetch().
 */
class RealAdapter extends ProviderAdapter {
  constructor() {
    super();
    /**
     * @type {{calls: number, errors: number, latencyTotal: number}}
     */
    this.stats = { calls: 0, errors: 0, latencyTotal: 0 };
  }

  /**
   * Executes an HTTP request against an upstream provider.
   *
   * Returns { status, headers, body, usage, latencyMs } for every response,
   * including 4xx and 5xx, so failure outcomes (429, 403, etc.) are recordable.
   * Only network errors (fetch failures, timeouts) are thrown.
   *
   * @param {object} request - Request descriptor.
   * @returns {Promise<{status: number, body: any, headers: Headers, usage: object|null, latencyMs: number}>}
   * @throws {Error} On network failure, timeout, or non-recoverable error.
   */
  async call(request) {
    this.stats.calls++;
    const start = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch(request.url, {
        method: request.method || "POST",
        headers: request.headers || {},
        body: request.body ? JSON.stringify(request.body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const latencyMs = Date.now() - start;
      this.stats.latencyTotal += latencyMs;

      let body;
      const ct = res.headers.get("content-type") || "";

      if (ct.includes("application/json")) {
        body = await res.json();
      } else {
        body = await res.text();
      }

      return {
        status: res.status,
        headers: Object.fromEntries(res.headers.entries()),
        body,
        usage: this.parseUsage(body, res.headers),
        latencyMs,
      };
    } catch (err) {
      clearTimeout(timeout);
      this.stats.errors++;
      throw err;
    }
  }

  /**
   * Extracts usage info from provider response body.
   * Supports OpenAI-compat and Ollama native shapes.
   *
   * @param {object} body - Parsed response body.
   * @param {Headers} _headers - Response headers.
   * @returns {{tokensIn: number, tokensOut: number, costUsd: number|null}|null}
   */
  parseUsage(body, _headers) {
    if (body?.usage && typeof body.usage.prompt_tokens === "number") {
      return {
        tokensIn: body.usage.prompt_tokens,
        tokensOut: body.usage.completion_tokens,
        costUsd: body.usage.cost_usd ?? null,
      };
    }

    if (typeof body.prompt_eval_count === "number") {
      return {
        tokensIn: body.prompt_eval_count,
        tokensOut: body.eval_count || 0,
        costUsd: null,
      };
    }

    return null;
  }
}

module.exports = { ProviderAdapter, MockAdapter, RealAdapter };
