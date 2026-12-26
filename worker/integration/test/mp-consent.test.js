import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, callTimed, clearKv, makeEmailMock, mockOutbound, readCollection } from './helpers.js';

/**
 * Miniflare (fetch handler real en workerd): PO 9-dic + Hackdr.
 * H2 · lead_server (/api/contact, /api/leads) y book_call (/api/booking) solo con consent_analytics === true.
 * H1 · lead_type / package_id por allowlist ('other' si no está).
 * H4 · MP en ctx.waitUntil con AbortSignal.timeout(2000): GA colgado no retiene la respuesta.
 */
const MP = 'https://www.google-analytics.com/mp/collect';
const SECRET = { GA4_MP_API_SECRET: 'test-only' };
const SYNTH = 'persona.sintetica@example.test';

const contact = (extra) => ({
  name: 'Ana Pyme',
  email: 'ana@empresa.cl',
  message: 'Quiero rehacer la web de mi pyme este trimestre.',
  consent: true,
  formStartedAt: Date.now() - 10_000,
  intent: 'Web nueva',
  source: 'servicios',
  ...extra,
});
const lead = (extra) => ({ name: 'Luis', email: 'luis@empresa.cl', message: 'Necesito una revisión UX.', consent: true, intent: 'consulting', ...extra });
const booking = (extra) => ({ origin: 'servicios', intent: 'kickoff', packageId: 'radar', ...extra });

const ROUTES = [
  ['/api/contact', contact, 200, 'lead_server'],
  ['/api/leads', lead, 201, 'lead_server'],
  ['/api/booking', booking, 201, 'book_call'],
];

let EMAIL;
beforeEach(async () => {
  await clearKv();
  EMAIL = makeEmailMock();
});
afterEach(() => vi.restoreAllMocks());

const mpOf = (calls) => calls.filter((c) => c.url.startsWith(MP));

describe.each(ROUTES)('%s · consent_analytics (fail-closed)', (path, body, status, eventName) => {
  it(`true → 1 MP ${eventName}`, async () => {
    const { calls } = mockOutbound();
    const res = await call(path, { method: 'POST', body: body({ consent_analytics: true }), envOverrides: { EMAIL, ...SECRET } });
    expect(res.status).toBe(status);
    expect(mpOf(calls).map((c) => c.body.events[0].name)).toEqual([eventName]);
  });
  it('false → 0 MP', async () => {
    const { calls } = mockOutbound();
    const res = await call(path, { method: 'POST', body: body({ consent_analytics: false }), envOverrides: { EMAIL, ...SECRET } });
    expect(res.status).toBe(status);
    expect(mpOf(calls)).toHaveLength(0);
  });
  it('falta → 0 MP', async () => {
    const { calls } = mockOutbound();
    const res = await call(path, { method: 'POST', body: body({}), envOverrides: { EMAIL, ...SECRET } });
    expect(res.status).toBe(status);
    expect(mpOf(calls)).toHaveLength(0);
  });
  it('correo sintético en intent/packageId → MP con "other", sin @', async () => {
    const { calls } = mockOutbound();
    await call(path, {
      method: 'POST',
      body: body({ consent_analytics: true, intent: `${SYNTH} +56 9 1111 2222`, packageId: SYNTH }),
      envOverrides: { EMAIL, ...SECRET },
    });
    const [mp] = mpOf(calls);
    expect(mp).toBeTruthy();
    const params = mp.body.events[0].params;
    expect(params.lead_type ?? params.intent).toBe('other');
    expect(params.package_id).toBe('other');
    expect(JSON.stringify(mp.body)).not.toMatch(/@|example\.test|1111/);
  });
  it('GA colgado: la respuesta vuelve en el acto; el MP se aborta a los 2 s en segundo plano', async () => {
    const { calls } = mockOutbound({ hangMp: true });
    const { res, elapsedMs, background } = await callTimed(path, { body: body({ consent_analytics: true }), envOverrides: { EMAIL, ...SECRET } });
    expect(res.status).toBe(status);
    expect(elapsedMs).toBeLessThan(1000);
    const [mp] = mpOf(calls);
    expect(mp.signal).toBeTruthy();
    const t0 = Date.now();
    await background;
    expect(mp.signal.aborted).toBe(true);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe('/api/booking · Q2 allowlist de origin en book_call', () => {
  it('un correo sintético en origin llega a MP como "other"; KV guarda el original', async () => {
    const { calls } = mockOutbound();
    const res = await call('/api/booking', { method: 'POST', body: booking({ origin: SYNTH, consent_analytics: true }), envOverrides: { EMAIL, ...SECRET } });
    expect(res.status).toBe(201);
    const [mp] = mpOf(calls);
    expect(mp.body.events[0].params.origin).toBe('other');
    expect(JSON.stringify(mp.body)).not.toContain('example.test');
    expect(JSON.stringify(await readCollection('vn:bookings'))).toContain(SYNTH);
  });
});
