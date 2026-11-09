import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Permanent right usage rail reading /api/usage.
 * @returns {JSX.Element}
 */
export default function RightRail() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState([]);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api.getUsage("day");
        if (!cancelled) setAccounts(data.accounts || []);
      } catch (_) {
        /* ignore */
      }
    }
    load();
    const id = setInterval(load, 15000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  function barPct(bar) {
    if (!bar || bar.cap === null || bar.cap === 0) return 0;
    return Math.min(100, Math.round((bar.used / bar.cap) * 100));
  }
  function barText(bar) {
    if (!bar) return "";
    if (bar.cap === null) return `${bar.used} · ${bar.source}`;
    return `${bar.used} / ${bar.cap}`;
  }
  function pctTone(pct) {
    if (pct >= 90) return "bg-red-500";
    if (pct >= 70) return "bg-amber-400";
    return "bg-blue-400";
  }

  return (
    <aside className="w-80 shrink-0 space-y-3 overflow-auto border-l border-gray-800 bg-gray-900 p-3">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-gray-500">
        <span>{t("rail.title")}</span>
        <span>
          {accounts.length} {t("rail.accounts")}
        </span>
      </div>
      {accounts.map((a) => (
        <div
          key={a.account}
          className="rounded-lg border border-gray-800 bg-gray-900 p-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-200">
              {a.account}
            </span>
            <span className="text-[10px] text-gray-500">{a.provider}</span>
          </div>
          <div className="mt-2 space-y-2">
            {["requests", "tokens", "dollars"].map((dim) => {
              const bar = a.bars[dim];
              const pct = barPct(bar);
              const breach = bar && bar.cap !== null && pct >= 90;
              return (
                <div key={dim}>
                  <div className="flex justify-between text-[10px] text-gray-400">
                    <span>{t(`rail.${dim}`)}</span>
                    <span>{barText(bar)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-gray-800">
                    <div
                      className={`h-1.5 rounded-full ${pctTone(pct)} ${breach ? "animate-pulse" : ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-0.5 flex justify-between text-[9px] text-gray-600">
                    <span>{pct}%</span>
                    <span>{bar ? bar.source : "none"}</span>
                  </div>
                  {breach && (
                    <div className="text-[9px] text-red-400">
                      {bar.cap - bar.used} {t("rail.breach")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <button
            onClick={() => setOpen(open === a.account ? null : a.account)}
            className="mt-2 text-[10px] text-blue-300 hover:underline"
          >
            {t("rail.breakdown")}
          </button>
          {open === a.account && (
            <div className="mt-2 space-y-1 text-[10px] text-gray-400">
              {(a.models || []).map((m) => (
                <div key={m.model} className="flex justify-between">
                  <span>{m.model}</span>
                  <span>
                    {m.requests} req · {m.tokens} tok
                  </span>
                </div>
              ))}
              {(a.models || []).length === 0 && <div>{t("empty.noData")}</div>}
            </div>
          )}
        </div>
      ))}
      {accounts.length === 0 && (
        <div className="text-[11px] text-gray-500">{t("empty.noData")}</div>
      )}
    </aside>
  );
}
