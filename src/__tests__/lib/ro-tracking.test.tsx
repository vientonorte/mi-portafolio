import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/lib/LanguageContext";
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from "@/lib/consent";

/** Estado controlable del host: jsdom corre en localhost, que NO está en la allowlist. */
const hostState = { ok: true };
vi.mock("@/vn-core/analytics/host-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/vn-core/analytics/host-guard")>();
  return {
    ...actual,
    isAnalyticsHost: (hostname?: string) =>
      hostname === undefined ? hostState.ok : actual.isAnalyticsHost(hostname),
  };
});

vi.mock("@/lib/free-radar-entry", () => ({
  freeRadarHasSchedule: () => true,
  openFreeRadarEntry: vi.fn(),
}));
vi.mock("@/lib/site-contact", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/site-contact")>();
  return { ...actual, A11Y_FREE_SCHEDULE_URL: "https://calendar.app.google/vn-test" };
});
vi.mock("@/data/navigable-prototypes", () => ({
  NAVIGABLE_PROTOTYPES: [
    { id: "sura-ria", client: "SURA", title: { es: "RIA", en: "RIA" }, kind: "proto", url: "https://www.figma.com/proto/a" },
    { id: "claro-tienda", client: "Claro", title: { es: "Tienda", en: "Store" }, kind: "file", url: "https://www.figma.com/design/b" },
    { id: "claro-portal", client: "Claro", title: { es: "Portal", en: "Portal" }, kind: "file", url: "https://www.figma.com/design/c" },
    { id: "valuesite-avem", client: "AVEM", title: { es: "AVEM", en: "AVEM" }, kind: "proto", url: "https://www.figma.com/proto/d" },
  ],
}));

import { isAnalyticsHost } from "@/vn-core/analytics/host-guard";
import { sanitizeGtagParams, sendGtagEvent } from "@/vn-core/analytics/gtag-events";
import { About } from "@/components/organisms/About";
import { Contact } from "@/components/organisms/Contact";
import { Testimonials } from "@/components/organisms/Testimonials";
import { NavigablePrototypes } from "@/components/organisms/NavigablePrototypes";
import { FreeA11yScheduleCta } from "@/components/molecules/FreeA11yScheduleCta";

const SEND_TO = "G-G7JXJKGCDV";
type GtagCall = [string, string, Record<string, unknown>];

