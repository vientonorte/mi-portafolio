import type { Language } from "./i18n/types";

/** Clave de localStorage que la home lee al cargar (LanguageProvider). */
export const LANGUAGE_STORAGE_KEY = "language";

/** /en/ fija el idioma del documento, independiente de la preferencia guardada. */
const HOME_LOCALE_ATTR = "data-vn-home-locale";

/** Idioma guardado; "es" si no hay o si localStorage está bloqueado. */
export function readStoredLanguage(): Language {
  if (typeof document !== "undefined") {
    const homeLocale = document.documentElement.getAttribute(HOME_LOCALE_ATTR);
    if (homeLocale === "es" || homeLocale === "en") return homeLocale;
  }
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {
    /* localStorage blocked */
  }
  return "es";
}

/** También la usan páginas estáticas sin provider (p. ej. /servicios/ → home en inglés). */
export function persistLanguage(lang: Language) {
  if (typeof document !== "undefined" && document.documentElement.hasAttribute(HOME_LOCALE_ATTR)) {
    document.documentElement.setAttribute(HOME_LOCALE_ATTR, lang);
  }
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
}
