/**
 * R4 · Conciliación diaria Mercado Pago.
 *
 * Lectura sobre MP: GET /v1/payments/search (host fijo, credentialedFetch, timeout).
 * El reporte de liberaciones se cruza con un CSV (en sandbox se usa fixture simulado).
 * Sin PII del pagador: ids, montos y estados.
 *
 * Escribe el resumen en la tabla `reconciliations` de PayLedger. No marca pedidos
 * pagados: no llama markPaid ni completePreference.
 *
 * Cron: el handler `scheduled` existe, pero wrangler.toml no declara [triggers].
 * PAYMENTS_MODE=off impide el cron y también el POST admin.
 *
 * Un pago aprobado sobre unknown/needs_review queda como diferencia para revisión.
 * El compare-and-set de A (completePreference solo desde reserved|pending) no se toca.
 */
import { json, strictAllowedOrigin } from '../lib/cors.js';
import { requireAdmin } from '../lib/require-admin.js';
import { readJsonBody } from '../lib/read-json-body.js';
import { payLedgerStub } from '../lib/pay-ledger.js';
import { paymentsEnabled, readPaymentsMode, liveModeAllowed } from '../lib/payments-mode.js';
import { parseReleaseReportCsv } from '../lib/mp-release-csv.js';
import { credentialedFetch, isRedirectStatus, isTimeoutError, readJsonLimited } from '../lib/outbound.js';
import { RESERVED_TTL_MS } from '../durable/pay-ledger.js';
import { RATE_LIMIT_DO_NAME } from '../lib/rate-limit-do.js';
import { rateLimitIdentity, trustedClientIp } from '../lib/client-ip.js';

export const MP_TIMEOUT_MS = 8000;
export const MP_PAYMENTS_SEARCH_URL = 'https://api.mercadopago.com/v1/payments/search';
export const MP_API_HOST = 'api.mercadopago.com';
const SEARCH_LIMIT = 50;
const SEARCH_MAX_PAGES = 10;
const LOOKBACK_DAYS = 14;
const MAX_CSV_CHARS = 256 * 1024;
const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
const PAID_ORDER = new Set(['paid', 'pagado', 'approved']);
const DEFAULT_RECONCILE_RATE_LIMIT = 5;
const DEFAULT_RECONCILE_RATE_WINDOW_SEC = 600;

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

