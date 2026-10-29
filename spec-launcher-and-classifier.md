# OllaSieve Launcher & Classifier Fix

This spec documents the OllaSieve launcher redesign (cmd/bash wrapper) and the OllaClass classifier fix (Jev payload format) to resolve 400 errors when testing classifier via OpenChamber.

## Problem Statement

When running `npm start -- --debug` and testing the classifier via OpenChamber, OllaClass returns `POST /v1/systemone -> 400`. The root cause is the Jev-style payload sent to tev1 (`http://127.0.0.1:11433/v1/systemone`) missing the required `model` field and using incorrect `questions.intent_category` keys (`prompt`/`options` instead of `instructions`/`criteria`). Additionally, there is no launcher wrapper matching the OpenChamber `.cmd`/bash pattern, forcing users to rely solely on `npm start` and manual kill.

## Solution

Fix `src/class-server.js` `buildJevPayload()` to emit the correct tev1 payload (`model`, `instructions`, `criteria`) and redesign the launcher as a thin wrapper (like `openchamber.cmd`) with lifecycle commands handled inside `src/cli.js` rather than embedded in batch logic.

## User Stories

1. As an OllaSieve operator, I want `OllaSieve.cmd serve --debug` to start the proxy, so that I can avoid `npm start`.
2. As an OllaSieve operator, I want `OllaSieve.cmd stop` to kill the running instance, so that I don't use `taskkill` manually.
3. As an OllaSieve operator, I want `OllaSieve.cmd status` to show port/PID state for `:11400`, `:11401`, `:9091`, so that I can verify all plugins.
4. As an OllaSieve operator, I want a bash `ollasieve.sh` wrapper, so that Linux/macOS users have parity.
5. As an operator using OpenChamber, I want clicking the classifier to work, so that `OllaClass /v1/systemone` returns `200` instead of `400`.
6. As an operator, I want the debug trace (`--debug`) to show the full `jev_payload` (with `model`, `criteria`, `instructions`), so that I can verify tev1 receives the correct structure.
7. As an operator, I want `OllaSieve.cmd restart` to stop and start cleanly, so that I can apply config changes quickly.
8. As a tester, I want `tests/tev1-health.test.js` to confirm tev1 is up before full classification flow, so that I know the classifier backend is available.
9. As an operator, I want `index.js` to write/remove `ollasieve.pid` on boot/shutdown, so that `stop` finds the correct PID.
10. As an operator, I want `status` to check all three ports including the Gateway (to be developed) but only report active ones, so that partial deployment is visible.

## Implementation Decisions

- Launcher is thin: `OllaSieve.cmd` and `ollasieve.sh` only locate `node.exe`/`node` and call `index.js` with `"%*"` / `"$@"`; all lifecycle lives in `src/cli.js` (same architecture as OpenChamber's `cli.js` calling `commands.serve`/`commands.stop`).
- PID file at repo root (`ollasieve.pid`) written by `index.js` on startup, cleaned on graceful shutdown (`SIGINT`/`SIGTERM`). This is simpler than OpenChamber's data-dir instance-file model but sufficient for single-instance use.
- `buildJevPayload()` gains a `config` parameter and writes `CATEGORY_CRITERIA` mapping (`trivial`, `research`, `implement`, `hard_reasoning`) to the descriptions from `.scratch/OllaClass-starter.md`. The payload format is verified by direct `curl` against `http://127.0.0.1:11433/v1/systemone`.
- `src/cli.js` is extended with subcommand dispatch (currently only parses `--debug`/`--help`); the plan is to add `serve`/`stop`/`restart`/`status` commands once the launcher is confirmed.
- The classifier endpoint (`POST /v1/systemone`) forwards tev1's `status` directly; with the corrected payload it now receives `200` and normalizes the response.
- `jev_request.json` saved at repo root (and `/tmp` per updated temp-path rules) serves as a reference payload for testing.
- Gateway `:9091` is out of scope for this spec; `status` checks it but only reports per-port status.
- The `debug` flag is now useful because `log.debug('jev_payload', ...)` prints the full `model` + `instructions` payload instead of the truncated `prompt`/`options` version.

## Testing Decisions

- Test the classifier end-to-end via `node index.js --debug` + `curl -X POST http://127.0.0.1:11400/v1/chat/completions` (high seam — full request flow).
- Test tev1 directly with saved `jev_request.json` (`tests/tev1-health.test.js`) — verifies the external dependency is responsive before running full proxy test.
- Test launcher mechanics by running `OllaSieve.cmd serve --debug` and verifying PID file appears and `status` shows ports; then `stop` kills correctly.
- Prior art: existing `tests/cli.test.js` and `tests/servers.test.js` for CLI/app testing; `tests/tev1-health.test.js` follows same `node --test` pattern.
- Only test external behavior (status codes, payload presence, PID file existence), not implementation details.
- Classifier fix is already verified working (`POST /v1/systemone → 200`).

## Out of Scope

- Gateway (`:9091`) implementation; only `status` awareness.
- Full CLI subcommand implementation in `src/cli.js` (planned as follow-up after launcher design confirmed).
- Instance-file persistence in a dedicated data directory (OpenChamber-style); repo-root PID file is acceptable for single-process use.
- Changing the adapter (`adapter-real.js`) or SQLite ledger (`db.js`).

## Further Notes

- The `debug` flag is now actually useful because `log.debug('jev_payload', ...)` shows the complete `model` + `instructions` payload.
- `tev1:0.8b` runs on CPU-only Ollama instance (port 11433), ~1.8s/request, ~1.3GB RAM.
- `OllaClass` applies confidence gating (`confidence < 0.6` or `is_clear < 0.5`) → `low_confidence: true` in reply.
- `npm start -- --debug` continues working; `OllaSieve.cmd serve --debug` is the new preferred path.
- The `GLOSSARY.md` defines `OllaClass` as the classifier on port 11401 wrapping tev1 into OpenChamber `/v1/systemone`.