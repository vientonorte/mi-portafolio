import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Banner fijo en ambientes QA (hostname qa.* o path /qa/ o VITE_APP_ENV=qa).
 * «prod» va a la home de producción (`/`), nunca a una ruta hash (`/#/…`, fuera del canon).
 */
function isQaEnv(): boolean {
  if (import.meta.env.VITE_APP_ENV === "qa") return true;
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  const path = window.location.pathname;
  return (
    host.startsWith("qa.") || path === "/qa" || path.startsWith("/qa/")
  );
}

/**
 * Solo ro en /qa/ro/: el aviso (sticky, z-200) se pinta encima del header fijo (top 0) y corta
 * el logo. Mientras el aviso esté visible, publica cuánto ocupa en --ro-qa-banner-offset;
 * ro-portfolio.css baja el header esa distancia. En el apex la variable no se usa.
 */
function useRoHeaderOffset(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const banner = ref.current;
    const root = document.documentElement;
    if (!active || !banner || root.getAttribute("data-ro-portfolio") !== "1") return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const visible = Math.max(0, banner.getBoundingClientRect().bottom);
      root.style.setProperty("--ro-qa-banner-offset", Math.round(visible) + "px");
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
      root.style.removeProperty("--ro-qa-banner-offset");
    };
  }, [active]);
  return ref;
}

const subscribeNoop = () => () => {};

/** Idioma de <html lang>: el banner sigue al toggle ES/EN sin quedar en español dentro de EN. */
function subscribeLang(cb: () => void) {
  if (typeof MutationObserver === "undefined") return () => {};
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => mo.disconnect();
}
const readLangEn = () => document.documentElement.lang.toLowerCase().startsWith("en");
const clientTrue = () => true;
const serverFalse = () => false;

export function QaEnvBanner() {
  /**
   * dist-ro se prerenderiza sin window (sin aviso) y el mismo HTML sirve en /qa/ro/, donde el
   * cliente sí muestra el aviso: pintarlo en el primer render rompía la hidratación (React #418).
   * Se monta después de hidratar, igual en servidor y en el primer render del cliente.
   */
  const hydrated = useSyncExternalStore(subscribeNoop, clientTrue, serverFalse);
  const active = hydrated && isQaEnv();
  const en = useSyncExternalStore(subscribeLang, readLangEn, () => false);
  const ref = useRoHeaderOffset(active);
  if (!active) return null;

  return (
    <div
      ref={ref}
      role="status"
      className="pointer-events-none sticky top-0 z-[200] border-b border-amber-600/40 bg-amber-100 px-3 py-2 text-center text-xs font-medium text-amber-950 backdrop-blur-md dark:border-amber-500/40 dark:bg-amber-950 dark:text-amber-100"
    >
      <span className="font-semibold">{en ? "QA · not production" : "QA · no producción"}</span>
      <span className="mx-2 opacity-50" aria-hidden>
        ·
      </span>
      <span className="opacity-90">
        {en ? "multi-device review" : "VB multi-dispositivo"} · noindex ·{" "}
        <a
          className="pointer-events-auto underline underline-offset-2 hover:text-amber-700 dark:hover:text-white"
          href="/"
        >
          prod
        </a>
      </span>
    </div>
  );
}
