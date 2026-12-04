import { useState, type MouseEvent } from "react";
import { Navigation } from "../components/organisms/Navigation";
import Footer from "../components/Footer";
import { Breadcrumbs } from "../components/molecules/Breadcrumbs";
import { DeviceMockup } from "../components/molecules/DeviceMockup";
import { assetUrl, SECTION_TITLE_CLASS } from "../components/marketing";
import { trackEvent } from "../vn-core/analytics/fo-events";
import { cn } from "../lib/utils";
import { homeHref, minimalNavLinks } from "../lib/site-nav";
import { staticHref, staticLanguageSwitch, type StaticLocaleProps } from "../lib/static-locale";
import { GlassCard } from "../components/ui/glass";
import { ServiciosContactForm } from "../servicios/ServiciosContactForm";
import {
  CAMPO_INTENTS,
  CAMPO_SOURCE,
  CONTACT_EMAIL,
  type ServiciosIntentValue,
} from "../servicios/servicios-content";
import { CAMPO_EVENTS, CAMPO_MOCKUP, CAMPO_VIDEO } from "./campo-content";
import { campoCopy, type CampoCopy } from "./campo-copy";
import { CampoIcon, CampoRouteMap } from "./CampoIllustrations";
import { CAMPO_CTA_CLASS, campoCtaEvent } from "./campo-helpers";

const SECTION = "scroll-mt-[calc(var(--header-height)+0.75rem)] py-12 md:py-16";
const H2 = cn(SECTION_TITLE_CLASS, "font-[family-name:var(--font-chillax)]");
const CARD = "rounded-xl p-5";
/** CTA del hero: sobre naranja, botón oscuro (blanco sobre #1B1B1B 16:1). */
const HERO_CTA_CLASS =
  "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[#1B1B1B] bg-[#1B1B1B] px-7 text-lg font-bold text-white transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#1B1B1B]";

