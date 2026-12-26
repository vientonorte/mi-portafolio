/**
 * /campo/ — landing de Campo (app web de recolección de datos de terreno) para SEO y SEM.
 * Fuente de contenido: SSOT de Campo v2 (2026-12-04) y one-pager v3. Aprobada por Rö el 4-dic 10:39.
 *
 * Reglas de contenido (SSOT v2 + canon de copy de PO, 4-dic, vía TL, PR #419):
 * - Campo es una app web, no un kit. Precio: «A cotizar». Sin notas internas en la página (UX writing, 8-dic).
 * - Público: periodismo, agencias y auditorías. Sin «equipos B2B» como público extra.
 * - NO se promete disponibilidad de lo que está en los sprints C1 y C2. Mientras el MVP no pase el E2E,
 *   exportaciones, acceso por invitación y nube van en un único bloque «Próximamente» (CAMPO_SOON),
 *   nunca como disponibles. Nunca se menciona .fig. Sin CTA hacia la nube.
 * - La frase de custodia («Tus datos quedan en tu dispositivo o en tu infraestructura. Viento Norte no los guarda.»)
 *   aparece solo 2 veces: en el hero y en Privacidad.
 * - Instalación pública: se instala en tu infraestructura y con tu dominio; la instalación se cotiza.
 * - El hero se alinea al eje calidad de los datos (PO vía TL, #419; UX writing 9-dic, #427): tu equipo sigue
 *   el mismo protocolo y los datos quedan completos y comparables. En el hero no se promete export ni nube.
 *   Instalación a cotizar. Sin cifras sin fuente.
 * - Sin notas de producción en la página: el crédito de la música vive solo en docs/campo/VIDEO-MUSICA.md.
 * - CTA: formulario de contacto, con «Respuesta en 2 días hábiles».
 * - Sin testimonios, cifras de uso, logos de clientes ni precios. Sin Ads ni pedir indexación extra.
 *
 * El <head> (title, description, canonical, OG, JSON-LD) vive en campo/index.html (mismo patrón que
 * /privacidad/); src/__tests__/pages/campo-page.test.tsx lo compara contra CAMPO_SEO.
 */

export const CAMPO_ORIGIN = "https://vientonorte.io";
export const CAMPO_PATH = "/campo/";
export const CAMPO_URL = `${CAMPO_ORIGIN}${CAMPO_PATH}`;

export const CAMPO_SEO = {
  /** ≤ 60 caracteres. */
  title: "Campo: app de recolección de datos de terreno · Viento Norte",
  /** ≤ 160 caracteres. */
  description:
    "App web para el trabajo de campo: tu equipo sigue el mismo protocolo y los datos quedan completos. Tus datos se quedan en tu dispositivo o infraestructura.",
  /** Palabras clave objetivo (SEO y SEM). Se reparten en title, description, H1/H2 y texto. */
  keywords: [
    "app recolección de datos de terreno",
    "trabajo de campo",
    "investigación en terreno",
    "privacidad",
  ],
  ogImage: `${CAMPO_ORIGIN}/images/campo/og-campo-1200.png`,
  ogImageAlt: "Campo, app web para recoger datos en terreno: tu equipo sigue el mismo protocolo y los datos quedan completos.",
} as const;

export const CAMPO_HERO = {
  eyebrow: "Viento Norte · Campo",
  h1: "App de recolección de datos de terreno",
  lead: "Tu equipo sigue el mismo protocolo en terreno. Los datos quedan completos y comparables.",
  sub: "Campo es una app web para registrar entrevistas y evidencias en terreno, con el protocolo que tú defines.",
  custody: "Tus datos quedan en tu dispositivo o en tu infraestructura. Viento Norte no los guarda.",
  audience: "Para equipos de periodismo, agencias y auditorías.",
  ctaPrimary: "Pide una cotización",
  ctaSecondary: "Ver cómo cuidamos tus datos",
  priceChip: "Precio: a cotizar",
} as const;

export type CampoIconId =
  | "protocolo"
  | "ficha"
  | "bifurca"
  | "nube"
  | "archivo"
  | "escudo"
  | "agencia"
  | "investigador"
  | "personas"
  | "llave";

/**
 * «Cómo funciona» (PO vía TL, 8-dic): fusiona «Quién hace qué» y «Cómo funciona» en 3 pasos.
 * El paso 3 dice dónde queda la data sin repetir la frase de custodia (esa va solo en el hero y en Privacidad).
 */
