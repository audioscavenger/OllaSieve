/*
 * OllaSieve - entry point.
 *
 * Single process: OllaSurf (:11400), OllaClass (:11401), Gateway (:9091).
 * Start/Stop/Restart act on in-process servers (no child processes).
 */

const { loadConfig } = require("./backend/common/config");
const { createClassApp } = require("./backend/class/app");
const { createGatewayApp } = require("./backend/gateway/app");
const { createSurfApp } = require("./backend/surf/app");
const { RealAdapter } = require("./backend/common/adapter");
const { createLogger } = require("./backend/common/logger");
const { startClassWarmup } = require("./backend/class/warmup");
const {
  parseArgs,
  printHelp,
  runCommand,
  writePidFile,
  removePidFile,
  loadConfigSafe,
  resolvePorts,
  isPortListening,
  waitPortFree,
} = require("./backend/cli");

/** Module-level server handles for in-process start/stop/restart. */
let servers = [];
let settingsDb = null;
let usageDb = null;

/**
 * Starts all in-process servers.
 * @param {object} config - Loaded config.
 * @param {object} adapter - Provider adapter.
 * @param {boolean} debug - Debug flag.
 * @returns {Promise<void>}
 */
async function startServers(config, adapter, debug) {
  const { openEntity } = require("./backend/common/db");
  settingsDb = openEntity(
    "settings",
    require("path").join(
      require("path").dirname(config.storage.dbPath),
      "settings.db"
    )
  );
  usageDb = openEntity(
    "usage",
    require("path").join(
      require("path").dirname(config.storage.dbPath),
      "usage.db"
    )
  );

  const classApp =
    config.class && config.class.enabled
      ? createClassApp(config, adapter, { debug, usageDb })
      : null;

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
          " already in use. Run 'OllaSieve.cmd status' to check."
      );
    } else {
      console.error("OllaSurf error:", err.message);
    }
    process.exit(1);
  });
  servers.push({ id: "surf", app: surfApp, server: surfServer });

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
            " already in use. Run 'OllaSieve.cmd status' to check."
        );
      } else {
        console.error("OllaClass error:", err.message);
      }
      process.exit(1);
    });
    // Keep the local classifier model loaded: a cold tev1 load takes longer
    // than OpenChamber's 4s Jev timeout, so the first real classification
    // would time out on the caller's side even though the answer arrives.
    const classWarmup = startClassWarmup(config, adapter, { debug });
    servers.push({
      id: "class",
      app: classApp,
      server: classServer,
      warmup: classWarmup,
    });
  } else {
    console.log("OllaClass disabled (class.enabled = false)");
  }

  // Gateway starts unconditionally (per plan)
  const supervisor = require("./backend/gateway/supervisor");
  supervisor.setSettingsDb(settingsDb);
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
          " already in use. Run 'OllaSieve.cmd status' to check."
      );
    } else {
      console.error("Gateway error:", err.message);
    }
    process.exit(1);
  });
  servers.push({ id: "gateway", app: gatewayApp, server: gatewayServer });
  try {
    const supervisor = require("./backend/gateway/supervisor");
    supervisor.setServers(servers);
    // Auto-recovery checks the persisted toggle each pass, so the navbar switch
    // takes effect without a restart.
    supervisor.startRecovery(config, createLogger("Gateway", { debug }));
  } catch (_) {
    /* best effort */
  }
}

/**
 * Stops all in-process servers.
 */
function stopServers() {
  try {
    require("./backend/gateway/supervisor").stopRecovery();
  } catch (_) {
    /* best effort */
  }
  for (const entry of servers) {
    if (entry.warmup && typeof entry.warmup.stop === "function") {
      try {
        entry.warmup.stop();
      } catch (_) {
        /* ignore */
      }
    }
    if (entry.server) {
      try {
        entry.server.close();
      } catch (_) {
        /* ignore */
      }
    }
    if (entry.app && typeof entry.app.close === "function") {
      try {
        entry.app.close();
      } catch (_) {
        /* ignore */
      }
    }
  }
  servers = [];
  try {
    removePidFile();
  } catch (_) {
    /* ignore */
  }
}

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

  // If services are already running, show status instead of crashing.
  let alreadyRunning = false;
  try {
    const config = loadConfig();
    alreadyRunning = isPortListening(config.server.surfPort);
  } catch (_) {
    // Config load failed; proceed to start
  }
  if (
    alreadyRunning &&
    command !== "serve" &&
    command !== "restart" &&
    command !== "stop"
  ) {
    runCommand("status");
    process.exit(0);
  }
  if (
    alreadyRunning &&
    (command === undefined || command === null || command === "serve")
  ) {
    runCommand("status");
    process.exit(0);
  }

  const config = loadConfig();
  const adapter = new RealAdapter();

  if (command === "stop") {
    stopServers();
    // Also try to kill via PID file for external processes
    const { stop: cliStop } = require("./backend/cli");
    cliStop();
    console.log("OllaSieve: stopped");
    process.exit(0);
  }

  if (command === "restart") {
    // Kill the old process via PID file or port probing.
    const { stop: cliStop } = require("./backend/cli");
    cliStop();
    stopServers();
    // Wait for ports to free
    const until = Date.now() + 500;
    while (Date.now() < until) {
      /* brief pause */
    }
    for (const { port } of resolvePorts(loadConfigSafe())) {
      if (!waitPortFree(port, 10000)) {
        console.log(
          "OllaSieve: port :" +
            port +
            " still in use after stop; try 'OllaSieve.cmd stop' then 'OllaSieve.cmd serve' manually."
        );
        process.exit(1);
      }
    }
    writePidFile();
    await startServers(config, adapter, debug);
    setupShutdown();
    return;
  }

  if (command === "status") {
    runCommand("status");
    process.exit(0);
  }

  if (command === "help") {
    printHelp();
    process.exit(0);
  }

  // Default: serve
  writePidFile();
  if (process.env.npm_lifecycle_event === "start" && !debug) {
    console.log(
      'OllaSieve: debug tracing is off. Use "npm start -- --debug" or "npm run debug".'
    );
  }

  await startServers(config, adapter, debug);
  setupShutdown();
}

function setupShutdown() {
  const shutdown = () => {
    console.log("\nShutting down...");
    stopServers();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Failed to start OllaSieve:", err.message);
  process.exit(1);
});
