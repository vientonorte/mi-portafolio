import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CONSENT_STORAGE_KEY, acceptConsent, rejectConsent } from "@/lib/consent";

/**
 * Hackdr (#421, criterio a): ninguna entrada carga GTM sin consentimiento. Un test por cada
 * entry-client (casos, servicios, privacidad y nosotros incluidos) y por el provider de
 * analytics (react.tsx:44-46). Se EJECUTA cada entrada con `initGTM` espiado; no se lee el código.
 */

const gtm = vi.hoisted(() => ({
  initGTM: vi.fn(),
  initGA4: vi.fn(),
  initGoogleAdsTag: vi.fn(),
}));

vi.mock("@/vn-core/analytics/gtm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/vn-core/analytics/gtm")>()),
  ...gtm,
}));
vi.mock("@/vn-core/analytics/config", () => ({
  analyticsConfig: { project: "test", gtmId: "GTM-PM5LBQRP", enabled: true },
}));
vi.mock("react-dom/client", () => ({
  createRoot: () => ({ render: vi.fn(), unmount: vi.fn() }),
  hydrateRoot: () => ({ render: vi.fn(), unmount: vi.fn() }),
}));
vi.mock("@/lib/track", () => ({ initTracking: vi.fn() }));

const ENTRIES: { name: string; load: () => Promise<unknown>; rootId: string }[] = [
  { name: "casos", load: () => import("../../casos/entry-client"), rootId: "caso-root" },
  { name: "servicios", load: () => import("../../servicios/entry-client"), rootId: "servicios-root" },
  { name: "privacidad", load: () => import("../../privacidad/entry-client"), rootId: "privacidad-root" },
  { name: "nosotros", load: () => import("../../nosotros/entry-client"), rootId: "nosotros-root" },
  { name: "noticias", load: () => import("../../noticias/entry-client"), rootId: "noticias-root" },
  { name: "noticia", load: () => import("../../noticia/entry-client"), rootId: "noticia-root" },
  { name: "rubros", load: () => import("../../rubros/entry-client"), rootId: "rubro-root" },
  { name: "sobre-mi", load: () => import("../../sobre-mi/entry-client"), rootId: "sobre-mi-root" },
  { name: "contacto", load: () => import("../../contacto/entry-client"), rootId: "contacto-root" },
  { name: "campo", load: () => import("../../campo/entry-client"), rootId: "campo-root" },
];

/** Cada entrada instala listeners de consentimiento en window; se quitan entre tests para que no se acumulen. */
const added: [string, EventListenerOrEventListenerObject][] = [];
const realAdd = window.addEventListener.bind(window);
beforeEach(() => {
  window.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([type, fn]);
    realAdd(type, fn, opts as AddEventListenerOptions);
  }) as typeof window.addEventListener;
});
afterEach(() => {
  window.addEventListener = realAdd;
  for (const [type, fn] of added.splice(0)) window.removeEventListener(type, fn);
});

beforeEach(() => {
  vi.resetModules();
  gtm.initGTM.mockClear();
  gtm.initGA4.mockClear();
  gtm.initGoogleAdsTag.mockClear();
  localStorage.removeItem(CONSENT_STORAGE_KEY);
  document.body.innerHTML = "";
  (window as unknown as { dataLayer: unknown[] }).dataLayer = [];
});

function mountRoot(id: string) {
  const el = document.createElement("div");
  el.id = id;
  document.body.appendChild(el);
}

describe("entry-client: GTM solo con consentimiento", () => {
  it.each(ENTRIES)("$name: sin elección no llama initGTM; al aceptar sí; al rechazar no", async ({ load, rootId }) => {
    mountRoot(rootId);
    await load();
    expect(gtm.initGTM).not.toHaveBeenCalled();

    acceptConsent();
    expect(gtm.initGTM).toHaveBeenCalledTimes(1);
    expect(gtm.initGTM).toHaveBeenCalledWith("GTM-PM5LBQRP");
  });

  it.each(ENTRIES)("$name: con rechazo guardado (perfil que vuelve) no llama initGTM", async ({ load, rootId }) => {
    rejectConsent();
    mountRoot(rootId);
    await load();
    expect(gtm.initGTM).not.toHaveBeenCalled();
  });

  it.each(ENTRIES)("$name: con aceptación guardada carga GTM una vez", async ({ load, rootId }) => {
    acceptConsent();
    gtm.initGTM.mockClear();
    mountRoot(rootId);
    await load();
    expect(gtm.initGTM).toHaveBeenCalledTimes(1);
  });
});

describe("AnalyticsProvider (react.tsx): GTM, GA4 y Ads solo con consentimiento", () => {
  const config = {
    project: "test",
    gtmId: "GTM-PM5LBQRP",
    ga4Id: "G-TEST",
    adsConversionId: "AW-TEST",
    enabled: true,
  };

  async function mountProvider() {
    const { AnalyticsProvider } = await import("@/vn-core/analytics/react");
    return render(
      <AnalyticsProvider config={config}>
        <p>hijo</p>
      </AnalyticsProvider>
    );
  }

  it("sin elección no carga GTM, GA4 ni Ads", async () => {
    await mountProvider();
    expect(gtm.initGTM).not.toHaveBeenCalled();
    expect(gtm.initGA4).not.toHaveBeenCalled();
    expect(gtm.initGoogleAdsTag).not.toHaveBeenCalled();
  });

  it("con rechazo guardado no carga nada", async () => {
    rejectConsent();
    await mountProvider();
    expect(gtm.initGTM).not.toHaveBeenCalled();
    expect(gtm.initGA4).not.toHaveBeenCalled();
    expect(gtm.initGoogleAdsTag).not.toHaveBeenCalled();
  });

  it("al aceptar después de montar, carga GTM, GA4 y Ads", async () => {
    await mountProvider();
    acceptConsent();
    expect(gtm.initGTM).toHaveBeenCalledWith("GTM-PM5LBQRP");
    expect(gtm.initGA4).toHaveBeenCalledWith("G-TEST");
    expect(gtm.initGoogleAdsTag).toHaveBeenCalledWith("AW-TEST");
  });
});
