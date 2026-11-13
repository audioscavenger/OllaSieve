# OpenChamber Provider Definition Files

Research into where provider definitions (with id, name, baseURL, models, enabled, auth) are persisted in the OpenChamber/opencode ecosystem. Conducted against primary sources: OpenChamber source code, opencode config, installed files on this machine (E:/).

---

## Summary of Storage Locations

| Source | Path | Format | Contains Provider Definitions |
|--------|------|--------|------------------------------|
| **OpenChamber user config** | `~/.config/openchamber/preferences.json` | JSON (wrapped with `updatedAt`) | Model/provider preferences: `favoriteModels`, `recentModels`, `defaultModel`, `providerOrder`, `fallbackModel` - all as `{providerID, modelID}` pairs |
| **OpenChamber user config** | `~/.config/openchamber/settings.json` | JSON (flat) | Same preference fields as `preferences.json` (duplicated without timestamps), plus desktop/runtime settings |
| **OpenChamber user config** | `~/.config/openchamber/routing.json` | JSON | Routing categories with `providerID`/`modelID` pairs per category and fallback |
| **OpenChamber user config** | `~/.config/openchamber/source-control-auth.json` | JSON | Source control provider credentials (GitHub, GitLab, Gitea) with tokens |
| **OpenChamber user config** | `~/.config/openchamber/source-control-bindings.json` | JSON | Source control provider bindings per repository |
| **OpenChamber user config** | `~/.config/openchamber/classifier-endpoint.json` | JSON | Classifier endpoint URL and model |
| **OpenCode user config** | `~/.config/opencode/opencode.jsonc` | JSONC | **Primary provider definitions**: `providers` map keyed by id, each with `name`, `package`, `settings.baseURL`, `models` (with `modelID`, `name`, `capabilities`, `limit`) |
| **OpenCode state DB** | `~/.local/share/opencode/opencode.db` | SQLite (WAL) | `credential` table (provider auth via `integration_id`), `kv` catalog (provider/model catalog with `base_url`, `capabilities`, `cost`, `status`) |
| **OpenCode cache** | `~/.cache/opencode/models.json` | JSON | Stale provider/model snapshot (older schema, **not authoritative**) |
| **Project-level (OllaSieve)** | `E:/Gitea/OllaSieve/openchamber-providers.json` | JSON | Project-specific OpenChamber provider list (array format: `id`, `name`, `baseURL`, `models[]`, `defaultModel`, `enabled`) |
| **Project-level (OllaSieve)** | `E:/Gitea/OllaSieve/opencode.jsonc` | JSONC | Project-specific OpenCode provider list (array format: `id`, `baseURL`, `models[]`, `defaultModel`, `apiKeyEnv`) |
| **Project-level (OllaSieve)** | `E:/Gitea/OllaSieve/classifier-endpoint.json` | JSON | Project-specific classifier endpoint |

---

## Detailed Findings

### 1. OpenChamber User Preferences (`~/.config/openchamber/preferences.json`)

**Format**: Wrapper with `version` and `fields` map, each field has `updatedAt`, `value`, optional `surfaces`.

**Provider-relevant fields** (all use `providerID`/`modelID` string pairs):

| Field | Type | Description |
|-------|------|-------------|
| `favoriteModels` | `{providerID, modelID}[]` | Pinned models |
| `recentModels` | `{providerID, modelID}[]` | Recently used models |
| `hiddenModels` | `string[]` | Hidden model IDs |
| `collapsedModelProviders` | `string[]` | Collapsed provider groups in UI |
| `customProviderIcons` | `object` | Provider icon overrides |
| `defaultModel` | `string` | Flattened `provider/model` |
| `lastSelectedModel` | `string` | Flattened `provider/model` |
| `fallbackModel` | `string` | Flattened `provider/model` |
| `providerOrder` | `string[]` | Display order of provider IDs |
| `recentEfforts` | `object` | `provider/model` → effort list |

**Source**: [preferences.json](/e/Users/eric/.config/openchamber/preferences.json) (observed version 1)

