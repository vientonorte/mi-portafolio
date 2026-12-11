import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleCreateLead } from '../api/public.js';
import { SERVER_LEAD_EVENT, SERVER_LEAD_CHANNEL_AGENTS } from '../lib/ga4-mp.js';

/**
 * POST /api/leads (herramienta de agentes): el MP manda `lead_server` con
 * `channel: agents_api`, no `generate_lead`. Así un lead de agentes no cuenta
 * como conversión de Ads (esa es solo `generate_lead` del dataLayer del form web).
 */
const CORS = { 'Access-Control-Allow-Origin': '*' };
const ALLOWED_ORIGIN = 'https://vientonorte.io'; // H3: /api/leads exige Origin de la lista
const BODY = {
  name: 'Ana Prueba',
  email: 'ana@empresa.cl',
  message: 'Quiero una auditoría de accesibilidad, llámame al +56 9 8765 4321.',
  consent: true,
  consent_analytics: true,
  intent: 'consulting',
  source: 'agents',
  packageId: 'radar',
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
  new Request('https://contact.vientonorte.io/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://vientonorte.io' },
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

describe('handleCreateLead · evento Measurement Protocol (herramienta de agentes)', () => {
  it('constantes: evento lead_server y channel agents_api', () => {
    expect(SERVER_LEAD_EVENT).toBe('lead_server');
    expect(SERVER_LEAD_CHANNEL_AGENTS).toBe('agents_api');
  });

  it('un envío válido manda exactamente 1 llamada MP con lead_server y channel agents_api', async () => {
    const res = await handleCreateLead(request(BODY), { ADMIN_KV: makeKv(), GA4_MP_API_SECRET: 'test-only', ALLOWED_ORIGIN }, CORS);
    expect(res.status).toBe(201);
    expect(mpCalls).toHaveLength(1);
    const names = mpCalls[0].body.events.map((e) => e.name);
    expect(names).toEqual(['lead_server']);
    expect(names).not.toContain('generate_lead');
    expect(mpCalls[0].body.events[0].params.channel).toBe('agents_api');
  });

  it('conserva params de origen y no lleva PII (nombre, correo, teléfono ni mensaje)', async () => {
    await handleCreateLead(request(BODY), { ADMIN_KV: makeKv(), GA4_MP_API_SECRET: 'test-only', ALLOWED_ORIGIN }, CORS);
    const [event] = mpCalls[0].body.events;
    expect(event.params).toMatchObject({
      lead_type: 'consulting',
      channel: 'agents_api',
      package_id: 'radar',
    });
    const serialized = JSON.stringify(mpCalls[0].body);
    expect(serialized).not.toMatch(/Ana Prueba|ana@empresa\.cl|8765|auditoría|@/);
    for (const k of ['name', 'email', 'message', 'phone']) expect(event.params).not.toHaveProperty(k);
  });

  it('un 400 (sin consentimiento) no manda llamada MP', async () => {
    const { consent: _c, ...noConsent } = BODY;
    const res = await handleCreateLead(request(noConsent), { ADMIN_KV: makeKv(), GA4_MP_API_SECRET: 'test-only', ALLOWED_ORIGIN }, CORS);
    expect(res.status).toBe(400);
    expect(mpCalls).toHaveLength(0);
  });

  it('sin GA4_MP_API_SECRET no manda ninguna llamada MP', async () => {
    const res = await handleCreateLead(request(BODY), { ADMIN_KV: makeKv(), ALLOWED_ORIGIN }, CORS);
    expect(res.status).toBe(201);
    expect(mpCalls).toHaveLength(0);
  });
});
