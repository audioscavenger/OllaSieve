# API Endpoints

This file is the single canonical list of OllaSieve API endpoints.

> **Note:** This is currently a stub. The full endpoint catalog, including
> OpenAPI 3.1 generation from JSDoc blocks (see decision D27), will be filled
> in during Phase 2 ticket T2.

## Gateway (:9091)

### Health

- `GET /api/health` - Gateway health check

### Token

- `GET /api/token` - Get current gateway token

### Pools

- `GET /api/pools` - List all pools
- `POST /api/pools` - Add a new pool entry
- `PUT /api/pools/:id` - Reorder a pool entry
- `DELETE /api/pools/:id` - Delete a pool entry

### Accounts

- `GET /api/accounts` - List all accounts
- `POST /api/accounts` - Create a new account
- `GET /api/accounts/:id` - Read a single account
- `PUT /api/accounts/:id` - Update an account
- `DELETE /api/accounts/:id` - Delete an account
- `POST /api/accounts/:providerId/resolveCredential` - Resolve credential

### Snapshots

- `GET /api/snapshots` - List all snapshots
- `POST /api/snapshots` - Create a new snapshot
- `POST /api/snapshots/:id/restore` - Restore a snapshot
- `DELETE /api/snapshots/:id` - Delete a snapshot

## OllaSurf (:11400)

- `GET /health` - Health check
- `POST /v1/chat/completions` - OpenAI-compatible chat completions proxy

## OllaClass (:11401)

- `GET /health` - Health check
- `POST /v1/systemone` - Jev-style classifier proxy to tev1
