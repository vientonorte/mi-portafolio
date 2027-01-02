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
 * El acceso admin con código de arranque usa el mismo contador. Si el objeto
 * falla o vence, cuenta en ADMIN_KV (el mecanismo anterior). Solo responde
 * 503 si ese segundo almacenamiento también falla.
 *
 * /api/demo/heat sigue con cupo por IP en memoria por instancia, acotado y
 * sin escribir KV. Las escrituras de datos de la demo pasan por el
 * presupuesto diario del mismo Durable Object.
 *
 * GET /api/pay/status cuenta en este Durable Object (`rl:paystatus:`).
 * RATE_LIMIT_KV no está declarado: el límite no depende de ese KV.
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
export const PAY_WEBHOOK_RATE_LIMIT_PREFIX = 'rl:paywebhook:';
export const DEFAULT_PAY_WEBHOOK_RATE_LIMIT = 120;
export const DEFAULT_PAY_WEBHOOK_RATE_WINDOW_SEC = 60;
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
/** Tope de IP ya bloqueadas recordadas en el aislado. */
export const BLOCKED_MEMORY_MAX_KEYS = 2048;
/** Timeout de las llamadas RPC al Durable Object. */
export const RATE_LIMIT_DO_TIMEOUT_MS = 2000;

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
const blockedMemory = new Map();
const demoHeatBuffer = new Map();
const demoHeatDeferred = new Set();
let demoBudgetExhaustedDay = '';
/** Espera del envío diferido de la demo. waitUntil admite hasta 30 s. */
export const DEMO_HEAT_DEFER_MS = 10_000;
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

