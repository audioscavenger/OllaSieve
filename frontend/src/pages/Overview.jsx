import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Overview page: core components + control.
 * @returns {JSX.Element}
 */
export default function Overview() {
  const { t } = useTranslation();
  const [components, setComponents] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api.getStatus();
        if (!cancelled) setComponents(data.components || []);
      } catch (e) {
        if (!cancelled) setError(e && e.error ? e.error : "unreachable");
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

  return (
    <div className="space-y-4">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{t("overview.title")}</h1>
          <p className="text-[11px] text-gray-500">{t("overview.subtitle")}</p>
        </div>
        <button className="rounded-lg border border-gray-700 px-3 py-1.5 text-[11px] hover:bg-gray-800">
          {t("overview.pull")}
        </button>
      </div>
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-gray-100">
            {t("overview.components")}
          </h2>
          <p className="mt-0.5 text-[11px] text-gray-500">
            {t("overview.componentsSub")}
          </p>
        </div>
        {error && (
          <div className="text-[11px] text-red-400">
            {t("errors.unreachable")}
          </div>
        )}
        <div className="space-y-2">
          {components.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-lg bg-gray-950/60 px-3 py-2"
            >
              <div>
                <div className="text-xs text-gray-200">{c.name}</div>
                <div className="text-[10px] text-gray-500">
                  :{c.port} · {c.state}
                </div>
              </div>
              <span
                className={`text-[11px] ${c.state === "running" ? "text-emerald-400" : "text-gray-500"}`}
              >
                {c.state}
              </span>
            </div>
          ))}
          {components.length === 0 && !error && (
            <div className="text-[11px] text-gray-500">{t("empty.noData")}</div>
          )}
        </div>
      </section>
    </div>
  );
}
