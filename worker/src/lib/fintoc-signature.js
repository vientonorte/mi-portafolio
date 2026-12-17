/**
 * Fintoc · verificación de firma de webhooks (modo prueba).
 * Doc: https://docs.fintoc.com/docs/webhooks-validating
 * Header `Fintoc-Signature: t=<unix>,v1=<hex>`; firma = HMAC-SHA256(secret, `${t}.${rawBody}`).
 * Tolerancia por defecto: 5 minutos (anti-replay).
 */

export const FINTOC_SIGNATURE_TOLERANCE_SEC = 300;

function hexToBytes(hex) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function parseSignatureHeader(header) {
  if (!header || typeof header !== 'string') return null;
  let t = null;
  const v1 = [];
  for (const part of header.split(',')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === 't') t = v;
    if (k === 'v1') v1.push(v);
  }
  if (!t || !/^\d+$/.test(t) || v1.length === 0) return null;
  return { timestamp: Number(t), signatures: v1 };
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
 * @returns {Promise<{ ok: true } | { ok: false, reason: string }>}
 */
export async function verifyFintocSignature(rawBody, header, secret, opts = {}) {
  if (!secret) return { ok: false, reason: 'missing_secret' };
  const parsed = parseSignatureHeader(header);
  if (!parsed) return { ok: false, reason: 'malformed_header' };
  const nowSec = Math.floor((opts.now ?? Date.now()) / 1000);
  const tolerance = opts.toleranceSec ?? FINTOC_SIGNATURE_TOLERANCE_SEC;
  if (Math.abs(nowSec - parsed.timestamp) > tolerance) {
    return { ok: false, reason: 'timestamp_out_of_tolerance' };
  }
  const expectedHex = await hmacSha256Hex(secret, `${parsed.timestamp}.${rawBody}`);
  const expected = hexToBytes(expectedHex);
  const match = parsed.signatures.some((s) => {
    const got = hexToBytes(s);
    return got ? timingSafeEqual(expected, got) : false;
  });
  return match ? { ok: true } : { ok: false, reason: 'signature_mismatch' };
}
