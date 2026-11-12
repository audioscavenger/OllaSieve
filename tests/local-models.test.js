const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const {
  loadLocalProfiles,
  canAccept,
  displayInfo,
} = require("../backend/gateway/local-models");

describe("local-models", () => {
  const catalog = {
    models: [
      {
        id: "llama-3",
        local: true,
        resources: {
          vramMB: 8000,
          maxConcurrent: 2,
          maxContext: 8192,
          tokensPerSecond: 50,
        },
      },
      { id: "gpt-4", local: false },
    ],
  };

  test("loadLocalProfiles returns local profiles", () => {
    const profiles = loadLocalProfiles(catalog);
    assert.equal(profiles.length, 1);
    assert.equal(profiles[0].id, "llama-3");
    assert.equal(profiles[0].vramMB, 8000);
  });

  test("canAccept returns true when under limit", () => {
    const profile = { maxConcurrent: 2 };
    assert.equal(canAccept(profile, 0), true);
    assert.equal(canAccept(profile, 1), true);
    assert.equal(canAccept(profile, 2), false);
  });

  test("displayInfo shows no bar", () => {
    const profile = {
      vramMB: 8000,
      maxConcurrent: 2,
      maxContext: 8192,
      tokensPerSecond: 50,
    };

    const info = displayInfo(profile);
    assert.equal(info.showBar, false);
    assert.equal(info.showPercentage, false);
    assert.ok(info.resources);
  });
});
