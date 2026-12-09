import { useEffect, useState } from "react";
import { HelmetProvider } from "react-helmet-async";
import { unstable_HistoryRouter as HistoryRouter } from "react-router-dom";
import { PortfolioFrame } from "../App";
import { AnalyticsProvider } from "../vn-core/analytics/react";
import { analyticsConfig } from "../vn-core/analytics/config";
import { requireConsentForEvents } from "../vn-core/analytics/gtag-events";
import type { AnalyticsConfig } from "../vn-core/analytics/types";
import { CookieConsentBanner } from "../components/molecules/CookieConsentBanner";
import { ImageManifestProvider } from "../lib/ImageManifestProvider";
import { LanguageProvider } from "../lib/LanguageContext";
import SobreMi from "../pages/SobreMi";
import { apexHashRedirectUrl } from "./apex-hash-redirect";
import { createSobreMiHttpHistory } from "./http-history";

/**
 * La ficha no deja que el AnalyticsProvider cargue GTM/GA4/Ads por su cuenta: GTM lo carga
 * entry-client (`bootGtmIfGranted`) solo si hay aceptación en el aviso de cookies, y los
 * eventos de clic salen por `gtag('event', …)` (lib/analytics → gtag-events), con la misma regla.
 * Con `enabled: false` el tracker tampoco encola `page_view` en el dataLayer antes del consentimiento;
 * el page_view lo envía el Google tag del contenedor.
 */
requireConsentForEvents();

const sobreMiAnalyticsConfig: AnalyticsConfig = {
  ...analyticsConfig,
  enabled: false,
  gtmId: undefined,
  ga4Id: undefined,
  adsConversionId: undefined,
};

/**
 * Ficha pública en /sobre-mi/. `#/sobre-mi` no es otra página: index.html
 * la manda aquí antes de montar la SPA. Si el hash llega igual, se quita.
 * En el primer paint, `#/empresa/…` y `#/proyecto/…` en ro.vientonorte.io
 * salen a https://vientonorte.io/#/…, donde vive el HashRouter.
 * Un hash de otra ruta (#/proyectos) sale por origen + hash.
 */
export function CanonicalSobreMi() {
  const [history] = useState(() => createSobreMiHttpHistory());

  useEffect(() => {
    const stripSobreMiHash = (hash: string) =>
      hash === "#/sobre-mi" || hash === "#/sobre-mi/";

    const applyHash = () => {
      const hash = window.location.hash;
      if (stripSobreMiHash(hash)) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        return true;
      }
      const apex = apexHashRedirectUrl(hash, window.location.hostname);
      if (apex) {
        window.location.replace(apex);
        return true;
      }
      return false;
    };

    applyHash();

    const onHash = () => {
      if (applyHash()) return;
      const next = window.location.hash;
      if (!next.startsWith("#/")) return;
      const base = import.meta.env.BASE_URL || "/";
      const root = base.endsWith("/") ? base : `${base}/`;
      window.location.replace(`${window.location.origin}${root}${next}`);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <HelmetProvider>
      <LanguageProvider>
        <AnalyticsProvider config={sobreMiAnalyticsConfig}>
          <CookieConsentBanner />
          <HistoryRouter history={history}>
            <ImageManifestProvider>
              <PortfolioFrame>
                <SobreMi />
              </PortfolioFrame>
            </ImageManifestProvider>
          </HistoryRouter>
        </AnalyticsProvider>
      </LanguageProvider>
    </HelmetProvider>
  );
}
