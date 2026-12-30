import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, clearKv, makeEmailMock, mockOutbound, ORIGIN, readCollection } from './helpers.js';
import { env } from 'cloudflare:test';

/**
 * Miniflare (fetch handler real + KV real): Sprint 4 · H3 + A6.
 * H3 · POST /api/leads: Origin obligatorio y de la lista; límite por IP (KV) → 429 sin evento MP.
 * A6 · stripControl en name/intent/source (/api/contact) e intent (/api/leads).
 * El formulario real (/api/contact) sigue funcionando igual.
 *
 * Correos: el binding EMAIL es un mock; se verifica que solo se manda a CONTACT_INBOX (el inbox de
 * pruebas, `inbox-test@vientonorte.test`) y al email del propio visitante. `env.qa` real (wrangler
 * [env.qa], correos solo a qa@) todavía no está en main (PR #406); esto no hace deploy ni toca Cloudflare.
 */
const MP = 'https://www.google-analytics.com/mp/collect';
const SECRET = { GA4_MP_API_SECRET: 'test-only' };
const IP = { 'CF-Connecting-IP': '203.0.113.77' };
const INBOX = 'inbox-test@vientonorte.test';

const lead = (extra = {}) => ({
  name: 'Luis Prueba',
  email: 'luis@empresa.cl',
  message: 'Necesito una revisión UX de mi sitio.',
  consent: true,
  consent_analytics: true,
  intent: 'consulting',
  ...extra,
});
const postLead = (opts = {}) =>
  call('/api/leads', { method: 'POST', headers: IP, envOverrides: SECRET, body: lead(), ...opts });
const mpOf = (calls) => calls.filter((c) => c.url.startsWith(MP));

let EMAIL;
beforeEach(async () => {
  await clearKv();
  EMAIL = makeEmailMock();
});
afterEach(() => vi.restoreAllMocks());

