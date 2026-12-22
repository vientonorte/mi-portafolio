import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  BarChart3,
  Search,
  Palette,
  TestTube,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { useLanguage } from "../lib/LanguageContext";
import { Badge } from "../components/ui/badge";
import { cn } from "../lib/utils";
import { ROUTES } from "../lib/routes";
import { isRoPortfolioSite } from "../lib/site-contact";
import { apexSpaHref } from "../lib/site-nav";

const CHIPS = {
  es: [
    "Figma",
    "Design systems",
    "Research",
    "Design Thinking",
    "Sprints",
    "WCAG",
    "Handoff",
    "Analytics",
    "Product",
    "Brand UX",
  ],
  en: [
    "Figma",
    "Design systems",
    "Research",
    "Design Thinking",
    "Sprints",
    "WCAG",
    "Handoff",
    "Analytics",
    "Product",
    "Brand UX",
  ],
} as const;

/** 5 macroprocesos = Flujo de Mejora Continua */
const FLOW_PHASES = [
  {
    id: "ux-analytics",
    icon: BarChart3,
    title: { es: "UX Analytics", en: "UX Analytics" },
    blurb: {
      es: "Datos y fricción real antes de diseñar.",
      en: "Real data and friction before design.",
    },
  },
  {
    id: "ux-research",
    icon: Search,
    title: { es: "UX Research", en: "UX Research" },
    blurb: {
      es: "Entrevistas, patrones y contexto de uso.",
      en: "Interviews, patterns, and use context.",
    },
  },
  {
    id: "ux-ui-design",
    icon: Palette,
    title: { es: "UX/UI Design", en: "UX/UI Design" },
    blurb: {
      es: "Ideación, wireframes y prototipos.",
      en: "Ideation, wireframes, and prototypes.",
    },
  },
  {
    id: "ux-testing",
    icon: TestTube,
    title: { es: "UX Testing", en: "UX Testing" },
    blurb: {
      es: "Validación con usuarios antes de build.",
      en: "User validation before build.",
    },
  },
  {
    id: "refinamiento",
    icon: RefreshCw,
    title: { es: "Refinamiento", en: "Refinement" },
    blurb: {
      es: "Iteración post-lanzamiento con métricas.",
      en: "Post-launch iteration with metrics.",
    },
  },
] as const;

/**
 * Solo ro: continuación del bloque de método (ciclo de decisión) dentro de About.
 * El Flujo de Mejora Continua y los chips quedan en un desplegable cerrado: visible queda
 * una sola secuencia (el ciclo de decisión), y el flujo sigue accesible como detalle secundario.
 * Mantiene id="habilidades" (navegación por secciones).
 */
export function RoMethodFlow() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const es = language === "es";
  const chips = CHIPS[language];
  const [activePhase, setActivePhase] = useState<string>("ux-analytics");

  const activeBlurb =
    FLOW_PHASES.find((p) => p.id === activePhase)?.blurb[language] ?? "";

  return (
    <div
      id="habilidades"
      className="mx-auto max-w-3xl scroll-mt-24"
      aria-labelledby="habilidades-heading"
    >
      <details
        id="flujo-mejora-continua"
        className="ro-method-more group mt-6 scroll-mt-24 border-t border-border/40 pt-4 text-foreground"
      >
        <summary
          className={cn(
            "mx-auto flex w-fit cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-primary",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
          )}
        >
          <span id="habilidades-heading">
            {es ? "Flujo de Mejora Continua" : "Continuous Improvement Flow"}
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden
          />
        </summary>
        <div className="mt-4 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            className="mx-auto flex min-w-min items-center justify-center gap-1 px-1 sm:gap-2 md:gap-3"
            role="list"
            aria-label={
              es
                ? "Fases del flujo de mejora continua"
                : "Continuous improvement phases"
            }
          >
            {FLOW_PHASES.map((phase, idx) => {
              const Icon = phase.icon;
              const isActive = activePhase === phase.id;
              return (
                <div
                  key={phase.id}
                  className="flex items-center gap-1 sm:gap-2 md:gap-3"
                  role="listitem"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActivePhase(phase.id);
                      if (isRoPortfolioSite()) {
                        window.location.assign(
                          apexSpaHref(ROUTES.processPhase(phase.id)),
                        );
                        return;
                      }
                      navigate(ROUTES.processPhase(phase.id));
                    }}
                    onMouseEnter={() => setActivePhase(phase.id)}
                    onFocus={() => setActivePhase(phase.id)}
                    className={cn(
                      "flex w-[4.5rem] flex-col items-center gap-2 rounded-xl p-1 transition-transform sm:w-[5.5rem]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      "hover:scale-105 active:scale-95",
                    )}
                    aria-current={isActive ? "step" : undefined}
                    aria-label={
                      es
                        ? `Abrir fase ${phase.title.es}`
                        : `Open ${phase.title.en} phase`
                    }
                  >
                    <span
                      className={cn(
                        "flex h-14 w-14 items-center justify-center rounded-full border-2 transition-colors sm:h-16 sm:w-16",
                        isActive
                          ? "border-primary bg-primary/15 text-primary shadow-[0_0_24px_color-mix(in_srgb,var(--primary)_40%,transparent)]"
                          : "border-primary/40 bg-primary/10 text-primary",
                      )}
                    >
                      <Icon className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden />
                    </span>
                    <span
                      className={cn(
                        "text-center text-[10px] font-medium leading-tight sm:text-xs",
                        isActive ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {phase.title[language]}
                    </span>
                  </button>
                  {idx < FLOW_PHASES.length - 1 && (
                    <ArrowRight
                      className="mb-6 h-4 w-4 shrink-0 text-primary/70 sm:mb-7 sm:h-5 sm:w-5"
                      aria-hidden
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <p
          className="mt-5 min-h-[1.25rem] text-center text-sm text-muted-foreground"
          aria-live="polite"
        >
          {activeBlurb}
        </p>

      <div
        className="mt-5 flex flex-wrap justify-center gap-2"
        role="list"
        aria-label={es ? "Herramientas" : "Tools"}
      >
        {chips.map((chip) => (
          <Badge
            key={chip}
            variant="outline"
            className="border-border/80 px-3 py-1.5 text-sm font-medium"
          >
            {chip}
          </Badge>
        ))}
      </div>
      </details>
    </div>
  );
}
