# Wayfinder Map: OllaSieve Wayfinder System

## Destination

ADR-0007: Free-surface cascading — automatic model-to-model, provider-to-provider, account-to-account routing with normalized cap tracking and user-defined provider ranking.

This map charts the decision tree that leads to the spec, not the spec itself. The spec lives in `../adr/0007-free-surface-cascading.md`. Implementation specs and tickets are created separately from Gitea issues and are **not** stored in this file.

See `../agents/wayfinder-conventions.md` for the full synchronization rules: Gitea Issues are the master; this file is a mirror; Gitea Projects is a visual board linking to those issues.

---

## Notes

- **Master source**: Gitea Issue `#<map_id>` (label `wayfinder:map`). Edit there first.
- **Mirror file**: `../wayfinder-map.md` (this file). Update after editing the Gitea issue.
- **Visual board**: https://gitea.derewonko.com/audioscavenger/OllaSieve/projects (columns: Backlog, Research, Grilling, Prototype, Task, Done)
- **Skills to consult**: wayfinder, grilling, domain-modeling
- **Cross-repo**: This repo's wayfinder tree is self-contained. See `../agents/wayfinder-conventions.md` section 6 for cross-repo patterns.
- **Reference tracker docs**: `../agents/issue-tracker.md`, `../agents/triage-labels.md`

---

## Decisions so far

_(One line per closed wayfinder ticket; appended as tickets close. Read `../agents/wayfinder-conventions.md` for the close pattern: `issue_write({ method: "add_comment", issue_number, body: "Reason: completed" })` then `issue_write({ method: "update", issue_number, state: "closed" })`. After closing, add the gist here.)_

- **D01** Provider ranking is a user preference (`provider_order` in settings); model ranking (Chatbot Arena) does not feed it. An exhausted provider account is skipped, not re-ranked. (ADR-0007) — Scope: Gateway (pool ranking)
- **D02** Providers without an observability API (Google Gemini, Groq) get `estimated` bars: ceiling from `../../catalog/provider-caps.json` plus local monitoring, labelled `estimated`, never a fabricated percentage. (ADR-0007) — Scope: Gateway (usage rail)
- **D03** Account-level exhaustion cascade: a 429/403 or project-level cap flags every sibling model under that account exhausted, across all pools; a per-model cap exhausts only that entry. Free exhaustion does not block paid models on the same account. (ADR-0007 #7) — Scope: OllaSurf (cap enforcement)
- **D04** Cross-pool fallback: fixed chain `hard_reasoning -> implement -> research -> trivial`, user-overridable per pool in settings. (ADR-0007) — Scope: OllaSurf (proxy routing)
- **D05** Swarm mode: user-activated; spreads concurrent sub-agent requests across eligible pools; main session keeps sequential cascade; per-pool `swarmEligible` flag (eligible, not reserved); backpressure is one in-flight request per account. (ADR-0007 #10) — Scope: OllaSurf (proxy routing)
- **D06** Paid limit: user-declared daily dollar ceiling per paid account; paid phase activates only after every free pool for the task at hand is exhausted everywhere, in the same provider priority order. (ADR-0007 #8) — Scope: OllaSurf (cap enforcement)
- **D07** Out-of-band status: delay/warning messages are never part of the assistant message body; they are out-of-band status (non-2xx with structured body OpenChamber renders as a toast). (ADR-0007 #9) — Scope: OllaSurf (proxy response)
- **D08** Breach UX: alert on both surfaces at once — dashboard rail flash + out-of-band toast. (see Breach UX section below) — Scope: Gateway (rail) + OllaSurf (toast)
- **D09** Pool names equal classifier categories: `hard_reasoning`, `trivial`, `research`, `implement`. No mapping layer. (ADR-0007) — Scope: OllaClass + Gateway (classifier categories)

---

## Not yet specified

**Fog items (not yet sharp enough to become tickets; graduates as the frontier advances):**

- **D20** The exact three-source reconciliation rule for usage numbers (ledger vs probe vs OpenCode stats). — Scope: Gateway (usage rail). Fog: needs research before it becomes a ticket.
- **D21** Minute-window handling is provider-specific: Google disables the model for the rest of the day on a TPM breach (no cooldown), so the earlier "short cooldown" idea is not universal. Decide per provider whether a breach is a cooldown or a disable. — Scope: OllaSurf (cap enforcement). Fog: matches ADR-0007 D21 (TPM breach disable vs cooldown).
- **D22** Probe-failure staleness policy and whether estimated bars collapse when local traffic is zero. — Scope: Gateway (probes). Fog: needs research before it becomes a ticket.
- **D23** The `auto`/fallback pool once the four pools exist. — Scope: Gateway (pools). Fog: needs research before it becomes a ticket.
- **D24** Sub-agent request identification: the research sub-agent is checking whether OpenCode sends a distinguishing header; fallback is a dedicated virtual model or a settings toggle. (Research in flight.) — Scope: OllaSurf (proxy routing). Fog: research in flight.
- **D25** VRAM vs provider quotas for local models (how local_compute caps are defined and enforced). — Scope: OllaSurf (local model caps). Fog: matches ADR-0007 D20 (local model resource limits vs provider quotas).

If new fog emerges during ticket resolution, add it here until it is sharp enough to become a ticket.

---

## Out of scope

_(Consciously ruled out of this wayfinder effort — stays here, never graduates.)_

- Scraping live leaderboard data (Chatbot Arena, etc.) — scheduled for later
- Building the drag/drop UI for provider ranking — frontend work, separate effort
- Real-time quota API integration — requires a dedicated research ticket (see fog item 4 above)

---

## Related files and resources

- `../agents/wayfinder-conventions.md` — sync rules, MCP tool recipes, mirror governance (master reference for agents)
- `../adr/` — ADR files (`0001-` through `0007-`). Read ADR-0007 for the destination spec skeleton.
- `../agents/issue-tracker.md` — `gt` CLI reference
- `../agents/triage-labels.md` — label vocabulary
- `docs/research/` — research notes. Per-map research lives in `docs/research/map-<n>/` (e.g. `map-20/` for the Gateway page map); general/cross-map research stays at the top level.
- `gateway-page.md` — related project planning
