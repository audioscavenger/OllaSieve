# Wayfinder Map: OllaSieve Wayfinder System

## Destination

ADR-0007: Free-surface cascading — automatic model-to-model, provider-to-provider, account-to-account routing with normalized cap tracking and user-defined provider ranking.

This map charts the decision tree that leads to the spec, not the spec itself. The spec lives in `docs/adr/0007-*.md`. Implementation specs and tickets are created separately from Gitea issues and are **not** stored in this file.

See `docs/agents/wayfinder-conventions.md` for the full synchronization rules: Gitea Issues are the master; this file is a mirror; Gitea Projects is a visual board linking to those issues.

---

## Notes

- **Master source**: Gitea Issue `#<map_id>` (label `wayfinder:map`). Edit there first.
- **Mirror file**: `docs/wayfinder-map.md` (this file). Update after editing the Gitea issue.
- **Visual board**: https://gitea.derewonko.com/audioscavenger/OllaSieve/projects (columns: Backlog, Research, Grilling, Prototype, Task, Done)
- **Skills to consult**: wayfinder, grilling, domain-modeling
- **Cross-repo**: This repo's wayfinder tree is self-contained. See `docs/agents/wayfinder-conventions.md` section 6 for cross-repo patterns.
- **Reference tracker docs**: `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`

---

## Decisions so far

_(One line per closed wayfinder ticket; appended as tickets close. Read `docs/agents/wayfinder-conventions.md` for the close pattern: `gt issue comment <n> --body "Reason: completed"` then `gt issue close <n>`. After closing, add the gist here.)_

_No closed wayfinder tickets yet — map created, child tickets to be charted._

---

## Not yet specified

**Fog items (not yet sharp enough to become tickets; graduates as the frontier advances):**

_All 6 original fog items have been graduated into child wayfinder tickets (#32–#37) and are tracked as live issues on Gitea. No unresolved fog remains on this map._

If new fog emerges during ticket resolution, add it here until it is sharp enough to become a ticket.

---

## Out of scope

_(Consciously ruled out of this wayfinder effort — stays here, never graduates.)_

- Scraping live leaderboard data (Chatbot Arena, etc.) — scheduled for later
- Building the drag/drop UI for provider ranking — frontend work, separate effort
- Real-time quota API integration — requires a dedicated research ticket (see fog item 4 above)

---

## Related files and resources

- `docs/agents/wayfinder-conventions.md` — sync rules, gt command recipes, mirror governance (master reference for agents)
- `docs/adr/` — ADR files (`0001-` through `0007-`). Read ADR-0007 for the destination spec skeleton.
- `docs/agents/issue-tracker.md` — `gt` CLI reference
- `docs/agents/triage-labels.md` — label vocabulary
- `docs/research/` — research notes. Per-map research lives in `docs/research/map-<n>/` (e.g. `map-20/` for the Gateway page map); general/cross-map research stays at the top level.
- `docs/project/gateway-page.md` — related project planning
