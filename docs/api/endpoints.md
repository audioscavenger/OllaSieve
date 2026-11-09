# API Endpoints

This file is the single canonical list of OllaSieve API endpoints. Every route mounted by the three core components must appear here; a test compares the mounted routes against this list and fails on any mismatch. Operation ids match the OpenAPI 3.1 document served at `/api/openapi.json`.

## OllaSurf (:11400)

### Health

- `GET /health` - OllaSurf health check - `getSurfHealth`

### Chat

- `POST /v1/chat/completions` - Proxy a chat completion (Turn accounting) - `postSurfChatCompletion`

## OllaClass (:11401)

### Health

- `GET /health` - OllaClass health check - `getClassHealth`

### Classification

- `POST /v1/systemone` - Classify a prompt with tev1 - `postClassSystemOne`

## Gateway (:9091)

### Health

- `GET /api/health` - Gateway health check - `getGatewayHealth`

### Token

- `GET /api/token` - Current gateway token - `getGatewayToken`

### Status

- `GET /api/status` - Component status - `getGatewayStatus`

### Components

- `POST /api/components/:id/start` - Start a component - `postGatewayComponentStart`
- `POST /api/components/:id/stop` - Stop a component - `postGatewayComponentStop`

### Settings

- `GET /api/settings` - Read gateway settings - `getGatewaySettings`
- `PUT /api/settings` - Update gateway settings - `putGatewaySettings`

### Usage

- `GET /api/usage` - Usage bars - `getGatewayUsage`
- `GET /api/usage/:account/models` - Per-model breakdown - `getGatewayUsageModels`

### Stats

- `GET /api/stats/:component` - Turn and classification stats - `getGatewayStats`

### Logs

- `GET /api/logs` - Buffered events after a cursor - `getGatewayLogs`
- `GET /api/logs/stream` - Server-Sent Events log stream - `getGatewayLogStream`

### Pull

- `GET /api/pull/preview` - Preview a Pull against the accounts table - `getGatewayPullPreview`
- `POST /api/pull` - Apply a Pull in one transaction, after capturing a snapshot - `postGatewayPull`

### Sounds

- `GET /api/sounds` - Sound manifest grouped by category and type - `getGatewaySounds`

### Documentation

- `GET /api/openapi.json` - OpenAPI 3.1 document - `getGatewayOpenApi`
- `GET /api/docs` - Scalar API reference - `getGatewayDocs`

### Snapshots

- `GET /api/snapshots` - List snapshots - `getGatewaySnapshots`
- `POST /api/snapshots` - Create a snapshot - `postGatewaySnapshot`
- `POST /api/snapshots/:id/restore` - Restore a snapshot - `postGatewaySnapshotRestore`
- `DELETE /api/snapshots/:id` - Delete a snapshot - `deleteGatewaySnapshot`

### Accounts

- `GET /api/accounts` - List accounts - `getGatewayAccounts`
- `POST /api/accounts` - Create an account - `postGatewayAccount`
- `GET /api/accounts/:id` - Read an account - `getGatewayAccount`
- `PUT /api/accounts/:id` - Update an account - `putGatewayAccount`
- `DELETE /api/accounts/:id` - Delete an account - `deleteGatewayAccount`
- `POST /api/accounts/:providerId/resolveCredential` - Resolve credential - `postGatewayResolveCredential`

### Pools

- `GET /api/pools` - List pools - `getGatewayPools`
- `POST /api/pools` - Add a pool entry - `postGatewayPool`
- `PUT /api/pools/:id` - Reorder a pool entry - `putGatewayPool`
- `DELETE /api/pools/:id` - Delete a pool entry - `deleteGatewayPool`

### Static

- `GET /` - Serve built frontend
- `GET /assets/*` - Serve static assets
- `GET /*` - SPA fallback