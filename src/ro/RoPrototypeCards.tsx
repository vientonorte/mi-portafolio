import { useId, useState, type KeyboardEvent } from "react";
import { ExternalLink } from "lucide-react";
import { toFigmaEmbedUrl } from "../data/figma-embeds";
import { NAVIGABLE_PROTOTYPES, type NavigablePrototype } from "../data/navigable-prototypes";
import type { Language } from "../lib/i18n";
import { publicAssetHref } from "./ro-static-prototypes";

type CasePrototype = NavigablePrototype & {
  preview?: string;
  context: Record<Language, string>;
  role: Record<Language, string>;
  approach: Record<Language, string>;
};

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ro-focus,#9e4f00)]";

const KIND = {
  proto: { es: "Prototipo navegable", en: "Navigable prototype" },
  file: { es: "Archivo de diseño / discovery", en: "Design file / discovery" },
} as const;

const COPY = {
  es: {
    picker: "Elegir proyecto",
    context: "Contexto",
    role: "Rol",
    approach: "Enfoque y decisiones",
    tryProto: "Probar prototipo aquí",
    close: "Cerrar embed",
    open: "Abrir en Figma",
    account: "Abre sin cuenta.",
    fileNote: "Este archivo de diseño se abre en Figma. El visor embebido no está disponible aquí.",
    newTab: "(se abre en una pestaña nueva)",
  },
  en: {
    picker: "Choose a project",
    context: "Context",
    role: "Role",
    approach: "Approach and decisions",
    tryProto: "Try the prototype here",
    close: "Close embed",
    open: "Open in Figma",
    account: "Opens without an account.",
    fileNote: "This design file opens in Figma. The embedded viewer is not available here.",
    newTab: "(opens in a new tab)",
  },
} as const;

const SHORT_LABEL: Record<string, Record<Language, string>> = {
  "sura-ria": { es: "SURA RIA", en: "SURA RIA" },
  "claro-tienda": { es: "Tienda Claro 2021", en: "Claro Store 2021" },
  "claro-portal": { es: "Portal Comercial Claro", en: "Claro Commercial Portal" },
  "valuesite-avem": { es: "Landing AVEM", en: "AVEM landing" },
  "karri-shopper": { es: "Karri Shopper", en: "Karri Shopper" },
  "valuesite-mobile": { es: "Valuesite móvil", en: "Valuesite mobile" },
  "valuesite-ava": { es: "AVA Alertas", en: "AVA Alerts" },
  "valuesite-avex": { es: "AVEX móvil", en: "AVEX mobile" },
};

/** Sin rol con fuente: la línea «Rol» no se muestra (la marca interna no va en la ficha). */
function hasRole(role: string | undefined): boolean {
  const value = (role ?? "").trim();
  return value.length > 0 && !/^NO (DATO|DATA)\.?$/i.test(value);
}

function isCase(item: NavigablePrototype): item is CasePrototype {
  return "context" in item && "role" in item && "approach" in item;
}

function shortLabel(item: CasePrototype, language: Language): string {
  return SHORT_LABEL[item.id]?.[language] ?? item.title[language];
}

/**
 * Visor de un caso a la vez. La lista llega vacía en el apex.
 * Los archivos `/design/` de Claro no montan iframe: el embed devolvía 403.
 */
