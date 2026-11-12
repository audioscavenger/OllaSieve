/*
 * backend/paid-limit.js - Sliding paid limit per paid account.
 */

/**
 * Checks if paid phase should activate.
 * @param {boolean} allFreeExhausted - Whether all free pools are exhausted.
 * @param {boolean} isFreeAccount - Whether the account is free (no paid phase).
 * @returns {boolean} True if paid phase should activate.
 */
function shouldActivatePaidPhase(allFreeExhausted, isFreeAccount) {
  if (isFreeAccount) return false;

  return allFreeExhausted;
}

/**
 * Checks if a paid request is within the daily dollar ceiling.
 * @param {number} spent - Amount spent today.
 * @param {number} ceiling - Daily dollar ceiling.
 * @returns {boolean} True if within limit.
 */
function isWithinLimit(spent, ceiling) {
  if (ceiling === null || ceiling === undefined) return true;

  return spent < ceiling;
}

/**
 * Returns remaining budget.
 * @param {number} spent - Amount spent today.
 * @param {number} ceiling - Daily dollar ceiling.
 * @returns {number} Remaining budget.
 */
function remainingBudget(spent, ceiling) {
  if (ceiling === null || ceiling === undefined) return Infinity;

  return Math.max(0, ceiling - spent);
}

module.exports = { shouldActivatePaidPhase, isWithinLimit, remainingBudget };
