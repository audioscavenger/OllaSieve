import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import SurfDetails from "../pages/SurfDetails";
import ClassDetails from "../pages/ClassDetails";
import SurfActivity from "../pages/SurfActivity";
import ClassActivity from "../pages/ClassActivity";
import "../i18n.mjs";

vi.mock("../services/api.mjs", () => ({
  getPools: vi.fn().mockResolvedValue({
    pools: [
      {
        id: 1,
        name: "implement",
        model: "gpt-4",
        provider: "openai",
        account: "acct-1",
        rank: 0,
      },
    ],
  }),
  getStats: vi.fn((component) =>
    Promise.resolve(
      component === "surf"
        ? {
            component: "surf",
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
          }
        : {
            component: "class",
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
          }
    )
  ),
}));

describe("stats pages", () => {
  it("Surf Details shows Turn stats and pools", async () => {
    render(<SurfDetails />);
    await waitFor(() => expect(screen.getByText("640 ms")).toBeInTheDocument());
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    expect(screen.getAllByText("7").length).toBeGreaterThan(0);
    expect(screen.getByText("gpt-4")).toBeInTheDocument();
    expect(screen.getAllByText("implement").length).toBeGreaterThan(0);
  });

  it("Class Details shows classifications, confidence and latency", async () => {
    render(<ClassDetails />);
    await waitFor(() => expect(screen.getByText("0.91")).toBeInTheDocument());
    expect(screen.getAllByText("4").length).toBeGreaterThan(0);
    expect(screen.getByText("600 ms")).toBeInTheDocument();
  });

  it("Surf Activity lists recent Turns", async () => {
    render(<SurfActivity />);
    await waitFor(() =>
      expect(screen.getByText("openai/gpt-4")).toBeInTheDocument()
    );
    expect(screen.getByText(/2 Requests/)).toBeInTheDocument();
  });

  it("Class Activity lists recent classifications", async () => {
    render(<ClassActivity />);
    await waitFor(() => expect(screen.getByText("0.91")).toBeInTheDocument());
    expect(screen.getByText("600 ms")).toBeInTheDocument();
  });
});
