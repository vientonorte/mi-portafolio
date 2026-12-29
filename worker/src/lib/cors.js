export function corsHeaders(origin, { credentials = true } = {}) {
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-VN-API-KEY',
    'Access-Control-Max-Age': '86400',
  };
  if (credentials && origin !== '*') {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

function requestHostname(request) {
  try {
    return new URL(request.url).hostname;
  } catch {
    return '';
  }
}

/** Worker servido en loopback: único entorno donde localhost es un origen válido. */
export function isLocalWorkerRequest(request) {
  const host = requestHostname(request);
  return host === 'localhost' || host === '127.0.0.1';
}

function isLocalBrowserOrigin(origin) {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function allowedOriginList(env) {
  return (env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function originAllowedForRequest(request, env, origin) {
  if (!origin || origin === 'null') return false;
  if (isLocalWorkerRequest(request) && isLocalBrowserOrigin(origin)) return true;
  try {
    if (origin === new URL(request.url).origin) return true;
  } catch {
    /* URL inválida → no es same-origin */
  }
  return allowedOriginList(env).includes(origin);
}

export function isAllowedOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (!origin) return '*';
  if (originAllowedForRequest(request, env, origin)) return origin;
  return null;
}

/**
 * Origin estricto para escrituras del navegador.
 * Exige cabecera Origin (sin ella o con `null` → null), no acepta el comodín
 * de localhost y solo vale la lista exacta de `env.ALLOWED_ORIGIN`.
 * En el worker local (loopback) sí acepta orígenes localhost/127.0.0.1.
 * El origen del propio worker (p. ej. el formulario de /admin-gate) también vale.
 * Sin lista configurada → null (falla cerrado), salvo local o same-origin.
 * Devuelve el origin permitido o null.
 */
export function strictAllowedOrigin(request, env) {
  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin || origin === 'null') return null;
  return originAllowedForRequest(request, env, origin) ? origin : null;
}

export function json(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}
