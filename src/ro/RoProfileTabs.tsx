import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { ExternalLink } from "lucide-react";
import { FIGMA_ASSETS, isFigmaLinkOut } from "../data/figma-assets-ssot";
import { FIGJAM_UX_TESTING_CRITICA } from "../data/figma-embeds";
import { MARKETING_KPIS_2020 } from "../data/pareti-kpi-2020";
import { useLanguage } from "../lib/LanguageContext";
import { COPYWRITING_PORTFOLIO_URL } from "../lib/site-contact";
import { VIENTO_NORTE_LINKS } from "../lib/viento-norte-links";
import {
  publicAssetHref,
  RO_STATIC_PROTOTYPES,
  RO_UX_TOOL_IMAGES,
} from "./ro-static-prototypes";

const TABS = [
  { id: "prototipos", es: "Prototipos", en: "Prototypes" },
  { id: "ux-tools", es: "UX Tools y Figma", en: "UX Tools and Figma" },
  { id: "copywriting", es: "Copywriting", en: "Copywriting" },
  { id: "kpis", es: "KPIs Marketing", en: "Marketing KPIs" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f00]";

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
      className={`inline-flex min-h-11 items-center gap-2 text-base font-medium text-[#9e4f00] underline-offset-2 hover:underline ${focusRing}`}
    >
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
      {children}
      <span className="sr-only"> {newTabHint(es)}</span>
    </a>
  );
}

function PrototypesPanel({ es }: { es: boolean }) {
  return (
    <ul className="grid list-none gap-4 p-0 sm:grid-cols-3">
      {RO_STATIC_PROTOTYPES.map((item) => (
        <li key={item.id} className="min-w-0">
          <a
            href={publicAssetHref(item.publicPath)}
            className={`flex h-full min-h-11 flex-col gap-2 rounded-xl border border-[#4a5568]/30 bg-[#fcfcfc] p-3 text-[#171717] no-underline ${focusRing}`}
          >
            <img
              src={publicAssetHref(item.publicPath)}
              alt=""
              className="aspect-[4/3] w-full rounded-lg object-cover"
              width={480}
              height={360}
            />
            <span className="text-sm font-semibold">{item.title[es ? "es" : "en"]}</span>
            {item.note ? (
              <span className="text-sm leading-snug text-[#4a5568]">{item.note[es ? "es" : "en"]}</span>
            ) : null}
          </a>
        </li>
      ))}
    </ul>
  );
}

function UxToolsPanel({ es, language }: { es: boolean; language: "es" | "en" }) {
  const figmaFiles = FIGMA_ASSETS.filter(
    (asset) => asset.category === "vn" && isFigmaLinkOut(asset) && Boolean(asset.url)
  );
  return (
    <div className="flex flex-col gap-6">
      <ExternalAnchor href={VIENTO_NORTE_LINKS.uxtools} es={es}>
        {es ? "UX Tools en vientonorte.io" : "UX Tools on vientonorte.io"}
      </ExternalAnchor>
      <ExternalAnchor href={FIGJAM_UX_TESTING_CRITICA.shareUrl} es={es}>
        {FIGJAM_UX_TESTING_CRITICA.copy[language].title}
      </ExternalAnchor>
      <ul className="grid list-none gap-3 p-0 sm:grid-cols-2">
        {RO_UX_TOOL_IMAGES.map((item) => (
          <li key={item.id}>
            <a
              href={publicAssetHref(item.publicPath)}
              className={`flex min-h-11 items-center gap-3 rounded-lg border border-[#4a5568]/30 p-2 text-[#171717] no-underline ${focusRing}`}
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
        {figmaFiles.map((asset) => (
          <li key={asset.id}>
            <ExternalAnchor href={asset.url as string} es={es}>
              {asset.name[language]}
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
      <p className="text-base leading-relaxed text-[#4a5568]">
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
          <h3 id={`ro-kpi-${brand.id}`} className="text-lg font-semibold text-[#171717]">
            {brand.name}
          </h3>
          <p className="mt-1 text-sm text-[#4a5568]">{brand.period[language]}</p>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-[#171717]">
            {brand.lines.map((line) => (
              <li key={line.es}>{line[language]}</li>
            ))}
          </ul>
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
  if (id === "prototipos") return <PrototypesPanel es={es} />;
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
    return () => mq.removeEventListener("change", apply);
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
      <h2 id="explora-heading" className="text-2xl font-semibold tracking-tight text-[#171717]">
        {heading}
      </h2>
      {stacked ? (
        <div className="mt-6 flex flex-col gap-10">
          {TABS.map((tab) => (
            <section key={tab.id} aria-labelledby={`${baseId}-stack-${tab.id}`}>
              <p id={`${baseId}-stack-${tab.id}`} className="text-lg font-semibold text-[#171717]">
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
                      ? "bg-[#9e4f00] text-[#fcfcfc]"
                      : "border border-[#4a5568]/40 bg-[#fcfcfc] text-[#171717]"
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
