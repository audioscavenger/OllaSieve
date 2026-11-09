import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Gateway Settings: accounts, Pull preview, undo.
 * @returns {JSX.Element}
 */
export default function GatewaySettings() {
  const [accounts, setAccounts] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ provider_id: "", label: "", auth_type: "" });

  async function load() {
    try {
      const a = await api.getAccounts();
      setAccounts(a.accounts || []);
      const s = await api.getSnapshots();
      setSnapshots(s.snapshots || s || []);
    } catch (e) {
      setMsg(e && e.error ? e.error : "unreachable");
    }
  }
  useEffect(() => { load(); }, []);

  async function add() {
    try {
      await api.createAccount(form);
      setForm({ provider_id: "", label: "", auth_type: "" });
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }
  async function remove(id) {
    try {
      await api.deleteAccount(id);
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }
  async function pull() {
    try {
      await api.createSnapshot({ entity: "accounts", table: "accounts", action: "pull", note: "pre-pull" });
      setMsg("snapshot captured");
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }
  async function undo() {
    try {
      const last = (snapshots || [])[0];
      if (last && last.id) {
        await api.restoreSnapshot(last.id);
        setMsg("restored");
        await load();
      } else {
        setMsg("no snapshot");
      }
    } catch (e) {
      setMsg(e && e.error ? e.error : "error");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Gateway Settings</h1>
      {msg && <div className="text-[11px] text-gray-400">{msg}</div>}
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">Accounts</h2>
        <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="provider_id" value={form.provider_id} onChange={(e) => setForm({ ...form, provider_id: e.target.value })} />
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <input className="rounded bg-gray-950/60 px-2 py-1" placeholder="auth_type" value={form.auth_type} onChange={(e) => setForm({ ...form, auth_type: e.target.value })} />
        </div>
        <button onClick={add} className="mt-2 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500">Add</button>
        <div className="mt-2 space-y-1.5">
          {accounts.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]">
              <span className="text-gray-200">{a.label}</span>
              <span className="text-gray-500">{a.provider_id}</span>
              <button onClick={() => remove(a.id)} className="px-2 text-red-400 hover:text-red-300">✕</button>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">Pull and undo</h2>
        <div className="mt-2 flex gap-2">
          <button onClick={pull} className="rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500">Pull config</button>
          <button onClick={undo} className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800">Undo last sync</button>
        </div>
      </section>
    </div>
  );
}