function utcDay(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function doTimeoutMs(env) {
  return intFromEnv(env && env.RATE_LIMIT_DO_TIMEOUT_MS, RATE_LIMIT_DO_TIMEOUT_MS);
}

async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('timeout');
          err.name = 'TimeoutError';
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function rememberBlocked(key, retryAfter, now) {
  const nowSec = Math.floor(now / 1000);
  pruneMap(blockedMemory, nowSec, BLOCKED_MEMORY_MAX_KEYS, { reserveSlot: true });
  blockedMemory.set(key, { expiresAt: nowSec + Math.max(1, retryAfter || 1), count: 1 });
}

function blockedRetryAfter(key, now) {
  const nowSec = Math.floor(now / 1000);
  const entry = blockedMemory.get(key);
  if (!entry || entry.expiresAt <= nowSec) {
    if (entry) blockedMemory.delete(key);
    return 0;
  }
  return Math.max(1, entry.expiresAt - nowSec);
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
  const cachedRetry = blockedRetryAfter(key, now);
  if (cachedRetry) return { limited: true, retryAfter: cachedRetry };

  const stub = rateLimitStub(env);

  if (!stub) {
    logStorageFailure(scope, 'missing');
    if (failClosed) return checkBootstrapKvFallback(env, request, now, windowSec);
    return memoryIncrement(fallbackMemory, key, limit, windowSec, now, FALLBACK_MEMORY_MAX_KEYS);
  }

  try {
    const result = await withTimeout(
      stub.increment({ key, limit, windowSec, nowMs: now }),
      doTimeoutMs(env)
    );
    if (result && result.limited) {
      rememberBlocked(key, result.retryAfter, now);
      return { limited: true, retryAfter: result.retryAfter };
    }
    return { limited: false, retryAfter: result?.retryAfter };
  } catch (err) {
    logStorageFailure(scope, err && err.name === 'TimeoutError' ? 'timeout' : 'error');
    if (failClosed) return checkBootstrapKvFallback(env, request, now, windowSec);
    return memoryIncrement(fallbackMemory, key, limit, windowSec, now, FALLBACK_MEMORY_MAX_KEYS);
  }
}

async function checkBootstrapKvFallback(env, request, now, windowSec) {
  const kv = env && env.ADMIN_KV;
  if (!kv) {
    logStorageFailure('bootstrap', 'kv-missing');
    return { limited: true, unavailable: true, retryAfter: windowSec };
  }
  const limit = intFromEnv(env.BOOTSTRAP_RATE_LIMIT, DEFAULT_BOOTSTRAP_RATE_LIMIT);
  const window = intFromEnv(env.BOOTSTRAP_RATE_WINDOW_SEC, DEFAULT_BOOTSTRAP_RATE_WINDOW_SEC, 60);
  try {
    const identity = rateLimitIdentity(trustedClientIp(request));
    const key = `bootstrap:rate:${await hashIp(identity)}`;
    const hits = Number.parseInt((await kv.get(key)) || '0', 10) || 0;
    if (hits >= limit) return { limited: true, retryAfter: window };
    await kv.put(key, String(hits + 1), { expirationTtl: window });
    return { limited: false, retryAfter: window };
  } catch {
    logStorageFailure('bootstrap', 'kv-error');
    return { limited: true, unavailable: true, retryAfter: windowSec };
  }
}

/** Solo tests: vacía respaldos y el cupo en memoria de demo/heat. */
export function resetRateLimitMemory() {
  demoHeatMemory.clear();
  fallbackMemory.clear();
  blockedMemory.clear();
  demoHeatBuffer.clear();
  demoHeatDeferred.clear();
  demoBudgetExhaustedDay = '';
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

/** Límite por IP para GET /api/pay/status. Cuenta en RATE_LIMIT_DO. */
export function checkPayStatusRateLimit(env, request, now = Date.now()) {
  return checkAtomicRateLimit(env, request, now, {
    prefix: PAY_STATUS_RATE_LIMIT_PREFIX,
    limitRaw: env.PAY_STATUS_RATE_LIMIT,
    windowRaw: env.PAY_STATUS_RATE_WINDOW_SEC,
    defLimit: DEFAULT_PAY_STATUS_RATE_LIMIT,
    defWindow: DEFAULT_PAY_STATUS_RATE_WINDOW_SEC,
    scope: 'paystatus',
    failClosed: false,
  });
}

/**
 * Límite del webhook de Mercado Pago. Solo después de validar la firma.
 * Si el DO falla, fail-closed: el webhook no confirma el evento.
 */
export async function checkPayWebhookRateLimit(env, request, now = Date.now()) {
  const stub = rateLimitStub(env);
  const windowSec = intFromEnv(env.PAY_WEBHOOK_RATE_WINDOW_SEC, DEFAULT_PAY_WEBHOOK_RATE_WINDOW_SEC, 60);
  if (!stub) {
    logStorageFailure('paywebhook', 'missing');
    return { limited: true, unavailable: true, retryAfter: windowSec };
  }
  try {
    const key = await identityKey(PAY_WEBHOOK_RATE_LIMIT_PREFIX, request);
    const result = await withTimeout(
      stub.increment({
        key,
        limit: intFromEnv(env.PAY_WEBHOOK_RATE_LIMIT, DEFAULT_PAY_WEBHOOK_RATE_LIMIT),
        windowSec,
        nowMs: now,
      }),
      doTimeoutMs(env)
    );
    if (result && result.limited) return { limited: true, retryAfter: result.retryAfter };
    return { limited: false, retryAfter: result?.retryAfter };
  } catch (err) {
    logStorageFailure('paywebhook', err && err.name === 'TimeoutError' ? 'timeout' : 'error');
    return { limited: true, unavailable: true, retryAfter: windowSec };
  }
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
 * Arranque admin: Durable Object y, si falla o vence, el contador KV anterior.
 * 503 solo si también falla ADMIN_KV.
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
async function sendDemoHeatBatch(env, pathId, events, now) {
  const day = utcDay(now);
  if (demoBudgetExhaustedDay === day) {
    return { persisted: false, budgetExhausted: true };
  }
  const stub = rateLimitStub(env);
  if (!stub) {
    logStorageFailure('demo-heat', 'missing');
    return { persisted: false };
  }
  try {
    const result = await withTimeout(
      stub.recordDemoHeat({ pathId, events, nowMs: now }),
      doTimeoutMs(env)
    );
    if (result && result.budgetExhausted) demoBudgetExhaustedDay = day;
    return result || { persisted: false };
  } catch (err) {
    logStorageFailure('demo-heat', err && err.name === 'TimeoutError' ? 'timeout' : 'error');
    return { persisted: false };
  }
}

function takeDemoHeatBatch(pathId) {
  const current = demoHeatBuffer.get(pathId);
  if (!current || !current.events.length) return null;
  demoHeatBuffer.delete(pathId);
  demoHeatDeferred.delete(pathId);
  return current.events;
}

function scheduleDemoHeatFlush(env, pathId, ctx) {
  if (!ctx || typeof ctx.waitUntil !== 'function') return;
  if (demoHeatDeferred.has(pathId)) return;
  demoHeatDeferred.add(pathId);
  const delay = intFromEnv(env && env.DEMO_HEAT_DEFER_MS, DEMO_HEAT_DEFER_MS, 0);
  ctx.waitUntil(
    (async () => {
      await new Promise((resolve) => setTimeout(resolve, delay));
      const batch = takeDemoHeatBatch(pathId);
      if (!batch) return;
      await sendDemoHeatBatch(env, pathId, batch, Date.now());
    })()
  );
}

export async function persistDemoHeatEvents(env, pathId, events, now = Date.now(), ctx) {
  const day = utcDay(now);
  if (demoBudgetExhaustedDay === day) {
    return { persisted: false, budgetExhausted: true };
  }

  const incoming = Array.isArray(events) ? events : [];
  const current = demoHeatBuffer.get(pathId) || { events: [], firstAt: now };
  current.events = current.events.concat(incoming).slice(-400);
  demoHeatBuffer.set(pathId, current);

  const flushEvents = intFromEnv(env && env.DEMO_HEAT_FLUSH_EVENTS, 16);
  const flushMs = intFromEnv(env && env.DEMO_HEAT_FLUSH_MS, 30_000, 0);
  const due = current.events.length >= flushEvents || now - current.firstAt >= flushMs;
  if (!due) {
    scheduleDemoHeatFlush(env, pathId, ctx);
    return { persisted: false, queued: current.events.length };
  }

  const batch = takeDemoHeatBatch(pathId);
  if (!batch) return { persisted: false };
  return sendDemoHeatBatch(env, pathId, batch, now);
}

/** Tests / alarma local: entrega al objeto lo que el aislado aún no envió. */
export async function flushDemoHeatBuffer(env, now = Date.now()) {
  const ids = [...demoHeatBuffer.keys()];
  const results = [];
  for (const pathId of ids) {
    const batch = takeDemoHeatBatch(pathId);
    if (!batch) continue;
    results.push(await sendDemoHeatBatch(env, pathId, batch, now));
  }
  return results;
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
