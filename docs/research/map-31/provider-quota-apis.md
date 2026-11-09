# Provider quota APIs and free-tier ceilings

Research for the Gateway rail. Answers two questions per provider: can OllaSieve read usage or remaining quota programmatically, and what ceiling does the catalog carry.

Evidence: console captures in `docs/research/map-20/providers-free/` (free-tier accounts) and `docs/research/map-20/providers-paid/` (a Tier 1 pay-as-you-go Google account), taken 2026-10-29/30, plus vendor documentation read on 2026-10-30.

## Summary

| Provider            | Verdict                  | Endpoint                                                                                 | Auth           | What it returns                                                                                                  | Ceiling source                                 |
| ------------------- | ------------------------ | ---------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| OpenRouter          | probeable                | `GET https://openrouter.ai/api/v1/key`                                                   | API key        | usage daily, weekly, monthly and all time; free-model daily requests used and limit; budgets with reset interval | API (live) plus catalog fallback               |
| Vercel AI Gateway   | probeable                | `GET https://ai-gateway.vercel.sh/v1/credits`                                            | AI Gateway key | credit balance and total used, USD                                                                               | API (balance), no rate table                   |
| Ollama Cloud        | probeable                | `GET https://ollama.com/api/balance` and `GET https://ollama.com/api/usage?range=24h`    | API key        | included allowance and remaining, purchased balance, spend buckets and per-model groups                          | API (balance)                                  |
| OpenCode (Go / Zen) | partially probeable      | `GET https://opencode.ai/zen/go/v1/usage`                                                | API key        | rolling, weekly and monthly percent used                                                                         | API for Go plans; no balance for Zen           |
| OpenAI              | probeable with admin key | `GET https://api.openai.com/v1/organization/costs` and `/organization/usage/completions` | Admin key      | cost buckets, token and request counts, groupable by model                                                       | paid only, no free tier                        |
| Google Gemini       | console only             | none documented                                                                          | n/a            | AI Studio shows per-model used/limit for RPM, TPM and RPD                                                        | catalog from capture                           |
| Groq                | unsupported in v1        | none for usage                                                                           | n/a            | limits page carries ceilings only                                                                                | catalog, but models failed through OpenChamber |
| Ollama (local)      | local only               | none                                                                                     | none           | token counts from responses                                                                                      | no caps                                        |

Three consequences that contradict earlier assumptions:

1. **Ollama Cloud does have a usage API**, documented at `docs.ollama.com/api/balance` and `/api/cloud-usage`. It reports remaining allowance in USD, or legacy session/weekly percentages, plus spend buckets. Reactive 429 detection is a fallback here, not the primary source.
2. **Vercel AI Gateway has a credits endpoint** (`/v1/credits`) and a reporting endpoint (`/v1/report`), but reporting is Pro and Enterprise only, so a Hobby account can read its balance and nothing more.
3. **OpenCode reads percentage windows for Go plans only.** The Zen balance is not exposed to API keys, which is an open upstream request, so a Zen-only workspace cannot be measured without console cookies.

## Per provider

### OpenRouter

`GET /api/v1/key` is the single best quota endpoint of any provider here. Useful fields:

- `usage`, `usage_daily`, `usage_weekly`, `usage_monthly` in credits.
- `free_model_daily_requests: { used, limit, remaining }` for free model variants.
- `budgets[]` with `limit_usd`, `spend_usd`, `remaining_usd`, `reset_interval` of daily, weekly or monthly, and `resets_at`.
- `effective_budget` is the one that blocks first.
- `is_free_tier` and `limit_remaining` for credit caps.

Free model rate limits, from the docs:

| Credits purchased, all time | Requests per minute | Requests per day |
| --------------------------- | ------------------- | ---------------- |
| less than 10                | 20                  | 50               |
| at least 10                 | 20                  | 1000             |

Successful responses carry no rate-limit headers. A 429 carries `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and upstream provider 429s carry `error.metadata.provider_code`. This is the one provider where the API, not the catalog, should own the bars.

Verdict: `probeable`. Rail shows free-model daily requests from the API and credits from `usage_daily|weekly|monthly`.

### Vercel AI Gateway

- `GET https://ai-gateway.vercel.sh/v1/credits` returns `{ "balance": "95.50", "total_used": "4.50" }` in USD, authenticated with an AI Gateway key.
- `GET /v1/report` gives per-model, per-day spend and token counts, but requires Pro or Enterprise. Hobby and Pro-trial cannot use it.
- `GET /v1/generation` looks up one generation by id.
- Budgets exist per team, project, key or member, and reject system-credential requests once exceeded.

The capture is a Hobby account, which matches the plan here. So the rail can show a dollar balance and lifetime spend, and must not promise a per-model spend chart.

Verdict: `probeable` for balance only. A 429 or 403 still matters as an event, because the balance endpoint does not say which budget blocked a request.

### Ollama Cloud

Two documented endpoints, both `Authorization: Bearer $OLLAMA_API_KEY`:

- `GET https://ollama.com/api/balance` returns either credit-plan shape `included: { balance_usd, allowance_usd, period: { from, until } }` plus `purchased: { balance_usd }`, or legacy `included: { session: { remaining_percent, resets_at }, weekly: { ... } }`.
- `GET https://ollama.com/api/usage?range=24h|7d|30d` returns `totals` and `buckets` (hourly for 24h, daily for 7d and 30d), with `partial` on the current bucket, and up to 10 ranked model groups.

Both are rate limited to 10 requests per minute per user, shared across keys and devices, and a 429 carries `Retry-After`. The docs recommend polling once per minute at most; OllaSieve's 5-minute cadence is well inside that.

