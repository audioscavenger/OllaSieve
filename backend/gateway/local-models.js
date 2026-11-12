/*
 * backend/local-models.js - Local model resource profiles and backpressure.
 */

/**
 * Loads local model resource profiles from catalog.
 * @param {object} catalog - Provider caps catalog.
 * @returns {Array} Local model profiles.
 */
function loadLocalProfiles(catalog) {
  const profiles = [];

  if (!catalog || !catalog.models) return profiles;

  for (const model of catalog.models) {
    if (model.local && model.resources) {
      profiles.push({
        id: model.id,
        vramMB: model.resources.vramMB || 0,
        maxConcurrent: model.resources.maxConcurrent || 1,
        maxContext: model.resources.maxContext || 4096,
        tokensPerSecond: model.resources.tokensPerSecond || 0,
      });
    }
  }

  return profiles;
}

/**
 * Checks if a local model can accept another concurrent request.
 * @param {object} profile - Local model profile.
 * @param {number} inFlight - Current in-flight count.
 * @returns {boolean} True if can accept.
 */
function canAccept(profile, inFlight) {
  if (!profile) return false;

  return inFlight < (profile.maxConcurrent || 1);
}

/**
 * Returns display info for local model (no bar, just resources).
 * @param {object} profile - Local model profile.
 * @returns {object} Display info.
 */
function displayInfo(profile) {
  return {
    showBar: false,
    showPercentage: false,
    resources: {
      vramMB: profile.vramMB,
      maxConcurrent: profile.maxConcurrent,
      maxContext: profile.maxContext,
      tokensPerSecond: profile.tokensPerSecond,
    },
    label: "Local resources",
  };
}

module.exports = { loadLocalProfiles, canAccept, displayInfo };
