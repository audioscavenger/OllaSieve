/*
 * src/class-server.js - OllaClass Express app factory.
 *
 * Creates an Express application for the OllaClass classifier server.
 * Exposes:
 *   GET /health           - health endpoint
 *   POST /v1/systemone    - Jev-style classifier proxy to tev1 (port 11433)
 *
 * Flow:
 *   1. Receive request from OpenChamber (or OllaSurf) at /v1/systemone
 *   2. Normalize prompt/action/model from either OpenChamber or internal format
 *   3. POST to tev1Endpoint (default http://127.0.0.1:11433/v1/systemone)
 *   4. Parse tev1 response: category, confidence, is_clear, probabilities
 *   5. Apply confidence gating (threshold 0.6, is_clear 0.5): below -> fallbackCategory
 *   6. Return normalized JSON to OpenChamber (or OllaSurf) for tier routing
 *
 * tev1 runs CPU-only on Ollama (:11433). First request may fail (session quirk)
 * - retry once before giving up with 503.
 *
 * OpenChamber test format (verified working 2026-10-29):
 *   POST /v1/systemone  Content-Type: application/json
 *   {
 *     "state": { "request": "Which of these is a colour: blue or table?" },
 *     "questions": {
 *       "probe": {
 *         "type": "choice",
 *         "instructions": "Pick the word that names a colour.",
 *         "criteria": { "blue": "A colour.", "table": "A piece of furniture." }
 *       }
 *     },
 *     "model": "auto"
 *   }
 *
 * Expected reply (OpenChamber accepts this as a Jev answer):
 *   {
 *     "model": "tev1:0.8b",
 *     "answers": {
 *       "probe": {
 *         "type": "choice",
 *         "choice": "blue",
 *         "probabilities": { "blue": 0.92, "table": 0.08 },
 *         "confidence": 0.84
 *       }
 *     },
 *     "usage": { "input_tokens": 131, "output_tokens": 0 },
 *     "category": "blue",
 *     "confidence": 0.84,
 *     "low_confidence": false
 *   }
 *
 * OpenChamber's "model" field is normalized: "auto" or "ollasurf/auto" maps to
 * config.class.tev1Model (default "tev1:0.8b") before forwarding to tev1.
 *
 * Internal OllaSurf format (ollasurf/auto routing):
 *   { prompt: "...", action: "implement" }
 * This is wrapped by buildJevPayload() into the Jev-style payload.
 */

const express = require("express");
const { createLogger } = require("./logger");
const { createRequestLogger } = require("./request-log");

