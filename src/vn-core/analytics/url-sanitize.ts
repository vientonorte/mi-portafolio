/**
 * @module url-sanitize
 * Sprint 3 (MM-73) · query-strip de `page_location` y `page_path` antes de que lleguen a
 * GA4 / dataLayer (hallazgo Hackdr D2: `?email=a@b.c` no debe salir hacia Google).
 *
 * Un solo helper compartido por `VNTracker.page`, `trackPageView`, `initGA4` y el
 * `page_view` pendiente (flushed al aceptar cookies, vía `pushDataLayer`).
 *
 * Reglas:
 * - Query: solo la allowlist exacta {@link ALLOWED_QUERY_PARAMS}; todo lo demás se elimina.
 *   La clave se compara **sin distinguir mayúsculas** (`UTM_Source` → `utm_source`) y se emite en
 *   minúsculas; el valor se conserva tal cual (gclid/gbraid/wbraid distinguen mayúsculas).
 *   Un parámetro permitido sin valor (`?utm_source=`) se descarta.
 * - Fragmento: se elimina, salvo una ruta de HashRouter (`#/ruta`). En ese caso se conserva la
 *   ruta y su query también se filtra con la misma allowlist; cualquier `#…` anidado se elimina.
 * - Fail-closed: entrada ilegible, no-string, o `page_location` que no sea http(s) absoluta →
 *   cadena vacía (el llamador omite el campo). Nunca lanza.
 * - La salida se reconstruye desde `origin` + `pathname`: se pierden credenciales (`user:pass@`).
 */

/** Única lista de parámetros de query que pueden salir hacia GA4 (atribución de campaña). */
export const ALLOWED_QUERY_PARAMS: readonly string[] = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'gbraid',
  'wbraid',
];

const ALLOWED = new Set(ALLOWED_QUERY_PARAMS);

/** Base ficticia para resolver paths relativos; nunca se emite. */
const PLACEHOLDER_ORIGIN = 'https://vn-placeholder.invalid';

/**
 * Filtra un query string (con o sin `?` inicial). Devuelve `''` o `?k=v&…` solo con la allowlist.
 * Conserva el valor crudo (sin re-codificar) y el orden original.
 */
export function sanitizeQuery(rawQuery: string): string {
  if (typeof rawQuery !== 'string') return '';
  const q = rawQuery.charAt(0) === '?' ? rawQuery.slice(1) : rawQuery;
  if (!q) return '';
  const kept: string[] = [];
  for (const pair of q.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue; // sin clave o sin valor
    const value = pair.slice(eq + 1);
    if (!value) continue;
    let key: string;
    try {
      key = decodeURIComponent(pair.slice(0, eq)).toLowerCase();
    } catch {
      continue; // clave ilegible → fuera
    }
    if (ALLOWED.has(key)) kept.push(`${key}=${value}`);
  }
  return kept.length ? `?${kept.join('&')}` : '';
}

/** `#/ruta?x#y` → `#/ruta` + query filtrada; cualquier otro fragmento → `''`. */
function sanitizeHash(hash: string): string {
  if (!hash.startsWith('#/')) return '';
  const route = hash.slice(1).split('#')[0]; // sin fragmento anidado
  const q = route.indexOf('?');
  const routePath = q === -1 ? route : route.slice(0, q);
  const routeQuery = q === -1 ? '' : route.slice(q + 1);
  return `#${routePath}${sanitizeQuery(routeQuery)}`;
}

/**
 * URL absoluta http(s) → misma URL sin PII en query/fragmento.
 * Relativa, malformada o de otro esquema → `''` (fail-closed).
 */
export function sanitizePageLocation(href: unknown): string {
  if (typeof href !== 'string' || !href) return '';
  try {
    const u = new URL(href);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return `${u.origin}${u.pathname}${sanitizeQuery(u.search)}${sanitizeHash(u.hash)}`;
  } catch {
    return '';
  }
}

/**
 * Path (`/servicios?email=x#contacto`, `/#/servicios?…`, `#/servicios?…`) → path sin PII.
 * Si no se puede interpretar → `''`.
 */
export function sanitizePagePath(path: unknown): string {
  if (typeof path !== 'string' || !path) return '';
  try {
    const u = new URL(path, PLACEHOLDER_ORIGIN);
    // Se ignora el host: un `//evil.com/x` no puede colar un origen en `page_path`.
    return `${u.pathname}${sanitizeQuery(u.search)}${sanitizeHash(u.hash)}`;
  } catch {
    return '';
  }
}

/** `page_location` saneada de la pestaña actual, o `undefined` (SSR / URL no válida). */
export function currentPageLocation(): string | undefined {
  if (typeof window === 'undefined' || !window.location) return undefined;
  return sanitizePageLocation(window.location.href) || undefined;
}

/**
 * Copia de un payload de analytics con `page_location` / `page_path` saneados (idempotente).
 * Si el valor no es un string o no se puede sanear, el campo se elimina (fail-closed).
 * Punto único de control para `pushDataLayer`, incluido el `page_view` pendiente.
 */
export function sanitizeAnalyticsUrlFields(data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...data };
  if ('page_location' in out) {
    const v = sanitizePageLocation(out.page_location);
    if (v) out.page_location = v;
    else delete out.page_location;
  }
  if ('page_path' in out) {
    const v = sanitizePagePath(out.page_path);
    if (v) out.page_path = v;
    else delete out.page_path;
  }
  return out;
}
