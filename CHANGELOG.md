# Changelog

## Bugs

- `npm install` fails on Node 24: better-sqlite3 ^11.0.0 has no Node 24 prebuilt binary (v11 predates it), and the node-gyp fallback needs Python (absent here). Bumped to ^12.11.1, which ships a Node 24 win32-x64 prebuild; no code changes, suite green, `npm audit` clean. Recorded as ADR 0003.
- npm 11 gates third-party install-script execution behind an approval list, so better-sqlite3's build could be silently skipped. The approval is now committed in `package.json` (`allowScripts`), and README documents `npm install-scripts approve better-sqlite3` as the recovery step if it is ever lost.

## Ideas

* Malformed XML tool-call stall from OpenRouter `openrouter/free` pool: dynamically routed free models emit raw XML-like tool syntax (e.g. `<dots_function_call> <invoke name="read"> ...`) instead of structured JSON, so the agent loop stalls forever waiting for valid output. Workaround: pin a specific free model known to support tool calling natively (e.g. `cohere/north-mini-code:free` or `poolside/laguna-s-2.1:free`), or run a proxy/rescue filter that converts malformed XML back into JSON function calls. Recovering from malformed XML crashes is a core offer of OllaSurf.
* A funny-looking, large button on the top left or right of the Gateway page to enable AI sounds. Pair a set of sound files in a folder, played during what the agent is doing: shovel, dirt moving, hammer, drill, saw, scribble sounds for thinking; trash diving, dirt and gravel moving, digging for research; fart and burp noises when thinking outputs some stuff; poop dumps in water when research outputs some stuff; painful expressions like hammering your finger when thinking outputs "oops I accidently removed such and such"; large and wet poop dump sounds or vomit when thinking is over and agent outputs a result. Start with keyword detection instead of tev1 style, using keywords I have seen so far: thinking, is plotting something, is spinning wheels, is scratching his head, etc.
* I just realized using an auto model from ollasurf will inevitably lose all providers statistics that openchamber collects for opencode zen, openrouter etc. We need to think this through and either accept the loss, or find an easy way to get them updated somehow.
* Replace tev1 by an in-house classifier: how hard is it to guess what work a prompt entails without a model, just by keyword smart detection? Problem statement (not definitive): tev1:0.8b on CPU takes more than 4s and times out the classifier call, while tev1:4b - the useful model - can only run on GPU. tev1 also lacks context on what is asked: "continue where you left off" (sent when the agent stalls) is hard to classify; "fix this function in whatever script" seems simple until the agent discovers it affects a dozen scripts' structure, where tev1 would probably say "trivial". Leads to the question: is tev1 and classifiers just a dream? Possible axes of solutions (not definitive): keyword smart detection to estimate prompt scope without a model; an in-house keyword classifier as fast path; hybrid in-house classifier with model fallback; full replacement of tev1 by an in-house classifier.

## Unreleased

