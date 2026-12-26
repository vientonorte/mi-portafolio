/**
 * Mockup del teléfono de /campo/ (HTML/CSS): texto real en ES y EN, datos de ejemplo, sin imagen raster,
 * sin azul, sin vidrio, tamaños de letra legibles y sin «gratis»/«free».
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CampoMockup } from "@/campo/CampoMockup";
import { CAMPO_MOCKUP_COPY } from "@/campo/campo-mockup-copy";
import { render } from "@/campo/entry-server";

const markup = (locale: "es" | "en") =>
  renderToStaticMarkup(<CampoMockup locale={locale} label={`label ${locale}`} />);

function hueOf(hex: string): { h: number; s: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const l = (max + min) / 2;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s };
}

const ES_MARKERS = /[áéíóúñ¿¡]|\b(de|con|tu|tus|este|estudio|estudios|datos|guion|entrevistas|crear|ejemplo|clave)\b/i;

describe("CampoMockup (teléfono en HTML/CSS)", () => {
  it("es role=img con la etiqueta recibida y el interior oculto al lector de pantalla", () => {
    for (const locale of ["es", "en"] as const) {
      const doc = new DOMParser().parseFromString(`<body>${markup(locale)}</body>`, "text/html");
      const root = doc.querySelector("[data-campo-phone]")!;
      expect(root.getAttribute("role")).toBe("img");
      expect(root.getAttribute("aria-label")).toBe(`label ${locale}`);
      expect(root.firstElementChild!.getAttribute("aria-hidden")).toBe("true");
      expect(doc.querySelectorAll("img, picture, canvas, video")).toHaveLength(0);
    }
  });

  it("muestra el texto real de la pantalla (título, privacidad, estudios de ejemplo, botón y 5 pestañas)", () => {
    for (const locale of ["es", "en"] as const) {
      const c = CAMPO_MOCKUP_COPY[locale];
      const text = new DOMParser().parseFromString(`<body>${markup(locale)}</body>`, "text/html").body.textContent!;
      for (const s of [c.eyebrow, c.title, c.privacy, c.sample, c.create, ...c.tabs, ...c.studies.flatMap((x) => [x.name, x.meta])]) {
        expect(text, s).toContain(s);
      }
      expect(c.studies).toHaveLength(3);
      expect(c.tabs).toHaveLength(5);
    }
  });

  it("es y en tienen la misma forma y el inglés no lleva español", () => {
    const shape = (o: unknown): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => [k, ...shape(v)]) : []);
    expect(shape(CAMPO_MOCKUP_COPY.en)).toEqual(shape(CAMPO_MOCKUP_COPY.es));
    const text = JSON.stringify({ ...CAMPO_MOCKUP_COPY.en, eyebrow: "" });
    expect(text).not.toMatch(ES_MARKERS);
  });

  it("datos sintéticos: marcado como ejemplo, sin nombres de cliente y sin «gratis» ni «free»", () => {
    for (const locale of ["es", "en"] as const) {
      const html = markup(locale);
      expect(html).not.toMatch(/\b(gratis|free)\b/i);
      const forbidden = [
        "Todo" + "Click",
        "Terra" + "mar",
        "O" + "DH",
        "F." + "A.J",
        "FA" + "J",
        "EDU" + "21",
        "FRU" + "TA",
      ];
      const deny = new RegExp(
        forbidden
          .map((s) => {
            const esc = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            return s.length <= 4 ? "\\b" + esc + "\\b" : esc;
          })
          .join("|")
      );
      // Caso negativo: el patrón detecta un nombre inyectado; el HTML real no lo lleva.
      expect(deny.test(html + " " + forbidden[1])).toBe(true);
      expect(html).not.toMatch(deny);
    }
    expect(CAMPO_MOCKUP_COPY.es.sample).toMatch(/ejemplo/i);
    expect(CAMPO_MOCKUP_COPY.en.sample).toMatch(/sample/i);
    for (const s of CAMPO_MOCKUP_COPY.es.studies) expect(s.name).toMatch(/ejemplo/i);
    for (const s of CAMPO_MOCKUP_COPY.en.studies) expect(s.name).toMatch(/sample/i);
  });

  it("sin azul (canon naranja #FF931E, tinta #1B1B1B, crema #FFF3E3), sin vidrio ni animaciones", () => {
    const html = markup("es");
    const hexes = [...new Set(html.match(/#[0-9a-fA-F]{6}\b/g) ?? [])];
    expect(hexes).toContain("#FF931E");
    expect(hexes).toContain("#1B1B1B");
    expect(hexes).toContain("#FFF3E3");
    for (const hex of hexes) {
      const { h, s } = hueOf(hex);
      const blue = h >= 185 && h <= 265 && s > 0.2;
      expect(blue, `${hex} es azul`).toBe(false);
    }
    expect(html).not.toMatch(/backdrop-filter|animation|transition|@keyframes/i);
  });

  it("todas las medidas son cqw del propio teléfono y la letra más chica no baja de 3.2cqw (≥ 9 px a 290 px)", () => {
    const html = markup("es");
    expect(html).toContain("container-type:inline-size");
    const sizes = [...html.matchAll(/font-size:([\d.]+)cqw/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(8);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(3.2);
    expect(html).not.toMatch(/font-size:[\d.]+px/);
  });

  it("en /campo/ y /en/campo/ el mockup va dentro de #asi-se-ve, sin imagen, y no tapa el CTA del hero", () => {
    for (const locale of ["es", "en"] as const) {
      const doc = new DOMParser().parseFromString(`<body>${render({ locale })}</body>`, "text/html");
      const sec = doc.querySelector("#asi-se-ve")!;
      expect(sec.querySelector("[data-campo-mockup] [data-campo-phone]")).not.toBeNull();
      expect(sec.querySelectorAll("img")).toHaveLength(0);
      expect(doc.querySelector("#inicio [data-campo-phone]")).toBeNull();
    }
  });

  it("el texto del pie y las 5 secciones coinciden con las pestañas del teléfono; «Versión local» sin «gratis»/«free»/«sin cobro»", () => {
    for (const locale of ["es", "en"] as const) {
      const doc = new DOMParser().parseFromString(`<body>${render({ locale })}</body>`, "text/html");
      const sec = doc.querySelector("#asi-se-ve")!;
      const names = [...sec.querySelectorAll("[data-campo-sections] li strong")].map((n) => n.textContent);
      expect(names).toEqual([...CAMPO_MOCKUP_COPY[locale].tabs]);
      // las 5 llevan descripción, también Evidencias/Evidence
      for (const li of sec.querySelectorAll("[data-campo-sections] li")) {
        expect(li.querySelector("span:last-child")!.textContent!.length, li.textContent!).toBeGreaterThan(20);
      }
      const evidence = sec.querySelector(`[data-campo-section="${CAMPO_MOCKUP_COPY[locale].tabs[3]}"]`)!;
      expect(evidence.textContent).toContain(
        locale === "es" ? "Los datos que reúnes en terreno, en un solo lugar." : "The data you collect in the field, in one place."
      );
      const local = sec.querySelector("[data-campo-local-version]")!.textContent!;
      expect(local).toBe(
        locale === "es"
          ? "Versión local: funciona solo en tu dispositivo, sin personalización y con la privacidad configurada por defecto."
          : "Local version: runs only on your device, without personalization, with default privacy settings."
      );
      expect(local).not.toMatch(/gratis|\bfree\b|sin cobro|no charge|sin costo/i);
      expect(sec.textContent).not.toMatch(/\b(gratis|free)\b|sin cobro|no charge/i);
    }
  });
});
