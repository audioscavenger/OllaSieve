# Local provider configuration surfaces

Research for Pull (read-only adapter). Maps every local source that carries
provider or model identity, with field-level detail, identity rules, fragility
notes, and a recommended read strategy. No secret values are reproduced; all
credential examples use placeholders.

Companion: issue #20 (Gateway map), ticket #23. Pull never writes to any of
these sources (issue #20 constraint: "Pull is read-only").

## Sources at a glance

| Source                  | Path                                     | Format                | Size observed     | Owner       |
| ----------------------- | ---------------------------------------- | --------------------- | ----------------- | ----------- |
| OpenCode config         | `~/.config/opencode/opencode.jsonc`      | JSONC                 | 21 KB             | OpenCode    |
| OpenCode state DB       | `~/.local/share/opencode/opencode.db`    | SQLite (WAL)          | 82 MB + 15 MB WAL | OpenCode    |
| OpenChamber preferences | `~/.config/openchamber/preferences.json` | JSON (wrapped fields) | 6.4 KB            | OpenChamber |
| OpenChamber settings    | `~/.config/openchamber/settings.json`    | JSON (flat)           | 7.9 KB            | OpenChamber |
| OpenChamber routing     | `~/.config/openchamber/routing.json`     | JSON                  | 0.96 KB           | OpenChamber |
| Stale model cache       | `~/.cache/opencode/models.json`          | JSON                  | 5.9 MB            | OpenCode    |

Paths above use the user home; on this machine the absolute roots are
`E:/Users/eric/.config/...` and `E:/Users/eric/.local/share/...`.

## Identity rules (one line per source)

- `opencode.jsonc`: provider id is the **object key** under `providers`.
  Model id is the nested key under `providers.<id>.models` (mirrors `modelID`).
- `opencode.db` `credential`: provider id is **`integration_id`**. Row `id` is a
  surrogate (`cred_...`); never use it as provider identity. `active` selects
  the live credential when several rows share one `integration_id`.
- `opencode.db` `kv['models-dev:v2:catalog']`: provider id is the **object key**
  in `body` (also `id`); model id is the nested key in `body.<provider>.models`
  (also `id`). Catalog identities, not credential identities, but the slugs
  match `integration_id` for the common providers.
- OpenChamber `preferences.json` / `settings.json`: identity is the
  **`providerID` / `modelID` string pair**.
- `routing.json`: same `providerID` / `modelID` pair inside each category and
  the fallback.
- Cache `models.json`: provider id is the **object key** (same slug scheme as
  the catalog). Stale; do not use as identity source of truth.

Conflict rule from issue #20: provider identity is the credential
`integration_id`. When a config id collides with an existing integration id,
surface the conflict; never fuzzy-merge.

## 1. OpenCode config (`opencode.jsonc`)

Top-level keys observed: `$schema`, `shell`, `providers`, `websearch`, `agent`,
`disabled_providers`.

`providers` is a **map** keyed by provider id:

```json
{
  "providers": {
    "ollama": {
      "settings": { "baseURL": "http://127.0.0.1:11434/v1" },
      "options": {
        "timeout": 900000,
        "headerTimeout": 900000,
        "chunkTimeout": 900000
      }
    },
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
          "capabilities": {
            "tools": true,
            "input": ["text"],
            "output": ["text"]
          },
          "limit": { "context": 1048576, "output": 131072 }
        }
      }
    }
  },
  "agent": {
    "general": { "model": "opencode/beam-free" },
    "pocock-worker": {
      "model": "opencode/deepseek-v4.1-flash-free",
      "fallback_models": ["ollama/qwen3.8:27b", "ollama/qwen3-coder:30b"]
    }
  },
  "disabled_providers": ["opencode-go"],
  "websearch": { "provider": "exa" }
}
```

Field map (Pull-relevant):

| Path                                                                 | Type       | Meaning                                                     |
| -------------------------------------------------------------------- | ---------- | ----------------------------------------------------------- |
| `providers`                                                          | object map | Provider definitions keyed by id                            |
| `providers.<id>`                                                     | object     | One provider                                                |
| `providers.<id>.name`                                                | string     | Display name (often absent for ollama)                      |
| `providers.<id>.package`                                             | string     | SDK package spec                                            |
| `providers.<id>.settings`                                            | object     | Runtime settings; always has `baseURL` for usable providers |
| `providers.<id>.settings.baseURL`                                    | string     | Upstream base URL                                           |
| `providers.<id>.settings.timeout` / `headerTimeout` / `chunkTimeout` | number     | ms                                                          |
| `providers.<id>.options`                                             | object     | HTTP client options (timeouts)                              |
| `providers.<id>.models`                                              | object map | Model overrides keyed by model id                           |
| `providers.<id>.models.<mid>.modelID`                                | string     | Upstream model id                                           |
| `providers.<id>.models.<mid>.name`                                   | string     | Display name                                                |
| `providers.<id>.models.<mid>.capabilities`                           | object     | `tools`, `input[]`, `output[]`                              |
| `providers.<id>.models.<mid>.limit`                                  | object     | `context`, `output`                                         |
| `agent.<name>.model`                                                 | string     | `provider/model` reference                                  |
| `agent.<name>.fallback_models`                                       | string[]   | `provider/model` fallback chain                             |
| `disabled_providers`                                                 | string[]   | Provider ids turned off                                     |
| `websearch.provider`                                                 | string     | Search provider id                                          |

Fragility:

- JSONC allows comments and trailing commas; plain `JSON.parse` fails. Use a
  JSONC stripper or `opencode debug config`.
- `providers` is a **map** in the user config but the repo's own
  `E:/Gitea/OllaSieve/opencode.jsonc` uses a **list** of objects with `id`.
  Pull must accept both shapes when it encounters a repo-local config.
- OpenCode merges multiple config documents (global, project, managed). The
  file on disk is only one layer. When OpenCode is running, prefer
  `opencode debug config` for the merged view.
- `models` is optional; providers without it (ollama) rely on the catalog.

Read strategy: static file, read with a JSONC-aware parser, never write.
Identity: object key under `providers`.

## 2. OpenCode state DB (`opencode.db`)

SQLite database in WAL mode. Observed: 82 MB main file, 15 MB `-wal`,
32 KB `-shm`. Tables relevant to Pull: `credential`, `account`,
`account_state`, `control_account`, `kv`, `migration`. Other tables hold
sessions, projects, events, blobs and are out of scope.

### 2.1 `credential`

Schema:

```sql
CREATE TABLE credential (
  id text PRIMARY KEY,
  integration_id text,
  label text NOT NULL,
  value text NOT NULL,
  connector_id text,
  method_id text,
  active integer,
  time_created integer NOT NULL,
  time_updated integer NOT NULL
);
```

Observed: 11 rows, 9 `key` type, 2 `oauth` type. `connector_id` and
`method_id` are empty for every row in this instance; `method_id` is only
populated inside the oauth `value`.

Field map:

| Column                         | Type    | Meaning                                              |
| ------------------------------ | ------- | ---------------------------------------------------- |
| `id`                           | text    | Surrogate row id (`cred_...`), not provider identity |
| `integration_id`               | text    | Provider identity (matches config provider id)       |
| `label`                        | text    | Human label shown in UI                              |
| `value`                        | text    | JSON credential payload (shape below)                |
| `connector_id`                 | text    | Unused/empty in observed data                        |
| `method_id`                    | text    | Unused/empty in observed data                        |
| `active`                       | integer | 1 = live credential for that integration             |
| `time_created`, `time_updated` | integer | Unix ms                                              |

Value JSON shape per auth type (keys only, values redacted):

`type = "key"`:

```json
{ "type": "key", "key": "<secret>" }
```

`type = "oauth"`:

```json
{
  "type": "oauth",
  "methodID": "device",
  "refresh": "<secret>",
  "access": "<secret>",
  "expires": 0,
  "metadata": {
    "apiEndpoint": "https://api.example.com",
    "server": "https://github.com",
    "accountID": "<id>",
    "email": "<email>",
    "orgID": "<id>",
    "orgName": "<name>"
  }
}
```

Notes:

- `metadata` is only present on oauth rows. Its keys observed:
  `apiEndpoint`, `server`, `accountID`, `email`, `orgID`, `orgName`.
- Multiple rows can share one `integration_id` (for example `opencode` has two
  rows, one active). Pull must pick `active = 1`; if none active, treat the
  integration as unauthenticated.
- `active` is an integer 0/1, not a boolean, in SQLite.
- Never copy `key`, `refresh`, or `access` out of the DB. Pull stores only
  `integration_id`, credential row id, `active`, and `type` for status.

### 2.2 `account`, `account_state`, `control_

account`, `account_state`, `control_account`

Schemas:

```sql
CREATE TABLE account (
  id text PRIMARY KEY,
  email text NOT NULL,
  url text NOT NULL,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  token_expiry integer,
  time_created integer NOT NULL,
  time_updated integer NOT NULL
);
```

Observed: all three tables are empty in this instance. They exist for the
OpenCode account system (separate from credentials) and hold bearer tokens.
Pull should treat them as optional. Read-only discipline applies (may contain
tokens).

### 2.3 `kv`

Simple `key text PRIMARY KEY, value text`. Observed keys:

| Key                                | Value length     | Meaning                                             |
| ---------------------------------- | ---------------- | --------------------------------------------------- |
| `models-dev:v2:catalog`            | 11,258,226 chars | Provider/model catalog (231 providers, 8779 models) |
| `models-dev:v2:catalog:meta`       | 176 chars        | `{ updatedAt, digest, etag }`                       |
| `websearch:provider`               | 8 chars          | Search provider id, e.g. `"exa"`                    |
| `plugin:...:chatgpt-agent-host-id` | 47 chars         | Plugin state                                        |
| `job.background/...`               | 305 chars        | Background job record                               |

Catalog wrapper shape:

```json
{ "updatedAt": 1793342337424, "digest": "9c2b...", "body": "<JSON string>" }
```

`body` parses to an object keyed by provider slug:

Provider-level keys: `id`, `name`, `doc`, `env` (string array), `models`.

Model-level keys (17): `id`, `canonical_id`, `type`, `name`, `description`,
`family`, `open_weights`, `knowledge`, `release_date`, `last_updated`,
`modalities`, `capabilities`, `limit`, `cost`, `status`, `experimental`, `api`.

Model `type` values observed: `chat`, `image`, `decision`.
Model `status` values observed: `deprecated`, `beta`, `alpha` (absent means GA).

Model `api` is an object keyed by protocol (e.g. `chat-completions`) with
`base_url`, `sdk` (`aisdk`, `opencodeai`), and `capabilities`.

Catalog meta shape:

```json
{ "updatedAt": 1793343838750, "digest": "9c2b...", "etag": "W/\"...\"" }
```

Identity rule: provider slug == `id` == object key; model slug == `id` == nested
key. `canonical_id` is `provider/model` and is the form OpenCode uses in
`provider/model` references. Pull should prefer `canonical_id` when building
cross-source links, falling back to `id`.

### 2.4 `migration`

58 applied migrations, named with timestamps. The latest observed is
`20261029165540_schedule_checks`. Pull should record the migration count or
latest name as a schema version fingerprint; a change means re-validate field
maps.

### DB fragility

- WAL mode: uncommitted writes live in `opencode.db-wal`. A naive file copy
  of `opencode.db` alone misses recent changes and can be inconsistent.
  Always read through SQLite (which replays WAL) or use the `opencode` CLI/API.
- File locks: OpenCode holds the DB while running. Open read-only with
  `mode=ro` and a busy timeout; never attempt writes or checkpoints from Pull.
- Schema churn: 58 migrations and counting. Column or table changes are likely.
  Pin Pull to observed schema and re-check on migration count change.
- Size: 82 MB plus 11 MB catalog blob. Parsing the catalog into memory is
  expensive; cache with `digest`/`updatedAt`.
- Secret discipline: `credential.value` contains live secrets. Pull reads only
  `integration_id`, `id`, `active`, `type`, `label`, `time_updated`, and for
  oauth the `metadata` (non-secret identity fields). It must never persist
  `key`, `refresh`, `access`, `access_token`, or `refresh_token`.

### DB read strategy

Preferred order:

1. If OpenCode is running, use the HTTP API (`/api/provider`, `/api/integration`,
   `/api/credential`, `/api/model`) or CLI (`opencode models`, `opencode auth list`,
   `opencode debug config`). These return merged, consistent data and handle
   WAL internally.
2. Otherwise open SQLite read-only:
   - `better-sqlite3` with `{ readonly: true }`, or
   - `sqlite3 "file:.../opencode.db?mode=ro"`.
   - Set `PRAGMA query_only = ON;` and a busy timeout.
   - Read `credential`, `kv` only. Skip `account*` unless needed.
3. Cache the catalog in Pull's own store keyed by `digest`; re-parse only when
   the digest changes.

## 3. OpenChamber preferences (`preferences.json`)

Wrapper format: `{ "version": 1, "fields": { "<name>": { "updatedAt": <ms>, "value": <any>, "surfaces": { ... } } } }`.

Pull-relevant fields:

| Field                     | Value type                | Meaning                         |
| ------------------------- | ------------------------- | ------------------------------- |
| `favoriteModels`          | `{providerID, modelID}[]` | Pinned models                   |
| `recentModels`            | `{providerID, modelID}[]` | Recently used models            |
| `hiddenModels`            | array                     | Hidden model ids                |
| `collapsedModelProviders` | string[]                  | Collapsed provider groups in UI |
| `customProviderIcons`     | object                    | Provider icon overrides         |
| `defaultModel`            | string                    | `provider/model`                |
| `lastSelectedModel`       | string                    | `provider/model`                |
| `fallbackModel`           | string                    | `provider/model`                |
| `providerOrder`           | string[]                  | Display order of provider ids   |
| `defaultAgent`            | string                    | Default agent name              |
| `recentEfforts`           | object                    | `provider/model` -> effort list |
| `recentAgents`            | string[]                  | Recently used agents            |

Example (shortened):

```json
{
  "version": 1,
  "fields": {
    "defaultModel": {
      "updatedAt": 1793298848602,
      "value": "openrouter/openrouter/free"
    },
    "favoriteModels": {
      "updatedAt": 1792968982270,
      "value": [
        { "providerID": "ollama", "modelID": "qwen3.8:27b" },
        { "providerID": "opencode", "modelID": "beam-free" }
      ]
    },
    "providerOrder": {
      "updatedAt": 1793316437141,
      "value": ["openrouter", "ollama-21h2", "opencode"]
    }
  }
}
```

Identity rule: `providerID`/`modelID` strings. `defaultModel` and
`lastSelectedModel` are flattened `provider/model` strings, not objects.

Fragility:

- `version` field present; schema may change.
- Some fields carry a `surfaces` sub-object (per-surface overrides, e.g.
  `desktop`). Pull should read `value` (global) unless a surface-specific
  value is required.
- `updatedAt` is ms since epoch; use it for conflict resolution between the
  two OpenChamber files.
- File is written by the running OpenChamber process. Read with retry on
  parse failure; do not hold a lock.

Read strategy: read JSON; if parse fails, retry once after a short delay.
Treat missing fields as empty. Prefer this file over `settings.json` for
model/provider preferences because it carries `updatedAt`.

## 4. OpenChamber settings (`settings.json`)

Flat JSON (no `updatedAt` wrapper). Contains the same preference fields as
`preferences.json` at the top level, plus desktop/runtime settings:

```json
{
  "favoriteModels": [{ "providerID": "ollama", "modelID": "qwen3.8:27b" }],
  "recentModels": [{ "providerID": "openrouter", "modelID": "openrouter/free" }],
  "defaultModel": "openrouter/openrouter/free",
  "lastSelectedModel": "openrouter/deepseek/deepseek-v4.1-flash-1017",
  "fallbackModel": "ollama-21h2/qwen3-coder:30b",
  "providerOrder": ["openrouter", "ollama-21h2", "opencode"],
  "homeDirectory": "E:\users\eric",
  "desktopLocalPort": 57123,
  "permissionDefaultMode": "safety"
}
```

Pull-relevant fields: `favoriteModels`, `recentModels`, `defaultModel`,
`lastSelectedModel`, `fallbackModel`, `providerOrder` (same semantics as
preferences).

Fragility and duplication: this file duplicates the preferences fields without
timestamps. The two can drift. Recommended rule:

- For `favoriteModels`, `recentModels`, `defaultModel`, `lastSelectedModel`,
  `fallbackModel`, `providerOrder`: read `preferences.json` first; use
  `settings.json` only if the field is missing there.
- For desktop/runtime values (`homeDirectory`, `desktopLocalPort`,
  `permissionDefaultMode`, `projects`, etc.): read `settings.json` only.
- If both exist and disagree, prefer the one with the newer `updatedAt` from
  preferences; settings has no timestamp, so it loses ties.

Read strategy: read JSON with retry. Do not write.

## 5. OpenChamber routing (`routing.json`)

```json
{
  "version": 1,
  "enabled": true,
  "minConfidence": 0.6,
  "preserveCache": true,
  "safetyNet": { "enabled": false, "threshold": 0.6 },
  "fallback": {
    "model": { "providerID": "openrouter", "modelID": "openrouter/free" }
  },
  "categories": {
    "trivial": {
      "builtin": true,
      "model": { "providerID": "ollama-21h2", "modelID": "qwen2.5-coder:0.5b" },
      "agent": "build"
    },
    "research": {
      "builtin": true,
      "model": { "providerID": "ollama-21h2", "modelID": "deepseek-r1:32b" },
      "agent": "plan"
    }
  }
}
```

Field map:

| Path                              | Type                    | Meaning                 |
| --------------------------------- | ----------------------- | ----------------------- |
| `version`                         | number                  | Schema version          |
| `enabled`                         | boolean                 | Routing on/off          |
| `minConfidence`                   | number                  | Confidence threshold    |
| `preserveCache`                   | boolean                 | Cache preservation flag |
| `safetyNet.enabled` / `threshold` | boolean / number        | Safety net config       |
| `fallback.model`                  | `{providerID, modelID}` | Fallback model          |
| `categories.<name>.builtin`       | boolean                 | Built-in category flag  |
| `categories.<name>.model`         | `{providerID, modelID}` | Category model          |
| `categories.<name>.agent`         | string                  | Agent to use            |

Identity rule: `providerID`/`modelID` pair in each `model` object. Category
names (`trivial`, `research`, `implement`, `hard`) are OpenChamber's; Pull
should not assume a fixed set.

Fragility: `version` field; category set is user-editable; `model` may be
absent for a category. Read defensively.

Read strategy: read JSON with retry. If `enabled` is false, treat routing as
inactive.

## 6. Stale model cache (`models.json`)

`~/.cache/opencode/models.json`: 5.9 MB, 230 providers, 8879 models. Older
schema than the kv catalog:

- Provider level adds `npm` (package name).
- Model level uses flat booleans: `attachment`, `reasoning`, `tool_call`,
  `temperature` instead of the catalog's `capabilities`/`modalities`/`cost`.
- No `api.base_url`, `canonical_id`, `status`, `cost`, or detailed limits.

Diff against the live kv catalog: 230 vs 231 providers; cache is missing
`modular`, `munito`, `munito-eu` and still has `google-vertex-anthropic`,
`azure-cognitive-services`. Model counts differ (8879 vs 8779).

Conclusion: this file is a stale snapshot. Do not use it as a source of truth.
Acceptable only as an offline fallback when the DB and HTTP API are both
unavailable, and only after checking that its provider count and a sample
match the last known good catalog.

## 7. OpenCode HTTP API and CLI surface

OpenCode ships a v2 HTTP API and a CLI. These are the preferred surfaces when
OpenCode is running because they handle WAL, locks, and config merging.

### CLI (works without the HTTP server for most reads)

| Command                 | What it gives Pull                                                       |
| ----------------------- | ------------------------------------------------------------------------ |
| `opencode models`       | Effective model list as `provider/model` lines (merged config + catalog) |
| `opencode auth list`    | Integrations and credentials with `stored`/`environment` status, labels  |
| `opencode debug config` | Merged config documents (array); secrets redacted as `***`               |
| `opencode debug paths`  | Resolved `data`, `config`, `cache`, `state`, `db` paths                  |
| `opencode debug agents` | Agent list                                                               |

`opencode auth export` prints stored credentials **including secrets** as JSON.
Pull must never call it (secret exfiltration risk) and must never store its
output.

### HTTP API (`opencode serve`)

- Serves on a configurable port (default 4096) with a server password.
- OpenAPI document at `/openapi.json` (basic auth: username `opencode`,
  password from `~/.config/opencode/service.json` or `OPENCODE_SERVER_PASSWORD`).
- Relevant endpoints:
  - `GET /api/provider` -> `{ location, data: [ { id, integrationID, name, activation, package, settings, headers } ] }`
  - `GET /api/provider/{providerID}`
  - `GET /api/integration` -> `{ location, data: [ { id, name, methods[], connections[] } ] }`
  - `GET /api/integration/{integrationID}`
  - `GET /api/credential` -> `{ location, data: [ { id, integrationID, label, active, value } ] }` (value includes secrets)
  - `GET /api/credential/{credentialID}` and `/activate`
  - `GET /api/model` -> `{ location, data: [ { id, modelID, providerID, ... } ] }` (804 entries observed)
  - `GET /api/model/default`
- Auth is HTTP basic with username `opencode`. The password is in
  `~/.config/opencode/service.json` when the background service runs, and in
  `~/.local/state/opencode/service.json` with the live URL and PID.

Caveat: `/api/credential` returns secret values in plain JSON. Pull must
discard `value.key`, `value.refresh`, `value.access`, and token fields at the
boundary; keep only `id`, `integrationID`, `label`, `active`, `value.type`,
and oauth `metadata` (non-secret).

### Preference over SQLite

When OpenCode is running, prefer HTTP API / CLI over direct SQLite reads:

- No WAL consistency risk (API reads committed state through the server).
- No file-lock contention.
- Config is already merged across all layers.
- Secrets are still exposed by `/api/credential`, so the same discard rule
  applies.

When OpenCode is stopped, the HTTP API is unavailable; fall back to the
read-only SQLite strategy in section 2.4. `opencode serve --standalone` can
be started by Pull only if the user opts in; it is not the default.

## 8. Recommended read strategy (per source)

| Source              | When OpenCode/OpenChamber running | When stopped                      | Notes                                           |
| ------------------- | --------------------------------- | --------------------------------- | ----------------------------------------------- |
| `opencode.jsonc`    | `opencode debug config` or file   | File (JSONC parser)               | Static; never changes at runtime except by user |
| `opencode.db`       | HTTP API / CLI                    | SQLite `mode=ro`, `query_only=ON` | Never write; cache catalog by digest            |
| `preferences.json`  | File (retry on parse)             | File (retry on parse)             | Prefer over settings.json                       |
| `settings.json`     | File (retry on parse)             | File (retry on parse)             | Desktop/runtime values only                     |
| `routing.json`      | File (retry on parse)             | File (retry on parse)             | Check `enabled`                                 |
| `models.json` cache | Avoid                             | Avoid (offline fallback only)     | Stale schema                                    |

## 9. Worked example: building a provider list for Pull

Input sources (fake/short values):

- `opencode.jsonc`: `providers.openrouter.settings.baseURL = "https://openrouter.ai/api/v1"`
- `credential` row: `integration_id = "openrouter"`, `active = 1`,
  `value.type = "key"`
- `kv` catalog: `body.openrouter.env = ["OPENROUTER_API_KEY"]`,
  `body.openrouter.models` has 300+ entries
- OpenChamber `preferences.json`: `providerOrder` includes `"openrouter"`
- OpenChamber `routing.json`: `categories.research.model.providerID = "openrouter"`

Pull output (conceptual, no secrets):

```json
{
  "providerID": "openrouter",
  "source": "credential.integration_id",
  "config": {
    "baseURL": "https://openrouter.ai/api/v1",
    "package": "aisdk:@ai-sdk/openrouter"
  },
  "credential": { "rowID": "cred_...", "type": "key", "active": true },
  "catalog": { "env": ["OPENROUTER_API_KEY"], "modelCount": 300 },
  "openChamber": { "inProviderOrder": true, "usedByCategories": ["research"] },
  "conflicts": []
}
```

Identity is carried as `openrouter` everywhere; `cred_...` row ids are never
used as identity. If a config id collides with an existing integration id from
another source, Pull records a conflict instead of merging.

## 10. Version fingerprints to re-check

- OpenCode DB: latest migration name/count (58 observed) and
  `models-dev:v2:catalog:meta.digest`.
- OpenChamber: `preferences.json` `version` (1 observed) and
  `routing.json` `version` (1 observed).
- Catalog: provider count (231) and model count (8779) as sanity checks.
- Cache: provider count (230) confirms staleness when it differs.

If any fingerprint changes, re-run this research before trusting the field maps.
