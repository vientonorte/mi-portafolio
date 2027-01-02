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
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!String(url).startsWith('https://api.mercadopago.com/v1/payments/')) {
      throw new Error('fetch saliente no mockeado: ' + url);
    }
    return new Response(
      JSON.stringify({
        id: PAYMENT_ID,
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

async function signedWebhook({ requestId = REQUEST_ID, notificationId = 'notif-' + PAYMENT_ID } = {}) {
  const ts = String(Date.now());
  const manifest = buildMpManifest({ dataId: PAYMENT_ID, requestId, ts });
  const v1 = await hmacSha256Hex(WHSEC, manifest);
  return call('/api/pay/mp/webhook?data.id=' + PAYMENT_ID + '&type=payment', {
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
      data: { id: PAYMENT_ID },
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
