import type { Language } from "../lib/i18n";

/**
 * Figma files already linked from public pages on main
 * (news catalog, ads index, consultoría demos, portfolio audit).
 * Do not import the internal asset catalog into this module.
 */
export interface RoPublicFigmaLink {
  id: string;
  href: string;
  label: Record<Language, string>;
}

export const RO_PUBLIC_FIGMA_LINKS: readonly RoPublicFigmaLink[] = [
  {
    id: "news-covers",
    href: "https://www.figma.com/design/HQvdOouznRM1x4xhCxpR1m/VN-News-LinkedIn-covers",
    label: { es: "News · covers LinkedIn", en: "News · LinkedIn covers" },
  },
  {
    id: "campaign-assets",
    href: "https://www.figma.com/design/C2ZgaajABQa3NiFJTnFF45/VN-%C2%B7-Campaign-assets-%C2%B7-piloto-a11y?node-id=0-1",
    label: { es: "Campaign assets", en: "Campaign assets" },
  },
  {
    id: "xcms",
    href: "https://www.figma.com/make/nHrKYiEtbE0gYnTFB4Ast6/X-%7C-CMS",
    label: { es: "X|CMS", en: "X|CMS" },
  },
  {
    id: "portafolio",
    href: "https://www.figma.com/board/lEGDG3EDlNI3OOUCucTyyx/PORTAFOLIO?node-id=2-41",
    label: { es: "PORTAFOLIO", en: "PORTAFOLIO" },
  },
];
