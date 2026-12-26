import type { Language } from "../lib/i18n";

/**
 * Prototipos del POC de ro: solo archivos que ya están en public/ en main.
 * Rutas relativas a public/ (sin barra inicial) para comprobar que el archivo existe.
 */
export interface RoStaticPrototype {
  id: "claro" | "sura-ria" | "concepto";
  /** Ruta dentro de public/, sin barra inicial. */
  publicPath: string;
  title: Record<Language, string>;
  note?: Record<Language, string>;
}

export const RO_STATIC_PROTOTYPES: readonly RoStaticPrototype[] = [
  {
    id: "claro",
    publicPath: "images/cases/claro/prototipo-nav.png",
    title: {
      es: "Claro · prototipo de navegación",
      en: "Claro · navigation prototype",
    },
  },
  {
    id: "sura-ria",
    publicPath: "images/sura/ria-onboarding.png",
    title: {
      es: "SURA RIA · onboarding",
      en: "SURA RIA · onboarding",
    },
  },
  {
    id: "concepto",
    publicPath: "images/products/consultoria-estrategica/modulos.png",
    title: {
      es: "Pieza conceptual",
      en: "Concept piece",
    },
    note: {
      es: "Concepto propio, no encargado por la marca.",
      en: "Own concept, not commissioned by the brand.",
    },
  },
];

export function publicAssetHref(publicPath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${publicPath}`;
}
