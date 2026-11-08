import { useState } from "react";
import {
  CORE,
  RAIL,
  POOLS,
  LOG,
  HEADERS,
  CLASS_STATS,
  MENU,
  barPct,
  barText,
  pctTone,
} from "../mockData";

/*
 * THROWAWAY PROTOTYPE - Variant B, "Cards and tabs".
 *
 * Airy layout: a wide grouped left menu, a page header with one primary
 * action, card grids with large numbers, an expanded usage rail, and a
 * floating logger sheet. Judge breathing room and first-glance clarity.
 */

/** Big rounded panel with optional subtitle. */
function Card({ title, subtitle, action, children }) {
  return (
    <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-100">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-gray-500">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Large number with a caption. */
function Stat({ label, value, hint }) {
  return (
    <div className="rounded-lg bg-gray-950/70 px-3 py-2">
      <div className="text-xl font-semibold text-gray-100">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-gray-500">
        {label}
      </div>
      {hint && <div className="text-[10px] text-gray-600">{hint}</div>}
    </div>
  );
}

/** Pill control with a status line under it. */
function Pill({ label, status, on, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-start rounded-full border px-3 py-1 text-left text-[11px] ${
        on
          ? "border-emerald-500/40 bg-emerald-500/10"
          : "border-gray-700 bg-gray-900"
      }`}
    >
      <span className={on ? "text-emerald-200" : "text-gray-400"}>{label}</span>
      <span className="text-[9px] text-gray-500">{status}</span>
    </button>
  );
}

/** Expanded usage rail card for one account. */
function RailCard({ account }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-200">
          {account.account}
        </span>
        <span className="text-[10px] text-gray-500">{account.provider}</span>
      </div>
      <div className="mt-2 space-y-2">
        {account.bars.map((bar) => {
          const pct = barPct(bar);
          return (
            <div key={bar.dim}>
              <div className="flex justify-between text-[10px] text-gray-400">
                <span>{bar.dim}</span>
                <span>{barText(bar)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-gray-800">
                <div
                  className={`h-1.5 rounded-full ${pctTone(pct)}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-0.5 flex justify-between text-[9px] text-gray-600">
                <span>{pct}%</span>
                <span>{bar.source}</span>
              </div>
            </div>
          );
        })}
      </div>
      <button className="mt-2 text-[10px] text-blue-300 hover:underline">
        per-model breakdown
      </button>
    </div>
  );
}

