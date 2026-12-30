/**
 * Origin estricto en escrituras del worker (tarjeta ZjDYC7r9).
 * Producción no acepta localhost; el worker local sí. Sin Origin, Origin null
 * u origen ajeno → 403 sin escribir. Cookie admin SameSite=Lax.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import { isAllowedOrigin, strictAllowedOrigin } from '../lib/cors.js';
import { createSessionCookie } from '../lib/session.js';
import { attachRateLimitDo } from './rate-limit-do-mock.js';

const ORIGIN = 'https://vientonorte.io';
const PROD = 'https://contact.vientonorte.io';
const LOCAL = 'http://localhost:8787';
const HERE = dirname(fileURLToPath(import.meta.url));

function makeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    get: vi.fn(async (key) => store.get(key) ?? null),
    put: vi.fn(async (key, value) => {
      store.set(key, value);
    }),
    delete: vi.fn(async (key) => {
      store.delete(key);
    }),
    list: vi.fn(async () => ({ keys: [...store.keys()].map((name) => ({ name })) })),
  };
}

function makeEnv(extra = {}) {
  const env = {
    ADMIN_KV: makeKv(),
    ALLOWED_ORIGIN: `${ORIGIN},https://www.vientonorte.io,https://vientonorte.github.io,https://ro.vientonorte.io`,
    SESSION_SECRET: 'session-fixture',
    CONTACT_INBOX: 'inbox@vientonorte.test',
    CONTACT_FROM: 'contacto@vientonorte.io',
    CONTACT_FROM_NAME: 'Viento Norte',
    EMAIL: { send: vi.fn(async () => undefined) },
    CONTACT_MIN_FILL_MS: '0',
    ADMIN_BOOTSTRAP_CODE: 'codigo-fixture',
    ADMIN_GITHUB_USER: 'vientonorte',
    VN_BOOKING_WEBHOOK_KEY: 'booking-fixture',
    VN_API_KEY: 'mcp-fixture',
    DEMO_HEAT_FLUSH_EVENTS: '1',
    ...extra,
  };
  if (!Object.prototype.hasOwnProperty.call(extra, 'RATE_LIMIT_DO')) {
    attachRateLimitDo(env);
  }
  return env;
}

const ctx = { waitUntil() {} };

function req(path, { method = 'POST', origin, base = PROD, headers = {}, body } = {}) {
  const h = { ...headers };
  if (origin !== undefined && origin !== null) h.Origin = origin;
  if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
  return new Request(`${base}${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const CONTACT = {
  name: 'Ana Prueba',
  email: 'ana@empresa.test',
  message: 'Quiero una auditoría de accesibilidad para mi sitio.',
  consent: true,
  formStartedAt: Date.now() - 10_000,
};

const BOOKING = {
  name: 'Agenda abierta',
  email: '',
  notes: '',
  intent: 'kickoff',
  origin: 'servicios',
};

const DX = {
  name: 'Eva Prueba',
  email: 'eva@empresa.test',
  friction: 'El design system no cumple WCAG en el flujo de alta.',
};

const HEAT = {
  pathId: 'diagnostic',
  events: [{ type: 'start' }],
};

function leadsOf(env) {
  return JSON.parse(env.ADMIN_KV.store.get('vn:leads') || '[]');
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('fetch saliente no mockeado');
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('configuración de producción', () => {
  it('wrangler.toml de prod y qa no lista localhost ni 127.0.0.1', () => {
    const toml = readFileSync(resolve(HERE, '../../wrangler.toml'), 'utf8');
    const origins = [...toml.matchAll(/^ALLOWED_ORIGIN = "([^"]+)"/gm)].map((m) => m[1]);
    expect(origins.length).toBeGreaterThanOrEqual(2);
    for (const value of origins) {
      expect(value).not.toMatch(/localhost|127\.0\.0\.1/);
    }
  });
});

describe('comodín de localhost', () => {
  it('en host de producción, localhost y 127.0.0.1 → 403', async () => {
    const env = makeEnv();
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:9999']) {
      expect(isAllowedOrigin(req('/api/health', { method: 'GET', origin }), env)).toBeNull();
      const res = await worker.fetch(req('/api/health', { method: 'GET', origin }), env, ctx);
      expect(res.status).toBe(403);
    }
  });

  it('en worker local, localhost sigue permitido aunque no esté en ALLOWED_ORIGIN', async () => {
    const env = makeEnv();
    const origin = 'http://localhost:5173';
    expect(isAllowedOrigin(req('/api/health', { method: 'GET', origin, base: LOCAL }), env)).toBe(origin);
    expect(strictAllowedOrigin(req('/api/contact', { origin, base: LOCAL }), env)).toBe(origin);
    const health = await worker.fetch(req('/api/health', { method: 'GET', origin, base: LOCAL }), env, ctx);
    expect(health.status).toBe(200);
    const contact = await worker.fetch(req('/api/contact', { origin, base: LOCAL, body: CONTACT }), env, ctx);
    expect(contact.status).toBe(200);
    expect(leadsOf(env)).toHaveLength(1);
  });
});

describe('escrituras públicas del navegador', () => {
  const routes = [
    ['/api/contact', CONTACT, 'vn:leads'],
    ['/api/booking', BOOKING, 'vn:bookings'],
    ['/api/diagnostico', DX, 'vn:diagnosticos'],
    ['/api/demo/heat', HEAT, 'vn:demo-heat:diagnostic'],
  ];

  it.each(routes)('%s sin Origin, Origin null u origen ajeno → 403 sin escribir', async (path, body, key) => {
    for (const origin of [undefined, 'null', 'https://otro-sitio.example']) {
      const env = makeEnv();
      const res = await worker.fetch(req(path, { origin, body }), env, ctx);
      expect(res.status).toBe(403);
      expect(env.ADMIN_KV.store.has(key)).toBe(false);
    }
  });

  it.each(routes)('%s desde origen permitido escribe', async (path, body, key) => {
    const env = makeEnv();
    const res = await worker.fetch(req(path, { origin: ORIGIN, body }), env, ctx);
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(300);
    expect(env.ADMIN_KV.store.has(key)).toBe(true);
  });
});

describe('CSRF · escrituras admin', () => {
  async function seeded() {
    const env = makeEnv();
    env.ADMIN_KV.store.set(
      'vn:leads',
      JSON.stringify([{ id: 'lead_fixture', status: 'nuevo', name: 'Lead', email: 'lead@empresa.test' }])
    );
    const cookie = (await createSessionCookie({ login: 'vientonorte' }, env)).split(';')[0];
    return { env, cookie };
  }

  it('cookie de sesión usa SameSite=Lax, HttpOnly y Secure', async () => {
    const env = makeEnv();
    const cookie = await createSessionCookie({ login: 'vientonorte' }, env);
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).not.toContain('SameSite=None');
  });

  it.each([
    ['PATCH colección', '/api/admin/leads/lead_fixture', 'PATCH', { status: 'contactado' }],
    ['POST logout', '/api/admin/auth/logout', 'POST', {}],
    ['POST imagen', '/api/admin/images', 'POST', {}],
    ['POST publish', '/api/admin/images/hero/publish', 'POST', {}],
    ['POST upload', '/api/admin/images/hero', 'POST', {}],
    ['PATCH imagen', '/api/admin/images/hero', 'PATCH', { alt: 'x' }],
    ['DELETE imagen', '/api/admin/images/hero', 'DELETE', undefined],
    ['POST bootstrap', '/api/admin/auth/bootstrap', 'POST', { code: 'codigo-fixture' }],
  ])('%s desde otro origen con cookie → 403 y no modifica datos', async (_label, path, method, body) => {
    const { env, cookie } = await seeded();
    const before = env.ADMIN_KV.store.get('vn:leads');
    const res = await worker.fetch(
      req(path, { method, origin: 'https://otro-sitio.example', headers: { Cookie: cookie }, body }),
      env,
      ctx
    );
    expect(res.status).toBe(403);
    expect(env.ADMIN_KV.store.get('vn:leads')).toBe(before);
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });

  it('PATCH admin sin Origin o con Origin null → 403 sin cambiar el lead', async () => {
    for (const origin of [undefined, 'null']) {
      const { env, cookie } = await seeded();
      const res = await worker.fetch(
        req('/api/admin/leads/lead_fixture', {
          method: 'PATCH',
          origin,
          headers: { Cookie: cookie },
          body: { status: 'contactado' },
        }),
        env,
        ctx
      );
      expect(res.status).toBe(403);
      expect(JSON.parse(env.ADMIN_KV.store.get('vn:leads'))[0].status).toBe('nuevo');
    }
  });

  it('PATCH admin legítimo desde vientonorte.io actualiza el lead', async () => {
    const { env, cookie } = await seeded();
    const res = await worker.fetch(
      req('/api/admin/leads/lead_fixture', {
        method: 'PATCH',
        origin: ORIGIN,
        headers: { Cookie: cookie },
        body: { status: 'contactado' },
      }),
      env,
      ctx
    );
    expect(res.status).toBe(200);
    expect(JSON.parse(env.ADMIN_KV.store.get('vn:leads'))[0].status).toBe('contactado');
  });
});

describe('login /admin-gate', () => {
  it('GET /admin-gate responde el formulario', async () => {
    const env = makeEnv();
    const res = await worker.fetch(req('/admin-gate', { method: 'GET' }), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('/api/admin/auth/bootstrap-form');
  });

  it('POST same-origin del formulario crea sesión Lax y redirige al panel', async () => {
    const env = makeEnv();
    const form = new Request(`${PROD}/api/admin/auth/bootstrap-form`, {
      method: 'POST',
      headers: {
        Origin: PROD,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'code=codigo-fixture',
    });
    const res = await worker.fetch(form, env, ctx);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('https://vientonorte.io/#/admin');
    const cookie = res.headers.get('Set-Cookie') || '';
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');

    const session = await worker.fetch(
      req('/api/admin/auth/session', {
        method: 'GET',
        origin: ORIGIN,
        headers: { Cookie: cookie.split(';')[0] },
      }),
      env,
      ctx
    );
    expect(session.status).toBe(200);
    expect(await session.json()).toMatchObject({ ok: true, user: 'vientonorte' });
  });

  it('POST bootstrap-form desde otro origen → 403 sin cookie', async () => {
    const env = makeEnv();
    const form = new Request(`${PROD}/api/admin/auth/bootstrap-form`, {
      method: 'POST',
      headers: {
        Origin: 'https://otro-sitio.example',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'code=codigo-fixture',
    });
    const res = await worker.fetch(form, env, ctx);
    expect(res.status).toBe(403);
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('exenciones servidor a servidor', () => {
  it('puente Calendar con clave válida escribe aunque no haya Origin', async () => {
    const env = makeEnv();
    const res = await worker.fetch(
      req('/api/booking', {
        headers: { 'X-VN-BOOKING-KEY': 'booking-fixture' },
        body: {
          name: 'Ana Legal',
          email: 'ana@empresa.test',
          eventId: 'evt123abc',
          intent: 'kickoff',
        },
      }),
      env,
      ctx
    );
    expect(res.status).toBe(201);
    expect(JSON.parse(env.ADMIN_KV.store.get('vn:bookings') || '[]')).toHaveLength(1);
  });

  it('puente Calendar sin clave válida no queda exento: sin Origin → 403', async () => {
    const env = makeEnv();
    const res = await worker.fetch(
      req('/api/booking', {
        headers: { 'X-VN-BOOKING-KEY': 'clave-incorrecta' },
        body: {
          name: 'Ana Legal',
          email: 'ana@empresa.test',
          eventId: 'evt123abc',
          intent: 'kickoff',
        },
      }),
      env,
      ctx
    );
    expect(res.status).toBe(403);
    expect(env.ADMIN_KV.store.has('vn:bookings')).toBe(false);
  });

  it('MCP autenticado escribe sin Origin; sin clave no escribe', async () => {
    const env = makeEnv();
    const payload = {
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
    const denied = await worker.fetch(req('/mcp', { body: payload }), env, ctx);
    expect(denied.status).toBe(200);
    const deniedBody = await denied.json();
    expect(deniedBody.error).toBeTruthy();
    expect(env.ADMIN_KV.store.has('vn:leads')).toBe(false);

    const ok = await worker.fetch(
      req('/mcp', { headers: { 'X-VN-API-KEY': 'mcp-fixture' }, body: payload }),
      env,
      ctx
    );
    expect(ok.status).toBe(200);
    expect(leadsOf(env)).toHaveLength(1);
  });
});
