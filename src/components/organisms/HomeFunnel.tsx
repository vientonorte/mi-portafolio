import type { MouseEvent } from "react";
import { ArrowRight, FileText, PackageCheck, Search, type LucideIcon } from "lucide-react";
import { Button } from "../ui/button";
import { GlassCard, GLASS_PRESS_CLASS } from "../ui/glass";
import { cn } from "../../lib/utils";
import { useLanguage } from "../../lib/LanguageContext";
import { trackEvent } from "../../vn-core/analytics/fo-events";
import { serviciosHref } from "../../lib/servicios-links";
import { sitePrivacyHref } from "../../lib/site-nav";
import { staticHref } from "../../lib/static-locale";
import { scrollToSection } from "../../lib/scroll-to-section";
import { LogoWall, SECTION_TITLE_CLASS } from "../marketing";
import { PRIMARY_CTA_CLASS, SERVICIOS_CARDS, WEB_PYMES_DELIVERY, type ServicioCard } from "../../servicios/servicios-content";
import { SERVICIOS_CARDS_EN, WEB_PYMES_DELIVERY_EN } from "../../servicios/servicios-content.en";
import { CONSULTING_PACKAGES } from "../../data/vientonorte-consulting";
import { nosotrosCasos } from "../../nosotros/NosotrosPage";
import {
  CONTACT_RESPONSE_SLA,
  CONTACT_RESPONSE_SLA_EN,
  CONTACT_RESPONSE_SLA_SHORT,
  CONTACT_RESPONSE_SLA_SHORT_EN,
} from "../molecules/PrivacyNotice";

/**
 * Home v2 (PO 4-dic): cada bloque responde una pregunta.
 *   hero (HomeMarketing) → 1·2·3 pasos → tres formas de partir → casos → experiencia de Rö → CTA final.
 * Sin cifras nuevas: plazos y precios se importan de su fuente publicada
 *   - Diagnóstico: CONSULTING_PACKAGES «radar».duration (5–7 días hábiles)
 *   - Propuesta: sin plazo publicado → la línea no trae plazo
 *   - Entrega: WEB_PYMES_DELIVERY (servicios-content, la misma de la tarjeta de /servicios/)
 *   - Precios: SERVICIOS_CARDS / SERVICIOS_CARDS_EN (misma fuente que /servicios/)
 * Casos: nosotrosCasos() (canon: Maraña, Pareti, Teatro Di Popolo). Experiencia de Rö: LogoWall.
 * Ilustraciones: no hay ilustraciones de pasos en el DS VN de Figma → ícono del DS en círculo
 * naranja #FF931E (decorativo, aria-hidden).
 */

type Lang = "es" | "en";

const RADAR = CONSULTING_PACKAGES.find((p) => p.id === "radar");

const STEP_ICONS: LucideIcon[] = [Search, FileText, PackageCheck];

