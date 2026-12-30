/**
 * GA4 Measurement Protocol (server). Secret: npx --no-install wrangler secret put GA4_MP_API_SECRET
 * Never log the secret. Skip if unset.
 */
import { credentialedFetch, isRedirectStatus } from './outbound.js';

const MP_URL = 'https://www.google-analytics.com/mp/collect';
const DEFAULT_MEASUREMENT_ID = 'G-G7JXJKGCDV';

/**
 * Evento del envío de contacto que manda el WORKER por Measurement Protocol.
 * NO se llama `generate_lead`: ese nombre es del evento del navegador (dataLayer → GTM → GA4/Ads).
 * Con el mismo nombre en ambos lados GA4 y Ads contaban dos leads por envío. El servidor queda como
 * respaldo medible con otro nombre (`lead_server`); la conversión de Ads es solo `generate_lead`.
 */
export const SERVER_LEAD_EVENT = 'lead_server';

/**
 * `params.channel` del evento `lead_server` (origen del envío en el worker).
 * No se usa para disparar la conversión de Ads: esa es solo `generate_lead` del dataLayer.
 *
 * - `contact`    — formulario web (POST /api/contact).
 * - `agents_api` — herramienta de agentes (POST /api/leads). No es conversión de Ads.
 *
 * El campo `channel` del registro en KV (`vn:leads`) es otra cosa (colección interna)
 * y no se cambia aquí.
 */
export const SERVER_LEAD_CHANNEL_CONTACT = 'contact';
export const SERVER_LEAD_CHANNEL_AGENTS = 'agents_api';

/** El envío MP nunca espera más que esto (H4): si GA no responde, se aborta. */
export const MP_TIMEOUT_MS = 2000;

/**
 * Consentimiento de ANALÍTICA (aviso de cookies del navegador, PO 9-dic). Es un campo propio,
 * `consent_analytics`, y NO el `consent` del formulario (ese es el permiso para ser contactado).
 * Fail-closed: solo `true` booleano autoriza; si falta, es false o es otro tipo, no hay MP.
 */
export function hasAnalyticsConsent(body) {
  return body?.consent_analytics === true;
}

/**
 * Allowlist de `lead_type` en MP (H1). El worker sigue guardando el intent (≤80) en KV y en el
 * correo; a GA4 solo llegan estos valores. Cualquier otro → 'other' (nunca texto libre ni PII).
 */
export const MP_LEAD_TYPES = new Set([
  // /servicios/ (SERVICIOS_INTENTS)
  'Web nueva',
  'Revisión gratis de un flujo',
  'Consultoría UX',
  'Otro servicio digital',
  // /campo/ (CAMPO_INTENTS)
  'App Campo para mi equipo',
  'Próximas funciones de Campo',
  'Otra consulta sobre Campo',
  // home / asistente / consultoría (ContactIntent, ContactMotive, BookingIntent)
  'recruiter',
  'consulting',
  'freelance',
  'other',
  'help',
  'simple',
  'radar',
  'marco',
  'ops',
  'kickoff',
  'radar-free',
  // valores por defecto del worker
  'contact',
  'form',
]);

/**
 * Allowlist de `origin` en `book_call` (TL v2 Q2). Valores constantes que manda el front:
 * ContactCtaOrigin (navigate-to-contact.ts), orígenes de agenda (consultoria-onboarding,
 * scope-radio, contact_assistant, servicios) y los de openCalendarBooking/relay
 * (calendar-cta, calendar-bridge). A GA4 solo llegan estos; cualquier otro → 'other'.
 * El worker sigue guardando el origin original en KV y en el correo.
 */
export const MP_ORIGINS = new Set([
  'audit-banner',
  'audit-page',
  'value-carousel',
  'value-arsenal',
  'hero-path',
  'consultoria-hero',
  'consultoria-packages',
  'consultoria-onboarding',
  'consultoria-contact',
  'free-radar',
  'quoter',
  'onboarding',
  'partner-edu',
  'scope-radio',
  'nav',
  'contact',
  'contact-assistant',
  'contact_assistant',
  'service-path-demo',
  'ads-a11y-landing',
  'servicios',
  'calendar-cta',
  'calendar-bridge',
  'other',
]);

/** Vacío se omite; fuera de la lista → 'other'. */
export function mpOrigin(value) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) return '';
  return MP_ORIGINS.has(v) ? v : 'other';
}

/** Allowlist de `package_id` (ConsultingPackageId). Vacío se omite; otro valor → 'other'. */
export const MP_PACKAGE_IDS = new Set(['radar', 'marco', 'ops']);

export function mpLeadType(value, fallback) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) return fallback;
  return MP_LEAD_TYPES.has(v) ? v : 'other';
}

export function mpPackageId(value) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) return '';
  return MP_PACKAGE_IDS.has(v) ? v : 'other';
}

export function ga4MpConfigured(env) {
  return Boolean(env?.GA4_MP_API_SECRET && (env.GA4_MEASUREMENT_ID || DEFAULT_MEASUREMENT_ID));
}

export function buildGa4MpPayload({
  clientId,
  eventName,
  params = {},
}) {
  const clean = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    clean[key] = value;
  }
  return {
    client_id: clientId || crypto.randomUUID(),
    events: [
      {
        name: eventName,
        params: {
          engagement_time_msec: 1,
          ...clean,
        },
      },
    ],
  };
}

export async function sendGa4MpEvent(env, { eventName, params, clientId }) {
  const secret = env?.GA4_MP_API_SECRET;
  const measurementId = env?.GA4_MEASUREMENT_ID || DEFAULT_MEASUREMENT_ID;
  if (!secret || !eventName) return { ok: false, skipped: true };

  const payload = buildGa4MpPayload({ clientId, eventName, params });
  const url = `${MP_URL}?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(secret)}`;

  try {
    const res = await credentialedFetch(
      fetch,
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      // H4 · nunca colgado: GA lento o caído no puede retener al worker más de 2 s.
      MP_TIMEOUT_MS
    );
    // 3xx: error; no se sigue Location (el secreto va en la query).
    if (isRedirectStatus(res.status)) return { ok: false, status: res.status };
    return { ok: res.ok, status: res.status };
  } catch (err) {
    console.warn('[ga4-mp] send failed:', err?.message || err);
    return { ok: false, error: 'network' };
  }
}

/**
 * Envía un evento MP sin bloquear la respuesta (H4) y solo con consentimiento de analítica (H2).
 * - Sin `consent_analytics === true` → no envía nada (fail-closed).
 * - Con `ctx.waitUntil` (Workers) el envío sigue después de responder; sin ctx (tests) se lanza
 *   igual, sin esperar.
 */
export function queueGa4MpEvent(env, ctx, body, event) {
  if (!hasAnalyticsConsent(body)) return { skipped: 'no_analytics_consent' };
  const pending = sendGa4MpEvent(env, event).catch(() => ({ ok: false }));
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(pending);
  return { queued: true, pending };
}
