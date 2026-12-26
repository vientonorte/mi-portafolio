export const homeTeaser = {
      badge: 'Business',
      title: 'Impact by company',
      description:
        'SURA, Transvip, and Karri in fintech and mobility. Design system, discovery, and metrics in the full hub.',
      ctaNegocios: 'View all business',
      ctaProceso: 'View UX process',
    };

export const aboutTeaser = {
      badge: 'About',
      title: 'Regional UX Lead · Fintech & Mobility',
      lead:
        'From Senior Product Designer at Transvip/Karri to UX Lead at SURA Investments (Wealth, 7 markets). Same method standard: research, Design Ops, design systems, and measured outcomes.',
      detail:
        'Brands in the narrative: SURA Investments · Transvip · Karri · Valuesite · Havas/Claro · Walmart · Maraña · teaching at Desafío Latam. Not just logos — context, role, and evidence per stage.',
      brandsLabel: 'Brands and contexts',
      // Chips only for brands without logo row (SURA/Transvip/Karri are logos)
      brands: [
        'Valuesite',
        'Havas / Claro',
        'Walmart',
        'Maraña',
        'Desafío Latam',
      ],
      cta: 'View full track record',
    };

export const upcomingCases = {
      badge: 'Coming soon',
      title: 'Cases in progress',
      description: 'Visual evidence and metrics being added to the business hub.',
      status: 'Evidence in progress',
      openFigma: 'Open in Figma',
    };

export const autosuggestPage = {
      title: 'Fund autosuggest',
      badge: 'UX pattern · SURA Investments',
      subtitle:
        'Product evidence — predictive search pattern, not a standalone case study.',
      intro:
        'This documents the autosuggest pattern inside the SURA Investments redesign: reduce friction when finding funds, preserve financial data depth, and meet WCAG 2.2 AA and CMF compliance.',
      metrics: [
        { value: '−45%', label: 'Time to find information' },
        { value: '+30%', label: 'Retail user engagement' },
        { value: '13–15', label: 'Participants in 2 moderated-test rounds' },
      ],
      sections: {
        challenge: {
          title: 'The challenge',
          body:
            'Investors needed to locate funds quickly without losing regulatory context or risk metrics. A generic search caused drop-off; exhaustive listings overwhelmed users.',
        },
        approach: {
          title: 'UX approach',
          body: 'Combined semantic autosuggest with progressive information layers:',
          items: [
            'Suggestions by name, ISIN, and category with empty, loading, and no-results states',
            'Progressive disclosure: summary in list, detail in side panel',
            'Visual hierarchy for risk, return, and horizon without cluttering the first view',
            'Keyboard and screen reader support: arrow navigation, aria-live on results',
          ],
        },
        outcomes: {
          title: 'Outcomes',
          items: [
            'Shorter time to first investment action',
            'Higher perceived confidence among retail users',
            'Clear dev handoff with documented error and validation states',
          ],
        },
      },
      cta: 'View investment platform',
      ctaSecondary: 'Explore UX Analytics process',
      relatedProjectId: 'sura-inversiones-dashboard',
      processId: 'ux-analytics',
    };

export const about = {
      badge: 'About',
      title: 'UX Manager · Viento Norte',
      subtitle: '7+ years craft · 3+ lead mobility→wealth',
      description:
        'Now UX Manager at Viento Norte (n2n) and Instructor at micro1. Previously AI Trainer at micro1 (Jul–Nov 2026) and UX Lead at SURA Investments (Wealth, 7 markets, through Jun 2026). Research, Design Sprints, design systems, and onboarding from 15+ to 7–11 min.',
      philosophy: {
        idea: {
          title: 'Idea',
          description: 'The conceptualization and strategy behind each experience. The thinking that shapes the solution.',
        },
        body: {
          title: 'Body',
          description: 'The tangible execution and interface. Materializing ideas into functional digital products.',
        },
      },
      values: {
        title: 'Values that guide my work',
        list: {
          nature: {
            title: 'Nature-inspired',
            description: 'Organic design based on natural patterns and real human behavior.',
          },
          contemplation: {
            title: 'Space to decide',
            description: 'Interfaces that give users time to reflect and make informed decisions.',
          },
          creativity: {
            title: 'Purposeful innovation',
            description: 'Creative solutions that solve real problems, not just aesthetics.',
          },
          accessibility: {
            title: 'Inclusive design',
            description: 'Accessible experiences for all users, no exceptions.',
          },
        },
      },
    };

export const projects = {
      badge: 'Portfolio',
      title: 'Professional Experience',
      description: 'Projects organized by company and role. Each case includes context, processes, and measurable results.',
      companies: {
        title: 'Companies I\'ve worked with',
        description: 'Experience in fintech and mobility tech. Click to see full projects.',
      },
      viewProjects: 'View business',
      projectCount: 'projects',
      backToCompanies: 'Back to companies',
      tabs: {
        processes: 'Processes',
        details: 'Results',
      },
      details: {
        challenge: 'Challenge',
        solution: 'Solution',
        results: 'Results',
        learnings: 'Learnings',
      },
      teamSize: 'Team',
      cta: 'View full case studies',
      stats: {
        experience: 'Years as Lead UX',
        projects: 'Completed projects',
        generation: 'UX/UI teaching cohort',
        designThinking: 'Design Thinking applied',
      },
    };