const COPY = {
  es: {
    stepsHeading: "Cómo partimos",
    stepsLead: "Tres pasos y sabes qué viene en cada uno.",
    stepWord: "Paso",
    steps: [
      {
        title: "Diagnóstico",
        text: `Revisamos tu web o tu flujo y te decimos qué arreglar primero, en ${RADAR?.duration.es ?? ""}.`,
      },
      { title: "Propuesta", text: "Recibes por escrito alcance, plazo y precio antes de decidir." },
      {
        title: "Entrega",
        text: `Construimos lo acordado y el dato queda en tu CMS o CRM; una web pyme, en ${WEB_PYMES_DELIVERY}.`,
      },
    ],
    optionsHeading: "Tres formas de partir",
    from: "desde",
    detail: "ver detalle",
    casesHeading: "Casos",
    casesLead: "Trabajos de Viento Norte con nombre.",
    caseCta: "Ver caso",
    newTab: "(se abre en otra pestaña)",
    proofHeading: "Experiencia de Rö",
    proofNote: "Empresas donde Rö trabajó antes de Viento Norte. No son clientes de Viento Norte.",
    finalHeading: "¿Partimos por el diagnóstico?",
    cta: "Pide tu diagnóstico",
    finalNote: `${CONTACT_RESPONSE_SLA}. Sin compromiso: solo pedimos nombre, correo y tu mensaje.`,
    privacyLead: "Detalle en la",
    privacy: "política de privacidad",
  },
  en: {
    stepsHeading: "How we start",
    stepsLead: "Three steps, and you know what comes in each one.",
    stepWord: "Step",
    steps: [
      {
        title: "Diagnosis",
        text: `We review your website or flow and tell you what to fix first, in ${RADAR?.duration.en ?? ""}.`,
      },
      { title: "Proposal", text: "You get scope, timeline and price in writing before you decide." },
      {
        title: "Delivery",
        text: `We build what we agreed and the data stays in your CMS or CRM; a small business website, in ${WEB_PYMES_DELIVERY_EN}.`,
      },
    ],
    optionsHeading: "Three ways to start",
    from: "from",
    detail: "see details",
    casesHeading: "Cases",
    casesLead: "Named Viento Norte work.",
    caseCta: "See case",
    newTab: "(opens in a new tab)",
    proofHeading: "Rö's experience",
    proofNote: "Companies where Rö worked before Viento Norte. They are not Viento Norte clients.",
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

/** Canon de la home: Maraña, Pareti y Teatro Di Popolo (nunca ODH ni F.A.J). */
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
    <Button asChild size="lg" className={cn(PRIMARY_CTA_CLASS, GLASS_PRESS_CLASS, "px-8", className)}>
      <a href="#contacto" data-marketing-cta={ctaId} onClick={(e) => goToHomeContact(e, ctaId)}>
        {COPY[lang].cta}
        <ArrowRight className="ml-2 size-5" aria-hidden />
      </a>
    </Button>
  );
}

const SECTION = "scroll-mt-[calc(var(--header-height)+0.75rem)] bg-background py-12 md:py-16";

export function HomeSteps() {
  const copy = COPY[useLang()];
  return (
    <section id="home-pasos" aria-labelledby="home-pasos-heading" className={cn(SECTION, "border-t border-border/40")}>
      <div className="container mx-auto max-w-6xl px-4">
        <h2 id="home-pasos-heading" className={SECTION_TITLE_CLASS}>
          {copy.stepsHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground">{copy.stepsLead}</p>
        <ol className="m-0 mt-8 grid list-none gap-6 p-0 md:grid-cols-3" data-funnel-list="steps">
          {copy.steps.map((step, i) => {
            const Icon = STEP_ICONS[i];
            return (
              <GlassCard as="li" reveal key={step.title} data-funnel-step={i + 1} className="flex flex-col gap-4 rounded-xl p-6">
                <div className="flex items-center gap-3">
                  {/* Ícono del DS en círculo naranja canon (#FF931E); decorativo. */}
                  <span
                    aria-hidden
                    className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-[#ff931e] text-[#0d1b3d]"
                    data-step-illustration="ds-icon"
                  >
                    <Icon className="size-7" strokeWidth={2.25} />
                  </span>
                  <span aria-hidden className="font-mono text-sm font-bold text-muted-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-foreground">
                  <span className="sr-only">
                    {copy.stepWord} {i + 1}:{" "}
                  </span>
                  {step.title}
                </h3>
                <p className="text-sm text-muted-foreground" data-step-text>
                  {step.text}
                </p>
              </GlassCard>
            );
          })}
        </ol>
      </div>
    </section>
  );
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
              <GlassCard as="li" reveal key={card.id} data-card={card.id} className="flex flex-col gap-3 rounded-xl p-6">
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
            <GlassCard as="li" reveal key={c.id} data-home-case={c.id} className="flex flex-col gap-2 rounded-xl p-6">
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

export function HomeProof() {
  const copy = COPY[useLang()];
  return <LogoWall id="home-logos" heading={copy.proofHeading} note={copy.proofNote} className="border-t border-border/40" />;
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
