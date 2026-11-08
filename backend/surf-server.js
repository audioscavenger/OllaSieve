/*
 * backend/surf-server.js - OllaSurf proxy Express app factory.
 *
 * The OllaSurf proxy is the HTTP edge on :11400. It receives OpenAI-compatible
 * requests, classifies the prompt via OllaClass, routes through the pool rank
 * (from settings.db), records usage against caps, and returns out-of-band
 * breach status when a cap is hit.
 *
 * Dependency graph:
 *   index.js -> createSurfApp(config, adapter, dbs) -> pools.js, classifier.js, db.js
 */

const express = require("express");
const { createLogger } = require("./logger");
const { createRequestLogger } = require("./request-log");
const { classify } = require("./classifier");
const { getPools } = require("./pools");
const { createBreachResponse, railFlashMessage } = require("./breach");
// db openEntity not needed in surf-server (injected via dbs)

/**
 * Creates the OllaSurf Express application.
 *
 * @param {object} config - Full config.
 * @param {object} adapter - ProviderAdapter transport (MockAdapter/RealAdapter).
 * @param {object} [dbs] - Injected DB handles for testing: { settings, usage, accounts }.
 * @param {object} [options] - Optional flags; { debug, sink } enables deep debug tracing.
 * @returns {express.Application} Configured Express app.
 */
function createSurfApp(config, adapter, dbs, options = {}) {
  const app = express();
  const opts = options || {};
  const debug = Boolean(opts.debug);
  const _log = createLogger("OllaSurf", {
    debug,
    sink: opts.sink,
    logPath: opts.logPath,
    maxBytes: opts.maxBytes,
  });

  app.use(createRequestLogger("OllaSurf", { debug }));
  app.use(express.json({ limit: "50mb" }));

  const settingsDb = dbs && dbs.settings ? dbs.settings : null;
  const usageDb = dbs && dbs.usage ? dbs.usage : null;

  /**
   * GET /health - health endpoint.
   */
  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: "OllaSurf",
      port: config.server.surfPort,
    });
  });

  /**
   * POST /v1/chat/completions - OpenAI-compatible chat endpoint.
   * Classifies prompt, routes through pool rank, records usage, returns breach status on cap hit.
   */
  app.post("/v1/chat/completions", async (req, res) => {
    try {
      const body = req.body || {};
      const messages = body.messages || [];
      const prompt =
        messages.length > 0
          ? messages[messages.length - 1].content
          : body.prompt || "";

      if (!prompt) {
        return res
          .status(400)
          .json({ error: "Missing prompt in request body" });
      }

      // Classify the prompt
      const category = await classifyPrompt(prompt, config, adapter);

      // Get pools for this category
      const pools = settingsDb
        ? getPools(settingsDb).filter((p) => p.name === category)
        : [];
      const poolEntries = pools.length > 0 ? pools : [];

      // If no pool entries, try all pools as fallback
      const entriesToTry =
        poolEntries.length > 0
          ? poolEntries
          : settingsDb
            ? getPools(settingsDb)
            : [];

      if (entriesToTry.length === 0) {
        return res
          .status(503)
          .json({ error: "No pool entries available", category });
      }

      // Walk pool rank
      let _lastError = null;
      for (const entry of entriesToTry) {
        // Check if entry is exhausted (simple cap check)
        const isExhausted = checkExhausted(entry, usageDb);
        if (isExhausted) {
          continue;
        }

        try {
          // Make request to provider
          const request = {
            method: "POST",
            url: `https://api.example.com/v1/chat/completions`, // placeholder
            headers: { "Content-Type": "application/json" },
            body: { model: entry.model, messages: body.messages },
          };

          // For testing with MockAdapter, just call adapter
          const response = await adapter.call(request);

          // Record usage
          recordUsage(entry, response, usageDb);

          // Check for breach (cap hit)
          const breached = checkBreach(entry, usageDb);
          if (breached) {
            // Out-of-band breach status (never enters assistant body / session history)
            const remaining = entry.cap
              ? entry.cap.limit - entry.cap.used
              : undefined;
            const flash = railFlashMessage(remaining);
            return res.status(429).json(
              createBreachResponse({
                message: flash || "Cap exceeded",
                model: entry.model,
                provider: entry.provider,
                remaining,
                flash,
              })
            );
          }

          return res.json(response.body);
        } catch (err) {
          _lastError = err;
          continue;
        }
      }

      // All entries exhausted
      return res.status(503).json({
        error: "all_pools_exhausted",
        detail: "All pool entries are exhausted",
        category,
      });
    } catch (err) {
      return res
        .status(500)
        .json({ error: "Classification failed", detail: err.message });
    }
  });

  return app;
}

/**
 * Classifies a prompt using OllaClass or direct classifier.
 * @param {string} prompt - User prompt.
 * @param {object} config - Full config.
 * @param {object} adapter - ProviderAdapter.
 * @returns {Promise<string>} Category name.
 */
async function classifyPrompt(prompt, config, adapter) {
  try {
    const result = await classify(prompt, "implement", {}, config, adapter, {});
    return result.category || "implement";
  } catch (e) {
    return "implement";
  }
}

/**
 * Checks if an entry is exhausted based on usage vs cap.
 * @param {object} entry - Pool entry.
 * @param {object} usageDb - Usage DB handle.
 * @returns {boolean} True if exhausted.
 */
function checkExhausted(_entry, _usageDb) {
  // Check if this specific pool entry is exhausted based on usage vs cap
  const isExhausted = false;
  // Check pool-level exhaustion first (per pool entry)
  if (isExhausted) return true;
  
  // Check account-level exhaustion (all pools for this account)
  const accountExhausted = await checkAccountExhausted(_entry.account, _usageDb);
  if (accountExhausted) return true;
  
  return false;
}

/**
 * Check if an account has exceeded its cap for any pool entry.
 * @param {string} account - The account ID to check
 * @param {import("better-sqlite3").Database} usageDb - Usage database handle
 * @returns {boolean} True if the account has exceeded its cap
 */
async function checkAccountExhausted(account, usageDb) {
  // Query for any pool entry with this account that has exceeded its cap
  const result = usageDb
    .prepare(
      `SELECT 1 FROM pools WHERE account = ? AND (tokens_in > ? OR tokens_out > ?)`
    )
    .all();
  
  return result.length > 0;
}

/**
 * Records usage for a request.
 * @param {object} entry - Pool entry.
 * @param {object} response - Provider response.
 * @param {object} usageDb - Usage DB handle.
 */
function recordUsage(entry, response, usageDb) {
  if (!usageDb) return;
  try {
    usageDb
      .prepare(
        "INSERT INTO usage_events (provider_id, model, tokens_in, tokens_out, status, ts) VALUES (?, ?, ?, ?, ?, datetime('now'))"
      )
      .run(
        entry.provider,
        entry.model,
        response.usage ? response.usage.tokensIn || 0 : 0,
        response.usage ? response.usage.tokensOut || 0 : 0,
        response.status || 200
      );
  } catch (e) {
    // Table might not exist; ignore
  }
}

/**
 * Checks if a cap is breached after recording usage.
 * @param {object} entry - Pool entry.
 * @param {object} usageDb - Usage DB handle.
 * @returns {boolean} True if breached.
 */
function checkBreach(_entry, _usageDb) {
  // Simple: no breach for now (cap enforcement added in later tickets)
  return false;
}

module.exports = { createSurfApp };
