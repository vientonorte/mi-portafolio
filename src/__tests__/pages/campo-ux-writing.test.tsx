/**
 * /campo/ y /en/campo/ — UX writing (PO vía TL, 8-dic): sin notas internas, frase de custodia ≤ 2,
 * honeypot accesible, toggle «English» / «Español» con lang y hreflang, y <head> sin gratis/free.
 * El e2e en navegador (visibilidad real y orden de tabulación) está en scripts/e2e-campo-en.mjs.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render, localizeCampoShell } from "@/campo/entry-server";
import { CAMPO_INTENTS } from "@/servicios/servicios-content";

const shellRaw = readFileSync(resolve(process.cwd(), "campo/index.html"), "utf8");

const PAGES = [
  {
    locale: "es" as const,
    sentence: "Tus datos quedan en tu dispositivo o en tu infraestructura. Viento Norte no los guarda.",
    toggle: { text: "English", lang: "en", href: "/en/campo/" },
  },
  {
    locale: "en" as const,
    sentence: "Your data stays on your device or on your infrastructure. Viento Norte doesn't store it.",
    toggle: { text: "Español", lang: "es", href: "/campo/" },
  },
];

const count = (haystack: string, needle: RegExp) => (haystack.match(needle) ?? []).length;

/**
 * Variantes de la frase de custodia (TL, 8-dic). Se decodifican las entidades (VN doesn&#x27;t store) y se
 * admiten pronombres entre «no» y «guarda» («VN no los guarda»). Atributos (alt, aria-label) incluidos.
 */
