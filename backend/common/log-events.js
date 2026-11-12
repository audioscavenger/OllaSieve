/*
 * backend/common/log-events.js - Registry of every decision-trace event type.
 *
 * One entry per event type emitted anywhere in OllaSieve: the service that
 * emits it, the level or levels it may carry, the fields a reader may rely on,
 * one literal example, and a when-it-fires line. The human table in
 * docs/api/log-events.md is checked against this module, the same way the
 * endpoint catalog is checked against docs/api/endpoints.md.
 *
 * Consumers:
 *   - logger.js points here instead of keeping a stale comment.
 *   - tests/log-events.test.js compares this module to the document.
 */

const LOG_EVENTS = [
  {
    type: "prompt_sent",
    service: "OllaSurf",
    levels: ["info"],
    fields: [
      "requestId",
      "turnId",
      "sessionId",
      "category",
      "provider",
      "model",
      "messageCount",
    ],
    when: "One INFO line per Request, before the pool walk starts.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "info",
      type: "prompt_sent",
      service: "OllaSurf",
      message:
        "prompt: hi turns=1 messages=1 category=implement provider=openai model=gpt-4",
      requestId: "r1",
      turnId: "t1",
      sessionId: "s1",
      category: "implement",
      provider: "openai",
      model: "gpt-4",
      messageCount: 1,
    },
  },
  {
    type: "auto_switch",
    service: "OllaSurf",
    levels: ["info"],
    fields: ["requestId", "fromProvider", "fromModel", "toProvider", "toModel"],
    when: "When the routed entry changes during a pool walk.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "info",
      type: "auto_switch",
      service: "OllaSurf",
      message: "auto switch: openai/gpt-4 -> anthropic/claude",
      requestId: "r1",
      fromProvider: "openai",
      fromModel: "gpt-4",
      toProvider: "anthropic",
      toModel: "claude",
    },
  },
  {
    type: "classification_prompt",
    service: "OllaClass",
    levels: ["info"],
    fields: ["requestId", "sessionId"],
    when: "One INFO line per classification request.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "info",
      type: "classification_prompt",
      service: "OllaClass",
      message: "prompt: classify this",
      requestId: "r1",
      sessionId: "s1",
    },
  },
  {
    type: "classification_reply",
    service: "OllaClass",
    levels: ["info"],
    fields: ["requestId", "sessionId", "category", "confidence"],
    when: "One INFO line per classification reply.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "info",
      type: "classification_reply",
      service: "OllaClass",
      message: "reply: category=implement confidence=0.9",
      requestId: "r1",
      sessionId: "s1",
      category: "implement",
      confidence: 0.9,
    },
  },
  {
    type: "classifier_warmup",
    service: "OllaClass",
    levels: ["info", "warn"],
    fields: [],
    when: "Each classifier warm-up ping.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "info",
      type: "classifier_warmup",
      service: "OllaClass",
      message: "tev1 warm (12ms)",
    },
  },
  {
    type: "provider_request",
    service: "OllaSurf",
    levels: ["debug"],
    fields: [
      "requestId",
      "turnId",
      "sessionId",
      "category",
      "provider",
      "model",
      "prompt",
      "body",
      "headersSent",
    ],
    when: "Debug trace of the outgoing provider request.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "provider_request",
      service: "OllaSurf",
      message: "provider request body",
      requestId: "r1",
      turnId: "t1",
      sessionId: "s1",
      category: "implement",
      provider: "openai",
      model: "gpt-4",
      prompt: "hi",
      body: { model: "gpt-4", messages: [] },
      headersSent: { "content-type": "application/json" },
    },
  },
  {
    type: "provider_response",
    service: "OllaSurf",
    levels: ["debug"],
    fields: [
      "requestId",
      "turnId",
      "provider",
      "model",
      "status",
      "latencyMs",
      "tokensIn",
      "tokensOut",
      "body",
      "headersReceived",
    ],
    when: "Debug trace of the provider reply.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "provider_response",
      service: "OllaSurf",
      message: "provider response body",
      requestId: "r1",
      turnId: "t1",
      provider: "openai",
      model: "gpt-4",
      status: 200,
      latencyMs: 50,
      tokensIn: 5,
      tokensOut: 10,
      body: { choices: [] },
      headersReceived: null,
    },
  },
  {
    type: "classification_request",
    service: "OllaClass",
    levels: ["debug"],
    fields: ["requestId", "prompt", "action"],
    when: "Debug trace of the classification request.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "classification_request",
      service: "OllaClass",
      message: "classification request: prompt=hi action=implement",
      requestId: "r1",
      prompt: "hi",
      action: "implement",
    },
  },
  {
    type: "jev_payload",
    service: "OllaClass",
    levels: ["debug"],
    fields: ["prompt", "action"],
    when: "Debug trace of the Jev payload sent to tev1.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "jev_payload",
      service: "OllaClass",
      message: "jev payload sent to tev1: {}",
      prompt: "hi",
      action: "implement",
    },
  },
  {
    type: "tev1_response",
    service: "OllaClass",
    levels: ["debug"],
    fields: ["status"],
    when: "Debug trace of the tev1 response.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "tev1_response",
      service: "OllaClass",
      message: "tev1 response: status=200",
      status: 200,
    },
  },
  {
    type: "reply_sent",
    service: "OllaClass",
    levels: ["debug"],
    fields: ["category", "confidence", "low_confidence"],
    when: "Debug trace of the reply sent to OllaSurf.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "reply_sent",
      service: "OllaClass",
      message:
        "reply sent to ollasurf: category=implement confidence=0.9 low_confidence=false",
      category: "implement",
      confidence: 0.9,
      low_confidence: false,
    },
  },
  {
    type: "access",
    service: "all",
    levels: ["debug", "warn", "error"],
    fields: ["requestId", "method", "url", "status", "latencyMs"],
    when: "One line per HTTP request in debug mode.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "debug",
      type: "access",
      service: "OllaSurf",
      message: "GET /health -> 200 (1ms)",
      requestId: "r1",
      method: "GET",
      url: "/health",
      status: 200,
      latencyMs: 1,
    },
  },
  {
    type: "request_completed",
    service: "OllaSurf",
    levels: ["info"],
    fields: [
      "turnId",
      "requestId",
      "sessionId",
      "category",
      "provider",
      "model",
      "tokensIn",
      "tokensOut",
      "costUsd",
      "latencyMs",
      "outcome",
      "attempts",
      "switches",
    ],
    when: "One INFO line per Request completion, on every terminal path.",
    example: {
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "info",
      type: "request_completed",
      service: "OllaSurf",
      message: "openai/gpt-4 outcome=ok",
      turnId: "t1",
      requestId: "r1",
      sessionId: "s1",
      category: "implement",
      provider: "openai",
      model: "gpt-4",
      tokensIn: 5,
      tokensOut: 10,
      costUsd: null,
      latencyMs: 50,
      outcome: "ok",
      attempts: 1,
      switches: 0,
    },
  },
];

