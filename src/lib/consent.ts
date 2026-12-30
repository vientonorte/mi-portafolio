/**
 * Consent Mode v2 básico (localStorage `vn-consent-v1`).
 * Sin PII. Al worker solo viaja un booleano, `consent_analytics` (= isConsentGranted()), para que
 * no mande Measurement Protocol sin aceptación (PO 9-dic). GTM solo carga si hay aceptación.
 */
import { clearPendingPageView, flushPendingPageView, initGTM } from "../vn-core/analytics/gtm";

export const CONSENT_STORAGE_KEY = "vn-consent-v1";
/** Atributo en <html>, puesto por el script inline si no hay elección completa. */
export const CONSENT_PENDING_ATTR = "data-consent-pending";
export const CONSENT_VERSION = 1;
export const CONSENT_OPEN_EVENT = "vn-consent-open";

export const CONSENT_DENIED = {
  ad_storage: "denied",
  analytics_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
} as const;

export const CONSENT_GRANTED = {
  ad_storage: "granted",
  analytics_storage: "granted",
  ad_user_data: "granted",
  ad_personalization: "granted",
} as const;

export interface ConsentChoice {
  analytics: boolean;
  ads: boolean;
  ts: number;
  version: number;
}

const CHANGE_EVENT = "vn-consent-change";

export function readConsent(): ConsentChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsentChoice;
    if (!parsed || parsed.version !== CONSENT_VERSION) return null;
    if (typeof parsed.analytics !== "boolean" || typeof parsed.ads !== "boolean") return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Hay una elección completa (aceptar todo o rechazar todo). Un guardado parcial
 * (analytics=true + ads=false, o al revés) no cuenta como elección: el aviso vuelve a mostrarse
 * para que la persona pueda aceptar o rechazar (Hackdr #430, punto 5).
 */
export function hasConsentChoice(): boolean {
  const c = readConsent();
  return c !== null && c.analytics === c.ads;
}

/** Id del contenedor donde el aviso se monta (HTML de cada entrada). Sin él no hay aviso. */
export const CONSENT_MOUNT_ID = "vn-consent-mount";

/**
 * ¿Esta superficie tiene el aviso montado? Los controles que reabren el aviso («Preferencias
 * de cookies») solo se muestran si es true; así nunca hay un botón que no hace nada.
 */
export function hasConsentSurface(): boolean {
  return typeof document !== "undefined" && document.getElementById(CONSENT_MOUNT_ID) !== null;
}

/** En el modo básico, aceptar otorga analytics y ads juntos. */
export function isConsentGranted(): boolean {
  const c = readConsent();
  return Boolean(c && c.analytics === true && c.ads === true);
}

export function writeConsent(granted: boolean): ConsentChoice {
  const choice: ConsentChoice = {
    analytics: granted,
    ads: granted,
    ts: Date.now(),
    version: CONSENT_VERSION,
  };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(choice));
  } catch {
    /* private mode / quota: the in-memory choice still drives this page */
  }
  // #421 B · ya hay elección: el hero vuelve al orden de siempre (el script inline lo marcó antes del pintado).
  if (typeof document !== "undefined") document.documentElement.removeAttribute(CONSENT_PENDING_ATTR);
  return choice;
}