async function checkReconcileRateLimit(env, request, now = Date.now()) {
  const ns = env.RATE_LIMIT_DO;
  if (!ns || typeof ns.idFromName !== 'function' || typeof ns.get !== 'function') {
    return { unavailable: true };
  }
  const limit = intFromEnv(env.PAY_RECONCILE_RATE_LIMIT, DEFAULT_RECONCILE_RATE_LIMIT);
  const windowSec = intFromEnv(env.PAY_RECONCILE_RATE_WINDOW_SEC, DEFAULT_RECONCILE_RATE_WINDOW_SEC, 60);
  const identity = rateLimitIdentity(trustedClientIp(request));
  const key = `rl:payreconcile:${await hashIp(identity)}`;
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

function isPaidOrder(order) {
  return Boolean(order && PAID_ORDER.has(order.status));
}

function isReservedExpired(order, nowMs) {
  if (!order || order.status !== 'reserved') return false;
  const updatedAt = Number(order.updatedAt);
  return Number.isFinite(updatedAt) && nowMs - updatedAt > RESERVED_TTL_MS;
}

function utcDay(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function payoutSchedule(env) {
  const raw = String(env?.MP_PAYOUT_SCHEDULE ?? '10d').trim();
  return raw === 'instant' ? 'instant' : '10d';
}

/** Recorte sin PII de un pago de /v1/payments/search. */
export function sanitizeMpPayment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id == null ? '' : String(raw.id);
  if (!/^[0-9]{1,20}$/.test(id)) return null;
  return {
    paymentId: id,
    externalReference: typeof raw.external_reference === 'string' ? raw.external_reference : '',
    status: typeof raw.status === 'string' ? raw.status : '',
    amount: Number(raw.transaction_amount),
    currencyId: typeof raw.currency_id === 'string' ? raw.currency_id : '',
    liveMode: raw.live_mode === true ? true : raw.live_mode === false ? false : null,
    collectorId: raw.collector_id == null ? '' : String(raw.collector_id),
    dateApproved: typeof raw.date_approved === 'string' ? raw.date_approved : '',
    moneyReleaseDate: typeof raw.money_release_date === 'string' ? raw.money_release_date : '',
  };
}

function searchUrl({ offset, beginDate, endDate }) {
  const url = new URL(MP_PAYMENTS_SEARCH_URL);
  url.searchParams.set('sort', 'date_created');
  url.searchParams.set('criteria', 'desc');
  url.searchParams.set('range', 'date_created');
  url.searchParams.set('begin_date', beginDate);
  url.searchParams.set('end_date', endDate);
  url.searchParams.set('limit', String(SEARCH_LIMIT));
  url.searchParams.set('offset', String(offset));
  if (url.host !== MP_API_HOST) {
    throw new Error('bad-host');
  }
  return url;
}

export async function searchMpPayments(env, fetchImpl, { nowMs = Date.now() } = {}) {
  const token = env?.MP_ACCESS_TOKEN;
  if (!token) {
    const err = new Error('payments_not_configured');
    err.code = 'payments_not_configured';
    throw err;
  }
  const endDate = 'NOW';
  const beginDate = `NOW-${LOOKBACK_DAYS}DAYS`;
  const payments = [];
  for (let page = 0; page < SEARCH_MAX_PAGES; page += 1) {
    const offset = page * SEARCH_LIMIT;
    const url = searchUrl({ offset, beginDate, endDate });
    let res;
    try {
      res = await credentialedFetch(
        fetchImpl,
        url.toString(),
        {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + token },
        },
        MP_TIMEOUT_MS
      );
    } catch (err) {
      const wrapped = new Error(isTimeoutError(err) ? 'payment_provider_timeout' : 'payment_provider_error');
      wrapped.code = wrapped.message;
      throw wrapped;
    }
    if (isRedirectStatus(res.status) || !res.ok) {
      const wrapped = new Error('payment_provider_error');
      wrapped.code = 'payment_provider_error';
      throw wrapped;
    }
    let body;
    try {
      body = await readJsonLimited(res);
    } catch {
      const wrapped = new Error('payment_provider_error');
      wrapped.code = 'payment_provider_error';
      throw wrapped;
    }
    const results = Array.isArray(body?.results) ? body.results : [];
    for (const raw of results) {
      const clean = sanitizeMpPayment(raw);
      if (clean) payments.push(clean);
    }
    const total = Number(body?.paging?.total);
    if (results.length < SEARCH_LIMIT) break;
    if (Number.isFinite(total) && offset + results.length >= total) break;
  }
  return payments;
}

function isPendingRelease(payment, { schedule, releasedIds, nowMs }) {
  if (payment.status !== 'approved') return false;
  if (releasedIds.has(payment.paymentId)) return false;
  const releaseAt = Date.parse(payment.moneyReleaseDate);
  if (Number.isFinite(releaseAt) && releaseAt > nowMs) return true;
  if (schedule === '10d') {
    const approvedAt = Date.parse(payment.dateApproved);
    if (Number.isFinite(approvedAt) && nowMs - approvedAt < TEN_DAYS_MS) return true;
  }
  return false;
}

