/**
 * Fintoc modo prueba (#465): crear link (admin), webhook firmado, idempotencia, registro,
 * y los fixes de revisión (seguridad y TL). Todo con mocks: sin red ni llaves reales.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { hmacSha256Hex, verifyFintocSignature } from '../lib/fintoc-signature.js';
import { constantTimeEqual, createSessionCookie, readSession } from '../lib/session.js';
import { buildConfirmationDraft, idempotencyKeyFor, randomRef, MAX_WEBHOOK_BYTES } from '../api/fintoc.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';

const ORIGIN = 'https://vientonorte.io';
const TEST_KEY = 'sk_test_fixture_only';
const WHSEC = 'whsec_fixture_only';
const REF = 'ref0kickoff0000000001';
const LINK = 'plink_fixture1';

const tick = () => new Promise((r) => setTimeout(r, 0));

/** KV en memoria con latencia: get/put ceden el turno, así dos requests en paralelo se intercalan. */
function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k, opts) => {
      await tick();
      if (Array.isArray(k)) {
        const m = new Map();
        for (const key of k) {
          const v = store.get(key);
          if (v !== undefined) m.set(key, opts?.type === 'json' ? JSON.parse(v) : v);
        }
        return m;
      }
      return store.get(k) ?? null;
    }),
    put: vi.fn(async (k, v) => {
      await tick();
      store.set(k, v);
    }),
    list: vi.fn(async ({ prefix } = {}) => ({
      keys: [...store.keys()].filter((k) => !prefix || k.startsWith(prefix)).map((name) => ({ name })),
    })),
  };
}

function makeEnv(extra = {}) {
  const env = {
    ALLOWED_ORIGIN: ORIGIN,
    SESSION_SECRET: 'session-fixture',
    ADMIN_KV: makeKv(),
    FINTOC_SECRET_KEY: TEST_KEY,
    FINTOC_WEBHOOK_SECRET: WHSEC,
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) attachRateLimitDo(env);
  return env;
}

async function adminCookie(env) {
  return (await createSessionCookie('vientonorte', env)).split(';')[0];
}

function linkRequest(body, cookie, origin = ORIGIN) {
  const headers = { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) };
  if (origin) headers.Origin = origin;
  return new Request('https://contact.vientonorte.io/api/pay/link', { method: 'POST', headers, body: JSON.stringify(body) });
}

async function signedWebhook(event, { secret = WHSEC, ts = Math.floor(Date.now() / 1000), tamper = false, ip } = {}) {
  const raw = JSON.stringify(event);
  const sig = await hmacSha256Hex(secret, ts + '.' + raw);
  const v1 = tamper ? sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a') : sig;
  const headers = { 'Content-Type': 'application/json', 'Fintoc-Signature': 't=' + ts + ',v1=' + v1 };
  if (ip) headers['CF-Connecting-IP'] = ip;
  return new Request('https://contact.vientonorte.io/api/pay/webhook', { method: 'POST', headers, body: raw });
}

/** Fintoc simulado: con la misma Idempotency-Key devuelve el mismo link (como documenta Fintoc). */
function fakeFintoc({ mode = 'test', status = 201, errorBody } = {}) {
  let n = 0;
  const byKey = new Map();
  return vi.fn(async (_url, init) => {
    await tick();
    if (errorBody) return new Response(JSON.stringify(errorBody), { status, headers: { 'Content-Type': 'application/json' } });
    const key = init.headers['Idempotency-Key'];
    if (!byKey.has(key)) {
      n += 1;
      const id = n === 1 ? LINK : 'plink_fixture' + n;
      byKey.set(key, { id, object: 'payment_link', amount: JSON.parse(init.body).amount, currency: 'CLP', mode, status: 'active', url: 'https://pay.fintoc.com/' + id });
    }
    return new Response(JSON.stringify(byKey.get(key)), { status, headers: { 'Content-Type': 'application/json' } });
  });
}

const ctx = { waitUntil() {} };

/**
 * Forma documentada por Fintoc: en payment_intent.* el campo data es el Payment Intent
 * (payment-intents-object): id, object, amount, currency, metadata, mode, status, reference_id…
 * No trae id del link de pago. La metadata es la del link (guía payment-links).
 */
const event = (id, type = 'payment_intent.succeeded', over = {}) => ({
  id,
  object: 'event',
  type,
  mode: 'test',
  data: {
    id: 'pi_fixture',
    object: 'payment_intent',
    amount: 1234,
    currency: 'CLP',
    metadata: { reference: REF, product: 'vn' },
    mode: 'test',
    status: type === 'payment_intent.succeeded' ? 'succeeded' : 'failed',
    reference_id: null,
    payment_type: 'bank_transfer',
    ...over,
  },
});

async function seed(env) {
  vi.stubGlobal('fetch', fakeFintoc());
  const res = await worker.fetch(linkRequest({ amount: 1234, product: 'vn', reference: REF }, await adminCookie(env)), env, ctx);
  expect(res.status).toBe(201);
  vi.unstubAllGlobals();
}

