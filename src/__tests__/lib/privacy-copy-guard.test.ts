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
  PRIVACY_NOTICE_AFTER_EN,
  PRIVACY_NOTICE_BEFORE,
  PRIVACY_NOTICE_LINK,
} from "@/components/molecules/PrivacyNotice";
import { privacyPage } from "@/lib/i18n/locales/es/portfolio";
import { privacyPage as privacyPageEn } from "@/lib/i18n/locales/en/portfolio";
import { contact as contactEs } from "@/lib/i18n/locales/es/contact";

const NOTICE_EXACT =
  "Tu correo y tu mensaje solo se usan para responderte. No los compartimos ni los usamos para publicidad. Medimos visitas y conversiones de forma agregada con Google Analytics y Google Ads. Más detalles en nuestra Política de privacidad (Ley 19.628; Ley 21.719 desde octubre de 2027).";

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

  it("mantiene el enlace a la política y la variante corta del texto legal (PO 9-dic)", () => {
    expect(PRIVACY_NOTICE_LINK).toBe("Política de privacidad");
    expect(PRIVACY_NOTICE_AFTER).toBe(` ${LEGAL_SHORT_ES}.`);
    expect(PRIVACY_NOTICE_AFTER_EN).toContain(LEGAL_SHORT_EN);
  });
});

/**
 * Texto legal final de PO (9-dic): rige la Ley 19.628; la 21.719 aplica desde octubre de 2027.
 * Frase completa donde cabe; paréntesis solo donde no cabe otra cosa. Sin día, sin «vigente» junto a
 * 21.719, sin la versión anterior «Ley 19.628 (y Ley 21.719 desde…».
 */
const LEGAL_FULL_ES =
  "Tratamos tus datos según la Ley 19.628 sobre protección de la vida privada. Desde octubre de 2027 aplicará también la Ley 21.719.";
const LEGAL_FULL_EN =
  "We handle your data under Chilean Law 19.628 on the protection of private life. From October 2027, Law 21.719 will also apply.";
const LEGAL_SHORT_ES = "(Ley 19.628; Ley 21.719 desde octubre de 2027)";
const LEGAL_SHORT_EN = "(Law 19.628; Law 21.719 from October 2027)";

describe("texto legal PO 9-dic · Ley 19.628 vigente, Ley 21.719 desde octubre de 2027", () => {
  it("/privacidad/ (ES y EN) usa la frase completa exacta", () => {
    expect(privacyPage.lead).toContain(LEGAL_FULL_ES);
    expect(privacyPageEn.lead).toContain(LEGAL_FULL_EN);
  });

  it("la fila de base legal, el checkbox del formulario y el aviso usan el paréntesis exacto", () => {
    expect(privacyPage.inventoryRows[0].basis).toBe(`Consentimiento ${LEGAL_SHORT_ES}`);
    expect(privacyPageEn.inventoryRows[0].basis).toBe(`Consent ${LEGAL_SHORT_EN}`);
    expect(contactEs.form.consent).toBe(
      `Acepto que mis datos se usen solo para responder esta consulta ${LEGAL_SHORT_ES}.`
    );
    const html = readFileSync(join(process.cwd(), "privacidad/index.html"), "utf8");
    expect(html).toContain(`Google Ads ${LEGAL_SHORT_ES}.`);
  });

  it("ningún archivo presenta la 21.719 como vigente ni usa la versión anterior del texto", () => {
    const offenders: string[] = [];
    const roots = ["src", "privacidad", "servicios", "contacto", "index.html", "public"].map((r) => join(process.cwd(), r));
    const files: string[] = [];
    for (const r of roots) {
      try {
        if (statSync(r).isDirectory()) walk(r, files);
        else files.push(r);
      } catch {
        /* ruta opcional */
      }
    }
    const VIGENTE = /(vigente|en vigor|in force|currently in effect)[^.\n]{0,60}21\.?719|21\.?719[^.\n]{0,60}(vigente|en vigor|in force|currently in effect)/i;
    const OLD_PO = /Ley 19\.628 \(y Ley 21\.719 desde|Law 19\.628 \(and Law 21\.719 from/;
    const SELF = join(process.cwd(), "src/__tests__/lib/privacy-copy-guard.test.ts");
    for (const f of files) {
      if (f === SELF) continue;
      const text = readFileSync(f, "utf8");
      if (VIGENTE.test(text)) offenders.push(`${f}: 21.719 como vigente`);
      if (OLD_PO.test(text)) offenders.push(`${f}: versión anterior del texto`);
    }
    expect(offenders).toEqual([]);
  });

  it("en los textos legales de privacidad la 21.719 ya no aparece sola como ley aplicable", () => {
    const surfaces = [
      `${PRIVACY_NOTICE_BEFORE}${PRIVACY_NOTICE_LINK}${PRIVACY_NOTICE_AFTER}`,
      PRIVACY_NOTICE_AFTER_EN,
      privacyPage.lead,
      privacyPageEn.lead,
      privacyPage.inventoryRows[0].basis,
      privacyPageEn.inventoryRows[0].basis,
      contactEs.form.consent,
    ];
    for (const s of surfaces) {
      expect(s, s).toMatch(/19\.628/);
      expect(s, s).not.toMatch(/\(Ley 21\.719\)|\(Law 21\.719\)|Chile Law 21\.719/);
      // sin día (solo mes y año)
      expect(s, s).not.toMatch(/\d{1,2} de octubre de 2027|October \d{1,2}, 2027|15-?oct/i);
    }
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
