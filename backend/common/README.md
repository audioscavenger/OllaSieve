# Common Components

Shared components used across backend modules.

## Components

- logger.js: Structured logging with JSONL output
- log-buffer.js: Bounded in-memory event buffer and header redaction for the live logger
- config.js: Configuration loading and validation
- db.js: SQLite database management with one file per entity
- request-log.js: HTTP request logging middleware
- adapter.js: Provider adapter seam with Mock and Real implementations

Endpoints are catalogued in [docs/api/endpoints.md](../../docs/api/endpoints.md).
