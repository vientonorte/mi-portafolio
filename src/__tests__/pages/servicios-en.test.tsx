/**
 * /en/servicios/ (PO 4-dic): traducción fiel, mismo entry con locale, mismos precios CLP, mismos
 * valores de intent y form_id, sin «free»/«gratis» en meta/OG/JSON-LD, sin texto ES en la página EN.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@/servicios/entry-server";
import { localizeServiciosShell } from "@/servicios/servicios-head";
import { SERVICIOS_CARDS, SERVICIOS_INTENTS, SERVICIOS_SOURCE } from "@/servicios/servicios-content";
import { SERVICIOS_CARDS_EN } from "@/servicios/servicios-content.en";

const parse = (html: string) => new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, "text/html");

/** Marcadores ES: tildes/ñ/¿¡ y palabras frecuentes del ES publicado. */
const ES_MARKERS =
  /[áéíóúñ¿¡]|\b(para|que|con|tu|tus|nuestra|Servicios|Contacto|Noticias|Inicio|Escríbenos|Cuéntanos|Precio|Enviar|Nombre|Correo|Empresa|opcional|Gratis|gratis|Acepto|pymes?|Pymes?|Revisión|Ver|el|la|los|las)\b/;

/** Nombres propios con tilde o diéresis que no son ES (marcas, nombre de Rö). */
const PROPER = /Rö|Da Pleisë|\(español(, home page)?\)/g;

function visibleText(doc: Document): string {
  const parts = [doc.body.textContent ?? ""];
  for (const el of doc.querySelectorAll("[aria-label], [alt], [title]")) {
    parts.push(el.getAttribute("aria-label") ?? "", el.getAttribute("alt") ?? "", el.getAttribute("title") ?? "");
  }
  return parts.join(" \n ").replace(PROPER, "");
}

describe("/en/servicios/ contenido", () => {
  const html = render({ locale: "en" });
  const doc = parse(html);

  it("sin marcadores ES en el texto visible, aria-label ni alt", () => {
    const text = visibleText(doc);
    const hits = text.split(/\n/).filter((l) => ES_MARKERS.test(l)).map((l) => l.trim().slice(0, 120));
    expect(hits).toEqual([]);
  });

  it("keeps #revision-gratis and shows no «free» in visible copy", () => {
    expect(doc.getElementById("revision-gratis")?.getAttribute("data-card")).toBe("revision-gratis");
    expect(visibleText(doc)).not.toMatch(/\bfree\b/i);
    expect(doc.body.textContent).toContain("Review of one flow");
    expect(doc.body.textContent).toContain("Request a review of one flow");
  });

  it("misma forma: tarjetas, ids, intent y precio CLP importado", async () => {
    expect(SERVICIOS_CARDS_EN.map((c) => c.id)).toEqual(SERVICIOS_CARDS.map((c) => c.id));
    expect(SERVICIOS_CARDS_EN.map((c) => c.intent)).toEqual(SERVICIOS_CARDS.map((c) => c.intent));
    expect(SERVICIOS_CARDS_EN[0].price).toBe("from $30.000 CLP");
    expect(SERVICIOS_CARDS_EN[2].price).toBeUndefined();
    expect(doc.querySelector("#web-pymes [data-price]")?.textContent).toBe("from $30.000 CLP");
    const { cleanup, fireEvent, render: renderClient, waitFor } = await import("@testing-library/react");
    const { createElement } = await import("react");
    const { ServiciosPage } = await import("@/servicios/ServiciosPage");
    const { container } = renderClient(createElement(ServiciosPage, { locale: "en" }));
    try {
      const card = container.querySelector("#web-pymes")!;
      fireEvent.click(card.querySelector("details[data-detail] summary")!);
      await waitFor(() => expect(card.textContent).toContain("Full payment upfront, in one payment"));
      expect(card.textContent).not.toContain("50/50");
    } finally {
      cleanup();
    }
    expect(doc.querySelector("#web-pymes")?.textContent).not.toContain("50/50");
  });

  it("form: etiquetas EN, valores de intent y form_id (source) sin cambios", () => {
    const radios = [...doc.querySelectorAll<HTMLInputElement>('input[name="intent"]')].map((r) => r.value);
    expect(radios).toEqual([...SERVICIOS_INTENTS]);
    expect(doc.querySelector("form")?.getAttribute("data-source")).toBe(SERVICIOS_SOURCE);
    expect(doc.querySelector('input[name="source"]')?.getAttribute("value")).toBe("servicios");
    expect(doc.querySelector("[data-privacy-notice]")?.textContent).toContain("We use your data only");
    expect(doc.querySelector("#contacto")?.textContent).toContain("Reply within 2 business days");
  });

  it("toggle al par ES, logos sin traducir el alt, sin «Experiencias» (fichas solo en ES)", () => {
    const switches = [...doc.querySelectorAll('a[data-lang-switch="es"]')];
    expect(switches).toHaveLength(2);
    for (const a of switches) {
      expect(a.getAttribute("href")).toBe("/servicios/");
      expect(a.getAttribute("hreflang")).toBe("es");
      expect(a.getAttribute("data-lang-current")).toBe("en");
    }
    // Rö 11-dic: sin «Rö's experience» en /en/servicios/ (va solo en ro.vientonorte.io).
    expect(doc.getElementById("servicios-logos")).toBeNull();
    expect(doc.querySelector("[data-logo-wall]")).toBeNull();
    expect(doc.body.textContent ?? "").not.toContain("Rö's experience");
    expect(doc.body.textContent ?? "").not.toContain("Rö’s experience");
    expect(doc.getElementById("experiencias")).toBeNull();
    const navHrefs = [...doc.querySelectorAll("header a")].map((a) => a.getAttribute("href"));
    expect(navHrefs).toContain("/en/servicios/");
    expect(navHrefs).toContain("/en/servicios/#contacto");
  });
});

