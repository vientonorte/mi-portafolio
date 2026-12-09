import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleContact } from '../contact.js';
import { SERVER_LEAD_EVENT } from '../lib/ga4-mp.js';

/**
 * Dedupe de conversiones (TL 4-dic): el navegador empuja `generate_lead` al dataLayer (GTM → GA4/Ads)
 * y el worker mandaba OTRO `generate_lead` por Measurement Protocol → 2 leads por envío.
 * El worker ahora manda `lead_server`, con los mismos params y sin PII.
 */
const CORS = { 'Access-Control-Allow-Origin': '*' };
const BODY = {
  name: 'Ana Prueba',
  email: 'ana@empresa.cl',
  message: 'Quiero una auditoría de accesibilidad, llámame al +56 9 8765 4321.',
  consent: true,
  consent_analytics: true,
  intent: 'consulting',
  source: 'servicios',
  utm_source: 'google',
  utm_medium: 'cpc',
  utm_campaign: 'web-pymes',
  landing_path: '/servicios/',
  formStartedAt: Date.now() - 10_000,
};

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (key) => store.get(key) ?? null),
    put: vi.fn(async (key, value) => {
      store.set(key, value);
    }),
  };
}

const request = (body) =>
  new Request('https://contact.vientonorte.io/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

let mpCalls;

beforeEach(() => {
  mpCalls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith('https://www.google-analytics.com/mp/collect')) {
        mpCalls.push({ url, body: JSON.parse(init.body) });
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ success: 'true' }), { status: 200 });
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('handleContact · evento Measurement Protocol (dedupe con el dataLayer)', () => {
  it('la constante es lead_server y no generate_lead', () => {
    expect(SERVER_LEAD_EVENT).toBe('lead_server');
  });

  it('un envío válido manda exactamente 1 llamada MP con el event name lead_server', async () => {
    const res = await handleContact(request(BODY), { ADMIN_KV: makeKv(), GA4_MP_API_SECRET: 'test-only' }, CORS);
    expect(res.status).toBe(200);
    expect(mpCalls).toHaveLength(1);
    expect(mpCalls[0].url).toContain('measurement_id=G-G7JXJKGCDV');
    const names = mpCalls[0].body.events.map((e) => e.name);
    expect(names).toEqual(['lead_server']);
    expect(names).not.toContain('generate_lead');
  });

  it('conserva los mismos params y no lleva PII (nombre, correo, teléfono ni mensaje)', async () => {
    await handleContact(request(BODY), { ADMIN_KV: makeKv(), GA4_MP_API_SECRET: 'test-only' }, CORS);
    const [event] = mpCalls[0].body.events;
    expect(event.params).toMatchObject({
      lead_type: 'consulting',
      channel: 'contact',
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'web-pymes',
      landing_path: '/servicios/',
    });
    const serialized = JSON.stringify(mpCalls[0].body);
    expect(serialized).not.toMatch(/Ana Prueba|ana@empresa\.cl|8765|auditoría|@/);
    for (const k of ['name', 'email', 'message', 'phone']) expect(event.params).not.toHaveProperty(k);
  });

  it('sin GA4_MP_API_SECRET no manda ninguna llamada MP', async () => {
    const res = await handleContact(request(BODY), { ADMIN_KV: makeKv() }, CORS);
    expect(res.status).toBe(200);
    expect(mpCalls).toHaveLength(0);
  });
});
