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
const { createLogger } = require("./logger");
const { createRequestLogger } = require("./request-log");
const { classify } = require("./classifier");

/**
 * Truncates text to the terminal width (single line, ellipsis when cut).
 *
 * @param {string} text - Text to truncate.
 * @returns {string} Single-line text truncated to terminal width.
 */
function truncateToTerminalWidth(text) {
  const width = process.stdout.columns || 80;
  const line = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (line.length <= width) return line;
  return line.slice(0, Math.max(width - 1, 0)) + "…";
}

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

  app.use(createRequestLogger("OllaClass", { debug }));
  app.use(express.json({ limit: "50mb" }));

  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: "OllaClass",
      port: config.server.classPort,
    });
  });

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
          `prompt: ${truncateToTerminalWidth(prompt)}`,
          {
            requestId: req.id,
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

      const reply = await classify(prompt, action, body, config, adapter, {
        debug,
        log,
      });
      // INFO essentials: always log the reply category (and confidence).
      log.log(
        "classification_reply",
        `reply: category=${reply.category} confidence=${reply.confidence}`,
        {
          requestId: req.id,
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
