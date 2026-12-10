/**
 * Guardas del copy de privacidad (PO 4-dic-2026):
 * - el aviso corto de los formularios es texto exacto;
 * - no debe volver la afirmación de que no usamos cookies publicitarias.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
  "Tu correo y tu mensaje solo se usan para responderte. No los compartimos ni los usamos para publicidad. Medimos visitas y conversiones de forma agregada con Google Analytics y Google Ads. Más detalles en nuestra Política de privacidad · Ley 19.628 (y Ley 21.719 desde octubre de 2027).";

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
    expect(PRIVACY_NOTICE_AFTER).toBe(` · ${LEGAL_ES}.`);
    expect(PRIVACY_NOTICE_AFTER_EN).toContain(LEGAL_EN);
  });
});

/**
 * Texto legal aprobado por PO (9-dic):
 *   ES «Ley 19.628 (y Ley 21.719 desde octubre de 2027)»
 *   EN "Law 19.628 (and Law 21.719 from October 2027)"
 * Se exige exacto en PrivacyNotice, lead y base legal de /privacidad/ (ES y EN), checkbox de
 * contacto y meta de privacidad/index.html. Sin día, sin «vigente» junto a 21.719, sin la
 * frase larga («Tratamos tus datos según…») ni la variante con punto y coma «(Ley 19.628; …)».
 */
const LEGAL_ES = "Ley 19.628 (y Ley 21.719 desde octubre de 2027)";
const LEGAL_EN = "Law 19.628 (and Law 21.719 from October 2027)";

