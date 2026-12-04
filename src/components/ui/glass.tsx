/**
 * Liquid glass VN (estilos en src/styles/glass.css). Reutilizable por cualquier página:
 *
 *   <GlassCard as="li" reveal className="rounded-xl p-5">…</GlassCard>
 *   <Button className={cn(PRIMARY_CTA_CLASS, GLASS_PRESS_CLASS)} />
 *   const ref = useReveal<HTMLDivElement>();  // reveal suelto, sin vidrio
 *
 * Sin librerías: el brillo sigue al puntero con CSS vars (un rAF por frame, sin re-render) y el
 * reveal usa IntersectionObserver. Con prefers-reduced-motion no hay reveal ni brillo móvil.
 */
import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  type ElementType,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "./utils";

export const GLASS_CLASS = "vn-glass";
export const GLASS_PRESS_CLASS = "vn-press";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Reveal al entrar al viewport. Solo oculta lo que al montar está fuera de pantalla
 * (data-vn-reveal="pending"); lo visible nunca parpadea y sin JS todo queda visible.
 */
export function useReveal<T extends HTMLElement>(enabled = true): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined" || prefersReducedMotion()) return;
    let first = true;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!first) el.dataset.vnReveal = "shown";
            io.disconnect();
          } else if (first) {
            el.dataset.vnReveal = "pending";
          }
        }
        first = false;
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (el.dataset.vnReveal === "pending") el.dataset.vnReveal = "shown";
    };
  }, [enabled]);
  return ref;
}

/** onPointerMove que escribe --vn-glass-x/y en la superficie (solo mouse/lápiz, 1 rAF). */
export function useGlassPointer<T extends HTMLElement>() {
  const frame = useRef(0);
  return useCallback((event: ReactPointerEvent<T>) => {
    if (event.pointerType === "touch") return;
    const el = event.currentTarget;
    const { clientX, clientY } = event;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--vn-glass-x", `${clientX - rect.left}px`);
      el.style.setProperty("--vn-glass-y", `${clientY - rect.top}px`);
      frame.current = 0;
    });
  }, []);
}

export type GlassCardProps = HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  /** Reveal suave al hacer scroll. */
  reveal?: boolean;
  /** false = elemento normal, sin vidrio ni brillo (para activar el estilo por prop). */
  glass?: boolean;
  children?: ReactNode;
  [dataAttr: `data-${string}`]: string | number | boolean | undefined;
};

/** Superficie liquid glass (tarjetas de pasos, formas de partir, casos…). */
export function GlassCard({
  as = "div",
  reveal = false,
  glass = true,
  className,
  onPointerMove,
  children,
  ...rest
}: GlassCardProps) {
  const ref = useReveal<HTMLElement>(glass && reveal);
  const glow = useGlassPointer<HTMLElement>();
  return createElement(
    as,
    {
      ...rest,
      ref,
      className: cn(glass && GLASS_CLASS, className),
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        if (glass) glow(e);
        onPointerMove?.(e);
      },
    },
    children,
  );
}
