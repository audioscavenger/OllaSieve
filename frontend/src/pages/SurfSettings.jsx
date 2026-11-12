import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import * as api from "../services/api.mjs";

/**
 * Surf Settings: add, remove and reorder pool entries.
 * @returns {JSX.Element}
 */
export default function SurfSettings() {
  const { t } = useTranslation();
  const [groups, setGroups] = useState([]);
  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [provider, setProvider] = useState("");
  const [account, setAccount] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      const data = await api.getPools();
      const rows = data.pools || [];
      const map = new Map();

      for (const row of rows) {
        if (!map.has(row.name))
          map.set(row.name, { name: row.name, entries: [] });
        map.get(row.name).entries.push(row);
      }

      setGroups(Array.from(map.values()));
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.unreachable"));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    try {
      await api.createPool({ name, model, provider, account, rank: 0 });
      setName("");
      setModel("");
      setProvider("");
      setAccount("");
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  async function remove(id) {
    try {
      await api.deletePool(id);
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  async function move(id, rank) {
    try {
      await api.updatePool(id, { rank });
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">
        {t("nav.surf")} · {t("nav.settings")}
      </h1>
      {msg && <div className="text-[11px] text-red-400">{msg}</div>}
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("pools.addEntry")}
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
          <input
            className="rounded bg-gray-950/60 px-2 py-1"
            placeholder={t("pools.name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="rounded bg-gray-950/60 px-2 py-1"
            placeholder={t("pools.model")}
            value={model}
            onChange={(e) => setModel(e.target.value)}
          />
          <input
            className="rounded bg-gray-950/60 px-2 py-1"
            placeholder={t("pools.provider")}
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />
          <input
            className="rounded bg-gray-950/60 px-2 py-1"
            placeholder={t("pools.account")}
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          />
        </div>
        <button
          onClick={add}
          className="mt-2 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500"
        >
          {t("common.add")}
        </button>
      </section>
      {groups.map((pool) => (
        <section
          key={pool.name}
          className="rounded-xl border border-gray-800 bg-gray-900/60 p-4"
        >
          <h2 className="text-sm font-semibold text-gray-100">
            {t("surf.pool")} · {pool.name}
          </h2>
          <div className="mt-2 space-y-1.5">
            {pool.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]"
              >
                <span className="text-gray-500">#{entry.rank}</span>
                <span className="flex-1 px-2 text-gray-200">{entry.model}</span>
                <span className="text-gray-400">{entry.provider}</span>
                <button
                  aria-label={t("pools.moveDown")}
                  onClick={() => move(entry.id, (entry.rank || 0) + 1)}
                  className="px-2 text-gray-500 hover:text-gray-200"
                >
                  ↓
                </button>
                <button
                  aria-label={t("pools.moveUp")}
                  onClick={() =>
                    move(entry.id, Math.max(0, (entry.rank || 0) - 1))
                  }
                  className="px-2 text-gray-500 hover:text-gray-200"
                >
                  ↑
                </button>
                <button
                  aria-label={t("common.remove")}
                  onClick={() => remove(entry.id)}
                  className="px-2 text-red-400 hover:text-red-300"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
      {groups.length === 0 && (
        <div className="text-[11px] text-gray-500">{t("empty.noPools")}</div>
      )}
    </div>
  );
}
