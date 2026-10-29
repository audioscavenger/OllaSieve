/*
 * OllaSieve - Agent proxy with optional provider dashboard and classifier proxy.
 *
 * Entry point: loads config, opens SQLite, creates plugin registry,
 * starts OllaSurf (:11400) and OllaClass (:11401) servers.
 *
 * Architecture (single Node process, two optional Express servers):
 *   OpenCode / OpenChamber (client)
 *     -> OllaSurf :11400  (proxy + dashboard)
 *           -> resolveTier  -> proxy-router.js  (virtual model -> tier lookup)
 *           -> executeWithSwitching -> proxy-router.js (provider loop + switching)
 *                -> adapter (RealAdapter / MockAdapter)
 *     -> OllaClass :11401 (classifier)
 *           -> tev1 :11433  (Jev-style prompt wrapping + confidence gating)
 *   Shared: SQLite WAL ledger  (db.js schema / cap-ledger-{records,state}.js)
 *   Shared: provider adapter    (adapter.js: ProviderAdapter | MockAdapter | RealAdapter)
 *   Shared: plugin registry     (plugin-registry.js -> src/plugins/<name>/index.js)
 *
 */

const { loadConfig } = require('./src/config');
const { openDatabase } = require('./src/db');
const { CapLedger } = require('./src/cap-ledger');
const { PluginRegistry } = require('./src/plugin-registry');
const { createSurfApp } = require('./src/surf-server');
const { createClassApp } = require('./src/class-server');
const { RealAdapter } = require('./src/adapter');
const { parseArgs, printHelp, stop, restart, status } = require('./src/cli');

/**
 * Bootstraps and starts the OllaSieve service.
 *
 * Dependency-injection order matters:
 *   1. config  - load + validate configuration
 *   2. db      - open SQLite (WAL) so cap-ledger can persist usage
 *   3. adapter - create RealAdapter BEFORE apps reference it (bug fix:
 *               previously `adapter` was referenced before `const`
 *               declaration, causing Temporal Dead Zone error)
 *   4. apps    - createSurfApp / createClassApp (each wires its own routes)
 *   5. plugins - registry.load() calls each plugin's init(app, config, ledger, adapter)
 *   6. listen  - bind HTTP servers to configured ports
 *
 * @returns {Promise<void>}
 */
const path = require('path');

function writePidFile() {
  const pidfile = path.join(__dirname, 'ollasieve.pid');
  const pid = process.pid;
  require('fs').writeFileSync(pidfile, String(pid), 'utf8');
  console.log(`OllaSieve: PID ${pid} written to ${pidfile}`);
}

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

  // Lifecycle subcommands handled here (thin wrappers delegate to index.js).
  if (command === 'stop') {
    stop();
    process.exit(0);
  }
  if (command === 'status') {
    status();
    process.exit(0);
  }
  if (command === 'restart') {
    restart();
    process.exit(0);
  }
  if (command === 'help') {
    printHelp();
    process.exit(0);
  }

  // Write PID file for stop/restart support (only when serving)
  writePidFile();

  // When launched by npm's start script without the "--" separator, npm strips
  // unknown flags (including --debug). Warn once so the user knows tracing is off.
  if (process.env.npm_lifecycle_event === 'start' && !debug) {
    console.log('OllaSieve: debug tracing is off. Use "npm start -- --debug" or "npm run debug".');
  }

  const config = loadConfig();

  // Open SQLite database (WAL mode) - used by cap-ledger for usage tracking
  const db = openDatabase(config.storage.dbPath);

  // CapLedger composite facade: records (usage_events/caps/daily_summary) +
  // state (provider exhausted/cooldown). Apps receive this, not the raw db.
  const ledger = new CapLedger(db);

  /*
   * Inject provider adapter at startup (swappable for testing / MockAdapter).
   * IMPORTANT: must be created before createSurfApp / createClassApp, which
   * receive it as a dependency. Previously this was declared AFTER app
   * creation, triggering a ReferenceError (temporal dead zone).
   */
  const adapter = new RealAdapter();

  // Plugin registry - loads src/plugins/<name>/index.js and calls init()
  const registry = new PluginRegistry();

  // JSONL decision-trace log lives beside the SQLite ledger (data/ollasieve.log.jsonl).
  const logPath = config.storage && config.storage.dbPath
    ? path.join(path.dirname(config.storage.dbPath), 'ollasieve.log.jsonl')
    : undefined;

  // Create Express apps (null when disabled by config flag)
  const surfApp = config.surf && config.surf.enabled
    ? createSurfApp(config, ledger, adapter, { debug, logPath })
    : null;
  const classApp = config.class && config.class.enabled
    ? createClassApp(config, ledger, { debug, logPath })
    : null;

  /*
   * Load plugins into their target apps.
   * appFactory routes each plugin name to its Express app:
   *   ollasurf  -> surfApp
   *   ollaclass -> classApp
   * Plugins skip gracefully if their app is null (disabled).
   */
  await registry.load(config, (name) => {
    if (name === 'ollasurf') return surfApp;
    if (name === 'ollaclass') return classApp;
    return surfApp || classApp;
  }, ledger, adapter);

  // Expose registry status on both apps (read by dashboard /api/plugins)
  if (surfApp) surfApp.locals.registry = registry;
  if (classApp) classApp.locals.registry = registry;

  // Start HTTP servers
  const servers = [];

  if (surfApp) {
    const surfServer = surfApp.listen(config.server.surfPort, config.server.host, () => {
      console.log(`OllaSurf listening on ${config.server.host}:${config.server.surfPort} (debug tracing: ${debug ? 'on' : 'off'})`);
    });
    servers.push(surfServer);
  } else {
    console.log('OllaSurf disabled (surf.enabled = false)');
  }

  if (classApp) {
    const classServer = classApp.listen(config.server.classPort, config.server.host, () => {
      console.log(`OllaClass listening on ${config.server.host}:${config.server.classPort} (debug tracing: ${debug ? 'on' : 'off'})`);
    });
    servers.push(classServer);
  } else {
    console.log('OllaClass disabled (class.enabled = false)');
  }

  // Graceful shutdown - close servers + db on INT/TERM
  const shutdown = () => {
    console.log('\nShutting down...');
    servers.forEach((s) => s.close());
    db.close();
    // Remove PID file on shutdown
    try {
      require('fs').unlinkSync(path.join(__dirname, 'ollasieve.pid'));
    } catch (_) {
      /* ignore */
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start OllaSieve:', err.message);
  process.exit(1);
});
