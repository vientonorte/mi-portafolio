/**
 * Copy de /campo/ por idioma (es | en). Misma forma en los dos idiomas: CampoPage solo lee `campoCopy(locale)`.
 * El texto en español vive en campo-content.ts (SSOT, sin cambios) y el inglés en campo-content.en.ts.
 */
import {
  CAMPO_AUDIENCE,
  CAMPO_CONTACT,
  CAMPO_HERO,
  CAMPO_PRIVACY,
  CAMPO_SEO,
  CAMPO_SOON,
  CAMPO_STEPS,
  CAMPO_TERMS,
  CAMPO_UI,
  CAMPO_VIDEO_COPY,
  CAMPO_INTENT_LABELS,
  CAMPO_DETAIL_HINT,
  type CampoIconId,
} from "./campo-content";
import { CAMPO_COPY_EN } from "./campo-content.en";

export type CampoLocale = "es" | "en";

interface IconItem {
  icon: CampoIconId;
  title: string;
  body: string;
}

export interface CampoCopy {
  seo: {
    title: string;
    description: string;
    keywords: readonly string[];
    ogImage: string;
    ogImageAlt: string;
  };
  hero: {
    eyebrow: string;
    h1: string;
    lead: string;
    sub: string;
    custody: string;
    audience: string;
    ctaPrimary: string;
    ctaSecondary: string;
    priceChip: string;
  };
  steps: { heading: string; intro: string; items: readonly IconItem[] };
  audience: { heading: string; items: readonly { title: string; body: string }[] };
  privacy: { heading: string; lead: string; intro: string; items: readonly IconItem[] };
  /** Único bloque de lo que todavía no existe (exportaciones, invitación, nube). */
  soon: { heading: string; intro: string; items: readonly IconItem[] };
  terms: { heading: string; items: readonly { title: string; body: string }[] };
  contact: { heading: string; intro: string };
  videoCopy: { heading: string; transcript: string };
  /** Etiquetas visibles de las opciones del formulario; el valor que viaja al worker sigue en español. */
  intentLabels: Readonly<Record<string, string>>;
  /** Ayuda del campo «detalle» del formulario, propia de Campo. */
  detailHint: string;
  ui: {
    skipLink: string;
    breadcrumbHome: string;
    breadcrumbCurrent: string;
    stepPrefix: string;
    newTab: string;
    announcement: (intentLabel: string) => string;
    mailPrompt: string;
    mailSubject: string;
    mockupHeading: string;
    mockupCaption: string;
    mockupAlt: string;
    videoAlt: string;
    /** Alt del póster estático (describe la imagen, sin afirmaciones). */
    posterAlt: string;
    /** Bloque «Versión local» bajo el teléfono: etiqueta + frase. */
    localVersion: { label: string; text: string };
    /** Secciones de la app con nombre y descripción. */
    sections: readonly { name: string; description: string }[];
  };
}

const ES: CampoCopy = {
  seo: {
    title: CAMPO_SEO.title,
    description: CAMPO_SEO.description,
    keywords: CAMPO_SEO.keywords,
    ogImage: CAMPO_SEO.ogImage,
    ogImageAlt: CAMPO_SEO.ogImageAlt,
  },
  hero: CAMPO_HERO,
  steps: CAMPO_STEPS,
  audience: CAMPO_AUDIENCE,
  privacy: CAMPO_PRIVACY,
  soon: CAMPO_SOON,
  terms: CAMPO_TERMS,
  contact: CAMPO_CONTACT,
  videoCopy: CAMPO_VIDEO_COPY,
  intentLabels: CAMPO_INTENT_LABELS,
  detailHint: CAMPO_DETAIL_HINT,
  ui: CAMPO_UI,
};

export function campoCopy(locale: CampoLocale): CampoCopy {
  return locale === "en" ? CAMPO_COPY_EN : ES;
}
