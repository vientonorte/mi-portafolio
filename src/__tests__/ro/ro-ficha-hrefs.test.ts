import { afterEach, describe, expect, it, vi } from "vitest";
import { getDockNavAction, getHeaderNavAction } from "@/lib/nav-config";
import { apexSpaHref, siteNoticiasHref, sitePrivacyHref, siteServiciosHref } from "@/lib/site-nav";
import { getCvDocxUrl, getCvDownloadUrl } from "@/lib/site-contact";

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.removeItem("language");
  document.documentElement.lang = "es";
});

describe("destinos de la ficha ro", () => {
  it("en el apex conserva las rutas locales", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "");
    expect(siteServiciosHref()).toBe("/servicios/");
    expect(siteNoticiasHref()).toBe("/noticias/");
    expect(sitePrivacyHref()).toBe("/privacidad/");
    expect(getHeaderNavAction("contacto")).toEqual({
      kind: "anchor",
      target: "#contacto",
      homeRoute: "/",
    });
  });

  it("en ro apunta a destinos publicados del apex y anclas de la ficha", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    expect(siteServiciosHref()).toBe("https://vientonorte.io/servicios/");
    expect(siteServiciosHref("consultoria-ux")).toBe("https://vientonorte.io/servicios/#consultoria-ux");
    expect(siteNoticiasHref()).toBe("https://vientonorte.io/noticias/");
    expect(sitePrivacyHref()).toBe("https://vientonorte.io/privacidad/");
    expect(getHeaderNavAction("servicios").target).toBe("https://vientonorte.io/servicios/");
    expect(getHeaderNavAction("news").target).toBe("https://vientonorte.io/noticias/");
    expect(getDockNavAction("consultoria", "deep").target).toBe(
      "https://vientonorte.io/servicios/#consultoria-ux",
    );
    expect(getHeaderNavAction("inicio")).toEqual({
      kind: "anchor",
      target: "#inicio",
      homeRoute: "/sobre-mi",
    });
    expect(getHeaderNavAction("contacto")).toEqual({
      kind: "anchor",
      target: "#contacto",
      homeRoute: "/sobre-mi",
    });
    expect(apexSpaHref("/proceso/fase/ux-analytics")).toBe(
      "https://vientonorte.io/#/proceso/fase/ux-analytics",
    );
    expect(getCvDownloadUrl("es")).toBe("/cv-rodrigo-gaete-ux.pdf");
    expect(getCvDownloadUrl("en")).toBe("/cv-rodrigo-gaete-ux-en.pdf");
    expect(getCvDocxUrl("es")).toBe("/Rodrigo-Gaete-CV-ES-ATS.docx");
    expect(getCvDocxUrl("en")).toBe("/Rodrigo-Gaete-CV-EN-ATS.docx");
  });

  it("en ro e inglés, Servicios usa /en/servicios/ del apex", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    localStorage.setItem("language", "en");
    expect(siteServiciosHref()).toBe("https://vientonorte.io/en/servicios/");
  });
});
