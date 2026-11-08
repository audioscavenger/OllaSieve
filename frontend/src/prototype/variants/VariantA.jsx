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
 * THROWAWAY PROTOTYPE - Variant A, "Ops console".
 *
 * Dense operations surface: a compact left menu, table-first pages, a narrow
 * always-on usage rail and a docked logger strip. Judge density and scan
 * speed, not colour.
 */

/** Static class sets per tone, so Tailwind can see every class it must emit. */
const TONE_ON = {
  emerald: "border-emerald-500/50 bg-emerald-500/10 text-emerald-300",
  fuchsia: "border-fuchsia-500/50 bg-fuchsia-500/10 text-fuchsia-300",
  amber: "border-amber-500/50 bg-amber-500/10 text-amber-300",
};
const TONE_DOT = {
  emerald: "bg-emerald-400",
  fuchsia: "bg-fuchsia-400",
  amber: "bg-amber-400",
};

/** Small on/off control with a state dot. */
function Toggle({ label, on, onClick, tone = "emerald" }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] ${
        on ? TONE_ON[tone] : "border-gray-700 bg-gray-900 text-gray-400"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          on ? TONE_DOT[tone] : "bg-gray-600"
        }`}
      />
      {label}
    </button>
  );
}

/** Section frame: a title row and a bordered body. */
function Panel({ title, right, children }) {
  return (
    <section className="rounded border border-gray-800 bg-gray-900">
      <header className="flex items-center justify-between border-b border-gray-800 px-3 py-1.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          {title}
        </h2>
        {right}
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}

/** Three-bar usage rail for one account. */
function RailAccount({ account }) {
  return (
    <div className="border-b border-gray-800 px-3 py-2 last:border-b-0">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-gray-200">{account.account}</span>
        <span
          className={
            account.state === "active" ? "text-emerald-400" : "text-gray-500"
          }
        >
          {account.state}
        </span>
      </div>
      <div className="mt-1 space-y-1">
        {account.bars.map((bar) => {
          const pct = barPct(bar);
          return (
            <div key={bar.dim} className="text-[10px] text-gray-400">
              <div className="flex justify-between">
                <span>{bar.dim}</span>
                <span>{barText(bar)}</span>
              </div>
              <div className="mt-0.5 h-1 w-full rounded bg-gray-800">
                <div
                  className={`h-1 rounded ${pctTone(pct)}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="text-right text-[9px] text-gray-600">
                {bar.source}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** One live logger line for the selected mode. */
function LogLine({ entry, mode }) {
  return (
    <div className="border-b border-gray-900 py-0.5 last:border-b-0">
      <span className="mr-2 text-gray-600">{entry.t}</span>
      <span className="mr-2 rounded bg-gray-800 px-1 text-[10px] uppercase text-gray-400">
        {entry.category}
      </span>
      <span className="text-gray-200">{entry.text}</span>
      {mode !== "info" && (
        <div className="pl-16 text-[10px] text-gray-500">{entry.detail}</div>
      )}
      {mode === "debug" && (
        <div className="pl-16 text-[10px] text-amber-300/80">
          prompt: {entry.prompt}
        </div>
      )}
    </div>
  );
}

