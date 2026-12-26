import { readStoredLanguage } from "./language-storage";
import { isRoPortfolioSite } from "./site-contact";
import { serviciosHref } from "./servicios-links";

/** Origen público del apex. La ficha de ro no publica /servicios/, /noticias/ ni /privacidad/. */
export const APEX_PUBLIC_ORIGIN = "https://vientonorte.io";

function documentLang(): "es" | "en" {
  return readStoredLanguage();
}

function apexPath(path: string, fragment?: string): string {
  const href = `${APEX_PUBLIC_ORIGIN}${path}`;
  if (!fragment) return href;
  return `${href}#${fragment.replace(/^#/, "")}`;
}

/**
 * SSOT del nav minimal canónico (Rö, 2-oct: «el nav de la home debería ser el componente
 * por defecto»). Un solo lugar para los links del header en la home (SPA), /servicios/ y
 * las páginas de rubro (/servicios/web-<rubro>/).
 *
 * Canon (vn-agent, Decider 2026-09-27): solo URLs HTTP reales. Nunca rutas hash `/#/…`,
 * nunca `/s/…`, nunca los slugs viejos de redirección (/servicios/diagnostico-accesibilidad-wcag/,
 * /servicios/consultoria-ux-pymes/). Inicio vive solo en el logo, igual que en la home.
 */

/** Enlace plano del nav (sin router): lo consumen las variantes estáticas de Navigation. */
export interface SiteNavLink {
  id: string;
  label: string;
  href: string;
}

/** Ids del nav primario (la home los resuelve vía nav-config; las estáticas vía minimalNavLinks). */
export const SITE_NAV_PRIMARY_IDS = ["servicios", "noticias", "contacto"] as const;
export type SiteNavPrimaryId = (typeof SITE_NAV_PRIMARY_IDS)[number];

export const SITE_NAV_LABELS: Record<SiteNavPrimaryId, string> = {
  servicios: "Servicios",
  noticias: "Noticias",
  contacto: "Contacto",
};

/** Destino HTTP de «Servicios» en la home (nav-config `http`): siempre la página real. */
export const SITE_NAV_SERVICIOS_PATH = "/servicios/";

/** Home root respetando base de Vite: "/" en prod, "/qa/" en QA. */
export function homeHref(): string {
  return import.meta.env.BASE_URL || "/";
}

/** /servicios/ (o /servicios/#ancla) respetando base de Vite. En ro, el apex. */
export function siteServiciosHref(fragment?: string): string {
  if (isRoPortfolioSite()) {
    const path = documentLang() === "en" ? "/en/servicios/" : "/servicios/";
    return apexPath(path, fragment);
  }
  return serviciosHref(fragment);
}

/** /privacidad/ (política, página estática prerenderizada) respetando base de Vite. En ro, el apex. */
export function sitePrivacyHref(): string {
  if (isRoPortfolioSite()) return apexPath("/privacidad/");
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}privacidad/`;
}

/** /noticias/ (página estática prerenderizada) respetando base de Vite. En ro, el apex. */
export function siteNoticiasHref(): string {
  if (isRoPortfolioSite()) return apexPath("/noticias/");
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}noticias/`;
}

/** Hash de la SPA del apex. En ro esas rutas no se publican. */
export function apexSpaHref(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${APEX_PUBLIC_ORIGIN}/#${clean}`;
}

/** /sobre-mi/. `#/sobre-mi` redirige aquí; no es una URL pública. */
export function siteSobreMiHref(): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}sobre-mi/`;
}

/** /nosotros/ (página de empresa, prerenderizada) respetando base de Vite. */
export function siteNosotrosHref(): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}nosotros/`;
}

/**
 * Lista ÚNICA de links del header (S42 v3): home, /servicios/, /noticias/ y rubros.
 * Servicios · Noticias · Contacto. La home la consume vía nav-config (NAV_SURFACE.headerPrimary
 * se deriva de SITE_NAV_PRIMARY_IDS); las estáticas vía esta función.
 * `contactHref` es local a cada página (#contacto en rubros, /servicios/#contacto en /servicios/ y /noticias/).
 * `contactHref` es local a cada página (#contacto en rubros, /servicios/#contacto en /servicios/).
 */
/** Etiquetas EN del nav estático (páginas bilingües, src/lib/static-locale.ts). */
export const SITE_NAV_LABELS_EN: Record<SiteNavPrimaryId | "inicio" | "nosotros", string> = {
  inicio: "Home",
  servicios: "Services",
  noticias: "News",
  contacto: "Contact",
  nosotros: "About",
};

export function minimalNavLinks({
  contactHref,
  locale = "es",
  serviciosHref: servicios = siteServiciosHref(),
}: {
  contactHref: string;
  locale?: "es" | "en";
  /** /en/servicios/ en la versión EN. */
  serviciosHref?: string;
}): SiteNavLink[] {
  const labels = locale === "en" ? SITE_NAV_LABELS_EN : SITE_NAV_LABELS;
  return [
    { id: "servicios", label: labels.servicios, href: servicios },
    { id: "noticias", label: labels.noticias, href: siteNoticiasHref() },
    { id: "contacto", label: labels.contacto, href: contactHref },
  ];
}

/**
 * Drawer móvil de /servicios/, /noticias/ y rubros. La misma lista que el drawer
 * de la home: Inicio · Servicios · Noticias · Contacto · Nosotros.
 * El header de escritorio sigue en minimalNavLinks.
 */
export function staticMobileDrawerLinks({
  contactHref,
  locale = "es",
  serviciosHref,
}: {
  contactHref: string;
  locale?: "es" | "en";
  serviciosHref?: string;
}): SiteNavLink[] {
  const en = locale === "en";
  return [
    { id: "inicio", label: en ? SITE_NAV_LABELS_EN.inicio : "Inicio", href: homeHref() },
    ...minimalNavLinks({ contactHref, locale, serviciosHref }),
    { id: "nosotros", label: en ? SITE_NAV_LABELS_EN.nosotros : "Nosotros", href: siteNosotrosHref() },
  ];
}
