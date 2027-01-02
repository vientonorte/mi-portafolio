/**
 * Mercado Pago Checkout Pro · PR A
 *
 * POST /api/pay/checkout  solo admin + Origin estricto.
 * GET  /api/pay/config    { enabled } según PAYMENTS_MODE.
 *
 * Si algún día se abre al público: Turnstile verificado en el servidor,
 * límite por IP en el Durable Object y tope diario de preferencias.
 *
 * TODO (sandbox): comprobar con evidencia si la API de preferencias
 * respeta X-Idempotency-Key. La unicidad la garantiza PayLedger.
 */
import { json, strictAllowedOrigin } from '../lib/cors.js';
import { requireAdmin } from '../lib/require-admin.js';
import { readJsonBody } from '../lib/read-json-body.js';
import { RATE_LIMIT_DO_NAME } from '../lib/rate-limit-do.js';
import { rateLimitIdentity, trustedClientIp } from '../lib/client-ip.js';
import {
  liveModeAllowed,
  missingCheckoutConfig,
  paymentsEnabled,
  readPaymentsMode,
  verifyMerchantAccount,
} from '../lib/payments-mode.js';
import { WEB_PYMES, PAY_NOTIFICATION_URL, backUrlsFor } from '../lib/pay-catalog.js';
import { payLedgerStub } from '../lib/pay-ledger.js';
import { credentialedFetch, isRedirectStatus, isTimeoutError, readJsonLimited } from '../lib/outbound.js';

export const MP_TIMEOUT_MS = 8000;
export const MP_PREFERENCES_URL = 'https://api.mercadopago.com/checkout/preferences';
export const MP_PAYMENTS_SEARCH_URL = 'https://api.mercadopago.com/v1/payments/search';
export const MP_PREFERENCES_SEARCH_URL = 'https://api.mercadopago.com/checkout/preferences/search';
const ORDER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const PREFERENCE_TTL_MS = 24 * 60 * 60 * 1000;
const CLIENT_PRICE_KEYS = [
  'amount',
  'unit_price',
  'unitPrice',
  'price',
  'currency',
  'currency_id',
  'currencyId',
  'title',
  'concept',
  'description',
  'items',
  'quantity',
  'external_reference',
  'externalReference',
  'notification_url',
  'notificationUrl',
  'back_urls',
  'backUrls',
];
const DEFAULT_CHECKOUT_RATE_LIMIT = 5;
const DEFAULT_CHECKOUT_RATE_WINDOW_SEC = 600;
const INIT_POINT_HOSTS = new Set([
  'www.mercadopago.cl',
  'www.mercadopago.com',
  'www.mercadopago.com.ar',
  'sandbox.mercadopago.cl',
]);

function intFromEnv(value, fallback, min = 1) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

