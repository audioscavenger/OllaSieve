/*
 * backend/gateway/openapi.js - OpenAPI 3.1 document built from JSDoc blocks.
 *
 * swagger-jsdoc scans the three app files (surf, class, gateway) for @openapi
 * annotations and assembles one OpenAPI 3.1 document. The Gateway serves it at
 * /api/openapi.json and renders it with Scalar at /api/docs.
 */

const path = require("path");
const swaggerJsdoc = require("swagger-jsdoc");

/**
 * Builds the OpenAPI 3.1 specification from JSDoc blocks in the app files.
 * @returns {object} OpenAPI 3.1 document.
 */
function buildOpenApiSpec() {
  const definition = {
    openapi: "3.1.0",
    info: {
      title: "OllaSieve API",
      version: "0.3.0",
      description: "OllaSieve control plane and proxy endpoints.",
    },
    servers: [{ url: "http://127.0.0.1:9091" }],
  };

  const options = {
    definition,
    apis: [
      path.join(__dirname, "..", "surf", "app.js"),
      path.join(__dirname, "..", "class", "app.js"),
      path.join(__dirname, "..", "gateway", "app.js"),
    ],
  };

  return swaggerJsdoc(options);
}

module.exports = { buildOpenApiSpec };
