/**
 * /servicios/ — contenido decidido por PO (es-CL).
 * Orden fijo (PO v3): web 72 h → revisión gratis → consultoría UX.
 * Los ids/anclas (#web-pymes, #revision-gratis, #consultoria-ux) no cambian;
 * la preselección del formulario va por card.intent, no por posición.
 * Sin servicios IA, sin enlaces a /s/ ni a rutas hash.
 */
import type { MarketingImage, ServiceCardData } from "../components/marketing";

export const SERVICIOS_SOURCE = "servicios";
export const CONTACT_ENDPOINT = "https://contact.vientonorte.io/api/contact";
export const CONTACT_EMAIL = "contacto@vientonorte.io";

/**
 * CTA primario con gradiente de marca (--brand-gradient, variantes 700 AA:
 * blanco ≥ 5.56:1 en todo el degradado). Sin hover:opacity (bajaría el contraste).
 */
export const PRIMARY_CTA_CLASS =
  "min-h-[48px] bg-brand-gradient px-6 text-[1.1875rem] font-bold text-white shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-primary";

/**
 * Valores de la línea "¿Qué te gustaría conversar?" → payload.intent (≤80,
 * texto libre en worker/src/contact.js). Orden PO: web → revisión →
 * consultoría → otro. Ninguna marcada = aún no elige.
 */
export const SERVICIOS_INTENTS = [
  "Web nueva",
  "Revisión gratis de un flujo",
  "Consultoría UX",
  "Otro servicio digital",
] as const;

export type ServiciosIntent = (typeof SERVICIOS_INTENTS)[number];

/**
 * Opciones de la línea del formulario en /campo/ (payload.source = "campo").
 * Solo letras y espacios: pasan safeLeadLabel() y llegan como `topic` a generate_lead.
 * El worker guarda `intent` como texto libre (≤80), sin cambios en worker/.
 */
export const CAMPO_SOURCE = "campo";
export const CAMPO_INTENTS = [
  "App Campo para mi equipo",
  "Próximas funciones de Campo",
  "Otra consulta sobre Campo",
] as const;
export type CampoIntent = (typeof CAMPO_INTENTS)[number];

/** "" = ninguna opción marcada en la línea. */
export type ServiciosIntentValue = ServiciosIntent | CampoIntent | "";

/** Capturas reales de trabajo VN (X|CMS). Rutas relativas a public/. */
export const SERVICIOS_IMAGES = {
  /**
   * Hero de /servicios/ (Decider 9-oct): sitio ficticio marcado «Ejemplo».
   * Sin cifras ni precios. La home sigue con `xcms`.
   */
  ejemplo: {
    webp: "images/branding/hero-ejemplo.webp",
    png: "images/branding/hero-ejemplo.png",
    alt: "Ejemplo de un sitio para una pyme. Maqueta ilustrativa, sin cifras ni precios.",
    width: 1440,
    height: 900,
  },
  /**
   * Captura X|CMS del estándar Figma de Rö
   * (DeviceMockup, barra "x-cms · operaciones").
   */
  xcms: {
    webp: "images/consultoria/x-cms-dashboard.webp",
    png: "images/consultoria/x-cms-dashboard.png",
    alt: "X|CMS — dashboard de operaciones en el CMS del cliente",
    width: 1440,
    height: 900,
  },
  /**
   * Recorte limpio del POS de X|CMS (pedidos.png 180,480-1440,900): sin la fila «Ventas Hoy» ni cifras de demo
   * que parezcan métricas. Tarjeta de revisión gratis. El hero de /servicios/ es `ejemplo`.
   */
  xcmsClean: {
    webp: "images/products/x-cms/pos-productos.webp",
    png: "images/products/x-cms/pos-productos.png",
    alt: "X|CMS — punto de venta con productos por categoría y carrito",
    width: 1260,
    height: 709,
  },
  /** Recorte limpio del CFO Dashboard (riesgo.png 180,180-1440,620), sin la línea de complejidad. */
  ratioClean: {
    webp: "images/products/ratio/cfo-dashboard.webp",
    png: "images/products/ratio/cfo-dashboard.png",
    alt: "X|CMS — CFO Dashboard con vistas por rol",
    width: 1260,
    height: 709,
  },
} satisfies Record<string, MarketingImage>;

/** Plazo publicado de la web pyme. Lo leen la tarjeta y el paso «Entrega» de la home. */
export const WEB_PYMES_DELIVERY = "72 horas hábiles";

export interface ServicioCard extends ServiceCardData {
  intent: ServiciosIntent;
}

