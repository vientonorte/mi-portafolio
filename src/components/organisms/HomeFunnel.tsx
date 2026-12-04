import type { MouseEvent } from "react";
import { ArrowRight, FileCheck2, ShieldCheck, UserCheck } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";
import { useLanguage } from "../../lib/LanguageContext";
import { trackEvent } from "../../vn-core/analytics/fo-events";
import { serviciosHref } from "../../lib/servicios-links";
import { sitePrivacyHref } from "../../lib/site-nav";
import { scrollToSection } from "../../lib/scroll-to-section";
import { SECTION_TITLE_CLASS } from "../marketing";
import { PRIMARY_CTA_CLASS } from "../../servicios/servicios-content";
import { CONTACT_RESPONSE_SLA, CONTACT_RESPONSE_SLA_EN } from "../molecules/PrivacyNotice";

/**
 * Embudo comercial de la home (reemplaza a «Experiencias», que vive en
 * /servicios/#experiencias). Prácticas de fintech, sin cifras inventadas:
 *
 *  1. Propuesta de valor en una frase y UN solo CTA primario.
 *  2. Recorrido en 3 pasos numerados (sabes qué viene antes de escribir).
 *  3. Transparencia por adelantado: alcance, plazo y precio por escrito antes de partir.
 *  4. Señales de confianza verificables (entregable definido, privacidad por diseño, autoría).
 *  5. Fricción mínima: el CTA lleva al formulario de contacto de esta misma página.
 *  6. Divulgación progresiva: las dudas viven en <details>, cerradas por defecto.
 *  7. Microcopy tranquilizador junto al botón.
 *
 * Sin testimonios, KPIs, logos de clientes ni precios nuevos: los precios publicados
 * viven en las tarjetas de «Tres formas de partir» y en /servicios/.
 */

const COPY = {
  es: {
    eyebrow: "Cómo partimos",
    heading: "Cuéntanos qué necesitas y partimos en tres pasos",
    lead: "Un solo camino, sin letra chica: sabes qué recibes, cuándo y cuánto cuesta antes de empezar.",
    stepsLabel: "Los tres pasos",
    stepWord: "Paso",
    steps: [
      {
        title: "Diagnóstico",
        text: "Conversamos 30 minutos sobre tu web o el flujo que quieres mejorar.",
      },
      {
        title: "Propuesta con entregable definido",
        text: "Recibes por escrito alcance, plazo y precio. Lo que no entra, se cotiza aparte.",
      },
      {
        title: "Implementación",
        text: "Construimos y entregamos lo acordado, con los ajustes definidos en la propuesta.",
      },
    ],
    trustLabel: "Por qué puedes partir tranquilo",
    trust: [
      {
        title: "Entregable definido al inicio",
        text: "Sabes qué recibes antes de pagar o decidir.",
      },
      {
        title: "Privacidad y seguridad desde el diseño",
        text: "Pedimos solo los datos necesarios y, si es posible, el dato queda en tu CMS o CRM.",
      },
      {
        title: "Autoría clara",
        text: "Quien te atiende es quien diseña y construye.",
      },
    ],
    ctaPrimary: "Cuéntanos tu caso",
    reassurance:
      `Sin compromiso. Solo pedimos nombre, correo y tu mensaje. ${CONTACT_RESPONSE_SLA}.`,
    secondary: "Ver las tres opciones y sus condiciones",
    faqHeading: "Dudas frecuentes",
    faq: [
      {
        q: "¿Qué pasa cuando escribo?",
        a: "Leemos tu mensaje y te respondemos para coordinar la conversación de 30 minutos. No necesitas tener todo claro: basta con contar qué quieres lograr.",
      },
      {
        q: "¿Qué datos piden?",
        a: "Nombre, correo y tu mensaje, solo para responderte.",
      },
      {
        q: "¿Y si no sé cuál de las opciones elegir?",
        a: "Escríbenos igual. En el diagnóstico definimos juntos con cuál partir.",
      },
    ],
    privacyLead: "Detalle en la",
    privacy: "política de privacidad",
  },
  en: {
    eyebrow: "How we start",
    heading: "Tell us what you need and we start in three steps",
    lead: "One clear path, no fine print: you know what you get, when and how much it costs before we begin.",
    stepsLabel: "The three steps",
    stepWord: "Step",
    steps: [
      {
        title: "Diagnosis",
        text: "We talk for 30 minutes about your website or the flow you want to improve.",
      },
      {
        title: "Proposal with a defined deliverable",
        text: "You get scope, timeline and price in writing. Anything outside scope is quoted separately.",
      },
      {
        title: "Implementation",
        text: "We build and deliver what was agreed, with the adjustments defined in the proposal.",
      },
    ],
    trustLabel: "Why you can start with confidence",
    trust: [
      {
        title: "Deliverable defined up front",
        text: "You know what you get before you pay or decide.",
      },
      {
        title: "Privacy and security by design",
        text: "We ask only for the data we need and, where possible, your data stays in your CMS or CRM.",
      },
      {
        title: "Clear authorship",
        text: "The person who talks to you is the one who designs and builds.",
      },
    ],
    ctaPrimary: "Tell us your case",
    reassurance:
      `No commitment. We only ask for your name, email and message. ${CONTACT_RESPONSE_SLA_EN}.`,
    secondary: "See the three options and their terms",
    faqHeading: "Common questions",
    faq: [
      {
        q: "What happens when I write?",
        a: "We read your message and reply to schedule the 30-minute conversation. You don't need everything figured out: tell us what you want to achieve.",
      },
      {
        q: "What data do you ask for?",
        a: "Name, email and your message, only to reply to you.",
      },
      {
        q: "What if I don't know which option to pick?",
        a: "Write to us anyway. In the diagnosis we decide together where to start.",
      },
    ],
    privacyLead: "Details in the",
    privacy: "privacy policy",
  },
} as const;

