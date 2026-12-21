import type { Language } from "../lib/i18n";

/**
 * Prototipos de la ficha de ro. El build de ro resuelve `data/navigable-prototypes`
 * a este archivo. El apex conserva la lista vacía y no importa este módulo.
 * URLs ya públicas para abrir sin cuenta (18-dic-2026). Sin token de share.
 */
export type RoPrototype = {
  id: string;
  client: string;
  title: Record<Language, string>;
  kind: "proto" | "file";
  url: string;
  preview?: string;
  context: Record<Language, string>;
  role: Record<Language, string>;
  approach: Record<Language, string>;
};

export const RO_PROTOTYPES: readonly RoPrototype[] = [
  {
    id: "sura-ria",
    client: "SURA Investments",
    kind: "proto",
    url: "https://www.figma.com/proto/MOhbYMwUtCSZ8IuJxG41ho/RIA?node-id=311-11144&starting-point-node-id=311%3A11144&page-id=311%3A11143&scaling=min-zoom&content-scaling=fixed",
    title: { es: "RIA US · onboarding multi-país", en: "RIA US · multi-country onboarding" },
    preview: "images/sura/ria-onboarding.png",
    context: {
      es: "Plataforma RIA de SURA Investments en Estados Unidos. Release v1, septiembre 2024.",
      en: "SURA Investments RIA platform in the United States. Release v1, September 2024.",
    },
    role: {
      es: "Liderazgo UX/UI del onboarding de asesores.",
      en: "UX/UI leadership for advisor onboarding.",
    },
    approach: {
      es: "Tres flujos de autenticación y un prototipo navegable de onboarding.",
      en: "Three authentication flows and a navigable onboarding prototype.",
    },
  },
  {
    id: "claro-tienda",
    client: "Claro · vía Havas Group Chile",
    kind: "file",
    url: "https://www.figma.com/design/lrMqvUERZjDwTwZpQRBSC5/Tienda-Claro-2021",
    title: {
      es: "Tienda Claro 2021 · discovery de filtros de producto (móvil)",
      en: "Claro Store 2021 · product-filter discovery (mobile)",
    },
    preview: "images/vn-assets/claro-tienda-comparar.png",
    context: {
      es: "Equipo de mejoras de Claro Chile: navegación, tienda de equipos y comunicaciones diarias.",
      en: "Claro Chile improvements team: navigation, device store, and daily communications.",
    },
    role: {
      es: "Layout y rediseño en el squad de mejoras.",
      en: "Front-end layout and redesign on the improvements squad.",
    },
    approach: {
      es: "Discovery de filtros de producto en la tienda: header, filtros y primera fila de equipos.",
      en: "Product-filter discovery for the store: header, filters, and the first row of devices.",
    },
  },
  {
    id: "claro-portal",
    client: "Claro · vía Havas Group Chile",
    kind: "file",
    url: "https://www.figma.com/design/D39xjsA7ObbhntcDEyPWQG/Portal-Comercial-Claro",
    title: {
      es: "Portal Comercial · discovery de filtros de producto",
      en: "Commercial Portal · product-filter discovery",
    },
    preview: "images/vn-assets/claro-portal-carrito.png",
    context: {
      es: "Equipo de mejoras de Claro Chile: navegación, tienda de equipos y comunicaciones diarias.",
      en: "Claro Chile improvements team: navigation, device store, and daily communications.",
    },
    role: {
      es: "Layout y rediseño en el squad de mejoras.",
      en: "Front-end layout and redesign on the improvements squad.",
    },
    approach: {
      es: "Discovery de filtros de producto en el portal comercial.",
      en: "Product-filter discovery for the commercial portal.",
    },
  },
  {
    id: "valuesite-avem",
    client: "AVEM · vía Valuesite",
    kind: "proto",
    url: "https://www.figma.com/proto/xqCj0eIocn9cG6pbPKu6Vy/AVEM-Prototipo-Landing-Page?node-id=5-104&starting-point-node-id=5%3A104&page-id=0%3A1",
    title: { es: "Landing AVEM · prototipo", en: "AVEM landing · prototype" },
    context: {
      es: "Landing para una vertical de movilidad y servicios. Valuesite, junio a noviembre 2021.",
      en: "Landing for a mobility and services vertical. Valuesite, June to November 2021.",
    },
    role: {
      es: "Liderazgo de diseño.",
      en: "Design leadership.",
    },
    approach: {
      es: "Prototipo navegable de la landing, publicado en Figma.",
      en: "Navigable landing prototype, published in Figma.",
    },
  },
];

export const NAVIGABLE_PROTOTYPES: readonly RoPrototype[] = RO_PROTOTYPES.filter((item) =>
  item.url.startsWith("https://"),
);
