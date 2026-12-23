import React, { Suspense } from 'react';
import { lazyWithRetry } from './lib/lazy-with-retry';
import { HashRouter as Router, Routes, Route, useNavigate, useParams, useLocation, Navigate } from 'react-router-dom';
import { LanguageProvider } from './lib/LanguageContext';
import { AnalyticsProvider } from './vn-core/analytics/react';
import { analyticsConfig } from './vn-core/analytics/config';
import { Navigation } from './components/organisms/Navigation';
import { BottomNav } from './components/molecules/BottomNav';
import { DeepPageNav } from './components/molecules/DeepPageNav';
import { PageSkeleton } from './components/molecules/SkeletonLoaders';
import { ImageManifestProvider } from './lib/ImageManifestProvider';
import { PortfolioChrome } from './components/layout/PortfolioChrome';
import { PrivacyRedirect } from './components/layout/PrivacyRedirect';
import { ScrollManager } from './components/layout/ScrollManager';
import { NotFoundPage } from './components/layout/NotFoundPage';
import { NoticiasRedirect } from './components/layout/NoticiasRedirect';
import { SobreMiRedirect } from './components/layout/SobreMiRedirect';
import { QaEnvBanner } from './components/molecules/QaEnvBanner';
import { CookieConsentBanner } from './components/molecules/CookieConsentBanner';
import { PageSectionsProvider } from './lib/page-sections';
import { isDeepPortfolioPage } from './lib/page-depth';
import { LEGACY_ROUTES, ROUTES, shouldHideSiteChrome } from './lib/routes';
import { useLanguage } from './lib/LanguageContext';
import { useTranslation } from './lib/i18n';
// Lazy load pages — evita project-registry y assets pesados en el chunk inicial
const Home = lazyWithRetry(() => import('./pages/Home'));
const ConsultoriaVientoNorte = lazyWithRetry(
  () => import('./pages/ConsultoriaVientoNorte')
);
const LandingsHub = lazyWithRetry(() => import('./pages/LandingsHub'));
const Proyectos = lazyWithRetry(() => import('./pages/Proyectos'));
const AutosuggestFondos = lazyWithRetry(() => import('./pages/AutosuggestFondos'));
const Contacto = lazyWithRetry(() => import('./pages/Contacto'));
const Grafo = lazyWithRetry(() => import('./pages/Grafo'));
const DesignSystem = lazyWithRetry(() => import('./pages/DesignSystem'));
const CaseStudies = lazyWithRetry(() => import('./pages/CaseStudies'));
const AuditoriaPortfolio = lazyWithRetry(() => import('./pages/AuditoriaPortfolio'));
const ConsultoriaModuleRoute = lazyWithRetry(
  () => import('./pages/ConsultoriaModuleRoute')
);
const DemoXcmsCampaign = lazyWithRetry(() => import('./pages/DemoXcmsCampaign'));
const TimedServiceDemo = lazyWithRetry(() => import('./pages/TimedServiceDemo'));
const ProcessDetail = lazyWithRetry(() => import('./pages/ProcessDetail'));
const CompanyDetailRoute = lazyWithRetry(() => import('./pages/CompanyDetailRoute'));
const ProjectDetailRoute = lazyWithRetry(() => import('./pages/ProjectDetailRoute'));
const AdminPhotos = lazyWithRetry(() => import('./pages/AdminPhotos'));
const AdminHub = lazyWithRetry(() => import('./pages/AdminHub'));
const FrameworkDetail = lazyWithRetry(() => import('./pages/FrameworkDetail'));
const LandingAuditoria = lazyWithRetry(() => import('./pages/LandingAuditoria'));
const Digitalizacion = lazyWithRetry(() => import('./pages/Digitalizacion'));
const DigitalizacionDemo = lazyWithRetry(() => import('./pages/DigitalizacionDemo'));

