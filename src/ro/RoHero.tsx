import { ProfileAvatar } from "../components/atoms/ProfileAvatar";
import { useLanguage } from "../lib/LanguageContext";
import { RO_PROOF_BAR } from "../data/pareti-kpi-2020";

const HERO_TITLE = "UX Lead & Product/AI builder";

const SUBTITLE = {
  es: "Instructor en micro1 · Fundador de Viento Norte. Diseño experiencias de producto con research, sistemas e IA. Antes, UX Lead en SURA Investments.",
  en: "Instructor at micro1 · Founder of Viento Norte. I design product experiences with research, systems, and AI. Previously, UX Lead at SURA Investments.",
} as const;

const CTA = {
  es: { work: "Ver trabajo ↓", contact: "Contacto" },
  en: { work: "View work ↓", contact: "Contact" },
} as const;

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ro-focus,#9e4f00)]";

/**
 * Hero de ro.vientonorte.io. Sin animación de entrada (nada parte en opacity: 0).
 * Jerarquía: nombre (eyebrow) → título → bajada → resultados como lista, no como cards → CTAs.
 * Cada resultado se separa en marca + dato partiendo el texto existente por « · » (sin texto nuevo).
 * El apex no monta este componente.
 */
export function RoHero() {
  const { language } = useLanguage();
  const es = language === "es";
  const cta = CTA[language];
  const proofLabel = es ? "Resultados verificados" : "Verified results";

  return (
    <header id="inicio" className="ro-hero">
      <div id="ro-hero">
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_168px] md:gap-12">
          <div className="min-w-0">
            <div className="flex items-center gap-3 md:block">
              <div
                className="h-14 w-14 shrink-0 overflow-hidden rounded-full ring-1 ring-border/60 md:hidden"
                aria-hidden="true"
              >
                <ProfileAvatar alt="" />
              </div>
              <p className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Rodrigo Gaete
              </p>
            </div>
            <h1
              id="ro-hero-heading"
              className="mt-3 max-w-[20ch] text-balance text-[2rem] font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl"
            >
              {HERO_TITLE}
            </h1>
            <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              {SUBTITLE[language]}
            </p>
            <ul
              className="mt-6 grid list-none gap-3 p-0 sm:grid-cols-3 sm:gap-x-6"
              aria-label={proofLabel}
            >
              {RO_PROOF_BAR[language].map((item) => {
                const [brand, ...rest] = item.split(" · ");
                const detail = rest.join(" · ");
                return (
                  <li
                    key={item}
                    className="border-l-2 border-primary/60 pl-3 text-sm leading-snug text-foreground"
                  >
                    <span className="block text-xs font-semibold uppercase tracking-wide text-primary">
                      {brand}
                    </span>
                    <span className="mt-0.5 block">{detail || item}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href="#explora"
                className={`inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground no-underline ${focusRing}`}
              >
                {cta.work}
              </a>
              <a
                href="#contacto"
                className={`inline-flex min-h-11 items-center justify-center rounded-lg border-2 border-foreground bg-card px-5 text-base font-semibold text-foreground no-underline ${focusRing}`}
              >
                {cta.contact}
              </a>
            </div>
          </div>
          <div className="mx-auto hidden w-full max-w-[168px] md:mx-0 md:block">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl ring-1 ring-border/60">
              <ProfileAvatar
                alt={
                  es ? "Retrato de Rodrigo Gaete" : "Portrait of Rodrigo Gaete"
                }
              />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
