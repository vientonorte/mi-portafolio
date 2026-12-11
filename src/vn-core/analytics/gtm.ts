/**
 * @module gtm
 * Helpers para inicializar Google Tag Manager y manipular el dataLayer.
 */

import { isAnalyticsHost } from './host-guard';
import { safePageLocation, sanitizeAnalyticsUrlFields, sanitizeReferrer } from './url-sanitize';

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Inyecta el script de GTM en el `<head>` del documento.
 * Llama una sola vez en el entry point de la app.
 *
 * @param gtmId - ID del contenedor GTM (GTM-XXXXXXX)
 *
 * @example
 * import { initGTM } from '@vientonorte/analytics';
 * initGTM('GTM-ABC1234');
 */
/**
 * A5 (Hackdr) · gate interno de consentimiento, defensa en profundidad: aunque alguien llame a
 * initGTM / initGA4 / initGoogleAdsTag / fireAdsConversion directo, sin aceptación guardada no hacen nada.
 * Lee `vn-consent-v1` (mismo criterio que isConsentGranted en lib/consent.ts; no se importa para no
 * crear un ciclo, porque consent.ts importa initGTM).
 */
function analyticsConsentGranted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // `localStorage` global (igual que readConsent en lib/consent.ts): si un test reemplaza
    // `window` por un stub sin localStorage, ambos criterios siguen leyendo el mismo guardado.
    const c = JSON.parse(localStorage.getItem('vn-consent-v1') || 'null');
    return Boolean(c && c.version === 1 && c.analytics === true && c.ads === true);
  } catch {
    return false;
  }
}

/**
 * Sprint 3 (MM-73, B1 de TL) · `gtag('set', { page_location })` en el dataLayer.
 *
 * En producción GA4 entra solo por el contenedor GTM: el Google tag no tiene `page_location`
 * configurada y lee `document.location` crudo (query y hash incluidos). Un `set` encolado ANTES de
 * `gtm.js` (y refrescado en cada page_view) lo reemplaza por la URL saneada. Nunca se omite el
 * campo: si la URL no se puede sanear cae a `origin + pathname` (ver `safePageLocation`).
 * `page_referrer` se sanea igual (un referrer interno trae la query completa) y solo se envía si hay.
 *
 * Sin aceptación o fuera de los hosts públicos es no-op (mismo gate que el resto).
 * Debe empujarse el objeto `arguments` (formato gtag): un array plano no lo procesa GTM.
 */
function gtagCommand(_command: string, _params: Record<string, unknown>): void {
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

export function syncGtagPageLocation(): void {
  if (typeof window === 'undefined' || !isAnalyticsHost() || !analyticsConsentGranted()) return;
  window.dataLayer = window.dataLayer ?? [];
  const params: Record<string, unknown> = { page_location: safePageLocation() };
  const referrer = typeof document !== 'undefined' ? sanitizeReferrer(document.referrer) : '';
  if (referrer) params.page_referrer = referrer;
  gtagCommand('set', params);
}

/**
 * Inyecta gtag.js para GA4. Los page_view se envían manualmente (HashRouter).
 */
export function initGA4(ga4Id: string): void {
  if (typeof window === 'undefined' || !isAnalyticsHost()) return;
  if (!analyticsConsentGranted()) return; // A5 (#421): consentimiento, fail-closed
  if (document.querySelector(`script[data-ga4-id="${ga4Id}"]`)) return;

  window.dataLayer = window.dataLayer ?? [];
  // Conserva el gtag del Consent Mode (index.html). No lo pises.
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer.push(args);
    };
  }
  window.gtag('js', new Date());
  window.gtag('config', ga4Id, {
    send_page_view: false,
    // Preserva utm_* / gclid / gbraid / wbraid en la sesión inicial; sin el resto de la query (PII).
    page_location: safePageLocation(), // N4: nunca undefined
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ga4Id}`;
  script.setAttribute('data-ga4-id', ga4Id);
  document.head.appendChild(script);
}

/**
 * Configura la cuenta de Google Ads (AW-XXXXXXXXXX) en el gtag existente.
 * Debe llamarse después de `initGA4` cuando `ga4Id` está disponible,
 * o por sí solo cuando solo se usan conversiones de Ads sin GA4.
 *
 * @param conversionId - ID completo de conversión: `AW-XXXXXXXXXX/YYYYYY`
 *                       o solo el account ID `AW-XXXXXXXXXX`.
 */
export function initGoogleAdsTag(conversionId: string): void {
  if (typeof window === 'undefined' || !isAnalyticsHost()) return;
  if (!analyticsConsentGranted()) return; // A5 (#421): consentimiento, fail-closed
  // Extraer solo la parte AW-XXXXXXXXXX (sin el sufijo /label)
  const accountId = conversionId.split('/')[0];
  if (!accountId.startsWith('AW-')) return;
  // Guard de doble init — debe comprobarse antes de cualquier efecto secundario
  if (document.querySelector(`meta[data-aw-id="${accountId}"]`)) return;

  // Marcar como inicializado antes de cualquier llamada a gtag (evita re-entradas)
  const marker = document.createElement('meta');
  marker.setAttribute('data-aw-id', accountId);
  marker.setAttribute('hidden', '');
  document.head.appendChild(marker);

  window.dataLayer = window.dataLayer ?? [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer.push(args);
    };
    window.gtag('js', new Date());
  }
  window.gtag('config', accountId);

  // Habilitar señales de Google Ads para que GA4 pueda atribuir sesiones
  // al canal correcto y cruzar datos con la cuenta de Ads vinculada.
  window.gtag('set', 'allow_ad_personalization_signals', true);

  // Solo carga el script si no hay ya un gtag.js en el documento
  const hasGtagScript = Boolean(
    document.querySelector('script[data-ga4-id]') ||
      document.querySelector('script[src*="googletagmanager.com/gtag/js"]')
  );
  if (!hasGtagScript) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${accountId}`;
    document.head.appendChild(script);
  }
}