export const SERVICIOS_HERO = {
  badge: "Viento Norte · pymes",
  eyebrow: "Servicios",
  /** Oferta con precio en el primer pantallazo móvil (misma cadena que la home; términos en SERVICIOS_CARDS). */
  offer: "Web en 72h · $30.000 · 50/50",
  /** Alineado con la home: "Tecnología para empresas." */
  title: "Tecnología para empresas: elige cómo partimos.",
  audience: "Elige el paso y sigue el recorrido.",
  /** Botón principal → #contacto (spec PO v2). */
  ctaPrimary: "Escríbenos",
  ctaSecondary: "Ver las opciones",
} as const;

export const SERVICIOS_CARDS: ServicioCard[] = [
  {
    id: "web-pymes",
    eyebrow: "Web en 72 horas",
    title: "Web para Pymes en 72 horas",
    audience:
      "Para emprendedores y pymes que hoy venden solo por redes sociales y necesitan una página con su marca.",
    closedScope:
      "Entran una página con tu marca, formulario y 1 ronda de cambios. Dominio, hosting y tienda se cotizan aparte.",
    forWhom:
      "Para emprendedores y pymes que hoy venden solo por redes sociales y necesitan una página con su marca.",
    includes: [
      "Una página: quién eres, qué ofreces y cómo contactarte.",
      "Tu logo, colores y textos; no una plantilla genérica.",
      "Formulario de contacto y diseño adaptado al celular.",
      `1 ronda de cambios. Lista en ${WEB_PYMES_DELIVERY}.`,
    ],
    price: "$30.000 CLP",
    priceNote:
      "Pago 50/50: 50% al partir y 50% al entregar. El pago se coordina después del primer contacto. Dominio, hosting y tienda online se cotizan aparte.",
    cta: "Quiero mi web",
    intent: "Web nueva",
    thumbnail: {
      kind: "device",
      addressBar: "ejemplo · tu web",
      image: {
        webp: "images/branding/hero-ejemplo.webp",
        png: "images/branding/hero-ejemplo.png",
        alt: "Ejemplo de un sitio para una pyme. Maqueta ilustrativa, sin cifras ni precios.",
        width: 1440,
        height: 900,
      },
    },
  },
  {
    id: "revision-gratis",
    eyebrow: "Gratis",
    title: "Revisión gratis de un flujo",
    audience:
      "Para pymes que ya tienen web, tienda o formulario y quieren saber si cualquier persona puede usarlo.",
    closedScope: "Entra un flujo. Sin compromiso.",
    forWhom:
      "Para pymes que ya tienen web, tienda o formulario y quieren saber si cualquier persona puede usarlo.",
    includes: [
      "Revisión de accesibilidad WCAG 2.2 AA de un flujo crítico (contacto, reserva o pago).",
      "Lista priorizada de barreras y cómo corregirlas.",
      "Conversación de 30 min para revisar los hallazgos.",
    ],
    price: "Gratis",
    priceNote: "Sin compromiso. Un flujo por empresa.",
    cta: "Pedir revisión gratis",
    intent: "Revisión gratis de un flujo",
    thumbnail: {
      kind: "device",
      addressBar: "x-cms · flujo",
      image: {
        png: "images/poc-modules/pedidos.png",
        alt: "Sistema POS de X|CMS para Da Pleisë: catálogo, cliente y carrito, pantalla completa.",
        width: 1440,
        height: 900,
      },
    },
  },
  {
    id: "consultoria-ux",
    eyebrow: "Consultoría",
    title: "Consultoría UX para Pymes",
    audience:
      "Sin precio publicado. Para pymes en Chile que necesitan ordenar un flujo o proceso digital sobre su CMS o CRM.",
    forWhom:
      "Para pymes en Chile que necesitan ordenar un flujo o proceso digital sobre su CMS o CRM.",
    includes: [
      "Diagnóstico del flujo que usa tu cliente.",
      "Prototipo del módulo en tu operación.",
      "Proceso de equipo para sostener los cambios.",
      "Sin nube obligatoria: el dato queda en tu CMS o CRM.",
    ],
    // Sin precio: pendiente (decisión Rö vía PO, 1-oct 10:32). Mismo nivel visual que la web 72 h.
    priceNote: "Partimos con un kickoff de 30 min.",
    cta: "Conversar mi caso",
    intent: "Consultoría UX",
    thumbnail: { kind: "device", addressBar: "x-cms · operaciones", image: SERVICIOS_IMAGES.xcms },
  },
];

/** Franja de texto. Nunca «clientes VN» ni logos de terceros. */
export const SERVICIOS_EXPERIENCE = {
  heading: "Experiencia de Rö",
  names: ["Transvip", "Karri", "Claro"],
} as const;