/**
 * Creates the OllaClass Express application.
 *
 * @param {object} config - Full config (server.classPort, class.* settings).
 * @param {ProviderAdapter} adapter - Transport to tev1 (RealAdapter / MockAdapter).
 * @param {object} [options] - Optional flags; { debug: boolean, sink: Function } enables deep debug tracing and event injection.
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
  // One-line-per-request access logging across all OllaClass routes (incl. /health, /v1/systemone)
  app.use(createRequestLogger("OllaClass", { debug }));
  app.use(express.json({ limit: "50mb" }));

  // Health endpoint - used by load balancers / startup scripts
  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      service: "OllaClass",
      port: config.server.classPort,
    });
  });

  /**
   * POST /v1/systemone - classify a prompt via tev1 and return category.
   * Called by OllaSurf's classifyAndRoute() for ollasurf/auto routing.
   */
  app.post("/v1/systemone", async (req, res) => {
    try {
      // Extract prompt and action from either internal format ({ prompt, action }) or OpenChamber format ({ state: { request }, state: { action }})
      const body = req.body || {};
      const prompt =
        body.prompt ||
        (body.state && body.state.request) ||
        (body.state && body.state.prompt);
      const action =
        body.action || (body.state && body.state.action) || "implement";

      /*
       * Deep debug: trace the classification request received from OllaSurf,
       * including the raw body, before any validation runs.
       * Debug lines are console-only deep traces.
       */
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

      const tev1Endpoint =
        config.class.tev1Endpoint || "http://127.0.0.1:11433/v1/systemone";

      // If no adapter was injected, the classifier transport is unavailable -> 501.
      if (!adapter) {
        return res
          .status(501)
          .json({ error: "Classifier transport unavailable" });
      }

      /*
       * Deep debug: trace the classification request received from OllaSurf,
       * the Jev-wrapped payload sent to tev1, tev1's reply, and the normalized
       * reply sent back to OllaSurf. Debug lines are console-only deep traces.
       */
      if (debug) {
        log.debug(
          "classification_request",
          `classification request: prompt=${prompt} action=${action || "implement"}`,
          { requestId: req.id, prompt, action: action || "implement" }
        );
      }

      // Normalize model: if it's "auto" or a virtual model, use the configured tev1 model
      let model = body.model || config.class.tev1Model;
      if (model === "auto" || model === "ollasurf/auto") {
        model = config.class.tev1Model;
      }

      /* Build or forward payload for tev1. If body.state + body.questions present (OpenChamber format), pass through unchanged; else build Jev payload (internal OllaSurf format). */
      let payload;
      if (body.state && body.questions) {
        // OpenChamber format: forward with normalization (criteria owned by OC)
        payload = {
          model,
          state: {
            prompt,
            action,
          },
          questions: body.questions,
        };
      } else {
        // Internal format: build Jev-style payload
        payload = buildJevPayload(prompt, action, config);
      }

      if (debug) {
        log.debug(
          "jev_payload",
          `jev payload sent to tev1: ${JSON.stringify(payload)}`,
          { requestId: req.id, prompt, action: action || "implement" }
        );
      }

      // POST to tev1 endpoint
      const request = {
        method: "POST",
        url: tev1Endpoint,
        headers: { "Content-Type": "application/json" },
        body: payload,
      };

      let response;
      try {
        response = await adapter.call(request);
      } catch (err) {
        // Warm-up retry: first request to tev1 may fail (session quirk)
        console.log("OllaClass: first tev1 request failed, retrying once...");
        try {
          response = await adapter.call(request);
        } catch (err2) {
          console.error(
            "OllaClass: tev1 unavailable after retry:",
            err2.message
          );
          return res
            .status(503)
            .json({ error: "Classifier unavailable", detail: err2.message });
        }
      }

      if (response.status !== 200) {
        if (debug) {
          log.debug(
            "tev1_response",
            `tev1 response rejected: status=${response.status} body=${JSON.stringify(response.body)}`,
            { requestId: req.id, status: response.status }
          );
        }
        return res
          .status(response.status)
          .json({ error: "tev1 error", detail: response.body });
      }

      // Deep debug: trace tev1's raw reply.
      if (debug) {
        log.debug(
          "tev1_response",
          `tev1 response: status=${response.status} body=${JSON.stringify(response.body)}`,
          { requestId: req.id, status: response.status }
        );
      }

      // Parse tev1 response into normalized output
      const parsed = parseTev1Response(response.body);

      // Confidence gating - low confidence or unclear request -> fallback tier
      const threshold = config.class.confidenceThreshold || 0.6;
      const isClearThreshold = 0.5;

      let category =
        parsed.category || config.class.fallbackCategory || "implement";
      let confidence = parsed.confidence || 0;
      let lowConfidence = false;

      if (
        confidence < threshold ||
        (parsed.is_clear !== undefined && parsed.is_clear < isClearThreshold)
      ) {
        category = config.class.fallbackCategory || "implement";
        confidence = parsed.confidence || 0;
        lowConfidence = true;
      }

      const reply = {
        ...response.body,
        category,
        confidence,
        is_clear: parsed.is_clear,
        probabilities: parsed.probabilities,
        usage: parsed.usage,
        low_confidence: lowConfidence,
      };

      // Deep debug: trace the reply sent back to OllaSurf.
      if (debug) {
        log.debug(
          "reply_sent",
          `reply sent to ollasurf: category=${category} confidence=${confidence} low_confidence=${lowConfidence}`,
          {
            requestId: req.id,
            category,
            confidence: confidence,
            low_confidence: lowConfidence,
          }
        );
      }

      return res.json(reply);
    } catch (err) {
      console.error("OllaClass error:", err.message);
      return res
        .status(500)
        .json({ error: "Classification failed", detail: err.message });
    }
  });

  return app;
}

/**
 * Category criteria used to wrap tev1 choice questions.
 * Each criterion maps a category to a human-readable description tev1 can match against.
 */
const CATEGORY_CRITERIA = {
  trivial:
    "Rename a symbol, reformat code, fix a typo, add a comment, answer a short factual question, or run one obvious command. No new logic, no new code, no design judgement.",
  research:
    "Explain existing code or behaviour without changing it: explain how a module works, find where something is implemented, summarise what a change does. No edits, no plans.",
  implement:
    "Write new code: implement a specified function, endpoint, or component; write or fix tests; a localized bug fix with a known cause. Requires writing code.",
  hard_reasoning:
    "Debug a failure with unknown cause, plan or design across several modules, security, auth, concurrency, data migration, or money logic. Requires deep reasoning.",
};

