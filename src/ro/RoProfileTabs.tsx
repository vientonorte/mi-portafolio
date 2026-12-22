import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { ExternalLink } from "lucide-react";
import { MARKETING_KPIS_2020 } from "../data/pareti-kpi-2020";
import { useLanguage } from "../lib/LanguageContext";
import { COPYWRITING_PORTFOLIO_URL } from "../lib/site-contact";
import { VIENTO_NORTE_LINKS } from "../lib/viento-norte-links";
import { RO_PUBLIC_FIGMA_LINKS } from "./ro-public-figma";
import { publicAssetHref, RO_UX_TOOL_IMAGES } from "./ro-static-prototypes";
import { RoPrototypeCards } from "./RoPrototypeCards";

const TABS = [
  { id: "prototipos", es: "Prototipos", en: "Prototypes" },
  { id: "ux-tools", es: "UX Tools y Figma", en: "UX Tools and Figma" },
  { id: "copywriting", es: "Copywriting", en: "Copywriting" },
  { id: "kpis", es: "KPIs Marketing", en: "Marketing KPIs" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ro-focus,#9e4f00)]";

function newTabHint(es: boolean) {
  return es ? "(se abre en una pestaña nueva)" : "(opens in a new tab)";
}

function ExternalAnchor({
  href,
  es,
  children,
}: {
  href: string;
  es: boolean;
  children: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center gap-2 text-base font-medium text-primary underline-offset-2 hover:underline ${focusRing}`}
    >
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
      {children}
      <span className="sr-only"> {newTabHint(es)}</span>
    </a>
  );
}

function PrototypesPanel({ language }: { language: "es" | "en" }) {
  return <RoPrototypeCards language={language} />;
}

function UxToolsPanel({ es, language }: { es: boolean; language: "es" | "en" }) {
  return (
    <div className="flex flex-col gap-6">
      <ExternalAnchor href={VIENTO_NORTE_LINKS.uxtools} es={es}>
        {es ? "UX Tools en vientonorte.io" : "UX Tools on vientonorte.io"}
      </ExternalAnchor>
      <ul className="grid list-none gap-3 p-0 sm:grid-cols-2">
        {RO_UX_TOOL_IMAGES.map((item) => (
          <li key={item.id}>
            <a
              href={publicAssetHref(item.publicPath)}
              className={`flex min-h-11 items-center gap-3 rounded-lg border border-border p-2 text-foreground no-underline ${focusRing}`}
            >
              <img
                src={publicAssetHref(item.publicPath)}
                alt=""
                className="h-12 w-16 shrink-0 rounded object-cover"
                width={64}
                height={48}
              />
              <span className="text-sm font-medium">{item.title[language]}</span>
            </a>
          </li>
        ))}
      </ul>
      <ul className="flex list-none flex-col gap-2 p-0">
        {RO_PUBLIC_FIGMA_LINKS.map((item) => (
          <li key={item.id}>
            <ExternalAnchor href={item.href} es={es}>
              {item.label[language]}
            </ExternalAnchor>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CopywritingPanel({ es }: { es: boolean }) {
  return (
    <div className="max-w-prose">
      <p className="text-base leading-relaxed text-muted-foreground">
        {es
          ? "Portafolio de direct-response copywriting."
          : "Direct-response copywriting portfolio."}
      </p>
      <p className="mt-3">
        <ExternalAnchor href={COPYWRITING_PORTFOLIO_URL} es={es}>
          {es ? "Portafolio Copywriting" : "Copywriting Portfolio"}
        </ExternalAnchor>
      </p>
    </div>
  );
}

function KpisPanel({ es, language }: { es: boolean; language: "es" | "en" }) {
  return (
    <div className="flex flex-col gap-8">
      {MARKETING_KPIS_2020.map((brand) => (
        <section key={brand.id} aria-labelledby={`ro-kpi-${brand.id}`}>
          <h3 id={`ro-kpi-${brand.id}`} className="text-lg font-semibold text-foreground">
            {brand.name}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{brand.period[language]}</p>
          {/* Canal a la izquierda, métricas a la derecha: mismas cifras, lectura por filas. */}
          <dl className="mt-3 divide-y divide-border/50 border-y border-border/50 text-sm leading-relaxed">
            {brand.lines.map((line) => {
              const text = line[language];
              const cut = text.indexOf(": ");
              const label = cut > 0 ? text.slice(0, cut) : "";
              const rest = cut > 0 ? text.slice(cut + 2) : text;
              return (
                <div
                  key={line.es}
                  className="grid gap-x-4 gap-y-0.5 py-2 sm:grid-cols-[minmax(0,15rem)_1fr]"
                >
                  {label ? (
                    <dt className="font-semibold text-foreground">{label}</dt>
                  ) : null}
                  <dd className={label ? "text-foreground/90" : "text-foreground/90 sm:col-span-2"}>
                    {rest}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-3">
            <ExternalAnchor href={brand.sourceUrl} es={es}>
              {brand.sourceLabel[language]}
            </ExternalAnchor>
          </p>
        </section>
      ))}
    </div>
  );
}

function PanelBody({ id, es, language }: { id: TabId; es: boolean; language: "es" | "en" }) {
  if (id === "prototipos") return <PrototypesPanel language={language} />;
  if (id === "ux-tools") return <UxToolsPanel es={es} language={language} />;
  if (id === "copywriting") return <CopywritingPanel es={es} />;
  return <KpisPanel es={es} language={language} />;
}

/**
 * «Explora por perfil»: pestañas ARIA en desktop, secciones apiladas en móvil.
 */
export function RoProfileTabs() {
  const { language } = useLanguage();
  const es = language === "es";
  const baseId = useId();
  const [active, setActive] = useState<TabId>("prototipos");
  const [stacked, setStacked] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setStacked(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    const openPrototypes = () => {
      if (window.location.hash === "#prototipos") setActive("prototipos");
    };
    openPrototypes();
    window.addEventListener("hashchange", openPrototypes);
    return () => {
      mq.removeEventListener("change", apply);
      window.removeEventListener("hashchange", openPrototypes);
    };
  }, []);

  const heading = es ? "Explora por perfil" : "Explore by profile";

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((tab) => tab.id === active);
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
      step === "home" ? 0 : step === "end" ? TABS.length - 1 : (index + step + TABS.length) % TABS.length;
    const id = TABS[next].id;
    setActive(id);
    document.getElementById(`${baseId}-tab-${id}`)?.focus();
  };

  return (
    <section id="explora" className="ro-profile-tabs mt-10 scroll-mt-24" aria-labelledby="explora-heading">
      <h2 id="explora-heading" className="text-2xl font-semibold tracking-tight text-foreground">
        {heading}
      </h2>
      {stacked ? (
        <div className="mt-6 flex flex-col gap-10">
          {TABS.map((tab) => (
            <section key={tab.id} aria-labelledby={`${baseId}-stack-${tab.id}`}>
              <p id={`${baseId}-stack-${tab.id}`} className="text-lg font-semibold text-foreground">
                {tab[language]}
              </p>
              <div className="mt-3">
                <PanelBody id={tab.id} es={es} language={language} />
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label={heading}
            className="mt-4 flex flex-wrap gap-2"
            onKeyDown={onTabKeyDown}
          >
            {TABS.map((tab) => {
              const selected = tab.id === active;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`${baseId}-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActive(tab.id)}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${focusRing} ${
                    selected
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-foreground"
                  }`}
                >
                  {tab[language]}
                </button>
              );
            })}
          </div>
          {TABS.map((tab) => {
            const selected = tab.id === active;
            return (
              <div
                key={tab.id}
                role="tabpanel"
                id={`${baseId}-panel-${tab.id}`}
                aria-labelledby={`${baseId}-tab-${tab.id}`}
                hidden={!selected}
                tabIndex={selected ? 0 : undefined}
                className={`mt-6 ${focusRing}`}
              >
                <PanelBody id={tab.id} es={es} language={language} />
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
