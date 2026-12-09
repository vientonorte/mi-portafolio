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
import { CAMPO_MUSIC_CREDIT } from "./campo-content";
import type { CampoCopy } from "./campo-copy";

export const CAMPO_EN_PATH = "/en/campo/";
export const CAMPO_EN_URL = "https://vientonorte.io/en/campo/";

export const CAMPO_COPY_EN: CampoCopy = {
  seo: {
    /** ≤ 60 characters. */
    title: "Campo: field data collection app · Viento Norte",
    /** ≤ 160 characters. */
    description:
      "Web app for fieldwork: the protocol is applied evenly in the field and data ends up standardized and complete. Privacy by design.",
    keywords: ["field data collection app", "fieldwork", "field research", "privacy"],
    ogImageAlt: "Campo, a web app for field data collection: the protocol is applied evenly and the data ends up complete.",
  },
  hero: {
    eyebrow: "Viento Norte · Campo",
    h1: "Field data collection app",
    lead: "The protocol is applied evenly in the field. Data ends up standardized and complete.",
    sub: "Campo is the web app your whole team uses to collect field data the same way.",
    custody: "Your data stays on the device or on your infrastructure. VN doesn't store it.",
    audience: "For journalism, agencies and audits.",
    ctaPrimary: "Let's talk about your fieldwork",
    ctaSecondary: "How we protect your data",
    priceChip: "Price: quote on request",
  },
  steps: {
    heading: "How it works",
    intro: "Three steps, the same flow for your whole team.",
    items: [
      { icon: "agencia", title: "Your team defines the protocol", body: "In Google Docs or Sheets." },
      { icon: "investigador", title: "Each researcher captures in the field", body: "Using the same format." },
      { icon: "escudo", title: "The data stays with you", body: "It stays on the device or on your infrastructure." },
    ],
  },
  audience: {
    heading: "For teams that research in the field",
    items: [
      { title: "Journalism", body: "The same field sheets across reporters in every field investigation." },
      { title: "Agencies", body: "The same fieldwork format in every project." },
      { title: "Audits", body: "Field surveys that are ordered and comparable across visits." },
    ],
  },
  privacy: {
    heading: "Privacy by design",
    lead: "Viento Norte does not store your field data.",
    intro: "",
    items: [
      {
        icon: "escudo",
        title: "It stays on the device or on your infrastructure",
        body: "Neither in a database nor in Viento Norte storage.",
      },
    ],
  },
  soon: {
    heading: "Coming soon",
    intro: "Not available yet.",
    items: [
      {
        icon: "archivo",
        title: "Export to Figma, Miro and Google Docs",
        body: "Figma (SVG or PNG), Miro (table or stickies) and Google Docs (.docx).",
      },
      {
        icon: "llave",
        title: "Invitation-only access",
        body: "Your company's administrator will invite their researchers. There will be no public sign-up.",
      },
      {
        icon: "nube",
        title: "Connection to your company's cloud",
        body: "With each researcher's authorization.",
      },
    ],
  },
  terms: {
    heading: "How we work together",
    items: [
      { title: "Price: quote on request", body: "The price is quoted based on your team and the installation." },
      { title: "Deliverable and timelines in writing", body: "The deliverable and timelines are agreed in writing at the start." },
      { title: "On your infrastructure", body: "Installation is on your infrastructure and with your domain." },
    ],
  },
  contact: {
    heading: "Let's talk about your fieldwork",
    intro: "Tell us which team you have and what data you collect. Reply within 2 business days.",
  },
  videoCopy: {
    heading: "Campo in 21 seconds",
    transcript:
      "Text summary: you define your protocol with Google Docs or Sheets, and your team captures the same way in the field.",
  },
  musicCredit: "Music: original Viento Norte",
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
    privacyEyebrow: "What Campo is about",
    stepPrefix: "Step",
    newTab: " (opens in a new tab)",
    announcement: (intentLabel) => `Option selected in the form: ${intentLabel}.`,
    mailPrompt: "Prefer email? Write to us at",
    mailSubject: "Campo · field app",
    mockupHeading: "This is what Campo looks like",
    mockupCaption:
      "On the phone there are five parts: studies, fieldwork, the daily log, evidence and a short guide. That version runs on the device, with few ways to change it, without extra connections and with no charge for using it there. Installation on your domain is quoted. The screen uses sample data. The app interface is currently in Spanish.",
    mockupAlt:
      "The «My studies» screen of the Campo app on a phone, with sample data. It says the data stays only on that phone, protected with a key, and shows three sample studies with their progress and a button to create a study. The bar shows Studies, Field, Log, Evidence and Guide.",
    videoAlt:
      "21-second video with music, in Spanish, with English subtitles: the protocol is applied the same way in the field, and data ends up standardized and complete.",
    videoNote: "No voiceover: music, with English subtitles.",
  },
};
