/**
 * H8Xkh92E · Miniflare: contador atómico concurrente y presupuesto KV de la demo.
 * Sin red ni producción.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createExecutionContext,
  env,
  runDurableObjectAlarm,
  waitOnExecutionContext,
} from 'cloudflare:test';
import worker from '../../src/index.js';
import {
  BASE,
  ORIGIN,
  call,
  clearKv,
  configureRateLimitDo,
  flushDemoHeat,
  makeEmailMock,
  mockOutbound,
  rateLimitStub,
  readCollection,
} from './helpers.js';

const IP = { 'CF-Connecting-IP': '203.0.113.88' };
const CONTACT = {
  name: 'Ana Pyme',
  email: 'ana@empresa.cl',
  message: 'Quiero rehacer la web de mi pyme este trimestre.',
  consent: true,
  formStartedAt: Date.now() - 10_000,
};
const LEAD = {
  name: 'Luis Prueba',
  email: 'luis@empresa.cl',
  message: 'Necesito una revisión UX de mi sitio.',
  consent: true,
};
const HEAT = { pathId: 'diagnostic', events: [{ type: 'view' }, { type: 'start' }] };

beforeEach(async () => {
  await clearKv();
});
afterEach(() => vi.restoreAllMocks());

describe('CMA 2 · peticiones concurrentes respetan el límite', () => {
  it('20 POST concurrentes de contacto con cupo 5 → exactamente 5 aceptados', async () => {
    mockOutbound();
    const EMAIL = makeEmailMock();
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        call('/api/contact', {
          method: 'POST',
          headers: IP,
          body: CONTACT,
          envOverrides: { EMAIL, CONTACT_RATE_LIMIT: '5' },
        })
      )
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    // KV de leads es lectura-luego-escritura: el cupo ya quedó demostrado por los status.
    expect((await readCollection('vn:leads')).length).toBeGreaterThan(0);
    expect((await readCollection('vn:leads')).length).toBeLessThanOrEqual(5);
  });
});

describe('CMA 1 · X-Forwarded-For no mueve el cupo', () => {
  async function postWithoutCfIp(xff) {
    const ctx = createExecutionContext();
    const res = await worker.fetch(
      new Request(`${BASE}/api/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          'X-Forwarded-For': xff,
        },
        body: JSON.stringify(CONTACT),
      }),
      { ...env, EMAIL: makeEmailMock(), CONTACT_RATE_LIMIT: '1' },
      ctx
    );
    await waitOnExecutionContext(ctx);
    return res;
  }

  it('sin CF-Connecting-IP, cambiar X-Forwarded-For no abre un cupo nuevo', async () => {
    mockOutbound();
    expect((await postWithoutCfIp('198.51.100.10')).status).toBe(200);
    expect((await postWithoutCfIp('198.51.100.99')).status).toBe(429);
  });
});

describe('CMA 6 · presupuesto diario de escrituras KV de la demo', () => {
  it('agrupa eventos, respeta el presupuesto y al agotarse leads y login siguen', async () => {
    mockOutbound();
    await configureRateLimitDo({ budget: 2, flushEvents: 1, flushMs: 60_000 });

    expect((await call('/api/demo/heat', { method: 'POST', headers: IP, body: HEAT })).status).toBe(202);
    expect((await call('/api/demo/heat', { method: 'POST', headers: IP, body: HEAT })).status).toBe(202);
    expect((await call('/api/demo/heat', { method: 'POST', headers: IP, body: HEAT })).status).toBe(202);
    await flushDemoHeat();

    const budget = await rateLimitStub().budgetState();
    expect(budget.budget).toBe(2);
    expect(budget.writes).toBeLessThanOrEqual(2);
    expect(budget.writes).toBeGreaterThan(0);
    expect(budget.remaining).toBe(0);

    const EMAIL = makeEmailMock();
    const leadRes = await call('/api/leads', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.20' },
      body: LEAD,
      envOverrides: { EMAIL },
    });
    expect(leadRes.status).toBe(201);
    expect(await readCollection('vn:leads')).toHaveLength(1);

    const login = await call('/api/admin/auth/bootstrap', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '198.51.100.21' },
      body: { code: 'codigo-qa-fixture' },
      envOverrides: {
        ADMIN_BOOTSTRAP_CODE: 'codigo-qa-fixture',
        SESSION_SECRET: 'session-miniflare-fixture',
      },
    });
    expect(login.status).toBe(200);
    expect(login.headers.get('Set-Cookie')).toContain('vn_admin_session');
  });

  it('volcados concurrentes no superan el presupuesto ni pierden el cupo reservado', async () => {
    await configureRateLimitDo({ budget: 2, flushEvents: 1, flushMs: 60_000 });
    const paths = ['diagnostic', 'prototype', 'process', 'app', 'x-cms-n2n', 'gees-propuesta'];
    const results = await Promise.all(
      paths.map((pathId, i) =>
        call('/api/demo/heat', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': `198.51.100.${30 + i}` },
          body: { pathId, events: [{ type: 'view' }, { type: 'start' }] },
        })
      )
    );
    expect(results.every((r) => r.status === 202)).toBe(true);
    await flushDemoHeat();

    const budget = await rateLimitStub().budgetState();
    expect(budget.writes).toBeLessThanOrEqual(2);
    expect(budget.writes).toBeGreaterThan(0);
    const listed = await env.ADMIN_KV.list({ prefix: 'vn:demo-heat:' });
    expect(listed.keys.length).toBeLessThanOrEqual(2);
    expect(listed.keys.length).toBeGreaterThan(0);
  });

  it('con flush alto no escribe KV en cada envío', async () => {
    await configureRateLimitDo({ budget: 100, flushEvents: 16, flushMs: 60_000 });
    const before = (await env.ADMIN_KV.list({ prefix: 'vn:demo-heat:' })).keys.length;
    for (let i = 0; i < 3; i += 1) {
      expect(
        (
          await call('/api/demo/heat', {
            method: 'POST',
            headers: IP,
            body: HEAT,
            envOverrides: { DEMO_HEAT_FLUSH_EVENTS: '16', DEMO_HEAT_DEFER_MS: '0' },
          })
        ).status
      ).toBe(202);
    }
    const mid = (await env.ADMIN_KV.list({ prefix: 'vn:demo-heat:' })).keys.length;
    expect(mid).toBe(before);
    await flushDemoHeat();
    const after = await env.ADMIN_KV.get('vn:demo-heat:diagnostic');
    expect(after).toBeTruthy();
  });

  it('un volcado en curso no deja varados los eventos nuevos de la misma ruta', async () => {
    await configureRateLimitDo({ budget: 100, flushEvents: 1, flushMs: 60_000 });
    const stub = rateLimitStub();
    await stub.holdKvForTests();
    const first = stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'view' }],
      nowMs: Date.now(),
    });
    await waitForReserved(1);
    const second = await stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'start' }],
      nowMs: Date.now(),
    });
    expect(second.busy).toBe(true);
    await stub.releaseKvForTests();
    await first;

    const stored = JSON.parse(await env.ADMIN_KV.get('vn:demo-heat:diagnostic'));
    expect(stored.counts.view).toBe(1);
    expect(stored.counts.start).toBe(1);
    expect(await stub.pendingForTests()).toHaveLength(0);
  });

  it('si KV falla, la cola queda y la alarma reintenta el lote', async () => {
    await configureRateLimitDo({ budget: 100, flushEvents: 1, flushMs: 60_000 });
    const stub = rateLimitStub();
    await stub.failNextKvWritesForTests(1);
    const failed = await stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'view' }],
      nowMs: Date.now(),
    });
    expect(failed.writeFailed).toBe(true);
    expect(failed.persisted).toBe(false);
    expect(await env.ADMIN_KV.get('vn:demo-heat:diagnostic')).toBeFalsy();
    expect(await stub.pendingForTests()).toHaveLength(1);

    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const stored = JSON.parse(await env.ADMIN_KV.get('vn:demo-heat:diagnostic'));
    expect(stored.counts.view).toBe(1);
    expect(await stub.pendingForTests()).toHaveLength(0);
  });

  it('una reserva en vuelo no borra la cola de otras rutas', async () => {
    await configureRateLimitDo({ budget: 1, flushEvents: 1, flushMs: 60_000 });
    const stub = rateLimitStub();
    await stub.holdKvForTests();
    await stub.failNextKvWritesForTests(1);
    const first = stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'view' }],
      nowMs: Date.now(),
    });
    await waitForReserved(1);
    const second = await stub.recordDemoHeat({
      pathId: 'prototype',
      events: [{ type: 'start' }],
      nowMs: Date.now(),
    });
    expect(second.budgetExhausted).not.toBe(true);
    expect(second.budgetHeld).toBe(true);
    const pendingDuringHold = await stub.pendingForTests();
    expect(pendingDuringHold.map((row) => row.path_id)).toContain('prototype');

    await stub.releaseKvForTests();
    const failed = await first;
    expect(failed.writeFailed).toBe(true);
    const pendingAfterFail = await stub.pendingForTests();
    expect(pendingAfterFail.map((row) => row.path_id).sort()).toEqual(['diagnostic', 'prototype']);
    const budget = await stub.budgetState();
    expect(budget.writes).toBe(0);
    expect(budget.reserved).toBe(0);
    expect(budget.remaining).toBe(1);
  });
});

async function waitForReserved(minReserved) {
  const started = Date.now();
  while (Date.now() - started < 5_000) {
    const state = await rateLimitStub().budgetState();
    if ((state.reserved || 0) >= minReserved) return state;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('el Durable Object no reservó la escritura a tiempo');
}
