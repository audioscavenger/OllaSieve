/*
 * backend/surf/turns.js - Turn identity and Turn ledger writes.
 *
 * A Turn is one agent loop; a Request is one provider call. The OllaSurf edge
 * groups Requests into a Turn by the agent session headers. When no session
 * header exists, the Turn id equals the Request id, so one Request is one Turn.
 */

const crypto = require("crypto");

/**
 * Header carrying the agent session id, used to group Requests into a Turn.
 * @constant {string}
 */
const SESSION_HEADER = "x-opencode-session-id";

/**
 * Header carrying the parent session id on sub-agent Requests.
 * @constant {string}
 */
const PARENT_HEADER = "x-parent-session-id";

/**
 * Resolves Turn identity for one incoming Request.
 *
 * @param {object} req - Express request (id, headers).
 * @returns {{turnId: string, requestId: string, sessionId: string|null, isSubAgent: boolean}}
 */
function resolveTurn(req) {
  const headers = (req && req.headers) || {};
  const requestId = (req && req.id) || crypto.randomUUID();
  const sessionId = headers[SESSION_HEADER] || null;
  const isSubAgent = Boolean(headers[PARENT_HEADER]);

  return {
    turnId: sessionId || requestId,
    requestId,
    sessionId,
    isSubAgent,
  };
}

/**
 * Opens or accumulates a Turn row. Called once per Request: the first Request
 * of a session inserts the row, later ones add to it.
 *
 * @param {import("better-sqlite3").Database} db - Usage entity database.
 * @param {object} turn - Turn identity from resolveTurn().
 * @param {object} facts - { category, provider, model, tokensIn, tokensOut, costUsd, durationMs, switches, outcome }
 * @returns {void}
 */
function recordTurn(db, turn, facts) {
  if (!db || !turn) return;
  const f = facts || {};

  try {
    const existing = db
      .prepare("SELECT id FROM turn_events WHERE id = ?")
      .get(turn.turnId);

    if (existing) {
      db.prepare(
        `UPDATE turn_events
            SET requests = requests + 1,
                tokens_in = tokens_in + ?,
                tokens_out = tokens_out + ?,
                cost_usd = cost_usd + ?,
                duration_ms = duration_ms + ?,
                switches = switches + ?,
                category = COALESCE(?, category),
                provider = COALESCE(?, provider),
                model = COALESCE(?, model),
                outcome = COALESCE(?, outcome)
          WHERE id = ?`
      ).run(
        f.tokensIn || 0,
        f.tokensOut || 0,
        f.costUsd || 0,
        f.durationMs || 0,
        f.switches || 0,
        f.category || null,
        f.provider || null,
        f.model || null,
        f.outcome || null,
        turn.turnId
      );

      return;
    }

    db.prepare(
      `INSERT INTO turn_events
         (id, session_id, category, provider, model, requests, tokens_in, tokens_out, cost_usd, duration_ms, switches, outcome)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`
    ).run(
      turn.turnId,
      turn.sessionId,
      f.category || null,
      f.provider || null,
      f.model || null,
      f.tokensIn || 0,
      f.tokensOut || 0,
      f.costUsd || 0,
      f.durationMs || 0,
      f.switches || 0,
      f.outcome || null
    );
  } catch (_) {
    /* Ledger is best effort: a missing table must not fail a Request. */
  }
}

module.exports = { resolveTurn, recordTurn, SESSION_HEADER, PARENT_HEADER };
