import { useTranslation } from "react-i18next";
import { useState } from "react";

/**
 * Collapsible logger sheet (placeholder; filled in T10).
 * @param {object} props
 * @param {boolean} [props.expanded] - start expanded.
 * @returns {JSX.Element}
 */
export default function Logger({ expanded = false }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(expanded);
  return (
    <section className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end p-3">
      <div className="pointer-events-auto w-[34rem] rounded-xl border border-gray-700 bg-gray-900/95 shadow-2xl">
        <button
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px]"
        >
          <span className="h-1 w-8 rounded-full bg-gray-600" />
          <span className="text-gray-300">{t("logger.title")}</span>
          <span className="ml-auto text-gray-500">{open ? "▾" : "▸"}</span>
        </button>
        {open && (
          <div className="border-t border-gray-800 px-3 py-2 text-[10px] text-gray-500">
            {t("empty.noData")}
          </div>
        )}
      </div>
    </section>
  );
}