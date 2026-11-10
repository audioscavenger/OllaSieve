# Practical Anti-Slop Code Quality Rules for Vanilla JavaScript + React + Vite + Tailwind Projects

This document catalogues practical anti-slop and code quality rules that specifically apply to vanilla JavaScript + React + Vite + Tailwind projects (such as OllaSieve). It distinguishes rules that **avoid false positives** (especially runtime `typeof` checks) from those that **catch genuine code smells and slop patterns** in JS/JSX.

The intent is not to impose a strict template but to document patterns that, when violated, indicate AI-generated or low-signal code, and to provide guardrails that can be incrementally adopted in CI (start as warnings, promote to errors).

---

## Guiding Principles

| Principle | Rationale |
|---|---|
| **Parse at I/O boundaries, not in the middle** | Runtime `typeof` checks on unparsed external values narrow a representation without establishing its contract. Decode/parse at the boundary (fetch wrapper, form handler, event handler entry point), then branch on the domain value. This avoids the false-positive problem where `typeof x === "string"` is true but the string is actually garbage/unvalidated input. |
| **Prefer named/domain types over bare `object`, `any`, `unknown`** | Broad type signatures hide what a function actually requires. Use explicit domain types (e.g., `ComponentProps<...>`, `FetchResponse`, `FormData`) or a `zod`/`yup` schema at the boundary. |
| **Model dynamic dispatch behind interfaces, not `Reflect`** | `Reflect.apply` and similar metaprogramming bypass ordinary typed function calls and make static analysis impossible. Prefer named function calls or a small dispatch table. |
| **Keep effects scoped to synchronization, not derivation** | `useEffect` should handle side effects (subscriptions, timers, DOM mutations). Derived values belong in render logic, `useMemo`, or `useRef`. Pulling non-reactive logic into effects creates stale closures and superfluous re-renders. |
| **Class components are avoided in new code** | Function components with hooks replace class syntax. Class patterns often indicate older codebases or unnecessary complexity (constructor state, `this` binding, lifecycle methods). |
| **Tailwind class composition uses `cn`/`tailwind-merge`** | Arbitrary class string concatenation (`className={"bg-" + color}`) makes it hard for Tailwind JIT to eliminate unused styles and creates hard-to-debug specificity conflicts. Use the `cn` utility (`clsx` + `tailwind-merge`) for conditional class composition. |
| **Vite/ESM: no `process.env` in client code** | Vite replaces `process.env` with `import.meta.env` at the build level. Raw `process.env` in client bundles leaks node-specific env handling and often fails at runtime. Use `import.meta.env.VITE_X` instead. |
| **Routing uses browser history, not hash** | `HashRouter` adds `#!` to URLs and is a signal of older SPA patterns. Use `createBrowserRouter` / `RouterProvider` with history routing and a `index.html` fallback on the server. |

---

## Rules Catalogue

Each rule lists: description, why it matters, the anti-slop pattern it catches (and why it avoids false positives), and how to adopt it in the existing OllaSieve stack.

### `no-runtime-typeof` - Disallow runtime `typeof` checks on unparsed values

- **What it catches:** `typeof x === "..."` on a value that has not been parsed/validated at an I/O boundary.
- **Why it matters:** `typeof` on untrusted input is a *representation-level* check. The value may be a string, but it could be an unexpected format, injection payload, or malformed data. Branching on `typeof` without first decoding/validating encourages latent bugs when the API contract changes.
- **False positive avoidance:** The rule allows `typeof` inside TypeScript type guards (`isThisAShape(x) where x is Shape`) and on values that have clearly been parsed/validated earlier. In OllaSieve's `api.mjs`, the `request` wrapper already parses `res.json()` before returning, so downstream `typeof` checks on the returned body are acceptable.
- **Adoption in OllaSieve:** Already implemented in `tools/oxlint/anti-slop/rules/no-runtime-typeof.ts` and enabled in `oxlint.antislop.config.ts`. Keep as **error** in CI; existing code can be reviewed and either parsed at the boundary or silenced with a comment.

### `no-object-parameters` - Disallow broad `object` type on function inputs

