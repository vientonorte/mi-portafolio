/**
 * <head> de /servicios/ por idioma, a partir del shell ES que construye Vite (servicios/index.html).
 * ES: solo suma hreflang (el resto del head ES queda igual). EN: title, description, OG, Twitter y
 * JSON-LD (inLanguage en) desde SERVICIOS_SEO_EN, más <html lang="en">, canonical propio y hreflang.
 */
import { applyStaticLocaleHead, staticOgLocale, type StaticLocale } from "../lib/static-locale";
import { SERVICIOS_CARDS } from "./servicios-content";
import { SERVICIOS_SEO_EN } from "./servicios-content.en";

const PATH = "/servicios/";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function setMeta(html: string, attr: "name" | "property", key: string, value: string): string {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[:.]/g, "\\$&")}"[\\s\\S]*?\\/>`, "i");
  if (!re.test(html)) throw new Error(`[servicios-head] falta <meta ${attr}="${key}">`);
  return html.replace(re, `<meta ${attr}="${key}" content="${esc(value)}" />`);
}

/** Precio CLP en dígitos desde la tarjeta ES publicada (no se copia la cifra). */
function webPrice(): string {
  return (SERVICIOS_CARDS.find((c) => c.id === "web-pymes")?.price ?? "").replace(/\D/g, "");
}

export function serviciosJsonLdEn(): string {
  const [web, review, ux] = SERVICIOS_SEO_EN.jsonLdServices;
  const offer = (price: string) => ({ "@type": "Offer", price, priceCurrency: "CLP" });
  const data = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: SERVICIOS_SEO_EN.title,
    url: SERVICIOS_SEO_EN.canonical,
    inLanguage: "en",
    itemListElement: [
      { "@type": "ListItem", position: 1, item: { "@type": "Service", name: web.name, areaServed: "CL", inLanguage: "en", offers: offer(webPrice()) } },
      { "@type": "ListItem", position: 2, item: { "@type": "Service", name: review.name, areaServed: "CL", inLanguage: "en", offers: offer("0") } },
      { "@type": "ListItem", position: 3, item: { "@type": "Service", name: ux.name, areaServed: "CL", inLanguage: "en" } },
    ],
  };
  return `<script type="application/ld+json">\n      ${JSON.stringify(data)}\n    </script>`;
}

export function localizeServiciosShell(shell: string, locale: StaticLocale): string {
  let html = applyStaticLocaleHead(shell, PATH, locale);
  if (locale === "es") return html;
  const seo = SERVICIOS_SEO_EN;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(seo.title)}</title>`);
  html = setMeta(html, "name", "description", seo.description);
  html = setMeta(html, "property", "og:locale", staticOgLocale("en"));
  html = setMeta(html, "property", "og:url", seo.canonical);
  html = setMeta(html, "property", "og:title", seo.title);
  html = setMeta(html, "property", "og:description", seo.description);
  html = setMeta(html, "property", "og:image:alt", seo.ogImageAlt);
  html = setMeta(html, "name", "twitter:title", seo.title);
  html = setMeta(html, "name", "twitter:description", seo.description);
  const ld = /<script type="application\/ld\+json">[\s\S]*?<\/script>/i;
  if (!ld.test(html)) throw new Error("[servicios-head] falta el JSON-LD");
  return html.replace(ld, serviciosJsonLdEn());
}