function gtag(...args: unknown[]): void {
  if (typeof window === "undefined") return;
  const w = window as Window & { gtag?: (...a: unknown[]) => void; dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  if (typeof w.gtag === "function") {
    w.gtag(...args);
    return;
  }
  w.dataLayer.push(args);
}

export function applyConsentUpdate(granted: boolean): void {
  gtag("consent", "update", granted ? { ...CONSENT_GRANTED } : { ...CONSENT_DENIED });
}

/** Cookies de Google Analytics / Ads que se borran al revocar (_ga, _ga_*, _gid, _gat*, _gcl_*, _gac_*). */
export const GOOGLE_COOKIE_RE = /^(_ga|_gid|_gat|_gcl|_gac)/;

/** Borra cookies de GA/Ads en este host y en el dominio padre (p. ej. `.vientonorte.io`). */
export function clearGoogleCookies(): void {
  if (typeof document === "undefined" || typeof location === "undefined") return;
  const host = location.hostname;
  const domains: Array<string | undefined> = [undefined];
  // IP o localhost: solo host-only (no hay dominio padre).
  const isIpOrLocal = host === "localhost" || /^[\d.]+$/.test(host) || host.includes(":");
  if (!isIpOrLocal) {
    domains.push(host);
    if (host.startsWith("www.")) domains.push(host.slice(4), `.${host.slice(4)}`);
    else domains.push(`.${host}`);
    const parts = host.split(".");
    if (parts.length >= 2) domains.push(`.${parts.slice(-2).join(".")}`);
  }
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0].trim();
    if (!GOOGLE_COOKIE_RE.test(name)) continue;
    for (const d of domains) {
      const domainAttr = d ? `; domain=${d}` : "";
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainAttr}`;
    }
  }
}

export function acceptConsent(): ConsentChoice {
  const choice = writeConsent(true);
  applyConsentUpdate(true);
  flushPendingPageView(); // N1 · page_view de la página actual, ahora que hay aceptación
  emitConsentChange(choice);
  return choice;
}

// WebKit no aplica la CSP agregada a los envíos que gtag hace al salir de la página: se cortan también en JS.
// Se consulta el consentimiento en cada envío, así cubre una pestaña restaurada que no recibió el aviso.
let measurementLatched = false;
const MEASUREMENT_URL = /google-analytics\.com|analytics\.google\.com|doubleclick\.net|googleadservices\.com|googlesyndication\.com|google\.[a-z.]+\/(pagead|ccm|g\/collect|measurement|ads)/;

export function latchMeasurement(): void {
    measurementLatched = true;
}

export function installMeasurementSendGuard(): void {
    if (typeof window === "undefined") return;
    const w = window as Window & { __vnSendGuard?: boolean };
    if (w.__vnSendGuard) return;
    w.__vnSendGuard = true;

    const blocked = (url: unknown) => MEASUREMENT_URL.test(String(url)) && (measurementLatched || !isConsentGranted());

    if (window.navigator?.sendBeacon) {
        const originalSendBeacon = window.navigator.sendBeacon.bind(window.navigator);
        window.navigator.sendBeacon = (url: string | URL, data?: BodyInit | null): boolean => {
            if (blocked(url)) return true;
            return originalSendBeacon(url, data);
        };
    }

    if (window.fetch) {
        const originalFetch = window.fetch.bind(window);
        window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
            if (blocked(typeof input === "object" && "url" in input ? input.url : input)) {
                return Promise.resolve(new Response(null, { status: 204 }));
            }
            return originalFetch(input, init);
        };
    }
}

// Se instala ANTES de avisar el rechazo a GTM: el propio 'consent update' puede disparar envíos.
// Dura hasta la próxima carga de la página; si vuelve a aceptar, se mide desde esa carga.
const REVOKED_CSP = [
  "script-src 'self' 'unsafe-inline'",
  "connect-src 'self' https://contact.vientonorte.io https://docs.google.com",
  "img-src 'self' data: blob: https://vientonorte.io https://contact.vientonorte.io https://*.figma.site https://dglb26w8rx2ld.cloudfront.net https://i.vimeocdn.com https://images.unsplash.com https://img.shields.io https://github.com https://*.githubusercontent.com",
  "frame-src 'self' https://embed.figma.com https://www.figma.com https://*.figma.site https://player.vimeo.com"
].join("; ");

export function blockMeasurementUntilReload(): void {
  if (typeof document === "undefined") return;

  if (!document.querySelector('script[src*="googletagmanager.com"]')) return;

  installMeasurementSendGuard();
  latchMeasurement();

  if (document.querySelector('meta[data-vn-revoked]')) return;

  const meta = document.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.setAttribute("data-vn-revoked", "");
  meta.content = REVOKED_CSP;
  document.head.appendChild(meta);
}

export function rejectConsent(): ConsentChoice {
  const choice = writeConsent(false);
  blockMeasurementUntilReload();
  applyConsentUpdate(false);
  clearPendingPageView(); // D1 · el page_view guardado antes de rechazar se descarta
  clearGoogleCookies();
  emitConsentChange(choice);
  return choice;
}

function emitConsentChange(choice: ConsentChoice): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: choice }));
}

export function onConsentChange(cb: (choice: ConsentChoice | null) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb(readConsent());
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}

let crossTabInstalled = false;

/**
 * N3 (Hackdr) · si otra pestaña cambia `vn-consent-v1` (evento `storage`), esta pestaña aplica
 * `consent update denied` (o granted) según lo guardado, borra las cookies de Google al revocar
 * y avisa a sus suscriptores (aviso, carga de GTM). Si la otra pestaña aceptó, emite el
 * page_view pendiente (N1). Se instala una sola vez por pestaña.
 */
export function installCrossTabConsentSync(): void {
  if (typeof window === "undefined" || crossTabInstalled) return;
  crossTabInstalled = true;
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key !== null && e.key !== CONSENT_STORAGE_KEY) return;
    try {
      if (e.storageArea && e.storageArea !== window.localStorage) return;
    } catch {
      /* storage bloqueado: se sigue con lo que se pueda leer */
    }
    const granted = isConsentGranted();
    if (!granted) blockMeasurementUntilReload();
    applyConsentUpdate(granted);
    if (granted) flushPendingPageView();
    else {
      clearPendingPageView(); // D1 · rechazo en otra pestaña
      clearGoogleCookies();
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: readConsent() }));
  });
}

let returnFocusTo: HTMLElement | null = null;

/**
 * Reabre el aviso. `trigger` es el control al que vuelve el foco al elegir; si no se pasa,
 * es el elemento enfocado en ese momento. Si ya no existe en el DOM, el foco va a <main>.
 */
export function openConsentPreferences(trigger?: HTMLElement | null): void {
  if (typeof window === "undefined") return;
  const active = typeof document !== "undefined" ? document.activeElement : null;
  returnFocusTo = trigger ?? (active instanceof HTMLElement && active !== document.body ? active : null);
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

/** Lo usa el aviso al cerrarse: devuelve (y olvida) el control que lo reabrió. */
export function takeConsentReturnFocus(): HTMLElement | null {
  const el = returnFocusTo;
  returnFocusTo = null;
  return el;
}

/**
 * Carga GTM solo si hay aceptación. Si el id está vacío (p. ej. /qa/), no carga nada.
 * Si la persona acepta después, se carga en ese momento (una sola vez: initGTM es idempotente).
 */
export function bootGtmIfGranted(
  gtmId: string | undefined,
  loadGtm: (id: string) => void = initGTM,
): () => void {
  if (typeof window === "undefined") return () => {};
  installCrossTabConsentSync(); // N3
  if (!gtmId) return () => {};
  const start = () => {
    if (isConsentGranted()) {
      installMeasurementSendGuard();
      loadGtm(gtmId);
    }
  };
  start();
  return onConsentChange(start);
}
