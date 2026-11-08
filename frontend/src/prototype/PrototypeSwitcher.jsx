import { useEffect, useState } from "react";

/**
 * THROWAWAY PROTOTYPE - floating variant switcher.
 *
 * Cycles three Gateway layout variants through the `variant` URL search param
 * (A, B, C). Arrow keys work too. It is deliberately loud so it is never
 * mistaken for part of the design.
 *
 * @returns {JSX.Element} The fixed bottom-centre switcher pill.
 */
export default function PrototypeSwitcher() {
  const keys = ["A", "B", "C"];
  const names = {
    A: "Ops console",
    B: "Cards and tabs",
    C: "Master and detail",
  };

  /** Current variant key, read from the URL once. */
  const [variant, setVariant] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("variant");
    return keys.includes(fromUrl) ? fromUrl : "A";
  });

  /** Moves the URL and the component to the next or previous variant. */
  const go = (step) => {
    const next =
      keys[(keys.indexOf(variant) + step + keys.length) % keys.length];
    const url = new URL(window.location.href);
    url.searchParams.set("prototype", "1");
    url.searchParams.set("variant", next);
    window.history.replaceState({}, "", url);
    setVariant(next);
  };

  /** Left and right arrow keys cycle variants, except while typing. */
  useEffect(() => {
    const onKey = (event) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-full border border-fuchsia-400/60 bg-gray-950/95 px-2 py-1 text-xs text-fuchsia-100 shadow-lg">
      <span className="mr-2 ml-1 uppercase tracking-widest text-fuchsia-300">
        prototype
      </span>
      <button
        className="rounded-full px-2 py-0.5 hover:bg-fuchsia-400/20"
        onClick={() => go(-1)}
        title="Previous variant"
      >
        ◀
      </button>
      <span className="px-2 font-semibold">
        {variant} · {names[variant]}
      </span>
      <button
        className="rounded-full px-2 py-0.5 hover:bg-fuchsia-400/20"
        onClick={() => go(1)}
        title="Next variant"
      >
        ▶
      </button>
    </div>
  );
}
