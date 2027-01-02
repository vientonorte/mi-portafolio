/**
 * Prototipos de trayectoria (ro): trabajo ANTERIOR a Viento Norte (empleos y encargos).
 * Los casos de clientes de Viento Norte viven en la sección «Casos Viento Norte» (metodo-ro-cases.ts).
 *
 * Reglas (PO + Rö, 2-dic-2026):
 *  - Sin enlaces ni embeds de Figma (NAVIGABLE_PROTOTYPES sigue vacío): solo capturas.
 *  - `year` solo si tiene fuente (periodo del cargo en experience-data.ts, fecha en repo/SSOT o nombre de archivo
 *    del SSOT de Figma). Sin fuente → se omite.
 *  - Cifras: solo las que ya están en experience-data.ts / docs/SSOT-TRAYECTORIA-CIFRAS.md.
 *  - Encargos hechos mientras Rö trabajaba en una agencia: se atribuyen a la agencia que respaldan las fuentes
 *    (Claro → Havas; AVEM → Valuesite). Sin fuente que ligue el trabajo a una agencia concreta: «vía agencia».
 *  - Clientes que no están en el canon se quedan sin nombre (H1–H3). Nada de nombres de personas en capturas ni en alt.
 *  - Cada captura se genera con scripts/ro-prototipos-capturas.py (recorte y relleno plano deterministas).
 */
import type { Language } from "../lib/i18n";

export type Localized = Record<Language, string>;

export interface CareerPrototypeShot {
  /** Archivo en public/images/ro-prototipos/ (webp). */
  file: string;
  /** Dimensiones intrínsecas del webp (las verifica un test). */
  width: number;
  height: number;
  /** Describe la interfaz, sin nombres de personas. */
  alt: Localized;
}

export interface CareerPrototype {
  id: string;
  project: Localized;
  /** Cliente o agencia. */
  org: Localized;
  /** Solo con fuente. */
  year?: Localized;
  /** Se omite si no hay fuente del rol específico. */
  role?: Localized;
  description: Localized;
  /** 1 o 2 capturas. */
  shots: readonly CareerPrototypeShot[];
}

const VIA_AGENCIA: Localized = { es: "Cliente no publicado · vía agencia", en: "Client not named · via agency" };
const DISENO_UXUI: Localized = { es: "Diseño UX/UI", en: "UX/UI design" };

