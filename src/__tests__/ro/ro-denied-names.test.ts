import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { buildNameIndex, checkDistRo, checkNamesInDir, deniedEntriesFor, foldText, loadDeniedNames, scanNames } from "../../../scripts/check-dist-ro.mjs";

const root = path.resolve(__dirname, "../../..");

/** Nombres SINTÉTICOS: la prueba del mecanismo no usa ningún nombre real. */
const SYNTH = ["Zorbalda", "Quintanillo"];
const SYNTH3 = ["Eufrasio", "Pellegrini", "Valdoria"]; // Valdoria = apellido poco común (va solo); Pellegrini no
// Forma larga publicada (con inicial) además de la corta: se hashean las dos.
const SYNTH_LONG = ["Zorbalda", "Quintanillo", "R"];
const index = buildNameIndex([...deniedEntriesFor(SYNTH, [], [SYNTH_LONG]), ...deniedEntriesFor(SYNTH3, ["Valdoria"])]);
const scan = (text: string, html = false) => scanNames(text, "f.txt", index, { html });
const names = (hits: { hash: string }[]) => hits.map((h) => h.hash);

describe("foldText", () => {
  it("NFKC + minúsculas + sin tildes + sin caracteres de formato", () => {
    expect(foldText("ZÖRBALDÁ")).toBe("zorbalda");
    expect(foldText("Ｚｏｒｂａｌｄａ")).toBe("zorbalda"); // ancho completo (NFKC)
    expect(foldText("Zor\u200Bbal\u00ADda")).toBe("zorbalda"); // ancho cero y soft hyphen (\p{Cf})
    expect(foldText("zorba\u0301lda")).toBe("zorbalda"); // marca combinante (\p{M})
  });
});

describe("scanNames · mecanismo con un nombre sintético", () => {
  it("detecta el nombre completo, en cualquier caja, con tildes, ancho cero o ancho completo", () => {
    for (const variant of ["Zorbalda Quintanillo", "ZORBALDA QUINTANILLO", "Zörbaldá Quintanillo", "Zor\u200Bbalda Quint\u200Banillo", "Ｚｏｒｂａｌｄａ　Ｑｕｉｎｔａｎｉｌｌｏ"]) {
      expect(scan(`autor: ${variant}.`).length, variant).toBe(1);
    }
  });

  it("detecta el orden invertido y con inicial", () => {
    expect(scan("Quintanillo, Zorbalda").length).toBe(1);
    expect(scan("Zorbalda Quintanillo R.").length).toBe(1);
  });

  it("forma corta y forma larga publicadas: se hashea cada forma y se detectan ambas (n-gramas, no texto exacto)", () => {
    const short = deniedEntriesFor(SYNTH);
    const withLong = deniedEntriesFor(SYNTH, [], [SYNTH_LONG]);
    const longHash = withLong.find((e: { n: number }) => e.n === 3).h;
    expect(short.map((e: { h: string }) => e.h)).not.toContain(longHash); // hashes distintos: comparar solo la corta no basta
    const shortOnly = buildNameIndex(short);
    // Un índice con solo la forma corta igual atrapa la larga por n-grama (la corta está contenida)…
    expect(scanNames("Zorbalda Quintanillo R.", "f.txt", shortOnly)).toHaveLength(1);
    // …pero con las dos formas guardadas, la larga se informa con su propio hash (n-grama más largo) y la corta con el suyo.
    const [hLong] = scan("Zorbalda Quintanillo R.");
    const [hShort] = scan("Zorbalda Quintanillo");
    expect(hLong.hash).toBe(longHash.slice(0, 8));
    expect(hShort.hash).not.toBe(hLong.hash);
    expect(scan("Zorbalda Quintanillo R.")).toHaveLength(1); // una aparición, un hallazgo (sin solapar)
    expect(scan("<i>Zorbalda</i> Quintanillo r.", true)).toHaveLength(1); // caja y etiquetas
  });

  it("detecta un nombre partido por etiquetas HTML y escrito con \\uXXXX", () => {
    expect(scan("<b>Zorbalda</b> <i>Quintanillo</i>", true).length).toBe(1);
    expect(scan('const a="Zorbalda Quint\\u0061nillo";').length).toBe(1);
  });

  it("apellido poco común solo: detecta; nombre de pila o apellido común solo: no", () => {
    expect(scan("gracias, Valdoria").length).toBe(1);
    expect(scan("Eufrasio Valdoria").length).toBe(1); // sin el apellido del medio
    expect(scan("Zorbalda").length).toBe(0);
    expect(scan("Quintanillo").length).toBe(0);
    expect(scan("Eufrasio").length).toBe(0);
    expect(scan("Pellegrini").length).toBe(0);
  });

  it("informa solo archivo:línea:col y un prefijo de hash (nunca el texto), una vez por aparición", () => {
    const hits = scan("uno\ndos Zorbalda Quintanillo fin");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ cat: "nombre", where: "f.txt:2:5" });
    expect(hits[0].hash).toMatch(/^[0-9a-f]{8}$/);
    expect(JSON.stringify(hits).toLowerCase()).not.toContain("zorbalda");
  });

  it("checkNamesInDir y checkDistRo fallan con la salida sin texto plano", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dist-names-"));
    fs.mkdirSync(path.join(dir, "assets"));
    fs.writeFileSync(path.join(dir, "assets", "a.js"), 'export default "Cliente Zorbalda Quintanillo";\n');
    fs.writeFileSync(path.join(dir, "index.html"), "<p>ok</p>");
    const errors: string[] = checkNamesInDir(dir, index);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^nombre assets\/a\.js:1:\d+ sha256:[0-9a-f]{8}$/);
    expect(errors[0].toLowerCase()).not.toContain("zorbalda");
    expect(checkDistRo(dir, { names: index }).some((e: string) => e.startsWith("nombre "))).toBe(true);
  });
});

describe("lista real (scripts/ro-denied-names.json)", () => {
  const file = path.join(root, "scripts/ro-denied-names.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));

  it("solo hashes sha256: ningún texto plano en el JSON", () => {
    expect(data.entries.length).toBeGreaterThanOrEqual(3);
    for (const e of data.entries) {
      expect(Object.keys(e).sort()).toEqual(["h", "l", "n"]);
      expect(e.h).toMatch(/^[0-9a-f]{64}$/);
      expect(Number.isInteger(e.n) && Number.isInteger(e.l)).toBe(true);
    }
  });

  it("src/, public/ y docs/ no traen ninguno de los nombres (quedan solo en el historial de git)", () => {
    const idx = loadDeniedNames();
    const textFile = /\.(?:ts|tsx|js|mjs|json|html|css|md|txt|svg|xml|yml|yaml)$/i;
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        const rel = path.relative(root, p);
        if (e.isDirectory()) {
          if (e.name === "node_modules" || rel === path.join("public", "ar", "vendor")) continue;
          walk(p);
        } else if (textFile.test(e.name) && fs.statSync(p).size < 4_000_000) {
          for (const h of scanNames(fs.readFileSync(p, "utf8"), rel, idx, { html: /\.html$/i.test(e.name) })) hits.push(`${h.where} ${h.hash}`);
        }
      }
    };
    for (const dir of ["src", "public", "docs"]) if (fs.existsSync(path.join(root, dir))) walk(path.join(root, dir));
    expect(hits).toEqual([]);
  });
});
