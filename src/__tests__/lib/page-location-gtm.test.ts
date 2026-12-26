import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireAdsConversion, initGA4, initGTM, syncGtagPageLocation } from "@/vn-core/analytics/gtm";
import { trackPageView } from "@/vn-core/analytics/fo-events";
import { VNTracker } from "@/vn-core/analytics/tracker";
import { acceptConsent } from "@/lib/consent";

/**
 * Sprint 3 (MM-73) · B1 (TL review #445): en producción GA4 entra por el contenedor GTM, cuyo Google tag
 * lee `document.location` crudo. La defensa es `gtag('set', { page_location })` en el dataLayer,
 * ANTES de gtm.js y refrescado en cada page_view. gtag exige el objeto `arguments` (no un array).
 */
const KEY = "vn-consent-v1";
const ORIGIN = "https://vientonorte.io";
type Entry = Record<string, unknown> & { 0?: unknown; 1?: unknown; length?: number };
const dl = () => (window.dataLayer ?? []) as unknown as Entry[];
const isSet = (e: Entry) => typeof e.length === "number" && e[0] === "set";
const sets = () => dl().filter(isSet);
const lastSet = () => sets().at(-1)![1] as Record<string, string>;

function stubLocation(path: string) {
  const u = new URL(path, ORIGIN);
  vi.stubGlobal("location", {
    ...window.location,
    href: u.href,
    origin: u.origin,
    hostname: u.hostname,
    host: u.host,
    pathname: u.pathname,
    search: u.search,
    hash: u.hash,
  });
}
const grant = () => localStorage.setItem(KEY, JSON.stringify({ analytics: true, ads: true, ts: 1, version: 1 }));

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = "";
  window.dataLayer = [];
  delete (window as unknown as { gtag?: unknown }).gtag;
  stubLocation("/");
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("B1 · initGTM encola gtag('set', { page_location }) antes de gtm.js", () => {
  for (const [label, path, expected] of [
    ["home", "/?email=a@b.c&utm_source=x", `${ORIGIN}/?utm_source=x`],
    ["página estática", "/servicios/?email=a@b.c&utm_source=x", `${ORIGIN}/servicios/?utm_source=x`],
    ["ruta HashRouter", "/#/servicios?email=a@b.c&utm_source=x", `${ORIGIN}/#/servicios?utm_source=x`],
    ["fragmento no-ruta", "/campo/?utm_medium=cpc#token=secret", `${ORIGIN}/campo/?utm_medium=cpc`],
  ] as const) {
    it(`${label}: ${path}`, () => {
      grant();
      stubLocation(path);
      // jsdom no ejecuta el <script> inline de gtm.js: se mide cuántos `set` había en el dataLayer
      // en el momento de insertar cada script de GTM (deben ser ≥ 1 en ambos).
      const setsAtInsert: number[] = [];
      const origInsert = document.head.insertBefore.bind(document.head);
      const origAppend = document.head.appendChild.bind(document.head);
      vi.spyOn(document.head, "insertBefore").mockImplementation(((n: Node, r: Node | null) => {
        setsAtInsert.push(sets().length);
        return origInsert(n, r);
      }) as typeof document.head.insertBefore);
      vi.spyOn(document.head, "appendChild").mockImplementation(((n: Node) => {
        setsAtInsert.push(sets().length);
        return origAppend(n);
      }) as typeof document.head.appendChild);
      initGTM("GTM-TESTTEST");
      vi.restoreAllMocks();
      const all = dl();
      const setIdx = all.findIndex(isSet);
      expect(setIdx).toBeGreaterThanOrEqual(0);
      expect(setsAtInsert.length).toBeGreaterThanOrEqual(2); // inline + gtm.js
      expect(setsAtInsert.every((n) => n >= 1)).toBe(true); // el set ya estaba ANTES de insertar gtm.js
      // formato gtag: objeto `arguments`, no un array plano
      expect(Array.isArray(all[setIdx])).toBe(false);
      expect(Object.prototype.toString.call(all[setIdx])).toBe("[object Arguments]");
      expect(all[setIdx][1]).toEqual({ page_location: expected });
      expect(JSON.stringify(all)).not.toContain("a@b.c");
      expect(JSON.stringify(all)).not.toContain("secret");
    });
  }

  it("sin aceptación o fuera de un host público: no empuja nada", () => {
    stubLocation("/?email=a@b.c");
    syncGtagPageLocation();
    expect(sets()).toHaveLength(0);
    grant();
    vi.stubGlobal("location", { ...window.location, hostname: "127.0.0.1", href: "http://127.0.0.1/?email=a@b.c" });
    syncGtagPageLocation();
    expect(sets()).toHaveLength(0);
  });

  it("si la URL no se puede sanear NO omite el campo: cae a origin + pathname (o constante)", () => {
    grant();
    // href ilegible pero origin/pathname válidos
    vi.stubGlobal("location", { hostname: "vientonorte.io", href: "::::", origin: ORIGIN, pathname: "/x/" });
    syncGtagPageLocation();
    expect(lastSet().page_location).toBe(`${ORIGIN}/x/`);
    // nada sirve → constante sin datos de la visita
    vi.stubGlobal("location", { hostname: "vientonorte.io", href: "::::", origin: "null", pathname: "" });
    syncGtagPageLocation();
    expect(lastSet().page_location).toBe(`${ORIGIN}/`);
  });

  it("page_referrer: interno se sanea; sin referrer no se manda", () => {
    grant();
    stubLocation("/servicios/");
    Object.defineProperty(document, "referrer", { value: `${ORIGIN}/?email=a@b.c&utm_source=x`, configurable: true });
    syncGtagPageLocation();
    expect(lastSet().page_referrer).toBe(`${ORIGIN}/?utm_source=x`);
    Object.defineProperty(document, "referrer", { value: "", configurable: true });
    syncGtagPageLocation();
    expect("page_referrer" in lastSet()).toBe(false);
  });
});

