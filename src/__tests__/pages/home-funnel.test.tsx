/**
 * Home v2 (PO 4-dic): pasos 1·2·3, tres formas, casos canon, experiencia de Rö y CTA final.
 * Contrato: sin cifras inventadas (plazos/precios importados), canon de casos (solo Maraña, Pareti y Teatro Di Popolo),
 * logos rotulados como experiencia de Rö, mismo CTA arriba y abajo, rutas canónicas.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import Home from "@/pages/Home";
import { HomeFunnel, HOME_CASE_IDS } from "@/components/organisms/HomeFunnel";
import { CONTACT_RESPONSE_SLA, CONTACT_RESPONSE_SLA_EN } from "@/components/molecules/PrivacyNotice";
import { LanguageProvider } from "@/lib/LanguageContext";
import { CONSULTING_PACKAGES } from "@/data/vientonorte-consulting";
import { WEB_PYMES_DELIVERY } from "@/servicios/servicios-content";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  localStorage.removeItem("language");
});

function renderHome() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={["/"]}>
        <LanguageProvider>
          <Home />
        </LanguageProvider>
      </MemoryRouter>
    </HelmetProvider>
  );
}

describe("Home v2 · pasos", () => {
  it("tres pasos numerados con ilustración decorativa: Diagnóstico → Propuesta → Entrega", () => {
    const { container } = renderHome();
    const steps = [...container.querySelectorAll<HTMLElement>("#home-pasos [data-funnel-step]")];
    expect(steps.map((s) => s.querySelector("h3")?.textContent?.replace(/^Paso \d: /, ""))).toEqual([
      "Diagnóstico",
      "Propuesta",
      "Entrega",
    ]);
    for (const s of steps) {
      const ill = s.querySelector("[data-step-illustration]")!;
      expect(ill.getAttribute("aria-hidden")).toBe("true");
      expect(ill.className).toContain("bg-[#ff931e]");
      expect(s.className).toContain("vn-glass");
    }
  });

  it("plazos solo publicados: Diagnóstico y Entrega importados; Propuesta sin plazo", () => {
    const { container } = renderHome();
    const texts = [...container.querySelectorAll("#home-pasos [data-step-text]")].map((p) => p.textContent ?? "");
    const radar = CONSULTING_PACKAGES.find((p) => p.id === "radar")!;
    expect(texts[0]).toContain(radar.duration.es);
    expect(texts[1]).not.toMatch(/\d/);
    expect(texts[2]).toContain(WEB_PYMES_DELIVERY);
    expect(texts[2]).toContain("el dato queda en tu CMS o CRM");
  });
});

describe("Home v2 · casos y prueba social", () => {
  it("casos canon: Maraña, Pareti y Teatro Di Popolo", () => {
    const { container } = renderHome();
    const ids = [...container.querySelectorAll("#home-casos [data-home-case]")].map((c) => c.getAttribute("data-home-case"));
    expect(ids).toEqual([...HOME_CASE_IDS]);
    expect(container.querySelector("#home-casos")?.textContent).toMatch(/Maraña[\s\S]*Pareti[\s\S]*Teatro Di Popolo/);
    expect([...container.querySelectorAll("#home-casos [data-home-case]")]).toHaveLength(HOME_CASE_IDS.length);
    for (const a of container.querySelectorAll<HTMLAnchorElement>("#home-casos a[target='_blank']")) {
      expect(a.getAttribute("rel")).toContain("noopener");
    }
  });

  it("experiencia de Rö: Transvip, Karri y Claro, rotulada y sin testimonios ni cifras", () => {
    const { container } = renderHome();
    const wall = container.querySelector("#home-logos")!;
    expect(wall.querySelector("h2")?.textContent).toBe("Experiencia de Rö");
    expect(wall.textContent).toContain("No son clientes de Viento Norte");
    expect([...wall.querySelectorAll("[data-logo]")].map((li) => li.getAttribute("data-logo"))).toEqual([
      "Transvip",
      "Karri",
      "Claro",
    ]);
    for (const img of wall.querySelectorAll("img")) {
      expect(["Transvip", "Karri"]).toContain(img.getAttribute("alt"));
      expect(img.className).toContain("h-12");
      expect(img.className).toContain("md:h-16");
    }
    expect(wall.textContent).not.toMatch(/\d|testimoni|“|”/i);
  });
});

describe("Home v2 · CTA final", () => {
  it("el mismo CTA del hero, al final, lleva al formulario #contacto con foco y evento", () => {
    const { container } = renderHome();
    const hero = container.querySelector<HTMLAnchorElement>('#inicio [data-marketing-cta="hero-primary"]')!;
    const final = container.querySelector<HTMLAnchorElement>('#home-funnel [data-marketing-cta="funnel-primary"]')!;
    expect(final.textContent).toBe(hero.textContent);
    expect(final.getAttribute("href")).toBe("#contacto");
    // TL: el vidrio nunca va detrás del CTA (ni en el CTA ni en un ancestro).
    expect(final.closest(".vn-glass")).toBeNull();
    expect(hero.closest(".vn-glass")).toBeNull();
    const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
    w.dataLayer = [];
    fireEvent.click(final);
    const events = (w.dataLayer ?? []).filter((e) => e.event === "home_servicios_cta");
    expect(events.map((e) => e.cta_id)).toEqual(["funnel-primary"]);
    expect(document.activeElement?.getAttribute("name")).toBe("name");
  });

  it("nota de respuesta con CONTACT_RESPONSE_SLA y enlace a /privacidad/ (también con base /qa/)", () => {
    const { container } = renderHome();
    expect(container.querySelector("#home-funnel-reassurance")?.textContent).toContain(CONTACT_RESPONSE_SLA);
    expect(container.querySelector("#home-funnel-reassurance a")?.getAttribute("href")).toBe("/privacidad/");
    cleanup();
    vi.stubEnv("BASE_URL", "/qa/");
    const qa = renderHome();
    expect(qa.container.querySelector("#home-funnel-reassurance a")?.getAttribute("href")).toBe("/qa/privacidad/");
    for (const a of qa.container.querySelectorAll('[data-testid="home-marketing"] a')) {
      const href = a.getAttribute("href") ?? "";
      expect(href).not.toContain("/#/");
      expect(href).not.toMatch(/^\/s\//);
    }
  });

  it("versión en inglés", () => {
    localStorage.setItem("language", "en");
    const { container } = render(
      <LanguageProvider>
        <HomeFunnel />
      </LanguageProvider>
    );
    expect(container.querySelector("#home-funnel-heading")?.textContent).toBe("Shall we start with the diagnosis?");
    expect(container.querySelector("#home-funnel-reassurance")?.textContent).toContain(CONTACT_RESPONSE_SLA_EN);
  });
});