const recordOf = (env) => JSON.parse(env.ADMIN_KV.store.get('pay:link:' + LINK));
async function statusOf(env, ref = REF) {
  const res = await worker.fetch(new Request('https://contact.vientonorte.io/api/pay/status?ref=' + ref, { headers: { Origin: ORIGIN } }), env, ctx);
  return res.status === 200 ? (await res.json()).status : res.status;
}

describe('Fintoc · firma de webhook', () => {
  it('acepta una firma válida dentro de la tolerancia', async () => {
    const raw = '{"id":"evt_1"}';
    const ts = 1_800_000_000;
    const sig = await hmacSha256Hex(WHSEC, ts + '.' + raw);
    expect((await verifyFintocSignature(raw, 't=' + ts + ',v1=' + sig, WHSEC, { now: ts * 1000 })).ok).toBe(true);
  });

  it('rechaza cuerpo alterado, secreto distinto, header mal formado y timestamp viejo', async () => {
    const raw = '{"id":"evt_1"}';
    const ts = 1_800_000_000;
    const sig = await hmacSha256Hex(WHSEC, ts + '.' + raw);
    const h = 't=' + ts + ',v1=' + sig;
    expect((await verifyFintocSignature(raw + ' ', h, WHSEC, { now: ts * 1000 })).ok).toBe(false);
    expect((await verifyFintocSignature(raw, h, 'otro', { now: ts * 1000 })).ok).toBe(false);
    expect((await verifyFintocSignature(raw, 'v1=abc', WHSEC, { now: ts * 1000 })).reason).toBe('malformed_header');
    expect((await verifyFintocSignature(raw, null, WHSEC)).reason).toBe('malformed_header');
    expect((await verifyFintocSignature(raw, h, WHSEC, { now: (ts + 600) * 1000 })).reason).toBe('timestamp_out_of_tolerance');
    expect((await verifyFintocSignature(raw, h, '')).reason).toBe('missing_secret');
  });
});

