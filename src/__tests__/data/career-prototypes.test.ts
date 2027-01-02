import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CAREER_PROTOTYPES, careerPrototypeSrc } from "@/data/career-prototypes";
import { NAVIGABLE_PROTOTYPES } from "@/data/navigable-prototypes";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { loadDeniedNames, scanNames } from "../../../scripts/check-dist-ro.mjs";

const root = path.resolve(__dirname, "../../..");
const dir = path.join(root, "public/images/ro-prototipos");

/** Ancho y alto de un WebP (VP8, VP8L o VP8X) leyendo solo la cabecera. */
function webpSize(file: string): { width: number; height: number } {
  const b = fs.readFileSync(file);
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.toString("ascii", 8, 12)).toBe("WEBP");
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L") {
    const v = b.readUInt32LE(21);
    return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
  }
  if (kind === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  throw new Error(`webp desconocido: ${kind}`);
}

/** Año o periodo con fuente (experience-data.ts, repo o SSOT). Sin entrada → no lleva año. */
const SOURCED_YEAR: Record<string, string> = {
  "f2-avex-landing": "2021",
  "c5-karri-registro-shopper": "2022–2023",
  "b4-transvip-flujo-reserva": "2022–2023",
  "b3-transvip-reserva-pasajeros": "2022–2023",
  "a1-sura-onboarding": "2024",
  "b1-transvip-system-design": "2022–2023",
  "c1-karri-calculadora": "2022–2023",
  "c3-karri-shopper-wireframes": "2022–2023",
  "c4-karri-workshop": "Agosto 2023",
  "d1-claro-tienda-navegacion": "2021–2022",
  "d3-claro-comparador": "2021",
  "f1-avem-landing": "2021",
};