function LegacyCasesProcessRedirect() {
  const { processId } = useParams<{ processId: string }>();
  return <Navigate to={ROUTES.processPhase(processId || '')} replace />;
}

function RouterNavigation() {
  const navigate = useNavigate();
  return (
    <Navigation
      onNavigateToDesignSystem={() => navigate(ROUTES.designSystem)}
      onNavigateToCaseStudies={() => navigate(ROUTES.process)}
    />
  );
}

function DesignSystemPage() {
  return <DesignSystem />;
}

function CaseStudiesPage() {
  const navigate = useNavigate();
  return (
    <CaseStudies
      onBack={() => navigate(ROUTES.projects)}
      onNavigateToProcess={(id) => navigate(ROUTES.processPhase(id))}
      onNavigateToFramework={() => navigate('/framework')}
      onNavigateToProject={(id) => navigate(ROUTES.project(id))}
    />
  );
}

function ProcessDetailPage() {
  const { processId } = useParams<{ processId: string }>();
  const navigate = useNavigate();
  return (
    <ProcessDetail
      processId={processId || ''}
      onBack={() => navigate(ROUTES.process)}
      onNavigateToPortfolio={() => navigate(ROUTES.home)}
      onNavigateToProject={(id) => navigate(ROUTES.project(id))}
    />
  );
}

function FrameworkDetailPage() {
  const navigate = useNavigate();
  return (
    <FrameworkDetail
      onBack={() => navigate(ROUTES.process)}
      onNavigateToProject={(id) => navigate(ROUTES.project(id))}
      onNavigateToProcess={(id) => navigate(ROUTES.processPhase(id))}
    />
  );
}

function GlobalNotFoundPage() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const t = useTranslation(language);

  return (
    <NotFoundPage
      message={t.errors.pageNotFound}
      backLabel={t.errors.backToHome}
      onBack={() => navigate(ROUTES.home)}
      crumbLabel={t.breadcrumbs.notFound}
    />
  );
}

/**
 * Chrome de la SPA (nav, dock). La ficha HTTP /sobre-mi/ usa el mismo marco
 * que /#/sobre-mi. El contenido no se reescribe.
 */
export function PortfolioFrame({ children }: { children: React.ReactNode }) {
  const pathname = useLocation().pathname;
  const isDeepPage = isDeepPortfolioPage(pathname);
  /**
   * Gate único de shell (Navigation/BottomNav/DeepPageNav): tour de módulos
   * fullscreen, demo con reloj, panel `/admin` y la landing SEM aislada
   * (`/ads/auditoria-accesibilidad`) — evita fuga de clics/nav del tráfico pago.
   * Ver `shouldHideSiteChrome` en `src/lib/routes.ts`.
   */
  const hideSiteChrome = shouldHideSiteChrome(pathname);
  const { language } = useLanguage();

  return (
    <PortfolioChrome>
      <PageSectionsProvider>
        {/* Aviso de cookies (portal a #vn-consent-mount): una sola vez para toda la SPA. */}
        <CookieConsentBanner locale={language === "en" ? "en" : "es"} />
        <QaEnvBanner />
        <ScrollManager />
        <a href="#main" className="skip-link">
          {language === "en" ? "Skip to main content" : "Ir al contenido principal"}
        </a>
        {/* Nav compartida en todas las vistas con chrome (home y subpáginas). Sin SubpageToolbar ni migas (TL 9-oct). */}
        {!hideSiteChrome && <RouterNavigation />}
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        {/* Footer de links/copyright retirado: contacto y UX Tools en nav; privacidad en header */}
        {!isDeepPage && !hideSiteChrome && <BottomNav />}
        {isDeepPage && !hideSiteChrome && <DeepPageNav />}
      </PageSectionsProvider>
    </PortfolioChrome>
  );
}

