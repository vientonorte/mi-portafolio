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
 * - La frase de custodia («Tus datos quedan en el dispositivo o en tu infraestructura. VN no los guarda.»)
 *   aparece solo 2 veces: en el hero y en Privacidad.
 * - Instalación pública: se instala en tu infraestructura y con tu dominio; la instalación se cotiza.
 * - El hero se alinea al eje calidad de la data (PO vía TL, #419): el protocolo se aplica parejo en
 *   terreno y los datos quedan estandarizados y completos. En el hero no se promete export ni nube.
 *   Respeta el copy ya decidido: «Tus datos quedan en el dispositivo o en tu infraestructura. VN no
 *   los guarda.» e instalación a cotizar. Sin cifras sin fuente.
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
    "App web para el trabajo de campo: el protocolo se aplica parejo en terreno y los datos quedan estandarizados y completos. Privacidad desde el diseño.",
  /** Palabras clave objetivo (SEO y SEM). Se reparten en title, description, H1/H2 y texto. */
  keywords: [
    "app recolección de datos de terreno",
    "trabajo de campo",
    "investigación en terreno",
    "privacidad",
  ],
  ogImage: `${CAMPO_ORIGIN}/images/campo/og-campo-1200.png`,
  ogImageAlt: "Campo, app web de recolección de datos de terreno: el protocolo se aplica parejo y la data queda completa.",
} as const;

export const CAMPO_HERO = {
  eyebrow: "Viento Norte · Campo",
  h1: "App de recolección de datos de terreno",
  lead: "El protocolo se aplica parejo en terreno. Los datos quedan estandarizados y completos.",
  sub: "Campo es la app web con la que todo tu equipo recoge los datos de terreno del mismo modo.",
  custody: "Tus datos quedan en el dispositivo o en tu infraestructura. VN no los guarda.",
  audience: "Para periodismo, agencias y auditorías.",
  ctaPrimary: "Hablemos de tu terreno",
  ctaSecondary: "Cómo cuidamos la data",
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
    { icon: "agencia", title: "Tu equipo define el protocolo", body: "En Google Docs o Sheets." },
    { icon: "investigador", title: "Cada investigador captura en terreno", body: "Con el mismo formato." },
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
    { title: "Periodismo", body: "Fichas iguales entre reporteros en cada investigación en terreno." },
    { title: "Agencias", body: "El mismo formato de trabajo de campo en cada proyecto." },
    { title: "Auditorías", body: "Levantamiento en terreno ordenado y comparable entre visitas." },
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
      title: "Queda en el dispositivo o en tu infraestructura",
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
  intro: "Todavía no están disponibles.",
  items: [
    {
      icon: "archivo",
      title: "Exportar a Figma, Miro y Google Docs",
      body: "Figma (SVG o PNG), Miro (tabla o stickies) y Google Docs (.docx).",
    },
    {
      icon: "llave",
      title: "Acceso solo por invitación",
      body: "El administrador de tu empresa invitará a sus investigadores. No habrá registro público.",
    },
    {
      icon: "nube",
      title: "Conexión a la nube de tu empresa",
      body: "Con la autorización de cada investigador.",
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
    { title: "Precio: a cotizar", body: "El precio se cotiza según tu equipo y la instalación." },
    { title: "Entregable y plazos por escrito", body: "El entregable y los plazos se acuerdan por escrito al inicio." },
    { title: "En tu infraestructura", body: "La instalación es en tu infraestructura y con tu dominio." },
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
  heading: "Hablemos de tu terreno",
  intro: "Cuéntanos qué equipo tienes y qué datos recoges. Respuesta en 2 días hábiles.",
} as const;

/**
 * Video horizontal de Campo (v4.4, 21 s con el crédito final; 1920×1080, H.264 faststart). Sin voz: solo la
 * música original de Viento Norte y subtítulos WebVTT (sin texto quemado en el vídeo).
 * Fuente: /workspace/campo-video (campo-20s-horizontal-v4.4.mp4, recodificado para web). El crédito de la música
 * se muestra solo junto al video.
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
export const CAMPO_VIDEO: CampoVideo | null = {
  src: "videos/campo-20s-horizontal-v4.4.mp4",
  poster: "images/campo/campo-video-poster-v4.4.webp",
  width: 1920,
  height: 1080,
  captions: { es: "videos/campo-20s-v4.4.es.vtt", en: "videos/campo-20s-v4.4.en.vtt" },
};

export const CAMPO_VIDEO_COPY = {
  heading: "Campo en 21 segundos",
  transcript:
    "Resumen en texto: defines tu protocolo con Google Docs o Sheets, y tu equipo captura igual en terreno.",
} as const;

/** Crédito de la música del video de Campo (pista original; el video no lleva voz). Solo junto al video (no en el pie). */
export const CAMPO_MUSIC_CREDIT = "Música: original Viento Norte";

/** Textos de la interfaz de /campo/ (barra de salto, migas, etiquetas). El inglés va en campo-content.en.ts. */
export const CAMPO_UI = {
  skipLink: "Ir al contenido principal",
  breadcrumbHome: "Inicio",
  breadcrumbCurrent: "Campo",
  privacyEyebrow: "Lo central de Campo",
  stepPrefix: "Paso",
  newTab: " (se abre en una pestaña nueva)",
  announcement: (intentLabel: string) => `Opción seleccionada en el formulario: ${intentLabel}.`,
  mailPrompt: "¿Prefieres el correo? Escríbenos a",
  mailSubject: "Campo · app de terreno",
  mockupHeading: "Así se ve Campo",
  mockupCaption:
    "En el teléfono hay cinco partes: estudios, el trabajo en terreno, el registro, las evidencias y una guía. Esa versión corre en el aparato, con pocas opciones para cambiarla, sin conexiones extra y sin cobro por usarla ahí. La instalación en tu dominio se cotiza. Los datos de la pantalla son de ejemplo.",
  mockupAlt:
    "Pantalla «Mis estudios» de la app Campo en un teléfono, con datos de ejemplo. Dice que los datos quedan solo en ese teléfono, protegidos con una clave, y muestra tres estudios de ejemplo con su avance y el botón para crear un estudio. Abajo se ven las partes: Estudios, Campo, Registro, Evidencias y Guía.",
  videoAlt: "Video de 21 segundos: el protocolo se aplica igual en terreno, y los datos quedan estandarizados y completos.",
  videoNote: "Sin voz: música y subtítulos en español.",
} as const;

/** Eventos de GTM (dataLayer) de los CTA de /campo/. */
export const CAMPO_EVENTS = {
  cta: "click_campo_cta",
} as const;