describe('POST /api/pay/link', () => {
  beforeEach(() => vi.stubGlobal('fetch', fakeFintoc()));
  afterEach(() => vi.unstubAllGlobals());

  it('exige sesión admin', async () => {
    const env = makeEnv();
    expect((await worker.fetch(linkRequest({ amount: 1234 }, null), env, ctx)).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('L2: Origin estricto, sin comodín localhost ni Origin vacío', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    expect((await worker.fetch(linkRequest({ amount: 1234 }, cookie, 'http://localhost:5173'), env, ctx)).status).toBe(403);
    expect((await worker.fetch(linkRequest({ amount: 1234 }, cookie, null), env, ctx)).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('responde 503 si no hay llave de prueba configurada o si la llave no es de prueba', async () => {
    for (const key of [undefined, 'sk_live_fixture_only']) {
      const env = makeEnv({ FINTOC_SECRET_KEY: key });
      expect((await worker.fetch(linkRequest({ amount: 1234 }, await adminCookie(env)), env, ctx)).status).toBe(503);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('valida monto, moneda, producto y referencia (16+ caracteres)', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    for (const body of [{}, { amount: 0 }, { amount: 10.5 }, { amount: '100' }, { amount: 100, currency: 'USD' }, { amount: 100, product: 'otro' }, { amount: 100, reference: 'kickoff-01' }, { amount: 100, reference: 'con espacio 0000000000' }]) {
      expect((await worker.fetch(linkRequest(body, cookie), env, ctx)).status).toBe(400);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('L3: sin referencia, el servidor genera una opaca de 32 caracteres', async () => {
    const env = makeEnv();
    const res = await worker.fetch(linkRequest({ amount: 1234 }, await adminCookie(env)), env, ctx);
    const { link } = await res.json();
    expect(link.reference).toMatch(/^[0-9a-f]{32}$/);
    expect(randomRef()).not.toBe(randomRef());
  });

  it('crea un link de prueba de uso único, con Idempotency-Key y URL de retorno a /pago/recibido/', async () => {
    const env = makeEnv();
    const res = await worker.fetch(linkRequest({ amount: 1234, product: 'vn', reference: REF, description: 'Servicio' }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.link).toMatchObject({ linkId: LINK, reference: REF, mode: 'test', status: 'created', returnUrl: 'https://vientonorte.io/pago/recibido/?ref=' + REF });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.fintoc.com/v1/payment_links');
    expect(init.headers.Authorization).toBe(TEST_KEY);
    expect(init.headers['Idempotency-Key']).toBe(idempotencyKeyFor(REF));
    expect(init.redirect).toBe('manual');
    expect(JSON.parse(init.body)).toMatchObject({ amount: 1234, currency: 'CLP', max_completed_sessions: 1, metadata: { reference: REF, product: 'vn' } });
    // Sin producto explícito, el link igual se crea con metadata.product.
    await worker.fetch(linkRequest({ amount: 50 }, await adminCookie(env)), env, ctx);
    expect(JSON.parse(fetch.mock.calls[1][1].body).metadata).toMatchObject({ product: 'vn' });
    expect(JSON.stringify(data)).not.toContain(TEST_KEY);
  });

  it('M1/TL: dos creaciones simultáneas con la misma referencia mandan la misma Idempotency-Key y dejan un solo link', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const [a, b] = await Promise.all([
      worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx),
      worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx),
    ]);
    const keys = fetch.mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
    expect(new Set(keys)).toEqual(new Set([idempotencyKeyFor(REF)]));
    const ids = [(await a.json()).link.linkId, (await b.json()).link.linkId];
    expect(ids).toEqual([LINK, LINK]);
    expect([...env.ADMIN_KV.store.keys()].filter((k) => k.startsWith('pay:link:'))).toEqual(['pay:link:' + LINK]);
  });

  it('F5: crear link con aruma (producto no habilitado) → 400 product_not_enabled, sin llamar a Fintoc', async () => {
    const env = makeEnv();
    const res = await worker.fetch(linkRequest({ amount: 1234, product: 'aruma' }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('product_not_enabled');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('F5: crear link con vn sigue OK', async () => {
    const env = makeEnv();
    const res = await worker.fetch(linkRequest({ amount: 1234, product: 'vn' }, await adminCookie(env)), env, ctx);
    expect(res.status).toBe(201);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('TL nit: reusar una referencia con otro monto → 409', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    await worker.fetch(linkRequest({ amount: 1234, product: 'vn', reference: REF }, cookie), env, ctx);
    expect((await worker.fetch(linkRequest({ amount: 999, product: 'vn', reference: REF }, cookie), env, ctx)).status).toBe(409);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('TL nit: expiresAfterSeconds tiene máximo (30 días)', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    expect((await worker.fetch(linkRequest({ amount: 100, expiresAfterSeconds: 30 * 24 * 3600 + 1 }, cookie), env, ctx)).status).toBe(400);
    expect((await worker.fetch(linkRequest({ amount: 100, expiresAfterSeconds: 30 * 24 * 3600 }, cookie), env, ctx)).status).toBe(201);
  });

  it('N3: si Fintoc falla, la respuesta trae la referencia para reintentar con la misma Idempotency-Key', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })));
    const res = await worker.fetch(linkRequest({ amount: 100 }, cookie), env, ctx);
    expect(res.status).toBe(502);
    const { reference } = await res.json();
    expect(reference).toMatch(/^[0-9a-f]{32}$/);
    vi.stubGlobal('fetch', fakeFintoc());
    const retry = await worker.fetch(linkRequest({ amount: 100, reference }, cookie), env, ctx);
    expect(retry.status).toBe(201);
    expect((await retry.json()).link.reference).toBe(reference);
    expect(fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe(idempotencyKeyFor(reference));
  });

  it('F4: reusar la referencia de un link vencido → 409 reference_expired', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: LINK, object: 'payment_link', mode: 'test', url: 'https://pay.fintoc.com/' + LINK, expires_at: '2020-01-01T00:00:00Z' }), { status: 201 })));
    expect((await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx)).status).toBe(201);
    const res = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('reference_expired');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('es idempotente por referencia en llamadas seguidas: la segunda no llama a Fintoc', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    const again = await worker.fetch(linkRequest({ amount: 1234, reference: REF }, cookie), env, ctx);
    expect(again.status).toBe(200);
    expect((await again.json()).reused).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('Idempotency-Key con otros parámetros (400 invalid_idempotent_request) o en curso (503) → 409', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    vi.stubGlobal('fetch', fakeFintoc({ status: 400, errorBody: { error: { code: 'invalid_idempotent_request' } } }));
    expect((await worker.fetch(linkRequest({ amount: 99, reference: REF }, cookie), env, ctx)).status).toBe(409);
    vi.stubGlobal('fetch', fakeFintoc({ status: 503, errorBody: { error: { code: 'idempotency_unavailable' } } }));
    expect((await worker.fetch(linkRequest({ amount: 99, reference: REF }, cookie), env, ctx)).status).toBe(409);
  });

  it('propaga error de Fintoc sin detalles y rechaza respuestas fuera de modo prueba', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 403 })));
    expect((await worker.fetch(linkRequest({ amount: 100 }, cookie), env, ctx)).status).toBe(502);
    vi.stubGlobal('fetch', fakeFintoc({ mode: 'live' }));
    const res = await worker.fetch(linkRequest({ amount: 100 }, cookie), env, ctx);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('non_test_mode_rejected');
  });
});

