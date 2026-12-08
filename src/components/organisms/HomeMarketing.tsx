import { useLanguage } from "../../lib/LanguageContext";
import { HeroWithMockup } from "../marketing";
import { SERVICIOS_IMAGES } from "../../servicios/servicios-content";
import {
  HomeCases,
  HomeDiagnosisCta,
  HomeFunnel,
  HomeOptions,
  HomeProof,
  HomeSteps,
  SLA_NOTE,
} from "./HomeFunnel";

/**
 * Home v2 (PO 4-dic, tras QA de Rö: «ambigua, faltan elementos de funnel»).
 * De arriba a abajo, cada bloque responde una pregunta:
 *   1. Hero: para quién y qué resuelve. Un solo CTA «Pide tu diagnóstico». Sin logos.
 *   2. Cómo partimos: 1 Diagnóstico · 2 Propuesta · 3 Entrega.
 *   3. Tres formas de partir: precio «desde» importado de SERVICIOS_CARDS + «ver detalle».
 *   4. Casos canon: Maraña, Pareti, Teatro Di Popolo.
 *   5. Experiencia de Rö (LogoWall): Transvip, Karri, Claro; no son clientes VN.
 *   6. El mismo CTA al final, justo antes del formulario #contacto.
 * «Experiencias» vive en /servicios/#experiencias.
 */

const COPY = {
  es: {
    eyebrow: "Viento Norte, consultora UX en Chile",
    title: "Webs y productos digitales que la gente entiende, usa y que convierten.",
    subtitle:
      "Para pymes y equipos en Chile, accesibles (WCAG 2.2 AA). Quien te atiende es quien diseña y construye.",
    slaLead: "Respuesta en",
  },
  en: {
    eyebrow: "Viento Norte, a UX consultancy in Chile",
    title: "Websites and digital products people understand, use, and that convert.",
    subtitle:
      "For small businesses and teams in Chile, accessible (WCAG 2.2 AA). The person you talk to is the one who designs and builds.",
    slaLead: "Reply within",
  },
} as const;

export function HomeMarketingHero() {
  const { language } = useLanguage();
  const lang = language === "en" ? "en" : "es";
  const copy = COPY[lang];

  return (
    <HeroWithMockup
      id="inicio"
      headingId="home-hero-heading"
      eyebrow={copy.eyebrow}
      title={copy.title}
      subtitle={copy.subtitle}
      desktopImage={SERVICIOS_IMAGES.xcms}
      actions={
        <div className="flex flex-col items-start gap-2">
          <HomeDiagnosisCta ctaId="hero-primary" />
          <p className="text-sm text-white/80" data-hero-sla>
            {copy.slaLead} {SLA_NOTE[lang]}
          </p>
        </div>
      }
    />
  );
}

export function HomeMarketingSections() {
  return (
    <div data-testid="home-marketing">
      <HomeSteps />
      <HomeOptions />
      <HomeCases />
      <HomeProof />
      <HomeFunnel />
    </div>
  );
}
