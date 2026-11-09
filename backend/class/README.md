# OllaClass

This is the classifier component of OllaSieve, handling HTTP requests on port :11401. It provides a thin HTTP adapter over the deep classification module, exposing only the /health and /v1/systemone endpoints.

## Key Responsibilities

- Classify prompts via the deep classifier module
- Handle HTTP concerns: parsing, validation, status mapping, logging
- Maintain the single-process architecture with in-process server management

## API Endpoints

See [docs/api/endpoints.md](docs/api/endpoints.md) for the complete list of endpoints.
