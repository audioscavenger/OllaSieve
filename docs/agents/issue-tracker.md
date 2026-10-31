# Issue tracker: Gitea

Issues and specs for this repo are hosted on Gitea and managed with the `tea` CLI.

## Tracker

- **Primary tracker**: Gitea (https://gitea.derewonko.com/audioscavenger/OllaSieve)
- **CLI tool**: tea (reads the logged-in Gitea instance from its config and resolves the repo from the remote)

## Conventions

- **Create an issue:** `tea issues create --title "..." --description "..."`. Use `--description-file <absolute-path-to-file>` for multi-line bodies (heredoc via `/dev/stdin` does not work on Windows Git Bash). Create a label first if it is missing: `tea labels create --name "..." --color "..." --description "..."`. A label must exist in the repo before it can be applied to an issue (`tea issues edit --add-labels` silently ignores unknown labels).
- **Read an issue:** `tea issues <number> --comments`. Machine-readable: `tea issues <number> --fields "index,title,state,author,labels,body" --output json`.
- **List issues:** `tea issues list --state open --labels "..."` with `--fields` and `--output json` filters, plus `--author`, `--assignee`, `--keyword` as needed.
- **Comment on an issue:** `tea comments <number> "..."` (or `tea comments add <number> --description "..."`).
- **Apply / remove labels:** `tea issues edit <number> --add-labels "..."` / `--remove-labels "..."`. Comma-separated lists or repeat the flag.
- **Close an issue (with resolution reason):**

  ```bash
  # Step 1: Post the resolution reason FIRST
  tea comments <number> "Reason: completed"
  # Step 2: Close the issue
  tea issues close <number>
  ```

  **⚠️ `tea issues close` does NOT accept a `--comment` flag.** If you skip step 1, the issue closes with no reason recorded. This is the known deviation: agents copy the `gh` pattern (`gh issue close --comment "..."`) and run only `tea issues close`, producing a "closed" issue instead of a "resolved" one. Always run both steps.

  Use `Reason: completed` for done work, `Reason: not planned` for rejections (see `triage-labels.md`).

Infer the repo from `git remote -v`.

### When to publish or fetch

- When asked to publish a spec or ticket, create a Gitea issue: `tea issues create --title "..." --description "..."`.
- When asked to fetch a relevant ticket, read it as in **Read an issue** above.

## Ticket Lifecycle

1. **New** - Issue created
2. **In Progress** - Work started
3. **Review** - Code/implementation reviewed
4. **Done** - Task completed (resolved: reason posted + issue closed + context pointer appended to wayfinder map)

## Ticket Types

Wayfinder (see "Wayfinding operations" below):
- **Research** - AFK investigation (reading docs, APIs, local resources)
- **Prototype** - HITL mockup to react to
- **Grilling** - HITL conversation to settle a decision
- **Task** - Manual work that unblocks a decision

Standard:
- **Feature** - New functionality
- **Bug** - Bug or defect
- **Enhancement** - Improvement to existing functionality
- **Documentation** - Documentation updates
- **Release** - Version release preparation

## Labels

Triage (see `triage-labels.md`):
- `needs-triage` - Maintainer needs to evaluate this issue
- `needs-info` - Waiting on reporter for more information
- `ready-for-agent` - Fully specified, ready for an AFK agent
- `ready-for-human` - Requires human implementation
- `wontfix` - Will not be actioned

Wayfinder (see "Wayfinding operations" below):
- `wayfinder:map` - The map issue
- `wayfinder:research` - Research ticket (AFK)
- `wayfinder:prototype` - Prototype ticket (HITL)
- `wayfinder:grilling` - Grilling ticket (HITL)
- `wayfinder:task` - Task ticket

Standard:
- `feature` - New features
- `bug` - Bugs and defects
- `enhancement` - Improvements
- `docs` - Documentation changes
- `release` - Release-related work
- `backlog` - Future work

## Priority

- **High** - Critical, blocks user workflow
- **Medium** - Important but not blocking
- **Low** - Nice-to-have, future work

Triage labels double as priority signals: `needs-triage` and `needs-info` block progress; `ready-for-agent` and `ready-for-human` are actionable.

## Search

Use Gitea search with keywords like `OllaSieve`, `OllaSurf`, `OllaClass`, `gateway`, `provider`, `cap`.

## Wayfinding operations

Used when working a chain of tickets that hangs off a map.

- **Map:** a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `tea issues create --label wayfinder:map`.
- **Child ticket:** an issue linked to the map with `Part of #<map>` at the top of its body and labels `wayfinder:<type>` (`research` / `prototype` / `grilling` / `task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking:** `tea` does not expose Gitea's issue dependencies, so use a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier:** list the map's open children (`tea issues list --state open`, scoped by the `Part of #<map>` lines or the `wayfinder:*` labels), drop any with an open blocker (an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim:** `tea issues edit <number> --add-assignees <username>`, the session's first write. `tea` does not accept `@me`; use the actual Gitea username.
- **Resolve:** Post `tea comments <number> "Reason: completed"` (or `"Reason: not planned"`), then close with `tea issues close <number>`, then append a context pointer (gist + link) to the map's Decisions-so-far. This is the same as Close — "resolve" is the conceptual term for completing a wayfinder ticket; the actual Gitea command is `tea issues close`.

## Rule table

| Rule | What enforces it |
|---|---|
| Always post `tea comments <n> "Reason: ..."` before `tea issues close <n>` | Documented in **Conventions → Close** (the only documented way to close an issue) |
| Never run `tea issues close` alone (no `--comment` exists on `tea`) | The warning block in **Conventions → Close** explicitly states this |
| Use `--labels` (plural) not `--label` (singular) on `tea issues create` | Documented in **Conventions → Create** |
| Use actual Gitea username, never `@me` | Documented in **Wayfinding operations → Claim** |
| Create labels before applying them to issues | Documented in **Conventions → Create** |
| Add `Part of #<map>` to child ticket bodies | Documented in **Wayfinding operations → Child ticket** |
| Add `Blocked by: #<n>` to child ticket bodies that depend on others | Documented in **Wayfinding operations → Blocking** |
| Use forward slashes (`/`) in all paths (`E:/Gitea/OllaSieve/docs/...`), never backslashes (`\`) | Documented in this table and `~/.config/opencode/AGENTS.md` ("Shell execution rules") — backslashes are escape sequences and get stripped by MSYS2 path conversion |