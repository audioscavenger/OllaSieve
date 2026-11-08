# Free-surface cascading: automatic model-to-model, provider-to-provider, account-to-account routing

## Status
Accepted

## Context
Different providers impose caps in incompatible ways:
- Google: model-level TPM/day limits with free tier
- OpenCode: daily request limits per account (Ollama-style)
- OpenRouter: token/s throttling with free tier
- Local RTX 3090: VRAM-constrained model loading with no external cap

Users must manually switch between providers/models to avoid hitting limits, breaking development flow. The Ollasurf project needs automatic cascading logic that:
- Cascades from model → provider → account → local models
- Uses user-defined provider ranking (Google → OpenRouter → OpenCode → Ollama Cloud → RTX)
- Applies default ceilings from provider-caps.json
- Uses local models as last-resort fallback

## Decision
1. **Normalize all caps** to (unit, window, limit) triples in the database:
   - Units: requests, tokens, tokens_output, dollars, local_compute
   - Windows: minute, day, week, month
   - Limits: null = no ceiling, else numerical value

2. **Provider ranking** is user-defined via drag/drop in the UI, stored as `provider_order` in settings. Default order: Google → OpenRouter → OpenCode → Ollama Cloud → RTX. (Plan: D01) (Plan: D01)

3. **Default ceilings** loaded from `catalog/provider-caps.json` into the database on startup, with per-account overrides in the settings store.

4. **Model ranking** is determined by:
   - Category (coding, reasoning, etc.)
   - Scraped leaderboard rankings (Chatbot Arena, OpenRouter)
   - Alphabetical fallback on ties

5. **Cascading logic**:
   - Start with highest-ranked provider/model
   - If model's daily cap exhausted, switch to next model in provider
   - If provider's account cap exhausted, switch to next provider
   - If all providers exhausted, fall back to local RTX models

6. **Local model handling**:
   - Local models are treated as last-resort providers
   - Loading penalty (10-20s) is acceptable as failover penalty
   - Only used when all provider accounts/models are exhausted

7. **Account-level exhaustion cascade.** A pool is an ordered list of (model, provider, account) entries. When an entry exhausts at the *account* level (the provider answers 429/403, or the account quota is exhausted), every other entry sharing that (provider, account) is flagged exhausted too — a free account like OpenCode exhausts all of its free models at once, not one at a time. A *model*-level breach (a per-model TPM cap) exhausts only that entry. The rail and the switcher both honour the account flag. Free exhaustion does **not** block paid models on the same account. (Plan: D03)

8. **Sliding paid limit.** A user-adjustable daily dollar ceiling per paid provider that overrides free-surface cascading: when the free tier is exhausted, the user may spend up to this limit before the cascade moves on, so a preferred model can be kept for heavy reasoning tasks. Free accounts (Google free tier, OpenCode Zen) do not use it; the limit is unset for them and the cascade moves on immediately. (Plan: D06)

9. **Out-of-band status.** Delay and warning messages are never part of the assistant message body; they are out-of-band status (a non-2xx with a structured body OpenChamber renders as a toast, or a delayed reply). They do not enter session history and cannot poison the prompt. Guardrails alert the user on both surfaces at once — the dashboard rail and the out-of-band status — because the user cannot watch the dashboard while working in OpenChamber. (Plan: D07)

10. **Swarm mode.** A user-activated routing mode that spreads concurrent (sub-agent) requests across eligible pools instead of sequential routing. Only sub-agent requests are spread; the main session keeps account-level exhaustion cascade. A pool carries a `swarmEligible` flag (eligible, not reserved, so the pool stays available to the main session too). Backpressure is one in-flight request per account. Identification of sub-agent requests depends on a signal from OpenCode; if none exists, the fallback is a dedicated virtual model (`ollasurf/swarm`) or a settings toggle. (Plan: D05)

