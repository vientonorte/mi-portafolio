/**
 * POST /api/pay/mp/webhook — notificaciones Webhooks de Mercado Pago (Checkout Pro).
 *
 * Orden fail-closed:
 * 1. Tope de cuerpo por flujo (también sin Content-Length).
 * 2. Sin MP_WEBHOOK_SECRET → 503, sin procesar.
 * 3. data.id del query: ^[0-9]{1,20}$; duplicado o distinto del cuerpo → 400, sin MP.
 * 4. Firma x-signature. Antes de validarla no se toca DO, KV ni MP.
 * 5. IPN (topic/id) o firma ausente: nunca marca un pago.
 * 6. PAYMENTS_MODE off + firma válida → 503, sin marcar.
 * 7. GET https://api.mercadopago.com/v1/payments/{id} como fuente de verdad.
 * 8. Pagado solo si approved y coinciden collector, monto del pedido, CLP,
 *    external_reference y live_mode.
 * 9. Idempotencia atómica en PayLedger. Replay → 200 sin efectos nuevos.
 *
 * Sin PII del pagador en logs ni en el DO.
 * TODO sandbox: unidad de ts, re-firma de reintentos, X-Idempotency-Key, test_user.
 */

import { checkPayWebhookRateLimit } from '../lib/antibot.js';
import { json } from '../lib/cors.js';
import {
  credentialedFetch,
  isRedirectStatus,
  isTimeoutError,
} from '../lib/outbound.js';
import {
  liveModeAllowed,
  readExpectedCollectorId,
  readPaymentsMode,
} from '../lib/payments-mode.js';
import { payLedgerStub } from '../lib/pay-ledger.js';
import { MP_PAYMENT_ID_RE, verifyMpSignature } from '../lib/mp-signature.js';

export const MAX_MP_WEBHOOK_BYTES = 64 * 1024;
export const MAX_MP_PAYMENT_BYTES = 64 * 1024;
export const MP_PAYMENT_TIMEOUT_MS = 8000;
export const MP_API_ORIGIN = 'https://api.mercadopago.com';
export const MP_API_HOST = 'api.mercadopago.com';

const GENERIC_UNAUTHORIZED = { ok: false, error: 'unauthorized' };
const GENERIC_UNAVAILABLE = { ok: false, error: 'unavailable' };
const GENERIC_DISABLED = { ok: false, error: 'payments_disabled' };

const REVIEW_STATUSES = new Set(['in_mediation', 'refunded', 'charged_back']);
const PENDING_STATUSES = new Set(['pending', 'authorized', 'in_process']);
const CLOSED_UNPAID_STATUSES = new Set(['rejected', 'cancelled']);

async function readBodyBytes(request, maxBytes) {
  const declaredHeader = request.headers.get('Content-Length');
  if (declaredHeader != null && declaredHeader !== '') {
    const declared = Number(declaredHeader);
    if (Number.isFinite(declared) && declared > maxBytes) return null;
  }
  if (!request.body) {
    const buf = new Uint8Array(await request.arrayBuffer());
    return buf.byteLength > maxBytes ? null : buf;
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      total += chunk.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* el flujo se corta al superar el tope */
        }
        return null;
      }
      chunks.push(chunk);
    }
  } catch {
    return new Uint8Array();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function queryDataIds(url) {
  return url.searchParams.getAll('data.id');
}

function notificationIdOf(body, requestId, paymentId) {
  if (body && (typeof body.id === 'string' || typeof body.id === 'number')) {
    return String(body.id).slice(0, 128);
  }
  if (requestId) return String(requestId).slice(0, 128);
  return `pay:${paymentId}`;
}

function paymentUrl(paymentId) {
  const url = new URL(`/v1/payments/${paymentId}`, MP_API_ORIGIN);
  if (url.protocol !== 'https:' || url.host !== MP_API_HOST) return null;
  if (url.pathname !== `/v1/payments/${paymentId}`) return null;
  return url;
}

async function readLimitedJson(res, maxBytes, timeoutMs) {
  const started = Date.now();
  const reader = res.body && typeof res.body.getReader === 'function' ? res.body.getReader() : null;
  if (!reader) {
    const text = await res.text();
    if (text.length > maxBytes) throw new Error('too_large');
    return JSON.parse(text);
  }
  const chunks = [];
  let total = 0;
  while (true) {
    if (Date.now() - started > timeoutMs) {
      try {
        await reader.cancel();
      } catch {
        /* timeout de lectura */
      }
      const err = new Error('timeout');
      err.name = 'TimeoutError';
      throw err;
    }
    const { done, value } = await Promise.race([
      reader.read(),
      new Promise((_, reject) => {
        const left = Math.max(1, timeoutMs - (Date.now() - started));
        setTimeout(() => {
          const err = new Error('timeout');
          err.name = 'TimeoutError';
          reject(err);
        }, left);
      }),
    ]);
    if (done) break;
    const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
    total += chunk.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        /* tope de respuesta */
      }
      throw new Error('too_large');
    }
    chunks.push(chunk);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(out));
}

