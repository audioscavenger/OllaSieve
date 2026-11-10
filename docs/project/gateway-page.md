# Gateway page (:9091)

The Gateway is the manager role of OllaSieve: it serves a page on :9091 that controls and observes OllaSurf and OllaClass. This file is the single source of truth for the Gateway's design. Research that produced these decisions lives in `research/`; the terms used here are the project's glossary terms (`../../GLOSSARY.md`).

## Roles (fixed)

- :11400 is OllaSurf, a model-provider endpoint. It serves `/v1/...` and `/health` and nothing else.
- :11401 is OllaClass, the classifier.
- :9091 is the Gateway, the manager. It serves the page and its JSON API.

All of the old :11400 dashboard HTML and JSON APIs (`/dashboard`, `/api/providers`, `/api/requests`, `/api/plugins`, `/api/purge`) move to :9091. The :11400 agent that kept them there either did not follow this design or the move was overlooked; either way the current code is wrong and the move is part of the work.

## Directory layout

```
backend/            all Node server code, moved from src/
  index.js          entry point
  cli.js            launcher lifecycle
  config.js         config load and validation
  db.js             one opener per entity DB
  ledger/           cap-ledger (records, state, facade)
  surf/             surf-server.js, proxy-router.js
  class/            class-server.js
  gateway/          gateway-server.js, routes, pull, probes, accounts, pools
  adapters/         adapter base, real, mock
  plugins/          ollasurf, ollaclass
frontend/           all browser code (React), built to frontend/dist/
  src/              React sources
  index.html
OllaSieve.cmd       thin wrapper (unchanged role)
ollasieve.sh        thin wrapper
```

The move to `backend/`/`frontend/` happens first, as one mechanical commit with no behaviour change. Tests move with their code; `package.json` scripts and the lint glob update in the same commit.

## Frontend technology

React, built with Vite, served by the Gateway as static files from `frontend/dist/`. Rationale: the page manages four ranked pools, a pull preview, and per-count usage bars, which is stateful UI where a component model earns its keep; and React matches MuxLayer, which is the page's visual inspiration. The earlier "server-rendered HTML, native ES modules, no build step" premise is overridden (and is noted as superseded at the top of `research/muxlayer-patterns.md`).

The server stays CommonJS. The browser build is separate from the server module system; nothing about the page justifies migrating the server to ESM now. That idea is revoked. An ESM migration remains deferred until a real need (dynamic plugin loading, top-level await) appears, consistent with ADR-0006.

## Data model

One SQLite database per entity, no foreign keys anywhere. `db.js` exposes one opener per DB; nothing shares a file, so usage, settings and accounts never contend, and a corrupted log DB is replaceable in place.

- `data/settings.db` - gateway settings, autostart, gates, snapshots.
- `data/accounts.db` - provider accounts and credential metadata (pointer only; never the secret).
- `data/usage.db` - usage events, provider state, daily summaries. Replaceable.
- `catalog/provider-caps.json` - pulled provider/model catalog (digest-cached), imported at pull time from the hand-curated source files in `catalog/` (e.g. `catalog/provider-caps.json`).

Pool names are `hard_reasoning`, `trivial`, `research`, `implement` and match the classifier categories Jev returns, so no mapping layer is needed.

No `FOREIGN KEY` declarations. Referential integrity is the application's job, enforced by writing denormalised provider ids and labels onto every row so a row reads without a join. Each DB carries a schema version integer; openers migrate on start.

Usage and caps are stored per model and per dimension as `[unit, window, limit]` triples, with units `requests|tokens|dollars|premium_requests` and windows `minute|day|week|month`. A `pool` column tags each model (or provider) to one of the four task pools (`hard`, `trivial`, `research`, `implement`). The bar for an account sums only the models its pools reference; per-model breakdown stays available behind a click.

## Pools and priority

Four pools, one per classifier category: `hard_reasoning`, `trivial`, `research`, `implement`. A model may belong to more than one pool (per-pool entries: the same model appears once per pool it serves, each with its own rank). Within a pool the user ranks entries by priority for the sequential-exhaustion switch; the rank is persisted in `settings.db`. Pool membership starts as a suggestion from OpenChamber `routing.json` and is edited on the page. The switch walks the pool's rank in order; a provider that cannot serve a category is simply absent from that pool.

## Single process

