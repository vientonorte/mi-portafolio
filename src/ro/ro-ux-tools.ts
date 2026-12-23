import type { Language } from "../lib/i18n";

/**
 * Herramientas públicas de UX Tools para la ficha de ro.
 * Solo URLs que responden 200 y no exponen datos personales.
 * Fuera de esta lista: admin, Brief, Campo, ID Medicinal e internos de privacidad.
 */
export const RO_UX_TOOLS_REPO = "https://github.com/vientonorte/uxtools";

export interface RoUxTool {
  id: string;
  href: string;
  /** Captura real de la herramienta pública, relativa a public/. */
  preview: string;
  name: Record<Language, string>;
  summary: Record<Language, string>;
}

export const RO_UX_TOOLS: readonly RoUxTool[] = [
  {
    id: "benchmark",
    href: "https://vientonorte.io/uxtools/benchmark.html",
    preview: "images/ro/ux-tools/benchmark.webp",
    name: { es: "UX Benchmark", en: "UX Benchmark" },
    summary: {
      es: "Análisis comparativo de experiencia de usuario.",
      en: "Comparative analysis of user experience.",
    },
  },
  {
    id: "uxflow",
    href: "https://vientonorte.io/uxtools/uxflow.html",
    preview: "images/ro/ux-tools/uxflow.webp",
    name: { es: "UXFLOW", en: "UXFLOW" },
    summary: {
      es: "Documentación técnica UX: flujos, criterios de aceptación y export.",
      en: "UX technical documentation: flows, acceptance criteria, and export.",
    },
  },
  {
    id: "voc",
    href: "https://vientonorte.io/uxtools/voc.html",
    preview: "images/ro/ux-tools/voc.webp",
    name: { es: "VOC · Mapa Vocacional", en: "VOC · Vocational Map" },
    summary: {
      es: "8 preguntas e inferencia semántica local. La usé en mentorías y charlas vocacionales en Fundación Belén Educa.",
      en: "8 questions and local semantic inference. I used it in mentoring and career talks at Fundación Belén Educa.",
    },
  },
  {
    id: "onboarding",
    href: "https://vientonorte.io/uxtools/app.html#/onboarding",
    preview: "images/ro/ux-tools/onboarding.webp",
    name: { es: "Onboarding", en: "Onboarding" },
    summary: {
      es: "Mapa vocacional gamificado de la suite.",
      en: "Gamified vocational map of the suite.",
    },
  },
  {
    id: "poliradar",
    href: "https://vientonorte.io/uxtools/app.html#/poliradar",
    preview: "images/ro/ux-tools/poliradar.webp",
    name: { es: "PoliRadar", en: "PoliRadar" },
    summary: {
      es: "Facilitación de vínculos éticos, en pareja o grupo.",
      en: "Facilitation of ethical relationships, as a couple or a group.",
    },
  },
  {
    id: "kit-tlp",
    href: "https://vientonorte.io/uxtools/app.html#/kit-tlp",
    preview: "images/ro/ux-tools/kit-tlp.webp",
    name: { es: "Kit TLP", en: "Kit TLP" },
    summary: {
      es: "Protocolo de 8 pasos en crisis. Local, sin diagnóstico.",
      en: "Eight-step protocol for a crisis. Local, not a diagnosis.",
    },
  },
  {
    id: "pulso",
    href: "https://vientonorte.io/uxtools/pulso/",
    preview: "images/ro/ux-tools/pulso.webp",
    name: { es: "Pulso", en: "Pulso" },
    summary: {
      es: "Compañera de bolsillo para el turno. Solo en el dispositivo.",
      en: "Pocket companion for a support shift. On-device only.",
    },
  },
  {
    id: "self-radar",
    href: "https://vientonorte.io/uxtools/app.html#/selfradar",
    preview: "images/ro/ux-tools/self-radar.webp",
    name: { es: "Self Radar", en: "Self Radar" },
    summary: {
      es: "Review semanal: 7 ejes, plantilla local.",
      en: "Weekly review: 7 axes, local template.",
    },
  },
];

/** Destinos que no deben aparecer en la ficha de ro. */
export const RO_UX_TOOLS_BLOCKED_HREFS = [
  "admin.html",
  "brief",
  "campo",
  "medicinal",
  "privacy.html",
] as const;
