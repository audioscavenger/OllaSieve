/*
 * backend/swarm.js - Swarm mode: sub-agent identification, spreading, backpressure.
 */

/**
 * Identifies if a request is from a sub-agent.
 * @param {object} headers - Request headers.
 * @param {boolean} swarmToggle - X-OllaSieve-Swarm toggle.
 * @returns {boolean} True if sub-agent request.
 */
function isSubAgent(headers, swarmToggle) {
  if (
    headers &&
    (headers["x-opencode-parent-session-id"] || headers["x-parent-session-id"])
  ) {
    return true;
  }

  if (swarmToggle && headers && headers["x-ollasieve-swarm"] === "1") {
    return true;
  }

  return false;
}

/**
 * Selects a pool for spreading sub-agent requests.
 * @param {Array} pools - Available pools.
 * @param {Array} eligiblePools - Pool names eligible for spreading.
 * @param {Set} inFlightAccounts - Set of accounts with in-flight requests.
 * @returns {object|null} Selected pool entry.
 */
function selectSpreadPool(pools, eligiblePools, inFlightAccounts) {
  const eligible = pools.filter(
    (p) => eligiblePools.includes(p.name) && !p.exhausted
  );

  // Prefer pools whose account has no in-flight request
  for (const pool of eligible) {
    if (!inFlightAccounts.has(pool.account)) {
      return pool;
    }
  }

  // Fall back to first eligible
  return eligible.length > 0 ? eligible[0] : null;
}

module.exports = { isSubAgent, selectSpreadPool };
