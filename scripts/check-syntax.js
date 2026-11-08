#!/usr/bin/env node
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const files = [
  "index.js",
  ...fs
    .readdirSync("backend")
    .filter((f) => f.endsWith(".js"))
    .map((f) => path.join("backend", f)),
];

for (const file of files) {
  try {
    execSync(`node --check ${file}`, { stdio: "pipe" });
    console.log(`OK: ${file}`);
  } catch (err) {
    console.error(`FAIL: ${file}`);
    console.error(err.stderr.toString());
    process.exit(1);
  }
}
console.log("All syntax checks passed.");
