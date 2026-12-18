import { useId, useState } from "react";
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
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f00]";

const KIND = {
  proto: { es: "Prototipo navegable", en: "Navigable prototype" },
  file: { es: "Archivo de diseño / discovery", en: "Design file / discovery" },
} as const;

const COPY = {
  es: {
    context: "Contexto",
    role: "Rol",
    approach: "Enfoque y decisiones",
    tryProto: "Probar prototipo aquí",
    tryFile: "Ver embed interactivo",
    close: "Cerrar embed",
    open: "Abrir en Figma",
    account: "Abre sin cuenta.",
    newTab: "(se abre en una pestaña nueva)",
  },
  en: {
    context: "Context",
    role: "Role",
    approach: "Approach and decisions",
    tryProto: "Try the prototype here",
    tryFile: "View interactive embed",
    close: "Close embed",
    open: "Open in Figma",
    account: "Opens without an account.",
    newTab: "(opens in a new tab)",
  },
} as const;

function isCase(item: NavigablePrototype): item is CasePrototype {
  return "context" in item && "role" in item && "approach" in item;
}

function PrototypeCard({
  item,
  language,
  open,
  onToggle,
}: {
  item: CasePrototype;
  language: Language;
  open: boolean;
  onToggle: () => void;
}) {
  const baseId = useId();
  const copy = COPY[language];
  const embedTitle = item.title[language];
  const tryLabel = item.kind === "proto" ? copy.tryProto : copy.tryFile;

  return (
    <article
      className="overflow-hidden rounded-2xl border border-[#4a5568]/30 bg-[#fcfcfc]"
      aria-labelledby={`${baseId}-title`}
      data-prototype-id={item.id}
    >
      {item.preview ? (
        <img
          src={publicAssetHref(item.preview)}
          alt=""
          className="aspect-[16/9] w-full object-cover"
          width={960}
          height={540}
        />
      ) : (
        <div className="flex aspect-[16/9] items-end bg-[#171717] p-4">
          <p className="text-sm font-medium text-[#fcfcfc]">{item.client}</p>
        </div>
      )}
      <div className="flex flex-col gap-4 p-4 sm:p-5">
        <div>
          <p className="text-sm font-medium text-[#4a5568]">{item.client}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[#9e4f00]">
            {KIND[item.kind][language]}
          </p>
          <h3 id={`${baseId}-title`} className="mt-2 text-xl font-semibold tracking-tight text-[#171717]">
            {item.title[language]}
          </h3>
        </div>
        <div className="grid gap-3 text-sm leading-relaxed text-[#171717]">
          <p>
            <span className="font-semibold">{copy.context}. </span>
            {item.context[language]}
          </p>
          <p>
            <span className="font-semibold">{copy.role}. </span>
            {item.role[language]}
          </p>
          <p>
            <span className="font-semibold">{copy.approach}. </span>
            {item.approach[language]}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            className={`inline-flex min-h-11 items-center justify-center rounded-lg bg-[#9e4f00] px-4 text-sm font-semibold text-[#fcfcfc] ${focusRing}`}
            aria-expanded={open}
            aria-controls={`${baseId}-embed`}
            onClick={onToggle}
          >
            {open ? copy.close : tryLabel}
          </button>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-[#171717] px-4 text-sm font-semibold text-[#171717] no-underline ${focusRing}`}
          >
            {copy.open}
            <ExternalLink className="h-4 w-4" aria-hidden />
            <span className="sr-only"> {copy.newTab}</span>
          </a>
        </div>
        <p className="text-sm text-[#4a5568]">{copy.account}</p>
        {open ? (
          <div id={`${baseId}-embed`} className="overflow-hidden rounded-xl border border-[#4a5568]/30">
            <iframe
              src={toFigmaEmbedUrl(item.url, "ro-vientonorte")}
              title={embedTitle}
              className="h-[min(70vh,32rem)] w-full border-0"
              loading="lazy"
              allowFullScreen
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** Fichas de la pestaña Prototipos. La lista llega vacía en el apex. */
export function RoPrototypeCards({ language }: { language: Language }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const cases = NAVIGABLE_PROTOTYPES.filter(isCase);
  if (cases.length === 0) return null;

  return (
    <div id="prototipos" className="flex scroll-mt-24 flex-col gap-6">
      {cases.map((item) => (
        <PrototypeCard
          key={item.id}
          item={item}
          language={language}
          open={openId === item.id}
          onToggle={() => setOpenId((current) => (current === item.id ? null : item.id))}
        />
      ))}
    </div>
  );
}
