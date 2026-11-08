/*
 * OllaSieve - entry point.
 *
 * This entry is a placeholder for the rebuild described in
 * docs/project/gateway-page.md and recorded in docs/adr/0001-gateway-rebuild.md.
 *
 * The old wiring (CapLedger, PluginRegistry, createSurfApp, the proxy router)
 * has been removed. What starts today is the one part of the tree that works
 * and is kept verbatim: the OllaClass classifier server, which wraps tev1 into
 * an OpenChamber-compatible /v1/systemone endpoint.
 *
 * The OllaSurf proxy (:11400) and the Gateway manager (:9091) are rebuilt
 * against the plan and do not exist yet; starting them is wired back in as
 * those pieces land.
 */

const { loadConfig } = require("./backend/config");
const { createClassApp } = require("./backend/class-server");
const { createGatewayApp } = require("./backend/gateway-server");
const { createSurfApp } = require("./backend/surf-server");
const { RealAdapter } = require("./backend/adapter");
const {
  parseArgs,
  printHelp,
  runCommand,
  writePidFile,
  removePidFile,
} = require("./backend/cli");

/**
 * Bootstraps and starts the OllaSieve service.
 *
 * @returns {Promise<void>}
 */
async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (err.isCliError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }
  if (args.help) {
    printHelp();
    process.exit(0);
  }
  const debug = args.debug;

  const command = (args._ && args._[0]) || null;

  // Lifecycle subcommands delegated to cli.js; serve / default falls through.
  if (command && command !== "serve") {
    runCommand(command);
    process.exit(0);
  }

  // If services are already running, show status instead of crashing.
  const { isPortListening } = require("./backend/cli");
  let alreadyRunning = false;
  try {
    const config = loadConfig();
    alreadyRunning = isPortListening(config.server.surfPort);
  } catch (_) {
    // Config load failed; proceed to start (will fail later with clear error)
  }
  if (alreadyRunning) {
    runCommand("status");
    process.exit(0);
  }

  writePidFile();

  if (process.env.npm_lifecycle_event === "start" && !debug) {
    console.log(
      'OllaSieve: debug tracing is off. Use "npm start -- --debug" or "npm run debug".'
    );
  }

  const config = loadConfig();
  const adapter = new RealAdapter();

  const { openEntity } = require("./backend/db");
  const settingsDb = openEntity(
    "settings",
    require("path").join(
      require("path").dirname(config.storage.dbPath),
      "settings.db"
    )
  );
  const usageDb = openEntity(
    "usage",
    require("path").join(
      require("path").dirname(config.storage.dbPath),
      "usage.db"
    )
  );

  // OllaClass only, for now. OllaSurf (:11400) and Gateway (:9091) are rebuilt
  // against the plan and re-added here as they land.
  const classApp =
    config.class && config.class.enabled
      ? createClassApp(config, adapter, { debug })
      : null;

  const servers = [];

  // OllaSurf proxy on :11400
  const surfApp = createSurfApp(
    config,
    adapter,
    { settings: settingsDb, usage: usageDb },
    { debug }
  );
  const surfServer = surfApp.listen(
    config.server.surfPort,
    config.server.host,
    () => {
      console.log(
        "OllaSurf listening on " +
          config.server.host +
          ":" +
          config.server.surfPort +
          " (debug tracing: " +
          (debug ? "on" : "off") +
          ")"
      );
    }
  );
  surfServer.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        "OllaSurf: port " +
          config.server.surfPort +
          " already in use. Run 'OllaSieve.cmd status' to check, or 'OllaSieve.cmd stop' to stop the running instance."
      );
    } else {
      console.error("OllaSurf error:", err.message);
    }
    process.exit(1);
  });
  servers.push({ app: surfApp, server: surfServer });

  if (classApp) {
    const classServer = classApp.listen(
      config.server.classPort,
      config.server.host,
      () => {
        console.log(
          "OllaClass listening on " +
            config.server.host +
            ":" +
            config.server.classPort +
            " (debug tracing: " +
            (debug ? "on" : "off") +
            ")"
        );
      }
    );
    classServer.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.error(
          "OllaClass: port " +
            config.server.classPort +
            " already in use. Run 'OllaSieve.cmd status' to check, or 'OllaSieve.cmd stop' to stop."
        );
      } else {
        console.error("OllaClass error:", err.message);
      }
      process.exit(1);
    });
    servers.push({ app: classApp, server: classServer });
  } else {
    console.log("OllaClass disabled (class.enabled = false)");
  }

  // Gateway starts unconditionally (per plan)
  const gatewayApp = createGatewayApp(config, { debug });
  const gatewayServer = gatewayApp.listen(
    config.server.gatewayPort,
    config.server.host,
    () => {
      console.log(
        "Gateway listening on " +
          config.server.host +
          ":" +
          config.server.gatewayPort +
          " (debug tracing: " +
          (debug ? "on" : "off") +
          ")"
      );
    }
  );
  gatewayServer.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        "Gateway: port " +
          config.server.gatewayPort +
          " already in use. Run 'OllaSieve.cmd status' to check, or 'OllaSieve.cmd stop' to stop."
      );
    } else {
      console.error("Gateway error:", err.message);
    }
    process.exit(1);
  });
  servers.push({ app: gatewayApp, server: gatewayServer });

  const shutdown = () => {
    console.log("\nShutting down...");
    // Close Express servers and their owned resources (e.g. gateway settings.db).
    for (const entry of servers) {
      if (entry.server) entry.server.close();
      if (entry.app && typeof entry.app.close === "function") {
        entry.app.close();
      }
    }
    try {
      removePidFile();
    } catch (_) {
      /* ignore */
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Failed to start OllaSieve:", err.message);
  process.exit(1);
});