describe('POST /api/pay/webhook', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('responde 503 si falta el secreto del webhook', async () => {
    const env = makeEnv({ FINTOC_WEBHOOK_SECRET: undefined });
    expect((await worker.fetch(await signedWebhook(event('evt_1')), env, ctx)).status).toBe(503);
  });

  it('rechaza firma inválida o ausente con 400 y no cambia el registro', async () => {
    const env = makeEnv();
    await seed(env);
    expect((await worker.fetch(await signedWebhook(event('evt_1'), { tamper: true }), env, ctx)).status).toBe(400);
    expect((await worker.fetch(await signedWebhook(event('evt_1'), { secret: 'otro' }), env, ctx)).status).toBe(400);
    const noHeader = new Request('https://contact.vientonorte.io/api/pay/webhook', { method: 'POST', body: '{}' });
    expect((await worker.fetch(noHeader, env, ctx)).status).toBe(400);
    expect(await statusOf(env)).toBe('created');
  });

  it('L4: Content-Length declarado sobre el límite → 413 sin leer el cuerpo', async () => {
    const env = makeEnv();
    const req = new Request('https://contact.vientonorte.io/api/pay/webhook', {
      method: 'POST',
      headers: { 'Content-Length': String(MAX_WEBHOOK_BYTES + 1), 'Fintoc-Signature': 't=1,v1=00' },
      body: '{}',
    });
    const spy = vi.spyOn(req, 'arrayBuffer');
    expect((await worker.fetch(req, env, ctx)).status).toBe(413);
    expect(spy).not.toHaveBeenCalled();
  });

  it('L4: mide en bytes, no en caracteres (multibyte bajo el límite de caracteres)', async () => {
    const env = makeEnv();
    const big = { ...event('evt_big'), pad: 'ñ'.repeat(MAX_WEBHOOK_BYTES / 2 + 10) };
    const raw = JSON.stringify(big);
    expect(raw.length).toBeLessThan(MAX_WEBHOOK_BYTES);
    const req = new Request('https://contact.vientonorte.io/api/pay/webhook', { method: 'POST', headers: { 'Fintoc-Signature': 't=1,v1=00' }, body: raw });
    expect((await worker.fetch(req, env, ctx)).status).toBe(413);
  });

  it('N1: webhooks sin firma válida no leen ni escriben KV', async () => {
    const env = makeEnv();
    for (let i = 0; i < 5; i++) expect((await worker.fetch(await signedWebhook(event('evt_bad' + i), { tamper: true, ip: '203.0.113.7' }), env, ctx)).status).toBe(400);
    const noHeader = new Request('https://contact.vientonorte.io/api/pay/webhook', { method: 'POST', body: '{}' });
    expect((await worker.fetch(noHeader, env, ctx)).status).toBe(400);
    expect(env.ADMIN_KV.get).not.toHaveBeenCalled();
    expect(env.ADMIN_KV.put).not.toHaveBeenCalled();
  });

  it('marca el pago como recibido y es idempotente ante reintentos secuenciales', async () => {
    const env = makeEnv();
    await seed(env);
    const first = await worker.fetch(await signedWebhook(event('evt_paid_1')), env, ctx);
    expect(await first.json()).toMatchObject({ ok: true, matched: true });
    expect(await statusOf(env)).toBe('paid');
    const retry = await worker.fetch(await signedWebhook(event('evt_paid_1')), env, ctx);
    expect(await retry.json()).toMatchObject({ ok: true, duplicate: true });
  });

  it('M1: dos webhooks iguales en paralelo dejan una sola marca de pago (cuenta las escrituras)', async () => {
    const env = makeEnv();
    await seed(env);
    const [a, b] = await Promise.all([
      worker.fetch(await signedWebhook(event('evt_par_1')), env, ctx),
      worker.fetch(await signedWebhook(event('evt_par_1')), env, ctx),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await statusOf(env)).toBe('paid');
    const paidKey = 'pay:paid:' + LINK;
    expect(env.ADMIN_KV.store.has(paidKey)).toBe(true);
    expect([...env.ADMIN_KV.store.keys()].filter((k) => k.startsWith('pay:paid:'))).toEqual([paidKey]);
    const writes = env.ADMIN_KV.put.mock.calls.filter(([k]) => k === paidKey).length;
    // KV no es atómico: dos entregas concurrentes pueden escribir la misma marca; nunca dos marcas distintas.
    expect(writes).toBeGreaterThanOrEqual(1);
    expect(writes).toBeLessThanOrEqual(2);
    // Un reintento posterior no vuelve a escribir la marca.
    await worker.fetch(await signedWebhook(event('evt_par_1')), env, ctx);
    expect(env.ADMIN_KV.put.mock.calls.filter(([k]) => k === paidKey).length).toBe(writes);
  });

  it('M1: failed en paralelo con paid no pisa el pago', async () => {
    const env = makeEnv();
    await seed(env);
    await Promise.all([
      worker.fetch(await signedWebhook(event('evt_ok')), env, ctx),
      worker.fetch(await signedWebhook(event('evt_ko', 'payment_intent.failed')), env, ctx),
    ]);
    expect(await statusOf(env)).toBe('paid');
  });

  it('M1: failed después de paid no revierten el pago; la primera marca no se reescribe', async () => {
    const env = makeEnv();
    await seed(env);
    await worker.fetch(await signedWebhook(event('evt_paid_a')), env, ctx);
    const first = env.ADMIN_KV.store.get('pay:paid:' + LINK);
    await worker.fetch(await signedWebhook(event('evt_failed', 'payment_intent.failed')), env, ctx);
    await worker.fetch(await signedWebhook(event('evt_paid_b')), env, ctx);
    expect(await statusOf(env)).toBe('paid');
    expect(env.ADMIN_KV.store.get('pay:paid:' + LINK)).toBe(first);
  });

  it('L1/TL: monto distinto, moneda distinta, referencia distinta o producto distinto → no marca pagado', async () => {
    const cases = [
      { amount: 1233 },
      { amount: '1234' },
      { currency: 'MXN' },
            { metadata: { reference: REF, product: 'aruma' } },
      { metadata: {} },
    ];
    for (const [i, over] of cases.entries()) {
      const env = makeEnv();
      await seed(env);
      const res = await worker.fetch(await signedWebhook(event('evt_mm' + i, 'payment_intent.succeeded', over)), env, ctx);
      // Producto distinto (aruma aún no está en la lista) o sin metadata: se ignora con 200.
      const ignored = over.metadata && over.metadata.product !== 'vn';
      const expected = ignored ? { ok: true, ignored: 'not_ours' } : { matched: false, mismatch: true };
      expect(await res.json()).toMatchObject(expected);
      expect(await statusOf(env)).toBe('created');
      expect(env.ADMIN_KV.store.has('pay:paid:' + LINK)).toBe(false);
    }
  });

  it('B4: evento con la forma documentada (sin id de link) marca pagado por metadata.reference', async () => {
    const env = makeEnv();
    await seed(env);
    const ev = event('evt_doc_ok');
    expect(ev.data.payment_link).toBeUndefined();
    const res = await worker.fetch(await signedWebhook(ev), env, ctx);
    expect(await res.json()).toMatchObject({ ok: true, matched: true });
    expect(await statusOf(env)).toBe('paid');
  });

  it('B4: misma forma documentada con monto equivocado no marca pagado', async () => {
    const env = makeEnv();
    await seed(env);
    const res = await worker.fetch(await signedWebhook(event('evt_doc_bad', 'payment_intent.succeeded', { amount: 1 })), env, ctx);
    expect(await res.json()).toMatchObject({ matched: false, mismatch: true });
    expect(await statusOf(env)).toBe('created');
  });

  it('B4: por referencia el producto es obligatorio y el modo test también', async () => {
    for (const over of [{ metadata: { reference: REF } }, { mode: undefined }]) {
      const env = makeEnv();
      await seed(env);
      const ev = event('evt_req', 'payment_intent.succeeded', over);
      const expectIgnored = !('mode' in over);
      if (over.mode === undefined && 'mode' in over) { delete ev.mode; }
      const res = await worker.fetch(await signedWebhook(ev), env, ctx);
      // Sin producto: 200 ignorado. Con producto nuestro y modo ausente: mismatch.
      expect(await res.json()).toMatchObject(expectIgnored ? { ok: true, ignored: 'not_ours' } : { matched: false, mismatch: true });
      expect(await statusOf(env)).toBe('created');
    }
  });

  it('por id de link también marca pagado', async () => {
    const env = makeEnv();
    await seed(env);
    const res = await worker.fetch(await signedWebhook(event('evt_bylink', 'payment_intent.succeeded', { payment_link: LINK })), env, ctx);
    expect(await res.json()).toMatchObject({ matched: true });
    expect(await statusOf(env)).toBe('paid');
  });

  it('si el id de link y la referencia apuntan a cobros distintos, es ambiguo y no se aplica', async () => {
    const env = makeEnv();
    await seed(env);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: 'plink_fixture2', object: 'payment_link', mode: 'test', url: 'https://pay.fintoc.com/plink_fixture2' }), { status: 201 })));
    const other = await worker.fetch(linkRequest({ amount: 1234, reference: 'ref0kickoff0000000002' }, await adminCookie(env)), env, ctx);
    const otherId = (await other.json()).link.linkId;
    vi.unstubAllGlobals();
    expect(otherId).not.toBe(LINK);
    const res = await worker.fetch(await signedWebhook(event('evt_cross', 'payment_intent.succeeded', { payment_link: otherId })), env, ctx);
    expect(await res.json()).toMatchObject({ matched: false, mismatch: true });
    expect(await statusOf(env)).toBe('created');
    expect(await statusOf(env, 'ref0kickoff0000000002')).toBe('created');
  });

  describe('TL #466: filtro por producto antes del 503', () => {
    const writes = (env) => env.ADMIN_KV.put.mock.calls.length;

    it('otro producto → 200 ignorado, sin escrituras', async () => {
      const env = makeEnv();
      await seed(env);
      const before = writes(env);
      const res = await worker.fetch(await signedWebhook(event('evt_other_prod', 'payment_intent.succeeded', { metadata: { reference: 'ref0desconocida00001', product: 'otro' } })), env, ctx);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ ignored: 'not_ours' });
      expect(writes(env)).toBe(before);
      expect(await statusOf(env)).toBe('created');
    });

    it('sin metadata → 200 ignorado, sin escrituras', async () => {
      const env = makeEnv();
      await seed(env);
      const before = writes(env);
      const res = await worker.fetch(await signedWebhook(event('evt_nometa', 'payment_intent.succeeded', { metadata: {} })), env, ctx);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ ignored: 'not_ours' });
      expect(writes(env)).toBe(before);
    });

    it('F3: el 503 deja un console.warn mínimo, sin referencia ni monto', async () => {
      const env = makeEnv();
      await seed(env);
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const res = await worker.fetch(await signedWebhook(event('evt_warn', 'payment_intent.succeeded', { metadata: { reference: 'ref0desconocida00001', product: 'vn' } })), env, ctx);
      expect(res.status).toBe(503);
      expect(warn).toHaveBeenCalledTimes(1);
      const line = warn.mock.calls[0][0];
      expect(JSON.parse(line)).toEqual({ evt: 'pay_webhook_record_not_found', type: 'payment_intent.succeeded', via: 'reference' });
      expect(line).not.toContain('ref0desconocida00001');
      expect(line).not.toContain('1234');
      warn.mockRestore();
    });

    it('producto nuestro con referencia desconocida de formato válido → 503 sin pay:evt', async () => {
      const env = makeEnv();
      await seed(env);
      const res = await worker.fetch(await signedWebhook(event('evt_ours_unknown', 'payment_intent.succeeded', { metadata: { reference: 'ref0desconocida00001', product: 'vn' } })), env, ctx);
      expect(res.status).toBe(503);
      expect(env.ADMIN_KV.store.has('pay:evt:evt_ours_unknown')).toBe(false);
    });

    it('producto nuestro con referencia de formato inválido o ausente → 200 ignorado, sin escrituras', async () => {
      for (const metadata of [{ reference: 'corta', product: 'vn' }, { product: 'vn' }]) {
        const env = makeEnv();
        await seed(env);
        const before = writes(env);
        const res = await worker.fetch(await signedWebhook(event('evt_badref', 'payment_intent.succeeded', { metadata })), env, ctx);
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ ignored: 'not_ours' });
        expect(writes(env)).toBe(before);
      }
    });

    it('con id de link presente se mantiene la ambigüedad aunque la referencia no calce', async () => {
      const env = makeEnv();
      await seed(env);
      const res = await worker.fetch(await signedWebhook(event('evt_amb2', 'payment_intent.succeeded', { payment_link: LINK, payment_link_id: 'plink_otro' })), env, ctx);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ matched: false, mismatch: true });
    });
  });

  it('Bugbot: referencia que no está en KV → 503, sin pay:evt, y la reentrega aplica cuando ya existe el registro', async () => {
    const env = makeEnv();
    const ev = event('evt_early', 'payment_intent.succeeded', { metadata: { reference: 'ref0temprana00000001', product: 'vn' } });
    const res = await worker.fetch(await signedWebhook(ev), env, ctx);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, retry: true });
    expect(env.ADMIN_KV.store.has('pay:evt:evt_early')).toBe(false);
    // El registro aparece después (creación tardía o KV consistente más tarde).
    vi.stubGlobal('fetch', fakeFintoc());
    expect((await worker.fetch(linkRequest({ amount: 1234, reference: 'ref0temprana00000001' }, await adminCookie(env)), env, ctx)).status).toBe(201);
    vi.unstubAllGlobals();
    const again = await worker.fetch(await signedWebhook(ev), env, ctx);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ matched: true });
    expect(await statusOf(env, 'ref0temprana00000001')).toBe('paid');
    expect(env.ADMIN_KV.store.has('pay:evt:evt_early')).toBe(true);
  });

  it('Bugbot: id de link que no está en KV → 503 y sin pay:evt', async () => {
    const env = makeEnv();
    await seed(env);
    const res = await worker.fetch(await signedWebhook(event('evt_nolink', 'payment_intent.succeeded', { payment_link: 'plink_noexiste' })), env, ctx);
    expect(res.status).toBe(503);
    expect(env.ADMIN_KV.store.has('pay:evt:evt_nolink')).toBe(false);
    expect(await statusOf(env)).toBe('created');
  });

  it('Bugbot: failed sin registro también pide reintento; un tipo no manejado responde 200 sin procesar', async () => {
    const env = makeEnv();
    const failed = await worker.fetch(await signedWebhook(event('evt_f_early', 'payment_intent.failed', { metadata: { reference: 'ref0noexiste00000001', product: 'vn' } })), env, ctx);
    expect(failed.status).toBe(503);
    expect(env.ADMIN_KV.store.has('pay:evt:evt_f_early')).toBe(false);
    const other = await worker.fetch(await signedWebhook(event('evt_other', 'checkout_session.finished')), env, ctx);
    expect(other.status).toBe(200);
    expect(await other.json()).toMatchObject({ ignored: 'unhandled_type' });
    expect(env.ADMIN_KV.store.has('pay:evt:evt_other')).toBe(false);
  });

  it('Bugbot: checkout_session.expired no cambia ningún registro (no hay campo documentado que una la sesión al link)', async () => {
    const env = makeEnv();
    await seed(env);
    const ev = { id: 'evt_cs_exp', object: 'event', type: 'checkout_session.expired', mode: 'test', data: { id: 'cs_fixture', object: 'checkout_session', mode: 'test', status: 'expired', amount: 1234, currency: 'CLP', metadata: { reference: REF, product: 'vn' } } };
    const res = await worker.fetch(await signedWebhook(ev), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ignored: 'unhandled_type' });
    expect(await statusOf(env)).toBe('created');
  });

  it('Bugbot: un link con expires_at pasado se muestra como expirado al leer; pagado manda sobre vencido', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: LINK, object: 'payment_link', mode: 'test', url: 'https://pay.fintoc.com/' + LINK, expires_at: '2020-01-01T00:00:00Z' }), { status: 201 })));
    expect((await worker.fetch(linkRequest({ amount: 1234, reference: REF, expiresAfterSeconds: 3600 }, await adminCookie(env)), env, ctx)).status).toBe(201);
    vi.unstubAllGlobals();
    expect(JSON.parse(env.ADMIN_KV.store.get('pay:link:' + LINK)).expiresAt).toBe('2020-01-01T00:00:00Z');
    expect(await statusOf(env)).toBe('expired');
    await worker.fetch(await signedWebhook(event('evt_paid_late')), env, ctx);
    expect(await statusOf(env)).toBe('paid');
  });

  it('nit TL: sin expires_at de Fintoc, se calcula creación + expiresAfterSeconds', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', fakeFintoc());
    const before = Date.now();
    expect((await worker.fetch(linkRequest({ amount: 1234, reference: REF, expiresAfterSeconds: 3600 }, await adminCookie(env)), env, ctx)).status).toBe(201);
    vi.unstubAllGlobals();
    const rec = JSON.parse(env.ADMIN_KV.store.get('pay:link:' + LINK));
    const exp = Date.parse(rec.expiresAt);
    expect(exp).toBeGreaterThanOrEqual(before + 3600 * 1000 - 1000);
    expect(exp).toBeLessThanOrEqual(Date.now() + 3600 * 1000 + 1000);
    expect(await statusOf(env)).toBe('created');
    // Pasado el plazo, se muestra expirado.
    env.ADMIN_KV.store.set('pay:link:' + LINK, JSON.stringify({ ...rec, expiresAt: new Date(Date.now() - 1000).toISOString() }));
    expect(await statusOf(env)).toBe('expired');
  });

  it('sin expires_at, el link no vence', async () => {
    const env = makeEnv();
    await seed(env);
    expect(await statusOf(env)).toBe('created');
  });

  it('TL: ids de link distintos en el mismo evento = ambiguo, no se aplica', async () => {
    const env = makeEnv();
    await seed(env);
    const ev = event('evt_amb', 'payment_intent.succeeded', { payment_link: LINK, payment_link_id: 'plink_otro' });
    const res = await worker.fetch(await signedWebhook(ev), env, ctx);
    expect(await res.json()).toMatchObject({ matched: false });
    expect(await statusOf(env)).toBe('created');
  });

  it('ignora eventos en modo real', async () => {
    const env = makeEnv();
    await seed(env);
    const live = event('evt_live', 'payment_intent.succeeded', { mode: 'live' });
    live.mode = 'live';
    const res = await worker.fetch(await signedWebhook(live), env, ctx);
    expect(await res.json()).toMatchObject({ ignored: 'non_test_mode' });
    expect(await statusOf(env)).toBe('created');
  });
});

