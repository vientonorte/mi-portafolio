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
    preview: "images/vn-assets/avem-landing.png",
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
  {
    id: "karri-shopper",
    client: "Karri · Transvip",
    kind: "proto",
    url: "https://www.figma.com/proto/APn3mOxoPNYpdmzy5McknV/Prototipo-Shopper-Karri?node-id=4-515",
    title: { es: "Karri Shopper · onboarding", en: "Karri Shopper · onboarding" },
    preview: "images/vn-assets/karri-shopper-onboarding.png",
    context: {
      es: "App Shopper de Karri: wireframes de onboarding, perfil, capacitación, Mis pagos y calculadora de ganancias.",
      en: "Karri Shopper app: wireframes for onboarding, profile, training, My payments, and earnings calculator.",
    },
    role: { es: "NO DATO", en: "NO DATA" },
    approach: {
      es: "Prototipo navegable del flujo «Onboarding Karri Shopper», publicado en Figma.",
      en: "Navigable prototype of the “Onboarding Karri Shopper” flow, published in Figma.",
    },
  },
  {
    id: "valuesite-mobile",
    client: "Valuesite",
    kind: "proto",
    url: "https://www.figma.com/proto/hdIHkcS0NX9UFua6tDWUaj/Prototipo-Mobile-Valuesite?node-id=19-5750",
    title: { es: "Valuesite · sitio móvil (wireframes)", en: "Valuesite · mobile site (wireframes)" },
    preview: "images/vn-assets/valuesite-mobile.png",
    context: {
      es: "Wireframes móviles del sitio de Valuesite: home, servicios, contacto, newsletter y checkout.",
      en: "Mobile wireframes of the Valuesite site: home, services, contact, newsletter, and checkout.",
    },
    role: { es: "NO DATO", en: "NO DATA" },
    approach: {
      es: "Prototipo navegable de los wireframes móviles, publicado en Figma.",
      en: "Navigable prototype of the mobile wireframes, published in Figma.",
    },
  },
  {
    id: "valuesite-ava",
    client: "AVA · AquíVoy Alertas · vía Valuesite",
    kind: "proto",
    url: "https://www.figma.com/proto/OgKa9ietwkcNl2PjqeExSP/Prototipo-AVA?node-id=955-13413",
    title: { es: "AVA · gestión de alertas", en: "AVA · alert management" },
    preview: "images/vn-assets/ava-alertas.png",
    context: {
      es: "AVA, Sistema Centralizado de Gestión de Alertas de AquíVoy Alertas, desarrollado por Valuesite.",
      en: "AVA, the centralized alert management system by AquíVoy Alertas, built by Valuesite.",
    },
    role: { es: "NO DATO", en: "NO DATA" },
    approach: {
      es: "Demo navegable «DEMO AVA»: contactos, categorías y envío de alertas.",
      en: "Navigable “DEMO AVA” demo: contacts, categories, and sending alerts.",
    },
  },
  {
    id: "valuesite-avex",
    client: "AVEX · AquíVoy Express · vía Valuesite",
    kind: "proto",
    url: "https://www.figma.com/proto/yhwluC3QUir9hpbCzRG5k5/Prototipo-Mobile-AVEX?node-id=0-28",
    title: { es: "AVEX · landing móvil", en: "AVEX · mobile landing" },
    preview: "images/vn-assets/avex-mobile.png",
    context: {
      es: "Landing móvil de AquíVoy Express (AVEX): home, menú, video demo y formulario para solicitar demo.",
      en: "Mobile landing for AquíVoy Express (AVEX): home, menu, demo video, and demo request form.",
    },
    role: { es: "NO DATO", en: "NO DATA" },
    approach: {
      es: "Prototipo navegable de la landing móvil, publicado en Figma.",
      en: "Navigable prototype of the mobile landing, published in Figma.",
    },
  },
];

export const NAVIGABLE_PROTOTYPES: readonly RoPrototype[] = RO_PROTOTYPES.filter((item) =>
  item.url.startsWith("https://"),
);