async function fetchPayment(env, paymentId, deps) {
  const url = paymentUrl(paymentId);
  if (!url) return { ok: false, retry: true };
  const fetchImpl = deps.fetch ?? fetch;
  let res;
  try {
    res = await credentialedFetch(
      fetchImpl,
      url.toString(),
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
      },
      MP_PAYMENT_TIMEOUT_MS
    );
  } catch (err) {
    console.warn(JSON.stringify({ evt: 'mp_payment_fetch_failed', reason: isTimeoutError(err) ? 'timeout' : 'network' }));
    return { ok: false, retry: true };
  }
  if (isRedirectStatus(res.status)) {
    console.warn(JSON.stringify({ evt: 'mp_payment_fetch_failed', reason: 'redirect' }));
    return { ok: false, retry: true };
  }
  if (res.status === 404) return { ok: false, missing: true };
  if (!res.ok) {
    console.warn(JSON.stringify({ evt: 'mp_payment_fetch_failed', reason: 'http' }));
    return { ok: false, retry: true };
  }
  try {
    const payment = await readLimitedJson(res, MAX_MP_PAYMENT_BYTES, MP_PAYMENT_TIMEOUT_MS);
    return { ok: true, payment };
  } catch (err) {
    console.warn(JSON.stringify({ evt: 'mp_payment_fetch_failed', reason: isTimeoutError(err) ? 'timeout' : 'body' }));
    return { ok: false, retry: true };
  }
}

function amountEquals(got, expected) {
  return typeof got === 'number' && Number.isFinite(got) && got === expected;
}

function collectorEquals(got, expected) {
  if (expected == null || expected === '') return false;
  if (got == null) return false;
  return String(got) === String(expected);
}

export function classifyPayment(payment, order, env, request) {
  const mode = readPaymentsMode(env, request);
  const collector = readExpectedCollectorId(env);
  const status = typeof payment?.status === 'string' ? payment.status : '';
  const amountOk = amountEquals(payment?.transaction_amount, order.amount);
  const currencyOk = payment?.currency_id === 'CLP';
  const refOk = payment?.external_reference === order.externalReference;
  const collectorOk = collectorEquals(payment?.collector_id, collector);
  const liveOk = liveModeAllowed(mode, payment?.live_mode);
  const checksPass = amountOk && currencyOk && refOk && collectorOk && liveOk;

  if (status === 'approved' && checksPass) {
    return { kind: 'approved', paid: true, review: false, mismatch: false };
  }
  if (status === 'approved' && !checksPass) {
    return { kind: 'mismatch', paid: false, review: true, mismatch: true };
  }
  if (PENDING_STATUSES.has(status)) {
    return { kind: status, paid: false, review: false, mismatch: !checksPass };
  }
  if (CLOSED_UNPAID_STATUSES.has(status)) {
    return { kind: status, paid: false, review: false, mismatch: !checksPass };
  }
  if (REVIEW_STATUSES.has(status)) {
    return { kind: status, paid: false, review: true, mismatch: !checksPass };
  }
  return { kind: 'unknown', paid: false, review: true, mismatch: false };
}

function sanitizedPaymentRecord(payment, classified) {
  return {
    paymentId: String(payment.id),
    status: typeof payment.status === 'string' ? payment.status : 'unknown',
    statusDetail: typeof payment.status_detail === 'string' ? payment.status_detail.slice(0, 64) : null,
    amount: typeof payment.transaction_amount === 'number' ? payment.transaction_amount : null,
    currency: typeof payment.currency_id === 'string' ? payment.currency_id : null,
    externalReference: typeof payment.external_reference === 'string' ? payment.external_reference : null,
    collectorId: payment.collector_id == null ? null : String(payment.collector_id),
    liveMode: payment.live_mode === true,
    dateLastUpdated: typeof payment.date_last_updated === 'string' ? payment.date_last_updated : null,
    kind: classified.kind,
    review: classified.review,
    mismatch: classified.mismatch,
  };
}

