/**
 * Fintoc modo prueba: crear link (admin), webhook firmado, idempotencia y registro.
 * Todo con mocks: sin red ni llaves reales.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { hmacSha256Hex, verifyFintocSignature } from '../lib/fintoc-signature.js';
import { createSessionCookie } from '../lib/session.js';
import { buildConfirmationDraft } from '../api/fintoc.js';

const ORIGIN = 'https://vientonorte.io';
const TEST_KEY = 'sk_test_fixture_only';
const WHSEC = 'whsec_fixture_only';

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
    list: vi.fn(async ({ prefix } = {}) => ({
      keys: [...store.keys()].filter((k) => !prefix || k.startsWith(prefix)).map((name) => ({ name })),
    })),
  };
}

function makeEnv(extra = {}) {
  return {
    ALLOWED_ORIGIN: ORIGIN,
    SESSION_SECRET: 'session-fixture',
    ADMIN_KV: makeKv(),
    FINTOC_SECRET_KEY: TEST_KEY,
    FINTOC_WEBHOOK_SECRET: WHSEC,
    ...extra,
  };
}

async function adminCookie(env) {
  return (await createSessionCookie('vientonorte', env)).split(';')[0];
}

function linkRequest(body, cookie) {
  return new Request('https://contact.vientonorte.io/api/pay/link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

async function signedWebhook(event, { secret = WHSEC, ts = Math.floor(Date.now() / 1000), tamper = false } = {}) {
  const raw = JSON.stringify(event);
  const sig = await hmacSha256Hex(secret, `${ts}.${raw}`);
  return new Request('https://contact.vientonorte.io/api/pay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Fintoc-Signature': `t=${ts},v1=${tamper ? sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a') : sig}` },
    body: raw,
  });
}

function fintocCreateOk(overrides = {}) {
  return vi.fn(async () =>
    new Response(
      JSON.stringify({
        id: 'plink_fixture1',
        object: 'payment_link',
        amount: 1234,
        currency: 'CLP',
        mode: 'test',
        status: 'active',
        url: 'https://pay.fintoc.com/plink_fixture1',
        ...overrides,
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    )
  );
}

const ctx = { waitUntil() {} };

describe('Fintoc · firma de webhook', () => {
  it('acepta una firma válida dentro de la tolerancia', async () => {
    const raw = '{"id":"evt_1"}';
    const ts = 1_800_000_000;
    const sig = await hmacSha256Hex(WHSEC, `${ts}.${raw}`);
    const r = await verifyFintocSignature(raw, `t=${ts},v1=${sig}`, WHSEC, { now: ts * 1000 });
    expect(r.ok).toBe(true);
  });

  it('rechaza cuerpo alterado, secreto distinto, header mal formado y timestamp viejo', async () => {
    const raw = '{"id":"evt_1"}';
    const ts = 1_800_000_000;
    const sig = await hmacSha256Hex(WHSEC, `${ts}.${raw}`);
    expect((await verifyFintocSignature(raw + ' ', `t=${ts},v1=${sig}`, WHSEC, { now: ts * 1000 })).ok).toBe(false);
    expect((await verifyFintocSignature(raw, `t=${ts},v1=${sig}`, 'otro', { now: ts * 1000 })).ok).toBe(false);
    expect((await verifyFintocSignature(raw, 'v1=abc', WHSEC, { now: ts * 1000 })).reason).toBe('malformed_header');
    expect((await verifyFintocSignature(raw, null, WHSEC)).reason).toBe('malformed_header');
    expect((await verifyFintocSignature(raw, `t=${ts},v1=${sig}`, WHSEC, { now: (ts + 600) * 1000 })).reason).toBe(
      'timestamp_out_of_tolerance'
    );
    expect((await verifyFintocSignature(raw, `t=${ts},v1=${sig}`, '')).reason).toBe('missing_secret');
  });
});

describe('POST /api/pay/link', () => {
  beforeEach(() => vi.stubGlobal('fetch', fintocCreateOk()));
  afterEach(() => vi.unstubAllGlobals());

  it('exige sesión admin', async () => {
    const env = makeEnv();
    const res = await worker.fetch(linkRequest({ amount: 1234 }, null), env, ctx);
    expect(res.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('responde 503 si no hay llave de prueba configurada o si la llave no es de prueba', async () => {
    for (const key of [undefined, 'sk_live_fixture_only']) {
      const env = makeEnv({ FINTOC_SECRET_KEY: key });
      const res = await worker.fetch(linkRequest({ amount: 1234 }, await adminCookie(env)), env, ctx);
      expect(res.status).toBe(503);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('valida monto, moneda, producto y referencia', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    for (const body of [{}, { amount: 0 }, { amount: 10.5 }, { amount: '100' }]) {
      expect((await worker.fetch(linkRequest(body, cookie), env, ctx)).status).toBe(400);
    }
    expect((await worker.fetch(linkRequest({ amount: 100, currency: 'USD' }, cookie), env, ctx)).status).toBe(400);
    expect((await worker.fetch(linkRequest({ amount: 100, product: 'otro' }, cookie), env, ctx)).status).toBe(400);
    expect((await worker.fetch(linkRequest({ amount: 100, reference: 'con espacio' }, cookie), env, ctx)).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('crea un link de prueba de uso único con el monto recibido como parámetro y guarda el registro', async () => {
    const env = makeEnv();
    const res = await worker.fetch(
      linkRequest({ amount: 1234, product: 'vn', reference: 'ref-kickoff-001', description: 'Servicio' }, await adminCookie(env)),
      env,
      ctx
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.link).toMatchObject({ linkId: 'plink_fixture1', reference: 'ref-kickoff-001', mode: 'test', status: 'created' });

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.fintoc.com/v1/payment_links');
    expect(init.headers.Authorization).toBe(TEST_KEY);
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({ amount: 1234, currency: 'CLP', max_completed_sessions: 1, metadata: { reference: 'ref-kickoff-001', product: 'vn' } });
    expect(JSON.stringify(data)).not.toContain(TEST_KEY);

    const rec = JSON.parse(env.ADMIN_KV.store.get('pay:link:plink_fixture1'));
    expect(rec.status).toBe('created');
  });

  it('es idempotente por referencia: no crea un segundo link', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    await worker.fetch(linkRequest({ amount: 1234, reference: 'ref-kickoff-002' }, cookie), env, ctx);
    const again = await worker.fetch(linkRequest({ amount: 1234, reference: 'ref-kickoff-002' }, cookie), env, ctx);
    expect(again.status).toBe(200);
    expect((await again.json()).reused).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('propaga error de Fintoc sin filtrar detalles y rechaza respuestas fuera de modo prueba', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 403 })));
    expect((await worker.fetch(linkRequest({ amount: 100 }, cookie), env, ctx)).status).toBe(502);
    vi.stubGlobal('fetch', fintocCreateOk({ mode: 'live' }));
    const res = await worker.fetch(linkRequest({ amount: 100 }, cookie), env, ctx);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('non_test_mode_rejected');
  });
});

describe('POST /api/pay/webhook', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function seed(env) {
    vi.stubGlobal('fetch', fintocCreateOk());
    await worker.fetch(linkRequest({ amount: 1234, reference: 'ref-kickoff-003' }, await adminCookie(env)), env, ctx);
    vi.unstubAllGlobals();
  }

  const paidEvent = (id = 'evt_paid_1') => ({
    id,
    object: 'event',
    type: 'payment_intent.succeeded',
    mode: 'test',
    data: { id: 'pi_fixture', mode: 'test', status: 'succeeded', amount: 1234, metadata: { reference: 'ref-kickoff-003' } },
  });

  it('responde 503 si falta el secreto del webhook', async () => {
    const env = makeEnv({ FINTOC_WEBHOOK_SECRET: undefined });
    const res = await worker.fetch(await signedWebhook(paidEvent()), env, ctx);
    expect(res.status).toBe(503);
  });

  it('rechaza firma inválida o ausente con 400 y no cambia el registro', async () => {
    const env = makeEnv();
    await seed(env);
    expect((await worker.fetch(await signedWebhook(paidEvent(), { tamper: true }), env, ctx)).status).toBe(400);
    expect((await worker.fetch(await signedWebhook(paidEvent(), { secret: 'otro' }), env, ctx)).status).toBe(400);
    const noHeader = new Request('https://contact.vientonorte.io/api/pay/webhook', { method: 'POST', body: '{}' });
    expect((await worker.fetch(noHeader, env, ctx)).status).toBe(400);
    expect(JSON.parse(env.ADMIN_KV.store.get('pay:link:plink_fixture1')).status).toBe('created');
  });

  it('marca el pago como recibido y es idempotente ante reintentos', async () => {
    const env = makeEnv();
    await seed(env);
    const first = await worker.fetch(await signedWebhook(paidEvent()), env, ctx);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, matched: true });
    expect(JSON.parse(env.ADMIN_KV.store.get('pay:link:plink_fixture1')).status).toBe('paid');

    const retry = await worker.fetch(await signedWebhook(paidEvent()), env, ctx);
    expect(await retry.json()).toMatchObject({ ok: true, duplicate: true });
    expect(JSON.parse(env.ADMIN_KV.store.get('pay:link:plink_fixture1')).events).toHaveLength(1);
  });

  it('un fallo posterior no revierte un pago confirmado', async () => {
    const env = makeEnv();
    await seed(env);
    await worker.fetch(await signedWebhook(paidEvent()), env, ctx);
    const failed = { ...paidEvent('evt_failed_1'), type: 'payment_intent.failed' };
    await worker.fetch(await signedWebhook(failed), env, ctx);
    expect(JSON.parse(env.ADMIN_KV.store.get('pay:link:plink_fixture1')).status).toBe('paid');
  });

  it('ignora eventos en modo real', async () => {
    const env = makeEnv();
    await seed(env);
    const live = { ...paidEvent('evt_live_1'), mode: 'live', data: { ...paidEvent().data, mode: 'live' } };
    const res = await worker.fetch(await signedWebhook(live), env, ctx);
    expect(await res.json()).toMatchObject({ ignored: 'non_test_mode' });
    expect(JSON.parse(env.ADMIN_KV.store.get('pay:link:plink_fixture1')).status).toBe('created');
  });

  it('acepta un evento sin registro asociado sin fallar', async () => {
    const env = makeEnv();
    const res = await worker.fetch(await signedWebhook(paidEvent('evt_unknown')), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ matched: false });
  });
});

describe('GET /api/pay/status y registro admin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('devuelve solo estado mínimo por referencia y 404 si no existe', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', fintocCreateOk());
    await worker.fetch(linkRequest({ amount: 1234, reference: 'ref-kickoff-004' }, await adminCookie(env)), env, ctx);
    const ok = await worker.fetch(new Request('https://contact.vientonorte.io/api/pay/status?ref=ref-kickoff-004', { headers: { Origin: ORIGIN } }), env, ctx);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, status: 'created', product: 'vn', mode: 'test' });
    const nf = await worker.fetch(new Request('https://contact.vientonorte.io/api/pay/status?ref=no-existe-00', { headers: { Origin: ORIGIN } }), env, ctx);
    expect(nf.status).toBe(404);
  });

  it('el registro admin exige sesión y entrega borrador de correo sin enviar', async () => {
    const env = makeEnv({ EMAIL: { send: vi.fn() } });
    vi.stubGlobal('fetch', fintocCreateOk());
    const cookie = await adminCookie(env);
    await worker.fetch(linkRequest({ amount: 1234, reference: 'ref-kickoff-005' }, cookie), env, ctx);
    const anon = await worker.fetch(new Request('https://contact.vientonorte.io/api/admin/pay/records', { headers: { Origin: ORIGIN } }), env, ctx);
    expect(anon.status).toBe(401);
    const res = await worker.fetch(new Request('https://contact.vientonorte.io/api/admin/pay/records', { headers: { Origin: ORIGIN, Cookie: cookie } }), env, ctx);
    const data = await res.json();
    expect(data.records).toHaveLength(1);
    expect(data.records[0].draft).toMatchObject({ draft: true, sent: false });
    expect(env.EMAIL.send).not.toHaveBeenCalled();
  });

  it('la plantilla de borrador no incluye montos ni datos personales', () => {
    const d = buildConfirmationDraft({ status: 'paid', product: 'aruma', reference: 'abc12345', amount: 999 });
    expect(d.subject).toContain('Arüma');
    expect(d.text).not.toContain('999');
  });
});