function AppRoutes() {
  return (
    <PortfolioFrame>
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
            {/* Home FO = embudo. SEM paid = /consultoria (dock sí). Tour módulos = fullscreen. */}
            <Route path="/" element={<Home />} />
            <Route path="/proyectos" element={<Proyectos />} />
            <Route path="/proyectos/autosuggest-fondos" element={<AutosuggestFondos />} />
            {/* #/sobre-mi → /sobre-mi/. El hash no es la ficha. */}
            <Route path="/sobre-mi" element={<SobreMiRedirect />} />
            <Route path="/contacto" element={<Contacto />} />
            {/* #/privacy → /privacidad/ (página estática). */}
            <Route path="/privacy" element={<PrivacyRedirect />} />
            {/* S42 v3: #/news y #/news/<slug> → /noticias/ (página estática; replace, respeta /qa/). */}
            <Route path="/news/:slug" element={<NoticiasRedirect />} />
            <Route path={ROUTES.news} element={<NoticiasRedirect />} />
            <Route path={ROUTES.grafo} element={<Grafo />} />
            <Route path="/design-system" element={<DesignSystemPage />} />
            <Route path="/proceso" element={<CaseStudiesPage />} />
            <Route path="/proceso/fase/:processId" element={<ProcessDetailPage />} />
            <Route path="/cases" element={<Navigate to={ROUTES.process} replace />} />
            <Route path="/cases/process/:processId" element={<LegacyCasesProcessRedirect />} />
            <Route path="/framework" element={<FrameworkDetailPage />} />
            <Route path="/empresa/:companyId" element={<CompanyDetailRoute />} />
            <Route path="/proyecto/:projectId" element={<ProjectDetailRoute />} />
            <Route path="/auditoria" element={<AuditoriaPortfolio />} />
            {/* /poc y /poc#/auditoria deprecados → SEM. Freemium ≠ mentoría. */}
            <Route
              path="/poc"
              element={<Navigate to={ROUTES.consulting} replace />}
            />
            <Route
              path="/poc/*"
              element={<Navigate to={ROUTES.consulting} replace />}
            />
            {/* Embudo legacy → home */}
            <Route
              path={LEGACY_ROUTES.consultingFunnelLegacy}
              element={<Navigate to={ROUTES.home} replace />}
            />
            {/* SEM offer — rutas específicas ANTES de /consultoria genérico */}
            <Route
              path="/consultoria/modulos/:moduleId"
              element={<ConsultoriaModuleRoute />}
            />
            <Route
              path={ROUTES.consulting}
              element={<ConsultoriaVientoNorte variant="sem" />}
            />
            <Route path={ROUTES.landings} element={<LandingsHub />} />
            <Route
              path={LEGACY_ROUTES.pocProductOnboarding}
              element={<Navigate to={ROUTES.consulting} replace />}
            />
            <Route path={ROUTES.demoXcms} element={<DemoXcmsCampaign />} />
            <Route
              path="/demo/:pathId"
              element={<TimedServiceDemo />}
            />
            <Route path={ROUTES.admin} element={<AdminHub />} />
            <Route path={ROUTES.adminRoadmap} element={<AdminHub />} />
            <Route path="/admin/fotos" element={<AdminPhotos />} />
            <Route path={ROUTES.adsLandingA11y} element={<LandingAuditoria />} />
            {/* MVP «Digitalización» — noIndex, fuera de sitemap/nav (shell aislado). */}
            <Route path={ROUTES.digitalizacion} element={<Digitalizacion />} />
            <Route path={ROUTES.digitalizacionDemo} element={<DigitalizacionDemo />} />
            <Route path="*" element={<GlobalNotFoundPage />} />
          </Routes>
        </Suspense>
    </PortfolioFrame>
  );
}

const App = () => (
  <LanguageProvider>
    <AnalyticsProvider config={analyticsConfig}>
      <Router>
        <ImageManifestProvider>
          <AppRoutes />
        </ImageManifestProvider>
      </Router>
    </AnalyticsProvider>
  </LanguageProvider>
);

export default App;