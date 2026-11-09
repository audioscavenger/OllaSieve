import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "../App";

const stats = {
  surf: {
    component: "surf",
    window: "day",
    turns: 3,
    requests: 7,
    avgTurnMs: 640,
    switches: 2,
    categories: [{ category: "implement", count: 3 }],
    recent: [
      {
        id: "turn-1",
        category: "implement",
        provider: "openai",
        model: "gpt-4",
        requests: 2,
        tokens_in: 10,
        tokens_out: 20,
        duration_ms: 500,
        switches: 1,
        outcome: "ok",
        ts: "2026-11-09 10:00:00",
      },
    ],
  },
  class: {
    component: "class",
    window: "day",
    classifications: 4,
    avgConfidence: 0.91,
    avgLatencyMs: 600,
    categories: [{ category: "implement", count: 4 }],
    recent: [
      {
        id: 1,
        category: "implement",
        confidence: 0.91,
        latency_ms: 600,
        ts: "2026-11-09 10:00:00",
      },
    ],
  },
};

vi.mock("../services/api.mjs", () => ({
  getStatus: vi.fn().mockResolvedValue({
    components: [
      { id: "surf", name: "OllaSurf", port: 11400, state: "running" },
      { id: "class", name: "OllaClass", port: 11401, state: "stopped" },
    ],
  }),
  startComponent: vi.fn(),
  stopComponent: vi.fn(),
  getSettings: vi
    .fn()
    .mockResolvedValue({ autoMode: true, autoRecovery: true, logWidth: "0" }),
  putSettings: vi.fn(),
  getUsage: vi.fn().mockResolvedValue({ accounts: [] }),
  getStats: vi.fn((component) => Promise.resolve(stats[component])),
  getPools: vi.fn().mockResolvedValue({ pools: [] }),
  createPool: vi.fn(),
  updatePool: vi.fn(),
  deletePool: vi.fn(),
  getAccounts: vi.fn().mockResolvedValue({ accounts: [] }),
  createAccount: vi.fn(),
  updateAccount: vi.fn(),
  deleteAccount: vi.fn(),
  getSnapshots: vi.fn().mockResolvedValue({ snapshots: [] }),
  createSnapshot: vi.fn(),
  restoreSnapshot: vi.fn(),
  fetchToken: vi.fn(),
  getToken: vi.fn(),
}));

describe("shell", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch (_) {
      /* jsdom may not provide storage */
    }
  });

  it("renders navbar controls and menu entries", async () => {
    render(<App />);
    await waitFor(() =>
      expect(screen.getAllByText("OllaSurf").length).toBeGreaterThan(0)
    );
    expect(screen.getAllByText("Overview").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Details").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Activity").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Settings").length).toBeGreaterThan(0);
    expect(screen.getAllByText("AUTO").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sounds").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Recovery").length).toBeGreaterThan(0);
  });
});
