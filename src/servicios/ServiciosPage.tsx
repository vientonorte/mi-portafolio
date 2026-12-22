import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { useLocationHash } from "../lib/use-location-hash";
import { recordEntryAnchor } from "../lib/utm";
import { Navigation } from "../components/organisms/Navigation";
import { homeHref, serviciosNavLinks } from "./servicios-nav";
import Footer from "../components/Footer";
import { Button } from "../components/ui/button";
import { ServiciosContactForm } from "./ServiciosContactForm";
import { ServiciosCasos } from "./ServiciosCasos";
import { CampoVideoPlayer } from "../campo/CampoVideo";
import { CAMPO_VIDEO } from "../campo/campo-content";
import { cn } from "../lib/utils";
import { track } from "../lib/track";
import { ctaClickFromTarget } from "./servicios-cta";
import {
  HeroWithMockup,
  ServiceCards,
  SECTION_TITLE_CLASS,
} from "../components/marketing";
import { minimalNavLinks, siteServiciosHref } from "../lib/site-nav";
import { staticHref, staticLanguageSwitch, type StaticLocaleProps } from "../lib/static-locale";
import {
  CONTACT_EMAIL,
  PRIMARY_CTA_CLASS,
  SERVICIOS_CARDS,
  SERVICIOS_FORM,
  SERVICIOS_HERO,
  SERVICIOS_IMAGES,
  SERVICIOS_UI,
  type ServiciosIntent,
  type ServiciosIntentValue,
} from "./servicios-content";
import { CONTACT_RESPONSE_SLA } from "../components/molecules/PrivacyNotice";
import {
  CONTACT_LEAD_EN,
  SERVICIOS_CARDS_EN,
  SERVICIOS_FORM_EN,
  SERVICIOS_HERO_EN,
  SERVICIOS_IMAGE_ALT_EN,
  SERVICIOS_UI_EN,
} from "./servicios-content.en";

