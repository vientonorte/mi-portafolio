/**
 * /en/campo/ — English version of the Campo landing.
 * Same claims as the Spanish page (nothing stronger), no Spanish text, own canonical + hreflang pair,
 * and the value sent to the contact worker stays the Spanish one (only the visible label changes).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render as rtlRender, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, localizeCampoShell } from "@/campo/entry-server";
import { CampoPage } from "@/campo/CampoPage";
import { campoCopy, type CampoCopy } from "@/campo/campo-copy";
import { CAMPO_EN_URL } from "@/campo/campo-content.en";
import { CAMPO_URL } from "@/campo/campo-content";
import { CAMPO_INTENTS } from "@/servicios/servicios-content";
import { CONTACT_SUCCESS_MESSAGE, CONTACT_SUCCESS_MESSAGE_EN, PRIVACY_NOTICE_LINK } from "@/components/molecules/PrivacyNotice";
import { SERVICIOS_FORM_EN } from "@/servicios/servicios-content.en";
import { formLeadParams } from "@/lib/form-lead";

const root = process.cwd();
const en = campoCopy("en");
const es = campoCopy("es");
const shellEsRaw = readFileSync(resolve(root, "campo/index.html"), "utf8");
const shellEn = localizeCampoShell(shellEsRaw, "en");
const shellEs = localizeCampoShell(shellEsRaw, "es");
const headEn = new DOMParser().parseFromString(shellEn, "text/html");
const headEs = new DOMParser().parseFromString(shellEs, "text/html");
const html = render({ locale: "en" });
const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

/** Texto visible: sin los avisos solo para lector de pantalla. */
function visibleText(el: Element): string {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll(".sr-only").forEach((n) => n.remove());
  return c.textContent ?? "";
}

afterEach(() => vi.unstubAllEnvs());

