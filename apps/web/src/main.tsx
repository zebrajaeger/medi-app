import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import "./styles.css";

registerSW({
  immediate: true,
  onNeedRefresh() {
    window.dispatchEvent(new Event("medi-pwa-update-ready"));
  },
  onOfflineReady() {
    window.dispatchEvent(new Event("medi-pwa-offline-ready"));
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
