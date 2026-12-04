/**
 * El <head> de /, /servicios/ y /en/servicios/ no puede anunciar «gratis» ni «free»
 * (palabra completa, sin distinguir mayúsculas). El cuerpo sí puede. No cubre
 * /auditoria/ ni las landings de diagnóstico/seguridad.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../lib/i18n/locales/en";
import es from "../../lib/i18n/locales/es";
import { localizeServiciosShell } from "@/servicios/servicios-head";

const BANNED = /\b(?:gratis|free)\b/i;
const PHRASE = "revisión de accesibilidad de un flujo";
const root = process.cwd();

function headOf(html: string, label: string): string {
  const close = html.indexOf("</head>");
  expect(close, `${label} sin </head>`).toBeGreaterThan(0);
  return html.slice(0, close);
}

describe("heads of /, /servicios/ and /en/servicios/ without «gratis»/«free»", () => {
  it("source index.html <head> says «revisión de accesibilidad de un flujo» and has no banned words", () => {
    const html = readFileSync(resolve(root, "index.html"), "utf8");
    const head = headOf(html, "index.html");
    expect(head.toLowerCase()).toContain(PHRASE);
    expect(head).not.toMatch(BANNED);
  });

  it("Helmet home descriptions (ES/EN) have no banned words", () => {
    expect(es.seo.pages.home.description.toLowerCase()).toContain(PHRASE);
    expect(es.seo.pages.home.description).not.toMatch(BANNED);
    expect(en.seo.pages.home.description).not.toMatch(BANNED);
  });

  it("servicios ES and EN shells have no banned words in <head>", () => {
    const shell = readFileSync(resolve(root, "servicios/index.html"), "utf8");
    for (const locale of ["es", "en"] as const) {
      const head = headOf(localizeServiciosShell(shell, locale), `/servicios/ ${locale}`);
      expect(head).not.toMatch(BANNED);
    }
  });

  const distPaths: Record<string, string> = {
    "/": "dist/index.html",
    "/servicios/": "dist/servicios/index.html",
    "/en/servicios/": "dist/en/servicios/index.html",
  };
  const distReady = Object.values(distPaths).every((f) => existsSync(resolve(root, f)));

  it.skipIf(!distReady)("dist heads of /, /servicios/ and /en/servicios/ have no banned words", () => {
    for (const [route, file] of Object.entries(distPaths)) {
      const head = headOf(readFileSync(resolve(root, file), "utf8"), route);
      expect(head, route).not.toMatch(BANNED);
    }
  });
});