/**
 * Dispara un evento de conversión de Google Ads.
 * Requiere que `initGoogleAdsTag` haya sido llamado previamente.
 *
 * @param sendTo - Valor `send_to`: `AW-XXXXXXXXXX/YYYYYY`
 * @param params - Parámetros adicionales (value, currency, transaction_id, etc.)
 *
 * @example
 * fireAdsConversion('AW-123456789/AbCdEfGhIjK');
 */
export function fireAdsConversion(
  sendTo: string,
  params?: Record<string, unknown>
): void {
  if (typeof window === 'undefined' || !isAnalyticsHost()) return; // N6 (#445): mismo host-guard que las init*
  if (!analyticsConsentGranted()) return; // A5
  if (typeof window.gtag !== 'function') return;
  window.gtag('event', 'conversion', { send_to: sendTo, ...params });
}

export function initGTM(gtmId: string): void {
  if (typeof window === 'undefined' || !isAnalyticsHost()) return;
  if (!analyticsConsentGranted()) return; // A5 (#421): consentimiento, fail-closed
  if (document.querySelector(`script[data-gtm-id="${gtmId}"]`)) return; // ya inicializado

  // Inicializar dataLayer
  window.dataLayer = window.dataLayer ?? [];

  // B1 (#445) · antes que gtm.js: el Google tag del contenedor tomaría document.location crudo.
  syncGtagPageLocation();

  // Script principal de GTM
  const script = document.createElement('script');
  script.setAttribute('data-gtm-id', gtmId);
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;

  // Inline script de inicialización (recomendado por GTM)
  const inlineScript = document.createElement('script');
  inlineScript.textContent = `
    (function(w,d,s,l,i){
      w[l]=w[l]||[];
      w[l].push({'gtm.start': new Date().getTime(), event:'gtm.js'});
    })(window,document,'script','dataLayer','${gtmId}');
  `;

  document.head.insertBefore(inlineScript, document.head.firstChild);
  document.head.appendChild(script);

  // noscript fallback en body (accesibilidad para crawlers)
  if (document.body) {
    const noscript = document.createElement('noscript');
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.googletagmanager.com/ns.html?id=${gtmId}`;
    iframe.title = 'Google Tag Manager';
    iframe.height = '0';
    iframe.width = '0';
    iframe.style.display = 'none';
    iframe.style.visibility = 'hidden';
    noscript.appendChild(iframe);
    document.body.insertBefore(noscript, document.body.firstChild);
  }
}

/**
 * Empuja un objeto al dataLayer de GTM.
 * Seguro de llamar antes de que GTM esté inicializado — los eventos se encolan.
 *
 * @param data - Objeto a enviar al dataLayer
 *
 * @example
 * pushDataLayer({ event: 'dashfin_import_csv_success', value: 42 });
 */
/** N1 · último `page_view` pedido antes de aceptar; se emite una sola vez al aceptar. */
let pendingPageView: Record<string, unknown> | null = null;

/**
 * N1 (Hackdr) · mismo criterio de consentimiento que las funciones de carga (A5): sin aceptación
 * guardada no se encola nada en el dataLayer. Un `page_view` previo a la aceptación se guarda y
 * se emite al aceptar (ver flushPendingPageView).
 */
export function pushDataLayer(data: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  // Sprint 3 (MM-73) · último control: aunque un llamador pase una URL cruda, sale saneada
  // (idempotente). También cubre el page_view pendiente que se emite al aceptar.
  const safe = sanitizeAnalyticsUrlFields(data);
  if (!analyticsConsentGranted()) {
    if (safe.event === 'page_view') pendingPageView = safe;
    return;
  }
  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push(safe);
}

/**
 * N1 · criterio de consentimiento para los `gtag('event', …)` directos (el stub inline de gtag
 * también empuja al dataLayer, así que deben pasar por el mismo gate).
 */
export function canPushAnalytics(): boolean {
  return analyticsConsentGranted();
}

/**
 * D1 (Hackdr) · al rechazar se descarta el `page_view` guardado: un rechazo seguido de una
 * aceptación (p. ej. desde «Preferencias de cookies») no debe emitir un page_view anterior.
 */
export function clearPendingPageView(): void {
  pendingPageView = null;
}

/** N1 · emite el `page_view` pendiente si ya hay aceptación. Idempotente (lo vacía). */
export function flushPendingPageView(): void {
  if (typeof window === 'undefined' || !pendingPageView || !analyticsConsentGranted()) return;
  const pv = sanitizeAnalyticsUrlFields(pendingPageView); // Sprint 3: idempotente, defensa en profundidad
  pendingPageView = null;
  window.dataLayer = window.dataLayer ?? [];
  syncGtagPageLocation(); // B1: el `set` va antes del page_view que se emite al aceptar
  window.dataLayer.push(pv);
}
