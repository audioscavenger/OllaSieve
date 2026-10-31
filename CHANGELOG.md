# Changelog

## 0.2.0 (2026-10-29)

* Fixed OllaClass classifier criteria deviation (ticket #19): removed criteria override logic in `src/class-server.js`; OpenChamber `questions` forwarded unchanged; `buildCategoryCriteria()` removed; `CATEGORY_CRITERIA` + `buildJevPayload()` preserved for internal OllaSurf format. All 78 tests pass.
* Added `docs/project/classifier-quality-and-criteria-deviation.md` documenting deviation and fix.
* Closed Gitea #19 with Reason: completed.

## Bugs
- `npm install` fails on Node 24: better-sqlite3 ^11.0.0 has no Node 24 prebuilt binary (v11 predates it), and the node-gyp fallback needs Python (absent here). Bumped to ^12.11.1, which ships a Node 24 win32-x64 prebuild; no code changes, suite green, `npm audit` clean. Recorded as ADR 0003.
- npm 11 gates third-party install-script execution behind an approval list, so better-sqlite3's build could be silently skipped. The approval is now committed in `package.json` (`allowScripts`), and README documents `npm install-scripts approve better-sqlite3` as the recovery step if it is ever lost.

## Ideas

## Unreleased

* Moved the issue tracker from local markdown under `.scratch/` to Gitea issues managed with the `tea` CLI: `AGENTS.md` and `docs/agents/` now point at the Gitea tracker, with close reasons (`Reason: completed` / `Reason: not planned` / `Reason: wontfix`) recorded via `tea comments` before `tea issues close`.
* Added the repo house style to `AGENTS.md`: no em dashes in prose; machine-wide file, encoding, and line-ending rules live in the global `~/.config/opencode/AGENTS.md`.
* Config loading + env overrides + SQLite WAL + plugin registry
* Two Express servers (OllaSurf :11400, OllaClass :11401) + health endpoints
* Provider adapter interface with usage parsing (OpenAI + Ollama)
* Cap ledger: 5-table schema, CRUD, predictive/reactive switching
* Proxy endpoints: /v1/chat/completions, /v1/models, /v1/systemone
* Automated provider switching (97% predictive, 429 reactive, tier fallback)
* OllaClass classifier with Jev-style tev1 wrapping
* OllaSurf-OllaClass integration for ollasurf/auto routing
* Real Ollama integration tests (skip gracefully if :11434 unreachable)
* OpenCode integration config: opencode.jsonc, openchamber-providers.json, classifier-endpoint.json
* README Observability section: how to capture console logs (`tee`), curl checks for `/health`, `/api/requests`, `/api/providers`, `/api/plugins`, and notes on what is not yet exposed (no `provider_state` API; `/dashboard` is a stub)
* New per-request logging via `src/request-log.js` middleware on both OllaSurf and OllaClass apps: one line per request (`METHOD url -> STATUS (Xms)`), success via console.log, client errors via console.warn, server errors via console.error. Previously successful requests were silent. README updated to reflect that requests now produce console output.
* Added `npm run start -- --debug` (CLI args via new `src/cli.js`: `--debug` / `--help`) to activate deep debug logging: OllaSurf traces incoming chat completion prompts, and OllaClass traces classification requests, Jev-wrapped tev1 payloads, tev1 replies, and normalized replies sent back to OllaSurf.
* Completed the per-request logging core (ticket #01): tagged logger factory (service name -> log/warn/error) in `src/logger.js`, one-line-per-request middleware in `src/request-log.js` mounted before all routes on OllaSurf and OllaClass, severity mapping 2xx/3xx -> log, 4xx -> warn, 5xx -> error; every route (health, proxy, models, dashboard, api) covered.
* Fixed the dead OllaSurf proxy wiring (ticket #02): populated `surf.tiers` in `ollasieve.config.json`, passed the CapLedger facade into the apps and plugin registry, built `switchConfig` from `config.surf`, made `executeWithSwitching` iterate provider attempts with failover and last-error reporting, and pointed `/api/requests` at the ledger's `getRequestLog`. Proxied requests now return real upstream responses and usage events are recorded; suite green (45/45) and lint clean.
* Locked the module system for the current phase as CommonJS (ADR 0005): kept `require`/`module.exports`, deferred ESM migration, and noted Fastify or Hono as the fallback framework swap if the Express 4 async error-handling gap ever becomes operational.
* Implemented the JSONL decision trace events (ticket #04): provider_attempt and request_summary events now emit through an injected sink, with a default JSONL file sink writing to data/ollasieve.log.jsonl (10 MB rotation, keep 5 files) and console degradation on write failure; access lines emit at debug level via the --debug flag. Suite green (59/59).
* Added startup config validation for ports, db path, and provider tiers (fails fast with actionable error), and updated the README Observability section for the JSONL decision trace, log capture, and debug access lines.
* Updated `.eslintrc.json` with the compatible style options from the proposed prettier config (2-space indent, 80-char max line length, single quotes, semicolons); prettier itself was not adopted as the formatter.
* Tightened the house comments rule in AGENTS.md: no more than 2 consecutive `//` comment lines; a third consecutive line requires a block comment.
* Added `npm run debug` and `npm run help` scripts for easy CLI invocation.
* Added unknown flag rejection with clear error message (e.g., `--deubg`).
* Enhanced startup logging to show debug tracing status.
* Added CLI tests for help, debug flag, and unknown flag rejection.
* Applied the house comments rule across the codebase: scanned all `src/`, `tests/`, `tools/`, and root JS files and converted every run of 3 or more consecutive `//` comment lines into a multi-line block comment; the scan now reports no remaining runs longer than 2 lines.
* Added CI guardrail: GitHub Actions workflow (`.github/workflows/ci.yml`) running `npm test` and `npm run lint` on push/PR to `main`, plus husky pre-commit hook (`lint-staged`) running `eslint --max-warnings 0` on staged JS files (ticket #10).
* Added a navigation pointer in `AGENTS.md` to `docs/adr/` (including `0004-jsonl-observability-decision-trace.md`) and CLI/debug entry points (`index.js`, `src/cli.js`, `tests/cli.test.js`), and consolidated the file-edit and comments/documentation rules into a single `## Editing & comments` section (#11).
* Redesigned the launcher as a thin wrapper (ticket #15): `OllaSieve.cmd` and new `ollasieve.sh` only locate `node.exe`/`node` and exec `node index.js` with all args; serve/stop/restart/status lifecycle logic moved into `src/cli.js`, with `index.js` dispatching the positional subcommand and writing/removing `ollasieve.pid`.
* Extended the CLI with subcommands (ticket #16): `src/cli.js` now dispatches the `serve`/`stop`/`restart`/`status` subcommands (in addition to `--debug`/`--help`), so `OllaSieve.cmd serve --debug` boots the proxy and writes `ollasieve.pid`, `stop`/`restart` manage the running instance, and `status` reports the PID plus the :11400/:11401/:9091 ports. End-to-end verified via the `.cmd` wrapper and guarded by new dispatch-surface tests in `tests/cli.test.js`.
* Fixed the Jev payload format in `src/class-server.js` (ticket #13): `buildJevPayload()` now emits the required `model` field plus `instructions`/`criteria` keys (instead of the truncated `prompt`/`options` version), so OllaClass `/v1/systemone` returns 200 against tev1.
* Verified the debug trace (ticket #18): with `--debug`, `log.debug('jev_payload', ...)` in `src/class-server.js` now prints the complete Jev payload including the full `model` field and `instructions`/`criteria` keys, so operators can confirm tev1 receives the correct structure.
* Enhanced status to report active ports with PIDs (ticket #17): `status` now probes all three ports (OllaSurf :11400, OllaClass :11401, Gateway :9091) but prints a line only for each port that is actually listening, with the listener PID taken from `netstat -ano` (Windows) or `ss -ltnp` (Linux); a missing line means the port is down, so a partial deployment is visible. Guarded by new fixture-driven parser tests in `tests/cli.test.js`.
* Added `docs/research/local-config-surfaces.md` documenting local provider configuration surfaces (ticket #23): field maps for Pull, identity rules per source, version-fragility notes, recommended read strategies, no secrets.
* Wired all 7 wayfinder issues (#31 map + #32-#37) onto the `OllaSieve Wayfinder` Projects board (#2) by label column (Backlog/Research/Grilling). Root cause of the earlier empty board: the add-card API takes the issue DB `id`, not the `#number`, so the prior attempt silently failed. Recorded the gotcha in `docs/wayfinder-cli-workflow.md`.
## Released