export const experience = {
      badge: 'Career',
      title: 'Professional Experience',
      description:
        'Story by stage: context, role, and impact — from agency and retail to regional fintech and mobility.',
      current: 'Present',
      yearsAbbr: 'y',
      viewCases: 'View cases and evidence',
      achievementsLabel: 'Key achievements',
      contextLabel: 'Context',
      roleLabel: 'Role',
      impactLabel: 'Impact',
      evidenceLabel: 'Evidence',
    };

export const skills = {
      badge: 'Skills',
      title: 'Skills & Tools',
      description: 'Technologies and methodologies I master to create exceptional experiences.',
      categories: {
        design: 'UX/UI Design',
        research: 'Research & Testing',
        tools: 'Tools',
        development: 'Frontend',
      },
    };

export const mockups = {
      badge: 'Visual evidence',
      defaultTitle: 'Project visual evidence',
      defaultDescription: 'High-fidelity mockups of the implemented UX/UI design',
      companyTitle: 'Evidence — {name}',
      projectTitle: 'Evidence — {name}',
      projectDescription:
        'High-fidelity captures and prototypes from the UX/UI design work on this project.',
      itemLabel: '{project} · View {current} of {total}',
      designTitle: 'Design artifacts',
      designDescription:
        'Screens, diagrams, and visual deliverables from the research and design process.',
      capturesTitle: 'Screenshots and mockups',
      capturesDescription: 'Complementary high-fidelity visual evidence.',
      swipeHint: 'Tap to zoom',
      expand: 'Expand image',
      previous: 'Previous',
      next: 'Next',
      galleryAria: 'Featured project capture',
      viewOf: 'View {current} of {total}',
      moreCaptures: 'View {n} more captures',
      showFeaturedOnly: 'Featured only',
    };

export const common = {
      viewMore: 'View more',
      viewLess: 'View less',
      loading: 'Loading...',
      error: 'Something went wrong',
      backToTop: 'Back to top',
      visitProject: 'Visit project',
    };

export const projectsList = {
      title: 'Roles and Featured Projects',
      description: 'Professional experience organized by company and role. Each project includes business context, applied processes, and measurable results.',
      filters: {
        all: 'All projects',
        featured: '⭐ Featured',
        fintech: 'Fintech',
        mobility: 'Mobility',
      },
      noResults: 'No projects found in this category',
      viewFullCases: 'View method & results',
    };

export const projectsHub = {
      otherProjects: 'Other projects',
      otherProjectsDesc: 'Independent projects and developed frameworks',
      featuredProjects: 'Featured projects',
      frameworkButton: 'How I work: The 5 UX processes',
    };

export const breadcrumbs = {
      home: 'Home',
      projects: 'Business',
      cases: 'Process',
      process: 'UX Process',
      framework: 'UX Framework',
      about: 'About',
      contact: 'Contact',
      privacy: 'Privacy',
      cookiesPreferences: 'Cookie preferences',
      news: 'News',
      designSystem: 'Design System',
      audit: 'Audit',
      consulting: 'Consulting',
      grafo: 'Graph',
      autosuggest: 'Autosuggest Funds',
      admin: 'Admin',
      notFound: 'Not found',
    };

