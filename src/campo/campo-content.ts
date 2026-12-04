/**
 * /campo/ — landing de Campo (app web de recolección de datos de terreno) para SEO y SEM.
 * Fuente de contenido: SSOT de Campo v2 (2026-12-04) y one-pager v3. Aprobada por Rö el 4-dic 10:39.
 *
 * Reglas de contenido (SSOT v2 + canon de copy de PO, 4-dic, vía TL, PR #419):
 * - Campo es una app web, no un kit. Precio: «A cotizar». Autoría: Rodrigo Gaete.
 * - Público: periodismo, agencias y auditorías. Sin «equipos B2B» como público extra.
 * - NO se promete disponibilidad de lo que está en los sprints C1 y C2. Mientras el MVP no pase el E2E,
 *   toda exportación e integración se marca «en desarrollo» o «próximamente», nunca como disponible.
 * - Mensaje principal de salida: exportar a Figma (SVG/PNG), Miro (tabla o stickies) y Google Docs (.docx), marcado
 *   como «en desarrollo». Nunca se menciona .fig. No se afirma una integración con la nube como función.
 * - Nada se muestra como disponible sin E2E (PO vía TL, #419). Si se menciona un export o un envío cifrado
 *   desde el celular o el dispositivo, también va como «en desarrollo», igual que Figma, Miro y Docs.
 *   Hoy la landing no nombra ese export cifrado (la frase «quedan en el dispositivo» habla de dónde
 *   vive la data, no de un envío cifrado).
 * - La nube (definición de Rö) queda en un solo renglón de hoja de ruta, sin CTA:
 *   «Más adelante: conexión a la nube de tu empresa, con autorización de cada investigador.»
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
  sub: "Campo es una app web que homogeniza cómo tu equipo recoge datos en terreno.",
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

export const CAMPO_STEPS = {
  heading: "Cómo funciona",
  intro: "Tres pasos, el mismo flujo para todo tu equipo.",
  items: [
    { icon: "protocolo", title: "Define tu protocolo", body: "Con Google Docs o Sheets." },
    { icon: "ficha", title: "Captura igual en terreno", body: "Todo el equipo, un mismo formato." },
    { icon: "bifurca", title: "Elige el destino", body: "Exportas a Figma (SVG o PNG), Miro (tabla o stickies) y Google Docs (.docx). En desarrollo." },
  ],
  note: "Esas exportaciones están en desarrollo. La instalación en tu infraestructura se cotiza.",
} as const satisfies {
  heading: string;
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
  note: string;
};

export const CAMPO_AUDIENCE = {
  heading: "Para equipos que investigan en terreno",
  items: [
    { title: "Periodismo", body: "Fichas iguales entre reporteros en cada investigación en terreno." },
    { title: "Agencias", body: "El mismo formato de trabajo de campo en cada proyecto." },
    { title: "Auditorías", body: "Levantamiento en terreno ordenado y comparable entre visitas." },
  ],
} as const;

/**
 * Cadena de actores (PO vía TL, PR #419): tu agencia define → tus investigadores capturan →
 * tus datos quedan en el dispositivo o en tu infraestructura (VN no los guarda).
 * Reemplaza el rótulo «Las personas consienten», que PO pidió sacar.
 */
export const CAMPO_ACTORS = {
  heading: "Quién hace qué",
  intro: "De tu agencia a tus investigadores, y de ahí a dónde queda la data.",
  items: [
    {
      icon: "agencia",
      title: "Tu agencia define",
      body: "Armas el protocolo con Google Docs o Sheets. El alta de investigadores, solo por invitación, está en desarrollo.",
    },
    {
      icon: "investigador",
      title: "Tus investigadores capturan",
      body: "Cada uno recoge los datos en terreno con el mismo formato.",
    },
    {
      icon: "escudo",
      title: "Tus datos se quedan contigo",
      body: "Tus datos quedan en el dispositivo o en tu infraestructura. VN no los guarda.",
    },
  ],
} as const satisfies {
  heading: string;
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
};

