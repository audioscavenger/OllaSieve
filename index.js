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

  writePidFile();

  if (process.env.npm_lifecycle_event === "start" && !debug) {
    console.log(
      'OllaSieve: debug tracing is off. Use "npm start -- --debug" or "npm run debug".'
    );
  }

  const config = loadConfig();
  const adapter = new RealAdapter();

  // OllaClass only, for now. OllaSurf (:11400) and Gateway (:9091) are rebuilt
  // against the plan and re-added here as they land.
  const classApp =
    config.class && config.class.enabled
      ? createClassApp(config, adapter, { debug })
      : null;

  const servers = [];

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
    servers.push(classServer);
  } else {
    console.log("OllaClass disabled (class.enabled = false)");
  }

  const shutdown = () => {
    console.log("\nShutting down...");
    servers.forEach((s) => s.close());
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
