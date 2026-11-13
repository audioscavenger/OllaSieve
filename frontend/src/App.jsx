import { useEffect, useState } from "react";
import "./i18n.mjs";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import Navbar from "./components/Navbar";
import LeftMenu from "./components/LeftMenu";
import RightRail from "./components/RightRail";
import Logger from "./components/Logger";
import Overview from "./pages/Overview";
import SurfDetails from "./pages/SurfDetails";
import SurfActivity from "./pages/SurfActivity";
import SurfSettings from "./pages/SurfSettings";
import ClassDetails from "./pages/ClassDetails";
import ClassActivity from "./pages/ClassActivity";
import ClassSettings from "./pages/ClassSettings";
import GatewaySettings from "./pages/GatewaySettings";
import * as api from "./services/api.mjs";

/**
 * Root application: router host with the four-region shell.
 * @returns {JSX.Element}
 */
function Shell() {
  const [components, setComponents] = useState([]);
  const [autoMode, setAutoMode] = useState(true);

  const [sounds, setSounds] = useState(() => {
    try {
      return localStorage.getItem("sounds") === "true";
    } catch (_) {
      return false;
    }
  });

  const [fontScale, setFontScale] = useState(() => {
    try {
      return Number(localStorage.getItem("fontScale")) || 1;
    } catch (_) {
      return 1;
    }
  });

  useEffect(() => {
    try {
      document.documentElement.style.zoom = String(fontScale);
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
      localStorage.setItem("fontScale", String(fontScale));
    } catch (_) {
      /* ignore */
    }
  }, [fontScale]);

  async function loadStatus() {
    try {
      const data = await api.getStatus();
      setComponents(data.components || []);
    } catch (_) {
      /* ignore */
    }
  }

  async function loadSettings() {
    try {
      const s = await api.getSettings();
      setAutoMode(Boolean(s.autoMode));
    } catch (_) {
      /* ignore */
    }
  }

  useEffect(() => {
    loadStatus();
    loadSettings();
    const id = setInterval(loadStatus, 15000);
    const onFocus = () => loadStatus();
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  async function handleToggleAuto() {
    const next = !autoMode;
    setAutoMode(next);

    try {
      await api.putSettings({ autoMode: next });
    } catch (_) {
      setAutoMode(autoMode);
    }
  }

  function handleToggleSounds() {
    const next = !sounds;
    setSounds(next);
    localStorage.setItem("sounds", String(next));
  }

  async function handleStart(id) {
    try {
      await api.startComponent(id);
      await loadStatus();
    } catch (_) {
      /* ignore */
    }
  }

  async function handleStop(id) {
    try {
      await api.stopComponent(id);
      await loadStatus();
    } catch (_) {
      /* ignore */
    }
  }

  // Activity pages open the logger; every other page keeps it to one line.
  const routeLocation = useLocation();
  const isActivity = routeLocation.pathname.includes("activity");

  return (
    <div className="flex h-screen flex-col bg-gray-950 text-gray-100">
      <Navbar
        components={components}
        autoMode={autoMode}
        sounds={sounds}
        fontScale={fontScale}
        onToggleFontScale={() =>
          setFontScale((s) => {
            const steps = [0.9, 1, 1.15, 1.3, 1.5];
            const i = steps.indexOf(s);

            return steps[(i + 1) % steps.length];
          })
        }
        onToggleAuto={handleToggleAuto}
        onToggleSounds={handleToggleSounds}
        onStart={handleStart}
        onStop={handleStop}
      />
      <div className="flex min-h-0 flex-1">
        <LeftMenu />
        <main className="min-w-0 flex-1 overflow-auto px-5 py-4">
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<Overview />} />
            <Route path="/surf/details" element={<SurfDetails />} />
            <Route path="/surf/activity" element={<SurfActivity />} />
            <Route path="/surf/settings" element={<SurfSettings />} />
            <Route path="/class/details" element={<ClassDetails />} />
            <Route path="/class/activity" element={<ClassActivity />} />
            <Route path="/class/settings" element={<ClassSettings />} />
            <Route path="/gateway/settings" element={<GatewaySettings />} />
          </Routes>
        </main>
        <RightRail />
      </div>
      <Logger expanded={isActivity} sounds={sounds} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  );
}
