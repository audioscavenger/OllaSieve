/*
 * backend/surf-server.js - OllaSurf proxy Express app factory.
 *
 * The OllaSurf proxy is the HTTP edge on :11400. It receives OpenAI-compatible
 * requests, classifies the prompt via OllaClass, routes through the pool rank
 * (from settings.db), records usage against caps, enforces exhaustion and
 * fallback, and returns out-of-band breach status when a cap is hit.
 *
 * Dependency graph:
 *   index.js -> createSurfApp(config, adapter, dbs) -> pools.js, classifier.js, db.js, exhaustion.js, breach.js, paid-limit.js, local-models.js
 */

const express = require("express");

const {
  createLogger,
  resolveLogWidth,
  truncateToWidth,
} = require("../common/logger");

const { createRequestLogger } = require("../common/request-log");
const { classify } = require("../class/classifier");
const { getPools } = require("../gateway/pools");
const { createBreachResponse } = require("../gateway/breach");
const { resolveTurn, recordTurn } = require("./turns");

/**
 * In-memory exhaustion state per pool entry id.
 * @type {Set<number>}
 */
const exhaustedEntries = new Set();

/**
 * In-memory account exhaustion state.
 * @type {Set<string>}
 */
const exhaustedAccounts = new Set();

/**
 * Creates the OllaSurf Express application.
 *
 * @param {object} config - Full config.
 * @param {object} adapter - ProviderAdapter transport (MockAdapter/RealAdapter).
 * @param {object} [dbs] - Injected DB handles for testing: { settings, usage, accounts }.
 * @param {object} [options] - Optional flags; { debug, sink } enables deep debug tracing.
 * @returns {express.Application} Configured Express app.
 */
/**
 * Returns true when a completed reply carries a tool-call-like fragment that
 * the agent cannot consume as structured output.
 * @param {any} body - Provider response body.
 * @returns {boolean} True when the reply looks malformed.
 */
function isMalformedReply(body) {
  const text = typeof body === "string" ? body : JSON.stringify(body || "");

  return (
    /<dots_function_call>/i.test(text) ||
    /<invoke\s+name=/i.test(text) ||
    /<function_call/i.test(text)
  );
}

