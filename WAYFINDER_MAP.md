# Wayfinder Map: Free-surface cascading

## Destination

ADR-0002: Free-surface cascading — automatic model-to-model, provider-to-provider, account-to-account routing with normalized cap tracking and user-defined provider ranking.

## Notes

Skills to consult: wayfinder, domain-modeling

Current state:
- ADR-0002 drafted with routing algorithm skeleton
- provider-caps.json catalog exists with provider caps schema
- Open questions remain on VRAM limits vs provider quotas
- Provider ranking: user-defined via drag/drop, default Google → OpenRouter → OpenCode → Ollama Cloud → RTX

Reference repo: /e/Github/muxlayer (cloned — provider-catalog/providers/*.json for catalog format, src-tauri/src/transform/providers/*.rs for protocol conversion patterns, src-tauri/src/protocol/ for protocol definitions)

## Decisions so far

- [x] ADR-0002 drafted and references wayfinder:map as destination
- [ ] Provider ranking normalization in settings table
- [ ] Caps normalized to (unit, window, limit) triples in database
- [ ] Cascading logic implementation
- [ ] Local model fallback handling

## Not yet specified

**Fog items (not yet ticket-sized):**

1. How to handle provider-specific units (TPM vs RPM vs requests) in normalized (unit, window, limit) — provider A uses TPM, provider B uses requests/day, provider C uses dollars. The catalog has some mappings but they're incomplete.

2. How to handle local model resource limits (VRAM ≈ 24GB on RTX 3090) vs provider quotas (TPM, RPM). Should local models have a "cap" entry in the database, or a separate concept?

3. Should model ranking (Chatbot Arena position) affect provider ranking priority, or are they independent dimensions? A user might prefer OpenRouter quality-wise but rank it 2nd behind Google due to quota concerns.

4. How to surface "remaining quota" for providers that don't expose an API (OpenCode daily limits, Google free tier) — catalog ceilings only, or local probing?

5. What happens when all provider accounts are exhausted but the user has local models loaded — should there be a cooldown or automatic trigger?

6. Should the `provider_order` in settings be per-user or global? The ADR assumes per-user, but the DB schema needs to verify this.

## Out of scope

- Scraping live leaderboard data (Chatbot Arena, etc.) — scheduled for later
- Building the drag/drop UI for provider ranking — frontend work
- Real-time quota API integration — research ticket first