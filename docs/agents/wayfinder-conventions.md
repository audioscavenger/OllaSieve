# Wayfinder Conventions: Gitea Issues + Projects + Flat Files

**Purpose**: This file documents the single source of truth, mirrors, and sync conventions for wayfinder tickets so that every agent (and human) knows where to edit and how to keep everything consistent.

**Primary interface**: Gitea MCP server (`gitea_*` tools). The `gt` CLI is used only where MCP lacks coverage (raw API for board setup, CI scripting, offline use). See the gt gaps section at the end.

---

## 1. Source of truth hierarchy

| Layer | What it stores | Master/Mirror | How to edit |
|---|---|---|---|
| **Gitea Issue `wayfinder:map`** | Destination, notes, fog of war, decision index, cross-references to child issues | **Master** | Edit via `issue_write({ method: "update", issue_number, body })` or MCP tools |
| **Child Gitea Issues** (`wayfinder:research`, `wayfinder:grilling`, `wayfinder:prototype`, `wayfinder:task`) | Individual questions, resolutions, blocking refs, answers | **Master** | Create with `issue_write({ method: "create", title, body, labels: ["wayfinder:research"] })`. Close with `issue_write({ method: "add_comment", ... body: "Reason: completed" })` then `issue_write({ method: "update", issue_number, state: "closed" })` |
| **Gitea Projects board** | Visual Kanban: columns show child issues linked by ID. Does **not** contain text. | **Mirror** (cannot drift — links by issue ID, not text) | Add/remove issues via `project_write({ method: "add_issue", ... })` or `project_write({ method: "move_issue", ... })` |
| **`docs/wayfinder-conventions.md`** (this file) | Governance, sync patterns, command recipes | **Master** (reference only) | Edit locally; treat as reference, not auto-synced |
| **`docs/wayfinder-map.md`** | Human-readable mirror of the `wayfinder:map` issue body (destination, notes, fog, decisions-so-far). | **Mirror** — update after each map change | Copy from Gitea issue body after closing tickets |
| **`docs/adr/`** | Architectural decision records (ADR-0001 through ADR-00xx) | **Master** for specs; separate from wayfinder | Edit ADR files directly; reference from wayfinder map if needed |
| **`WAYFINDER_MAP.md`** (root, historical) | Original flat-file map format; superseded by `docs/wayfinder-map.md`. | **Historical only** — do not edit | Do not edit; preserved for reference |

**Rule of thumb**: If it's a *decision* or *question* that belongs in the wayfinder tree, it lives in a Gitea issue with the `wayfinder:<type>` label. Everything else (ADRs, implementation specs, code) lives elsewhere.

## Repo configuration (update per repository)

- **Project ID**: `2` (verify with `project_read({ method: "list" })`)
- **Column IDs**:
  - Backlog: `5`
  - Research: `9`
  - Grilling: `8`
  - Prototype: `6`
  - Task: `10`
  - Done: `7`
- **Owner/Repo**: `audioscavenger/OllaSieve`
- **Gitea URL**: `https://gitea.derewonko.com`
- **Map Issue ID**: `#31` (verify with `issue_read({ method: "get", issue_number: 31 })`)

> These values are repo-specific. When moving to another repo, update all values in this section.

---

## 2. Ticket lifecycle (master → mirrors)

### Creating a new wayfinder ticket

1. Create the issue with the right label:
   `issue_write({ method: "create", title: "Research: ...", body: "...", labels: ["wayfinder:research"] })`
2. (Optional) Add it to the Projects board — put it in the appropriate column:
   `project_write({ method: "add_issue", project_id: 2, column_id: 9, issue_id: <db_id> })`

### Closing a wayfinder ticket (the sync moment)

1. Add a resolution comment (required before close):
   `issue_write({ method: "add_comment", issue_number, body: "Reason: completed. <answer gist>" })`
2. Close the issue:
   `issue_write({ method: "update", issue_number, state: "closed" })`
3. Update the map mirror (`docs/wayfinder-map.md`):
   - Remove the closed ticket from "Not yet specified" / "Decisions so far" as appropriate
   - Append a context pointer: `- [<issue title>](<issue_url>): <one-line gist of answer>`
4. (Optional) Move the card on the Projects board to "Done":
   `project_write({ method: "move_issue", project_id: 2, issue_id: <db_id>, column_id: 7 })`

### Fog graduation (research ticket resolves)

When a `wayfinder:research` ticket resolves, its answer graduates from "fog" into either:
- A new `wayfinder:<type>` ticket (if the answer raises new questions), or
- A decision appended to the map's `Decisions so far`, or
- Ruled out of scope and moved to `Out of scope` section