describe("texto legal PO 9-dic · Ley 19.628 (y Ley 21.719 desde octubre de 2027)", () => {
  it("PrivacyNotice (ES y EN) termina con el texto legal exacto", () => {
    expect(PRIVACY_NOTICE_AFTER).toBe(` · ${LEGAL_ES}.`);
    expect(PRIVACY_NOTICE_AFTER_EN).toBe(` · ${LEGAL_EN}. The policy is in Spanish.`);
  });

  it("/privacidad/ (ES y EN): el lead y la base legal usan el texto exacto", () => {
    expect(privacyPage.lead).toContain(LEGAL_ES);
    expect(privacyPageEn.lead).toContain(LEGAL_EN);
    expect(privacyPage.inventoryRows[0].basis).toBe(`Consentimiento · ${LEGAL_ES}`);
    expect(privacyPageEn.inventoryRows[0].basis).toBe(`Consent · ${LEGAL_EN}`);
  });

  it("checkbox del formulario y meta de privacidad/index.html usan el texto exacto", () => {
    expect(contactEs.form.consent).toBe(`Acepto que mis datos se usen solo para responder esta consulta: ${LEGAL_ES}.`);
    const html = readFileSync(join(process.cwd(), "privacidad/index.html"), "utf8");
    expect(html.split(`Google Ads · ${LEGAL_ES}.`).length - 1).toBe(3);
  });

  it("ningún archivo presenta la 21.719 como vigente ni usa versiones anteriores del texto", () => {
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
    const OLD_PO = /Tratamos tus datos según la Ley 19\.628 sobre|We handle your data under Chilean Law 19\.628 on|\(Ley 19\.628; Ley 21\.719|\(Law 19\.628; Law 21\.719/;
    const SELF = join(process.cwd(), "src/__tests__/lib/privacy-copy-guard.test.ts");
    for (const f of files) {
      if (f === SELF) continue;
      const text = readFileSync(f, "utf8");
      if (VIGENTE.test(text)) offenders.push(`${f}: 21.719 como vigente`);
      if (OLD_PO.test(text)) offenders.push(`${f}: versión anterior del texto`);
    }
    expect(offenders).toEqual([]);
  });

  it("en los textos legales de privacidad la 21.719 no aparece sola como ley aplicable y no hay día", () => {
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
      expect(s, s).not.toMatch(/\d{1,2} de octubre de 2027|October \d{1,2}, 2027|15-?oct/i);
    }
  });
});

describe("/privacidad/ · medición y oposición", () => {
  it("nombra GTM-PM5LBQRP, GA4 y Google Ads, nombra la transferencia a Estados Unidos, y apunta a los opt-out reales", () => {
    const tools = privacyPage.measurementTools.map((t) => t.name).join(" ");
    expect(tools).toContain("GTM-PM5LBQRP");
    expect(tools).toMatch(/Google Tag Manager/);
    expect(privacyPage.measurementLead).toContain("GTM-PM5LBQRP");
    expect(privacyPage.measurementLead).toMatch(/Google Analytics 4/);
    expect(privacyPage.measurementLead).toMatch(/Google Ads/);
    expect(privacyPage.measurementLead).toMatch(/medir visitas y conversiones de forma agregada/);
    expect(privacyPage.measurementTransfer).toBe(TRANSFER_ES);
    expect(privacyPage.measurementLead).toContain(TRANSFER_ES);
    expect(privacyPageEn.measurementTransfer).toBe(TRANSFER_EN);
    expect(privacyPageEn.measurementLead).toContain(TRANSFER_EN);
    expect(privacyPage.measurementEvent).toMatch(/no lleva datos de identificación/i);
    expect(privacyPage.optOutGoogleHref).toBe("https://tools.google.com/dlpage/gaoptout");
    expect(privacyPage.optOutAdsHref).toBe("https://myadcenter.google.com");
    expect(privacyPage.optOutEmailLead).toBeTruthy();
  });
});

/** PO 10-dic · A1 y A2 (textos exactos). */
const TRANSFER_ES = "Esos datos se transfieren a Estados Unidos, a través de Google como proveedor de medición.";
const TRANSFER_EN = "That data is transferred to the United States, through Google as our measurement provider.";
const ARTICLE_CITE = /\bart(s|ículos?)?\.?\s*\d/i;

describe("PO 10-dic · A1 base legal de la medición y A2 país de la transferencia", () => {
  it("la fila de medición dice «Consentimiento» / \"Consent\"", () => {
    expect(privacyPage.inventoryRows[1].basis).toBe("Consentimiento");
    expect(privacyPageEn.inventoryRows[1].basis).toBe("Consent");
  });

  it("la transferencia nombra Estados Unidos, a través de Google como proveedor de medición (ES y EN)", () => {
    expect(privacyPage.measurementTransfer).toBe(TRANSFER_ES);
    expect(privacyPageEn.measurementTransfer).toBe(TRANSFER_EN);
  });

  it("ninguna página ni componente de privacidad cita artículos (art. 27, artículos 4…)", () => {
    const root = process.cwd();
    const files = [
      ...walk(join(root, "src/privacidad")),
      ...walk(join(root, "privacidad")),
      join(root, "src/components/molecules/PrivacyNotice.tsx"),
      join(root, "src/lib/i18n/locales/es/portfolio.ts"),
      join(root, "src/lib/i18n/locales/en/portfolio.ts"),
    ];
    const hits = files.filter((f) => existsSync(f) && ARTICLE_CITE.test(readFileSync(f, "utf8")));
    expect(hits, hits.join("\n")).toEqual([]);
  });
});

/** PO 10-dic · N4 (textos exactos). */
const RETENTION_ES =
  "Conservamos los datos de medición solo el tiempo necesario para analizar el uso del sitio. Google Analytics los elimina automáticamente al cumplirse el plazo de retención configurado.";
const RETENTION_EN =
  "We keep measurement data only as long as needed to analyze how the site is used. Google Analytics deletes it automatically when the configured retention period ends.";
const DEADLINE_ES = "Respondemos tu solicitud dentro de los plazos que establece la ley.";
const DEADLINE_EN = "We'll respond to your request within the time limits set by law.";
const PERIOD = /\d+\s*(meses|months|días hábiles|business days)/i;
const LIMITACION = /limitaci[oó]n|temporal/i;

describe("PO 10-dic · N4 retención de medición, plazo de respuesta y nombre del derecho", () => {
  it("la retención de la fila de medición es el texto de PO (ES y EN)", () => {
    expect(privacyPage.inventoryRows[1].keep).toBe(RETENTION_ES);
    expect(privacyPageEn.inventoryRows[1].keep).toBe(RETENTION_EN);
  });

  it("el plazo de respuesta a derechos es el texto de PO (ES y EN)", () => {
    expect(privacyPage.rightsLead).toContain(DEADLINE_ES);
    expect(privacyPageEn.rightsLead).toContain(DEADLINE_EN);
  });

  it("el derecho se llama «Bloqueo» / \"Blocking (restriction of processing)\" (ES y EN)", () => {
    expect(privacyPage.rights.map((r) => r.label)).toContain("Bloqueo");
    expect(privacyPageEn.rights.map((r) => r.label)).toContain("Blocking (restriction of processing)");
  });

  it("el copy de /privacidad/ no fija plazos en cifras (N meses, N días hábiles) ni dice «limitación» o «temporal»", () => {
    // PO 10-dic (final): la fila de contacto ya no dice «12 meses» y entra en el chequeo.
    // «Respuesta en 2 días hábiles» (PrivacyNotice.tsx) queda fuera del guard: es un compromiso
    // comercial decidido por PO (4-dic) para formularios y embudo, no el plazo legal de derechos.
    const es = JSON.stringify(privacyPage);
    const en = JSON.stringify(privacyPageEn);
    for (const [lang, text] of [["ES", es], ["EN", en]] as const) {
      expect(text.match(PERIOD)?.[0] ?? null, `${lang}: plazo en cifras`).toBeNull();
      expect(text.match(LIMITACION)?.[0] ?? null, `${lang}: limitación/temporal`).toBeNull();
    }
  });
});

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text.replace(/%20/gi, " ");
  }
}

