/**
 * Liquid glass VN: una sola utilidad (.vn-glass, estilos en src/styles/glass.css).
 *
 *   <GlassCard as="li" className="rounded-xl p-5">…</GlassCard>
 *
 * El vidrio va solo en el canto decorativo de la card; el contenido (texto, CTA) queda sobre
 * --card sólido. Interacción solo en :hover / :focus-visible. El brillo sigue al puntero con CSS
 * vars (un rAF por frame, sin re-render, sin librerías).
 */
import {
  createElement,
  useCallback,
  useRef,
  type ElementType,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "./utils";

export const GLASS_CLASS = "vn-glass";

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
  /** false = elemento normal, sin vidrio ni brillo (para activar el estilo por prop). */
  glass?: boolean;
  children?: ReactNode;
  [dataAttr: `data-${string}`]: string | number | boolean | undefined;
};

/** Card con canto liquid glass (pasos, formas de partir, casos…). */
export function GlassCard({ as = "div", glass = true, className, onPointerMove, children, ...rest }: GlassCardProps) {
  const glow = useGlassPointer<HTMLElement>();
  return createElement(
    as,
    {
      ...rest,
      className: cn(glass && GLASS_CLASS, className),
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        if (glass) glow(e);
        onPointerMove?.(e);
      },
    },
    children,
  );
}
