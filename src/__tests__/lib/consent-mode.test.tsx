import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  CONSENT_DENIED,
  CONSENT_GRANTED,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  acceptConsent,
  bootGtmIfGranted,
  hasConsentChoice,
  isConsentGranted,
  readConsent,
  rejectConsent,
  writeConsent,
} from "@/lib/consent";
import { trackEvent } from "@/lib/analytics";
import { CookieConsentBanner, CookiePreferencesLink, CONSENT_BUTTON_CLASS } from "@/components/molecules/CookieConsentBanner";
import { LanguageProvider } from "@/lib/LanguageContext";

// Solo la ficha: en este PR el Consent Mode y el aviso viven en sobre-mi/index.html (ro y /sobre-mi/).
// Las demás entradas HTML las cubre el mismo test en #421.
const HTML_ENTRIES = ["sobre-mi/index.html"];

function clearChoice() {
  localStorage.removeItem(CONSENT_STORAGE_KEY);
}

function granted() {
  writeConsent(true);
}

type DL = unknown[];
function layer(): DL {
  return ((window as unknown as { dataLayer?: DL }).dataLayer ?? []) as DL;
}
function consentCalls() {
  return layer().filter((e) => Array.isArray(e) && e[0] === "consent");
}

beforeEach(() => {
  clearChoice();
  (window as unknown as { dataLayer: DL }).dataLayer = [];
  ensureMount();
});
function ensureMount() {
  if (!document.getElementById("vn-consent-mount")) {
    const mount = document.createElement("div");
    mount.id = "vn-consent-mount";
    mount.setAttribute("data-consent-mount", "");
    document.body.appendChild(mount);
  }
}

describe("Consent Mode v2 · default en HTML antes de GTM", () => {
  it("cada entrada HTML declara default denied y un update síncrono si ya hubo aceptación, y no carga gtm.js en el HTML", () => {
    for (const rel of HTML_ENTRIES) {
      const html = readFileSync(join(process.cwd(), rel), "utf8");
      const consentAt = html.indexOf("data-consent-default");
      expect(consentAt, rel).toBeGreaterThanOrEqual(0);
      const defaultAt = html.indexOf("gtag('consent','default'");
      expect(defaultAt, rel).toBeGreaterThan(consentAt);
      expect(html).toContain("ad_storage:'denied'");
      expect(html).toContain("analytics_storage:'denied'");
      expect(html).toContain("ad_user_data:'denied'");
      expect(html).toContain("ad_personalization:'denied'");
      expect(html).toContain("wait_for_update:500");
      expect(html).toContain("localStorage.getItem('vn-consent-v1')");
      expect(html).toContain("gtag('consent','update'");
      const gtmJs = html.search(/googletagmanager\.com\/gtm\.js/);
      if (gtmJs >= 0) expect(defaultAt, `${rel} default must precede gtm.js`).toBeLessThan(gtmJs);
    }
  });
});

describe("consent storage y update", () => {
  it("guarda {analytics, ads, ts, version} sin PII y no es el payload del worker", () => {
    const c = acceptConsent();
    expect(c).toMatchObject({ analytics: true, ads: true, version: CONSENT_VERSION });
    expect(typeof c.ts).toBe("number");
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY)!;
    expect(raw).not.toMatch(/@|nombre|email|telefono|message/i);
    expect(JSON.parse(raw)).toEqual(c);
    expect(isConsentGranted()).toBe(true);
  });

  it("isConsentGranted es false si no hay elección o si se rechazó", () => {
    expect(hasConsentChoice()).toBe(false);
    expect(isConsentGranted()).toBe(false);
    rejectConsent();
    expect(hasConsentChoice()).toBe(true);
    expect(isConsentGranted()).toBe(false);
    expect(readConsent()).toMatchObject({ analytics: false, ads: false, version: 1 });
  });
});

describe("GTM y generate_lead según la elección", () => {
  it("sin aceptar, bootGtmIfGranted no carga GTM aunque haya id", () => {
    const loadGtm = vi.fn();
    bootGtmIfGranted("GTM-PM5LBQRP", loadGtm);
    expect(loadGtm).not.toHaveBeenCalled();
  });

  it("aceptar hace consent update granted y después carga GTM", () => {
    const loadGtm = vi.fn();
    const stop = bootGtmIfGranted("GTM-PM5LBQRP", loadGtm);
    expect(loadGtm).not.toHaveBeenCalled();
    acceptConsent();
    const updates = consentCalls().filter((e) => (e as unknown[])[1] === "update");
    expect(updates.at(-1)).toEqual(["consent", "update", CONSENT_GRANTED]);
    expect(loadGtm).toHaveBeenCalledTimes(1);
    expect(loadGtm).toHaveBeenCalledWith("GTM-PM5LBQRP");
    stop();
  });

  it("rechazar no carga GTM y hace update denied", () => {
    const loadGtm = vi.fn();
    const stop = bootGtmIfGranted("GTM-PM5LBQRP", loadGtm);
    rejectConsent();
    const updates = consentCalls().filter((e) => (e as unknown[])[1] === "update");
    expect(updates.at(-1)).toEqual(["consent", "update", CONSENT_DENIED]);
    expect(loadGtm).not.toHaveBeenCalled();
    stop();
  });

  it("con VITE_GTM_ID vacío (como /qa/) no carga GTM ni al aceptar", () => {
    const loadGtm = vi.fn();
    const stop = bootGtmIfGranted("", loadGtm);
    acceptConsent();
    expect(loadGtm).not.toHaveBeenCalled();
    stop();
  });

  it("trackEvent no se rompe sin GTM ni gtag", () => {
    delete (window as unknown as { gtag?: unknown }).gtag;
    expect(() => trackEvent("cta_click", { x: 1 })).not.toThrow();
  });

  it("al revocar borra cookies _ga* y _gcl* y deja el consent en denied", () => {
    document.cookie = "_ga=GA1.1.x; path=/";
    document.cookie = "_ga_ABC=session; path=/";
    document.cookie = "_gcl_au=1.2.3; path=/";
    document.cookie = "theme=dark; path=/";
    acceptConsent();
    rejectConsent();
    const names = document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter(Boolean);
    expect(names.some((n) => n.startsWith("_ga") || n.startsWith("_gcl"))).toBe(false);
    expect(names).toContain("theme");
    expect(isConsentGranted()).toBe(false);
  });
});

