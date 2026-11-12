import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Logger from "../components/Logger";
import "../i18n.mjs";

/** Minimal EventSource double that lets a test push events. */
class FakeEventSource {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.listeners = {};
    FakeEventSource.instances.push(this);
  }

  addEventListener(name, fn) {
    this.listeners[name] = fn;
  }

  close() {
    this.closed = true;
  }

  emit(event) {
    if (this.listeners.log) this.listeners.log({ data: JSON.stringify(event) });
  }
}

/** Builds one log event in the backend shape. */
function event(id, extra = {}) {
  return {
    id,
    ts: `2026-11-09T10:00:0${id % 10}.000Z`,
    level: "info",
    service: "OllaSurf",
    type: "prompt_sent",
    category: "implement",
    message: `event ${id}`,
    provider: "openai",
    model: "gpt-4",
    tokensIn: 5,
    tokensOut: 7,
    latencyMs: 120,
    prompt: "secret prompt",
    body: { model: "gpt-4" },
    headersSent: { authorization: "[redacted]" },
    headersReceived: null,
    ...extra,
  };
}

/** sessionStorage is missing in this jsdom build; stub it for the test. */
function stubSessionStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  globalThis.sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    clear: () => store.clear(),
  };

  return store;
}

describe("logger panel", () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    globalThis.EventSource = FakeEventSource;
    stubSessionStorage();
  });

  afterEach(() => {
    delete globalThis.EventSource;
  });

  it("shows one line per Turn in info mode", async () => {
    render(<Logger expanded base="" />);
    const source = FakeEventSource.instances[0];
    source.emit(event(1));
    source.emit(event(2));

    await waitFor(() =>
      expect(screen.getByText("event 2")).toBeInTheDocument()
    );
    expect(screen.queryByText(/openai\/gpt-4/)).not.toBeInTheDocument();
    expect(screen.queryByText(/secret prompt/)).not.toBeInTheDocument();
  });

  it("verbose adds provider, model, tokens and latency", async () => {
    render(<Logger expanded base="" />);
    FakeEventSource.instances[0].emit(event(1));
    fireEvent.click(screen.getByRole("button", { name: "verbose" }));
    await waitFor(() =>
      expect(screen.getByText(/openai\/gpt-4/)).toBeInTheDocument()
    );
    expect(screen.getByText(/5→7 tok/)).toBeInTheDocument();
    expect(screen.getByText(/120ms/)).toBeInTheDocument();
  });

  it("debug adds the prompt and body", async () => {
    render(<Logger expanded base="" />);
    FakeEventSource.instances[0].emit(event(1));
    fireEvent.click(screen.getByRole("button", { name: "debug" }));
    await waitFor(() =>
      expect(screen.getByText(/prompt: secret prompt/)).toBeInTheDocument()
    );
    expect(screen.getByText(/body:/)).toBeInTheDocument();
  });

  it("the headers switch reveals redacted headers in any mode", async () => {
    render(<Logger expanded base="" />);
    FakeEventSource.instances[0].emit(event(1));
    fireEvent.click(screen.getByRole("button", { name: "headers" }));
    await waitFor(() => expect(screen.getByText(/sent:/)).toBeInTheDocument());
    expect(screen.getByText(/\[redacted\]/)).toBeInTheDocument();
  });

  it("resumes from the stored cursor after a reload", () => {
    stubSessionStorage({ "logger.cursor": "7" });
    render(<Logger expanded base="" />);
    expect(FakeEventSource.instances[0].url).toContain("since=7");
  });

  it("ignores an event the replay repeats", async () => {
    render(<Logger expanded base="" />);
    const source = FakeEventSource.instances[0];
    source.emit(event(1));
    source.emit(event(1));
    await waitFor(() => expect(screen.getAllByText("event 1")).toHaveLength(1));
  });

  it("collapses to one line unless an Activity page opens it", () => {
    render(<Logger expanded={false} base="" />);
    expect(
      screen.queryByRole("button", { name: "info" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Live log")).toBeInTheDocument();
  });

  it("starts expanded on an Activity page", () => {
    render(<Logger expanded base="" />);
    expect(screen.getByRole("button", { name: "info" })).toBeInTheDocument();
  });
});

describe("logger panel without EventSource", () => {
  it("renders and stays quiet when the browser has no stream support", () => {
    delete globalThis.EventSource;
    stubSessionStorage();
    render(<Logger expanded base="" />);
    expect(screen.getByText("Live log")).toBeInTheDocument();
  });
});