export const privacyPage = {
      badge: 'Privacy by design',
      title: 'Fair data. Zero noise.',
      lead:
        'We process the minimum needed to reply. No data sales and no required account. We measure visits and conversions with Google Analytics 4 and Google Ads. Law 19.628 (and Law 21.719 from October 2027).',
      updated: 'Updated: 4 Dec 2026',
      principles: [
        {
          title: 'Minimization',
          body: 'Name, email, and message only if you send them. Nothing else by default.',
        },
        {
          title: 'Purpose',
          body: 'Reply to your inquiry or kickoff, and measure how many visits and form submissions come from the site and campaigns.',
        },
        {
          title: 'Control',
          body: 'Access, rectification, erasure, objection, portability, blocking (restriction of processing): one email.',
        },
        {
          title: 'No sale',
          body: 'We do not sell data. What we send to Google for measurement does not include your name, email, phone, or message.',
        },
      ],
      inventoryTitle: 'What we process on this site',
      inventoryHint:
        'The form, assistant, or an agent tool send over HTTPS to the Worker (Cloudflare). Measurement is described below.',
      measurementTitle: 'Measurement tools',
      measurementLead:
        'The purpose is to measure visits and conversions in aggregate, only if you accept in the cookie notice. We use Google Tag Manager (GTM-PM5LBQRP), Google Analytics 4, and Google Ads. These tools may use cookies or browser identifiers. That data is transferred to the United States, through Google as our measurement provider.',
      measurementTransfer:
        'That data is transferred to the United States, through Google as our measurement provider.',
      measurementTools: [
        {
          name: 'Google Tag Manager (GTM-PM5LBQRP)',
          purpose:
            'Loads and organizes the measurement tags on the site. It is the container that fires the other two tools.',
        },
        {
          name: 'Google Analytics 4 (GA4)',
          purpose:
            'Measures page visits and aggregated events: how many people reach the site and which pages they view.',
        },
        {
          name: 'Google Ads',
          purpose:
            'Measures campaign conversions: how many form submissions happen after a visit from an ad.',
        },
      ],
      measurementEvent:
        'The measured lead carries no identifying data. After a confirmed form submission, only the fact that a submission happened is recorded, not your name, email, phone, or message text.',
      optOutTitle: 'How to object to measurement',
      optOutLead:
        'You can object to this measurement from “Cookie preferences”, with the official Google Analytics opt-out add-on, in Google Ad Center, or by writing to us.',
      optOutGoogleLabel: 'Google Analytics opt-out browser add-on',
      optOutGoogleHref: 'https://tools.google.com/dlpage/gaoptout',
      optOutAdsLabel: 'Google Ad Center',
      optOutAdsHref: 'https://myadcenter.google.com',
      optOutEmailLead: 'You can also request an objection or other rights by writing to',
      inventoryHead: ['Data', 'Purpose', 'Legal basis', 'Retention'],
      inventoryRows: [
        {
          data: 'Name, email, message',
          purpose: 'Reply and follow up',
          basis: 'Consent · Law 19.628 (and Law 21.719 from October 2027)',
          keep: 'As long as needed to answer your inquiry, unless legally required.',
        },
        {
          data: 'Visit and conversion measurement (GA4 and Google Ads, via Google Tag Manager)',
          purpose: 'Know which pages are visited and how many forms are sent after a visit or campaign. When you submit the form, only the fact that a submission happened is recorded, not your data',
          basis: 'Consent',
          keep: "We keep measurement data only as long as needed to analyze how the site is used. Google Analytics deletes it automatically when the configured retention period ends.",
        },
      ],
      notTitle: 'What we do not do',
      notItems: [
        'Send Google your name, email, phone, or the text of your message.',
        'Sell your data.',
        'Require an account to read the site.',
        'Mix the Polijuego board with the consulting form.',
      ],
      rightsTitle: 'Your rights',
      rightsLead:
        "Write to contacto@vientonorte.io. We'll respond to your request within the time limits set by law.",
      rights: [
        { label: 'Access' },
        { label: 'Rectification' },
        { label: 'Erasure' },
        { label: 'Objection' },
        { label: 'Portability' },
        { label: 'Blocking (restriction of processing)' },
      ],
      appTitle: 'The game',
      appBody: 'This page is the site policy. The game has its own.',
      appCta: 'R.A.D.A.R. El Polijuego',
      campoTitle: 'Campo app (ethnography)',
      campoLead: 'Field notebook at campo.vientonorte.io. Stance: no automatic analytics.',
      campoItems: [
        'Data is encrypted on the device (AES-GCM, key derived from your passphrase with PBKDF2). There is no unencrypted mode and no server copy.',
        'Participant codes only (P1, P2…). It does not store names, national IDs or contacts of interviewees.',
        'No analytics, tracking cookies or third parties: the app only loads files from its own domain.',
        'noindex: it is not listed by search engines.',
        'Clearing browser or device data deletes it; exports stay under your control.',
      ],
      campoCta: 'Open Campo',
      controllerTitle: 'Controller',
      controllerBody: 'Rodrigo Gaete Gaona · Viento Norte — Chile.',
    };

export const footer = {
      contact: 'Contact',
      linkedin: 'LinkedIn',
      privacy: 'Privacy',
      cookiesPreferences: 'Cookie preferences',
      uxtools: 'UX Tools',
      copyright: 'Rodrigo Gaete Gaona · UX Lead',
      tagline: 'Designed with attention to detail and accessibility.',
    };

export const errors = {
      companyNotFound: 'We could not find that company.',
      projectNotFound: 'We could not find that project.',
      processNotFound: 'Process not found',
      pageNotFound:
        'We could not find this page. In this SPA the 404 code is from the app (not the server).',
      backToProjects: 'Back to business',
      backToHome: 'Back to home',
      back: 'Back',
      imageNotFound: 'Image not found',
      serverError: 'Application server error',
      contentUnavailable: 'Content unavailable',
    };

export const processDetail = {
      methodology: 'Methodology',
      methods: 'Methods applied',
      toolCategories: 'Categories',
      toolCategoriesTitle: 'Analysis tools and approaches',
      toolCategoriesSubtitle:
        'Category → subcategory taxonomy: quantitative, qualitative, ethnographic, platforms, and AI-assisted.',
      tools: 'Tools',
      benefits: 'Benefits',
      relatedProjects: 'Projects where I applied this',
      backToCaseStudies: 'Back to Case Studies',
      viewProject: 'View project',
      realCases: 'Real cases',
      relatedSubtitle: 'Projects where I applied {process} with measurable results',
      viewAllProjects: 'View all business',
      viewExternalProof: 'View external proof',
    };