describe("B1 · el `set` se refresca en cada page_view (SPA / HashRouter)", () => {
  it("trackPageView y VNTracker.page actualizan el set antes del page_view", () => {
    grant();
    stubLocation("/#/servicios?email=a@b.c&utm_source=x");
    trackPageView("/servicios?email=a@b.c", "T");
    let all = dl();
    const iSet = all.findIndex(isSet);
    const iPv = all.findIndex((e) => (e as { event?: string }).event === "page_view");
    expect(iSet).toBeGreaterThanOrEqual(0);
    expect(iPv).toBeGreaterThan(iSet);
    expect(lastSet().page_location).toBe(`${ORIGIN}/#/servicios?utm_source=x`);

    stubLocation("/#/campo?email=z@y.x&gclid=G1");
    new VNTracker({ project: "mi-portafolio", enabled: true }).page("/campo?email=z@y.x", "T2");
    all = dl();
    expect(lastSet().page_location).toBe(`${ORIGIN}/#/campo?gclid=G1`);
    expect(JSON.stringify(all)).not.toMatch(/a@b\.c|z@y\.x/);
  });

  it("F1 · /#frag=pii y /#access_token=…: ni page_path ni page_location llevan el fragmento", () => {
    grant();
    for (const [hash, routerPath] of [["#frag=pii", "/frag=pii"], ["#access_token=abc123", "/access_token=abc123"]] as const) {
      window.dataLayer = [];
      stubLocation(`/?email=a@b.c&utm_source=x${hash}`);
      trackPageView(routerPath, "T"); // ScrollManager: pathname del router (el fragmento ya convertido en path)
      const pv = dl().find((e) => (e as { event?: string }).event === "page_view") as Record<string, string>;
      expect(pv.page_path).toBe("/?utm_source=x");
      expect(pv.page_location).toBe(`${ORIGIN}/?utm_source=x`);
      expect(JSON.stringify(dl())).not.toMatch(/frag|access_token|abc123|a@b\.c/);
    }
  });

  it("page_view diferido (antes de aceptar): al aceptar sale el set y luego el page_view, saneados", () => {
    stubLocation("/?email=a@b.c&utm_source=x");
    trackPageView("/servicios?email=a@b.c", "T"); // sin consentimiento → pendiente, sin set
    expect(sets()).toHaveLength(0);
    acceptConsent();
    const all = dl();
    const iSet = all.findIndex(isSet);
    const iPv = all.findIndex((e) => (e as { event?: string }).event === "page_view");
    expect(iSet).toBeGreaterThanOrEqual(0);
    expect(iPv).toBeGreaterThan(iSet);
    expect(lastSet().page_location).toBe(`${ORIGIN}/?utm_source=x`);
    expect(JSON.stringify(all)).not.toContain("a@b.c");
  });
});

describe("N4/N5/N6", () => {
  it("N5 · initGA4 pasa config.page_location saneada (nunca undefined)", () => {
    grant();
    stubLocation("/?email=a@b.c&utm_source=x");
    initGA4("G-TESTTEST");
    const cfg = dl().find((e) => isSet(e) === false && typeof e.length === "number" && e[0] === "config")!;
    expect(cfg[2]).toMatchObject({ page_location: `${ORIGIN}/?utm_source=x`, send_page_view: false });
  });

  it("N6 · fireAdsConversion respeta isAnalyticsHost()", () => {
    grant();
    const calls: unknown[] = [];
    window.gtag = (...a: unknown[]) => calls.push(a);
    vi.stubGlobal("location", { ...window.location, hostname: "127.0.0.1" });
    fireAdsConversion("AW-1/abc");
    expect(calls).toHaveLength(0);
    stubLocation("/");
    fireAdsConversion("AW-1/abc");
    expect(calls).toHaveLength(1);
  });
});