/** Variant A shell and pages. */
export default function VariantA() {
  const [page, setPage] = useState("overview");
  const [auto, setAuto] = useState(true);
  const [sounds, setSounds] = useState(false);
  const [recovery, setRecovery] = useState(true);
  const [surfOn, setSurfOn] = useState(true);
  const [classOn, setClassOn] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [mode, setMode] = useState("info");
  const [headers, setHeaders] = useState(false);

  /** Page body: table-first, one panel per concern. */
  const renderPage = () => {
    if (page === "overview") {
      return (
        <div className="space-y-3">
          <Panel
            title="Core components"
            right={
              <div className="flex gap-1">
                <button className="rounded border border-gray-700 px-2 py-0.5 text-[11px] hover:bg-gray-800">
                  Start all
                </button>
                <button className="rounded border border-gray-700 px-2 py-0.5 text-[11px] hover:bg-gray-800">
                  Stop all
                </button>
              </div>
            }
          >
            <table className="w-full text-left text-[11px]">
              <thead className="text-gray-500">
                <tr>
                  <th className="pb-1 font-normal">Component</th>
                  <th className="pb-1 font-normal">Port</th>
                  <th className="pb-1 font-normal">State</th>
                  <th className="pb-1 font-normal">PID</th>
                  <th className="pb-1 font-normal">Uptime</th>
                  <th className="pb-1 font-normal">Today</th>
                </tr>
              </thead>
              <tbody>
                {CORE.map((c) => (
                  <tr key={c.id} className="border-t border-gray-800">
                    <td className="py-1 text-gray-200">{c.name}</td>
                    <td className="py-1 text-gray-400">:{c.port}</td>
                    <td className="py-1">
                      <span className="text-emerald-400">{c.state}</span>
                    </td>
                    <td className="py-1 text-gray-500">{c.pid}</td>
                    <td className="py-1 text-gray-400">{c.uptime}</td>
                    <td className="py-1 text-gray-400">{c.today}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <div className="grid grid-cols-2 gap-3">
            <Panel title="Pull and undo">
              <p className="mb-2 text-[11px] text-gray-400">
                Read provider config and credentials. Nothing is written to a
                source.
              </p>
              <div className="flex gap-2">
                <button className="rounded bg-blue-600 px-3 py-1 text-[11px] font-medium hover:bg-blue-500">
                  Pull config
                </button>
                <button className="rounded border border-gray-700 px-3 py-1 text-[11px] hover:bg-gray-800">
                  Undo last sync
                </button>
              </div>
            </Panel>
            <Panel title="Recent turns">
              <ul className="space-y-0.5 text-[11px]">
                {LOG.slice(0, 3).map((l) => (
                  <li key={l.t} className="flex gap-2">
                    <span className="text-gray-600">{l.t}</span>
                    <span className="text-gray-300">{l.text}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      );
    }

    if (page.endsWith("details") && page.startsWith("surf")) {
      return (
        <div className="space-y-3">
          <Panel title="Turn stats">
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                ["Turns today", "287"],
                ["Requests", "812"],
                ["Avg turn", "6.4s"],
                ["Switches", "14"],
              ].map(([k, v]) => (
                <div key={k} className="rounded bg-gray-950 py-2">
                  <div className="text-lg font-semibold text-gray-100">{v}</div>
                  <div className="text-[10px] text-gray-500">{k}</div>
                </div>
              ))}
            </div>
          </Panel>
          {POOLS.map((pool) => (
            <Panel key={pool.name} title={`Pool · ${pool.name}`}>
              <table className="w-full text-left text-[11px]">
                <thead className="text-gray-500">
                  <tr>
                    <th className="pb-1 font-normal">Rank</th>
                    <th className="pb-1 font-normal">Provider</th>
                    <th className="pb-1 font-normal">Model</th>
                    <th className="pb-1 font-normal">Account</th>
                    <th className="pb-1 font-normal">State</th>
                  </tr>
                </thead>
                <tbody>
                  {pool.entries.map((e) => (
                    <tr key={e.model} className="border-t border-gray-800">
                      <td className="py-1 text-gray-500">{e.rank}</td>
                      <td className="py-1 text-gray-300">{e.provider}</td>
                      <td className="py-1 text-gray-200">{e.model}</td>
                      <td className="py-1 text-gray-400">{e.account}</td>
                      <td className="py-1 text-emerald-400">{e.state}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          ))}
        </div>
      );
    }

    if (page.endsWith("activity") && page.startsWith("surf")) {
      return (
        <Panel title="Turns in flight">
          <ul className="space-y-1 text-[11px]">
            {LOG.map((l) => (
              <li
                key={l.t}
                className="flex gap-2 border-b border-gray-800 pb-1"
              >
                <span className="text-gray-600">{l.t}</span>
                <span className="w-16 text-gray-500">{l.category}</span>
                <span className="text-gray-200">{l.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-gray-500">
            The live logger at the bottom of the page shows the same data.
          </p>
        </Panel>
      );
    }

    if (page.endsWith("settings") && page.startsWith("surf")) {
      return (
        <div className="space-y-3">
          <Panel title="Routing">
            <div className="space-y-2 text-[11px] text-gray-300">
              <div className="flex items-center justify-between">
                <span>AUTO mode</span>
                <Toggle
                  label={auto ? "on" : "off"}
                  on={auto}
                  onClick={() => setAuto(!auto)}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Fallback chain</span>
                <span className="text-gray-500">
                  hard_reasoning → implement → research → trivial
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Pool rank</span>
                <button className="rounded border border-gray-700 px-2 py-0.5 hover:bg-gray-800">
                  Edit rank
                </button>
              </div>
            </div>
          </Panel>
          <Panel title="Caps">
            <p className="text-[11px] text-gray-400">
              Per model, per dimension, per window. The most restrictive cap
              wins.
            </p>
          </Panel>
        </div>
      );
    }

    if (page.endsWith("details") && page.startsWith("class")) {
      return (
        <Panel title="Classification">
          <table className="w-full text-left text-[11px]">
            <thead className="text-gray-500">
              <tr>
                <th className="pb-1 font-normal">Category</th>
                <th className="pb-1 font-normal">Count</th>
                <th className="pb-1 font-normal">Avg confidence</th>
              </tr>
            </thead>
            <tbody>
              {CLASS_STATS.map((c) => (
                <tr key={c.category} className="border-t border-gray-800">
                  <td className="py-1 text-gray-200">{c.category}</td>
                  <td className="py-1 text-gray-300">{c.count}</td>
                  <td className="py-1 text-gray-300">{c.confidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      );
    }

    if (page.endsWith("activity") && page.startsWith("class")) {
      return (
        <Panel title="Last classifications">
          <ul className="space-y-1 text-[11px]">
            <li>10:41:04 · implement · 0.91 · 0.65s warm</li>
            <li>10:39:51 · trivial · 0.96 · 0.61s warm</li>
            <li>10:38:12 · research · 0.88 · 4.8s cold load</li>
          </ul>
        </Panel>
      );
    }

    if (page.endsWith("settings") && page.startsWith("class")) {
      return (
        <Panel title="Classifier">
          <div className="space-y-1 text-[11px] text-gray-300">
            <div className="flex justify-between">
              <span>tev1 endpoint</span>
              <span className="text-gray-500">127.0.0.1:11433</span>
            </div>
            <div className="flex justify-between">
              <span>Model</span>
              <span className="text-gray-500">tev1:0.8b</span>
            </div>
            <div className="flex justify-between">
              <span>Warm-up</span>
              <span className="text-emerald-400">every 4 min</span>
            </div>
            <div className="flex justify-between">
              <span>Confidence threshold</span>
              <span className="text-gray-500">0.60</span>
            </div>
          </div>
        </Panel>
      );
    }

    return (
      <Panel title="Gateway settings">
        <div className="space-y-1 text-[11px] text-gray-300">
          <div className="flex justify-between">
            <span>API token</span>
            <span className="text-gray-500">generated · rotate</span>
          </div>
          <div className="flex justify-between">
            <span>Origin check on mutations</span>
            <span className="text-emerald-400">on</span>
          </div>
          <div className="flex justify-between">
            <span>Auto-recovery</span>
            <span className="text-gray-500">{recovery ? "on" : "off"}</span>
          </div>
          <div className="flex justify-between">
            <span>Log width</span>
            <span className="text-gray-500">auto</span>
          </div>
        </div>
      </Panel>
    );
  };

  return (
    <div className="flex h-screen flex-col bg-gray-950 text-gray-100">
      {/* Global navbar: brand, health, five controls. */}
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-gray-800 bg-gray-900 px-3">
        <span className="text-sm font-bold">OllaSieve</span>
        <span className="rounded border border-gray-700 px-1.5 py-0.5 text-[10px] text-gray-400">
          Gateway
        </span>
        <span className="ml-2 flex items-center gap-2 text-[10px] text-gray-400">
          {CORE.map((c) => (
            <span key={c.id} className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {c.name}
            </span>
          ))}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Toggle
            label={`AUTO ${auto ? "on" : "off"}`}
            on={auto}
            onClick={() => setAuto(!auto)}
          />
          <Toggle
            label={`Sounds ${sounds ? "on" : "off"}`}
            on={sounds}
            onClick={() => setSounds(!sounds)}
            tone="fuchsia"
          />
          <Toggle
            label={`Recovery ${recovery ? "on" : "off"}`}
            on={recovery}
            onClick={() => setRecovery(!recovery)}
            tone="amber"
          />
          <span className="mx-1 h-4 w-px bg-gray-700" />
          <Toggle
            label={`OllaSurf ${surfOn ? "running" : "stopped"}`}
            on={surfOn}
            onClick={() => setSurfOn(!surfOn)}
          />
          <Toggle
            label={`OllaClass ${classOn ? "running" : "stopped"}`}
            on={classOn}
            onClick={() => setClassOn(!classOn)}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Compact left menu, pages only. */}
        <nav className="w-48 shrink-0 overflow-auto border-r border-gray-800 bg-gray-900 py-1">
          {MENU.map((item) => (
            <div key={item.id}>
              {item.group && item.id.includes("details") && (
                <div className="mt-2 px-3 pb-0.5 text-[9px] uppercase tracking-widest text-gray-600">
                  {item.group}
                </div>
              )}
              <button
                onClick={() => setPage(item.id)}
                className={`block w-full px-3 py-1 text-left text-[11px] ${
                  page === item.id
                    ? "bg-blue-500/15 text-blue-200"
                    : "text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                }`}
              >
                {item.label}
              </button>
            </div>
          ))}
        </nav>

        <main className="min-w-0 flex-1 overflow-auto p-3">{renderPage()}</main>

        {/* Permanent right rail. */}
        <aside className="w-64 shrink-0 overflow-auto border-l border-gray-800 bg-gray-900">
          <div className="border-b border-gray-800 px-3 py-1.5 text-[10px] uppercase tracking-widest text-gray-500">
            Usage
          </div>
          {RAIL.map((account) => (
            <RailAccount key={account.account} account={account} />
          ))}
        </aside>
      </div>

      {/* Docked live logger. */}
      <section className="shrink-0 border-t border-gray-800 bg-gray-900">
        <div className="flex h-8 items-center gap-2 px-3 text-[11px]">
          <button
            onClick={() => setLogOpen(!logOpen)}
            className="rounded border border-gray-700 px-1.5 text-[10px] hover:bg-gray-800"
          >
            {logOpen ? "▾" : "▸"}
          </button>
          <span className="text-gray-400">Live log</span>
          <span className="truncate text-gray-500">
            {LOG.at(-1).t} · {LOG.at(-1).text}
          </span>
          <div className="ml-auto flex items-center gap-1">
            {["info", "verbose", "debug"].map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded px-2 py-0.5 text-[10px] ${
                  mode === m ? "bg-blue-500/20 text-blue-200" : "text-gray-500"
                }`}
              >
                {m}
              </button>
            ))}
            <button
              onClick={() => setHeaders(!headers)}
              className={`ml-1 rounded border px-2 py-0.5 text-[10px] ${
                headers
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                  : "border-gray-700 text-gray-500"
              }`}
            >
              headers
            </button>
          </div>
        </div>
        {logOpen && (
          <div className="h-44 overflow-auto border-t border-gray-800 px-3 py-1 font-mono text-[11px]">
            {LOG.map((entry) => (
              <LogLine key={entry.t} entry={entry} mode={mode} />
            ))}
            {headers &&
              HEADERS.map((h) => (
                <div key={h.t} className="mt-1 border-t border-gray-800 pt-1">
                  <div className="text-[10px] text-amber-300">
                    sent: {h.sent}
                  </div>
                  <div className="text-[10px] text-amber-300">
                    received: {h.received}
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
