## Problem Statement

OllaSieve has `npm test` and `npm run lint` scripts in `package.json`, but nothing enforces them automatically. Agents and contributors can push code without running tests or linting. AGENTS.md has scattered file-edit guidance across multiple sections, and lacks a navigation pointer to `docs/adr/` and CLI/debug entry points (`src/cli.js`, `index.js`). These gaps mean standards are advisory rather than enforced, and navigation requires discovery rather than discovery-by-pointer.

## Solution

Add an automated guardrail (CI workflow + pre-commit hook) so every change runs `npm test` and `npm run lint` before it lands. Add a single navigation pointer in AGENTS.md directing readers to `docs/adr/` and the CLI/debug entry points. Consolidate the file-edit guidance sections in AGENTS.md into one clear section.

## User Stories

1. As a contributor, I want `npm test` and `npm run lint` to run automatically on every commit so that broken code never lands on `main`.

2. As a contributor, I want a pre-commit hook to catch lint failures before I even push, so I don't have to wait for CI to tell me something is wrong.

3. As a new agent/contributor exploring OllaSieve, I want AGENTS.md to point me at `docs/adr/` and the CLI/debug entry points (`src/cli.js`, `index.js`) so I can navigate the codebase without searching.

4. As a contributor reading AGENTS.md, I want file-edit rules (`write` vs `edit`, `sed` vs `sd`, verify-after-write) consolidated into one section rather than scattered across adjacent sections, so there is a single source of truth for how to edit files.

5. As a CI system, I want one workflow file that runs `npm test` and `npm run lint` on every push and pull request so that the gate is the same everywhere.

6. As a maintainer, I want husky/lint-staged configured in `package.json` so the pre-commit hook installs cleanly in CI without extra manual steps.

## Implementation Decisions

- Modules to build/modify:
  - `.github/workflows/ci.yml` — new CI workflow running `npm test` and `npm run lint` on push/PR.
  - `.husky/pre-commit` — new hook invoking `lint-staged` on staged JS files.
  - `package.json` — add `husky`/`lint-staged` devDependencies and a `lint-staged` config mapping `*.js` to `npm run lint` (eslint on staged files).
  - `AGENTS.md` — add navigation pointer line; consolidate file-edit rules into one section; keep house-style rule intact.
  - `.gitignore` — verified unchanged (no action needed).

- Interfaces modified:
  - CI workflow `on: [push, pull_request]` targeting `main`.
  - `lint-staged` config: `{"*.js": "eslint --max-warnings 0 *.js"}` scoped to staged files.

- Technical clarifications:
  - Guardrail enforces the house standards already documented in AGENTS.md (no em dashes, indent 2, single quotes, semi always, max-len 80 warn, max-lines-per-function warn 100).
  - Existing `npm test` script (`node --test "tests/*.test.js"`) runs 67/67 suites; `npm run lint` exits 0 with max-len warnings only.
  - husky version compatible with npm `npm prepare` lifecycle for Git hooks.

- No schema changes, no API changes, no new runtime dependencies for production.

## Testing Decisions

- A good test here is external behavior: CI passes when `npm test` and `npm run lint` both exit clean; fails when either fails.
- Modules tested: CI workflow itself (via push/PR execution), pre-commit hook (via `git commit` with a JS change).
- Prior art: `tests/cli.test.js` pattern for `parseArgs`; `tests/logger.test.js` for `createLogger`. Existing `npm test`/`npm run lint` scripts are reused as-is — no new test files needed.
- Verification steps: `npm test` → 67/67 pass; `npm run lint` → 0 errors; `git commit` with a staged JS file triggers lint-staged.

## Out of Scope

- Adding new source-code tests beyond existing `tests/`.
- Changing ESLint configuration or adding custom ESLint rules (house rules like `//` comment-line limit are not ESLint-enforceable per prior analysis).
- Modifying production source files (`src/`, `index.js`) — those are already complete.
- Any runtime behavior changes.

## Further Notes

- The husky `prepare` lifecycle script should be added to `package.json` so CI installs hooks.
- `.gitignore` contains a pre-existing em dash (`— regenerate locally`) but it was not changed in this session; no action required.
- `AGENTS.md` consolidation should keep all rules but merge "File-edit rules" adjacency so there is one place for how-to-edit guidance.