Note: D handles (D01–D25) are defined and tracked in `docs/project/gateway-page.md` (Settled decisions and Open decisions sections). This ADR keeps its own sequential numbering (1–10) and cites the relevant D handle in parentheses. The Map's Decisions so far and the plan's Settled decisions are the authoritative D-handle lists.

## Settled from the wayfinder fog

All decisions from the wayfinder map (D01–D25) are now settled. The full D-handle list lives in `docs/project/gateway-page.md`. Key decisions settled here:

D01. **Provider ranking priority is a user preference, not a derived score.** Model ranking (Chatbot Arena position, scraped leaderboards) does not feed provider ranking. They are independent dimensions: model ranking orders models within a provider's answer to a task, provider ranking orders providers for the whole cascade. When a provider account is exhausted it is skipped; it is not re-ranked. Stored as `provider_order` in settings; editable by drag/drop.

D02. **Providers without an observability API get estimated bars, not zero or fabricated bars.** The ceiling comes from the curated catalog (`catalog/provider-caps.json`) and the used count comes from local monitoring (the ledger plus the proxy's own request counting). The bar is labelled `estimated` so the operator knows it is a ceiling against local traffic, not a measured remaining quota. This applies to Google Gemini (console only) and to Groq (unsupported in v1, kept for later).

D20. **Three-source reconciliation rule.** Three sources reconcile into one number per bar: the ledger (exact, proxied traffic), provider probes (authoritative remaining quota where available), and OpenCode stats (all client traffic including direct). Precedence: probe > ledger > OpenCode stats. Tolerance: 5% before flagging discrepancy. Probe failure keeps the last good snapshot marked stale (with `as_of` timestamp); never blank the bar. No fabricated percentages for providers with no source (Groq, Zen-only, local Ollama). Estimated bars show `0 / ceiling` when local traffic is zero.

D21. **TPM breach minute-window handling.** A TPM breach is treated as a disable until window reset (Google's observed behaviour). Short cooldowns are opt-in via `provider-caps.json` `breachStrategy` field. Per-provider: Google → disable; others → unknown (default disable). Units normalize to (unit, window, limit) triples: requests/day, tokens, dollars. Each provider's own window is used as-is; no cross-provider conversion.

D22. **Probe-failure staleness and estimated-bar empty state.** On probe failure, keep last good snapshot marked stale (muted style, tooltip with `as_of`). Max staleness: 12 hours before showing "stale data" with warning icon. Estimated bars (console-only providers) always render with catalog ceiling; when local traffic is zero, show `0 / ceiling`. No-source providers show no bar, only token volume.

D23. **`auto`/fallback pool.** `auto` is a routing mode over the four task pools, not a fifth pool. Uses standard cross-pool fallback on exhaustion. Free-only by default; paid promotion gated by the paid phase (D06). Final fallback = OpenChamber `fallbackModel` / `safetyNet` / `defaultModel`; if none, report exhaustion out-of-band.

D24. **Sub-agent request identification.** Primary signal: `x-opencode-parent-session-id` (or `x-parent-session-id`) HTTP header. Fallback: settings toggle injecting `X-OllaSieve-Swarm: 1`. Conservative default: treat unknown as main-thread. Swarm requests spread across eligible pools; main session keeps sequential cascade.

D25. **Local model resource limits (VRAM) vs provider quotas.** Local models do NOT get a cap entry in `usage.db`. Instead, they get a resource profile in `catalog/provider-caps.json` under a `local` section (vramMB, maxConcurrent, maxContext, tokensPerSecond). Router treats local models as always-available with backpressure via maxConcurrent. No bar, no percentage, no source label in the UI — token volume only plus a "Local resources" panel.

## User story 1: Details on Google AI reasoning task (complex)

Consider a user in the `hard_reasoning` free pool with provider ranking: `google → openrouter → opencode → ollama-cloud → rtx3090`. User stays with Google until they reach handoff.

### Initial state

Early morning, all providers daily caps reset, no paid credits allowed (user set), free pools only. User starts a complex wayfinder with fog and some research needed.

### Trace: user sends "wayfinder on this prompt + history + read file" (50K tokens)

1. **Pool selection**: `hard_reasoning` pool uses provider order `[google, openrouter, opencode, ollama-cloud, rtx3090]` and specific model for the task: calls for the best models from google among their available "Text-out models" category.

2. **Provider google**: 
   a. Route to `google` via protocol conversion (OpenAI-compatible endpoint)
   b. Only models with RPM TPM RPD > 0 can be used, and then only those with 250K TPM should be used for reasoning/research.
   c. Chosen: Gemini 3.8 Flash: 5 RPM, 250K TPM, 20 RPD.
   d. Context size is 1M but input rate is low: switching from another session with a 250K history is plain impossible as it will trigger the TPM ceiling.
   e. As long as the session does not hit any ceiling, it survives and is stuck with that model only.
   f. Conclusion or handoff must be reached before any of the 3 ceilings are maxed out.
   g. **Any** ceiling reached disables the model for the rest of the day and session must be switched to another.

3. **Work breack-down**: 

As the user work through the model, it's humanly impossible to keep an eye at all 3 usage progress bars for the model without thoughts interruption. There is also no observability API available that we know of. And even if there was one, that would not help unless it's visible inside OpenChamber in the session stats = like a plugin.

Therefore, OllaSurf parse the prompts sent, monitors usage, count requests in a rolling time window specific to provider/model, and dynamically delay the prompts or just don't send them. Here is the breakdown for Google, specifically:
   * 5 RPM will be hard to reach since the model takes time to reply. 
      - Guardrail: as soon as 4 requests is counted in a rolling 1mn window (-10% for security), a timeout of ~30s starts. Whenever the user press enter to send a prompt during this timeout, sending is still delayed until the end of the timeout. 
      - Observability: From the user perspective, Gemini just takes time to reply. 
      - Benefit: No friction, no interruption.
   * 250K TPM is the hard one to calculate. 
      - Guardrail: estimation of tokens sent by the user before forwarding to provider. 
      - Observability: if estimate of what is sent (that is: prompt + history + rules + etc) is close to 250K - 10% = 225K, prompt is not sent and an error OpenChamber can parse (a blue toast) is immediately returned.
      - Benefit: the user does not lose the session, click "revert from here", adjust the prompt, or wrap up.
   * 20 RPD will be the final ceiling. 
      - Guardrail: As soon as the user sends the 18th prompt in the session, bars for that model in the rail flash red with a bubble that says "2 left!". 
      - Observability: The user also receives a warning after the 15th prompt reply with injection of "--- WARNING: 5 left! ---" in the reply from Gemini. 
      - Benefit: the user knows when to start wrapping up.

This story surfaces major design clauses:
  - OllaSurf needs to estimate tokens count from data recieved just like OpenChamber reports it, in the session stats.
  - OllaSurf needs rolling time windows in parallel for each counter, differents for each provider.
  - OllaSurf needs a way to reply to the user like the thinking mechanism does when a time delay is at play: a message such as "DELAY! Cooldown for 30s..."
  - Conversly, those messages injected to the session through the live thinking mechanism ("Thinking", "Read File", etc) will be in the session history, and maybe visible to the model: research needed if it's the case or not.
    - If not, we are golden.
    - If yes, that's considered prompt poisoning.


## Mock example: cascading through a coding task

Consider a user in the `implement` pool with provider ranking: `google → openrouter → opencode → ollama-cloud → rtx3090`.

### Initial state

```
Provider       | Cap source        | Normalized cap               | Used today | Remaining
google      | estimated        | (per catalog entry)          | (ledger)   | (derived)
openrouter     | measured (API)   | (per /api/v1/key)           | (ledger)   | (API)
opencode-zen   | estimated (catalog)| (per catalog, or none)      | (ledger)   | (none -> zero bar)
ollama-cloud   | measured (API)   | (per /api/balance)          | (ledger)   | (API)
rtx3090        | local_compute    | local_compute/day = 80       | 0          | 80
```

Note: the earlier version of this table carried invented ceilings (tokens/day = 2_000_000, requests/day = infinity). Those were placeholders, not measured values. Real ceilings come from catalog/provider-caps.json and the provider APIs; the table above shows the shape only.

### Trace: user sends "refactor auth middleware with rate limiting" (15K tokens)

1. **Pool selection**: `implement` pool uses provider order `[google, openrouter, opencode, ollama-cloud, rtx3090]` and specific coder model for the task (complex, or trivial but large, or small == not the same model).

2. **Provider google** (illustrative, ceilings are placeholders from catalog/provider-caps.json, not measured):
   - Normalize: per-model cap from the catalog (e.g. Gemini 3.8 Flash: 5 RPM, 250K TPM, 20 RPD on free tier)
   - Check the request against the most restrictive cap → **ALLOWED** or **EXHAUSTED**
   - Route to `google` (OpenAI-compatible endpoint)

3. **Cap recording**: record usage against the model's caps in usage.db

4. **Next request**: same task, same provider
   - Re-check caps → **ALLOWED** or **EXHAUSTED**

5. **Provider exhausted**: when a cap is hit, disable the model for the rest of the day (Google's observed behaviour); cascade to the next entry in the pool rank

6. **Provider openrouter**:
   - Cap: measured via `GET /api/v1/key` (free-model daily requests, credits, budgets)
   - Check → **ALLOWED** or **EXHAUSTED**

7. **All providers exhausted**: cascade to local RTX models (local_compute cap)

8. **Cascading to RTX 3090**:
   - Cap: `local_compute/day = 80` (VRAM-bound, ~3090/4090 class)
   - Used: 0 → Allowed: 80
   - Model loads in ~12s (VRAM warming)
   - Route locally via Ollama adapter, closest model ranking among available (qwen3-coder or qwen2.5-coder or qwen3.8, etc)

### Unit normalization rules

| Provider unit | Normalized to | Transformation formula |
|--------------|---------------|----------------------|
| Google TPM (per minute) | tokens/minute | Direct pass-through (no conversion) |
| Google RPD | requests/day | Direct pass-through |
| OpenRouter requests/day | requests/day | Direct pass-through |
| RTX VRAM | local_compute | GPU model class → approximate compute units |

Groq's RPM-to-day conversion was dropped: it invented a ceiling the provider never stated. Groq is out of v1 (incompatibility) and its ceilings are kept in catalog/provider-caps.json marked `unsupported` for a later revisit. Each provider's own window is used as-is.

---

## Consequences
- Unified cap tracking in database enables seamless cascading
- Users avoid manual switching and dashboard monitoring
- Local models get fair usage without manual intervention
- Provider ranking becomes a first-class configuration instead of hardcoded logic

## References
- ADR-0006 (rebuild the backend against the Gateway plan) — supersedes ADR-0001 through ADR-0005
- catalog/provider-caps.json (catalog of provider caps)
- /e/Github/muxlayer (cloned muxlayer repo — adapter design, protocol conversion, provider catalog format)
- wayfinder:map (map of decisions) — this ADR is the **destination** the wayfinder is charting toward; see Gitea #31 and child issues #32–#40 for the map's decisions and D-handles D01–D25

## Wayfinder map destination
The destination of the wayfinder map is this ADR: a settled routing algorithm that cascades model → provider → account → local, with user-defined provider ranking and normalized cap tracking. This ADR is **Accepted**; the wayfinder map is complete.

- **Map source**: Gitea Issue #31 (wayfinder:map label), open (living map)
- **Map decisions**: Child tickets #32–#42 (wayfinder:research, wayfinder:grilling, all closed as completed)
- **D-handles**: D01–D25 are tracked in the map and referenced here; see `docs/project/gateway-page.md` for the single source of D-handles
- **Conventions**: `docs/agents/wayfinder-conventions.md` (master reference)
- **Gitea Projects**: Visual board linking child issues to map decisions