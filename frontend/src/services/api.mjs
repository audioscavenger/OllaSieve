/**
 * frontend/src/services/api.mjs - one function per Gateway endpoint.
 *
 * Owns the base URL, the per-session token header (from GET /api/token),
 * JSON encoding and the shared error shape { error, detail }.
 * Pages never call fetch directly.
 */

const BASE = "";

let cachedToken = null;

/**
 * Fetches and caches the gateway token for this session.
 * @returns {Promise<string>} The gateway token.
 */
async function getToken() {
  if (cachedToken) return cachedToken;
  const res = await fetch(`${BASE}/api/token`);

  if (!res.ok) throw new Error("token fetch failed");
  const body = await res.json();
  cachedToken = body.token;

  return cachedToken;
}

/**
 * Shared fetch wrapper: adds token header, parses JSON, normalises errors.
 * @param {string} path - Request path.
 * @param {RequestInit} [init] - Fetch init options.
 * @returns {Promise<any>} Parsed JSON body.
 */
async function request(path, init = {}) {
  const token = await getToken().catch(() => null);

  const headers = {
    "Content-Type": "application/json",
    ...init.headers,
  };

  if (token) headers["X-Gateway-Token"] = token;
  // Gateway uses the token via query? The backend reads req.headers['x-gateway-token'] or body. Use header.
  let res;

  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch (e) {
    throw { error: "unreachable", detail: String(e) };
  }

  let body;

  try {
    body = await res.json();
  } catch (_) {
    body = null;
  }

  if (!res.ok) {
    throw { error: (body && body.error) || "request_failed", detail: body };
  }

  return body;
}

/**
 * GET /api/status
 * @returns {Promise<{components: Array}>}
 */
export async function getStatus() {
  return request("/api/status");
}

/**
 * POST /api/components/:id/start
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function startComponent(id) {
  return request(`/api/components/${encodeURIComponent(id)}/start`, {
    method: "POST",
  });
}

/**
 * POST /api/components/:id/stop
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function stopComponent(id) {
  return request(`/api/components/${encodeURIComponent(id)}/stop`, {
    method: "POST",
  });
}

/**
 * GET /api/settings
 * @returns {Promise<object>}
 */
export async function getSettings() {
  return request("/api/settings");
}

/**
 * PUT /api/settings
 * @param {object} body
 * @returns {Promise<object>}
 */
export async function putSettings(body) {
  return request("/api/settings", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

/**
 * GET /api/usage
 * @param {string} [window]
 * @returns {Promise<any>}
 */
export async function getUsage(window = "day") {
  return request(`/api/usage?window=${encodeURIComponent(window)}`);
}

/**
 * GET /api/pools
 * @returns {Promise<{pools: Array}>}
 */
export async function getPools() {
  return request("/api/pools");
}

/**
 * POST /api/pools
 * @param {object} body
 * @returns {Promise<object>}
 */
export async function createPool(body) {
  return request("/api/pools", { method: "POST", body: JSON.stringify(body) });
}

/**
 * PUT /api/pools/:id
 * @param {number} id
 * @param {object} body
 * @returns {Promise<object>}
 */
export async function updatePool(id, body) {
  return request(`/api/pools/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

/**
 * DELETE /api/pools/:id
 * @param {number} id
 * @returns {Promise<object>}
 */
export async function deletePool(id) {
  return request(`/api/pools/${id}`, { method: "DELETE" });
}

/**
 * GET /api/accounts
 * @returns {Promise<{accounts: Array}>}
 */
export async function getAccounts() {
  return request("/api/accounts");
}

/**
 * POST /api/accounts
 * @param {object} body
 * @returns {Promise<object>}
 */
export async function createAccount(body) {
  return request("/api/accounts", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * PUT /api/accounts/:id
 * @param {string} id
 * @param {object} body
 * @returns {Promise<object>}
 */
export async function updateAccount(id, body) {
  return request(`/api/accounts/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

/**
 * DELETE /api/accounts/:id
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function deleteAccount(id) {
  return request(`/api/accounts/${id}`, { method: "DELETE" });
}

/**
 * GET /api/snapshots
 * @returns {Promise<{snapshots: Array}>}
 */
export async function getSnapshots() {
  return request("/api/snapshots");
}

/**
 * POST /api/snapshots
 * @param {object} body
 * @returns {Promise<object>}
 */
export async function createSnapshot(body) {
  return request("/api/snapshots", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * POST /api/snapshots/:id/restore
 * @param {number} id
 * @returns {Promise<object>}
 */
export async function restoreSnapshot(id) {
  return request(`/api/snapshots/${id}/restore`, { method: "POST" });
}

/**
 * GET /api/stats/:component
 * @param {string} component - "surf" | "class".
 * @param {string} [window] - minute | day | week | month.
 * @returns {Promise<object>} Turn or classification stats.
 */
export async function getStats(component, window = "day") {
  return request(
    `/api/stats/${encodeURIComponent(component)}?window=${encodeURIComponent(window)}`
  );
}

/**
 * GET /api/sounds
 * @returns {Promise<object>} Manifest grouped by category and type.
 */
export async function getSounds() {
  return request("/api/sounds");
}

/**
 * GET /api/pull/preview
 * @returns {Promise<{added: Array, changed: Array, conflicting: Array, ignored: Array, counts: object}>}
 */
export async function getPullPreview() {
  return request("/api/pull/preview");
}

/**
 * POST /api/pull
 * @returns {Promise<object>} Applied counts and the snapshot id.
 */
export async function applyPull() {
  return request("/api/pull", { method: "POST" });
}

/**
 * GET /api/token
 * @returns {Promise<{token: string}>}
 */
export async function fetchToken() {
  const res = await fetch(`${BASE}/api/token`);
  const body = await res.json();
  cachedToken = body.token;

  return body;
}

export { getToken };