export const SERVICIOS_FOUNDER = {
  heading: "Quién está detrás",
  name: "Rodrigo Gaete",
  role: "UX Manager, Viento Norte",
  lines: ["UX Lead en SURA Investments, 2023–2026", "Diplomado PUC"],
} as const;

export interface BrandCase {
  id: string;
  client: string;
  kicker: string;
  problem: string;
  whatWeDid: string;
  /** Cifra ya publicada en el repo. Ausente = el caso no muestra resultado. */
  result?: string;
  images: MarketingImage[];
  ctaLabel: string;
  /** Ancla de /servicios/. El llamador arma el href (path en la home, # en la misma página). */
  ctaAnchor: "web-pymes" | "revision-gratis" | "consultoria-ux";
}

/** Freelance de Viento Norte. Sin capturas de otra marca y sin la ficha cruda de producto. */
export const BRAND_CASES: readonly BrandCase[] = [
  {
    id: "monitas",
    client: "Monitas.cl",
    kicker: "Freelance · Viento Norte",
    problem:
      "La tienda no tenía un camino claro: quien entraba no encontraba los productos ni llegaba a pagar sin perderse.",
    whatWeDid: "Tienda: quién eres, qué ofreces y cómo pagan. El mismo embudo.",
    images: [],
    ctaLabel: "Ver web para pymes",
    ctaAnchor: "web-pymes",
  },
  {
    id: "mobiliario-edu",
    client: "Edu 21",
    kicker: "Freelance · Viento Norte",
    problem: "El servicio se explicaba en piezas sueltas y el camino de la familia no se veía.",
    whatWeDid: "Heurística, storyboard del servicio y benchmark. El mismo embudo.",
    images: [],
    ctaLabel: "Ver la revisión gratis",
    ctaAnchor: "revision-gratis",
  },
];

export const SERVICIOS_CASES = {
  heading: "El recorrido",
  intro: "Todo el freelance es Viento Norte. El embudo es el mismo en cada trabajo.",
} as const;

/** Embudo de una página pyme. Una idea por etapa y un solo cierre. */
export const SERVICIOS_FUNNEL = [
  { title: "Llegan", detail: "Una frase. Qué haces." },
  { title: "Entienden", detail: "Qué ofreces, sin ruido." },
  { title: "Confían", detail: "Quién eres." },
  { title: "Escriben", detail: "Un solo paso para contactarte." },
] as const;

export const SERVICIOS_STEPS = {
  heading: "Cómo trabajamos",
  intro: "Tres pasos, sin enredos.",
  steps: [
    {
      title: "Kickoff de 30 minutos",
      description: "Vemos el flujo.",
    },
    {
      title: "Propuesta con alcance y precio",
      description: "Alcance, plazo y precio.",
    },
    {
      title: "Entrega e iteración",
      description: "Entrega y ajuste.",
    },
  ],
} as const;

/**
 * Textos fijos de la página y del formulario (ES publicado). servicios-content.en.ts tiene la
 * misma forma. Los valores de intent (SERVICIOS_INTENTS) no se traducen: van al worker y a
 * generate_lead tal cual; solo cambia la etiqueta visible (intentLabels).
 */
export const SERVICIOS_UI = {
  skipLink: "Ir al contenido principal",
  optionsHeading: "Tres formas de partir",
  optionsLead: "Estrena tu web, parte gratis revisando un flujo o conversemos un proyecto a tu medida.",
  contactHeading: "Cuéntanos qué necesitas",
  contactLead: "Sin compromiso.",
  emailLead: "¿Prefieres el correo? Escríbenos a",
  selectedAnnouncement: (intent: string) => `Opción seleccionada en el formulario: ${intent}.`,
  cards: {
    selected: "Seleccionado",
    detail: "Ver el detalle",
    forWhom: "Para quién",
    includes: "Qué incluye",
    price: "Precio",
  },
  heroImageCaption: "Ejemplo · sitio de una pyme",
  heroAddressBar: "ejemplo · tu web",
  agencyHeading: "Agencia UX y empresa UX para pymes en Chile",
  agencyBody:
    "Viento Norte es una consultora UX y una agencia UX en Chile. Si buscas una empresa UX para ordenar un flujo, revisar un flujo o publicar una web, puedes partir por una de las tres opciones de esta página. La web para pymes queda lista en 72 horas hábiles por $30.000 CLP.",
  campoHeading: "Campo en 21 segundos",
  campoTranscript:
    "Defines tu protocolo en Google Docs o Sheets y tu equipo registra los datos igual en terreno.",
  campoVideoLabel: "Video de Campo, app de recolección de datos de terreno",
} as const;

