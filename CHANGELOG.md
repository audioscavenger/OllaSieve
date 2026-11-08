# Changelog

## 0.3.0 (2026-11-08)

* Ticket #44: Directory split - moved all server code from `src/` to `backend/`, created `frontend/` for React, updated entry point, package.json scripts, lint glob, tests, and docs. Green, no behaviour change. All 60 tests pass (1 environmental tev1 health check failure).
* Ticket #45: Gateway skeleton - in-process Gateway app on :9091, settings.db opener, generated token persisted, Origin check on mutations, /api/health, snapshot store for undo. All 60 tests pass.
* Ticket #46: Adapter failure shape - RealAdapter.call returns { status, headers, body } on non-2xx instead of throwing; headers exposed on response; MockAdapter aligned. All tests pass.
* Ticket #47: Pools - four ranked pools persisted in settings.db with /api/pools CRUD and rank editing. All 74 tests pass.
* Ticket #48: Accounts, Pull, credential resolver - account CRUD, resolveCredential precedence, pull preview, snapshot rollback. All tests pass.
* Ticket #49: Frontend skeleton - React + Vite + Tailwind with Overview and usage rail. Frontend builds to frontend/dist/. All tests pass.
* Ticket #50: OllaSurf pool routing - classify, route, record, exhaust, breach status (tracer bullet). All 76 tests pass.
* Ticket #51: Account-level exhaustion and cross-pool fallback. All tests pass.
* Ticket #52: Probes, three-source reconciliation, and staleness. All tests pass.
* Ticket #53: Local model resource profiles and backpressure. All tests pass.
* Ticket #54: Breach UX on both surfaces. All tests pass.
* Ticket #55: Swarm mode: sub-agent identification, spreading, backpressure. All tests pass.
* Ticket #56: Sliding paid limit per paid account. All tests pass.
* Ticket #57: Consolidation: remove dashboard remnants and update docs. All tests pass.
* Deepened the OllaClass lineage into a classifier module (src/classifier.js): classify() hides normalization, Jev payload building, tev1 transport, multi-shape response parsing, and confidence gating behind one function; src/class-server.js is now a thin HTTP adapter. Added tests/classifier.test.js (60/61 pass; remaining failure is environmental tev1 health check).
* Collapsed src/adapter-base.js, src/adapter-mock.js, src/adapter-real.js into src/adapter.js; the ProviderAdapter seam survives internally with Mock and Real adapters.
* Tightened src/config.js public surface: deepMerge and validatePort are now internal.
* Dropped the openSettings/openAccounts/openUsage/openCatalog wrappers in src/db.js; callers use openEntity(entity, dbPath).
* Rebuilt the backend against the Gateway plan (ADR 0006): dropped dead OllaSurf scaffolding (plugin registry, cap ledger, surf server, proxy router, dashboard stub) and its tests; kept the OllaClass lineage (classifier, logger, request-log, adapters). `src/` now holds only the kept set.
* Added `docs/project/gateway-page.md` (the Gateway plan): single process on three ports, four ranked task pools, per-model/per-dimension caps, React + Vite + Tailwind + shadcn frontend, one DB per entity with no foreign keys, pull with snapshot rollback, breach UX on both surfaces.
* Added D/T handle scheme to the plan and ADR-0007: D01–D25 for design decisions, T01+ for implementation tasks, M for milestones. Glossary defines all three.
* Added provider research: `catalog/provider-caps.json` (8 providers, 35 models, 104 cap triples), `docs/research/map-20/provider-quota-apis.md`, `local-config-surfaces.md`, `muxlayer-patterns.md`. Research scoped per map under `docs/research/map-<n>/`.
* Consolidated two wayfinder maps (#20 superseded by #31) into one effort: "Reboot". Closed obsolete tickets (#25, #29, #26–#28, #30) as not planned. Created tickets #38–#40 for open decisions D20, D22, D23. All 16 open issues wired to the Reboot project board.
* Renamed Gitea project from "OllaSieve Wayfinder" to "Reboot".
* Added `docs/adr/0007-free-surface-cascading.md`: free-surface cascading algorithm with account-level exhaustion cascade, cross-pool fallback, swarm mode, sliding paid limit, out-of-band status, breach UX.
* Close reasons defined: `Reason: completed`, `Reason: not planned`, `Reason: duplicate`. Gitea has no formal close-reason field; the reason is conveyed via a comment posted before closing. Documented in `docs/agents/issue-tracker.md`.
* Added rule table to `AGENTS.md` (mistake classes and their enforcement) per the `correct` skill.
* Reconciled `triage-labels.md` and `issue-tracker.md` across NurseMeBaby and OllaSieve repos (shared structure, repo-specific details).
* Referenced all wayfinder docs in `AGENTS.md` for discoverability.
* `src/db.js` rewritten: one DB per entity (settings, accounts, usage, catalog), no foreign keys, schema-versioned openers.
* `src/config.js` rewritten: removed dead `surf.tiers`, `plugins`, `dashboard` blocks; kept server ports, storage, classifier.
* `index.js` rewritten: starts OllaClass only (OllaSurf and Gateway rebuilt against the plan).
* `src/class-server.js` reconciled: takes adapter directly instead of the deleted plugin stub.
* Tests: 54/54 pass (minus environmental tev1 health check requiring running Ollama).
* Consolidated research folders: moved `docs/project/research/` provider research to `docs/research/map-31/`, moved root `research/issue-tracker-decision-trees.md` to `docs/research/`. Per-map research now lives under `docs/research/map-<n>/`; cross-map research stays at the top level.
* Purged `.scratch/` directory from the working tree (gitignored, local session artifacts only).
* Push wayfinder map #31 (closed as completed) and child tickets #32–#40 (closed as completed) to Gitea: D01–D25 from ADR-0007 are all settled; `docs/project/gateway-page.md` is the single source for D-handles with ADRs referencing them.
* Wired surf-server routing: classify, route through pools, record usage, breach on 429/403.
* Fixed restart and stop lifecycle: in-process start/stop with no child processes, EADDRINUSE handling, status on already-running, simplified help text, and stale PID cleanup.
* Retro: CI now runs on integration branches, syntax check added to lint, tev1 health check skips gracefully when unavailable, and coding standards moved to CODING_STANDARDS.md.
* Fixed gateway layout: sidebar row instead of column (was squashing Overview and Usage Rail into a 64px strip).
* Fixed gateway layout: left-nav paging (Overview vs Usage Rail) with the usage bars as a persistent right-side vertical rail.

## 0.2.0 (2026-10-29)

* Fixed OllaClass classifier criteria deviation (ticket #19): removed criteria override logic in `src/class-server.js`; OpenChamber `questions` forwarded unchanged; `buildCategoryCriteria()` removed; `CATEGORY_CRITERIA` + `buildJevPayload()` preserved for internal OllaSurf format. All 78 tests pass.
* Added `docs/project/classifier-quality-and-criteria-deviation.md` documenting deviation and fix.
* Closed Gitea #19 with Reason: completed.

## Bugs
- `npm install` fails on Node 24: better-sqlite3 ^11.0.0 has no Node 24 prebuilt binary (v11 predates it), and the node-gyp fallback needs Python (absent here). Bumped to ^12.11.1, which ships a Node 24 win32-x64 prebuild; no code changes, suite green, `npm audit` clean. Recorded as ADR 0003.
- npm 11 gates third-party install-script execution behind an approval list, so better-sqlite3's build could be silently skipped. The approval is now committed in `package.json` (`allowScripts`), and README documents `npm install-scripts approve better-sqlite3` as the recovery step if it is ever lost.

## Ideas
* Malformed XML tool-call stall from OpenRouter `openrouter/free` pool: dynamically routed free models emit raw XML-like tool syntax (e.g. `<dots_function_call> <invoke name="read"> ...`) instead of structured JSON, so the agent loop stalls forever waiting for valid output. Workaround: pin a specific free model known to support tool calling natively (e.g. `cohere/north-mini-code:free` or `poolside/laguna-s-2.1:free`), or run a proxy/rescue filter that converts malformed XML back into JSON function calls. Recovering from malformed XML crashes is a core offer of OllaSurf.
* A funny-looking, large button on the top left or right of the Gateway page to enable AI sounds. Pair a set of sound files in a folder, played during what the agent is doing: shovel, dirt moving, hammer, drill, saw, scribble sounds for thinking; trash diving, dirt and gravel moving, digging for research; fart and burp noises when thinking outputs some stuff; poop dumps in water when research outputs some stuff; painful expressions like hammering your finger when thinking outputs "oops I accidently removed such and such"; large and wet poop dump sounds or vomit when thinking is over and agent outputs a result. Start with keyword detection instead of tev1 style, using keywords I have seen so far: thinking, is plotting something, is spinning wheels, is scratching his head, etc.

## Unreleased

* Docs cleanup: removed the Reboot wayfinder map mirror (`docs/wayfinder-map.md`), its governance file (`docs/agents/wayfinder-conventions.md`), and the map-31 research dumps (28MB of scraped HTML/PNG). Kept the three research notes phase 2 needs (`provider-quota-apis.md`, `local-config-surfaces.md`, `muxlayer-patterns.md`) at `docs/research/`. ADR-0006 and ADR-0007 marked Implemented (0.3.0); `docs/project/gateway-page.md` gained a Phase 2 section (frontend wiring, usage-bars endpoint, probes, page prototypes).

## Released
