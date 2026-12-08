/**
 * Teléfono de /campo/ dibujado en HTML/CSS: la pantalla «Mis estudios» con texto real y datos de ejemplo.
 * Sin imagen (nítido a cualquier zoom y densidad). Todas las medidas van en cqw del propio teléfono,
 * así que el dibujo escala entero. Colores del canon: naranja #FF931E, tinta #1B1B1B, crema #FFF3E3. Sin azul.
 * Es decorativo para lector de pantalla: role="img" con una frase y el interior en aria-hidden.
 */
import type { CSSProperties, ReactNode } from "react";
import { CAMPO_MOCKUP_COPY } from "./campo-mockup-copy";

type Locale = "es" | "en";

const INK = "#1B1B1B";
const ORANGE = "#FF931E";
const CREAM = "#FFF3E3";
const LINE = "#D9CBB5";
const MUTED = "#4A433A";
const BROWN = "#7A4100";

const cq = (n: number) => `${n}cqw`;

const SVG_PROPS = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
} as const;

/** Iconos simples de las 5 pestañas de la app: estudios, campo, registro, evidencias, guía. */
const TAB_ICONS: ReactNode[] = [
  <path key="s" d="M4 6h16M4 12h16M4 18h10" />,
  <g key="c"><path d="M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10Z" /><circle cx="12" cy="11" r="2" /></g>,
  <g key="r"><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M9 9h6M9 13h6M9 17h3" /></g>,
  <g key="e"><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m4 17 5-4 4 3 3-2 4 3" /></g>,
  <g key="g"><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" /></g>,
];

const abs = (style: CSSProperties): CSSProperties => ({ position: "absolute", ...style });

export function CampoMockup({ locale, label, className }: { locale: Locale; label: string; className?: string }) {
  const c = CAMPO_MOCKUP_COPY[locale];
  return (
    <div
      role="img"
      aria-label={label}
      className={className}
      style={{ containerType: "inline-size", width: "100%", maxWidth: "320px" }}
      data-campo-phone
    >
      <div
        aria-hidden="true"
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "9 / 19",
          borderRadius: cq(14),
          padding: cq(2.4),
          background: "#2a2a2d",
          boxShadow: `0 ${cq(5)} ${cq(11)} rgba(27,27,27,.28), 0 ${cq(1.2)} ${cq(3)} rgba(27,27,27,.2), inset 0 0 0 ${cq(0.3)} rgba(255,255,255,.22)`,
          boxSizing: "border-box",
          color: INK,
          fontFamily: "inherit",
          textAlign: "left",
        }}
      >
        {/* Botones laterales */}
        {[
          { top: 20, h: 5 },
          { top: 30, h: 9 },
          { top: 41, h: 9 },
        ].map((b) => (
          <span key={b.top} style={abs({ left: cq(-0.7), top: cq(b.top), width: cq(0.9), height: cq(b.h), background: "#2a2a2d", borderRadius: cq(0.4) })} />
        ))}
        <span style={abs({ right: cq(-0.7), top: cq(34), width: cq(0.9), height: cq(14), background: "#2a2a2d", borderRadius: cq(0.4) })} />

        {/* Pantalla */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            borderRadius: cq(11.6),
            background: CREAM,
            overflow: "hidden",
          }}
        >
          {/* Isla */}
          <span style={abs({ left: "50%", top: cq(3.4), width: cq(28), height: cq(7.4), marginLeft: cq(-14), background: "#000", borderRadius: cq(4), zIndex: 2 })} />

          {/* Barra de estado */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `${cq(4.4)} ${cq(8)} 0`, height: cq(12), fontSize: cq(3.8), fontWeight: 600, boxSizing: "border-box" }}>
            <span>{c.time}</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: cq(1.2) }}>
              <span style={{ display: "inline-block", width: cq(5.4), height: cq(2.6), border: `${cq(0.3)} solid ${INK}`, borderRadius: cq(0.9), padding: cq(0.3), boxSizing: "border-box" }}>
                <span style={{ display: "block", width: "78%", height: "100%", background: INK, borderRadius: cq(0.4) }} />
              </span>
            </span>
          </div>

          {/* Contenido */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, padding: `${cq(5)} ${cq(5.5)} 0`, gap: cq(3.4) }}>
            <div>
              <div style={{ fontSize: cq(3.5), letterSpacing: ".14em", fontWeight: 700, color: BROWN }}>{c.eyebrow}</div>
              <div style={{ marginTop: cq(1), fontSize: cq(8.4), lineHeight: 1.1, fontWeight: 700 }}>{c.title}</div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: cq(2), fontSize: cq(4), lineHeight: 1.3, color: MUTED }}>
              <svg {...SVG_PROPS} style={{ flex: "none", width: cq(4.6), height: cq(4.6), marginTop: cq(0.4), color: INK }}>
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              <span>{c.privacy}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: cq(2) }}>
              <span style={{ padding: `${cq(0.9)} ${cq(3)}`, fontSize: cq(3.5), fontWeight: 600, background: "#fff", border: `${cq(0.3)} solid ${INK}`, borderRadius: cq(6) }}>{c.sample}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: cq(1.2), fontSize: cq(3.6), color: MUTED }}>
                <svg {...SVG_PROPS} style={{ width: cq(4), height: cq(4), color: "#1F7A3A" }}>
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
                {c.saved}
              </span>
            </div>

            {c.studies.map((s) => (
              <div key={s.name} style={{ background: "#fff", border: `${cq(0.3)} solid ${LINE}`, borderRadius: cq(4), padding: cq(4) }}>
                <div style={{ fontSize: cq(4.7), fontWeight: 700, lineHeight: 1.2 }}>{s.name}</div>
                <div style={{ marginTop: cq(1), fontSize: cq(3.8), color: MUTED, lineHeight: 1.25 }}>{s.meta}</div>
                <div style={{ marginTop: cq(2.8), height: cq(1.8), background: "#F1E3CC", borderRadius: cq(1) }}>
                  <div style={{ width: `${s.progress}%`, height: "100%", background: ORANGE, borderRadius: cq(1) }} />
                </div>
              </div>
            ))}

            <div style={{ marginTop: "auto", marginBottom: cq(3.4), display: "flex", alignItems: "center", justifyContent: "center", height: cq(12), background: ORANGE, color: INK, fontSize: cq(4.6), fontWeight: 700, borderRadius: cq(3.6) }}>{c.create}</div>
          </div>

          {/* Pestañas */}
          <div style={{ display: "flex", background: "#fff", borderTop: `${cq(0.3)} solid ${LINE}`, padding: `${cq(2)} ${cq(1.6)} ${cq(6)}`, boxSizing: "border-box" }}>
            {c.tabs.map((tab, i) => (
              <div key={tab} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: cq(0.8), padding: `${cq(1.2)} 0`, borderRadius: cq(3), background: i === 0 ? ORANGE : "transparent", color: i === 0 ? INK : MUTED, fontSize: cq(3.2), fontWeight: i === 0 ? 700 : 500, lineHeight: 1 }}>
                <svg {...SVG_PROPS} style={{ width: cq(4.6), height: cq(4.6) }}>{TAB_ICONS[i]}</svg>
                <span>{tab}</span>
              </div>
            ))}
          </div>

          {/* Indicador de inicio */}
          <span style={abs({ left: "50%", bottom: cq(2), width: cq(28), height: cq(1.1), marginLeft: cq(-14), background: INK, borderRadius: cq(1) })} />
        </div>
      </div>
    </div>
  );
}
