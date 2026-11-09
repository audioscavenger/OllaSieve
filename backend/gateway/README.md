# Gateway

This is the gateway component of OllaSieve, serving the control plane on port :9091. It manages settings, generates gateway tokens, handles authentication, and provides API endpoints for health checks, snapshots, and resource management.

## Key Responsibilities

- Manage gateway settings and token generation
- Enforce token + loopback Origin authentication on mutations
- Provide health checks and snapshot management
- Serve the frontend application

## API Endpoints

See [docs/api/endpoints.md](docs/api/endpoints.md) for the complete list of endpoints.
