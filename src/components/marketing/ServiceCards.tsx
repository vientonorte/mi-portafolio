import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "../ui/button";
import { useLocationHash } from "../../lib/use-location-hash";
import { cn } from "../../lib/utils";
import { DeviceMockup } from "../molecules/DeviceMockup";
import { assetUrl } from "./marketing-env";
import { PendingSlot } from "./PendingSlot";
import { GlassCard } from "../ui/glass";
import type { MarketingImage } from "./ResponsiveImage";

export type ServiceCardThumbnail =
  | { kind: "device"; image: MarketingImage; addressBar: string }
  | { kind: "pending"; label: string };

export interface ServiceCardData {
  id: string;
  eyebrow: string;
  title: string;
  /** Mismo trabajo que «Para quién», visible con la tarjeta cerrada. */
  audience?: string;
  forWhom: string;
  includes: string[];
  /** Qué entra en el precio y qué se cotiza aparte. Visible con la tarjeta cerrada. */
  closedScope?: string;
  /** Sin precio = pendiente (p. ej. consultoría UX, decisión Rö 1-oct): no se muestra el bloque «Precio». */
  price?: string;
  priceNote?: string;
  cta: string;
  /** Destino del botón: "#contacto" en /servicios/, "/servicios/#<id>" desde la home. */
  href?: string;
  /** Valor para data-intent (preselección del formulario). */
  intent?: string;
  thumbnail?: ServiceCardThumbnail;
}

/** Textos fijos de la tarjeta (ES por defecto; /en/servicios/ pasa los EN). */
export interface ServiceCardsLabels {
  selected: string;
  detail: string;
  forWhom: string;
  includes: string;
  price: string;
}

export const SERVICE_CARDS_LABELS_ES: ServiceCardsLabels = {
  selected: "Seleccionado",
  detail: "Ver el detalle",
  forWhom: "Para quién",
  includes: "Qué incluye",
  price: "Precio",
};

export interface ServiceCardsProps {
  cards: ServiceCardData[];
  labels?: ServiceCardsLabels;
  /** Canto liquid glass (src/components/ui/glass.tsx); el contenido queda sobre --card sólido. */
  glass?: boolean;
  /** Clase del botón principal (gradiente de marca). */
  ctaClassName?: string;
  onChoose?: (e: MouseEvent<HTMLAnchorElement>, card: ServiceCardData) => void;
  testId?: string;
}

function Thumbnail({ thumb }: { thumb?: ServiceCardThumbnail }): ReactNode {
  if (!thumb) return null;
  if (thumb.kind === "pending") return <PendingSlot variant="thumb" label={thumb.label} />;
  return (
    <DeviceMockup
      variant="browser"
      src={assetUrl(thumb.image.png)}
      alt={thumb.image.alt}
      addressBar={thumb.addressBar}
      fit="cover"
      glow={false}
      loading="lazy"
    />
  );
}

function CardDetail({
  selected,
  forceClosed,
  summary,
  children,
}: {
  selected: boolean;
  forceClosed: boolean;
  summary: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (selected) el.open = true;
    else if (forceClosed) el.open = false;
  }, [selected, forceClosed]);
  return (
    <details
      ref={ref}
      data-detail
      className="group"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      {summary}
      {open ? children : null}
    </details>
  );
}

