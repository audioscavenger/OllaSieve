/*
 * src/class-server.js - OllaClass Express app factory.
 *
 * Thin HTTP adapter over the classifier deep module (src/classifier.js).
 * Exposes:
 *   GET /health           - health endpoint
 *   POST /v1/systemone    - Jev-style classifier proxy to tev1 (port 11433)
 *
 * All classification logic lives in src/classifier.js; this module only
 * handles HTTP concerns: parsing, validation, status mapping, logging.
 */

const express = require("express");
const {
  createLogger,
  resolveLogWidth,
  truncateToWidth,
} = require("../common/logger");
const { createRequestLogger } = require("../common/request-log");
const { classify } = require("./classifier");

/**
 * Creates the OllaClass Express application.
 *
 * @param {object} config - Full config (server.classPort, class.* settings).
 * @param {object} adapter - Transport to tev1 (RealAdapter / MockAdapter).
 * @param {object} [options] - Optional flags; { debug, sink } enables deep debug tracing.
 * @returns {express.Application} Configured Express app.
 */
function createClassApp(config, adapter, options = {}) {
  const app = express();
  const opts = options || {};
  const debug = Boolean(opts.debug);
  const log = createLogger("OllaClass", {
    debug,
    sink: opts.sink,
    logPath: opts.logPath,
    maxBytes: opts.maxBytes,
  });

  // Optional usage ledger: classification stats are recorded next to Turns.
  const usageDb = opts.usageDb || null;

  /**
   * Records one classification for stats. Best effort: a missing table must
   * never fail a classification.
   * @param {object} reply - Classifier reply { category, confidence }.
   * @param {number} startedAt - Epoch ms when the classification started.
   * @param {object} req - Express request.
   * @returns {void}
   */
  function recordClassification(reply, startedAt, req) {
    if (!usageDb) return;
    try {
      usageDb
        .prepare(
          `INSERT INTO class_events (category, confidence, latency_ms, session_id, ts)
           VALUES (?, ?, ?, ?, datetime('now'))`
        )
        .run(
          (reply && reply.category) || null,
          (reply && reply.confidence) || 0,
          Date.now() - startedAt,
          ((req && req.headers) || {})["x-opencode-session-id"] || null
        );
    } catch (_) {
      /* Ledger is best effort. */
    }
  }

  app.use(createRequestLogger("OllaClass", { debug }));
  app.use(express.json({ limit: "50mb" }));

  /**
   * @openapi
   * /class/health:
   *   get:
   *     operationId: getClassHealth
   *     summary: OllaClass health on port 11401
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: "OllaClass",
      port: config.server.classPort,
    });
  });

  /**
   * @openapi
   * /v1/systemone:
   *   post:
   *     operationId: postClassSystemOne
   *     responses:
   *       '200':
   *         description: OK
   */
  app.post("/v1/systemone", async (req, res) => {
    try {
      const body = req.body || {};
      const prompt =
        body.prompt ||
        (body.state && body.state.request) ||
        (body.state && body.state.prompt);
      const action =
        body.action || (body.state && body.state.action) || "implement";

      // INFO essentials: always log the prompt (terminal-width truncated).
      if (prompt) {
        log.log(
          "classification_prompt",
          `prompt: ${truncateToWidth(prompt, resolveLogWidth(config))}`,
          {
            requestId: req.id,
            sessionId:
              ((req.headers || {})["x-opencode-session-id"]) || null,
          }
        );
      }

      if (debug) {
        log.debug(
          "classification_request",
          `classification request: prompt=${prompt} action=${action || "implement"}`,
          { requestId: req.id, prompt, action: action || "implement" }
        );
      }

      if (!prompt) {
        return res
          .status(400)
          .json({ error: "Missing prompt in request body", rawBody: body });
      }

      if (!adapter) {
        return res
          .status(501)
          .json({ error: "Classifier transport unavailable" });
      }

      const classifyStartedAt = Date.now();
      const reply = await classify(prompt, action, body, config, adapter, {
        debug,
        log,
      });
      recordClassification(reply, classifyStartedAt, req);
      // INFO essentials: always log the reply category (and confidence).
      log.log(
        "classification_reply",
        `reply: category=${reply.category} confidence=${reply.confidence}`,
        {
          requestId: req.id,
          sessionId:
            ((req.headers || {})["x-opencode-session-id"]) || null,
          category: reply.category,
          confidence: reply.confidence,
        }
      );
      return res.json(reply);
    } catch (err) {
      const status = (err && err.status) || 500;
      if (status === 503) {
        console.error("OllaClass: tev1 unavailable after retry:", err.detail);
      } else if (status !== 500) {
        // tev1 error path already logged via debug; keep quiet here
      } else {
        console.error("OllaClass error:", err.message);
      }
      return res
        .status(status)
        .json(
          status === 503
            ? { error: "Classifier unavailable", detail: err.detail }
            : status >= 400 && status < 500
              ? { error: "tev1 error", detail: err.detail }
              : { error: "Classification failed", detail: err.message }
        );
    }
  });

  return app;
}

module.exports = { createClassApp };
