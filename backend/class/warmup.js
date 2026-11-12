/*
 * backend/warmup.js - Keeps the tev1 classifier model warm.
 *
 * A cold Ollama model takes several seconds to load (measured ~4.8s for
 * tev1:0.8b here), which exceeds OpenChamber's 4s per-attempt Jev timeout:
 * the classifier reply arrives after OpenChamber has already given up, so the
 * Settings "Test" button reports a timeout even though the answer was logged.
 * Warm replies take ~0.65s.
 *
 * Ollama unloads an idle model after five minutes by default, so a single
 * start-up ping is not enough: this module pings at start and then on an
 * interval shorter than that keep-alive window.
 *
 * Dependency graph:
 *   index.js -> startClassWarmup(config, adapter) -> adapter.call()
 */

const { createLogger } = require("../common/logger");

/**
 * Default interval between warm-up pings: 4 minutes, under Ollama's 5-minute
 * default keep-alive so the model never gets a chance to unload.
 *
 * @constant {number}
 */
const DEFAULT_WARMUP_INTERVAL_MS = 4 * 60 * 1000;

/**
 * Tiny choice question sent as the warm-up request. Any working classifier
 * answers it; the point is the round trip, not the answer.
 *
 * @constant {object}
 */
const WARMUP_QUESTION = {
  state: { request: "Is this a warm-up ping?" },
  questions: {
    warmup: {
      type: "choice",
      instructions: "Answer yes or no.",
      criteria: { yes: "A yes.", no: "A no." },
    },
  },
};

/**
 * Builds the warm-up request descriptor for the configured tev1 endpoint.
 *
 * @param {object} config - Full config (class.tev1Endpoint, class.tev1Model).
 * @returns {object} Adapter request descriptor.
 */
function buildWarmupRequest(config) {
  return {
    method: "POST",
    url:
      (config.class && config.class.tev1Endpoint) ||
      "http://127.0.0.1:11433/v1/systemone",
    headers: { "Content-Type": "application/json" },
    body: {
      model: (config.class && config.class.tev1Model) || "tev1:0.8b",
      ...WARMUP_QUESTION,
    },
  };
}

/**
 * Starts the classifier warm-up loop: one ping immediately, then on an
 * interval. Pings are serialized (a new tick is skipped while one is in
 * flight) and never throw, so a cold or broken tev1 cannot break startup.
 *
 * @param {object} config - Full config; reads class.warmupEnabled and class.warmupIntervalMs.
 * @param {object} adapter - ProviderAdapter transport to tev1.
 * @param {object} [options] - { debug, sink, logPath } forwarded to the logger.
 * @returns {{stop: Function, warm: Function}} Handle with stop() and a manual warm().
 */
function startClassWarmup(config, adapter, options = {}) {
  const classConfig = (config && config.class) || {};
  const enabled = classConfig.warmupEnabled !== false;

  const intervalMs =
    Number(classConfig.warmupIntervalMs) > 0
      ? Number(classConfig.warmupIntervalMs)
      : DEFAULT_WARMUP_INTERVAL_MS;

  const log = createLogger("OllaClass", {
    debug: Boolean(options.debug),
    sink: options.sink,
    logPath: options.logPath,
  });

  /** True while a ping is in flight, so overlapping ticks are skipped. */
  let inFlight = false;
  /** Set once stop() runs, so an in-flight tick does not schedule another. */
  let stopped = false;
  /** @type {NodeJS.Timeout|null} */
  let timer = null;

  /**
   * Sends one warm-up ping and records the outcome.
   *
   * @returns {Promise<void>}
   */
  const warm = async () => {
    if (inFlight || !adapter) return;
    inFlight = true;
    const started = Date.now();

    try {
      const response = await adapter.call(buildWarmupRequest(config));
      const elapsed = Date.now() - started;

      if (response.status === 200) {
        log.log("classifier_warmup", `tev1 warm (${elapsed}ms)`);
      } else {
        log.warn(
          "classifier_warmup",
          `tev1 warm-up returned status ${response.status} (${elapsed}ms)`
        );
      }
    } catch (err) {
      log.warn("classifier_warmup", `tev1 warm-up failed: ${err.message}`);
    } finally {
      inFlight = false;
    }
  };

  /**
   * Stops the warm-up loop. Safe to call more than once.
   *
   * @returns {void}
   */
  const stop = () => {
    stopped = true;

    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  if (enabled && adapter) {
    void warm();
    timer = setInterval(() => {
      if (!stopped) void warm();
    }, intervalMs);

    // Never keep the process alive just for the warm-up loop.
    if (timer && typeof timer.unref === "function") timer.unref();
  }

  return { stop, warm };
}

module.exports = {
  startClassWarmup,
  buildWarmupRequest,
  DEFAULT_WARMUP_INTERVAL_MS,
  WARMUP_QUESTION,
};
