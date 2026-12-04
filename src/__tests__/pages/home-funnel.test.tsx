/**
 * Embudo comercial de la home («Cómo partimos»): reemplaza a «Experiencias».
 * Contrato: 3 pasos, un solo CTA primario que lleva al formulario de contacto de la misma página,
 * señales de confianza sin cifras ni testimonios, FAQ cerrada por defecto, rutas canónicas.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import Home from "@/pages/Home";
import { HomeFunnel } from "@/components/organisms/HomeFunnel";
import { CONTACT_RESPONSE_SLA, CONTACT_RESPONSE_SLA_EN, CONTACT_SUCCESS_MESSAGE } from "@/components/molecules/PrivacyNotice";
import { LanguageProvider } from "@/lib/LanguageContext";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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

function renderFunnel() {
  return render(
    <LanguageProvider>
      <HomeFunnel />
    </LanguageProvider>
  );
}

describe("Home: embudo «Cómo partimos» en lugar de Experiencias", () => {
  it("está entre «Tres formas de partir» y el resto de la página; no queda Experiencias", () => {
    const { container } = renderHome();
    const funnel = container.querySelector("#home-funnel")!;
    expect(funnel).not.toBeNull();
    expect(container.querySelector("#experiencias")).toBeNull();
    expect(container.textContent).not.toContain("Experiencia y método en práctica");
    const servicios = container.querySelector("#home-servicios")!;
    expect(servicios.compareDocumentPosition(funnel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll("#home-funnel h2")).toHaveLength(1);
  });

  it("tiene 3 pasos numerados: Diagnóstico → Propuesta con entregable definido → Implementación", () => {
    const { container } = renderFunnel();
    const steps = [...container.querySelectorAll<HTMLElement>('ol[data-funnel-list="steps"] > li')];
    expect(steps).toHaveLength(3);
    expect(steps.map((li) => li.querySelector("h3")?.textContent?.replace(/^Paso \d+:\s*/, ""))).toEqual([
      "Diagnóstico",
      "Propuesta con entregable definido",
      "Implementación",
    ]);
    expect(steps[0].querySelector(".sr-only")?.textContent).toContain("Paso 1");
  });

  it("un solo CTA primario (botón) que lleva al formulario de contacto de la misma página, con evento de analítica", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const dl: unknown[] = [];
    (window as unknown as { dataLayer: unknown[] }).dataLayer = dl;
    const host = document.createElement("div");
    host.innerHTML = '<section id="contacto"><h2 id="contact-heading">Contacto</h2><input name="name" /></section>';
    document.body.appendChild(host);
    const { container } = renderFunnel();
    const primary = container.querySelectorAll('[data-marketing-cta="funnel-primary"]');
    expect(primary).toHaveLength(1);
    expect(primary[0].tagName).toBe("BUTTON");
    expect(primary[0].textContent).toContain("Cuéntanos tu caso");
    fireEvent.click(primary[0]);
    expect(document.activeElement).toBe(host.querySelector("input[name='name']"));
    expect(
      dl.some((e) => (e as { event?: string; cta_id?: string }).event === "home_servicios_cta" && (e as { cta_id?: string }).cta_id === "funnel-primary")
    ).toBe(true);
    host.remove();
  });

  it("enlaces con rutas canónicas: /servicios/ y /privacidad/ (sin /#/ ni /s/), también con base /qa/", () => {
    for (const base of ["/", "/qa/"]) {
      vi.stubEnv("BASE_URL", base);
      const { container, unmount } = renderFunnel();
      const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
      expect(hrefs).toEqual([`${base}servicios/`, `${base}privacidad/`]);
      for (const h of hrefs) {
        expect(h).not.toContain("/#/");
        expect(h).not.toContain("/s/");
      }
      unmount();
    }
  });

  it("señales de confianza sin inventar: sin cifras, testimonios, logos ni precios", () => {
    const { container } = renderFunnel();
    const trust = [...container.querySelectorAll('ul[data-funnel-list="trust"] li')].map((li) => li.querySelector("p")?.textContent);
    expect(trust).toEqual([
      "Entregable definido al inicio",
      "Privacidad y seguridad desde el diseño",
      "Autoría clara",
    ]);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).not.toMatch(/\$\s?\d|CLP|USD|UF\b|\d+\s?%|★|testimonio/i);
  });

  it("microcopy tranquilizador junto al CTA y FAQ cerrada por defecto (divulgación progresiva)", () => {
    const { container } = renderFunnel();
    const reassurance = container.querySelector("#home-funnel-reassurance")?.textContent ?? "";
    expect(reassurance).toMatch(/Sin compromiso/);
    expect(reassurance).toContain(CONTACT_RESPONSE_SLA);
    expect(reassurance).not.toMatch(/24 h/);
    expect(CONTACT_SUCCESS_MESSAGE).toContain(CONTACT_RESPONSE_SLA);
    const faq = [...container.querySelectorAll<HTMLDetailsElement>("details[data-funnel-faq]")];
    expect(faq).toHaveLength(3);
    for (const d of faq) {
      expect(d.open).toBe(false);
      expect(d.querySelector("summary")?.className).toContain("focus-visible:outline-[var(--vn-color-focus)]");
      expect(d.querySelector("summary")?.className).toContain("min-h-11");
    }
    fireEvent.click(faq[0].querySelector("summary")!);
    expect(faq[0].open).toBe(true);
    const privacy = container.querySelector<HTMLAnchorElement>('#home-funnel a[href$="/privacidad/"]')!;
    expect(privacy).not.toBeNull();
    expect(privacy.className).toContain("focus-visible:outline-primary");
    const plus = container.querySelector("#home-funnel details summary span[aria-hidden]")!;
    expect(plus.className).toContain("motion-reduce:transition-none");
    expect(plus.className).toContain("motion-reduce:group-open:rotate-0");
  });

  it("versión en inglés disponible", () => {
    localStorage.setItem("language", "en");
    const { container } = renderFunnel();
    expect(container.textContent).toMatch(/Tell us your case|How we start/);
    expect(container.querySelector("#home-funnel-reassurance")?.textContent).toContain(CONTACT_RESPONSE_SLA_EN);
  });
});
