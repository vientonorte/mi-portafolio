import { useLanguage } from "../lib/LanguageContext";
import { analytics } from "../lib/analytics";
import { getCvDocxUrl, getCvDownloadUrl } from "../lib/site-contact";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ro-focus,#9e4f00)]";

/** Descargas de CV movidas desde el hero. Solo se monta en ro. */
export function RoCvLinks() {
  const { language } = useLanguage();
  const es = language === "es";
  const linkClass = `inline-flex min-h-11 items-center text-base font-medium text-primary underline-offset-2 hover:underline ${focusRing}`;

  return (
    <nav aria-label={es ? "Currículum" : "Résumé"} className="mx-auto mb-8 flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2">
      <a
        href={getCvDownloadUrl(language)}
        className={linkClass}
        onClick={() => analytics.downloadCV()}
      >
        PDF
      </a>
      <a
        href={getCvDocxUrl(language)}
        className={linkClass}
        onClick={() => analytics.downloadCV()}
      >
        Word (ATS)
      </a>
    </nav>
  );
}