export const SERVICIOS_FORM = {
  requiredNote: "Los campos con * son obligatorios.",
  name: "Nombre *",
  email: "Correo *",
  company: "Empresa",
  optional: "(opcional)",
  intentLegend: "¿Qué te gustaría conversar? *",
  intentLabels: {
    "Web nueva": "Web nueva",
    "Revisión gratis de un flujo": "Revisión gratis de un flujo",
    "Consultoría UX": "Consultoría UX",
    "Otro servicio digital": "Otro servicio digital",
  } as Record<ServiciosIntent, string>,
  detail: "Cuéntanos más *",
  detailHint: "Qué hace tu negocio y qué te gustaría resolver (mínimo 10 caracteres).",
  honeypot: "No completar",
  consent: "Acepto que Viento Norte me contacte por esta solicitud. *",
  submit: "Enviar mensaje",
  sending: "Enviando…",
  statusSending: "Enviando tu mensaje…",
  statusInvalid: "Revisa los campos marcados antes de enviar.",
  statusError: (email: string) => `No pudimos enviar el mensaje. Intenta de nuevo o escríbenos a ${email}.`,
  errors: {
    nombre: "Escribe tu nombre (mínimo 2 caracteres).",
    correo: "Escribe un correo válido, por ejemplo nombre@empresa.cl.",
    intent: "Elige qué necesitas.",
    detalle: "Cuéntanos un poco más (mínimo 10 caracteres).",
    consent: "Para enviar, acepta que te contactemos por esta solicitud.",
  },
} as const;

export type ServiciosFormCopy = {
  [K in keyof typeof SERVICIOS_FORM]: (typeof SERVICIOS_FORM)[K] extends (...a: infer A) => string
    ? (...a: A) => string
    : (typeof SERVICIOS_FORM)[K] extends Record<string, string>
      ? { [P in keyof (typeof SERVICIOS_FORM)[K]]: string }
      : string;
};
export type ServiciosUiCopy = {
  [K in keyof typeof SERVICIOS_UI]: (typeof SERVICIOS_UI)[K] extends (...a: infer A) => string
    ? (...a: A) => string
    : (typeof SERVICIOS_UI)[K] extends Record<string, string>
      ? { [P in keyof (typeof SERVICIOS_UI)[K]]: string }
      : string;
};

/** Precio CLP en dígitos desde la tarjeta publicada (no se copia la cifra). */
export function webPrice(): string {
  return (SERVICIOS_CARDS.find((c) => c.id === "web-pymes")?.price ?? "").replace(/\D/g, "");
}

export const SERVICIOS_SEO = {
  title: "Consultoría UX y agencia UX para pymes en Chile · Viento Norte",
  description:
    "Agencia UX para pymes en Chile: revisión de un flujo y web en 72 horas hábiles por $30.000 CLP. Consultoría UX. Viento Norte.",
  canonical: "https://vientonorte.io/servicios/",
} as const;

/** Anclas canónicas de /servicios/. Ningún caso enlaza fuera de estas tres. */
export type ServiciosAnchor = "web-pymes" | "revision-gratis" | "consultoria-ux";
export const SERVICIOS_ANCHORS: readonly ServiciosAnchor[] = ["web-pymes", "revision-gratis", "consultoria-ux"];
/** Anclas con casos en la grilla. #revision-gratis no tiene caso (PO, 1-oct 10:31). */
/**
 * Caso 6 (vientonorte.io · contraste WCAG). Rö, 9-oct: el mockup no cumple.
 * false lo saca de la grilla y de su ancla. El código del caso queda.
 */
export const SERVICIOS_SHOW_VN_WCAG_CASE = false;

export const SERVICIOS_CASE_ANCHORS: readonly ServiciosAnchor[] = SERVICIOS_SHOW_VN_WCAG_CASE
  ? ["web-pymes", "revision-gratis", "consultoria-ux"]
  : ["web-pymes", "consultoria-ux"];

export interface VnCase {
  id: string;
  name: string;
  /** Dos etiquetas por tarjeta: rubro y servicio. */
  tags: { rubro: string; servicio: string };
  summary: string;
  /** Hallazgos o entregables ya documentados en el repo. Sin cifras de resultado. */
  findings: readonly string[];
  /** Diagnóstico inicial. Se rotula «Punto de partida»; nunca es un resultado. */
  startingPoint?: string;
  /** Una imagen real del repo (public/). */
  image: MarketingImage;
  /** Barra del mockup. Mismo marco que Conceptos. */
  addressBar: string;
  mockupFit?: "cover" | "contain";
  /** URL limpia del caso (/casos/<slug>/), sin base de Vite. */
  casoHref?: string;
}