const VARIANT_RE = /\bno(?:\s+(?:lo|la|los|las))?\s+guarda(?:mos)?\b|\b(?:does\s+not|doesn't|don't)\s+store\b/gi;
function countVariants(rawHtml: string): { total: number; hits: string[] } {
  const decoded = rawHtml.replace(/&#x27;|&#39;|&apos;/gi, "'").replace(/[\u2018\u2019]/g, "'");
  const hits = decoded.match(VARIANT_RE) ?? [];
  return { total: hits.length, hits };
}

describe.each(PAGES)("/$locale campo UX writing", ({ locale, sentence, toggle }) => {
  const html = render({ locale });
  const shell = localizeCampoShell(shellRaw, locale);
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const text = doc.body.textContent ?? "";
  const headHtml = localizeCampoShell(shellRaw, locale).match(/<head[\s\S]*?<\/head>/i)?.[0] ?? "";

  it("0 «en desarrollo» / «in development» y 0 «Autoría» (texto y HTML)", () => {
    for (const hay of [text, html]) {
      expect(count(hay, /en desarrollo/gi)).toBe(0);
      expect(count(hay, /in development/gi)).toBe(0);
      expect(count(hay, /Autoría/g)).toBe(0);
    }
    expect(text).not.toMatch(/Asesoría o freelance|Advisory or freelance|Más adelante:|Later:/);
  });

  it("todas las variantes de «no guarda(mos)» / «does not/doesn't/don't store»: máx. 2 (HTML completo, head, alt y aria)", () => {
    const variants = countVariants(`${shell} ${html}`);
    expect(variants.total, JSON.stringify(variants.hits)).toBeLessThanOrEqual(2);
    // quedan solo 2: hero y el título (lead) de Privacidad
    expect(doc.querySelector("[data-section='hero']")!.textContent).toContain(sentence);
    expect(doc.getElementById("privacidad")!.textContent).toMatch(VARIANT_RE);
  });

  it("sin notas meta de producción ni jerga interna (texto, HTML y head)", () => {
    const META =
      /Sin voz|No voiceover|Música:|Music:|Resumen en texto|Text summary|translated for this page|Lo central de Campo|What Campo is about|Los datos de la pantalla son de ejemplo|The screen uses sample data|OK de Rö/i;
    const jerga = /\b(gratis|free|homogeniza\w*|estandarizad\w*|standardized)\b/i;
    const siglas = /\b(QA|SSOT|PR|TODO|v4|VN)\b/; // sensible a mayúsculas: «todo tu equipo» es español normal
    for (const hay of [text, html, shell]) {
      expect(hay).not.toMatch(META);
      expect(hay.replace(/<script[\s\S]*?<\/script>/g, "")).not.toMatch(jerga);
    }
    // siglas: solo en lo que se lee o se anuncia (texto, aria-label, alt, title y meta), no en clases ni nombres de archivo
    const shellDoc = new DOMParser().parseFromString(shell, "text/html");
    const attrs = [
      ...[...doc.querySelectorAll("[aria-label],[alt],[title]")].flatMap((n) => ["aria-label", "alt", "title"].map((a) => n.getAttribute(a) ?? "")),
      ...[...shellDoc.querySelectorAll("meta[content]")]
        .filter((m) => !/^(viewport|theme-color|robots|referrer)$/.test(m.getAttribute("name") ?? "") && m.getAttribute("http-equiv") === null)
        .map((m) => m.getAttribute("content") ?? ""),
      shellDoc.title,
    ];
    for (const hay of [text, ...attrs]) expect(hay).not.toMatch(siglas);
    expect(shell).not.toMatch(/<!--(?!ssr-outlet)[\s\S]*?-->/); // solo queda el marcador del prerender
    // «de ejemplo» / «sample» una sola vez en el pie del teléfono (la etiqueta dentro de la pantalla es otro bloque)
    const caption = doc.querySelector("#asi-se-ve h2 + p")!.textContent!;
    expect(caption.match(/de ejemplo|sample data/gi) ?? []).toHaveLength(1);
  });

  it("honeypot fuera de pantalla, aria-hidden, tabindex -1, autocomplete off y sin display:none", () => {
    const input = doc.querySelector<HTMLInputElement>('input[name="_gotcha"]')!;
    expect(input).not.toBeNull();
    expect(input.getAttribute("tabindex")).toBe("-1");
    expect(input.getAttribute("autocomplete")).toBe("off");
    const box = input.closest<HTMLElement>("[data-honeypot]")!;
    expect(box.getAttribute("aria-hidden")).toBe("true");
    const style = box.getAttribute("style") ?? "";
    expect(style).toMatch(/position:\s*absolute/);
    expect(style).toMatch(/left:\s*-10000px/);
    expect(style).not.toMatch(/display:\s*none|visibility:\s*hidden/);
    expect(input.hasAttribute("hidden")).toBe(false);
    expect(input.getAttribute("type")).toBe("text");
  });

  it(`toggle de idioma: «${toggle.text}», lang="${toggle.lang}", hreflang="${toggle.lang}" → ${toggle.href}`, () => {
    const links = [...doc.querySelectorAll<HTMLAnchorElement>("a[data-lang-switch]")];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(a.textContent?.trim()).toBe(toggle.text);
      expect(a.getAttribute("lang")).toBe(toggle.lang);
      expect(a.getAttribute("hreflang")).toBe(toggle.lang);
      expect(a.getAttribute("href")).toBe(toggle.href);
      expect(a.hasAttribute("aria-label")).toBe(false);
    }
  });

  it("formulario: 3 opciones con los values que acepta el worker (texto libre ≤ 80) y la ayuda de Campo", () => {
    const radios = [...doc.querySelectorAll<HTMLInputElement>('input[name="intent"]')];
    expect(radios.map((r) => r.value)).toEqual([...CAMPO_INTENTS]);
    for (const v of CAMPO_INTENTS) expect(v.length).toBeLessThanOrEqual(80);
    const labels = radios.map((r) => r.closest("label")!.textContent);
    expect(labels).toEqual(
      locale === "es"
        ? ["Quiero Campo para mi equipo", "Quiero saber de las próximas funciones", "Otra consulta"]
        : ["I want Campo for my team", "Tell me about upcoming features", "Other question"]
    );
    expect(text).toContain(
      locale === "es"
        ? "Qué investiga tu equipo, cuántas personas van a terreno y qué datos recogen (mínimo 10 caracteres)."
        : "What your team researches, how many people go into the field and what data they collect (at least 10 characters)."
    );
  });

  it("<head> sin «gratis» ni «free»", () => {
    expect(headHtml.length).toBeGreaterThan(100);
    expect(headHtml).not.toMatch(/\b(gratis|free)\b/i);
  });
});
