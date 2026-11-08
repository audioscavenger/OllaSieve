import { useState } from "react";
import PrototypeSwitcher from "./PrototypeSwitcher";
import VariantA from "./variants/VariantA";
import VariantB from "./variants/VariantB";
import VariantC from "./variants/VariantC";

/*
 * THROWAWAY PROTOTYPE - Gateway page, three layout variants.
 *
 * Reachable only with `?prototype=1`. Pick a variant with `?variant=A|B|C`
 * or the floating bar. Nothing here is wired to the backend.
 *
 * Variant A: Ops console   - dense tables, docked logger strip.
 * Variant B: Cards and tabs- airy cards, floating logger sheet.
 * Variant C: Master/detail - icon rail, second column, master list + detail.
 *
 * @returns {JSX.Element} The selected prototype variant plus the switcher.
 */
export default function GatewayPrototype() {
  /** Variant key from the URL; defaults to A. */
  const [variant] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("variant");
    return ["A", "B", "C"].includes(fromUrl) ? fromUrl : "A";
  });

  return (
    <>
      {variant === "A" && <VariantA />}
      {variant === "B" && <VariantB />}
      {variant === "C" && <VariantC />}
      <PrototypeSwitcher />
    </>
  );
}