export interface VnCaseGroup {
  anchor: ServiciosAnchor;
  label: string;
  linkLabel: string;
  cases: readonly VnCase[];
}

/** Casos y conceptos son las experiencias de Viento Norte: un discurso, un layout, una tarjeta. */
export const SERVICIOS_EXPERIENCIAS = {
  heading: "Experiencias",
  intro: "Experiencia y método en práctica.",
} as const;

export const SERVICIOS_VN_CASES = {
  heading: SERVICIOS_EXPERIENCIAS.heading,
  intro: SERVICIOS_EXPERIENCIAS.intro,
} as const;

/**
 * Casos de VN agrupados por ancla. Fuentes (todas en el repo):
 * - pyme de mobiliario educacional: problema de BRAND_CASES; entregables de docs/staging/mobiliario-edu-pack/PERMISO.md;
 *   punto de partida = informe SEO WordPress jun. 2022 (inv/pdf/txt/mobiliario-edu-seo.txt L59, L84).
 * - plataforma de comercio en Chile y proyecto inmobiliario de parcelas: en #experiencias van anonimizados
 *   (rubro y trabajo; sin nombre, logo ni URL). Hallazgos del benchmark 2021 (Maraña). Imagen: escala
 *   heurística de CTA, sin marca.
 * - X|CMS y CFO Dashboard «Ratio Irarrázaval»: productos propios de Da Pleisë (marca de Rö). Recortes de
 *   poc-modules/pedidos.png (180,480)-(1440,900) y riesgo.png (180,180)-(1440,620), sin cifras demo.
 * - Dashboard de consultoría estratégica: concepto propio de Rö, anonimizado (Rö, 1-oct 10:37): sin marca del
 *   cliente, sin nombres ni montos. Recorte nuevo (0,540)-(1440,900) de la grilla de módulos.
 * - vientonorte.io: PR #280 (globals.css, vn-tokens.css). Detrás de SERVICIOS_SHOW_VN_WCAG_CASE.
 * Monitas no va en /servicios/ (Rö, 1-oct 10:33). La grilla recibe más tarjetas agregando casos o grupos.
 */