- **What it catches:** A function parameter typed as `object` (or a type alias that resolves to `object`), meaning the caller can pass *any* object shape.
- **Why it matters:** `object` is the broadest possible type in TypeScript/JavaScript. A function accepting `object` accepts `{ anything: any }`, losing all call-site information. This pattern often appears when AI-generated code copies a type signature without understanding the domain.
- **False positive avoidance:** The rule uses `lexicalTypeParameterNames` to resolve type aliases defined in the same module. If a parameter has a meaningful owner-provided type (e.g., `ApiResponse`, `ComponentProps`), it will resolve to something other than `object` and not trigger.
- **Adoption in OllaSieve:** Already part of the oxlint anti-slop plugin. Review the `api.mjs` functions - many accept `body` with no type annotation. Adding JSDoc `@param` types or a Zod schema at the boundary will bring these into compliance.

### `no-unknown-parameters` - Disallow `unknown` inputs except explicitly named `cause`

- **What it catches:** A function parameter typed as `unknown` that is not the explicit `cause` error-enrichment parameter.
- **Why it matters:** `unknown` is TypeScript's safe counterpart of `any`. Code that propagates `unknown` without narrowing forces the caller to do exhaustive type guards, and in practice developers often skip the narrowing, rendering the check useless. The only acceptable `unknown` parameter is one whose name is `cause` and whose purpose is error-cause enrichment.
- **False positive avoidance:** The rule specifically skips parameters named `cause`. If your codebase has a legitimate pattern of passing `unknown` through a pipeline (e.g., Express middleware), rename it to something other than `cause` and add a type annotation instead.
- **Adoption in OllaSieve:** Not currently enabled. Review hook and service function signatures - the `usePoll` hook's `loader` parameter has no type annotation, which is acceptable for a functional parameter, but any `unknown`-typed parameters should be either named `cause` or given a proper domain type.

### `no-chained-type-assertions` - Disallow `as any as string` / chained `as` casts

- **What it catches:** Multiple consecutive `as` type assertions, e.g., `value as any as string` or `x as unknown as number`.
- **Why it matters:** Chained assertions indicate the developer cannot describe the value's shape with a single type. Each `as` strips type information, making it impossible for the type system or a linter to verify correctness. This is a hallmark of AI-generated code that copies type syntax without understanding it.
- **Adoption in OllaSieve:** Not currently enabled. Check JSX expressions and service return paths. In `api.mjs`, most returns are untyped JavaScript objects; if TypeScript is added later, this rule will catch inappropriate casting patterns early.

### `no-reflect-apply` - Disallow `Reflect.apply()`

- **What it catches:** `Reflect.apply(target, thisArg, args)` calls.
- **Why it matters:** `Reflect.apply` is a metaprogramming construct that bypasses ordinary function call semantics. It makes it impossible for a type checker or linter to verify the callee's signature, and it's rarely needed in production code (usually a sign of over-engineering or porting patterns from languages that rely on reflection for dispatch).
- **Adoption in OllaSieve:** Already enabled in `oxlint.antislop.config.ts`. No `Reflect.apply` calls exist in the current codebase, but keeping the rule active prevents future addition.

### `no-reflect-get` - Disallow `Reflect.get()`

- **What it catches:** `Reflect.get(target, prop, receiver)` calls.
- **Why it matters:** Like `Reflect.apply`, `Reflect.get` is metaprogramming that intercepts property access behind the type system's back. It's useful for polyfills or specialized frameworks but in application code it typically signals either a debugging aid that should be removed or a pattern that would be better expressed as a plain property access.
- **Adoption in OllaSieve:** Enabled in the oxlint config. No occurrences in the codebase; keep as a guardrail.

### `no-shape-in-symbol-names` - Disallow shape-related terms in symbol/var names

