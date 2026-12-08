import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "../styles/chillax-local.css";
import "../styles/globals.css";
import "../styles/global.css";
import "../styles/design-system.css";
import { CampoPage } from "./CampoPage";
import { isStaticLocale } from "../lib/static-locale";
import { analyticsConfig } from "../vn-core/analytics/config";
import { initGTM } from "../vn-core/analytics/gtm";
import { initTracking } from "../lib/track";

const rootEl = document.getElementById("campo-root");
if (!rootEl) throw new Error("No se encontró #campo-root");

// Mismo bundle para /campo/ y /en/campo/: el idioma lo fija el prerender en <html lang>.
const htmlLang = document.documentElement.lang;
const locale = isStaticLocale(htmlLang) ? htmlLang : "es";

const app = (
  <StrictMode>
    <CampoPage locale={locale} />
  </StrictMode>
);

// Build: HTML prerenderizado → hidratar. Dev (vite): sin prerender → render.
if (rootEl.firstElementChild) {
  hydrateRoot(rootEl, app);
} else {
  createRoot(rootEl).render(app);
}

if (analyticsConfig.gtmId) initGTM(analyticsConfig.gtmId);
// Primer toque (UTM) siempre; Umami solo si hay VITE_UMAMI_WEBSITE_ID.
initTracking();
