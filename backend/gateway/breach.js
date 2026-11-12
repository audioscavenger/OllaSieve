/*
 * backend/breach.js - Breach UX: out-of-band status, never in assistant body.
 */

/**
 * Creates an out-of-band breach response (structured non-2xx).
 * @param {object} details - Breach details.
 * @returns {object} Breach response object.
 */
function createBreachResponse(details) {
  return {
    status: details.status || 429,
    body: {
      error: "cap_breached",
      detail: details.message || "Cap exceeded",
      model: details.model,
      provider: details.provider,
      remaining: details.remaining || 0,
      outOfBand: true,
    },
  };
}

/**
 * Checks if a response contains breach info in the assistant body.
 * @param {object} body - Response body.
 * @returns {boolean} True if breach info leaked into body.
 */
function hasLeakedBreach(body) {
  if (!body) return false;
  const str = JSON.stringify(body);

  return str.includes("cap_breached") || str.includes("outOfBand");
}

/**
 * Formats a rail flash message.
 * @param {number} remaining - Remaining quota.
 * @returns {string} Flash message.
 */
function railFlashMessage(remaining) {
  if (remaining <= 0) return "Cap reached!";

  if (remaining <= 5) return `${remaining} left!`;

  return null;
}

module.exports = { createBreachResponse, hasLeakedBreach, railFlashMessage };
