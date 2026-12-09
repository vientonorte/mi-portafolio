/**
 * @module gtag-events
 * Eventos de medición del portafolio: SIEMPRE `gtag('event', …)`, nunca `dataLayer.push({ event })`.
 * Así los procesa el Google tag (G-G7JXJKGCDV) del contenedor GTM sin necesidad de triggers publicados.
 *
 * Reglas, todas antes de empujar nada al dataLayer:
 *  1. Solo en hosts de la allowlist (host-guard): localhost / dev / preview no emiten.
 *  2. Solo con consentimiento aceptado (lib/consent). Sin aceptar no se encola nada,
 *     para que no salga después, cuando GTM cargue.
 *  3. `send_to` = G-G7JXJKGCDV (ver GA4_DESTINATION): sin él el Google tag de GTM no envía el evento.
 *  4. Sin PII: se descartan `link_url`/`url`/`email`… y cualquier valor con forma de correo,
 *     `mailto:` o teléfono. `page_path` no se toca: va tal cual (así /qa/ se distingue).
 */
import { isConsentGranted } from "../../lib/consent";
import { isAnalyticsHost } from "./host-guard";

/**
 * Destino GA4 del Google tag del contenedor GTM-PM5LBQRP. Es público (va en cada hit `tid=`).
 * Verificado en vivo (/qa/): en este contenedor un `gtag('event', …)` SIN `send_to` llega al
 * dataLayer pero el Google tag no lo envía a GA4 (no hay `config` por dataLayer que registre el destino);
 * con `send_to` sí sale `collect` con en=<evento>. No es un parámetro del evento: GA4 no lo guarda.
 */
export const GA4_DESTINATION = "G-G7JXJKGCDV";

let consentRequired = false;

/**
 * Superficies con aviso de cookies propio (la ficha / ro) piden que NINGÚN evento se encole
 * sin aceptación: si no, los `trackEvent` previos al consentimiento saldrían cuando GTM cargue.
 * Las demás superficies siguen como están hasta que tengan aviso.
 */
export function requireConsentForEvents(): void {
  consentRequired = true;
}

/** true si la superficie exige consentimiento y aún no hay aceptación, o si el host no está en la allowlist. */
export function consentBlocksEvents(): boolean {
  return consentRequired && (!isAnalyticsHost() || !isConsentGranted());
}

const BLOCKED_KEYS = new Set([
  "link_url",
  "url",
  "href",
  "email",
  "mail",
  "phone",
  "telefono",
  "name",
  "nombre",
  "message",
  "mensaje",
]);
const PII_VALUE = /@|mailto:|tel:|\+?\d[\d\s().-]{7,}\d/i;

export type GtagEventParams = Record<string, string | number | boolean>;

/** Quita claves y valores con aspecto de PII. Exportado para tests. */
export function sanitizeGtagParams(params: GtagEventParams): GtagEventParams {
  const out: GtagEventParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (BLOCKED_KEYS.has(key.toLowerCase())) continue;
    if (typeof value === "string" && PII_VALUE.test(value)) continue;
    out[key] = value;
  }
  return out;
}

function ensureGtag(): void {
  const w = window as Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
  w.dataLayer = w.dataLayer ?? [];
  if (typeof w.gtag === "function") return;
  // gtag.js / el Google tag de GTM solo leen objetos `arguments`; un array se ignora.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
}

/**
 * Envía un evento GA4 vía gtag. Devuelve true si salió al dataLayer.
 * No hace nada fuera de la allowlist de hosts o sin consentimiento.
 */
export function sendGtagEvent(eventName: string, params: GtagEventParams = {}): boolean {
  if (typeof window === "undefined") return false;
  if (!isAnalyticsHost()) return false;
  if (!isConsentGranted()) return false;
  try {
    ensureGtag();
    window.gtag!("event", eventName, { ...sanitizeGtagParams(params), send_to: GA4_DESTINATION });
    return true;
  } catch {
    /* la medición nunca rompe la página */
    return false;
  }
}
