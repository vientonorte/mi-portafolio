import { motion } from "motion/react";
import { Button } from "../ui/button";
import { Globe } from "lucide-react";
import { useLanguage } from "../../lib/LanguageContext";
import { persistLanguage } from "../../lib/language-storage";
import { cn } from "../../lib/utils";
import type { StaticLanguageSwitch } from "../../lib/static-locale";

interface LanguageToggleBaseProps {
  className?: string;
  /** Icono compacto para header mobile (44×44). */
  compact?: boolean;
}

interface SpaLanguageToggleProps extends LanguageToggleBaseProps {
  variant?: "spa";
}

interface StaticLanguageToggleProps extends LanguageToggleBaseProps {
  /**
   * Variante estática (/servicios/ y rubros: prerender sin LanguageProvider).
   * La página es solo ES: el toggle es un link que guarda "en" con la misma clave que el
   * toggle de la home (lib/language-storage) y navega a `englishHref` (la home).
   */
  variant: "static";
  englishHref: string;
  /**
   * Página bilingüe (src/lib/static-locale.ts#staticLanguageSwitch): lleva al par ES↔EN y
   * guarda el idioma destino. Si viene, manda sobre `englishHref`.
   */
  languageSwitch?: StaticLanguageSwitch;
}

export type LanguageToggleProps = SpaLanguageToggleProps | StaticLanguageToggleProps;

/** Toggle de idioma: «🌐 ES» discreto (desktop) o «es» compacto (mobile), en la home y en las estáticas. */
export function LanguageToggle(props: LanguageToggleProps) {
  if (props.variant === "static") {
    return <StaticLanguageToggle {...props} />;
  }
  return <SpaLanguageToggle {...props} />;
}

const STATIC_ARIA = "Cambiar a English (página de inicio)";

/** Mismo look que el toggle de la home, sin provider: un `<a>` hacia la home en inglés. */
export function StaticLanguageToggle({
  className,
  compact = false,
  englishHref,
  languageSwitch,
}: Omit<StaticLanguageToggleProps, "variant">) {
  const sw = languageSwitch;
  const current = sw?.currentLocale ?? "es";

  if (sw?.showTargetLabel) {
    // «English» / «Español»: el nombre visible del idioma destino es el nombre accesible (sin aria-label
    // en otro idioma) y va marcado con su lang; hreflang dice a qué idioma lleva el enlace.
    return (
      <Button
        asChild
        variant="ghost"
        size="sm"
        className={cn(
          "relative min-h-11 px-2 text-foreground hover:text-foreground",
          compact ? "w-auto min-w-11 text-xs font-semibold" : "text-sm font-medium",
          compact ? className : undefined
        )}
      >
        <a
          href={sw.href}
          hrefLang={sw.hrefLang}
          lang={sw.targetLocale}
          data-lang-switch={sw.targetLocale}
          data-lang-current={current}
          onClick={() => persistLanguage(sw.targetLocale)}
        >
          {!compact && <Globe className="h-4 w-4 mr-2" aria-hidden="true" />}
          {sw.targetLabel}
        </a>
      </Button>
    );
  }
  const linkProps = {
    href: sw?.href ?? englishHref,
    hrefLang: sw?.hrefLang ?? "en",
    "data-lang-switch": sw?.targetLocale ?? "en",
    "data-lang-current": current,
    onClick: () => persistLanguage(sw?.targetLocale ?? "en"),
    "aria-label": sw?.ariaLabel ?? STATIC_ARIA,
  };

  if (compact) {
    return (
      <Button
        asChild
        variant="ghost"
        size="icon"
        className={cn("relative text-foreground hover:text-foreground", className)}
      >
        <a {...linkProps}>
          <span className="text-[11px] font-semibold uppercase tracking-wide">{current}</span>
        </a>
      </Button>
    );
  }

  return (
    <div className={className}>
      <Button asChild variant="ghost" size="sm" className="relative group text-foreground hover:text-foreground">
        <a {...linkProps}>
          <Globe className="h-4 w-4 mr-2 group-hover:rotate-12 transition-transform" aria-hidden="true" />
          <span className="font-medium uppercase">{current}</span>
          <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
        </a>
      </Button>
    </div>
  );
}

function SpaLanguageToggle({ className, compact = false }: SpaLanguageToggleProps) {
  const { language, setLanguage, isSwitching } = useLanguage();
  const nextLabel = language === "es" ? "English" : "Español";
  const nextLang = language === "es" ? "en" : "es";
  const aria = `${language === "es" ? "Cambiar a" : "Switch to"} ${nextLabel}`;

  if (compact) {
    return (
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setLanguage(nextLang)}
        disabled={isSwitching}
        className={cn("relative text-foreground hover:text-foreground", className)}
        aria-label={aria}
        aria-busy={isSwitching}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wide">{language}</span>
      </Button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      className={className}
    >
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setLanguage(nextLang)}
        disabled={isSwitching}
        className="relative group text-foreground hover:text-foreground"
        aria-label={aria}
        aria-busy={isSwitching}
      >
        <Globe className="h-4 w-4 mr-2 group-hover:rotate-12 transition-transform" />
        <span className="font-medium uppercase">{language}</span>
        <motion.div
          className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.3 }}
        />
      </Button>
    </motion.div>
  );
}
