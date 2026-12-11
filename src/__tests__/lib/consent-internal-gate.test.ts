import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireAdsConversion, initGA4, initGoogleAdsTag, initGTM } from "@/vn-core/analytics/gtm";
import { trackEvent } from "@/vn-core/analytics/fo-events";

/**
 * A5 (Hackdr, delta #421) · gate interno de consentimiento: initGTM, initGA4, initGoogleAdsTag,
 * fireAdsConversion y trackEvent no hacen nada sin aceptación guardada en `vn-consent-v1`.
 * Tras #432 las init* solo corren en hosts públicos (`isAnalyticsHost()`); el test simula
 * vientonorte.io para que el gate de consentimiento sea lo único que decide (si no, pasarían en vacío).
 */
const KEY = "vn-consent-v1";
const setChoice = (granted: boolean | null) => {
  if (granted === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify({ analytics: granted, ads: granted, ts: 1, version: 1 }));
};
const googleScripts = () =>
  document.querySelectorAll('script[data-gtm-id], script[data-ga4-id], meta[data-aw-id], script[src*="googletagmanager.com"]').length;

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, hostname: "vientonorte.io", href: "https://vientonorte.io/" });
  localStorage.clear();
  document.head.innerHTML = "";
  window.dataLayer = [];
  delete (window as unknown as { gtag?: unknown }).gtag;
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("A5 · gate interno de consentimiento en las funciones de carga y eventos", () => {
  for (const [label, choice] of [["sin elección", null], ["rechazado", false]] as const) {
    it(`${label}: initGTM / initGA4 / initGoogleAdsTag no inyectan nada`, () => {
      setChoice(choice);
      initGTM("GTM-TESTTEST");
      initGA4("G-TESTTEST");
      initGoogleAdsTag("AW-123456789");
      expect(googleScripts()).toBe(0);
    });

    it(`${label}: trackEvent y fireAdsConversion no empujan nada`, () => {
      setChoice(choice);
      const calls: unknown[] = [];
      window.gtag = (...args: unknown[]) => calls.push(args);
      trackEvent("cta_click", { id: "x" });
      trackEvent("generate_lead");
      fireAdsConversion("AW-123456789/abc");
      expect(window.dataLayer).toHaveLength(0);
      expect(calls).toHaveLength(0);
    });
  }

  it("aceptado: initGTM, initGA4 e initGoogleAdsTag inyectan y trackEvent empuja", () => {
    setChoice(true);
    initGTM("GTM-TESTTEST");
    initGA4("G-TESTTEST");
    initGoogleAdsTag("AW-123456789");
    expect(googleScripts()).toBeGreaterThan(0);
    trackEvent("cta_click", { id: "x" });
    expect((window.dataLayer ?? []).length).toBeGreaterThan(0);
  });

  it("vn-consent-v1 corrupto se trata como sin consentimiento", () => {
    localStorage.setItem(KEY, "{not json");
    initGTM("GTM-TESTTEST");
    expect(googleScripts()).toBe(0);
  });
});
