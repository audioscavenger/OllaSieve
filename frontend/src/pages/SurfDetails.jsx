import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Surf Details: Turn stats, per-category counts and pools.
 * @returns {JSX.Element}
 */
export default function SurfDetails() {
  const { t } = useTranslation();
  const [groups, setGroups] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    try {
      const [poolData, statsData] = await Promise.all([
        api.getPools(),
        api.getStats("surf", "day"),
      ]);

      const rows = poolData.pools || [];
      const map = new Map();

      for (const r of rows) {
        if (!map.has(r.name)) map.set(r.name, { name: r.name, entries: [] });
        map.get(r.name).entries.push(r);
      }

      setGroups(Array.from(map.values()));
      setStats(statsData);
    } catch (e) {
      setError(e && e.error ? e.error : "unreachable");
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">
        {t("nav.surf")} · {t("nav.details")}
      </h1>
      {error && (
        <div className="text-[11px] text-red-400">
          {t("errors.unreachable")}
        </div>
      )}

      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("surf.today")}
        </h2>
        {stats && stats.turns > 0 ? (
          <>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              <Stat label={t("surf.turns")} value={stats.turns} />
              <Stat label={t("surf.requests")} value={stats.requests} />
              <Stat label={t("surf.avgTurn")} value={`${stats.avgTurnMs} ms`} />
              <Stat label={t("surf.switches")} value={stats.switches} />
            </div>
            <div className="mt-3 space-y-1.5">
              {(stats.categories || []).map((c) => (
                <div
                  key={c.category}
                  className="flex items-center gap-3 text-[11px]"
                >
                  <span className="w-32 text-gray-300">{c.category}</span>
                  <div className="h-1.5 flex-1 rounded-full bg-gray-800">
                    <div
                      className="h-1.5 rounded-full bg-blue-400"
                      style={{
                        width: `${Math.min(100, (c.count / Math.max(stats.turns, 1)) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="w-10 text-right text-gray-400">
                    {c.count}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-2 text-[11px] text-gray-500">{t("empty.noTurns")}</p>
        )}
      </section>

      {groups.length === 0 && !error && (
        <div className="text-[11px] text-gray-500">{t("empty.noPools")}</div>
      )}
      {groups.map((pool) => (
        <section
          key={pool.name}
          className="rounded-xl border border-gray-800 bg-gray-900/60 p-4"
        >
          <h2 className="text-sm font-semibold text-gray-100">
            {t("surf.pool")} · {pool.name}
          </h2>
          <div className="mt-2 space-y-1.5">
            {pool.entries.map((e) => (
              <div
                key={e.id || `${pool.name}-${e.model}`}
                className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]"
              >
                <span className="text-gray-500">#{e.rank}</span>
                <span className="flex-1 px-2 text-gray-200">{e.model}</span>
                <span className="text-gray-400">{e.provider}</span>
                <span className="px-2 text-gray-500">{e.account}</span>
                <span className="text-emerald-400">{e.state || "ok"}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * Big number with a caption.
 * @param {object} props
 * @param {string} props.label - Caption.
 * @param {string|number} props.value - Number.
 * @returns {JSX.Element}
 */
function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-gray-950/70 px-3 py-2">
      <div className="text-xl font-semibold text-gray-100">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-gray-500">
        {label}
      </div>
    </div>
  );
}