const TRUST_ICONS = [FileCheck2, ShieldCheck, UserCheck] as const;

function trackCta(ctaId: string, href: string) {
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

/** Lleva al formulario de contacto de esta misma página (worker) y deja el foco dentro. */
function goToContact(e: MouseEvent<HTMLButtonElement>) {
  e.preventDefault();
  trackCta("funnel-primary", "#contacto");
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

export function HomeFunnel() {
  const { language } = useLanguage();
  const copy = COPY[language === "en" ? "en" : "es"];
  const optionsHref = serviciosHref();
  const privacyHref = sitePrivacyHref();

  return (
    <section
      id="home-funnel"
      data-testid="home-funnel"
      data-funnel-steps={copy.steps.length}
      aria-labelledby="home-funnel-heading"
      className="scroll-mt-[calc(var(--header-height)+0.75rem)] border-t border-border/40 bg-background py-12 md:py-16"
    >
      <div className="container mx-auto max-w-6xl px-4">
        <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{copy.eyebrow}</p>
        <h2 id="home-funnel-heading" className={cn(SECTION_TITLE_CLASS, "mt-2 max-w-3xl")}>
          {copy.heading}
        </h2>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">{copy.lead}</p>

        <ol aria-label={copy.stepsLabel} className="mt-10 grid list-none gap-6 p-0 md:grid-cols-3" data-funnel-list="steps">
          {copy.steps.map((step, i) => (
            <li key={step.title} data-funnel-step={i + 1} className="flex gap-4 md:flex-col">
              <span
                aria-hidden
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-background text-base font-bold text-foreground"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  <span className="sr-only">
                    {copy.stepWord} {i + 1}:{" "}
                  </span>
                  {step.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <ul
          aria-label={copy.trustLabel}
          data-funnel-list="trust"
          className="mt-10 grid list-none gap-4 p-0 md:grid-cols-3"
        >
          {copy.trust.map((item, i) => {
            const Icon = TRUST_ICONS[i];
            return (
              <li
                key={item.title}
                data-funnel-trust={i + 1}
                className="flex gap-3 rounded-xl border border-border/60 bg-muted/30 p-4"
              >
                <Icon className="mt-0.5 size-5 shrink-0 text-foreground" aria-hidden />
                <div>
                  <p className="text-sm font-bold text-foreground">{item.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{item.text}</p>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-10 flex flex-col items-start gap-3">
          <Button
            type="button"
            size="lg"
            className={cn(PRIMARY_CTA_CLASS, "px-8")}
            data-marketing-cta="funnel-primary"
            onClick={goToContact}
          >
            {copy.ctaPrimary}
            <ArrowRight className="ml-2 size-5" aria-hidden />
          </Button>
          <p id="home-funnel-reassurance" className="max-w-xl text-sm text-muted-foreground">
            {copy.reassurance}
          </p>
          <a
            href={optionsHref}
            data-marketing-cta="funnel-options"
            onClick={() => trackCta("funnel-options", optionsHref)}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {copy.secondary}
            <ArrowRight className="size-4" aria-hidden />
          </a>
        </div>

        <div className="mt-10 max-w-3xl" role="group" aria-label={copy.faqHeading}>
          <h3 className="text-base font-bold text-foreground">{copy.faqHeading}</h3>
          <div className="mt-3 divide-y divide-border/60 border-y border-border/60">
            {copy.faq.map((item) => (
              <details key={item.q} data-funnel-faq className="group py-1">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-2 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vn-color-focus)] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden className="text-lg leading-none transition-transform group-open:rotate-45 motion-reduce:transition-none motion-reduce:group-open:rotate-0">
                    +
                  </span>
                </summary>
                <p className="pb-3 text-sm text-muted-foreground">
                  {item.a}
                  {item.q === copy.faq[1].q ? (
                    <>
                      {" "}
                      {copy.privacyLead}{" "}
                      <a href={privacyHref} className="font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                        {copy.privacy}
                      </a>
                      .
                    </>
                  ) : null}
                </p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