export async function handleMpWebhook(request, env, deps = {}) {
  const bytes = await readBodyBytes(request, MAX_MP_WEBHOOK_BYTES);
  if (bytes === null) return json({ ok: false, error: 'payload_too_large' }, 413);

  if (!env.MP_WEBHOOK_SECRET) {
    return json(GENERIC_UNAVAILABLE, 503);
  }

  const url = new URL(request.url);
  const topic = url.searchParams.get('topic');
  const ipnId = url.searchParams.get('id');
  const dataIds = queryDataIds(url);
  const xSignature = request.headers.get('x-signature');
  const xRequestId = request.headers.get('x-request-id');

  if ((topic || ipnId) && !xSignature) {
    return json(GENERIC_UNAUTHORIZED, 401);
  }
  if (dataIds.length > 1) return json({ ok: false, error: 'invalid_request' }, 400);
  const dataId = dataIds[0] || '';
  if (dataId && !MP_PAYMENT_ID_RE.test(dataId)) {
    return json({ ok: false, error: 'invalid_request' }, 400);
  }

  if (!xRequestId) return json(GENERIC_UNAUTHORIZED, 401);

  const verdict = await verifyMpSignature({
    xSignature,
    xRequestId,
    dataId,
    secret: env.MP_WEBHOOK_SECRET,
    now: deps.now ?? Date.now(),
  });
  if (!verdict.ok) return json(GENERIC_UNAUTHORIZED, 401);

  const webhookRl = await checkPayWebhookRateLimit(env, request, deps.now ?? Date.now());
  if (webhookRl.unavailable) return json(GENERIC_UNAVAILABLE, 503);
  if (webhookRl.limited) {
    return json({ ok: false, error: 'rate_limited' }, 429, { 'Retry-After': String(webhookRl.retryAfter || 60) });
  }

  let body = null;
  if (bytes.byteLength) {
    try {
      body = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return json({ ok: false, error: 'invalid_request' }, 400);
    }
  }

  const bodyId = body?.data?.id != null ? String(body.data.id) : '';
  if (bodyId && bodyId !== dataId) {
    return json({ ok: false, error: 'invalid_request' }, 400);
  }
  if (!dataId || !MP_PAYMENT_ID_RE.test(dataId)) {
    return json({ ok: false, error: 'invalid_request' }, 400);
  }

  const type = url.searchParams.get('type') || body?.type || '';
  if (type && type !== 'payment') {
    return json({ ok: true, ignored: true }, 200);
  }

  const mode = readPaymentsMode(env, request);
  if (mode === 'off') {
    return json(GENERIC_DISABLED, 503);
  }

  const ledger = payLedgerStub(env);
  if (!env.MP_ACCESS_TOKEN || !readExpectedCollectorId(env) || !ledger) {
    return json(GENERIC_UNAVAILABLE, 503);
  }

  if (body && Object.prototype.hasOwnProperty.call(body, 'live_mode')) {
    if (!liveModeAllowed(mode, body.live_mode)) {
      return json({ ok: true, ignored: true }, 200);
    }
  }

  const fetched = await fetchPayment(env, dataId, deps);
  if (fetched.missing) {
    console.warn(JSON.stringify({ evt: 'mp_payment_missing' }));
    return json({ ok: true, ignored: true }, 200);
  }
  if (!fetched.ok) return json(GENERIC_UNAVAILABLE, 503);

  const payment = fetched.payment || {};
  if (String(payment.id) !== String(dataId)) {
    return json(GENERIC_UNAVAILABLE, 503);
  }

  const ref = typeof payment.external_reference === 'string' ? payment.external_reference : '';
  let order;
  try {
    order = ref ? await ledger.getOrderByReference({ externalReference: ref }) : null;
  } catch {
    return json(GENERIC_UNAVAILABLE, 503);
  }
  if (!order) {
    console.warn(JSON.stringify({ evt: 'mp_order_not_found' }));
    return json(GENERIC_UNAVAILABLE, 503);
  }

  const classified = classifyPayment(payment, order, env, request);
  const record = sanitizedPaymentRecord(payment, classified);
  const notificationId = notificationIdOf(body, xRequestId, dataId);

  let applied;
  try {
    applied = await ledger.applyWebhookPayment({
      notificationId,
      paymentId: String(dataId),
      externalReference: order.externalReference,
      classified,
      record,
      dateLastUpdated: record.dateLastUpdated,
    });
  } catch {
    console.warn(JSON.stringify({ evt: 'mp_ledger_write_failed' }));
    return json(GENERIC_UNAVAILABLE, 503);
  }

  if (!applied || applied.missing) return json(GENERIC_UNAVAILABLE, 503);
  if (applied.duplicate) return json({ ok: true, duplicate: true }, 200);
  return json({ ok: true, received: true }, 200);
}