/** Sección principal: privacidad desde el diseño. Todo respaldado por el SSOT v2 (Principios y Modelo de entrega). */
export const CAMPO_PRIVACY = {
  heading: "Privacidad desde el diseño",
  lead: "Viento Norte no guarda tus datos de terreno.",
  intro: "Tus datos quedan en el dispositivo o en tu infraestructura. VN no los guarda.",
  items: [
    {
      icon: "escudo",
      title: "No guardamos tu data de terreno",
      body: "Ni en base de datos ni en almacenamiento de Viento Norte.",
    },
    {
      icon: "archivo",
      title: "En desarrollo: exportar a Figma, Miro y Docs",
      body: "Exportas a Figma (SVG o PNG), Miro (tabla o stickies) y Google Docs (.docx). Esas exportaciones están en desarrollo.",
    },
    {
      icon: "llave",
      title: "En desarrollo: acceso solo por invitación",
      body: "Cuando esté listo, el administrador de tu empresa invitará a sus investigadores. No habrá registro público.",
    },
  ],
  /** Única mención pública de la nube: un renglón de hoja de ruta, sin CTA. Definición de Rö, ajuste de TL. */
  roadmap:
    "Más adelante: conexión a la nube de tu empresa, con autorización de cada investigador.",
} as const satisfies {
  heading: string;
  lead: string;
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
  roadmap: string;
};

export const CAMPO_TERMS = {
  heading: "Cómo trabajamos juntos",
  items: [
    { title: "Precio: a cotizar", body: "Sin cifras publicadas. El precio se cotiza según tu equipo y la instalación." },
    { title: "Entregable definido al inicio", body: "Se acuerda por escrito antes de partir." },
    { title: "Autoría de Rodrigo Gaete", body: "Asesoría o freelance, con la autoría a nombre de Rodrigo Gaete." },
    {
      title: "Se instala en tu infraestructura",
      body: "Se instala en tu infraestructura y con tu dominio. La instalación se cotiza.",
    },
  ],
  status: "Campo está en desarrollo. Las exportaciones a Figma, Miro y Google Docs están en desarrollo. El alcance y los plazos se acuerdan por escrito al inicio de cada proyecto.",
} as const;

export const CAMPO_CONTACT = {
  heading: "Hablemos de tu terreno",
  intro: "Cuéntanos qué equipo tienes y qué datos recoges. Respuesta en 2 días hábiles.",
} as const;

/**
 * Video horizontal de Campo (v4.2, 21 s con el crédito final; 1920×1080, H.264 faststart, 1,6 MB).
 * Fuente: /workspace/campo-video (campo-20s-horizontal-v4.2.mp4, recodificado para web). Voz sintética Piper
 * (sharvard CC BY 3.0, Hi-Fi TTS CC BY 4.0): el crédito se muestra junto al video y en el pie.
 * Subtítulos WebVTT en español (texto del guion que se sintetizó, no una transcripción automática) e inglés
 * (traducción fiel). Tiempos de los cues = los de la síntesis (src/timing-v4.2.js).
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
  src: "videos/campo-20s-horizontal-v4.2.mp4",
  poster: "images/campo/campo-video-poster-v4.2.webp",
  width: 1920,
  height: 1080,
  captions: { es: "videos/campo-20s-v4.2.es.vtt", en: "videos/campo-20s-v4.2.en.vtt" },
};

export const CAMPO_VIDEO_COPY = {
  heading: "Campo en 20 segundos",
  transcript:
    "Resumen en texto: defines tu protocolo con Google Docs o Sheets y tu equipo captura igual en terreno. Tus datos quedan en el dispositivo o en tu infraestructura: VN no los guarda. Las exportaciones a Figma (SVG o PNG), Miro (tabla o stickies) y Google Docs (.docx) están en desarrollo.",
} as const;

/** Créditos de la voz del video de Campo. Solo se muestran en /campo/, en el pie, discretos. */
export const CAMPO_VOICE_CREDIT = {
  intro: "Voz: Piper",
  items: [
    {
      label: "sharvard (CC BY 3.0)",
      href: "https://datashare.ed.ac.uk/handle/10283/574",
    },
    {
      label: "Hi-Fi TTS (CC BY 4.0)",
      href: "https://www.openslr.org/109/",
    },
  ],
} as const;

/** Captura real de la pantalla Estudios de la app (estado vacío, sin datos de personas). Ruta relativa a public/. */
export const CAMPO_MOCKUP = {
  src: "images/campo/estudios-app-560.webp",
  width: 560,
  height: 1212,
} as const;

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
  mockupCaption: "Pantalla «Mis estudios» de la app, sin estudios cargados.",
  mockupAlt:
    "Pantalla «Mis estudios» de la app Campo en un teléfono. Dice que los datos quedan solo en ese teléfono, protegidos con una clave, y que todavía no hay estudios: ofrece crear el primero.",
  videoAlt: "Video de 20 segundos: el protocolo se aplica igual en terreno, los datos quedan estandarizados y completos, y Viento Norte no guarda la data. Las exportaciones están en desarrollo.",
  videoNote: "Con voz en español y subtítulos en español.",
} as const;

/** Eventos de GTM (dataLayer) de los CTA de /campo/. */
export const CAMPO_EVENTS = {
  cta: "click_campo_cta",
} as const;
