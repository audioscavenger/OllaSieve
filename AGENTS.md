# AGENTS.md

## Agent skills

### Issue tracker

Issues and specs for this repo are hosted on Gitea and managed with the Gitea MCP server. See `docs/agents/issue-tracker.md` for the full conventions.

### Triage labels

This repo uses five canonical triage roles. This file maps those roles to the actual label strings used in this repo's Gitea issue tracker. See `docs/agents/triage-labels.md` for the label vocabulary and close reasons.

### Domain docs

Single-context layout: one `GLOSSARY.md` and one `docs/adr/` at the repo root. See `docs/agents/domain.md` for consumer rules.

### Wayfinder

Wayfinder is the planning framework for large, foggy efforts. The wayfinder skill itself lives in `~/.config/opencode/skills/engineering/wayfinder/`.

Wayfinding operations (map, child tickets, blocking, frontier, claim, resolve) are documented in `docs/agents/issue-tracker.md` under "Wayfinding operations". Sync rules, mirror governance, CLI commands, and board wiring are in `docs/agents/wayfinder-conventions.md`.

Current map artifacts (OllaSieve):
- `docs/wayfinder-map.md` — active wayfinder map mirror (destination, decisions so far, fog, out of scope)
- `docs/agents/wayfinder-conventions.md` — sync rules, gt commands, Projects board column mapping, rule table
- Gitea master: issue `#31` (`wayfinder:map`), child tickets `#32`–`#37`

### Ticket update rule

After implementing any ticket (checking all checkbox items, committing code, passing tests), the agent MUST post the close reason first via `tea comments <number>`: `Reason: completed` when the work is done, or `Reason: not planned` for rejections. Then close the ticket with `tea issues close <number>`. The agent must also update `CHANGELOG.md`. Any implementation work must be committed. A sub-agent reviewing the work must check the ticket was closed with the right reason; if not, treat the ticket as incomplete even if the code is present. "Implemented" is defined by the implement and implement-specs skills.

### Dev ports

OllaSieve runs OllaSurf on :11400 and OllaClass on :11401. To kill a specific instance, find its PID first (`netstat -ano | findstr :11400`) - never kill all node.exe (OpenChamber runs as node.exe).

## Navigation

- Architecture decisions live in `docs/adr/` (start with `docs/adr/0006-gateway-rebuild.md`; see also `0007-free-surface-cascading.md`).
- CLI/debug entry points: `index.js` (entry), `backend/cli.js` (CLI parsing), `tests/cli.test.js`.

## Editing & comments

### File edits

- Files under 100 lines: prefer `write` (full rewrite) over piecemeal edits.
- No `sed`. Only `sd` (literal replace) is permitted, and only if necessary. Otherwise use `write`.
- Thread-safe: when editing, verify the file after writing (read back or run tests) before proceeding.

### Comments & documentation

- Comments MUST BE ADDED while implementing, not retrofitted when the user notices they are missing.
- JSDocs (`/** ... */`) required on all public functions/classes; always include `@param` / `@returns` when meaning needs more than one line.
- No more than 2 consecutive `//` comment lines may carry meaning. When a third consecutive line is needed, replace them with a block comment `/* ... */` (or `/** ... */` for JSDoc).
- Module-level explanation must describe interaction with other modules (dependency graph / architecture, not just what the file does alone).

## House style

- No em-dashes anywhere in this repo's prose (docs, `README.md`, `CHANGELOG.md`, ADRs, changesets, code comments). Where a sentence reaches for one, rewrite it instead with a comma, colon, period, parentheses, or a conjunction, whichever the sentence actually wants; never do a blind character substitution.
- Machine-wide file, encoding, and line-ending rules live in the global `~/.config/opencode/AGENTS.md`, not here.

## Rule table (mistake classes and their enforcement)

When a mistake repeats, fix it at the highest level that works, then add the rule here. A rule without an enforcer is a repeat waiting to happen.

| Rule | Mistake class | Enforced by |
|---|---|---|
| Close issues with a reason comment | Issues closed without reason (3rd occurrence) | `issue_write({ method: "add_comment", issue_number, body: "Reason: completed\|not planned\|duplicate" })` then `issue_write({ method: "update", issue_number, state: "closed" })` (Gitea has no formal close-reason field; the comment IS the reason. Three reasons: completed, not planned, duplicate. issue-tracker.md mandates the reason comment on every close.) |
| All file references must resolve | Stale refs to moved/deleted files (wayfinder-conventions.md, commit-work.md) | `grep` for referenced paths in docs/ before commit; no dangling references |
| One map per effort | Two overlapping wayfinder maps (#20 and #31) | Consolidated to map #31; map #20 closed as superseded |
| Research scoped per map | Research mixed across unrelated maps | `docs/research/map-<n>/` convention; top-level only for cross-map research |
| No close without reason | Agents call `tea issues close` without posting a comment | issue-tracker.md mandates the reason comment via `issue_write add_comment` before every close |
| Commit all implementation work | Work left uncommitted between sessions | AGENTS.md ticket update rule + `correct` skill |
| Update references when moving files | Files moved without updating docs/AGENTS.md | Rule table + pre-commit review |

Drop a rule once its mistake can't happen.
