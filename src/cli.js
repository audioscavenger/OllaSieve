/**
 * src/cli.js - Command-line argument parsing, help text, and lifecycle commands
 * for OllaSieve.
 *
 * This module is the single home for all launcher lifecycle logic (serve, stop,
 * restart, status). The OllaSieve.cmd / ollasieve.sh wrappers are intentionally
 * thin: they only locate node.exe/node and exec `node index.js` with all args.
 * index.js dispatches the positional subcommand to the helpers exported here.
 */

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const HELP_TEXT = `OllaSieve - agent proxy between OpenChamber and OpenCode

Usage:
  node index.js [--debug]
  node index.js [command] [--debug]
  node index.js serve [--debug]
  npm start -- [--debug]
  npm run debug

Commands:
  serve      Start OllaSurf (:11400) + OllaClass (:11401) (default).
  stop       Stop the running instance using ollasieve.pid.
  restart    Stop then start a fresh instance.
  status     Show the active ports (with PIDs) for :11400, :11401, :9091.
  help       Show this help and exit.

Options:
  --debug, -d    Enable deep debug logging. Traces requests received by the
                   plugins (the prompt) and the replies (wrapped OllaClass
                   responses, tev1 payloads and replies).
  --help, -h     Show this help and exit.

Notes:
  When invoked via npm start, npm strips unknown flags (such as --help, --debug)
  unless prefixed with "--". Use "npm start -- --debug" to enable debug tracing.
  npm run debug is provided to make debug tracing unconditional.

Environment:
  OLLASIEVE_CONFIG    Path to ollasieve.config.json (overrides default).
`;

/**
 * Parses command-line arguments into flags.
 *
 * @param {string[]} [argv] - Args to parse (defaults to process.argv.slice(2)).
 * @returns {{help:boolean,debug:boolean,_:string[]}} Parsed flags/positionals.
 */
function parseArgs(argv = []) {
  const parsed = { help: false, debug: false, _: [] };
  // Expose the leading subcommand under several aliases without adding an
  // enumerable property (keeps the legacy deep-equal shape intact).
  Object.defineProperty(parsed, 'command', {
    enumerable: false,
    get() { return this._[0] || null; },
  });
  Object.defineProperty(parsed, 'subcommand', {
    enumerable: false,
    get() { return this._[0] || null; },
  });
  Object.defineProperty(parsed, 'cmd', {
    enumerable: false,
    get() { return this._[0] || null; },
  });
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
    } else if (arg === '--debug' || arg === '-d') {
      parsed.debug = true;
    } else if (arg.startsWith('-')) {
      // Unknown flag: throw CLI error (handled by main()).
      // The caller (main) exits after catching.
      const err = new Error(`Unknown CLI flag: ${arg}`);
      err.isCliError = true;
      throw err;
    } else {
      // Positional argument (does not start with -)
      parsed._.push(arg);
    }
  }
  return parsed;
}

/**
 * Prints the command-line help text to stdout.
 * @returns {void}
 */
function printHelp() {
  console.log(HELP_TEXT);
}

/* ---- Lifecycle helpers (used by index.js dispatch) ---- */

/**
 * Returns the absolute path to the repo-root PID file.
 * @returns {string}
 */
function getPidFilePath() {
  return path.join(__dirname, '..', 'ollasieve.pid');
}

/**
 * Reads the PID stored in ollasieve.pid, or null when absent/invalid.
 * @returns {number|null}
 */
function readPid() {
  const pidfile = getPidFilePath();
  try {
    const raw = fs.readFileSync(pidfile, 'utf8').trim();
    const pid = Number(raw);
    return Number.isFinite(pid) && pid > 0 ? pid : null;
  } catch (_) {
    /* ignore */
    return null;
  }
}

/**
 * Checks whether a process with the given PID is currently alive.
 * @param {number} pid - Process id to probe.
 * @returns {boolean}
 */
