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
  /**
   * TL 9-dic (/servicios/): nombre visible en texto real debajo de cada logo, mismo estilo en los tres,
   * e img con alt="" para que el lector de pantalla no lea el nombre dos veces. Sin logo (Claro) →
   * solo el nombre, en la misma fila de nombres.
   */
  nameBelow?: boolean;
}

/** Nombre visible bajo el logo (TL 9-dic): mismo estilo en Transvip, Karri y Claro. Contraste AA #0d1b3d sobre blanco. */
const LOGO_NAME_CLASS = "text-center text-base/6 font-semibold tracking-wide text-[#0d1b3d] md:text-lg/7";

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
  nameBelow = false,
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
          const textLogo = (
            <span className="flex h-12 items-center text-2xl font-extrabold tracking-wide text-[#0d1b3d] md:h-16 md:text-3xl">
              {name}
            </span>
          );
          if (nameBelow) {
            return (
              <li
                key={name}
                data-logo={name}
                className="grid min-h-[7.125rem] grid-rows-[1fr_auto] items-center justify-items-center gap-y-2 rounded-xl border border-border bg-white px-4 py-4 md:min-h-24"
              >
                {src ? (
                  <img
                    src={src}
                    alt=""
                    width={192}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    className="row-start-1 h-12 w-auto max-w-full self-center object-contain md:h-16"
                  />
                ) : (
                  // Sin logo canon (Claro): hueco decorativo del alto del logo para que la tarjeta mida igual.
                  <span aria-hidden="true" className="row-start-1 h-12 md:h-16" />
                )}
                <span
                  className={cn(
                    LOGO_NAME_CLASS,
                    // Sin logo canon (Claro): en 1 columna (mobile) el nombre va centrado en la tarjeta;
                    // desde 400 px (3 columnas) ocupa la fila de nombres para alinearse con los otros dos.
                    src ? "row-start-2" : "[grid-row:1/span_2] self-center min-[400px]:[grid-row:2]",
                  )}
                >
                  {name}
                </span>
              </li>
            );
          }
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
                textLogo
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
