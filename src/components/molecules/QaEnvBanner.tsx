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
  const ref = useRoHeaderOffset(active);
  if (!active) return null;

  return (
    <div
      ref={ref}
      role="status"
      className="pointer-events-none sticky top-0 z-[200] border-b border-amber-500/40 bg-amber-500/15 px-3 py-2 text-center text-xs font-medium text-amber-100 backdrop-blur-md"
    >
      <span className="font-semibold text-amber-50">QA · no producción</span>
      <span className="mx-2 opacity-50" aria-hidden>
        ·
      </span>
      <span className="text-amber-100/90">
        VB multi-dispositivo · noindex ·{" "}
        <a
          className="pointer-events-auto underline underline-offset-2 hover:text-white"
          href="/"
        >
          prod
        </a>
      </span>
    </div>
  );
}
