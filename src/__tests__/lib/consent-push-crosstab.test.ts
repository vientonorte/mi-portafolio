import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pushDataLayer } from "@/vn-core/analytics/gtm";
import { trackPageView } from "@/vn-core/analytics/fo-events";
import { VNTracker } from "@/vn-core/analytics/tracker";
import { acceptConsent, bootGtmIfGranted, rejectConsent } from "@/lib/consent";

/**
 * Hackdr N1 · pushDataLayer, page_view (fo-events y VNTracker.page) y los gtag directos no
 * encolan nada en el dataLayer sin aceptación; el page_view pendiente se emite al aceptar.
 * Hackdr N3 · revocar en otra pestaña (evento `storage`) aplica consent update denied aquí.
 */
const KEY = "vn-consent-v1";
const setChoice = (granted: boolean | null) => {
  if (granted === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify({ analytics: granted, ads: granted, ts: 1, version: 1 }));
};
type DL = { dataLayer?: unknown[] };
const dl = () => (window as unknown as DL).dataLayer ?? [];
const events = () =>
  dl()
    .map((x) => (x as { event?: string }).event)
    .filter(Boolean);
const consentUpdates = () =>
  dl().filter((x) => {
    const a = x as { 0?: unknown; 1?: unknown; length?: number };
    return typeof (x as { length?: number }).length === "number" && a[0] === "consent" && a[1] === "update";
  }) as ArrayLike<unknown>[];
const lastConsentUpdate = () => {
  const u = consentUpdates();
  return u.length ? (u[u.length - 1][2] as Record<string, string>) : null;
};

beforeEach(() => {
  localStorage.clear();
  (window as unknown as DL).dataLayer = [];
  // stub inline de gtag (como en los HTML): empuja sus argumentos al dataLayer
  (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    ((window as unknown as DL).dataLayer as unknown[]).push(arguments);
  };
});
afterEach(() => localStorage.clear());

describe("N1 · pushDataLayer y page_view pasan por el gate de consentimiento", () => {
  for (const [label, choice] of [["sin elección", null], ["rechazado", false]] as const) {
    it(`${label}: pushDataLayer, trackPageView y VNTracker no encolan nada`, () => {
      setChoice(choice);
      pushDataLayer({ event: "agenda_kickoff_click" });
      trackPageView("/servicios/", "Servicios");
      const t = new VNTracker({ project: "mi-portafolio", enabled: true });
      t.track({ feature: "cta", step: "click", result: "success" });
      t.page("/servicios/", "Servicios");
      expect(dl()).toEqual([]);
    });
  }

  it("aceptado: pushDataLayer y page_view sí se encolan", () => {
    setChoice(true);
    pushDataLayer({ event: "agenda_kickoff_click" });
    trackPageView("/servicios/", "Servicios");
    expect(events()).toContain("agenda_kickoff_click");
    expect(events()).toContain("page_view");
  });

  it("acepta durante la sesión: el page_view pendiente se emite una sola vez al aceptar", () => {
    setChoice(null);
    trackPageView("/servicios/", "Servicios");
    expect(events()).not.toContain("page_view");
    acceptConsent();
    expect(events().filter((e) => e === "page_view")).toHaveLength(1);
    const pv = dl().find((x) => (x as { event?: string }).event === "page_view") as { page_path?: string };
    expect(pv.page_path).toBe("/servicios/");
  });

  it("D1 · rechaza y luego acepta desde «Preferencias» en la misma carga: 0 page_views", () => {
    setChoice(null);
    trackPageView("/servicios/", "Servicios");
    rejectConsent();
    acceptConsent(); // reabierto desde «Preferencias de cookies»
    expect(events().filter((e) => e === "page_view")).toHaveLength(0);
  });

  it("D1 · rechazo en otra pestaña y luego aceptar aquí: 0 page_views", () => {
    bootGtmIfGranted("GTM-TESTTEST", () => {});
    setChoice(null);
    trackPageView("/servicios/", "Servicios");
    setChoice(false);
    window.dispatchEvent(
      new StorageEvent("storage", { key: KEY, newValue: null, storageArea: window.localStorage }),
    );
    acceptConsent();
    expect(events().filter((e) => e === "page_view")).toHaveLength(0);
  });

  it("rechaza durante la sesión: el page_view pendiente no se emite", () => {
    setChoice(null);
    trackPageView("/servicios/", "Servicios");
    rejectConsent();
    expect(events()).not.toContain("page_view");
  });
});

describe("N3 · revocar en otra pestaña", () => {
  const storageFromOtherTab = (newValue: string | null) =>
    window.dispatchEvent(
      new StorageEvent("storage", { key: KEY, newValue, storageArea: window.localStorage }),
    );

  it("otra pestaña revoca → esta pestaña aplica consent update denied", () => {
    bootGtmIfGranted("GTM-TESTTEST", () => {});
    setChoice(true);
    acceptConsent();
    expect(lastConsentUpdate()?.analytics_storage).toBe("granted");
    // la otra pestaña escribe el rechazo
    const rejected = JSON.stringify({ analytics: false, ads: false, ts: 2, version: 1 });
    setChoice(false);
    storageFromOtherTab(rejected);
    expect(lastConsentUpdate()?.analytics_storage).toBe("denied");
    expect(lastConsentUpdate()?.ad_storage).toBe("denied");
  });

  it("después de revocar en otra pestaña, esta pestaña ya no encola eventos", () => {
    bootGtmIfGranted("GTM-TESTTEST", () => {});
    setChoice(true);
    setChoice(false);
    storageFromOtherTab(null);
    pushDataLayer({ event: "agenda_kickoff_click" });
    expect(events()).not.toContain("agenda_kickoff_click");
  });

  it("un cambio de otra clave en otra pestaña no toca el consentimiento", () => {
    bootGtmIfGranted("GTM-TESTTEST", () => {});
    setChoice(true);
    acceptConsent();
    const before = consentUpdates().length;
    window.dispatchEvent(new StorageEvent("storage", { key: "otra-clave", storageArea: window.localStorage }));
    expect(consentUpdates().length).toBe(before);
  });
});
