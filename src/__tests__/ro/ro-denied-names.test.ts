import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { MIN_DENIED_ENTRIES, buildNameIndex, checkDistRo, checkNamesInDir, decodeEntities, deniedEntriesFor, foldText, loadDeniedNames, maskHtml, scanNames, selfTest } from "../../../scripts/check-dist-ro.mjs";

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

/** Posición esperada (línea:col, base 1) de `needle` dentro de `src`. */
const pos = (src: string, needle: string) => {
  const i = src.indexOf(needle);
  const before = src.slice(0, i).split("\n");
  return `${before.length}:${before[before.length - 1].length + 1}`;
};
const scanHtml = (src: string) => scan(src, true);

describe("scanNames · atributos y comentarios HTML (se escanean, con posición exacta)", () => {
  const N = "Zorbalda Quintanillo";
  it("valores de atributo: alt, title, aria-label, meta content, data-*, comillas simples y sin comillas", () => {
    const cases = [
      `<img src="a.png" alt="${N}">`,
      `<a href="#" title="${N}">x</a>`,
      `<button aria-label="${N}">x</button>`,
      `<meta name="author" content="${N}">`,
      `<div data-autor='${N}'></div>`,
      `<span data-x="1" class="k" data-owner="${N}" id="z"></span>`,
      `<meta property="og:description" content="Referencia de ${N}, CEO">`,
      `<input value=Zorbalda&#32;Quintanillo>`,
    ];
    for (const src of cases) {
      const hits = scanHtml(src);
      expect(hits, src).toHaveLength(1);
      expect(hits[0].where, src).toBe(`f.txt:${pos(src, src.includes("&#32;") ? "Zorbalda" : N)}`);
    }
  });

  it("posición exacta en varias líneas y con atributos que contienen «>»", () => {
    const src = `<p>uno</p>\n<img\n  alt="a > b"\n  title="${N}">`;
    const hits = scanHtml(src);
    expect(hits).toHaveLength(1);
    expect(hits[0].where).toBe("f.txt:4:10");
  });

  it("cuerpos de comentario (una línea y varias), y el nombre partido por etiquetas fuera de comentarios", () => {
    const one = `<p>x</p><!-- ${N} -->`;
    expect(scanHtml(one)).toHaveLength(1);
    expect(scanHtml(one)[0].where).toBe(`f.txt:${pos(one, N)}`);
    const multi = `<!--\n  nota de revisión:\n  Zorbalda\n  Quintanillo\n-->`;
    const h = scanHtml(multi);
    expect(h).toHaveLength(1);
    expect(h[0].where).toBe("f.txt:3:3");
    expect(scanHtml("<!-- x --><b>Zorbalda</b><!-- y --> <i>Quintanillo</i>")).toHaveLength(1);
    expect(scanHtml(`<!-- sin cerrar ${N}`)).toHaveLength(1);
    // Un comentario intercalado no parte el nombre (segunda vista sin comentarios) y no duplica hallazgos.
    const split = "Zorbalda<!-- corte -->Quintanillo";
    expect(scanHtml(split)).toHaveLength(1);
    expect(scanHtml(split)[0].where).toBe("f.txt:1:1");
    expect(scanHtml(`<!-- ${N} --> y ${N}`)).toHaveLength(2);
  });

  it("contenido de <script>/<style> es texto (JSON-LD, JS inline) y un «<» suelto no oculta lo que sigue", () => {
    expect(scanHtml(`<script type="application/ld+json">{"name":"${N}"}</script>`)).toHaveLength(1);
    expect(scanHtml(`<script>if (a<b && c>d) x="${N}"</script>`)).toHaveLength(1);
    expect(scanHtml(`<style>/* ${N} */</style>`)).toHaveLength(1);
    expect(scanHtml(`1 < 2 y luego ${N}`)).toHaveLength(1);
  });

  it("no hay falsos positivos por nombres de etiqueta o de atributo, ni con el nombre solo", () => {
    expect(scanHtml('<img alt="foto" class="Zorbalda" id="x" data-k="Quintanillo">')).toHaveLength(0);
    expect(scanHtml('<zorbalda quintanillo="1"></zorbalda>')).toHaveLength(0);
    expect(scanHtml('<img alt="Zorbalda">')).toHaveLength(0);
  });

  it("maskHtml conserva el largo (las posiciones no se mueven)", () => {
    const src = `<!-- a -->\n<img alt="${N}" data-k=v>\n<script>var a = "${N}"</script>`;
    expect(maskHtml(src)).toHaveLength(src.length);
  });
});