describe("prototipos de trayectoria · datos", () => {
  it("trae exactamente los 22 ítems disponibles (Rö, 2027-01-01: todos los prototipos disponibles)", () => {
    expect(CAREER_PROTOTYPES.map((p) => p.id)).toEqual([
      "a1-sura-onboarding",
      "a5-sura-sistema-diseno",
      "a6-sura-analisis-dei",
      "a9-sura-celula-evolutiva",
      "b1-transvip-system-design",
      "b3-transvip-reserva-pasajeros",
      "b4-transvip-flujo-reserva",
      "c1-karri-calculadora",
      "c3-karri-shopper-wireframes",
      "c4-karri-workshop",
      "c5-karri-registro-shopper",
      "d1-claro-tienda-navegacion",
      "d2-claro-portal-carrito",
      "d4-claro-internet-satelital",
      "d3-claro-comparador",
      "f1-avem-landing",
      "f2-avex-landing",
      "f3-ava-alertas",
      "f4-valuesite-sitio-mobile",
      "h1-app-participacion-vecinal",
      "h2-landing-ecommerce",
      "h3-app-pedidos-restaurante",
    ]);
  });

  it("cada ítem: proyecto, cliente o agencia, rol y descripción en es y en; 1 o 2 capturas", () => {
    for (const p of CAREER_PROTOTYPES) {
      for (const field of [p.project, p.org, ...(p.role ? [p.role] : []), p.description]) {
        expect(field.es.trim(), p.id).not.toBe("");
        expect(field.en.trim(), p.id).not.toBe("");
      }
      expect(p.shots.length, p.id).toBeGreaterThanOrEqual(1);
      expect(p.shots.length, p.id).toBeLessThanOrEqual(2);
    }
  });

  it("el año solo sale cuando tiene fuente; sin fuente, sin año", () => {
    for (const p of CAREER_PROTOTYPES) {
      if (p.id in SOURCED_YEAR) expect(p.year?.es, p.id).toBe(SOURCED_YEAR[p.id]);
      else expect(p.year, p.id).toBeUndefined();
    }
  });

  it("atribución: Claro vía Havas, AVEM vía Valuesite, H1–H3 «vía agencia» sin cliente", () => {
    const by = Object.fromEntries(CAREER_PROTOTYPES.map((p) => [p.id, p]));
    for (const id of ["d1-claro-tienda-navegacion", "d2-claro-portal-carrito", "d3-claro-comparador"]) {
      expect(by[id].org.es).toMatch(/^Claro · vía Havas/);
      expect(by[id].org.en).toMatch(/^Claro · via Havas/);
    }
    expect(by["f1-avem-landing"].org.es).toMatch(/vía Valuesite/);
    expect(by["f1-avem-landing"].org.en).toMatch(/via Valuesite/);
    for (const id of ["h1-app-participacion-vecinal", "h2-landing-ecommerce", "h3-app-pedidos-restaurante"]) {
      expect(by[id].org.es).toMatch(/vía agencia/);
      expect(by[id].org.en).toMatch(/via agency/);
    }
  });

  it("sin enlaces ni embeds de Figma, sin URLs y sin cifras sin fuente (92 %, premio, «en producción»)", () => {
    expect(NAVIGABLE_PROTOTYPES).toEqual([]);
    const blob = JSON.stringify(CAREER_PROTOTYPES);
    expect(blob).not.toMatch(/figma\.com|https?:\/\//i);
    expect(blob).not.toMatch(/%/);
    expect(blob).not.toMatch(/92|premio|award|microsoft|en producci[oó]n|in production/i);
  });

  it("anonimato: TodoClick, Terramar, Edu21 y las marcas de los conceptos H no aparecen", () => {
    const h = CAREER_PROTOTYPES.filter((p) => p.id.startsWith("h"));
    const blob = JSON.stringify(h);
    expect(blob).not.toMatch(/pinpoint|d2table|todoclick|terramar|edu\s?-?21|boosmap|zubale|cornershop/i);
    expect(JSON.stringify(CAREER_PROTOTYPES)).not.toMatch(/todoclick|terramar|edu\s?-?21|boosmap|zubale|cornershop/i);
  });

  it("ningún nombre de la lista denegada (solo hashes) en textos ni alt", () => {
    const idx = loadDeniedNames();
    const hits = scanNames(JSON.stringify(CAREER_PROTOTYPES), "career-prototypes.ts", idx);
    expect(hits).toEqual([]);
  });
});

describe("prototipos de trayectoria · capturas y alt", () => {
  const shots = CAREER_PROTOTYPES.flatMap((p) => p.shots.map((s) => ({ id: p.id, ...s })));

  it("cada captura existe como webp, no pesa más de 90 KB y las dimensiones declaradas son las reales", () => {
    expect(shots.length).toBe(28);
    for (const s of shots) {
      const file = path.join(dir, s.file);
      expect(s.file, s.id).toMatch(/^[a-z0-9-]+\.webp$/);
      expect(fs.existsSync(file), s.file).toBe(true);
      expect(fs.statSync(file).size / 1024, s.file).toBeLessThanOrEqual(90);
      expect(webpSize(file), s.file).toEqual({ width: s.width, height: s.height });
    }
  });

  it("no hay archivos huérfanos en public/images/ro-prototipos", () => {
    expect(fs.readdirSync(dir).sort()).toEqual([...new Set(shots.map((s) => s.file))].sort());
  });

  it("alt en es y en: descriptivo, distinto entre idiomas y sin repetirse", () => {
    const seen = new Set<string>();
    for (const s of shots) {
      for (const lang of ["es", "en"] as const) {
        const alt = s.alt[lang].trim();
        expect(alt.length, `${s.file} ${lang}`).toBeGreaterThanOrEqual(40);
        expect(alt.length, `${s.file} ${lang}`).toBeLessThanOrEqual(220);
        expect(seen.has(`${lang}:${alt}`), `${s.file} ${lang} repetido`).toBe(false);
        seen.add(`${lang}:${alt}`);
      }
      expect(s.alt.es).not.toBe(s.alt.en);
    }
  });

  it("careerPrototypeSrc respeta BASE_URL", () => {
    expect(careerPrototypeSrc("x.webp", "/")).toBe("/images/ro-prototipos/x.webp");
    expect(careerPrototypeSrc("x.webp", "/qa/")).toBe("/qa/images/ro-prototipos/x.webp");
  });
});
