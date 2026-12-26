import type { Language } from "../lib/i18n";

/**
 * Cifras textuales de enero 2020. No redondear.
 * Fuente: docs/SSOT-TRAYECTORIA-CIFRAS.md (informes Canva).
 * Solo se montan en ro.vientonorte.io (pestaña KPIs Marketing).
 */
export interface MarketingKpiLine {
  es: string;
  en: string;
}

export interface MarketingKpiBrand {
  id: "pareti" | "oslo" | "creole";
  name: string;
  period: Record<Language, string>;
  sourceLabel: Record<Language, string>;
  sourceUrl: string;
  lines: readonly MarketingKpiLine[];
}

export const MARKETING_KPIS_2020: readonly MarketingKpiBrand[] = [
  {
    id: "pareti",
    name: "Pareti Kitchenette",
    period: { es: "Enero 2020", en: "January 2020" },
    sourceLabel: { es: "Fuente: informe Canva, enero 2020", en: "Source: Canva report, January 2020" },
    sourceUrl: "https://www.canva.com/d/lXwYWW5ztdN2X0L",
    lines: [
      {
        es: "Web: 7.845 visitas, 10 pedidos, $3.106.313 ventas (ticket promedio $310.631).",
        en: "Web: 7.845 visits, 10 orders, $3.106.313 in sales (average ticket $310.631).",
      },
      {
        es: "Web transferencias: $28.478.486 ventas (vs. $12.920.895 año anterior).",
        en: "Web transfers: $28.478.486 in sales (vs. $12.920.895 the previous year).",
      },
      {
        es: "Google: 64.900 impresiones, 5.300 clics, 13 conversiones.",
        en: "Google: 64.900 impressions, 5.300 clicks, 13 conversions.",
      },
      {
        es: "Instagram: 132.188 alcance, 2.125 interacciones, +345 seguidores (11 historias, 9 videos).",
        en: "Instagram: 132.188 reach, 2.125 interactions, +345 followers (11 stories, 9 videos).",
      },
      {
        es: "Campaña «HPK y Ovilladora» (22 ene – 1 feb): presupuesto $70.000 (gastado $52.350), 91 % visitas web, +91 seguidores nuevos, 3 llamadas y 1 visita presencial.",
        en: "Campaign «HPK y Ovilladora» (22 Jan – 1 Feb): budget $70.000 (spent $52.350), 91% web visits, +91 new followers, 3 calls and 1 in-person visit.",
      },
    ],
  },
  {
    id: "oslo",
    name: "Oslo",
    period: { es: "Enero 2020", en: "January 2020" },
    sourceLabel: { es: "Fuente: informe Canva, enero 2020", en: "Source: Canva report, January 2020" },
    sourceUrl: "https://www.canva.com/d/-unisGZ1N4Nc0nZ",
    lines: [
      {
        es: "Web: 8.480 visitas, 17 pedidos, $1.627.503 ventas.",
        en: "Web: 8.480 visits, 17 orders, $1.627.503 in sales.",
      },
      {
        es: "Instagram: 358.956 alcance (734.100 impresiones, 1.728 interacciones).",
        en: "Instagram: 358.956 reach (734.100 impressions, 1.728 interactions).",
      },
      {
        es: "Facebook: 116.661 alcance (623 interacciones).",
        en: "Facebook: 116.661 reach (623 interactions).",
      },
      {
        es: "Google Display (9–30 ene): 401.971 impresiones, 7.883 clics ($76.762).",
        en: "Google Display (9–30 Jan): 401.971 impressions, 7.883 clicks ($76.762).",
      },
    ],
  },
  {
    id: "creole",
    name: "La Creole",
    period: { es: "Enero 2020", en: "January 2020" },
    sourceLabel: { es: "Fuente: informe Canva, enero 2020", en: "Source: Canva report, January 2020" },
    sourceUrl: "https://www.canva.com/d/99AQHwODfrAenRy",
    lines: [
      {
        es: "Web: 4.976 visitas, 32 pedidos, $2.929.862 ventas (promedio $72.044).",
        en: "Web: 4.976 visits, 32 orders, $2.929.862 in sales (average $72.044).",
      },
      {
        es: "Instagram: 407.925 alcance (3.846 interacciones).",
        en: "Instagram: 407.925 reach (3.846 interactions).",
      },
      {
        es: "Facebook: 143,8 K alcance (+132,1 K vs. mes anterior, 2,7 K interacciones).",
        en: "Facebook: 143,8 K reach (+132,1 K vs. the previous month, 2,7 K interactions).",
      },
      {
        es: "Campaña «Hasta 50% DCTO» (22 ene – 1 feb): $70.000 → 90.097 alcance, 868 clics, 20 pedidos por $1.370.678.",
        en: "Campaign «Hasta 50% DCTO» (22 Jan – 1 Feb): $70.000 → 90.097 reach, 868 clicks, 20 orders for $1.370.678.",
      },
      {
        es: "Google Display: 91.500 impresiones, 1.210 clics ($59.500).",
        en: "Google Display: 91.500 impressions, 1.210 clicks ($59.500).",
      },
      {
        es: "Mailchimp: 1.278 suscriptores, 368 lectores, 60 clics.",
        en: "Mailchimp: 1.278 subscribers, 368 readers, 60 clicks.",
      },
    ],
  },
];

/** Barra de prueba del hero de ro. Solo cifras ya verificadas en la SSOT. */
export const RO_PROOF_BAR: Record<Language, readonly string[]> = {
  es: [
    "SURA Investments · 7 mercados",
    "Karri · +35 % activación / −42 % abandono del onboarding",
    "Pareti Kitchenette · $28.478.486 ventas web transferencias (vs. $12.920.895 año anterior)",
  ],
  en: [
    "SURA Investments · 7 markets",
    "Karri · +35 % activation / −42 % onboarding drop-off",
    "Pareti Kitchenette · $28.478.486 web transfer sales (vs. $12.920.895 previous year)",
  ],
};
