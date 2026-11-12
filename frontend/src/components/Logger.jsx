import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { playEventSound } from "../services/sounds.mjs";

/** sessionStorage key holding the newest event id the page has seen. */
const CURSOR_KEY = "logger.cursor";

/** How many events the panel keeps in view. */
const MAX_ROWS = 200;

/**
 * Reads the resume cursor so a reload continues where the last one stopped.
 * @returns {number} Last seen event id, or 0.
 */
function readCursor() {
  try {
    return Number(sessionStorage.getItem(CURSOR_KEY)) || 0;
  } catch (_) {
    return 0;
  }
}

/**
 * Stores the resume cursor.
 * @param {number} id - Event id.
 * @returns {void}
 */
function writeCursor(id) {
  try {
    sessionStorage.setItem(CURSOR_KEY, String(id));
  } catch (_) {
    /* Storage may be unavailable; the stream still works, it just restarts. */
  }
}

/**
 * Global collapsible logger panel fed by Server-Sent Events.
 * @param {object} props
 * @param {boolean} [props.expanded] - Start expanded (Activity pages).
 * @param {string} [props.base] - Base URL for the stream (tests pass "").
 * @param {boolean} [props.sounds] - Play sounds for incoming events.
 * @returns {JSX.Element}
 */
export default function Logger({
  expanded = false,
  base = "",
  sounds = false,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(expanded);
  const [mode, setMode] = useState("info");
  const [showHeaders, setShowHeaders] = useState(false);
  const [rows, setRows] = useState([]);
  const cursorRef = useRef(readCursor());
  // The stream effect must not reopen when the toggle flips, so read sounds
  // through a ref instead of capturing the prop.
  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;

  useEffect(() => {
    if (!expanded) return undefined;
    // Activity pages start expanded; a route change keeps the user's choice.
    setOpen(true);

    return undefined;
  }, [expanded]);

  useEffect(() => {
    let source = null;

    /** Adds one event, ignoring a duplicate the reconnect replay may repeat. */
    function addEvent(event) {
      if (!event || typeof event.id !== "number") return;

      if (event.id <= cursorRef.current) return;
      cursorRef.current = event.id;
      writeCursor(event.id);
      // Sounds are keyed by what the agent is doing and by the outcome; with the
      // toggle off this returns before fetching the manifest.
      playEventSound(event, soundsRef.current);
      setRows((prev) => {
        const next = [...prev, event];

        return next.length > MAX_ROWS
          ? next.slice(next.length - MAX_ROWS)
          : next;
      });
    }

    /** Opens the stream, resuming from the last id the page stored. */
    function connect() {
      if (typeof EventSource === "undefined") return;
      const url = `${base}/api/logs/stream?since=${cursorRef.current}`;
      source = new EventSource(url);
      source.addEventListener("log", (message) => {
        try {
          addEvent(JSON.parse(message.data));
        } catch (_) {
          /* A malformed line must not stop the stream. */
        }
      });
    }

    connect();

    return () => {
      if (source) source.close();
    };
  }, [base]);

  const last = rows[rows.length - 1];

  /** One event row, filtered by the current mode. */
  function renderRow(event) {
    return (
      <div key={event.id} className="py-0.5">
        <div className="flex gap-2 truncate">
          <span className="shrink-0 text-gray-600">
            {String(event.ts || "").slice(11, 19)}
          </span>
          <span className="shrink-0 text-gray-500">
            [{event.category || event.type}]
          </span>
          <span className="truncate text-gray-200">{event.message}</span>
        </div>
        {mode !== "info" && (
          <div className="pl-10 text-gray-500 truncate">
            {event.provider}/{event.model}
            {event.tokensIn !== null && event.tokensIn !== undefined
              ? ` · ${event.tokensIn}→${event.tokensOut} tok`
              : ""}
            {event.latencyMs !== null && event.latencyMs !== undefined
              ? ` · ${event.latencyMs}ms`
              : ""}
          </div>
        )}
        {mode === "debug" && (
          <>
            {event.prompt && (
              <div className="pl-10 text-amber-300/80 truncate">
                prompt: {event.prompt}
              </div>
            )}
            {event.body && (
              <div className="pl-10 text-amber-300/60 truncate">
                body: {JSON.stringify(event.body)}
              </div>
            )}
          </>
        )}
        {showHeaders && (event.headersSent || event.headersReceived) && (
          <div className="pl-10 text-amber-300/70">
            {event.headersSent && (
              <div className="truncate">
                sent: {JSON.stringify(event.headersSent)}
              </div>
            )}
            {event.headersReceived && (
              <div className="truncate">
                received: {JSON.stringify(event.headersReceived)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end p-3">
      <div className="pointer-events-auto w-[34rem] max-w-[calc(100vw-1.5rem)] rounded-xl border border-gray-700 bg-gray-900/95 shadow-2xl">
        <button
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px]"
        >
          <span className="h-1 w-8 shrink-0 rounded-full bg-gray-600" />
          <span className="shrink-0 text-gray-300">{t("logger.title")}</span>
          <span className="truncate text-gray-500">
            {last
              ? `${String(last.ts || "").slice(11, 19)} · ${last.message}`
              : t("empty.noData")}
          </span>
          <span className="ml-auto shrink-0 text-gray-500">
            {open ? "▾" : "▸"}
          </span>
        </button>
        {open && (
          <div className="border-t border-gray-800 px-3 py-2">
            <div className="mb-2 flex items-center gap-1">
              {["info", "verbose", "debug"].map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] ${
                    mode === m
                      ? "bg-blue-500/20 text-blue-200"
                      : "text-gray-500 hover:bg-gray-800"
                  }`}
                >
                  {t(`logger.${m}`)}
                </button>
              ))}
              <button
                onClick={() => setShowHeaders(!showHeaders)}
                aria-pressed={showHeaders}
                className={`ml-auto rounded-full border px-2.5 py-0.5 text-[10px] ${
                  showHeaders
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                    : "border-gray-700 text-gray-500"
                }`}
              >
                {t("logger.headers")}
              </button>
            </div>
            <div className="h-40 overflow-auto font-mono text-[10px]">
              {rows.length === 0 ? (
                <div className="text-gray-600">{t("empty.noData")}</div>
              ) : (
                rows.map(renderRow)
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