/** Variant B shell and pages. */
export default function VariantB() {
  const [page, setPage] = useState("overview");
  const [auto, setAuto] = useState(true);
  const [sounds, setSounds] = useState(false);
  const [recovery, setRecovery] = useState(true);
  const [surfOn, setSurfOn] = useState(true);
  const [classOn, setClassOn] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [mode, setMode] = useState("info");
  const [headers, setHeaders] = useState(false);

  const current = MENU.find((m) => m.id === page);

  /** Page header text per page. */
  const heading =
    page === "overview"
      ? ["Overview", "Health, control and the summary of all three components."]
      : [
          `${current.group} · ${current.label}`,
          `OllaSieve ${current.group} ${current.label.toLowerCase()}.`,
        ];

  /** Page body: card grid, one concern per card. */
  const renderPage = () => {
    if (page === "overview") {
      return (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card
            title="Core components"
            subtitle="Start or stop each one from here or from the navbar."
            action={
              <button className="rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500">
                Start all
              </button>
            }
          >
            <div className="space-y-2">
              {CORE.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-2"
                >
                  <div>
                    <div className="text-xs text-gray-200">{c.name}</div>
                    <div className="text-[10px] text-gray-500">
                      :{c.port} · PID {c.pid} · up {c.uptime}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-emerald-400">
                      {c.state}
                    </span>
                    <div className="text-[10px] text-gray-500">{c.today}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card
            title="Pull and undo"
            subtitle="Read-only import. The preview shows added, changed and conflicting rows."
            action={
              <button className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800">
                Undo last sync
              </button>
            }
          >
            <button className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium hover:bg-blue-500">
              Pull config
            </button>
            <p className="mt-2 text-[10px] text-gray-500">
              Last pull 10:02 · 12 accounts, 4 pools, 0 conflicts.
            </p>
          </Card>

          <Card title="Today" subtitle="Across the four pools.">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Turns" value="287" hint="+12% vs yesterday" />
              <Stat label="Requests" value="812" hint="3.1 per turn" />
              <Stat label="Switches" value="14" hint="AUTO mode" />
            </div>
          </Card>

          <Card
            title="Recent turns"
            subtitle="One line per turn, as the logger shows it."
          >
            <ul className="space-y-1.5 text-[11px]">
              {LOG.map((l) => (
                <li key={l.t} className="flex gap-2">
                  <span className="w-14 shrink-0 text-gray-600">{l.t}</span>
                  <span className="w-16 shrink-0 text-gray-500">
                    {l.category}
                  </span>
                  <span className="text-gray-300">{l.text}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      );
    }

    if (page.endsWith("details") && page.startsWith("surf")) {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat label="Turns today" value="287" />
            <Stat label="Requests" value="812" />
            <Stat label="Avg turn" value="6.4s" />
            <Stat label="Switches" value="14" />
          </div>
          {POOLS.map((pool) => (
            <Card key={pool.name} title={`Pool · ${pool.name}`}>
              <div className="space-y-1.5">
                {pool.entries.map((e) => (
                  <div
                    key={e.model}
                    className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]"
                  >
                    <span className="text-gray-500">#{e.rank}</span>
                    <span className="flex-1 px-2 text-gray-200">{e.model}</span>
                    <span className="text-gray-400">{e.provider}</span>
                    <span className="px-2 text-gray-500">{e.account}</span>
                    <span className="text-emerald-400">{e.state}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      );
    }

    if (page.endsWith("activity") && page.startsWith("surf")) {
      return (
        <Card
          title="Turns in flight"
          subtitle="The floating logger below shows the same stream."
        >
          <div className="space-y-2">
            {LOG.map((l) => (
              <div key={l.t} className="rounded-lg bg-gray-950/60 px-3 py-2">
                <div className="flex gap-2 text-[11px]">
                  <span className="text-gray-600">{l.t}</span>
                  <span className="text-gray-500">{l.category}</span>
                  <span className="text-gray-200">{l.text}</span>
                </div>
                <div className="text-[10px] text-gray-500">{l.detail}</div>
              </div>
            ))}
          </div>
        </Card>
      );
    }

    if (page.endsWith("settings") && page.startsWith("surf")) {
      return (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Routing" subtitle="AUTO mode and the fallback chain.">
            <div className="space-y-2 text-[11px] text-gray-300">
              <div className="flex items-center justify-between">
                <span>AUTO mode</span>
                <Pill
                  label="AUTO"
                  status={auto ? "on" : "off"}
                  on={auto}
                  onClick={() => setAuto(!auto)}
                />
              </div>
              <div className="rounded-lg bg-gray-950/60 px-3 py-2 text-gray-400">
                hard_reasoning → implement → research → trivial
              </div>
            </div>
          </Card>
          <Card title="Pools" subtitle="Rank order decides the switch.">
            <button className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800">
              Edit rank
            </button>
          </Card>
        </div>
      );
    }

    if (page.endsWith("details") && page.startsWith("class")) {
      return (
        <Card
          title="Classification"
          subtitle="Counts and average confidence today."
        >
          <div className="space-y-2">
            {CLASS_STATS.map((c) => (
              <div
                key={c.category}
                className="flex items-center gap-3 text-[11px]"
              >
                <span className="w-28 text-gray-200">{c.category}</span>
                <div className="h-1.5 flex-1 rounded-full bg-gray-800">
                  <div
                    className="h-1.5 rounded-full bg-blue-400"
                    style={{ width: `${Math.min(100, c.count / 7)}%` }}
                  />
                </div>
                <span className="w-10 text-right text-gray-400">{c.count}</span>
                <span className="w-10 text-right text-gray-500">
                  {c.confidence}
                </span>
              </div>
            ))}
          </div>
        </Card>
      );
    }

    if (page.endsWith("activity") && page.startsWith("class")) {
      return (
        <Card
          title="Last classifications"
          subtitle="One line each, newest first."
        >
          <ul className="space-y-1.5 text-[11px] text-gray-300">
            <li>10:41:04 · implement · 0.91 · 0.65s warm</li>
            <li>10:39:51 · trivial · 0.96 · 0.61s warm</li>
            <li>10:38:12 · research · 0.88 · 4.8s cold load</li>
          </ul>
        </Card>
      );
    }

    if (page.endsWith("settings") && page.startsWith("class")) {
      return (
        <Card title="Classifier" subtitle="Local tev1 model and warm-up.">
          <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-300">
            <div className="rounded-lg bg-gray-950/60 px-3 py-2">
              endpoint 127.0.0.1:11433
            </div>
            <div className="rounded-lg bg-gray-950/60 px-3 py-2">
              model tev1:0.8b
            </div>
            <div className="rounded-lg bg-gray-950/60 px-3 py-2 text-emerald-300">
              warm-up every 4 min
            </div>
            <div className="rounded-lg bg-gray-950/60 px-3 py-2">
              threshold 0.60
            </div>
          </div>
        </Card>
      );
    }

    return (
      <Card title="Gateway settings" subtitle="Local manager options.">
        <div className="space-y-2 text-[11px] text-gray-300">
          <div className="rounded-lg bg-gray-950/60 px-3 py-2">
            API token generated · rotate
          </div>
          <div className="rounded-lg bg-gray-950/60 px-3 py-2 text-emerald-300">
            Origin check on mutations · on
          </div>
          <div className="rounded-lg bg-gray-950/60 px-3 py-2">
            Auto-recovery {recovery ? "on" : "off"} · log width auto
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="flex h-screen flex-col bg-gray-950 text-gray-100">
      {/* Global navbar. */}
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-gray-800 bg-gray-900 px-4">
        <div>
          <div className="text-sm font-bold leading-none">OllaSieve</div>
          <div className="text-[10px] text-gray-500">Gateway</div>
        </div>
        <div className="ml-2 flex items-center gap-3 text-[10px] text-gray-400">
          {CORE.map((c) => (
            <span key={c.id} className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {c.name}
              <span className="text-gray-600">:{c.port}</span>
            </span>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Pill
            label="AUTO"
            status={auto ? "on" : "off"}
            on={auto}
            onClick={() => setAuto(!auto)}
          />
          <Pill
            label="Sounds"
            status={sounds ? "on" : "off"}
            on={sounds}
            onClick={() => setSounds(!sounds)}
          />
          <Pill
            label="Recovery"
            status={recovery ? "on" : "off"}
            on={recovery}
            onClick={() => setRecovery(!recovery)}
          />
          <Pill
            label="OllaSurf"
            status={surfOn ? "running" : "stopped"}
            on={surfOn}
            onClick={() => setSurfOn(!surfOn)}
          />
          <Pill
            label="OllaClass"
            status={classOn ? "running" : "stopped"}
            on={classOn}
            onClick={() => setClassOn(!classOn)}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Wide grouped left menu. */}
        <nav className="w-60 shrink-0 overflow-auto border-r border-gray-800 bg-gray-900 px-2 py-3">
          <button
            onClick={() => setPage("overview")}
            className={`mb-3 w-full rounded-lg px-3 py-2 text-left text-xs ${
              page === "overview"
                ? "bg-blue-500/15 text-blue-200"
                : "text-gray-300 hover:bg-gray-800"
            }`}
          >
            Overview
          </button>
          {["OllaSurf", "OllaClass", "Gateway"].map((group) => (
            <div key={group} className="mb-3">
              <div className="mb-1 flex items-center gap-2 px-3 text-[10px] uppercase tracking-widest text-gray-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {group}
              </div>
              {MENU.filter((m) => m.group === group).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setPage(item.id)}
                  className={`block w-full rounded-lg px-3 py-1.5 text-left text-[11px] ${
                    page === item.id
                      ? "bg-gray-800 text-gray-100"
                      : "text-gray-400 hover:bg-gray-800/60 hover:text-gray-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <main className="min-w-0 flex-1 overflow-auto px-5 py-4">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold">{heading[0]}</h1>
              <p className="text-[11px] text-gray-500">{heading[1]}</p>
            </div>
            {page === "overview" && (
              <button className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800">
                Pull config
              </button>
            )}
          </div>
          {renderPage()}
        </main>

        {/* Expanded permanent right rail. */}
        <aside className="w-80 shrink-0 space-y-3 overflow-auto border-l border-gray-800 bg-gray-900 p-3">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-gray-500">
            <span>Usage</span>
            <span>3 accounts</span>
          </div>
          {RAIL.map((account) => (
            <RailCard key={account.account} account={account} />
          ))}
        </aside>
      </div>

      {/* Floating logger sheet. */}
      <section className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end p-3">
        <div className="pointer-events-auto w-[34rem] rounded-xl border border-gray-700 bg-gray-900/95 shadow-2xl">
          <button
            onClick={() => setLogOpen(!logOpen)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px]"
          >
            <span className="h-1 w-8 rounded-full bg-gray-600" />
            <span className="text-gray-300">Live log</span>
            <span className="truncate text-gray-500">
              {LOG.at(-1).t} · {LOG.at(-1).text}
            </span>
            <span className="ml-auto text-gray-500">{logOpen ? "▾" : "▸"}</span>
          </button>
          {logOpen && (
            <div className="border-t border-gray-800 px-3 py-2">
              <div className="mb-2 flex items-center gap-1">
                {["info", "verbose", "debug"].map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] ${
                      mode === m
                        ? "bg-blue-500/20 text-blue-200"
                        : "text-gray-500 hover:bg-gray-800"
                    }`}
                  >
                    {m}
                  </button>
                ))}
                <button
                  onClick={() => setHeaders(!headers)}
                  className={`ml-auto rounded-full border px-2.5 py-0.5 text-[10px] ${
                    headers
                      ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                      : "border-gray-700 text-gray-500"
                  }`}
                >
                  headers
                </button>
              </div>
              <div className="h-40 overflow-auto font-mono text-[10px]">
                {LOG.map((entry) => (
                  <div key={entry.t} className="py-0.5">
                    <span className="text-gray-600">{entry.t}</span>{" "}
                    <span className="text-gray-500">[{entry.category}]</span>{" "}
                    <span className="text-gray-200">{entry.text}</span>
                    {mode !== "info" && (
                      <div className="pl-10 text-gray-500">{entry.detail}</div>
                    )}
                    {mode === "debug" && (
                      <div className="pl-10 text-amber-300/80">
                        prompt: {entry.prompt}
                      </div>
                    )}
                  </div>
                ))}
                {headers &&
                  HEADERS.map((h) => (
                    <div key={h.t} className="border-t border-gray-800 py-1">
                      <div className="text-amber-300">sent: {h.sent}</div>
                      <div className="text-amber-300">
                        received: {h.received}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
