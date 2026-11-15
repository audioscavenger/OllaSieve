/*
 * src/config.js - Configuration loading and validation for OllaSieve.
 *
 * Loads ollasieve.config.json from the working directory (or a path given
 * via OLLASIEVE_CONFIG env var), applies env-var overrides for secrets
 * (secrets are referenced by env var *name* in the config, never stored
 * in the file), and validates required fields.
 *
 * Dependency graph:
 *   index.js -> loadConfig()  -> deepMerge(DEFAULT_CONFIG, raw)
 *
 * This is the rebuild entry (see docs/adr/0001-gateway-rebuild.md). The
 * OllaSurf tiers, task pools, gateway settings and per-entity storage are
 * added back against docs/project/gateway-page.md as those pieces land; for
 * now the config carries the server ports, the classifier block and storage,
 * which is all the kept OllaClass lineage needs.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");

/**
 * Default configuration. A user's ollasieve.config.json is deep-merged into
 * this (user values win). Fields:
 * - server: host + ports (surf=11400, class=11401, gateway=9091)
 * - storage: dbPath, retentionDays, purgeOptions
 * - class: tev1Endpoint, categories, confidenceThreshold
 *
 * OllaSurf pools, ranked models and gateway settings are planned (see
 * docs/project/gateway-page.md) and not validated here yet.
 *
 * @constant {object}
 */
const DEFAULT_CONFIG = {
  version: 1,
  server: {
    host: "127.0.0.1",
    surfPort: 11400,
    classPort: 11401,
    gatewayPort: 9091,
  },
  storage: {
    dbPath: "./data/ollasieve.db",
    retentionDays: null,
    purgeOptions: [7, 30, 90, 365],
  },
  logging: {
    // 0 means auto-detect (process.stdout.columns, fallback 80).
    // Positive value fixes the log truncation width in columns.
    width: 0,
  },
  opencode: {
    // Path to the OpenCode SQLite database (locked while OpenCode runs; copied before read).
    dbPath: path.join(os.homedir(), ".local", "share", "opencode", "opencode.db"),
    // Path to the OpenCode JSONC config (provider definitions).
    configPath: path.join(os.homedir(), ".config", "opencode", "opencode.jsonc"),
  },
  class: {
    enabled: true,
    tev1Endpoint: "http://127.0.0.1:11433/v1/systemone",
    tev1Model: "tev1:0.8b",
    categories: ["trivial", "research", "implement", "hard_reasoning"],
    confidenceThreshold: 0.6,
    fallbackCategory: "implement",
    promptWrapping: "jev-style",
    // Warm-up keeps the local model loaded so the first real request is warm.
    // The default interval sits under Ollama's 5-minute idle unload window.
    warmupEnabled: true,
    warmupIntervalMs: 240000,
  },
};

/**
 * Validates a TCP port value. Valid ports are integers within 1..65535.
 *
 * @param {number} port - Port value to check.
 * @param {string} fieldName - Config field name used in error messages.
 * @returns {string[]} Array of error strings (empty when valid).
 */
function validatePort(port, fieldName) {
  const errors = [];

  if (
    typeof port !== "number" ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    errors.push(`${fieldName} must be a number between 1 and 65535`);
  }

  return errors;
}

/**
 * Validates a config object's structural integrity.
 * Checks version, server ports, storage dbPath and the classifier block so
 * startup fails fast with actionable error messages on misconfiguration.
 *
 * @param {object} config - Config object to validate.
 * @returns {string[]} Array of validation error messages (empty if valid).
 */
function validate(config) {
  const errors = [];

  if (!config || typeof config !== "object") {
    errors.push("Config must be an object");

    return errors;
  }

  if (config.version !== 1) errors.push("version must be 1");

  if (!config.server || typeof config.server !== "object")
    errors.push("server section required");
  else {
    errors.push(...validatePort(config.server.surfPort, "server.surfPort"));
    errors.push(...validatePort(config.server.classPort, "server.classPort"));
    errors.push(
      ...validatePort(config.server.gatewayPort, "server.gatewayPort")
    );
  }

  if (!config.storage || typeof config.storage !== "object")
    errors.push("storage section required");
  else if (
    typeof config.storage.dbPath !== "string" ||
    config.storage.dbPath.trim() === ""
  ) {
    errors.push("storage.dbPath must be a non-empty string");
  }

  if (
    config.logging !== undefined &&
    (typeof config.logging !== "object" ||
      typeof config.logging.width !== "number" ||
      config.logging.width < 0)
  ) {
    errors.push(
      "logging.width must be a non-negative number (0 = auto-detect)"
    );
  }

  if (config.class && typeof config.class === "object") {
    if (
      config.class.warmupIntervalMs !== undefined &&
      (typeof config.class.warmupIntervalMs !== "number" ||
        config.class.warmupIntervalMs <= 0)
    ) {
      errors.push("class.warmupIntervalMs must be a positive number");
    }
  }

  return errors;
}

/**
 * Loads + validates configuration.
 *
 * Search order for the config file:
 *   1. Explicit path argument (if provided)
 *   2. OLLASIEVE_CONFIG env var
 *   3. ./ollasieve.config.json in cwd
 *
 * If the file is missing, DEFAULT_CONFIG is used.
 *
 * @param {string} [configPath] - Optional explicit path to config file.
 * @returns {object} Resolved + validated configuration object.
 * @throws {Error} If validation fails.
 */
function loadConfig(configPath) {
  const resolvedPath =
    configPath ||
    process.env.OLLASIEVE_CONFIG ||
    path.join(process.cwd(), "ollasieve.config.json");

  let raw = {};

  if (fs.existsSync(resolvedPath)) {
    const text = fs.readFileSync(resolvedPath, "utf8");
    raw = JSON.parse(text);
  }

  // Deep merge with defaults (copy defaults so we don't mutate the singleton)
  const config = deepMerge(JSON.parse(JSON.stringify(DEFAULT_CONFIG)), raw);

  // Validate against the schema
  const errors = validate(config);

  if (errors.length > 0) {
    throw new Error("Config validation failed: " + errors.join("; "));
  }

  // Resolve dbPath relative to config file location (or cwd)
  const configDir = path.dirname(path.resolve(resolvedPath));

  if (
    config.storage &&
    config.storage.dbPath &&
    !path.isAbsolute(config.storage.dbPath)
  ) {
    config.storage.dbPath = path.resolve(configDir, config.storage.dbPath);
  }

  return config;
}

/**
 * Recursively deep-merges source into target (target mutated + returned).
 * Arrays and primitives are replaced; plain objects are merged recursively.
 *
 * @param {object} target - Base object (mutated).
 * @param {object} source - Overlay object.
 * @returns {object} The merged target.
 */
function deepMerge(target, source) {
  if (!source || typeof source !== "object") return target;

  for (const key of Object.keys(source)) {
    if (
      source[key] &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key]) &&
      target[key] &&
      typeof target[key] === "object" &&
      !Array.isArray(target[key])
    ) {
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }

  return target;
}

/**
 * Resolves an env var by name. Used by the credential resolver for provider
 * apiKeyEnv fields where the config stores the *name* of the env var rather
 * than the secret value itself.
 *
 * @param {string} name - Environment variable name.
 * @returns {string|null} Resolved env value, or null if unset.
 */
function resolveEnv(name) {
  return process.env[name] || null;
}

module.exports = {
  loadConfig,
  validate,
  DEFAULT_CONFIG,
  resolveEnv,
};
