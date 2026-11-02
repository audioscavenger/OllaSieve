# OpenCode sub-agent (swarm) request identification

Research date: 2026-11-01. Target: OllaSieve OllaSurf gateway on :11400.

## Summary

OpenCode marks a sub-agent (child session) provider request with an HTTP header
that carries the parent session id. A main-thread request does not carry this
header.

## (a) Signals found

1. `x-opencode-parent-session-id` (request header)
   - Present only when the request is made on behalf of a session whose
     `parent_id` is set (a sub-agent session).
   - Value is the parent (main-thread) session id.
   - Observed in OpenCode 2.2.2 provider request builder.

2. `x-parent-session-id` (request header)
   - Redundant duplicate of the same parent session id, sent in the same
     request. Either header is sufficient.

3. OpenCode session store (`session_v2.parent_id`)
   - Sub-agent sessions (agents such as `general`, `explore`) have a non-null
     `parent_id` pointing at the main session. Main-thread sessions have
     `parent_id = NULL`.
   - Agent mode is also recorded (`agent` column), but the DB is not on the
     request path for OllaSieve.

4. Related headers always present (not distinguishing by themselves):
   - `x-opencode-session-id` / `x-opencode-session` / `x-session-id` /
     `x-session-affinity` identify the current (child) session.
   - `x-opencode-project`, `x-opencode-client`, `User-Agent`.

## (b) Reliability

- High for OpenCode 2.2.2: the parent-session header is emitted by the core
  request builder whenever `session.parentID` is set, so it cannot be omitted
  by a normal sub-agent call.
- Version-sensitive: header names or emission could change in a future
  OpenCode release. Treat absence as "unknown", not as "main thread", when
  running against an untested version.
- Does not require DB access or session correlation on the OllaSieve side.
- OpenChamber does not add its own marker; it drives OpenCode, so the same
  header reaches :11400.

## (c) Recommended identification strategy for OllaSieve

In the OllaSurf request handler, read headers case-insensitively:

- If `x-opencode-parent-session-id` or `x-parent-session-id` is present and
  non-empty, classify the request as swarm/sub-agent.
- Otherwise classify as main-thread.
- Optionally cache the child session id (`x-opencode-session-id`) to parent
  mapping for logging and for the dashboard, but the header itself is the
  signal.

## (d) Fallback if no signal exists

If the header is absent (older OpenCode, a direct client, or a renamed
header), there is no reliable in-band signal. Use one of:

1. Dedicated virtual model: expose `ollasurf/swarm` and have swarm callers
   select it explicitly; classify by model name.
2. Settings toggle / request header: configure sub-agent agents in
   `opencode.jsonc` with `request.headers` (OpenCode applies per-agent
   request overlays) injecting `X-OllaSieve-Swarm: 1`, and have OllaSieve
   read that header.
3. Conservative default: treat unknown requests as main-thread and require an
   explicit marker for swarm routing.

Recommended: combine (2) as a belt-and-braces fallback alongside the
parent-session header, because (2) is version-independent and explicit.
