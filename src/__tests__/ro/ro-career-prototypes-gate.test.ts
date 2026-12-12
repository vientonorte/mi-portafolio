import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { MIN_CAREER_SHOTS, MIN_DENIED_ENTRIES, checkCareerPrototypes } from "../../../scripts/check-dist-ro.mjs";

const root = path.resolve(__dirname, "../../..");

/** dist-ro sintético con la sección y `n` capturas; `tweak` cambia una etiqueta para provocar cada fallo. */
function dist(n: number, tweak?: (tag: string, i: number) => string, extra = "") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dist-ro-proto-"));
  fs.mkdirSync(path.join(dir, "images/ro-prototipos"), { recursive: true });
  const tags: string[] = [];
  for (let i = 0; i < n; i++) {
    fs.writeFileSync(path.join(dir, `images/ro-prototipos/c${i}.webp`), "RIFFxxxxWEBP");
    const tag = `<img src="/images/ro-prototipos/c${i}.webp" alt="Pantalla ${i}" width="300" height="400" loading="lazy"/>`;
    tags.push(tweak ? tweak(tag, i) : tag);
  }
  fs.writeFileSync(path.join(dir, "index.html"), `<main><section id="prototipos-carrera"><ul>${tags.join("")}${extra}</ul></section><section id="x"></section></main>`);
  return dir;
}

describe("qa:ro · sección #prototipos-carrera", () => {
  it("pasa con las capturas completas", () => {
    expect(checkCareerPrototypes(dist(MIN_CAREER_SHOTS))).toEqual([]);
  });

  it("falla si falta la sección o hay menos capturas que el mínimo", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "dist-ro-proto-"));
    fs.writeFileSync(path.join(d, "index.html"), "<main></main>");
    expect(checkCareerPrototypes(d)).toEqual(["prototipos-carrera: falta la sección #prototipos-carrera"]);
    expect(checkCareerPrototypes(dist(MIN_CAREER_SHOTS - 1))[0]).toMatch(/mínimo/);
  });

  it("falla con alt vacío o ausente, sin tamaño, fuera de la carpeta o con el archivo faltante (sin imprimir el alt)", () => {
    const run = (tweak: (t: string, i: number) => string) => checkCareerPrototypes(dist(MIN_CAREER_SHOTS, (t, i) => (i === 0 ? tweak(t, i) : t)));
    expect(run((t) => t.replace(/alt="[^"]*"/, 'alt=""'))).toEqual(["prototipos-carrera: captura 1 sin alt"]);
    expect(run((t) => t.replace(/ alt="[^"]*"/, ""))).toEqual(["prototipos-carrera: captura 1 sin alt"]);
    expect(run((t) => t.replace(/ width="300"/, ""))).toEqual(["prototipos-carrera: captura 1 sin width/height"]);
    expect(run((t) => t.replace("/images/ro-prototipos/c0.webp", "/images/otra/c0.webp"))[0]).toMatch(/fuera de images\/ro-prototipos/);
    expect(run((t) => t.replace("c0.webp", "no-existe.webp"))[0]).toMatch(/no existe en dist-ro/);
  });

  it("falla con Figma o cifras sin fuente en la sección", () => {
    expect(checkCareerPrototypes(dist(MIN_CAREER_SHOTS, undefined, '<a href="https://www.figma.com/design/x">f</a>'))[0]).toMatch(/Figma/);
    expect(checkCareerPrototypes(dist(MIN_CAREER_SHOTS, undefined, "<p>92 % de comprensión</p>"))[0]).toMatch(/sin fuente/);
    expect(checkCareerPrototypes(dist(MIN_CAREER_SHOTS, undefined, "<p>Premio Microsoft</p>"))[0]).toMatch(/sin fuente/);
  });
});

describe("qa:ro · lista de nombres denegados", () => {
  it("la lista real crece con los nombres del inventario (solo hashes) y el mínimo la acompaña", () => {
    const data = JSON.parse(fs.readFileSync(path.join(root, "scripts/ro-denied-names.json"), "utf8"));
    expect(MIN_DENIED_ENTRIES).toBe(16);
    expect(data.entries).toHaveLength(MIN_DENIED_ENTRIES);
  });
});
