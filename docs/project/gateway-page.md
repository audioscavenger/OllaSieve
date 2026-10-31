# Gateway page (:9091)

The Gateway is the manager role of OllaSieve: it serves a page on :9091 that controls and observes OllaSurf and OllaClass. This file is the single source of truth for the Gateway's design. Research that produced these decisions lives in `docs/research/`; the terms used here are the project's glossary terms (`GLOSSARY.md`).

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

React, built with Vite, served by the Gateway as static files from `frontend/dist/`. Rationale: the page manages four ranked pools, a pull preview, and per-count usage bars, which is stateful UI where a component model earns its keep; and React matches MuxLayer, which is the page's visual inspiration. The earlier "server-rendered HTML, native ES modules, no build step" premise is overridden (and is noted as superseded at the top of `docs/research/muxlayer-patterns.md`).

The server stays CommonJS. The browser build is separate from the server module system; nothing about the page justifies migrating the server to ESM now. That idea is revoked. An ESM migration remains deferred until a real need (dynamic plugin loading, top-level await) appears, consistent with ADR-0005.

## Data model

One SQLite database per entity, no foreign keys anywhere. `db.js` exposes one opener per DB; nothing shares a file, so usage, settings and accounts never contend, and a corrupted log DB is replaceable in place.

- `data/settings.db` — gateway settings, autostart, gates, snapshots.
- `data/accounts.db` — provider accounts and credential metadata (pointer only; never the secret).
- `data/usage.db` — usage events, provider state, daily summaries. Replaceable.
- `data/catalog.db` — pulled provider/model catalog (digest-cached), imported at pull time from the hand-curated source files in `catalog/` (e.g. `catalog/provider-caps.json`).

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

Three sources reconcile into one number per bar: the ledger (OllaSurf traffic, exact), provider probes (remaining quota), and OpenCode stats (traffic sent straight to a provider). The rail aggregates to three account-level bars — requests, tokens, dollars — summing only the models the four pools reference. Every bar carries a source label: `measured`, `estimated` (catalog ceiling against local traffic), or `none` (local Ollama, Zen-only OpenCode, Groq). A provider with no source never shows a fabricated percentage. A probe failure keeps the last good snapshot marked stale.

Probes run on page load, periodically, and manually, with per-provider backoff. Providers are adopted one at a time: implement and exercise the first end to end before the second. Groq is out of v1 (incompatibility, recorded `unsupported`).

The adapter must return `{ status, headers, body }` on a non-2xx rather than throwing, so a 429 or 403 is recordable; reactive pattern detection records the event plus a user reason.

## Security

Loopback only, with a token (generated on first boot, stored in `settings.db`) and an Origin check on every mutation. Reads are open on loopback; account responses never carry secrets. This is a local tool for one machine; there is no LAN auth or login.

## Delivery order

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

## Risks

- Moving files and ports touches every test and the README, so it is done first and mechanically.
- No foreign keys means integrity is code-enforced and must be tested; a row carries its own denormalised ids.
- Three sources disagree on one number by design; the reconciliation rule is the hardest remaining decision and is tracked, not silently chosen.
- Console-only providers (Google) have no usage API, so their bars are estimated and labelled.
- The 82 MB OpenCode DB and 11 MB catalog are read manually; the spinner covers latency and digest caching avoids re-parses, but a malformed WAL must degrade to CLI/files rather than fail the pull.

## Settled from the wayfinder fog

- Model ranking (Chatbot Arena position) does not affect provider ranking. Provider ranking is a user preference (`provider_order` in settings), and an exhausted provider account is skipped rather than re-ranked. See ADR-0007.
- Providers without an observability API (Google Gemini, Groq) get `estimated` bars: the ceiling from the curated catalog plus local monitoring, labelled as estimated, never as a fabricated percentage. See ADR-0007 and `catalog/provider-caps.json`.
- Account-level exhaustion cascade: when one model exhausts an account (429/403 or a project-level cap), every sibling model under that account is flagged exhausted too, across all pools. Model-level caps (a single model's RPM) exhaust only that entry. See ADR-0007 decision 7.
- Cross-pool fallback: when the classified pool is exhausted, walk a fixed chain (hard_reasoning -> implement -> research -> trivial) that the operator can override per pool in settings. See ADR-0007.
- Swarm mode: a user-activated mode that spreads concurrent (sub-agent) requests across eligible pools instead of sequential routing. Only sub-agent requests are spread; the main session keeps account-level exhaustion cascade. A pool carries a `swarmEligible` flag (eligible, not reserved). Backpressure is one in-flight request per account. See ADR-0007.

## Breach UX (canonical example from ADR-0007 user story 1)

A cap breach is communicated on both surfaces at once, because the user cannot watch the dashboard while working in OpenChamber:

- Dashboard rail: the model's bar flashes red with a bubble such as "2 left!".
- Out-of-band status: a structured non-2xx reply OpenChamber renders as a toast (e.g. "--- WARNING: 5 left! ---" injected after the 15th reply). Delay and warning messages are never part of the assistant message body, so they do not enter session history and cannot poison the prompt.

The delay itself is handled like a crash recovery (see ollama-warden's `attemptRetry`): re-fire the same body only if the socket is still open, never mutating content, never showing a retry notice. If the socket is closed, return the structured status reply instead.

## Open decisions

- The exact three-source reconciliation rule for usage numbers (ledger vs probe vs OpenCode stats).
- Minute-window handling is provider-specific: Google disables the model for the rest of the day on a TPM breach (no cooldown), so the earlier "short cooldown" idea is not universal. Decide per provider whether a breach is a cooldown or a disable.
- Probe-failure staleness policy and whether estimated bars collapse when local traffic is zero.
- The `auto`/fallback pool once the four pools exist.
- Sub-agent request identification: the research sub-agent is checking whether OpenCode sends a distinguishing header; fallback is a dedicated virtual model or a settings toggle. (Research in flight.)
- Cross-pool fallback ordering and whether it is user-configurable.
- Swarm eligibility semantics: eligible (can be picked by swarm) vs reserved (swarm-only, excluded from sequential).
- Sub-agent request identification: the research sub-agent is checking whether OpenCode sends a distinguishing header; fallback is a dedicated virtual model or a settings toggle.
- Account-level exhaustion cascade: when one model exhausts an account, all sibling models under that account are flagged exhausted too (OpenCode free models share one account quota). Free exhaustion does not block paid models on the same account; paid limits are user-declared per account until a provider exposes them via API.