export function diffReconcile({ orders, payments, releases, schedule, nowMs, mode }) {
  const orderByRef = new Map();
  for (const order of orders || []) {
    if (order?.externalReference) orderByRef.set(order.externalReference, order);
  }

  const approvedByRef = new Map();
  for (const payment of payments || []) {
    if (payment.liveMode !== true && payment.liveMode !== false) continue;
    if (mode === 'test' || mode === 'live') {
      if (!liveModeAllowed(mode, payment.liveMode === true)) continue;
    }
    if (payment.status !== 'approved') continue;
    const list = approvedByRef.get(payment.externalReference) || [];
    list.push(payment);
    approvedByRef.set(payment.externalReference, list);
  }

  const differences = [];
  const pendingRelease = [];
  const releasedIds = new Set(
    (releases || [])
      .filter((row) => row.recordType === 'release' || row.recordType === 'payment' || !row.recordType)
      .map((row) => String(row.sourceId))
  );

  for (const payment of payments || []) {
    if (payment.liveMode !== true && payment.liveMode !== false) {
      differences.push({
        type: 'needs_review',
        paymentId: payment.paymentId,
        externalReference: payment.externalReference,
        amount: payment.amount,
        status: payment.status,
        liveMode: null,
        review: 'live_mode_missing',
      });
      continue;
    }
    if ((mode === 'test' || mode === 'live') && !liveModeAllowed(mode, payment.liveMode === true)) continue;
    if (payment.status !== 'approved') continue;

    const order = payment.externalReference ? orderByRef.get(payment.externalReference) : null;
    if (!order) {
      differences.push({
        type: 'mp_without_order',
        paymentId: payment.paymentId,
        externalReference: payment.externalReference,
        amount: payment.amount,
        status: payment.status,
      });
    } else if (Number(order.amount) !== Number(payment.amount)) {
      differences.push({
        type: 'amount_mismatch',
        paymentId: payment.paymentId,
        orderId: order.orderId,
        externalReference: payment.externalReference,
        orderAmount: Number(order.amount),
        paymentAmount: payment.amount,
        status: payment.status,
        orderStatus: order.status,
      });
    } else if (isReservedExpired(order, nowMs)) {
      // reserved vencido (TTL 30 s de A) con pago en MP: anomalía, no se marca paid.
      differences.push({
        type: 'reserved_expired',
        paymentId: payment.paymentId,
        orderId: order.orderId,
        externalReference: payment.externalReference,
        amount: payment.amount,
        status: payment.status,
        orderStatus: 'reserved',
      });
    } else if (!isPaidOrder(order)) {
      // Pago aprobado en MP y pedido aún no pagado (unknown, reserved, needs_review, …).
      // Solo se informa: la conciliación no marca paid ni pisa needs_review.
      differences.push({
        type: 'needs_review',
        paymentId: payment.paymentId,
        orderId: order.orderId,
        externalReference: payment.externalReference,
        amount: payment.amount,
        status: payment.status,
        orderStatus: order.status,
      });
    }

    const siblings = approvedByRef.get(payment.externalReference) || [];
    if (siblings.length > 1) {
      const already = differences.some(
        (d) => d.type === 'duplicate' && d.externalReference === payment.externalReference
      );
      if (!already) {
        differences.push({
          type: 'duplicate',
          externalReference: payment.externalReference,
          paymentIds: siblings.map((p) => p.paymentId),
          status: 'approved',
        });
      }
    }

    if (isPendingRelease(payment, { schedule, releasedIds, nowMs })) {
      pendingRelease.push({
        paymentId: payment.paymentId,
        externalReference: payment.externalReference,
        amount: payment.amount,
        dateApproved: payment.dateApproved,
        moneyReleaseDate: payment.moneyReleaseDate,
        status: payment.status,
      });
    }
  }

  for (const order of orders || []) {
    if (isReservedExpired(order, nowMs)) {
      const mpPay = (payments || []).find(
        (p) => p.externalReference && p.externalReference === order.externalReference
      );
      const already = differences.some(
        (d) => d.type === 'reserved_expired' && d.orderId === order.orderId
      );
      if (mpPay && !already) {
        differences.push({
          type: 'reserved_expired',
          paymentId: mpPay.paymentId,
          orderId: order.orderId,
          externalReference: order.externalReference,
          amount: mpPay.amount,
          status: mpPay.status,
          orderStatus: 'reserved',
        });
      }
    }
    if (order?.status === 'needs_review') {
      const already = differences.some(
        (d) => d.type === 'needs_review' && d.orderId === order.orderId
      );
      if (!already) {
        differences.push({
          type: 'needs_review',
          orderId: order.orderId,
          externalReference: order.externalReference,
          paymentId: order.paymentId || '',
          amount: Number(order.amount),
          orderStatus: 'needs_review',
        });
      }
    }
    if (order?.status === 'unknown') {
      const already = differences.some(
        (d) => (d.type === 'needs_review' || d.type === 'unknown') && d.orderId === order.orderId
      );
      if (!already) {
        differences.push({
          type: 'unknown',
          orderId: order.orderId,
          externalReference: order.externalReference,
          paymentId: order.paymentId || '',
          amount: Number(order.amount),
          orderStatus: 'unknown',
        });
      }
    }
  }

  for (const row of releases || []) {
    if (!row.sourceId) continue;
    const payment = (payments || []).find((p) => p.paymentId === String(row.sourceId));
    if (payment && row.grossAmount && Number(row.grossAmount) !== Number(payment.amount) && row.recordType !== 'refund') {
      differences.push({
        type: 'release_amount_mismatch',
        paymentId: payment.paymentId,
        sourceId: row.sourceId,
        paymentAmount: payment.amount,
        grossAmount: row.grossAmount,
        mpFeeAmount: row.mpFeeAmount,
        netCreditAmount: row.netCreditAmount,
        refundId: row.refundId || '',
      });
    }
  }

  return { differences, pendingRelease };
}

