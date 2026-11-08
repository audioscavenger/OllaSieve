import Overview from "./pages/Overview";
import UsageRail from "./pages/UsageRail";

/**
 * Main application component.
 * Renders the OllaSieve dashboard with overview and usage rail.
 * @returns {JSX.Element} The main app UI.
 */
function App() {
  return (
    <div className="h-screen flex flex-row bg-gray-900 text-white">
      {/* Left Nav */}
      <nav className="w-64 shrink-0 bg-gray-900 border-r border-gray-700 flex flex-col">
        <div className="p-4 border-b border-gray-700">
          <h1 className="text-xl font-bold">OllaSieve</h1>
          <p className="text-sm text-gray-400 mt-1">Gateway Manager</p>
        </div>
        <ul className="flex flex-col gap-1 p-2">
          <li className="p-3 rounded-lg bg-blue-500/20 border border-blue-500/30">
            <a
              href="#"
              className="text-blue-200 hover:text-white flex items-center gap-2"
            >
              <span className="w-4 h-4 flex items-center justify-center text-blue-300">
                📊
              </span>
              Overview
            </a>
          </li>
          <li className="p-3 rounded-lg hover:bg-gray-800 transition-colors">
            <a
              href="#"
              className="text-gray-300 hover:text-white flex items-center gap-2"
            >
              <span className="w-4 h-4 flex items-center justify-center text-gray-500">
                📈
              </span>
              Usage Rail
            </a>
          </li>
        </ul>
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-8 overflow-auto">
        <Overview />
        <UsageRail />
      </main>
    </div>
  );
}

export default App;