function isProcessRunning(pid) {
  if (!pid || !Number.isFinite(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === 'EPERM';
  }
}

/**
 * serve command: in-process startup is performed by index.js after dispatch.
 * Kept here so the lifecycle surface lives in src/cli.js.
 * @param {string[]} [args] - Extra args (e.g. --debug).
 * @returns {number} Exit code (0).
 */
function serve(_args) {
  return 0;
}

/**
 * stop command: terminate the instance recorded in ollasieve.pid and remove it.
 * @returns {{stopped: boolean, pid: number|null}}
 */
function stop() {
  const pidfile = getPidFilePath();
  const pid = readPid();
  if (!pid) {
    console.log('OllaSieve: no pid file found at ' + pidfile);
    try { fs.unlinkSync(pidfile); } catch (_) { /* ignore */ }
    return { stopped: false, pid: null };
  }
  let killed = false;
  if (isProcessRunning(pid)) {
    try {
      process.kill(pid);
      killed = true;
      console.log('OllaSieve: stopping PID ' + pid);
    } catch (err) {
      console.log('OllaSieve: failed to stop PID ' + pid + ': ' +
        (err && err.message ? err.message : err));
    }
  } else {
    console.log('OllaSieve: PID ' + pid + ' not running');
  }
  try { fs.unlinkSync(pidfile); } catch (_) { /* ignore */ }
  return { stopped: killed, pid };
}

/**
 * restart command: stop the running instance, then spawn a fresh one.
 * @returns {{restarted: boolean}}
 */
function restart() {
  stop();
  const entry = path.join(__dirname, '..', 'index.js');
  const child = spawn(process.execPath, [entry, 'serve'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  console.log('OllaSieve: restarted');
  return { restarted: true };
}

/* ---- Port probing (status reports active ports with listener PIDs) ---- */

/**
 * Human-readable names for the ports that `status` checks. The Gateway is
 * not implemented yet, but status checks it so a partial deployment that
 * adds it becomes visible (spec story #10, ticket #17).
 * @type {Object<number,string>}
 */
const PORT_LABELS = {
  11400: 'OllaSurf',
  11401: 'OllaClass',
  9091: 'Gateway',
};

/**
 * Extracts the listener PID from one netstat/ss output row. Prefers an
 * explicit `pid=N` token (ss -ltnp); on `netstat -ano` (Windows) the PID is
 * the final column.
 * @param {string} line - One listener row from the probe tool output.
 * @returns {number|null} Listener PID, or null when the tool hid it.
 */
function listenerPid(line) {
  const ss = line.match(/pid=(\d+)/);
  if (ss) return Number(ss[1]);
  const tokens = line.trim().split(/\s+/);
  const last = tokens[tokens.length - 1];
  if (/^\d+$/.test(last)) return Number(last);
  return null;
}

/**
 * Parses probe tool output (netstat -ano / ss -ltnp) into per-port rows.
 * A port counts as listening when a row matches its local-address anchor
 * (":<port>") and carries a LISTEN state.
 *
 * The anchor is deliberate: `netstat -ano` has a PID column, so a row for
 * port 8080 owned by PID 9091 must not be read as port 9091 listening.
 * @param {string} output - Raw tool output.
 * @param {number[]} ports - Ports to look up, returned in the same order.
 * @returns {Array<{port:number,listening:boolean,pid:number|null}>}
 */
function parseListenerLines(output, ports) {
  const lines = (output || '').split(/\r?\n/);
  return ports.map((port) => {
    const anchor = new RegExp('[:.]' + port + '\\b');
    for (const line of lines) {
      if (!anchor.test(line) || !/LISTEN/i.test(line)) continue;
      return { port: port, listening: true, pid: listenerPid(line) };
    }
    return { port: port, listening: false, pid: null };
  });
}

/**
 * Spawns the platform probe tool and maps its output to port rows.
 * Windows uses `netstat -ano` (PID in the final column); Linux/macOS use
 * `ss -ltnp` when available (`pid=N`, requires privilege to see other
 * users' processes), falling back to `netstat -ltn` (PID then null).
 * @param {number[]} ports - Ports to check, typically 11400/11401/9091.
 * @returns {Array<{port:number,listening:boolean,pid:number|null}>} One row
 *   per port in input order; every row is down when the tool fails.
 */
function probePorts(ports) {
  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'netstat';
    args = ['-ano'];
  } else if (spawnSync('ss', ['--version'], { stdio: 'ignore' }).status === 0) {
    cmd = 'ss';
    args = ['-ltnp'];
  } else {
    cmd = 'netstat';
    args = ['-ltn'];
  }
  const down = ports.map((port) => ({ port, listening: false, pid: null }));
  let res;
  try {
    res = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000 });
  } catch (_) {
    return down;
  }
  return parseListenerLines((res && res.stdout) || '', ports);
}

/**
 * Checks whether a TCP port is currently listening.
 * @param {number} port - Port to check.
 * @returns {boolean}
 */
function isPortListening(port) {
  const row = probePorts([port])[0];
  return Boolean(row && row.listening);
}

/**
 * status command: probes OllaSurf (:11400), OllaClass (:11401) and Gateway
 * (:9091), then reports only the ports that are active, each with its
 * listener PID. A port absent from the output is not listening, which is how
 * a partial deployment becomes visible (spec story #10, ticket #17).
 * @returns {{pid:number|null,
 *   ports:Array<{port:number,listening:boolean,pid:number|null}>}}
 */
function status() {
  const pid = readPid();
  const pidAlive = pid ? isProcessRunning(pid) : false;
  if (pid && pidAlive) {
    console.log('OllaSieve: running (PID ' + pid + ')');
  } else if (pid) {
    console.log('OllaSieve: stopped (stale PID ' + pid + ')');
  } else {
    console.log('OllaSieve: stopped');
  }

  const ports = [11400, 11401, 9091];
  const results = probePorts(ports);
  const active = results.filter((row) => row.listening);

  // Report only active ports: the missing lines are the visibility.
  for (const row of active) {
    const label = PORT_LABELS[row.port] || String(row.port);
    const suffix = row.pid ? ' (PID ' + row.pid + ')' : '';
    console.log('OllaSieve: ' + label + ' :' + row.port + ' running' + suffix);
  }

  if (active.length === 0) {
    // All three probed, none up: say so explicitly.
    console.log('OllaSieve: no active ports (checked ' +
      ports.map((port) => ':' + port).join(', ') + ')');
  } else {
    console.log('OllaSieve: ' + active.length + ' of ' + ports.length +
      ' ports active');
  }
  return { pid: pid, ports: results };
}

/**
 * Dispatches a named subcommand to its handler.
 * @param {string} command - Subcommand name.
 * @param {string[]} [args] - Remaining args.
 * @returns {any}
 */
function runCommand(command, args) {
  switch (command) {
  case 'serve':
    return serve(args);
  case 'stop':
    return stop();
  case 'restart':
    return restart();
  case 'status':
    return status();
  case 'help':
    printHelp();
    return 0;
  default:
    return null;
  }
}

const commands = {
  serve,
  stop,
  restart,
  status,
  help: printHelp,
};

module.exports = {
  parseArgs,
  printHelp,
  HELP_TEXT,
  getPidFilePath,
  getPidFile: getPidFilePath,
  pidFile: getPidFilePath(),
  readPid,
  isProcessRunning,
  PORT_LABELS,
  listenerPid,
  parseListenerLines,
  probePorts,
  isPortListening,
  serve,
  stop,
  restart,
  status,
  runCommand,
  dispatch: runCommand,
  commands,
  COMMANDS: commands,
};