async function hashIp(ip) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vn-rl:${ip}`));
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clientSentPrice(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  return CLIENT_PRICE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(body, key));
}

async function recoverExistingCharge(fetchImpl, env, request, externalReference) {
  const headers = { Authorization: 'Bearer ' + env.MP_ACCESS_TOKEN };
  const mode = readPaymentsMode(env, request);
  try {
    const payUrl = new URL(MP_PAYMENTS_SEARCH_URL);
    payUrl.searchParams.set('external_reference', externalReference);
    if (payUrl.host !== 'api.mercadopago.com') return { unavailable: true };
    const payRes = await credentialedFetch(fetchImpl, payUrl.toString(), { method: 'GET', headers }, MP_TIMEOUT_MS);
    if (!payRes.ok) return { unavailable: true };
    const body = await readJsonLimited(payRes);
    const results = Array.isArray(body?.results) ? body.results : [];
    const paid = results.find((row) => row && (row.status === 'approved' || row.status === 'paid'));
    if (paid) return { paid: true, paymentId: paid.id != null ? String(paid.id) : null };
  } catch {
    return { unavailable: true };
  }

  try {
    const prefUrl = new URL(MP_PREFERENCES_SEARCH_URL);
    prefUrl.searchParams.set('external_reference', externalReference);
    if (prefUrl.host !== 'api.mercadopago.com') return { unavailable: true };
    const prefRes = await credentialedFetch(fetchImpl, prefUrl.toString(), { method: 'GET', headers }, MP_TIMEOUT_MS);
    if (!prefRes.ok) return { unavailable: true };
    const body = await readJsonLimited(prefRes);
    const elements = Array.isArray(body?.elements) ? body.elements : Array.isArray(body?.results) ? body.results : [];
    const found = elements.find((row) => row && row.id && allowedInitPoint(row.init_point));
    if (found) {
      if (typeof found.live_mode !== 'boolean' || !liveModeAllowed(mode, found.live_mode)) {
        return { rejected: true };
      }
      return { preference: { id: String(found.id), initPoint: found.init_point } };
    }
  } catch {
    return { unavailable: true };
  }
  return {};
}

function allowedInitPoint(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && INIT_POINT_HOSTS.has(parsed.host);
  } catch {
    return false;
  }
}

async function checkCheckoutRateLimit(env, request, now = Date.now()) {
  const ns = env.RATE_LIMIT_DO;
  if (!ns || typeof ns.idFromName !== 'function' || typeof ns.get !== 'function') {
    return { unavailable: true };
  }
  const limit = intFromEnv(env.PAY_CHECKOUT_RATE_LIMIT, DEFAULT_CHECKOUT_RATE_LIMIT);
  const windowSec = intFromEnv(env.PAY_CHECKOUT_RATE_WINDOW_SEC, DEFAULT_CHECKOUT_RATE_WINDOW_SEC, 60);
  const identity = rateLimitIdentity(trustedClientIp(request));
  const key = `rl:paycheckout:${await hashIp(identity)}`;
  try {
    const stub = ns.get(ns.idFromName(RATE_LIMIT_DO_NAME));
    const result = await stub.increment({ key, limit, windowSec, nowMs: now });
    if (result?.limited) return { limited: true, retryAfter: result.retryAfter };
    return { limited: false };
  } catch {
    console.warn('[pay] rate-limit unavailable');
    return { unavailable: true };
  }
}

export function handlePayConfig(env, cors, request) {
  return json({ enabled: paymentsEnabled(env, request) }, 200, cors);
}

export function paymentsDisabledResponse(cors) {
  return json({ ok: false, error: 'payments_disabled' }, 503, cors);
}

export async function handlePayCheckout(request, env, cors, deps = {}) {
  if (!strictAllowedOrigin(request, env)) {
    return json({ ok: false, error: 'forbidden_origin' }, 403, cors);
  }
  const auth = await requireAdmin(request, env, cors);
  if (auth.error) return auth.error;

  if (!paymentsEnabled(env, request)) return paymentsDisabledResponse(cors);
  if (missingCheckoutConfig(env, request)) {
    return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    const error = parsed.status === 413 ? 'payload_too_large' : 'invalid_request';
    return json({ ok: false, error }, parsed.status, cors);
  }
  const body = parsed.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ ok: false, error: 'invalid_request' }, 400, cors);
  }
  if (clientSentPrice(body)) {
    return json({ ok: false, error: 'invalid_request' }, 400, cors);
  }
  const orderId = typeof body.orderId === 'string' ? body.orderId : '';
  if (!ORDER_ID_RE.test(orderId)) {
    return json({ ok: false, error: 'invalid_request' }, 400, cors);
  }

  const rl = await checkCheckoutRateLimit(env, request);
  if (rl.unavailable) return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  if (rl.limited) {
    return json({ ok: false, error: 'rate_limited' }, 429, {
      ...cors,
      'Retry-After': String(rl.retryAfter || 1),
    });
  }

  const fetchImpl = deps.fetch ?? fetch;
  const account = await verifyMerchantAccount(env, fetchImpl, { timeoutMs: MP_TIMEOUT_MS });
  if (!account.ok) {
    return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  }

  const ledger = payLedgerStub(env);
  if (!ledger) return json({ ok: false, error: 'payments_not_configured' }, 503, cors);

  const now = Date.now();
  let reserved;
  try {
    reserved = await ledger.reserveCheckout({
      orderId,
      amount: WEB_PYMES.unit_price,
      currencyId: WEB_PYMES.currency_id,
      nowMs: now,
    });
  } catch {
    console.warn('[pay] ledger unavailable');
    return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  }

  if (reserved.outcome === 'reused') {
    return json(
      {
        ok: true,
        reused: true,
        orderId,
        externalReference: reserved.order.externalReference,
        ref: reserved.order.externalReference,
        initPoint: reserved.order.initPoint,
        init_point: reserved.order.initPoint,
        amount: WEB_PYMES.unit_price,
        currencyId: WEB_PYMES.currency_id,
      },
      200,
      cors
    );
  }
  if (reserved.outcome === 'in_progress') {
    return json({ ok: false, error: 'in_progress', orderId }, 409, cors);
  }
  if (reserved.outcome === 'paid') {
    return json({ ok: false, error: 'already_paid', orderId }, 409, cors);
  }

  const order = reserved.order;
  const expiresAt = now + PREFERENCE_TTL_MS;

  const recovered = await recoverExistingCharge(fetchImpl, env, request, order.externalReference);
  if (recovered.unavailable) {
    try {
      await ledger.markUnknown({ orderId, nowMs: Date.now() });
    } catch {
      /* el reintento conserva la referencia */
    }
    return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  }
  if (recovered.rejected) {
    try {
      await ledger.markUnknown({ orderId, nowMs: Date.now() });
    } catch {
      /* no se reutiliza una preferencia de otro modo */
    }
    return json({ ok: false, error: 'payment_provider_error' }, 502, cors);
  }
  if (recovered.paid) {
    try {
      await ledger.markPaid({ orderId, paymentId: recovered.paymentId, nowMs: Date.now() });
    } catch {
      /* el 409 igual evita crear otra preferencia */
    }
    return json({ ok: false, error: 'already_paid', orderId }, 409, cors);
  }
  if (recovered.preference) {
    try {
      await ledger.completePreference({
        orderId,
        preferenceId: recovered.preference.id,
        initPoint: recovered.preference.initPoint,
        expiresAt,
        nowMs: Date.now(),
      });
    } catch {
      return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
    }
    return json(
      {
        ok: true,
        reused: true,
        orderId,
        externalReference: order.externalReference,
        ref: order.externalReference,
        initPoint: recovered.preference.initPoint,
        init_point: recovered.preference.initPoint,
        amount: WEB_PYMES.unit_price,
        currencyId: WEB_PYMES.currency_id,
      },
      200,
      cors
    );
  }

  const payload = {
    items: [
      {
        id: WEB_PYMES.id,
        title: WEB_PYMES.title,
        quantity: WEB_PYMES.quantity,
        currency_id: WEB_PYMES.currency_id,
        unit_price: WEB_PYMES.unit_price,
      },
    ],
    external_reference: order.externalReference,
    back_urls: backUrlsFor(order.externalReference),
    auto_return: 'approved',
    notification_url: PAY_NOTIFICATION_URL,
    expires: true,
    expiration_date_to: new Date(expiresAt).toISOString(),
  };

  let res;
  try {
    res = await credentialedFetch(
      fetchImpl,
      MP_PREFERENCES_URL,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + env.MP_ACCESS_TOKEN,
          'Content-Type': 'application/json',
          // TODO (sandbox): comprobar con evidencia si MP respeta X-Idempotency-Key en preferencias.
          'X-Idempotency-Key': `vn-pay:${orderId}`,
        },
        body: JSON.stringify(payload),
      },
      MP_TIMEOUT_MS
    );
  } catch (err) {
    try {
      if (isTimeoutError(err)) {
        await ledger.markUnknown({ orderId, nowMs: Date.now() });
      } else {
        await ledger.failCheckout({ orderId, nowMs: Date.now() });
      }
    } catch {
      /* el reintento conserva la referencia si quedó unknown o failed */
    }
    return json({ ok: false, error: 'payment_provider_error' }, 502, cors);
  }

  if (isRedirectStatus(res.status) || !res.ok) {
    try {
      await ledger.failCheckout({ orderId, nowMs: Date.now() });
    } catch {
      /* el reintento reserva de nuevo */
    }
    return json({ ok: false, error: 'payment_provider_error' }, 502, cors);
  }

  let pref;
  try {
    pref = await readJsonLimited(res);
  } catch (err) {
    try {
      if (isTimeoutError(err)) {
        await ledger.markUnknown({ orderId, nowMs: Date.now() });
      } else {
        await ledger.failCheckout({ orderId, nowMs: Date.now() });
      }
    } catch {
      /* el reintento conserva la referencia si quedó unknown o failed */
    }
    return json({ ok: false, error: 'payment_provider_error' }, 502, cors);
  }

  const mode = readPaymentsMode(env, request);
  if (typeof pref?.live_mode !== 'boolean' || !liveModeAllowed(mode, pref.live_mode)) {
    try {
      await ledger.failCheckout({ orderId, nowMs: Date.now() });
    } catch {
      /* no se reutiliza una preferencia de otro modo */
    }
    return json({ ok: false, error: 'payment_provider_error' }, 502, cors);
  }
  if (!pref?.id || !allowedInitPoint(pref.init_point)) {
    try {
      await ledger.failCheckout({ orderId, nowMs: Date.now() });
    } catch {
      /* respuesta inválida */
    }
    return json({ ok: false, error: 'payment_provider_error' }, 502, cors);
  }

  try {
    const saved = await ledger.completePreference({
      orderId,
      preferenceId: String(pref.id),
      initPoint: pref.init_point,
      expiresAt,
      nowMs: Date.now(),
    });
    if (!saved || saved.status !== 'preference_created') {
      return json({ ok: false, error: 'already_paid', orderId }, 409, cors);
    }
  } catch {
    console.warn('[pay] ledger save failed');
    return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  }

  return json(
    {
      ok: true,
      reused: false,
      orderId,
      externalReference: order.externalReference,
      ref: order.externalReference,
      initPoint: pref.init_point,
      init_point: pref.init_point,
      amount: WEB_PYMES.unit_price,
      currencyId: WEB_PYMES.currency_id,
    },
    200,
    cors
  );
}