describe("scanNames · entidades HTML (con nombre, decimales y hexadecimales) antes del plegado", () => {
  const cases: [string, string][] = [
    ["nbsp con nombre", "Zorbalda&nbsp;Quintanillo"],
    ["espacio decimal", "Zorbalda&#32;Quintanillo"],
    ["espacio hexadecimal", "Zorbalda&#x20;Quintanillo"],
    ["espacio hexadecimal en mayúscula", "Zorbalda&#X20;Quintanillo"],
    ["nbsp decimal", "Zorbalda&#160;Quintanillo"],
    ["decimal sin punto y coma", "Zorbalda&#32Quintanillo"],
    ["letra decimal en medio de la palabra", "Zor&#98;alda Quintanillo"],
    ["letra hexadecimal en medio de la palabra", "Zor&#x62;alda Quintanillo"],
    ["letra con tilde con nombre", "Zorbald&aacute; Quintanillo"],
    ["letra con tilde con nombre en mayúscula", "Zorbald&Aacute; Quintanillo"],
    ["umlaut con nombre", "Z&ouml;rbalda Quintanillo"],
    ["soft hyphen con nombre", "Zor&shy;balda Quintanillo"],
    ["ancho cero con nombre", "Zorbalda&zwj; Quintanillo"],
    ["ancho cero decimal", "Zor&#8203;balda Quintanillo"],
    ["espacio fino con nombre", "Zorbalda&thinsp;Quintanillo"],
    ["todo codificado", "&#90;&#x6f;rbalda&nbsp;&#81;uintanillo"],
  ];
  for (const [label, src] of cases) {
    it(label, () => {
      const hits = scan(`pre ${src} post`);
      expect(hits, src).toHaveLength(1);
      expect(hits[0].where).toBe("f.txt:1:5"); // posición del texto original, no del decodificado
      expect(scanHtml(`<p title="${src}">x</p>`)).toHaveLength(1); // también dentro de un atributo
    });
  }

  it("la posición es exacta con entidades antes del nombre y en otra línea", () => {
    const src = "a &amp; b &eacute; &#x26;\nc &nbsp; Zorbalda&nbsp;Quintanillo";
    const hits = scan(src);
    expect(hits).toHaveLength(1);
    expect(hits[0].where).toBe(`f.txt:${pos(src, "Zorbalda")}`);
  });

  it("decodeEntities: entidades desconocidas o inválidas quedan tal cual, sin doble decodificación", () => {
    expect(decodeEntities("&zzzz; &#0; &#1114112; &amp;nbsp;").text).toBe("&zzzz; &#0; &#1114112; &nbsp;");
    expect(decodeEntities("sin entidades").text).toBe("sin entidades");
    expect(decodeEntities("a&lt;b&gt;").text).toBe("a<b>");
  });

  it("sin la decodificación el nombre se perdería: «nbsp» sería un token en medio", () => {
    expect(scan("Zorbalda nbsp Quintanillo")).toHaveLength(0);
  });
});

describe("falla cerrada: lista ausente, vacía o corta", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "denied-failclosed-"));
  const good = JSON.parse(fs.readFileSync(path.join(root, "scripts/ro-denied-names.json"), "utf8"));
  const write = (name: string, body: unknown) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, typeof body === "string" ? body : JSON.stringify(body));
    return f;
  };

  it("loadDeniedNames lanza con lista ausente, vacía, corta, malformada o con entradas inválidas", () => {
    expect(() => loadDeniedNames(path.join(tmp, "no-existe.json"))).toThrow(/ilegible o ausente/);
    expect(() => loadDeniedNames(write("vacia.json", { entries: [] }))).toThrow(/mínimo/);
    expect(() => loadDeniedNames(write("sin-entries.json", {}))).toThrow(/mínimo/);
    expect(() => loadDeniedNames(write("corta.json", { entries: good.entries.slice(0, MIN_DENIED_ENTRIES - 1) }))).toThrow(/mínimo/);
    expect(() => loadDeniedNames(write("rota.json", "{ no es json"))).toThrow(/ilegible o ausente/);
    expect(() => loadDeniedNames(write("mala.json", { entries: [...good.entries, { h: "xyz", n: 2, l: 5 }] }))).toThrow(/formato inválido/);
    expect(() => loadDeniedNames(write("ok.json", good))).not.toThrow();
    expect(good.entries.length).toBeGreaterThanOrEqual(MIN_DENIED_ENTRIES);
  });

  it("selfTest pasa con el escáner actual", () => {
    expect(() => selfTest()).not.toThrow();
  });

  it("el CLI sale con código distinto de 0 en ejecución real si la lista falta, está vacía o es corta; y con 0 si es la correcta", () => {
    const run = (jsonBody: string | null) => {
      const dir = fs.mkdtempSync(path.join(tmp, "cli-"));
      const scripts = path.join(dir, "scripts");
      fs.mkdirSync(scripts);
      for (const f of ["check-dist-ro.mjs", "ro-canonical.mjs"]) fs.copyFileSync(path.join(root, "scripts", f), path.join(scripts, f));
      if (jsonBody !== null) fs.writeFileSync(path.join(scripts, "ro-denied-names.json"), jsonBody);
      const dist = path.join(dir, "dist");
      fs.mkdirSync(dist);
      fs.writeFileSync(path.join(dist, "index.html"), "<p>nada que ver</p>");
      return spawnSync(process.execPath, [path.join(scripts, "check-dist-ro.mjs"), "--names-only", "dist"], { cwd: dir, encoding: "utf8" });
    };
    const missing = run(null);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/falla cerrada/);
    const empty = run(JSON.stringify({ entries: [] }));
    expect(empty.status).toBe(1);
    expect(empty.stderr).toMatch(/falla cerrada/);
    const short = run(JSON.stringify({ entries: good.entries.slice(0, 3) }));
    expect(short.status).toBe(1);
    expect(run(JSON.stringify(good)).status).toBe(0);
  });

  it("directorio sin archivos de texto: falla cerrada (no «ok» vacío)", () => {
    const dir = fs.mkdtempSync(path.join(tmp, "vacio-"));
    expect(checkNamesInDir(dir, index).join("\n")).toMatch(/falla cerrada/);
  });
});

describe("lista real (scripts/ro-denied-names.json)", () => {
  const file = path.join(root, "scripts/ro-denied-names.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));

  it("solo hashes sha256: ningún texto plano en el JSON", () => {
    expect(data.entries.length).toBeGreaterThanOrEqual(MIN_DENIED_ENTRIES);
    for (const e of data.entries) {
      expect(e.n, "decisión TL: solo entradas de 2 o más tokens (sin apellidos sueltos)").toBeGreaterThanOrEqual(2);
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
