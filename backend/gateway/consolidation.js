/*
 * backend/consolidation.js - Consolidation: remove dashboard remnants.
 */

/**
 * Checks if a route path is a dashboard route (should be on Gateway, not Surf).
 * @param {string} path - Route path.
 * @returns {boolean} True if dashboard route.
 */
function isDashboardRoute(path) {
  const dashboardPatterns = ["/api/", "/dashboard", "/overview", "/settings"];

  return dashboardPatterns.some((p) => path.startsWith(p));
}

/**
 * Checks if a route path is a surf route (allowed on :11400).
 * @param {string} path - Route path.
 * @returns {boolean} True if surf route.
 */
function isSurfRoute(path) {
  return path === "/health" || path.startsWith("/v1/");
}

module.exports = { isDashboardRoute, isSurfRoute };
