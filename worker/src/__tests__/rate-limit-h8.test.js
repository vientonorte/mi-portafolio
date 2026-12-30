/**
 * H8Xkh92E · IP confiable, respaldo en memoria, fallo sin PII y arranque cerrado.
 * El conteo concurrente y el presupuesto KV de la demo se prueban en Miniflare.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleContact } from '../contact.js';
import { handleCreateBooking, handleCreateDiagnostico, handleCreateLead } from '../api/public.js';
import { handleBootstrap } from '../admin/bootstrap.js';
import { handleDemoHeatIngest } from '../api/demo-heat.js';
import {
  checkContactRateLimit,
  checkLeadsRateLimit,
} from '../lib/antibot.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';

const CORS = { 'Access-Control-Allow-Origin': 'https://vientonorte.io' };
const ORIGIN = 'https://vientonorte.io';

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
  };
}

function makeEnv(extra = {}) {
  const env = {
    ADMIN_KV: makeKv(),
    CONTACT_INBOX: 'inbox@vientonorte.test',
    EMAIL: { send: vi.fn().mockResolvedValue({ messageId: 'm' }) },
    ALLOWED_ORIGIN: ORIGIN,
    SESSION_SECRET: 'session-fixture',
    ADMIN_BOOTSTRAP_CODE: 'codigo-fixture',
    ADMIN_GITHUB_USER: 'vientonorte',
    CONTACT_RATE_LIMIT: '1',
    LEADS_RATE_LIMIT: '1',
    BOOKING_RATE_LIMIT: '1',
    DIAGNOSTICO_RATE_LIMIT: '1',
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) {
    attachRateLimitDo(env);
  }
  return env;
}

function post(path, body, headers = {}) {
  return new Request(`https://contact.vientonorte.io${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: ORIGIN,
      'CF-Connecting-IP': '203.0.113.40',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const CONTACT = {
  name: 'Ana Prueba',
  email: 'ana@empresa.test',
  message: 'Quiero una auditoría de accesibilidad para mi sitio.',
  consent: true,
  formStartedAt: Date.now() - 10_000,
};
const LEAD = {
  name: 'Luis Prueba',
  email: 'luis@empresa.test',
  message: 'Necesito una revisión UX de mi sitio.',
  consent: true,
};
const BOOKING = { name: 'Ana Prueba', email: 'ana@empresa.test', origin: 'servicios', intent: 'kickoff' };
const DIAG = { name: 'Eva Prueba', email: 'eva@empresa.test', friction: 'El design system no cumple contraste WCAG.' };

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CMA 1 · IP solo desde CF-Connecting-IP', () => {
  it('X-Forwarded-For no cambia el cupo cuando falta CF-Connecting-IP', async () => {
    const env = makeEnv();
    const first = post('/api/contact', CONTACT, { 'X-Forwarded-For': '198.51.100.1' });
    first.headers.delete('CF-Connecting-IP');
    expect((await handleContact(first, env, CORS)).status).toBe(200);

    const spoof = post('/api/contact', CONTACT, { 'X-Forwarded-For': '198.51.100.99' });
    spoof.headers.delete('CF-Connecting-IP');
    expect((await handleContact(spoof, env, CORS)).status).toBe(429);
  });

  it('dos IPv6 del mismo /64 comparten cupo', async () => {
    const env = makeEnv();
    expect(
      (await handleContact(post('/api/contact', CONTACT, { 'CF-Connecting-IP': '2001:db8:1:2::1' }), env, CORS)).status
    ).toBe(200);
    expect(
      (await handleContact(post('/api/contact', CONTACT, { 'CF-Connecting-IP': '2001:db8:1:2::abcd' }), env, CORS)).status
    ).toBe(429);
  });
});

describe('CMA 3 y 4 · respaldo en memoria y registro sin PII', () => {
  it('sin Durable Object el primer envío de contacto, leads, booking y diagnóstico pasa; al superar el respaldo, 429', async () => {
    const env = makeEnv({ RATE_LIMIT_DO: undefined });
    expect((await handleContact(post('/api/contact', CONTACT), env, CORS)).status).toBe(200);
    expect((await handleContact(post('/api/contact', CONTACT), env, CORS)).status).toBe(429);

    expect((await handleCreateLead(post('/api/leads', LEAD), env, CORS)).status).toBe(201);
    expect((await handleCreateLead(post('/api/leads', LEAD), env, CORS)).status).toBe(429);

    expect((await handleCreateBooking(post('/api/booking', BOOKING), env, CORS)).status).toBe(201);
    expect((await handleCreateBooking(post('/api/booking', BOOKING), env, CORS)).status).toBe(429);

    expect((await handleCreateDiagnostico(post('/api/diagnostico', DIAG), env, CORS)).status).toBe(201);
    expect((await handleCreateDiagnostico(post('/api/diagnostico', DIAG), env, CORS)).status).toBe(429);
  });

  it('si el Durable Object falla, el respaldo acepta el primer envío y el aviso no lleva PII', async () => {
    const env = makeEnv();
    attachRateLimitDo(env, { fail: true });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await checkContactRateLimit(env, post('/api/contact', CONTACT))).limited).toBe(false);
    expect((await checkLeadsRateLimit(env, post('/api/leads', LEAD))).limited).toBe(false);
    expect((await checkContactRateLimit(env, post('/api/contact', CONTACT))).limited).toBe(true);

    const logged = warn.mock.calls.map((args) => JSON.stringify(args)).join('\n');
    expect(logged).toMatch(/storage unavailable/);
    expect(logged).not.toMatch(/203\.0\.113\.40/);
    expect(logged).not.toMatch(/ana@empresa\.test|Ana Prueba|luis@empresa/);
  });
});

describe('CMA 5 · arranque admin falla cerrado', () => {
  it('sin Durable Object no crea sesión aunque el código sea válido', async () => {
    const env = makeEnv({ RATE_LIMIT_DO: undefined });
    const res = await handleBootstrap(
      post('/api/admin/auth/bootstrap', { code: 'codigo-fixture' }),
      env,
      CORS
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('Set-Cookie')).toBeNull();
    expect((await res.json()).ok).toBe(false);
  });

  it('si el Durable Object falla no crea sesión', async () => {
    const env = makeEnv();
    attachRateLimitDo(env, { fail: true });
    const res = await handleBootstrap(
      post('/api/admin/auth/bootstrap', { code: 'codigo-fixture' }),
      env,
      CORS
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('CMA 6 · si el objeto falla la demo no escribe KV', () => {
  it('ingest responde 202 y no persiste cuando falta el Durable Object', async () => {
    const env = makeEnv({ RATE_LIMIT_DO: undefined });
    const res = await handleDemoHeatIngest(
      post('/api/demo/heat', { pathId: 'diagnostic', events: [{ type: 'view' }] }),
      env,
      CORS
    );
    expect(res.status).toBe(202);
    expect(env.ADMIN_KV.store.has('vn:demo-heat:diagnostic')).toBe(false);
  });
});