export function RoPrototypeCards({ language }: { language: Language }) {
  const cases = NAVIGABLE_PROTOTYPES.filter(isCase);
  const [activeId, setActiveId] = useState(cases[0]?.id ?? "");
  const [embedOpen, setEmbedOpen] = useState(false);
  const baseId = useId();
  const copy = COPY[language];
  const active = cases.find((item) => item.id === activeId) ?? cases[0];

  if (!active) return null;

  const canEmbed = active.kind === "proto";
  const embedTitle = active.title[language];

  const selectCase = (id: string) => {
    setActiveId(id);
    setEmbedOpen(false);
    keepPickerBelowHeader();
  };

  /**
   * En móvil el panel cambia de alto al elegir un caso; si el selector queda
   * bajo el header fijo o fuera de vista, se sube hasta dejarlo visible debajo.
   */
  const keepPickerBelowHeader = () => {
    if (typeof window === "undefined") return;
    requestAnimationFrame(() => {
      const viewer = document.getElementById("prototipos");
      const picker = viewer?.querySelector<HTMLElement>('[role="tablist"]');
      if (!viewer || !picker) return;
      // El header fijo puede estar oculto al bajar y reaparecer al subir: se usa su alto, no su posición actual.
      const header = document.querySelector("header");
      const headerBottom =
        header && getComputedStyle(header).position === "fixed" ? header.getBoundingClientRect().height : 0;
      const gap = 12;
      const top = picker.getBoundingClientRect().top;
      const panel = document.getElementById(baseId + "-case");
      const panelBottom = panel ? panel.getBoundingClientRect().bottom : 0;
      if (top < headerBottom + gap || (top > window.innerHeight && panelBottom < 0)) {
        window.scrollBy({ top: top - headerBottom - gap, behavior: "auto" });
      }
    });
  };

  const onPickerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = cases.findIndex((item) => item.id === active.id);
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : event.key === "Home"
            ? "home"
            : event.key === "End"
              ? "end"
              : null;
    if (step === null) return;
    event.preventDefault();
    const next =
      step === "home" ? 0 : step === "end" ? cases.length - 1 : (index + step + cases.length) % cases.length;
    const id = cases[next].id;
    selectCase(id);
    document.getElementById(`${baseId}-pick-${id}`)?.focus();
  };

  return (
    <div id="prototipos" className="flex scroll-mt-[calc(var(--header-height)+0.75rem)] flex-col gap-5" data-prototype-viewer="">
      <div
        role="tablist"
        aria-label={copy.picker}
        className="flex flex-wrap gap-2"
        onKeyDown={onPickerKeyDown}
      >
        {cases.map((item) => {
          const selected = item.id === active.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`${baseId}-pick-${item.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-case`}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectCase(item.id)}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${focusRing} ${
                selected
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground"
              }`}
            >
              {shortLabel(item, language)}
            </button>
          );
        })}
      </div>

      <article
        id={`${baseId}-case`}
        role="tabpanel"
        aria-labelledby={`${baseId}-pick-${active.id}`}
        className="overflow-hidden rounded-2xl border border-border bg-card"
        data-prototype-id={active.id}
      >
        {active.preview ? (
          <img
            src={publicAssetHref(active.preview)}
            alt=""
            className="aspect-[16/9] w-full object-cover"
            width={960}
            height={540}
          />
        ) : (
          <div className="flex aspect-[16/9] items-end bg-foreground p-4">
            <p className="text-sm font-medium text-background">{active.client}</p>
          </div>
        )}
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{active.client}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-primary">
              {KIND[active.kind][language]}
            </p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
              {active.title[language]}
            </h3>
          </div>
          <div className="grid gap-3 text-sm leading-relaxed text-foreground">
            <p>
              <span className="font-semibold">{copy.context}. </span>
              {active.context[language]}
            </p>
            {hasRole(active.role[language]) ? (
              <p>
                <span className="font-semibold">{copy.role}. </span>
                {active.role[language]}
              </p>
            ) : null}
            <p>
              <span className="font-semibold">{copy.approach}. </span>
              {active.approach[language]}
            </p>
          </div>
          {canEmbed ? null : <p className="text-sm text-muted-foreground">{copy.fileNote}</p>}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {canEmbed ? (
              <button
                type="button"
                className={`inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground ${focusRing}`}
                aria-expanded={embedOpen}
                aria-controls={`${baseId}-embed`}
                onClick={() => setEmbedOpen((open) => !open)}
              >
                {embedOpen ? copy.close : copy.tryProto}
              </button>
            ) : null}
            <a
              href={active.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-foreground px-4 text-sm font-semibold text-foreground no-underline ${focusRing}`}
            >
              {copy.open}
              <ExternalLink className="h-4 w-4" aria-hidden />
              <span className="sr-only"> {copy.newTab}</span>
            </a>
          </div>
          <p className="text-sm text-muted-foreground">{copy.account}</p>
          {canEmbed && embedOpen ? (
            <div id={`${baseId}-embed`} className="overflow-hidden rounded-xl border border-border">
              <iframe
                src={toFigmaEmbedUrl(active.url, "ro-vientonorte")}
                title={embedTitle}
                className="h-[min(70vh,32rem)] w-full border-0"
                loading="lazy"
                allowFullScreen
              />
            </div>
          ) : null}
        </div>
      </article>
    </div>
  );
}
