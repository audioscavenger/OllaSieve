/*
 * backend/gateway/supervisor.js - Component supervisor for the Gateway control plane.
 */

const http = require("http");

const COMPONENT_IDS = ["surf", "class"];

let servers = [];
let settingsDb = null;

function setServers(handles) {
  servers = handles || [];
}

function setSettingsDb(db) {
  settingsDb = db;
}

function getSetting(key, fallback) {
  if (!settingsDb) return fallback;
  try {
    const row = settingsDb
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get(key);
    return row ? row.value : fallback;
  } catch (_) {
    return fallback;
  }
}

function setSetting(key, value) {
  if (!settingsDb) return;
  try {
    settingsDb
      .prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(key, String(value));
  } catch (_) {
    try {
      settingsDb
        .prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)")
        .run(key, String(value));
    } catch (__) {
      /* best effort */
    }
  }
}

function portFor(id, config) {
  const lower = String(id || "").toLowerCase();
  const fallback = lower === "class" ? 11401 : 11400;
  const cfg = config && config.server ? config.server : {};
  const key = lower + "Port";
  // Keep an explicit 0 (ephemeral port); only fall back when unset.
  return cfg[key] === undefined || cfg[key] === null
    ? fallback
    : Number(cfg[key]);
}

function findHandle(id) {
  const lower = String(id || "").toLowerCase();
  for (const h of servers) {
    if (!h) continue;
    // index.js tags each handle with its component id; fall back to the app
    // locals so a caller that registered bare handles still resolves.
    if (h.id && String(h.id).toLowerCase() === lower) return h;
    const label = String(
      (h.app && h.app.locals && h.app.locals.componentId) || ""
    ).toLowerCase();
    if (label === lower) return h;
  }
  return null;
}

function describeState(handle) {
  if (!handle || !handle.server) return "stopped";
  const srv = handle.server;
  if (typeof srv.listening === "boolean")
    return srv.listening ? "running" : "stopped";
  return "stopped";
}

function getStatus(config) {
  const rows = [];
  for (const id of COMPONENT_IDS) {
    const handle = findHandle(id);
    const state = describeState(handle);
    let pid = null;
    let uptimeMs = 0;
    if (handle && handle.server && state === "running") {
      pid = process.pid;
    }
    rows.push({
      id,
      name: id === "surf" ? "OllaSurf" : "OllaClass",
      port: portFor(id, config),
      state,
      pid,
      uptimeMs,
      sortedCount: 0,
    });
  }
  return rows;
}

/**
 * Starts a component, resolving once the socket is listening.
 * Idempotent: starting a running component resolves with its current state.
 * @param {object} config - Loaded config for the port and host.
 * @param {string} id - Component id.
 * @returns {Promise<{id: string, state: string}>} Component state.
 */
function startComponent(config, id) {
  const handle = findHandle(id);
  if (!handle || !handle.server) {
    return Promise.resolve({ id, state: "stopped" });
  }
  const srv = handle.server;
  if (srv.listening) {
    return Promise.resolve({ id, state: "running" });
  }
  const port = portFor(id, config);
  const host = (config && config.server && config.server.host) || "127.0.0.1";
  return new Promise((resolve) => {
    const done = () =>
      resolve({ id, state: srv.listening ? "running" : "stopped" });
    srv.once("listening", done);
    srv.once("error", done);
    try {
      srv.listen(port, host);
    } catch (_) {
      done();
    }
  });
}

/**
 * Stops a component, resolving once the socket is closed. Idempotent.
 * @param {object} config - Loaded config (unused; kept for a symmetric API).
 * @param {string} id - Component id.
 * @returns {Promise<{id: string, state: string}>} Component state.
 */
function stopComponent(config, id) {
  const handle = findHandle(id);
  if (!handle || !handle.server) {
    return Promise.resolve({ id, state: "stopped" });
  }
  const srv = handle.server;
  if (!srv.listening) {
    return Promise.resolve({ id, state: "stopped" });
  }
  return new Promise((resolve) => {
    const done = () =>
      resolve({ id, state: srv.listening ? "running" : "stopped" });
    srv.once("close", done);
    try {
      srv.close(done);
    } catch (_) {
      done();
    }
  });
}