export const SERVICIOS_VN_CASE_GROUPS: readonly VnCaseGroup[] = [
  {
    anchor: "web-pymes",
    label: "Web para Pymes",
    linkLabel: "Ver el servicio: Web para Pymes",
    cases: [
      {
        id: "comercio-chile",
        name: "Plataforma de comercio en Chile",
        tags: { rubro: "E-commerce", servicio: "Diseño" },
        addressBar: "comercio · diagnóstico",
        mockupFit: "contain",
        // Fuente: benchmark 2021 (Maraña). Hallazgos de tienda e Instagram.
        summary:
          "Benchmark de su tienda y su Instagram: faltaba un h1 y el camino a la compra se podía acortar.",
        findings: [
          // L101: rotulación del copy; no hay h1.
          "El copy no rotula bien el contenido: la página no tiene h1.",
          // L140: embudo de conversión.
          "El embudo de compra no cumple los pasos de una buena experiencia.",
          // L129, L195, L214: coordinar publicaciones con destacados.
          "Se pueden acortar los pasos coordinando las publicaciones con los productos destacados de la tienda.",
          // L187, L215-216: datos útiles en historias destacadas.
          "Faltan datos útiles para comprar, como la política de despacho, en las historias destacadas.",
        ],
        image: {
          png: "images/cases/comercio-chile/benchmark-heuristica.png",
          webp: "images/cases/comercio-chile/benchmark-heuristica.webp",
          alt: "Escala heurística de llamados a la acción en una plataforma de comercio en Chile.",
          width: 1200,
          height: 675,
        },
      },
      {
        id: "parcelas-inmobiliario",
        name: "Proyecto inmobiliario de parcelas",
        tags: { rubro: "Inmobiliaria", servicio: "Diseño" },
        addressBar: "parcelas · diagnóstico",
        mockupFit: "contain",
        // Fuente: benchmark 2021 (Maraña). Hallazgos de sitio e Instagram.
        summary:
          "Diagnóstico de su sitio e Instagram: el contacto comercial funciona, pero el sitio necesita mapa de contenidos.",
        findings: [
          // L90, L188.
          "Los llamados a la acción del Instagram no alcanzan.",
          // L101, L188.
          "La rotulación y el uso de íconos se pueden mejorar.",
          // L116, L218.
          "El sitio es responsivo, pero le faltan capas interactivas de contacto comercial.",
          // L131, L189 (fortaleza; el PDF nombra la app de chat, que esta página no menciona: servicios-page.test.tsx).
          "Fortaleza: el cliente queda a un clic del contacto comercial por chat.",
          // L142, L188-189, L199.
          "El embudo de conversión de la web puede mejorar.",
          // L197-198.
          "Hay información útil, pero no está en el feed: si no se busca, no se encuentra.",
          // L168, L190, L216-217.
          "Conviene reorganizar los contenidos según lo que necesita la audiencia.",
        ],
        image: {
          png: "images/cases/parcelas-inmobiliario/benchmark-heuristica.png",
          webp: "images/cases/parcelas-inmobiliario/benchmark-heuristica.webp",
          alt: "Escala heurística de llamados a la acción en un proyecto inmobiliario de parcelas.",
          width: 1200,
          height: 675,
        },
      },
    ],
  },
  ...(SERVICIOS_SHOW_VN_WCAG_CASE
    ? [
        {
          anchor: "revision-gratis",
          label: "Revisión gratis",
          linkLabel: "Ver el servicio: Revisión gratis",
          cases: [
            {
              id: "vientonorte-wcag",
              name: "vientonorte.io · contraste WCAG",
              tags: { rubro: "Consultora / sitio propio", servicio: "Desarrollo" },
              addressBar: "vientonorte · contraste",
              mockupFit: "contain",
              // Fuente: PR #280; src/styles/globals.css:29-30 (antes) y src/styles/vn-tokens.css:34,36 (después).
              summary: "Revisamos nuestro propio sitio con WCAG 2.2 AA y corregimos el contraste de los degradados.",
              findings: [
                "Antes: texto blanco sobre el azul evo, 3,50:1. No pasa AA en texto normal (mínimo 4,5:1).",
                "Corrección: variante 700 del token, 5,76:1, en todo el degradado de marca.",
              ],
              image: {
                png: "images/cases/vientonorte/contraste-antes-despues.png",
                webp: "images/cases/vientonorte/contraste-antes-despues.webp",
                alt: "Antes y después: botón con texto blanco sobre el azul evo (3,50:1, no pasa AA) y sobre el azul evo 700 (5,76:1, pasa AA).",
                width: 1200,
                height: 675,
              },
            },
          ],
        } satisfies VnCaseGroup,
      ]
    : []),
  {
    anchor: "consultoria-ux",
    label: "Consultoría UX",
    linkLabel: "Ver el servicio: Consultoría UX",
    cases: [
      {
        id: "x-cms",
        name: "X|CMS · Da Pleisë",
        tags: { rubro: "Café / retail", servicio: "Desarrollo" },
        addressBar: "x-cms · operaciones",
        mockupFit: "contain",
        // Fuente: src/data/consultoria-demos.ts:24-31 (Figma Sites publicado), public/images/poc-modules/README.md.
        summary:
          "Back-office para un café: punto de venta, productos y clientes en un solo panel, publicado como prototipo navegable.",
        findings: [
          "Punto de venta con catálogo por categoría y carrito",
          "Gestión de productos, clientes y fidelización",
          "Prototipo navegable publicado en Figma Sites",
        ],
        image: {
          ...SERVICIOS_IMAGES.xcms,
          alt: "Panel de X|CMS para Da Pleisë: menú de operaciones, tendencia de ventas y distribución por línea.",
        },
      },
      {
        id: "ratio-irarrazaval",
        name: "CFO Dashboard · Ratio Irarrázaval",
        tags: { rubro: "Café / finanzas pyme", servicio: "Desarrollo" },
        addressBar: "ratio · dashboard",
        mockupFit: "contain",
        // Fuente: README de vientonorte/dashfin («Da Pleisë — CFO Dashboard»), live vientonorte.github.io/dashfin/.
        summary:
          "Dashboard financiero para un local de café con tres líneas de negocio, con vistas distintas para CFO, socio y equipo.",
        findings: [
          "Vistas por rol: CFO, socio-gerente y colaborador",
          "Arquitectura de pestañas consolidada",
          "Publicado como dashboard en vivo",
        ],
        image: {
          png: "images/products/ratio/cfo-dashboard.png",
          webp: "images/products/ratio/cfo-dashboard.webp",
          alt: "CFO Dashboard del local de Irarrázaval: encabezado y selector de vista por rol.",
          width: 1260,
          height: 709,
        },
      },
      {
        id: "mobiliario-edu",
        name: "Edu 21",
        casoHref: "/casos/mobiliario-edu/",
        tags: { rubro: "Edtech", servicio: "Diseño" },
        addressBar: "edu 21 · estrategia",
        mockupFit: "contain",
        // Brief vn-productos-grilla-2026-10-01 §2; etapas en docs/staging/mobiliario-edu-pack/PERMISO.md.
        // Nombre público Edu 21: instrucción de Rö, 17 dic 2026. El id y las imágenes siguen en mobiliario-edu.
        summary: "Taller de diseño de servicios en tres etapas: heurística, estrategia y herramientas comerciales.",
        findings: [
          "Heurística del sitio web: CTA, rotulación y contenido desactualizado",
          "Chatbot sin árbol de respuestas, con correo integrado",
          "Estrategia de servicios y productos",
          "Pitch comercial y storyboard del servicio",
        ],
        // Diagnóstico base, no resultado: informe «SEO - WORDPRES» (mobiliario-edu-seo.pdf, jun. 2022) → inv/pdf/txt/mobiliario-edu-seo.txt
        // L59 «15.4 segundos» y L84 «CALIFICACIÓN : Deficiente» (box de ops).
        startingPoint: "Informe SEO del sitio (junio de 2022): carga de 15,4 s y SEO «Deficiente».",
        image: {
          png: "images/cases/mobiliario-edu/03-service-strategy.png",
          alt: "Mapa de estrategia de servicio de Edu 21 (detalle difuminado por confidencialidad).",
          width: 1200,
          height: 672,
        },
      },
      {
        id: "coworking",
        name: "Coworking",
        tags: { rubro: "Espacios de trabajo", servicio: "Diseño" },
        addressBar: "coworking · embudo",
        mockupFit: "contain",
        // Hallazgos ya publicados en el arsenal (method-funnel-structure, a11y, i18n, service-discovery).
        // Nombre en la grilla: instrucción de Rö, 17 dic 2026. Imagen en cases/coworking, no en method/.
        summary:
          "Diagnóstico del sitio y de las redes: el embudo, el idioma y la oferta no estaban listos para el prospecto.",
        findings: [
          "El embudo tiene pasos, pero están mal aplicados al prospecto.",
          "Falta un segundo idioma y el texto no está pensado para quien no es local.",
          "El contraste y la lectura fallan.",
          "Los servicios están escondidos y hay poca información de cara al prospecto.",
        ],
        image: {
          png: "images/cases/coworking/funnel-structure.png",
          alt: "Hallazgo de embudo de un coworking: pasos suficientes, mal aplicados al prospecto.",
          width: 825,
          height: 1400,
        },
      },
      {
        id: "pasos-de-gigante",
        name: "Pasos de Gigante",
        tags: { rubro: "Ciudad", servicio: "Diseño" },
        addressBar: "pasos de gigante · propuesta",
        mockupFit: "contain",
        // Propuesta docx, 15 ene 2022. Equipo Rodrigo Gaete. No es un producto lanzado.
        summary:
          "Propuesta de 2022 para el concurso de innovación ciudadana de Providencia. No es un producto lanzado.",
        findings: [
          "Personas mayores con movilidad reducida en la comuna.",
          "Cartografía social, encuesta y un manual de servicios co-diseñado.",
          "Canvas: app accesible, juntas de vecinos, web, móvil y mensajería.",
        ],
        startingPoint: "Concurso de innovación ciudadana, Municipalidad de Providencia, 15 de enero de 2022.",
        image: {
          png: "images/cases/pasos-de-gigante/canvas.png",
          alt: "Canvas de Pasos de Gigante: propuesta de valor, canales y personas con movilidad reducida.",
          width: 1600,
          height: 1038,
        },
      },
      {
        id: "consultoria-estrategica",
        name: "Dashboard de consultoría estratégica",
        tags: { rubro: "Consultoría", servicio: "Diseño" },
        addressBar: "consultoría · módulos",
        mockupFit: "contain",
        // Concepto propio de Rö, anonimizado (Rö, 1-oct 10:37). Sin marca del cliente, nombres ni montos.
        summary:
          "Propuesta ejecutiva interactiva para una consultora: el plan de transformación digital ordenado en módulos navegables.",
        findings: [
          "Contexto estratégico y oportunidad de negocio",
          "Propuesta de plataforma y hoja de ruta",
          "Módulos navegables en vez de un documento largo",
        ],
        image: {
          png: "images/products/consultoria-estrategica/modulos.png",
          webp: "images/products/consultoria-estrategica/modulos.webp",
          alt: "Grilla de módulos estratégicos de la propuesta: contexto, oportunidad, plataforma y hoja de ruta.",
          width: 1440,
          height: 810,
        },
      },
    ],
  },
];