describe('GET /api/pay/status y registro admin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('estado mínimo por referencia, X-Robots-Tag noindex, 404 si no existe o es corta', async () => {
    const env = makeEnv();
    await seed(env);
    const ok = await worker.fetch(new Request('https://contact.vientonorte.io/api/pay/status?ref=' + REF, { headers: { Origin: ORIGIN } }), env, ctx);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('X-Robots-Tag')).toMatch(/noindex/);
    expect(await ok.json()).toEqual({ ok: true, status: 'created', product: 'vn', mode: 'test' });
    expect(await statusOf(env, 'ref0noexiste000000001')).toBe(404);
    expect(await statusOf(env, 'corta0001')).toBe(404);
  });

  it('L3: rate limit por IP en status → 429 con Retry-After, sin RATE_LIMIT_KV y sin escribir ADMIN_KV', async () => {
    const env = makeEnv({ PAY_STATUS_RATE_LIMIT: '2', PAY_STATUS_RATE_WINDOW_SEC: '600' });
    const req = () => new Request('https://contact.vientonorte.io/api/pay/status?ref=' + REF, { headers: { Origin: ORIGIN, 'CF-Connecting-IP': '198.51.100.4' } });
    await worker.fetch(req(), env, ctx);
    await worker.fetch(req(), env, ctx);
    const res = await worker.fetch(req(), env, ctx);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBeTruthy();
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith('rl:'))).toBe(false);
  });

  it('sin RATE_LIMIT_KV, status igual limita y no escribe ADMIN_KV', async () => {
    const env = makeEnv({ PAY_STATUS_RATE_LIMIT: '1' });
    const req = () => new Request('https://contact.vientonorte.io/api/pay/status?ref=' + REF, { headers: { Origin: ORIGIN, 'CF-Connecting-IP': '198.51.100.5' } });
    await worker.fetch(req(), env, ctx);
    expect((await worker.fetch(req(), env, ctx)).status).toBe(429);
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith('rl:'))).toBe(false);
  });

  it('registro admin: Origin estricto, sesión, borrador sin envío y estado efectivo', async () => {
    const env = makeEnv({ EMAIL: { send: vi.fn() } });
    await seed(env);
    await worker.fetch(await signedWebhook(event('evt_paid_adm')), env, ctx);
    const cookie = await adminCookie(env);
    const anon = await worker.fetch(new Request('https://contact.vientonorte.io/api/admin/pay/records', { headers: { Origin: ORIGIN } }), env, ctx);
    expect(anon.status).toBe(401);
    const local = await worker.fetch(new Request('https://contact.vientonorte.io/api/admin/pay/records', { headers: { Origin: 'http://localhost:5173', Cookie: cookie } }), env, ctx);
    expect(local.status).toBe(403);
    const res = await worker.fetch(new Request('https://contact.vientonorte.io/api/admin/pay/records', { headers: { Origin: ORIGIN, Cookie: cookie } }), env, ctx);
    const data = await res.json();
    expect(data.records).toHaveLength(1);
    expect(data.records[0]).toMatchObject({ status: 'paid', draft: { draft: true, sent: false } });
    expect(data.records[0].draft.text).toContain('/pago/recibido/?ref=' + REF);
    expect(env.EMAIL.send).not.toHaveBeenCalled();
  });

  it('la plantilla de borrador no incluye montos ni datos personales', () => {
    const d = buildConfirmationDraft({ status: 'paid', product: 'aruma', reference: 'abc12345', amount: 999 });
    expect(d.subject).toContain('Arüma');
    expect(d.text).not.toContain('999');
  });
});