export function ServiceCards({
  cards,
  ctaClassName,
  onChoose,
  testId = "servicios-cards",
  labels = SERVICE_CARDS_LABELS_ES,
  glass = false,
}: ServiceCardsProps) {
  const hash = useLocationHash();
  const hashSelectsCard = cards.some((card) => card.id === hash);
  return (
    <ol className="relative mt-8 grid list-none gap-6 p-0 lg:grid-cols-3" data-testid={testId}>
      <span
        aria-hidden
        className="pointer-events-none absolute top-8 left-[16%] hidden h-px w-[68%] bg-border lg:block"
      />
      {cards.map((card, index) => {
        const selected = hash === card.id;
        return (
          <li key={card.id} id={card.id} data-card={card.id} className="scroll-mt-[calc(var(--header-height)+0.75rem)]">
            <GlassCard
              as="article"
              glass={glass}
              className={cn(
                "flex h-full flex-col gap-5 rounded-xl border bg-card p-6 text-card-foreground shadow-sm",
                selected ? "border-primary ring-2 ring-primary/40" : "border-border"
              )}
              data-glass={glass ? "true" : undefined}
              aria-labelledby={`${card.id}-title`}
              aria-current={selected ? "true" : undefined}
              data-selected={selected ? "true" : undefined}
            >
              <Thumbnail thumb={card.thumbnail} />
              <div className="space-y-2">
                {selected ? (
                  <p data-selected-label className="text-sm font-semibold text-primary">
                    {labels.selected}
                  </p>
                ) : null}
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
                  {String(index + 1).padStart(2, "0")} · {card.eyebrow}
                </p>
                {card.audience ? (
                  <p
                    data-audience
                    className="border-l-2 border-primary pl-2 text-sm font-semibold leading-snug text-foreground"
                  >
                    {card.audience}
                  </p>
                ) : null}
                <h3 id={`${card.id}-title`} className="text-xl font-bold leading-snug text-foreground">
                  {card.title}
                </h3>
              </div>
              <CardDetail
                selected={selected}
                forceClosed={hashSelectsCard && !selected}
                summary={
                  <summary className="min-h-11 cursor-pointer list-none text-sm font-semibold text-foreground underline underline-offset-4 marker:content-none [&::-webkit-details-marker]:hidden">
                    {labels.detail}
                  </summary>
                }
              >
                <div className="mt-3 space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-foreground">{labels.forWhom}</h4>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{card.forWhom}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-foreground">{labels.includes}</h4>
                    <ul className="mt-2 space-y-2">
                      {card.includes.map((item) => (
                        <li key={item} className="flex gap-2 text-sm leading-relaxed text-foreground">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {card.price && card.priceNote ? (
                    <p className="text-sm text-muted-foreground">{card.priceNote}</p>
                  ) : null}
                </div>
              </CardDetail>
              <div className="mt-auto space-y-4 border-t border-border/60 pt-4">
                {card.closedScope ? (
                  <p className="text-sm text-muted-foreground" data-closed-scope>
                    {card.closedScope}
                  </p>
                ) : null}
                <div
                  className={cn(
                    "flex flex-col gap-4",
                    card.id === "web-pymes" && "sm:flex-row sm:items-end sm:justify-between"
                  )}
                  data-price-cta={card.id}
                >
                  {card.price ? (
                    <div className={cn(card.id === "web-pymes" ? "shrink-0" : "min-w-0")}>
                      <p className="text-sm font-semibold text-foreground">{labels.price}</p>
                      <p
                        className={cn(
                          "font-bold tracking-tight text-foreground",
                          card.id === "web-pymes" ? "whitespace-nowrap text-xl sm:text-2xl" : "text-2xl"
                        )}
                        data-price
                      >
                        {card.price}
                      </p>
                    </div>
                  ) : card.priceNote ? (
                    <p className="text-sm text-muted-foreground" data-price-note>
                      {card.priceNote}
                    </p>
                  ) : null}
                  <Button
                    asChild
                    size="lg"
                    className={cn(
                      ctaClassName,
                      card.id === "web-pymes" ? "w-full sm:w-auto sm:shrink-0 sm:px-3 sm:text-base" : "w-full"
                    )}
                  >
                    <a
                      href={card.href ?? "#contacto"}
                      data-intent={card.intent}
                      aria-describedby={`${card.id}-title`}
                      onClick={onChoose ? (e) => onChoose(e, card) : undefined}
                    >
                      {card.cta}
                    </a>
                  </Button>
                </div>
              </div>
            </GlassCard>
          </li>
        );
      })}
    </ol>
  );
}
