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
 * THROWAWAY PROTOTYPE - Variant C, "Master and detail".
 *
 * Two-level navigation: an icon rail picks a core component, a second column
 * lists that component's pages, and the main area is a master list beside a
 * detail pane. Judge how fast a specific pool, account or turn is reachable.
 */

/** Compact two-state control. */
function Chip({ label, on, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`rounded border px-2 py-0.5 text-[10px] ${
        on
          ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
          : "border-gray-700 text-gray-500"
      }`}
    >
      {label}
    </button>
  );
}

/** Master list row: selectable, one line plus a sub-line. */
function MasterRow({ title, sub, selected, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`block w-full border-b border-gray-800 px-3 py-2 text-left ${
        selected ? "bg-blue-500/10" : "hover:bg-gray-800/60"
      }`}
    >
      <div
        className={`text-[11px] ${selected ? "text-blue-200" : "text-gray-200"}`}
      >
        {title}
      </div>
      {sub && <div className="text-[10px] text-gray-500">{sub}</div>}
    </button>
  );
}

/** Variant C shell and pages. */
export default function VariantC() {
  const [page, setPage] = useState("overview");
  const [sel, setSel] = useState(0);
  const [auto, setAuto] = useState(true);
  const [sounds, setSounds] = useState(false);
  const [recovery, setRecovery] = useState(true);
  const [surfOn, setSurfOn] = useState(true);
  const [classOn, setClassOn] = useState(true);
  const [logOpen, setLogOpen] = useState(true);
  const [mode, setMode] = useState("verbose");
  const [headers, setHeaders] = useState(false);

  /** Group that owns the current page. */
  const group =
    page === "overview" ? null : MENU.find((m) => m.id === page)?.group;
  /** Pages under the selected group, for the second column. */
  const groupPages = MENU.filter((m) => m.group === group);

  /**
   * Master rows and the detail pane for the current page. `sel` indexes the
   * master list; every page keeps the same two-pane shape.
   */
  const masterDetail = () => {
    if (page === "overview") {
      const c = CORE[Math.min(sel, CORE.length - 1)];
      return {
        rows: CORE.map((item) => ({
          title: item.name,
          sub: `:${item.port} · ${item.state}`,
        })),
        detail: (
          <div className="space-y-3 p-4">
            <h3 className="text-sm font-semibold">{c.name}</h3>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded bg-gray-900 p-2">
                <div className="text-gray-500">State</div>
                <div className="text-emerald-400">{c.state}</div>
              </div>
              <div className="rounded bg-gray-900 p-2">
                <div className="text-gray-500">PID</div>
                <div>{c.pid}</div>
              </div>
              <div className="rounded bg-gray-900 p-2">
                <div className="text-gray-500">Uptime</div>
                <div>{c.uptime}</div>
              </div>
              <div className="rounded bg-gray-900 p-2">
                <div className="text-gray-500">Today</div>
                <div>{c.today}</div>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="rounded border border-gray-700 px-3 py-1 text-[11px] hover:bg-gray-800">
                Stop
              </button>
              <button className="rounded border border-gray-700 px-3 py-1 text-[11px] hover:bg-gray-800">
                Restart
              </button>
              <button className="ml-auto rounded bg-blue-600 px-3 py-1 text-[11px] hover:bg-blue-500">
                Pull config
              </button>
            </div>
          </div>
        ),
      };
    }

    if (page.endsWith("details") && page.startsWith("surf")) {
      const pool = POOLS[Math.min(sel, POOLS.length - 1)];
      return {
        rows: POOLS.map((p) => ({
          title: p.name,
          sub: `${p.entries.length} entries`,
        })),
        detail: (
          <div className="space-y-3 p-4">
            <h3 className="text-sm font-semibold">Pool · {pool.name}</h3>
            <table className="w-full text-left text-[11px]">
              <thead className="text-gray-500">
                <tr>
                  <th className="pb-1 font-normal">Rank</th>
                  <th className="pb-1 font-normal">Model</th>
                  <th className="pb-1 font-normal">Provider</th>
                  <th className="pb-1 font-normal">State</th>
                </tr>
              </thead>
              <tbody>
                {pool.entries.map((e) => (
                  <tr key={e.model} className="border-t border-gray-800">
                    <td className="py-1 text-gray-500">{e.rank}</td>
                    <td className="py-1">{e.model}</td>
                    <td className="py-1 text-gray-400">{e.provider}</td>
                    <td className="py-1 text-emerald-400">{e.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="rounded border border-gray-700 px-3 py-1 text-[11px] hover:bg-gray-800">
              Edit rank
            </button>
          </div>
        ),
      };
    }

    if (page.endsWith("activity") && page.startsWith("surf")) {
      const entry = LOG[Math.min(sel, LOG.length - 1)];
      return {
        rows: LOG.map((l) => ({
          title: l.text,
          sub: `${l.t} · ${l.category}`,
        })),
        detail: (
          <div className="space-y-2 p-4 text-[11px]">
            <h3 className="text-sm font-semibold">Turn at {entry.t}</h3>
            <div className="rounded bg-gray-900 p-2">
              <div className="text-gray-500">Category</div>
              <div>{entry.category}</div>
            </div>
            <div className="rounded bg-gray-900 p-2">
              <div className="text-gray-500">Detail</div>
              <div>{entry.detail}</div>
            </div>
            <div className="rounded bg-gray-900 p-2 font-mono text-[10px]">
              <div className="text-gray-500">Prompt</div>
              <div className="text-amber-300/80">{entry.prompt}</div>
            </div>
          </div>
        ),
      };
    }

    if (page.endsWith("settings") && page.startsWith("surf")) {
      const sections = ["Routing", "Caps", "Pools"];
      return {
        rows: sections.map((s) => ({ title: s })),
        detail: (
          <div className="space-y-3 p-4 text-[11px]">
            <h3 className="text-sm font-semibold">
              {sections[sel] || sections[0]}
            </h3>
            {(sel || 0) === 0 && (
              <div className="flex items-center justify-between rounded bg-gray-900 p-2">
                <span>AUTO mode</span>
                <Chip
                  label={auto ? "on" : "off"}
                  on={auto}
                  onClick={() => setAuto(!auto)}
                />
              </div>
            )}
            {(sel || 0) === 1 && (
              <p className="text-gray-400">
                Caps are per model, per dimension, per window. The most
                restrictive cap wins.
              </p>
            )}
            {(sel || 0) === 2 && (
              <p className="text-gray-400">
                Rank decides which model is tried first in each pool.
              </p>
            )}
          </div>
        ),
      };
    }

    if (page.endsWith("details") && page.startsWith("class")) {
      const c = CLASS_STATS[Math.min(sel, CLASS_STATS.length - 1)];
      return {
        rows: CLASS_STATS.map((s) => ({
          title: s.category,
          sub: `${s.count} today`,
        })),
        detail: (
          <div className="space-y-2 p-4 text-[11px]">
            <h3 className="text-sm font-semibold">{c.category}</h3>
            <div className="rounded bg-gray-900 p-2">
              <div className="text-gray-500">Count today</div>
              <div>{c.count}</div>
            </div>
            <div className="rounded bg-gray-900 p-2">
              <div className="text-gray-500">Average confidence</div>
              <div>{c.confidence}</div>
            </div>
          </div>
        ),
      };
    }

    if (page.endsWith("activity") && page.startsWith("class")) {
      const rows = [
        ["10:41:04", "implement", "0.91", "0.65s warm"],
        ["10:39:51", "trivial", "0.96", "0.61s warm"],
        ["10:38:12", "research", "0.88", "4.8s cold load"],
      ];
      const r = rows[Math.min(sel, rows.length - 1)];
      return {
        rows: rows.map((r2) => ({ title: `${r2[1]} · ${r2[2]}`, sub: r2[0] })),
        detail: (
          <div className="space-y-2 p-4 text-[11px]">
            <h3 className="text-sm font-semibold">Classification at {r[0]}</h3>
            <div className="rounded bg-gray-900 p-2">category: {r[1]}</div>
            <div className="rounded bg-gray-900 p-2">confidence: {r[2]}</div>
            <div className="rounded bg-gray-900 p-2">latency: {r[3]}</div>
          </div>
        ),
      };
    }

    if (page.endsWith("settings") && page.startsWith("class")) {
      const rows = ["Model", "Warm-up", "Threshold"];
      const values = ["tev1:0.8b at 127.0.0.1:11433", "every 4 min", "0.60"];
      return {
        rows: rows.map((t) => ({ title: t })),
        detail: (
          <div className="space-y-2 p-4 text-[11px]">
            <h3 className="text-sm font-semibold">{rows[sel] || rows[0]}</h3>
            <div className="rounded bg-gray-900 p-2">
              {values[sel] || values[0]}
            </div>
          </div>
        ),
      };
    }

    const rows = ["Token", "Origin check", "Recovery", "Logging"];
    const values = [
      "generated · rotate",
      "on · every mutation",
      `${recovery ? "on" : "off"} · restarts a hung component`,
      "log width auto",
    ];
    return {
      rows: rows.map((t) => ({ title: t })),
      detail: (
        <div className="space-y-2 p-4 text-[11px]">
          <h3 className="text-sm font-semibold">{rows[sel] || rows[0]}</h3>
          <div className="rounded bg-gray-900 p-2">
            {values[sel] || values[0]}
          </div>
        </div>
      ),
    };
  };

  const { rows, detail } = masterDetail();

  return (
    <div className="flex h-screen flex-col bg-gray-950 text-gray-100">
      {/* Global navbar, compact. */}
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-gray-800 bg-gray-900 px-3">
        <span className="text-sm font-bold">OllaSieve</span>
        <span className="text-[10px] text-gray-500">Gateway</span>
        <div className="ml-auto flex items-center gap-1">
          <Chip
            label={`AUTO ${auto ? "on" : "off"}`}
            on={auto}
            onClick={() => setAuto(!auto)}
          />
          <Chip
            label={`Sounds ${sounds ? "on" : "off"}`}
            on={sounds}
            onClick={() => setSounds(!sounds)}
          />
          <Chip
            label={`Recovery ${recovery ? "on" : "off"}`}
            on={recovery}
            onClick={() => setRecovery(!recovery)}
          />
          <span className="mx-1 h-4 w-px bg-gray-700" />
          <Chip
            label={`OllaSurf ${surfOn ? "running" : "stopped"}`}
            on={surfOn}
            onClick={() => setSurfOn(!surfOn)}
          />
          <Chip
            label={`OllaClass ${classOn ? "running" : "stopped"}`}
            on={classOn}
            onClick={() => setClassOn(!classOn)}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Icon rail: one entry per core component plus overview. */}
        <nav className="w-12 shrink-0 space-y-1 border-r border-gray-800 bg-gray-900 py-2">
          {[
            ["ov", "Overview"],
            ["su", "OllaSurf"],
            ["cl", "OllaClass"],
            ["gw", "Gateway"],
          ].map(([key, label]) => {
            const isActive =
              (key === "ov" && page === "overview") ||
              (key === "su" && group === "OllaSurf") ||
              (key === "cl" && group === "OllaClass") ||
              (key === "gw" && group === "Gateway");
            return (
              <button
                key={key}
                title={label}
                onClick={() => {
                  const first =
                    key === "ov"
                      ? "overview"
                      : MENU.find((m) => m.group === label)?.id;
                  setPage(first);
                  setSel(0);
                }}
                className={`mx-1 block w-10 rounded py-1.5 text-[10px] uppercase ${
                  isActive
                    ? "bg-blue-500/20 text-blue-200"
                    : "text-gray-500 hover:bg-gray-800"
                }`}
              >
                {key}
              </button>
            );
          })}
        </nav>

        {/* Second column: pages of the selected component. */}
        <nav className="w-44 shrink-0 overflow-auto border-r border-gray-800 bg-gray-900 py-2">
          <div className="px-3 pb-1 text-[9px] uppercase tracking-widest text-gray-600">
            {group || "Start"}
          </div>
          {(group ? groupPages : MENU.filter((m) => m.id === "overview")).map(
            (item) => (
              <button
                key={item.id}
                onClick={() => {
                  setPage(item.id);
                  setSel(0);
                }}
                className={`block w-full px-3 py-1.5 text-left text-[11px] ${
                  page === item.id
                    ? "bg-gray-800 text-gray-100"
                    : "text-gray-400 hover:bg-gray-800/60"
                }`}
              >
                {item.label}
              </button>
            )
          )}
        </nav>

        {/* Master list. */}
        <div className="w-56 shrink-0 overflow-auto border-r border-gray-800 bg-gray-950">
          {rows.map((row, index) => (
            <MasterRow
              key={`${page}-${row.title}-${index}`}
              title={row.title}
              sub={row.sub}
              selected={index === Math.min(sel, rows.length - 1)}
              onClick={() => setSel(index)}
            />
          ))}
        </div>

        {/* Detail pane. */}
        <main className="min-w-0 flex-1 overflow-auto">{detail}</main>

        {/* Compact permanent rail. */}
        <aside className="w-60 shrink-0 overflow-auto border-l border-gray-800 bg-gray-900">
          <div className="border-b border-gray-800 px-3 py-1.5 text-[10px] uppercase tracking-widest text-gray-500">
            Usage
          </div>
          {RAIL.map((account) => (
            <div
              key={account.account}
              className="border-b border-gray-800 px-3 py-2"
            >
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-gray-200">{account.account}</span>
                <span className="text-[9px] text-gray-600">
                  {account.provider}
                </span>
              </div>
              <div className="mt-1 flex gap-1">
                {account.bars.map((bar) => {
                  const pct = barPct(bar);
                  return (
                    <div key={bar.dim} className="flex-1" title={barText(bar)}>
                      <div className="h-1 rounded bg-gray-800">
                        <div
                          className={`h-1 rounded ${pctTone(pct)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-0.5 truncate text-[9px] text-gray-600">
                        {bar.dim.slice(0, 3)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>
      </div>

      {/* Status bar that becomes a logger panel. */}
      <section className="relative shrink-0 border-t border-gray-800 bg-gray-900">
        <div className="flex h-7 items-center gap-2 px-3 text-[10px]">
          <button
            onClick={() => setLogOpen(!logOpen)}
            className="rounded border border-gray-700 px-1 text-[9px] hover:bg-gray-800"
          >
            {logOpen ? "▾" : "▸"}
          </button>
          <span className="text-gray-400">log</span>
          {["info", "verbose", "debug"].map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded px-1.5 py-0.5 ${
                mode === m ? "bg-blue-500/20 text-blue-200" : "text-gray-600"
              }`}
            >
              {m}
            </button>
          ))}
          <button
            onClick={() => setHeaders(!headers)}
            className={`rounded border px-1.5 py-0.5 ${
              headers
                ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                : "border-gray-700 text-gray-600"
            }`}
          >
            headers
          </button>
          <span className="ml-auto truncate text-gray-600">
            {LOG.at(-1).t} · {LOG.at(-1).text}
          </span>
        </div>
        {logOpen && (
          <div className="absolute bottom-7 left-0 right-0 h-48 overflow-auto border-t border-gray-800 bg-gray-900/98 px-3 py-1 font-mono text-[10px]">
            {LOG.map((entry) => (
              <div key={entry.t} className="py-0.5">
                <span className="text-gray-600">{entry.t}</span>{" "}
                <span className="text-gray-500">[{entry.category}]</span>{" "}
                <span className="text-gray-200">{entry.text}</span>
                {mode !== "info" && (
                  <span className="ml-2 text-gray-500">{entry.detail}</span>
                )}
                {mode === "debug" && (
                  <div className="text-amber-300/80">
                    prompt: {entry.prompt}
                  </div>
                )}
              </div>
            ))}
            {headers &&
              HEADERS.map((h) => (
                <div key={h.t} className="border-t border-gray-800 py-1">
                  <div className="text-amber-300">sent: {h.sent}</div>
                  <div className="text-amber-300">received: {h.received}</div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
