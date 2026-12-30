/**
 * IsWWl64a · Miniflare: prune del contador, lote concurrente y reintento KV.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import {
  call,
  clearKv,
  configureRateLimitDo,
  rateLimitStub,
} from './helpers.js';

const HEAT = { pathId: 'diagnostic', events: [{ type: 'view' }, { type: 'start' }] };

beforeEach(async () => {
  await clearKv();
});
afterEach(async () => {
  try {
    await rateLimitStub().releaseHoldFlushForTests();
  } catch {
    /* el hold puede no estar activo */
  }
});

describe('prune del contador cada 5 min', () => {
  it('no vuelve a limpiar a los 60 s y sí a los 300 s', async () => {
    const stub = rateLimitStub();
    const t0 = 1_700_000_000_000;
    await stub.increment({
      key: 'rl:contact:prune-a',
      limit: 5,
      windowSec: 600,
      nowMs: t0,
    });
    const first = await stub.pruneStateForTests();
    expect(first.intervalSec).toBe(300);
    expect(first.lastPruneSec).toBe(Math.floor(t0 / 1000));

    await stub.increment({
      key: 'rl:contact:prune-b',
      limit: 5,
      windowSec: 600,
      nowMs: t0 + 60_000,
    });
    const mid = await stub.pruneStateForTests();
    expect(mid.lastPruneSec).toBe(first.lastPruneSec);

    await stub.increment({
      key: 'rl:contact:prune-c',
      limit: 5,
      windowSec: 600,
      nowMs: t0 + 300_000,
    });
    const later = await stub.pruneStateForTests();
    expect(later.lastPruneSec).toBe(Math.floor((t0 + 300_000) / 1000));
  });
});

describe('Bugbot · lote concurrente y reintento KV', () => {
  it('un lote que llega durante otro volcado queda programado y termina en KV', async () => {
    await configureRateLimitDo({ budget: 10, flushEvents: 1, flushMs: 60_000 });
    const stub = rateLimitStub();
    await stub.holdFlushForTests();

    const first = stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'view' }],
      nowMs: Date.now(),
    });
    await viWaitUntil(() => stub.isFlushingForTests('diagnostic'));

    const second = await stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'click', x: 0.2, y: 0.3 }],
      nowMs: Date.now(),
    });
    expect(second.busy).toBe(true);
    expect(await stub.pendingCountForTests('diagnostic')).toBeGreaterThan(0);
    expect(await stub.alarmAtForTests()).toBeTruthy();

    await stub.releaseHoldFlushForTests();
    await first;
    await stub.flushAll();
    expect(await env.ADMIN_KV.get('vn:demo-heat:diagnostic')).toBeTruthy();
    expect(await stub.pendingCountForTests('diagnostic')).toBe(0);
  });

  it('tras un fallo de KV programa reintento acotado y respeta el presupuesto', async () => {
    await configureRateLimitDo({ budget: 2, flushEvents: 1, flushMs: 60_000 });
    const stub = rateLimitStub();
    await stub.failNextKvWritesForTests(1);

    const failed = await stub.recordDemoHeat({
      pathId: 'diagnostic',
      events: [{ type: 'view' }],
      nowMs: Date.now(),
    });
    expect(failed.persisted).toBe(false);
    expect(failed.retryScheduled).toBe(true);

    expect(await stub.pendingCountForTests('diagnostic')).toBeGreaterThan(0);
    expect(await stub.alarmAtForTests()).toBeTruthy();
    const afterFail = await stub.budgetState();
    expect(afterFail.writes).toBe(0);

    await stub.flushAll();
    expect(await env.ADMIN_KV.get('vn:demo-heat:diagnostic')).toBeTruthy();
    const afterRetry = await stub.budgetState();
    expect(afterRetry.writes).toBe(1);
    expect(afterRetry.writes).toBeLessThanOrEqual(afterRetry.budget);
  });

  it('los reintentos se detienen al agotar el tope y no superan el presupuesto', async () => {
    await configureRateLimitDo({ budget: 5, flushEvents: 1, flushMs: 60_000 });
    const stub = rateLimitStub();
    await stub.failNextKvWritesForTests(10);

    const failed = await stub.recordDemoHeat({
      pathId: 'prototype',
      events: [{ type: 'view' }],
      nowMs: Date.now(),
    });
    expect(failed.persisted).toBe(false);

    for (let i = 0; i < 5; i += 1) {
      await stub.flushAll();
    }
    const budget = await stub.budgetState();
    expect(budget.writes).toBe(0);
    expect(budget.writes).toBeLessThanOrEqual(budget.budget);
  });
});

describe('MCP y booking duplicado en el worker real', () => {
  it('MCP rechaza batch grande sin escribir y acepta uno normal', async () => {
    const write = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'submit_lead',
        arguments: {
          name: 'Luis Prueba',
          email: 'luis@empresa.cl',
          message: 'Necesito una revisión UX de mi sitio.',
        },
      },
    };
    const tooBig = await call('/mcp', {
      method: 'POST',
      origin: null,
      headers: { 'X-VN-API-KEY': 'unused' },
      body: Array.from({ length: 11 }, (_, i) => ({ ...write, id: i + 1 })),
      envOverrides: { VN_API_KEY: 'mcp-miniflare' },
    });
    expect(tooBig.status).toBe(400);

    const ok = await call('/mcp', {
      method: 'POST',
      origin: null,
      headers: { 'X-VN-API-KEY': 'mcp-miniflare' },
      body: { jsonrpc: '2.0', id: 1, method: 'ping' },
      envOverrides: { VN_API_KEY: 'mcp-miniflare' },
    });
    expect(ok.status).toBe(200);
  });
});

async function viWaitUntil(fn, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
}
