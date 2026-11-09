import { useTranslation } from "react-i18next";

/**
 * ClassSettings page (stub; filled in later tickets).
 * @returns {JSX.Element}
 */
export default function ClassSettings() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">ClassSettings</h1>
      <p className="text-[11px] text-gray-500">{t("empty.noData")}</p>
    </div>
  );
}
