/**
 * frontend/src/hooks/usePoll.mjs - one polling loop for every page.
 *
 * Runs a loader once, then on an interval and whenever the window regains
 * focus, so pages do not each reimplement the same three triggers.
 */

import { useEffect, useRef } from "react";

/**
 * Polls an async loader on an interval and on window focus.
 * @param {Function} loader - Async function to run.
 * @param {number} [intervalMs=15000] - Poll interval.
 * @returns {void}
 */
export function usePoll(loader, intervalMs = 15000) {
  // Keep the latest loader without restarting the timer on every render.
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!cancelled) loaderRef.current();
    };

    run();
    const timer = setInterval(run, intervalMs);
    window.addEventListener("focus", run);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", run);
    };
  }, [intervalMs]);
}