export const CAMPO_STEPS = {
  heading: "Cómo funciona",
  intro: "Tres pasos, el mismo flujo para todo tu equipo.",
  items: [
    { icon: "agencia", title: "Define tu protocolo", body: "Lo armas en Google Docs o Sheets." },
    { icon: "investigador", title: "Captura igual en terreno", body: "Cada investigador registra los datos con el mismo formato." },
    {
      icon: "escudo",
      title: "Los datos se quedan contigo",
      body: "Se quedan en el dispositivo o en tu infraestructura.",
    },
  ],
} as const satisfies {
  heading: string;
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
};

export const CAMPO_AUDIENCE = {
  heading: "Para equipos que investigan en terreno",
  items: [
    { title: "Periodismo", body: "Todos los reporteros llenan las mismas fichas en cada investigación en terreno." },
    { title: "Agencias", body: "Todos tus proyectos usan el mismo formato de trabajo de campo." },
    { title: "Auditorías", body: "Ordena los datos de cada visita para poder compararlos." },
  ],
} as const;

/** Sección principal: privacidad desde el diseño. Todo respaldado por el SSOT v2 (Principios y Modelo de entrega). */
export const CAMPO_PRIVACY = {
  heading: "Privacidad desde el diseño",
  lead: "Viento Norte no guarda tus datos de terreno.",
  intro: "",
  items: [
    {
      icon: "escudo",
      title: "Se quedan en tu dispositivo o en tu infraestructura",
      body: "Ni en base de datos ni en almacenamiento de Viento Norte.",
    },
  ],
} as const satisfies {
  heading: string;
  lead: string;
  /** Vacío = no se renderiza (TL, 8-dic: la frase de custodia solo en hero y en el título de Privacidad). */
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
};

/**
 * Un solo bloque «Próximamente» (PO vía TL, 8-dic). Nada de esto existe hoy: el bloque lo dice
 * en el título y en la bajada, y los textos hablan en futuro.
 */
export const CAMPO_SOON = {
  heading: "Próximamente",
  intro: "Estas funciones todavía no están disponibles.",
  items: [
    {
      icon: "archivo",
      title: "Exportar a Figma, Miro y Google Docs",
      body: "Figma (SVG o PNG), Miro (tabla o notas adhesivas) y Google Docs (archivo .docx).",
    },
    {
      icon: "llave",
      title: "Acceso solo por invitación",
      body: "El administrador de tu empresa invitará a cada investigador. No habrá registro abierto.",
    },
    {
      icon: "nube",
      title: "Conexión a la nube de tu empresa",
      body: "Se conectará a la nube de tu empresa solo con la autorización de cada investigador.",
    },
  ],
} as const satisfies {
  heading: string;
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
};

export const CAMPO_TERMS = {
  heading: "Cómo trabajamos juntos",
  items: [
    { title: "Cómo se define el precio", body: "Lo cotizamos según el tamaño de tu equipo y la instalación." },
    { title: "Alcance y plazos por escrito", body: "Antes de empezar, acordamos por escrito qué entregamos y cuándo." },
    { title: "Instalación en tu infraestructura", body: "Instalamos Campo en tu infraestructura y con tu dominio." },
  ],
} as const;

/**
 * Etiquetas visibles de las opciones del formulario (PO vía TL, 8-dic). El value que viaja al worker es
 * CAMPO_INTENTS (servicios-content.ts): el worker guarda `intent` como texto libre (≤ 80), sin lista cerrada.
 */
export const CAMPO_INTENT_LABELS: Readonly<Record<string, string>> = {
  "App Campo para mi equipo": "Quiero Campo para mi equipo",
  "Próximas funciones de Campo": "Quiero saber de las próximas funciones",
  "Otra consulta sobre Campo": "Otra consulta",
};

export const CAMPO_DETAIL_HINT =
  "Qué investiga tu equipo, cuántas personas van a terreno y qué datos recogen (mínimo 10 caracteres).";

export const CAMPO_CONTACT = {
  heading: "Cuéntanos de tu equipo",
  intro: "Dinos con qué equipo trabajas y qué datos recoges. Te respondemos en 2 días hábiles.",
} as const;

/**
 * Video horizontal de Campo (v4.4, 21 s con el crédito final; 1920×1080, H.264 faststart). Sin voz: solo la
 * música original de Viento Norte (crédito en docs/campo/VIDEO-MUSICA.md, no en la UI) y subtítulos WebVTT (sin texto quemado en el vídeo).
 * Fuente: /workspace/campo-video (campo-20s-horizontal-v4.4.mp4, recodificado para web).
 * Subtítulos WebVTT en español e inglés (traducción fiel); los tiempos no cambian respecto de la versión anterior.
 * Sin autoplay, con controles, poster y preload="none". Publicar #419 publica este video en producción.
 */
