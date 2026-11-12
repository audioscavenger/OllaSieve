# Coding Standards

## File edits
- Files under 100 lines: prefer `write` (full rewrite) over piecemeal edits.
- No `sed`. Only `sd` (literal replace) is permitted, and only if necessary. Otherwise use `write`.
- Thread-safe: when editing, verify the file after writing (read back or run tests) before proceeding.

## Comments & documentation
- Comments MUST BE ADDED while implementing, not retrofitted when the user notices they are missing.
- JSDocs (`/** ... */`) required on all public functions/classes; always include `@param` / `@returns` when meaning needs more than one line.
- No more than 2 consecutive `//` comment lines may carry meaning. When a third consecutive line is needed, replace them with a block comment `/* ... */` (or `/** ... */` for JSDoc).
- Module-level explanation must describe interaction with other modules (dependency graph / architecture, not just what the file does alone).

## House style
- No em-dashes anywhere in this repo's prose (docs, `README.md`, `CHANGELOG.md`, ADRs, changesets, code comments). Where a sentence reaches for one, rewrite it instead with a comma, colon, period, parentheses, or a conjunction.
- Machine-wide file, encoding, and line-ending rules live in the global `~/.config/opencode/AGENTS.md`, not here.

## Rule table (mistake classes and their enforcement)

| Rule | Mistake class | Enforced by |
|---|---|---|
| Close issues with a reason comment | Issues closed without reason | `issue_write({ method: "add_comment", issue_number, body: "Reason: completed\|not planned\|duplicate" })` then `issue_write({ method: "update", issue_number, state: "closed" })` |
| All file references must resolve | Stale refs to moved/deleted files | `grep` for referenced paths in docs/ before commit; no dangling references |
| One map per effort | Two overlapping wayfinder maps | Consolidated to map #31; map #20 closed as superseded |
| Research scoped per map | Research mixed across unrelated maps | `docs/research/map-<n>/` convention; top-level only for cross-map research |
| No close without reason | Agents call close without posting a comment | issue-tracker.md mandates the reason comment via `issue_write add_comment` before every close |
| Commit all implementation work | Work left uncommitted between sessions | AGENTS.md ticket update rule + `correct` skill |
| Update references when moving files | Files moved without updating docs/AGENTS.md | Rule table + pre-commit review |
| Subagent commit discipline | Subagents complete without committing | Every subagent must commit and push before reporting done. Parent verifies with `git status` that worktree is clean before merging. |

## Automated checks
- Pre-commit: husky + lint-staged runs oxlint + prettier on staged files.
- `npm test`: runs lint (including syntax check) + full test suite.
- `npm run check`: lint + prettier check.
- CI: `.github/workflows/ci.yml` runs tests + lint on push/PR to main and integration/* branches.
- `scripts/check-syntax.js`: runs `node --check` on all backend/*.js and index.js.