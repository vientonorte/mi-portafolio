import type { NavigablePrototype } from "../data/navigable-prototypes";

/**
 * Prototipos navegables de Rö para ro.vientonorte.io (/sobre-mi/ de ro).
 *
 * SOLO se compila en el build de ro: vite.ro.config.ts resuelve `data/navigable-prototypes`
 * a este archivo. El apex (vientonorte.io) sigue con la lista vacía de #402: Rö decidió
 * (9-dic-2026) que estos trabajos no van en el sitio de Viento Norte.
 *
 * Marco: experiencia de Rö antes de Viento Norte, no proyectos de clientes de VN.
 * Solo estos 4 ítems, los mismos que servía el build de ro previo a #402 (títulos y URLs sin cambio).
 * Sin links con token (`t=`) ni de bypass; sin cifras, premios ni «en producción».
 * Fuente de cada URL: git show 19c5dfc^ (value-content-arsenal.ts y figma-assets-ssot.ts).
 */
export const RO_PROTOTYPES: readonly NavigablePrototype[] = [
  {
    id: "sura-ria",
    client: "SURA Investments",
    kind: "proto",
    url: "https://www.figma.com/proto/MOhbYMwUtCSZ8IuJxG41ho/RIA?node-id=311-11144&starting-point-node-id=311%3A11144&page-id=311%3A11143&scaling=min-zoom&content-scaling=fixed",
    title: { es: "RIA US · onboarding multi-país", en: "RIA US · multi-country onboarding" },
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
  },
  {
    id: "valuesite-avem",
    client: "AVEM · vía Valuesite",
    kind: "proto",
    url: "https://www.figma.com/proto/xqCj0eIocn9cG6pbPKu6Vy/AVEM-Prototipo-Landing-Page?node-id=5-104&starting-point-node-id=5%3A104&page-id=0%3A1",
    title: { es: "Landing AVEM · prototipo", en: "AVEM landing · prototype" },
  },
];

export const NAVIGABLE_PROTOTYPES: readonly NavigablePrototype[] = RO_PROTOTYPES.filter((p) =>
  p.url.startsWith("https://"),
);
