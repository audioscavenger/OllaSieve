# Provider Adapters

The adapter seam (ProviderAdapter) defines the contract for provider communication, with two implementations:

## Implementations
- **MockAdapter**: Deterministic test double for unit testing
- **RealAdapter**: Production implementation using global fetch()

## Contract
Subclasses must implement the `call()` method to perform HTTP requests and return:
- status: HTTP status code
- body: parsed response body
- headers: HTTP headers
- usage: usage statistics
- latencyMs: request latency in milliseconds

## Usage
Classes are imported from `./backend/adapters` and used by:
- `classifier.js` for HTTP transport
- `tests/` for unit testing