**After resolution, update mirrors:**
1. Edit the `wayfinder:map` issue body: move the ticket from "Not yet specified" / "Out of scope" into "Decisions so far" (or delete if out of scope).
   `issue_write({ method: "update", issue_number: <map_id>, body: "<updated body>" })`
2. Update `docs/wayfinder-map.md` accordingly.
3. Move the child issue on the Projects board to the "Done" column (or keep it if you track historically).

---

## 3. Flat-file mirror: `docs/wayfinder-map.md`

This file is a **human-readable mirror** of the Gitea `wayfinder:map` issue. It is **not** the source of truth — the Gitea issue is.

### Current structure

```
# Wayfinder Map: <ADR title or project name>

## Destination
<ADR reference or one-line goal description>

## Notes
Skills to consult: wayfinder, grilling, domain-modeling
Tracker: Gitea Issues (master), Gitea Projects (visual mirror)

## Decisions so far
- [<closed ticket title>](<issue_url>): <one-line gist of the answer>

## Not yet specified
**Fog items (not yet ticket-sized):**
1. <fog item 1>
2. <fog item 2>

## Out of scope
- <conscious ruling-out of work>
```

**Update pattern**: After closing any wayfinder ticket, open `docs/wayfinder-map.md` and:
1. If the ticket was resolved → append to `Decisions so far` (or remove from fog if it was a fog item).
2. If the ticket was ruled out of scope → move its gist to `Out of scope` section.
3. If the fog item graduated into a new ticket → either leave the fog item as a gist with a link to the new ticket, or remove it if the new ticket already exists.

---

## 4. Keeping `docs/wayfinder-map.md` in sync (manual convention)

Since there's no auto-sync script, follow this convention:
1. **Edit the Gitea issue first** — destination, notes, fog, decisions. This is the master.
2. **After any change to the Gitea issue**, open `docs/wayfinder-map.md` and apply the same changes. Treat the file as "last known good copy" — if it diverges, the Gitea issue wins.
3. **Before starting work in a new session**, read both:
   - The Gitea `wayfinder:map` issue (via `issue_read({ method: "get", issue_number })`)
   - `docs/wayfinder-map.md`
   If they differ, overwrite the flat file from the issue (or note the divergence in your session notes).

**Why this works**: The flat file is small enough (typically < 20 lines of meaningful content) that manual sync takes < 2 minutes. The Gitea issue is the authoritative source; the file is a convenience copy for humans who don't want to hop into the tracker every time.

---

## 5. Gitea Projects board: column layout recommendation

| Column name | What it contains | How it maps to wayfinder types |
|---|---|---|
| **Backlog** | New tickets not yet claimed | Before first claim |
| **Research** | Open `wayfinder:research` tickets | `wayfinder:research` label |
| **Grilling** | Open `wayfinder:grilling` tickets (HITL conversations) | `wayfinder:grilling` label |
| **Prototype** | Open `wayfinder:prototype` tickets | `wayfinder:prototype` label |
| **Task** | Open `wayfinder:task` tickets (manual work) | `wayfinder:task` label |
| **Done** | Closed/resolved tickets | All closed wayfinder issues |

**How to set up initially** (use `gt api` for raw board setup — MCP `project_write` covers most operations but initial column creation and getting DB IDs is easier with raw API):

```bash
# 1. Create the Projects board (if not exists):
gt api /repos/audioscavenger/OllaSieve/projects -d '{"title":"OllaSieve Wayfinder"}'

# 2. Create columns (order matters for sorting):
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns -d '{"title":"Backlog","color":"#6b4fe4"}'
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns -d '{"title":"Research","color":"#d0e767"}'
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns -d '{"title":"Grilling","color":"#fd6c6c"}'
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns -d '{"title":"Prototype","color":"#fd6ce8"}'
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns -d '{"title":"Task","color":"#6d9fff"}'
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns -d '{"title":"Done","color":"#5d6d7e"}'

# 3. After creating child tickets, add each to the appropriate column:
#    (replace project_id and issue_id with real values)
#    NOTE: project_id is 2, not 1. Column IDs are assigned by Gitea (verify with GET /projects/2/columns).
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns/{research_cid}/issues/{db_id}  # Research column
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns/{grilling_cid}/issues/{db_id}  # Grilling column
# etc.
```

**Column IDs (Gitea-assigned, verify before use)**:

| Column | ID | Color |
|---|---|---|
| Backlog | 5 | `#6b4fe4` |
| Research | 9 | `#d0e767` |
| Grilling | 8 | `#fd6c6c` |
| Prototype | 6 | `#fd6ce8` |
| Task | 10 | `#6d9fff` |
| Done | 7 | `#5d6d7e` |

