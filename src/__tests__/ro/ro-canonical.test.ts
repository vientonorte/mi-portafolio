import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalFromPath } from "../../vn-core/seo";
// @ts-expect-error — módulos .mjs sin tipos (scripts de build y QA)
import { RO_ORIGIN, assertRoCanonical, retargetRoHtml, roCanonicalProblems } from "../../../scripts/ro-canonical.mjs";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { checkDistRo, scanText } from "../../../scripts/check-dist-ro.mjs";

const root = path.resolve(__dirname, "../../..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const APEX = "https://vientonorte.io/sobre-mi/";

/** Misma forma que el HTML publicado por build:ro: shell + SEOHead renderizado en el cuerpo. */
const apexHtml = `<!DOCTYPE html><html lang="es"><head>
<title>Sobre mí · Viento Norte</title>
<link rel="canonical" href="${APEX}" />
<meta property="og:url" content="${APEX}" />
<meta property="og:image" content="https://vientonorte.io/images/branding/og-home-1200.png" />
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
{"@type":"ListItem","position":1,"name":"Inicio","item":"https://vientonorte.io/"},
{"@type":"ListItem","position":2,"name":"Sobre mí","item":"${APEX}"}]}</script>
<script type="application/ld+json">{"@type":"ProfilePage","url":"${APEX}","mainEntityOfPage":{"@id":"${APEX}"},"sameAs":"https:\\/\\/vientonorte.io\\/sobre-mi\\/"}</script>
</head><body><div id="sobre-mi-root">
<meta property="og:url" content="${APEX}"/><meta name="twitter:url" content="${APEX}"/>
<a href="/sobre-mi/#experiencia">Sobre mí</a> <a href="${APEX}?utm_source=cv">cv</a>
<a href="https://vientonorte.io/servicios/">Servicios</a>
</div></body></html>`;

describe("ro · canonical propio (build:ro)", () => {
  it("el HTML con URL del apex tiene problemas de canonical", () => {
    const problems = roCanonicalProblems(apexHtml);
    expect(problems.length).toBeGreaterThanOrEqual(4);
    expect(() => assertRoCanonical(apexHtml)).toThrow(/ro-canonical/);
  });

  it("retargetRoHtml deja canonical, og:url, twitter:url, JSON-LD y enlaces propios en ro", () => {
    const out: string = retargetRoHtml(apexHtml);
    expect(roCanonicalProblems(out)).toEqual([]);
    expect(out).not.toMatch(/vientonorte\.io(?:\\?\/)sobre-mi/);
    expect(out).toContain(`<link rel="canonical" href="${RO_ORIGIN}" />`);
    expect(out).toContain(`<meta name="twitter:url" content="${RO_ORIGIN}"/>`);
    expect(out).toContain(`href="${RO_ORIGIN}"`); // /sobre-mi/#experiencia
    expect(out).toContain(`href="${RO_ORIGIN}?utm_source=cv"`);
    const ld = [...out.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    expect(ld[0].itemListElement[1].item).toBe(RO_ORIGIN);
    expect(ld[0].itemListElement[0].item).toBe("https://vientonorte.io/"); // el padre sigue siendo la home de Viento Norte
    expect(ld[1].url).toBe(RO_ORIGIN);
    expect(ld[1].mainEntityOfPage["@id"]).toBe(RO_ORIGIN);
  });

  it("no toca nada que no sea la ficha: og:image y enlaces a otras rutas del apex quedan igual", () => {
    const out: string = retargetRoHtml(apexHtml);
    expect(out).toContain("https://vientonorte.io/images/branding/og-home-1200.png");
    expect(out).toContain('href="https://vientonorte.io/servicios/"');
  });

  it("es idempotente", () => {
    const once: string = retargetRoHtml(apexHtml);
    expect(retargetRoHtml(once)).toBe(once);
  });

  it("build-ro.mjs reescribe y verifica antes de escribir dist-ro/index.html", () => {
    const src = read("scripts/build-ro.mjs");
    expect(src).toContain("retargetRoHtml(applyRoDocument(injectOutlet(shell, app)))");
    expect(src.indexOf("assertRoCanonical(html")).toBeGreaterThan(src.indexOf("retargetRoHtml("));
    expect(src.indexOf("assertRoCanonical(html")).toBeLessThan(src.indexOf("fs.writeFileSync(path.join(outDir, 'index.html')"));
  });

  it("el SEOHead de ro toma el canonical de ro (define) y el apex conserva el suyo", () => {
    const cfg = read("vite.ro.config.ts");
    expect(cfg).toContain(`'import.meta.env.VITE_RO_CANONICAL': JSON.stringify('${RO_ORIGIN}')`);
    // Sin el define (apex, vitest) la ficha sigue canonicalizando a /sobre-mi/ del apex.
    expect(canonicalFromPath("/sobre-mi")).toBe(APEX);
    expect(read("vite.config.ts")).not.toContain("VITE_RO_CANONICAL");
  });

  it("CI corre build:ro y qa:ro", () => {
    expect(JSON.parse(read("package.json")).scripts["qa:ro"]).toBe("node scripts/check-dist-ro.mjs dist-ro");
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toContain("npm run build:ro");
    expect(ci).toContain("npm run qa:ro");
  });
});

describe("ro · checkDistRo (canonical + datos personales)", () => {
  // Datos de prueba armados por partes: ningún dato personal literal en el repo.
  const phone = ["+56", "9", "1234", "5678"].join(" ");
  const wa = ["https://wa", ".me/", "56912345678"].join("");
  const mail = ["alguien", "@", "correo-externo.test"].join("");

  function dist(files: Record<string, string>) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dist-ro-"));
    for (const [rel, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), content);
    }
    return dir;
  }
  const okIndex = retargetRoHtml(apexHtml);
  const okBundle = `export default {"/sobre-mi":"${RO_ORIGIN}"}`;

  it("pasa con canonical de ro, el bundle con el URL de ro, contacto@ y placeholders de formulario", () => {
    const d = dist({
      "index.html": `${okIndex}<a href="mailto:contacto@vientonorte.io">c</a><input placeholder="tu@email.com">`,
      "assets/sobreMi-x.js": okBundle,
    });
    expect(checkDistRo(d)).toEqual([]);
  });

  it("falla si el index conserva el canonical del apex", () => {
    const d = dist({ "index.html": apexHtml, "assets/sobreMi-x.js": okBundle });
    expect(checkDistRo(d).some((e: string) => e.startsWith("canonical:"))).toBe(true);
  });

  it("falla si el bundle del cliente no trae el URL de ro (Helmet volvería al apex)", () => {
    const d = dist({ "index.html": okIndex, "assets/sobreMi-x.js": `export default {"/sobre-mi":"${APEX}"}` });
    expect(checkDistRo(d).some((e: string) => e.includes("define VITE_RO_CANONICAL"))).toBe(true);
  });

  it("detecta teléfono, WhatsApp y correo ajeno sin imprimir el dato, y permite el nombre público Edu 21", () => {
    const d = dist({
      "index.html": okIndex,
      "assets/sobreMi-x.js": `${okBundle}\nconst a="${phone}",b="${wa}",c="${mail}",d="Cliente Edu 21";`,
    });
    const errors: string[] = checkDistRo(d);
    expect(errors.map((e) => e.split(" ")[0]).sort()).toEqual(["email", "telefono", "whatsapp"]);
    for (const e of errors) {
      expect(e).toMatch(/^[a-z0-9]+ assets\/sobreMi-x\.js:2:\d+ sha256:[0-9a-f]{10}$/);
      expect(e).not.toContain(mail);
      expect(e).not.toContain("1234");
    }
  });

  it("scanText ignora nombres de archivo con @ (p. ej. logo@2x.png) y los correos de la lista", () => {
    expect(scanText('src="logo@2x.png" contacto@vientonorte.io tu@ejemplo.cl', "x.html")).toEqual([]);
  });
});
