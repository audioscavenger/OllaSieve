import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  categoryForEvent,
  typeForEvent,
  chooseFile,
  playEventSound,
  resetManifest,
} from "../services/sounds.mjs";

const manifest = {
  categories: {
    thinking: { default: ["/assets/sounds/thinking/shovel-1.mp3"] },
    tool: {
      write: [
        "/assets/sounds/tool/write-1.mp3",
        "/assets/sounds/tool/write-2.mp3",
      ],
    },
    research: { default: ["/assets/sounds/research/dig-1.mp3"] },
    result: {
      good: ["/assets/sounds/result/good-1.mp3"],
      bad: ["/assets/sounds/result/bad-1.mp3"],
    },
  },
};

describe("sounds", () => {
  beforeEach(() => {
    resetManifest();
  });

  it("maps events to the category the agent is in", () => {
    expect(categoryForEvent({ type: "prompt_sent" })).toBe("thinking");
    expect(categoryForEvent({ type: "classification_reply" })).toBe("research");
    expect(categoryForEvent({ type: "tool_write" })).toBe("tool");
    expect(categoryForEvent({ type: "request_summary" })).toBe("result");
    expect(categoryForEvent({ type: "something_else" })).toBe(null);
  });

  it("the result outcome chooses a good or a bad sound", () => {
    expect(typeForEvent({ outcome: "ok" }, "result")).toBe("good");
    expect(typeForEvent({ outcome: "breach" }, "result")).toBe("bad");
    expect(typeForEvent({ level: "error" }, "result")).toBe("bad");
  });

  it("picks a random file from the matching pool", () => {
    const url = chooseFile(manifest, "tool", "write");
    expect(manifest.categories.tool.write).toContain(url);
  });

  it("falls back to the category default when the type has no pool", () => {
    expect(chooseFile(manifest, "thinking", "write")).toBe(
      "/assets/sounds/thinking/shovel-1.mp3"
    );
    expect(chooseFile(manifest, "research", "anything")).toBe(
      "/assets/sounds/research/dig-1.mp3"
    );
  });

  it("returns null when the pool is empty", () => {
    expect(
      chooseFile({ categories: { thinking: {} } }, "thinking", "default")
    ).toBe(null);
  });

  it("makes no sound request when the toggle is off", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;
    await playEventSound({ type: "prompt_sent" }, false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
