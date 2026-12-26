import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYTICS_HOST_ALLOWLIST, isAnalyticsHost } from "@/vn-core/analytics/host-guard";
import { initGA4, initGTM, initGoogleAdsTag } from "@/vn-core/analytics/gtm";

const GTM_ID = "GTM-TEST123";
const GA4_ID = "G-TEST12345";
const ADS_ID = "AW-123456789/AbCdEfGhIjK";

/** Reemplaza window.location por uno con el hostname pedido (jsdom corre en localhost). */
function setHostname(hostname: string): void {
  vi.stubGlobal("location", { ...window.location, hostname, href: `http://${hostname}/` });
}

const gtmScripts = () => document.querySelectorAll('script[src*="googletagmanager.com/gtm.js"]');
const gtagScripts = () => document.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]');
const adsMarkers = () => document.querySelectorAll("meta[data-aw-id]");
const gtmNoscript = () => document.querySelectorAll('noscript iframe[src*="googletagmanager.com/ns.html"]');

function initAll(): void {
  initGTM(GTM_ID);
  initGA4(GA4_ID);
  initGoogleAdsTag(ADS_ID);
}

function clearInjected(): void {
  document.head.querySelectorAll("script, meta[data-aw-id]").forEach((el) => el.remove());
  document.body.querySelectorAll("noscript").forEach((el) => el.remove());
  delete (window as { dataLayer?: unknown[] }).dataLayer;
  delete (window as { gtag?: unknown }).gtag;
}

beforeEach(() => {
  clearInjected();
});
afterEach(() => {
  vi.unstubAllGlobals();
  clearInjected();
});

describe("host-guard · allowlist por hostname (idéntica a #430)", () => {
  it("la allowlist es exactamente vientonorte.io, www y ro", () => {
    expect([...ANALYTICS_HOST_ALLOWLIST]).toEqual(["vientonorte.io", "www.vientonorte.io", "ro.vientonorte.io"]);
  });
  it("permite vientonorte.io, www y ro", () => {
    expect(isAnalyticsHost("vientonorte.io")).toBe(true);
    expect(isAnalyticsHost("www.vientonorte.io")).toBe(true);
    expect(isAnalyticsHost("ro.vientonorte.io")).toBe(true);
  });
  it("bloquea localhost, 127.0.0.1, preview y dominios parecidos", () => {
    for (const h of ["localhost", "127.0.0.1", "0.0.0.0", "evil-vientonorte.io", "vientonorte.io.evil.com", "preview.vientonorte.io", ""]) {
      expect(isAnalyticsHost(h)).toBe(false);
    }
  });
  it("/qa/ vive en vientonorte.io: el hostname sigue permitido", () => {
    expect(new URL("https://vientonorte.io/qa/").hostname).toBe("vientonorte.io");
    expect(isAnalyticsHost(new URL("https://vientonorte.io/qa/").hostname)).toBe(true);
  });
});

describe("gtm.ts · en hosts locales no se inyecta nada", () => {
  for (const host of ["127.0.0.1", "localhost"]) {
    it(`${host}: initGTM, initGA4 e initGoogleAdsTag no inyectan GTM, gtag ni Ads`, () => {
      setHostname(host);
      initAll();
      expect(gtmScripts()).toHaveLength(0);
      expect(gtmNoscript()).toHaveLength(0);
      expect(gtagScripts()).toHaveLength(0);
      expect(adsMarkers()).toHaveLength(0);
      expect(window.dataLayer).toBeUndefined();
      expect(window.gtag).toBeUndefined();
    });
  }
});

describe("gtm.ts · en los hosts de producción sigue igual", () => {
  for (const host of ["vientonorte.io", "www.vientonorte.io", "ro.vientonorte.io"]) {
    it(`${host}: se inyectan GTM, gtag (GA4) y el script de Ads`, () => {
      setHostname(host);
      initAll();
      expect(gtmScripts()).toHaveLength(1);
      expect(document.querySelectorAll(`script[data-ga4-id="${GA4_ID}"]`)).toHaveLength(1);
      expect(adsMarkers()).toHaveLength(1);
      // Ads reutiliza el gtag.js de GA4: un solo gtag/js.
      expect(gtagScripts()).toHaveLength(1);
    });
    it(`${host}: Ads solo, sin GA4, carga su propio gtag/js`, () => {
      setHostname(host);
      initGoogleAdsTag(ADS_ID);
      expect(gtagScripts()).toHaveLength(1);
      expect(gtagScripts()[0].getAttribute("src")).toContain("AW-123456789");
    });
  }
});