export async function runReconcile(env, { fetchImpl = fetch, csvText = '', nowMs = Date.now(), request } = {}) {
  const ledger = payLedgerStub(env);
  if (!ledger) {
    const err = new Error('payments_not_configured');
    err.code = 'payments_not_configured';
    throw err;
  }
  const mode = readPaymentsMode(env, request);
  const payments = await searchMpPayments(env, fetchImpl, { nowMs });
  const releases = parseReleaseReportCsv(csvText);
  let orders = [];
  try {
    orders = (await ledger.listOrders()) || [];
  } catch {
    const err = new Error('payments_not_configured');
    err.code = 'payments_not_configured';
    throw err;
  }

  const { differences, pendingRelease } = diffReconcile({
    orders,
    payments,
    releases,
    schedule: payoutSchedule(env),
    nowMs,
    mode: mode === 'off' ? 'test' : mode,
  });

  const reportId = `reconcile:${utcDay(nowMs)}:${mode}`;
  const summary = {
    reportId,
    date: utcDay(nowMs),
    mode,
    reviewed: payments.length,
    matched: payments.filter((p) => p.status === 'approved').length - differences.filter((d) => d.type === 'mp_without_order').length,
    differences,
    pendingRelease,
    releaseRows: releases.length,
  };

  try {
    await ledger.saveReconciliation({ reportId, summary, nowMs });
  } catch {
    const err = new Error('payments_not_configured');
    err.code = 'payments_not_configured';
    throw err;
  }

  return summary;
}

export async function handlePayReconcile(request, env, cors, deps = {}) {
  if (!strictAllowedOrigin(request, env)) return json({ ok: false, error: 'forbidden_origin' }, 403, cors);
  const auth = await requireAdmin(request, env, cors);
  if (auth.error) return auth.error;

  if (!paymentsEnabled(env, request)) {
    return json({ ok: false, error: 'payments_disabled' }, 503, cors);
  }

  if (!env?.MP_ACCESS_TOKEN || !payLedgerStub(env)) {
    return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  }

  let csvText = '';
  if (request.headers.get('Content-Type')?.includes('application/json')) {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      const error = parsed.status === 413 ? 'payload_too_large' : 'invalid_request';
      return json({ ok: false, error }, parsed.status, cors);
    }
    if (parsed.body && typeof parsed.body.csv === 'string') {
      if (parsed.body.csv.length > MAX_CSV_CHARS) {
        return json({ ok: false, error: 'payload_too_large' }, 413, cors);
      }
      csvText = parsed.body.csv;
    }
  }

  const rl = await checkReconcileRateLimit(env, request);
  if (rl.unavailable) return json({ ok: false, error: 'payments_not_configured' }, 503, cors);
  if (rl.limited) {
    return json({ ok: false, error: 'rate_limited' }, 429, {
      ...cors,
      'Retry-After': String(rl.retryAfter || 1),
    });
  }

  try {
    const summary = await runReconcile(env, {
      fetchImpl: deps.fetch ?? fetch,
      csvText,
      request,
    });
    return json({ ok: true, ...summary }, 200, cors);
  } catch (err) {
    const code = err?.code || 'payment_provider_error';
    const status = code === 'payments_not_configured' ? 503 : 502;
    console.warn('[pay] reconcile failed');
    return json({ ok: false, error: code === 'payments_not_configured' ? code : 'payment_provider_error' }, status, cors);
  }
}

/** Cron: no corre con PAYMENTS_MODE off. Sin [triggers] en wrangler.toml. */
export async function handlePayReconcileScheduled(env, deps = {}) {
  if (!paymentsEnabled(env)) return { skipped: true, reason: 'payments_off' };
  if (!env?.MP_ACCESS_TOKEN || !payLedgerStub(env)) return { skipped: true, reason: 'payments_not_configured' };
  try {
    const summary = await runReconcile(env, { fetchImpl: deps.fetch ?? fetch, csvText: '' });
    return { skipped: false, reportId: summary.reportId };
  } catch {
    console.warn('[pay] scheduled reconcile failed');
    return { skipped: false, error: 'payment_provider_error' };
  }
}
