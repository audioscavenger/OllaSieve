/*
 * THROWAWAY PROTOTYPE DATA - not production.
 *
 * Mock data for three Gateway page layout variants. Numbers are invented to
 * look plausible; nothing here talks to the backend.
 */

/** Core component runtime state, one row per core component. */
export const CORE = [
  {
    id: "surf",
    name: "OllaSurf",
    port: 11400,
    state: "running",
    pid: 18432,
    uptime: "2h 14m",
    today: "812 requests",
  },
  {
    id: "class",
    name: "OllaClass",
    port: 11401,
    state: "running",
    pid: 18432,
    uptime: "2h 14m",
    today: "1,204 classifications",
  },
  {
    id: "gateway",
    name: "Gateway",
    port: 9091,
    state: "running",
    pid: 18432,
    uptime: "2h 14m",
    today: "1 page client",
  },
];

/** Usage rail: three bars per account, each with its bar source label. */
export const RAIL = [
  {
    account: "opencode-free",
    provider: "OpenCode",
    state: "active",
    bars: [
      {
        dim: "requests",
        used: 812,
        cap: 1000,
        window: "day",
        source: "measured",
      },
      {
        dim: "tokens",
        used: 1240000,
        cap: 2000000,
        window: "day",
        source: "estimated",
      },
      { dim: "dollars", used: 0.82, cap: 5, window: "day", source: "measured" },
    ],
  },
  {
    account: "openrouter-main",
    provider: "OpenRouter",
    state: "active",
    bars: [
      {
        dim: "requests",
        used: 41,
        cap: 50,
        window: "minute",
        source: "measured",
      },
      {
        dim: "tokens",
        used: 380000,
        cap: 1000000,
        window: "day",
        source: "estimated",
      },
      { dim: "dollars", used: 1.4, cap: 5, window: "day", source: "measured" },
    ],
  },
  {
    account: "local-rtx",
    provider: "Ollama",
    state: "idle",
    bars: [
      { dim: "requests", used: 0, cap: 0, window: "minute", source: "none" },
      { dim: "tokens", used: 0, cap: 0, window: "day", source: "none" },
      { dim: "dollars", used: 0, cap: 0, window: "day", source: "none" },
    ],
  },
];

/** Four ranked pools, one entry list each. */
export const POOLS = [
  {
    name: "hard_reasoning",
    entries: [
      {
        rank: 1,
        provider: "OpenCode",
        model: "gpt-5",
        account: "opencode-free",
        state: "ok",
      },
      {
        rank: 2,
        provider: "OpenRouter",
        model: "claude-sonnet",
        account: "openrouter-main",
        state: "ok",
      },
      {
        rank: 3,
        provider: "Ollama",
        model: "qwen3-32b",
        account: "local-rtx",
        state: "cold",
      },
    ],
  },
  {
    name: "implement",
    entries: [
      {
        rank: 1,
        provider: "OpenCode",
        model: "gpt-5-mini",
        account: "opencode-free",
        state: "ok",
      },
      {
        rank: 2,
        provider: "OpenRouter",
        model: "laguna-s",
        account: "openrouter-main",
        state: "ok",
      },
    ],
  },
  {
    name: "research",
    entries: [
      {
        rank: 1,
        provider: "OpenRouter",
        model: "north-mini",
        account: "openrouter-main",
        state: "ok",
      },
      {
        rank: 2,
        provider: "OpenCode",
        model: "gpt-5-mini",
        account: "opencode-free",
        state: "ok",
      },
    ],
  },
  {
    name: "trivial",
    entries: [
      {
        rank: 1,
        provider: "OpenCode",
        model: "gpt-5-nano",
        account: "opencode-free",
        state: "ok",
      },
    ],
  },
];

/** Decision trace lines, shown by the live logger in three modes. */
export const LOG = [
  {
    t: "10:41:02",
    category: "thinking",
    text: "turn 41 started",
    detail: "category=implement provider=OpenCode model=gpt-5-mini",
    prompt: "add a warm-up loop for tev1 and log it",
  },
  {
    t: "10:41:04",
    category: "tool",
    text: "read backend/classifier.js",
    detail: "1 request · 1,120 tokens · 0.9s",
    prompt: "read backend/classifier.js",
  },
  {
    t: "10:41:06",
    category: "tool",
    text: "write backend/warmup.js",
    detail: "1 request · 2,480 tokens · 1.4s",
    prompt: "write backend/warmup.js",
  },
  {
    t: "10:41:09",
    category: "result",
    text: "turn 41 done: good, it works",
    detail: "3 requests · 4,310 tokens · 5.2s · no switch",
    prompt: "done",
  },
];

/** Headers shown only when the headers toggle is on. */
export const HEADERS = [
  {
    t: "10:41:04",
    sent: "authorization: Bearer sk-... · content-type: application/json",
    received: "x-ratelimit-remaining-requests: 187 · x-request-id: 9f2c",
  },
];

/** OllaClass classification stats. */
export const CLASS_STATS = [
  { category: "trivial", count: 412, confidence: 0.93 },
  { category: "research", count: 96, confidence: 0.88 },
  { category: "implement", count: 611, confidence: 0.91 },
  { category: "hard_reasoning", count: 85, confidence: 0.79 },
];

/** Left menu pages. Groups hold one core component each. */
export const MENU = [
  { id: "overview", label: "Overview", group: null },
  { id: "surf-details", label: "Details", group: "OllaSurf" },
  { id: "surf-activity", label: "Activity", group: "OllaSurf" },
  { id: "surf-settings", label: "Settings", group: "OllaSurf" },
  { id: "class-details", label: "Details", group: "OllaClass" },
  { id: "class-activity", label: "Activity", group: "OllaClass" },
  { id: "class-settings", label: "Settings", group: "OllaClass" },
  { id: "gateway-settings", label: "Settings", group: "Gateway" },
];

/** Shapes a bar value for display. */
export function barText(bar) {
  if (bar.source === "none") return "no source";
  if (bar.dim === "dollars") return `$${bar.used.toFixed(2)} / $${bar.cap}`;
  if (bar.dim === "tokens")
    return `${Math.round(bar.used / 1000)}k / ${Math.round(bar.cap / 1000)}k`;
  return `${bar.used} / ${bar.cap}`;
}

/** Percentage for a bar, or 0 when it has no source. */
export function barPct(bar) {
  if (!bar.cap || bar.source === "none") return 0;
  return Math.min(100, Math.round((bar.used / bar.cap) * 100));
}

/** Colour tone for a percentage: calm, warning, breach. */
export function pctTone(pct) {
  if (pct >= 90) return "bg-red-500";
  if (pct >= 70) return "bg-amber-400";
  return "bg-emerald-400";
}