The Gateway runs in one node process. Start and Stop on the page act on the in-process OllaSurf and OllaClass servers: Start binds the port and enables routes; Stop closes the server so a later request gets a clean 503. There are no child processes, no supervisor, no Windows process-tree handling. `OllaSieve.cmd` is the single entry point; `status` reports all three ports as one PID.

## Pull config

Pull is a manual event behind a button, with a loading spinner. It reads, read-only:

- OpenCode: `opencode.jsonc` (JSONC parser, or `opencode debug config` / `auth list` / `models` / HTTP API when OpenCode runs), the OpenCode DB (`mode=ro`, `query_only=ON`), and the `kv['models-dev:v2:catalog']` blob (digest-cached).
- OpenChamber: `preferences.json` (authoritative), `settings.json` (legacy mirror), `routing.json` (pool suggestions).
- Environment variables for credential names and any secrets present there.

Pull never writes to any source. It shows a review preview (added, changed, conflicting, ignored); confirming writes into OllaSieve only. `opencode auth export` and the HTTP `/api/credential` endpoint return plaintext secrets and are forbidden surfaces; Pull never calls them.

## Credentials

One resolver, `resolveCredential(providerId)`, used by both the surf path and the Gateway, in this order: environment -> OllaSieve account store -> OpenCode. The secret is resolved at use time and never persisted. Where a credential is encrypted or otherwise unavailable, the accounts page shows it blank and the user may enter it manually. The owner does not enter the same secret in two places; Pull takes it where it can.

## Snapshot rollback

Before a pull, sync or import applies, the accounts DB writes a snapshot of the rows it will touch (a serialised account catalog, keyed by id with timestamp and action label). A sync is one transaction: capture, apply, or roll both back. The page exposes "undo last sync" to restore the previous snapshot. Snapshots are plain JSON rows, kept for the last N then pruned.

## Usage and bars

Three sources reconcile into one number per bar: the ledger (OllaSurf traffic, exact), provider probes (remaining quota), and OpenCode stats (traffic sent straight to a provider). The rail aggregates to three account-level bars - requests, tokens, dollars - summing only the models the four pools reference. Every bar carries a source label: `measured`, `estimated` (catalog ceiling against local traffic), or `none` (local Ollama, Zen-only OpenCode, Groq). A provider with no source never shows a fabricated percentage. A probe failure keeps the last good snapshot marked stale.

Probes run on page load, periodically, and manually, with per-provider backoff. Providers are adopted one at a time: implement and exercise the first end to end before the second. Groq is out of v1 (incompatibility, recorded `unsupported`).

The adapter must return `{ status, headers, body }` on a non-2xx rather than throwing, so a 429 or 403 is recordable; reactive pattern detection records the event plus a user reason.

## Security

Loopback only, with a token (generated on first boot, stored in `settings.db`) and an Origin check on every mutation. Reads are open on loopback; account responses never carry secrets. This is a local tool for one machine; there is no LAN auth or login.

## Delivery order

Status as of 0.3.0 (2026-11-08): steps 1-6, 9-10 are done. Step 7 landed as a frontend skeleton only (layout, mock data, no wiring). Step 8 landed as a pure reconciliation function only (no endpoint, nothing calls it). The unwired remainder is Phase 2, below.

1. Directory split: `src/` to `backend/`, new `frontend/`, update entry, scripts, lint glob, tests. Green, no behaviour change.
2. Move the :11400 dashboard routes to :9091; :11400 keeps `/v1` and `/health`.
3. Adapter failure shape (return status/headers on non-2xx).
4. Gateway skeleton: app on :9091, `settings.db`, token + Origin auth, `/api/health`, snapshot store.
5. Pools: four ranked pools persisted in `settings.db`; `/api/pools`.
6. Pull and accounts: read-only pull with preview and undo; `resolveCredential`; account CRUD.
7. Frontend: React + Vite, left nav, Overview (control console, pull, start/stop), right rail with three bars per chosen account.
8. Probes and catalog: one provider at a time; source-labelled bars.
9. Wire OllaSurf to the pools and resolver; swap switching onto the pool rank.
10. Consolidate: remove dashboard remnants, update README, CHANGELOG, GLOSSARY.

## Phase 2: plumbing backend to frontend (not implemented)

Phase 1 delivered the backend and the page shell; the page is not yet wired to it. The work that remains, in the plan's terms:

1. **Frontend wiring.** `frontend/src` contains no `fetch` call. The Overview page must become the control console (pull, start/stop, snapshot undo) and the existing `/api` surface must be consumed: `/api/health`, `/api/pools` CRUD, `/api/accounts` CRUD, `/api/snapshots` + restore, `/api/token`. Until then the usage bars render mock numbers (`UsageRail.jsx`).
2. **Usage bars endpoint.** No `/api/usage` endpoint exists. `backend/probes.js` exports `reconcile(probe, ledger, openCode)` but nothing in the gateway server calls it. A bars endpoint must reconcile the three sources per "Usage and bars" (D18, D20, D22) and label each bar `measured` / `estimated` / `none`.
3. **Probes.** Step 8 above. Per-provider data: `docs/research/map-31/provider-quota-apis.md` (which providers are probeable and how). Pull sources: `docs/research/map-31/local-config-surfaces.md` (OpenCode / OpenChamber config surfaces). Frontend reference: `docs/research/map-31/muxlayer-patterns.md`.
4. **Gateway page prototypes.** Done (Phase 2). Three layout prototypes were built and judged: A (Ops console), B (Cards) and C (Master/detail). Variant **B (Cards)** won. The throwaway code is captured on branch `prototype/gateway-page`, served by `cd frontend && npm run dev` with `?prototype=1&variant=A|B|C`; it never merges into main. The control console and pull preview live inside variant B's Overview page; the account editor is the Gateway Settings page of the same shell.

Open decisions D20-D25 above are all settled (see "Settled decisions"); D24's research note is at `docs/research/opencode-subagent-identification.md`.

## Risks

- Moving files and ports touches every test and the README, so it is done first and mechanically.
- No foreign keys means integrity is code-enforced and must be tested; a row carries its own denormalised ids.
- Three sources disagree on one number by design; the reconciliation rule is the hardest remaining decision and is tracked, not silently chosen.
- Console-only providers (Google) have no usage API, so their bars are estimated and labelled.
- The 82 MB OpenCode DB and 11 MB catalog are read manually; the spinner covers latency and digest caching avoids re-parses, but a malformed WAL must degrade to CLI/files rather than fail the pull.

## Breach UX (canonical example from ADR-0007 user story 1)

A cap breach is communicated on both surfaces at once, because the user cannot watch the dashboard while working in OpenChamber:

- Dashboard rail: the model's bar flashes red with a bubble such as "2 left!".
- Out-of-band status: a structured non-2xx reply OpenChamber renders as a toast (e.g. "--- WARNING: 5 left! ---" injected after the 15th reply). Delay and warning messages are never part of the assistant message body, so they do not enter session history and cannot poison the prompt.

