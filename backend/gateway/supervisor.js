/*
 * backend/gateway/supervisor.js - Component supervisor for the Gateway control plane.
 */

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
    const row = settingsDb.prepare("SELECT value FROM settings WHERE key = ?").get(key);
    return row ? row.value : fallback;
  } catch (_) {
    return fallback;
  }
}

function setSetting(key, value) {
  if (!settingsDb) return;
  try {
    settingsDb
      .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(key, String(value));
  } catch (_) {
    try {
      settingsDb.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, String(value));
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
  return Number(cfg[key]) || fallback;
}

function findHandle(id) {
  const lower = String(id || "").toLowerCase();
  for (const h of servers) {
    if (!h || !h.app) continue;
    const name = String(h.app.name || "").toLowerCase();
    if (name.includes(lower)) return h;
  }
  return null;
}

function describeState(handle) {
  if (!handle || !handle.server) return "stopped";
  const srv = handle.server;
  if (typeof srv.listening === "boolean") return srv.listening ? "running" : "stopped";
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

function startComponent(config, id) {
  const handle = findHandle(id);
  if (!handle || !handle.server) {
    return { id, state: "stopped" };
  }
  const srv = handle.server;
  if (srv.listening) {
    return { id, state: "running" };
  }
  const port = portFor(id, config);
  const host = (config && config.server && config.server.host) || "127.0.0.1";
  try {
    srv.listen(port, host);
  } catch (_) {
    /* best effort */
  }
  return { id, state: srv.listening ? "running" : "stopped" };
}

function stopComponent(config, id) {
  const handle = findHandle(id);
  if (!handle || !handle.server) {
    return { id, state: "stopped" };
  }
  const srv = handle.server;
  if (!srv.listening) {
    return { id, state: "stopped" };
  }
  try {
    srv.close();
  } catch (_) {
    /* best effort */
  }
  return { id, state: srv.listening ? "running" : "stopped" };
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
};