/*
 * backend/gateway/stats.js - Turn stats for OllaSurf and OllaClass.
 *
 * OllaSurf counts Turns and the Requests inside them; OllaClass counts
 * classifications and their confidence and latency. Both read the usage entity
 * over a window.
 */

const WINDOW_MS = {
  minute: 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
};

/**
 * SQLite-comparable lower bound for a window, as "YYYY-MM-DD HH:MM:SS".
 * @param {string} window - minute | day | week | month.
 * @returns {string} Lower bound timestamp.
 */
function windowStart(window) {
  const span = WINDOW_MS[window] || WINDOW_MS.day;
  return new Date(Date.now() - span)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

/**
 * Collects OllaSurf Turn stats.
 * @param {import("better-sqlite3").Database} usageDb - Usage entity database.
 * @param {string} window - Window key.
 * @returns {object} Turn stats.
 */
function surfStats(usageDb, window) {
  const since = windowStart(window);
  const turns =
    usageDb
      .prepare("SELECT COUNT(*) AS n FROM turn_events WHERE ts >= ?")
      .get(since)?.n || 0;
  const totals =
    usageDb
      .prepare(
        `SELECT COALESCE(SUM(requests), 0) AS requests,
                COALESCE(SUM(switches), 0) AS switches,
                COALESCE(AVG(duration_ms), 0) AS avgTurnMs
           FROM turn_events WHERE ts >= ?`
      )
      .get(since) || { requests: 0, switches: 0, avgTurnMs: 0 };
  const categories = usageDb
    .prepare(
      `SELECT COALESCE(category, 'unknown') AS category, COUNT(*) AS count
         FROM turn_events WHERE ts >= ?
        GROUP BY category ORDER BY count DESC`
    )
    .all(since);
  const recent = usageDb
    .prepare(
      `SELECT id, session_id, category, provider, model, requests,
              tokens_in, tokens_out, cost_usd, duration_ms, switches, outcome, ts
         FROM turn_events WHERE ts >= ?
        ORDER BY ts DESC, id DESC LIMIT 20`
    )
    .all(since);
  return {
    component: "surf",
    window,
    turns,
    requests: totals.requests,
    avgTurnMs: Math.round(totals.avgTurnMs || 0),
    switches: totals.switches,
    categories,
    recent,
  };
}

/**
 * Collects OllaClass classification stats.
 * @param {import("better-sqlite3").Database} usageDb - Usage entity database.
 * @param {string} window - Window key.
 * @returns {object} Class stats.
 */
function classStats(usageDb, window) {
  const since = windowStart(window);
  const row =
    usageDb
      .prepare(
        `SELECT COUNT(*) AS classifications,
                COALESCE(AVG(confidence), 0) AS avgConfidence,
                COALESCE(AVG(latency_ms), 0) AS avgLatencyMs
           FROM class_events WHERE ts >= ?`
      )
      .get(since) || { classifications: 0, avgConfidence: 0, avgLatencyMs: 0 };
  const categories = usageDb
    .prepare(
      `SELECT COALESCE(category, 'unknown') AS category, COUNT(*) AS count
         FROM class_events WHERE ts >= ?
        GROUP BY category ORDER BY count DESC`
    )
    .all(since);
  const recent = usageDb
    .prepare(
      `SELECT id, category, confidence, latency_ms, session_id, ts
         FROM class_events WHERE ts >= ?
        ORDER BY ts DESC, id DESC LIMIT 20`
    )
    .all(since);
  return {
    component: "class",
    window,
    classifications: row.classifications,
    avgConfidence: Number((row.avgConfidence || 0).toFixed(3)),
    avgLatencyMs: Math.round(row.avgLatencyMs || 0),
    categories,
    recent,
  };
}

/**
 * Collects stats for one core component.
 * @param {string} component - "surf" | "class".
 * @param {import("better-sqlite3").Database} usageDb - Usage entity database.
 * @param {string} [window] - Window key.
 * @returns {object} Component stats.
 */
function collectStats(component, usageDb, window = "day") {
  const id = String(component || "").toLowerCase();
  if (id === "class") return classStats(usageDb, window);
  return surfStats(usageDb, window);
}

module.exports = { collectStats, surfStats, classStats, windowStart };