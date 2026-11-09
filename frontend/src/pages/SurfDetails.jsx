import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Surf Details: pools and turn stats.
 * @returns {JSX.Element}
 */
export default function SurfDetails() {
  const { t } = useTranslation();
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState(null);

  async function load() {
    try {
      const data = await api.getPools();
      const rows = data.pools || [];
      const map = new Map();
      for (const r of rows) {
        if (!map.has(r.name)) map.set(r.name, { name: r.name, entries: [] });
        map.get(r.name).entries.push(r);
      }
      setGroups(Array.from(map.values()));
    } catch (e) {
      setError(e && e.error ? e.error : "unreachable");
    }
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Surf Details</h1>
      {error && <div className="text-[11px] text-red-400">{t("errors.unreachable")}</div>}
      {groups.length === 0 && !error && (
        <div className="text-[11px] text-gray-500">{t("empty.noData")}</div>
      )}
      {groups.map((pool) => (
        <section key={pool.name || pool.id} className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
          <h2 className="text-sm font-semibold text-gray-100">Pool · {pool.name}</h2>
          <div className="mt-2 space-y-1.5">
            {(pool.entries || []).map((e) => (
              <div key={e.id || e.model} className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]">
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