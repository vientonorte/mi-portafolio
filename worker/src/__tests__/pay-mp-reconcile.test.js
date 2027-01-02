/**
 * R4 · Conciliación diaria Mercado Pago (sandbox).
 * Fetch mockeado. CSV simulado y ficticio. Sin PII ni secretos reales.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { createSessionCookie } from '../lib/session.js';
import { parseReleaseReportCsv } from '../lib/mp-release-csv.js';
import { MP_PAYMENTS_SEARCH_URL, MP_TIMEOUT_MS } from '../api/pay-reconcile.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';
import { attachPayLedger } from './pay-ledger-mock.js';

const ORIGIN = 'https://vientonorte.io';
const TOKEN = 'TEST-fixture-mp-token-only';
const COLLECTOR = '123456789';
const here = dirname(fileURLToPath(import.meta.url));
const CSV = readFileSync(resolve(here, 'fixtures/release-report-simulated.csv'), 'utf8');
const ctx = { waitUntil() {} };

const REF_OK = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const REF_MISMATCH = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const REF_REFUND = 'cccccccccccccccccccccccccccccccc';
const REF_PENDING = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const REF_ORPHAN = 'ffffffffffffffffffffffffffffffff';
const REF_DUP = 'dddddddddddddddddddddddddddddddd';

function makeEnv(extra = {}) {
  const env = {
    ALLOWED_ORIGIN: ORIGIN,
    SESSION_SECRET: 'session-fixture',
    PAYMENTS_MODE: 'test',
    MP_ACCESS_TOKEN: TOKEN,
    MP_WEBHOOK_SECRET: 'whsec-fixture-only',
    MP_EXPECTED_COLLECTOR_ID: COLLECTOR,
    MP_PAYOUT_SCHEDULE: '10d',
    PAY_RECONCILE_RATE_LIMIT: '5',
    PAY_RECONCILE_RATE_WINDOW_SEC: '600',
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) attachRateLimitDo(env);
  if (!Object.prototype.hasOwnProperty.call(extra, 'PAY_LEDGER')) attachPayLedger(env);
  return env;
}

async function adminCookie(env) {
  return (await createSessionCookie('vientonorte', env)).split(';')[0];
}

function reconcileReq(body, { origin = ORIGIN, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  return new Request('https://contact.vientonorte.io/api/admin/pay/mp/reconcile', {
    method: 'POST',
    headers,
    body: JSON.stringify(body ?? {}),
  });
}

function seedOrder(env, { orderId, ref, status, amount = 30000, paymentId = null, updatedAt }) {
  const ledger = env.PAY_LEDGER.get();
  ledger.reserveCheckout({ orderId, amount, currencyId: 'CLP', nowMs: Date.now() });
  return ledger.rebindOrderReference({ orderId, externalReference: ref, status, paymentId, amount, updatedAt });
}

function mpPayment(over = {}) {
  return {
    id: 1000000001,
    status: 'approved',
    status_detail: 'accredited',
    external_reference: REF_OK,
    transaction_amount: 30000,
    currency_id: 'CLP',
    live_mode: false,
    collector_id: Number(COLLECTOR),
    date_approved: '2026-12-20T10:00:00.000-03:00',
    money_release_date: '2026-12-30T10:00:00.000-03:00',
    payer: { email: 'pagador-no-debe-salir@example.test', first_name: 'NombreFalso' },
    ...over,
  };
}

function mpFetch(results, { status = 200, redirect = false, hang = false } = {}) {
  const calls = [];
  const impl = vi.fn(async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push({ url, init });
    if (hang) {
      return new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal.reason ?? new Error('aborted')));
      });
    }
    if (redirect) {
      return new Response(null, { status: 302, headers: { Location: 'https://evil.example.test/steal' } });
    }
    if (!String(url).startsWith('https://api.mercadopago.com/v1/payments/search')) {
      throw new Error('fetch no mockeado: ' + url);
    }
    return new Response(JSON.stringify({ paging: { total: results.length, limit: 50, offset: 0 }, results }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  impl.calls = calls;
  return impl;
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parser CSV de liberaciones · fixture simulado', () => {
  it('lee SOURCE_ID, EXTERNAL_REFERENCE, bruto, comisión, neto y devoluciones', () => {
    const rows = parseReleaseReportCsv(CSV);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      sourceId: '1000000001',
      externalReference: REF_OK,
      grossAmount: 30000,
      mpFeeAmount: -1139,
      netCreditAmount: 28861,
      refundId: '',
    });
    expect(rows[2]).toMatchObject({
      sourceId: '1000000003',
      recordType: 'refund',
      refundId: '9001',
    });
  });

  it('descarta columnas de PII y no copia el CSV crudo', () => {
    const withPii = CSV.replace(
      '2026-12-20T10:00:00.000-03:00,1000000001,aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa,release,payment,28861.00,0.00,30000.00,30000.00,-1139.00,0.00,0.00,0.00,0.00,1,visa,,',
      '2026-12-20T10:00:00.000-03:00,1000000001,aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa,release,payment,28861.00,0.00,30000.00,30000.00,-1139.00,0.00,0.00,0.00,0.00,1,visa,,pagador-no-debe-salir@example.test'
    );
    const rows = parseReleaseReportCsv(withPii);
    const blob = JSON.stringify(rows);
    expect(blob).not.toMatch(/pagador-no-debe-salir/);
    expect(blob).not.toMatch(/example\.test/);
    expect(rows[0].payerEmail).toBeUndefined();
  });
});

describe('POST /api/admin/pay/mp/reconcile', () => {
  it('exige sesión admin y Origin estricto', async () => {
    const env = makeEnv();
    const noAuth = await worker.fetch(reconcileReq({ csv: CSV }), env, ctx);
    expect(noAuth.status).toBe(401);

    const badOrigin = await worker.fetch(
      reconcileReq({ csv: CSV }, { origin: 'https://evil.example', cookie: await adminCookie(env) }),
      env,
      ctx
    );
    expect(badOrigin.status).toBe(403);
  });

  it('busca pagos con host fijo, credentialedFetch y timeout; no sigue 3xx', async () => {
    const env = makeEnv();
    const fetchMock = mpFetch([mpPayment()]);
    vi.stubGlobal('fetch', fetchMock);
    const res = await worker.fetch(reconcileReq({ csv: CSV }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalled();
    const call = fetchMock.calls[0];
    expect(call.url.startsWith(MP_PAYMENTS_SEARCH_URL)).toBe(true);
    expect(new URL(call.url).host).toBe('api.mercadopago.com');
    expect(call.init.redirect).toBe('manual');
    expect(call.init.signal).toBeInstanceOf(AbortSignal);
    expect(MP_TIMEOUT_MS).toBe(8000);
    expect(call.init.headers.Authorization).toBe('Bearer ' + TOKEN);

    const redirected = mpFetch([], { redirect: true });
    vi.stubGlobal('fetch', redirected);
    const fail = await worker.fetch(reconcileReq({ csv: CSV }, { cookie: await adminCookie(env) }), env, ctx);
    expect(fail.status).toBe(502);
    expect(redirected.calls.every((c) => !String(c.url).includes('evil.example'))).toBe(true);
  });

  it('detecta pago en MP sin pedido, monto distinto y duplicados', async () => {
    const env = makeEnv();
    seedOrder(env, { orderId: 'orderok00000001', ref: REF_OK, status: 'paid', paymentId: '1000000001' });
    seedOrder(env, { orderId: 'ordermis0000001', ref: REF_MISMATCH, status: 'paid', paymentId: '1000000002' });
    seedOrder(env, { orderId: 'orderdup0000001', ref: REF_DUP, status: 'paid', paymentId: '1000000004' });

    const fetchMock = mpFetch([
      mpPayment(),
      mpPayment({ id: 1000000002, external_reference: REF_MISMATCH, transaction_amount: 26000 }),
      mpPayment({ id: 1000000099, external_reference: REF_ORPHAN, transaction_amount: 30000 }),
      mpPayment({ id: 1000000004, external_reference: REF_DUP }),
      mpPayment({ id: 1000000005, external_reference: REF_DUP }),
    ]);
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(reconcileReq({ csv: CSV }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    const types = body.differences.map((d) => d.type).sort();
    expect(types).toContain('mp_without_order');
    expect(types).toContain('amount_mismatch');
    expect(types).toContain('duplicate');
    expect(body.differences.find((d) => d.type === 'mp_without_order').paymentId).toBe('1000000099');
    expect(body.differences.find((d) => d.type === 'amount_mismatch').externalReference).toBe(REF_MISMATCH);
  });

  it('lista pendientes de liberación y no las marca como diferencia antes del plazo', async () => {
    const env = makeEnv({ MP_PAYOUT_SCHEDULE: '10d' });
    seedOrder(env, { orderId: 'orderpend000001', ref: REF_PENDING, status: 'paid', paymentId: '1000000010' });
    const approvedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const fetchMock = mpFetch([
      mpPayment({
        id: 1000000010,
        external_reference: REF_PENDING,
        date_approved: approvedAt,
        money_release_date: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    ]);
    vi.stubGlobal('fetch', fetchMock);
    const res = await worker.fetch(reconcileReq({ csv: '' }, { cookie: await adminCookie(env) }), env, ctx);
    const body = await res.json();
    expect(body.pendingRelease).toEqual(
      expect.arrayContaining([expect.objectContaining({ paymentId: '1000000010', externalReference: REF_PENDING })])
    );
    expect(body.differences.filter((d) => d.paymentId === '1000000010')).toHaveLength(0);
  });

  it('el informe no contiene PII del pagador', async () => {
    const env = makeEnv();
    seedOrder(env, { orderId: 'orderok00000001', ref: REF_OK, status: 'paid', paymentId: '1000000001' });
    vi.stubGlobal('fetch', mpFetch([mpPayment()]));
    const res = await worker.fetch(reconcileReq({ csv: CSV }, { cookie: await adminCookie(env) }), env, ctx);
    const text = await res.text();
    expect(text).not.toMatch(/pagador-no-debe-salir/);
    expect(text).not.toMatch(/NombreFalso/);
    expect(text).not.toMatch(/payer/);
    expect(text).not.toMatch(/example\.test/);
    const logs = [...console.warn.mock.calls, ...console.error.mock.calls, ...console.log.mock.calls]
      .flat()
      .map(String)
      .join('\n');
    expect(logs).not.toMatch(/pagador-no-debe-salir/);
    expect(logs).not.toMatch(/TEST-fixture-mp-token-only/);
  });

  it('repetir la conciliación no duplica efectos', async () => {
    const env = makeEnv();
    seedOrder(env, { orderId: 'orderok00000001', ref: REF_OK, status: 'paid', paymentId: '1000000001' });
    vi.stubGlobal('fetch', mpFetch([mpPayment()]));
    const cookie = await adminCookie(env);
    const first = await (await worker.fetch(reconcileReq({ csv: CSV }, { cookie }), env, ctx)).json();
    const second = await (await worker.fetch(reconcileReq({ csv: CSV }, { cookie }), env, ctx)).json();
    expect(second.reportId).toBe(first.reportId);
    expect(second.differences).toEqual(first.differences);
    const stored = env.PAY_LEDGER.get().listReconciliations();
    expect(stored).toHaveLength(1);
  });

  it('unknown con pago aprobado queda needs_review y no se marca paid', async () => {
    const env = makeEnv();
    seedOrder(env, { orderId: 'orderunk0000001', ref: REF_OK, status: 'unknown', paymentId: null });
    const ledger = env.PAY_LEDGER.get();
    const markPaid = vi.spyOn(ledger, 'markPaid');
    const completePreference = vi.spyOn(ledger, 'completePreference');
    vi.stubGlobal('fetch', mpFetch([mpPayment()]));
    const res = await worker.fetch(reconcileReq({ csv: '' }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.differences).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'needs_review', orderId: 'orderunk0000001', orderStatus: 'unknown' }),
      ])
    );
    expect(ledger.getOrder({ orderId: 'orderunk0000001' }).status).toBe('unknown');
    expect(markPaid).not.toHaveBeenCalled();
    expect(completePreference).not.toHaveBeenCalled();
  });

  it('needs_review se informa y completePreference no lo pisa', async () => {
    const env = makeEnv();
    seedOrder(env, { orderId: 'orderrev0000001', ref: REF_OK, status: 'needs_review', paymentId: null });
    const ledger = env.PAY_LEDGER.get();
    vi.stubGlobal('fetch', mpFetch([mpPayment()]));
    const res = await worker.fetch(reconcileReq({ csv: '' }, { cookie: await adminCookie(env) }), env, ctx);
    const body = await res.json();
    expect(body.differences).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'needs_review', orderId: 'orderrev0000001', orderStatus: 'needs_review' }),
      ])
    );
    const after = ledger.completePreference({
      orderId: 'orderrev0000001',
      preferenceId: 'pref_x',
      initPoint: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_x',
      expiresAt: Date.now() + 1000,
      nowMs: Date.now(),
    });
    expect(after.status).toBe('needs_review');
    expect(ledger.getOrder({ orderId: 'orderrev0000001' }).status).toBe('needs_review');
  });

  it('reserved vencido con pago en MP se reporta como anomalia y no se marca paid', async () => {
    const env = makeEnv();
    seedOrder(env, {
      orderId: 'orderres0000001',
      ref: REF_OK,
      status: 'reserved',
      paymentId: null,
      updatedAt: Date.now() - 31_000,
    });
    const ledger = env.PAY_LEDGER.get();
    const markPaid = vi.spyOn(ledger, 'markPaid');
    vi.stubGlobal('fetch', mpFetch([mpPayment()]));
    const res = await worker.fetch(reconcileReq({ csv: '' }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.differences).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'reserved_expired',
          orderId: 'orderres0000001',
          paymentId: '1000000001',
          orderStatus: 'reserved',
        }),
      ])
    );
    expect(ledger.getOrder({ orderId: 'orderres0000001' }).status).toBe('reserved');
    expect(markPaid).not.toHaveBeenCalled();
  });

  it('live_mode ausente o null se marca para revision y no se trata como false', async () => {
    const env = makeEnv({ PAYMENTS_MODE: 'test' });
    seedOrder(env, { orderId: 'orderok00000001', ref: REF_OK, status: 'paid', paymentId: '1000000001' });
    const missing = mpPayment();
    delete missing.live_mode;
    const nulled = mpPayment({ id: 1000000002, live_mode: null });
    vi.stubGlobal('fetch', mpFetch([missing, nulled]));
    const res = await worker.fetch(reconcileReq({ csv: '' }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    const flagged = body.differences.filter((d) => d.review === 'live_mode_missing');
    expect(flagged.map((d) => d.paymentId).sort()).toEqual(['1000000001', '1000000002']);
    expect(flagged.every((d) => d.type === 'needs_review' && d.liveMode === null)).toBe(true);
    expect(body.pendingRelease).toHaveLength(0);
  });

  it('al superar el límite del DO responde 429 y no llama a payments/search', async () => {
    const env = makeEnv({ PAY_RECONCILE_RATE_LIMIT: '1' });
    const fetchMock = mpFetch([mpPayment()]);
    vi.stubGlobal('fetch', fetchMock);
    const cookie = await adminCookie(env);
    const first = await worker.fetch(reconcileReq({ csv: '' }, { cookie }), env, ctx);
    expect(first.status).toBe(200);
    const callsAfterFirst = fetchMock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    const second = await worker.fetch(reconcileReq({ csv: '' }, { cookie }), env, ctx);
    expect(second.status).toBe(429);
    expect((await second.json()).error).toBe('rate_limited');
    expect(fetchMock.calls).toHaveLength(callsAfterFirst);
  });

  it('con PAYMENTS_MODE=off el POST admin responde sin ejecutar ni escribir reconciliations', async () => {
    const env = makeEnv({ PAYMENTS_MODE: 'off' });
    const fetchMock = mpFetch([mpPayment()]);
    vi.stubGlobal('fetch', fetchMock);
    const res = await worker.fetch(reconcileReq({ csv: CSV }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('payments_disabled');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(env.PAY_LEDGER.get().listReconciliations()).toHaveLength(0);
  });

  it('una respuesta de payments/search mayor a 64 KiB se corta por stream y no se concilia', async () => {
    const env = makeEnv();
    let pulled = 0;
    const chunk = new Uint8Array(16 * 1024);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input) => {
        const url = typeof input === 'string' ? input : input.url;
        if (!String(url).startsWith('https://api.mercadopago.com/v1/payments/search')) {
          throw new Error('fetch no mockeado: ' + url);
        }
        const stream = new ReadableStream({
          pull(controller) {
            pulled += 1;
            controller.enqueue(chunk);
            if (pulled >= 20) controller.close();
          },
        });
        return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/json' } });
      })
    );
    const res = await worker.fetch(reconcileReq({ csv: '' }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(502);
    expect(pulled).toBeLessThan(20);
    expect(pulled * chunk.byteLength).toBeGreaterThan(64 * 1024);
    expect(env.PAY_LEDGER.get().listReconciliations()).toHaveLength(0);
  });

  it('solo lectura sobre MP: ninguna llamada POST a la API de pagos o reportes', async () => {
    const env = makeEnv();
    const fetchMock = mpFetch([mpPayment()]);
    vi.stubGlobal('fetch', fetchMock);
    await worker.fetch(reconcileReq({ csv: CSV }, { cookie: await adminCookie(env) }), env, ctx);
    for (const call of fetchMock.calls) {
      expect(String(call.init.method || 'GET').toUpperCase()).toBe('GET');
      expect(call.url).toMatch(/^https:\/\/api\.mercadopago\.com\/v1\/payments\/search/);
    }
  });
});

describe('scheduled · PAYMENTS_MODE off no corre', () => {
  it('con modo off no llama a Mercado Pago', async () => {
    const env = makeEnv({ PAYMENTS_MODE: 'off' });
    const fetchMock = mpFetch([mpPayment()]);
    vi.stubGlobal('fetch', fetchMock);
    await worker.scheduled({ cron: '0 12 * * *' }, env, ctx);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('wrangler.toml no declara cron activo; PAYMENTS_MODE sigue off', () => {
    const toml = readFileSync(resolve(here, '../../wrangler.toml'), 'utf8');
    expect(toml).not.toMatch(/\[triggers\]/);
    expect(toml).not.toMatch(/crons\s*=/);
    expect(toml).toMatch(/PAYMENTS_MODE\s*=\s*"off"/);
  });
});
