import type { MouseEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { GlassCard } from "../ui/glass";
import { cn } from "../../lib/utils";
import { useLanguage } from "../../lib/LanguageContext";
import { trackEvent } from "../../vn-core/analytics/fo-events";
import { serviciosHref } from "../../lib/servicios-links";
import { sitePrivacyHref } from "../../lib/site-nav";
import { staticHref } from "../../lib/static-locale";
import { scrollToSection } from "../../lib/scroll-to-section";
import { SECTION_TITLE_CLASS } from "../marketing";
import { StartSteps } from "../marketing/StartSteps";
import { PRIMARY_CTA_CLASS, SERVICIOS_CARDS, type ServicioCard } from "../../servicios/servicios-content";
import { SERVICIOS_CARDS_EN } from "../../servicios/servicios-content.en";
import { nosotrosCasos } from "../../nosotros/NosotrosPage";
import {
  CONTACT_RESPONSE_SLA,
  CONTACT_RESPONSE_SLA_EN,
  CONTACT_RESPONSE_SLA_SHORT,
  CONTACT_RESPONSE_SLA_SHORT_EN,
} from "../molecules/PrivacyNotice";

/**
 * Home v2 (PO 4-dic): cada bloque responde una pregunta.
 *   hero (HomeMarketing) → 1·2·3 pasos → tres formas de partir → casos → CTA final. Sin «Experiencia de Rö» (Rö 11-dic).
 * Sin cifras nuevas: plazos y precios se importan de su fuente publicada
 *   - Diagnóstico: CONSULTING_PACKAGES «radar».duration (5–7 días hábiles)
 *   - Propuesta: sin plazo publicado → la línea no trae plazo
 *   - Entrega: WEB_PYMES_DELIVERY (servicios-content, la misma de la tarjeta de /servicios/)
 *   - Precios: SERVICIOS_CARDS / SERVICIOS_CARDS_EN (misma fuente que /servicios/)
 * Casos: nosotrosCasos() (canon: Maraña, Pareti, Teatro Di Popolo).
 * Ilustraciones: no hay ilustraciones de pasos en el DS VN de Figma → ícono del DS en círculo
 * naranja #FF931E (decorativo, aria-hidden).
 */

type Lang = "es" | "en";

const COPY = {
  es: {
    optionsHeading: "Tres formas de partir",
    from: "desde",
    detail: "ver detalle",
    casesHeading: "Casos",
    casesLead: "Trabajos de Viento Norte con nombre.",
    caseCta: "Ver caso",
    newTab: "(se abre en otra pestaña)",
    finalHeading: "¿Partimos por el diagnóstico?",
    cta: "Pide tu diagnóstico",
    finalNote: `${CONTACT_RESPONSE_SLA}. Sin compromiso: solo pedimos nombre, correo y tu mensaje.`,
    privacyLead: "Detalle en la",
    privacy: "política de privacidad",
  },
  en: {
    optionsHeading: "Three ways to start",
    from: "from",
    detail: "see details",
    casesHeading: "Cases",
    casesLead: "Named Viento Norte work.",
    caseCta: "See case",
    newTab: "(opens in a new tab)",
    finalHeading: "Shall we start with the diagnosis?",
    cta: "Request your diagnosis",
    finalNote: `${CONTACT_RESPONSE_SLA_EN}. No commitment: we only ask for your name, email and message.`,
    privacyLead: "Details in the",
    privacy: "privacy policy",
  },
} as const;

/** Bodies EN de los casos canon (el ES viene de nosotrosCasos()). */
const CASE_BODY_EN: Record<string, string> = {
  marana: "UX/UI design of digital solutions: e-commerce, CMS and marketing plans.",
  pareti: "Digital marketing: SEO/SEM, audience monitoring and branding.",
  "teatro-di-popolo": "Photo and audiovisual record for the company.",
};

/** Canon de la home: Maraña, Pareti y Teatro Di Popolo. */
export const HOME_CASE_IDS = ["marana", "pareti", "teatro-di-popolo"] as const;

export const SLA_NOTE = { es: CONTACT_RESPONSE_SLA_SHORT, en: CONTACT_RESPONSE_SLA_SHORT_EN } as const;

export const HOME_CTA_LABEL = { es: COPY.es.cta, en: COPY.en.cta } as const;

function useLang(): Lang {
  const { language } = useLanguage();
  return language === "en" ? "en" : "es";
}

export function trackHomeCta(ctaId: string, href: string) {
  trackEvent("home_servicios_cta", {
    category: "engagement",
    surface: "home-marketing",
    cta_id: ctaId,
    link_url: href,
  });
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Lleva al formulario de contacto de la home y deja el foco dentro. */
export function goToHomeContact(e: MouseEvent<HTMLElement>, ctaId: string) {
  e.preventDefault();
  trackHomeCta(ctaId, "#contacto");
  scrollToSection("contacto", prefersReducedMotion() ? "auto" : "smooth");
  const target = document.getElementById("contacto");
  const field = target?.querySelector<HTMLElement>("input[name='name']");
  const heading = target?.querySelector<HTMLElement>("#contact-heading");
  if (field) {
    field.focus({ preventScroll: true });
  } else if (heading) {
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }
}

/** Botón único del embudo: «Pide tu diagnóstico» → #contacto. Mismo en el hero y al final. */
export function HomeDiagnosisCta({ ctaId, className }: { ctaId: string; className?: string }) {
  const lang = useLang();
  return (
    <Button asChild size="lg" className={cn(PRIMARY_CTA_CLASS, "px-8", className)}>
      <a href="#contacto" data-marketing-cta={ctaId} onClick={(e) => goToHomeContact(e, ctaId)}>
        {COPY[lang].cta}
        <ArrowRight className="ml-2 size-5" aria-hidden />
      </a>
    </Button>
  );
}

const SECTION = "scroll-mt-[calc(var(--header-height)+0.75rem)] bg-background py-12 md:py-16";

export function HomeSteps() {
  return <StartSteps locale={useLang()} />;
}

function optionHref(lang: Lang, id: string): string {
  if (lang === "en") return `${staticHref("/servicios/", "en", import.meta.env.BASE_URL || "/")}#${id}`;
  return serviciosHref(id);
}

/** Precio «desde» de la misma fuente que /servicios/. Sin precio → la nota publicada. */
export function optionPriceLine(card: ServicioCard, from: string): string {
  if (!card.price) return card.priceNote ?? "";
  if (!/\d/.test(card.price)) return card.price;
  return `${from} ${card.price}`;
}

export function HomeOptions() {
  const lang = useLang();
  const copy = COPY[lang];
  const cards = lang === "en" ? SERVICIOS_CARDS_EN : SERVICIOS_CARDS;
  return (
    <section id="home-servicios" aria-labelledby="home-servicios-heading" className={cn(SECTION, "bg-muted/30")}>
      <div className="container mx-auto max-w-6xl px-4">
        <h2 id="home-servicios-heading" className={SECTION_TITLE_CLASS}>
          {copy.optionsHeading}
        </h2>
        <ul className="m-0 mt-8 grid list-none gap-6 p-0 md:grid-cols-3" data-testid="home-servicios-cards">
          {cards.map((card) => {
            const href = optionHref(lang, card.id);
            return (
              <GlassCard as="li" key={card.id} data-card={card.id} className="flex flex-col gap-3 rounded-xl p-6">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">{card.eyebrow}</p>
                <h3 className="text-xl font-bold leading-snug text-foreground">{card.title}</h3>
                <p className="text-lg font-bold text-foreground" data-price>
                  {optionPriceLine(card, copy.from)}
                </p>
                <a
                  href={href}
                  data-marketing-cta={`card-${card.id}`}
                  onClick={() => trackHomeCta(`card-${card.id}`, href)}
                  className="mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {copy.detail}
                  <span className="sr-only">: {card.title}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </a>
              </GlassCard>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function HomeCases() {
  const lang = useLang();
  const copy = COPY[lang];
  const cases = nosotrosCasos().filter((c) => (HOME_CASE_IDS as readonly string[]).includes(c.id));
  return (
    <section id="home-casos" aria-labelledby="home-casos-heading" className={SECTION}>
      <div className="container mx-auto max-w-6xl px-4">
        <h2 id="home-casos-heading" className={SECTION_TITLE_CLASS}>
          {copy.casesHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground">{copy.casesLead}</p>
        <ul className="m-0 mt-8 grid list-none gap-6 p-0 md:grid-cols-3" data-home-cases>
          {cases.map((c) => (
            <GlassCard as="li" key={c.id} data-home-case={c.id} className="flex flex-col gap-2 rounded-xl p-6">
              <h3 className="text-lg font-bold text-foreground">{c.name}</h3>
              <p className="text-sm text-muted-foreground">{lang === "en" ? CASE_BODY_EN[c.id] : c.body}</p>
              <a
                href={c.href}
                {...(c.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                data-marketing-cta={`case-${c.id}`}
                onClick={() => trackHomeCta(`case-${c.id}`, c.href)}
                className="mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {copy.caseCta}
                <span className="sr-only">
                  : {c.name}
                  {c.external ? ` ${copy.newTab}` : ""}
                </span>
                <ArrowRight className="size-4" aria-hidden />
              </a>
            </GlassCard>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** CTA final (mismo botón que el hero), justo antes del formulario #contacto. */
export function HomeFunnel() {
  const lang = useLang();
  const copy = COPY[lang];
  return (
    <section
      id="home-funnel"
      data-testid="home-funnel"
      aria-labelledby="home-funnel-heading"
      className={cn(SECTION, "border-t border-border/40")}
    >
      <div className="container mx-auto flex max-w-3xl flex-col items-start gap-4 px-4">
        <h2 id="home-funnel-heading" className={SECTION_TITLE_CLASS}>
          {copy.finalHeading}
        </h2>
        <HomeDiagnosisCta ctaId="funnel-primary" />
        <p id="home-funnel-reassurance" className="max-w-xl text-sm text-muted-foreground">
          {copy.finalNote} {copy.privacyLead}{" "}
          <a
            href={sitePrivacyHref()}
            className="font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {copy.privacy}
          </a>
          .
        </p>
      </div>
    </section>
  );
}
