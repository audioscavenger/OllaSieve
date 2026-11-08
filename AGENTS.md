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
- `docs/agents/wayfinder-conventions.md` — sync rules, MCP tool recipes, mirror governance (master reference for agents)
- Gitea master: issue `#31` (`wayfinder:map`), child tickets `#32`–`#37`

### Ticket update rule

After implementing any ticket (checking all checkbox items, committing code, passing tests), the agent MUST post the close reason first via `issue_write({ method: "add_comment", issue_number, body: "Reason: completed" })`, then close with `issue_write({ method: "update", issue_number, state: "closed" })`. The agent must also update `CHANGELOG.md`. Any implementation work must be committed.

### Dev ports

OllaSieve runs OllaSurf on :11400 and OllaClass on :11401. To kill a specific instance, find its PID first (`netstat -ano | findstr :11400`) - never kill all node.exe (OpenChamber runs as node.exe).

## Navigation

- Architecture decisions live in `docs/adr/` (start with `docs/adr/0006-gateway-rebuild.md`; see also `0007-free-surface-cascading.md`).
- CLI/debug entry points: `index.js` (entry), `backend/cli.js` (CLI parsing), `tests/cli.test.js`.
- Coding standards: see `CODING_STANDARDS.md` (read during review, not implementation).
- Domain glossary: `GLOSSARY.md`.

## Editing & comments

See `CODING_STANDARDS.md` for file edit rules, comment requirements, and house style. Key points:
- Files under 100 lines: prefer `write` over piecemeal edits.
- No `sed`. Only `sd` (literal replace) permitted.
- JSDocs required on all public functions/classes.
- No em-dashes in prose.