**Identity rule**: `providerID`/`modelID` strings. `defaultModel`, `lastSelectedModel`, `fallbackModel` are flattened `provider/model` strings, not objects.

---

### 2. OpenChamber Settings (`~/.config/openchamber/settings.json`)

**Format**: Flat JSON (no `updatedAt` wrapper).

**Contains**: Duplicates preference fields from `preferences.json` at top level (`favoriteModels`, `recentModels`, `defaultModel`, `lastSelectedModel`, `fallbackModel`, `providerOrder`), plus desktop/runtime settings (`homeDirectory`, `desktopLocalPort`, `permissionDefaultMode`, projects, SSH, tunnels, etc.).

**Conflict resolution** (from research in `docs/research/map-31/local-config-surfaces.md`):
- For model/provider preferences: read `preferences.json` first (has timestamps); use `settings.json` only if missing there.
- For desktop/runtime values: read `settings.json` only.
- If both exist and disagree, prefer the one with newer `updatedAt` from preferences.

**Source**: [settings.json](/e/Users/eric/.config/openchamber/settings.json)

---

### 3. OpenChamber Routing (`~/.config/openchamber/routing.json`)

**Format**: JSON with `version`, `enabled`, routing config.

**Provider-relevant structure**:
```json
{
  "fallback": { "model": { "providerID": "openrouter", "modelID": "openrouter/free" } },
  "categories": {
    "trivial": { "model": { "providerID": "ollama-local", "modelID": "qwen2.5-coder:0.5b" } },
    "research": { "model": { "providerID": "ollama-local", "modelID": "deepseek-r1:32b" } }
  }
}
```

**Identity rule**: `providerID`/`modelID` pair in each `model` object. Category names are user-editable.

**Source**: [routing.json](/e/Users/eric/.config/openchamber/routing.json) (observed version 1)

---

### 4. OpenChamber Source Control Auth (`~/.config/openchamber/source-control-auth.json`)

**Format**: JSON with `version` and `providers` map keyed by provider type (gitlab, github, gitea).

**Structure**:
```json
{
  "providers": {
    "gitea": {
      "instances": {
        "https://gitea.derewonko.com": {
          "activeCredentialId": "occred:v1:gitea:...",
          "credentials": [{ "credentialId": "...", "token": "...", "user": {...}, "source": "pat", "status": "valid" }]
        }
      }
    }
  }
}
```

**Source**: [source-control-auth.json](/e/Users/eric/.config/openchamber/source-control-auth.json) (observed version 4)

---

### 5. OpenChamber Source Control Bindings (`~/.config/openchamber/source-control-bindings.json`)

**Format**: JSON with `version` and `repositories` map.

**Structure**: Each repo has a `binding.providers[]` array with objects containing `provider` (e.g., "gitea"), `instance` URL, `accountId`, `repository` owner/name.

**Source**: [source-control-bindings.json](/e/Users/eric/.config/openchamber/source-control-bindings.json) (observed version 2)

---

### 6. OpenCode User Config (`~/.config/opencode/opencode.jsonc`)

**Format**: JSONC (allows comments, trailing commas). **Primary authoritative source for provider definitions.**

**Top-level keys**: `$schema`, `shell`, `providers`, `websearch`, `agent`, `disabled_providers`, `mcp`, `agents`.

**`providers` structure** (map keyed by provider id):
```json
{
  "providers": {
    "opencode": {
      "name": "OpenCode",
      "package": "aisdk:@ai-sdk/openai-compatible",
      "settings": {
        "timeout": 900000,
        "headerTimeout": 900000,
        "chunkTimeout": 900000,
        "baseURL": "https://opencode.ai/inference/openai/v1"
      },
      "models": {
        "beam-free": {
          "modelID": "beam-free",
          "name": "Beam Free",
          "capabilities": { "tools": true, "input": ["text"], "output": ["text"] },
          "limit": { "context": 1048576, "output": 131072 }
        }
      }
    },
    "ollama": {
      "name": "ollama",
      "package": "aisdk:@ai-sdk/openai",
      "settings": { "baseURL": "http://localhost:11434/v1" },
      "models": { "qwen3-coder:30b": { "modelID": "qwen3-coder:30b", ... } }
    }
  }
}
```