/** Crédito de la voz del video (CC BY): junto al video y en el pie. Mismo texto y mismos enlaces en los dos sitios. */
function VoiceCredit({ copy, newTab, className, attr }: { copy: CampoCopy["voiceCredit"]; newTab: string; className: string; attr: string }) {
  return (
    <p className={className} {...{ [attr]: true }}>
      {copy.intro}
      {copy.items.map((item) => (
        <span key={item.href}>
          {" · "}
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            {item.label}
            <span className="sr-only">{newTab}</span>
          </a>
        </span>
      ))}
    </p>
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * /campo/ — landing de Campo para SEO y SEM. Prerenderizada (mismo patrón que /privacidad/ y /nosotros/).
 * El CTA lleva al formulario de esta página, que envía al relay existente (contact.vientonorte.io) con
 * source = "campo" y una intención propia de Campo. No hace falta tocar el worker.
 */
export function CampoPage({ locale = "es" }: StaticLocaleProps = {}) {
  const t = campoCopy(locale);
  const base = import.meta.env.BASE_URL || "/";
  const languageSwitch = staticLanguageSwitch("/campo/", locale, base);
  const navLinks = minimalNavLinks({
    contactHref: "#contacto",
    locale,
    serviciosHref: locale === "en" ? staticHref("/servicios/", "en", base) : undefined,
  });
  const [intent, setIntent] = useState<ServiciosIntentValue>(CAMPO_INTENTS[0]);
  const [announcement, setAnnouncement] = useState("");

  const goToForm = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setIntent(CAMPO_INTENTS[0]);
    setAnnouncement(t.ui.announcement(t.intentLabels[CAMPO_INTENTS[0]] ?? CAMPO_INTENTS[0]));
    const target = document.getElementById("contacto");
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    try {
      history.replaceState(null, "", "#contacto");
    } catch {
      /* ignore */
    }
    target?.querySelector<HTMLInputElement>("input[name='nombre']")?.focus({ preventScroll: true });
  };

  return (
    <>
      <a href="#main" className="skip-link">
        {t.ui.skipLink}
      </a>
      <Navigation staticLinks={navLinks} staticHomeHref={homeHref()} staticLanguageSwitch={languageSwitch} />
      <main
        id="main"
        tabIndex={-1}
        className="overflow-x-clip pt-[var(--header-height)]"
        data-page="campo"
        onClickCapture={(e) => {
          const cta = campoCtaEvent(e.target);
          if (cta) trackEvent(CAMPO_EVENTS.cta, { category: "conversion", label: cta.label, position: cta.position });
        }}
      >
        {/* Hero: naranja VN con texto oscuro (#1B1B1B sobre #FF931E = 7.6:1) */}
        <section
          id="inicio"
          aria-labelledby="campo-heading"
          className="bg-[#FF931E] py-10 text-[#1B1B1B] md:py-16"
          data-section="hero"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <Breadcrumbs
              className="mb-6 [&_a]:text-[#1B1B1B] [&_a]:underline [&_span]:text-[#1B1B1B] [&_svg]:text-[#1B1B1B]"
              links={[{ label: t.ui.breadcrumbHome, href: homeHref() }, { label: t.ui.breadcrumbCurrent, current: true }]}
            />
            <div className="grid items-center gap-8 md:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.14em]">{t.hero.eyebrow}</p>
                <h1
                  id="campo-heading"
                  className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight font-[family-name:var(--font-chillax)] sm:text-5xl"
                >
                  {t.hero.h1}
                </h1>
                <p className="mt-4 text-2xl font-bold leading-snug font-[family-name:var(--font-chillax)]">
                  {t.hero.lead}
                </p>
                <p className="mt-3 max-w-xl text-lg">{t.hero.sub}</p>
                <p className="mt-1 max-w-xl text-lg">{t.hero.audience}</p>
                <p className="mt-3 max-w-xl text-base font-medium">{t.hero.custody}</p>
                <div className="mt-7 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
                  <a
                    href="#contacto"
                    onClick={goToForm}
                    className={HERO_CTA_CLASS}
                    data-campo-cta="hablemos"
                    data-campo-pos="hero"
                  >
                    {t.hero.ctaPrimary}
                  </a>
                  <a
                    href="#privacidad"
                    className="inline-flex min-h-11 items-center justify-center text-base font-bold underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1B1B]"
                    data-campo-cta="privacidad"
                    data-campo-pos="hero"
                  >
                    {t.hero.ctaSecondary}
                  </a>
                </div>
                <p className="mt-5 inline-flex min-h-8 items-center rounded-full border-2 border-[#1B1B1B] px-3 text-sm font-bold">
                  {t.hero.priceChip}
                </p>
              </div>
              <CampoRouteMap className="mx-auto w-full max-w-[22rem] md:max-w-none" />
            </div>
          </div>
        </section>

        {/* Cadena de actores: agencia → investigadores → personas */}
        <section
          id="quien-hace-que"
          aria-labelledby="actores-heading"
          className={cn(SECTION, "bg-[#FFF3E3] text-[#1B1B1B]")}
          data-section="actores"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <h2 id="actores-heading" className={H2.replace("text-foreground", "text-[#1B1B1B]")}>
              {t.actors.heading}
            </h2>
            <p className="mt-2 text-base">{t.actors.intro}</p>
            <ol className="m-0 mt-8 grid list-none gap-4 p-0 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch md:gap-3">
              {t.actors.items.flatMap((actor, i) => {
                const node = (
                  <GlassCard
                    as="li"
                    key={actor.title}
                    className="flex flex-col items-center rounded-xl p-5 text-center text-[#1B1B1B]"
                    // .vn-glass pinta --card; esta banda es crema con texto oscuro, así que el relleno sólido queda blanco (como antes) y gana por estilo en línea.
                    style={{ backgroundColor: "#ffffff" }}
                    data-actor={i + 1}
                  >
                    <span className="relative">
                      <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-[2.5px] border-[#1B1B1B] bg-[#FF931E]">
                        <CampoIcon id={actor.icon} />
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute -right-2 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#1B1B1B] text-xs font-bold text-white"
                      >
                        {i + 1}
                      </span>
                    </span>
                    <h3 className="mt-4 text-lg font-bold">{actor.title}</h3>
                    <p className="mt-1 text-sm">{actor.body}</p>
                  </GlassCard>
                );
                if (i === t.actors.items.length - 1) return [node];
                return [
                  node,
                  <li
                    key={`${actor.title}-flecha`}
                    aria-hidden="true"
                    className="flex items-center justify-center py-1 md:py-0"
                  >
                    <svg viewBox="0 0 40 24" className="h-6 w-10 rotate-90 md:rotate-0" focusable="false">
                      <path
                        d="M2 12h30M24 4l8 8-8 8"
                        fill="none"
                        stroke="#1B1B1B"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray="1 6"
                      />
                    </svg>
                  </li>,
                ];
              })}
            </ol>
          </div>
        </section>

        {/* Sección principal: privacidad */}
        <section
          id="privacidad"
          aria-labelledby="privacidad-heading"
          className={cn(SECTION, "border-t border-border/40 bg-background")}
          data-section="privacidad"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-muted-foreground">{t.ui.privacyEyebrow}</p>
            <h2 id="privacidad-heading" className={cn(H2, "mt-2 sm:text-4xl")}>
              {t.privacy.heading}
            </h2>
            <p className="mt-3 text-xl font-bold text-foreground font-[family-name:var(--font-chillax)]">
              {t.privacy.lead}
            </p>
            <p className="mt-2 text-base text-muted-foreground">{t.privacy.intro}</p>
            <ul className="m-0 mt-8 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {t.privacy.items.map((item, i) => (
                <GlassCard
                  as="li"
                  key={item.title}
                  className={cn(
                    "flex items-start gap-4 rounded-xl p-5",
                    i === 0
                      ? "text-[#1B1B1B] sm:col-span-2 lg:col-span-3"
                      : "text-foreground"
                  )}
                  // La card naranja debe conservar #FF931E: .vn-glass usa background-color: var(--card) y empataría con un bg-* de Tailwind.
                  style={i === 0 ? { backgroundColor: "#FF931E" } : undefined}
                  data-privacidad={item.icon}
                >
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#1B1B1B] bg-white">
                    <CampoIcon id={item.icon} size={32} />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold">{item.title}</h3>
                    <p className={cn("mt-1 text-sm", i !== 0 && "text-muted-foreground")}>{item.body}</p>
                  </div>
                </GlassCard>
              ))}
            </ul>
            <p className="mt-6 text-sm text-muted-foreground" data-campo-roadmap>
              {t.privacy.roadmap}
            </p>
          </div>
        </section>

        <section id="como-funciona" aria-labelledby="como-funciona-heading" className={cn(SECTION, "bg-background")}>
          <div className="container mx-auto max-w-6xl px-4">
            <h2 id="como-funciona-heading" className={H2}>
              {t.steps.heading}
            </h2>
            <p className="mt-2 text-base text-muted-foreground">{t.steps.intro}</p>
            <ol className="m-0 mt-8 grid list-none gap-6 p-0 md:grid-cols-3">
              {t.steps.items.map((step, i) => (
                <GlassCard as="li" key={step.title} className={cn(CARD, "flex flex-col items-center text-center")} data-step={i + 1}>
                  <span className="relative">
                    <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-[2.5px] border-[#1B1B1B] bg-[#FF931E]">
                      <CampoIcon id={step.icon} />
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute -right-2 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#1B1B1B] text-xs font-bold text-white"
                    >
                      {i + 1}
                    </span>
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-foreground">
                    <span className="sr-only">{t.ui.stepPrefix} {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
                </GlassCard>
              ))}
            </ol>
            <p className="mt-6 text-sm text-muted-foreground">{t.steps.note}</p>
          </div>
        </section>

        {/* Pantalla real de la app (Estudios), sin datos de personas. */}
        <section
          id="asi-se-ve"
          aria-labelledby="asi-se-ve-heading"
          className={cn(SECTION, "border-t border-border/40 bg-[#FFF3E3] text-[#1B1B1B]")}
          data-section="mockup"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <div className="grid items-center gap-8 md:grid-cols-[minmax(0,26rem)_auto] md:justify-center md:gap-16">
              <div>
                <h2 id="asi-se-ve-heading" className={H2.replace("text-foreground", "text-[#1B1B1B]")}>
                  {t.ui.mockupHeading}
                </h2>
                <p className="mt-3 max-w-xl text-base">{t.ui.mockupCaption}</p>
              </div>
              <GlassCard className="mx-auto max-w-[240px] rounded-[2.4rem] p-3 md:max-w-[260px]" data-campo-mockup>
                <DeviceMockup
                  variant="phone"
                  src={assetUrl(CAMPO_MOCKUP.src)}
                  alt={t.ui.mockupAlt}
                  glow={false}
                  loading="lazy"
                  className="max-w-none"
                />
              </GlassCard>
            </div>
          </div>
        </section>

        <section
          id="para-quien"
          aria-labelledby="para-quien-heading"
          className={cn(SECTION, "border-t border-border/40 bg-muted/30")}
        >
          <div className="container mx-auto max-w-6xl px-4">
            <h2 id="para-quien-heading" className={H2}>
              {t.audience.heading}
            </h2>
            <ul className="m-0 mt-8 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {t.audience.items.map((item) => (
                <GlassCard as="li" key={item.title} className={CARD} data-audience={item.title}>
                  <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
                </GlassCard>
              ))}
            </ul>
          </div>
        </section>

        {CAMPO_VIDEO && (
          <section
            id="video"
            aria-labelledby="video-heading"
            className={cn(SECTION, "border-t border-border/40 bg-muted/30")}
            data-section="video"
          >
            <div className="container mx-auto max-w-4xl px-4">
              <h2 id="video-heading" className={H2}>
                {t.videoCopy.heading}
              </h2>
              <figure className="m-0 mt-6">
                <video
                  controls
                  playsInline
                  preload="none"
                  poster={assetUrl(CAMPO_VIDEO.poster)}
                  width={CAMPO_VIDEO.width}
                  height={CAMPO_VIDEO.height}
                  aria-label={t.ui.videoAlt}
                  className="h-auto w-full rounded-xl border border-border"
                >
                  <source src={assetUrl(CAMPO_VIDEO.src)} type="video/mp4" />
                  <track kind="subtitles" srcLang="es" label="Español" src={assetUrl(CAMPO_VIDEO.captions.es)} default={locale === "es"} />
                  <track kind="subtitles" srcLang="en" label="English" src={assetUrl(CAMPO_VIDEO.captions.en)} default={locale === "en"} />
                </video>
                <figcaption className="mt-3 text-sm text-muted-foreground">
                  <span className="block">{t.ui.videoNote}</span>
                  <span className="mt-1 block">{t.videoCopy.transcript}</span>
                  <VoiceCredit
                    copy={t.voiceCredit}
                    newTab={t.ui.newTab}
                    attr="data-campo-video-credit"
                    className="mt-2 text-xs text-muted-foreground"
                  />
                </figcaption>
              </figure>
            </div>
          </section>
        )}

        <section id="como-trabajamos" aria-labelledby="como-trabajamos-heading" className={cn(SECTION, "border-t border-border/40 bg-background")}>
          <div className="container mx-auto max-w-6xl px-4">
            <h2 id="como-trabajamos-heading" className={H2}>
              {t.terms.heading}
            </h2>
            <ul className="m-0 mt-8 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {t.terms.items.map((item) => (
                <GlassCard as="li" key={item.title} className={CARD}>
                  <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
                </GlassCard>
              ))}
            </ul>
            <p className="mt-6 text-sm font-medium text-foreground" data-campo-status>
              {t.terms.status}
            </p>
          </div>
        </section>

        <section
          id="contacto"
          aria-labelledby="contacto-heading"
          className={cn(SECTION, "border-t border-border/40 bg-muted/30")}
        >
          <div className="container mx-auto max-w-3xl px-4">
            <h2 id="contacto-heading" className={H2}>
              {t.contact.heading}
            </h2>
            <p className="mt-2 text-base text-muted-foreground">{t.contact.intro}</p>
            {/* Los campos de texto del formulario compartido usan --input: transparent (sin borde visible). Aquí se les da borde #767676 (≥ 3:1) solo en /campo/. */}
            <GlassCard
              className="mt-8 rounded-xl p-5 sm:p-8 [&_input:not([type=radio]):not([type=checkbox])]:border-[#767676] [&_textarea]:border-[#767676]"
              data-campo-form
            >
              <ServiciosContactForm
                intent={intent}
                onIntentChange={setIntent}
                announcement={announcement}
                source={CAMPO_SOURCE}
                intents={CAMPO_INTENTS}
                locale={locale}
                intentLabels={t.intentLabels}
                ctaClassName={CAMPO_CTA_CLASS}
              />
            </GlassCard>
            <p className="mt-6 text-sm text-muted-foreground">
              {t.ui.mailPrompt}{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.ui.mailSubject)}`}
                className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                data-campo-cta="correo"
                data-campo-pos="contacto"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </div>
        </section>
      </main>
      <Footer
        variant="contact-only"
        locale={locale}
        credits={
          <VoiceCredit
            copy={t.voiceCredit}
            newTab={t.ui.newTab}
            attr="data-campo-voice-credit"
            className="mx-auto mt-4 max-w-xl px-4 text-xs leading-relaxed text-[#C8C4BC] [&_a]:hover:text-white [&_a]:focus-visible:ring-offset-[#0A0A0A] [&_a]:focus-visible:ring-[#E8E5DF]"
          />
        }
      />
    </>
  );
}
