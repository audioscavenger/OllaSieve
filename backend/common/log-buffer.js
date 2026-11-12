/*
 * backend/common/log-buffer.js - Bounded in-memory log buffer and redaction.
 *
 * The logger writes every event here before it reaches a sink. The buffer keeps
 * the last BUFFER_LIMIT events for the live logger panel, which polls with a
 * cursor or subscribes over Server-Sent Events. Secret-bearing headers are
 * redacted here, once, so no surface can leak them by forgetting.
 */

/** How many events the ring buffer keeps. */
const BUFFER_LIMIT = 500;

/** Header names that are always redacted, whatever their case. */
const ALWAYS_REDACT = ["authorization", "x-api-key", "cookie", "set-cookie"];

/** Header name fragment that marks a value as secret. */
const SECRET_FRAGMENT = /(key|token|secret)/i;

/** Value written in place of a redacted header. */
const REDACTED = "[redacted]";

/** Stored events, oldest first; trimmed from the front when full. */
let events = [];

/** Monotonic cursor of the most recently stored event. */
let nextId = 1;

/** Live subscribers, one per open SSE connection. */
const subscribers = new Set();

/**
 * Returns true when a header name must be redacted.
 * @param {string} name - Header name.
 * @returns {boolean} True when the header carries a secret.
 */
function isSecretHeader(name) {
  const lower = String(name || "").toLowerCase();

  if (ALWAYS_REDACT.includes(lower)) return true;

  return SECRET_FRAGMENT.test(lower);
}

/**
 * Returns a copy of a headers object with secret values replaced.
 * @param {object} headers - Header name/value pairs.
 * @returns {object|undefined} Redacted copy, or undefined when absent.
 */
function redactHeaders(headers) {
  if (!headers || typeof headers !== "object") return headers;
  const out = {};

  for (const [name, value] of Object.entries(headers)) {
    out[name] = isSecretHeader(name) ? REDACTED : value;
  }

  return out;
}

/**
 * Normalises an event to the shape the live panel renders, redacting headers.
 * @param {object} event - Raw logger event.
 * @param {number} id - Cursor assigned by the buffer.
 * @returns {object} Normalised, redacted event.
 */
function normalise(event, id) {
  const e = event || {};

  // Keep every field the emitter supplied, then fill in the canonical shape the
  // live panel reads, so nothing an event already carried is lost.
  return {
    ...e,
    id: e.id !== undefined ? e.id : id,
    ts: e.ts || e.timestamp || new Date().toISOString(),
    level: e.level || "info",
    service: e.service || null,
    type: e.type || null,
    category: e.category || null,
    turnId: e.turnId || null,
    outcome: e.outcome !== undefined ? e.outcome : null,
    attempts: e.attempts !== undefined ? e.attempts : null,
    switches: e.switches !== undefined ? e.switches : null,
    requestId: e.requestId || null,
    sessionId: e.sessionId || null,
    message: e.message || "",
    provider: e.provider || null,
    model: e.model || null,
    tokensIn: e.tokensIn !== undefined ? e.tokensIn : null,
    tokensOut: e.tokensOut !== undefined ? e.tokensOut : null,
    costUsd: e.costUsd !== undefined ? e.costUsd : null,
    latencyMs: e.latencyMs !== undefined ? e.latencyMs : null,
    prompt: e.prompt !== undefined ? e.prompt : null,
    body: e.body !== undefined ? e.body : null,
    headersSent: redactHeaders(e.headersSent) || null,
    headersReceived: redactHeaders(e.headersReceived) || null,
  };
}

/**
 * Stores one event and notifies subscribers. Returns the stored event so the
 * caller can pass the redacted version to its file sink.
 * @param {object} event - Raw logger event.
 * @returns {object} Stored, redacted event.
 */
function record(event) {
  const id = nextId;
  nextId += 1;
  const stored = normalise(event, id);
  stored.id = id;
  events.push(stored);

  if (events.length > BUFFER_LIMIT) {
    events = events.slice(events.length - BUFFER_LIMIT);
  }

  for (const notify of subscribers) {
    try {
      notify(stored);
    } catch (_) {
      /* A slow subscriber must not break logging. */
    }
  }

  return stored;
}

/**
 * Returns buffered events newer than a cursor.
 * @param {number} [since=0] - Last cursor the caller saw (0 returns everything).
 * @param {number} [limit=200] - Maximum events to return.
 * @returns {Array<object>} Events after the cursor, oldest first.
 */
function getEvents(since = 0, limit = 200) {
  const after = Number(since) || 0;
  const max = Math.max(1, Math.min(Number(limit) || 200, BUFFER_LIMIT));

  return events.filter((e) => e.id > after).slice(0, max);
}

/**
 * Returns the cursor of the newest buffered event (0 when empty).
 * @returns {number} Newest event id.
 */
function getCursor() {
  return events.length > 0 ? events[events.length - 1].id : 0;
}

/**
 * Subscribes to new events.
 * @param {Function} fn - Called with each stored event.
 * @returns {Function} Unsubscribe function.
 */
function subscribe(fn) {
  subscribers.add(fn);

  return () => subscribers.delete(fn);
}

/**
 * Clears the buffer and subscribers. Test seam only.
 * @returns {void}
 */
function reset() {
  events = [];
  nextId = 1;
  subscribers.clear();
}

module.exports = {
  BUFFER_LIMIT,
  REDACTED,
  isSecretHeader,
  redactHeaders,
  normalise,
  record,
  getEvents,
  getCursor,
  subscribe,
  reset,
};