**Field map** (Pull-relevant):

| Path | Type | Meaning |
|------|------|---------|
| `providers` | object map | Provider definitions keyed by id |
| `providers.<id>.name` | string | Display name |
| `providers.<id>.package` | string | SDK package spec |
| `providers.<id>.settings.baseURL` | string | **Upstream base URL** |
| `providers.<id>.settings.timeout` | number | ms |
| `providers.<id>.models` | object map | Model overrides keyed by model id |
| `providers.<id>.models.<mid>.modelID` | string | Upstream model id |
| `providers.<id>.models.<mid>.name` | string | Display name |
| `providers.<id>.models.<mid>.capabilities` | object | `tools`, `input[]`, `output[]` |
| `providers.<id>.models.<mid>.limit` | object | `context`, `output` |
| `agent.<name>.model` | string | `provider/model` reference |
| `disabled_providers` | string[] | Provider ids turned off |

**Fragility notes**:
- JSONC requires a JSONC-aware parser (plain `JSON.parse` fails).
- OpenCode merges multiple config documents (global, project, managed). The file on disk is only one layer.
- When OpenCode is running, prefer `opencode debug config` for the merged view.

**Source**: [opencode.jsonc](/e/Users/eric/.config/opencode/opencode.jsonc)

---

### 7. OpenCode State Database (`~/.local/share/opencode/opencode.db`)

**Format**: SQLite in WAL mode (82 MB main + 15 MB WAL observed).

**Relevant tables**:

#### `credential` table
```sql
CREATE TABLE credential (
  id text PRIMARY KEY,              -- Surrogate (cred_...), NOT provider identity
  integration_id text,              -- **Provider identity** (matches config provider id)
  label text NOT NULL,
  value text NOT NULL,              -- JSON credential payload (contains secrets!)
  connector_id text,
  method_id text,
  active integer,                   -- 1 = live credential for that integration
  time_created integer NOT NULL,
  time_updated integer NOT NULL
);
```

**Credential value JSON shapes**:
- `type = "key"`: `{ "type": "key", "key": "<secret>" }`
- `type = "oauth"`: `{ "type": "oauth", "methodID": "device", "refresh": "...", "access": "...", "expires": 0, "metadata": { "apiEndpoint": "...", "server": "...", "accountID": "...", "email": "...", "orgID": "...", "orgName": "..." } }`

**Notes**: Multiple rows can share one `integration_id`; pick `active = 1`. Never persist `key`, `refresh`, `access`.

#### `kv` table
Key `models-dev:v2:catalog` → 11 MB JSON blob with provider/model catalog (231 providers, 8779 models).

**Catalog wrapper**: `{ "updatedAt": <ms>, "digest": "...", "body": "<JSON string>" }`

**`body` parses to object keyed by provider slug** with:
- Provider-level: `id`, `name`, `doc`, `env` (string[]), `models`
- Model-level (17 fields): `id`, `canonical_id`, `type`, `name`, `description`, `family`, `open_weights`, `knowledge`, `release_date`, `last_updated`, `modalities`, `capabilities`, `limit`, `cost`, `status`, `experimental`, `api`
- Model `api` is object keyed by protocol (e.g., `chat-completions`) with `base_url`, `sdk` (`aisdk`, `opencodeai`), `capabilities`

**Identity rule**: provider slug == `id` == object key; model slug == `id` == nested key. `canonical_id` is `provider/model` form.

**Source**: Research in `docs/research/map-31/local-config-surfaces.md` (sections 2.1, 2.3)

---

### 8. OpenCode Model Cache (`~/.cache/opencode/models.json`)

**Format**: JSON, 5.9 MB, 230 providers, 8879 models.

**Status**: **Stale snapshot** - older schema than the kv catalog:
- Provider level adds `npm` (package name)
- Model level uses flat booleans: `attachment`, `reasoning`, `tool_call`, `temperature` instead of `capabilities`/`modalities`/`cost`
- No `api.base_url`, `canonical_id`, `status`, `cost`, or detailed limits
- Differs from live catalog (230 vs 231 providers, 8879 vs 8779 models)

