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
 * - Valores (N1 · TL review): por clave se queda el **primer** valor válido (duplicados descartados);
 *   un valor con `@` (o `%40`), con caracteres de control o de más de {@link MAX_VALUE_LENGTH} caracteres se descarta: un campo
 *   de atribución nunca debe llevar un correo.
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

/** `@`/`%40` (correo) o caracteres de control (crudos o codificados: `%00-%1f`, `%7f`) · F4 de Hackdr. */
// eslint-disable-next-line no-control-regex
const UNSAFE_VALUE = /@|%40|%[01][0-9a-f]|%7f|[\u0000-\u001f\u007f]/i;

/** Largo máximo de un valor de atribución (gclid/gbraid/wbraid reales rondan 100). */
export const MAX_VALUE_LENGTH = 256;

/**
 * Filtra un query string (con o sin `?` inicial). Devuelve `''` o `?k=v&…` solo con la allowlist.
 * Conserva el valor crudo (sin re-codificar) y el orden original. Una clave repetida conserva solo
 * su primer valor válido (N1); valores con `@`/`%40` o demasiado largos se descartan.
 */
export function sanitizeQuery(rawQuery: string): string {
  if (typeof rawQuery !== 'string') return '';
  const q = rawQuery.charAt(0) === '?' ? rawQuery.slice(1) : rawQuery;
  if (!q) return '';
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const pair of q.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue; // sin clave o sin valor
    const value = pair.slice(eq + 1);
    if (!value || value.length > MAX_VALUE_LENGTH || UNSAFE_VALUE.test(value)) continue;
    let key: string;
    try {
      key = decodeURIComponent(pair.slice(0, eq)).toLowerCase();
    } catch {
      continue; // clave ilegible → fuera
    }
    if (!ALLOWED.has(key) || seen.has(key)) continue;
    seen.add(key);
    kept.push(`${key}=${value}`);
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
  // N3 · con esquema (`javascript:`, `data:`…) solo se aceptan http(s); lo demás no es un path.
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) && !/^https?:/i.test(path)) return '';
  try {
    const u = new URL(path, PLACEHOLDER_ORIGIN);
    // Se ignora el host: un `//evil.com/x` no puede colar un origen en `page_path`.
    return `${u.pathname}${sanitizeQuery(u.search)}${sanitizeHash(u.hash)}`;
  } catch {
    return '';
  }
}

/**
 * F1 (Hackdr) · `page_path` a partir de la ruta que entrega el router.
 * En HashRouter, `react-router` convierte un fragmento que NO es ruta (`/#frag=pii`, `/#access_token=abc`,
 * `/#reset/tok`) en `pathname` (`/frag=pii`…): ya no se puede distinguir de una ruta real. Por eso, si el
 * hash real de la URL existe y no empieza con `#/`, la ruta del router es falsa y se usa el
 * `pathname` + `search` reales (la query pasa por la allowlist). Con hash vacío o `#/…` se usa la ruta del router.
 */
export function resolvePagePath(routerPath: unknown): string {
  if (typeof window !== 'undefined' && window.location) {
    const { hash, pathname, search } = window.location;
    if (typeof hash === 'string' && hash && !hash.startsWith('#/')) {
      return sanitizePagePath(`${pathname || '/'}${search || ''}`) || '/';
    }
  }
  return sanitizePagePath(routerPath);
}

/** `page_location` saneada de la pestaña actual, o `undefined` (SSR / URL no válida). */
export function currentPageLocation(): string | undefined {
  if (typeof window === 'undefined' || !window.location) return undefined;
  return sanitizePageLocation(window.location.href) || undefined;
}

/** Último recurso si nada se puede sanear: constante sin datos de la visita. */
const FALLBACK_PAGE_LOCATION = 'https://vientonorte.io/';

/**
 * `page_location` para `gtag('set', …)`: **nunca vacía**. Si la URL actual no se puede sanear cae a
 * `origin + pathname` (sin query ni hash) y, en el peor caso, a una constante. Omitir el campo haría que
 * Google vuelva a leer `document.location` crudo (query incluida).
 */
export function safePageLocation(): string {
  if (typeof window === 'undefined' || !window.location) return FALLBACK_PAGE_LOCATION;
  const loc = window.location;
  return (
    sanitizePageLocation(loc.href) ||
    sanitizePageLocation(`${loc.origin}${loc.pathname}`) ||
    FALLBACK_PAGE_LOCATION
  );
}

/**
 * `document.referrer` saneado para `page_referrer`. Un referrer interno (mismo origen) llega con la query
 * completa, así que pasa por la misma allowlist; uno ilegible o no-http(s) se reduce a su origen.
 * Vacío → `''` (no hay nada que enviar).
 */
export function sanitizeReferrer(referrer: unknown): string {
  if (typeof referrer !== 'string' || !referrer) return '';
  const clean = sanitizePageLocation(referrer);
  if (clean) return clean;
  try {
    const u = new URL(referrer);
    return u.host ? `${u.protocol}//${u.host}` : '';
  } catch {
    return '';
  }
}

/**
 * Copia de un payload de analytics con `page_location` / `page_path` / `page_referrer` saneados
 * (idempotente; el nombre de la clave no distingue mayúsculas). Si el valor no es un string o no se puede
 * sanear, el campo se elimina (fail-closed). Punto único de control para `pushDataLayer`, incluido el
 * `page_view` pendiente.
 */
export function sanitizeAnalyticsUrlFields(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const k = key.toLowerCase();
    if (k === 'page_location' || k === 'page_path' || k === 'page_referrer') {
      const clean =
        k === 'page_location'
          ? sanitizePageLocation(value)
          : k === 'page_path'
            ? sanitizePagePath(value)
            : sanitizeReferrer(value);
      if (clean) out[k] = clean;
    } else {
      out[key] = value;
    }
  }
  return out;
}
