/**
 * IsWWl64a · datos mínimos en booking duplicado, MCP endurecido, login de
 * arranque, JSON null, aviso del puente y Origin estricto.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { handleCreateBooking, handleCreateDiagnostico, handleCreateLead } from '../api/public.js';
import { handleBootstrap, handleBootstrapForm } from '../admin/bootstrap.js';
import { handleMcp, MAX_MCP_BATCH_CALLS, MAX_MCP_BODY_BYTES } from '../mcp/server.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';
import { timingSafeStringEqual } from '../lib/timing-safe.js';
import { COUNTER_PRUNE_EVERY_SEC } from '../durable/rate-limit-counter.js';

const CORS = { 'Access-Control-Allow-Origin': 'https://vientonorte.io' };
const ORIGIN = 'https://vientonorte.io';
const PROD = 'https://contact.vientonorte.io';
const KEY = 'test-webhook-key';
const MCP_KEY = 'mcp-fixture-key';
const EVENT_ID = 'a1b2c3d4e5f6g7h8i9j0kl';
const HERE = dirname(fileURLToPath(import.meta.url));
const ctx = { waitUntil() {} };

function makeKv() {
  const store = new Map();
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => {
      store.set(k, v);
    }),
    delete: vi.fn(async (k) => {
      store.delete(k);
    }),
    list: vi.fn(async () => ({ keys: [...store.keys()].map((name) => ({ name })) })),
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
    VN_BOOKING_WEBHOOK_KEY: KEY,
    VN_API_KEY: MCP_KEY,
    CALENDAR_BOOKING_URL: 'https://calendar.app.google/TestBookingUrl',
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) {
    attachRateLimitDo(env);
  }
  return env;
}

function jsonReq(path, body, headers = {}) {
  return new Request(`${PROD}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: ORIGIN,
      'CF-Connecting-IP': '203.0.113.40',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function bookingsOf(env) {
  return JSON.parse(env.ADMIN_KV.store.get('vn:bookings') || '[]');
}

function leadsOf(env) {
  return JSON.parse(env.ADMIN_KV.store.get('vn:leads') || '[]');
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: 'false' }), { status: 200 }))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CMA 1 · booking duplicado entrega solo id, status y calendarUrl', () => {
  it('el puente de Calendar no lee el body de la respuesta', () => {
    const doc = readFileSync(resolve(HERE, '../../../docs/CALENDAR-BOOKING-BRIDGE.md'), 'utf8');
    expect(doc).toMatch(/UrlFetchApp\.fetch/);
    expect(doc).not.toMatch(/getContentText|JSON\.parse\(.*response/i);
  });

  it('actualiza el registro y no devuelve nombre, correo, teléfono ni notas', async () => {
    const env = makeEnv();
    const first = jsonReq(
      '/api/booking',
      {
        name: 'Ana Prueba',
        email: 'ana@empresa.test',
        phone: '+56 9 1111 1111',
        notes: 'primera nota',
        eventId: EVENT_ID,
        origin: 'calendar-bridge',
      },
      { 'X-VN-BOOKING-KEY': KEY }
    );
    expect((await handleCreateBooking(first, env, CORS)).status).toBe(201);

    const second = jsonReq(
      '/api/booking',
      {
        name: 'Ana Actualizada',
        email: 'ana@empresa.test',
        phone: '+56 9 2222 2222',
        notes: 'nota nueva',
        eventId: EVENT_ID,
        origin: 'calendar-bridge',
      },
      { 'X-VN-BOOKING-KEY': KEY }
    );
    const res = await handleCreateBooking(second, env, CORS);
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.deduped).toBe(true);
    expect(payload.booking).toEqual({
      id: payload.booking.id,
      status: payload.booking.status,
      calendarUrl: payload.booking.calendarUrl,
    });
    expect(payload.booking).not.toHaveProperty('name');
    expect(payload.booking).not.toHaveProperty('email');
    expect(payload.booking).not.toHaveProperty('phone');
    expect(payload.booking).not.toHaveProperty('notes');
    expect(JSON.stringify(payload)).not.toMatch(/Ana Actualizada|ana@empresa\.test|\+56 9 2222|nota nueva/);

    const stored = bookingsOf(env);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: 'Ana Actualizada',
      email: 'ana@empresa.test',
      phone: '+56 9 2222 2222',
      notes: 'nota nueva',
      eventId: EVENT_ID,
    });
  });
});

describe('CMA 2 · MCP compara la clave en tiempo constante', () => {
  const writeCall = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'submit_lead',
      arguments: {
        name: 'Luis Prueba',
        email: 'luis@empresa.test',
        message: 'Necesito una revisión UX del sitio.',
      },
    },
  };

  it('timingSafeStringEqual acepta iguales y rechaza distintos o de otro largo', () => {
    expect(timingSafeStringEqual('abc', 'abc')).toBe(true);
    expect(timingSafeStringEqual('abc', 'abd')).toBe(false);
    expect(timingSafeStringEqual('abc', 'ab')).toBe(false);
    expect(timingSafeStringEqual('', 'x')).toBe(false);
  });

  it('la clave correcta permite escribir; incorrecta o ausente no', async () => {
    const env = makeEnv();
    const missing = await handleMcp(jsonReq('/mcp', writeCall), env, CORS);
    expect((await missing.json()).error).toBeTruthy();
    expect(leadsOf(env)).toHaveLength(0);

    const wrong = await handleMcp(
      jsonReq('/mcp', writeCall, { 'X-VN-API-KEY': 'clave-incorrecta' }),
      env,
      CORS
    );
    expect((await wrong.json()).error).toBeTruthy();
    expect(leadsOf(env)).toHaveLength(0);

    const ok = await handleMcp(jsonReq('/mcp', writeCall, { 'X-VN-API-KEY': MCP_KEY }), env, CORS);
    const okBody = await ok.json();
    expect(okBody.error).toBeUndefined();
    expect(leadsOf(env)).toHaveLength(1);

    const bearer = await handleMcp(
      jsonReq('/mcp', { ...writeCall, id: 2 }, { Authorization: `Bearer ${MCP_KEY}` }),
      env,
      CORS
    );
    expect((await bearer.json()).error).toBeUndefined();
    expect(leadsOf(env)).toHaveLength(2);
  });
});

describe('CMA 3 · topes MCP de body y batch', () => {
  it('documenta los topes en README', () => {
    const readme = readFileSync(resolve(HERE, '../../README.md'), 'utf8');
    expect(readme).toContain('MAX_MCP_BODY_BYTES');
    expect(readme).toContain('MAX_MCP_BATCH_CALLS');
    expect(MAX_MCP_BODY_BYTES).toBe(32 * 1024);
    expect(MAX_MCP_BATCH_CALLS).toBe(10);
  });

  it('un batch normal se ejecuta; uno por encima del tope no ejecuta ninguna llamada', async () => {
    const env = makeEnv();
    const ping = { jsonrpc: '2.0', id: 1, method: 'ping' };
    const normal = await handleMcp(
      jsonReq('/mcp', [ping, { ...ping, id: 2 }], { 'X-VN-API-KEY': MCP_KEY }),
      env,
      CORS
    );
    expect(normal.status).toBe(200);
    expect(await normal.json()).toHaveLength(2);

    const write = {
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: {
        name: 'submit_lead',
        arguments: {
          name: 'Luis Prueba',
          email: 'luis@empresa.test',
          message: 'Necesito una revisión UX del sitio.',
        },
      },
    };
    const oversized = Array.from({ length: MAX_MCP_BATCH_CALLS + 1 }, (_, i) => ({
      ...write,
      id: i + 1,
    }));
    const denied = await handleMcp(
      jsonReq('/mcp', oversized, { 'X-VN-API-KEY': MCP_KEY }),
      env,
      CORS
    );
    expect(denied.status).toBe(400);
    expect((await denied.json()).error.message).toMatch(/Batch too large/);
    expect(leadsOf(env)).toHaveLength(0);
  });

  it('un body mayor al tope responde 413 y no escribe', async () => {
    const env = makeEnv();
    const pad = 'x'.repeat(MAX_MCP_BODY_BYTES);
    const res = await handleMcp(
      jsonReq('/mcp', `{"jsonrpc":"2.0","id":1,"method":"ping","pad":"${pad}"}`, {
        'X-VN-API-KEY': MCP_KEY,
      }),
      env,
      CORS
    );
    expect(res.status).toBe(413);
    expect(leadsOf(env)).toHaveLength(0);
  });
});

describe('CMA 4 y 5 · arranque admin', () => {
  it('JSON y formulario aceptan el código correcto desde un origen permitido', async () => {
    const env = makeEnv();
    const jsonLogin = await worker.fetch(
      jsonReq('/api/admin/auth/bootstrap', { code: 'codigo-fixture' }),
      env,
      ctx
    );
    expect(jsonLogin.status).toBe(200);
    expect(jsonLogin.headers.get('Set-Cookie')).toContain('vn_admin_session');

    const form = new Request(`${PROD}/api/admin/auth/bootstrap-form`, {
      method: 'POST',
      headers: {
        Origin: PROD,
        'Content-Type': 'application/x-www-form-urlencoded',
        'CF-Connecting-IP': '203.0.113.41',
      },
      body: 'code=codigo-fixture',
    });
    const formLogin = await worker.fetch(form, env, ctx);
    expect(formLogin.status).toBe(302);
    expect(formLogin.headers.get('Set-Cookie')).toContain('vn_admin_session');
  });

  it('el contador guarda hash, no la IP, y corta a los 8 intentos', async () => {
    const env = makeEnv();
    for (let i = 0; i < 8; i += 1) {
      const res = await handleBootstrap(
        jsonReq('/api/admin/auth/bootstrap', { code: 'codigo-malo' }),
        env,
        CORS
      );
      expect(res.status).toBe(401);
    }
    const ninth = await handleBootstrap(
      jsonReq('/api/admin/auth/bootstrap', { code: 'codigo-fixture' }),
      env,
      CORS
    );
    expect(ninth.status).toBe(429);
    expect(ninth.headers.get('Set-Cookie')).toBeNull();
    expect(JSON.stringify([...env.ADMIN_KV.store.keys()])).not.toContain('203.0.113.40');
  });

  it('el formulario también queda limitado a 8 intentos y Origin estricto', async () => {
    const env = makeEnv();
    for (let i = 0; i < 8; i += 1) {
      const form = new Request(`${PROD}/api/admin/auth/bootstrap-form`, {
        method: 'POST',
        headers: {
          Origin: PROD,
          'Content-Type': 'application/x-www-form-urlencoded',
          'CF-Connecting-IP': '203.0.113.77',
        },
        body: 'code=malo',
      });
      const res = await handleBootstrapForm(form, env);
      expect(res.status).toBe(401);
    }
    const blocked = await worker.fetch(
      new Request(`${PROD}/api/admin/auth/bootstrap-form`, {
        method: 'POST',
        headers: {
          Origin: PROD,
          'Content-Type': 'application/x-www-form-urlencoded',
          'CF-Connecting-IP': '203.0.113.77',
        },
        body: 'code=codigo-fixture',
      }),
      env,
      ctx
    );
    expect(blocked.status).toBe(429);

    const foreign = await worker.fetch(
      new Request(`${PROD}/api/admin/auth/bootstrap-form`, {
        method: 'POST',
        headers: {
          Origin: 'https://otro-sitio.example',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'code=codigo-fixture',
      }),
      env,
      ctx
    );
    expect(foreign.status).toBe(403);
    expect(foreign.headers.get('Set-Cookie')).toBeNull();
  });

  it('si falta el Durable Object usa KV; si fallan ambos no crea sesión', async () => {
    const fallback = makeEnv({ RATE_LIMIT_DO: undefined });
    const ok = await handleBootstrap(
      jsonReq('/api/admin/auth/bootstrap', { code: 'codigo-fixture' }),
      fallback,
      CORS
    );
    expect(ok.status).toBe(200);
    const kvKeys = [...fallback.ADMIN_KV.store.keys()];
    expect(kvKeys.some((k) => k.startsWith('bootstrap:rate:'))).toBe(true);
    expect(kvKeys.join(' ')).not.toContain('203.0.113.40');

    const closed = makeEnv({ RATE_LIMIT_DO: undefined });
    closed.ADMIN_KV.get = vi.fn(async () => {
      throw new Error('kv-down');
    });
    const res = await handleBootstrap(
      jsonReq('/api/admin/auth/bootstrap', { code: 'codigo-fixture' }),
      closed,
      CORS
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('alcance adicional · aviso del puente, JSON null y prune', () => {
  it('un booking público sin cabecera del puente no avisa clave ausente', async () => {
    const env = makeEnv({ VN_BOOKING_WEBHOOK_KEY: undefined });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await worker.fetch(
      jsonReq('/api/booking', { name: 'Ana Prueba', origin: 'servicios', intent: 'kickoff' }),
      env,
      ctx
    );
    expect(res.status).toBe(201);
    const logged = warn.mock.calls.map((args) => JSON.stringify(args)).join('\n');
    expect(logged).not.toMatch(/VN_BOOKING_WEBHOOK_KEY no configurado/);
  });

  it('el puente autenticado sigue exento de Origin; sin clave válida no', async () => {
    const env = makeEnv();
    const trusted = await worker.fetch(
      new Request(`${PROD}/api/booking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VN-BOOKING-KEY': KEY,
        },
        body: JSON.stringify({
          name: 'Ana Legal',
          email: 'ana@empresa.test',
          eventId: EVENT_ID,
          intent: 'kickoff',
        }),
      }),
      env,
      ctx
    );
    expect(trusted.status).toBe(201);

    const spoof = await worker.fetch(
      new Request(`${PROD}/api/booking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VN-BOOKING-KEY': 'clave-incorrecta',
        },
        body: JSON.stringify({
          name: 'Ana Legal',
          email: 'ana@empresa.test',
          eventId: EVENT_ID,
        }),
      }),
      env,
      ctx
    );
    expect(spoof.status).toBe(403);
  });

  it('JSON null responde 400 en leads, booking y diagnóstico', async () => {
    const env = makeEnv();
    expect((await handleCreateLead(jsonReq('/api/leads', 'null'), env, CORS)).status).toBe(400);
    expect((await handleCreateBooking(jsonReq('/api/booking', 'null'), env, CORS)).status).toBe(400);
    expect((await handleCreateDiagnostico(jsonReq('/api/diagnostico', 'null'), env, CORS)).status).toBe(
      400
    );
    expect(leadsOf(env)).toHaveLength(0);
    expect(bookingsOf(env)).toHaveLength(0);
  });

  it('RATE-LIMIT.md documenta el respaldo bootstrap:rate:* y el prune de 5 min', () => {
    const doc = readFileSync(resolve(HERE, '../../RATE-LIMIT.md'), 'utf8');
    expect(doc).toMatch(/bootstrap:rate:\*/);
    expect(doc).toMatch(/siguen usándose como respaldo/);
    expect(doc).toMatch(/cada 5 min/);
    expect(COUNTER_PRUNE_EVERY_SEC).toBe(300);
  });
});
