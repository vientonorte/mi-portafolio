import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import Home from "@/pages/Home";
import ConsultoriaVientoNorte from "@/pages/ConsultoriaVientoNorte";
import { LanguageProvider } from "@/lib/LanguageContext";
import { serviciosHref } from "@/lib/servicios-links";
import { SERVICIOS_CARDS } from "@/servicios/servicios-content";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function renderAt(ui: React.ReactElement, path = "/") {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <LanguageProvider>{ui}</LanguageProvider>
      </MemoryRouter>
    </HelmetProvider>
  );
}

/** Enlaces de la home v2: «ver detalle» de las tres formas (casos y CTA final: home-funnel.test). */
function optionLinks(container: HTMLElement): HTMLAnchorElement[] {
  return [...container.querySelectorAll<HTMLAnchorElement>("#home-servicios a")];
}

function assertOptionLinks(container: HTMLElement, base: string) {
  const links = optionLinks(container);
  expect(links.map((a) => a.getAttribute("href"))).toEqual([
    `${base}servicios/#web-pymes`,
    `${base}servicios/#revision-gratis`,
    `${base}servicios/#consultoria-ux`,
  ]);
  for (const a of links) {
    expect(a.getAttribute("href")).not.toContain("/#/");
    expect(a.getAttribute("href")).not.toContain("/s/");
    expect(a.textContent).toMatch(/^ver detalle/);
  }
}

/** PO 4-dic: el hero tiene un solo CTA «Pide tu diagnóstico» → #contacto, con la nota de respuesta. */
function assertHeroCta(container: HTMLElement, label: string, sla: string) {
  const hero = container.querySelector("#inicio")!;
  expect(hero).not.toBeNull();
  const links = [...hero.querySelectorAll<HTMLAnchorElement>("a")];
  expect(links).toHaveLength(1);
  expect(hero.querySelectorAll("button")).toHaveLength(0);
  const [primary] = links;
  expect(primary).toHaveAttribute("data-marketing-cta", "hero-primary");
  expect(primary).toHaveTextContent(label);
  expect(primary).toHaveAttribute("href", "#contacto");
  expect(hero.querySelector("[data-hero-sla]")).toHaveTextContent(sla);
  // Sin logos en el hero
  expect(hero.querySelector("[data-logo], [data-logo-wall]")).toBeNull();
  expect(hero.textContent).not.toMatch(/prototipo|prototype|calendar|agenda/i);
}

describe("serviciosHref", () => {
  it("builds HTTP URLs from BASE_URL, never hash routes", () => {
    expect(serviciosHref()).toBe("/servicios/");
    expect(serviciosHref("web-pymes")).toBe("/servicios/#web-pymes");
    expect(serviciosHref("#contacto")).toBe("/servicios/#contacto");
    vi.stubEnv("BASE_URL", "/qa/");
    expect(serviciosHref("web-pymes")).toBe("/qa/servicios/#web-pymes");
  });
});

