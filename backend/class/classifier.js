/*
 * src/classifier.js - Deep module for OllaClass classification.
 *
 * Hides the full classification pipeline behind a single function:
 *   classify(prompt, action, body, config, adapter, options) -> reply
 *
 * The pipeline: request normalization, Jev payload construction (or
 * OpenChamber pass-through), tev1 transport with warm-up retry, response
 * parsing across three tev1 shapes, and confidence gating. Callers (the HTTP
 * adapter in class-server.js) only see classify(); the pieces below are
 * internal so tests cross one seam.
 *
 * Dependency graph:
 *   src/class-server.js -> classify() -> adapter.call() (MockAdapter / RealAdapter)
 */

const { createLogger } = require("../common/logger");

/**
 * Category criteria used to wrap tev1 choice questions.
 * @constant {object<string, string>}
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
 *
 * @param {string} prompt - User text to classify.
 * @param {string} [action='implement'] - Action hint.
 * @param {object} config - Full config (contains class.tev1Model, class.categories).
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
 * Handles tev1 native, OpenAI-style, and flat legacy shapes.
 *
 * @param {object} body - Raw tev1 response body.
 * @returns {{category, confidence, is_clear, probabilities, usage: object|null}}
 */
function parseTev1Response(body) {
  const result = {};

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

  const src = answer || body;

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

  if (src.confidence !== undefined) {
    result.confidence = src.confidence;
  } else if (
    src.choices &&
    src.choices[0] &&
    src.choices[0].confidence !== undefined
  ) {
    result.confidence = src.choices[0].confidence;
  }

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

  if (body.usage !== undefined) {
    result.usage = body.usage;
  }

  return result;
}

/**
 * Classifies a prompt via tev1 and returns the normalized reply object.
 *
 * @param {string} prompt - User text to classify.
 * @param {string} [action='implement'] - Action hint.
 * @param {object} [body={}] - Original request body (OpenChamber pass-through detection).
 * @param {object} config - Full config.
 * @param {object} adapter - ProviderAdapter transport to tev1.
 * @param {object} [options={}] - { debug, log } for deep tracing.
 * @returns {Promise<object>} Normalized reply object ready for res.json().
 * @throws {Error} with `.status` and `.detail` on transport/tev1 failure.
 */
async function classify(prompt, action, body, config, adapter, options) {
  const opts = options || {};
  const debug = Boolean(opts.debug);
  const log = opts.log || createLogger("OllaClass", { debug: opts.debug });

  const tev1Endpoint =
    (config.class && config.class.tev1Endpoint) ||
    "http://127.0.0.1:11433/v1/systemone";

  let model = (body && body.model) || (config.class && config.class.tev1Model);

  if (model === "auto" || model === "ollasurf/auto") {
    model = config.class.tev1Model;
  }

  let payload;

  if (body && body.state && body.questions) {
    payload = {
      model,
      state: { prompt, action: action || "implement" },
      questions: body.questions,
    };
  } else {
    payload = buildJevPayload(prompt, action, config);
  }

  if (debug) {
    log.debug(
      "jev_payload",
      `jev payload sent to tev1: ${JSON.stringify(payload)}`,
      {
        prompt,
        action: action || "implement",
      }
    );
  }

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
    console.log("OllaClass: first tev1 request failed, retrying once...");

    try {
      response = await adapter.call(request);
    } catch (err2) {
      const e = new Error("Classifier unavailable");
      e.status = 503;
      e.detail = err2.message;
      throw e;
    }
  }

  if (response.status !== 200) {
    if (debug) {
      log.debug(
        "tev1_response",
        `tev1 response rejected: status=${response.status}`,
        {
          status: response.status,
        }
      );
    }

    const e = new Error("tev1 error");
    e.status = response.status;
    e.detail = response.body;
    throw e;
  }

  if (debug) {
    log.debug("tev1_response", `tev1 response: status=${response.status}`, {
      status: response.status,
    });
  }

  const parsed = parseTev1Response(response.body);

  const threshold = (config.class && config.class.confidenceThreshold) || 0.6;
  const isClearThreshold = 0.5;

  let category =
    parsed.category ||
    (config.class && config.class.fallbackCategory) ||
    "implement";

  let confidence = parsed.confidence || 0;
  let lowConfidence = false;

  if (
    confidence < threshold ||
    (parsed.is_clear !== undefined && parsed.is_clear < isClearThreshold)
  ) {
    category = (config.class && config.class.fallbackCategory) || "implement";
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

  if (debug) {
    log.debug(
      "reply_sent",
      `reply sent to ollasurf: category=${category} confidence=${confidence} low_confidence=${lowConfidence}`,
      {
        category,
        confidence,
        low_confidence: lowConfidence,
      }
    );
  }

  return reply;
}

module.exports = { classify };
