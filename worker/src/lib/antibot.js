/**
 * Anti-bot y límites de envío del worker.
 *
 * IP: solo CF-Connecting-IP. X-Forwarded-For no elige cupo. IPv6 se agrupa /64.
 * Sin cabecera confiable, el cubo es `missing`.
 *
 * Conteo atómico: Durable Object SQLite (`RATE_LIMIT_DO`), compartido entre
 * instancias. Contacto, leads, booking y diagnóstico tienen prefijos propios.
 *
 * Si falta o falla el objeto, esas cuatro rutas usan un respaldo en memoria
 * por instancia: el primer envío legítimo pasa y, al superar el mismo límite,
 * responden 429. El fallo se registra sin PII.
 *
 * El acceso admin con código de arranque usa el mismo contador y, si el
 * almacenamiento falla, cierra: no crea sesión.
 *
 * /api/demo/heat sigue con cupo por IP en memoria por instancia, acotado y
 * sin escribir KV. Las escrituras de datos de la demo pasan por el
 * presupuesto diario del mismo Durable Object.
 *
 * GET /api/pay/status conserva su límite KV (`RATE_LIMIT_KV`); no usa este
 * Durable Object.
 *
 * Tiempo mínimo de llenado: el frontend manda `formStartedAt`. Es una señal
 * del cliente: frena bots simples, no a uno dirigido.
 */

import { rateLimitIdentity, trustedClientIp } from './client-ip.js';
import { RATE_LIMIT_DO_NAME } from './rate-limit-do.js';

export const RATE_LIMIT_PREFIX = 'rl:contact:';
export const LEADS_RATE_LIMIT_PREFIX = 'rl:leads:';
export const DEFAULT_CONTACT_RATE_LIMIT = 5;
export const DEFAULT_CONTACT_RATE_WINDOW_SEC = 600;
export const DEFAULT_LEADS_RATE_LIMIT = 5;
export const DEFAULT_LEADS_RATE_WINDOW_SEC = 600;
export const PAY_STATUS_RATE_LIMIT_PREFIX = 'rl:paystatus:';
export const DEFAULT_PAY_STATUS_RATE_LIMIT = 30;
export const DEFAULT_PAY_STATUS_RATE_WINDOW_SEC = 600;
export const BOOKING_RATE_LIMIT_PREFIX = 'rl:booking:';
export const DEFAULT_BOOKING_RATE_LIMIT = 5;
export const DEFAULT_BOOKING_RATE_WINDOW_SEC = 600;
export const DIAGNOSTICO_RATE_LIMIT_PREFIX = 'rl:diagnostico:';
export const DEFAULT_DIAGNOSTICO_RATE_LIMIT = 5;
export const DEFAULT_DIAGNOSTICO_RATE_WINDOW_SEC = 600;
export const BOOTSTRAP_RATE_LIMIT_PREFIX = 'rl:bootstrap:';
export const DEFAULT_BOOTSTRAP_RATE_LIMIT = 8;
export const DEFAULT_BOOTSTRAP_RATE_WINDOW_SEC = 900;
export const DEFAULT_DEMO_HEAT_RATE_LIMIT = 400;
export const DEFAULT_DEMO_HEAT_RATE_WINDOW_SEC = 600;
/** Tope de entradas del contador en memoria de demo/heat (por instancia). */
export const DEMO_HEAT_MEMORY_MAX_KEYS = 2048;
/** Tope de entradas del respaldo en memoria de formularios (por instancia). */
export const FALLBACK_MEMORY_MAX_KEYS = 2048;

export { rateLimitIdentity };

/** IP del límite de pagos: el mismo criterio que había en main. */
export function clientIp(request) {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf) return cf.trim();
  const xff = request.headers.get('X-Forwarded-For');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

