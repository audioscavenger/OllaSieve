# Research: OpenCode provider definition schema (opencode.jsonc)

## Question
What is the full schema of a provider entry in opencode.jsonc? How does OpenCode merge opencode.jsonc providers with the models-dev catalog? What is disabled_providers? How does a provider get its baseURL at runtime?

## Findings

### opencode.jsonc top-level structure
```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "providers": { ... },       // provider definitions keyed by id
  "disabled_providers": [...], // list of provider ids to disable
  "models": { ... },          // model overrides
  "agent": { ... },
  "mcp": { ... }
}
```

### Provider entry schema (from opencode.jsonc)
```jsonc
"openai": {
  "name": "OpenAI",
  "package": "aisdk:@ai-sdk/openai-compatible",
  "settings": {
    "timeout": 900000,
    "headerTimeout": 900000,
    "chunkTimeout": 900000,
    "baseURL": "https://api.openai.com/v1"
  },
  "models": {
    "gpt-5.5-pro": {
      "id": "gpt-5.5-pro",
      "name": "GPT-5.5 Pro",
      "capabilities": { "tools": { "supported": true }, "reasoning": {...} },
      "limit": { "context": 1050000, "input": 922000, "output": 128000 },
      "cost": { "text": { "input": { "price": 30 } } },
      "modalities": { "input": ["text", "image"], "output": ["text"] }
    }
  },
  "env": ["OPENAI_API_KEY"]
}
```

### Key fields
- `id`: provider key in the providers map (e.g., "openai", "ollama")
- `name`: display name
- `package`: AI SDK package (e.g., "aisdk:@ai-sdk/openai-compatible")
- `settings.baseURL`: the HTTP endpoint OllaSurf must call
- `settings.timeout/headerTimeout/chunkTimeout`: request timeouts
- `models`: map of modelID -> model definition (capabilities, limits, cost, modalities)
- `env`: array of env var names that hold the API key
- `disabled_providers`: top-level array of provider ids to disable

### models-dev catalog (235 providers)
- Stored in opencode.db `kv` table under key `models-dev:v2:catalog`.
- Body is a JSON object keyed by provider id, each with: id, name, doc, env, models (with capabilities, limits, cost, modalities), api (npm package), etc.
- opencode.jsonc `providers` entries **override** or **extend** the catalog entries. Custom providers (ollama, ollama-21h2, etc.) are defined entirely in opencode.jsonc and not in the catalog.
- The catalog provides the "template" for 235+ providers; opencode.jsonc provides user-specific overrides and custom providers.

### baseURL resolution at runtime
- OpenCode reads `settings.baseURL` from the provider entry in opencode.jsonc.
- If not specified, it falls back to the catalog's `api` field or a default URL.
- OllaSurf needs to store and use this baseURL to proxy requests to the upstream provider.

### Implications for OllaSieve
- Pull should read both opencode.jsonc (custom providers) and the models-dev catalog (235+ providers) to get full definitions.
- For each provider: store id, name, baseURL, models, env, enabled (not disabled).
- The accounts table needs a `base_url` column (or a separate providers table) to store the upstream endpoint.
- The `env` array tells OllaSieve which env var holds the API key (for resolveCredential).

## Sources
- `~/.config/opencode/opencode.jsonc`
- `~/.local/share/opencode/opencode.db` kv table (models-dev:v2:catalog)
- `E:/Github/openchamber` (provider resolution patterns)