/** Contenido por idioma (misma forma en servicios-content.ts y servicios-content.en.ts). */
function serviciosLocaleContent(locale: "es" | "en") {
  if (locale === "en") {
    return { hero: SERVICIOS_HERO_EN, cards: SERVICIOS_CARDS_EN, ui: SERVICIOS_UI_EN, contactLead: CONTACT_LEAD_EN };
  }
  return {
    hero: SERVICIOS_HERO,
    cards: SERVICIOS_CARDS,
    ui: SERVICIOS_UI,
    contactLead: `${CONTACT_RESPONSE_SLA}. ${SERVICIOS_UI.contactLead}`,
  };
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function ServiciosPage({ locale = "es" }: StaticLocaleProps = {}) {
  const content = serviciosLocaleContent(locale);
  const { hero, cards, ui } = content;
  const intentLabels = (locale === "en" ? SERVICIOS_FORM_EN : SERVICIOS_FORM).intentLabels;
  const base = import.meta.env.BASE_URL || "/";
  const languageSwitch = staticLanguageSwitch("/servicios/", locale, base);
  const navLinks =
    locale === "en"
      ? minimalNavLinks({
          contactHref: `${staticHref("/servicios/", "en", base)}#contacto`,
          locale: "en",
          serviciosHref: staticHref("/servicios/", "en", base),
        })
      : serviciosNavLinks();
  const [intent, setIntent] = useState<ServiciosIntentValue>("");
  const [announcement, setAnnouncement] = useState("");
  const hash = useLocationHash();

  useEffect(() => {
    const card = cards.find((item) => item.id === hash);
    if (!card) return;
    // Preexistente: el ancla /servicios/#<id> rellena el formulario. Fuera de este cambio de SLA.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIntent(card.intent);
    setAnnouncement(ui.selectedAnnouncement(intentLabels[card.intent]));
  }, [hash, cards, ui, intentLabels]);

  const chooseIntent = useCallback((e: MouseEvent<HTMLAnchorElement>, next: ServiciosIntent) => {
    e.preventDefault();
    setIntent(next);
    setAnnouncement(ui.selectedAnnouncement(intentLabels[next]));
    const target = document.getElementById("contacto");
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    try {
      history.replaceState(null, "", "#contacto");
    } catch {
      /* ignore */
    }
    const firstField = target?.querySelector<HTMLInputElement>("input[name='nombre']");
    firstField?.focus({ preventScroll: true });
  }, [ui, intentLabels]);

  return (
    <>
      <a href="#main" className="skip-link">
        {ui.skipLink}
      </a>
      <Navigation
        staticLinks={navLinks}
        staticHomeHref={homeHref()}
        staticEnglishHref={homeHref()}
        staticLanguageSwitch={languageSwitch}
      />
      <main
        id="main"
        tabIndex={-1}
        className="pt-[var(--header-height)]"
        data-page="servicios"
        data-locale={locale}
        onClickCapture={(e) => {
          const cta = ctaClickFromTarget(e.target);
          if (cta) track("cta_click", cta);
        }}
      >
        <HeroWithMockup
          id="inicio"
          headingId="servicios-hero-heading"
          badge={hero.badge}
          offer={"offer" in hero ? hero.offer : undefined}
          eyebrow={hero.eyebrow}
          title={hero.title}
          subtitle={hero.audience}
          desktopImage={
            locale === "en"
              ? { ...SERVICIOS_IMAGES.ejemplo, alt: SERVICIOS_IMAGE_ALT_EN.ejemplo }
              : SERVICIOS_IMAGES.ejemplo
          }
          addressBar={ui.heroAddressBar}
          caption={ui.heroImageCaption}
          actions={
            <>
              <Button asChild size="lg" className={cn(PRIMARY_CTA_CLASS, "px-8")}>
                <a href="#contacto">{hero.ctaPrimary}</a>
              </Button>
              <Button asChild variant="link" className="min-h-[44px] px-0 text-white/75 hover:text-[#E8E5DF]">
                <a href="#opciones">{hero.ctaSecondary}</a>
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
              {ui.optionsHeading}
            </h2>
            <p className="mt-2 max-w-2xl text-base text-muted-foreground">{ui.optionsLead}</p>
            <ServiceCards
              cards={cards}
              labels={ui.cards}
              glass
              ctaClassName={PRIMARY_CTA_CLASS}
              onChoose={(e, card) => {
                // landing_path del lead = /servicios/#<ancla de la tarjeta> (QA 13-oct).
                recordEntryAnchor(`#${card.id}`);
                chooseIntent(e, card.intent as ServiciosIntent);
              }}
            />
          </div>
        </section>

        <section
          id="agencia-ux"
          className="scroll-mt-[calc(var(--header-height)+0.75rem)] border-t border-border/40 bg-background py-12 md:py-16"
          aria-labelledby="agencia-ux-heading"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <h2 id="agencia-ux-heading" className={SECTION_TITLE_CLASS}>
              {ui.agencyHeading}
            </h2>
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted-foreground">{ui.agencyBody}</p>
          </div>
        </section>

        {/* Experiencias (casos con fichas en español) solo en ES. */}
        {locale === "es" ? <ServiciosCasos /> : null}

        {CAMPO_VIDEO ? (
          <section
            id="campo-video"
            className="scroll-mt-[calc(var(--header-height)+0.75rem)] border-t border-border/40 bg-muted/30 py-12 md:py-16"
            aria-labelledby="campo-video-heading"
          >
            <div className="container mx-auto max-w-4xl px-4">
              <h2 id="campo-video-heading" className={SECTION_TITLE_CLASS}>
                {ui.campoHeading}
              </h2>
              <figure className="m-0 mt-6">
                <CampoVideoPlayer
                  video={CAMPO_VIDEO}
                  locale={locale}
                  label={ui.campoVideoLabel}
                  className="h-auto w-full rounded-xl border border-border"
                />
                <figcaption className="mt-3 text-sm text-muted-foreground">{ui.campoTranscript}</figcaption>
              </figure>
            </div>
          </section>
        ) : null}

        <section
          id="contacto"
          className="scroll-mt-[calc(var(--header-height)+0.75rem)] border-t border-border/40 bg-muted/30 py-12 md:py-16"
          aria-labelledby="contacto-heading"
        >
          <div className="container mx-auto max-w-3xl px-4">
            <h2 id="contacto-heading" className={SECTION_TITLE_CLASS}>
              {ui.contactHeading}
            </h2>
            <p className="mt-2 text-base text-muted-foreground">{content.contactLead}</p>
            <div className="mt-8 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-8">
              <ServiciosContactForm
                intent={intent}
                onIntentChange={setIntent}
                announcement={announcement}
                locale={locale}
              />
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              {ui.emailLead}{" "}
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
      <Footer variant="contact-only" locale={locale} />
    </>
  );
}
