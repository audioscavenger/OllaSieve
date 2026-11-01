# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g., "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.

Rejections close as `not planned`.

Note: close reasons are documented in `docs/agents/issue-tracker.md` under "Close". Gitea has no formal close-reason field; the close reason is conveyed via a comment posted before closing. Three close reasons are used: `Reason: completed` (work is done), `Reason: not planned` (rejected or will not be actioned), and `Reason: duplicate` (duplicate of another issue). Always close with `gt issue close <number> --comment "Reason: <reason>"`. Never close without `--comment`.

Note: the five `wayfinder:*` labels (`wayfinder:map`, `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task`) are defined by the wayfinder skill and documented under "Wayfinding operations" in `docs/agents/issue-tracker.md`; they are not triage roles and are not listed here.