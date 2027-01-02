/**
 * Llamadas salientes con credenciales (Fintoc, GitHub API, OAuth de GitHub, GA4 MP).
 *
 * - redirect: 'manual' — no se sigue un 3xx; la credencial no viaja a otro destino.
 * - Timeouts documentados (AbortSignal.timeout):
 *   - Fintoc: 8 s (`FINTOC_TIMEOUT_MS`)
 *   - GitHub API: 8 s (`GITHUB_API_TIMEOUT_MS`)
 *   - OAuth de GitHub (token y usuario): 8 s (`GITHUB_OAUTH_TIMEOUT_MS`)
 *   - GA4 MP: 2 s (`MP_TIMEOUT_MS` en ga4-mp.js; se conserva)
 *   - Mercado Pago: 8 s (`MP_TIMEOUT_MS` en pay-reconcile.js y mercadopago.js)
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

function tooLargeError() {
  const err = new Error('response_too_large');
  err.code = 'response_too_large';
  return err;
}

/**
 * Lee JSON con tope de bytes. Recorre el body por stream y corta al superar el tope,
 * sin acumular una respuesta más grande que `maxBytes`.
 */
export async function readJsonLimited(res, maxBytes = MP_MAX_RESPONSE_BYTES) {
  const declared = Number(res?.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    try {
      await res.body?.cancel?.();
    } catch {
      /* el tope ya rechazó la respuesta */
    }
    throw tooLargeError();
  }

  const reader = res?.body?.getReader?.();
  if (!reader) throw new Error('response_body_missing');

  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const size = value?.byteLength ?? 0;
      total += size;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* se corta la lectura al superar el tope */
        }
        throw tooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* el lock ya se soltó al cancelar */
    }
  }

  const buf = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buf.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(buf));
}
