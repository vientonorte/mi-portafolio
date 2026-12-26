import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ExternalLink } from "lucide-react";
import { MARKETING_KPIS_2020 } from "../data/pareti-kpi-2020";
import { useLanguage } from "../lib/LanguageContext";
import { scrollToSection } from "../lib/scroll-to-section";
import { COPYWRITING_PORTFOLIO_URL } from "../lib/site-contact";
import { RO_PUBLIC_FIGMA_LINKS } from "./ro-public-figma";
import { publicAssetHref } from "./ro-static-prototypes";
import { RO_UX_TOOLS, RO_UX_TOOLS_REPO } from "./ro-ux-tools";
import { RoPrototypeCards } from "./RoPrototypeCards";

const TABS = [
  { id: "kpis", es: "KPIs Marketing", en: "Marketing KPIs" },
  { id: "prototipos", es: "Prototipos", en: "Prototypes" },
  { id: "ux-tools", es: "UX Tools y Figma", en: "UX Tools and Figma" },
  { id: "copywriting", es: "Copywriting", en: "Copywriting" },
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
      className={`inline-flex min-h-11 max-w-full items-center gap-2 break-words text-base font-medium text-primary underline-offset-2 hover:underline ${focusRing}`}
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
    <div className="ro-ux-tools flex flex-col gap-6">
      <p className="max-w-prose text-base leading-relaxed text-muted-foreground">
        {es
          ? "Instrumentos que construí para research, documentación de flujos, orientación vocacional y cuidado. El código está en el repositorio público."
          : "Tools I built for research, flow documentation, career guidance, and care. The code is in the public repository."}
      </p>
      <p>
        <ExternalAnchor href={RO_UX_TOOLS_REPO} es={es}>
          {es ? "Repositorio UX Tools en GitHub" : "UX Tools repository on GitHub"}
        </ExternalAnchor>
      </p>
      <section aria-labelledby="ro-ux-tools-built">
        <h3 id="ro-ux-tools-built" className="text-lg font-semibold text-foreground">
          {es ? "Herramientas que construí" : "Tools I built"}
        </h3>
        <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
          {RO_UX_TOOLS.map((tool) => (
            <li key={tool.id} className="min-w-0">
              <article className="ro-ux-tool-card flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
                <img
                  src={publicAssetHref(tool.preview)}
                  alt=""
                  width={960}
                  height={540}
                  className="aspect-[16/9] w-full object-cover object-top"
                />
                <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                  <h4 className="text-xl font-semibold tracking-tight text-foreground">
                    {tool.name[language]}
                  </h4>
                  <p className="flex-1 text-sm leading-relaxed text-muted-foreground">
                    {tool.summary[language]}
                  </p>
                  <ExternalAnchor href={tool.href} es={es}>
                    {es ? `Abrir ${tool.name.es}` : `Open ${tool.name.en}`}
                  </ExternalAnchor>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="ro-ux-tools-figma">
        <h3 id="ro-ux-tools-figma" className="text-lg font-semibold text-foreground">
          Figma
        </h3>
        <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
          {RO_PUBLIC_FIGMA_LINKS.map((item) => (
            <li key={item.id}>
              <ExternalAnchor href={item.href} es={es}>
                {item.label[language]}
              </ExternalAnchor>
            </li>
          ))}
        </ul>
      </section>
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

/** Solo desplaza el carrusel horizontal. scrollIntoView también movía la página y tapaba el hero. */
function revealTab(baseId: string, id: TabId) {
  const tab = document.getElementById(`${baseId}-tab-${id}`);
  const list = tab?.closest('[role="tablist"]');
  if (!(tab instanceof HTMLElement) || !(list instanceof HTMLElement)) return;
  const tabRect = tab.getBoundingClientRect();
  const listRect = list.getBoundingClientRect();
  if (tabRect.left < listRect.left) list.scrollLeft -= listRect.left - tabRect.left;
  else if (tabRect.right > listRect.right) list.scrollLeft += tabRect.right - listRect.right;
}

function isPrototypeRailButton(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  const button = target.closest("button");
  if (!button || button.getAttribute("role") === "tab") return false;
  const label = (button.textContent || "").replace(/\s+/g, " ").trim();
  return /(Prototipos|Prototypes)$/.test(label);
}

/**
 * «Explora por perfil»: pestañas ARIA en escritorio y en móvil.
 * KPIs Marketing es la primera y la seleccionada al abrir.
 * `#prototipos` sigue abriendo Prototipos.
 */
export function RoProfileTabs() {
  const { language } = useLanguage();
  const es = language === "es";
  const baseId = useId();
  const [active, setActive] = useState<TabId>("kpis");
  const activeRef = useRef(active);
  activeRef.current = active;
  const pendingPrototypeScroll = useRef(false);

  useEffect(() => {
    const requestPrototypeView = () => {
      if (activeRef.current === "prototipos") {
        scrollToSection("prototipos", "auto");
        return;
      }
      pendingPrototypeScroll.current = true;
      setActive("prototipos");
    };
    const openPrototypes = () => {
      if (window.location.hash !== "#prototipos") return;
      requestPrototypeView();
    };
    const onRailClick = (event: MouseEvent) => {
      if (!isPrototypeRailButton(event.target)) return;
      requestPrototypeView();
    };
    openPrototypes();
    window.addEventListener("hashchange", openPrototypes);
    document.addEventListener("click", onRailClick);
    return () => {
      window.removeEventListener("hashchange", openPrototypes);
      document.removeEventListener("click", onRailClick);
    };
  }, []);

  useEffect(() => {
    revealTab(baseId, active);
    if (active !== "prototipos" || !pendingPrototypeScroll.current) return;
    pendingPrototypeScroll.current = false;
    scrollToSection("prototipos", "auto");
  }, [active, baseId]);

  const heading = es ? "Explora por perfil" : "Explore by profile";

  const selectTab = (id: TabId) => {
    setActive(id);
  };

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
    selectTab(id);
    document.getElementById(`${baseId}-tab-${id}`)?.focus();
  };

  return (
    <section id="explora" className="ro-profile-tabs mt-10 scroll-mt-24" aria-labelledby="explora-heading">
      <h2 id="explora-heading" className="text-2xl font-semibold tracking-tight text-foreground">
        {heading}
      </h2>
      <div
        role="tablist"
        aria-label={heading}
        className="mt-4 flex flex-nowrap gap-2 overflow-x-auto overscroll-x-contain px-1 py-1 -mx-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-x-visible"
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
              onClick={() => selectTab(tab.id)}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold ${focusRing} ${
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
    </section>
  );
}