describe('Bugbot · registro admin paginado', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function fill(env, n) {
    for (let i = 0; i < n; i++) {
      env.ADMIN_KV.store.set('pay:link:plink_p' + String(i).padStart(5, '0'), JSON.stringify({ linkId: 'plink_p' + i, reference: 'ref' + String(i).padStart(16, '0'), product: 'vn', amount: 1, currency: 'CLP', mode: 'test', status: 'created', events: [] }));
    }
  }

  function paginate(env, pageSize) {
    const all = [...env.ADMIN_KV.store.keys()].filter((k) => k.startsWith('pay:link:')).sort();
    env.ADMIN_KV.list = vi.fn(async ({ prefix, cursor } = {}) => {
      const keys = [...env.ADMIN_KV.store.keys()].filter((k) => !prefix || k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const slice = keys.slice(start, start + pageSize);
      const done = start + pageSize >= keys.length;
      return { keys: slice.map((name) => ({ name })), list_complete: done, ...(done ? {} : { cursor: String(start + pageSize) }) };
    });
    return all.length;
  }

  async function listAdmin(env) {
    const cookie = await adminCookie(env);
    const res = await worker.fetch(new Request('https://contact.vientonorte.io/api/admin/pay/records', { headers: { Origin: ORIGIN, Cookie: cookie } }), env, ctx);
    return res.json();
  }

  it('sigue el cursor de KV y devuelve todos los registros', async () => {
    const env = makeEnv();
    await fill(env, 450);
    paginate(env, 100);
    const data = await listAdmin(env);
    expect(data.records).toHaveLength(450);
    expect(data.truncated).toBe(false);
    expect(env.ADMIN_KV.list.mock.calls.length).toBeGreaterThan(1);
  });

  it('con más de 1000 registros corta en el tope y marca truncated', async () => {
    const env = makeEnv();
    await fill(env, 1200);
    paginate(env, 300);
    const data = await listAdmin(env);
    expect(data.records).toHaveLength(1000);
    expect(data.truncated).toBe(true);
  });
  it('F1: con 600 registros el listado queda bajo 1000 operaciones KV', async () => {
    const env = makeEnv();
    for (let i = 0; i < 600; i++) {
      const id = 'plink_b' + String(i).padStart(5, '0');
      env.ADMIN_KV.store.set('pay:link:' + id, JSON.stringify({ linkId: id, reference: 'ref' + String(i).padStart(16, '0'), product: 'vn', amount: 1, currency: 'CLP', mode: 'test', status: 'created', events: [] }));
      if (i % 3 === 0) env.ADMIN_KV.store.set('pay:paid:' + id, JSON.stringify({ eventId: 'e' + i, at: '2026-12-17T00:00:00Z' }));
    }
    const all = [...env.ADMIN_KV.store.keys()].filter((k) => k.startsWith('pay:link:')).sort();
    env.ADMIN_KV.list = vi.fn(async ({ cursor } = {}) => {
      const start = cursor ? Number(cursor) : 0;
      const slice = all.slice(start, start + 250);
      const done = start + 250 >= all.length;
      return { keys: slice.map((name) => ({ name })), list_complete: done, ...(done ? {} : { cursor: String(start + 250) }) };
    });
    const data = await listAdmin(env);
    expect(data.records).toHaveLength(600);
    expect(data.truncated).toBe(false);
    expect(data.records.filter((r) => r.status === 'paid')).toHaveLength(200);
    const ops = env.ADMIN_KV.list.mock.calls.length + env.ADMIN_KV.get.mock.calls.length;
    expect(ops).toBeLessThanOrEqual(20);
    for (const [k] of env.ADMIN_KV.get.mock.calls) {
      if (Array.isArray(k)) expect(k.length).toBeLessThanOrEqual(100);
    }
    expect(env.ADMIN_KV.get.mock.calls.some(([k]) => Array.isArray(k))).toBe(true);
  });

});

describe('L6 · sesión con comparación en tiempo constante', () => {
  it('constantTimeEqual compara por contenido y largo', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
    expect(constantTimeEqual('', '')).toBe(true);
  });

  it('una cookie con firma alterada no abre sesión', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const ok = new Request('https://x/', { headers: { Cookie: cookie } });
    expect(await readSession(ok, env)).toBe('vientonorte');
    const bad = new Request('https://x/', { headers: { Cookie: cookie.slice(0, -1) + (cookie.endsWith('A') ? 'B' : 'A') } });
    expect(await readSession(bad, env)).toBeNull();
  });
});
