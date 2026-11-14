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

**Core component**:
One of the three first-class parts of OllaSieve: OllaSurf, OllaClass, Gateway. There are no plugins; older uses of the word plugin for these parts survive only as an avoided historical synonym.
_Avoid_: Plugin (historical synonym only, never for OllaSurf, OllaClass or Gateway)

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

**Breach**:
A provider refusal (HTTP 429 or 403) or a cap hit, surfaced as an out-of-band status rather than a normal reply: the proxy tells the agent it is rate-limited or forbidden instead of letting the Turn look like a failed completion.
_Avoid_: Rate limit (a breach is any refusal or cap hit, not only a 429), error (the reply did not fail; the provider declined)

**Provider**:
An upstream AI model service OllaSurf routes to (e.g. OpenCode, OpenRouter, Gemini, Ollama). Has a base URL, a type (llm, websearch, or tool), a model list with capabilities and limits, and one or more accounts.
_Avoid_: Backend, upstream, endpoint

**Account**:
One login at one provider (two Google logins are two accounts). Keyed by the provider's id plus a label; carries a Credential (API key or OAuth token) and a status. A provider can have many accounts.
_Avoid_: Login (prefer Account for the row)

**Credential**:
The secret material for an account, stored as plaintext JSON mirroring OpenCode: `{"type":"key","key":"..."}` for an API key, or `{"type":"oauth",...}` for an OAuth token pair. Multiple credentials per provider are distinguished by label and enabled via an active flag. Never returned to a client.
_Avoid_: Secret, token (prefer Credential for the stored value), auth_type (removed)

**Sequential exhaustion**:
Routing that uses one model until its cap is hit before switching to the next in the pool's rank. Not load-balancing. Minimizes warm-up and maximizes free-tier use.
_Avoid_: Round-robin, failover-first

**Attempt**:
One pool entry tried for a Request. A Request that falls back has more than one attempt: the first is the intent, the last is the winner.
_Avoid_: Retry (an attempt is a different pool entry, not a repeat of the same one)

**Switch**:
A change of provider or model made by AUTO routing within one Request. A Request with no switch has one attempt; every switch adds another.
_Avoid_: Fallback (a switch is the change; a fallback is the reason for it)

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
The ordered narrative of how a request was handled: pool resolution, provider attempts, switches, final outcome. Each line is an event of a declared type, and the registry is the single list of those types.
_Avoid_: Audit trail, history, log narrative

**Event type**:
The name of one decision-trace line, such as `prompt_sent` or `request_completed`, declared once with the service that emits it, the level or levels it may carry, and the fields a reader may rely on.
_Avoid_: Log type, tag, kind, event kind

**Outcome**:
The terminal state of a Request: `ok` (a reply came back), `breach` (the provider refused or a cap was hit), `exhausted` (every pool entry was spent), `timeout` (an upstream did not answer within its bound), `malformed` (the reply could not be consumed; see Malformed reply), or `error` (routing itself failed). A Stall is not an Outcome: the proxy cannot observe one.
_Avoid_: Status (reserved for HTTP status codes), result

**Stall**:
An agent loop that stopped producing work: no tool call, no reply, no request in flight. Not observable by the proxy; the agent host detects it and recovers, for example by injecting a continue prompt.
_Avoid_: Timeout (an upstream did not answer), freeze, hang

**Timeout**:
A Request that exceeded its bound, or whose upstream socket died before the reply completed. Observable by OllaSurf, which then tries the next pool entry.
_Avoid_: Stall (a stall is the agent, not the request), slow reply (a slow reply that still completes is not a timeout)

**Malformed reply**:
A reply that completes but that the agent cannot consume, such as raw XML tool syntax where a structured tool call was expected. The body is present; its shape is the problem.
_Avoid_: Error, bad response, corrupt stream

**Model ranking**:
The order of models within a category pool, determined by scraped leaderboard data (Chatbot Arena, OpenRouter) and alphabetical fallback on ties. Used to choose which model in a provider to try first.
_Avoid_: Model quality score, capability index

**Provider ranking**:
The user-defined vertical stack of providers to try in order (Google → OpenRouter → OpenCode → Ollama Cloud → RTX). Stored in settings as `provider_order`; editable via drag/drop in the UI.
_Avoid_: Provider priority list, fallback chain

**Cascading**:
The routing logic that walks model → provider → account → local models in order, exhausting each before moving to the next. Not load-balancing; not round-robin.
_Avoid_: Sequential exhaustion (different concept - cascading is the broader algorithm)

**Local model**:
An Ollama model loaded on the local RTX 3090. Treated as a last-resort provider with VRAM-constrained capacity (~24GB). Loading penalty (10-20s) is acceptable as a failover cost.
_Avoid_: Local provider, GPU model

