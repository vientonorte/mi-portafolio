import { History } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { PageSection } from "../layout/PageSection";
import { SectionHeader } from "../molecules/SectionHeader";
import { ResponsiveImage } from "../atoms/ResponsiveImage";
import { useLanguage } from "../../lib/LanguageContext";
import { CAREER_PROTOTYPES, careerPrototypeSrc, type CareerPrototypeShot } from "../../data/career-prototypes";

/**
 * Prototipos de trayectoria: trabajo anterior a Viento Norte (empleos y encargos).
 * Solo capturas (sin enlaces ni embeds de Figma de clientes); ver src/data/career-prototypes.ts.
 * Imágenes planas: sin lightbox, la captura abre el archivo en una pestaña nueva.
 */
export function CareerPrototypes() {
  const { language } = useLanguage();
  const es = language === "es";

  return (
    <PageSection
      id="prototipos-carrera"
      padding="compact"
      width="wide"
      aria-labelledby="prototipos-carrera-heading"
    >
      <SectionHeader
        badge={es ? "Antes de Viento Norte" : "Before Viento Norte"}
        badgeIcon={History}
        titleId="prototipos-carrera-heading"
        title={es ? "Prototipos de trayectoria" : "Career prototypes"}
        description={
          es
            ? "Capturas de prototipos de empleos y encargos anteriores a Viento Norte. Sin enlaces a archivos de clientes."
            : "Screenshots of prototypes from jobs and commissions before Viento Norte. No links to client files."
        }
      />

      <ul
        className="grid gap-6 md:grid-cols-2"
        role="list"
        aria-label={es ? "Prototipos de trayectoria" : "Career prototypes"}
      >
        {CAREER_PROTOTYPES.map((item) => (
          <li key={item.id} className="min-w-0" data-career-prototype={item.id}>
            <Card className="flex h-full flex-col overflow-hidden border-[color:var(--logo-surface-border)] bg-surface-matte-elevated shadow-none">
              <CardHeader className="space-y-2 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                    {item.org[language]}
                  </Badge>
                  {item.year ? (
                    <span className="text-xs font-medium text-muted-foreground">{item.year[language]}</span>
                  ) : null}
                </div>
                <CardTitle className="text-base font-semibold leading-snug sm:text-lg">
                  {item.project[language]}
                </CardTitle>
                {item.role ? (
                  <p className="text-xs text-muted-foreground">
                    <span className="sr-only">{es ? "Rol: " : "Role: "}</span>
                    {item.role[language]}
                  </p>
                ) : null}
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4 pt-0">
                <p className="text-sm text-muted-foreground">{item.description[language]}</p>
                <div className="mt-auto flex flex-wrap items-start gap-3">
                  {item.shots.map((shot) => (
                    <Shot key={shot.file} shot={shot} language={language} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

function Shot({ shot, language }: { shot: CareerPrototypeShot; language: "es" | "en" }) {
  const src = careerPrototypeSrc(shot.file);
  const landscape = shot.width >= shot.height;
  return (
    <figure
      className={landscape ? "m-0 w-full" : "m-0 h-80 max-w-full"}
      style={{ aspectRatio: `${shot.width} / ${shot.height}` }}
    >
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className="block h-full w-full overflow-hidden rounded-md border border-[color:var(--logo-surface-border)] focus-visible:outline focus-visible:outline-2"
      >
        <ResponsiveImage
          src={src}
          alt={shot.alt[language]}
          fit="contain"
          aspectRatio={`${shot.width} / ${shot.height}`}
          width={shot.width}
          height={shot.height}
          sizes={landscape ? "(max-width: 768px) 100vw, 50vw" : "200px"}
          className="h-full bg-muted"
        />
        <span className="sr-only">{language === "es" ? " (abre la captura en una pestaña nueva)" : " (opens the screenshot in a new tab)"}</span>
      </a>
    </figure>
  );
}