/** Contador en memoria: no usa ADMIN_KV ni RATE_LIMIT_KV. */
const demoHeatMemory = new Map();
const fallbackMemory = new Map();
export const DEFAULT_CONTACT_MIN_FILL_MS = 3000;
export const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;
const FUTURE_SKEW_MS = 5000;

function intFromEnv(value, fallback, min = 1) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

async function hashIp(ip) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vn-rl:${ip}`));
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function logStorageFailure(scope, reason) {
  console.warn('[rate-limit] storage unavailable', { scope, reason });
}

function pruneMap(map, nowSec, maxKeys, { reserveSlot = false } = {}) {
  for (const [key, entry] of map) {
    if (entry.expiresAt <= nowSec) map.delete(key);
  }
  const cap = reserveSlot ? maxKeys - 1 : maxKeys;
  while (map.size > cap) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

function memoryIncrement(map, key, limit, windowSec, now, maxKeys) {
  const nowSec = Math.floor(now / 1000);
  const windowIdx = Math.floor(nowSec / windowSec);
  const retryAfter = Math.max(1, windowSec - (nowSec % windowSec));
  const memKey = `${key}:${windowIdx}`;
  pruneMap(map, nowSec, maxKeys);
  const current = map.get(memKey);
  const count = current && current.expiresAt > nowSec ? current.count : 0;
  if (count >= limit) return { limited: true, retryAfter };
  if (!current) pruneMap(map, nowSec, maxKeys, { reserveSlot: true });
  map.set(memKey, { count: count + 1, expiresAt: nowSec + windowSec + 60 });
  return { limited: false, retryAfter };
}

function rateLimitStub(env) {
  const ns = env && env.RATE_LIMIT_DO;
  if (!ns || typeof ns.idFromName !== 'function' || typeof ns.get !== 'function') return null;
  return ns.get(ns.idFromName(RATE_LIMIT_DO_NAME));
}

async function identityKey(prefix, request) {
  const identity = rateLimitIdentity(trustedClientIp(request));
  return `${prefix}${await hashIp(identity)}`;
}

async function checkAtomicRateLimit(env, request, now, opts) {
  const { prefix, limitRaw, windowRaw, defLimit, defWindow, scope, failClosed } = opts;
  const limit = intFromEnv(limitRaw, defLimit);
  const windowSec = intFromEnv(windowRaw, defWindow, 60);
  const key = await identityKey(prefix, request);
  const stub = rateLimitStub(env);

  if (!stub) {
    logStorageFailure(scope, 'missing');
    if (failClosed) return { limited: true, unavailable: true, retryAfter: windowSec };
    return memoryIncrement(fallbackMemory, key, limit, windowSec, now, FALLBACK_MEMORY_MAX_KEYS);
  }

  try {
    const result = await stub.increment({ key, limit, windowSec, nowMs: now });
    if (result && result.limited) return { limited: true, retryAfter: result.retryAfter };
    return { limited: false, retryAfter: result?.retryAfter };
  } catch {
    logStorageFailure(scope, 'error');
    if (failClosed) return { limited: true, unavailable: true, retryAfter: windowSec };
    return memoryIncrement(fallbackMemory, key, limit, windowSec, now, FALLBACK_MEMORY_MAX_KEYS);
  }
}

/** Solo tests: vacía respaldos y el cupo en memoria de demo/heat. */
export function resetRateLimitMemory() {
  demoHeatMemory.clear();
  fallbackMemory.clear();
}

/** Solo tests: vacía el contador en memoria de demo/heat. */
export function resetDemoHeatRateLimitMemory() {
  demoHeatMemory.clear();
}

/**
 * Cuenta este request y dice si la IP superó el límite.
 * @returns {Promise<{limited: boolean, retryAfter?: number, skipped?: boolean, unavailable?: boolean}>}
 */
export function checkContactRateLimit(env, request, now = Date.now()) {
  return checkAtomicRateLimit(env, request, now, {
    prefix: RATE_LIMIT_PREFIX,
    limitRaw: env.CONTACT_RATE_LIMIT,
    windowRaw: env.CONTACT_RATE_WINDOW_SEC,
    defLimit: DEFAULT_CONTACT_RATE_LIMIT,
    defWindow: DEFAULT_CONTACT_RATE_WINDOW_SEC,
    scope: 'contact',
    failClosed: false,
  });
}

/** H3 · mismo límite por IP para POST /api/leads, con contador y variables propias. */
export function checkLeadsRateLimit(env, request, now = Date.now()) {
  return checkAtomicRateLimit(env, request, now, {
    prefix: LEADS_RATE_LIMIT_PREFIX,
    limitRaw: env.LEADS_RATE_LIMIT,
    windowRaw: env.LEADS_RATE_WINDOW_SEC,
    defLimit: DEFAULT_LEADS_RATE_LIMIT,
    defWindow: DEFAULT_LEADS_RATE_WINDOW_SEC,
    scope: 'leads',
    failClosed: false,
  });
}

async function checkRateLimit(env, request, now, { prefix, limitRaw, windowRaw, defLimit, defWindow }) {
  const kv = env.RATE_LIMIT_KV || env.ADMIN_KV;
  if (!kv) {
    console.warn('[antibot] sin KV para rate limit (RATE_LIMIT_KV/ADMIN_KV): no se limita.');
    return { limited: false, skipped: true };
  }
  const limit = intFromEnv(limitRaw, defLimit);
  const windowSec = intFromEnv(windowRaw, defWindow, 60);
  const nowSec = Math.floor(now / 1000);
  const windowIdx = Math.floor(nowSec / windowSec);
  const retryAfter = Math.max(1, windowSec - (nowSec % windowSec));
  const key = `${prefix}${await hashIp(clientIp(request))}:${windowIdx}`;

  try {
    const count = Number.parseInt((await kv.get(key)) || '0', 10) || 0;
    if (count >= limit) return { limited: true, retryAfter };
    await kv.put(key, String(count + 1), { expirationTtl: windowSec + 60 });
  } catch (err) {
    console.warn('[antibot] rate limit KV error:', err?.message || err);
    return { limited: false, skipped: true };
  }
  return { limited: false };
}

/** L3 (#465) · límite por IP para GET /api/pay/status (consulta pública de estado de cobro). */
export function checkPayStatusRateLimit(env, request, now = Date.now()) {
  return checkRateLimit(env, request, now, {
    prefix: PAY_STATUS_RATE_LIMIT_PREFIX,
    limitRaw: env.PAY_STATUS_RATE_LIMIT,
    windowRaw: env.PAY_STATUS_RATE_WINDOW_SEC,
    defLimit: DEFAULT_PAY_STATUS_RATE_LIMIT,
    defWindow: DEFAULT_PAY_STATUS_RATE_WINDOW_SEC,
  });
}

/** Límite por IP para POST /api/booking público (sin puente autenticado). */
export function checkBookingRateLimit(env, request, now = Date.now()) {
  return checkAtomicRateLimit(env, request, now, {
    prefix: BOOKING_RATE_LIMIT_PREFIX,
    limitRaw: env.BOOKING_RATE_LIMIT,
    windowRaw: env.BOOKING_RATE_WINDOW_SEC,
    defLimit: DEFAULT_BOOKING_RATE_LIMIT,
    defWindow: DEFAULT_BOOKING_RATE_WINDOW_SEC,
    scope: 'booking',
    failClosed: false,
  });
}

/** Límite por IP para POST /api/diagnostico. */
export function checkDiagnosticoRateLimit(env, request, now = Date.now()) {
  return checkAtomicRateLimit(env, request, now, {
    prefix: DIAGNOSTICO_RATE_LIMIT_PREFIX,
    limitRaw: env.DIAGNOSTICO_RATE_LIMIT,
    windowRaw: env.DIAGNOSTICO_RATE_WINDOW_SEC,
    defLimit: DEFAULT_DIAGNOSTICO_RATE_LIMIT,
    defWindow: DEFAULT_DIAGNOSTICO_RATE_WINDOW_SEC,
    scope: 'diagnostico',
    failClosed: false,
  });
}

/**
 * Arranque admin: mismo contador atómico. Si el almacenamiento falta o falla,
 * no hay cupo de respaldo: el acceso cierra y no se crea sesión.
 */
export function checkBootstrapRateLimit(env, request, now = Date.now()) {
  return checkAtomicRateLimit(env, request, now, {
    prefix: BOOTSTRAP_RATE_LIMIT_PREFIX,
    limitRaw: env.BOOTSTRAP_RATE_LIMIT,
    windowRaw: env.BOOTSTRAP_RATE_WINDOW_SEC,
    defLimit: DEFAULT_BOOTSTRAP_RATE_LIMIT,
    defWindow: DEFAULT_BOOTSTRAP_RATE_WINDOW_SEC,
    scope: 'bootstrap',
    failClosed: true,
  });
}

/**
 * Límite por IP para POST /api/demo/heat.
 * Contador en memoria por instancia, acotado: no escribe en KV.
 */
export async function checkDemoHeatRateLimit(env, request, now = Date.now()) {
  const limit = intFromEnv(env.DEMO_HEAT_RATE_LIMIT, DEFAULT_DEMO_HEAT_RATE_LIMIT);
  const windowSec = intFromEnv(env.DEMO_HEAT_RATE_WINDOW_SEC, DEFAULT_DEMO_HEAT_RATE_WINDOW_SEC, 60);
  const nowSec = Math.floor(now / 1000);
  const windowIdx = Math.floor(nowSec / windowSec);
  const retryAfter = Math.max(1, windowSec - (nowSec % windowSec));
  const identity = rateLimitIdentity(trustedClientIp(request));
  const key = `${await hashIp(identity)}:${windowIdx}`;

  pruneMap(demoHeatMemory, nowSec, DEMO_HEAT_MEMORY_MAX_KEYS);
  const current = demoHeatMemory.get(key);
  const count = current && current.expiresAt > nowSec ? current.count : 0;
  if (count >= limit) return { limited: true, retryAfter };

  if (!current) pruneMap(demoHeatMemory, nowSec, DEMO_HEAT_MEMORY_MAX_KEYS, { reserveSlot: true });
  demoHeatMemory.set(key, {
    count: count + 1,
    expiresAt: nowSec + windowSec + 60,
  });
  return { limited: false };
}

/**
 * Persiste eventos de la demo vía el Durable Object (presupuesto + lote).
 * Si el objeto falta o falla, no escribe KV.
 */
export async function persistDemoHeatEvents(env, pathId, events, now = Date.now()) {
  const stub = rateLimitStub(env);
  if (!stub) {
    logStorageFailure('demo-heat', 'missing');
    return { persisted: false };
  }
  try {
    return await stub.recordDemoHeat({ pathId, events, nowMs: now });
  } catch {
    logStorageFailure('demo-heat', 'error');
    return { persisted: false };
  }
}

/**
 * @returns {'ok' | 'missing' | 'invalid' | 'too_fast'}
 */
export function checkFillTime(formStartedAt, env = {}, now = Date.now()) {
  if (formStartedAt === undefined || formStartedAt === null || formStartedAt === '') {
    return 'missing';
  }
  const ts = typeof formStartedAt === 'number' ? formStartedAt : Number(formStartedAt);
  if (!Number.isFinite(ts)) return 'invalid';
  if (ts > now + FUTURE_SKEW_MS) return 'invalid';
  if (now - ts > MAX_FORM_AGE_MS) return 'invalid';
  const minFill = intFromEnv(env.CONTACT_MIN_FILL_MS, DEFAULT_CONTACT_MIN_FILL_MS, 0);
  if (now - ts < minFill) return 'too_fast';
  return 'ok';
}