**Conclusion**: Do not use as source of truth. Acceptable only as offline fallback after verifying provider count matches last known good catalog.

**Source**: Research in `docs/research/map-31/local-config-surfaces.md` (section 6)

---

### 9. Project-Level: OllaSieve `openchamber-providers.json`

**Location**: `E:/Gitea/OllaSieve/openchamber-providers.json`

**Format**: JSON with array of providers (differs from OpenCode's map format).

**Content**:
```json
{
  "providers": [
    {
      "id": "ollasurf",
      "name": "OllaSurf (local proxy)",
      "baseURL": "http://127.0.0.1:11400/v1",
      "models": ["ollasurf/auto", "ollasurf/trivial", "ollasurf/research", "ollasurf/implement", "ollasurf/hard"],
      "defaultModel": "ollasurf/auto",
      "enabled": true
    }
  ],
  "defaultProvider": "ollasurf"
}
```

**Used by**: OllaSieve Gateway Pull feature (`backend/gateway/pull.js` reads this file via `pullSourcePath`).

**Validated by**: `tools/validate-opencode-config.js` (checks exactly one provider, id=ollasurf, default=ollasurf).

**Source**: [openchamber-providers.json](/e/Gitea/OllaSieve/openchamber-providers.json)

---

### 10. Project-Level: OllaSieve `opencode.jsonc`

**Location**: `E:/Gitea/OllaSieve/opencode.jsonc`

**Format**: JSONC with **array** of providers (differs from user config's map format).

**Content**:
```json
{
  "$schema": "https://opencode.ai/schema/opencode.jsonc",
  "providers": [
    {
      "id": "ollasurf",
      "baseURL": "http://127.0.0.1:11400/v1",
      "models": ["ollasurf/auto", "ollasurf/trivial", "ollasurf/research", "ollasurf/implement", "ollasurf/hard"],
      "defaultModel": "ollasurf/auto",
      "apiKeyEnv": "OLLASIEVE_API_KEY"
    }
  ],
  "defaultProvider": "ollasurf"
}
```

**Note**: This project config uses a **list** of objects with `id`, while the global `~/.config/opencode/opencode.jsonc` uses a **map** keyed by id. Pull must accept both shapes.

**Source**: [opencode.jsonc](/e/Gitea/OllaSieve/opencode.jsonc)

---

### 11. Project-Level: OllaSieve `classifier-endpoint.json`

**Location**: `E:/Gitea/OllaSieve/classifier-endpoint.json`

**Content**:
```json
{
  "endpoint": "http://127.0.0.1:11401/v1/systemone",
  "model": "auto"
}
```

**Source**: [classifier-endpoint.json](/e/Gitea/OllaSieve/classifier-endpoint.json)

---

## OpenChamber Source Code References

### Provider Config Handling (OpenChamber repo: `E:/Github/openchamber`)

| File | Purpose |
|------|---------|
| `packages/vscode/src/opencodeConfig.ts` | Parses OpenCode config (both map and array formats), validates custom providers |
| `packages/vscode/src/opencodeConfig.providers.test.ts` | Tests for provider config parsing (baseURL, settings, options, models) |
| `packages/web/server/lib/opencode/providers.js` | Server-side provider validation/merge (`validateCustomProviderConfig`, `mergeCustomProviderConfig`) |
| `packages/sdk/GUEST_SERVICES.md` | Guest services documentation (provider auth, quota, source control) |
| `packages/web/server/lib/source-control/` | Source control provider implementation |
| `packages/web/server/lib/quota/providers/` | Quota providers (Ollama Cloud, Google, ZenMux, Kilo, Codex, Antigravity) |

### Key Observations from Source Code

1. **Two config shapes supported**: OpenChamber's OpenCode config parser handles both the **map** format (global config) and **array** format (project config). See `opencodeConfig.providers.test.ts` lines 38-579.

2. **Provider identity**: In OpenCode config, provider identity is the **object key** under `providers` (map format) or the `id` field (array format). In OpenChamber preferences/routing, identity is the `providerID`/`modelID` string pair.

3. **baseURL locations**:
   - OpenCode config: `providers.<id>.settings.baseURL` (v2) or `providers.<id>.options.baseURL` (v1 legacy)
   - OpenChamber project config: `providers[].baseURL` (direct field)
   - Catalog (kv): `body.<provider>.models.<model>.api['chat-completions'].base_url`

4. **Auth storage**: 
   - OpenCode: `opencode.db` `credential` table (by `integration_id`)
   - OpenChamber source control: `source-control-auth.json` (by provider type + instance)
   - OpenChamber preferences: no auth stored (only model/provider preferences)

5. **Enabled/disabled**: 
   - OpenCode: `disabled_providers` array at top level
   - OpenChamber project config: `enabled: true/false` per provider
   - OpenChamber preferences: no explicit enabled flag (controlled via `providerOrder`, `hiddenModels`)

---

## Recommended Read Strategy (from `docs/research/map-31/local-config-surfaces.md`)

| Source | When OpenCode/OpenChamber Running | When Stopped |
|--------|-----------------------------------|--------------|
| `opencode.jsonc` | `opencode debug config` or file | File (JSONC parser) |
| `opencode.db` | HTTP API / CLI (`opencode models`, `opencode auth list`) | SQLite `mode=ro`, `query_only=ON` |
| `preferences.json` | File (retry on parse) | File (retry on parse) |
| `settings.json` | File (retry on parse) | File (retry on parse) |
| `routing.json` | File (retry on parse) | File (retry on parse) |
| `models.json` cache | Avoid | Avoid (offline fallback only) |

**When OpenCode is running, prefer HTTP API / CLI** because they:
- Handle WAL consistency
- Avoid file-lock contention
- Return merged config across all layers
- (Still expose secrets via `/api/credential` - must discard at boundary)

---

## Version Fingerprints to Re-Check

- OpenCode DB: latest migration name/count (58 observed) and `models-dev:v2:catalog:meta.digest`
- OpenChamber: `preferences.json` `version` (1 observed), `routing.json` `version` (1 observed)
- Catalog: provider count (231) and model count (8779) as sanity checks
- Cache: provider count (230) confirms staleness when it differs

If any fingerprint changes, re-run this research before trusting the field maps.

---

## Files Cited

| File | Path |
|------|------|
| OpenChamber preferences | `/e/Users/eric/.config/openchamber/preferences.json` |
| OpenChamber settings | `/e/Users/eric/.config/openchamber/settings.json` |
| OpenChamber routing | `/e/Users/eric/.config/openchamber/routing.json` |
| OpenChamber source-control-auth | `/e/Users/eric/.config/openchamber/source-control-auth.json` |
| OpenChamber source-control-bindings | `/e/Users/eric/.config/openchamber/source-control-bindings.json` |
| OpenChamber classifier-endpoint | `/e/Users/eric/.config/openchamber/classifier-endpoint.json` |
| OpenCode config | `/e/Users/eric/.config/opencode/opencode.jsonc` |
| OllaSieve openchamber-providers.json | `/e/Gitea/OllaSieve/openchamber-providers.json` |
| OllaSieve opencode.jsonc | `/e/Gitea/OllaSieve/opencode.jsonc` |
| OllaSieve classifier-endpoint.json | `/e/Gitea/OllaSieve/classifier-endpoint.json` |
| Research doc (map-31) | `/e/Gitea/OllaSieve/docs/research/map-31/local-config-surfaces.md` |
| Pull implementation | `/e/Gitea/OllaSieve/backend/gateway/pull.js` |
| Validate script | `/e/Gitea/OllaSieve/tools/validate-opencode-config.js` |
| OpenChamber source: opencodeConfig.ts | `/e/Github/openchamber/packages/vscode/src/opencodeConfig.ts` |
| OpenChamber source: providers test | `/e/Github/openchamber/packages/vscode/src/opencodeConfig.providers.test.ts` |
| OpenChamber source: server providers | `/e/Github/openchamber/packages/web/server/lib/opencode/providers.js` |