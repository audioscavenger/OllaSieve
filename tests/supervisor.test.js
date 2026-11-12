// tests/supervisor.test.js - component status and idempotent start/stop.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");

const supervisor = require("../backend/gateway/supervisor");

describe("supervisor", () => {
  const config = {
    server: { surfPort: 0, classPort: 0, gatewayPort: 0, host: "127.0.0.1" },
  };

  let server;

  before(async () => {
    server = http.createServer((req, res) => res.end("ok"));
    server.listen(0, "127.0.0.1");
    await new Promise((r) => server.on("listening", r));
    supervisor.setServers([{ id: "surf", app: { locals: {} }, server }]);
  });

  after(() => {
    try {
      server.close();
    } catch (_) {
      /* best effort */
    }

    supervisor.setServers([]);
  });

  test("status reports a running registered component", () => {
    const rows = supervisor.getStatus(config);
    const surf = rows.find((r) => r.id === "surf");
    assert.equal(surf.state, "running");
    assert.equal(surf.pid, process.pid);
  });

  test("stopping is idempotent and starting brings it back", async () => {
    const first = await supervisor.stopComponent(config, "surf");
    assert.equal(first.state, "stopped");
    const second = await supervisor.stopComponent(config, "surf");
    assert.equal(second.state, "stopped");

    const started = await supervisor.startComponent(config, "surf");
    assert.equal(started.state, "running");
    const again = await supervisor.startComponent(config, "surf");
    assert.equal(again.state, "running");
  });

  test("an unknown component reports stopped rather than throwing", async () => {
    assert.equal(
      supervisor.getStatus(config).find((r) => r.id === "class").state,
      "stopped"
    );
    assert.equal(
      (await supervisor.startComponent(config, "nope")).state,
      "stopped"
    );
  });
});
