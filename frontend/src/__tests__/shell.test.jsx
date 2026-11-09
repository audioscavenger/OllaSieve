import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "../App";

vi.mock("../services/api.mjs", () => ({
  getStatus: vi.fn().mockResolvedValue({ components: [{ id: "surf", name: "OllaSurf", port: 11400, state: "running" }, { id: "class", name: "OllaClass", port: 11401, state: "stopped" }] }),
  startComponent: vi.fn(),
  stopComponent: vi.fn(),
  getSettings: vi.fn().mockResolvedValue({ autoMode: true, autoRecovery: true, logWidth: "0" }),
  putSettings: vi.fn(),
  getUsage: vi.fn(),
  fetchToken: vi.fn(),
  getToken: vi.fn(),
}));

describe("shell", () => {
  beforeEach(() => {
    try { localStorage.clear(); } catch (_) { /* jsdom may not provide storage */ }
  });
  it("renders navbar controls and menu entries", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getAllByText("OllaSurf").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Overview").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Details").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Activity").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Settings").length).toBeGreaterThan(0);
    expect(screen.getAllByText("AUTO").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sounds").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Recovery").length).toBeGreaterThan(0);
  });
});