**Maintenance**: When a ticket closes, move it to "Done" (see section 2). The board then becomes a **visual progress indicator** — you can see at a glance how many wayfinder tickets are in each state without reading bodies.

---

## 6. Cross-repo note

If you have multiple OllaSieve-like repos that share the same wayfinder map structure, the convention extends naturally:
- The `wayfinder:map` issue lives in **each repo's** Gitea instance.
- Child tickets (`wayfinder:research`, etc.) are repo-specific.
- The Projects board is per-repo.
- `docs/wayfinder-map.md` and `docs/wayfinder-conventions.md` live in **each repo**.
- If you want a single map spanning repos, keep a separate "master" repo with its own `wayfinder:map` and link child issues via `Part of #<map>` body lines.

**Current setup (OllaSieve)**: All wayfinder artifacts are in this repo. Other repos (e.g., OllaSurf, OllaClass) would follow the same conventions independently.

---

## 7. Quick-reference cheat sheet

| Action | MCP tool / command |
|---|---|
| Create wayfinder:map issue | `issue_write({ method: "create", title: "Wayfinder Map: <name>", body, labels: ["wayfinder:map"] })` |
| Create research ticket | `issue_write({ method: "create", title: "Research: <question>", body, labels: ["wayfinder:research"] })` |
| Close a ticket (with reason comment) | `issue_write({ method: "add_comment", issue_number, body: "Reason: completed" })` then `issue_write({ method: "update", issue_number, state: "closed" })` |
| Add issue to Projects column | `project_write({ method: "add_issue", project_id, column_id, issue_id: <db_id> })` |
| Move issue to another column | `project_write({ method: "move_issue", project_id, issue_id: <db_id>, column_id })` |
| List open wayfinder tickets | `list_issues({ state: "open", labels: ["wayfinder:research"] })` |
| Read an issue body | `issue_read({ method: "get", issue_number })` → `.body` |
| List labels | `label_read({ method: "list_repo_labels", owner, repo })` |
| Create a label | `label_write({ method: "create_repo_label", name: "wayfinder:map", color: "6b4fe4", description: "..." })` |
| Get DB id for wiring | `gt api /repos/{owner}/{repo}/issues/{number}` → read `.id` field (MCP has no direct "get DB id" tool) |

---

## 8. What NOT to do

| Anti-pattern | Why it fails |
|---|---|
| Editing `docs/wayfinder-map.md` **without** updating the Gitea issue | The file becomes stale; next session starts from wrong destination |
| Editing the Gitea issue **without** updating `docs/wayfinder-map.md` | The flat file drifts; humans reading the file get wrong info |
| Putting free-form text into Gitea Projects columns | Projects links by ID only; text in column titles is fine, but item bodies aren't searchable/queryable |
| Using `issue_write add_labels` to add `wayfinder:<type>` to an issue that already has a different `wayfinder:<type>` label | The label switch changes the ticket type; better to close and recreate with the right label |
| Treating the Projects board as the map | The board is a **mirror**; the map issue body is the source. The board can show stale data if you only update it manually without closing/opening tickets. |
| Passing `#number` instead of DB `id` to the Projects add-card endpoint | The endpoint takes the issue's database primary key, not the human `#number`. Passing `#number` (e.g. `.../issues/32`) returns `{"message":"issue does not exist [id: 32, ...]"}` silently; each call fails on its own, the loop "completes" without error, and the board is left at `num_issues: 0`. Read the real DB id from `gt api /repos/{owner}/{repo}/issues/{number}` (`.id` field) before wiring. |

---

## 9. Related workflow docs

- `docs/project/classifier-quality-and-criteria-deviation.md` — OllaClass deviation spec (moved from `docs/` root)
- `docs/project/opencode-integration.md` — OllaSieve startup/integration notes (moved from `docs/` root)

---

## gt CLI gaps (when MCP is unavailable)

The `gt` CLI is needed only in these cases where MCP has no equivalent:

| Gap | Why MCP can't cover it | gt command |
|---|---|---|
| **Raw API for board setup** | MCP `project_write` covers most operations, but initial column creation and getting DB IDs is easier with raw API | `gt api /repos/{owner}/{repo}/projects/...` |
| **Bulk operations** | MCP is one tool call at a time; `gt` can be scripted in bash loops | `for n in ...; do gt issue ...; done` |
| **Getting DB id** | MCP has no "get raw issue by number with DB id" tool | `gt api /repos/{owner}/{repo}/issues/{number}` → `.id` |

*File generated: 2026-11-04*  
*Keep this file under version control (git). Treat it as the governance reference for all wayfinder sessions.*