import { minimalNavLinks } from "../lib/site-nav";
import { staticHref, type StaticLocale } from "../lib/static-locale";

/** Naranja VN #FF931E con texto #1B1B1B (7.6:1) y borde oscuro: el botón se distingue de un fondo claro (≥3:1). */
export const CAMPO_CTA_CLASS =
  "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[#1B1B1B] bg-[#FF931E] px-7 text-lg font-bold text-[#1B1B1B] shadow-sm transition-colors hover:bg-[#FFA640] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#1B1B1B] disabled:opacity-60";

/** Nav único (src/lib/site-nav.ts); «Contacto» baja al formulario de esta misma página. */
export function campoNavLinks(locale: StaticLocale = "es") {
  const base = import.meta.env.BASE_URL || "/";
  return minimalNavLinks({
    contactHref: "#contacto",
    locale,
    serviciosHref: locale === "en" ? staticHref("/servicios/", "en", base) : undefined,
  });
}

/** Evento de GTM (dataLayer) por cada CTA de la página. Sin PII. */
export function campoCtaEvent(target: EventTarget | null): { label: string; position: string } | null {
  if (!target || typeof (target as Element).closest !== "function") return null;
  const link = (target as Element).closest<HTMLElement>("[data-campo-cta]");
  if (!link) return null;
  return {
    label: link.getAttribute("data-campo-cta") ?? "",
    position: link.getAttribute("data-campo-pos") ?? "",
  };
}
