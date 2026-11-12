/*
 * backend/exhaustion.js - Account-level exhaustion and cross-pool fallback.
 */

const FALLBACK_CHAIN = {
  hard_reasoning: ["implement", "research", "trivial"],
  implement: ["research", "trivial"],
  research: ["trivial"],
  trivial: [],
};

/**
 * Marks all pool entries with the same account as exhausted.
 * @param {Array} pools - All pool entries.
 * @param {string} account - Account to exhaust.
 * @returns {Array} Updated pools with exhausted entries marked.
 */
function exhaustAccount(pools, account) {
  return pools.map((p) => {
    if (p.account === account) {
      return { ...p, exhausted: true, exhaustedAt: new Date().toISOString() };
    }

    return p;
  });
}

/**
 * Marks a single pool entry as exhausted (per-model breach).
 * @param {Array} pools - All pool entries.
 * @param {number} id - Pool entry id.
 * @returns {Array} Updated pools.
 */
function exhaustEntry(pools, id) {
  return pools.map((p) => {
    if (p.id === id) {
      return { ...p, exhausted: true, exhaustedAt: new Date().toISOString() };
    }

    return p;
  });
}

/**
 * Returns the fallback chain for a pool, user-overridable.
 * @param {string} poolName - Pool name.
 * @param {object} [overrides] - User overrides per pool.
 * @returns {Array<string>} Fallback pool names.
 */
function getFallbackChain(poolName, overrides) {
  if (overrides && overrides[poolName]) {
    return overrides[poolName];
  }

  return FALLBACK_CHAIN[poolName] || [];
}

/**
 * Walks the fallback chain to find the next available pool.
 * @param {string} primaryPool - Starting pool name.
 * @param {Array} pools - All pool entries.
 * @param {object} [overrides] - User overrides.
 * @returns {string|null} Next available pool name, or null if all exhausted.
 */
function getNextPool(primaryPool, pools, overrides) {
  const chain = getFallbackChain(primaryPool, overrides);

  for (const fallback of chain) {
    const entries = pools.filter((p) => p.name === fallback && !p.exhausted);

    if (entries.length > 0) {
      return fallback;
    }
  }

  return null;
}

module.exports = {
  exhaustAccount,
  exhaustEntry,
  getFallbackChain,
  getNextPool,
  FALLBACK_CHAIN,
};
