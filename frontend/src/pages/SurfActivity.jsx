import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import * as api from "../services/api.mjs";

/**
 * Surf Activity: recent Turns, newest first.
 * @returns {JSX.Element}
 */
export default function SurfActivity() {
  const { t } = useTranslation();
  const [turns, setTurns] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api.getStats("surf", "day");
        if (!cancelled) setTurns(data.recent || []);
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
        {t("nav.surf")} · {t("nav.activity")}
      </h1>
      {error && (
        <div className="text-[11px] text-red-400">
          {t("errors.unreachable")}
        </div>
      )}
      <section className="rounded-xl border border-gray-800 bg-gray-900/60 p-4">
        <h2 className="text-sm font-semibold text-gray-100">
          {t("activity.turns")}
        </h2>
        {turns.length === 0 ? (
          <p className="mt-2 text-[11px] text-gray-500">{t("empty.noTurns")}</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className="rounded-lg bg-gray-950/60 px-3 py-2 text-[11px]"
              >
                <div className="flex gap-2">
                  <span className="text-gray-600">
                    {String(turn.ts).slice(11, 19)}
                  </span>
                  <span className="text-gray-400">{turn.category}</span>
                  <span className="text-gray-200">
                    {turn.provider}/{turn.model}
                  </span>
                  <span className="ml-auto text-gray-500">
                    {turn.requests} {t("surf.requests")}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-gray-500">
                  {turn.tokens_in + turn.tokens_out} {t("rail.tokens")} ·{" "}
                  {turn.duration_ms} ms · {turn.switches} {t("surf.switches")} ·{" "}
                  {turn.outcome}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
