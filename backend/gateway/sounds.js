/*
 * backend/gateway/sounds.js - Sound manifest built from files on disk.
 *
 * Files live under assets/sounds/<category>/<type>-<n>.mp3. The manifest groups
 * them by category and type and gives each a URL, so the browser can add files
 * without a rebuild and never preloads them into memory.
 */

const fs = require("fs");
const path = require("path");

/** Categories the client asks for, in display order. */
const SOUND_CATEGORIES = ["thinking", "tool", "research", "result"];

/**
 * Splits one file name into its type: "write-3.mp3" -> "write".
 * @param {string} fileName - File name inside a category folder.
 * @returns {string} Type key.
 */
function typeOf(fileName) {
  return path
    .basename(fileName)
    .replace(/\.[^.]+$/, "")
    .replace(/-\d+$/, "");
}

/**
 * Builds the manifest from the sound folder.
 *
 * @param {string} dir - Absolute path of assets/sounds.
 * @returns {object} Manifest: { categories: { <category>: { <type>: [url] } } }.
 */
function buildManifest(dir) {
  const categories = {};

  for (const category of SOUND_CATEGORIES) {
    categories[category] = {};
  }

  if (!dir || !fs.existsSync(dir)) {
    return { categories };
  }

  for (const category of fs.readdirSync(dir)) {
    const categoryDir = path.join(dir, category);

    if (!fs.statSync(categoryDir).isDirectory()) continue;

    if (!categories[category]) categories[category] = {};

    for (const file of fs.readdirSync(categoryDir)) {
      if (!/\.(mp3|wav|ogg)$/i.test(file)) continue;
      const type = typeOf(file);

      if (!categories[category][type]) categories[category][type] = [];
      categories[category][type].push(
        `/assets/sounds/${category}/${encodeURIComponent(file)}`
      );
    }
  }

  return { categories };
}

module.exports = { buildManifest, SOUND_CATEGORIES, typeOf };
