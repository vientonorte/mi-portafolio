/**
 * Páginas estáticas bilingües (prerender sin LanguageProvider): /servicios/ ↔ /en/servicios/
 * incluye /campo/ (#419) y /servicios/ (#418). Única fuente para:
 *  - el `locale` que recibe cada entry-server (`render({ locale })`),
 *  - la URL del par ES↔EN para el toggle (el componente llama a persistLanguage),
 *  - `<html lang>`, el canonical propio y los hreflang es / en / x-default,
 *  - las alternates del sitemap (scripts/generate-sitemap.mjs las lee del <head> que escribe esto).
 *
 * Sin dependencias en runtime (solo `import type`), así lo pueden importar los entry-server,
 * los tests y los scripts .mjs.
 *
 * Reglas:
 *  - Las rutas lógicas son sin base y sin idioma: "/servicios/". La EN es "/en" + ruta.
 *  - canonical y hreflang siempre apuntan a producción (SITE_ORIGIN), también en /qa/
 *    (el sitemap ya excluye /qa/ y su <meta robots> lo decide el workflow de QA).
 *  - x-default = ES.
 *  - Solo las rutas de BILINGUAL_STATIC_PATHS emiten alternates: una ruta sin par EN no
 *    puede anunciar un hreflang en 404.
 */
import type { Language } from "./i18n/types";

export type StaticLocale = Language;

export const SITE_ORIGIN = "https://vientonorte.io";
export const STATIC_LOCALES: readonly StaticLocale[] = ["es", "en"];
export const DEFAULT_STATIC_LOCALE: StaticLocale = "es";
export const EN_PREFIX = "/en";

/** Rutas lógicas (sin base, sin /en) que tienen versión EN publicada. Agrega aquí la tuya. */
export const BILINGUAL_STATIC_PATHS: readonly string[] = ["/servicios/", "/campo/"];

/** Props que recibe el componente de página desde el entry-server o el entry-client. */
export interface StaticLocaleProps {
  locale?: StaticLocale;
}

export function isStaticLocale(value: unknown): value is StaticLocale {
  return value === "es" || value === "en";
}

