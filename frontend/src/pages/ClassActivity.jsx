import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Class Activity: recent classifications, newest first.
 * @returns {JSX.Element}
 */
export default function ClassActivity() {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api.getStats("class", "day");
        if (!cancelled) setRows(data.recent || []);
      } catch (e) {
        if (!cancelled) setError(e && e.error ? e.error : "unreachable");
      }
    }
    load();
    const id = setInterval(load, 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">
        {t("nav.class")} · {t("nav.activity")}
      </h1>
      {error && (
        <div className="text-[11px] text-red-400">
          {t("errors.unreachable")}
        </div>
      )}
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("activity.classifications")}
        </h2>
        {rows.length === 0 ? (
          <p className="mt-2 text-[11px] text-gray-500">
            {t("empty.noClassifications")}
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-[11px] text-gray-300">
            {rows.map((row) => (
              <li key={row.id} className="flex gap-2">
                <span className="w-16 shrink-0 text-gray-600">
                  {String(row.ts).slice(11, 19)}
                </span>
                <span className="w-28 shrink-0 text-gray-400">
                  {row.category}
                </span>
                <span className="text-gray-500">{row.confidence}</span>
                <span className="ml-auto text-gray-500">
                  {row.latency_ms} ms
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