describe("/en/servicios/ head", () => {
  const shell = readFileSync(resolve(process.cwd(), "servicios/index.html"), "utf8");
  const en = localizeServiciosShell(shell, "en");
  const head = en.slice(0, en.indexOf("</head>"));

  it("<html lang=en>, canonical propio y hreflang es/en/x-default", () => {
    expect(en).toMatch(/<html lang="en"/);
    expect(head.match(/rel="canonical"/g)).toHaveLength(1);
    expect(head).toContain('<link rel="canonical" href="https://vientonorte.io/en/servicios/" />');
    expect(head).toContain('hreflang="es" href="https://vientonorte.io/servicios/"');
    expect(head).toContain('hreflang="en" href="https://vientonorte.io/en/servicios/"');
    expect(head).toContain('hreflang="x-default" href="https://vientonorte.io/servicios/"');
    expect(head).toContain('property="og:locale" content="en_US"');
    expect(head).toContain('property="og:url" content="https://vientonorte.io/en/servicios/"');
  });

  it("title, description, OG y JSON-LD en inglés, sin «free» ni «gratis»", () => {
    expect(head).not.toMatch(/free|gratis/i);
    expect(head).toContain("<title>Services for small businesses · Viento Norte</title>");
    const ld = JSON.parse(head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    expect(ld.inLanguage).toBe("en");
    expect(ld.url).toBe("https://vientonorte.io/en/servicios/");
    expect(ld.itemListElement[0].item.offers).toEqual({ "@type": "Offer", priceSpecification: { "@type": "PriceSpecification", minPrice: 30000, priceCurrency: "CLP" }, priceCurrency: "CLP" });
    const metaText = (head.match(/<meta[^>]+>/g) ?? []).join("\n");
    expect(metaText).not.toMatch(/[áéíóúñ]/);
  });

  it("ES conserva su head y suma hreflang; description, OG, Twitter y JSON-LD sin «gratis»", () => {
    const es = localizeServiciosShell(shell, "es");
    expect(es).toMatch(/<html lang="es"/);
    expect(es).toContain('<link rel="canonical" href="https://vientonorte.io/servicios/" />');
    expect(es).toContain('hreflang="en" href="https://vientonorte.io/en/servicios/"');
    expect(es).toContain("<title>Consultoría UX y agencia UX para pymes en Chile · Viento Norte</title>");
    const head = es.slice(0, es.indexOf("</head>"));
    expect(head).toContain("Agencia UX para pymes en Chile");
    expect(head).toContain("revisión de un flujo");
    expect(head).toContain("72 horas hábiles");
    expect(head).toContain("desde $30.000 CLP");
    expect(head).toContain("Revisión de accesibilidad de un flujo (WCAG)");
    expect(head).not.toMatch(/gratis|free/i);
  });
});
