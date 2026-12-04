/**
 * GA4 Measurement Protocol (server). Secret: npx --no-install wrangler secret put GA4_MP_API_SECRET
 * Never log the secret. Skip if unset.
 */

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
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    console.warn('[ga4-mp] send failed:', err?.message || err);
    return { ok: false, error: 'network' };
  }
}