describe("Home v2 — base '/' (producción)", () => {
  it("monta el hero con mockup y los seis bloques en orden", () => {
    const { container } = renderAt(<Home />);
    expect(container.querySelector('[data-testid="hero-mockup"]')).not.toBeNull();
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent("Webs y productos digitales que la gente entiende, usa y que convierten.");
    const hero = container.querySelector("#inicio")!;
    expect(hero.textContent).toContain("Viento Norte, consultora UX en Chile");
    expect(hero.textContent).toContain("pymes y equipos en Chile");
    expect(hero.textContent).toContain("Quien te atiende es quien diseña y construye");
    const order = ["inicio", "home-pasos", "home-servicios", "home-casos", "home-funnel", "contacto"];
    const found = order.map((id) => container.querySelector(`#${id}`));
    found.forEach((el, i) => expect(el, order[i]).not.toBeNull());
    for (let i = 1; i < found.length; i++) {
      expect(found[i - 1]!.compareDocumentPosition(found[i]!) & Node.DOCUMENT_POSITION_FOLLOWING, order[i]).toBeTruthy();
    }
    expect(screen.queryByTestId("hero-agendar")).toBeNull();
    expect(container.querySelector("#experiencias")).toBeNull();
  });

  it("tres formas de partir: misma fuente que /servicios/ (SERVICIOS_CARDS), precio «desde», sin CTA propios", () => {
    const { container } = renderAt(<Home />);
    const cards = [...container.querySelectorAll<HTMLElement>("#home-servicios [data-card]")];
    expect(cards.map((c) => c.getAttribute("data-card"))).toEqual(SERVICIOS_CARDS.map((c) => c.id));
    cards.forEach((el, i) => {
      const data = SERVICIOS_CARDS[i];
      expect(el.textContent).toContain(data.title);
      expect(el.querySelectorAll("a")).toHaveLength(1);
      expect(el.querySelector("button")).toBeNull();
      expect(el.className).toContain("vn-glass");
    });
    const prices = cards.map((c) => c.querySelector("[data-price]")?.textContent);
    expect(prices).toEqual([
      `desde ${SERVICIOS_CARDS[0].price}`,
      SERVICIOS_CARDS[1].priceNote,
      SERVICIOS_CARDS[2].priceNote,
    ]);
    assertOptionLinks(container, "/");
  });

  it("hero: un solo CTA «Pide tu diagnóstico» con la nota de respuesta", () => {
    const { container } = renderAt(<Home />);
    assertHeroCta(container, "Pide tu diagnóstico", "Respuesta en 2 días hábiles");
  });

  it("stacks the mockup above the hero CTA (mobile source order) and keeps the desktop columns", () => {
    const { container } = renderAt(<Home />);
    const heading = screen.getByRole("heading", { level: 1 });
    const mock = container.querySelector('[data-testid="hero-mockup"]')!;
    const primary = container.querySelector('[data-marketing-cta="hero-primary"]')!;
    const following = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(heading.compareDocumentPosition(mock) & following).toBeTruthy();
    expect(mock.compareDocumentPosition(primary) & following).toBeTruthy();
    expect(primary.closest('[data-testid="hero-mockup"]')).toBeNull();
    const frame = mock.parentElement!;
    expect(frame.className).toContain("lg:col-start-2");
    expect(frame.className).toContain("lg:row-span-2");
    expect(frame.parentElement?.className).toContain("lg:grid-cols-[1fr_1.1fr]");
  });

  it("EN: hero, CTA y tarjetas en inglés; «see details» lleva a /en/servicios/", () => {
    localStorage.setItem("language", "en");
    try {
      const { container } = renderAt(<Home />);
      assertHeroCta(container, "Request your diagnosis", "Reply within 2 business days");
      expect(container.querySelector("#inicio")?.textContent).toContain("Viento Norte, a UX consultancy in Chile");
      const hrefs = [...container.querySelectorAll("#home-servicios a")].map((a) => a.getAttribute("href"));
      expect(hrefs).toEqual(["/en/servicios/#web-pymes", "/en/servicios/#revision-gratis", "/en/servicios/#consultoria-ux"]);
      expect(container.querySelector("#home-servicios")?.textContent).toContain("from $30.000 CLP");
    } finally {
      localStorage.removeItem("language");
    }
  });

  it("el CTA del hero lleva al formulario y registra home_servicios_cta", () => {
    const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
    w.dataLayer = [];
    const { container } = renderAt(<Home />);
    fireEvent.click(container.querySelector<HTMLAnchorElement>('#inicio a[data-marketing-cta="hero-primary"]')!);
    const events = (w.dataLayer ?? []).filter((e) => e.event === "home_servicios_cta");
    expect(events.map((e) => e.cta_id)).toEqual(["hero-primary"]);
    expect(events.map((e) => e.link_url)).toEqual(["#contacto"]);
  });

  it("hero LCP image: fetchpriority=high, eager (no lazy), intrinsic width/height", () => {
    const { container } = renderAt(<Home />);
    const img = container.querySelector<HTMLImageElement>('[data-testid="hero-mockup"] img')!;
    expect(img.getAttribute("fetchpriority")).toBe("high");
    expect(img.getAttribute("loading")).toBe("eager");
    expect(img.getAttribute("width")).toBe("1440");
    expect(img.getAttribute("height")).toBe("900");
  });

  it("renders branding in prod and zero data-placeholder", () => {
    const { container } = renderAt(<Home />);
    expect(container.querySelector("[data-placeholder]")).toBeNull();
    expect(container.innerHTML).not.toContain("data-placeholder");
    expect(container.querySelector("#experiencia")).toBeNull();
    expect(container.querySelector("#quien")).toBeNull();
    expect(container.querySelector("#especialidades")).toBeNull();
    expect(container.querySelector(".funnel-sticky-shell")).toBeNull();
    expect(container.textContent).not.toContain("El recorrido");
    expect(container.textContent).not.toContain("Monitas");
    expect(container.querySelector("#experiencias")).toBeNull();
    expect(container.querySelector("#conceptos")).toBeNull();
    expect(container.querySelector("[data-concept]")).toBeNull();
    expect(container.querySelector("[data-vn-case]")).toBeNull();
    expect(container.innerHTML).not.toContain("Han confiado");
    expect(container.innerHTML).not.toContain("clientes VN");
    const hero = container.querySelector('[data-testid="hero-mockup"]')!;
    expect(hero.querySelector("img")?.getAttribute("src")).toBe("/images/consultoria/x-cms-dashboard.png");
    expect(hero.querySelector("img")?.getAttribute("alt")).toMatch(/X\|CMS/);
    expect(hero.textContent).toContain("x-cms · operaciones");
    expect(hero.querySelectorAll("img")).toHaveLength(1);
  });
});