function createSurfApp(config, adapter, dbs, options = {}) {
  const app = express();
  const opts = options || {};
  const debug = Boolean(opts.debug);

  const attemptTimeoutMs =
    opts.attemptTimeoutMs ||
    (config && config.surf && config.surf.attemptTimeoutMs) ||
    30000;

  const requestBudgetMs =
    opts.requestBudgetMs ||
    (config && config.surf && config.surf.requestBudgetMs) ||
    90000;

  const log = createLogger("OllaSurf", {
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
   * @openapi
   * /surf/health:
   *   get:
   *     operationId: getSurfHealth
   *     summary: OllaSurf health on port 11400
   *     responses:
   *       '200':
   *         description: OK
   */
  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: "OllaSurf",
      port: config.server.surfPort,
    });
  });

  /**
   * @openapi
   * /v1/chat/completions:
   *   post:
   *     operationId: postSurfChatCompletion
   *     responses:
   *       '200':
   *         description: OK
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

      // Turn identity: one agent loop, grouped by the agent session header.
      var turn = resolveTurn(req);
      var turnStartedAt = Date.now();
      var switches = 0;
      var outcome = "error";
      var attempts = 0;
      var lastEntry = null;
      var resultTokensIn = 0;
      var resultTokensOut = 0;
      var resultCostUsd = 0;
      var malformedCount = 0;
      var firstPoolEntry = null;

      // Classify the prompt
      var category = "implement";

      try {
        const result = await classify(
          prompt,
          "implement",
          body,
          config,
          adapter,
          {
            debug,
            log,
          }
        );

        category = result.category || "implement";
      } catch (e) {
        // Classification failed; default to implement
      }

      // Persisted AUTO mode: when off, only an explicit model (not "auto") routes.
      const persistedAuto = settingsDb
        ? (() => {
            try {
              const r = settingsDb
                .prepare(
                  "SELECT value FROM settings WHERE key = 'surf.autoMode'"
                )
                .get();

              return !r || r.value !== "false";
            } catch (_) {
              return true;
            }
          })()
        : true;

      // Whether the request asked OllaSurf to route automatically.
      const autoMode =
        persistedAuto &&
        (!body.model ||
          body.model === "auto" ||
          body.model === "ollasurf/auto");

      // Get all pools from settings
      const allPools = settingsDb ? getPools(settingsDb) : [];

      // Filter pools for this category, sorted by rank
      const categoryPools = allPools
        .filter((p) => p.name === category)
        .sort((a, b) => (a.rank || 0) - (b.rank || 0));

      // If no pools for this category, try all pools
      const poolsToTry =
        categoryPools.length > 0
          ? categoryPools
          : allPools.sort((a, b) => (a.rank || 0) - (b.rank || 0));

      firstPoolEntry = poolsToTry.length > 0 ? poolsToTry[0] : null;

      if (poolsToTry.length === 0) {
        return res.status(503).json({
          error: "no_pools_available",
          detail: "No pool entries configured",
          category,
        });
      }

      // INFO essentials: one prompt line with turn stats + provider/model.
      const firstEntry = poolsToTry[0];
      log.log(
        "prompt_sent",
        `prompt: ${truncateToWidth(prompt, resolveLogWidth(config))} turns=${messages.length} messages=${messages.length} category=${category} provider=${firstEntry.provider} model=${firstEntry.model}`,
        {
          requestId: turn.requestId,
          turnId: turn.turnId,
          sessionId: turn.sessionId,
          category,
          provider: firstEntry.provider,
          model: firstEntry.model,
          messageCount: messages.length,
        }
      );

      // Walk pool rank with exhaustion and fallback
      const tried = new Set();
      let lastProvider = null;
      let lastModel = null;
      let fallbackChain = [category];

      // Build fallback chain
      const FALLBACK = {
        hard_reasoning: ["implement", "research", "trivial"],
        implement: ["research", "trivial"],
        research: ["trivial"],
        trivial: [],
      };

      fallbackChain = [category, ...(FALLBACK[category] || [])];

      for (const poolName of fallbackChain) {
        const entries = poolsToTry
          .filter((p) => p.name === poolName)
          .sort((a, b) => (a.rank || 0) - (b.rank || 0));

        for (const entry of entries) {
          // Bound the whole Request: stop the pool walk when the budget is spent.
          if (Date.now() - turnStartedAt >= requestBudgetMs) {
            outcome = "timeout";

            return res.status(504).json({
              error: {
                code: "request_timeout",
                type: "request_timeout",
                message: "Request timed out",
              },
            });
          }

          // Skip exhausted entries
          if (exhaustedEntries.has(entry.id)) continue;

          if (exhaustedAccounts.has(entry.account)) continue;

          tried.add(entry.id);
          attempts += 1;
          lastEntry = entry;

          // INFO essentials: AUTO switch line when provider/model changes.
          if (
            autoMode &&
            lastProvider !== null &&
            (lastProvider !== entry.provider || lastModel !== entry.model)
          ) {
            switches += 1;
            log.log(
              "auto_switch",
              `auto switch: ${lastProvider}/${lastModel} -> ${entry.provider}/${entry.model}`,
              {
                requestId: req.id,
                fromProvider: lastProvider,
                fromModel: lastModel,
                toProvider: entry.provider,
                toModel: entry.model,
              }
            );
          }

          lastProvider = entry.provider;
          lastModel = entry.model;

          try {
            // Forward the agent's request body unchanged except for the routed
            // model and an explicit non-streaming upstream call; only the
            // transport fields (url, headers) are consumed here.
            const {
              url: requestUrl,
              headers: requestHeaders,
              ...forwardedBody
            } = body || {};

            const request = {
              method: "POST",
              url: requestUrl || "https://api.example.com/v1/chat/completions",
              headers: {
                "Content-Type": "application/json",
                ...requestHeaders,
              },
              body: { ...forwardedBody, model: entry.model, stream: false },
            };

            // Debug mode shows the full prompt, body and sent headers.
            log.debug("provider_request", "provider request body", {
              requestId: turn.requestId,
              turnId: turn.turnId,
              sessionId: turn.sessionId,
              category,
              provider: entry.provider,
              model: entry.model,
              prompt,
              body: request.body,
              headersSent: request.headers,
            });

            const response = await (function () {
              return new Promise((resolve, reject) => {
                const timer = setTimeout(
                  () => reject(new Error("attempt timeout")),
                  attemptTimeoutMs
                );

                adapter
                  .call(request)
                  .then((r) => {
                    clearTimeout(timer);
                    resolve(r);
                  })
                  .catch((e) => {
                    clearTimeout(timer);
                    reject(e);
                  });
              });
            })();

            // Malformed reply: a completed reply the agent cannot consume. Retry
            // once on the next pool entry; a second malformed reply is terminal.
            if (isMalformedReply(response.body)) {
              if (malformedCount >= 1) {
                outcome = "malformed";

                return res.status(502).json({
                  error: {
                    code: "malformed_reply",
                    type: "malformed_reply",
                    message: "Malformed reply from upstream",
                  },
                });
              }

              malformedCount += 1;
              continue;
            }

            // Record usage: one row per Request, carrying its Turn identity.
            if (usageDb) {
              try {
                usageDb
                  .prepare(
                    `INSERT INTO usage_events
                       (provider_id, model, tokens_in, tokens_out, status, turn_id, request_id, session_id, is_sub_agent, ts)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
                  )
                  .run(
                    entry.provider,
                    entry.model,
                    response.usage ? response.usage.tokensIn || 0 : 0,
                    response.usage ? response.usage.tokensOut || 0 : 0,
                    response.status || 200,
                    turn.turnId,
                    turn.requestId,
                    turn.sessionId,
                    turn.isSubAgent ? 1 : 0
                  );
              } catch (e) {
                // Table might not exist; ignore
              }
            }

            // Record the Turn: one row per agent loop, accumulated per Request.
            resultTokensIn = response.usage ? response.usage.tokensIn || 0 : 0;
            resultTokensOut = response.usage
              ? response.usage.tokensOut || 0
              : 0;
            resultCostUsd =
              response.usage && response.usage.costUsd
                ? response.usage.costUsd
                : 0;
            outcome = "ok";
            recordTurn(usageDb, turn, {
              category,
              provider: entry.provider,
              model: entry.model,
              tokensIn: response.usage ? response.usage.tokensIn || 0 : 0,
              tokensOut: response.usage ? response.usage.tokensOut || 0 : 0,
              costUsd:
                response.usage && response.usage.costUsd
                  ? response.usage.costUsd
                  : 0,
              durationMs: Date.now() - turnStartedAt,
              switches,
              outcome: "ok",
            });

            // Debug mode shows the reply body and received headers.
            log.debug("provider_response", "provider response body", {
              requestId: turn.requestId,
              turnId: turn.turnId,
              provider: entry.provider,
              model: entry.model,
              status: response.status,
              latencyMs: response.latencyMs,
              tokensIn: response.usage ? response.usage.tokensIn || 0 : 0,
              tokensOut: response.usage ? response.usage.tokensOut || 0 : 0,
              body: response.body,
              headersReceived: response.headers || null,
            });

            // Check for breach (429/403 or cap exceeded)
            if (response.status === 429 || response.status === 403) {
              // Mark account as exhausted
              exhaustedAccounts.add(entry.account);
              // Mark this entry as exhausted
              exhaustedEntries.add(entry.id);

              // Record the breach against the Turn so stats see the outcome.
              outcome = "breach";
              recordTurn(usageDb, turn, {
                category,
                provider: entry.provider,
                model: entry.model,
                durationMs: Date.now() - turnStartedAt,
                switches,
                outcome: "breach",
              });

              // Return out-of-band breach status
              const remaining = 0;

              return res.status(response.status).json(
                createBreachResponse({
                  status: response.status,
                  message:
                    response.status === 429 ? "Rate limited" : "Forbidden",
                  model: entry.model,
                  provider: entry.provider,
                  remaining,
                })
              );
            }

            // Success - return response
            return res.status(response.status).json(response.body);
          } catch (err) {
            if (err && err.message === "attempt timeout") {
              // Attempt exceeded its bound; abandon it and try the next entry.
              outcome = "timeout";
              continue;
            }

            // Network error - mark entry as exhausted and continue
            exhaustedEntries.add(entry.id);
            continue;
          }
        }
      }

      // All entries exhausted
      if (outcome !== "timeout" && outcome !== "malformed")
        outcome = "exhausted";

      return res.status(503).json({
        error: "all_pools_exhausted",
        detail: "All pool entries are exhausted",
        category,
      });
    } catch (err) {
      outcome = "error";

      return res
        .status(500)
        .json({ error: "Routing failed", detail: err.message });
    } finally {
      // One request_completed line per Request, on every terminal path.
      const completionEntry = lastEntry || firstPoolEntry;

      if (turn && completionEntry) {
        log.log(
          "request_completed",
          `${completionEntry.provider}/${completionEntry.model} outcome=${outcome}`,
          {
            turnId: turn.turnId,
            requestId: turn.requestId,
            sessionId: turn.sessionId,
            category,
            provider: completionEntry.provider,
            model: completionEntry.model,
            tokensIn: resultTokensIn,
            tokensOut: resultTokensOut,
            costUsd: resultCostUsd,
            latencyMs: Date.now() - turnStartedAt,
            outcome,
            attempts,
            switches,
          }
        );
      }
    }
  });

  return app;
}

module.exports = { createSurfApp };
