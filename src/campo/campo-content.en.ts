/**
 * /en/campo/ — English version of the Campo landing. Same shape and same claims as campo-content.ts (Spanish).
 * It is a faithful translation: nothing here may be stronger than the Spanish copy.
 *
 * Rules (same as the Spanish file):
 * - Exports to Figma (SVG/PNG), Miro (table or stickies) and Google Docs (.docx) are always «in development».
 * - Cloud only as the single roadmap line, no CTA. Installation «quoted separately». No prices, figures or clients.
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
    sub: "Campo is a web app that standardizes how your team collects data in the field.",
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
      { icon: "protocolo", title: "Define your protocol", body: "With Google Docs or Sheets." },
      { icon: "ficha", title: "Capture the same way in the field", body: "The whole team, one format." },
      {
        icon: "bifurca",
        title: "Choose the destination",
        body: "Export to Figma (SVG or PNG), Miro (table or stickies) and Google Docs (.docx). In development.",
      },
    ],
    note: "These exports are in development. Installation on your infrastructure is quoted separately.",
  },
  audience: {
    heading: "For teams that research in the field",
    items: [
      { title: "Journalism", body: "The same field sheets across reporters in every field investigation." },
      { title: "Agencies", body: "The same fieldwork format in every project." },
      { title: "Audits", body: "Field surveys that are ordered and comparable across visits." },
    ],
  },
  actors: {
    heading: "Who does what",
    intro: "From your agency to your researchers, and from there to where the data stays.",
    items: [
      {
        icon: "agencia",
        title: "Your agency defines",
        body: "You build the protocol with Google Docs or Sheets. Researcher sign-up, by invitation only, is in development.",
      },
      {
        icon: "investigador",
        title: "Your researchers capture",
        body: "Each one collects data in the field using the same format.",
      },
      {
        icon: "escudo",
        title: "Your data stays with you",
        body: "Your data stays on the device or on your infrastructure. VN doesn't store it.",
      },
    ],
  },
  privacy: {
    heading: "Privacy by design",
    lead: "Viento Norte does not store your field data.",
    intro: "Your data stays on the device or on your infrastructure. VN doesn't store it.",
    items: [
      {
        icon: "escudo",
        title: "We don't store your field data",
        body: "Neither in a database nor in Viento Norte storage.",
      },
      {
        icon: "archivo",
        title: "In development: export to Figma, Miro and Docs",
        body: "Export to Figma (SVG or PNG), Miro (table or stickies) and Google Docs (.docx). These exports are in development.",
      },
      {
        icon: "llave",
        title: "In development: invitation-only access",
        body: "When it is ready, your company's administrator will invite their researchers. There will be no public sign-up.",
      },
    ],
    roadmap: "Later: connection to your company's cloud, with each researcher's authorization.",
  },
  terms: {
    heading: "How we work together",
    items: [
      { title: "Price: quote on request", body: "No published figures. The price is quoted based on your team and the installation." },
      { title: "Deliverable defined up front", body: "Agreed in writing before we start." },
      { title: "Authored by Rodrigo Gaete", body: "Advisory or freelance work, with authorship in Rodrigo Gaete's name." },
      {
        title: "Installed on your infrastructure",
        body: "Installed on your infrastructure and with your domain. Installation is quoted separately.",
      },
    ],
    status:
      "Campo is in development. Exports to Figma, Miro and Google Docs are in development. Scope and timelines are agreed in writing at the start of each project.",
  },
  contact: {
    heading: "Let's talk about your fieldwork",
    intro: "Tell us which team you have and what data you collect. Reply within 2 business days.",
  },
  videoCopy: {
    heading: "Campo in 21 seconds",
    transcript:
      "Text summary: you define your protocol with Google Docs or Sheets and your team captures the same way in the field. Your data stays on the device or on your infrastructure: VN doesn't store it. Exports to Figma (SVG or PNG), Miro (table or stickies) and Google Docs (.docx) are in development.",
  },
  musicCredit: "Music: original Viento Norte",
  intentLabels: {
    "App Campo para mi equipo": "Campo app for my team",
    "App Campo y exportaciones en desarrollo": "Campo app and exports in development",
    "Otra consulta sobre Campo": "Other question about Campo",
  },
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
    mockupCaption: "The app's «My studies» screen with sample data, translated for this page. The app interface is currently in Spanish.",
    mockupAlt:
      "The «My studies» screen of the Campo app on a phone, with sample data. It says the data stays only on that phone, protected with a key, and shows three sample studies with their progress and a button to create a study.",
    videoAlt:
      "21-second video with music and on-screen text in Spanish, with English subtitles: the protocol is applied the same way in the field, data ends up standardized and complete, and Viento Norte does not store the data. Exports are in development.",
    videoNote: "No voiceover: music and on-screen text in Spanish, with English subtitles.",
  },
};
