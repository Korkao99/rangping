import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { LangRoot } from "./lib/i18n";
import "./styles.css";

createRoot(document.getElementById("root")).render(<React.StrictMode><LangRoot><App /></LangRoot></React.StrictMode>);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