export interface CampoVideo {
  src: string;
  poster: string;
  width: number;
  height: number;
  captions: { es: string; en: string };
}
/**
 * Flag del video en /campo/ y /en/campo/ (TL, 9-dic-2026). false = no se monta <video>: en su lugar va el póster
 * estático del idioma y debajo la transcripción. Los archivos (mp4 y .vtt) siguen en public/videos/.
 */
export const CAMPO_SHOW_VIDEO = false;

export const CAMPO_VIDEO: CampoVideo | null = {
  src: "videos/campo-20s-horizontal-v4.4.mp4",
  poster: "images/campo/campo-video-poster-v4.4.webp",
  width: 1920,
  height: 1080,
  captions: { es: "videos/campo-20s-v4.4.es.vtt", en: "videos/campo-20s-v4.4.en.vtt" },
};

/** Póster por idioma (Prospecto, 9-dic-2026). Con el video oculto es la imagen estática de la sección. */
export const CAMPO_POSTER: Readonly<Record<"es" | "en", string>> = {
  es: "images/campo/campo-video-poster-v4.4.webp",
  en: "images/campo/campo-video-poster-v4.4-en.webp",
};

export const CAMPO_VIDEO_COPY = {
  /** Con el video oculto (CAMPO_SHOW_VIDEO = false) el título no promete un video (N1, TL). */
  heading: CAMPO_SHOW_VIDEO ? "Campo en 21 segundos" : "Campo en una imagen",
  transcript:
    "Defines tu protocolo en Google Docs o Sheets y tu equipo registra los datos igual en terreno.",
} as const;

/** Textos de la interfaz de /campo/ (barra de salto, migas, etiquetas). El inglés va en campo-content.en.ts. */
export const CAMPO_UI = {
  skipLink: "Ir al contenido principal",
  breadcrumbHome: "Inicio",
  breadcrumbCurrent: "Campo",
  stepPrefix: "Paso",
  newTab: " (se abre en una pestaña nueva)",
  announcement: (intentLabel: string) => `Opción seleccionada en el formulario: ${intentLabel}.`,
  mailPrompt: "¿Prefieres el correo? Escríbenos a",
  mailSubject: "Campo · app de terreno",
  mockupHeading: "Así se ve Campo",
  mockupCaption:
    "Pantalla «Mis estudios», con datos de ejemplo. La app tiene cinco secciones: Estudios, Campo, Registro, Evidencias y Guía.",
  mockupAlt:
    "Pantalla «Mis estudios» de Campo en un teléfono, con datos de ejemplo. Muestra tres estudios con su avance y el botón «Crear estudio». Arriba dice que los datos quedan solo en ese teléfono, protegidos con una clave. Abajo, las secciones Estudios, Campo, Registro, Evidencias y Guía.",
  /** Texto exacto aprobado por Rö vía PO/TL (9-dic). Sin «gratis» ni «sin cobro». */
  localVersion: {
    label: "Versión local:",
    text: "funciona solo en tu dispositivo, sin personalización y con la privacidad configurada por defecto.",
  },
  /** Qué hace cada sección de la app (texto aprobado 9-dic). Las 5 secciones llevan nombre y descripción. */
  sections: [
    { name: "Estudios", description: "Tu historial de estudios y plantillas para partir." },
    { name: "Campo", description: "Elige la herramienta que vas a usar en terreno." },
    { name: "Registro", description: "Activa micrófono y grabación, inicia tareas y toma notas de campo." },
    { name: "Evidencias", description: "Los datos que reúnes en terreno, en un solo lugar." },
    { name: "Guía", description: "Tu perfil, la introducción y las preguntas frecuentes." },
  ],
  videoAlt: "Video de 21 segundos con música y subtítulos: defines tu protocolo, tu equipo registra igual en terreno y los datos quedan completos.",
  posterAlt:
    "Ilustración: tres íconos con las etiquetas «Tu equipo», «Tus investigadores» y «Las personas», sobre una tabla de datos con una marca de verificación.",
} as const;

/** Eventos de GTM (dataLayer) de los CTA de /campo/. */
export const CAMPO_EVENTS = {
  cta: "click_campo_cta",
} as const;
