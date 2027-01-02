/**
 * Guard único de pagos Mercado Pago.
 * PR B importa este módulo: PAYMENTS_MODE y MP_EXPECTED_COLLECTOR_ID
 * se leen solo aquí. El prefijo APP_USR del token no decide el modo.
 *
 * TODO (sandbox): comprobar con evidencia si /users/me trae tags.test_user.
 * Ese campo no está documentado por Mercado Pago; no se usa como control.
 */

import { readJsonLimited } from './outbound.js';

const ALLOWED_MODES = new Set(['off', 'test', 'live']);

export function isQaPaymentsHost(request) {
  try {
    const host = new URL(request.url).hostname;
    return host === 'mi-portafolio-contact-qa.vientonorte.workers.dev';
  } catch {
    return false;
  }
}

export function readPaymentsMode(env, request) {
  const raw = env && typeof env.PAYMENTS_MODE === 'string' ? env.PAYMENTS_MODE : '';
  const mode = ALLOWED_MODES.has(raw) ? raw : 'off';
  // ADR-001: env.qa rechaza live por código.
  if (mode === 'live' && request && isQaPaymentsHost(request)) return 'off';
  return mode;
}

export function paymentsEnabled(env, request) {
  const mode = readPaymentsMode(env, request);
  return mode === 'test' || mode === 'live';
}

export function readExpectedCollectorId(env) {
  return String(env?.MP_EXPECTED_COLLECTOR_ID ?? '').trim();
}

export function liveModeAllowed(mode, liveMode) {
  if (mode === 'test') return liveMode === false;
  if (mode === 'live') return liveMode === true;
  return false;
}

export function missingCheckoutConfig(env, request) {
  if (!paymentsEnabled(env, request)) return false;
  if (!env?.MP_ACCESS_TOKEN) return true;
  if (!env?.MP_WEBHOOK_SECRET) return true;
  if (!readExpectedCollectorId(env)) return true;
  if (!env?.PAY_LEDGER || typeof env.PAY_LEDGER.get !== 'function') return true;
  if (!env?.RATE_LIMIT_DO || typeof env.RATE_LIMIT_DO.get !== 'function') return true;
  return false;
}

const accountCache = { key: '', id: '', at: 0 };
const ACCOUNT_CACHE_MS = 60_000;

export function resetAccountCacheForTests() {
  accountCache.key = '';
  accountCache.id = '';
  accountCache.at = 0;
}

/**
 * Compara GET /users/me con MP_EXPECTED_COLLECTOR_ID.
 * Fail-closed si la consulta falla o el id no coincide.
 */
export async function verifyMerchantAccount(env, fetchImpl, { timeoutMs = 8000 } = {}) {
  const expected = readExpectedCollectorId(env);
  const token = env?.MP_ACCESS_TOKEN;
  if (!expected || !token) return { ok: false };

  const cacheKey = expected;
  if (accountCache.key === cacheKey && Date.now() - accountCache.at < ACCOUNT_CACHE_MS) {
    return { ok: accountCache.id === expected };
  }

  let res;
  try {
    res = await fetchImpl('https://api.mercadopago.com/users/me', {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false };
  }
  if (!res || res.status < 200 || res.status >= 300) return { ok: false };

  let body;
  try {
    body = await readJsonLimited(res);
  } catch {
    return { ok: false };
  }

  const id = body && body.id != null ? String(body.id) : '';
  // TODO (sandbox): verificar en QA si tags incluye test_user. No se usa como control.
  accountCache.key = cacheKey;
  accountCache.id = id;
  accountCache.at = Date.now();
  return { ok: id === expected };
}
