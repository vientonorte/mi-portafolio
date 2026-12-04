/**
 * /campo/ — landing de Campo (app web de recolección de datos de terreno) para SEO y SEM.
 * Fuente de contenido: SSOT de Campo v2 (2026-12-04) y one-pager v3. Aprobada por Rö el 4-dic 10:39.
 *
 * Reglas de contenido (SSOT):
 * - Campo es una app web, no un kit. Precio: «A cotizar». Autoría: Rodrigo Gaete.
 * - NO se promete disponibilidad de lo que está en los sprints C1 y C2 (formulario desde Sheet, export
 *   cifrado, nube del cliente con autorización del investigador, piloto en periodismo). El texto describe
 *   el producto y dice que está en desarrollo; no hay fechas ni «disponible ya».
 * - Sin testimonios, cifras de uso, logos de clientes ni precios.
 * - VN no guarda datos de terreno.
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
    "App web para el trabajo de campo: tu equipo recolecta datos de terreno con el mismo formato y tú decides adónde va la data. Privacidad desde el diseño.",
  /** Palabras clave objetivo (SEO y SEM). Se reparten en title, description, H1/H2 y texto. */
  keywords: [
    "app recolección de datos de terreno",
    "trabajo de campo",
    "investigación en terreno",
    "privacidad",
  ],
  ogImage: `${CAMPO_ORIGIN}/images/campo/og-campo-1200.png`,
  ogImageAlt: "Campo, app web de recolección de datos de terreno: ruta de terreno con puntos hasta el destino de la data.",
} as const;

export const CAMPO_HERO = {
  eyebrow: "Viento Norte · Campo",
  h1: "App de recolección de datos de terreno",
  lead: "Captura igual en terreno. Decide adónde va la data.",
  sub: "Campo es una app web que homogeniza cómo tu equipo recoge datos en terreno.",
  audience: "Para periodismo, agencias, auditorías y equipos B2B con trabajo de campo.",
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
    { icon: "bifurca", title: "Elige el destino", body: "A tu nube o exporta cifrado." },
  ],
  note: "Otras integraciones se cotizan aparte.",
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
    { title: "Equipos B2B", body: "Cualquier empresa con personas recogiendo datos fuera de la oficina." },
  ],
} as const;

/**
 * Cadena de actores (feedback de Rö, 4-dic): agencia B2B → investigadores en terreno → personas.
 * Descripciones solo con lo que dice el SSOT v2: el admin del cliente invita a sus investigadores,
 * el protocolo va por Google Docs/Sheets, el investigador autoriza el envío a la nube del cliente.
 * «Las personas consienten» es el rótulo definido por Rö; el SSOT v2 aún no detalla el flujo de
 * consentimiento, por eso su texto no afirma cómo se recoge.
 */
export const CAMPO_ACTORS = {
  heading: "Quién hace qué",
  intro: "De tu empresa a quienes participan en terreno.",
  items: [
    {
      icon: "agencia",
      title: "Tu agencia define",
      body: "Armas el protocolo con Google Docs o Sheets e invitas a tus investigadores.",
    },
    {
      icon: "investigador",
      title: "Tus investigadores capturan",
      body: "Cada uno recoge los datos en terreno con el mismo formato.",
    },
    {
      icon: "personas",
      title: "Las personas consienten",
      body: "Quienes participan en terreno son el origen de la data: por eso la privacidad va primero.",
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
  intro: "La data de terreno no queda en nuestros servidores: tú eliges adónde va.",
  items: [
    {
      icon: "escudo",
      title: "No guardamos tu data de terreno",
      body: "Ni en base de datos ni en almacenamiento de Viento Norte.",
    },
    {
      icon: "nube",
      title: "A tu nube, con autorización",
      body: "Cada investigador autoriza el envío a la nube de tu empresa.",
    },
    {
      icon: "archivo",
      title: "O sale cifrada del dispositivo",
      body: "Exportas un archivo cifrado directo desde el dispositivo.",
    },
    {
      icon: "llave",
      title: "Acceso solo por invitación",
      body: "El administrador de tu empresa invita a sus investigadores. No hay registro público.",
    },
  ],
} as const satisfies {
  heading: string;
  lead: string;
  intro: string;
  items: readonly { icon: CampoIconId; title: string; body: string }[];
};

export const CAMPO_TERMS = {
  heading: "Cómo trabajamos juntos",
  items: [
    { title: "Precio: a cotizar", body: "Según el tamaño de tu equipo y tus integraciones." },
    { title: "Entregable definido al inicio", body: "Se acuerda por escrito antes de partir." },
    { title: "Autoría de Rodrigo Gaete", body: "Asesoría o freelance, con la autoría a nombre de Rodrigo Gaete." },
    {
      title: "Integraciones e instalación aparte",
      body: "Google Docs y Sheets son la base. Otras integraciones y la instalación en tu propia infraestructura se cotizan.",
    },
  ],
  status: "Campo está en desarrollo. El alcance y los plazos se acuerdan por escrito al inicio de cada proyecto.",
} as const;

export const CAMPO_CONTACT = {
  heading: "Hablemos de tu terreno",
  intro: "Cuéntanos qué equipo tienes y qué datos recoges. Te respondemos sin compromiso.",
} as const;

/**
 * Video horizontal de Campo (20 s). Se genera aparte (/campo-video/).
 * TODO(campo-video): cuando exista el archivo, reemplaza `null` por
 *   { src: "videos/campo-20s-horizontal.mp4", poster: "images/campo/campo-video-poster.svg",
 *     width: 1920, height: 1080, alt: "…" }
 * y sube el mp4 a public/videos/. Mientras sea null, la sección NO se renderiza (el build rechaza
 * placeholders visibles en páginas indexables). El poster provisional ya está en public/images/campo/.
 */
export interface CampoVideo {
  src: string;
  poster: string;
  width: number;
  height: number;
  alt: string;
}
export const CAMPO_VIDEO: CampoVideo | null = null;

export const CAMPO_VIDEO_COPY = {
  heading: "Campo en 20 segundos",
  transcript:
    "Resumen en texto: defines tu protocolo con Google Docs o Sheets, tu equipo captura igual en terreno y eliges si la data va a tu nube, con autorización del investigador, o sale cifrada desde el dispositivo.",
} as const;

/** Eventos de GTM (dataLayer) de los CTA de /campo/. */
export const CAMPO_EVENTS = {
  cta: "click_campo_cta",
} as const;
