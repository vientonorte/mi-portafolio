/**
 * Guardas del copy de privacidad (PO 4-dic-2026):
 * - el aviso corto de los formularios es texto exacto;
 * - no debe volver la afirmación de que no usamos cookies publicitarias.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PRIVACY_NOTICE_AFTER,
  PRIVACY_NOTICE_BEFORE,
  PRIVACY_NOTICE_LINK,
} from "@/components/molecules/PrivacyNotice";
import { privacyPage } from "@/lib/i18n/locales/es/portfolio";

const NOTICE_EXACT =
  "Tu correo y tu mensaje solo se usan para responderte. No los compartimos ni los usamos para publicidad. Medimos visitas y conversiones de forma agregada con Google Analytics y Google Ads. Más detalles en nuestra Política de privacidad (Ley 21.719).";

const FORBIDDEN = /no usamos cookies publicitarias/i;
/** Variantes de la afirmación retirada (además de la frase pedida por el TL). */
const FORBIDDEN_VARIANTS = [
  /sin cookies publicitarias/i,
  /no hay cookies publicitarias/i,
  /no ad cookies/i,
  /no advertising cookies/i,
];

const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".html", ".md", ".json", ".css"]);
const SKIP_DIR = new Set(["node_modules", "dist", "coverage", "V2", ".git"]);

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      walk(p, acc);
      continue;
    }
    if (TEXT_EXT.has(extname(name).toLowerCase())) acc.push(p);
  }
  return acc;
}

describe("PrivacyNotice · copy exacto PO 4-dic", () => {
  it("el aviso concatenado (antes + enlace + después) es el texto exacto", () => {
    expect(`${PRIVACY_NOTICE_BEFORE}${PRIVACY_NOTICE_LINK}${PRIVACY_NOTICE_AFTER}`).toBe(NOTICE_EXACT);
  });

  it("mantiene el enlace a la política y la mención a la Ley 21.719", () => {
    expect(PRIVACY_NOTICE_LINK).toBe("Política de privacidad");
    expect(PRIVACY_NOTICE_AFTER).toBe(" (Ley 21.719).");
  });
});

describe("/privacidad/ · medición y oposición", () => {
  it("nombra GTM-PM5LBQRP, GA4 y Google Ads, transfiere a Google fuera de Chile, y apunta a los opt-out reales", () => {
    const tools = privacyPage.measurementTools.map((t) => t.name).join(" ");
    expect(tools).toContain("GTM-PM5LBQRP");
    expect(tools).toMatch(/Google Tag Manager/);
    expect(privacyPage.measurementLead).toContain("GTM-PM5LBQRP");
    expect(privacyPage.measurementLead).toMatch(/Google Analytics 4/);
    expect(privacyPage.measurementLead).toMatch(/Google Ads/);
    expect(privacyPage.measurementLead).toMatch(/medir visitas y conversiones de forma agregada/);
    expect(privacyPage.measurementTransfer).toMatch(/se transfieren a Google, un proveedor fuera de Chile/);
    expect(privacyPage.measurementEvent).toMatch(/no lleva datos de identificación/i);
    expect(privacyPage.optOutGoogleHref).toBe("https://tools.google.com/dlpage/gaoptout");
    expect(privacyPage.optOutAdsHref).toBe("https://myadcenter.google.com");
    expect(privacyPage.optOutEmailLead).toBeTruthy();
  });
});

describe("copy de privacidad · no vuelve la afirmación sobre cookies publicitarias", () => {
  it("ningún archivo de fuente publicado dice «no usamos cookies publicitarias» ni las variantes retiradas", () => {
    const root = process.cwd();
    const files = [
      ...walk(join(root, "src")),
      ...walk(join(root, "privacidad")),
      ...walk(join(root, "servicios")),
    ];
    const hits: string[] = [];
    for (const file of files) {
      // Este test nombra las frases a propósito; no cuenta como regresión.
      if (file.endsWith("privacy-copy-guard.test.ts")) continue;
      const txt = readFileSync(file, "utf8");
      if (FORBIDDEN.test(txt)) hits.push(`${file}: «no usamos cookies publicitarias»`);
      for (const re of FORBIDDEN_VARIANTS) {
        if (re.test(txt)) hits.push(`${file}: ${re}`);
      }
    }
    expect(hits, hits.join("\n")).toEqual([]);
  });
});
