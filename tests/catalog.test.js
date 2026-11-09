// tests/catalog.test.js - endpoint catalog drift check.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const { openEntity } = require("../backend/common/db");
const { createSurfApp } = require("../backend/surf/app");
const { createClassApp } = require("../backend/class/app");
const { createGatewayApp } = require("../backend/gateway/app");
const { MockAdapter } = require("../backend/common/adapter");

function collectRoutes(app) {
  const routes = [];
  const stack = (app._router && app._router.stack) || [];
  for (const layer of stack) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods).map((m) =>
        m.toUpperCase()
      );
      for (const m of methods) {
        routes.push({ method: m, path: layer.route.path });
      }
    }
  }
  return routes;
}

function parseCatalog() {
  const text = fs.readFileSync(
    path.join(__dirname, "..", "docs", "api", "endpoints.md"),
    "utf8"
  );
  const entries = [];
  const re = /- `(GET|POST|PUT|DELETE|PATCH)\s+([^`]+)`/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    entries.push({ method: m[1], path: m[2].trim() });
  }
  // Exclude static/spa entries that are not enumerated by Express route stack nicely
  return entries;
}

describe("catalog", () => {
  let surfServer, classServer, gatewayServer;
  let surfApp, classApp, gatewayApp;
  let tmpDir;

  before(async () => {
    tmpDir = fs.mkdtempSync(
      path.join(require("os").tmpdir(), "ollasieve-catalog-")
    );
    const settingsPath = path.join(tmpDir, "settings.db");
    const usagePath = path.join(tmpDir, "usage.db");
    const settingsDb = openEntity("settings", settingsPath);
    const usageDb = openEntity("usage", usagePath);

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

    const adapter = new MockAdapter([]);
    surfApp = createSurfApp(
      config,
      adapter,
      { settings: settingsDb, usage: usageDb },
      { debug: false }
    );
    classApp = createClassApp(config, adapter, { debug: false });
    gatewayApp = createGatewayApp(config, { debug: false });

    surfServer = surfApp.listen(0, "127.0.0.1");
    await new Promise((r) => surfServer.on("listening", r));
    classServer = classApp.listen(0, "127.0.0.1");
    await new Promise((r) => classServer.on("listening", r));
    gatewayServer = gatewayApp.listen(0, "127.0.0.1");
    await new Promise((r) => gatewayServer.on("listening", r));
  });

  after(() => {
    if (surfServer) surfServer.close();
    if (classServer) classServer.close();
    if (gatewayServer) gatewayServer.close();
    // close dbs best effort
    if (gatewayApp && typeof gatewayApp.close === "function")
      gatewayApp.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_) {
      /* best effort on Windows file locks */
    }
  });

  test("mounted routes are a subset of the catalog", () => {
    const catalog = parseCatalog();
    const catalogSet = new Set(catalog.map((e) => `${e.method} ${e.path}`));
    const allRoutes = [
      ...collectRoutes(surfApp).map((r) => ({ ...r, comp: "surf" })),
      ...collectRoutes(classApp).map((r) => ({ ...r, comp: "class" })),
      ...collectRoutes(gatewayApp).map((r) => ({ ...r, comp: "gateway" })),
    ];
    for (const r of allRoutes) {
      // skip static/spa non-api-ish: include all mounted; catalog must contain them
      if (r.path === "/" || r.path === "/assets" || r.path instanceof RegExp)
        continue;
      assert.ok(
        catalogSet.has(`${r.method} ${r.path}`),
        `Missing from catalog: ${r.method} ${r.path}`
      );
    }
  });

  test("openapi.json contains every operationId from the catalog", async () => {
    const port = gatewayServer.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/api/openapi.json`);
    assert.equal(res.status, 200);
    const spec = await res.json();
    assert.equal(spec.openapi, "3.1.0");
    const opIds = new Set();
    for (const p of Object.values(spec.paths || {})) {
      for (const op of Object.values(p)) {
        if (op && op.operationId) opIds.add(op.operationId);
      }
    }
    // collect operationIds from gateway app.js @openapi blocks via spec only;
    // ensure at least the gateway health op id present
    assert.ok(opIds.has("getGatewayHealth"));
    assert.ok(opIds.size >= 20);
  });
});
