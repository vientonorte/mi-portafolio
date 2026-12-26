/**
 * Sprint 5 · ci/qa-automation — guardas de las 5 restricciones de TL sobre los workflows de QA.
 * Solo lectura de texto (sin dependencias YAML nuevas).
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error módulo ESM sin tipos (script de Node)
import { render } from "../../../scripts/qa/qa-report.mjs";

const wfDir = resolve(process.cwd(), ".github/workflows");
const wf = (name: string) => readFileSync(resolve(wfDir, name), "utf8");
/** Contenido sin líneas de comentario (los comentarios pueden nombrar lo prohibido). */
const code = (text: string) => text.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");

describe("1 · GTM / GA4 / Ads vacíos en /qa/ y solo un job de CI con id de prueba", () => {
  it("deploy-qa.yml compila /qa/ con todos los IDs de medición vacíos y lo verifica en el bundle", () => {
    const s = wf("deploy-qa.yml");
    for (const v of ["VITE_GTM_ID", "VITE_GA_MEASUREMENT_ID", "VITE_GOOGLE_ADS_CONVERSION_ID", "VITE_UMAMI_WEBSITE_ID"]) {
      expect(s).toMatch(new RegExp(`${v}: ""`));
    }
    expect(s).not.toMatch(/secrets\.VITE_(GTM_ID|GA_MEASUREMENT_ID)/);
    expect(s).toMatch(/Guard — \/qa\/ sin IDs de GTM/);
  });

  it("CI no usa los IDs reales y solo el job «consent» compila con GTM-TESTTEST", () => {
    const s = wf("ci.yml");
    expect(s).not.toMatch(/secrets\.VITE_(GTM_ID|GA_MEASUREMENT_ID)/);
    expect(s.match(/VITE_GTM_ID: "GTM-TESTTEST"/g)?.length).toBe(1);
    const consent = s.slice(s.indexOf("  consent:"), s.indexOf("  a11y:"));
    expect(consent).toMatch(/VITE_GTM_ID: "GTM-TESTTEST"/);
    expect(consent).toMatch(/qa-consent-network\.mjs/);
  });

  it("prod (deploy.yml) sigue compilando con los IDs reales", () => {
    expect(wf("deploy.yml")).toMatch(/VITE_GTM_ID: \$\{\{ secrets\.VITE_GTM_ID \}\}/);
  });
});

describe("2 · auto-sync de /qa/", () => {
  const s = wf("deploy-qa.yml");
  it("dispara por workflow_run de «Deploy to GitHub Pages» en main, dispatch y push solo a preview/qa", () => {
    expect(s).toMatch(/workflow_run:\s*\n\s*workflows: \["Deploy to GitHub Pages"\]\s*\n\s*types: \[completed\]\s*\n\s*branches: \[main\]/);
    expect(s).toMatch(/workflow_dispatch:/);
    expect(s).toMatch(/push:\s*\n\s*branches:\s*\n\s*- preview\/qa\s*\n/);
    expect(code(s)).not.toMatch(/preview\/\*\*/);
  });
  it("genera QA-SOURCE.txt solo con sha, ref y timestamp, fuera del sitemap", () => {
    expect(s).toMatch(/printf 'sha=%s\\nref=refs\/heads\/%s\\ntimestamp=%s\\n'/);
    expect(s).toMatch(/grep -q 'QA-SOURCE' dist\/sitemap\.xml/);
  });
});

describe("3 · artifacts de QA con retención corta y sin storage público", () => {
  it("Lighthouse: 5 rutas clave, filesystem y artifact de 7 días", () => {
    const rc = JSON.parse(readFileSync(resolve(process.cwd(), ".lighthouserc.json"), "utf8"));
    expect(rc.ci.collect.url.map((u: string) => new URL(u).pathname)).toEqual(["/", "/servicios/", "/campo/", "/privacidad/", "/sobre-mi/"]);
    expect(rc.ci.upload.target).toBe("filesystem");
    expect(wf("lighthouse.yml")).toMatch(/retention-days: 7/);
  });
  it("capturas visuales como artifact de 7 días", () => {
    expect(wf("qa-report.yml")).toMatch(/name: qa-visual\s*\n\s*path: qa-visual\/\s*\n\s*retention-days: 7/);
  });
});

describe("4 · reporte en PR seguro", () => {
  it("ningún workflow usa pull_request_target", () => {
    for (const f of readdirSync(wfDir).filter((n) => n.endsWith(".yml"))) {
      expect(code(wf(f)), f).not.toMatch(/pull_request_target/);
    }
  });
  it("qa-report.yml: pull_request, permisos mínimos y sin texto del PR en shell", () => {
    const s = wf("qa-report.yml");
    expect(s).toMatch(/^on:\s*\n\s*pull_request:/m);
    expect(s).toMatch(/permissions:\s*\n\s*contents: read\s*\n\s*pull-requests: write/);
    expect(code(s)).not.toMatch(/github\.event\.pull_request\.(title|body|head\.ref|head\.label)|github\.head_ref|\.user\.login/);
  });
  it("el comentario empieza con el marcador fijo y no incluye texto del PR", () => {
    const body = render({ links: { ok: true, checked: 3, pages: 1, broken: [] } }, { sha: "a".repeat(40) });
    expect(body.startsWith("<!-- vn-qa-report -->")).toBe(true);
    expect(body).toMatch(/Enlaces internos/);
  });
});

describe("5 · smoke post-deploy de solo lectura", () => {
  const s = wf("smoke-live.yml");
  it("permisos mínimos contents: read + issues: write", () => {
    expect(s).toMatch(/^permissions:\s*\n\s*contents: read\s*\n\s*issues: write/m);
  });
  it("nunca toca /api/leads ni envía formularios", () => {
    const script = readFileSync(resolve(process.cwd(), "scripts/qa-smoke-live.mjs"), "utf8");
    expect(code(s)).not.toMatch(/api\/leads|curl[^\n]*-X\s*POST|--data/);
    expect(script).toMatch(/LEADS_RE\.test\(url\) \|\| !\['GET', 'HEAD', 'OPTIONS'\]\.includes/);
  });
  it("issue de falla deduplicado por título fijo", () => {
    expect(s).toMatch(/TITLE="\[smoke-live\] Falla en smoke post-deploy"/);
    expect(s).toMatch(/gh issue comment "\$NUM"/);
  });
});
