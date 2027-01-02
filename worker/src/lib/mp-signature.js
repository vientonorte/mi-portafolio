/**
 * Firma de webhooks de Mercado Pago.
 *
 * Manifest: id:<data.id>;request-id:<x-request-id>;ts:<ts>;
 * Se omiten los pares vacíos. data.id sale del query.
 * HMAC-SHA256 hex con MP_WEBHOOK_SECRET. Comparación en tiempo constante.
 *
 * data.id de pago se limita a ^[0-9]{1,20}$; un número no cambia con toLowerCase.
 *
 * ts: 10 dígitos = segundos, 13 = milisegundos, otro largo = rechazo.
 * El manifest usa ts tal como llega.
 * TODO sandbox: comprobar la unidad real de ts y si los reintentos vuelven a firmar.
 * La defensa contra replay es la idempotencia en PayLedger, no la ventana de ts.
 * Solo se rechaza un ts demasiado en el futuro (más de 5 min).
 *
 * Docs: https://www.mercadopago.cl/developers/es/docs/checkout-pro/payment-notifications
 *       https://www.mercadopago.com.ar/developers/en/docs/checkout-api-orders/optional-notifications
 */

import { timingSafeStringEqual } from './timing-safe.js';

export const MP_TS_FUTURE_TOLERANCE_SEC = 300;
export const MP_PAYMENT_ID_RE = /^[0-9]{1,20}$/;

export function parseMpSignatureHeader(header) {
  if (!header || typeof header !== 'string') return null;
  const tsValues = [];
  const v1Values = [];
  for (const part of header.split(',')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim();
    if (!key || !value) continue;
    if (key === 'ts') tsValues.push(value);
    if (key === 'v1') v1Values.push(value);
  }
  if (tsValues.length !== 1 || v1Values.length !== 1) return null;
  const ts = tsValues[0];
  const v1 = v1Values[0];
  if (!/^\d+$/.test(ts)) return null;
  if (!/^[0-9a-f]{64}$/i.test(v1)) return null;
  return { ts, v1: v1.toLowerCase() };
}

export function normalizeTsToMs(ts) {
  if (typeof ts !== 'string' || !/^\d+$/.test(ts)) return null;
  if (ts.length === 10) return Number(ts) * 1000;
  if (ts.length === 13) return Number(ts);
  return null;
}

export function buildMpManifest({ dataId, requestId, ts }) {
  const parts = [];
  if (dataId) parts.push(`id:${dataId}`);
  if (requestId) parts.push(`request-id:${requestId}`);
  parts.push(`ts:${ts}`);
  return `${parts.join(';')};`;
}

export async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @returns {Promise<{ ok: true, ts: string } | { ok: false }>}
 */
export async function verifyMpSignature({
  xSignature,
  xRequestId,
  dataId,
  secret,
  now = Date.now(),
} = {}) {
  if (!secret) return { ok: false };
  const parsed = parseMpSignatureHeader(xSignature);
  if (!parsed) return { ok: false };
  const tsMs = normalizeTsToMs(parsed.ts);
  if (tsMs == null) return { ok: false };
  if (tsMs - now > MP_TS_FUTURE_TOLERANCE_SEC * 1000) return { ok: false };

  const manifest = buildMpManifest({
    dataId: dataId || '',
    requestId: xRequestId || '',
    ts: parsed.ts,
  });
  const expected = await hmacSha256Hex(secret, manifest);
  if (!timingSafeStringEqual(expected, parsed.v1)) return { ok: false };
  return { ok: true, ts: parsed.ts };
}