function getAutoMode() {
  const v = getSetting("surf.autoMode", "true");
  return v === "true" || v === "1";
}

function setAutoMode(value) {
  setSetting("surf.autoMode", value ? "true" : "false");
}

function getAutoRecovery() {
  const v = getSetting("gateway.autoRecovery", "true");
  return v === "true" || v === "1";
}

function setAutoRecovery(value) {
  setSetting("gateway.autoRecovery", value ? "true" : "false");
}

/** How often auto-recovery probes a component. */
const RECOVERY_INTERVAL_MS = 10000;

/** Consecutive failed probes before a component is restarted. */
const RECOVERY_STRIKES = 2;

/** Failed-probe counters per component id. */
const strikes = new Map();

/** Active recovery timer, so a second start does not double-poll. */
let recoveryTimer = null;

/**
 * Probes one component's /health endpoint.
 * @param {string} id - Component id.
 * @param {object} config - Loaded config for the port.
 * @returns {Promise<boolean>} True when the component answered.
 */
function probe(id, config) {
  const port = portFor(id, config);
  return new Promise((resolve) => {
    const request = http.get(
      { host: "127.0.0.1", port, path: "/health", timeout: 2000 },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      }
    );
    request.on("timeout", () => {
      request.destroy();
      resolve(false);
    });
    request.on("error", () => resolve(false));
  });
}

/**
 * Runs one recovery pass: probes both components and restarts one that has
 * been unreachable for two consecutive probes.
 * @param {object} config - Loaded config.
 * @param {object} [logger] - Logger with a warn() method.
 * @returns {Promise<Array<string>>} Component ids that were restarted.
 */
async function recoverOnce(config, logger) {
  const restarted = [];
  for (const id of COMPONENT_IDS) {
    const healthy = await probe(id, config);
    if (healthy) {
      strikes.set(id, 0);
      continue;
    }
    const next = (strikes.get(id) || 0) + 1;
    strikes.set(id, next);
    if (next < RECOVERY_STRIKES) continue;
    strikes.set(id, 0);
    if (logger && typeof logger.warn === "function") {
      logger.warn("auto_recovery", `${id} unreachable; restarting`, {
        component: id,
        strikes: next,
      });
    }
    await stopComponent(config, id);
    await startComponent(config, id);
    restarted.push(id);
  }
  return restarted;
}

/**
 * Starts the auto-recovery loop. Reads the persisted toggle each pass, so the
 * navbar switch takes effect without a restart.
 * @param {object} config - Loaded config.
 * @param {object} [logger] - Logger with a warn() method.
 * @returns {void}
 */
function startRecovery(config, logger) {
  if (recoveryTimer) return;
  recoveryTimer = setInterval(() => {
    if (!getAutoRecovery()) return;
    recoverOnce(config, logger).catch(() => {
      /* a failed pass must not kill the timer */
    });
  }, RECOVERY_INTERVAL_MS);
  if (typeof recoveryTimer.unref === "function") recoveryTimer.unref();
}

/**
 * Stops the auto-recovery loop.
 * @returns {void}
 */
function stopRecovery() {
  if (recoveryTimer) {
    clearInterval(recoveryTimer);
    recoveryTimer = null;
  }
}

function getLogWidth() {
  return getSetting("logging.width", "0");
}

function setLogWidth(value) {
  setSetting("logging.width", value);
}

module.exports = {
  COMPONENT_IDS,
  setServers,
  setSettingsDb,
  getStatus,
  startComponent,
  stopComponent,
  getAutoMode,
  setAutoMode,
  getAutoRecovery,
  setAutoRecovery,
  getLogWidth,
  setLogWidth,
  portFor,
  recoverOnce,
  startRecovery,
  stopRecovery,
  RECOVERY_INTERVAL_MS,
  RECOVERY_STRIKES,
};
