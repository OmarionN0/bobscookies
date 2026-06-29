import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./style.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* BrowserRouter gives your whole app access to routing */}
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

// ── Service Worker Registration ────────────────────────────────────────────────
// Only registered in production builds — Vite's dev server uses HMR instead.
// Skipping in development prevents the service worker from caching stale assets
// during active development.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(reg  => console.log("SW registered:", reg.scope))
      .catch(err => console.log("SW registration failed:", err));
  });
}
