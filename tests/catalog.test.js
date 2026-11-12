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

/**
 * Collects the routes an Express app has mounted.
 * @param {object} app - Express application.
 * @returns {Array<{method: string, path: string}>} Mounted routes.
 */
function collectRoutes(app) {
  const routes = [];
  const stack = (app._router && app._router.stack) || [];

  for (const layer of stack) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods).map((m) =>
        m.toUpperCase()
      );

      for (const method of methods) {
        routes.push({ method, path: layer.route.path });
      }
    }
  }

  return routes;
}

/**
 * Parses the catalog table in docs/api/endpoints.md.
 * @returns {Array<{method: string, path: string, component: string, handler: string, operationId: string}>}
 */
function parseCatalog() {
  const text = fs.readFileSync(
    path.join(__dirname, "..", "docs", "api", "endpoints.md"),
    "utf8"
  );

  const entries = [];

  const row =
    /^\|\s*(GET|POST|PUT|DELETE|PATCH)\s*\|\s*`([^`]+)`\s*\|\s*([^|]+?)\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|$/gm;

  let match;

  while ((match = row.exec(text)) !== null) {
    entries.push({
      method: match[1],
      path: match[2].trim(),
      component: match[3].trim(),
      handler: match[4].trim(),
      operationId: match[5].trim(),
    });
  }

  return entries;
}

describe("catalog", () => {
  let surfServer;
  let classServer;
  let gatewayServer;
  let surfApp;
  let classApp;
  let gatewayApp;
  let tmpDir;

  before(async () => {
    tmpDir = fs.mkdtempSync(
      path.join(require("os").tmpdir(), "ollasieve-catalog-")
    );
    const settingsDb = openEntity("settings", path.join(tmpDir, "settings.db"));
    const usageDb = openEntity("usage", path.join(tmpDir, "usage.db"));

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

    if (gatewayApp && typeof gatewayApp.close === "function")
      gatewayApp.close();

    try {
      fs.rmSync(tmpDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 50,
      });
    } catch (_) {
      /* best effort on Windows file locks */
    }
  });

  test("every mounted route is in the catalog", () => {
    const catalog = parseCatalog();

    const catalogSet = new Set(
      catalog.map((entry) => `${entry.method} ${entry.path}`)
    );

    const mounted = [
      ...collectRoutes(surfApp),
      ...collectRoutes(classApp),
      ...collectRoutes(gatewayApp),
    ];

    for (const route of mounted) {
      // Static and SPA routes are documented in prose, not the table.
      if (
        route.path === "/" ||
        route.path === "/assets" ||
        route.path instanceof RegExp
      ) {
        continue;
      }

      assert.ok(
        catalogSet.has(`${route.method} ${route.path}`),
        `Missing from catalog: ${route.method} ${route.path}`
      );
    }
  });

  test("every catalog row names a component, handler and operation id", () => {
    const catalog = parseCatalog();
    assert.ok(catalog.length >= 30, "the catalog lists the full API");

    for (const entry of catalog) {
      assert.ok(entry.component, `${entry.path} names its component`);
      assert.ok(
        entry.handler.startsWith("backend/"),
        `${entry.path} names its handler module`
      );
      assert.ok(entry.operationId, `${entry.path} names its operation id`);
    }

    const ids = catalog.map((entry) => entry.operationId);
    assert.equal(new Set(ids).size, ids.length, "operation ids are unique");
  });

  test("openapi.json contains every catalog operation id", async () => {
    const port = gatewayServer.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/api/openapi.json`);
    assert.equal(res.status, 200);
    const spec = await res.json();
    assert.equal(spec.openapi, "3.1.0");

    const documented = new Map();

    for (const [routePath, operations] of Object.entries(spec.paths || {})) {
      for (const [method, operation] of Object.entries(operations)) {
        if (operation && operation.operationId) {
          documented.set(operation.operationId, { routePath, method });
        }
      }
    }

    for (const entry of parseCatalog()) {
      const found = documented.get(entry.operationId);
      assert.ok(found, `openapi has ${entry.operationId}`);
    }
  });
});
