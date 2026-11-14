import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Gateway Settings: accounts, Pull preview, apply and undo.
 * @returns {JSX.Element}
 */
export default function GatewaySettings() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [plan, setPlan] = useState(null);
  const [msg, setMsg] = useState("");

  const [form, setForm] = useState({
    provider_id: "",
    label: "",
    auth_type: "",
  });

  const [editingId, setEditingId] = useState(null);

  const [token, setToken] = useState("");
  const [logWidth, setLogWidth] = useState("0");

  async function load() {
    try {
      const [accountData, snapshotData, settingsData, tokenData] =
        await Promise.all([
          api.getAccounts(),
          api.getSnapshots(),
          api.getSettings(),
          api.fetchToken(),
        ]);

      setAccounts(accountData.accounts || []);
      setSnapshots(snapshotData.snapshots || []);
      setLogWidth(String(settingsData.logWidth || "0"));
      setToken(tokenData.token || "");
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.unreachable"));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add() {
    try {
      if (editingId) {
        const payload = { label: form.label };
        if (form.credential) payload.credential = form.credential;
        await api.updateAccount(editingId, payload);
        setEditingId(null);
      } else {
        await api.createAccount({
          provider_id: form.provider_id,
          label: form.label,
          credential: form.credential || null,
        });
      }

      setForm({ provider_id: "", label: "", credential: "" });
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  function startEdit(account) {
    setEditingId(account.id);
    setForm({
      provider_id: account.provider_id || "",
      label: account.label || "",
      credential: "",
      base_url: account.base_url || "",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ provider_id: "", label: "", credential: "" });
  }

  async function remove(id) {
    try {
      await api.deleteAccount(id);
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  async function preview() {
    try {
      setPlan(await api.getPullPreview());
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  async function confirmPull() {
    try {
      const result = await api.applyPull();
      setMsg(
        t("pull.applied", {
          added: result.applied.added,
          changed: result.applied.changed,
        })
      );
      setPlan(null);
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  /** Persists the log width (0 means auto-detect from the terminal). */
  async function saveLogWidth() {
    try {
      const saved = await api.putSettings({ logWidth });
      setLogWidth(String(saved.logWidth || "0"));
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  async function undo() {
    try {
      const last = snapshots[0];

      if (!last) {
        setMsg(t("pull.noSnapshot"));

        return;
      }

      await api.restoreSnapshot(last.id);
      setMsg(t("pull.restored"));
      await load();
    } catch (e) {
      setMsg(e && e.error ? e.error : t("errors.generic"));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{t("settings.gatewayTitle")}</h1>
      {msg && <div className="text-[11px] text-gray-400">{msg}</div>}

      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("accounts.title")}
        </h2>
        <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
          <label className="flex flex-col gap-1">
            <span className="text-gray-400">{t("accounts.providerId")}</span>
            <input
              className="rounded bg-gray-950/60 px-2 py-1"
              value={form.provider_id}
              onChange={(e) =>
                setForm({ ...form, provider_id: e.target.value })
              }
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-gray-400">{t("accounts.label")}</span>
            <input
              className="rounded bg-gray-950/60 px-2 py-1"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-gray-400">{t("accounts.credential")}</span>
            <input
              type="password"
              className="rounded bg-gray-950/60 px-2 py-1"
              placeholder="sk-..."
              value={form.credential || ""}
              onChange={(e) => setForm({ ...form, credential: e.target.value })}
            />
          </label>
        </div>
        <div className="mt-2 flex gap-2">
          <button
            onClick={add}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500"
          >
            {editingId ? t("common.save") : t("common.add")}
          </button>
          {editingId && (
            <button
              onClick={cancelEdit}
              className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800"
            >
              {t("common.cancel")}
            </button>
          )}
        </div>
        <div className="mt-2 space-y-1.5">
          {accounts.map((account) => (
            <div
              key={account.id}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-2 rounded-lg bg-gray-950/60 px-3 py-1.5 text-[11px]"
            >
              <div className="min-w-0">
                <div className="truncate text-gray-200">{account.label}</div>
                <div className="truncate text-[10px] text-gray-500">
                  {account.provider_id}
                  {account.base_url ? ` · ${account.base_url}` : ""}
                  {account.provider_type ? ` · ${account.provider_type}` : ""}
                </div>
              </div>
              <button
                onClick={() => startEdit(account)}
                className="px-2 text-blue-400 hover:text-blue-300"
              >
                {t("common.edit")}
              </button>
              <button
                onClick={() => remove(account.id)}
                className="px-2 text-red-400 hover:text-red-300"
              >
                {t("common.remove")}
              </button>
            </div>
          ))}
          {accounts.length === 0 && (
            <div className="text-[11px] text-gray-500">
              {t("empty.noAccounts")}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("manager.title")}
        </h2>
        <div className="mt-2 space-y-2 text-[11px] text-gray-300">
          <div className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-2">
            <span>{t("manager.token")}</span>
            <span className="font-mono text-gray-500">
              {token ? `${token.slice(0, 6)}...` : t("empty.noData")}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-2">
            <span>{t("manager.origin")}</span>
            <span className="text-emerald-400">{t("manager.on")}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-2">
            <span>{t("manager.logWidth")}</span>
            <span className="flex items-center gap-2">
              <input
                className="w-16 rounded bg-gray-900 px-2 py-0.5 text-right"
                value={logWidth}
                onChange={(e) => setLogWidth(e.target.value)}
                aria-label={t("manager.logWidth")}
              />
              <button
                onClick={saveLogWidth}
                className="rounded-lg border border-gray-700 px-2 py-0.5 hover:bg-gray-800"
              >
                {t("common.save")}
              </button>
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("pull.title")}
        </h2>
        <div className="mt-2 flex gap-2">
          <button
            onClick={preview}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium hover:bg-blue-500"
          >
            {t("pull.preview")}
          </button>
          <button
            onClick={undo}
            className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800"
          >
            {t("pull.undo")}
          </button>
        </div>
        {plan && (
          <div className="mt-3 space-y-2 text-[11px]">
            <div className="flex gap-4 text-gray-300">
              <span>{t("pull.added", { n: plan.counts.added })}</span>
              <span>{t("pull.changed", { n: plan.counts.changed })}</span>
              <span>
                {t("pull.conflicting", { n: plan.counts.conflicting })}
              </span>
              <span>{t("pull.ignored", { n: plan.counts.ignored })}</span>
            </div>
            <div className="space-y-1">
              {plan.added.map((row) => (
                <div
                  key={`add-${row.provider_id}`}
                  className="text-emerald-300"
                >
                  + {row.provider_id} ({row.label})
                </div>
              ))}
              {plan.changed.map((row) => (
                <div key={`chg-${row.id}`} className="text-amber-300">
                  ~ {row.provider_id}: {row.from.label} → {row.to.label}
                </div>
              ))}
              {plan.conflicting.map((row) => (
                <div key={`con-${row.provider}`} className="text-red-300">
                  ! {row.provider}: {row.reason}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={confirmPull}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-medium hover:bg-emerald-500"
              >
                {t("pull.confirm")}
              </button>
              <button
                onClick={() => setPlan(null)}
                className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800"
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