/** Pieza de la misma grilla de experiencias. Sigue en #conceptos para no mezclar estas marcas con los casos de cliente. */
export interface ConceptCase {
  id: string;
  name: string;
  tags: { rubro: string; servicio: string };
  summary: string;
  findings: string[];
  addressBar: string;
  /** Portada (mockup). Ausente = solo cuando los placeholders de QA están activos (MASCOTAPP). */
  image?: MarketingImage;
  origin?: { label: string; note: string };
  /** browser = estándar de tarjeta (16:10). phone = una sola pantalla móvil. */
  mockupVariant?: "browser" | "phone";
  /** cover recorta a 16:10. contain muestra la pantalla entera. */
  mockupFit?: "cover" | "contain";
  /** Escala entera para un archivo de pocos píxeles. 2 = cada píxel de origen se pinta 2×2. */
  pixelScale?: number;
}

export const SERVICIOS_CONCEPTOS = SERVICIOS_EXPERIENCIAS;

/**
 * Claro, Walmart y Transvip: encargos de la marca, en el currículum.
 * MASCOTAPP no tiene imagen: vive solo en conceptCases() del build QA (ver abajo).
 * Monitas no entra.
 */
export const SERVICIOS_CONCEPTOS_CASES: readonly ConceptCase[] = [
  {
    id: "claro",
    name: "Claro",
    tags: { rubro: "Telecomunicaciones", servicio: "Diseño" },
    summary:
      "Encargo de Claro, vía Havas. Siguen en producción. Nav y tienda de equipos: header, filtros y la primera fila de productos.",
    findings: [
      "Rediseño de la navegación principal",
      "Rediseño de la tienda de equipos",
      "Esos diseños siguen en producción",
    ],
    addressBar: "claro · tienda equipos",
    image: {
      png: "images/cases/claro/tienda-equipos-screen.png",
      webp: "images/cases/claro/tienda-equipos-screen.webp",
      alt: "Tienda de equipos Claro: header, filtros y primera fila de celulares.",
      width: 1692,
      height: 1058,
    },
  },
  {
    id: "walmart",
    name: "Walmart",
    tags: { rubro: "Retail", servicio: "News" },
    summary:
      "Encargo de la marca, en el equipo de conversión y diseño. Mayo — junio 2022. La pieza es un correo con la cabecera Lider.",
    findings: ["Diseño y contenido para canales digitales", "Marca Lider en la cabecera"],
    addressBar: "lider · correo",
    mockupFit: "contain",
    pixelScale: 2,
    image: {
      png: "images/cases/walmart/catalogo-screen.png",
      webp: "images/cases/walmart/catalogo-screen.webp",
      alt: "Correo de Walmart Chile con la cabecera Lider, en los píxeles del archivo de origen.",
      width: 125,
      height: 117,
    },
  },
  {
    id: "transvip",
    name: "Sistema de diseño · App Cliente Transvip",
    tags: { rubro: "Movilidad / transporte", servicio: "Diseño" },
    summary:
      "Encargo del equipo de producto de Transvip. Julio 2022 — septiembre 2023. Sistema de diseño para la app de clientes: principios, componentes y pruebas de tarjetas.",
    findings: [
      "Propósito definido: acortar los tiempos de diseño del producto",
      "Librería de componentes (átomos a templates) con base en Material UI",
      "Pruebas de tarjetas y pestañas para la app móvil",
    ],
    addressBar: "transvip · system design",
    mockupFit: "contain",
    image: {
      png: "images/cases/transvip/system-design-proposito.png",
      webp: "images/cases/transvip/system-design-proposito.webp",
      alt: "Lámina Propósito del sistema de diseño de la app Transvip: objetivos, por qué, beneficios y usuarios del equipo interno.",
      width: 1200,
      height: 750,
    },
  },
];

/**
 * MASCOTAPP (PendingSlot, sin imagen) solo en el build QA (base /qa/). La comparación usa
 * import.meta.env.BASE_URL en línea: en el build de prod Vite la reemplaza por "/" y el
 * minificador elimina la rama, así el texto no llega al bundle público
 * (guarda: scripts/check-prod-no-mascotapp.sh). En vitest se evalúa en runtime (vi.stubEnv).
 */
export function conceptCases(): readonly ConceptCase[] {
  if (import.meta.env.BASE_URL === "/qa/") {
    return [
      ...SERVICIOS_CONCEPTOS_CASES,
      {
        id: "mascotapp",
        name: "MASCOTAPP",
        tags: { rubro: "App móvil · mascotas", servicio: "Diseño" },
        summary: "Concepto de app móvil para el cuidado de mascotas, trabajado desde los flujos de usuario.",
        findings: ["Flujos de usuario por tarea", "Pantallas móviles", "Kit de interfaz e íconos"],
        addressBar: "mascotapp · concepto",
      },
    ];
  }
  return SERVICIOS_CONCEPTOS_CASES;
}
