import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
import { trackFormLead } from "@/lib/form-lead";
import { trackEvent } from "@/lib/analytics";
import { CookieConsentBanner, CookiePreferencesLink, CONSENT_BUTTON_CLASS } from "@/components/molecules/CookieConsentBanner";
import Footer, { ContactOnlyFooter } from "@/components/Footer";
import { LanguageProvider } from "@/lib/LanguageContext";

const HTML_ENTRIES = [
  "index.html",
  "servicios/index.html",
  "privacidad/index.html",
  "noticias/index.html",
  "noticia/index.html",
  "nosotros/index.html",
  "sobre-mi/index.html",
  "contacto/index.html",
  "rubros/index.html",
  "casos/index.html",
  "campo/index.html",
];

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

  it("HTTP 200 no envía generate_lead si no hay aceptación o si se rechazó", () => {
    (window as unknown as { dataLayer: DL }).dataLayer = [];
    expect(trackFormLead(200, { formId: "servicios" })).toBe(false);
    expect(layer().filter((e) => e && typeof e === "object" && (e as { event?: string }).event === "generate_lead")).toHaveLength(0);
    rejectConsent();
    expect(trackFormLead(200, { formId: "servicios" })).toBe(false);
    acceptConsent();
    expect(trackFormLead(200, { formId: "servicios" })).toBe(true);
    const leads = layer().filter((e) => e && typeof e === "object" && (e as { event?: string }).event === "generate_lead");
    expect(leads).toHaveLength(1);
  });

  it("trackEvent no se rompe sin GTM ni gtag", () => {
    delete (window as unknown as { gtag?: unknown }).gtag;
    expect(() => trackEvent("cta_click", { x: 1 })).not.toThrow();
  });

  it("al revocar borra cookies _ga*, _gid y _gcl* y deja el consent en denied", () => {
    document.cookie = "_ga=GA1.1.x; path=/";
    document.cookie = "_gid=GA1.1.y; path=/";
    document.cookie = "_ga_ABC=session; path=/";
    document.cookie = "_gcl_au=1.2.3; path=/";
    document.cookie = "theme=dark; path=/";
    acceptConsent();
    rejectConsent();
    const names = document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter(Boolean);
    expect(names.some((n) => n.startsWith("_ga") || n.startsWith("_gcl") || n === "_gid")).toBe(false);
    expect(names).toContain("theme");
    expect(isConsentGranted()).toBe(false);
  });
});

describe("banner de cookies", () => {
  it("sin elección previa muestra Aceptar y Rechazar con el mismo peso, sin casillas ni una X, y enlaza a /privacidad/", async () => {
    render(<CookieConsentBanner />);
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
      <>
        <CookiePreferencesLink />
        <CookieConsentBanner />
      </>
    );
    expect(screen.queryByRole("region", { name: "Cookies de medición" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Preferencias de cookies" }));
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });

  it("el footer del sitio incluye Preferencias de cookies que reabre el aviso", async () => {
    granted();
    render(<LanguageProvider><Footer /></LanguageProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Preferencias de cookies" }));
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });

  it("el footer contact-only incluye Preferencias de cookies que reabre el aviso", async () => {
    granted();
    render(<ContactOnlyFooter />);
    fireEvent.click(screen.getByRole("button", { name: "Preferencias de cookies" }));
    expect(await screen.findByRole("region", { name: "Cookies de medición" })).toBeInTheDocument();
  });
});

describe("gate de consentimiento en todo el sitio (Hackdr, revisión #430)", () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name === "__tests__" || name === "node_modules") continue;
        walk(full, out);
      } else if (/\.(ts|tsx|js|jsx)$/.test(name)) {
        out.push(full);
      }
    }
    return out;
  }

  it("ningún archivo de src llama initGTM salvo su definición y bootGtmIfGranted (consent.ts)", () => {
    const allowed = new Set([
      join(process.cwd(), "src/vn-core/analytics/gtm.ts"),
      join(process.cwd(), "src/lib/consent.ts"),
    ]);
    const offenders: string[] = [];
    for (const file of walk(join(process.cwd(), "src"))) {
      if (allowed.has(file)) continue;
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (/\binitGTM\s*\(/.test(line)) offenders.push(`${file.replace(process.cwd() + "/", "")}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("el provider de analytics carga GA4 directo y Ads solo después de comprobar isConsentGranted", () => {
    const src = readFileSync(join(process.cwd(), "src/vn-core/analytics/react.tsx"), "utf8");
    expect(src).toContain("bootGtmIfGranted(config.gtmId)");
    const guard = src.indexOf("if (!isConsentGranted()) return;");
    expect(guard).toBeGreaterThanOrEqual(0);
    for (const call of ["initGA4(", "initGoogleAdsTag("]) {
      const at = src.indexOf(call);
      expect(at, call).toBeGreaterThan(guard);
    }
  });
});
