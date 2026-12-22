/**
 * /en/servicios/ — traducción fiel del ES publicado (servicios-content.ts). Misma forma.
 * Reglas PO (4-dic): mismos precios en CLP (se importan, no se copian ni se convierten),
 * sin promesas nuevas, sin «free»/«gratis» en title, description, OG ni JSON-LD.
 * Los valores de intent quedan en español (worker + generate_lead); solo cambia la etiqueta.
 */
import { CONTACT_RESPONSE_SLA_EN } from "../components/molecules/PrivacyNotice";
import {
  SERVICIOS_CARDS,
  SERVICIOS_IMAGES,
  webPrice,
  type ServicioCard,
  type ServiciosFormCopy,
  type ServiciosIntent,
  type ServiciosUiCopy,
} from "./servicios-content";

export const WEB_PYMES_DELIVERY_EN = "72 business hours";

export const SERVICIOS_IMAGE_ALT_EN = {
  ejemplo: "Example of a website for a small business. Illustrative mockup, no figures or prices.",
} as const;

function esCard(id: string): ServicioCard {
  const card = SERVICIOS_CARDS.find((c) => c.id === id);
  if (!card) throw new Error(`servicios-content.en: falta la tarjeta ${id}`);
  return card;
}

export const SERVICIOS_HERO_EN = {
  badge: "Viento Norte · small businesses",
  eyebrow: "Services",
  title: "Technology for businesses: choose how we start.",
  audience: "Choose the step and follow the path.",
  ctaPrimary: "Write to us",
  ctaSecondary: "See the options",
} as const;

const AUDIENCE_WEB =
  "For entrepreneurs and small businesses that sell only through social media today and need a page with their brand.";
const AUDIENCE_REVIEW =
  "For small businesses that already have a website, store or form and want to know whether anyone can use it.";
const FOR_WHOM_UX = "For small businesses in Chile that need to organize a digital flow or process on their CMS or CRM.";

const web = esCard("web-pymes");
const review = esCard("revision-gratis");
const ux = esCard("consultoria-ux");

export const SERVICIOS_CARDS_EN: ServicioCard[] = [
  {
    ...web,
    eyebrow: "Website in 72 hours",
    title: "Website for small businesses in 72 hours",
    audience: AUDIENCE_WEB,
    closedScope:
      "Includes one page with your brand, a form and 1 round of changes. Domain, hosting and online store are quoted separately.",
    forWhom: AUDIENCE_WEB,
    includes: [
      "One page: who you are, what you offer and how to reach you.",
      "Your logo, colors and copy; not a generic template.",
      "Contact form and a design adapted to mobile.",
      `1 round of changes. Ready in ${WEB_PYMES_DELIVERY_EN}.`,
    ],
    // Mismo precio publicado (CLP), importado del ES.
    price: web.price,
    priceNote:
      "50/50 payment: 50% at the start and 50% on delivery. Payment is arranged after the first contact. Domain, hosting and online store are quoted separately.",
    cta: "I want my website",
    thumbnail: {
      kind: "device",
      addressBar: "example · your website",
      image: {
        ...SERVICIOS_IMAGES.ejemplo,
        alt: SERVICIOS_IMAGE_ALT_EN.ejemplo,
      },
    },
  },
  {
    ...review,
    eyebrow: "Free",
    title: "Free review of one flow",
    audience: AUDIENCE_REVIEW,
    closedScope: "Covers one flow. No commitment.",
    forWhom: AUDIENCE_REVIEW,
    includes: [
      "WCAG 2.2 AA accessibility review of one critical flow (contact, booking or payment).",
      "Prioritized list of barriers and how to fix them.",
      "30-min conversation to go over the findings.",
    ],
    price: "Free",
    priceNote: "No commitment. One flow per company.",
    cta: "Request a free review",
    thumbnail: {
      kind: "device",
      addressBar: "x-cms · flow",
      image: {
        png: "images/poc-modules/pedidos.png",
        alt: "X|CMS POS system for Da Pleisë: catalog, customer and cart, full screen.",
        width: 1440,
        height: 900,
      },
    },
  },
  {
    ...ux,
    eyebrow: "Consulting",
    title: "UX consulting for small businesses",
    audience: `No published price. ${FOR_WHOM_UX}`,
    forWhom: FOR_WHOM_UX,
    includes: [
      "Diagnosis of the flow your customer uses.",
      "Prototype of the module in your operation.",
      "Team process to sustain the changes.",
      "No mandatory cloud: the data stays in your CMS or CRM.",
    ],
    priceNote: "We start with a 30-min kickoff.",
    cta: "Talk about my case",
    thumbnail: {
      kind: "device",
      addressBar: "x-cms · operations",
      image: { ...SERVICIOS_IMAGES.xcms, alt: "X|CMS — operations dashboard in the client's CMS" },
    },
  },
];