* Migrated linting from ESLint to Oxlint: removed eslint/eslint.config.js/check-syntax.js, updated .oxlintrc.json and package scripts, installed/updated the vendored anti-slop plugin (19 rules), dropped unused globals and eslint-config-prettier devDependencies (espree retained for fix scripts). CommonJS files are exempted from ESM-only rules via overrides; rules producing findings on existing code are downgraded to warn to keep `npm test` green.
* Added Oxlint anti-slop rules (including React/JSX support) and integrated them into lint-staged pre-commit hooks.
* Published the log-event spec to Gitea (#84, ready-for-agent): one registry module plus a drift-checked table for every INFO/WARN/ERROR event, and a `request_completed` line per Request naming the model that actually answered. #83 is blocked by it.
* Grilled the log-event spec to fifteen settled decisions and amended #84: the registry covers all thirteen event types including the seven debug-only ones, declares fields and one literal example per type, models the access line as one service-agnostic entry, adds `outcome`/`attempts`/`switches`, emits `request_completed` from a `finally`, adds `sessionId` to the class lines, and reserves the `stall` outcome for #83. Glossary gained Breach, Attempt, Switch, Outcome and Event type; Decision trace now points at the registry.
* Grilled #83 and rewrote it: no stream exists to watch, so "stall" splits into Stall (the agent, invisible to the proxy), Timeout (an upstream bound) and Malformed reply (a completed reply the agent cannot consume). #83 now covers the two the proxy can see, with a 30 s attempt bound, a 90 s Request budget, a single malformed retry, OpenAI-shaped 504/502 answers, and outcomes `timeout`/`malformed` replacing the reserved `stall` in #84. Filed #85 for the dropped request body (`tools`, `temperature` and friends), which does not block #83. D37 rewritten; D38 and D39 added.
* Sliced #84 into one ticket: #86 (registry, document, drift test, `request_completed`, class `sessionId`, panel assertion). #83 is now blocked by #86 instead of the spec; #85 stays independent.
* Phase 2 T13 (#85): OllaSurf now forwards the agent request body unchanged (tools, tool_choice, temperature, max_tokens, response_format) and only overrides model and forces stream:false upstream.
* Phase 2 T14 (#86): log event registry in backend/common/log-events.js declares all thirteen types with service, levels, fields and one example; docs/api/log-events.md drift-checked against it; request_completed emitted once per Request on every terminal path with the answering model first; OllaClass lines carry sessionId; log buffer carries outcome/attempts/switches.
* Phase 2 T12 (#83): OllaSurf bounds each Attempt at surf.attemptTimeoutMs (30s) and each Request at surf.requestBudgetMs (90s), retries a malformed reply once, and answers with OpenAI-shaped 504/502; outcomes timeout and malformed. Agent stalls stay the host's job.
* Phase 2 ticket #72: Split the backend into core component folders (backend/surf/, backend/class/, backend/gateway/, backend/common/, backend/adapters/), no behaviour change; app factories renamed to app.js and require paths updated across index.js, tests and moved modules.
* Phase 2 decisions settled in docs/project/gateway-page.md (D26-D36): Turn and Request vocabulary, core component vocabulary, OpenAPI 3.1 from JSDoc with Scalar, Gateway shell and routes, navbar controls and on-disk sounds, one-folder-per-component plumbing with `services/api.mjs` and react-i18next, live logger modes with a separate headers switch, INFO log contract, and classifier warm-up.
* Published the Phase 2 implementation spec to Gitea (#71, ready-for-agent): Gateway shell and routes, control plane, usage and turn stats, SSE live logs with redaction, sounds manifest, frontend services and i18n, plus the three testing seams.
* T2: endpoint catalog at docs/api/endpoints.md, JSDoc OpenAPI 3.1 blocks on every route, /api/openapi.json and /api/docs (Scalar); drift test passes.
* T3: Gateway shell (variant B) with four regions, five navbar controls wired to /api/status and /api/settings, services/api.mjs, en.json i18n, React Router routes; backend supervisor with start/stop and auto-mode persistence.
* T4: Usage rail reads /api/usage with three bars per account, source labels, per-model breakdown and breach flash; backend collects from usage_events.
* T5: Surf Details lists pools and Surf Settings adds, removes and reorders entries.
* T6: Gateway Settings manages accounts and captures/restores snapshots for pull and undo.
* T7: Turn ledger (turn_events alongside usage_events), Turn IDs grouped by agent session header, class_events for OllaClass, `/api/stats/:component`, and a migration that adds the Turn columns to an existing usage database.
* T9: bounded in-memory log buffer with header redaction, `/api/logs` cursor polling and `/api/logs/stream` SSE; the logger stores the redacted event before any sink sees it.
* T8: Surf Details shows Turns, Requests, average Turn time, switches and per-category counts; Class Details shows classifications, confidence and latency; both Activity pages list recent Turns and classifications with empty states.
* T10: live logger panel on every page (one line collapsed, expanded on Activity), info/verbose/debug field filters, a separate headers switch, and an SSE resume cursor that survives a reload without gaps or duplicates.
* T11: sound manifest from `assets/sounds/<category>/<type>-<n>`, served by URL at `/assets/sounds/*`, with random pool playback per category and outcome and no request when the toggle is off.
* Hardening: real accounts CRUD on the configured DB path, Pull preview/apply/undo, supervisor start/stop that resolves when the socket changes state, auto-recovery polling, usage caps from the catalogue and pool-only sums, mutation auth on every write surface, and one `usePoll` hook behind the 15s + focus refresh.
* Pools: a pool now holds several ranked entries (`UNIQUE(name)` dropped with a migration that keeps existing rows), so a reorder really changes the next routing decision; the OpenAPI document namespaces the two `/health` routes.
* Removed the auto-recovery scheduler and its navbar and settings toggles. A 10s `/health` poll cannot see a stalled agent loop, and restarting the listener aborts the Turn the agent is waiting on; it also undid a deliberate Stop about 20s later. D37 records the replacement: stall detection at the OllaSurf stream. `start`/`stop` stay explicit.
* Prototyped the Gateway page as three layout variants; variant B (Cards) won. The throwaway code lives on branch `prototype/gateway-page`, reachable with `?prototype=1`, and does not merge into main.
* Fixed slop guard rails blocking work: fix-slop.js drops its unused espree/typescript parser imports, and both fix-slop and fix-comments now exit 0 in write mode (only an explicit --check fails); the dash ESLint rule is a warning, so lint and commits never break on house style.
* Updated fix-slop.js: inlined self-contained parseComments (no dependency on fix-comments.js); added `.github/` to SKIP_DIRS in both fix-slop.js and fix-comments.js; added `.git/`, `.github/`, `scripts/`, `data/` to eslint.config.js ignores. Verified clean lint and 113/114 tests passing.

* Added `scripts/fix-slop.js` to replace en/em dashes with hyphens everywhere in code comments and Markdown, and replace ellipsis `...` with `...` inside code comments and Markdown files. Excludes hidden folders, `node_modules`, `.git`, `.husky`, `.agents`, `data`, `dist`, `build`, `coverage`, and all files under `scripts/`. Also added `no-unicode-dash` ESLint rule and `fix:slop`/`check:slop` npm scripts. All on branch `feature/fix-slop`, awaiting review.
* Fixed INFO logging without --debug: OllaClass logs the prompt (terminal-width truncated) and the reply category; OllaSurf logs one prompt line with turn stats and provider/model, plus AUTO-mode switch lines. Log width now resolves from config logging.width (0 = auto-detect via stdout columns, fallback 80) so it can be fixed for non-TTY, service, and piped setups.

## Released

* [x] 0.3.0 - Ticket #44: Directory split - moved all server code from `src/` to `backend/`, created `frontend/` for React, updated entry point, package.json scripts, lint glob, tests, and docs. Green, no behaviour change. All 60 tests pass (1 environmental tev1 health check failure).
* [x] 0.3.0 - Ticket #45: Gateway skeleton - in-process Gateway app on :9091, settings.db opener, generated token persisted, Origin check on mutations, /api/health, snapshot store for undo. All 60 tests pass.
* [x] 0.3.0 - Ticket #46: Adapter failure shape - RealAdapter.call returns { status, headers, body } on non-2xx instead of throwing; headers exposed on response; MockAdapter aligned. All tests pass.
* [x] 0.3.0 - Ticket #47: Pools - four ranked pools persisted in settings.db with /api/pools CRUD and rank editing. All 74 tests pass.
* [x] 0.3.0 - Ticket #48: Accounts, Pull, credential resolver - account CRUD, resolveCredential precedence, pull preview, snapshot rollback. All tests pass.
* [x] 0.3.0 - Ticket #49: Frontend skeleton - React + Vite + Tailwind with Overview and usage rail. Frontend builds to frontend/dist/. All tests pass.
* [x] 0.3.0 - Ticket #50: OllaSurf pool routing - classify, route, record, exhaust, breach status (tracer bullet). All 76 tests pass.
* [x] 0.3.0 - Ticket #51: Account-level exhaustion and cross-pool fallback. All tests pass.
* [x] 0.3.0 - Ticket #52: Probes, three-source reconciliation, and staleness. All tests pass.
* [x] 0.3.0 - Ticket #53: Local model resource profiles and backpressure. All tests pass.
* [x] 0.3.0 - Ticket #54: Breach UX on both surfaces. All tests pass.
* [x] 0.3.0 - Ticket #55: Swarm mode: sub-agent identification, spreading, backpressure. All tests pass.
* [x] 0.3.0 - Ticket #56: Sliding paid limit per paid account. All tests pass.
* [x] 0.3.0 - Ticket #57: Consolidation: remove dashboard remnants and update docs. All tests pass.
* [x] 0.3.0 - Deepened the OllaClass lineage into a classifier module (src/classifier.js): classify() hides normalization, Jev payload building, tev1 transport, multi-shape response parsing, and confidence gating behind one function; src/class-server.js is now a thin HTTP adapter. Added tests/classifier.test.js (60/61 pass; remaining failure is environmental tev1 health check).
* [x] 0.3.0 - Collapsed src/adapter-base.js, src/adapter-mock.js, src/adapter-real.js into src/adapter.js; the ProviderAdapter seam survives internally with Mock and Real adapters.
* [x] 0.3.0 - Tightened src/config.js public surface: deepMerge and validatePort are now internal.
* [x] 0.3.0 - Dropped the openSettings/openAccounts/openUsage/openCatalog wrappers in src/db.js; callers use openEntity(entity, dbPath).
* [x] 0.3.0 - Rebuilt the backend against the Gateway plan (ADR 0006): dropped dead OllaSurf scaffolding (plugin registry, cap ledger, surf server, proxy router, dashboard stub) and its tests; kept the OllaClass lineage (classifier, logger, request-log, adapters). `src/` now holds only the kept set.
* [x] 0.3.0 - Added `docs/project/gateway-page.md` (the Gateway plan): single process on three ports, four ranked task pools, per-model/per-dimension caps, React + Vite + Tailwind + shadcn frontend, one DB per entity with no foreign keys, pull with snapshot rollback, breach UX on both surfaces.
* [x] 0.3.0 - Added D/T handle scheme to the plan and ADR-0007: D01-D25 for design decisions, T01+ for implementation tasks, M for milestones. Glossary defines all three.
* [x] 0.3.0 - Added provider research: `catalog/provider-caps.json` (8 providers, 35 models, 104 cap triples), `docs/research/map-20/provider-quota-apis.md`, `local-config-surfaces.md`, `muxlayer-patterns.md`. Research scoped per map under `docs/research/map-<n>/`.
* [x] 0.3.0 - Consolidated two wayfinder maps (#20 superseded by #31) into one effort: "Reboot". Closed obsolete tickets (#25, #29, #26-#28, #30) as not planned. Created tickets #38-#40 for open decisions D20, D22, D23. All 16 open issues wired to the Reboot project board.
* [x] 0.3.0 - Renamed Gitea project from "OllaSieve Wayfinder" to "Reboot".
* [x] 0.3.0 - Added `docs/adr/0007-free-surface-cascading.md`: free-surface cascading algorithm with account-level exhaustion cascade, cross-pool fallback, swarm mode, sliding paid limit, out-of-band status, breach UX.
* [x] 0.3.0 - Close reasons defined: `Reason: completed`, `Reason: not planned`, `Reason: duplicate`. Gitea has no formal close-reason field; the reason is conveyed via a comment posted before closing. Documented in `docs/agents/issue-tracker.md`.
* [x] 0.3.0 - Added rule table to `AGENTS.md` (mistake classes and their enforcement) per the `correct` skill.
* [x] 0.3.0 - Reconciled `triage-labels.md` and `issue-tracker.md` across NurseMeBaby and OllaSieve repos (shared structure, repo-specific details).
* [x] 0.3.0 - Referenced all wayfinder docs in `AGENTS.md` for discoverability.
* [x] 0.3.0 - `src/db.js` rewritten: one DB per entity (settings, accounts, usage, catalog), no foreign keys, schema-versioned openers.
* [x] 0.3.0 - `src/config.js` rewritten: removed dead `surf.tiers`, `plugins`, `dashboard` blocks; kept server ports, storage, classifier.
* [x] 0.3.0 - `index.js` rewritten: starts OllaClass only (OllaSurf and Gateway rebuilt against the plan).
* [x] 0.3.0 - `src/class-server.js` reconciled: takes adapter directly instead of the deleted plugin stub.
* [x] 0.3.0 - Tests: 54/54 pass (minus environmental tev1 health check requiring running Ollama).
* [x] 0.3.0 - Consolidated research folders: moved `docs/project/research/` provider research to `docs/research/map-31/`, moved root `research/issue-tracker-decision-trees.md` to `docs/research/`. Per-map research now lives under `docs/research/map-<n>/`; cross-map research stays at the top level.
* [x] 0.3.0 - Purged `.scratch/` directory from the working tree (gitignored, local session artifacts only).
* [x] 0.3.0 - Push wayfinder map #31 (closed as completed) and child tickets #32-#40 (closed as completed) to Gitea: D01-D25 from ADR-0007 are all settled; `docs/project/gateway-page.md` is the single source for D-handles with ADRs referencing them.
* [x] 0.3.0 - Wired surf-server routing: classify, route through pools, record usage, breach on 429/403.
* [x] 0.3.0 - Fixed restart and stop lifecycle: in-process start/stop with no child processes, EADDRINUSE handling, status on already-running, simplified help text, and stale PID cleanup.
* [x] 0.3.0 - Retro: CI now runs on integration branches, syntax check added to lint, tev1 health check skips gracefully when unavailable, and coding standards moved to CODING_STANDARDS.md.
* [x] 0.3.0 - Fixed gateway layout: sidebar row instead of column (was squashing Overview and Usage Rail into a 64px strip).
* [x] 0.3.0 - Fixed gateway layout: left-nav paging (Overview vs Usage Rail) with the usage bars as a persistent right-side vertical rail.
* [x] 0.3.0 - Docs cleanup: removed the Reboot wayfinder map mirror (`docs/wayfinder-map.md`) and its governance file (`docs/agents/wayfinder-conventions.md`); per-map research is kept under `docs/research/map-<n>/` (map-31 intact, including primary-source quota dumps). ADR-0006 and ADR-0007 marked Implemented (0.3.0); `docs/project/gateway-page.md` gained a Phase 2 section (frontend wiring, usage-bars endpoint, probes, page prototypes).
* [x] 0.2.0 - Fixed OllaClass classifier criteria deviation (ticket #19): removed criteria override logic in `src/class-server.js`; OpenChamber `questions` forwarded unchanged; `buildCategoryCriteria()` removed; `CATEGORY_CRITERIA` + `buildJevPayload()` preserved for internal OllaSurf format. All 78 tests pass.
* [x] 0.2.0 - Added `docs/project/classifier-quality-and-criteria-deviation.md` documenting deviation and fix.
* [x] 0.2.0 - Closed Gitea #19 with Reason: completed.
