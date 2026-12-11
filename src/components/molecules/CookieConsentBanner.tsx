import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { sitePrivacyHref } from "../../lib/site-nav";
import {
  CONSENT_MOUNT_ID,
  CONSENT_OPEN_EVENT,
  CONSENT_PENDING_ATTR,
  acceptConsent,
  hasConsentChoice,
  onConsentChange,
  openConsentPreferences,
  rejectConsent,
  takeConsentReturnFocus,
  installCrossTabConsentSync,
} from "../../lib/consent";
import { cn } from "../../lib/utils";

export type ConsentLocale = "es" | "en";

/** Mismo peso visual y el mismo tamaño para Aceptar y Rechazar. */
export const CONSENT_BUTTON_CLASS =
  "inline-flex min-h-11 flex-1 items-center justify-center rounded-md border-2 border-foreground bg-background px-4 text-[0.9375rem] font-semibold sm:min-h-12 sm:min-w-[8.5rem] sm:flex-none sm:px-6 sm:text-base text-foreground transition-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none";

export const COOKIE_PREFERENCES_LABEL: Record<ConsentLocale, string> = {
  es: "Preferencias de cookies",
  en: "Cookie preferences",
};

const BANNER_COPY: Record<
  ConsentLocale,
  { title: string; bodyA: string; bodyB: string; bodyShort: string; privacy: string; reject: string; accept: string }
> = {
  es: {
    title: "Cookies de medición",
    bodyA: "Usamos cookies de Google Analytics y Google Ads para medir visitas y conversiones de forma agregada.",
    bodyB: "Puedes aceptar o rechazar. Más detalles en nuestra",
    bodyShort: "Usamos cookies de Google Analytics y Google Ads para medir visitas y conversiones. Puedes aceptar o rechazar. Ver",
    privacy: "Política de privacidad",
    reject: "Rechazar",
    accept: "Aceptar",
  },
  en: {
    title: "Measurement cookies",
    bodyA: "We use Google Analytics and Google Ads cookies to measure visits and conversions in aggregate.",
    bodyB: "You can accept or reject. More details in our",
    bodyShort: "We use Google Analytics and Google Ads cookies to measure visits and conversions. You can accept or reject. See our",
    privacy: "Privacy policy",
    reject: "Reject",
    accept: "Accept",
  },
};

function getConsentMount(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.getElementById(CONSENT_MOUNT_ID);
}

function subscribeChoice(cb: () => void): () => void {
  return onConsentChange(cb);
}

/**
 * Aviso mínimo de cookies (Consent Mode v2, modo básico).
 * No hay casillas ni una X que equivalga a aceptar. Es un overlay `fixed` abajo, sobre el dock
 * (#421 B4): no empuja el contenido (CLS ≈ 0). Un espaciador al final del body reserva su alto.
 * Es un `region` nombrado, no un `dialog`: el aviso no es modal y no debe
 * chocar con lightboxes u otros `role="dialog"` (p. ej. QA rutas /casos/).
 *
 * Foco: al reabrirlo desde «Preferencias de cookies» el foco va al aviso; al elegir
 * vuelve al control que lo reabrió o, si ya no existe, a <main> (nunca se pierde al tope).
 * `locale` lo fija la página (las estáticas no tienen LanguageProvider).
 */
