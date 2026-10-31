# Gitea Projects evaluation: wayfinder map tracker fit

**Purpose**: Determine whether Gitea Projects (Kanban boards at https://gitea.derewonko.com/audioscavenger/OllaSieve/projects) can serve as the canonical "wayfinder map" artifact — a single source of truth for decisions, frontier, fog of war — replacing the flat-file approach (docs/adr/, WAYFINDER_MAP.md).

**Sources consulted**
1. Running Gitea instance Projects tab: https://gitea.derewonko.com/audioscavenger/OllaSieve/projects (instance reports "No projects yet")
2. Gitea OpenAPI spec (live, v28.2.0): https://gitea.derewonko.com/openapi3.v1.json (project + column schemas, REST endpoints)
3. Gitea source code (models/project): project.go, column.go, issue.go at go-gitea/gitea main branch
4. tea CLI help output (v0.16.0): no `projects` command; only `tea api <endpoint>` can touch projects
5. Local repo docs: docs/agents/issue-tracker.md (states tea does not expose issue dependencies)
6. Local repo: docs/agents/wayfinder-reference.md, WAYFINDER_MAP.md (current flat-file map format)

---

## Answers to specific questions

### Does Gitea Projects support hierarchical structures (epics → issues → sub-issues)?

**No.** Gitea Issues have no sub-issue / parent-child fields in the API schema. The Issue schema exposes: title, body, assignees, labels, milestone, projects (array of linked project IDs), state, labels, time_estimate, due_date, pull_request — no `sub_issues`, `parent`, `blocking`, or `blocked_by` fields.

Gitea Projects themselves are flat containers: a Project holds columns; columns hold linked issues/pulls via a join table `project_issue` (issue_id, project_id, project_board_id/column, sorting). There is no nesting of issues inside issues.

- Source: OpenAPI `components.schemas.Issue` (no sub/dependency fields); `components.schemas.Project`, `ProjectColumn`, `ProjectIssue` model in Gitea source.
- Source: docs/agents/issue-tracker.md line 90: "tea does not expose Gitea's issue dependencies, so use a `Blocked by: #<n>, #<n>` line at the top of the child body." — confirms dependency tracking is manually duplicated in issue body text, not native.

### Can you create custom fields/types on project items?

**No.** Project items are issues/pulls only ("standalone note cards are not supported" per the OpenAPI Project schema description). A project item card has only its column position (sorting) plus whatever issue fields exist (labels, assignees, milestone). No custom fields, no custom types on items.

- Source: OpenAPI `components.schemas.Project` description: "Projects track issues and pull requests, standalone note cards are not supported."
- Source: OpenAPI `CreateProjectColumnOption`/`EditProjectColumnOption` — columns only support title + color hex (#RRGGBB) + sorting (-128..127) + default flag. No item-level custom fields.

### Does it support native blocking/dependency relationships between issues?

**No.** The Issue schema has no blocking/dependency fields. Dependencies must be recorded manually in issue body text (e.g., `Blocked by: #12`) and resolved manually.

- Source: OpenAPI `components.schemas.Issue` properties (28 fields, none for dependencies).
- Source: docs/agents/issue-tracker.md line 90–91 (blocking convention via body text).

### Can project items be linked across repositories?

**No.** The `project_issue` join table ties an issue to one project via `project_id` (INDEX). Projects are bound to either a repository (RepoID) or an individual owner (OwnerID) — type is `individual`/`repository`/`organization`. An issue lives in one repo; a project lives in one repo or owner. There is no cross-repo card linking.

- Source: Gitea source `models/project/project.go` (`Project.RepoID`, `Project.OwnerID`, `CanBeAccessedByOwnerRepo`).
- Source: OpenAPI `components.schemas.Project` properties `repo_id` / `owner_id` (single ownership).

### What views are available (board, table, roadmap, list)?

**Board view only.** Gitea Projects are Kanban boards with columns (title, color, sorting). There is no table view, no roadmap/Gantt view, no list view in Projects. Filtering/sorting of items within a column is manual via column order (sorting) and default-column fallback.

- Source: OpenAPI `ProjectColumn` (title, color, sorting, default). No view-type field anywhere in project schemas.
- Source: Gitea instance Projects page ("No projects yet", board-centric UI).

### Can you filter/query project items programmatically via API?

**Partially / weakly.** Available API calls:
- `GET /repos/{owner}/{repo}/projects` — list projects for a repo (query: state, type, title via search options)
- `GET /repos/{owner}/{repo}/projects/{id}` — get a project
- `GET /repos/{owner}/{repo}/projects/{id}/columns/{column_id}/issues` — list issues in a column
- `POST /repos/{owner}/{repo}/projects/{id}/issues/{issue_id}/move` — move an issue between columns
- `POST /repos/{owner}/{repo}/projects/{id}/columns/{column_id}/issues/{issue_id}` — add issue to column

There is no general "list all items in a project across columns" endpoint, no text/full-text search of items, no query on item attributes (e.g., "all open issues assigned to X in project Y"). Cross-repo queries impossible (see above).

- Source: OpenAPI paths with `project` in them (28 endpoints listed above; all repo/org/user-scoped).

### How does `tea` CLI interact with Projects (create, update, query)?

**tea does not have a Projects command.** `tea projects` returns "No help topic for 'projects'". The only mechanism is `tea api <endpoint>` with raw JSON bodies:

```
tea api /repos/audioscavenger/OllaSieve/projects   # GET list projects
tea api -X POST /repos/audioscavenger/OllaSieve/projects -d '{"title":"..."}'
tea api /repos/audioscavenger/OllaSieve/projects/{id}/columns/{column_id}/issues   # GET column items
tea api -X POST /repos/audioscavenger/OllaSieve/projects/{id}/issues/{issue_id}/move   # move item
```

tea can create/edit/close/link issues (`tea issues create`, `tea issues edit --add-labels`, `tea issues close`) and query them with `--fields`/`--output json`, but Projects boards themselves are not first-class in tea.

- Source: `tea --help` (commands list — no projects entity).
- Source: `tea api --help` (raw endpoint helper).
- Source: docs/agents/issue-tracker.md lines 12–16 (tea issues commands).

---

## Wayfinder map suitability assessment

Wayfinder skill (docs/agents/wayfinder-reference.md) requires:
1. **Hierarchical tickets** (map → tickets of types research/prototype/grilling/task; interlocking dependencies)
2. **Decisions locked in tickets**, summarized on the parent map
3. **Frontier discovery**: "new tickets unlock as previous ones complete"
4. **Works with any tracker** (import map and tickets)

Gitea Projects gaps vs wayfinder needs:

| Wayfinder need | Gitea Projects reality |
|---|---|
| Epics → issues → sub-issues | Not supported; flat issue list only |
| Native blocking/dependencies | Not supported; manual `Blocked by:` text in bodies |
| Custom fields/types on items | Not supported; items are issues/pulls only |
| Cross-repo items in one map | Not supported |
| Multiple views (board/table/roadmap/list) | Board (columns) only |
| Programmatic item filtering/querying | Weak; column-scoped GET only, no cross-column query |
| tea CLI first-class support | None; must use `tea api` |

Gitea Projects *can* hold the issues a wayfinder map references, but it cannot *be* the map: there is no place to record the destination/notes/fog/decision summary in structured form (other than abusing an issue body as the map issue, which the current repo already does via `wayfinder:map` labels), no dependency graph, and no cross-repo aggregation.

## Recommendation

**Do not replace the flat-file approach.** Keep docs/adr/, WAYFINDER_MAP.md, and docs/agents/issue-tracker.md conventions as the wayfinder map artifact. Gitea Projects could optionally mirror open wayfinder tickets onto a Kanban board for visual tracking, but it cannot serve as canonical single source of truth for decisions/frontier/fog of war because it lacks hierarchies, dependencies, custom fields, cross-repo items, and non-board views.