describe("Home v2 — base '/qa/' (QA)", () => {
  it("enlaces respetan /qa/ y QA no muestra placeholders (TL 9-oct)", () => {
    vi.stubEnv("BASE_URL", "/qa/");
    const { container } = renderAt(<Home />);
    assertOptionLinks(container, "/qa/");
    assertHeroCta(container, "Pide tu diagnóstico", "Respuesta en 2 días hábiles");
    expect(container.querySelector("[data-placeholder]")).toBeNull();
    expect(container.querySelector("[data-concept='mascotapp']")).toBeNull();
    expect(container.textContent).not.toContain("Imagen pendiente de exportar");
    expect(container.querySelector("#experiencias")).toBeNull();
    expect(container.querySelector("#home-funnel")).not.toBeNull();
    const heroSrc = container.querySelector('[data-testid="hero-mockup"] img')?.getAttribute("src");
    expect(heroSrc).toBe("/qa/images/consultoria/x-cms-dashboard.png");
  });
});

describe("Home VN sin «Experiencia de Rö» (Rö 11-dic: va en ro.vientonorte.io, no en Viento Norte)", () => {
  it.each([
    ["es", "Experiencia de Rö", "No son clientes de Viento Norte"],
    ["en", "Rö's experience", "They are not Viento Norte clients"],
  ])("%s: la home no muestra la experiencia previa de Rö", (lang, heading, note) => {
    localStorage.setItem("language", lang);
    const { container } = renderAt(<Home />);
    expect(container.querySelector("#home-casos"), "home renderizada").not.toBeNull();
    expect(container.querySelector("#home-logos")).toBeNull();
    expect(container.querySelector("[data-logo-wall]")).toBeNull();
    expect(container.textContent).not.toContain(heading);
    expect(container.textContent).not.toContain(note);
    localStorage.removeItem("language");
  });
});

describe("SEM /consultoria unchanged", () => {
  it("keeps the funnel hero and does not mount home marketing sections", () => {
    const { container } = renderAt(<ConsultoriaVientoNorte variant="sem" />, "/consultoria");
    expect(screen.getByTestId("hero-agendar")).toBeInTheDocument();
    expect(container.querySelector('[data-testid="home-marketing"]')).toBeNull();
    expect(container.querySelector('[data-testid="hero-mockup"]')).toBeNull();
  });
});

describe("Hero primary CTA uses the shared AA brand gradient", () => {
  it("hero primary <a> uses bg-brand-gradient (700 tokens; ratios in a11y/gradient-contrast.test.ts)", () => {
    const { container } = renderAt(<Home />);
    const primary = container.querySelector<HTMLAnchorElement>('#inicio a[data-marketing-cta="hero-primary"]')!;
    expect(primary.className).toContain("bg-brand-gradient");
    expect(primary.className).not.toMatch(/bg-\[linear-gradient/);
  });
});
