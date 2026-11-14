# API Endpoints

This file is the single canonical list of OllaSieve API endpoints. Every route mounted by the three core components must appear here; a test compares the mounted routes against this list and fails on any mismatch. Operation ids match the OpenAPI 3.1 document served at `/api/openapi.json`.

| Method | Path                                          | Core component | Handler module           | Operation id                   |
| ------ | --------------------------------------------- | -------------- | ------------------------ | ------------------------------ |
| GET    | `/health`                                     | OllaSurf       | `backend/surf/app.js`    | `getSurfHealth`                |
| POST   | `/v1/chat/completions`                        | OllaSurf       | `backend/surf/app.js`    | `postSurfChatCompletion`       |
| GET    | `/health`                                     | OllaClass      | `backend/class/app.js`   | `getClassHealth`               |
| POST   | `/v1/systemone`                               | OllaClass      | `backend/class/app.js`   | `postClassSystemOne`           |
| GET    | `/api/health`                                 | Gateway        | `backend/gateway/app.js` | `getGatewayHealth`             |
| GET    | `/api/token`                                  | Gateway        | `backend/gateway/app.js` | `getGatewayToken`              |
| GET    | `/api/status`                                 | Gateway        | `backend/gateway/app.js` | `getGatewayStatus`             |
| POST   | `/api/components/:id/start`                   | Gateway        | `backend/gateway/app.js` | `postGatewayComponentStart`    |
| POST   | `/api/components/:id/stop`                    | Gateway        | `backend/gateway/app.js` | `postGatewayComponentStop`     |
| GET    | `/api/settings`                               | Gateway        | `backend/gateway/app.js` | `getGatewaySettings`           |
| PUT    | `/api/settings`                               | Gateway        | `backend/gateway/app.js` | `putGatewaySettings`           |
| GET    | `/api/usage`                                  | Gateway        | `backend/gateway/app.js` | `getGatewayUsage`              |
| GET    | `/api/usage/:account/models`                  | Gateway        | `backend/gateway/app.js` | `getGatewayUsageModels`        |
| GET    | `/api/stats/:component`                       | Gateway        | `backend/gateway/app.js` | `getGatewayStats`              |
| GET    | `/api/logs`                                   | Gateway        | `backend/gateway/app.js` | `getGatewayLogs`               |
| GET    | `/api/logs/stream`                            | Gateway        | `backend/gateway/app.js` | `getGatewayLogStream`          |
| GET    | `/api/pull/preview`                           | Gateway        | `backend/gateway/app.js` | `getGatewayPullPreview`        |
| POST   | `/api/pull`                                   | Gateway        | `backend/gateway/app.js` | `postGatewayPull`              |
| GET    | `/api/sounds`                                 | Gateway        | `backend/gateway/app.js` | `getGatewaySounds`             |
| GET    | `/api/openapi.json`                           | Gateway        | `backend/gateway/app.js` | `getGatewayOpenApi`            |
| GET    | `/api/docs`                                   | Gateway        | `backend/gateway/app.js` | `getGatewayDocs`               |
| GET    | `/api/snapshots`                              | Gateway        | `backend/gateway/app.js` | `getGatewaySnapshots`          |
| POST   | `/api/snapshots`                              | Gateway        | `backend/gateway/app.js` | `postGatewaySnapshot`          |
| POST   | `/api/snapshots/:id/restore`                  | Gateway        | `backend/gateway/app.js` | `postGatewaySnapshotRestore`   |
| DELETE | `/api/snapshots/:id`                          | Gateway        | `backend/gateway/app.js` | `deleteGatewaySnapshot`        |
| GET    | `/api/accounts`                               | Gateway        | `backend/gateway/app.js` | `getGatewayAccounts`           |
| POST   | `/api/accounts`                               | Gateway        | `backend/gateway/app.js` | `postGatewayAccount`           |
| GET    | `/api/accounts/:id`                           | Gateway        | `backend/gateway/app.js` | `getGatewayAccount`            |
| PUT    | `/api/accounts/:id`                           | Gateway        | `backend/gateway/app.js` | `putGatewayAccount`            |
| DELETE | `/api/accounts/:id`                           | Gateway        | `backend/gateway/app.js` | `deleteGatewayAccount`         |
| POST   | `/api/accounts/:providerId/resolveCredential` | Gateway        | `backend/gateway/app.js` | `postGatewayResolveCredential` |
| GET    | `/api/providers`                              | Gateway        | `backend/gateway/app.js` | `getGatewayProviders`           |
| GET    | `/api/providers/:id`                          | Gateway        | `backend/gateway/app.js` | `getGatewayProvider`            |
| GET    | `/api/pools`                                  | Gateway        | `backend/gateway/app.js` | `getGatewayPools`              |
| POST   | `/api/pools`                                  | Gateway        | `backend/gateway/app.js` | `postGatewayPool`              |
| PUT    | `/api/pools/:id`                              | Gateway        | `backend/gateway/app.js` | `putGatewayPool`               |
| DELETE | `/api/pools/:id`                              | Gateway        | `backend/gateway/app.js` | `deleteGatewayPool`            |

In the OpenAPI document the two component health routes are namespaced as `/surf/health` and `/class/health`, because both components mount `/health` on their own port; the table lists the real mount.

Static routes are not part of the JSON API and are not listed: `GET /` serves the built frontend, `GET /assets/*` serves the bundle, `GET /assets/sounds/*` serves sound files, and the SPA fallback serves `index.html` for client routes.

Authentication: every mutation above requires the gateway token (`x-gateway-token` or `Authorization: Bearer`) and a loopback `Origin`. Reads stay open on loopback.