export const CAREER_PROTOTYPES: readonly CareerPrototype[] = [
  {
    id: "a1-sura-onboarding",
    project: { es: "Onboarding de asesores · plataforma RIA para EE. UU.", en: "Advisor onboarding · RIA platform for the US" },
    org: { es: "SURA Investments", en: "SURA Investments" },
    year: { es: "2024", en: "2024" },
    role: { es: "UX Lead · UX/UI", en: "UX Lead · UX/UI" },
    description: {
      es: "UX/UI del onboarding de asesores: datos generales del negocio, perfilamiento de la inversión y tipo de asesoramiento. Release v1 en septiembre de 2024.",
      en: "UX/UI for advisor onboarding: general business data, investment profiling and advisory type. Release v1 in September 2024.",
    },
    shots: [
      {
        file: "a1-sura-onboarding.webp",
        width: 1100,
        height: 584,
        alt: {
          es: "Portátil con la pantalla de onboarding de asesores: título, pasos del proceso a la izquierda y formulario de datos generales con opciones de tipo de asesoramiento.",
          en: "Laptop showing the advisor onboarding screen: title, process steps on the left and a general data form with advisory type options.",
        },
      },
    ],
  },
  {
    id: "a5-sura-sistema-diseno",
    project: { es: "Sistema de diseño · pipeline de componentes", en: "Design system · component pipeline" },
    org: { es: "SURA Investments", en: "SURA Investments" },
    description: {
      es: "Proceso para crear y mantener componentes del sistema de diseño: explorar, refinar, documentar e implementar.",
      en: "Process for creating and maintaining design system components: explore, refine, document and implement.",
    },
    shots: [
      {
        file: "a5-sura-sistema-diseno.webp",
        width: 1200,
        height: 341,
        alt: {
          es: "Diagrama de cuatro etapas del sistema de diseño: Explorar, Refinar, Documentar e Implementación, unidas por flechas.",
          en: "Four-stage design system diagram: Explore, Refine, Document and Implementation, connected by arrows.",
        },
      },
    ],
  },
  {
    id: "a6-sura-analisis-dei",
    project: { es: "Dashboard de análisis con IA", en: "AI analysis dashboard" },
    org: { es: "SURA Investments", en: "SURA Investments" },
    description: {
      es: "Prueba de concepto de un dashboard para cargar y analizar documentos de especificación de inversión.",
      en: "Proof of concept for a dashboard to upload and analyse investment specification documents.",
    },
    shots: [
      {
        file: "a6-sura-analisis-dei.webp",
        width: 1200,
        height: 750,
        alt: {
          es: "Dashboard oscuro «Análisis de DEI»: pestañas de carga, análisis y auditoría, zona para arrastrar un PDF y biblioteca local.",
          en: "Dark «DEI Analysis» dashboard: upload, analysis and audit tabs, a PDF drop area and a local library.",
        },
      },
    ],
  },
  {
    id: "a9-sura-celula-evolutiva",
    project: { es: "Flujo de trabajo · célula evolutiva", en: "Workflow · evolutionary team" },
    org: { es: "SURA Investments", en: "SURA Investments" },
    description: {
      es: "Propuesta del flujo de trabajo de la célula evolutiva para la nueva web: desde la planificación previa hasta el desarrollo, las pruebas y la revisión.",
      en: "Proposed workflow for the evolutionary team behind the new website: from pre-planning to development, testing and review.",
    },
    shots: [
      {
        file: "a9-sura-celula-evolutiva.webp",
        width: 1400,
        height: 791,
        alt: {
          es: "Diagrama de seis etapas del flujo de trabajo de la célula evolutiva SURA, con objetivos, participantes y entregables por rol.",
          en: "Six-stage workflow diagram for the SURA evolutionary team, with objectives, participants and deliverables by role.",
        },
      },
    ],
  },
  {
    id: "b1-transvip-system-design",
    project: { es: "Sistema de diseño · app de clientes", en: "Design system · customer app" },
    org: { es: "Transvip Chile", en: "Transvip Chile" },
    year: { es: "2022–2023", en: "2022–2023" },
    role: { es: "Senior Product Designer", en: "Senior Product Designer" },
    description: {
      es: "Sistema de diseño de la app de clientes: 130+ componentes propios sobre Material UI, para web y app. La lámina resume el propósito del sistema.",
      en: "Design system for the customer app: 130+ own components built on Material UI, for web and app. The slide summarises the system's purpose.",
    },
    shots: [
      {
        file: "b1-transvip-system-design.webp",
        width: 1200,
        height: 750,
        alt: {
          es: "Lámina «Propósito» del sistema de diseño: objetivos, motivo, beneficios y usuarios, con el logo de la empresa en una columna lateral.",
          en: "«Purpose» slide of the design system: objectives, rationale, benefits and users, with the company logo in a side column.",
        },
      },
    ],
  },
  {
    id: "b3-transvip-reserva-pasajeros",
    project: { es: "App de pasajeros · flujo de reserva", en: "Passenger app · booking flow" },
    org: { es: "Transvip Chile", en: "Transvip Chile" },
    year: { es: "2022–2023", en: "2022–2023" },
    role: { es: "Senior Product Designer", en: "Senior Product Designer" },
    description: {
      es: "Selección del servicio de traslado al aeropuerto en web y móvil: tipo de vehículo, equipaje permitido y fechas del viaje.",
      en: "Airport transfer service selection on web and mobile: vehicle type, baggage allowance and travel dates.",
    },
    shots: [
      {
        file: "b3-transvip-reserva-desktop.webp",
        width: 1100,
        height: 589,
        alt: {
          es: "Portátil con la reserva web de Transvip: cinco pasos, tres opciones de vehículo y campos de fecha y hora de ida y vuelta.",
          en: "Laptop showing Transvip web booking: five steps, three vehicle options and date and time fields for departure and return.",
        },
      },
      {
        file: "b3-transvip-reserva-mobile.webp",
        width: 425,
        height: 838,
        alt: {
          es: "Teléfono con la app Transvip: lista de van compartida, auto y van exclusiva, y botones para volver o continuar.",
          en: "Phone showing the Transvip app: list of shared van, car and exclusive van options, with back and continue buttons.",
        },
      },
    ],
  },
  {
    id: "b4-transvip-flujo-reserva",
    project: { es: "Mapa de flujo · viaje programado o inmediato", en: "Flow map · scheduled or immediate trip" },
    org: { es: "Transvip Chile", en: "Transvip Chile" },
    year: { es: "2022–2023", en: "2022–2023" },
    role: { es: "Senior Product Designer", en: "Senior Product Designer" },
    description: {
      es: "Diagrama del recorrido de reserva según el tipo de viaje, con selección de fecha y hora, dirección y disponibilidad de servicios.",
      en: "Diagram of the booking journey by trip type, including date and time selection, address and service availability.",
    },
    shots: [
      {
        file: "b4-transvip-flujo-reserva.webp",
        width: 1000,
        height: 1148,
        alt: {
          es: "Diagrama de flujo de reserva que se divide entre viaje programado y viaje inmediato, con decisiones de disponibilidad y precio.",
          en: "Booking flowchart splitting into scheduled and immediate trips, with availability and price decisions.",
        },
      },
    ],
  },
  {
    id: "c1-karri-calculadora",
    project: { es: "Calculadora de ganancias · shoppers", en: "Earnings calculator · shoppers" },
    org: { es: "Karri by Transvip", en: "Karri by Transvip" },
    year: { es: "2022–2023", en: "2022–2023" },
    role: { es: "Lead UX · vertical Shoppers", en: "Lead UX · Shoppers vertical" },
    description: {
      es: "Wireframe de la calculadora de ganancias: el shopper simula sus ganancias a partir de kilómetros, pedidos, productos y días trabajados.",
      en: "Earnings calculator wireframe: the shopper simulates earnings from kilometres, orders, products and days worked.",
    },
    shots: [
      {
        file: "c1-karri-calculadora.webp",
        width: 383,
        height: 508,
        alt: {
          es: "Pantalla móvil con la pestaña «Calculadora de ganancias»: campos de kilómetros, cliente, pedidos, productos y días, y un resumen con la ganancia proyectada.",
          en: "Mobile screen with the «Earnings calculator» tab: fields for kilometres, client, orders, products and days, and a summary with the projected earnings.",
        },
      },
    ],
  },
  {
    id: "c3-karri-shopper-wireframes",
    project: { es: "Prototipo shopper · menú y capacitación", en: "Shopper prototype · menu and training" },
    org: { es: "Karri by Transvip", en: "Karri by Transvip" },
    year: { es: "2022–2023", en: "2022–2023" },
    role: { es: "Lead UX · vertical Shoppers", en: "Lead UX · Shoppers vertical" },
    description: {
      es: "Wireframes de la app de shoppers con criterios de aceptación por pantalla. Se muestran el menú y la elección de capacitación.",
      en: "Wireframes for the shopper app with acceptance criteria per screen. The menu and the training selection are shown.",
    },
    shots: [
      {
        file: "c3-karri-menu.webp",
        width: 375,
        height: 667,
        alt: {
          es: "Menú lateral de la app de shoppers: perfil, notificaciones, pagos, capacitaciones, preguntas frecuentes y cierre de sesión.",
          en: "Side menu of the shopper app: profile, notifications, payments, training, FAQ and sign out.",
        },
      },
      {
        file: "c3-karri-capacitacion.webp",
        width: 322,
        height: 560,
        alt: {
          es: "Pantalla de capacitación: lista de tres cursos con flecha y botón «Avanzar».",
          en: "Training screen: a list of three courses with arrows and an «Advance» button.",
        },
      },
    ],
  },
  {
    id: "c4-karri-workshop",
    project: { es: "Taller de estrategia de producto", en: "Product strategy workshop" },
    org: { es: "Karri by Transvip", en: "Karri by Transvip" },
    year: { es: "Agosto 2023", en: "August 2023" },
    role: { es: "Lead UX y facilitador", en: "Lead UX and facilitator" },
    description: {
      es: "Taller de 3 sesiones: brief colaborativo, journey map del shopper y priorización de MVPs con OKR. El tablero muestra misión, objetivos y resultados clave.",
      en: "3-session workshop: collaborative brief, shopper journey map and MVP prioritisation with OKRs. The board shows mission, objectives and key results.",
    },
    shots: [
      {
        file: "c4-karri-okrs.webp",
        width: 1600,
        height: 1068,
        alt: {
          es: "Tablero de OKR: una misión sobre fidelización, dos objetivos con sus iniciativas y cinco tarjetas de resultados clave con prioridad.",
          en: "OKR board: one mission about retention, two objectives with their initiatives and five key-result cards with priority.",
        },
      },
    ],
  },
  {
    id: "c5-karri-registro-shopper",
    project: { es: "Onboarding · registro de shoppers", en: "Onboarding · shopper registration" },
    org: { es: "Karri by Transvip", en: "Karri by Transvip" },
    year: { es: "2022–2023", en: "2022–2023" },
    role: { es: "Lead UX", en: "UX Lead" },
    description: {
      es: "Wireframe del registro de nuevos shoppers: nombre, apellido, correo y creación de contraseña.",
      en: "Wireframe of new shopper registration: first name, last name, email and password creation.",
    },
    shots: [
      {
        file: "c5-karri-registro-shopper.webp",
        width: 325,
        height: 451,
        alt: {
          es: "Wireframe móvil de Karri con el formulario de registro de shopper: campos vacíos de nombre, apellido, correo y contraseña.",
          en: "Karri mobile wireframe with the shopper registration form: empty first name, last name, email and password fields.",
        },
      },
    ],
  },
  {
    id: "d1-claro-tienda-navegacion",
    project: { es: "Navegación principal y tienda de equipos", en: "Main navigation and device store" },
    org: { es: "Claro · vía Havas Group Chile", en: "Claro · via Havas Group Chile" },
    year: { es: "2021–2022", en: "2021–2022" },
    role: { es: "Maquetación y rediseño front", en: "Front-end layout and redesign" },
    description: {
      es: "Rediseño de la navegación principal y de la tienda de equipos de Claro Chile, en el equipo de mejoras. Se muestran la tienda en escritorio y la propuesta móvil.",
      en: "Redesign of the main navigation and the device store for Claro Chile, in the improvements team. The desktop store and the mobile proposal are shown.",
    },
    shots: [
      {
        file: "d1-claro-tienda-equipos.webp",
        width: 1200,
        height: 750,
        alt: {
          es: "Tienda de equipos en escritorio: filtros a la izquierda y una grilla de tarjetas de teléfonos con precio, descuento y botón de compra.",
          en: "Desktop device store: filters on the left and a grid of phone cards with price, discount and a buy button.",
        },
      },
      {
        file: "d1-claro-tienda-mobile.webp",
        width: 406,
        height: 1372,
        alt: {
          es: "Tienda de equipos en móvil: cabecera con banner, accesos por tipo de plan, filtro por marca y tarjetas de teléfonos de dos en dos.",
          en: "Mobile device store: header with banner, plan-type shortcuts, brand filter and phone cards two per row.",
        },
      },
    ],
  },
  {
    id: "d2-claro-portal-carrito",
    project: { es: "Portal comercial · carrito móvil", en: "Sales portal · mobile cart" },
    org: { es: "Claro · vía Havas Group Chile", en: "Claro · via Havas Group Chile" },
    role: { es: "Maquetación y rediseño front", en: "Front-end layout and redesign" },
    description: {
      es: "Carrito y resumen de pedido de servicios del portal comercial, en móvil.",
      en: "Cart and order summary for services in the sales portal, on mobile.",
    },
    shots: [
      {
        file: "d2-claro-carrito-mobile.webp",
        width: 435,
        height: 1600,
        alt: {
          es: "Pantalla móvil «Tu carrito»: detalle del plan contratado, resumen del pedido con subtotal e impuestos y botón para continuar la compra.",
          en: "Mobile «Your cart» screen: contracted plan details, order summary with subtotal and taxes and a button to continue the purchase.",
        },
      },
    ],
  },
  {
    id: "d4-claro-internet-satelital",
    project: { es: "Portal comercial · internet satelital", en: "Sales portal · satellite internet" },
    org: { es: "Claro · vía Havas Group Chile", en: "Claro · via Havas Group Chile" },
    role: { es: "Maquetación y rediseño front", en: "Front-end layout and redesign" },
    description: {
      es: "Página móvil del portal comercial que presenta y explica el servicio de internet satelital.",
      en: "Mobile page of the sales portal presenting and explaining the satellite internet service.",
    },
    shots: [
      {
        file: "d4-claro-internet-satelital.webp",
        width: 375,
        height: 1438,
        alt: {
          es: "Página móvil de Claro sobre internet satelital: imagen de una ciudad, ilustración de un satélite, descripción y botón «Conoce más».",
          en: "Claro mobile page about satellite internet: city image, satellite illustration, description and a «Learn more» button.",
        },
      },
    ],
  },
  {
    id: "d3-claro-comparador",
    project: { es: "Tienda de equipos · comparador", en: "Device store · comparison" },
    org: { es: "Claro · vía Havas Group Chile", en: "Claro · via Havas Group Chile" },
    year: { es: "2021", en: "2021" },
    role: { es: "Maquetación y rediseño front", en: "Front-end layout and redesign" },
    description: {
      es: "Comparador de equipos de la tienda: tres teléfonos lado a lado con una tabla de características.",
      en: "Store device comparison: three phones side by side with a specifications table.",
    },
    shots: [
      {
        file: "d3-claro-comparador.webp",
        width: 1200,
        height: 1326,
        alt: {
          es: "Página «Compara equipos»: tres tarjetas de teléfonos con precio y una cuarta para agregar otro, y debajo una tabla de características.",
          en: "«Compare devices» page: three phone cards with price and a fourth one to add another, with a specifications table below.",
        },
      },
    ],
  },
  {
    id: "f1-avem-landing",
    project: { es: "AVEM · landing page móvil", en: "AVEM · mobile landing page" },
    org: { es: "AVEM · vía Valuesite Ltda", en: "AVEM · via Valuesite Ltda" },
    year: { es: "2021", en: "2021" },
    role: { es: "Líder de diseño", en: "Design Lead" },
    description: {
      es: "Prototipo en Figma de la landing page móvil de una plataforma de gestión de equipos y traslado de personal para empresas: portada, «qué es» y puntos clave.",
      en: "Figma prototype of the mobile landing page for a team-management and staff-transport platform for companies: cover, «what it is» and key points.",
    },
    shots: [
      {
        file: "f1-avem-hero.webp",
        width: 320,
        height: 560,
        alt: {
          es: "Portada móvil de la landing: logo, titular, botón «Contáctanos», maqueta de la plataforma en un portátil y botón «Sí, quiero una demo».",
          en: "Mobile landing cover: logo, headline, «Contact us» button, a laptop mockup of the platform and a «Yes, I want a demo» button.",
        },
      },
      {
        file: "f1-avem-plataforma.webp",
        width: 320,
        height: 645,
        alt: {
          es: "Sección «Qué es»: texto descriptivo, foto de maquinaria de faena y una línea de tiempo con cinco puntos clave.",
          en: "«What it is» section: descriptive text, a photo of worksite machinery and a timeline with five key points.",
        },
      },
    ],
  },
  {
    id: "f2-avex-landing",
    project: { es: "AVEX · landing móvil", en: "AVEX · mobile landing" },
    org: { es: "Valuesite Ltda", en: "Valuesite Ltda" },
    year: { es: "2021", en: "2021" },
    description: {
      es: "Wireframes de la landing móvil de AquíVoy Express: portada con video demo, menú de navegación y formulario para solicitar una demo.",
      en: "Wireframes of the AquíVoy Express mobile landing: cover with a demo video, navigation menu and a form to request a demo.",
    },
    shots: [
      {
        file: "f2-avex-landing.webp",
        width: 1200,
        height: 675,
        alt: {
          es: "Tres wireframes móviles de AquíVoy Express: portada con espacio para video, menú desplegado y formulario de contacto vacío.",
          en: "Three AquíVoy Express mobile wireframes: cover with a video placeholder, expanded menu and empty contact form.",
        },
      },
    ],
  },
  {
    id: "f3-ava-alertas",
    project: { es: "AVA · gestión de alertas", en: "AVA · alert management" },
    org: { es: "Valuesite Ltda", en: "Valuesite Ltda" },
    description: {
      es: "Pantallas del sistema centralizado de gestión de alertas AVA: notificaciones, administración de contactos y primeros pasos.",
      en: "Screens from the AVA centralized alert management system: notifications, contact management and getting started.",
    },
    shots: [
      {
        file: "f3-ava-alertas.webp",
        width: 1200,
        height: 675,
        alt: {
          es: "Cuatro pantallas móviles de AVA sobre fondo rosado: notificaciones, administración de contactos e instrucciones iniciales con ilustraciones.",
          en: "Four AVA mobile screens on a pink background: notifications, contact management and initial instructions with illustrations.",
        },
      },
    ],
  },
  {
    id: "f4-valuesite-sitio-mobile",
    project: { es: "Sitio corporativo · wireframes móviles", en: "Corporate website · mobile wireframes" },
    org: { es: "Valuesite Ltda", en: "Valuesite Ltda" },
    description: {
      es: "Wireframes móviles del sitio de Valuesite: propuesta de valor, diferenciadores y solicitud de demo.",
      en: "Mobile wireframes of the Valuesite website: value proposition, differentiators and demo request.",
    },
    shots: [
      {
        file: "f4-valuesite-sitio-mobile.webp",
        width: 1200,
        height: 675,
        alt: {
          es: "Tres wireframes móviles en escala de grises con la propuesta de valor, los diferenciadores y la invitación a solicitar una demo.",
          en: "Three greyscale mobile wireframes showing the value proposition, differentiators and an invitation to request a demo.",
        },
      },
    ],
  },
  {
    id: "h1-app-participacion-vecinal",
    project: { es: "App de participación vecinal", en: "Neighbourhood participation app" },
    org: VIA_AGENCIA,
    role: DISENO_UXUI,
    description: {
      es: "App móvil para buscar documentos municipales por categoría, unidad vecinal o palabras clave (transparencia activa): propuesta de valor, búsqueda y listado por categoría.",
      en: "Mobile app to search municipal documents by category, neighbourhood unit or keywords (active transparency): value proposition, search and category listing.",
    },
    shots: [
      {
        file: "h1-vecinal-onboarding.webp",
        width: 1200,
        height: 536,
        alt: {
          es: "Cinco pantallas móviles en degradado: presentación de la app, elección del tipo de búsqueda y tres formularios de búsqueda por categoría, unidad vecinal y palabras clave.",
          en: "Five mobile screens on a gradient: app introduction, choice of search type and three search forms by category, neighbourhood unit and keywords.",
        },
      },
      {
        file: "h1-vecinal-categorias.webp",
        width: 350,
        height: 1335,
        alt: {
          es: "Pantalla móvil con la lista de categorías de transparencia, cada una con la cantidad de documentos relacionados.",
          en: "Mobile screen with the list of transparency categories, each with its number of related documents.",
        },
      },
    ],
  },
  {
    id: "h2-landing-ecommerce",
    project: { es: "Landing de e-commerce móvil", en: "Mobile e-commerce landing" },
    org: VIA_AGENCIA,
    role: DISENO_UXUI,
    description: {
      es: "Landing móvil de e-commerce con categorías, ofertas y tarjetas de producto con precio, valoración y carro.",
      en: "Mobile e-commerce landing with categories, offers and product cards with price, rating and cart.",
    },
    shots: [
      {
        file: "h2-landing-ecommerce.webp",
        width: 375,
        height: 1290,
        alt: {
          es: "Pantalla móvil con tres íconos de categoría y tres listas de ofertas; cada tarjeta muestra foto, precio, estrellas y un botón de carro.",
          en: "Mobile screen with three category icons and three offer lists; each card shows a photo, price, stars and a cart button.",
        },
      },
    ],
  },
  {
    id: "h3-app-pedidos-restaurante",
    project: { es: "App de pedidos de restaurante", en: "Restaurant ordering app" },
    org: VIA_AGENCIA,
    role: DISENO_UXUI,
    description: {
      es: "Flujo de usuario de una app de pedidos de restaurante, del registro al pago. Se muestran el inicio con categorías y el detalle de un plato.",
      en: "User flow for a restaurant ordering app, from sign-up to payment. The home with categories and a dish detail are shown.",
    },
    shots: [
      {
        file: "h3-pedidos-inicio.webp",
        width: 411,
        height: 823,
        alt: {
          es: "Pantalla de inicio: saludo, buscador de platos, categorías en círculos y tarjetas de platos con foto y valoración.",
          en: "Home screen: greeting, dish search, categories in circles and dish cards with photo and rating.",
        },
      },
      {
        file: "h3-pedidos-detalle.webp",
        width: 411,
        height: 823,
        alt: {
          es: "Detalle de un plato: foto, valoración, datos nutricionales, descripción, selector de cantidad y botón para agregar a la mesa.",
          en: "Dish detail: photo, rating, nutrition facts, description, quantity selector and an add-to-table button.",
        },
      },
    ],
  },
];

/** Ruta pública (respeta BASE_URL) de una captura. */
export function careerPrototypeSrc(file: string, base: string = import.meta.env.BASE_URL || "/"): string {
  return `${base}images/ro-prototipos/${file}`;
}
