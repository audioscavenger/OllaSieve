# Wayfinder Research Ticket #88: OpenCode Credential Storage

## Investigation: How OpenCode stores credentials

### Database copy
- Source: `~/.local/share/opencode/opencode.db` (locked while OpenCode runs)
- Copied to: `/tmp/opencode-copy.db` (and `/tmp/oc.db` with WAL/SHM)
- OpenCode v2.2.7

### Schema: `credential` table

```
CREATE TABLE `credential` (
  `id` integer PRIMARY KEY,
  `integration_id` text,
  `label` text NOT NULL,
  `value` text NOT NULL,
  `connector_id` text,
  `method_id` text,
  `active` integer,
  `time_created` integer NOT NULL,
  `time_updated` integer NOT NULL
);
```

| Column | Type | Notes |
|---|---|---|
| `id` | text | Primary key, e.g. `cred_150461f48001UTgYqRPuZOyekx` |
| `integration_id` | text | Provider ID, e.g. `openrouter`, `openai`, `groq` |
| `label` | text | Human-readable label, e.g. `OpenAI`, `OpenRouter` |
| `value` | text | **Plaintext JSON** containing the API key/credential |
| `connector_id` | text | Optional connector identifier |
| `method_id` | text | Optional method identifier (for OAuth) |
| `active` | integer | 1 if active, 0 if inactive |
| `time_created` | integer | Unix epoch ms |
| `time_updated` | integer | Unix epoch ms |

### Sample rows (secrets redacted)

The DB holds 14 credentials. The `value` column is stored as **plaintext JSON**, with the real key in the `key` field (redacted below; original starts with the provider's usual prefix):

| Integration | Label | `value` shape |
|---|---|---|
| `openrouter` | OpenRouter | `{"type":"key","key":"sk-or-v1-fd28...91e9"}` |
| `opencode` | OpenCode Console | `{"type":"key","key":"oc_sk_ccf3...PlA_"}` |
| `ollama` | ollama | `{"type":"key","key":"4b14...71f3"}` |
| `exa` | Exa | `{"type":"key","key":"3ad9...89e1"}` |
| `ollama-21h2` | ollama | `{"type":"key","key":"0"}` |
| `github-copilot` | GitHub Copilot | `{"type":"oauth","methodID":"device","refresh":"gho_XUx...m32g8c38","access":"gho_XUx...m32g8c38","expires":0,"metadata":{"apiEndpoint":"https://api.individual.githubcopilot.com"}}` |
| `google` | audioscavenger | `{"type":"key","key":"AQ.Ab8R...9gjA"}` |
| `openai` | OpenAI | `{"type":"key","key":"sk-proj-tKwV...ogkA"}` |
| `vercel` | Vercel AI Gateway | `{"type":"key","key":"vck_4qTi...GnQgZ"}` |
| `groq` | Groq | `{"type":"key","key":"gsk_2qyF...yB51"}` |
| `opencode` | 21H2-LTSC | `{"type":"oauth","methodID":"device","refresh":"rt_245...d97f7","access":"st_d26...056fd","expires":1795907820969,"metadata":{"server":"https://opencode.ai/console","accountID":"user_01M5...XCA","email":"dev@derewonko.com","orgID":"org_01M5...RFD","orgName":"21H2-LTSC"}}` |
| `ollama-local` | ollama | `{"type":"key","key":"0"}` |
| `google` | laurentderewonko | `{"type":"key","key":"laurentderewonko"}` |
| `ollama-cloud` | Ollama Cloud | `{"type":"key","key":"4b14...CSK"}` |

### Encryption status: **Plaintext**

All `value` entries are stored as plaintext JSON containing the actual API keys / secrets. There is no encryption at rest in the SQLite database. Each row is a JSON object whose `type` is `key` (API key) or `oauth` (access/refresh token pair plus metadata), and the secret values are readable directly from the `value` column.

### Runtime credential resolution: `env var -> store -> lookup`

OpenCode resolves credentials at runtime through the flow documented in `packages/web/server/lib/opencode/auth.js` (OpenChamber repo, `E:/Github/openchamber`):

1. **Environment variable detection**: On startup OpenCode scans the process environment for integration-specific env vars (e.g. `ZAI_API_KEY`, `OPENAI_API_KEY`, ...). `projectEnvironmentKeys()` extracts these, keyed by integration ID.
2. **Stored credential lookup**: OpenCode reads all stored credentials from the `credential` table via `current.list()`.
3. **Resolution order**: `readWithEnvironment()` merges both sources:
   - Environment variables are read first, then stored credentials are overlaid with `{ ...result, ...stored }`.
   - **Result: a stored credential wins over an environment variable.**
   - This matches the documented order (`auth.js` line 18): *"A stored credential wins over a variable, which is the order OpenCode itself uses."*
4. **Managed vs external OpenCode**: When OpenChamber launches OpenCode itself it knows the environment it passed, so it can read env-var values too. For an external OpenCode, env-var keys stay unknown to OpenChamber.
5. **API surface**: Since OpenCode 2.0.20 credentials are exposed over `GET /api/credential` (secrets included) to authorized callers; writes go through `POST /api/credential`. OAuth logins can be renewed by creating a new active row via `POST /api/credential` and removing the old one (`renewStoredLogin`).

### Key findings

- **Storage**: SQLite at `~/.local/share/opencode/opencode.db`, table `credential`, `value` column plaintext JSON.
- **No encryption at rest**: API keys/OAuth tokens are stored verbatim.
- **Resolution priority**: stored credential > environment variable.
- **OpenChamber integration**: The credential reader lives in `packages/web/server/lib/opencode/auth.js` (shared by the web server and the VS Code extension host). It reads via the `@opencode/client` `credential.list()` call against the running OpenCode.
- **Write path**: `POST /api/credential`; OAuth renew via `renewStoredLogin` (create new active row, then remove old).

### Citations

- Live DB: `~/.local/share/opencode/opencode.db` (OpenCode v2.2.7), `credential` table.
- `E:/Github/openchamber/packages/web/server/lib/opencode/auth.js` - credential reader, resolution order, env vs stored, API routes.
- `E:/Github/openchamber/packages/web/server/lib/opencode/provider-env-aliases.js` - provider env alias normalization.
- `E:/Github/openchamber/packages/vscode/src/opencodeAuth.ts` - VS Code binding of the same reader.
