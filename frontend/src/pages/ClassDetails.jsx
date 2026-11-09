import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Class Details: classifications, average confidence and latency.
 * @returns {JSX.Element}
 */
export default function ClassDetails() {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api.getStats("class", "day");
        if (!cancelled) setStats(data);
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
        {t("nav.class")} · {t("nav.details")}
      </h1>
      {error && (
        <div className="text-[11px] text-red-400">
          {t("errors.unreachable")}
        </div>
      )}
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("class.title")}
        </h2>
        {stats && stats.classifications > 0 ? (
          <>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Stat
                label={t("class.classifications")}
                value={stats.classifications}
              />
              <Stat
                label={t("class.avgConfidence")}
                value={stats.avgConfidence}
              />
              <Stat
                label={t("class.avgLatency")}
                value={`${stats.avgLatencyMs} ms`}
              />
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
                        width: `${Math.min(
                          100,
                          (c.count / Math.max(stats.classifications, 1)) * 100
                        )}%`,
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
          <p className="mt-2 text-[11px] text-gray-500">
            {t("empty.noClassifications")}
          </p>
        )}
      </section>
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
