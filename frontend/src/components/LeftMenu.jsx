import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";

/**
 * Grouped left menu. Lists pages only; the usage rail never becomes a page.
 * Takes no props: routing state comes from the router.
 * @returns {JSX.Element}
 */
export default function LeftMenu() {
  const { t } = useTranslation();

  const groups = [
    {
      name: "OllaSurf",
      items: [
        { to: "/surf/details", label: t("nav.details") },
        { to: "/surf/activity", label: t("nav.activity") },
        { to: "/surf/settings", label: t("nav.settings") },
      ],
    },
    {
      name: "OllaClass",
      items: [
        { to: "/class/details", label: t("nav.details") },
        { to: "/class/activity", label: t("nav.activity") },
        { to: "/class/settings", label: t("nav.settings") },
      ],
    },
    {
      name: "Gateway",
      items: [{ to: "/gateway/settings", label: t("nav.settings") }],
    },
  ];

  const linkClass = ({ isActive }) =>
    `block w-full rounded-lg px-3 py-1.5 text-left text-[11px] ${
      isActive
        ? "bg-gray-800 text-gray-100"
        : "text-gray-400 hover:bg-gray-800/60 hover:text-gray-200"
    }`;

  return (
    <nav className="w-60 shrink-0 overflow-auto border-r border-gray-800 bg-gray-900 px-2 py-3">
      <NavLink to="/overview" className={linkClass} end>
        {t("nav.overview")}
      </NavLink>
      {groups.map((g) => (
        <div key={g.name} className="mb-3 mt-3">
          <div className="mb-1 flex items-center gap-2 px-3 text-[10px] uppercase tracking-widest text-gray-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {g.name}
          </div>
          {g.items.map((it) => (
            <NavLink key={it.to} to={it.to} className={linkClass}>
              {it.label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