/**
 * Builds the Jev-style payload tev1 expects.
 * Structure: { model, state: { prompt, action }, questions: { intent_category: choice(...), is_clear: noul(...) } }
 * Matches the payload format proven against tev1's /v1/systemone endpoint:
 *   model: <model name>
 *   state: { prompt, action }
 *   questions.intent_category: { type: 'choice', instructions: <str>, criteria: { <category>: <str> } }
 *   questions.is_clear: { type: 'noul', instructions: <str> }
 *
 * @param {string} prompt - User text to classify.
 * @param {string} [action='implement'] - Action hint ('implement', 'research', etc.).
 * @param {object} config - Full config (contains class.tev1Model).
 * @returns {object} Jev-compatible payload object.
 */
function buildJevPayload(prompt, action, config) {
  const categories = config.class.categories || [
    "trivial",
    "research",
    "implement",
    "hard_reasoning",
  ];
  const criteria = {};
  for (const cat of categories) {
    criteria[cat] = CATEGORY_CRITERIA[cat] || `Category: ${cat}.`;
  }

  return {
    model: config.class.tev1Model,
    state: {
      prompt,
      action: action || "implement",
    },
    questions: {
      intent_category: {
        type: "choice",
        instructions: "Which category best describes this prompt?",
        criteria,
      },
      is_clear: {
        type: "noul",
        instructions:
          "Is this prompt type and category choice unambiguous enough to route confidently?",
      },
    },
  };
}

/**
 * Parses a tev1 response body into normalized fields.
 * Handles multiple tev1 response shapes:
 *   - tev1 native: { answers: { <key>: { type, choice, probabilities, confidence, noul } } }
 *   - OpenAI-style: { choices: [{ choice, probabilities, confidence, is_clear }] }
 *   - flat legacy: { choice, probabilities, confidence, intent_category, ... }
 *
 * tev1 wraps each question's answer under "answers" keyed by the question name
 * (e.g. "probe", "intent_category"). This normalizes that wrapper into a single
 * source object before applying the same extraction logic to all shapes.
 *
 * @param {object} body - Raw tev1 response body.
 * @returns {{category, confidence, is_clear, probabilities, usage: object|null}}
 */
function parseTev1Response(body) {
  const result = {};

  // tev1 wraps answers under "answers": { <questionKey>: { type, choice, probabilities, confidence, noul } }
  // Extract the first non-empty answer object to normalize the response shape.
  let answer = null;
  if (body.answers && typeof body.answers === "object") {
    for (const key of Object.keys(body.answers)) {
      const a = body.answers[key];
      if (a && typeof a === "object") {
        answer = a;
        break;
      }
    }
  }

  // Use the answer object if present, otherwise fall back to the body itself.
  const src = answer || body;

  // Extract choice (intent_category selection)
  if (src.choice !== undefined) {
    result.category = src.choice;
  } else if (
    src.choices &&
    src.choices[0] &&
    src.choices[0].choice !== undefined
  ) {
    result.category = src.choices[0].choice;
  } else if (src.intent_category !== undefined) {
    result.category = src.intent_category;
  }

  // Extract probabilities
  if (src.probabilities !== undefined) {
    result.probabilities = src.probabilities;
  } else if (
    src.choices &&
    src.choices[0] &&
    src.choices[0].probabilities !== undefined
  ) {
    result.probabilities = src.choices[0].probabilities;
  } else if (src.intent_category_probabilities !== undefined) {
    result.probabilities = src.intent_category_probabilities;
  }

  // Extract confidence
  if (src.confidence !== undefined) {
    result.confidence = src.confidence;
  } else if (
    src.choices &&
    src.choices[0] &&
    src.choices[0].confidence !== undefined
  ) {
    result.confidence = src.choices[0].confidence;
  }

  // Extract noul (is_clear) - yes/no
  if (src.noul !== undefined) {
    result.is_clear = src.noul;
  } else if (src.is_clear !== undefined) {
    result.is_clear = src.is_clear;
  } else if (
    src.choices &&
    src.choices[0] &&
    src.choices[0].is_clear !== undefined
  ) {
    result.is_clear = src.choices[0].is_clear;
  }

  // Extract usage
  if (body.usage !== undefined) {
    result.usage = body.usage;
  }

  return result;
}

module.exports = { createClassApp };