describe('H3 · /api/leads exige Origin permitido', () => {
  it('sin Origin → 403, sin lead, sin MP, sin KV', async () => {
    const { calls } = mockOutbound();
    const res = await postLead({ origin: null });
    expect(res.status).toBe(403);
    expect(mpOf(calls)).toHaveLength(0);
    expect((await env.ADMIN_KV.list()).keys).toHaveLength(0);
  });

  it.each(['https://evil.example', 'http://localhost:9999', 'http://127.0.0.1:8080'])(
    'Origin %s fuera de ALLOWED_ORIGIN → 403',
    async (origin) => {
      const { calls } = mockOutbound();
      const res = await postLead({ origin });
      expect(res.status).toBe(403);
      expect(mpOf(calls)).toHaveLength(0);
      expect(await readCollection('vn:leads')).toHaveLength(0);
    }
  );

  it('Origin de la lista (vientonorte.io) → 201', async () => {
    mockOutbound();
    const res = await postLead({ origin: ORIGIN });
    expect(res.status).toBe(201);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('localhost contra el host de producción → 403', async () => {
    mockOutbound();
    const res = await postLead({ origin: 'http://localhost:3000' });
    expect(res.status).toBe(403);
    expect(await readCollection('vn:leads')).toHaveLength(0);
  });
});

describe('H3 · límite de envíos por IP en /api/leads', () => {
  it('prueba simulada: 20 POST seguidos → 5 × 201, 15 × 429 y solo 5 eventos MP (antes 20)', async () => {
    const { calls } = mockOutbound();
    const statuses = [];
    for (let i = 0; i < 20; i += 1) statuses.push((await postLead()).status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    expect(mpOf(calls)).toHaveLength(5);
    expect(await readCollection('vn:leads')).toHaveLength(5);
  });

  it('el 429 lleva Retry-After y CORS, no persiste lead y no manda MP', async () => {
    const { calls } = mockOutbound();
    const overrides = { ...SECRET, LEADS_RATE_LIMIT: '1' };
    expect((await postLead({ envOverrides: overrides })).status).toBe(201);
    const res = await postLead({ envOverrides: overrides });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(mpOf(calls)).toHaveLength(1);
    expect(await readCollection('vn:leads')).toHaveLength(1);
  });

  it('otra IP no hereda el bloqueo y ADMIN_KV no guarda claves rl:leads ni la IP en claro', async () => {
    mockOutbound();
    const overrides = { ...SECRET, LEADS_RATE_LIMIT: '1' };
    expect((await postLead({ envOverrides: overrides })).status).toBe(201);
    expect((await postLead({ envOverrides: overrides })).status).toBe(429);
    expect(
      (await postLead({ envOverrides: overrides, headers: { 'CF-Connecting-IP': '198.51.100.8' } })).status
    ).toBe(201);
    const { keys } = await env.ADMIN_KV.list({ prefix: 'rl:leads:' });
    expect(keys).toHaveLength(0);
    const listed = await env.ADMIN_KV.list();
    for (const k of listed.keys) expect(k.name).not.toContain('203.0.113.77');
  });
});

describe('H3 · el formulario real (/api/contact) sigue igual', () => {
  const contact = (extra = {}) => ({
    name: 'Ana Pyme',
    email: 'ana@empresa.cl',
    message: 'Quiero rehacer la web de mi pyme este trimestre.',
    consent: true,
    consent_analytics: true,
    formStartedAt: Date.now() - 10_000,
    intent: 'Web nueva',
    source: 'servicios',
    ...extra,
  });

  it('200, correo solo al inbox de pruebas + confirmación al visitante, 1 MP; sin consumir cupo de /api/leads', async () => {
    const { calls } = mockOutbound();
    const res = await call('/api/contact', { method: 'POST', headers: IP, body: contact(), envOverrides: { EMAIL, ...SECRET } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, emailed: true });
    expect(EMAIL.send.mock.calls.map(([m]) => m.to)).toEqual([INBOX, 'ana@empresa.cl']);
    expect(mpOf(calls)).toHaveLength(1);
    const { keys } = await env.ADMIN_KV.list({ prefix: 'rl:leads:' });
    expect(keys).toHaveLength(0);
    const listed = await env.ADMIN_KV.list();
    expect(listed.keys.some((k) => k.name.startsWith('rl:'))).toBe(false);
  });

  it('agotar el cupo de /api/leads no bloquea /api/contact desde la misma IP', async () => {
    mockOutbound();
    const overrides = { ...SECRET, LEADS_RATE_LIMIT: '1', EMAIL };
    await postLead({ envOverrides: overrides });
    expect((await postLead({ envOverrides: overrides })).status).toBe(429);
    const res = await call('/api/contact', { method: 'POST', headers: IP, body: contact(), envOverrides: overrides });
    expect(res.status).toBe(200);
  });
});

describe('A6 · stripControl en el correo y el KV', () => {
  it('/api/contact: CRLF en name/intent/source → asunto de una línea y sin líneas falsas', async () => {
    mockOutbound();
    const res = await call('/api/contact', {
      method: 'POST',
      headers: IP,
      envOverrides: { EMAIL },
      body: {
        name: 'Ana\r\nBcc: victima@evil.example',
        email: 'ana@empresa.cl',
        message: 'Quiero rehacer la web de mi pyme este trimestre.',
        consent: true,
        formStartedAt: Date.now() - 10_000,
        intent: 'consulting\r\nBcc: x@evil.example',
        source: 'form\nEmail: falso@evil.example',
      },
    });
    expect(res.status).toBe(200);
    const admin = EMAIL.send.mock.calls[0][0];
    expect(admin.to).toBe(INBOX);
    expect(admin.subject).not.toMatch(/[\r\n]/);
    expect(admin.replyTo.name).not.toMatch(/[\r\n]/);
    const lines = admin.text.split('\n');
    expect(lines.some((l) => l.startsWith('Bcc:'))).toBe(false);
    expect(lines.filter((l) => l.startsWith('Email: '))).toHaveLength(1);
    const [stored] = await readCollection('vn:leads');
    for (const f of ['name', 'intent', 'source']) expect(stored[f]).not.toMatch(/[\r\n]/);
  });

  it('/api/leads: CRLF en intent → una línea en KV; MP lo manda como "other" y sin PII', async () => {
    const { calls } = mockOutbound();
    const res = await postLead({ body: lead({ intent: 'consulting\r\nBcc: x@evil.example' }) });
    expect(res.status).toBe(201);
    const [stored] = await readCollection('vn:leads');
    expect(stored.intent).toBe('consulting Bcc: x@evil.example');
    const [mp] = mpOf(calls);
    expect(mp.body.events[0].params.lead_type).toBe('other');
    expect(JSON.stringify(mp.body)).not.toMatch(/evil|@|Luis/);
  });
});
