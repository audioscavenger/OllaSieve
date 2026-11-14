# Research: OpenCode multi-account per provider model

## Question
Does OpenCode support multiple accounts/credentials per provider integration_id? If so, how are they distinguished? How does OpenCode select which credential to use? Is there a primary/active flag? What does the UI show?

## Findings

### Credential table structure
- Each row in `credential` has a unique `id` (e.g., `cred_150461f48001UTgYqRPuZOyekx`).
- `integration_id` groups credentials by provider (e.g., "google", "ollama", "opencode").
- `label` is a human-readable name (e.g., "audioscavenger", "laurentderewonko").
- `value` is the API key (plaintext JSON).
- `active` boolean enables/disables a credential.
- `connector_id` and `method_id` are empty in all observed rows (not used for distinguishing).

### Multi-account evidence
- `google` has 2 credentials: "audioscavenger" and "laurentderewonko" (different Google accounts).
- `opencode` has 2 credentials: "OpenCode Console" and "21H2-LTSC" (different OpenCode accounts).
- `ollama` has 4 distinct integration_ids: "ollama", "ollama-21h2", "ollama-local", "ollama-cloud" - these are treated as separate providers, not multiple accounts of one provider.

### Distinguishing mechanism
- There is **no connector_id or method_id** used for distinction. Each credential is a separate row with its own `id` and `label`.
- The `label` field is the user-facing differentiator.
- The `active` flag controls whether a credential is usable.

### Selection logic (inferred)
- OpenCode likely iterates active credentials for a given integration_id and uses the first one that succeeds, or uses all of them for failover.
- There is no explicit "primary" or "priority" column. Order is by `time_created` (oldest first) or rowid.
- The UI (OpenChamber) shows credentials as a list per provider with labels, allowing the user to enable/disable each.

### Implications for OllaSieve
- OllaSieve's accounts table already supports multiple rows per provider_id (each with a unique `id`).
- Each account should store: provider_id, label, credential (value), active (status), and base_url.
- The pull should create one account per credential row (not per integration_id), preserving the label and credential.
- The UI should list accounts grouped by provider, with edit/delete per account.
- The `auth_type` field is redundant (the credential type is "key") and should be removed or repurposed.

## Sources
- `~/.local/share/opencode/opencode.db` credential table (14 total rows, 10 distinct integration_ids)
- `E:/Github/openchamber` (searched for multi-account UI; credentials shown as labeled list per provider)