/**
 * H2 · anti-bot para POST /api/contact (revisión de seguridad 2026-10-02).
 *
 * Rate limit por IP con KV (ventana fija):
 *   - Límite:  CONTACT_RATE_LIMIT        (default 5 envíos)
 *   - Ventana: CONTACT_RATE_WINDOW_SEC   (default 600 s = 10 min)
 *   - KV:      env.RATE_LIMIT_KV si existe; si no, env.ADMIN_KV.
 *   - Clave:   `rl:contact:<sha256(ip) 32 hex>:<n.º de ventana>` (la IP no se
 *              guarda en claro) con expirationTtl = ventana + 60 s.
 *   KV es eventualmente consistente: el límite es aproximado (puede dejar pasar
 *   algunos envíos de más en ráfagas concurrentes). Sin KV → no limita (falla
 *   abierto y deja un warning) para no perder leads reales.
 *
 * H3 · POST /api/leads usa el mismo mecanismo con su propio contador
 * (`rl:leads:…`, LEADS_RATE_LIMIT / LEADS_RATE_WINDOW_SEC, default 5 por 10 min
 * por IP): no comparte cupo con /api/contact.
 *
 * rrLIDpQf · POST /api/booking y /api/diagnostico usan el mismo esquema KV,
 * cada uno con prefijo y variables propias: 5 por 10 min (igual que contacto).
 * POST /api/demo/heat no escribe en KV: una sesión normal dispara cientos de
 * POST y el cupo vive en memoria por instancia, con tamaño acotado.
 * Umbral propio: 400 por 10 min, porque el cliente agrupa eventos y envía
 * del orden de un POST cada 1,8 s durante una sesión de varios minutos.
 *
 * Tiempo mínimo de llenado: el frontend manda `formStartedAt` (epoch ms del
 * montaje del formulario). Se rechaza si falta, no es número, viene del
 * futuro, tiene más de 24 h o pasaron menos de CONTACT_MIN_FILL_MS (default
 * 3000 ms). Es una señal del cliente: frena bots simples, no a uno dirigido
 * (para eso, Turnstile — pendiente de decisión).
 */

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
export const DEFAULT_DEMO_HEAT_RATE_LIMIT = 400;
export const DEFAULT_DEMO_HEAT_RATE_WINDOW_SEC = 600;
/** Tope de entradas del contador en memoria de demo/heat (por instancia). */
export const DEMO_HEAT_MEMORY_MAX_KEYS = 2048;

/** Contador en memoria: no usa ADMIN_KV ni RATE_LIMIT_KV. */
const demoHeatMemory = new Map();
export const DEFAULT_CONTACT_MIN_FILL_MS = 3000;
export const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;
const FUTURE_SKEW_MS = 5000;

function intFromEnv(value, fallback, min = 1) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

export function clientIp(request) {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf) return cf.trim();
  const xff = request.headers.get('X-Forwarded-For');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

async function hashIp(ip) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vn-rl:${ip}`));
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

/**
 * Cuenta este request y dice si la IP superó el límite.
 * @returns {Promise<{limited: boolean, retryAfter?: number, skipped?: boolean}>}
 */
export function checkContactRateLimit(env, request, now = Date.now()) {
  return checkRateLimit(env, request, now, {
    prefix: RATE_LIMIT_PREFIX,
    limitRaw: env.CONTACT_RATE_LIMIT,
    windowRaw: env.CONTACT_RATE_WINDOW_SEC,
    defLimit: DEFAULT_CONTACT_RATE_LIMIT,
    defWindow: DEFAULT_CONTACT_RATE_WINDOW_SEC,
  });
}

/** H3 · mismo límite por IP para POST /api/leads, con contador y variables propias. */
export function checkLeadsRateLimit(env, request, now = Date.now()) {
  return checkRateLimit(env, request, now, {
    prefix: LEADS_RATE_LIMIT_PREFIX,
    limitRaw: env.LEADS_RATE_LIMIT,
    windowRaw: env.LEADS_RATE_WINDOW_SEC,
    defLimit: DEFAULT_LEADS_RATE_LIMIT,
    defWindow: DEFAULT_LEADS_RATE_WINDOW_SEC,
  });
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

/** rrLIDpQf · límite por IP para POST /api/booking público (sin puente autenticado). */
export function checkBookingRateLimit(env, request, now = Date.now()) {
  return checkRateLimit(env, request, now, {
    prefix: BOOKING_RATE_LIMIT_PREFIX,
    limitRaw: env.BOOKING_RATE_LIMIT,
    windowRaw: env.BOOKING_RATE_WINDOW_SEC,
    defLimit: DEFAULT_BOOKING_RATE_LIMIT,
    defWindow: DEFAULT_BOOKING_RATE_WINDOW_SEC,
  });
}

/** rrLIDpQf · límite por IP para POST /api/diagnostico. */
export function checkDiagnosticoRateLimit(env, request, now = Date.now()) {
  return checkRateLimit(env, request, now, {
    prefix: DIAGNOSTICO_RATE_LIMIT_PREFIX,
    limitRaw: env.DIAGNOSTICO_RATE_LIMIT,
    windowRaw: env.DIAGNOSTICO_RATE_WINDOW_SEC,
    defLimit: DEFAULT_DIAGNOSTICO_RATE_LIMIT,
    defWindow: DEFAULT_DIAGNOSTICO_RATE_WINDOW_SEC,
  });
}

function pruneDemoHeatMemory(nowSec, { reserveSlot = false } = {}) {
  for (const [key, entry] of demoHeatMemory) {
    if (entry.expiresAt <= nowSec) demoHeatMemory.delete(key);
  }
  const cap = reserveSlot ? DEMO_HEAT_MEMORY_MAX_KEYS - 1 : DEMO_HEAT_MEMORY_MAX_KEYS;
  while (demoHeatMemory.size > cap) {
    const oldest = demoHeatMemory.keys().next().value;
    demoHeatMemory.delete(oldest);
  }
}

/** Solo tests: vacía el contador en memoria de demo/heat. */
export function resetDemoHeatRateLimitMemory() {
  demoHeatMemory.clear();
}

/**
 * rrLIDpQf · límite por IP para POST /api/demo/heat.
 * Umbral propio (default 400 / 10 min) para no cortar una sesión normal.
 * Contador en memoria por instancia, acotado: no escribe en KV.
 */
export async function checkDemoHeatRateLimit(env, request, now = Date.now()) {
  const limit = intFromEnv(env.DEMO_HEAT_RATE_LIMIT, DEFAULT_DEMO_HEAT_RATE_LIMIT);
  const windowSec = intFromEnv(env.DEMO_HEAT_RATE_WINDOW_SEC, DEFAULT_DEMO_HEAT_RATE_WINDOW_SEC, 60);
  const nowSec = Math.floor(now / 1000);
  const windowIdx = Math.floor(nowSec / windowSec);
  const retryAfter = Math.max(1, windowSec - (nowSec % windowSec));
  const key = `${await hashIp(clientIp(request))}:${windowIdx}`;

  pruneDemoHeatMemory(nowSec);
  const current = demoHeatMemory.get(key);
  const count = current && current.expiresAt > nowSec ? current.count : 0;
  if (count >= limit) return { limited: true, retryAfter };

  if (!current) pruneDemoHeatMemory(nowSec, { reserveSlot: true });
  demoHeatMemory.set(key, {
    count: count + 1,
    expiresAt: nowSec + windowSec + 60,
  });
  return { limited: false };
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
