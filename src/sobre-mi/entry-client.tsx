import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "../styles/chillax-local.css";
import "../styles/globals.css";
import "../styles/global.css";
import "../styles/design-system.css";
import "../styles/ro-portfolio.css";
import { CanonicalSobreMi } from "./CanonicalSobreMi";
import { isRoPortfolioSite } from "../lib/site-contact";
import { loadTranslation } from "../lib/i18n/loader";
import { readStoredLanguage } from "../lib/language-storage";
import { initTracking } from "../lib/track";
import { analyticsConfig } from "../vn-core/analytics/config";
import { bootGtmIfGranted } from "../lib/consent";

if (isRoPortfolioSite()) {
  document.documentElement.setAttribute("data-ro-portfolio", "1");
}

const rootEl = document.getElementById("sobre-mi-root");
if (!rootEl) throw new Error("No se encontró #sobre-mi-root");

const app = (
  <StrictMode>
    <CanonicalSobreMi />
  </StrictMode>
);

const lang = readStoredLanguage();
await loadTranslation(lang);

if (lang === "es" && rootEl.firstElementChild) {
  hydrateRoot(rootEl, app);
} else {
  createRoot(rootEl).render(app);
}

bootGtmIfGranted(analyticsConfig.gtmId);
initTracking();
