/**
 * /en/campo/ — English version of the Campo landing. Same shape and same claims as campo-content.ts (Spanish).
 * It is a faithful translation: nothing here may be stronger than the Spanish copy.
 *
 * Rules (same as the Spanish file):
 * - Exports, invitation-only access and the cloud only appear in the single «Coming soon» block, never as available.
 * - The custody sentence appears only twice: hero and Privacy. No prices, figures or clients.
 * - The value sent to the contact worker for the form option stays the Spanish one (CAMPO_INTENTS);
 *   only the visible label changes (intentLabels).
 * - No Spanish text on the English page, except proper nouns (Viento Norte, Campo, Rodrigo Gaete, names of the
 *   product screens that are in Spanish inside the app mockup).
 */
import { CAMPO_SHOW_VIDEO } from "./campo-content";
import type { CampoCopy } from "./campo-copy";

export const CAMPO_EN_PATH = "/en/campo/";
export const CAMPO_EN_URL = "https://vientonorte.io/en/campo/";

export const CAMPO_COPY_EN: CampoCopy = {
  seo: {
    /** ≤ 60 characters. */
    title: "Campo: field data collection app · Viento Norte",
    /** ≤ 160 characters. */
    description:
      "Web app for fieldwork: your team follows the same protocol and the data ends up complete. Your data stays on your device or infrastructure.",
    keywords: ["field data collection app", "fieldwork", "field research", "privacy"],
    ogImage: "https://vientonorte.io/images/campo/og-campo-1200-en.png",
    ogImageAlt: "Campo, a web app for collecting field data: your team follows the same protocol and the data ends up complete.",
  },
  hero: {
    eyebrow: "Viento Norte · Campo",
    h1: "Field data collection app",
    lead: "Your team follows the same protocol in the field. The data ends up complete and comparable.",
    sub: "Campo is a web app for recording interviews and evidence in the field, using the protocol you define.",
    custody: "Your data stays on your device or on your infrastructure. Viento Norte doesn't store it.",
    audience: "For journalism teams, agencies and audit teams.",
    ctaPrimary: "Request a quote",
    ctaSecondary: "See how we protect your data",
    priceChip: "Price: quote on request",
  },
  steps: {
    heading: "How it works",
    intro: "Three steps, the same flow for your whole team.",
    items: [
      { icon: "agencia", title: "Define your protocol", body: "You build it in Google Docs or Sheets." },
      { icon: "investigador", title: "Capture the same way in the field", body: "Each researcher records the data in the same format." },
      { icon: "escudo", title: "The data stays with you", body: "It stays on the device or on your infrastructure." },
    ],
  },
  audience: {
    heading: "For teams that research in the field",
    items: [
      { title: "Journalism", body: "Every reporter fills in the same sheets in each field investigation." },
      { title: "Agencies", body: "All your projects use the same fieldwork format." },
      { title: "Audits", body: "Organize each visit's data so you can compare visits." },
    ],
  },
  privacy: {
    heading: "Privacy by design",
    lead: "Viento Norte does not store your field data.",
    intro: "",
    items: [
      {
        icon: "escudo",
        title: "It stays on your device or on your infrastructure",
        body: "Neither in a database nor in Viento Norte storage.",
      },
    ],
  },
  soon: {
    heading: "Coming soon",
    intro: "These features are not available yet.",
    items: [
      {
        icon: "archivo",
        title: "Export to Figma, Miro and Google Docs",
        body: "Figma (SVG or PNG), Miro (table or sticky notes) and Google Docs (.docx file).",
      },
      {
        icon: "llave",
        title: "Invitation-only access",
        body: "Your company's administrator will invite each researcher. There will be no open sign-up.",
      },
      {
        icon: "nube",
        title: "Connection to your company's cloud",
        body: "It will connect to your company's cloud only with each researcher's authorization.",
      },
    ],
  },
  terms: {
    heading: "How we work together",
    items: [
      { title: "How pricing works", body: "We quote it based on your team size and the installation." },
      { title: "Scope and timelines in writing", body: "Before we start, we agree in writing on what we deliver and when." },
      { title: "Installation on your infrastructure", body: "We install Campo on your infrastructure and with your domain." },
    ],
  },
  contact: {
    heading: "Tell us about your team",
    intro: "Tell us which team you work with and what data you collect. We reply within 2 business days.",
  },
  videoCopy: {
    /** Hidden video (CAMPO_SHOW_VIDEO = false): the heading must not promise a video (N1, TL). */
    heading: CAMPO_SHOW_VIDEO ? "Campo in 21 seconds" : "Campo at a glance",
    transcript:
      "You define your protocol in Google Docs or Sheets, and your team records the data the same way in the field.",
  },
  intentLabels: {
    "App Campo para mi equipo": "I want Campo for my team",
    "Próximas funciones de Campo": "Tell me about upcoming features",
    "Otra consulta sobre Campo": "Other question",
  },
  detailHint: "What your team researches, how many people go into the field and what data they collect (at least 10 characters).",
  ui: {
    skipLink: "Skip to main content",
    breadcrumbHome: "Home",
    breadcrumbCurrent: "Campo",
    stepPrefix: "Step",
    newTab: " (opens in a new tab)",
    announcement: (intentLabel) => `Option selected in the form: ${intentLabel}.`,
    mailPrompt: "Prefer email? Write to us at",
    mailSubject: "Campo · field app",
    mockupHeading: "This is what Campo looks like",
    mockupCaption:
      "«My studies» screen, with sample data. The app has five sections: Studies, Field, Log, Evidence and Guide. The app is in Spanish for now; this screen is shown in English.",
    mockupAlt:
      "The «My studies» screen of Campo on a phone, with sample data. It shows three studies with their progress and a «Create study» button. At the top it says the data stays only on that phone, protected with a key. At the bottom: Studies, Field, Log, Evidence and Guide.",
    /** Exact text approved by Rö via PO/TL (Dec 9). No «free» and no «no charge». */
    localVersion: {
      label: "Local version:",
      text: "runs only on your device, without personalization, with default privacy settings.",
    },
    /** What each app section does (approved Dec 9). All 5 sections have a name and a description. */
    sections: [
      { name: "Studies", description: "Your study history and templates to get started." },
      { name: "Field", description: "Choose the tool you'll use in the field." },
      { name: "Log", description: "Turn on the mic and recording, start tasks and take field notes." },
      { name: "Evidence", description: "The data you collect in the field, in one place." },
      { name: "Guide", description: "Your profile, onboarding and FAQ." },
    ],
    videoAlt:
      "21-second video with music and English subtitles: you define your protocol, your team records the same way in the field and the data ends up complete.",
    posterAlt:
      "Illustration: three icons labeled “Your team”, “Your researchers” and “People” above a data table with a check mark.",
  },
};
