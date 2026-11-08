/*
  ESLint flat config: adapted from Linkedin-purge/eslint.config.js for
  OllaSieve's mixed codebase.

  Backend stays CommonJS (require) in backend/tests/tools/root .js files;
  frontend React will be ESM (.mjs/.jsx/.tsx). The base below lints like
  Linkedin-purge (recommended rules, Node + browser globals, Prettier
  compatible), but then splits sourceType so each side parses correctly.

  Flat config syntax is CommonJS (module.exports) because OllaSieve's
  package.json has no "type": "module". ESLint 9+ loads eslint.config.js
  in the package's module system, so ESM import syntax would not parse.
*/
const js = require("@eslint/js");
const prettier = require("eslint-config-prettier");
const globals = require("globals");

const EXT = "{js,mjs,cjs,jsx,tsx,ts}";
const SOURCE_FILES = [
  `backend/**/*.${EXT}`,
  `client/**/*.${EXT}`,
  `frontend/**/*.${EXT}`,
  `web/**/*.${EXT}`,
  `app/**/*.${EXT}`,
  `tests/**/*.${EXT}`,
  `tools/**/*.${EXT}`,
  `scripts/*.${EXT}`,
  `*.${EXT}`,
];

module.exports = [
  {
    ignores: [
      "frontend/dist/**",
      "frontend/node_modules/**",
      "node_modules/**",
    ],
  },
  // Backend: CommonJS first. Everything below that is not frontend ESM
  // parses as CommonJS so require/module.exports work without conversion.
  {
    files: SOURCE_FILES,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.node, ...globals.browser },
    },
  },
  // Frontend: React ESM (.mjs/.jsx/.tsx/.ts) parses as modules.
  {
    files: [
      `client/**/*.${EXT}`,
      `frontend/**/*.${EXT}`,
      `web/**/*.${EXT}`,
      `app/**/*.${EXT}`,
      "**/*.mjs",
      "**/*.jsx",
      "**/*.tsx",
      "**/*.ts",
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.node, ...globals.browser },
    },
  },
  // Callers/tests that are ESM-style helper files still under backend/tests
  // (future React helpers, tool scripts) also parse as modules.
  {
    files: ["**/*.mjs"],
    languageOptions: { sourceType: "module" },
  },
  {
    files: ["**/*.cjs"],
    languageOptions: { sourceType: "commonjs" },
  },
  js.configs.recommended,
  prettier,
  // OllaSieve's existing .eslintrc.json allowed `_`-prefixed unused vars and
  // unused catch params (ESLint 8 default caughtErrors:"none"). Carry that
  // intent into the flat config so the import does not break prior code.
  {
    files: SOURCE_FILES,
    rules: {
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrors: "none",
        },
      ],
    },
  },
];
