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

## Decisions resolved from fog (2026-11-07)

The following fog items graduated into decisions after research tickets were closed:

- **D20** (three-source reconciliation rule for usage numbers) — #38 closed. Probe > ledger > OpenCode stats; 5% tolerance; probe failure keeps last good snapshot marked stale; no fabricated percentages for no-source providers. — Scope: Gateway (usage rail)
- **D21** (TPM breach minute-window handling + units normalization) — #36 closed. Per-provider breach strategy (disable by default, cooldown opt-in); normalize to requests/day, tokens, USD. — Scope: OllaSurf (cap enforcement)
- **D22** (probe-failure staleness + estimated-bar empty state) — #39 closed. Keep last good snapshot <12h old; >12h → "stale data"; estimated bars show 0/ceiling; no-source providers show no bar. — Scope: Gateway (probes)
- **D23** (`auto`/fallback pool) — #40 closed. `auto` = routing mode over four pools; standard cross-pool fallback; free-only by default; final fallback = OpenChamber config. — Scope: Gateway (pools)
- **D24** (sub-agent request identification) — #42 closed. Primary signal: `x-opencode-parent-session-id` header; fallback: `X-OllaSieve-Swarm` settings toggle. — Scope: OllaSurf (proxy routing)
- **D25** (VRAM vs provider quotas for local model caps) — #33 closed. Local models get resource profile in catalog (vramMB, maxConcurrent, maxContext), not cap entries in usage.db. — Scope: OllaSurf (local model caps)

---

## Not yet specified

**Fog items (not yet sharp enough to become tickets; graduates as the frontier advances):**

_(All fog items resolved as of 2026-11-07. See "Decisions resolved from fog" above.)_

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
- `docs/research/` — research notes. Per-map research lives in `docs/research/map-<n>/` (e.g. `map-31/` for the Reboot map); general/cross-map research stays at the top level.
- `gateway-page.md` — related project planning