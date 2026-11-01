# MuxLayer patterns worth borrowing

> Superseded premise: this file was written under the assumption that the Gateway page would be server-rendered HTML with native ES modules and no build step. That decision is overridden by `docs/project/gateway-page.md`, which adopts React + Vite. The patterns below (information architecture and visual cues) transfer regardless; the "React machinery does not" line in this introduction no longer holds, and the "Avoid" list item about React is moot. The patterns are still worth borrowing.

Companion screenshot: `docs/research/map-20/muxlayer/dashboard-en.png` (2560x1600 dashboard, MuxLayer main).

Source repo: `https://github.com/dengmengmian/muxlayer` (Tauri + React 19 + Vite + TypeScript). Patterns below are cited by repo path.

## Borrowable patterns

1. Control console strip (`src/pages/Dashboard.tsx`, `src/pages/Gateway.tsx`)
   - A single compact bar at the top of the page carries the status dot, service name, active provider, protocol chain, and the Start/Stop/Restart buttons.
   - State drives the buttons: Start when stopped; Stop + Restart when running. The primary action is the only filled button.
   - Reason: one glance shows what is running and what to do next; avoids a separate status page.

2. Status dot semantics (`src/pages/Dashboard.tsx`, `src/components/layout/Topbar.tsx`)
   - Pulsing dot for running, muted static dot for stopped, with an `aria-label` of running/stopped.
   - Reason: color and motion carry state without extra text; accessible label keeps it screen-reader friendly.

3. "Provider ready, service stopped" onboarding (`src/pages/Dashboard.tsx`)
   - Layered, mutually exclusive prompts: no usable provider -> quick setup; usable provider but gateway stopped -> start prompt; running but no wired clients -> apply clients; running with clients but no requests -> show copyable start commands.
   - Reason: the page always tells the operator the next concrete action instead of showing an empty dashboard.

4. Today / Realtime statistic strip (`src/pages/Dashboard.tsx`, `StripMetric`)
   - Six label-above-value metrics in a responsive grid (requests, errors, tokens, cost, avg latency, cache hit rate), with a `LIVE` badge and a conditional cache footer that only appears when cache tokens exist.
   - Reason: dense but scannable; conditional sections keep the strip short when a feature is unused.

5. Global status pill in the top bar (`src/components/layout/Topbar.tsx`)
   - Persistent running/stopped pill with host:port shown only while running, plus a diagnostics shortcut that appears only when stopped.
   - Reason: state is visible on every page, and the stopped state offers the one action that helps (diagnostics) instead of noise.

6. Grouped, collapsible left nav (`src/components/layout/Sidebar.tsx`)
   - Nav items grouped under uppercase section labels (Overview, Models, Gateway, Tools, System), with a persisted collapse toggle and an active-item left accent bar.
   - Reason: groups scale as features grow and the collapse state survives reloads; the active bar makes the current page obvious.

7. Conditional quick-setup entry (`src/components/layout/Sidebar.tsx`)
   - A quick-setup link appears in the nav only when no providers exist and is not manually hidden.
   - Reason: onboarding is discoverable without permanently occupying nav space.

8. Restart-required banner (`src/pages/Gateway.tsx`)
   - When saved settings differ from the running instance (host, port, input/output protocol), show a warning banner listing the diff and a "restart now" button.
   - Reason: prevents the common failure where settings were saved but the old instance keeps listening.

9. Dirty-state save gating (`src/pages/Gateway.tsx`)
   - The Save button stays disabled until a field changes.
   - Reason: avoids no-op writes and makes the pending-change state explicit.

10. Empty states with action (`src/components/common/EmptyState.tsx`, `src/pages/Providers.tsx`)
    - Icon, title, description, and a primary action button.
    - Reason: turns a blank list into a guided next step.

11. Compact provider rows (`src/components/providers/ProviderCard.tsx`)
    - Status dot plus short status badges (runtime, probe, traffic) and a few headline numbers; full telemetry stays behind a disclosure toggle.
    - Reason: the right rail can show readiness and last error without becoming a wall of numbers.

12. Connection info with copy buttons (`src/pages/Gateway.tsx`)
    - Base URL and endpoint URLs listed as rows, each with a copy button; primary URL emphasized.
    - Reason: clients need exact URLs and copy errors are a common support issue.

13. Polling discipline (`src/pages/Dashboard.tsx`, `src/components/layout/Topbar.tsx`)
    - Poll on a timer, skip a tick while a request is in flight, and compare payloads before re-rendering to avoid flicker.
    - Reason: keeps a server-rendered page stable while still feeling live.

14. Skeleton loading (`src/pages/Dashboard.tsx`)
    - Placeholder bars while the first status fetch is pending.
    - Reason: avoids layout jumps and signals that data is loading.

## Avoid (desktop-only or overkill for a server-rendered page)

- Tauri IPC (`getVersion`), autostart plugin, updater, desktop shell. OllaSieve is a server process, not a desktop shell.
- React Router route splitting and lazy-loaded route chunks are not needed for the first control-plane page; React itself and Vite are adopted (see `docs/project/gateway-page.md`).
- Command palette (Cmd/Ctrl+K) and lazy-loaded route chunks. Useful later, but not needed for the first control-plane page.
- Full provider telemetry on the rail (1h/24h success rates, P95 latency, cooldown countdown timers). Keep one status line plus last error; move detail to a page or drawer.
- Speedtest, local model discovery, vision/cache auto-detection, pet chat, skills, MCP management. These are product features, not control-plane essentials.
- Dense cost analytics and traffic charts on the Overview unless the map ticket asks for them; the map still lists "what the Overview shows beyond the control bar and the rail" as undecided.
- Full collapsible provider cards with inline edit/test/delete actions in the rail. The rail should be read-only readiness; editing belongs on a Providers page.

## Mapping notes for OllaSieve

- MuxLayer's gateway status object maps to OllaSieve's supervisor status (running/stopped, host, port, active provider, started_at).
- MuxLayer's `hasUsableProvider` (a provider with a non-empty masked key) maps to "provider ready"; combine with supervisor stopped to express "provider ready, service stopped".
- MuxLayer's Today strip metrics map to OllaSieve ledger aggregates (requests, errors, tokens, cost, latency, cache hit rate) once those APIs exist on the Gateway.
- MuxLayer's provider rail maps to the map's "right rail lists only providers present in surf.tiers", using compact rows rather than full cards.
