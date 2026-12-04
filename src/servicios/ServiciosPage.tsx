import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { useLocationHash } from "../lib/use-location-hash";
import { recordEntryAnchor } from "../lib/utm";
import { Navigation } from "../components/organisms/Navigation";
import { homeHref, serviciosNavLinks } from "./servicios-nav";
import Footer from "../components/Footer";
import { Button } from "../components/ui/button";
import { ServiciosContactForm } from "./ServiciosContactForm";
import { ServiciosCasos } from "./ServiciosCasos";
import { cn } from "../lib/utils";
import { track } from "../lib/track";
import { ctaClickFromTarget } from "./servicios-cta";
import {
  HeroWithMockup,
  ServiceCards,
  SECTION_TITLE_CLASS,
} from "../components/marketing";
import {
  CONTACT_EMAIL,
  PRIMARY_CTA_CLASS,
  SERVICIOS_CARDS,
  SERVICIOS_HERO,
  SERVICIOS_IMAGES,
  type ServiciosIntent,
  type ServiciosIntentValue,
} from "./servicios-content";
import { CONTACT_RESPONSE_SLA } from "../components/molecules/PrivacyNotice";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function ServiciosPage() {
  const [intent, setIntent] = useState<ServiciosIntentValue>("");
  const [announcement, setAnnouncement] = useState("");
  const hash = useLocationHash();

  useEffect(() => {
    const card = SERVICIOS_CARDS.find((item) => item.id === hash);
    if (!card) return;
    // Preexistente: el ancla /servicios/#<id> rellena el formulario. Fuera de este cambio de SLA.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIntent(card.intent);
    setAnnouncement(`Opción seleccionada en el formulario: ${card.intent}.`);
  }, [hash]);

  const chooseIntent = useCallback((e: MouseEvent<HTMLAnchorElement>, next: ServiciosIntent) => {
    e.preventDefault();
    setIntent(next);
    setAnnouncement(`Opción seleccionada en el formulario: ${next}.`);
    const target = document.getElementById("contacto");
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    try {
      history.replaceState(null, "", "#contacto");
    } catch {
      /* ignore */
    }
    const firstField = target?.querySelector<HTMLInputElement>("input[name='nombre']");
    firstField?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <a href="#main" className="skip-link">
        Ir al contenido principal
      </a>
      <Navigation staticLinks={serviciosNavLinks()} staticHomeHref={homeHref()} staticEnglishHref={homeHref()} />
      <main
        id="main"
        tabIndex={-1}
        className="pt-[var(--header-height)]"
        data-page="servicios"
        onClickCapture={(e) => {
          const cta = ctaClickFromTarget(e.target);
          if (cta) track("cta_click", cta);
        }}
      >
        <HeroWithMockup
          id="inicio"
          headingId="servicios-hero-heading"
          badge={SERVICIOS_HERO.badge}
          eyebrow={SERVICIOS_HERO.eyebrow}
          title={SERVICIOS_HERO.title}
          subtitle={SERVICIOS_HERO.audience}
          desktopImage={SERVICIOS_IMAGES.ejemplo}
          addressBar="ejemplo · tu web"
          caption="Ejemplo · sitio de una pyme"
          actions={
            <>
              <Button asChild size="lg" className={cn(PRIMARY_CTA_CLASS, "px-8")}>
                <a href="#contacto">{SERVICIOS_HERO.ctaPrimary}</a>
              </Button>
              <Button asChild variant="link" className="min-h-[44px] px-0 text-white/75 hover:text-[#E8E5DF]">
                <a href="#opciones">{SERVICIOS_HERO.ctaSecondary}</a>
              </Button>
            </>
          }
        />

        <section
          id="opciones"
          className="scroll-mt-[calc(var(--header-height)+0.75rem)] bg-background py-12 md:py-16"
          aria-labelledby="opciones-heading"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <h2 id="opciones-heading" className={SECTION_TITLE_CLASS}>
              Tres formas de partir
            </h2>
            <p className="mt-2 max-w-2xl text-base text-muted-foreground">
              Estrena tu web, parte gratis revisando un flujo o conversemos un proyecto a tu medida.
            </p>
            <ServiceCards
              cards={SERVICIOS_CARDS}
              ctaClassName={PRIMARY_CTA_CLASS}
              onChoose={(e, card) => {
                // landing_path del lead = /servicios/#<ancla de la tarjeta> (QA 13-oct).
                recordEntryAnchor(`#${card.id}`);
                chooseIntent(e, card.intent as ServiciosIntent);
              }}
            />
          </div>
        </section>

        <ServiciosCasos />

        <section
          id="contacto"
          className="scroll-mt-[calc(var(--header-height)+0.75rem)] border-t border-border/40 bg-muted/30 py-12 md:py-16"
          aria-labelledby="contacto-heading"
        >
          <div className="container mx-auto max-w-3xl px-4">
            <h2 id="contacto-heading" className={SECTION_TITLE_CLASS}>
              Cuéntanos qué necesitas
            </h2>
            <p className="mt-2 text-base text-muted-foreground">
              {CONTACT_RESPONSE_SLA}. Sin compromiso.
            </p>
            <div className="mt-8 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-8">
              <ServiciosContactForm intent={intent} onIntentChange={setIntent} announcement={announcement} />
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              ¿Prefieres el correo? Escríbenos a{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </div>
        </section>
      </main>
      <Footer variant="contact-only" />
    </>
  );
}