**Sliding paid limit**:
A user-set ceiling on dollars per provider per day that overrides the free-surface cascading. When the free tier is exhausted, the user can spend up to this limit before switching providers. Allows staying with a preferred model for heavy reasoning tasks.
_Avoid_: Budget cap, spending limit

**Request ID**:
The correlation identifier minted at the OllaSurf edge and propagated (via header) to OllaClass, tying provider attempts and summaries to one logical request across servers.
_Avoid_: Trace ID (reserved for future tracing integrations), correlation key

**Turn**:
One agent loop iteration: user prompt in, thinking, zero or more tool calls (read, execute, write), and reply out. One turn can contain many requests, including thinking-phase calls that consume RPM.
_Avoid_: Request (a different unit: one HTTP call)

**Request**:
One HTTP call to a model provider. Thinking-phase calls count as requests for RPM and cap accounting, whether the agent surfaces them or not.
_Avoid_: Turn (a different unit: one agent loop iteration)

**Turn ID**:
The identifier that groups every Request of one Turn. The OllaSurf edge takes it from the agent session header (`x-opencode-session-id`), so a ten-Request Turn counts once; without that header the Turn ID equals the Request ID, so one Request is one Turn. A sub-agent Request carries `x-parent-session-id` and is still stored with its own session ID.
_Avoid_: Session ID (a different thing on the same record), trace ID

## Handles (D and T)

**Decision handle (D)**:
A numbered handle for a design decision, settled or open. Format `D01`, `D02`, ... Lives in `docs/project/gateway-page.md` and the ADRs. A D handle cites the wayfinder ticket name it originated from. D handles are the atomic units of the decision stage.
_Avoid_: Task handle (different stage)

**Task handle (T)**:
A numbered handle for an implementation task. Format `T01`, `T02`, ... Used once the build starts (axis one onward). A T task implements one or several D decisions. Tasks are not wayfinder tickets; they are the build slices that follow `/to-tickets`.
_Avoid_: Ticket (wayfinder), D handle

**Milestone**:
A delivery phase grouping T tasks (e.g. M1 = directory split + classifier keep). Not a wayfinder concept; the plan uses M-numbers for phases and D/T-numbers for atomic items.
_Avoid_: Version (not used), release

## Wayfinder (flow position and vocabulary)

**Wayfinder**:
The flow for a huge, foggy effort too big for one session: it charts a shared map of decision tickets and resolves them one at a time, producing decisions, not deliverables. Invoked **before** grill, never during implementation. It is an on-ramp that merges onto the main flow at `/to-spec`. If the effort fits in one session, use `/grill-with-docs` instead.
_Avoid_: Wayfinding, fog chart (use Wayfinder)

**Map (wayfinder)**:
A single issue labelled `wayfinder:map`; the index for one effort. Sections: Destination, Notes, Decisions so far, Not yet specified, Out of scope. Open tickets are not listed in the body; they are queried. Referred to by its title, never by number.
_Avoid_: Wayfinder map doc, decision map

**Ticket (wayfinder)**:
A child issue of a Map; one decision or investigation. Carries one `wayfinder:<type>` label: `research` (AFK), `prototype` (HITL), `grilling` (HITL, the default), `task` (manual unblocking work). Body is a single question. Referred to by its title, never by number.
_Avoid_: Task, issue (prefer Ticket when it is a wayfinder child)

**Decision (wayfinder)**:
The answer recorded on a closed ticket; lands in the Map's Decisions so far as one line: title (linked) plus a one-line gist. Decisions live in exactly one place (their ticket); the Map only gists and links.
_Avoid_: Resolution, answer

**Fog**:
The Map's Not yet specified section: in-scope questions too dim to ticket yet. Graduates into fresh tickets as the frontier advances; never pre-sliced.
_Avoid_: Unknowns, TBDs

**Out of scope (wayfinder)**:
Work consciously ruled beyond the destination. Closed tickets, never graduates; returns only if the destination is redrawn.
_Avoid_: Deferred, later

**Frontier**:
The open, unblocked, unclaimed tickets: the edge of the known. A ticket is unblocked when every ticket blocking it is closed.
_Avoid_: Ready queue, backlog

**Claim**:
Assigning a ticket to yourself before any work, so concurrent sessions skip it. An open, unassigned ticket is unclaimed.
_Avoid_: Lock, reserve

**Chart**:
The first wayfinder invocation mode: a loose idea becomes a Map plus its first tickets. Hands off nothing; resolves nothing.
_Avoid_: Kickoff, start map

**Work through**:
The second wayfinder invocation mode: invoke with a Map URL/number, resolve one ticket, update the Map. One ticket per session (research tickets excepted).
_Avoid_: Resolve, close out