/** "/servicios" | "servicios/" → "/servicios/". */
export function normalizeStaticPath(path: string): string {
  const clean = path.split(/[?#]/)[0] || "/";
  const lead = clean.startsWith("/") ? clean : `/${clean}`;
  return lead.endsWith("/") ? lead : `${lead}/`;
}

/** "/" | "/qa" | "qa/" → "/" | "/qa/". */
export function normalizeBase(base: string | undefined): string {
  if (!base || base === "/") return "/";
  const lead = base.startsWith("/") ? base : `/${base}`;
  return lead.endsWith("/") ? lead : `${lead}/`;
}

export function isBilingualStaticPath(path: string): boolean {
  return BILINGUAL_STATIC_PATHS.includes(normalizeStaticPath(path));
}

/** Ruta lógica + idioma → ruta publicada sin base. ("/servicios/", "en") → "/en/servicios/". */
export function localizedStaticPath(path: string, locale: StaticLocale): string {
  const p = normalizeStaticPath(path);
  return locale === "en" ? `${EN_PREFIX}${p}` : p;
}

/**
 * Ruta publicada (con o sin base) → { locale, path lógico }.
 * "/qa/en/servicios/" con base "/qa/" → { locale: "en", path: "/servicios/" }.
 */
export function parseStaticPath(pathname: string, base: string = "/"): { locale: StaticLocale; path: string } {
  const b = normalizeBase(base);
  let p = normalizeStaticPath(pathname);
  if (b !== "/" && p.startsWith(b)) p = `/${p.slice(b.length)}`;
  if (p === `${EN_PREFIX}/` || p.startsWith(`${EN_PREFIX}/`)) {
    return { locale: "en", path: normalizeStaticPath(p.slice(EN_PREFIX.length) || "/") };
  }
  return { locale: "es", path: p };
}

/** Ruta lógica + idioma → href del sitio con la base de Vite ("/" o "/qa/"). */
export function staticHref(path: string, locale: StaticLocale, base: string = "/"): string {
  const b = normalizeBase(base);
  return `${b.slice(0, -1)}${localizedStaticPath(path, locale)}`;
}

/** Canonical propio de producción. */
export function staticCanonicalUrl(path: string, locale: StaticLocale): string {
  return `${SITE_ORIGIN}${localizedStaticPath(path, locale)}`;
}

export interface StaticAlternate {
  hreflang: "es" | "en" | "x-default";
  href: string;
}

/** hreflang es / en / x-default (x-default = ES). Vacío si la ruta no es bilingüe. */
export function staticAlternates(path: string): StaticAlternate[] {
  if (!isBilingualStaticPath(path)) return [];
  return [
    { hreflang: "es", href: staticCanonicalUrl(path, "es") },
    { hreflang: "en", href: staticCanonicalUrl(path, "en") },
    { hreflang: "x-default", href: staticCanonicalUrl(path, DEFAULT_STATIC_LOCALE) },
  ];
}

/** `<link rel="canonical">` + alternates para el <head> de la página prerenderizada. */
export function staticHeadLinks(path: string, locale: StaticLocale): string {
  const links = [`<link rel="canonical" href="${staticCanonicalUrl(path, locale)}" />`];
  for (const alt of staticAlternates(path)) {
    links.push(`<link rel="alternate" hreflang="${alt.hreflang}" href="${alt.href}" />`);
  }
  return links.join("\n    ");
}

/** BCP 47 del atributo <html lang> y og:locale. */
export function staticHtmlLang(locale: StaticLocale): string {
  return locale;
}
export function staticOgLocale(locale: StaticLocale): string {
  return locale === "en" ? "en_US" : "es_CL";
}

const HTML_LANG_RE = /<html\b([^>]*?)\slang="[^"]*"/i;

/** Reescribe `<html lang="…">` del shell; si el shell no trae lang, lo agrega. */
export function setHtmlLang(html: string, locale: StaticLocale): string {
  if (HTML_LANG_RE.test(html)) return html.replace(HTML_LANG_RE, `<html$1 lang="${staticHtmlLang(locale)}"`);
  return html.replace(/<html\b/i, `<html lang="${staticHtmlLang(locale)}"`);
}

const CANONICAL_RE = /<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>/gi;
const ALTERNATE_HREFLANG_RE = /<link\b[^>]*\brel\s*=\s*["']alternate["'][^>]*\bhreflang\s*=[^>]*>\s*/gi;

/**
 * Shell construido por Vite (ES) → shell del idioma pedido: <html lang>, canonical propio y
 * hreflang. Quita cualquier canonical/alternate previo para que quede exactamente uno.
 */
export function applyStaticLocaleHead(html: string, path: string, locale: StaticLocale): string {
  const withLang = setHtmlLang(html, locale);
  const stripped = withLang.replace(ALTERNATE_HREFLANG_RE, "").replace(CANONICAL_RE, "<!--vn-canonical-->");
  const first = stripped.indexOf("<!--vn-canonical-->");
  const links = staticHeadLinks(path, locale);
  if (first < 0) return stripped.replace(/<\/head>/i, `    ${links}\n  </head>`);
  return (
    stripped.slice(0, first) + links + stripped.slice(first).replace(/<!--vn-canonical-->/g, "")
  );
}

export interface StaticLanguageSwitch {
  /** Idioma al que lleva el toggle. */
  targetLocale: StaticLocale;
  /** Idioma de la página actual. */
  currentLocale: StaticLocale;
  href: string;
  hrefLang: StaticLocale;
  /** Texto visible del toggle: el idioma actual en minúsculas, como en la home. aria-label en el idioma de la página. */
  label: string;
  ariaLabel: string;
  /** Nombre del idioma destino en ese idioma («English» / «Español»). */
  targetLabel: string;
  /**
   * Si es true, el toggle muestra `targetLabel` (con lang del destino) en vez del idioma actual.
   * Lo usa /campo/ (PO vía TL, 8-dic). Default false: /servicios/ y la home no cambian.
   */
  showTargetLabel?: boolean;
}

/**
 * Toggle ES↔EN. Si la ruta es bilingüe lleva a su par; si no, a la home (comportamiento
 * anterior: la home lee el idioma de localStorage). El componente debe llamar a
 * `persistLanguage(targetLocale)` en el click.
 */
export function staticLanguageSwitch(
  path: string,
  locale: StaticLocale,
  base: string = "/",
): StaticLanguageSwitch {
  const targetLocale: StaticLocale = locale === "es" ? "en" : "es";
  const bilingual = isBilingualStaticPath(path);
  const href = bilingual ? staticHref(path, targetLocale, base) : normalizeBase(base);
  const ariaLabel =
    locale === "es"
      ? bilingual
        ? "Cambiar a English"
        : "Cambiar a English (página de inicio)"
      : bilingual
        ? "Switch to Spanish (español)"
        : "Switch to Spanish (español, home page)";
  const targetLabel = targetLocale === "en" ? "English" : "Español";
  return { targetLocale, currentLocale: locale, href, hrefLang: targetLocale, label: locale, ariaLabel, targetLabel };
}

/** Lee los hreflang de un HTML (lo usa el sitemap; mismo formato que staticHeadLinks). */
export function readHreflangLinks(html: string): StaticAlternate[] {
  const out: StaticAlternate[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel\s*=\s*["']alternate["']/i.test(tag)) continue;
    const hreflang = tag.match(/\bhreflang\s*=\s*["']([^"']+)["']/i)?.[1];
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if ((hreflang === "es" || hreflang === "en" || hreflang === "x-default") && href) out.push({ hreflang, href });
  }
  return out;
}

/** Bloque `<xhtml:link>` del sitemap para una URL (requiere xmlns:xhtml en <urlset>). */
export function sitemapAlternatesXml(alternates: readonly StaticAlternate[], indent = "    "): string {
  return alternates
    .map((a) => `${indent}<xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`)
    .join("\n");
}
