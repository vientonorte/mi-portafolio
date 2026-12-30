import { describe, it, expect, beforeEach, vi } from "vitest";
import { blockMeasurementUntilReload, rejectConsent, acceptConsent } from "@/lib/consent";

describe("Consent Management", () => {
  beforeEach(() => {
    document.head.innerHTML = "";
    localStorage.clear();
  });

  describe("GTM Loading and Policy Injection", () => {
    it("sin GTM cargado no agrega política", () => {
      blockMeasurementUntilReload();
      const metas = () => document.querySelectorAll('meta[data-vn-revoked]');
      expect(metas().length).toBe(0);
    });

    it("con GTM agrega una sola política con directivas separadas por punto y coma", () => {
      addGtm();
      blockMeasurementUntilReload();
      blockMeasurementUntilReload();
      
      const metas = () => document.querySelectorAll('meta[data-vn-revoked]');
      expect(metas().length).toBe(1);

      const c = (metas()[0].getAttribute("content") ?? "") as string;
      expect(c.split("; ").length).toBe(4);
      expect(c).not.toMatch(/google-analytics|doubleclick|googletagmanager/);
    });
  });

  describe("Consent Actions", () => {
    it("rechazar bloquea", () => {
      addGtm();
      rejectConsent();
      
      const metas = () => document.querySelectorAll('meta[data-vn-revoked]');
      expect(metas().length).toBe(1);
    });

    it("aceptar no bloquea", () => {
      addGtm();
      acceptConsent();
      
      const metas = () => document.querySelectorAll('meta[data-vn-revoked]');
      expect(metas().length).toBe(0);
    });
  });
});

function addGtm() {
  const s = document.createElement("script");
  s.setAttribute("src", "https://www.googletagmanager.com/gtm.js?id=GTM-TEST");
  document.head.appendChild(s);
}

describe("guardia de envíos", () => {
  it("sin consentimiento o tras revocar no llama al envío nativo", async () => {
    localStorage.clear();
    vi.resetModules(); // estado limpio: otras pruebas ya dejaron la medición cortada
    const { installMeasurementSendGuard, latchMeasurement, writeConsent } = await import("@/lib/consent");
    const beacon = vi.fn(() => true);
    const send = vi.fn(async () => new Response(null, { status: 204 }));
    Object.defineProperty(window.navigator, "sendBeacon", { value: beacon, configurable: true, writable: true });
    window.fetch = send as unknown as typeof window.fetch;
    delete (window as Window & { __vnSendGuard?: boolean }).__vnSendGuard;
    installMeasurementSendGuard();
    const url = "https://www.google.com/g/collect?en=user_engagement";

    writeConsent(true);
    navigator.sendBeacon(url);
    expect(beacon).toHaveBeenCalledTimes(1);

    writeConsent(false);
    expect(navigator.sendBeacon(url)).toBe(true);
    await window.fetch(url);
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    navigator.sendBeacon("https://contact.vientonorte.io/api/contact");
    expect(beacon).toHaveBeenCalledTimes(2);

    writeConsent(true);
    latchMeasurement();
    navigator.sendBeacon(url);
    expect(beacon).toHaveBeenCalledTimes(2);
  });
});
