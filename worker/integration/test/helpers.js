import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { vi } from 'vitest';
import worker from '../../src/index.js';
import { flushDemoHeatBuffer, resetRateLimitMemory } from '../../src/lib/antibot.js';

export const ORIGIN = 'https://vientonorte.io';
export const BASE = 'https://contact.vientonorte.io';

let ipSeq = 1;
function nextTestIp() {
  const n = ipSeq;
  ipSeq += 1;
  return `203.0.113.${(n % 200) + 1}`;
}

/** Mock del binding send_email: registra cada mensaje que el worker mandaría. */
export function makeEmailMock() {
  return { send: vi.fn(async () => undefined) };
}

/**
 * Mock del fetch saliente (solo GA4 Measurement Protocol). Cualquier URL no prevista
 * hace fallar el test (no hay red). FormSubmit salió del worker el 13-oct: un fetch a
 * formsubmit.co rompe el test a propósito.
 */
export function mockOutbound({ hangMp = false } = {}) {
  const calls = [];
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, body, signal: init.signal });
    if (url.startsWith('https://www.google-analytics.com/mp/collect')) {
      // hangMp: GA no responde nunca; solo el AbortSignal del worker lo corta.
      if (hangMp) {
        return new Promise((_, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal.reason ?? new Error('aborted')));
        });
      }
      return new Response(null, { status: 204 });
    }
    throw new Error(`fetch saliente no mockeado: ${url}`);
  });
  return { spy, calls };
}

/** Llama al fetch handler real con el env de Miniflare (KV real) + overrides (EMAIL mock, secretos). */
export async function call(path, { method = 'GET', body, origin = ORIGIN, headers = {}, envOverrides = {} } = {}) {
  const h = new Headers(headers);
  if (origin) h.set('Origin', origin);
  if (!h.has('CF-Connecting-IP')) h.set('CF-Connecting-IP', nextTestIp());
  if (body !== undefined && !h.has('Content-Type')) h.set('Content-Type', 'application/json');
  const request = new Request(`${BASE}${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  // Contexto de ejecución real: el MP va en ctx.waitUntil (no bloquea la respuesta).
  const ctx = createExecutionContext();
  const res = await worker.fetch(request, { ...env, ...envOverrides }, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

/**
 * Igual que `call`, pero mide cuánto tarda la RESPUESTA (sin esperar ctx.waitUntil) y devuelve
 * una promesa que se cumple cuando terminan las tareas en segundo plano.
 */
export async function callTimed(path, { method = 'POST', body, origin = ORIGIN, envOverrides = {} } = {}) {
  const h = new Headers({ 'Content-Type': 'application/json' });
  if (origin) h.set('Origin', origin);
  if (!h.has('CF-Connecting-IP')) h.set('CF-Connecting-IP', nextTestIp());
  const request = new Request(`${BASE}${path}`, { method, headers: h, body: JSON.stringify(body) });
  const ctx = createExecutionContext();
  const t0 = Date.now();
  const res = await worker.fetch(request, { ...env, ...envOverrides }, ctx);
  const elapsedMs = Date.now() - t0;
  return { res, elapsedMs, background: waitOnExecutionContext(ctx) };
}

export async function readCollection(key) {
  const raw = await env.ADMIN_KV.get(key);
  return raw ? JSON.parse(raw) : [];
}

export async function clearKv() {
  const { keys } = await env.ADMIN_KV.list();
  await Promise.all(keys.map((k) => env.ADMIN_KV.delete(k.name)));
  resetRateLimitMemory();
  await resetRateLimitDo();
}

/** Vacía el Durable Object de límites. Solo existe en Miniflare (RATE_LIMIT_TEST_RESET). */
export function rateLimitStub() {
  return env.RATE_LIMIT_DO.get(env.RATE_LIMIT_DO.idFromName('vn-rate-limit-v1'));
}

export async function resetRateLimitDo() {
  if (!env.RATE_LIMIT_DO) return;
  await rateLimitStub().resetForTests();
}

export async function flushDemoHeat() {
  await flushDemoHeatBuffer(env);
  await rateLimitStub().flushAll();
}

export async function configureRateLimitDo(config) {
  await rateLimitStub().configureForTests(config);
}
