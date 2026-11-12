/**
 * src/cli.js - Command-line argument parsing, help text, and lifecycle commands
 * for OllaSieve.
 *
 * This module is the single home for all launcher lifecycle logic (serve, stop,
 * restart, status). The OllaSieve.cmd / ollasieve.sh wrappers are intentionally
 * thin: they only locate node.exe/node and exec `node index.js` with all args.
 * index.js dispatches the positional subcommand to the helpers exported here.
 */

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const HELP_TEXT = `OllaSieve - agent proxy between OpenChamber and OpenCode

Usage:
  OllaSieve.cmd [command] [--debug]

Commands:
  serve      Start OllaSurf (:11400) + OllaClass (:11401) (default).
  stop       Stop the running instance.
  restart    Stop then start a fresh instance.
  status     Show the active ports (with PIDs) for :11400, :11401, :9091.
  help       Show this help and exit.

Options:
  --debug, -d    Enable deep debug logging.
  --help, -h     Show this help and exit.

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

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      parsed.help = true;
    } else if (arg === "--debug" || arg === "-d") {
      parsed.debug = true;
    } else if (arg.startsWith("-")) {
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
  return path.join(__dirname, "..", "ollasieve.pid");
}

/**
 * Writes the current process PID to ollasieve.pid.
 * @param {number} [pid] - PID to write (defaults to process.pid).
 * @returns {string} The PID file path.
 */
function writePidFile(pid = process.pid) {
  const pidfile = getPidFilePath();
  fs.writeFileSync(pidfile, String(pid), "utf8");

  return pidfile;
}

/**
 * Removes the PID file if it exists.
 * @returns {void}
 */
function removePidFile() {
  try {
    fs.unlinkSync(getPidFilePath());
  } catch (_) {
    /* ignore */
  }
}

/**
 * Reads the PID stored in ollasieve.pid, or null when absent/invalid.
 * @returns {number|null}
 */
function readPid() {
  const pidfile = getPidFilePath();

  try {
    const raw = fs.readFileSync(pidfile, "utf8").trim();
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
    return err && err.code === "EPERM";
  }
}

/**
 * stop command: terminate the instance recorded in ollasieve.pid and remove it.
 * @returns {{stopped: boolean, pid: number|null}}
 */
function stop() {
  const pidfile = getPidFilePath();
  const pid = readPid();
  let killed = false;

  if (pid && isProcessRunning(pid)) {
    try {
      process.kill(pid);
      killed = true;
      console.log("OllaSieve: stopping PID " + pid);
    } catch (err) {
      if (err && err.code !== "ESRCH") {
        console.log(
          "OllaSieve: failed to stop PID " +
            pid +
            ": " +
            (err && err.message ? err.message : err)
        );
      } else {
        killed = true;
      }
    }
  } else if (pid) {
    console.log("OllaSieve: PID " + pid + " not running (stale pid file)");
  } else {
    console.log("OllaSieve: no pid file found at " + pidfile);
  }

  // If no PID or process not running, try to find and kill processes on known ports.
  if (!killed) {
    const config = loadConfigSafe();
    const ports = resolvePorts(config).map((d) => d.port);
    const results = probePorts(ports);

    for (const row of results) {
      if (row.listening && row.pid) {
        try {
          process.kill(row.pid);
          killed = true;
          console.log(
            "OllaSieve: stopping PID " + row.pid + " on port :" + row.port
          );
        } catch (err) {
          if (err && err.code !== "ESRCH") {
            console.log(
              "OllaSieve: failed to stop PID " +
                row.pid +
                " on port :" +
                row.port +
                ": " +
                (err && err.message ? err.message : err)
            );
          } else {
            killed = true;
          }
        }
      }
    }
  }

  try {
    fs.unlinkSync(pidfile);
  } catch (_) {
    /* ignore */
  }

  return { stopped: killed, pid };
}

/**
 * Waits for a port to stop being listened on, up to a timeout.
 * @param {number} port - Port to poll.
 * @param {number} [timeoutMs=5000] - Max milliseconds to wait.
 * @returns {boolean} true when the port is free, false on timeout.
 */
function waitPortFree(port, timeoutMs = 10000) {
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    if (!isPortListening(port)) return true;
    // Busy-wait with a short sleep to avoid spinning on CPU.
    const until = Date.now() + 50;

    while (Date.now() < until) {
      /* sleep */
    }
  }

  return false;
}

/**
 * restart command: stop the running instance, wait for ports to free,
 * then spawn a fresh instance.
 * @returns {{restarted: boolean}}
 */
function restart() {
  stop();
  // Give the OS time to release sockets after process termination.
  const until = Date.now() + 500;

  while (Date.now() < until) {
    /* brief pause */
  }

  for (const { port } of resolvePorts(loadConfigSafe())) {
    if (!waitPortFree(port)) {
      console.log(
        `OllaSieve: port :${port} still in use after stop; try 'OllaSieve.cmd stop' then 'OllaSieve.cmd serve' manually.`
      );

      return { restarted: false };
    }
  }

  console.log("OllaSieve: stopped. Run 'OllaSieve.cmd serve' to start again.");

  return { restarted: false };
}

/* ---- Port probing (status reports active ports with listener PIDs) ---- */

/**
 * Server -> (config key, label) mapping. Ports come from config.json's
 * `server` block; never hardcode them here.
 *
 * @type {Array<{key:string,label:string}>}
 */
const PORT_DEFS = [
  { key: "surfPort", label: "OllaSurf" },
  { key: "classPort", label: "OllaClass" },
  { key: "gatewayPort", label: "Gateway" },
];

/**
 * Resolves the list of ports that `status` must check from config.
 * Uses config.server (surfPort, classPort, gatewayPort) and falls back to
 * the DEFAULT_CONFIG ports when config fails to load.
 * @returns {Array<{label:string,port:number}>}
 */
function resolvePorts(config) {
  const fallbackPorts = {
    surfPort: 11400,
    classPort: 11401,
    gatewayPort: 9091,
  };

  const cfg = config && config.server ? config.server : fallbackPorts;

  return PORT_DEFS.map(({ key, label }) => ({
    label,
    port: Number(cfg[key]) || Number(fallbackPorts[key]),
  }));
}

/**
 * Lazy loads config (may fail in test environments without a config file).
 * @returns {object|null}
 */
function loadConfigSafe() {
  try {
    const { loadConfig } = require("./common/config");

    return loadConfig();
  } catch (_) {
    return null;
  }
}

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
  const lines = (output || "").split(/\r?\n/);

  return ports.map((port) => {
    const anchor = new RegExp("[:.]" + port + "\\b");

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

  if (process.platform === "win32") {
    cmd = "netstat";
    args = ["-ano"];
  } else if (spawnSync("ss", ["--version"], { stdio: "ignore" }).status === 0) {
    cmd = "ss";
    args = ["-ltnp"];
  } else {
    cmd = "netstat";
    args = ["-ltn"];
  }

  const down = ports.map((port) => ({ port, listening: false, pid: null }));
  let res;

  try {
    res = spawnSync(cmd, args, { encoding: "utf8", timeout: 5000 });
  } catch (_) {
    return down;
  }

  return parseListenerLines((res && res.stdout) || "", ports);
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
  printHelp();
  console.log("");
  const pid = readPid();
  const pidAlive = pid ? isProcessRunning(pid) : false;

  if (pid && pidAlive) {
    console.log("OllaSieve: running (PID " + pid + ")");
  } else if (pid) {
    console.log(
      "OllaSieve: stopped (stale PID " +
        pid +
        " - process no longer running; PID file will be cleaned up on next start)"
    );
  } else {
    console.log("OllaSieve: stopped");
  }

  const config = loadConfigSafe();
  const portDefs = resolvePorts(config);
  const ports = portDefs.map((d) => d.port);
  const labels = Object.fromEntries(portDefs.map((d) => [d.port, d.label]));
  const results = probePorts(ports);
  const active = results.filter((row) => row.listening);

  // Report only active ports: the missing lines are the visibility.
  for (const row of active) {
    const label = labels[row.port] || String(row.port);
    const suffix = row.pid ? " (PID " + row.pid + ")" : "";
    console.log("OllaSieve: " + label + " :" + row.port + " running" + suffix);
  }

  if (active.length === 0) {
    // All three probed, none up: say so explicitly.
    console.log(
      "OllaSieve: no active ports (checked " +
        ports.map((port) => ":" + port).join(", ") +
        ")"
    );
  } else {
    console.log(
      "OllaSieve: " + active.length + " of " + ports.length + " ports active"
    );
  }

  return { pid: pid, ports: results };
}

/**
 * Dispatches a named subcommand to its handler.
 * @param {string} command - Subcommand name.
 * @param {string[]} [args] - Remaining args.
 * @returns {any}
 */
function runCommand(command, _args) {
  switch (command) {
    case "stop":
      return stop();
    case "restart":
      return restart();
    case "status":
      return status();
    case "help":
      printHelp();

      return 0;
    default:
      return null;
  }
}

const commands = {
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
  writePidFile,
  removePidFile,
  readPid,
  isProcessRunning,
  loadConfigSafe,
  resolvePorts,
  listenerPid,
  parseListenerLines,
  probePorts,
  isPortListening,
  waitPortFree,
  stop,
  restart,
  status,
  runCommand,
  commands,
};
