import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Surf Settings: edit pool rank and entries.
 * @returns {JSX.Element}
 */
export default function SurfSettings() {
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
      for (const r of rows) {
        if (!map.has(r.name)) map.set(r.name, { name: r.name, entries: [] });
        map.get(r.name).entries.push(r);
      }
      setGroups(Array.from(map.values()));
    } catch (e) {
      setMsg(e && e.error ? e.error : "unreachable");
    }
  }
  useEffect(() => { load(); }, []);

  async function add() {
    try {
      await api.createPool({ name, model, provider, account, rank: 0 });
      setName(""); setModel(""); setProvider(""); setAccount("");
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }
  async function remove(id) {
    try {
      await api.deletePool(id);
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }
  async function move(id, rank) {
    try {
      await api.updatePool(id, { rank });
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Surf Settings</h1>
      {msg && <div className="text-[11px] text-red-400">{msg}</div>}
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">Add entry</h2>
        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="pool" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="model" value={model} onChange={(e) => setModel(e.target.value)} />
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="provider" value={provider} onChange={(e) => setProvider(e.target.value)} />
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="account" value={account} onChange={(e) => setAccount(e.target.value)} />
        </div>
        <button onClick={add} className="mt-2 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500">
          Add
        </button>
      </section>
      {groups.map((pool) => (
        <section key={pool.name || pool.id} className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
          <h2 className="text-sm font-semibold text-gray-100">Pool · {pool.name}</h2>
          <div className="mt-2 space-y-1.5">
            {(pool.entries || []).map((e) => (
              <div key={e.id || e.model} className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]">
                <span className="text-gray-500">#{e.rank}</span>
                <span className="flex-1 px-2 text-gray-200">{e.model}</span>
                <span className="text-gray-400">{e.provider}</span>
                <button onClick={() => move(e.id, (e.rank || 0) + 1)} className="px-2 text-gray-500 hover:text-gray-200">↓</button>
                <button onClick={() => move(e.id, Math.max(0, (e.rank || 0) - 1))} className="px-2 text-gray-500 hover:text-gray-200">↑</button>
                <button onClick={() => remove(e.id)} className="px-2 text-red-400 hover:text-red-300">✕</button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}