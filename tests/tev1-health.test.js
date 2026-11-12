/*
 * tests/tev1-health.test.js - Quick check that tev1 (port 11433) is up and responds.
 * Added per request: verify the classifier backend before running full classification flow.
 * Uses the saved jev_request.json payload next to this test file.
 * Skips gracefully when tev1 is not available.
 */
const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

describe("tev1 health check", () => {
  test("tev1 /v1/systemone responds with 200 using saved payload", async (t) => {
    // Skip if tev1 is not reachable
    try {
      await fetch("http://127.0.0.1:11433/v1/systemone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } catch (e) {
      t.skip("tev1 not available on port 11433");

      return;
    }

    const payload = fs.readFileSync(
      path.join(__dirname, "..", "jev_request.json"),
      "utf8"
    );

    const res = await fetch("http://127.0.0.1:11433/v1/systemone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });

    assert.equal(
      res.status,
      200,
      `Expected tev1 to be up (200), got ${res.status}`
    );
    const body = await res.json();
    assert.ok(
      body.answers || body.category || body.choice,
      "Response must contain classification data"
    );
  });
});
