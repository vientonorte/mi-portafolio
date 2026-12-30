/**
 * H3 · POST /api/leads (hallazgo Hackdr 9-dic) + A6 (stripControl en intent).
 *
 * - Origin obligatorio y dentro de ALLOWED_ORIGIN (lista exacta): sin Origin o ajeno → 403,
 *   sin KV, sin lead, sin MP.
 * - Rate limit por IP (prefijo `rl:leads:`, IP hasheada, LEADS_RATE_LIMIT/WINDOW_SEC) → 429 +
 *   Retry-After, sin lead nuevo y sin evento de conversión MP.
 * - 20 POST seguidos ya no producen 20 eventos MP.
 * - /api/contact (el formulario real) no se ve afectado y conserva su contador propio.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { handleCreateLead } from '../api/public.js';
import { stripControl } from '../lib/sanitize.js';
import { strictAllowedOrigin } from '../lib/cors.js';
import {
  checkLeadsRateLimit,
  DEFAULT_LEADS_RATE_LIMIT,
  LEADS_RATE_LIMIT_PREFIX,
  RATE_LIMIT_PREFIX,
} from '../lib/antibot.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';

const ORIGIN = 'https://vientonorte.io';
const IP = '203.0.113.9';
const MP = 'https://www.google-analytics.com/mp/collect';

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
    list: vi.fn(async () => ({ keys: [] })),
  };
}

function makeEnv(extra = {}) {
  const env = {
    ADMIN_KV: makeKv(),
    GA4_MP_API_SECRET: 'test-only',
    ALLOWED_ORIGIN: `${ORIGIN},https://www.vientonorte.io,http://localhost:5173`,
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) {
    attachRateLimitDo(env);
  }
  return env;
}

const LEAD = {
  name: 'Luis Prueba',
  email: 'luis@empresa.cl',
  message: 'Necesito una revisión UX de mi sitio.',
  consent: true,
  consent_analytics: true,
  intent: 'consulting',
};

function leadReq(body = LEAD, { origin = ORIGIN, ip = IP } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip };
  if (origin !== null) headers.Origin = origin;
  return new Request('https://contact.vientonorte.io/api/leads', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function ctxStub() {
  const pending = [];
  return { waitUntil: (p) => pending.push(p), settle: () => Promise.allSettled(pending) };
}

let mpCalls;
beforeEach(() => {
  mpCalls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.startsWith(MP)) {
        mpCalls.push({ url, body: JSON.parse(init.body) });
        return new Response(null, { status: 204 });
      }
      return new Response('{}', { status: 200 });
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function post(env, req) {
  const ctx = ctxStub();
  const res = await worker.fetch(req, env, ctx);
  await ctx.settle();
  return res;
}

const leadKeys = (env) => [...env.ADMIN_KV.store.keys()].filter((k) => !k.startsWith('rl:'));

describe('H3 · Origin estricto en /api/leads', () => {
  it('strictAllowedOrigin: exige cabecera y coincidencia exacta con ALLOWED_ORIGIN', () => {
    const env = makeEnv();
    const r = (origin) =>
      new Request('https://x.test/', origin === null ? {} : { headers: { Origin: origin } });
    expect(strictAllowedOrigin(r(ORIGIN), env)).toBe(ORIGIN);
    expect(strictAllowedOrigin(r(null), env)).toBeNull();
    expect(strictAllowedOrigin(r('https://evil.example'), env)).toBeNull();
    expect(strictAllowedOrigin(r('https://vientonorte.io.evil.example'), env)).toBeNull();
    // En host de producción, localhost solo si está en la lista exacta.
    expect(strictAllowedOrigin(r('http://localhost:5173'), env)).toBe('http://localhost:5173');
    expect(strictAllowedOrigin(r('http://localhost:9999'), env)).toBeNull();
    expect(strictAllowedOrigin(r('http://127.0.0.1:5173'), env)).toBeNull();
    // sin lista configurada → falla cerrado
    expect(strictAllowedOrigin(r(ORIGIN), { ALLOWED_ORIGIN: '' })).toBeNull();
    expect(strictAllowedOrigin(r(ORIGIN), {})).toBeNull();
  });

  it('sin Origin → 403, sin lead, sin MP, sin contar rate limit', async () => {
    const env = makeEnv();
    const res = await post(env, leadReq(LEAD, { origin: null }));
    expect(res.status).toBe(403);
    expect((await res.json()).ok).toBe(false);
    expect(env.ADMIN_KV.store.size).toBe(0);
    expect(mpCalls).toHaveLength(0);
  });

  it.each([
    'https://evil.example',
    'null',
    'http://localhost:9999',
    'http://127.0.0.1:8080',
  ])('Origin %s fuera de la lista → 403 sin lead ni MP', async (origin) => {
    const env = makeEnv();
    const res = await post(env, leadReq(LEAD, { origin }));
    expect(res.status).toBe(403);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(env.ADMIN_KV.store.size).toBe(0);
    expect(mpCalls).toHaveLength(0);
  });

  it('handleCreateLead directo sin Origin también rechaza (la guarda vive en el handler)', async () => {
    const env = makeEnv();
    const res = await handleCreateLead(leadReq(LEAD, { origin: null }), env, {}, { ctx: ctxStub() });
    expect(res.status).toBe(403);
  });

  it('Origin permitido → 201 con CORS del origin y 1 evento MP', async () => {
    const env = makeEnv();
    const res = await post(env, leadReq());
    expect(res.status).toBe(201);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(mpCalls).toHaveLength(1);
    expect(leadKeys(env)).toHaveLength(1);
  });

  it('OPTIONS (preflight) del origin permitido sigue respondiendo 204', async () => {
    const env = makeEnv();
    const res = await post(
      env,
      new Request('https://contact.vientonorte.io/api/leads', {
        method: 'OPTIONS',
        headers: { Origin: ORIGIN },
      })
    );
    expect(res.status).toBe(204);
  });
});

describe('H3 · rate limit por IP en /api/leads', () => {
  it('por defecto 5 por ventana; el 6.º responde 429 con Retry-After y sin lead ni MP', async () => {
    expect(DEFAULT_LEADS_RATE_LIMIT).toBe(5);
    const env = makeEnv();
    for (let i = 0; i < 5; i += 1) expect((await post(env, leadReq())).status).toBe(201);
    expect(mpCalls).toHaveLength(5);
    const leadsBefore = JSON.parse(env.ADMIN_KV.store.get('vn:leads')).length;

    const res = await post(env, leadReq());
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(mpCalls).toHaveLength(5); // el 429 no manda evento de conversión
    expect(JSON.parse(env.ADMIN_KV.store.get('vn:leads'))).toHaveLength(leadsBefore);
  });

  it('prueba simulada de H3: 20 POST seguidos ya no generan 20 conversiones', async () => {
    const env = makeEnv();
    const statuses = [];
    for (let i = 0; i < 20; i += 1) statuses.push((await post(env, leadReq())).status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    expect(mpCalls).toHaveLength(5);
    expect(mpCalls.length).toBeLessThan(20);
  });

  it('también cuenta los inválidos (400): no se puede inflar el KV con basura', async () => {
    const env = makeEnv();
    for (let i = 0; i < 5; i += 1) {
      expect((await post(env, leadReq({ ...LEAD, email: 'malo' }))).status).toBe(400);
    }
    expect((await post(env, leadReq())).status).toBe(429);
    expect(mpCalls).toHaveLength(0);
  });

  it('LEADS_RATE_LIMIT / LEADS_RATE_WINDOW_SEC configurables', async () => {
    const env = makeEnv({ LEADS_RATE_LIMIT: '2', LEADS_RATE_WINDOW_SEC: '120' });
    expect((await post(env, leadReq())).status).toBe(201);
    expect((await post(env, leadReq())).status).toBe(201);
    const res = await post(env, leadReq());
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeLessThanOrEqual(120);
  });

  it('el límite es por IP: otra IP no queda bloqueada', async () => {
    const env = makeEnv({ LEADS_RATE_LIMIT: '1' });
    expect((await post(env, leadReq(LEAD, { ip: '198.51.100.1' }))).status).toBe(201);
    expect((await post(env, leadReq(LEAD, { ip: '198.51.100.1' }))).status).toBe(429);
    expect((await post(env, leadReq(LEAD, { ip: '198.51.100.2' }))).status).toBe(201);
  });

  it('la ventana siguiente vuelve a permitir envíos', async () => {
    const env = makeEnv({ LEADS_RATE_LIMIT: '1', LEADS_RATE_WINDOW_SEC: '60' });
    const req = leadReq();
    const t0 = 1_700_000_000_000;
    expect((await checkLeadsRateLimit(env, req, t0)).limited).toBe(false);
    expect((await checkLeadsRateLimit(env, req, t0 + 1000)).limited).toBe(true);
    expect((await checkLeadsRateLimit(env, req, t0 + 61_000)).limited).toBe(false);
  });

  it('el contador de leads no escribe rl:leads en ADMIN_KV ni guarda la IP en claro', async () => {
    const env = makeEnv();
    await post(env, leadReq());
    const keys = [...env.ADMIN_KV.store.keys()].filter((k) => k.startsWith(LEADS_RATE_LIMIT_PREFIX));
    expect(keys).toHaveLength(0);
    expect([...env.ADMIN_KV.store.keys()].some((k) => String(k).includes(IP))).toBe(false);
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith(RATE_LIMIT_PREFIX))).toBe(false);
  });

  it('sin Durable Object usa respaldo en memoria: el primer envío pasa y el siguiente al cupo es 429', async () => {
    const env = makeEnv({ RATE_LIMIT_DO: undefined, LEADS_RATE_LIMIT: '1' });
    expect((await checkLeadsRateLimit(env, leadReq())).limited).toBe(false);
    expect((await checkLeadsRateLimit(env, leadReq())).limited).toBe(true);
    expect((await post(env, leadReq(LEAD, { origin: null }))).status).toBe(403);
  });
});

describe('H3 · un envío real del formulario (/api/contact) sigue igual', () => {
  const contactReq = () =>
    new Request('https://contact.vientonorte.io/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': IP },
      body: JSON.stringify({
        name: 'Ana Pyme',
        email: 'ana@empresa.cl',
        message: 'Quiero rehacer la web de mi pyme este trimestre.',
        consent: true,
        consent_analytics: true,
        formStartedAt: Date.now() - 10_000,
        intent: 'Web nueva',
        source: 'servicios',
      }),
    });

  it('responde 200, 1 MP, y sus límites no consumen el cupo de /api/leads', async () => {
    const env = makeEnv({ CONTACT_INBOX: 'inbox@vientonorte.test', EMAIL: { send: vi.fn(async () => {}) } });
    const res = await post(env, contactReq());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, emailed: true });
    expect(mpCalls).toHaveLength(1);
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith(LEADS_RATE_LIMIT_PREFIX))).toBe(false);
  });
});

describe('A6 · stripControl en intent de /api/leads', () => {
  it('stripControl: CR/LF, NUL, DEL, C1, NEL y U+2028/2029 → espacio, y trim', () => {
    expect(stripControl('a\r\nb')).toBe('a b');
    expect(stripControl('  a\u0000\u0001b\u007fc\u0085d\u2028e\u2029f  ')).toBe('a b c d e f');
    expect(stripControl('\r\n')).toBe('');
    expect(stripControl('texto normal áéí ñ')).toBe('texto normal áéí ñ');
  });

  it('intent con CRLF queda en una sola línea en KV y MP lo trata como "other"', async () => {
    const env = makeEnv();
    const res = await post(env, leadReq({ ...LEAD, intent: 'consulting\r\nBcc: x@evil.example\nFalso: 1' }));
    expect(res.status).toBe(201);
    const [lead] = JSON.parse(env.ADMIN_KV.store.get('vn:leads'));
    expect(lead.intent).toBe('consulting Bcc: x@evil.example Falso: 1');
    expect(lead.intent).not.toMatch(/[\r\n]/);
    expect(mpCalls[0].body.events[0].params.lead_type).toBe('other');
  });
});
