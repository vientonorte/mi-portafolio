import { attributionFields, type FirstTouch } from "../lib/utm";
import { isConsentGranted } from "../lib/consent";
import {
  SERVICIOS_FORM,
  SERVICIOS_INTENTS,
  SERVICIOS_SOURCE,
  type ServiciosFormCopy,
  type ServiciosIntentValue,
} from "./servicios-content";
export interface ServiciosContactValues {
  nombre: string;
  correo: string;
  empresa: string;
  intent: ServiciosIntentValue;
  detalle: string;
  consent: boolean;
  gotcha: string;
}

export type ServiciosFieldErrors = Partial<Record<"nombre" | "correo" | "intent" | "detalle" | "consent", string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validación cliente = reglas del worker (worker/src/contact.js). */
export function validateServiciosContact(
  v: ServiciosContactValues,
  messages: ServiciosFormCopy["errors"] = SERVICIOS_FORM.errors,
  /** Opciones válidas de la línea. Default: las de /servicios/; /campo/ pasa CAMPO_INTENTS. */
  intents: readonly string[] = SERVICIOS_INTENTS,
): ServiciosFieldErrors {
  const errors: ServiciosFieldErrors = {};
  if (v.nombre.trim().length < 2) errors.nombre = messages.nombre;
  if (!EMAIL_RE.test(v.correo.trim()) || v.correo.trim().length > 254) {
    errors.correo = messages.correo;
  }
  if (!intents.includes(v.intent)) {
    errors.intent = messages.intent;
  }
  if (v.detalle.trim().length < 10) {
    errors.detalle = messages.detalle;
  }
  if (!v.consent) errors.consent = messages.consent;
  return errors;
}

/**
 * Payload para POST https://contact.vientonorte.io/api/contact
 * - `source`: "servicios" en /servicios/; "web-<rubro>" en landings P4 (≤40 en el worker).
 * - Atribución de primer toque (utm_* + landing_path) vía sessionStorage / `touch`.
 *   Hoy el worker ignora esas claves (worker/src/contact.js desestructura solo las conocidas).
 */
export function buildServiciosPayload(
  v: ServiciosContactValues,
  source: string = SERVICIOS_SOURCE,
  touch?: FirstTouch | null,
  /** H2 · epoch ms del montaje del formulario (tiempo mínimo de llenado en el worker). */
  formStartedAt?: number,
  /** Idioma de la página (el worker lo usa para el correo de confirmación). */
  language: "es" | "en" = "es",
) {
  const empresa = v.empresa.trim();
  const message = [empresa ? `Empresa: ${empresa}` : "Empresa: (no indicada)", "", v.detalle.trim()].join("\n");
  return {
    name: v.nombre.trim(),
    email: v.correo.trim(),
    message,
    consent: v.consent === true,
    // Aviso de cookies (PO 9-dic): el worker manda MP solo si es true. Distinto de `consent` (contacto).
    consent_analytics: isConsentGranted(),
    source: source.slice(0, 40),
    intent: v.intent.slice(0, 80),
    language,
    _gotcha: v.gotcha,
    // H2 · siempre viaja (el worker rechaza si falta, es 0 o < 3 s).
    formStartedAt,
    ...attributionFields(touch),
  };
}
