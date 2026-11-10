# OpenAPI Tooling Comparison for OllaSieve CommonJS Backend

## Overview

This document compares four approaches for documenting and generating OpenAPI contracts for the OllaSieve CommonJS Node backend. The goal is to select the best approach that satisfies:

1. JSDoc input/output per endpoint
2. Generated contract (OpenAPI 3.1)
3. UI inside the Gateway (Scalar UI)

## Approaches

### 1. OpenAPI 3.1 via JSDoc annotations + Scalar UI

**Description**: Define endpoints using JSDoc comments (e.g., `@openapi` or custom JSDoc tags) and generate a contract via Scalar UI (a visual OpenAPI editor).

**Pros**:

- Endpoints are documented directly in the source code via JSDoc
- Scalar UI provides an interactive contract editor for the Gateway
- No external schema files to maintain; contract is generated from code
- Works well with CommonJS Express apps (like OllaSieve's `gateway-server.js`)
- Changes to endpoints automatically update the contract

**Cons**:

- Requires a Scalar UI instance to render the interactive contract
- JSDoc must be carefully structured to map to OpenAPI 3.1
- Scalar UI is a separate tool; integration requires additional setup

**Suitability for OllaSieve**:

- OllaSieve uses Express apps (`gateway-server.js`, `surf-server.js`, `class-server.js`)
- The codebase already uses JSDoc-style comments (e.g., `/** ... */` blocks)
- Scalar UI can be embedded in the Gateway frontend or served as a separate UI

### 2. swagger-jsdoc

**Description**: Use `swagger-jsdoc` to parse JSDoc comments and generate an OpenAPI 3.1 spec at build time.

**Pros**:

- Simple integration: `swagger-jsdoc` reads JSDoc from source and outputs `swagger.json`
- Well-established, widely used in the Node ecosystem
- Generates a contract that can be consumed by clients
- Works with CommonJS Express apps

**Cons**:

- The contract is generated at build time, not live from code
- Requires a separate step to regenerate the spec when JSDoc changes
- Scalar UI integration is not native; would need additional tooling
- Less dynamic: the contract is static after generation

### 3. hand-maintained openapi.yaml

**Description**: Maintain a manually written OpenAPI 3.1 YAML file (`openapi.yaml`) that is kept in sync with the codebase.

**Pros**:

- Full control over the contract format
- Easy to review and modify manually
- No build step required for the contract
- Can be version-controlled alongside code

**Cons**:

- Must be manually kept in sync with code changes (risk of drift)
- No automatic generation from JSDoc
- Scalar UI integration requires additional setup (need to import the YAML)
- Not as developer-friendly for onboarding new contributors

### 4. Generated schema from code

**Description**: Use a code-to-schema generator (e.g., `openapi-generator` or `swagger-codegen`) to produce an OpenAPI spec from source code annotations or TypeScript definitions.

**Pros**:

- Fully automated: schema is generated from source, ensuring consistency
- No manual maintenance of the contract
- Can be regenerated when code changes
- Works well with TypeScript; OllaSieve could add TypeScript for this

**Cons**:

- Requires a build step to generate the schema
- May need additional configuration to map internal code structures to OpenAPI types
- Scalar UI integration still requires importing the generated YAML
- Less flexible for per-endpoint JSDoc input (schema is derived from code structure)

## Recommendation

**Best choice: OpenAPI 3.1 via JSDoc annotations + Scalar UI**

**Rationale**:

1. **JSDoc input/output**: OllaSieve already uses JSDoc-style comments in its Express route handlers (e.g., `gateway-server.js`, `surf-server.js`, `class-server.js`). This approach leverages existing code structure.
2. **Generated contract**: Scalar UI can be used to render an interactive contract directly in the Gateway frontend, satisfying the requirement for a UI inside the Gateway.
3. **Maintainability**: The contract is derived from the code, so it stays in sync with endpoint changes. This is particularly valuable for a CommonJS backend where endpoints are defined in route handlers.
4. **Developer experience**: Contributors can add documentation by writing JSDoc comments, and the contract is automatically updated.

**Implementation plan**:

- Add JSDoc OpenAPI annotations to each route handler (e.g., using a custom tag like `@openapi` or standard JSDoc with `@swagger`)
- Set up Scalar UI in the Gateway frontend (or as a separate UI component) to render the generated contract
- Configure the build process to regenerate the contract from JSDoc when code changes
- Use the existing `gateway-server.js` as the primary entry point for the contract UI

## Sources

- OllaSieve backend code: `backend/gateway-server.js`, `backend/surf-server.js`, `backend/class-server.js` (Express route handlers with endpoint definitions)
- JSDoc best practices: Standard JSDoc documentation patterns used throughout the codebase
- Scalar UI: https://scalar-ui.com/ (open-source OpenAPI editor)
- swagger-jsdoc: https://swagger.io/swagger-jsdoc/
- openapi-generator: https://github.com/openapitools/openapi-generator

## References

1. OllaSieve backend source files (`gateway-server.js`, `surf-server.js`, `class-server.js`) - contain Express route handlers that define API endpoints.
2. JSDoc documentation patterns used in the codebase (e.g., route handlers with `@param`, `@returns`, `@requestBody`).
3. Scalar UI for interactive OpenAPI contract editing.
4. swagger-jsdoc for generating OpenAPI specs from JSDoc.
5. openapi-generator for code-to-schema conversion.

## Conclusion

For OllaSieve's CommonJS Node backend, the **JSDoc + Scalar UI** approach is the most suitable because it leverages existing JSDoc patterns, provides an interactive contract UI within the Gateway, and ensures the contract stays in sync with the code. This approach aligns with the project's existing architecture and developer workflow.
