# Wayfinder Map: Free-surface cascading

## Destination

ADR-0007: Free-surface cascading - automatic model-to-model, provider-to-provider, account-to-account routing with normalized cap tracking and user-defined provider ranking.

## Notes

Skills to consult: wayfinder, domain-modeling

Current state:
- ADR-0007 drafted with routing algorithm skeleton
- provider-caps.json catalog exists with provider caps schema
- Open questions remain on VRAM limits vs provider quotas
- Provider ranking: user-defined via drag/drop, default Google → OpenRouter → OpenCode → Ollama Cloud → RTX

Reference repo: /e/Github/muxlayer (cloned - provider-catalog/providers/*.json for catalog format, src-tauri/src/transform/providers/*.rs for protocol conversion patterns, src-tauri/src/protocol/ for protocol definitions)

## Decisions so far

- [x] ADR-0007 drafted and references wayfinder:map as destination
- [ ] Provider ranking normalization in settings table
- [ ] Caps normalized to (unit, window, limit) triples in database
- [ ] Cascading logic implementation
- [ ] Local model fallback handling
- [x] provider ranking priority: user preference (needs to be in ADR)
- [x] remaining quotas without observability API: monitoring + catalog ceilings (needs to be in ADR)

## Not yet specified

**Fog items (not yet ticket-sized):**

1. How to handle provider-specific units (TPM vs RPM vs requests) in normalized (unit, window, limit) - provider A uses TPM, provider B uses requests/day, provider C uses dollars. The catalog has some mappings but they're incomplete. Strong user story added in ADR-0007 to explain the logic for Google.

2. How to handle local model resource limits (VRAM ≈ 24GB on RTX 3090) vs provider quotas (TPM, RPM). Should local models have a "cap" entry in the database, or a separate concept?

3. Model ranking (Chatbot Arena position) does not affect provider ranking priority: that is user preference. However, when a provider account is exhausted, it is skipped.

4. How to surface "remaining quota" for providers that don't expose an API (OpenCode daily limits, Google free tier)?
  -> catalog ceilings (to refresh regularly) + local probing (monitoring).

5. What happens when all provider accounts are exhausted but the user has local models loaded - should there be a cooldown or automatic trigger?

6. Should the `provider_order` in settings be per-user or global? The ADR assumes per-user, but the DB schema needs to verify this.
  - define what a user is: I am a user and no one else than myself will use this app on my computer.
  - define what global is.

## Out of scope

- Scraping live leaderboard data (Chatbot Arena, etc.) - scheduled for later
- Building the drag/drop UI for provider ranking - frontend work
- Real-time quota API integration - research ticket first