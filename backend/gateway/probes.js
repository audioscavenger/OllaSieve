/*
 * backend/probes.js - Probe > ledger > OpenCode stats reconciliation.
 */

const STALE_THRESHOLD_MS = 12 * 60 * 60 * 1000; // 12 hours

/**
 * Reconciles three sources: probe > ledger > OpenCode stats.
 * @param {object} probe - Probe result { remaining, as_of }.
 * @param {object} ledger - Ledger result { remaining }.
 * @param {object} openCode - OpenCode stats { remaining }.
 * @param {number} tolerance - Tolerance percentage (default 0.05).
 * @returns {object} Reconciled result { value, source, stale, as_of }.
 */
function reconcile(probe, ledger, openCode, _tolerance = 0.05) {
  // Probe takes precedence
  if (probe && probe.remaining !== undefined && probe.remaining !== null) {
    return {
      value: probe.remaining,
      source: "measured",
      stale: false,
      as_of: probe.as_of,
    };
  }

  // Ledger fallback
  if (ledger && ledger.remaining !== undefined && ledger.remaining !== null) {
    return {
      value: ledger.remaining,
      source: "measured",
      stale: false,
      as_of: null,
    };
  }

  // OpenCode stats fallback
  if (
    openCode &&
    openCode.remaining !== undefined &&
    openCode.remaining !== null
  ) {
    return {
      value: openCode.remaining,
      source: "estimated",
      stale: false,
      as_of: null,
    };
  }

  return { value: null, source: "none", stale: false, as_of: null };
}

/**
 * Checks if a snapshot is stale (> 12 hours old).
 * @param {string} asOf - ISO timestamp.
 * @returns {boolean} True if stale.
 */
function isStale(asOf) {
  if (!asOf) return false;
  const age = Date.now() - new Date(asOf).getTime();

  return age > STALE_THRESHOLD_MS;
}

/**
 * Returns bar state for a provider.
 * @param {string} source - Source type: measured, estimated, none.
 * @param {number} remaining - Remaining quota.
 * @param {number} ceiling - Total ceiling.
 * @returns {object} Bar state { show, value, ceiling, label }.
 */
function barState(source, remaining, ceiling) {
  if (source === "none") {
    return { show: false, value: null, ceiling: null, label: "none" };
  }

  if (source === "estimated" && (remaining === 0 || remaining === null)) {
    return { show: true, value: 0, ceiling, label: "estimated" };
  }

  return { show: true, value: remaining, ceiling, label: source };
}

module.exports = { reconcile, isStale, barState, STALE_THRESHOLD_MS };
