/**
 * frontend/src/services/sounds.mjs - sound selection and playback.
 *
 * Files never enter the bundle and are never preloaded: the manifest is fetched
 * once, a random file is picked from the matching pool, and only that URL is
 * loaded when it plays. With the toggle off nothing is fetched.
 */

import { getSounds } from "./api.mjs";

/** Cached manifest, so a busy stream fetches it once. */
let manifestPromise = null;

/**
 * Fetches and caches the sound manifest.
 * @returns {Promise<object>} Manifest grouped by category and type.
 */
function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = getSounds().catch(() => ({ categories: {} }));
  }

  return manifestPromise;
}

/**
 * Maps one log event to a sound category.
 * @param {object} event - Log event.
 * @returns {string|null} thinking | tool | research | result | null.
 */
export function categoryForEvent(event) {
  const type = String((event && event.type) || "");

  if (type === "tool" || type.startsWith("tool_")) return "tool";

  if (type === "prompt_sent" || type === "classification_prompt")
    return "thinking";

  if (type === "auto_switch") return "thinking";

  if (type === "classification_reply" || type === "provider_attempt")
    return "research";

  if (type === "request_summary" || type.includes("complete")) return "result";

  return null;
}

/**
 * Maps one log event to a sound type inside its category.
 * @param {object} event - Log event.
 * @param {string} category - Category from categoryForEvent().
 * @returns {string} Type key ("good", "bad", a tool name, or "default").
 */
export function typeForEvent(event, category) {
  if (category !== "result") return "default";
  const outcome = String((event && event.outcome) || "").toLowerCase();
  const level = String((event && event.level) || "").toLowerCase();

  if (
    outcome === "breach" ||
    outcome === "error" ||
    level === "error" ||
    level === "warn"
  ) {
    return "bad";
  }

  return "good";
}

/**
 * Picks a random file URL from a pool, falling back to the category default.
 * @param {object} manifest - Sound manifest.
 * @param {string} category - Sound category.
 * @param {string} type - Type key.
 * @returns {string|null} File URL, or null when the pool is empty.
 */
export function chooseFile(manifest, category, type) {
  const pools =
    manifest && manifest.categories ? manifest.categories[category] : null;

  if (!pools) return null;

  const pool =
    pools[type] && pools[type].length > 0 ? pools[type] : pools.default;

  if (!pool || pool.length === 0) return null;

  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Plays one event's sound. Does nothing when the toggle is off.
 * @param {object} event - Log event.
 * @param {boolean} enabled - Whether sounds are on.
 * @returns {Promise<void>}
 */
export async function playEventSound(event, enabled) {
  if (!enabled) return;
  const category = categoryForEvent(event);

  if (!category) return;
  const manifest = await loadManifest();
  const url = chooseFile(manifest, category, typeForEvent(event, category));

  if (!url) return;

  try {
    const audio = new Audio(url);
    await audio.play();
  } catch (_) {
    /* Browsers block autoplay until a gesture; silence is fine. */
  }
}

/**
 * Clears the cached manifest. Test seam.
 * @returns {void}
 */
export function resetManifest() {
  manifestPromise = null;
}
