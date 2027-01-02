/**
 * PR B · webhook Mercado Pago. Fetch mockeado, fixtures ficticios, sin red ni llaves reales.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { hmacSha256Hex, buildMpManifest } from '../lib/mp-signature.js';
import { makePayLedger } from './pay-ledger-mock.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';

const ORIGIN = 'https://vientonorte.io';
const WHSEC = 'mp_webhook_fixture_only';
const TOKEN = 'APP_USR_fixture_token_only';
const COLLECTOR = '123456789';
const REF = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PAYMENT_ID = '987654321';
const REQUEST_ID = 'bb56a2f1-6aae-46ac-982e-9dcd3581d08e';
const ctx = { waitUntil() {} };

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
  };
}

function makeEnv(extra = {}) {
  const env = {
    ALLOWED_ORIGIN: ORIGIN,
    ADMIN_KV: makeKv(),
    PAYMENTS_MODE: 'test',
    MP_WEBHOOK_SECRET: WHSEC,
    MP_ACCESS_TOKEN: TOKEN,
    MP_EXPECTED_COLLECTOR_ID: COLLECTOR,
    PAY_LEDGER: makePayLedger(),
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) attachRateLimitDo(env);
  if (env.PAY_LEDGER && typeof env.PAY_LEDGER.get === 'function' && !extra.PAY_LEDGER) {
    env.PAY_LEDGER.get().seedOrder({ externalReference: REF, amount: 30000, currencyId: 'CLP' });
    env.PAY_LEDGER.state.getCalls = 0;
  }
  return env;
}

function orderOf(env) {
  return env.PAY_LEDGER.snapshot().orders[0];
}

function paymentBody(over = {}) {
  return {
    id: PAYMENT_ID,
    status: 'approved',
    status_detail: 'accredited',
    transaction_amount: 30000,
    currency_id: 'CLP',
    external_reference: REF,
    collector_id: Number(COLLECTOR),
    live_mode: false,
    date_last_updated: '2027-01-02T00:00:00.000Z',
    payer: { email: 'pagador@example.test', first_name: 'Nombre', identification: { number: '11111111-1' } },
    ...over,
  };
}

function mockMp(payment = paymentBody(), { status = 200, redirect = false, hangBody = false } = {}) {
  return vi.fn(async (url, init) => {
    const href = typeof url === 'url' ? url : String(url);
    if (redirect) {
      return new Response(null, { status: 302, headers: { Location: 'https://evil.example.test/steal' } });
    }
    if (!href.startsWith('https://api.mercadopago.com/v1/payments/')) {
      throw new Error('host inesperado');
    }
    expect(init.redirect).toBe('manual');
    expect(init.headers.Authorization).toBe('Bearer ' + TOKEN);
    if (hangBody) {
      return new Response(
        new ReadableStream({
          start() {},
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify(payment), { status, headers: { 'Content-Type': 'application/json' } });
  });
}

async function signedRequest({
  paymentId = PAYMENT_ID,
  ts = String(Date.now()),
  secret = WHSEC,
  requestId = REQUEST_ID,
  tamper = false,
  body,
  notificationId,
  query = '',
  headers = {},
} = {}) {
  const payload = body ?? {
    action: 'payment.updated',
    type: 'payment',
    live_mode: false,
    data: { id: paymentId },
    id: notificationId ?? 'notif-' + paymentId,
  };
  const manifest = buildMpManifest({ dataId: paymentId, requestId, ts });
  let v1 = await hmacSha256Hex(secret, manifest);
  if (tamper) v1 = v1.replace(/^./, v1[0] === 'a' ? 'b' : 'a');
  const url = `https://contact.vientonorte.io/api/pay/mp/webhook?data.id=${encodeURIComponent(paymentId)}&type=payment${query}`;
  return new Request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-signature': `ts=${ts},v1=${v1}`,
      'x-request-id': requestId,
      ...headers,
    },
    body: JSON.stringify(payload),
  });
}

describe('POST /api/pay/mp/webhook', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('firma valida + approved coincidente marca pagado', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    const res = await worker.fetch(await signedRequest(), env, ctx);
    expect(res.status).toBe(200);
    expect(orderOf(env)).toMatchObject({ status: 'paid' });
  });

  it('firma invalida, header ausente y ts no numerico responden 401 sin llamar a MP ni al DO', async () => {
    const env = makeEnv();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect((await worker.fetch(await signedRequest({ tamper: true }), env, ctx)).status).toBe(401);
    const noHeader = new Request('https://contact.vientonorte.io/api/pay/mp/webhook?data.id=' + PAYMENT_ID + '&type=payment', {
      method: 'POST',
      body: '{}',
    });
    expect((await worker.fetch(noHeader, env, ctx)).status).toBe(401);
    const badTs = await signedRequest();
    const bad = new Request(badTs.url, {
      method: 'POST',
      headers: { 'x-signature': 'ts=abc,v1=' + 'a'.repeat(64), 'x-request-id': REQUEST_ID },
      body: await badTs.text(),
    });
    expect((await worker.fetch(bad, env, ctx)).status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(env.PAY_LEDGER.state.getCalls).toBe(0);
    expect(env.PAY_LEDGER.state.applyCalls).toBe(0);
    expect(env.ADMIN_KV.get).not.toHaveBeenCalled();
  });

  it('sin MP_WEBHOOK_SECRET responde 503', async () => {
    const env = makeEnv({ MP_WEBHOOK_SECRET: undefined });
    vi.stubGlobal('fetch', vi.fn());
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(503);
  });

  it('IPN sin firma no marca el pago', async () => {
    const env = makeEnv();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const req = new Request('https://contact.vientonorte.io/api/pay/mp/webhook?topic=payment&id=' + PAYMENT_ID, {
      method: 'POST',
      body: '{}',
    });
    expect((await worker.fetch(req, env, ctx)).status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('data.id repetido o distinto del cuerpo responde 400 sin MP', async () => {
    const env = makeEnv();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const dup = await signedRequest({ query: '&data.id=' + PAYMENT_ID });
    expect((await worker.fetch(dup, env, ctx)).status).toBe(400);
    const mismatch = await signedRequest({
      body: { type: 'payment', data: { id: '111' }, id: 'n1', live_mode: false },
    });
    expect((await worker.fetch(mismatch, env, ctx)).status).toBe(400);
    const alpha = await signedRequest({ paymentId: 'ORDABC' });
    expect((await worker.fetch(alpha, env, ctx)).status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('acepta ts de 10 y 13 digitos; ts futuro fuera de 5 min es 401', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    const sec = String(Math.floor(Date.now() / 1000));
    expect((await worker.fetch(await signedRequest({ ts: sec }), env, ctx)).status).toBe(200);

    const env2 = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    const future = String(Date.now() + 10 * 60 * 1000);
    expect((await worker.fetch(await signedRequest({ ts: future }), env2, ctx)).status).toBe(401);
  });

  it('modo off con firma valida responde 503 y no marca', async () => {
    const env = makeEnv({ PAYMENTS_MODE: 'off' });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('monto o moneda distintos no marcan pagado', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody({ transaction_amount: 29999 })));
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(200);
    expect(orderOf(env).status).not.toBe('paid');
    expect(orderOf(env).status).toBe('mismatch');

    const env2 = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody({ currency_id: 'USD' })));
    expect((await worker.fetch(await signedRequest({ requestId: REQUEST_ID + '2' }), env2, ctx)).status).toBe(200);
    expect(orderOf(env2).status).not.toBe('paid');
  });

  it('replay responde 200 sin segundo efecto', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    const req1 = await signedRequest();
    expect((await worker.fetch(req1, env, ctx)).status).toBe(200);
    const req2 = await signedRequest();
    const second = await worker.fetch(req2, env, ctx);
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ duplicate: true });
    expect(orderOf(env).status).toBe('paid');
  });

  it('dos avisos simultaneos producen un solo efecto', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    const [a, b] = await Promise.all([
      worker.fetch(await signedRequest({ requestId: 'req-a' }), env, ctx),
      worker.fetch(await signedRequest({ requestId: 'req-b' }), env, ctx),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 200]);
    expect(orderOf(env)).toMatchObject({ status: 'paid' });
  });

  it.each(['refunded', 'charged_back', 'in_mediation'])(
    'pagado + %s queda en needs_review y conserva el payment_id',
    async (mpStatus) => {
      const env = makeEnv();
      vi.stubGlobal('fetch', mockMp());
      await worker.fetch(await signedRequest(), env, ctx);
      expect(orderOf(env)).toMatchObject({ status: 'paid', paymentId: PAYMENT_ID });
      vi.stubGlobal(
        'fetch',
        mockMp(paymentBody({ status: mpStatus, date_last_updated: '2027-01-02T03:00:00.000Z' }))
      );
      expect(
        (await worker.fetch(await signedRequest({ requestId: 'review-' + mpStatus, notificationId: 'n-' + mpStatus }), env, ctx))
          .status
      ).toBe(200);
      expect(orderOf(env)).toMatchObject({ status: 'needs_review', paymentId: PAYMENT_ID });
    }
  );

  it('un approved posterior no borra needs_review', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    await worker.fetch(await signedRequest(), env, ctx);
    vi.stubGlobal('fetch', mockMp(paymentBody({ status: 'refunded', date_last_updated: '2027-01-02T03:00:00.000Z' })));
    await worker.fetch(await signedRequest({ requestId: 'to-review', notificationId: 'n-review' }), env, ctx);
    vi.stubGlobal('fetch', mockMp(paymentBody({ status: 'approved', date_last_updated: '2027-01-02T04:00:00.000Z' })));
    await worker.fetch(await signedRequest({ requestId: 'approved-again', notificationId: 'n-approved-again' }), env, ctx);
    expect(orderOf(env)).toMatchObject({ status: 'needs_review', paymentId: PAYMENT_ID });
  });

  it('un pedido pagado no retrocede con pending posterior', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    await worker.fetch(await signedRequest(), env, ctx);
    vi.stubGlobal(
      'fetch',
      mockMp(paymentBody({ status: 'pending', date_last_updated: '2027-01-02T01:00:00.000Z' }))
    );
    await worker.fetch(await signedRequest({ requestId: 'later', notificationId: 'n-later' }), env, ctx);
    expect(orderOf(env).status).toBe('paid');
  });

  it('segundo pago approved marca duplicate_payment', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    await worker.fetch(await signedRequest(), env, ctx);
    vi.stubGlobal('fetch', mockMp(paymentBody({ id: '555', date_last_updated: '2027-01-02T02:00:00.000Z' })));
    await worker.fetch(await signedRequest({ paymentId: '555', requestId: 'dup-pay', notificationId: 'n-dup-pay' }), env, ctx);
    expect(orderOf(env).status).toBe('duplicate_payment');
  });

  it.each([
    ['pending', 'pending'],
    ['authorized', 'pending'],
    ['in_process', 'pending'],
    ['rejected', 'rejected'],
    ['cancelled', 'cancelled'],
    ['in_mediation', 'in_mediation'],
    ['refunded', 'refunded'],
    ['charged_back', 'charged_back'],
    ['weird_status', 'unknown'],
  ])('estado %s deja el pedido en %s y no pagado', async (mpStatus, orderStatus) => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody({ status: mpStatus })));
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(200);
    const order = orderOf(env);
    expect(order.status).not.toBe('paid');
    expect(order.status).toBe(orderStatus);
  });

  it('webhook sobre reserved vencido marca paid y conserva la external_reference', async () => {
    const env = makeEnv();
    const stub = env.PAY_LEDGER.get();
    stub.seedOrder({
      externalReference: REF,
      amount: 30000,
      currencyId: 'CLP',
      status: 'reserved',
    });
    const stored = env.PAY_LEDGER.orders.get('ord-fixture');
    stored.updatedAt = Date.now() - 31_000;
    stored.preferenceId = null;
    stored.initPoint = null;
    vi.stubGlobal('fetch', mockMp());
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(200);
    expect(orderOf(env)).toMatchObject({
      status: 'paid',
      paymentId: PAYMENT_ID,
      externalReference: REF,
    });
  });

  it('pedido unknown de checkout se puede marcar paid por el webhook', async () => {
    const env = makeEnv();
    env.PAY_LEDGER.get().seedOrder({
      externalReference: REF,
      amount: 30000,
      currencyId: 'CLP',
      status: 'unknown',
    });
    vi.stubGlobal('fetch', mockMp());
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(200);
    expect(orderOf(env)).toMatchObject({ status: 'paid', paymentId: PAYMENT_ID });
  });

  it('completePreference no pisa paid ni needs_review', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    await worker.fetch(await signedRequest(), env, ctx);
    const stub = env.PAY_LEDGER.get();
    const paid = orderOf(env);
    const afterPaid = stub.completePreference({
      orderId: paid.orderId,
      preferenceId: 'pref-late',
      initPoint: 'https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=pref-late',
      expiresAt: Date.now() + 60_000,
    });
    expect(afterPaid.status).toBe('paid');
    expect(orderOf(env).status).toBe('paid');

    vi.stubGlobal('fetch', mockMp(paymentBody({ status: 'refunded', date_last_updated: '2027-01-02T03:00:00.000Z' })));
    await worker.fetch(await signedRequest({ requestId: 'rev', notificationId: 'n-rev' }), env, ctx);
    const review = orderOf(env);
    const afterReview = stub.completePreference({
      orderId: review.orderId,
      preferenceId: 'pref-later',
      initPoint: 'https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=pref-later',
      expiresAt: Date.now() + 60_000,
    });
    expect(afterReview.status).toBe('needs_review');
    expect(orderOf(env).status).toBe('needs_review');
  });

  it('pedido pagado por webhook hace que reserveCheckout responda paid', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp());
    await worker.fetch(await signedRequest(), env, ctx);
    const reserved = env.PAY_LEDGER.get().reserveCheckout({
      orderId: orderOf(env).orderId,
      amount: 30000,
      currencyId: 'CLP',
    });
    expect(reserved.outcome).toBe('paid');
  });

  it('live_mode ausente o null en el pago no marca pagado', async () => {
    const env = makeEnv();
    const payment = paymentBody();
    delete payment.live_mode;
    vi.stubGlobal('fetch', mockMp(payment));
    await worker.fetch(await signedRequest(), env, ctx);
    expect(orderOf(env).status).not.toBe('paid');

    const env2 = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody({ live_mode: null })));
    await worker.fetch(await signedRequest({ requestId: REQUEST_ID + '-null' }), env2, ctx);
    expect(orderOf(env2).status).not.toBe('paid');
  });

  it('live_mode true en modo test no marca pagado', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody({ live_mode: true })));
    await worker.fetch(await signedRequest(), env, ctx);
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('collector distinto no marca pagado', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody({ collector_id: 1 })));
    await worker.fetch(await signedRequest(), env, ctx);
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('404 de GET /v1/payments/{id} responde 503 para que MP reintente', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody(), { status: 404 }));
    const res = await worker.fetch(await signedRequest(), env, ctx);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: 'unavailable' });
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('sin body.id de notificacion responde 400 y no usa x-request-id para el dedupe', async () => {
    const env = makeEnv();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await worker.fetch(
      await signedRequest({
        body: { action: 'payment.updated', type: 'payment', live_mode: false, data: { id: PAYMENT_ID } },
      }),
      env,
      ctx
    );
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('GET /api/pay/status de un pedido MP usa el modo de payments-mode.js', async () => {
    const env = makeEnv({ PAYMENTS_MODE: 'live' });
    env.PAY_LEDGER.get().seedOrder({
      externalReference: REF,
      amount: 30000,
      currencyId: 'CLP',
      status: 'paid',
    });
    const res = await worker.fetch(
      new Request('https://contact.vientonorte.io/api/pay/status?ref=' + REF, {
        headers: { Origin: ORIGIN, 'CF-Connecting-IP': '198.51.100.9' },
      }),
      env,
      ctx
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, status: 'paid', mode: 'live' });
  });

  it('fallo de consulta responde 503 sin cambiar estado', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', mockMp(paymentBody(), { status: 500 }));
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(503);
    expect(orderOf(env).status).not.toBe('paid');
  });

  it('3xx de MP se trata como error y no sigue Location', async () => {
    const env = makeEnv();
    const fetchSpy = mockMp(paymentBody(), { redirect: true });
    vi.stubGlobal('fetch', fetchSpy);
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(503);
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('evil.example.test'))).toBe(false);
  });

  it('tope de cuerpo por flujo aunque no venga Content-Length', async () => {
    const env = makeEnv();
    const big = 'x'.repeat(70 * 1024);
    const req = new Request('https://contact.vientonorte.io/api/pay/mp/webhook?data.id=' + PAYMENT_ID, {
      method: 'POST',
      headers: { 'x-signature': 'ts=1,v1=' + 'a'.repeat(64) },
      body: big,
    });
    expect((await worker.fetch(req, env, ctx)).status).toBe(413);
  });

  it('sin RATE_LIMIT_DO, tras firma valida responde 503 y no consulta MP', async () => {
    const env = makeEnv({ RATE_LIMIT_DO: undefined });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect((await worker.fetch(await signedRequest(), env, ctx)).status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('no guarda ni registra PII del pagador', async () => {
    const env = makeEnv();
    const logs = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation((msg) => logs.push(String(msg)));
    vi.stubGlobal('fetch', mockMp());
    await worker.fetch(await signedRequest(), env, ctx);
    const dumped = JSON.stringify(env.PAY_LEDGER.snapshot()) + logs.join('\n');
    expect(dumped).not.toContain('pagador@example.test');
    expect(dumped).not.toContain('11111111-1');
    expect(dumped).not.toContain('Nombre');
    warn.mockRestore();
  });
});