Note: a community report (Ollama issue 18653) claims the balance endpoint still returns the legacy shape after the pay-as-you-go migration. Handle both shapes and treat the shape, not the plan name, as the discriminator.

Verdict: `probeable`. Rail shows remaining USD against the included allowance and a period reset, with the usage buckets behind a details view.

### OpenCode (Go and Zen)

- `GET https://opencode.ai/zen/go/v1/usage` with the API key returns `usage.rolling`, `usage.weekly`, `usage.monthly` as percentages with reset times, for workspaces on a Go subscription. Without a Go plan the endpoint answers 401, which reads as an auth problem and is worth detecting explicitly.
- The Zen prepaid balance is exposed only to the console, through `/console/api/billing/status` with a console cookie and an `x-org-id` header. API keys cannot read it. This is tracked upstream (opencode issues 10448 and 44189).
- `https://opencode.ai/zen/v1/models` and `https://opencode.ai/inference/go/v1/models` list models without auth.

The free models in use here (`beam-free`, `flint-40b-free`) are priced at $0.00 per 1M tokens in the console capture, and no rate limit is published for them.

Verdict: `partially probeable`. A Go workspace gets percentage windows; a Zen-only workspace gets nothing, and the rail must say so rather than show zero.

### OpenAI

- `GET /v1/organization/costs` with a `bucket_width=1d`, optional `group_by` of `project_id`, `line_item`, `api_key_id` and more.
- `GET /v1/organization/usage/completions` with the same bucketing and `group_by=model`, returning input and output tokens, image and audio token splits, and request counts.
- Both need an Admin key, not the inference key.

Verdict: `probeable` for paid usage. No free tier here, so the catalog carries nothing and the rail shows spend only.

### Google Gemini

The rate-limits doc confirms the model: limits are per project, not per key, measured as RPM, in TPM and RPD, with RPD resetting at midnight Pacific. Limits vary per model and per usage tier, and the doc points at AI Studio for the actual numbers rather than publishing a table. Spend rate limits exist on paid tiers over a rolling 10-minute window.

The console shows used/limit per model for all three dimensions. The free-tier capture gives the ceilings below; the Tier 1 (pay as you go) capture gives much higher ones (Gemini 3.8 Flash: 1K RPM, 2M TPM, 10K RPD), so account tier selects the ceiling.

Free tier:

| Model                 | RPM  | TPM    | RPD                    |
| --------------------- | ---- | ------ | ---------------------- |
| Gemini 3.8 Flash      | 0/5  | 0/250K | 0/20                   |
| Gemini 3.1 Flash Lite | 0/15 | 0/250K | 0/500                  |
| Gemini 2.5 Flash      | 0/5  | 0/250K | 0/20                   |
| Gemini 3 Flash        | 0/5  | 0/250K | 0/20                   |
| Gemini 2.5 Flash Lite | 0/10 | 0/250K | 0/20                   |
| Gemini 3.6 Flash      | 0/5  | 0/250K | 0/20                   |
| Gemini 2.5 Pro        | 0/0  | 0/0    | 0/0 (not on free tier) |
| Gemini 3.1 Pro        | 0/0  | 0/0    | 0/0 (not on free tier) |

There is no documented API for those console numbers. Scraping would need a Google session, which is out of scope for a loopback tool with an API-key precedence chain.

Verdict: `console-only`. The rail shows the catalog ceiling against locally counted traffic, labelled as estimated, never as measured usage.

Pricing caveat: on Pay-As-You-Go tier 1, once a request's input context crosses 200k tokens, the whole request is billed at double the per-token rate ("long context" pricing). This is not a rate limit and will not surface as a 429; it is a silent cost multiplier. The proxy needs a pre-flight context check before sending a 200k+ context, and the catalog carries the rule under `google.pricingRules` (`long-context-price-bump`). Source: https://cloud.google.com/model-garden/pricing

### Groq

The limits page gives four ceiling dimensions per model, for example `allam-2-7b` at 30 RPM, 7K RPD, 6K TPM, 500K TPD. Groq does send `x-ratelimit-*` headers on responses, so a header-driven reading is technically possible.

The free models did not work through OpenChamber at all here. That is an incompatibility, not a ceiling, so Groq is excluded from v1. Keep its ceilings in the catalog marked `unsupported`, so the data is not lost when someone revisits it.

### Ollama (local)

No caps and no usage API. Token counts arrive in the response body and are already parsed by the adapter. The rail shows token volume with no ceiling, and never a percentage.

## How this maps onto the rail

- **Measured bars:** OpenRouter (free-model requests, credits, budgets), Vercel (balance), Ollama Cloud (allowance), OpenCode Go (percentage windows), OpenAI (spend, admin key only).
- **Estimated bars:** Google, and any provider whose only source is the catalog. The label is part of the design, not a footnote.
- **No bar:** local Ollama, and Zen-only OpenCode workspaces.
- **Reactive 429/403 events remain useful** even where a probe exists, because the probe says what is left and the event says which request paid for it. They are an event stream feeding the reason prompt, not the primary ceiling source.

## Open questions handed to the cap-model ticket

- Whether a probe failure keeps the last good snapshot with an `as_of` timestamp, or blanks the bar. Recommendation: keep and mark stale, since a provider outage is not zero usage.
- Whether Google's estimated bars are shown at all when local traffic is zero, or collapsed into "no local traffic yet".
- Whether the catalog stores every captured model or only the ones OpenCode can address, since the Gemini capture includes models not wired into this install.