- **What it catches:** Variable/symbol names that imply an object shape (e.g., `userObj`, `dataDict`, `configMap`).
- **Why it matters:** Names like `obj`, `dict`, `map`, or `cfg` in variable names are a code smell: they suggest the variable holds a structure without describing *what* structure. Over time these names drift from the actual shape, and readers waste mental cycles reverse-engineering the shape from usage.
- **Adoption in OllaSieve:** Enabled in the oxlint config. Review component vars - e.g., `components` in `Shell.jsx` is fine (it's an array, not a shape), but `eventObj` or `respObj` would trigger. Rename to `events` or `response` for clarity.

### `no-widen-then-assert` - Disallow value widening then narrowing assertion

- **What it catches:** A value that is widened (e.g., to `any`, `unknown`, or a broader union) and then immediately narrowed with a type assertion or `typeof` check.
- **Why it matters:** This pattern often appears when AI-generated code "fixes" a type error by adding `as any` or `as unknown`, then immediately re-narrows the type. It defeats the purpose of the type system and masks real issues (the value may not actually match the narrow type).
- **Adoption in OllaSieve:** Enabled in the oxlint config. Watch for patterns like `const x = someValue as unknown as MyType` in new code.

### `no-conditional-empty-object-spread` - Disallow conditional empty-object-spread patterns

- **What it catches:** `cond ? { ... } : {}` or `cond && { ... }` where the result is used as an object literal.
- **Why it matters:** This pattern is a hallmark of AI-generated code that copies object spread syntax without thinking about the runtime result. When `cond` is false, the result is literally `{}`, which is often a no-op but can also mask missing keys or create objects with different shapes depending on the branch. Prefer `cond ? { ... } : null` / optional chaining, or restructure the logic so the spread always has a meaningful shape.
- **False positive avoidance:** The rule only fires when the spread result is actually used as an object (assigned to a variable, passed as prop, etc.). Plain `cond && { ... }` that's used for side effects or is discarded is not flagged.
- **Adoption in OllaSieve:** Not currently enabled. Check page components for patterns like `showModal ? { ... } : {}`. Replace with `showModal ? { ... } : null` and handle null in the consumer.

### `no-unknown-returns` - Disallow unspecified `unknown` return types

- **What it catches:** Functions whose inferred return type is `unknown` (or `any`) with no explicit return type annotation or overload.
- **Why it matters:** An `unknown` return type forces the caller into a type-safe corner, but if the function body doesn't actually handle all the cases the type suggests, the contract is broken. Similarly, `any` returns lose all call-site information. Functions should either return a concrete type or explicitly document that the return is unvalidated (in which case the call site must parse/validate).
- **Adoption in OllaSieve:** Not currently enabled. Review `api.mjs` - most functions return `Promise<object>` or `Promise<any>`, which are broadly typed. If TypeScript is adopted, replace with concrete return types or a typed schema.

### `no-known-value-widening` - Disallow widening known/ concrete values to broad types

- **What it catches:** A value that is known/ concrete (e.g., a specific enum member, a parsed JSON object with a known shape) being assigned to a broader type (`any`, `unknown`, `object`).
- **Why it matters:** This is the inverse of `no-object-parameters`: it catches code that deliberately discards type information even when the source is concrete. This frequently happens when AI code copies a generic typing pattern without adapting it to the local domain.
- **Adoption in OllaSieve:** Enabled in the oxlint config. Watch for `const x = knownThing as any` or `const y: object = concreteValue`.

### `no-module-mocking` - Disallow module mocking in production code

- **What it catches:** `jest.mock(...)`, `vi.mock(...)`, or similar mock imports in source (non-test) files.
- **Why it matters:** Mocks in production source files mean the code only works in test environments. This is a strong signal of copy-pasted test scaffolding that was never removed, or of production code that depends on test-only dependencies.
- **False positive avoidance:** The rule only applies to `*.{mjs,js,jsx,ts,tsx}` files outside of `**/__tests__/**` and `**/*.test.*` patterns. Import assertions or dynamic `import()` are not flagged.
- **Adoption in OllaSieve:** Already enabled in `oxlint.antislop.config.ts`. Check the `__tests__` directory - no mocks should leak into `src/`.

### `no-conditional-empty-object-spread` - Disallow conditional empty-object-spread patterns

- **What it catches:** `cond ? { ... } : {}` or `cond && { ... }` where the spread result is used as an object literal.
- **Why it matters:** This pattern is a hallmark of AI-generated code that copies object spread syntax without considering the runtime result. When `cond` is false, the result is literally `{}`, which is often a no-op but can also mask missing keys or create objects with different shapes depending on the branch. Prefer `cond ? { ... } : null` / optional chaining, or restructure the logic so the spread always has a meaningful shape.
- **False positive avoidance:** The rule only fires when the spread result is actually used as an object (assigned to a variable, passed as prop, etc.). Plain `cond && { ... }` that's used for side effects or is discarded is not flagged.
- **Adoption in OllaSieve:** Not currently enabled. Check page components for patterns like `showModal ? { ... } : {}`. Replace with `showModal ? { ... } : null` and handle null in the consumer.

### `no-chained-type-assertions` - Disallow chained `as` type assertions

- **What it catches:** `value as any as string` or multiple consecutive `as` casts.
- **Why it matters:** Chained assertions indicate the developer cannot describe the value's shape with a single type. Each `as` strips type information, making it impossible for the type system or a linter to verify correctness. This is a hallmark of AI-generated code that copies type syntax without understanding it.
- **Adoption in OllaSieve:** Not currently enabled. Check JSX expressions and service return paths. In `api.mjs`, most returns are untyped JavaScript objects; if TypeScript is added later, this rule will catch inappropriate casting patterns early.

### `require-safety-comment-for-type-assertion` - Require a safety comment before `as` assertions

- **What it catches:** `as any`, `as unknown`, or other broad type assertions without a preceding `/** ... */` JSDoc comment explaining why the assertion is safe.
- **Why it matters:** Broad type assertions are a code smell, but sometimes they are necessary (e.g., when integrating with a library that has imperfect types). Requiring a comment forces the developer to consciously decide and document the reason, making the trade-off visible to future maintainers.
- **Adoption in OllaSieve:** Enabled in the oxlint config. When a developer needs to use `as any` or `as unknown`, they must add a JSDoc comment like `/** Safe because the API contract guarantees X shape */` above the assertion. This is a low-friction gate that catches accidental slop.

---

## Incremental Adoption Checklist

The following checklist reflects how the OllaSieve project can adopt these rules incrementally, starting with warnings and promoting to errors as the codebase matures.

| Step | Action | Rationale |
|---|---|---|
| **1** | Run `npm run lint:antislop` on changed files only | Establish a baseline. The oxlint config in `oxlint.antislop.config.ts` already has all rules enabled as **error**. Run locally to see current violations. |
| **2** | Fix false-positive-free violations first (e.g., `Reflect.apply`, `module-mocking`, `no-shape-in-symbol-names`) | These rules rarely have legitimate false positives and give quick wins. |
| **3** | Address `no-runtime-typeof` by reviewing each occurrence: either parse at the I/O boundary or add a deliberate comment | This is the rule the user specifically mentioned avoiding false positives for. The oxlint rule already has `allowInTypeGuards` option; use it if needed. |
| **4** | Replace `object` parameter types with domain-specific types or add JSDoc `@param` | Start with `api.mjs` service functions - they are the I/O boundaries. |
| **5** | Replace `unknown` parameters named anything other than `cause` with proper types | Review hook signatures (`usePoll`, etc.). |
| **6** | Replace conditional empty-object-spread patterns with `null` or restructured logic | Check page components for `showModal ? { ... } : {}`. |
| **7** | Enforce `cn`/`tailwind-merge` for all Tailwind class composition | Check component `className` props. Replace `{`bg-${color}`}` with `cn("bg-gray-...")` + `tailwind-merge`. |
| **8** | Remove `process.env` from client code; switch to `import.meta.env.VITE_*` | Vite already handles this; just ensure no `process.env` slips in. |
| **9** | Enforce function components over class components in new code | Add a comment in `CODING_STANDARDS.md` or a `no-class-components` rule if desired. |
| **10** | Promote all rules from `warn` to `error` in CI once the backlog is cleared | This is the "CI gate" step. New/modified code must pass; existing code can have a grace period. |

---

## False Positive: Runtime `typeof` Checks

The user's concern about runtime `typeof` checks is legitimate and well-understood. Here's the practical guidance for OllaSieve specifically:

### When `typeof` is OK (not flagged)

- After parsing/validating at an I/O boundary. Example: In `api.mjs`, `request()` calls `res.json()` and returns a parsed object. A `typeof check` on the returned body is fine because the contract was established at the fetch boundary.
- Inside a TypeScript type guard: `if (typeof x === "string")` where `x` has already been narrowed by a type predicate.
- On values whose shape is the contract itself (e.g., `typeof payload === "object"` right after `payload = JSON.parse(body)` where the parse is the boundary).

### When `typeof` is a code smell (flagged)

- On a function parameter that has not been validated: `function handle(event) { if (typeof event.data === "string") ... }` - the `event` may be synthetic or malformed.
- On a value fetched from an external source without prior parsing: `const r = await fetch(...); const data = await r.json(); if (typeof data.id === "number") ...` - missing validation of the full shape before branching.
- As a substitute for proper parsing: Using `typeof` to check for `undefined`, `null`, or specific types instead of using `== null`, `!= null`, or a schema validator.

### OllaSieve-specific example

In `frontend/src/services/api.mjs`, the `request` wrapper parses JSON at the boundary:

```js
body = await res.json();  // parse at I/O boundary
if (!res.ok) {
    throw { error: (body && body.error) || "request_failed", detail: body };
}
return body;  // now callers can safely use typeof on returned shape
```

Downstream, callers like `Overview.jsx` use `data.components || []` - the `typeof` check is on a value that has already been decoded. This is **acceptable** under the `no-runtime-typeof` rule.

However, if a new endpoint were added that returns raw strings or mixed types without parsing, the `typeof` check would trigger the rule, and the fix would be to parse/validate at the boundary first, then branch on the domain value.

---

## Related Existing Rules in This Repository

The following anti-slop rules are **already implemented and enabled** in `oxlint.antislop.config.ts`:

| Rule | Status |
|---|---|
| `anti-slop/no-chained-type-assertions` | enabled (error) |
| `anti-slop/no-conditional-empty-object-spread` | enabled (error) |
| `anti-slop/no-known-value-widening` | enabled (error) |
| `anti-slop/no-module-mocking` | enabled (error) |
| `anti-slop/no-object-parameters` | enabled (error) |
| `anti-slop/no-reflect-apply` | enabled (error) |
| `anti-slop/no-reflect-get` | enabled (error) |
| `anti-slop/no-shape-in-symbol-names` | enabled (error) |
| `anti-slop/no-unknown-parameters` | enabled (error) |
| `anti-slop/no-unknown-returns` | enabled (error) |
| `anti-slop/no-unknown-type-aliases` | enabled (error) |
| `anti-slop/no-unsafe-dictionary-type` | enabled (error) |
| `anti-slop/no-widen-then-assert` | enabled (error) |
| `anti-slop/require-safety-comment-for-type-assertion` | enabled (error) |
| `anti-slop/no-runtime-typeof` | enabled (error) |

These rules form the core guardrail. The research document above adds practical context, rationale, and incremental adoption guidance specific to the vanilla JS + React + Vite + Tailwind stack.

---

## References

- [The React Code Review Checklist We Use (Samioda, 2026)](https://samioda.com/en/blog/react-design-review-checklist-performance-accessibility-maintainability)
- [29 React Codebase Red Flags (frontendjoy.substack.com, 2026)](https://frontendjoy.substack.com/p/29-react-codebase-red-flags-from)
- [10 anti-AI slop moves for frontend projects (Evilmartians, 2025)](https://evilmartians.com/chronicles/ten-anti-ai-slop-moves-for-frontend-projects-going-faster-than-humans-can-review)
- [Frontend Specification (HELIX, 2026)](https://documentdrivendx.github.io/helix/)
- [Frontend Stack Blueprint (barrosohub, 2026)](https://github.com/barrosohub/frontend-stack-blueprint)
- [Vite-plugin-react best practices](https://github.com/vitejs/vite-plugin-react)
- [Tailwind CSS v4 migration guide](https://tailwindcss.com/docs/version-4)
- [React Compiler compatibility guidelines](https://react.dev/learn/react-compiler#compatibility)
- OllaSieve codebase: `frontend/src/`, `tools/oxlint/anti-slop/`, `eslint.config.js`, `CODING_STANDARDS.md`