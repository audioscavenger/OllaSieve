# OllaSieve

A local Node.js manager that fronts model providers for OpenCode and OpenChamber: it routes chat requests through a free-pool, wraps prompts through a classifier, and watches usage against each provider's free tier.

## Language

**OllaSieve**:
The project itself: a local manager that fronts model providers, routes chat requests through free pools, wraps prompts through a classifier, and watches usage against free tiers.
_Avoid_: OllaProxy, OllaGateway

**OllaSurf**:
The model-provider proxy on port 11400. Routes chat requests through ranked free pools and switches provider before a cap is hit.
_Avoid_: OllaRouter, OllaProxy

**OllaClass**:
The classifier on port 11401. Wraps tev1 into an OpenChamber-compatible `/v1/systemone` endpoint.
_Avoid_: OllaClassifier, OllaJeV

**Gateway**:
The manager on port 9091. Serves the page and its JSON API; controls Start/Stop, the pull of provider config, account editing, and the usage rail.
_Avoid_: Dashboard, control plane UI (prefer Gateway)

**tev1**:
A local decision model (Qwen3.5-0.8B, 772M params) from Together AI. Runs on a CPU-only Ollama instance. Supports `choice` (multi-option with probabilities) and `noul` (yes/no) question types in a single `/v1/systemone` call. Used by OllaClass for prompt classification.
_Avoid_: Nimble, JEV, System One

**Pool**:
A set of models for one task category (`hard_reasoning`, `trivial`, `research`, `implement`), ranked by the user. Pool names match the classifier categories Jev returns, so no mapping layer is needed. OllaSurf routes a request to its category's pool and walks the rank in order. A model may belong to more than one pool (per-pool entries).
_Avoid_: Tier, group, level

**Swarm mode**:
A user-activated routing mode that spreads concurrent (sub-agent) requests across eligible pools instead of sequential routing. Only sub-agent requests are spread; the main session keeps account-level exhaustion cascade. A pool carries a `swarmEligible` flag (eligible, not reserved). Backpressure is one in-flight request per account.
_Avoid_: Parallel mode, fan-out mode

**Cap**:
A usage ceiling for one model, one dimension, one window: `{ unit, limit, window }` where unit is `requests`/`tokens`/`dollars`/`premium_requests`, limit is a number, and window is `minute`/`day`/`week`/`month`. Most restrictive wins.
_Avoid_: Quota, budget, allowance

**Provider**:
An upstream AI model service OllaSurf routes to (e.g. OpenCode, OpenRouter, Gemini, Ollama). Has a base URL, an API key, and one or several caps per model.
_Avoid_: Backend, upstream, endpoint

**Account**:
One login at one provider (two Gemini logins are two accounts). Keyed by the provider's `integration_id` plus a label; carries a credential pointer, never the secret.
_Avoid_: Credential, login (prefer Account for the row)

**Sequential exhaustion**:
Routing that uses one model until its cap is hit before switching to the next in the pool's rank. Not load-balancing. Minimizes warm-up and maximizes free-tier use.
_Avoid_: Round-robin, failover-first

**Provider client adapter**:
The swappable interface through which OllaSurf and OllaClass call upstream. Injected at startup; MockAdapter enables testing without real providers.
_Avoid_: HTTP client, fetcher, connector

**Ledger**:
The local usage record (the `usage.db` entity): usage events, provider state, daily summaries. The local source of truth for what OllaSieve itself routed.
_Avoid_: Database, store (prefer Ledger for the usage entity)

**Pull**:
The manual, read-only import of provider config and credentials from OpenCode, OpenChamber and the environment into OllaSieve. Never writes back.
_Avoid_: Sync, import (Pull is the button's name and the action)

**Probe**:
A per-provider read of remaining quota or usage from a provider's own API (OpenRouter's key endpoint, Ollama's balance, Vercel's credits). Feeds the usage rail's `measured` bars.
_Avoid_: Poll, check (probe is the per-provider quota read)

**Bar source**:
The label on every usage bar: `measured` (probe or ledger), `estimated` (catalog ceiling against local traffic), or `none` (no source). Never shown as a fabricated percentage.
_Avoid_: (no synonym)

**Warm-up**:
The process of loading an Ollama model into VRAM/RAM on first request. OllaSurf does not pre-warm; the first request to a local model triggers loading.
_Avoid_: Cold start, initialization, loading

**Decision trace**:
The ordered narrative of how a request was handled: pool resolution, provider attempts, switches, final outcome. Reintroduced only after the proxy rebuild lands.
_Avoid_: Audit trail, history, log narrative

**Model ranking**:
The order of models within a category pool, determined by scraped leaderboard data (Chatbot Arena, OpenRouter) and alphabetical fallback on ties. Used to choose which model in a provider to try first.
_Avoid_: Model quality score, capability index

**Provider ranking**:
The user-defined vertical stack of providers to try in order (Google → OpenRouter → OpenCode → Ollama Cloud → RTX). Stored in settings as `provider_order`; editable via drag/drop in the UI.
_Avoid_: Provider priority list, fallback chain

**Cascading**:
The routing logic that walks model → provider → account → local models in order, exhausting each before moving to the next. Not load-balancing; not round-robin.
_Avoid_: Sequential exhaustion (different concept — cascading is the broader algorithm)

**Local model**:
An Ollama model loaded on the local RTX 3090. Treated as a last-resort provider with VRAM-constrained capacity (~24GB). Loading penalty (10-20s) is acceptable as a failover cost.
_Avoid_: Local provider, GPU model

**Sliding paid limit**:
A user-set ceiling on dollars per provider per day that overrides the free-surface cascading. When the free tier is exhausted, the user can spend up to this limit before switching providers. Allows staying with a preferred model for heavy reasoning tasks.
_Avoid_: Budget cap, spending limit

**Request ID**:
The correlation identifier minted at the OllaSurf edge and propagated (via header) to OllaClass, tying provider attempts and summaries to one logical request across servers.
_Avoid_: Trace ID (reserved for future tracing integrations), correlation key