/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONTACT_API_URL?: string;
  readonly VITE_GA_MEASUREMENT_ID?: string;
  readonly VITE_GTM_ID?: string;
  /** Google Calendar Appointment Schedule — a11y gratis / Radar freemium */
  readonly VITE_A11Y_FREE_SCHEDULE_URL?: string;
  /** Agenda genérica (partner edu); fallback de a11y si no hay schedule dedicado */
  readonly VITE_VIDEO_CALL_URL?: string;
  /**
   * ID de conversión de Google Ads — formato `AW-XXXXXXXXXX/YYYYYY`.
   * Se obtiene en Google Ads → Conversiones → Reservar cita → Fragmento de evento.
   * Campaña: a11y_gratis_pymes · Acción: BOOK_APPOINTMENT
   */
  readonly VITE_GOOGLE_ADS_CONVERSION_ID?: string;
  /** Umami Cloud website ID (no es secreto). Vacío = medición desactivada (no-op). */
  readonly VITE_UMAMI_WEBSITE_ID?: string;
  /**
   * "1" solo en el build de ro.vientonorte.io (`vite.ro.config.ts` → dist-ro/).
   * El apex (`vite.config.ts`) lo fija en cadena vacía para que el entorno no lo encienda.
   */
  readonly VITE_RO_PORTFOLIO?: string;

  /** Solo build:ro (define en vite.ro.config.ts): canonical de la ficha en ro.vientonorte.io. */
  readonly VITE_RO_CANONICAL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
