import { describe, it, expect, beforeEach } from "vitest";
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
