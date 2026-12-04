import { getCompanyLogo } from "../../lib/company-logos";
import { cn } from "../../lib/utils";
import { experienceLogoSrc } from "./ExperienceStrip";
import { SECTION_TITLE_CLASS } from "./marketing-env";

/**
 * Marcas del canon ya publicadas en el sitio, como experiencia de Rö (Transvip, Karri, Claro).
 * No son clientes de Viento Norte: el rótulo lo dice siempre.
 * Los alt son el nombre de la marca (no se traducen).
 */
export const CANON_EXPERIENCE_BRANDS = ["Transvip", "Karri", "Claro"] as const;

export interface LogoWallProps {
  id?: string;
  heading: string;
  /** Aclaración visible bajo el título (p. ej. «No son clientes de Viento Norte.»). */
  note?: string;
  names?: readonly string[];
  className?: string;
  /** "section" = bloque propio; "inline" = dentro de otra sección (h3). */
  as?: "section" | "inline";
}

/**
 * Logos parejos: 48 px de alto en mobile, 64 px desde md. Placa blanca siempre (los wordmarks
 * son oscuros/naranjos y en modo oscuro se perderían). Sin wordmark oficial en el repo → el
 * nombre en texto, al mismo alto y con contraste AA (#0d1b3d sobre blanco).
 */
export function LogoWall({
  id = "logos",
  heading,
  note,
  names = CANON_EXPERIENCE_BRANDS,
  className,
  as = "section",
}: LogoWallProps) {
  const headingId = `${id}-heading`;
  const Heading = as === "section" ? "h2" : "h3";
  const body = (
    <>
      <Heading id={headingId} className={as === "section" ? SECTION_TITLE_CLASS : "text-lg font-bold text-foreground"}>
        {heading}
      </Heading>
      {note ? <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{note}</p> : null}
      <ul className="m-0 mt-6 grid list-none grid-cols-1 gap-3 p-0 min-[400px]:grid-cols-3" data-logo-wall={id}>
        {names.map((name) => {
          const logo = getCompanyLogo(name);
          const src = logo?.wordmark ? experienceLogoSrc(logo.src) : null;
          return (
            <li
              key={name}
              data-logo={name}
              className="flex min-h-20 items-center justify-center rounded-xl border border-border bg-white px-4 py-4 md:min-h-24"
            >
              {src ? (
                <img
                  src={src}
                  alt={name}
                  width={192}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="h-12 w-auto max-w-full object-contain md:h-16"
                />
              ) : (
                <span className="flex h-12 items-center text-2xl font-extrabold tracking-wide text-[#0d1b3d] md:h-16 md:text-3xl">
                  {name}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
  if (as === "inline") {
    return (
      <div aria-labelledby={headingId} role="group" className={className}>
        {body}
      </div>
    );
  }
  return (
    <section id={id} aria-labelledby={headingId} className={cn("bg-background py-10 md:py-12", className)}>
      <div className="container mx-auto max-w-6xl px-4">{body}</div>
    </section>
  );
}