The delay itself is handled like a crash recovery (see ollama-warden's `attemptRetry`): re-fire the same body only if the socket is still open, never mutating content, never showing a retry notice. If the socket is closed, return the structured status reply instead.

## Settled decisions (D01-D19)

Handles are `D01`, `D02`, ... for design decisions (wayfinder + grill stage). Implementation tasks get `T01`, `T02`, ... handles once the build starts. A task cites the D handle(s) it implements.

- **D01** Provider ranking is a user preference (`provider_order` in settings); model ranking (Chatbot Arena) does not feed it. An exhausted provider account is skipped, not re-ranked. (ADR-0007)
- **D02** Providers without an observability API (Google Gemini, Groq) get `estimated` bars: ceiling from `catalog/provider-caps.json` plus local monitoring, labelled `estimated`, never a fabricated percentage. (ADR-0007)
- **D03** Account-level exhaustion cascade: a 429/403 or project-level cap flags every sibling model under that account exhausted, across all pools; a per-model cap exhausts only that entry. Free exhaustion does not block paid models on the same account. (ADR-0007 #7)
- **D04** Cross-pool fallback: fixed chain `hard_reasoning -> implement -> research -> trivial`, user-overridable per pool in settings. (ADR-0007)
- **D05** Swarm mode: user-activated; spreads concurrent sub-agent requests across eligible pools; main session keeps sequential cascade; per-pool `swarmEligible` flag (eligible, not reserved); backpressure is one in-flight request per account. (ADR-0007 #10)
- **D06** Paid limit: user-declared daily dollar ceiling per paid account; paid phase activates only after every free pool for the task at hand is exhausted everywhere, in the same provider priority order. (ADR-0007 #8)
- **D07** Out-of-band status: delay/warning messages are never part of the assistant message body; they are out-of-band status (non-2xx with structured body OpenChamber renders as a toast). (ADR-0007 #9)
- **D08** Breach UX: alert on both surfaces at once - dashboard rail flash + out-of-band toast. (see Breach UX section above)
- **D09** Pool names equal classifier categories: `hard_reasoning`, `trivial`, `research`, `implement`. No mapping layer. (ADR-0007)
- **D10** Single process, no children; Start/Stop act on in-process servers. (ADR-0006)
- **D11** Frontend: React + Vite + Tailwind + shadcn/ui, built to `frontend/dist/`. (ADR-0006)
- **D12** One SQLite DB per entity (`settings`, `accounts`, `usage`, `catalog`), no foreign keys; schema-versioned openers. (ADR-0006)
- **D13** Server stays CommonJS; ESM revoked and deferred. (ADR-0006)
- **D14** Adapter returns `{ status, headers, body }` on non-2xx instead of throwing, so 429/403 are recordable. (plan)
- **D15** Directory split (`src/` -> `backend/`, new `frontend/`) lands first, as one mechanical commit. (plan)
- **D16** Credentials: `resolveCredential` precedence chain env -> OllaSieve store -> OpenCode; secret resolved at use time, never persisted; `opencode auth export` and `/api/credential` are forbidden surfaces. (plan)
- **D17** Pull is read-only with preview and snapshot rollback ("undo last sync"). (plan)
- **D18** Usage bars: three account-level bars (requests, tokens, dollars), summing only pool-referenced models, source-labelled `measured`/`estimated`/`none`. (plan)
- **D19** Probes: one provider at a time; per-provider backoff; cached timestamp. (plan)

## Decisions settled from fog (D20-D25)

All settled by the Reboot wayfinder effort (map #31, archived). Kept here as the record; the phase-2 work they feed is listed above.

- **D20** The exact three-source reconciliation rule for usage numbers (ledger vs probe vs OpenCode stats).
- **D21** Minute-window handling is provider-specific: Google disables the model for the rest of the day on a TPM breach (no cooldown), so the earlier "short cooldown" idea is not universal. Decide per provider whether a breach is a cooldown or a disable.
- **D22** Probe-failure staleness policy and whether estimated bars collapse when local traffic is zero.
- **D23** The `auto`/fallback pool once the four pools exist.
- **D24** Sub-agent request identification: OpenCode sends `x-opencode-parent-session-id` (and redundant `x-parent-session-id`) on sub-agent provider requests; main-thread requests omit both. OllaSurf classifies by presence of either header. Fallback: per-agent `request.headers` injection (`X-OllaSieve-Swarm: 1`) or a dedicated virtual model (`ollasurf/swarm`). See `docs/research/opencode-subagent-identification.md`. (Settled.)
- **D25** VRAM vs provider quotas for local models (how local_compute caps are defined and enforced).

## Phase 2 decisions (D26-D36)

Settled by the Phase 2 wayfinder map (Gitea map #58). Each line names the ticket that holds the full answer.

- **D26** Vocabulary: a **Turn** is one agent loop iteration (prompt in, thinking, zero or more tool calls, reply out); a **Request** is one provider HTTP call, thinking included. Both are glossary entries. (Settle turn vs request counts)
- **D27** Endpoint documentation: OpenAPI 3.1 generated from JSDoc blocks on each route, rendered by Scalar inside the Gateway. `docs/api/endpoints.md` is the single canonical list. swagger-jsdoc and a hand-written `openapi.yaml` are rejected because they drift. (Settle OpenAPI tooling)
- **D28** OpenChamber parity: its turn wording is OpenChamber-internal copy, not provider output, so OllaSieve exposes a category and picks its own phrasing; its usage figures come from per-provider quota APIs, so OllaSieve feeds bars from probes and the Ledger, never from header scraping; its retry-then-fallback is reactive, so OllaSurf stays proactive. (Settle OpenChamber wording and usage sources)
- **D29** Vocabulary: **core component** is the term for OllaSurf, OllaClass and Gateway. There are no plugins; `plugin` is an avoided historical synonym. (Settle core component vocabulary)
- **D30** Gateway shell: pages-only left menu in the order Overview, OllaSurf (Details, Activity, Settings), OllaClass (Details, Activity, Settings), Gateway (Settings). Routes mirror the menu: `/overview`, `/surf/details`, `/surf/activity`, `/surf/settings`, `/class/details`, `/class/activity`, `/class/settings`, `/gateway/settings`. Gateway Activity folds into Gateway Settings. Four regions: top navbar, left menu (the only page switcher), main, permanent right rail, plus a global collapsible bottom logger (expanded on Activity, collapsed elsewhere). The "Usage Rail" page is removed. (Settle Gateway layout menus and routes)
- **D31** Top navbar, on every page: AUTO, silly sounds, auto-recovery, Start/Stop OllaSurf, Start/Stop OllaClass. Every control shows the real state and updates from backend health. AUTO and auto-recovery persist in `settings.db`; sounds are a browser preference. Sounds are static files under `assets/sounds/<category>-<type>-<n>.mp3`, served as URLs and picked at random from a pool; the result phase carries the outcome (good, oops). (Settle top navbar toggles)
  - Superseded in part by D37: the auto-recovery toggle was withdrawn. It polled `/health` every 10s and restarted a component after two misses, which cannot see a stalled agent loop and aborts the Turn the agent is waiting on. The navbar is AUTO, sounds, Start/Stop OllaSurf, Start/Stop OllaClass.
- **D32** Plumbing: backend one folder per core component (`backend/surf/`, `backend/class/`, `backend/gateway/`) plus `backend/common/` and `backend/adapters/`; `index.js` stays entry plus start/stop. Frontend `src/services/api.mjs` holds one function per endpoint, all `.mjs` and `.jsx`, no plain `.js`. i18n is react-i18next with `locales/en.json` only. (Settle frontend-backend plumbing)
- **D33** Live logger: `info` (one line per turn), `verbose` (2-3 lines) and `debug` (full prompts and bodies) are display modes over one always-full JSONL record. A separate headers switch, off by default, shows sent and received headers. Browser truncation uses the pane width, never `logging.width`. INFO's unit is amended by D38. (Settle live logger modes and headers toggle)
- **D34** INFO log contract without `--debug`: OllaClass logs the prompt (truncated) and the reply category plus confidence; OllaSurf logs one prompt line with turn stats, category, provider and model, plus an AUTO switch line on every change. Truncation width is `logging.width` (0 = auto-detect from the TTY, fallback 80). (Fix INFO logging without debug)
- **D35** Classifier warm-up: ping tev1 at startup and every `class.warmupIntervalMs` (default 240000, under Ollama's idle unload) so the local model never answers cold. A cold load was 4.8 s against OpenChamber's 4.0 s Jev timeout; warm is 0.65 s. (Fix classifier test against OpenChamber)
- **D36** Layout prototype: variant **B (Cards)** won. The throwaway code stays on branch `prototype/gateway-page` (`?prototype=1`), never on main. (Prototype the Gateway page)
- **D37** Recovery belongs to whoever can see the failure. A **Stall** (the agent loop stopped with no Request in flight) is invisible to the proxy and is the agent host's job: ollama-warden injects a continue prompt. The proxy observes two failures of its own: a **Timeout** (an upstream exceeded its bound) and a **Malformed reply** (a completed reply the agent cannot consume). OllaSurf bounds each Attempt (30 s) and each Request (90 s), retries a malformed reply once on the next pool entry, and answers with an OpenAI-shaped 504 or 502; it never fabricates a reply. The 10 s `/health` scheduler and the auto-recovery toggle are removed; `start`/`stop` stay explicit. Streaming, XML repair, client-disconnect aborts and body forwarding are separate tickets. (Remove the recovery scheduler; settle timeout and malformed reply)
- **D38** INFO is one line per Request completion, not per Turn. The proxy sees Requests; a Turn's boundary lives in the agent and OllaSurf cannot observe it. Lines carry the Turn id so a later view can group them; grouping in the panel is deferred. (Settle the log event contract)
- **D39** The log contract is one registry declaring every event type with its service, levels, fields and one literal example, plus a human table checked against it by a test, the same pattern as the endpoint catalog. It covers the debug-only events too, not only INFO, and the logger's stale event-type comment is replaced by a pointer. (Settle the log event contract)
