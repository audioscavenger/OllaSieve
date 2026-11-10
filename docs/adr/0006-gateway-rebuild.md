# Rebuild the backend against the Gateway plan

## Status

Accepted, implemented in 0.3.0 (2026-11-08). Supersedes and replaces ADR-0001 through ADR-0005, which documented decisions from a first scaffolding phase that was rewritten.

## Context

OllaSieve was scaffolded v0.1.0 -> v0.2.0 around an OllaSurf model of `tiers` and `caps`, a plugin registry, and a stub dashboard on :11400. A review of that code against the intended product (see `docs/project/gateway-page.md`) found that most of it does not work and does not match the target design:

- The plugin system is fake: two plugin stubs that only set `app.locals`, with all real routes wired directly in the servers.
- The cap ledger writes usage and `UPDATE`s cap rows against a `providers` table that nothing ever populates, and computes caps with no per-window reset logic.
- The router maps a hardcoded virtual-model string to a `tier` and iterates providers in array order, ignoring the resolved API key and the pools, ranks and per-model caps the Gateway plan requires.
- The dashboard is a hardcoded HTML stub with JSON endpoints that echo config rather than read the ledger.

Rather than patch this scaffolding into submission, the backend is rewritten from scratch against `docs/project/gateway-page.md`. The only code that survives in place is the OllaClass lineage (the Jev clone and its transport), which is the one production-shaped part of the existing tree and has been verified working.

## Decision

- The backend is rebuilt around the Gateway plan: a single process serving OllaSurf (:11400, model-provider proxy), OllaClass (:11401, classifier) and the Gateway (:9091, manager), with four ranked task pools and per-model, per-dimension caps.
- The keep set from the old tree is: `class-server.js`, `logger.js`, `request-log.js`, and the adapter trio (`adapter-base`, `adapter-real`, `adapter-mock`, `adapter`). `config.js`, `db.js` and `cli.js` keep their role but are rewritten.
- The drop set is: `plugin-registry.js`, both `plugins/*/index.js`, `dashboard.js`, `cap-ledger*.js` (three), `surf-server.js` and `proxy-router.js`. Their tests drop with them.
- The module system stays CommonJS on the server; the frontend is a React + Vite build served as static files, so the browser's ES modules are a separate concern and do not require a server ESM migration.
- The SQLite driver stays `better-sqlite3` (the one solid decision from the old ADRs), with one database per entity and no foreign keys.

## Consequences

- Four ADRs that described the discarded scaffolding (sequential exhaustion, tev1 CPU pinning, jsonl decision trace, commonjs) are removed; their ideas may be reintroduced later, each as its own fresh decision when the rebuilt code reaches the point that needs it.
- `better-sqlite3` remains the driver; its rationale is restated here because the ADR that originally recorded it was removed, not because the decision changed.
- The tev1-on-CPU choice remains operationally true (OllaClass still talks to a CPU-only Ollama instance on :11433) and is restated in the classifier docs, not as a standalone ADR.

## D handles originating here

The following plan-level decision handles originate in this ADR (see `docs/project/gateway-page.md`, Settled decisions D01-D19):

- **D10** Single process, no children; Start/Stop act on in-process servers.
- **D11** Frontend: React + Vite + Tailwind + shadcn/ui, built to `frontend/dist/`.
- **D12** One SQLite DB per entity (`settings`, `accounts`, `usage`, `catalog`), no foreign keys; schema-versioned openers.
- **D13** Server stays CommonJS; ESM revoked and deferred.

D14 (adapter failure shape), D15 (directory split first), D16 (credentials), D17 (Pull), D18 (usage bars), D19 (probes) follow from this ADR's keep/drop and rebuild decisions but are plan-level conventions, not ADR decisions.

## Superseded references

The following ADRs are deleted and replaced by this one:

- 0001 Sequential exhaustion over load balancing
- 0002 tev1 on CPU-only Ollama
- 0003 better-sqlite3 over node:sqlite
- 0004 JSONL narrative log for decision traces
- 0005 CommonJS over ESM for this phase

## Implementation status

Implemented in 0.3.0 (2026-11-08): spec #43 (free-surface cascading), tickets #44-#57, all closed with Reason: completed. Decisions D01-D25 (see `docs/project/gateway-page.md`) were settled by the Reboot wayfinder effort (map #31, now archived); the map mirror and its governance files have been removed from `docs/`.

Known phase-2 gap: the frontend (step 7) was delivered as a skeleton and is not yet wired to the `/api` surface, and the usage-bars endpoint (step 8) does not exist yet. Tracked in the plan's Phase 2 section.

- **Plan**: `docs/project/gateway-page.md` (single source for D-handles D01-D25)
- **Implementation tickets**: Gitea #44-#57 (all closed)
