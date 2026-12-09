/**
 * <head> de /campo/ por idioma, a partir del shell ES que construye Vite (campo/index.html).
 * Usa applyStaticLocaleHead (src/lib/static-locale.ts) para <html lang>, canonical propio y
 * hreflang es / en / x-default. EN además traduce title, description, OG, Twitter y JSON-LD.
 */
import { applyStaticLocaleHead, staticOgLocale, type StaticLocale } from "../lib/static-locale";
import { CAMPO_COPY_EN, CAMPO_EN_URL } from "./campo-content.en";

const PATH = "/campo/";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function setMeta(html: string, attr: "name" | "property", key: string, value: string): string {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[:.]/g, "\\$&")}"[\\s\\S]*?\\/>`, "i");
  if (!re.test(html)) throw new Error(`[campo-head] falta <meta ${attr}="${key}">`);
  return html.replace(re, `<meta ${attr}="${key}" content="${esc(value)}" />`);
}

const JSON_LD_DESCRIPTION_EN =
  "Web app a team uses to collect field data the same way, for journalism, agencies and audits. It is set up with Google Docs or Sheets. Your data stays on the device or on your infrastructure. It is installed on your infrastructure and with your domain; installation is quoted separately.";

export function campoJsonLdEn(): string {
  const app = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${CAMPO_EN_URL}#app`,
    name: "Campo",
    alternateName: "Campo · Viento Norte",
    description: JSON_LD_DESCRIPTION_EN,
    url: CAMPO_EN_URL,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Field data collection",
    operatingSystem: "Web",
    inLanguage: "en",
    image: CAMPO_COPY_EN.seo.ogImage,
    audience: { "@type": "BusinessAudience", audienceType: "Journalism, agencies and audits" },
    author: { "@type": "Person", name: "Rodrigo Gaete", url: "https://vientonorte.io/sobre-mi/" },
    provider: { "@type": "Organization", name: "Viento Norte", url: "https://vientonorte.io/" },
  };
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://vientonorte.io/" },
      { "@type": "ListItem", position: 2, name: "Campo", item: CAMPO_EN_URL },
    ],
  };
  const tag = (data: unknown) => `    <script type="application/ld+json">\n      ${JSON.stringify(data)}\n    </script>`;
  return `${tag(app)}\n${tag(crumbs)}`;
}

export function localizeCampoShell(shell: string, locale: StaticLocale): string {
  let html = applyStaticLocaleHead(shell, PATH, locale);
  html = html.replace(/id="campo-root"(?:\s+data-locale="[^"]*")?/, `id="campo-root" data-locale="${locale}"`);
  if (locale === "es") return html;
  const seo = CAMPO_COPY_EN.seo;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(seo.title)}</title>`);
  html = setMeta(html, "name", "description", seo.description);
  html = setMeta(html, "property", "og:locale", staticOgLocale("en"));
  html = setMeta(html, "property", "og:url", CAMPO_EN_URL);
  html = setMeta(html, "property", "og:title", seo.title);
  html = setMeta(html, "property", "og:description", seo.description);
  html = setMeta(html, "property", "og:image", seo.ogImage);
  html = setMeta(html, "property", "og:image:alt", seo.ogImageAlt);
  html = setMeta(html, "name", "twitter:title", seo.title);
  html = setMeta(html, "name", "twitter:description", seo.description);
  html = setMeta(html, "name", "twitter:image", seo.ogImage);
  html = setMeta(html, "name", "twitter:image:alt", seo.ogImageAlt);
  const ld = /(?:\s*<script type="application\/ld\+json">[\s\S]*?<\/script>)+/i;
  if (!ld.test(html)) throw new Error("[campo-head] falta el JSON-LD");
  return html.replace(ld, `\n${campoJsonLdEn()}`);
}
