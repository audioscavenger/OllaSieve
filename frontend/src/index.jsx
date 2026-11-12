import React from "react";
import ReactDOM from "react-dom/client";
import "./i18n.mjs";
import App from "./App";
import "./index.css";

/**
 * Root application component.
 * Bootstraps and starts the OllaSieve service.
 * @returns {JSX.Element} The root app UI.
 */
const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

export default root;