export const SERVICIOS_UI_EN: ServiciosUiCopy = {
  skipLink: "Skip to main content",
  optionsHeading: "Three ways to start",
  optionsLead: "Launch your website, start at no cost by reviewing one flow, or let's talk about a tailored project.",
  contactHeading: "Tell us what you need",
  contactLead: "No commitment.",
  emailLead: "Prefer email? Write to us at",
  selectedAnnouncement: (intent: string) => `Option selected in the form: ${intent}.`,
  cards: {
    selected: "Selected",
    detail: "See the details",
    forWhom: "Who it's for",
    includes: "What's included",
    price: "Price",
  },
  heroImageCaption: "Example · a small business website",
  heroAddressBar: "example · your website",
  agencyHeading: "UX agency and UX firm for small businesses in Chile",
  agencyBody:
    "Viento Norte is a UX consultancy and a UX agency in Chile. If you need a UX firm to organize a flow, review one flow or publish a website, you can start with one of the three options on this page. The small-business website is ready in 72 business hours for $30.000 CLP.",
  campoHeading: "Campo in 21 seconds",
  campoTranscript:
    "You define your protocol in Google Docs or Sheets and your team records the data the same way in the field.",
  campoVideoLabel: "Campo video, a field data collection app",
};

const INTENT_LABELS_EN: Record<ServiciosIntent, string> = {
  "Web nueva": "New website",
  "Revisión gratis de un flujo": "Free review of one flow",
  "Consultoría UX": "UX consulting",
  "Otro servicio digital": "Other digital service",
};

export const SERVICIOS_FORM_EN: ServiciosFormCopy = {
  requiredNote: "Fields marked with * are required.",
  name: "Name *",
  email: "Email *",
  company: "Company",
  optional: "(optional)",
  intentLegend: "What would you like to talk about? *",
  intentLabels: INTENT_LABELS_EN,
  detail: "Tell us more *",
  detailHint: "What your business does and what you would like to solve (at least 10 characters).",
  honeypot: "Do not fill in",
  consent: "I agree that Viento Norte may contact me about this request. *",
  submit: "Send message",
  sending: "Sending…",
  statusSending: "Sending your message…",
  statusInvalid: "Check the highlighted fields before sending.",
  statusError: (email: string) => `We couldn't send your message. Try again or write to us at ${email}.`,
  errors: {
    nombre: "Enter your name (at least 2 characters).",
    correo: "Enter a valid email, for example name@company.com.",
    intent: "Choose what you need.",
    detalle: "Tell us a bit more (at least 10 characters).",
    consent: "To send, agree that we may contact you about this request.",
  },
};

export const CONTACT_LEAD_EN = `${CONTACT_RESPONSE_SLA_EN}. ${SERVICIOS_UI_EN.contactLead}`;

/** Sin «free» en meta/OG/JSON-LD (test servicios-en). */
export const SERVICIOS_SEO_EN = {
  title: "Services for small businesses · Viento Norte",
  description:
    `A professional website for your small business in 72 hours for ${web.price}, an accessibility review of one flow and UX consulting. Viento Norte, Chile.`,
  canonical: "https://vientonorte.io/en/servicios/",
  ogImageAlt: "Viento Norte — services for small businesses",
  jsonLdServices: [
    { name: "Website for small businesses in 72 hours", price: webPrice() },
    { name: "Accessibility review of one flow (WCAG)", price: "0" },
    { name: "UX consulting for small businesses" },
  ],
} as const;
