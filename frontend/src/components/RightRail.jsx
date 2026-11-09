import { useTranslation } from "react-i18next";

/**
 * Permanent right usage rail (placeholder; filled in T4).
 * @param {object} props
 * @returns {JSX.Element}
 */
export default function RightRail() {
  const { t } = useTranslation();
  return (
    <aside className="w-80 shrink-0 space-y-3 overflow-auto border-l border-gray-800 bg-gray-900 p-3">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-gray-500">
        <span>{t("rail.title")}</span>
      </div>
      <div className="text-[11px] text-gray-500">{t("empty.noData")}</div>
    </aside>
  );
}