describe("banner de cookies", () => {
  it("sin elección previa muestra Aceptar y Rechazar con el mismo peso, sin casillas ni una X, y enlaza a /privacidad/", async () => {
    render(<LanguageProvider><CookieConsentBanner /></LanguageProvider>);
    const banner = await screen.findByRole("region", { name: "Cookies de medición" });
    const accept = screen.getByRole("button", { name: "Aceptar" });
    const reject = screen.getByRole("button", { name: "Rechazar" });
    expect(accept.className).toBe(reject.className);
    expect(accept.className).toContain(CONSENT_BUTTON_CLASS.split(" ")[0]);
    expect(banner.querySelector("input")).toBeNull();
    expect(screen.queryByRole("button", { name: /cerrar|close|^x$/i })).toBeNull();
    const policy = screen.getByRole("link", { name: "Política de privacidad" });
    expect(policy).toHaveAttribute("href", "/privacidad/");
  });

  it("si ya hay una elección, el banner no se muestra hasta Preferencias de cookies", async () => {
    granted();
    render(
      <LanguageProvider>
        <CookiePreferencesLink />
        <CookieConsentBanner />
      </LanguageProvider>
    );
    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Preferencias de cookies" }));
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });
});

describe("ficha (ro) · cambiar o retirar el consentimiento desde el menú (#430)", () => {
  it("el menú de la ficha ofrece «Preferencias de cookies» (ES/EN) y reabre el aviso", async () => {
    const { COOKIE_PREFERENCES_LABEL } = await import("@/components/molecules/CookieConsentBanner");
    expect(COOKIE_PREFERENCES_LABEL).toEqual({ es: "Preferencias de cookies", en: "Cookie preferences" });
    const nav = readFileSync(join(process.cwd(), "src/components/organisms/Navigation.tsx"), "utf8");
    const menu = readFileSync(join(process.cwd(), "src/components/molecules/MobileMenu.tsx"), "utf8");
    for (const src of [nav, menu]) {
      expect(src).toContain('id: "cookies"');
      expect(src).toContain('kind: "consent"');
    }
  });

  it("al reabrir el aviso el foco va al aviso; al abrirse solo (sin elección) no roba el foco", async () => {
    const { openConsentPreferences } = await import("@/lib/consent");
    granted();
    render(
      <LanguageProvider>
        <CookieConsentBanner />
      </LanguageProvider>,
    );
    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();
    openConsentPreferences();
    const banner = await screen.findByRole("region", { name: "Cookies de medición" });
    await waitFor(() => expect(document.activeElement).toBe(banner));
  });

  it("en inglés el aviso se muestra en inglés", async () => {
    localStorage.setItem("language", "en");
    render(
      <LanguageProvider>
        <CookieConsentBanner />
      </LanguageProvider>,
    );
    expect(await screen.findByRole("region", { name: "Measurement cookies" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy policy" })).toBeInTheDocument();
    localStorage.removeItem("language");
  });

  it("la ficha pone el skip-link «Ir al contenido principal» antes del aviso en el HTML", () => {
    const html = readFileSync(join(process.cwd(), "sobre-mi/index.html"), "utf8");
    const skip = html.indexOf('class="skip-link sobre-mi-skip-link"');
    const mount = html.indexOf('id="vn-consent-mount"');
    expect(skip).toBeGreaterThanOrEqual(0);
    expect(skip).toBeLessThan(mount);
    expect(html).toContain("Ir al contenido principal");
  });
});

describe("estado parcial analytics=true + ads=false (Hackdr #430)", () => {
  const partial = (analytics: boolean, ads: boolean) =>
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ analytics, ads, ts: 1, version: CONSENT_VERSION }));

  it.each([
    [true, false],
    [false, true],
  ])("analytics=%s ads=%s: no cuenta como elección y el aviso vuelve a mostrarse", async (a, d) => {
    partial(a, d);
    expect(hasConsentChoice()).toBe(false);
    expect(isConsentGranted()).toBe(false);
    render(
      <LanguageProvider>
        <CookieConsentBanner />
      </LanguageProvider>,
    );
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });

  it("analytics=true ads=false: no carga GTM (solo carga con aceptación completa)", () => {
    partial(true, false);
    const loadGtm = vi.fn();
    const stop = bootGtmIfGranted("GTM-PM5LBQRP", loadGtm);
    expect(loadGtm).not.toHaveBeenCalled();
    stop();
  });

  it("desde el aviso, aceptar o rechazar deja una elección completa", async () => {
    partial(true, false);
    render(
      <LanguageProvider>
        <CookieConsentBanner />
      </LanguageProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Aceptar" }));
    expect(isConsentGranted()).toBe(true);
    expect(hasConsentChoice()).toBe(true);
  });
});