const NARROW_QUERY = "(max-width: 639.98px)";
function subscribeNarrow(cb: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(NARROW_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
/** Texto corto en móvil. Un solo texto en el DOM (sin spans ocultos por CSS que axe no puede medir). */
function useIsNarrow(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => typeof window.matchMedia === "function" && window.matchMedia(NARROW_QUERY).matches,
    () => false
  );
}

export function CookieConsentBanner({ locale = "es" }: { locale?: ConsentLocale }) {
  const titleId = useId();
  const descId = useId();
  const copy = BANNER_COPY[locale === "en" ? "en" : "es"];
  const isNarrow = useIsNarrow();
  const privacyLink = (
    <a
      href={sitePrivacyHref()}
      className="font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {copy.privacy}
    </a>
  );
  const bannerRef = useRef<HTMLDivElement>(null);
  // Sin elección completa guardada el aviso se muestra. En el HTML prerenderizado no hay
  // localStorage: el snapshot de servidor es «cerrado» y el cliente lo corrige al hidratar.
  const noChoice = useSyncExternalStore(subscribeChoice, () => !hasConsentChoice(), () => false);
  // «Preferencias de cookies» reabre el aviso aunque ya haya elección.
  const [reopened, setReopened] = useState(false);
  const open = noChoice || reopened;
  /** true si el aviso se reabrió a mano: ahí el foco va al aviso. */
  const focusOnOpen = useRef(false);
  /** true si el aviso se cerró por una elección: ahí el foco vuelve al disparador o a main. */
  const returnFocus = useRef(false);

  useEffect(() => {
    const onOpen = () => {
      focusOnOpen.current = true;
      // #421 D3 · reabierto: vuelve el reorden del hero en teléfonos angostos hasta que se elige de nuevo.
      document.documentElement.setAttribute(CONSENT_PENDING_ATTR, "");
      setReopened(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    installCrossTabConsentSync(); // N3 · revocar en otra pestaña → consent update denied aquí
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (open && focusOnOpen.current) {
      focusOnOpen.current = false;
      bannerRef.current?.focus();
      return;
    }
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      const trigger = takeConsentReturnFocus();
      const target =
        trigger && trigger.isConnected ? trigger : document.getElementById("main");
      target?.focus({ preventScroll: true });
    }
  }, [open]);

  // Overlay fijo abajo (TL B4): no empuja nada (CLS ≈ 0). Encima del dock móvil si está visible;
  // mientras está abierto, un espaciador al final del body (global.css) reserva su alto.
  useLayoutEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const el = document.getElementById("vn-consent-banner");
    const apply = () => {
      const dock = document.querySelector<HTMLElement>(".bottom-nav-mobile");
      let offset = 0;
      if (dock) {
        const r = dock.getBoundingClientRect();
        if (r.height > 0 && getComputedStyle(dock).display !== "none") {
          offset = Math.max(0, Math.round(window.innerHeight - r.top));
        }
      }
      root.style.setProperty("--consent-bottom-offset", `${offset}px`);
      root.style.setProperty("--consent-banner-height", `${el?.offsetHeight ?? 0}px`);
      root.setAttribute("data-consent-open", "");
    };
    apply();
    const ro = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(apply) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener("resize", apply);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", apply);
      root.style.removeProperty("--consent-banner-height");
      root.style.removeProperty("--consent-bottom-offset");
      root.removeAttribute("data-consent-open");
    };
  }, [open]);

  if (!open) return null;
  const target = getConsentMount();
  if (!target) return null;

  const choose = (accept: boolean) => {
    returnFocus.current = true;
    if (accept) acceptConsent();
    else rejectConsent();
    setReopened(false);
  };

  return createPortal(
    <div
      id="vn-consent-banner"
      ref={bannerRef}
      tabIndex={-1}
      role="region"
      aria-labelledby={titleId}
      aria-describedby={descId}
      data-consent-banner
      className="fixed inset-x-0 bottom-[var(--consent-bottom-offset,0px)] z-[100] border-t border-border bg-background pb-[env(safe-area-inset-bottom)] text-foreground shadow-[0_-4px_16px_rgba(0,0,0,0.12)] focus:outline-none"
    >
      <div className="container mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-4">
        <div className="min-w-0 sm:space-y-1">
          <h2 id={titleId} className="sr-only sm:not-sr-only sm:text-base sm:font-semibold">
            {copy.title}
          </h2>
          <p id={descId} className="text-[0.8125rem] leading-snug text-muted-foreground sm:text-sm sm:leading-relaxed">
            {isNarrow ? (
              <>
                {copy.bodyShort} {privacyLink}.
              </>
            ) : (
              /* Bloques de una línea y el enlace fuera del contenedor del texto: axe no resuelve el contraste
                 de un texto multilínea o con un enlace hijo cuando el overlay fijo cubre contenido distinto. */
              <>
                <span className="block">{copy.bodyA}</span>
                <span className="flex flex-wrap gap-x-1">
                  <span>{copy.bodyB}</span>
                  {privacyLink}
                  <span>.</span>
                </span>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-row gap-2 sm:shrink-0 sm:gap-3">
          <button type="button" className={CONSENT_BUTTON_CLASS} onClick={() => choose(false)}>
            {copy.reject}
          </button>
          <button type="button" className={CONSENT_BUTTON_CLASS} onClick={() => choose(true)}>
            {copy.accept}
          </button>
        </div>
      </div>
    </div>,
    target
  );
}

/** Enlace del footer y de /privacidad/ que reabre el aviso. */
export function CookiePreferencesLink({
  className,
  locale = "es",
}: {
  className?: string;
  locale?: ConsentLocale;
}) {
  return (
    <button
      type="button"
      data-consent-preferences
      onClick={(e) => openConsentPreferences(e.currentTarget)}
      className={cn(
        "underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className
      )}
    >
      {COOKIE_PREFERENCES_LABEL[locale === "en" ? "en" : "es"]}
    </button>
  );
}