/** PO 10-dic (final) · sin «ARSOPL» y retención de la fila de contacto sin cifra. */
const CONTACT_KEEP_ES = "El tiempo necesario para responder tu consulta, salvo obligación legal.";
const CONTACT_KEEP_EN = "As long as needed to answer your inquiry, unless legally required.";

describe("PO 10-dic (final) · título de derechos sin ARSOPL y fila de contacto", () => {
  it("el título es «Tus derechos» / \"Your rights\" (ES y EN)", () => {
    expect(privacyPage.rightsTitle).toBe("Tus derechos");
    expect(privacyPageEn.rightsTitle).toBe("Your rights");
  });

  it("el copy de /privacidad/ no dice «ARSOPL»", () => {
    expect(JSON.stringify(privacyPage)).not.toMatch(/ARSOPL/i);
    expect(JSON.stringify(privacyPageEn)).not.toMatch(/ARSOPL/i);
  });

  it("D4 · los asuntos de mailto de /privacidad/ y las páginas de privacidad no dicen «ARSOPL»", () => {
    const root = process.cwd();
    const files = [
      join(root, "src/privacidad/PrivacidadPage.tsx"),
      join(root, "src/pages/Privacy.tsx"),
      ...walk(join(root, "src/privacidad")),
      ...walk(join(root, "privacidad")),
    ];
    // también detecta la forma codificada del asunto (Derechos%20ARSOPL)
    const hits = files.filter((f) => existsSync(f) && /ARSOPL/i.test(decodeURIComponentSafe(readFileSync(f, "utf8"))));
    expect(hits, hits.join("\n")).toEqual([]);
  });

  it("la retención de la fila de contacto es el texto de PO (ES y EN)", () => {
    expect(privacyPage.inventoryRows[0].keep).toBe(CONTACT_KEEP_ES);
    expect(privacyPageEn.inventoryRows[0].keep).toBe(CONTACT_KEEP_EN);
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
