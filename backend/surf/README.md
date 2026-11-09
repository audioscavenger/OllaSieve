# OllaSurf

This is the surf-server component of OllaSieve, handling HTTP requests on port :11400. It provides the OllaSurf proxy with OpenAI-compatible endpoints, routing through pools, handling exhaustion and fallback logic, and returning out-of-band breach responses.

## Key Responsibilities

- Proxy HTTP requests to OllaClass for classification
- Route requests through pool ranking
- Record usage and enforce exhaustion/fallback
- Return structured breach responses for cap violations

## API Endpoints

See [docs/api/endpoints.md](docs/api/endpoints.md) for the complete list of endpoints.
