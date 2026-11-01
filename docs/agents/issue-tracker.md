# Issue tracker: Gitea

Issues and specs for this repo live as Gitea issues. Use the `gt` CLI for all operations.

## Conventions

- **Create an issue**: `gt issue create --title "..." --body "..."`. For multi-line bodies, feed a quoted heredoc to `-F -` (`--body-file -`) rather than `\n` inside `--body`.
- **Read an issue**: `gt issue view <number> --json number,title,body,labels,comments`. The `comments` field is a count, not the text, so read the conversation with `gt issue comment list <number> --json id,author,body,created_at`.
- **List issues**: `gt issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue**: `gt issue comment <number> --body "..."`
- **Apply / remove labels**: `gt issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: Gitea has no formal close-reason field (no `--reason` flag, no `state_reason` on the issue). The close reason is conveyed by posting a comment **before** closing. Always use `gt issue close <number> --comment "Reason: <reason>"`. The three close reasons are:
  - `Reason: completed` — work is done (all checkboxes checked, code committed, tests pass).
  - `Reason: not planned` — rejected or will not be actioned (superseded, obsolete, out of scope).
  - `Reason: duplicate` — duplicate of another issue (link the canonical issue in the comment).
  Never close without `--comment`. See `triage-labels.md` for close-reason definitions.

Infer the repo from `git remote -v`; `gt` does this automatically when run inside a clone.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gt pr` equivalents:

- **Read a PR**: `gt pr view <number> --comments` and `gt pr diff <number>` for the diff.
- **List external PRs for triage**: `gt api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.head.repo.owner.login != .base.repo.owner.login) | {number, title, author: .user.login, labels: [.labels[].name]}'`. Gitea has no `author_association`; a fork's head repo is owned by someone other than the base's, which is the external-PR signal.
- **Comment / label / close**: `gt pr comment`, `gt pr edit --add-label`/`--remove-label`, `gt pr close`.

Gitea shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gt pr view 42` and fall back to `gt issue view 42`.

## When a skill says "publish to the issue tracker"

Create a Gitea issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gt issue create --label wayfinder:map`.
- **Child ticket**: an issue recorded in the map's task list, with `Part of #<map>` at the top of the child body (Gitea has no parent/sub-issue link, so the part-of edge lives in the body, not in a dependency). Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: Gitea's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gt issue edit <child> --add-blocked-by <blocker>` (lift it with `--remove-blocked-by <blocker>`), then read the child's set with `gt issue view <child> --json blocked_by` (an array of `{number, repository}`, one entry per blocker, kept even if the blocker later closes). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is blocked while any listed blocker is still open, and unblocked once every blocker is closed.
- **Frontier query**: list the map's open tickets (the task list in the map body, or the tickets marked `Part of #<map>`), drop any that still has an **open** blocker (an open-state issue in its `blocked_by` set, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gt issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gt issue comment <n> --body "<answer>"`, then `gt issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
