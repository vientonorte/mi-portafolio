/**
 * PR B · webhook Mercado Pago contra el PayLedger real en Miniflare.
 * Sin red: el GET a /v1/payments/{id} se mockea. Secretos solo de fixture.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:test';
import { buildMpManifest, hmacSha256Hex } from '../../src/lib/mp-signature.js';
import { PAY_LEDGER_NAME } from '../../src/lib/pay-ledger.js';
import { BASE, ORIGIN, call } from './helpers.js';

const WHSEC = 'mp_webhook_fixture_only';
const TOKEN = 'APP_USR_fixture_token_only';
const COLLECTOR = '123456789';
const PAYMENT_ID = '987654321';
const REQUEST_ID = 'bb56a2f1-6aae-46ac-982e-9dcd3581d08e';

function ledger() {
  return env.PAY_LEDGER.get(env.PAY_LEDGER.idFromName(PAY_LEDGER_NAME));
}

function payEnv() {
  return {
    PAYMENTS_MODE: 'test',
    MP_WEBHOOK_SECRET: WHSEC,
    MP_ACCESS_TOKEN: TOKEN,
    MP_EXPECTED_COLLECTOR_ID: COLLECTOR,
  };
}

async function seedOrder() {
  const stub = ledger();
  const reserved = await stub.reserveCheckout({
    orderId: 'ord-mp-int-' + PAYMENT_ID,
    amount: 30000,
    currencyId: 'CLP',
  });
  await stub.completePreference({
    orderId: reserved.order.orderId,
    preferenceId: 'pref-int',
    initPoint: 'https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=pref-int',
    expiresAt: Date.now() + 60_000,
  });
  return reserved.order.externalReference;
}

function mockPayment(externalReference, over = {}) {
  const paymentId = over.id || PAYMENT_ID;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!String(url).startsWith('https://api.mercadopago.com/v1/payments/')) {
      throw new Error('fetch saliente no mockeado: ' + url);
    }
    return new Response(
      JSON.stringify({
        id: paymentId,
        status: 'approved',
        status_detail: 'accredited',
        transaction_amount: 30000,
        currency_id: 'CLP',
        external_reference: externalReference,
        collector_id: Number(COLLECTOR),
        live_mode: false,
        date_last_updated: '2027-01-02T00:00:00.000Z',
        ...over,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });
}

async function signedWebhook({
  requestId = REQUEST_ID,
  notificationId = 'notif-' + PAYMENT_ID,
  paymentId = PAYMENT_ID,
} = {}) {
  const ts = String(Date.now());
  const manifest = buildMpManifest({ dataId: paymentId, requestId, ts });
  const v1 = await hmacSha256Hex(WHSEC, manifest);
  return call('/api/pay/mp/webhook?data.id=' + paymentId + '&type=payment', {
    method: 'POST',
    origin: null,
    headers: {
      'x-signature': `ts=${ts},v1=${v1}`,
      'x-request-id': requestId,
    },
    body: {
      action: 'payment.updated',
      type: 'payment',
      live_mode: false,
      data: { id: paymentId },
      id: notificationId,
    },
    envOverrides: payEnv(),
  });
}

describe('webhook MP con PayLedger real', () => {
  afterEach(() => vi.restoreAllMocks());

  it('approved coincidente marca paid en el DO y el replay no duplica', async () => {
    const ref = await seedOrder();
    mockPayment(ref);
    const first = await signedWebhook();
    expect(first.status).toBe(200);
    const order = await ledger().getOrderByReference({ externalReference: ref });
    expect(order).toMatchObject({ status: 'paid', paymentId: PAYMENT_ID });

    const replay = await signedWebhook();
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ duplicate: true });
    const again = await ledger().getOrderByReference({ externalReference: ref });
    expect(again.status).toBe('paid');
  });

  it('refunded despues de paid deja needs_review y approved posterior no lo borra', async () => {
    const ref = await seedOrder();
    mockPayment(ref);
    expect((await signedWebhook({ notificationId: 'n-paid' })).status).toBe(200);

    mockPayment(ref, { status: 'refunded', date_last_updated: '2027-01-02T03:00:00.000Z' });
    expect((await signedWebhook({ requestId: REQUEST_ID + '-r', notificationId: 'n-refund' })).status).toBe(200);
    expect(await ledger().getOrderByReference({ externalReference: ref })).toMatchObject({
      status: 'needs_review',
      paymentId: PAYMENT_ID,
    });

    mockPayment(ref, { status: 'approved', date_last_updated: '2027-01-02T04:00:00.000Z' });
    expect((await signedWebhook({ requestId: REQUEST_ID + '-a', notificationId: 'n-again' })).status).toBe(200);
    expect(await ledger().getOrderByReference({ externalReference: ref })).toMatchObject({
      status: 'needs_review',
      paymentId: PAYMENT_ID,
    });
  });

  it('webhook sobre reserved sin preferencia marca paid y conserva la referencia', async () => {
    const stub = ledger();
    const reserved = await stub.reserveCheckout({
      orderId: 'ord-mp-reserved',
      amount: 30000,
      currencyId: 'CLP',
    });
    expect(reserved.order.status).toBe('reserved');
    const ref = reserved.order.externalReference;
    const paymentId = '555000333';
    mockPayment(ref, { id: paymentId });
    expect((await signedWebhook({ notificationId: 'n-reserved', paymentId })).status).toBe(200);
    expect(await stub.getOrderByReference({ externalReference: ref })).toMatchObject({
      status: 'paid',
      paymentId,
      externalReference: ref,
    });
  });

  it('unknown se marca paid y completePreference no pisa paid ni needs_review', async () => {
    const stub = ledger();
    const reserved = await stub.reserveCheckout({
      orderId: 'ord-mp-unknown',
      amount: 30000,
      currencyId: 'CLP',
    });
    const unknown = await stub.markUnknown({ orderId: reserved.order.orderId });
    expect(unknown.status).toBe('unknown');
    const ref = reserved.order.externalReference;
    const paymentId = '555000111';
    mockPayment(ref, { id: paymentId });
    const paidRes = await signedWebhook({ notificationId: 'n-unknown', paymentId });
    expect(paidRes.status).toBe(200);
    expect(await stub.getOrderByReference({ externalReference: ref })).toMatchObject({
      status: 'paid',
      paymentId,
    });

    const afterPaid = await stub.completePreference({
      orderId: reserved.order.orderId,
      preferenceId: 'pref-late',
      initPoint: 'https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=pref-late',
      expiresAt: Date.now() + 60_000,
    });
    expect(afterPaid.status).toBe('paid');

    const again = await stub.reserveCheckout({
      orderId: reserved.order.orderId,
      amount: 30000,
      currencyId: 'CLP',
    });
    expect(again.outcome).toBe('paid');
  });

  it('live_mode ausente en el pago no marca paid en el DO', async () => {
    const stub = ledger();
    const reserved = await stub.reserveCheckout({
      orderId: 'ord-mp-live-null',
      amount: 30000,
      currencyId: 'CLP',
    });
    await stub.completePreference({
      orderId: reserved.order.orderId,
      preferenceId: 'pref-live',
      initPoint: 'https://sandbox.mercadopago.cl/checkout/v1/redirect?pref_id=pref-live',
      expiresAt: Date.now() + 60_000,
    });
    const ref = reserved.order.externalReference;
    const paymentId = '555000222';
    mockPayment(ref, { id: paymentId, live_mode: null });
    expect((await signedWebhook({ notificationId: 'n-live-null', paymentId })).status).toBe(200);
    const order = await ledger().getOrderByReference({ externalReference: ref });
    expect(order.status).not.toBe('paid');
  });

  it('status de un pedido MP informa el modo de payments-mode', async () => {
    const ref = await seedOrder();
    const res = await call('/api/pay/status?ref=' + ref, {
      origin: ORIGIN,
      envOverrides: { PAYMENTS_MODE: 'live' },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, mode: 'live' });
  });
});
