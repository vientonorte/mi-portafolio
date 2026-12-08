import type { ReactElement } from "react";
import type { CampoIconId } from "./campo-content";

/**
 * Ilustraciones de Campo (SVG propios, tomados del one-pager v3).
 * Decorativas: aria-hidden. El texto de al lado lleva el significado.
 */
const INK = "#1B1B1B";
const ORANGE = "#FF931E";

const stroke = {
  fill: "none",
  stroke: INK,
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const ICONS: Record<CampoIconId, ReactElement> = {
  protocolo: (
    <g {...stroke}>
      <path d="M4 9h24M4 16h24M4 23h24" />
      <circle cx="10" cy="9" r="3.2" fill={ORANGE} />
      <circle cx="21" cy="16" r="3.2" fill={ORANGE} />
      <circle cx="13" cy="23" r="3.2" fill={ORANGE} />
    </g>
  ),
  ficha: (
    <g {...stroke}>
      <rect x="5" y="3" width="22" height="26" rx="3" fill="#fff" />
      <rect x="9" y="7" width="9" height="5" rx="1.5" fill={ORANGE} />
      <path d="M9 17h14M9 21h14M9 25h8" />
    </g>
  ),
  bifurca: (
    <g {...stroke}>
      <path d="M16 29V16M16 16L7 6M16 16L25 6" />
      <path d="M7 12V6h6M19 6h6v6" />
      <circle cx="16" cy="27" r="2.6" fill={ORANGE} />
    </g>
  ),
  nube: (
    <g {...stroke}>
      <path d="M9 25h14a6 6 0 0 0 1-11.9A8 8 0 0 0 9 12a6.5 6.5 0 0 0 0 13z" fill={ORANGE} />
      <path d="M12.5 18.5l3 3 5-6" />
    </g>
  ),
  archivo: (
    <g {...stroke}>
      <path d="M7 3h12l6 6v20H7z" fill="#fff" />
      <path d="M19 3v6h6" />
      <rect x="11" y="16" width="10" height="8" rx="1.5" fill={ORANGE} />
      <path d="M13 16v-2a3 3 0 0 1 6 0v2" />
    </g>
  ),
  escudo: (
    <g {...stroke}>
      <path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill={ORANGE} />
      <path d="M11 15.5l4 4 7-8" />
    </g>
  ),
  agencia: (
    <g {...stroke}>
      <rect x="5" y="9" width="14" height="20" rx="2" fill="#fff" />
      <rect x="19" y="16" width="8" height="13" rx="2" fill={ORANGE} />
      <path d="M9 14h6M9 19h6M9 24h6M3 29h26" />
    </g>
  ),
  investigador: (
    <g {...stroke}>
      <circle cx="16" cy="9" r="5" fill={ORANGE} />
      <path d="M6 29v-4a7 7 0 0 1 7-7h6a7 7 0 0 1 7 7v4z" fill="#fff" />
      <rect x="13" y="21" width="6" height="8" rx="1.2" fill={ORANGE} />
    </g>
  ),
  personas: (
    <g {...stroke}>
      <circle cx="11" cy="10" r="4" fill="#fff" />
      <circle cx="22" cy="12" r="3.4" fill={ORANGE} />
      <path d="M3 27v-3a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v3zM20 20.5a5 5 0 0 1 8 4V27h-7" fill="#fff" />
      <path d="M8 24l2.2 2.2L14 22" />
    </g>
  ),
  llave: (
    <g {...stroke}>
      <circle cx="11" cy="16" r="6" fill={ORANGE} />
      <circle cx="11" cy="16" r="1.8" fill="#fff" />
      <path d="M17 16h12M25 16v5M21 16v4" />
    </g>
  ),
};

export function CampoIcon({ id, size = 36 }: { id: CampoIconId; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      {ICONS[id]}
    </svg>
  );
}

/** Ruta de terreno: mapa plegado, camino punteado y destino. */
export function CampoRouteMap({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 150" className={className} aria-hidden="true" focusable="false">
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M10 30 L70 18 L130 34 L210 16 L210 120 L130 138 L70 122 L10 134 Z" fill="#FFF3E3" />
        <path d="M70 18 V122 M130 34 V138" fill="none" />
        <path d="M22 112 C 50 70, 80 110, 112 80 S 160 60, 190 40" fill="none" strokeDasharray="2 8" strokeWidth="3.5" />
        <circle cx="22" cy="112" r="6" fill="#fff" />
        <path d="M190 38 s 14 -12 14 -22 a 14 14 0 0 0 -28 0 c0 10 14 22 14 22z" fill={ORANGE} />
        <circle cx="190" cy="16" r="4.5" fill="#fff" />
      </g>
    </svg>
  );
}