/**
 * Returns the registry entry for an event type, or null when undeclared.
 * @param {string} type - Event type name.
 * @returns {object|null} Registry entry.
 */
function getLogEvent(type) {
  return LOG_EVENTS.find((e) => e.type === type) || null;
}

/**
 * Returns true when an event type is declared.
 * @param {string} type - Event type name.
 * @returns {boolean} True when declared.
 */
function isDeclaredType(type) {
  return LOG_EVENTS.some((e) => e.type === type);
}

/**
 * Returns true when a level is declared for an event type.
 * @param {string} type - Event type name.
 * @param {string} level - Event level.
 * @returns {boolean} True when declared.
 */
function isDeclaredLevel(type, level) {
  const entry = getLogEvent(type);

  return !!entry && entry.levels.includes(level);
}

/**
 * Returns true when an event type (and level, if given) is declared.
 * @param {string} type - Event type name.
 * @param {string} [level] - Event level.
 * @returns {boolean} True when declared.
 */
function isDeclared(type, level) {
  if (level === undefined) return isDeclaredType(type);

  return isDeclaredLevel(type, level);
}

// Export the registry as an array (so callers can iterate/map/find) with the
// helper functions attached, plus common aliases for the module's name.
LOG_EVENTS.get = getLogEvent;

LOG_EVENTS.getEvent = getLogEvent;

LOG_EVENTS.getLogEvent = getLogEvent;

LOG_EVENTS.isDeclared = isDeclared;

LOG_EVENTS.isDeclaredType = isDeclaredType;

LOG_EVENTS.isDeclaredLevel = isDeclaredLevel;

LOG_EVENTS.isDeclaredEvent = isDeclared;

LOG_EVENTS.types = LOG_EVENTS.map((e) => e.type);

LOG_EVENTS.TYPES = LOG_EVENTS.types;

LOG_EVENTS.default = LOG_EVENTS;

module.exports = LOG_EVENTS;
