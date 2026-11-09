/*
 * backend/gateway/usage.js - Usage bars for the Gateway rail.
 */

function windowStart(window) {
  const now = Date.now();
  const ms = { minute: 60000, day: 86400000, week: 604800000, month: 2592000000 }[window] || 86400000;
  return new Date(now - ms).toISOString().slice(0, 19).replace("T", " ");
}

function collectUsage(settingsDb, usageDb, window) {
  const accounts = settingsDb
    .prepare("SELECT id, provider_id, label FROM accounts")
    .all();
  const since = windowStart(window);
  const events = usageDb
    .prepare("SELECT provider_id, model, tokens_in, tokens_out, cost_usd, ts FROM usage_events WHERE ts >= ?")
    .all(since);

  const byAccount = new Map();
  for (const a of accounts) {
    byAccount.set(a.id, { account: a.label || a.id, provider: a.provider_id, models: new Map(), requests: 0, tokens: 0, dollars: 0 });
  }

  for (const e of events) {
    // find account with matching provider
    const acct = accounts.find((a) => a.provider_id === e.provider_id);
    if (!acct) continue;
    const entry = byAccount.get(acct.id);
    if (!entry) continue;
    entry.requests += 1;
    entry.tokens += (e.tokens_in || 0) + (e.tokens_out || 0);
    entry.dollars += e.cost_usd || 0;
    const m = entry.models.get(e.model) || { model: e.model, requests: 0, tokens: 0, dollars: 0 };
    m.requests += 1;
    m.tokens += (e.tokens_in || 0) + (e.tokens_out || 0);
    m.dollars += e.cost_usd || 0;
    entry.models.set(e.model, m);
  }

  return accounts.map((a) => {
    const entry = byAccount.get(a.id);
    const bar = (used) => ({
      used,
      cap: null,
      window,
      source: "none",
      stale: false,
    });
    return {
      account: entry.account,
      provider: entry.provider,
      bars: {
        requests: bar(entry.requests),
        tokens: bar(entry.tokens),
        dollars: bar(entry.dollars),
      },
      models: Array.from(entry.models.values()),
    };
  });
}

module.exports = { collectUsage, windowStart };