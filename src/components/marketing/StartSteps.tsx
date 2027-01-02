import { Search, FileText, PackageCheck, type LucideIcon } from "lucide-react";
import { GlassCard } from "../ui/glass";
import { cn } from "../../lib/utils";
import { SECTION_TITLE_CLASS } from "./marketing-env";
import { WEB_PYMES_DELIVERY } from "../../servicios/servicios-content";
import { WEB_PYMES_DELIVERY_EN } from "../../servicios/servicios-content.en";
import { CONSULTING_PACKAGES } from "../../data/vientonorte-consulting";

const RADAR = CONSULTING_PACKAGES.find((p) => p.id === "radar");

const STEP_ICONS: LucideIcon[] = [Search, FileText, PackageCheck];

export function StartSteps({ locale, id = "home-pasos" }: { locale: "es" | "en"; id?: string }) {
  const isEs = locale === "es";

  const stepsHeading = isEs ? "Cómo partimos" : "How we start";
  const stepsLead = isEs ? "Tres pasos y sabes qué viene en cada uno." : "Three steps, and you know what comes in each one.";
  const stepWord = isEs ? "Paso" : "Step";

  const stepsData = [
    {
      title: isEs ? "Diagnóstico" : "Diagnosis",
      text: isEs
        ? `Revisamos tu web o tu flujo y te decimos qué arreglar primero, en ${RADAR?.duration.es ?? ""}.`
        : `We review your website or flow and tell you what to fix first, in ${RADAR?.duration.en ?? ""}.`,
    },
    {
      title: isEs ? "Propuesta" : "Proposal",
      text: isEs ? "Recibes por escrito alcance, plazo y precio antes de decidir." : "You get scope, timeline and price in writing before you decide.",
    },
    {
      title: isEs ? "Entrega" : "Delivery",
      text: isEs
        ? `Construimos lo acordado y el dato queda en tu CMS o CRM; una web pyme, en ${WEB_PYMES_DELIVERY}.`
        : `We build what we agreed and the data stays in your CMS or CRM; a small business website, in ${WEB_PYMES_DELIVERY_EN}.`,
    },
  ];

  const SECTION = "scroll-mt-[calc(var(--header-height)+0.75rem)] bg-background py-12 md:py-16";

  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={cn(SECTION, "border-t border-border/40")}>
      <div className="container mx-auto max-w-6xl px-4">
        <h2 id={`${id}-heading`} className={SECTION_TITLE_CLASS}>
          {stepsHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground">{stepsLead}</p>
        <ol className="m-0 mt-8 grid list-none gap-6 p-0 md:grid-cols-3" data-funnel-list="steps">
          {stepsData.map((step, i) => {
            const Icon = STEP_ICONS[i];
            return (
              <GlassCard as="li" key={step.title} data-funnel-step={i + 1} className="flex flex-col gap-4 rounded-xl p-6">
                <div className="flex items-center gap-3">
                  {/* Ícono del DS en círculo naranja canon (#FF931E); decorativo. */}
                  <span
                    aria-hidden
                    className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-[#ff931e] text-[#0d1b3d]"
                    data-step-illustration="ds-icon"
                  >
                    <Icon className="size-7" strokeWidth={2.25} />
                  </span>
                  <span aria-hidden className="font-mono text-sm font-bold text-muted-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-foreground">
                  <span className="sr-only">
                    {stepWord} {i + 1}:{" "}
                  </span>
                  {step.title}
                </h3>
                <p className="text-sm text-muted-foreground" data-step-text>
                  {step.text}
                </p>
              </GlassCard>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
