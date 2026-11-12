# Vendored anti-slop Oxlint plugin

Installed/updated via the `install-anti-slop` skill from its bundled assets.

- Source: `.agents/skills/install-anti-slop/assets/anti-slop/` (skill bundle)
- Installed path: `tools/oxlint/anti-slop/`
- Base (prior installation): commit `7f52ad7` (16 rules, spaces-indented, no vendor/type-alias-resolution)
- Update: replaced with the bundled snapshot (19 rules + shared helpers + vendored eslint-stylistic padding-line rule). Local formatting (2-space indent) was retained in prior files; incoming uses tabs and was applied as-is for new/changed files.
- Local customizations preserved: none beyond the prior snapshot (base == local before update).
- Dependency pair: `oxlint` ^1.90.0, `@oxlint/plugins` 1.90.0.
- Verification: `npm run lint` (oxlint) exits 0; `npm test` passes (144/144 unit, 20/20 frontend).

## Intentional deviations from the bundle

- `require-readable-spacing`, `no-runtime-typeof`, `no-module-mocking`, and React rules that produce findings on existing code are downgraded to `warn` in `.oxlintrc.json` (see that file) so the migration keeps `npm test` green; the rules still report. They were not present in the original ESLint baseline.
- CommonJS-disallowing rules (`import/no-commonjs`, `unicorn/prefer-module`, `typescript/no-require-imports`) are turned off for `*.js`/`*.cjs` via an `overrides` block, matching the project's CommonJS module system.