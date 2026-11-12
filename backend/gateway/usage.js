/*
 * backend/gateway/usage.js - Usage bars for the Gateway rail.
 *
 * Builds one entry per account with three bars (requests, tokens, dollars).
 * Values come from the usage ledger; caps come from the curated provider cap
 * catalog. A bar with no known cap reports source "none" instead of inventing a
 * percentage. Sums cover only the models the four pools actually route to.
 */

const fs = require("fs");
const path = require("path");

/** Window length in ms; unknown windows fall back to a day. */
const WINDOW_MS = {
  minute: 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
};

/** A snapshot older than this is reported as stale. */
const STALE_MS = 12 * 60 * 60 * 1000;

/**
 * SQLite-comparable lower bound for a window.
 * @param {string} window - minute | day | week | month.
 * @returns {string} Lower bound timestamp.
 */
function windowStart(window) {
  const span = WINDOW_MS[window] || WINDOW_MS.day;

  return new Date(Date.now() - span)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

/**
 * Loads the curated cap catalog once.
 * @returns {object} Catalog JSON, or an empty provider map.
 */
function loadCaps() {
  try {
    const file = path.join(
      __dirname,
      "..",
      "..",
      "catalog",
      "provider-caps.json"
    );

    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return { providers: {} };
  }
}

/**
 * Finds a cap for a provider, unit and window.
 * @param {object} catalog - Cap catalog.
 * @param {string} providerId - Provider id.
 * @param {string} unit - requests | tokens | dollars.
 * @param {string} window - minute | day | week | month.
 * @returns {number|null} Cap value, or null when the provider reports none.
 */
function findCap(catalog, providerId, unit, window) {
  const provider = catalog.providers && catalog.providers[providerId];

  if (!provider || !provider.tiers) return null;

  for (const tier of Object.values(provider.tiers)) {
    for (const model of Object.values(tier.models || {})) {
      for (const [capUnit, capWindow, limit] of model.caps || []) {
        if (
          capUnit === unit &&
          capWindow === window &&
          typeof limit === "number"
        ) {
          return limit;
        }
      }
    }
  }

  return null;
}

/**
 * Collects usage bars for every account.
 *
 * @param {import("better-sqlite3").Database} settingsDb - Settings entity (pools).
 * @param {import("better-sqlite3").Database} usageDb - Usage entity (events).
 * @param {import("better-sqlite3").Database} accountsDb - Accounts entity.
 * @param {string} window - minute | day | week | month.
 * @returns {Array<object>} One entry per account.
 */
function collectUsage(settingsDb, usageDb, accountsDb, window) {
  const accounts = accountsDb
    ? accountsDb.prepare("SELECT id, provider_id, label FROM accounts").all()
    : [];

  const since = windowStart(window);

  // Only models the pools route to count toward the bars.
  const poolModels = new Set(
    (settingsDb ? settingsDb.prepare("SELECT model FROM pools").all() : []).map(
      (row) => row.model
    )
  );

  const events = usageDb
    .prepare(
      `SELECT provider_id, model, tokens_in, tokens_out, cost_usd, ts
         FROM usage_events WHERE ts >= ?`
    )
    .all(since)
    .filter((event) => poolModels.size === 0 || poolModels.has(event.model));

  const catalog = loadCaps();
  const byProvider = new Map();

  for (const event of events) {
    const entry = byProvider.get(event.provider_id) || {
      requests: 0,
      tokens: 0,
      dollars: 0,
      models: new Map(),
      latestTs: null,
    };

    entry.requests += 1;
    entry.tokens += (event.tokens_in || 0) + (event.tokens_out || 0);
    entry.dollars += event.cost_usd || 0;

    const model = entry.models.get(event.model) || {
      model: event.model,
      requests: 0,
      tokens: 0,
      dollars: 0,
    };

    model.requests += 1;
    model.tokens += (event.tokens_in || 0) + (event.tokens_out || 0);
    model.dollars += event.cost_usd || 0;
    entry.models.set(event.model, model);

    if (!entry.latestTs || event.ts > entry.latestTs) entry.latestTs = event.ts;
    byProvider.set(event.provider_id, entry);
  }

  return accounts.map((account) => {
    const usage = byProvider.get(account.provider_id) || {
      requests: 0,
      tokens: 0,
      dollars: 0,
      models: new Map(),
      latestTs: null,
    };

    /** Builds one bar: measured when a cap exists, none when it does not. */
    const bar = (unit, used) => {
      const cap = findCap(catalog, account.provider_id, unit, window);

      const age = usage.latestTs
        ? Date.now() - new Date(usage.latestTs + "Z").getTime()
        : 0;

      return {
        used,
        cap,
        window,
        source: cap === null ? "none" : "measured",
        stale: Boolean(usage.latestTs && age > STALE_MS),
      };
    };

    return {
      account: account.label || account.id,
      provider: account.provider_id,
      bars: {
        requests: bar("requests", usage.requests),
        tokens: bar("tokens", usage.tokens),
        dollars: bar("dollars", Number(usage.dollars.toFixed(4))),
      },
      models: Array.from(usage.models.values()),
    };
  });
}

module.exports = { collectUsage, windowStart, findCap };
