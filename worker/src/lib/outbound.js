/**
 * Llamadas salientes con credenciales (Fintoc, GitHub API, OAuth de GitHub, GA4 MP).
 *
 * - redirect: 'manual' — no se sigue un 3xx; la credencial no viaja a otro destino.
 * - Timeouts documentados (AbortSignal.timeout):
 *   - Fintoc: 8 s (`FINTOC_TIMEOUT_MS`)
 *   - GitHub API: 8 s (`GITHUB_API_TIMEOUT_MS`)
 *   - OAuth de GitHub (token y usuario): 8 s (`GITHUB_OAUTH_TIMEOUT_MS`)
 *   - GA4 MP: 2 s (`MP_TIMEOUT_MS` en ga4-mp.js; se conserva)
 *
 * Un 3xx se trata como error en el llamador. Esta tarjeta no cambia compatibility_date.
 */

/** Timeout de POST a Fintoc (crear payment link), en milisegundos. */
export const FINTOC_TIMEOUT_MS = 8000;

/** Timeout de cada llamada a la API de GitHub (contents / PRs), en milisegundos. */
export const GITHUB_API_TIMEOUT_MS = 8000;

/** Timeout de cada llamada OAuth de GitHub (token y /user), en milisegundos. */
export const GITHUB_OAUTH_TIMEOUT_MS = 8000;

export function isRedirectStatus(status) {
  return Number.isInteger(status) && status >= 300 && status < 400;
}

export function isTimeoutError(err) {
  const name = err?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}

/**
 * fetch con credenciales: nunca sigue redirecciones y aborta al vencer `timeoutMs`.
 * `redirect` y `signal` se fijan al final para que el llamador no los pise.
 */
export function credentialedFetch(fetchImpl, url, init, timeoutMs) {
  return fetchImpl(url, {
    ...init,
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Tope de cuerpo JSON de Mercado Pago. Evita leer una respuesta enorme. */
export const MP_MAX_RESPONSE_BYTES = 64 * 1024;

export async function readJsonLimited(res, maxBytes = MP_MAX_RESPONSE_BYTES) {
  const declared = Number(res?.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    const err = new Error('response_too_large');
    err.code = 'response_too_large';
    throw err;
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    const err = new Error('response_too_large');
    err.code = 'response_too_large';
    throw err;
  }
  return JSON.parse(new TextDecoder().decode(buf));
}