/** Comandos gtag('event', …) que el Google tag del contenedor procesaría (objetos `arguments`). */
function gtagEvents(): GtagCall[] {
  const layer = ((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []) as unknown[];
  return layer
    .filter((e) => Object.prototype.toString.call(e) === "[object Arguments]")
    .map((e) => Array.from(e as ArrayLike<unknown>) as unknown as GtagCall)
    .filter((c) => c[0] === "event");
}
/** Cualquier push con forma `{ event: … }` (patrón que NO se debe usar para estos eventos). */
function objectEventPushes(): unknown[] {
  const layer = ((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []) as unknown[];
  return layer.filter(
    (e) => typeof e === "object" && e !== null && !Array.isArray(e) &&
      Object.prototype.toString.call(e) === "[object Object]" && "event" in (e as object),
  );
}

function setConsent(granted: boolean | null) {
  localStorage.removeItem(CONSENT_STORAGE_KEY);
  if (granted === null) return;
  localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({ analytics: granted, ads: granted, ts: 1, version: CONSENT_VERSION }),
  );
}

function wrap(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <LanguageProvider>{ui}</LanguageProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  hostState.ok = true;
  setConsent(true);
  (window as unknown as { dataLayer: unknown[] }).dataLayer = [];
  delete (window as unknown as { gtag?: unknown }).gtag;
  vi.spyOn(window, "open").mockImplementation(() => null);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("host-guard · allowlist por hostname", () => {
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
});

describe("host-guard · sin argumento usa el hostname real del documento", () => {
  it("jsdom corre en localhost: no está en la allowlist", async () => {
    const real = await vi.importActual<typeof import("@/vn-core/analytics/host-guard")>("@/vn-core/analytics/host-guard");
    expect(window.location.hostname).toBe("localhost");
    expect(real.isAnalyticsHost()).toBe(false);
  });
});

describe("sendGtagEvent", () => {
  it("fuera de la allowlist (localhost / vite dev / preview) no empuja nada", () => {
    hostState.ok = false;
    expect(sendGtagEvent("click_contact", { method: "email" })).toBe(false);
    expect(window.dataLayer).toHaveLength(0);
  });
  it.each([null, false])("sin aceptación (%s) no empuja ningún evento", (choice) => {
    setConsent(choice);
    expect(sendGtagEvent("click_contact", { method: "email" })).toBe(false);
    expect(window.dataLayer).toHaveLength(0);
  });
  it("con aceptación empuja un único gtag('event') como objeto arguments, nunca {event}", () => {
    expect(sendGtagEvent("click_contact", { method: "linkedin" })).toBe(true);
    expect(gtagEvents()).toEqual([["event", "click_contact", { method: "linkedin", send_to: SEND_TO }]]);
    expect(window.dataLayer).toHaveLength(1);
    expect(objectEventPushes()).toHaveLength(0);
  });
  it("sanea PII: sin correo, mailto, teléfono ni link_url; page_path pasa tal cual", () => {
    expect(
      sanitizeGtagParams({
        method: "email",
        link_url: "mailto:contacto@vientonorte.io",
        email: "a@b.cl",
        value: "contacto@vientonorte.io",
        tel: "+56 9 1234 5678",
        page_path: "/qa/sobre-mi/",
      }),
    ).toEqual({ method: "email", page_path: "/qa/sobre-mi/" });
  });
});

describe("clics de la ficha → exactamente 1 evento con los parámetros exactos", () => {
  it("correo → click_contact {method:'email'} sin dirección ni link_url", async () => {
    wrap(<Contact />);
    await userEvent.click(screen.getByRole("link", { name: /contacto@vientonorte\.io/i }));
    expect(gtagEvents()).toEqual([["event", "click_contact", { method: "email", send_to: SEND_TO }]]);
    expect(JSON.stringify(window.dataLayer)).not.toMatch(/@|mailto/);
    expect(objectEventPushes()).toHaveLength(0);
  });

  it("LinkedIn (tarjeta de contacto) → click_contact {method:'linkedin'}", async () => {
    wrap(<Contact />);
    await userEvent.click(screen.getByRole("link", { name: "LinkedIn" }));
    expect(gtagEvents()).toEqual([["event", "click_contact", { method: "linkedin", send_to: SEND_TO }]]);
  });

  it("LinkedIn (Voces) → click_contact {method:'linkedin'}", async () => {
    wrap(<Testimonials />);
    const link = document.querySelector('a[href*="linkedin.com"]') as HTMLAnchorElement;
    expect(link).toBeTruthy();
    await userEvent.click(link);
    expect(gtagEvents()).toEqual([["event", "click_contact", { method: "linkedin", send_to: SEND_TO }]]);
  });

  it("«Abrir agenda online» → book_call_click {method:'agenda'} (no book_call)", async () => {
    wrap(<FreeA11yScheduleCta origin="contact" layout="card" />);
    await userEvent.click(screen.getByRole("button", { name: /abrir agenda online/i }));
    expect(gtagEvents()).toEqual([["event", "book_call_click", { method: "agenda", send_to: SEND_TO }]]);
    expect(JSON.stringify(window.dataLayer)).not.toMatch(/"book_call"/);
  });

  it("las 4 pestañas Figma → select_content {content_type:'prototype', item_id:<slug>}", async () => {
    wrap(<NavigablePrototypes />);
    const slugs = ["sura-ria", "claro-tienda", "claro-portal", "valuesite-avem"];
    for (const [i, slug] of slugs.entries()) {
      const link = document.querySelector(`a[data-prototype-id="${slug}"]`) as HTMLAnchorElement;
      await userEvent.click(link);
      expect(gtagEvents()).toHaveLength(i + 1);
      expect(gtagEvents()[i]).toEqual(["event", "select_content", { content_type: "prototype", item_id: slug, send_to: SEND_TO }]);
    }
  });

  it.each([
    ["PDF", "pdf"],
    ["Word (ATS)", "docx_ats"],
  ])("CV %s → download_cv {cv_language:'es', file_type, label}", async (button, fileType) => {
    wrap(<About />);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(button.replace(/[()]/g, "\\$&")) }));
    expect(gtagEvents()).toEqual([
      ["event", "download_cv", { cv_language: "es", file_type: fileType, label: "CV Download", send_to: SEND_TO }],
    ]);
    expect(window.open).toHaveBeenCalledTimes(1);
  });

  it("sin consentimiento, ningún clic empuja eventos (y los enlaces siguen funcionando)", async () => {
    setConsent(null);
    wrap(
      <>
        <Contact />
        <About />
        <NavigablePrototypes />
      </>,
    );
    await userEvent.click(screen.getByRole("link", { name: /contacto@vientonorte\.io/i }));
    await userEvent.click(screen.getByRole("link", { name: "LinkedIn" }));
    await userEvent.click(screen.getByRole("button", { name: /^PDF$/ }));
    await userEvent.click(document.querySelector('a[data-prototype-id="sura-ria"]') as HTMLAnchorElement);
    expect(window.dataLayer).toHaveLength(0);
    expect(window.open).toHaveBeenCalledTimes(1);
  });
});
