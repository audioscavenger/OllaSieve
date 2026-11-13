import { useTranslation } from "react-i18next";

/**
 * Top navbar with four controls: AUTO, sounds, and Start/Stop for each of the
 * two components. There is no recovery pill: a stalled agent is not a dead
 * listener, so restarting a server cannot fix it.
 * @param {object} props
 * @param {Array} props.components - status components.
 * @param {boolean} props.autoMode - AUTO toggle state.
 * @param {boolean} props.sounds - sounds toggle.
 * @param {number} [props.fontScale=1] - UI font scale.
 * @param {Function} props.onToggleAuto - toggle auto.
 * @param {Function} props.onToggleSounds - toggle sounds.
 * @param {Function} [props.onToggleFontScale] - cycle font scale.
 * @param {Function} props.onStart - start component.
 * @param {Function} props.onStop - stop component.
 * @returns {JSX.Element}
 */
export default function Navbar({
  components = [],
  autoMode,
  sounds,
  fontScale = 1,
  onToggleAuto,
  onToggleSounds,
  onToggleFontScale,
  onStart,
  onStop,
}) {
  const { t } = useTranslation();
  const surf = components.find((c) => c.id === "surf");
  const cls = components.find((c) => c.id === "class");

  const pill = (label, status, on, onClick) => (
    <button
      onClick={onClick}
      className={`flex flex-col items-start rounded-full border px-3 py-1 text-left text-[11px] ${
        on
          ? "border-emerald-500/40 bg-emerald-500/10"
          : "border-gray-700 bg-gray-900"
      }`}
    >
      <span className={on ? "text-emerald-200" : "text-gray-400"}>{label}</span>
      <span className="text-[9px] text-gray-500">{status}</span>
    </button>
  );

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-gray-800 bg-gray-900 px-4">
      <div>
        <div className="text-sm font-bold leading-none">{t("app.title")}</div>
        <div className="text-[10px] text-gray-500">{t("app.subtitle")}</div>
      </div>
      <div className="ml-2 flex items-center gap-3 text-[10px] text-gray-400">
        {components.map((c) => (
          <span key={c.id} className="flex items-center gap-1">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                c.state === "running" ? "bg-emerald-400" : "bg-gray-600"
              }`}
            />
            {c.name}
            <span className="text-gray-600">:{c.port}</span>
          </span>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {pill(
          t("navbar.auto"),
          autoMode ? t("navbar.on") : t("navbar.off"),
          autoMode,
          onToggleAuto
        )}
        {pill(
          t("navbar.sounds"),
          sounds ? t("navbar.on") : t("navbar.off"),
          sounds,
          onToggleSounds
        )}
        {pill(
          t("navbar.textSize"),
          `${Math.round(fontScale * 100)}%`,
          fontScale !== 1,
          onToggleFontScale
        )}
        {pill(
          t("navbar.surf"),
          surf ? surf.state : t("navbar.stopped"),
          surf && surf.state === "running",
          () =>
            surf && surf.state === "running" ? onStop("surf") : onStart("surf")
        )}
        {pill(
          t("navbar.class"),
          cls ? cls.state : t("navbar.stopped"),
          cls && cls.state === "running",
          () =>
            cls && cls.state === "running" ? onStop("class") : onStart("class")
        )}
      </div>
    </header>
  );
}
