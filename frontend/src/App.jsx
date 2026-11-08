import { useState } from "react";
import Overview from "./pages/Overview";
import UsageRail from "./pages/UsageRail";
import GatewayPrototype from "./prototype/GatewayPrototype";

/** True only when the page is opened as a layout prototype. */
const isPrototype =
  new URLSearchParams(window.location.search).get("prototype") === "1";

/**
 * Main application component.
 * Three-column layout: left nav switches the main view (Overview or
 * Usage Rail), and the right rail is a persistent vertical section
 * showing the three usage bars, per the gateway plan (step 7).
 * With `?prototype=1` it renders the throwaway Gateway layout prototypes
 * instead (see src/prototype).
 * @returns {JSX.Element} The main app UI.
 */
function App() {
  // Which page the left nav is showing in the main column.
  // "overview" shows the control console; "usage" shows the rail detail.
  const [page, setPage] = useState("overview");

  // Style for the active nav item vs idle ones.
  const navItem = (active) =>
    active
      ? "p-3 rounded-lg bg-blue-500/20 border border-blue-500/30 text-blue-200"
      : "p-3 rounded-lg hover:bg-gray-800 transition-colors text-gray-300";

  if (isPrototype) {
    return <GatewayPrototype />;
  }

  return (
    <div className="h-screen flex flex-row bg-gray-900 text-white">
      {/* Left Nav */}
      <nav className="w-64 shrink-0 bg-gray-900 border-r border-gray-700 flex flex-col">
        <div className="p-4 border-b border-gray-700">
          <h1 className="text-xl font-bold">OllaSieve</h1>
          <p className="text-sm text-gray-400 mt-1">Gateway Manager</p>
        </div>
        <ul className="flex flex-col gap-1 p-2">
          <li className={navItem(page === "overview")}>
            <button
              className="w-full text-left hover:text-white flex items-center gap-2"
              onClick={() => setPage("overview")}
            >
              <span className="w-4 h-4 flex items-center justify-center text-blue-300">
                📊
              </span>
              Overview
            </button>
          </li>
          <li className={navItem(page === "usage")}>
            <button
              className="w-full text-left hover:text-white flex items-center gap-2"
              onClick={() => setPage("usage")}
            >
              <span className="w-4 h-4 flex items-center justify-center text-gray-500">
                📈
              </span>
              Usage Rail
            </button>
          </li>
        </ul>
      </nav>

      {/* Main Content: switches between Overview and the rail detail */}
      <main className="flex-1 min-w-0 p-8 overflow-auto">
        {page === "overview" ? <Overview /> : <UsageRail />}
      </main>

      {/* Right Rail: persistent vertical usage section, hidden on the
          usage page so the rail is never shown twice */}
      {page === "overview" && (
        <aside className="w-80 shrink-0 bg-gray-900 border-l border-gray-700 overflow-auto">
          <UsageRail />
        </aside>
      )}
    </div>
  );
}

export default App;
