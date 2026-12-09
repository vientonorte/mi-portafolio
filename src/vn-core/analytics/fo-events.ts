/**
 * Analytics utility for tracking user interactions with Google Analytics 4
 * 
 * Usage:
 * 1. Add your GA4 Measurement ID in index.html
 * 2. Import and use the analytics object to track events
 * 
 * Example:
 * import { analytics } from '@/lib/analytics';
 * analytics.clickViewProjects();
 *
 * DIP: implementación en vn-core; lib/analytics.ts es adapter.
 */

import { pushDataLayer } from "./gtm";
import { consentBlocksEvents, sendGtagEvent } from "./gtag-events";

/**
 * Generic event tracking function
 * @param eventName - Name of the event to track
 * @param params - Additional parameters for the event
 */
export const trackEvent = (eventName: string, params?: Record<string, unknown>) => {
  if (typeof window === "undefined") return;
  if (consentBlocksEvents()) return;

  pushDataLayer({
    event: eventName,
    ...params,
  });

  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, params);
  } else if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.log("[Analytics]", eventName, params);
  }
};

/** Medios de contacto medidos en la ficha (ro). Nunca viaja la dirección ni la URL. */
export type ContactMethod = "email" | "linkedin";
export type CvLanguage = "es" | "en";
export type CvFileType = "pdf" | "docx_ats";

/**
 * Pre-defined analytics events for common user interactions
 */
export const analytics = {
  // ===== Medición de la ficha (gtag('event'), con consentimiento y allowlist de hosts) =====
  /** `click_contact` {method}. Sin dirección de correo ni link_url. */
  clickContactMethod: (method: ContactMethod) => sendGtagEvent("click_contact", { method }),

  /** `book_call_click` {method:"agenda"}: el clic en «Abrir agenda online». No es `book_call` (conversión). */
  bookCallClick: () => sendGtagEvent("book_call_click", { method: "agenda" }),

  /** `select_content` {content_type:"prototype", item_id:<slug>} al abrir un prototipo Figma. */
  selectPrototype: (slug: string) =>
    sendGtagEvent("select_content", { content_type: "prototype", item_id: slug }),

  // ===== CTA Clicks =====
  clickViewProjects: () => trackEvent("click_view_projects", {
    category: "engagement",
    label: "Hero CTA"
  }),
  
  clickCaseStudies: () => trackEvent("click_case_studies", {
    category: "engagement",
    label: "Navigation"
  }),

  clickHeroRecruiters: () => trackEvent("click_hero_recruiters", {
    category: "conversion",
    label: "Hero CTA — Recruiters",
  }),

  clickHeroAuditLeads: () => trackEvent("click_hero_audit_leads", {
    category: "conversion",
    label: "Hero CTA — Audit leads",
  }),

  clickHeroFreeAudit: () => trackEvent("click_hero_free_audit", {
    category: "conversion",
    label: "Hero CTA — Free B2B audit",
  }),

  /** Lead freemium a11y (Calendar booking o form prearmado). */
  generateLead: (params: {
    lead_type?: string;
    channel?: string;
    origin?: string;
    package_id?: string;
    campaign_id?: string;
  }) =>
    trackEvent("generate_lead", {
      category: "conversion",
      lead_type: params.lead_type ?? "free_a11y",
      freemium: true,
      ...params,
      // campaign_id permite cruzar este evento en GA4 → Adquisición
      // con la campaña exacta de Google Ads que generó la sesión.
      campaign_id: params.campaign_id ?? "a11y_gratis_pymes",
    }),
  
  clickDesignSystem: () => trackEvent("click_design_system", {
    category: "engagement",
    label: "Navigation"
  }),
  
  clickContact: () => trackEvent("click_contact", {
    category: "conversion",
    label: "Contact CTA"
  }),

  /** Clic de chrome nav (header / drawer / dock) → GTM CE `nav_click`. */
  navClick: (params: { nav_id: string; nav_kind: string; nav_target: string }) =>
    trackEvent("nav_click", {
      category: "navigation",
      ...params,
    }),
  
  // ===== Navigation Events =====
  viewCompany: (companyId: string, companyName?: string) => trackEvent("view_company", {
    category: "navigation",
    company_id: companyId,
    company_name: companyName
  }),
  
  viewProject: (projectId: string, projectName?: string) => trackEvent("view_project", {
    category: "navigation",
    project_id: projectId,
    project_name: projectName
  }),
  
  viewProcess: (processId: string, processName?: string) => trackEvent("view_process", {
    category: "navigation",
    process_id: processId,
    process_name: processName
  }),
  
  viewFramework: () => trackEvent("view_framework", {
    category: "navigation",
    label: "UX Framework"
  }),
  
  // ===== Engagement Events =====
  scrollDepth: (percentage: number) => trackEvent("scroll_depth", {
    category: "engagement",
    value: percentage
  }),
  
  timeOnPage: (seconds: number, pageName: string) => trackEvent("time_on_page", {
    category: "engagement",
    value: seconds,
    page: pageName
  }),
  
  toggleTheme: (theme: string) => trackEvent("toggle_theme", {
    category: "interaction",
    theme: theme
  }),
  
  toggleLanguage: (language: string) => trackEvent("toggle_language", {
    category: "interaction",
    language: language
  }),
  
  // ===== Download Events =====
  /** `download_cv` {cv_language, file_type, label}. Se llama `cv_language` porque `language` es reservado de GA4 (pisa `ul`). */
  downloadCV: (language: CvLanguage, fileType: CvFileType) =>
    sendGtagEvent("download_cv", {
      cv_language: language,
      file_type: fileType,
      label: "CV Download",
    }),
  
  // ===== Impact Stats =====
  viewImpactStat: (metric: string, destination?: string) => trackEvent("view_impact_stat", {
    category: "engagement",
    metric: metric,
    destination: destination
  }),
  
  // ===== Project Filters =====
  filterProjects: (filter: string) => trackEvent("filter_projects", {
    category: "interaction",
    filter: filter
  }),
  
  // ===== Form Events =====
  submitContactForm: (success: boolean, channel?: string) =>
    trackEvent("submit_contact_form", {
      category: "conversion",
      success,
      ...(channel ? { channel } : {}),
    }),
  
  // ===== External Links =====
  clickExternalLink: (url: string, label?: string) => trackEvent("click_external_link", {
    category: "outbound",
    url: url,
    label: label
  }),
  
  // ===== Search Events =====
  search: (query: string, resultCount: number) => trackEvent("search", {
    category: "interaction",
    search_term: query,
    results: resultCount
  }),
};

/**
 * Track page views (called automatically by router in most cases)
 * @param path - Page path
 * @param title - Page title
 */
export const trackPageView = (path: string, title?: string) => {
  if (typeof window === "undefined") return;
  if (consentBlocksEvents()) return;
  const page_title = title ?? document.title;
  pushDataLayer({
    event: "page_view",
    page_path: path,
    page_title,
  });
  if (typeof window.gtag === "function") {
    window.gtag("event", "page_view", {
      page_path: path,
      page_title,
    });
  }
};
