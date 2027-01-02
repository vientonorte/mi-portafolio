/**
 * PR A · Mercado Pago Checkout Pro (sandbox).
 * Condiciones Hackdr: precio en servidor, checkout solo admin, URLs fijas,
 * reserva atómica, guard off, 503 si falta config, fetch mockeado.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { createSessionCookie } from '../lib/session.js';
import {
  paymentsEnabled,
  readExpectedCollectorId,
  readPaymentsMode,
  resetAccountCacheForTests,
} from '../lib/payments-mode.js';
import { WEB_PYMES } from '../lib/pay-catalog.js';
import { MAX_PUBLIC_BODY_BYTES } from '../lib/read-json-body.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';
import { attachPayLedger } from './pay-ledger-mock.js';

const ORIGIN = 'https://vientonorte.io';
const TOKEN = 'TEST-fixture-mp-token-only';
const WHSEC = 'whsec-fixture-only';
const COLLECTOR = '123456789';
const ORDER = 'orderwebpyme0001';
const here = dirname(fileURLToPath(import.meta.url));
const ctx = { waitUntil() {} };

function makeEnv(extra = {}) {
  const env = {
    ALLOWED_ORIGIN: ORIGIN,
    SESSION_SECRET: 'session-fixture',
    PAYMENTS_MODE: 'test',
    MP_ACCESS_TOKEN: TOKEN,
    MP_WEBHOOK_SECRET: WHSEC,
    MP_EXPECTED_COLLECTOR_ID: COLLECTOR,
    PAY_CHECKOUT_RATE_LIMIT: '5',
    PAY_CHECKOUT_RATE_WINDOW_SEC: '600',
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) attachRateLimitDo(env);
  if (!Object.prototype.hasOwnProperty.call(extra, 'PAY_LEDGER')) attachPayLedger(env);
  return env;
}

async function adminCookie(env) {
  return (await createSessionCookie('vientonorte', env)).split(';')[0];
}

function checkoutReq(body, { origin = ORIGIN, ip = '203.0.113.80', cookie, headers = {} } = {}) {
  const h = {
    'Content-Type': 'application/json',
    'CF-Connecting-IP': ip,
    ...headers,
  };
  if (origin) h.Origin = origin;
  if (cookie) h.Cookie = cookie;
  return new Request('https://contact.vientonorte.io/api/pay/checkout', {
    method: 'POST',
    headers: h,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function mpFetch({ collectorId = COLLECTOR, liveMode = false, preferenceId = 'pref_fixture_1' } = {}) {
  const calls = [];
  const impl = vi.fn(async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    if (String(url).includes('/users/me')) {
      return new Response(JSON.stringify({ id: Number(collectorId), tags: ['test_user'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (String(url).includes('/checkout/preferences/search')) {
      return new Response(JSON.stringify({ elements: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (String(url).includes('/checkout/preferences')) {
      const payload = {
        id: preferenceId,
        init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=' + preferenceId,
      };
      if (liveMode !== undefined) payload.live_mode = liveMode;
      return new Response(JSON.stringify(payload), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (String(url).includes('/v1/payments/search')) {
      return new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error('fetch no mockeado: ' + url);
  });
  impl.calls = calls;
  return impl;
}

beforeEach(() => {
  resetAccountCacheForTests();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('payments-mode.js · guard fail-closed', () => {
  it('ausente, vacío o desconocido cuenta como off; test y live se aceptan', () => {
    expect(readPaymentsMode({})).toBe('off');
    expect(readPaymentsMode({ PAYMENTS_MODE: '' })).toBe('off');
    expect(readPaymentsMode({ PAYMENTS_MODE: 'sandbox' })).toBe('off');
    expect(readPaymentsMode({ PAYMENTS_MODE: 'TEST' })).toBe('off');
    expect(readPaymentsMode({ PAYMENTS_MODE: 'off' })).toBe('off');
    expect(readPaymentsMode({ PAYMENTS_MODE: 'test' })).toBe('test');
    expect(readPaymentsMode({ PAYMENTS_MODE: 'live' })).toBe('live');
  });

  it('en el host de env.qa, live se trata como off', () => {
    const qaReq = new Request('https://mi-portafolio-contact-qa.vientonorte.workers.dev/api/pay/config');
    expect(readPaymentsMode({ PAYMENTS_MODE: 'live' }, qaReq)).toBe('off');
    expect(paymentsEnabled({ PAYMENTS_MODE: 'live' }, qaReq)).toBe(false);
    expect(readPaymentsMode({ PAYMENTS_MODE: 'test' }, qaReq)).toBe('test');
  });

  it('no deduce el modo del prefijo APP_USR del token', () => {
    expect(readPaymentsMode({ MP_ACCESS_TOKEN: 'APP_USR-fixture' })).toBe('off');
    expect(paymentsEnabled({ PAYMENTS_MODE: 'off', MP_ACCESS_TOKEN: 'APP_USR-fixture' })).toBe(false);
  });

  it('MP_EXPECTED_COLLECTOR_ID se lee solo como texto recortado', () => {
    expect(readExpectedCollectorId({ MP_EXPECTED_COLLECTOR_ID: ' 99 ' })).toBe('99');
    expect(readExpectedCollectorId({})).toBe('');
  });

  it('wrangler.toml deja PAYMENTS_MODE=off en prod y qa, sin live ni valores de secrets', () => {
    const toml = readFileSync(resolve(here, '../../wrangler.toml'), 'utf8');
    const prod = toml.split(/\n\[env\.qa\]\n/)[0] ?? '';
    const qa = toml.split(/\n\[env\.qa\]\n/)[1] ?? '';
    expect(prod).toMatch(/PAYMENTS_MODE\s*=\s*"off"/);
    expect(qa).toMatch(/PAYMENTS_MODE\s*=\s*"off"/);
    expect(toml).not.toMatch(/PAYMENTS_MODE\s*=\s*"live"/);
    expect(toml).not.toMatch(/PAYMENTS_MODE\s*=\s*"test"/);
    expect(prod).toMatch(/MP_EXPECTED_COLLECTOR_ID\s*=\s*""/);
    expect(qa).toMatch(/MP_EXPECTED_COLLECTOR_ID\s*=\s*""/);
    expect(toml).not.toMatch(/MP_ACCESS_TOKEN\s*=/);
    expect(toml).not.toMatch(/MP_WEBHOOK_SECRET\s*=/);
    expect(toml).toMatch(/class_name\s*=\s*"PayLedger"/);
    expect(toml).toMatch(/new_sqlite_classes\s*=\s*\[[^\]]*PayLedger/);
    expect(toml).not.toMatch(/deleted_classes/);
  });
});

describe('GET /api/pay/config', () => {
  it('devuelve solo {enabled:false} con modo off o ausente', async () => {
    const off = await worker.fetch(
      new Request('https://contact.vientonorte.io/api/pay/config', { headers: { Origin: ORIGIN } }),
      makeEnv({ PAYMENTS_MODE: 'off' }),
      ctx
    );
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({ enabled: false });

    const missing = await worker.fetch(
      new Request('https://contact.vientonorte.io/api/pay/config', { headers: { Origin: ORIGIN } }),
      makeEnv({ PAYMENTS_MODE: undefined }),
      ctx
    );
    expect(await missing.json()).toEqual({ enabled: false });
  });

  it('enabled true solo en test (live queda para cuando Rö lo active)', async () => {
    const res = await worker.fetch(
      new Request('https://contact.vientonorte.io/api/pay/config', { headers: { Origin: ORIGIN } }),
      makeEnv({ PAYMENTS_MODE: 'test' }),
      ctx
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: true });
  });
});

describe('POST /api/pay/checkout · admin, guard y bordes', () => {
  it('sin sesión admin responde 401 y no llama a Mercado Pago', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const res = await worker.fetch(checkoutReq({ orderId: ORDER }), makeEnv(), ctx);
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('modo off responde 503 genérico y no llama a Mercado Pago', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv({ PAYMENTS_MODE: 'off' });
    const res = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: 'payments_disabled' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rutas /api/pay/mp/* con modo off responden 503', async () => {
    const res = await worker.fetch(
      new Request('https://contact.vientonorte.io/api/pay/mp/webhook', { method: 'POST', body: '{}' }),
      makeEnv({ PAYMENTS_MODE: 'off' }),
      ctx
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: 'payments_disabled' });
  });

  it('origin inválido o ausente responde 403', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const bad = await worker.fetch(
      checkoutReq({ orderId: ORDER }, { origin: 'https://evil.example', cookie }),
      env,
      ctx
    );
    expect(bad.status).toBe(403);
    const missing = await worker.fetch(checkoutReq({ orderId: ORDER }, { origin: null, cookie }), env, ctx);
    expect(missing.status).toBe(403);
  });

  it('cuerpo mayor a 16 KiB responde 413', async () => {
    const env = makeEnv();
    const raw = JSON.stringify({ orderId: ORDER, pad: 'x'.repeat(MAX_PUBLIC_BODY_BYTES) });
    const res = await worker.fetch(checkoutReq(raw, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe('payload_too_large');
  });

  it('al superar el límite por IP responde 429', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv({ PAY_CHECKOUT_RATE_LIMIT: '1' });
    const cookie = await adminCookie(env);
    const first = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(first.status).toBe(200);
    const second = await worker.fetch(checkoutReq({ orderId: 'orderwebpyme0002' }, { cookie }), env, ctx);
    expect(second.status).toBe(429);
    expect((await second.json()).error).toBe('rate_limited');
  });

  it.each([
    ['MP_ACCESS_TOKEN', { MP_ACCESS_TOKEN: '' }],
    ['MP_WEBHOOK_SECRET', { MP_WEBHOOK_SECRET: '' }],
    ['MP_EXPECTED_COLLECTOR_ID', { MP_EXPECTED_COLLECTOR_ID: '' }],
    ['PAY_LEDGER', { PAY_LEDGER: undefined }],
    ['RATE_LIMIT_DO', { RATE_LIMIT_DO: undefined }],
  ])('si falta %s responde 503 y no crea cobro', async (_name, extra) => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv(extra);
    const res = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('payments_not_configured');
    expect(fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences'))).toHaveLength(0);
  });
});

describe('POST /api/pay/checkout · precio fijo y preferencia', () => {
  it('fija precio, moneda, cantidad e ítem en el servidor; precio del cliente → 400', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);

    for (const body of [
      { orderId: ORDER, unit_price: 1 },
      { orderId: ORDER, amount: 1 },
      { orderId: ORDER, price: 1 },
      { orderId: ORDER, currency_id: 'USD' },
      { orderId: ORDER, items: [{ unit_price: 1 }] },
      { orderId: ORDER, quantity: 9 },
    ]) {
      const rejected = await worker.fetch(checkoutReq(body, { cookie }), env, ctx);
      expect(rejected.status).toBe(400);
      expect((await rejected.json()).error).toBe('invalid_request');
    }
    expect(fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences'))).toHaveLength(0);

    const ok = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(ok.status).toBe(200);
    const data = await ok.json();
    expect(data.ok).toBe(true);
    expect(data.initPoint).toMatch(/^https:\/\/www\.mercadopago\.cl\//);
    expect(data.externalReference).toMatch(/^[a-f0-9]{32}$/);
    expect(data.amount).toBe(30000);
    expect(data.currencyId).toBe('CLP');

    const pref = fetchMock.calls.find(
      (c) => String(c.url).includes('/checkout/preferences') && !String(c.url).includes('/search')
    );
    expect(pref).toBeTruthy();
    expect(pref.init.headers.Authorization).toBe('Bearer ' + TOKEN);
    expect(pref.init.headers['X-Idempotency-Key']).toBeTruthy();
    expect(pref.body.items).toEqual([
      {
        id: WEB_PYMES.id,
        title: WEB_PYMES.title,
        quantity: 1,
        currency_id: 'CLP',
        unit_price: 30000,
      },
    ]);
    expect(pref.body.external_reference).toBe(data.externalReference);
    expect(pref.body.back_urls.success.startsWith('https://contact.vientonorte.io/')).toBe(true);
    expect(pref.body.back_urls.failure.startsWith('https://contact.vientonorte.io/')).toBe(true);
    expect(pref.body.back_urls.pending.startsWith('https://contact.vientonorte.io/')).toBe(true);
    expect(pref.body.auto_return).toBe('approved');
    expect(pref.body.notification_url).toBe('https://contact.vientonorte.io/api/pay/mp/webhook');
    expect(JSON.stringify(pref.body)).not.toMatch(/@/);
  });

  it('rechaza external_reference enviada por el cliente', async () => {
    const env = makeEnv();
    const res = await worker.fetch(
      checkoutReq({ orderId: ORDER, external_reference: 'aabbccddeeff00112233445566778899' }, { cookie: await adminCookie(env) }),
      env,
      ctx
    );
    expect(res.status).toBe(400);
  });

  it('reutiliza la preferencia si el pedido ya la tiene', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const first = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    const a = await first.json();
    const second = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    const b = await second.json();
    expect(second.status).toBe(200);
    expect(b.reused).toBe(true);
    expect(b.externalReference).toBe(a.externalReference);
    expect(b.initPoint).toBe(a.initPoint);
    expect(
      fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences') && !String(c.url).includes('/search'))
    ).toHaveLength(1);
  });

  it('dos creaciones simultáneas del mismo pedido dejan una sola preferencia', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const [one, two] = await Promise.all([
      worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx),
      worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx),
    ]);
    const statuses = [one.status, two.status].sort();
    expect(statuses[0]).toBe(200);
    expect([200, 409]).toContain(statuses[1]);
    const bodies = [await one.json(), await two.json()];
    const refs = bodies.map((b) => b.externalReference).filter(Boolean);
    expect(new Set(refs).size).toBe(1);
    expect(
      fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences') && !String(c.url).includes('/search')).length
    ).toBeLessThanOrEqual(1);
  });

  it('si /users/me no coincide con MP_EXPECTED_COLLECTOR_ID, fail-closed 503', async () => {
    const fetchMock = mpFetch({ collectorId: '999' });
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const res = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('payments_not_configured');
    expect(fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences'))).toHaveLength(0);
  });

  it('en modo test rechaza una preferencia con live_mode true', async () => {
    const fetchMock = mpFetch({ liveMode: true });
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const res = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('payment_provider_error');
  });

  it('rechaza la preferencia si live_mode viene ausente o null', async () => {
    for (const liveMode of ['absent', null]) {
      const fetchMock = vi.fn(async (input) => {
        const url = String(typeof input === 'string' ? input : input.url);
        if (url.includes('/users/me')) {
          return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
        }
        if (url.includes('/v1/payments/search') || url.includes('/checkout/preferences/search')) {
          return new Response(JSON.stringify({ results: [], elements: [] }), { status: 200 });
        }
        if (url.includes('/checkout/preferences')) {
          const payload = {
            id: 'pref_nolive',
            init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_nolive',
          };
          if (liveMode !== 'absent') payload.live_mode = liveMode;
          return new Response(JSON.stringify(payload), { status: 201 });
        }
        throw new Error('fetch no mockeado: ' + url);
      });
      vi.stubGlobal('fetch', fetchMock);
      const env = makeEnv();
      const res = await worker.fetch(
        checkoutReq({ orderId: ORDER + liveMode }, { cookie: await adminCookie(env) }),
        env,
        ctx
      );
      expect(res.status).toBe(502);
      expect((await res.json()).error).toBe('payment_provider_error');
    }
  });

  it('si preferences da timeout, el reintento conserva la external_reference', async () => {
    let preferenceCalls = 0;
    const fetchMock = vi.fn(async (input, init = {}) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
      }
      if (url.includes('/v1/payments/search') || url.includes('/checkout/preferences/search')) {
        return new Response(JSON.stringify({ results: [], elements: [] }), { status: 200 });
      }
      if (url.includes('/checkout/preferences')) {
        preferenceCalls += 1;
        if (preferenceCalls === 1) {
          const err = new Error('timeout');
          err.name = 'TimeoutError';
          throw err;
        }
        return new Response(
          JSON.stringify({
            id: 'pref_retry',
            init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_retry',
            live_mode: false,
          }),
          { status: 201 }
        );
      }
      throw new Error('fetch no mockeado: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const first = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(first.status).toBe(502);
    const reserved = env.PAY_LEDGER.get().getOrder({ orderId: ORDER });
    expect(reserved.status).toBe('unknown');
    const firstRef = reserved.externalReference;
    const second = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(second.status).toBe(200);
    const body = await second.json();
    expect(body.externalReference).toBe(firstRef);
    expect(preferenceCalls).toBe(2);
  });

  it.each(['needs_review', 'refunded', 'charged_back', 'in_mediation', 'paid', 'pagado', 'approved'])(
    'un pedido %s responde 409 y no recrea la external_reference',
    async (status) => {
      const fetchMock = mpFetch();
      vi.stubGlobal('fetch', fetchMock);
      const env = makeEnv();
      const cookie = await adminCookie(env);
      const created = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
      expect(created.status).toBe(200);
      const before = env.PAY_LEDGER.get().getOrder({ orderId: ORDER });
      env.PAY_LEDGER.get().setOrderStatus({ orderId: ORDER, status, paymentId: null, nowMs: Date.now() });
      const again = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
      expect(again.status).toBe(409);
      expect((await again.json()).error).toBe('already_paid');
      const after = env.PAY_LEDGER.get().getOrder({ orderId: ORDER });
      expect(after.externalReference).toBe(before.externalReference);
      expect(after.status).toBe(status);
      expect(
        fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences') && !String(c.url).includes('/search'))
      ).toHaveLength(1);
    }
  );

  it('markNeedsReview conserva payment_id cuando viene', async () => {
    const { PayLedger } = await import('../durable/pay-ledger.js');
    const sql = makeSql();
    const ledger = new PayLedger({ storage: { sql } }, {});
    ledger.reserveCheckout({ orderId: ORDER, amount: 30000, currencyId: 'CLP', nowMs: 1 });
    const reviewed = ledger.markNeedsReview({ orderId: ORDER, paymentId: 'pay_review', nowMs: 2 });
    expect(reviewed.status).toBe('needs_review');
    expect(reviewed.paymentId).toBe('pay_review');
    const blocked = ledger.reserveCheckout({ orderId: ORDER, amount: 30000, currencyId: 'CLP', nowMs: 3 });
    expect(blocked.outcome).toBe('paid');
    expect(blocked.order.externalReference).toBe(reviewed.externalReference);
  });

  it('la preferencia recuperada valida live_mode igual que la creada', async () => {
    let preferenceCalls = 0;
    const fetchMock = vi.fn(async (input) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
      }
      if (url.includes('/v1/payments/search')) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      if (url.includes('/checkout/preferences/search')) {
        if (preferenceCalls === 0) {
          return new Response(JSON.stringify({ elements: [] }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            elements: [
              {
                id: 'pref_live',
                init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_live',
                live_mode: true,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/checkout/preferences')) {
        preferenceCalls += 1;
        const err = new Error('timeout');
        err.name = 'TimeoutError';
        throw err;
      }
      throw new Error('fetch no mockeado: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const first = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(first.status).toBe(502);
    const second = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(second.status).toBe(502);
    expect((await second.json()).error).toBe('payment_provider_error');
    expect(preferenceCalls).toBe(1);
    expect(env.PAY_LEDGER.get().getOrder({ orderId: ORDER }).status).toBe('unknown');
  });

  it('si fallan las búsquedas de recuperación, responde 503 y deja unknown', async () => {
    let preferenceCalls = 0;
    const fetchMock = vi.fn(async (input) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
      }
      if (url.includes('/v1/payments/search') || url.includes('/checkout/preferences/search')) {
        throw new Error('search-down');
      }
      if (url.includes('/checkout/preferences')) {
        preferenceCalls += 1;
        const err = new Error('timeout');
        err.name = 'TimeoutError';
        throw err;
      }
      throw new Error('fetch no mockeado: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const first = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(first.status).toBe(503);
    expect(env.PAY_LEDGER.get().getOrder({ orderId: ORDER }).status).toBe('unknown');
    expect(preferenceCalls).toBe(0);
  });

  it('un reserved vencido se puede reintentar con la misma referencia', async () => {
    const { PayLedger, RESERVED_TTL_MS } = await import('../durable/pay-ledger.js');
    const sql = makeSql();
    const ledger = new PayLedger({ storage: { sql } }, {});
    const first = ledger.reserveCheckout({
      orderId: ORDER,
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000,
    });
    const justBefore = ledger.reserveCheckout({
      orderId: ORDER,
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000 + RESERVED_TTL_MS - 1,
    });
    expect(justBefore.outcome).toBe('in_progress');
    const atLimit = ledger.reserveCheckout({
      orderId: ORDER,
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000 + RESERVED_TTL_MS,
    });
    expect(atLimit.outcome).toBe('in_progress');
    const justAfter = ledger.reserveCheckout({
      orderId: ORDER,
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_000 + RESERVED_TTL_MS + 1,
    });
    expect(justAfter.outcome).toBe('creating');
    expect(justAfter.order.externalReference).toBe(first.order.externalReference);
  });

  it('rechaza una respuesta de MP más grande que el tope', async () => {
    const fetchMock = vi.fn(async (input) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (url.includes('/users/me')) {
        return new Response(JSON.stringify({ id: Number(COLLECTOR) }), { status: 200 });
      }
      if (url.includes('/v1/payments/search') || url.includes('/checkout/preferences/search')) {
        return new Response(JSON.stringify({ results: [], elements: [] }), { status: 200 });
      }
      if (url.includes('/checkout/preferences')) {
        return new Response('x'.repeat(70_000), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error('fetch no mockeado: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const res = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie: await adminCookie(env) }), env, ctx);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('payment_provider_error');
  });

  it('un pedido pagado responde 409 y no crea otra preferencia', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const created = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(created.status).toBe(200);
    env.PAY_LEDGER.get().markPaid({ orderId: ORDER, paymentId: 'pay_1', nowMs: Date.now() });
    const again = await worker.fetch(checkoutReq({ orderId: ORDER }, { cookie }), env, ctx);
    expect(again.status).toBe(409);
    expect((await again.json()).error).toBe('already_paid');
    expect(fetchMock.calls.filter((c) => String(c.url).includes('/checkout/preferences') && !String(c.url).includes('/search'))).toHaveLength(1);
  });

  it('GET /api/pay/return existe, no marca pagado y no exige Origin', async () => {
    const res = await worker.fetch(
      new Request('https://contact.vientonorte.io/api/pay/return?outcome=success&ref=aabbccddeeff00112233445566778899'),
      makeEnv(),
      ctx
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toMatch(/noindex/);
    const html = await res.text();
    expect(html).toMatch(/no confirma el pago/i);
  });

  it('si el cliente manda back_urls o notification_url, se ignoran y quedan las fijas', async () => {
    const fetchMock = mpFetch();
    vi.stubGlobal('fetch', fetchMock);
    const env = makeEnv();
    const res = await worker.fetch(
      checkoutReq(
        {
          orderId: ORDER,
          notification_url: 'https://evil.example/hook',
          back_urls: { success: 'https://evil.example/ok' },
        },
        { cookie: await adminCookie(env) }
      ),
      env,
      ctx
    );
    expect(res.status).toBe(400);
  });
});

describe('PayLedger · interfaz estable para PR B y rollback', () => {
  it('PayLedger reserva, guarda preferencia y acepta pagos y notificaciones', async () => {
    const { PayLedger } = await import('../durable/pay-ledger.js');
    const sql = makeSql();
    const ledger = new PayLedger({ storage: { sql } }, {});
    const reserved = ledger.reserveCheckout({
      orderId: ORDER,
      amount: 30000,
      currencyId: 'CLP',
      nowMs: 1_700_000_000_000,
    });
    expect(reserved.outcome).toBe('creating');
    expect(reserved.order.externalReference).toMatch(/^[a-f0-9]{32}$/);
    const saved = ledger.completePreference({
      orderId: ORDER,
      preferenceId: 'pref_1',
      initPoint: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_1',
      expiresAt: 1_700_000_100_000,
      nowMs: 1_700_000_000_100,
    });
    expect(saved.status).toBe('preference_created');
    ledger.markPaid({ orderId: ORDER, paymentId: '11', nowMs: 1_700_000_000_200 });
    const blocked = ledger.completePreference({
      orderId: ORDER,
      preferenceId: 'pref_overwrite',
      initPoint: 'https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref_overwrite',
      expiresAt: 1_700_000_200_000,
      nowMs: 1_700_000_000_300,
    });
    expect(blocked.status).toBe('paid');
    expect(blocked.preferenceId).toBe('pref_1');
    expect(ledger.recordPayment({ paymentId: '11', externalReference: reserved.order.externalReference, status: 'approved' }).ok).toBe(
      true
    );
    expect(ledger.recordNotification({ notificationId: 'n1', paymentId: '11', nowMs: 1 }).duplicate).toBe(false);
    expect(ledger.recordNotification({ notificationId: 'n1', paymentId: '11', nowMs: 2 }).duplicate).toBe(true);
  });

  it('el plan de rollback documenta la migración y no usa deleted_classes', () => {
    const doc = readFileSync(resolve(here, '../../PAY-MP.md'), 'utf8');
    expect(doc).toMatch(/PayLedger/);
    expect(doc).toMatch(/v2-pay-ledger/);
    expect(doc).toMatch(/ensayo en QA pendiente/i);
    expect(doc).not.toMatch(/deleted_classes\s*=/);
    const toml = readFileSync(resolve(here, '../../wrangler.toml'), 'utf8');
    expect(toml).not.toMatch(/deleted_classes/);
  });

  it('deja TODO de sandbox para ts, reintentos, X-Idempotency-Key y test_user', () => {
    const mode = readFileSync(resolve(here, '../lib/payments-mode.js'), 'utf8');
    const api = readFileSync(resolve(here, '../api/mercadopago.js'), 'utf8');
    const docs = readFileSync(resolve(here, '../../PAY-MP.md'), 'utf8');
    const blob = mode + api + docs;
    expect(blob).toMatch(/TODO.*test_user|test_user.*TODO/s);
    expect(blob).toMatch(/TODO.*X-Idempotency-Key|X-Idempotency-Key.*TODO/s);
    expect(docs).toMatch(/TODO/);
    expect(docs).toMatch(/unidad real de `ts`|ts.*segundos/i);
    expect(docs).toMatch(/reintentos/i);
  });
});

/** SQL mínimo para ejercitar PayLedger en Node. */
function makeSql() {
  const tables = {
    orders: new Map(),
    payments: new Map(),
    notifications: new Map(),
  };
  return {
    exec(query, ...binds) {
      const q = String(query).replace(/\s+/g, ' ').trim();
      if (/^CREATE TABLE/i.test(q)) return { toArray: () => [] };
      if (/^SELECT \* FROM orders WHERE order_id/i.test(q)) {
        const row = tables.orders.get(binds[0]);
        return { toArray: () => (row ? [{ ...row }] : []) };
      }
      if (/^SELECT \* FROM orders WHERE external_reference/i.test(q)) {
        const row = [...tables.orders.values()].find((o) => o.external_reference === binds[0]);
        return { toArray: () => (row ? [{ ...row }] : []) };
      }
      if (/^INSERT INTO orders/i.test(q)) {
        const [order_id, external_reference, preference_id, init_point, expires_at, status, payment_id, amount, currency_id, created_at, updated_at] =
          binds;
        tables.orders.set(order_id, {
          order_id,
          external_reference,
          preference_id,
          init_point,
          expires_at,
          status,
          payment_id,
          amount,
          currency_id,
          created_at,
          updated_at,
        });
        return { toArray: () => [] };
      }
      if (/^UPDATE orders SET/i.test(q)) {
        const order_id = binds[binds.length - 1];
        const row = tables.orders.get(order_id);
        if (row) {
          if (q.includes("status IN ('reserved', 'pending')") && row.status !== 'reserved' && row.status !== 'pending') {
            return { toArray: () => [] };
          }
          if (q.includes('preference_id')) {
            row.preference_id = binds[0];
            row.init_point = binds[1];
            row.expires_at = binds[2];
            row.status = binds[3];
            row.updated_at = binds[4];
          } else if (q.includes('external_reference')) {
            row.external_reference = binds[0];
            row.preference_id = binds[1];
            row.init_point = binds[2];
            row.expires_at = binds[3];
            row.status = binds[4];
            row.updated_at = binds[5];
          } else if (q.includes('payment_id')) {
            row.status = binds[0];
            row.payment_id = binds[1];
            row.updated_at = binds[2];
          } else if (q.includes('status')) {
            row.status = binds[0];
            row.updated_at = binds[1];
          } else if (q.includes('updated_at')) {
            row.updated_at = binds[0];
          }
        }
        return { toArray: () => [] };
      }
      if (/^INSERT INTO payments/i.test(q)) {
        tables.payments.set(String(binds[0]), { payment_id: binds[0] });
        return { toArray: () => [] };
      }
      if (/^SELECT \* FROM payments WHERE payment_id/i.test(q)) {
        const row = tables.payments.get(String(binds[0]));
        return { toArray: () => (row ? [{ ...row }] : []) };
      }
      if (/^SELECT notification_id FROM notifications/i.test(q)) {
        const row = tables.notifications.get(String(binds[0]));
        return { toArray: () => (row ? [{ notification_id: binds[0] }] : []) };
      }
      if (/^INSERT INTO notifications/i.test(q)) {
        tables.notifications.set(String(binds[0]), { notification_id: binds[0] });
        return { toArray: () => [] };
      }
      return { toArray: () => [] };
    },
  };
}
