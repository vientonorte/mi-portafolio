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

export function isAllowedOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (!origin) return '*';
  const allowed = (env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
    return origin;
  }
  if (allowed.includes(origin)) return origin;
  return null;
}

/**
 * H3 · Origin estricto para escrituras públicas sensibles (POST /api/leads).
 * A diferencia de `isAllowedOrigin`: exige cabecera Origin (sin ella → null),
 * no acepta cualquier localhost/127.0.0.1 y solo vale la lista exacta de
 * `env.ALLOWED_ORIGIN`. Sin lista configurada → null (falla cerrado).
 * Devuelve el origin permitido o null.
 */
export function strictAllowedOrigin(request, env) {
  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

export function json(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}