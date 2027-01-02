/**
 * PR A · PayLedger real en Miniflare.
 * Timeout conserva external_reference; pedido pagado responde 409.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:test';
import { call, ORIGIN } from './helpers.js';
import { createSessionCookie } from '../../src/lib/session.js';
import { PAY_LEDGER_NAME } from '../../src/lib/pay-ledger.js';

const TOKEN = 'TEST-fixture-mp-token-only';
const COLLECTOR = '123456789';
const ORDER = 'orderwebpyme0001';

function payEnv(extra = {}) {
  return {
    SESSION_SECRET: 'session-fixture',
    PAYMENTS_MODE: 'test',
    MP_ACCESS_TOKEN: TOKEN,
    MP_WEBHOOK_SECRET: 'whsec-fixture-only',
    MP_EXPECTED_COLLECTOR_ID: COLLECTOR,
    PAY_CHECKOUT_RATE_LIMIT: '20',
    ...extra,
  };
}

async function adminCookie() {
  return (await createSessionCookie('vientonorte', { SESSION_SECRET: 'session-fixture' })).split(';')[0];
}

function ledger() {
  return env.PAY_LEDGER.get(env.PAY_LEDGER.idFromName(PAY_LEDGER_NAME));
}

function mockMp({ timeoutFirstPreference = false, preferenceOnSearch = null } = {}) {
  let preferenceCalls = 0;
  const calls = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const url = String(typeof input === 'string' ? input : input.url);
    calls.push({ url, init });
    if (url.includes('/users/me')) {
      return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
    }
    if (url.includes('/v1/payments/search')) {
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    if (url.includes('/checkout/preferences/search')) {
      return new Response(JSON.stringify({ elements: preferenceOnSearch ? [preferenceOnSearch] : [] }), { status: 200 });
    }
    if (url.includes('/checkout/preferences')) {
      preferenceCalls += 1;
      if (timeoutFirstPreference && preferenceCalls === 1) {
        const err = new Error('timeout');
        err.name = 'TimeoutError';
        throw err;
      }
      return new Response(
        JSON.stringify({
          id: 'pref_miniflare',
          init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_miniflare',
          live_mode: false,
        }),
        { status: 201 }
      );
    }
    throw new Error('fetch saliente no mockeado: ' + url);
  });
  return {
    calls,
    preferenceCalls: () => preferenceCalls,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PR A · PayLedger real', () => {
  it('timeout de preferences conserva la referencia y el reintento no crea otra', async () => {
    const mp = mockMp({ timeoutFirstPreference: true });
    const cookie = await adminCookie();
    const first = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: ORDER },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(first.status).toBe(502);
    const afterTimeout = await ledger().getOrder({ orderId: ORDER });
    expect(afterTimeout.status).toBe('unknown');
    const ref = afterTimeout.externalReference;

    const second = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: ORDER },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(second.status).toBe(200);
    const body = await second.json();
    expect(body.externalReference).toBe(ref);
    expect(mp.preferenceCalls()).toBe(2);
    expect(mp.calls.some((c) => c.url.includes('/v1/payments/search'))).toBe(true);
  });

  it('si la búsqueda encuentra la preferencia, el reintento la reutiliza', async () => {
    mockMp({
      timeoutFirstPreference: true,
      preferenceOnSearch: {
        id: 'pref_recovered',
        init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_recovered',
        live_mode: false,
      },
    });
    const cookie = await adminCookie();
    await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: 'orderwebpyme0002' },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    const retry = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: 'orderwebpyme0002' },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(retry.status).toBe(200);
    const body = await retry.json();
    expect(body.reused).toBe(true);
    expect(body.initPoint).toContain('pref_recovered');
  });

  it('pedido pagado responde 409 sin crear preferencia nueva', async () => {
    const mp = mockMp();
    const cookie = await adminCookie();
    const created = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: 'orderwebpyme0003' },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(created.status).toBe(200);
    await ledger().markPaid({ orderId: 'orderwebpyme0003', paymentId: '99', nowMs: Date.now() });
    const again = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: 'orderwebpyme0003' },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(again.status).toBe(409);
    expect((await again.json()).error).toBe('already_paid');
    expect(mp.preferenceCalls()).toBe(1);
  });

  it('rechaza live_mode ausente en la preferencia', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
      }
      if (url.includes('/v1/payments/search') || url.includes('/checkout/preferences/search')) {
        return new Response(JSON.stringify({ results: [], elements: [] }), { status: 200 });
      }
      if (url.includes('/checkout/preferences')) {
        return new Response(
          JSON.stringify({
            id: 'pref_nolive',
            init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_nolive',
          }),
          { status: 201 }
        );
      }
      throw new Error('fetch saliente no mockeado: ' + url);
    });
    const cookie = await adminCookie();
    const res = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: 'orderwebpyme0004' },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('payment_provider_error');
  });

  it('completePreference no pisa un pedido paid ni needs_review', async () => {
    mockMp();
    const cookie = await adminCookie();
    const created = await call('/api/pay/checkout', {
      method: 'POST',
      body: { orderId: 'orderwebpyme0005' },
      headers: { Cookie: cookie },
      envOverrides: payEnv(),
    });
    expect(created.status).toBe(200);
    const before = await ledger().getOrder({ orderId: 'orderwebpyme0005' });
    await ledger().markPaid({ orderId: 'orderwebpyme0005', paymentId: '77', nowMs: Date.now() });
    const afterPaid = await ledger().completePreference({
      orderId: 'orderwebpyme0005',
      preferenceId: 'pref_overwrite',
      initPoint: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_overwrite',
      expiresAt: Date.now() + 1000,
      nowMs: Date.now(),
    });
    expect(afterPaid.status).toBe('paid');
    expect(afterPaid.preferenceId).toBe(before.preferenceId);

    await ledger().reserveCheckout({
      orderId: 'orderwebpyme0006',
      amount: 30000,
      currencyId: 'CLP',
      nowMs: Date.now(),
    });
    await ledger().markNeedsReview({ orderId: 'orderwebpyme0006', nowMs: Date.now() });
    const afterReview = await ledger().completePreference({
      orderId: 'orderwebpyme0006',
      preferenceId: 'pref_review',
      initPoint: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_review',
      expiresAt: Date.now() + 1000,
      nowMs: Date.now(),
    });
    expect(afterReview.status).toBe('needs_review');
    expect(afterReview.preferenceId).toBeNull();
  });

  it.each(['needs_review', 'refunded', 'charged_back', 'in_mediation'])(
    'PayLedger real: %s responde 409 y conserva la referencia',
    async (status) => {
      const mp = mockMp();
      const cookie = await adminCookie();
      const orderId = 'orderblock' + status.replace(/_/g, '');
      const created = await call('/api/pay/checkout', {
        method: 'POST',
        body: { orderId },
        headers: { Cookie: cookie },
        envOverrides: payEnv(),
      });
      expect(created.status).toBe(200);
      const before = await ledger().getOrder({ orderId });
      if (status === 'needs_review') {
        await ledger().markNeedsReview({ orderId, paymentId: 'pay_' + status, nowMs: Date.now() });
      } else {
        await ledger().setOrderStatus({ orderId, status, paymentId: null, nowMs: Date.now() });
      }
      const again = await call('/api/pay/checkout', {
        method: 'POST',
        body: { orderId },
        headers: { Cookie: cookie },
        envOverrides: payEnv(),
      });
      expect(again.status).toBe(409);
      const after = await ledger().getOrder({ orderId });
      expect(after.externalReference).toBe(before.externalReference);
      expect(after.status).toBe(status);
      if (status === 'needs_review') expect(after.paymentId).toBe('pay_needs_review');
      expect(mp.preferenceCalls()).toBe(1);
    }
  );

  it('PayLedger real: reserved vencido se reintenta con la misma referencia', async () => {
    const reserved = await ledger().reserveCheckout({
      orderId: 'orderreservedttl01',
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000,
    });
    const justBefore = await ledger().reserveCheckout({
      orderId: 'orderreservedttl01',
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000 + 30_000 - 1,
    });
    expect(justBefore.outcome).toBe('in_progress');
    const atLimit = await ledger().reserveCheckout({
      orderId: 'orderreservedttl01',
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000 + 30_000,
    });
    expect(atLimit.outcome).toBe('in_progress');
    const justAfter = await ledger().reserveCheckout({
      orderId: 'orderreservedttl01',
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000 + 30_000 + 1,
    });
    expect(justAfter.outcome).toBe('creating');
    expect(justAfter.order.externalReference).toBe(reserved.order.externalReference);
  });

  it('GET /api/pay/return responde 200 y no marca pagado', async () => {
    const res = await call('/api/pay/return?outcome=success&ref=aabbccddeeff00112233445566778899', {
      origin: null,
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(/no confirma el pago/i);
  });
});
