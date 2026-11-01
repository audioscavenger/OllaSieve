# Wayfinder Reference: Gitea Issues + Projects Kanban (gt CLI)

All wayfinder tickets use `gt`. There is no `tea`; `tea` is deprecated. This file mirrors the structure of `docs/agents/issue-tracker.md` but for the wayfinder lifecycle.

---

## Conventions

- **Map (master)**: `gt issue view <map_id> --json body,number,title,labels`. Label: `wayfinder:map`. Body holds Destination / Notes / Fog / Decisions / Cross-references.
- **Child tickets (master)**: `gt issue create --label wayfinder:<type> --title "..." --body-file -`. Types: `research`, `grilling`, `prototype`, `task`. Child body starts with `Part of #<map>` (Gitea has no native parent link; the edge lives in the body, not in `blocked_by`).
- **Blocking (canonical)**: `gt issue edit <child> --add-blocked-by <blocker>`. Read blocker set: `gt issue view <child> --json blocked_by`. Where native dependencies are unavailable, fall back to `Blocked by: #<n>` at the top of the child body.
- **Claim (first write)**: `gt issue edit <n> --add-assignee @me`.
- **Frontier query**: list open `wayfinder:*` tickets (`gt issue list --state open --label ...`), drop any with an open blocker or assignee; first in map order wins.

## Repo configuration (update per repository)

- **Project ID**: `2` (verify with `gt api /repos/audioscavenger/OllaSieve/projects`)
- **Column IDs**:
  - Backlog: `5`
  - Research: `9`
  - Grilling: `8`
  - Prototype: `6`
  - Task: `10`
  - Done: `7`
- **Owner/Repo**: `audioscavenger/OllaSieve`
- **Gitea URL**: `https://gitea.derewonko.com`
- **Map Issue ID**: `#31` (verify with `gt issue view 31 --json number,title`)

> ⚠️ These values are repo-specific. When moving to another repo, update all values in this section.

---

## Full lifecycle commands (one ticket, board to done)

### 1. Create (fog graduates into a ticket)

```bash
gt issue create \
  --label wayfinder:research \
  --title "Research: Provider-specific units normalization" \
  --body-file - <<'EOF'
Part of #31

## Question
How to normalize TPM vs RPM vs requests?
EOF
```

### 2. Wire to Projects board (kanban column by label)

```bash
# Confirm DB id (not #number) before wiring:
gt api /repos/audioscavenger/OllaSieve/issues/32 --jq '.id'

# Add to column (project_id=2, column ids from conventions):
gt api -X POST /repos/audioscavenger/OllaSieve/projects/2/columns/9/issues/32

# Move to another column (e.g., Grilling col 8, or Done col 7):
gt api /repos/audioscavenger/OllaSieve/projects/2/issues/32/move -d '{"sorting":1,"project_id":2,"project_board":{"id":2,"type":"project"}}'
```

Note: `POST /columns/{cid}/issues/{db_id}` uses the DB `id`; passing the `#number` returns `{"message":"issue does not exist [id: 32, ...]"}` silently. Always validate with `gt api /repos/{owner}/{repo}/projects/2/columns/{cid}/issues` (GET shows list) or read the project `num_issues` before/after.

### 3. Claim

```bash
gt issue edit 32 --add-assignee @me
```

### 4. Resolve (close requires a comment first; `gt` has `--comment` on close)

```bash
gt issue comment 32 --body "Reason: completed. Normalized triple: (unit, window, limit) per provider. See ADR-0007, section 4."
gt issue close 32 --comment "Reason: completed"
```

Then append to the map mirror and the flat file (`docs/wayfinder-map.md`).

### 5. Update Projects board (move to Done)

```bash
# Read real DB id first, then move to Done column (7):
gt api /repos/audioscavenger/OllaSieve/projects/2/issues/32/move -d '{"sorting":999,"project_id":2,"project_board":{"id":2,"type":"project"}}'
```

---

## Board column mapping (from conventions)

| Column (col ID) | Label / content |
|---|---|
| Backlog (5) | Unclaimed new tickets |
| Research (9) | `wayfinder:research` |
| Grilling (8) | `wayfinder:grilling` |
| Prototype (6) | `wayfinder:prototype` |
| Task (10) | `wayfinder:task` |
| Done (7) | Closed / resolved |

---

## Sync rules (master → mirrors)

1. **Edit Gitea issue first** (`gt issue edit`, `gt issue comment`, `gt issue close`).
2. **Then update `docs/wayfinder-map.md`** (mirror of the `wayfinder:map` body: Destination / Decisions so far / Fog / Out of scope).
3. **Then move board card** (optional — board links by DB id, but sorting reflects progress).

Fog on #31 = 0 (all 6 graduated to #32–#37; no remaining fog items in `Not yet specified`). Fog on #20 = 6 (Gateway page items; those belong to the separate #20 map, not to the ADR-0007 cascading map).

---

## Anti-patterns (do not)

- Do not edit `docs/wayfinder-map.md` before the Gitea issue; the file is the convenience copy, not master.
- Do not put free-form text into Project column cards (only links by ID).
- Do not use `gt issue edit --add-label` to swap an existing `wayfinder:<type>` label (close and recreate instead).
- Do not pass `#number` to `/columns/{cid}/issues/{id}` — always use the DB `id` from `gt issue view --json id`.

---

*Source of truth: Gitea Issue #31 (`wayfinder:map`) and its 6 children #32–#37. Board is mirror (project ID 2). `tea` is deprecated; use `gt` exclusively.*