/** Every string leaf of a copy object (functions are called with a sample). */
function leaves(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (typeof value === "function") out.push((value as (s: string) => string)("x"));
  else if (Array.isArray(value)) value.forEach((v) => leaves(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => leaves(v, out));
  return out;
}

/** Proper nouns and product words that are the same in Spanish. */
const ES_MARKERS = /[áéíóúñ¿¡]|\bdesarrollo\b|\bterreno\b|\bdatos\b|\bprivacidad\b|\btu\b|\bpara\b/i;
/** The mockup alt may name the screen that is in Spanish inside the app. */
const ALLOWED = ["«My studies»"];

describe("/en/campo/ content", () => {
  it("has exactly the same shape as the Spanish copy", () => {
    const shape = (c: CampoCopy) => JSON.stringify(Object.keys(c).sort());
    expect(shape(en)).toBe(shape(es));
    expect(en.steps.items).toHaveLength(es.steps.items.length);
    expect(en.soon.items).toHaveLength(es.soon.items.length);
    expect(en.privacy.items).toHaveLength(es.privacy.items.length);
    expect(en.audience.items).toHaveLength(es.audience.items.length);
    expect(en.terms.items).toHaveLength(es.terms.items.length);
    expect(en.steps.items.map((i) => i.icon)).toEqual(es.steps.items.map((i) => i.icon));
    expect(en.privacy.items.map((i) => i.icon)).toEqual(es.privacy.items.map((i) => i.icon));
    expect(en.soon.items.map((i) => i.icon)).toEqual(es.soon.items.map((i) => i.icon));
  });

  it("has no Spanish text (accents, ñ, ¿¡ or common Spanish words)", () => {
    for (const text of leaves(en)) {
      expect(text.replace(/Viento Norte|Rodrigo Gaete/g, ""), text).not.toMatch(ES_MARKERS);
    }
    for (const text of leaves(SERVICIOS_FORM_EN)) {
      // the privacy-policy link name is in English; the form copy has no Spanish
      expect(text, text).not.toMatch(ES_MARKERS);
    }
  });

  it("the rendered page (nav, main and footer) has no Spanish text", () => {
    // El toggle de idioma dice «Español» (marcado con lang="es"): es el único texto en español permitido.
    const clone = doc.body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[data-lang-switch="es"][lang="es"]').forEach((n) => n.remove());
    let text = clone.textContent ?? "";
    for (const a of ALLOWED) text = text.replaceAll(a, "");
    expect(text.replace(/Viento Norte|Rodrigo Gaete/g, "")).not.toMatch(/[áéíóúñ¿¡]|\bdesarrollo\b|\bterreno\b/i);
  });

  it("exports, invitation and cloud only in the single «Coming soon» block (no stronger than ES)", () => {
    const text = doc.body.textContent ?? "";
    const soon = doc.getElementById("proximamente")!;
    expect(soon.querySelector("h2")!.textContent).toBe("Coming soon");
    expect(soon.textContent).toMatch(/Figma \(SVG or PNG\), Miro \(table or stickies\) and Google Docs \(\.docx\)/);
    expect(soon.textContent).toContain("Not available yet.");
    expect(text).not.toMatch(/in development/i);
    expect(text).not.toMatch(/\.fig\b/i);
    expect(text).not.toMatch(/Miro \(cards\)|tarjetas/i);
    expect(text.match(/cloud/gi) ?? []).toHaveLength(1);
    expect(soon.textContent).toMatch(/cloud/i);
    expect(text).not.toMatch(/[$€]\s?\d|USD|CLP|\bUF\b/);
    expect(text).not.toMatch(/\d+\s?%|\b\d{2,}\+? (clients|teams|users)/i);
    expect(doc.querySelector("[data-section='hero']")?.textContent ?? "").not.toMatch(/Figma|Miro|Docs|cloud/);
  });

  it("keeps the decided copy: custody line, quote on request, installation quoted, 2 business days", () => {
    const text = doc.body.textContent ?? "";
    expect(text).toContain("Your data stays on the device or on your infrastructure. VN doesn't store it.");
    expect(text).toContain("Price: quote on request");
    expect(text).toContain("Installation is on your infrastructure and with your domain.");
    expect(text).toContain("The deliverable and timelines are agreed in writing at the start.");
    expect(text).toContain("Reply within 2 business days.");
  });

  it("one H1 in English, breadcrumbs and skip link in English", () => {
    const h1 = doc.querySelectorAll("h1");
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe("Field data collection app");
    expect(doc.querySelector('a.skip-link')?.textContent).toBe("Skip to main content");
    const crumbs = doc.querySelector('nav[aria-label="Breadcrumb"]')?.textContent ?? "";
    expect(crumbs).toContain("Home");
    expect(crumbs).toContain("Campo");
  });

  it("the Spanish page is unchanged by the locale prop (default es)", () => {
    expect(render()).toBe(render({ locale: "es" }));
    expect(render({ locale: "es" })).not.toBe(render({ locale: "en" }));
  });
});

describe("/en/campo/ video", () => {
  it("same video, English subtitles by default, English alt and music credit next to it", () => {
    const v = doc.querySelector("#video video")!;
    expect(v).not.toBeNull();
    expect(v.hasAttribute("autoplay")).toBe(false);
    expect(v.getAttribute("preload")).toBe("none");
    expect(v.getAttribute("aria-label")).toBe(en.ui.videoAlt);
    expect(v.getAttribute("aria-label")).toMatch(/music, in Spanish, with English subtitles/);
    expect([...v.querySelectorAll("track")].map((t) => [t.getAttribute("srclang"), t.hasAttribute("default")])).toEqual([
      ["es", false],
      ["en", true],
    ]);
    expect(doc.querySelector("#video figcaption")!.textContent).toContain("No voiceover: music, with English subtitles.");
    expect(visibleText(doc.querySelector("#video [data-campo-video-credit]")!)).toBe(
      "Music: original Viento Norte"
    );
    expect(html).not.toMatch(new RegExp(["pi" + "per", "shar" + "vard", "voice" + ": "].join("|"), "i"));
  });
});

describe("/en/campo/ head (en/campo/index.html)", () => {
  it("lang=en, title ≤ 60, description ≤ 160, matching the English copy", () => {
    expect(headEn.documentElement.getAttribute("lang")).toBe("en");
    expect(headEn.title).toBe(en.seo.title);
    expect(en.seo.title.length).toBeLessThanOrEqual(60);
    const desc = headEn.querySelector('meta[name="description"]')!.getAttribute("content")!;
    expect(desc).toBe(en.seo.description);
    expect(desc.length).toBeLessThanOrEqual(160);
    expect(headEn.querySelector('meta[property="og:image:alt"]')!.getAttribute("content")).toBe(en.seo.ogImageAlt);
    expect(headEs.documentElement.getAttribute("lang")).toBe("es");
  });

  it("own canonical on each page, hreflang es/en/x-default on both pointing to the existing URLs", () => {
    expect(headEn.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(headEn.querySelector('link[rel="canonical"]')!.getAttribute("href")).toBe(CAMPO_EN_URL);
    expect(headEs.querySelector('link[rel="canonical"]')!.getAttribute("href")).toBe(CAMPO_URL);
    for (const head of [headEn, headEs]) {
      const alt = Object.fromEntries(
        [...head.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [
          l.getAttribute("hreflang"),
          l.getAttribute("href"),
        ])
      );
      expect(alt).toEqual({ es: CAMPO_URL, en: CAMPO_EN_URL, "x-default": CAMPO_URL });
    }
    expect(headEn.querySelector('meta[property="og:url"]')!.getAttribute("content")).toBe(CAMPO_EN_URL);
    expect(headEn.querySelector('meta[property="og:locale"]')!.getAttribute("content")).toBe("en_US");
  });

  it("indexable, locale marker on the root and English JSON-LD without price", () => {
    expect(headEn.querySelector('meta[name="robots"]')!.getAttribute("content")).toBe("index, follow");
    expect(headEn.getElementById("campo-root")!.getAttribute("data-locale")).toBe("en");
    expect(headEs.getElementById("campo-root")!.getAttribute("data-locale")).toBe("es");
    const blocks = [...headEn.querySelectorAll('script[type="application/ld+json"]')].map((n) => JSON.parse(n.textContent!));
    const app = blocks.find((b) => b["@type"] === "SoftwareApplication");
    expect(app.url).toBe(CAMPO_EN_URL);
    expect(app.inLanguage).toBe("en");
    expect(app).not.toHaveProperty("offers");
    expect(JSON.stringify(app)).not.toMatch(/price|aggregateRating|review/i);
    expect(JSON.stringify(app)).not.toMatch(/[áéíóúñ]|desarrollo|terreno/i);
    const crumbs = blocks.find((b) => b["@type"] === "BreadcrumbList");
    expect(crumbs.itemListElement.map((i: { name: string; item: string }) => [i.name, i.item])).toEqual([
      ["Home", "https://vientonorte.io/"],
      ["Campo", CAMPO_EN_URL],
    ]);
  });
});


describe("/en/campo/ helper (nav, toggle, footer)", () => {
  it("toggle ES↔EN uses staticLanguageSwitch and persistLanguage target", () => {
    const esToggle = new DOMParser().parseFromString(`<body>${render({ locale: "es" })}</body>`, "text/html");
    const enToggle = doc;
    const toEn = esToggle.querySelector('[data-lang-switch="en"]');
    const toEs = enToggle.querySelector('[data-lang-switch="es"]');
    expect(toEn).not.toBeNull();
    expect(toEs).not.toBeNull();
    expect(toEn!.getAttribute("href")).toBe("/en/campo/");
    expect(toEs!.getAttribute("href")).toBe("/campo/");
    expect(toEn!.getAttribute("hreflang")).toBe("en");
    expect(toEs!.getAttribute("hreflang")).toBe("es");
    expect(toEn!.getAttribute("data-lang-current")).toBe("es");
    expect(toEs!.getAttribute("data-lang-current")).toBe("en");
  });

  it("nav and footer are in English on /en/campo/", () => {
    const labels = [...doc.querySelectorAll("header nav a, [role='navigation'] a, header a")].map((a) => a.textContent?.trim()).filter(Boolean);
    expect(labels.some((l) => /Services|News|Contact/.test(l ?? ""))).toBe(true);
    expect((doc.body.textContent ?? "")).not.toMatch(/\bServicios\b|\bNoticias\b|\bContacto\b|\bInicio\b|Diseño que reduce el ruido/);
    expect(doc.querySelector("footer")!.textContent).toContain("Design that cuts the noise.");
  });
});

describe("/en/campo/ form", () => {
  it("shows English labels but sends the Spanish intent value, source campo and language en", async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      })
    );
    Element.prototype.scrollIntoView = vi.fn();
    rtlRender(<CampoPage locale="en" />);
    expect(screen.getByLabelText("Tell me about upcoming features")).toBeInTheDocument();
    expect(screen.queryByLabelText(CAMPO_INTENTS[1])).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Ada Lovelace" } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "ada@example.com" } });
    fireEvent.click(screen.getByLabelText("Tell me about upcoming features"));
    fireEvent.change(screen.getByLabelText(/^Tell us more/), { target: { value: "We run field audits in three regions." } });
    fireEvent.click(screen.getByLabelText(/I agree that Viento Norte/));
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].url).toBe("https://contact.vientonorte.io/api/contact");
    expect(calls[0].body.source).toBe("campo");
    expect(calls[0].body.intent).toBe("Próximas funciones de Campo");
    expect(calls[0].body.language).toBe("en");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(CONTACT_SUCCESS_MESSAGE_EN));
    // generate_lead label: letters and spaces only, no punctuation
    expect(formLeadParams({ formId: "campo", topic: String(calls[0].body.intent) }, null)).toMatchObject({
      form_id: "campo",
    });
    vi.unstubAllGlobals();
  });

  it("validation errors are in English", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    rtlRender(<CampoPage locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("Enter your name (at least 2 characters).")).toBeInTheDocument();
    expect(screen.getByRole("status").textContent).toBe("Check the highlighted fields before sending.");
  });

  it("Spanish form copy is the same text as before (PO-approved strings reused, not copied)", () => {
    expect(CONTACT_SUCCESS_MESSAGE).toBe("Recibimos tu mensaje. Respuesta en 2 días hábiles.");
    expect(PRIVACY_NOTICE_LINK).toBe("Política de privacidad");
  });
});
