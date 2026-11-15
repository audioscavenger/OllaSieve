/*
 * backend/common/jsonc.js - JSONC parser.
 *
 * Parses JSON with comments (// and block comments) and trailing commas.
 * by opencode.jsonc. Strips comments only outside of string literals.
 */

/**
 * Strips JSONC comments and trailing commas, then parses.
 * @param {string} text - Raw JSONC text.
 * @returns {any} Parsed value.
 * @throws {SyntaxError} When the cleaned text is not valid JSON.
 */
function parseJsonc(text) {
  let out = "";
  let i = 0;
  const n = text.length;
  let inString = false;
  while (i < n) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\" && i + 1 < n) {
        out += text[i + 1];
        i += 2;
        continue;
      }
      if (c === '"') inString = false;
      i += 1;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
      i += 1;
      continue;
    }
    if (c === "/" && i + 1 < n && text[i + 1] === "/") {
      while (i < n && text[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && i + 1 < n && text[i + 1] === "*") {
      i += 2;
      while (i < n && !(text[i] === "*" && i + 1 < n && text[i + 1] === "/"))
        i += 1;
      i += 2;
      continue;
    }
    out += c;
    i += 1;
  }
  out = out.replace(/,\s*([}\]])/g, "$1");
  return JSON.parse(out);
}

module.exports = { parseJsonc };