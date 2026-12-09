import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { sitePrivacyHref } from "../../lib/site-nav";
import {
  CONSENT_MOUNT_ID,
  CONSENT_OPEN_EVENT,
  acceptConsent,
  hasConsentChoice,
  onConsentChange,
  openConsentPreferences,
  rejectConsent,
  takeConsentReturnFocus,
} from "../../lib/consent";
import { cn } from "../../lib/utils";

export type ConsentLocale = "es" | "en";

/** Mismo peso visual y el mismo tamaño para Aceptar y Rechazar. */
export const CONSENT_BUTTON_CLASS =
  "inline-flex min-h-12 min-w-[8.5rem] items-center justify-center rounded-md border-2 border-foreground bg-background px-6 text-base font-semibold text-foreground transition-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none";

export const COOKIE_PREFERENCES_LABEL: Record<ConsentLocale, string> = {
  es: "Preferencias de cookies",
  en: "Cookie preferences",
};

const BANNER_COPY: Record<
  ConsentLocale,
  { title: string; body: string; privacy: string; reject: string; accept: string }
> = {
  es: {
    title: "Cookies de medición",
    body: "Usamos cookies de Google Analytics y Google Ads para medir visitas y conversiones de forma agregada. Puedes aceptar o rechazar. Más detalles en nuestra",
    privacy: "Política de privacidad",
    reject: "Rechazar",
    accept: "Aceptar",
  },
  en: {
    title: "Measurement cookies",
    body: "We use Google Analytics and Google Ads cookies to measure visits and conversions in aggregate. You can accept or reject. More details in our",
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
 * No hay casillas ni una X que equivalga a aceptar. Va en el flujo del
 * documento (no es `fixed`), así a 375 px no tapa el CTA del formulario.
 * Es un `region` nombrado, no un `dialog`: el aviso no es modal y no debe
 * chocar con lightboxes u otros `role="dialog"` (p. ej. QA rutas /casos/).
 *
 * Foco: al reabrirlo desde «Preferencias de cookies» el foco va al aviso; al elegir
 * vuelve al control que lo reabrió o, si ya no existe, a <main> (nunca se pierde al tope).
 * `locale` lo fija la página (las estáticas no tienen LanguageProvider).
 */
export function CookieConsentBanner({ locale = "es" }: { locale?: ConsentLocale }) {
  const titleId = useId();
  const descId = useId();
  const copy = BANNER_COPY[locale === "en" ? "en" : "es"];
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
      setReopened(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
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

  useLayoutEffect(() => {
    if (!open) return;
    const el = document.getElementById("vn-consent-banner");
    const apply = () => {
      const h = el?.offsetHeight ?? 0;
      document.documentElement.style.setProperty("--consent-banner-height", `${h}px`);
      document.documentElement.setAttribute("data-consent-open", "");
    };
    apply();
    if (!el || typeof ResizeObserver === "undefined") return () => {
      document.documentElement.style.removeProperty("--consent-banner-height");
      document.documentElement.removeAttribute("data-consent-open");
    };
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--consent-banner-height");
      document.documentElement.removeAttribute("data-consent-open");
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
      className="relative z-[100] border-b border-border bg-background text-foreground focus:outline-none"
    >
      <div className="container mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-4">
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="text-sm font-semibold sm:text-base">
            {copy.title}
          </h2>
          <p id={descId} className="text-sm leading-snug text-muted-foreground sm:leading-relaxed">
            {copy.body}{" "}
            <a
              href={sitePrivacyHref()}
              className="font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {copy.privacy}
            </a>
            .
          </p>
        </div>
        <div className="flex flex-row gap-3 sm:shrink-0">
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
