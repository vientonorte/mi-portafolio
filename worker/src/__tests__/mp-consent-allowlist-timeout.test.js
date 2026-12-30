import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleContact } from '../contact.js';
import { handleCreateLead, handleCreateBooking } from '../api/public.js';
import {
  MP_TIMEOUT_MS,
  hasAnalyticsConsent,
  mpLeadType,
  mpPackageId,
  mpOrigin,
  sendGa4MpEvent,
} from '../lib/ga4-mp.js';

/**
 * PO 9-dic + Hackdr (#420 → #421):
 *  H2 · lead_server y book_call solo salen con `consent_analytics === true` (fail-closed). El `consent`
 *       del formulario es el permiso para ser contactado y NO sirve de gate.
 *  H1 · lead_type y package_id por allowlist; lo desconocido llega como 'other'.
 *  H4 · el MP no bloquea la respuesta (ctx.waitUntil) y se aborta a los 2 s.
 * Datos sintéticos; fetch mockeado: nada sale a Google.
 */
const CORS = { 'Access-Control-Allow-Origin': '*' };
const MP = 'https://www.google-analytics.com/mp/collect';
const SYNTH_EMAIL = 'persona.sintetica@example.test';

function makeKv() {
  const store = new Map();
  return {
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
  };
}
const env = (extra = {}) => ({
  ADMIN_KV: makeKv(),
  GA4_MP_API_SECRET: 'test-only',
  ALLOWED_ORIGIN: 'https://vientonorte.io', // H3: /api/leads exige Origin de la lista
  ...extra,
});
const req = (path, body) =>
  new Request(`https://contact.vientonorte.io${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://vientonorte.io' },
    body: JSON.stringify(body),
  });

const CONTACT = {
  name: 'Ana Prueba',
  email: 'ana@empresa.cl',
  message: 'Necesito una web para mi local, gracias.',
  consent: true,
  intent: 'Web nueva',
  source: 'servicios',
  formStartedAt: Date.now() - 10_000,
};
const LEAD = { name: 'Luis', email: 'luis@empresa.cl', message: 'Necesito una revisión UX.', consent: true, intent: 'consulting' };
const BOOKING = { origin: 'servicios', intent: 'kickoff', packageId: 'radar' };

let mpCalls;
let hang;
beforeEach(() => {
  mpCalls = [];
  hang = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith(MP)) {
        mpCalls.push({ url, body: JSON.parse(init.body), signal: init.signal });
        if (hang) {
          return new Promise((_, reject) => {
            init.signal?.addEventListener('abort', () => reject(init.signal.reason ?? new Error('aborted')));
          });
        }
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ success: 'true' }), { status: 200 });
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const CASES = [
  ['contact', (b, c) => handleContact(req('/api/contact', { ...CONTACT, ...b }), env(), CORS, c), 200, 'lead_server'],
  ['leads', (b, c) => handleCreateLead(req('/api/leads', { ...LEAD, ...b }), env(), CORS, { ctx: c }), 201, 'lead_server'],
  ['booking', (b, c) => handleCreateBooking(req('/api/booking', { ...BOOKING, ...b }), env(), CORS, c), 201, 'book_call'],
];

describe('H2 · consentimiento de analítica (consent_analytics) en el worker', () => {
  it('hasAnalyticsConsent: solo true booleano', () => {
    expect(hasAnalyticsConsent({ consent_analytics: true })).toBe(true);
    for (const v of [false, 'true', 1, null, undefined, {}]) {
      expect(hasAnalyticsConsent({ consent_analytics: v })).toBe(false);
    }
    expect(hasAnalyticsConsent({})).toBe(false);
    expect(hasAnalyticsConsent(null)).toBe(false);
    // el consent de contacto no cuenta
    expect(hasAnalyticsConsent({ consent: true })).toBe(false);
  });

  describe.each(CASES)('%s', (_name, run, status, eventName) => {
    it(`consent_analytics: true → 1 MP (${eventName})`, async () => {
      const res = await run({ consent_analytics: true });
      expect(res.status).toBe(status);
      expect(mpCalls.map((c) => c.body.events[0].name)).toEqual([eventName]);
    });
    it('consent_analytics: false → 0 MP, la respuesta no cambia', async () => {
      const res = await run({ consent_analytics: false });
      expect(res.status).toBe(status);
      expect(mpCalls).toHaveLength(0);
    });
    it('sin consent_analytics (falta) → 0 MP (fail-closed)', async () => {
      const res = await run({});
      expect(res.status).toBe(status);
      expect(mpCalls).toHaveLength(0);
    });
    it("consent_analytics: 'true' (string) → 0 MP", async () => {
      await run({ consent_analytics: 'true' });
      expect(mpCalls).toHaveLength(0);
    });
  });
});

describe('H1 · allowlist de lead_type y package_id', () => {
  it('mpLeadType / mpPackageId', () => {
    expect(mpLeadType('Web nueva', 'contact')).toBe('Web nueva');
    expect(mpLeadType('consulting', 'form')).toBe('consulting');
    expect(mpLeadType('', 'contact')).toBe('contact');
    expect(mpLeadType(SYNTH_EMAIL, 'contact')).toBe('other');
    expect(mpLeadType('<script>alert(1)</script>', 'contact')).toBe('other');
    expect(mpPackageId('radar')).toBe('radar');
    expect(mpPackageId('')).toBe('');
    expect(mpPackageId(SYNTH_EMAIL)).toBe('other');
  });

  it.each(CASES)('%s: un correo sintético en lead_type/package_id nunca llega a MP', async (_n, run) => {
    await run({ consent_analytics: true, intent: `${SYNTH_EMAIL} +56 9 1111 2222`, packageId: SYNTH_EMAIL });
    expect(mpCalls).toHaveLength(1);
    const serialized = JSON.stringify(mpCalls[0].body);
    expect(serialized).not.toContain('example.test');
    expect(serialized).not.toContain('@');
    expect(serialized).not.toMatch(/1111/);
    const params = mpCalls[0].body.events[0].params;
    expect(params.package_id).toBe('other');
    expect(params.lead_type ?? params.intent).toBe('other');
  });
});

describe('Q2 · allowlist de origin en book_call', () => {
  const bookingCase = CASES.find(([n]) => n === 'booking')[1];

  it('mpOrigin: constantes pasan; vacío se omite; texto libre → other', () => {
    for (const v of ['ads-a11y-landing', 'consultoria-hero', 'free-radar', 'calendar-cta', 'servicios']) {
      expect(mpOrigin(v)).toBe(v);
    }
    expect(mpOrigin('')).toBe('');
    expect(mpOrigin(SYNTH_EMAIL)).toBe('other');
    expect(mpOrigin('<script>alert(1)</script>')).toBe('other');
  });

  it('un correo sintético en origin nunca llega a MP, pero se sigue guardando tal cual', async () => {
    const e = env();
    const res = await handleCreateBooking(
      req('/api/booking', { ...BOOKING, origin: SYNTH_EMAIL, consent_analytics: true }),
      e,
      CORS
    );
    expect(res.status).toBe(201);
    expect(mpCalls).toHaveLength(1);
    const params = mpCalls[0].body.events[0].params;
    expect(params.origin).toBe('other');
    expect(JSON.stringify(mpCalls[0].body)).not.toContain('example.test');
    const stored = JSON.stringify(await Promise.all(e.ADMIN_KV.put.mock.calls.map(async ([k, v]) => [k, v])));
    expect(stored).toContain(SYNTH_EMAIL);
  });

  it('un origin de la lista llega igual a MP', async () => {
    await bookingCase({ origin: 'ads-a11y-landing', consent_analytics: true });
    expect(mpCalls[0].body.events[0].params.origin).toBe('ads-a11y-landing');
  });
});

describe('H4 · el MP no bloquea la respuesta', () => {
  it(`sendGa4MpEvent usa AbortSignal.timeout(${MP_TIMEOUT_MS})`, async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    await sendGa4MpEvent(env(), { eventName: 'lead_server', params: {} });
    expect(spy).toHaveBeenCalledWith(2000);
    expect(MP_TIMEOUT_MS).toBe(2000);
    expect(fetch.mock.calls[0][1].redirect).toBe('manual');
  });

  it('si GA se cuelga, sendGa4MpEvent termina por timeout (sin lanzar)', async () => {
    hang = true;
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const c = new AbortController();
      setTimeout(() => c.abort(new DOMException('timeout', 'TimeoutError')), 20);
      return c.signal;
    });
    const r = await sendGa4MpEvent(env(), { eventName: 'lead_server', params: {} });
    expect(r).toEqual({ ok: false, error: 'network' });
  });

  it.each(CASES)('%s: con fetch MP colgado la respuesta vuelve en el acto y el envío queda en ctx.waitUntil', async (_n, run, status) => {
    hang = true;
    const waits = [];
    const ctx = { waitUntil: vi.fn((p) => waits.push(p)) };
    const t0 = Date.now();
    const res = await run({ consent_analytics: true }, ctx);
    const elapsed = Date.now() - t0;
    expect(res.status).toBe(status);
    expect(elapsed).toBeLessThan(500);
    expect(mpCalls).toHaveLength(1);
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
    expect(mpCalls[0].signal).toBeInstanceOf(AbortSignal);
  });
});
