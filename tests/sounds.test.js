// tests/sounds.test.js - sound manifest and URL serving from disk.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");

const {
  buildManifest,
  typeOf,
  SOUND_CATEGORIES,
} = require("../backend/gateway/sounds");

describe("sounds", () => {
  test("splits a numbered file name into its type", () => {
    assert.equal(typeOf("write-3.mp3"), "write");
    assert.equal(typeOf("good-12.wav"), "good");
    assert.equal(typeOf("default.ogg"), "default");
  });

  test("groups files by category and type with a URL each", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ollasieve-sounds-"));

    try {
      for (const [category, files] of [
        ["thinking", ["shovel-1.mp3", "shovel-2.mp3"]],
        ["tool", ["write-1.mp3", "read-1.mp3"]],
        ["result", ["good-1.mp3", "bad-1.mp3"]],
      ]) {
        fs.mkdirSync(path.join(dir, category), { recursive: true });

        for (const file of files) {
          fs.writeFileSync(path.join(dir, category, file), "");
        }
      }

      const manifest = buildManifest(dir);
      assert.deepEqual(
        Object.keys(manifest.categories).sort(),
        [...SOUND_CATEGORIES].sort()
      );
      assert.equal(manifest.categories.thinking.shovel.length, 2);
      assert.equal(
        manifest.categories.tool.write[0],
        "/assets/sounds/tool/write-1.mp3"
      );
      assert.deepEqual(manifest.categories.result.good, [
        "/assets/sounds/result/good-1.mp3",
      ]);
      assert.deepEqual(manifest.categories.research, {});
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a missing folder yields an empty manifest, not a crash", () => {
    const manifest = buildManifest(
      path.join(os.tmpdir(), "ollasieve-missing-sounds")
    );

    assert.deepEqual(manifest.categories.thinking, {});
  });
});
