/**
 * rrLIDpQf · límite por IP y tope de body en escrituras públicas del worker.
 *
 * Cubre: rate limit antes de leer el body en booking, diagnóstico y demo/heat;
 * tope de tamaño con y sin Content-Length; formularios y demo legítimos;
 * puente de Calendar autenticado por clave de cabecera.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../index.js';
import { handleContact } from '../contact.js';
import { handleCreateBooking, handleCreateDiagnostico, handleCreateLead } from '../api/public.js';
import { handleDemoHeatIngest } from '../api/demo-heat.js';
import {
  checkDemoHeatRateLimit,
  DEFAULT_BOOKING_RATE_LIMIT,
  DEFAULT_DEMO_HEAT_RATE_LIMIT,
  DEFAULT_DIAGNOSTICO_RATE_LIMIT,
  resetDemoHeatRateLimitMemory,
} from '../lib/antibot.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';
import { MAX_PUBLIC_BODY_BYTES } from '../lib/read-json-body.js';

const CORS = { 'Access-Control-Allow-Origin': 'https://vientonorte.io' };
const ORIGIN = 'https://vientonorte.io';
const IP = '203.0.113.40';
const KEY = 'test-webhook-key';
const EVENT_ID = 'a1b2c3d4e5f6g7h8i9j0kl';
const INBOX = 'inbox@vientonorte.test';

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
    CONTACT_INBOX: INBOX,
    EMAIL: { send: vi.fn().mockResolvedValue({ messageId: 'm' }) },
    ALLOWED_ORIGIN: ORIGIN,
    VN_BOOKING_WEBHOOK_KEY: KEY,
    CALENDAR_BOOKING_URL: 'https://calendar.app.google/TestBookingUrl',
    DEMO_HEAT_FLUSH_EVENTS: '1',
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) {
    attachRateLimitDo(env);
  }
  return env;
}

function jsonReq(path, body, { ip = IP, headers = {}, origin = ORIGIN } = {}) {
  return new Request(`https://contact.vientonorte.io${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
      Origin: origin,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function streamReq(path, raw, { ip = IP, headers = {}, origin = ORIGIN } = {}) {
  const bytes = typeof raw === 'string' ? new TextEncoder().encode(raw) : raw;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Request(`https://contact.vientonorte.io${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
      Origin: origin,
      ...headers,
    },
    body: stream,
    duplex: 'half',
  });
}

function oversizedJson() {
  return JSON.stringify({ pad: 'x'.repeat(MAX_PUBLIC_BODY_BYTES) });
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

const BOOKING = {
  name: 'Ana Prueba',
  email: 'ana@empresa.test',
  origin: 'servicios',
  intent: 'kickoff',
};

const DIAG = {
  name: 'Eva Prueba',
  email: 'eva@empresa.test',
  friction: 'El design system no cumple contraste WCAG.',
};

const HEAT = {
  pathId: 'diagnostic',
  events: [{ type: 'view' }, { type: 'start' }],
};

function leadsOf(env) {
  return JSON.parse(env.ADMIN_KV.store.get('vn:leads') || '[]');
}
function bookingsOf(env) {
  return JSON.parse(env.ADMIN_KV.store.get('vn:bookings') || '[]');
}
function dxOf(env) {
  return JSON.parse(env.ADMIN_KV.store.get('vn:diagnosticos') || '[]');
}

beforeEach(() => {
  resetDemoHeatRateLimitMemory();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: 'true' }), { status: 200 }))
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CMA 1 · límite por IP en booking y diagnóstico, antes del body', () => {
  it('booking público: el envío siguiente al cupo responde 429 sin guardar ni enviar correo', async () => {
    expect(DEFAULT_BOOKING_RATE_LIMIT).toBe(5);
    const env = makeEnv();
    for (let i = 0; i < DEFAULT_BOOKING_RATE_LIMIT; i += 1) {
      expect((await handleCreateBooking(jsonReq('/api/booking', BOOKING), env, CORS)).status).toBe(201);
    }
    const sendsBefore = env.EMAIL.send.mock.calls.length;
    const storedBefore = bookingsOf(env).length;
    const blocked = jsonReq('/api/booking', BOOKING);
    const res = await handleCreateBooking(blocked, env, CORS);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(blocked.bodyUsed).toBe(false);
    expect(bookingsOf(env)).toHaveLength(storedBefore);
    expect(env.EMAIL.send.mock.calls.length).toBe(sendsBefore);
  });

  it('diagnóstico: el envío siguiente al cupo responde 429 sin guardar el registro', async () => {
    expect(DEFAULT_DIAGNOSTICO_RATE_LIMIT).toBe(5);
    const env = makeEnv();
    for (let i = 0; i < DEFAULT_DIAGNOSTICO_RATE_LIMIT; i += 1) {
      expect((await handleCreateDiagnostico(jsonReq('/api/diagnostico', DIAG), env, CORS)).status).toBe(201);
    }
    const blocked = jsonReq('/api/diagnostico', DIAG);
    const res = await handleCreateDiagnostico(blocked, env, CORS);
    expect(res.status).toBe(429);
    expect(blocked.bodyUsed).toBe(false);
    expect(dxOf(env)).toHaveLength(DEFAULT_DIAGNOSTICO_RATE_LIMIT);
  });

  it('el router aplica el límite en POST /api/booking y POST /api/diagnostico', async () => {
    const env = makeEnv({ BOOKING_RATE_LIMIT: '1', DIAGNOSTICO_RATE_LIMIT: '1' });
    expect((await worker.fetch(jsonReq('/api/booking', BOOKING), env)).status).toBe(201);
    expect((await worker.fetch(jsonReq('/api/booking', BOOKING), env)).status).toBe(429);
    expect((await worker.fetch(jsonReq('/api/diagnostico', DIAG), env)).status).toBe(201);
    expect((await worker.fetch(jsonReq('/api/diagnostico', DIAG), env)).status).toBe(429);
  });
});

describe('CMA 2 · demo/heat con umbral propio y sesión normal', () => {
  it('el umbral de demo/heat es propio, documentado y más alto que el de formularios', () => {
    expect(DEFAULT_DEMO_HEAT_RATE_LIMIT).toBeGreaterThan(DEFAULT_BOOKING_RATE_LIMIT);
    const here = dirname(fileURLToPath(import.meta.url));
    const toml = readFileSync(resolve(here, '../../wrangler.toml'), 'utf8');
    expect(toml).toMatch(/DEMO_HEAT_RATE_LIMIT\s*=\s*"\d+"/);
    expect(toml).toMatch(/DEMO_HEAT_RATE_WINDOW_SEC\s*=\s*"\d+"/);
    const readme = readFileSync(resolve(here, '../../README.md'), 'utf8');
    expect(readme).toMatch(/DEMO_HEAT_RATE_LIMIT/);
    expect(readme).toMatch(/memoria por instancia/);
  });

  it('una sesión normal completa de la demo de 5 min no recibe 429', async () => {
    const env = makeEnv();
    const batches = demoSessionBatches();
    expect(batches.length).toBeGreaterThan(20);
    expect(batches.length).toBeLessThan(DEFAULT_DEMO_HEAT_RATE_LIMIT);
    for (const events of batches) {
      const res = await handleDemoHeatIngest(
        jsonReq('/api/demo/heat', { pathId: 'prototype', events }),
        env,
        CORS
      );
      expect(res.status).not.toBe(429);
      expect([200, 202]).toContain(res.status);
    }
  });

  it('al superar el umbral de demo/heat responde 429 antes de leer el body y no escribe KV', async () => {
    const env = makeEnv({ DEMO_HEAT_RATE_LIMIT: '2' });
    expect((await handleDemoHeatIngest(jsonReq('/api/demo/heat', HEAT), env, CORS)).status).toBe(202);
    expect((await handleDemoHeatIngest(jsonReq('/api/demo/heat', HEAT), env, CORS)).status).toBe(202);
    const writesBefore = env.ADMIN_KV.put.mock.calls.length;
    const blocked = jsonReq('/api/demo/heat', HEAT);
    const res = await handleDemoHeatIngest(blocked, env, CORS);
    expect(res.status).toBe(429);
    expect(blocked.bodyUsed).toBe(false);
    expect(env.ADMIN_KV.put.mock.calls.length).toBe(writesBefore);
  });

  it('el límite de demo/heat no escribe en KV', async () => {
    const rl = makeKv();
    const env = makeEnv({ RATE_LIMIT_KV: rl });
    const req = jsonReq('/api/demo/heat', HEAT);
    expect((await checkDemoHeatRateLimit(env, req)).limited).toBe(false);
    expect(rl.put).not.toHaveBeenCalled();
    expect(rl.get).not.toHaveBeenCalled();
    expect(env.ADMIN_KV.put).not.toHaveBeenCalled();
    expect(env.ADMIN_KV.get).not.toHaveBeenCalled();
    expect([...env.ADMIN_KV.store.keys()].some((k) => k.startsWith('rl:'))).toBe(false);
    expect([...rl.store.keys()]).toHaveLength(0);

    const ingestEnv = makeEnv({ RATE_LIMIT_KV: makeKv() });
    expect((await handleDemoHeatIngest(jsonReq('/api/demo/heat', HEAT), ingestEnv, CORS)).status).toBe(202);
    expect(ingestEnv.RATE_LIMIT_KV.put).not.toHaveBeenCalled();
    const adminKeys = ingestEnv.ADMIN_KV.put.mock.calls.map(([key]) => key);
    expect(adminKeys.every((key) => key.startsWith('vn:demo-heat:'))).toBe(true);
    expect(adminKeys.some((key) => key.startsWith('rl:'))).toBe(false);
  });
});

describe('CMA 3 · tope de body con Content-Length y por flujo', () => {
  const routes = [
    {
      path: '/api/contact',
      okStatus: 200,
      send: (req, env) => handleContact(req, env, CORS),
      stored: (env) => leadsOf(env).length,
      mailed: (env) => env.EMAIL.send.mock.calls.length,
    },
    {
      path: '/api/leads',
      okStatus: 201,
      send: (req, env) => handleCreateLead(req, env, CORS),
      stored: (env) => leadsOf(env).length,
      mailed: () => 0,
    },
    {
      path: '/api/booking',
      okStatus: 201,
      send: (req, env) => handleCreateBooking(req, env, CORS),
      stored: (env) => bookingsOf(env).length,
      mailed: (env) => env.EMAIL.send.mock.calls.length,
    },
    {
      path: '/api/diagnostico',
      okStatus: 201,
      send: (req, env) => handleCreateDiagnostico(req, env, CORS),
      stored: (env) => dxOf(env).length,
      mailed: () => 0,
    },
    {
      path: '/api/demo/heat',
      okStatus: 202,
      send: (req, env) => handleDemoHeatIngest(req, env, CORS),
      stored: (env) => (env.ADMIN_KV.store.has('vn:demo-heat:diagnostic') ? 1 : 0),
      mailed: () => 0,
    },
  ];

  it('el tope está documentado y exportado', () => {
    expect(MAX_PUBLIC_BODY_BYTES).toBe(16 * 1024);
    const here = dirname(fileURLToPath(import.meta.url));
    const readme = readFileSync(resolve(here, '../../README.md'), 'utf8');
    expect(readme).toMatch(/16\s*KiB|16384/);
  });

  for (const route of routes) {
    it(`${route.path}: Content-Length sobre el tope → 413 sin guardar ni enviar`, async () => {
      const env = makeEnv();
      const req = new Request(`https://contact.vientonorte.io${route.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': IP,
          Origin: ORIGIN,
          'Content-Length': String(MAX_PUBLIC_BODY_BYTES + 1),
        },
        body: '{}',
      });
      expect(req.headers.get('Content-Length')).toBe(String(MAX_PUBLIC_BODY_BYTES + 1));
      const res = await route.send(req, env);
      expect(res.status).toBe(413);
      expect(route.stored(env)).toBe(0);
      expect(route.mailed(env)).toBe(0);
    });

    it(`${route.path}: body grande sin Content-Length (flujo) → 413 sin guardar ni enviar`, async () => {
      const env = makeEnv();
      const req = streamReq(route.path, oversizedJson());
      expect(req.headers.get('Content-Length')).toBeNull();
      const res = await route.send(req, env);
      expect(res.status).toBe(413);
      expect(route.stored(env)).toBe(0);
      expect(route.mailed(env)).toBe(0);
    });

    it(`${route.path}: tamaño real sobre el tope aunque Content-Length declare menos → 413`, async () => {
      const env = makeEnv();
      const req = streamReq(route.path, oversizedJson(), {
        headers: { 'Content-Length': '12' },
      });
      const res = await route.send(req, env);
      expect(res.status).toBe(413);
      expect(route.stored(env)).toBe(0);
      expect(route.mailed(env)).toBe(0);
    });
  }
});

describe('CMA 4 · envíos legítimos dentro de los límites', () => {
  it('contacto, leads, booking, diagnóstico y demo aceptan datos válidos', async () => {
    const env = makeEnv();
    expect((await handleContact(jsonReq('/api/contact', CONTACT), env, CORS)).status).toBe(200);
    expect((await handleCreateLead(jsonReq('/api/leads', LEAD), env, CORS)).status).toBe(201);
    expect((await handleCreateBooking(jsonReq('/api/booking', BOOKING), env, CORS)).status).toBe(201);
    expect((await handleCreateDiagnostico(jsonReq('/api/diagnostico', DIAG), env, CORS)).status).toBe(201);
    expect((await handleDemoHeatIngest(jsonReq('/api/demo/heat', HEAT), env, CORS)).status).toBe(202);
    expect(leadsOf(env).length).toBeGreaterThanOrEqual(2);
    expect(bookingsOf(env)).toHaveLength(1);
    expect(dxOf(env)).toHaveLength(1);
  });
});

describe('CMA 5 · puente de Calendar autenticado por la clave, antes del body', () => {
  function bridgeReq(extra = {}, headers = { 'X-VN-BOOKING-KEY': KEY }) {
    return jsonReq(
      '/api/booking',
      {
        name: 'Ana Prueba',
        email: 'ana@empresa.test',
        eventId: EVENT_ID,
        startAt: '2026-10-05T15:00:00-03:00',
        origin: 'calendar-bridge',
        intent: 'radar-free',
        ...extra,
      },
      { headers }
    );
  }

  async function exhaustPublicBooking(env) {
    for (let i = 0; i < DEFAULT_BOOKING_RATE_LIMIT; i += 1) {
      expect((await handleCreateBooking(jsonReq('/api/booking', BOOKING), env, CORS)).status).toBe(201);
    }
    expect((await handleCreateBooking(jsonReq('/api/booking', BOOKING), env, CORS)).status).toBe(429);
  }

  it('con la clave correcta crea y actualiza aunque el cupo público esté agotado', async () => {
    const env = makeEnv();
    await exhaustPublicBooking(env);
    const created = bridgeReq();
    const createRes = await handleCreateBooking(created, env, CORS);
    expect(createRes.status).toBe(201);
    expect(created.bodyUsed).toBe(true);
    const updated = bridgeReq({ notes: 'ajuste de horario' });
    const updateRes = await handleCreateBooking(updated, env, CORS);
    expect(updateRes.status).toBe(200);
    expect((await updateRes.json()).deduped).toBe(true);
    expect(bookingsOf(env).filter((b) => b.eventId === EVENT_ID)).toHaveLength(1);
  });

  it('eventId sin clave válida no evita el límite público', async () => {
    const env = makeEnv();
    await exhaustPublicBooking(env);
    const spoof = bridgeReq({}, { 'X-VN-BOOKING-KEY': 'clave-incorrecta' });
    const res = await handleCreateBooking(spoof, env, CORS);
    expect(res.status).toBe(429);
    expect(spoof.bodyUsed).toBe(false);
    expect(bookingsOf(env).some((b) => b.eventId === EVENT_ID)).toBe(false);
  });

  it('eventId sin clave, aún dentro del cupo, sigue respondiendo 401', async () => {
    const env = makeEnv();
    const res = await handleCreateBooking(bridgeReq({}, {}), env, CORS);
    expect(res.status).toBe(401);
    expect(bookingsOf(env)).toHaveLength(0);
  });
});

/** Reproduce el loteo del cliente: hasta 8 eventos o el cierre de la sesión. */
function demoSessionBatches() {
  const events = [{ type: 'view' }, { type: 'start' }];
  for (let t = 0; t < 300; t += 5) events.push({ type: 'tick', ms: 5000 });
  for (let i = 0; i < Math.floor((300 * 1000) / 450); i += 1) {
    events.push({ type: 'move', x: 0.4, y: 0.5 });
  }
  events.push({ type: 'click', x: 0.2, y: 0.3 }, { type: 'end', ms: 300000 }, { type: 'leave', ms: 0 });
  const batches = [];
  for (let i = 0; i < events.length; i += 8) batches.push(events.slice(i, i + 8));
  return batches;
}
