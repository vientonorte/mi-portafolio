import { About } from '../components/organisms/About';
import { Skills } from '../components/organisms/Skills';
import { ProfileScope } from '../components/organisms/ProfileScope';
import { Experience } from '../components/organisms/Experience';
import { Volunteer } from '../components/organisms/Volunteer';
import { MetodoRoEvidence } from '../components/organisms/MetodoRoEvidence';
import { Testimonials } from '../components/organisms/Testimonials';
import { Contact } from '../components/organisms/Contact';
import { NavigablePrototypes } from '../components/organisms/NavigablePrototypes';
import { CareerPrototypes } from '../components/organisms/CareerPrototypes';
import { ProcessNavigation } from '../components/molecules/ProcessNavigation';
import { Breadcrumbs } from '../components/molecules/Breadcrumbs';

import { SEOHead } from '../components/atoms/SEOHead';
import { PageShell } from '../components/layout/PageShell';
import { useLanguage } from '../lib/LanguageContext';
import { useTranslation } from '../lib/i18n';
import { canonicalFromPath } from '../lib/seo';
import { isRoPortfolioSite } from '../lib/site-contact';
import { serviciosHref } from '../lib/servicios-links';
import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { withHomeCrumb } from '../lib/breadcrumb-helpers';
import { runPendingSectionScroll, type SectionScrollState } from '../lib/navigate-to-section';

const RO_CANONICAL = 'https://ro.vientonorte.io/';

const SobreMi = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { language } = useLanguage();
  const t = useTranslation(language);
  const es = language === 'es';
  const ro = isRoPortfolioSite();
  const aboutSections = [
    { id: 'sobre-mi', number: '01', label: es ? 'Perfil' : 'Profile' },
    { id: 'habilidades', number: '02', label: es ? 'Método' : 'Method' },
    { id: 'alcance', number: '03', label: es ? 'Alcance' : 'Scope' },
    { id: 'experiencia', number: '04', label: es ? 'Trayecto' : 'Timeline' },
    { id: 'voluntariado', number: '05', label: es ? 'Voluntariado' : 'Volunteer' },
    { id: 'evidencia-vn', number: '06', label: es ? 'Casos' : 'Cases' },
    { id: ro ? 'prototipos-carrera' : 'prototipos', number: '07', label: es ? 'Prototipos' : 'Prototypes' },
    { id: 'testimonios', number: '08', label: es ? 'Voces' : 'Voices' },
    { id: 'contacto', number: '09', label: es ? 'Contacto' : 'Contact' },
  ];

  useEffect(() => {
    const scrollTo = (location.state as SectionScrollState | null)?.scrollTo;
    if (!scrollTo) return;
    runPendingSectionScroll(scrollTo);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  return (
    <PageShell
      crumbs={withHomeCrumb(t.breadcrumbs.home, () => navigate('/'), [
        { label: t.breadcrumbs.about, current: true },
      ])}
    >
      <SEOHead
        {...t.seo.pages.about}
        keywords={t.seo.keywords}
        url={ro ? RO_CANONICAL : canonicalFromPath('/sobre-mi')}
      />
      <ProcessNavigation
        sections={aboutSections}
        mobileAriaLabel={es ? 'Secciones de Sobre mí' : 'About sections'}
        showMobile={false}
        // Rail solo desde 1680px (ahí el contenido ya lo libra; sin gutter que corte fondos).
        desktopRailFrom="1680"
      />
      {/* Migas visibles de la ficha (BreadcrumbList JSON-LD en sobre-mi/index.html). En ro el hero no repite la miga. */}
      {ro ? null : (
      <div className="sobre-mi-breadcrumbs container mx-auto max-w-5xl px-4 pt-4 sm:pt-6">
        <Breadcrumbs
          className="mb-0"
          links={[
            { label: t.breadcrumbs.home, href: import.meta.env.BASE_URL || '/' },
            { label: t.breadcrumbs.about, current: true },
          ]}
        />
      </div>
      )}
      {/*
        L1 Perfil unificado (ficha + ciclo de decisión en un bloque)
        L2 Método + alcance
        L3 Timeline (VN con CTA a casos; micro1 queda en el trayecto) + voluntariado
        L4 Evidencia VN anclada al cargo
        Enterprise employment SURA/Transvip → /proyectos
      */}
      <About />
      <Skills />
      <ProfileScope />
      <Experience />
      <Volunteer />
      <MetodoRoEvidence />
      {ro ? <CareerPrototypes /> : <NavigablePrototypes />}
      <Testimonials />
      {ro ? null : (
        <section
          id="servicios-vn"
          aria-labelledby="servicios-vn-heading"
          className="border-t border-border/40 bg-background py-12 md:py-16"
        >
          <div className="container mx-auto max-w-5xl px-4">
            <h2 id="servicios-vn-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {es ? "Servicios de Viento Norte" : "Viento Norte services"}
            </h2>
            <p className="mt-2 max-w-2xl text-base text-muted-foreground">
              {es
                ? "Consultoría UX y agencia UX para empresas en Chile."
                : "UX consulting and a UX agency for businesses in Chile."}
            </p>
            <nav className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap" aria-label={es ? "Servicios" : "Services"}>
              <a
                href={serviciosHref("revision-gratis")}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary"
              >
                {es ? "Revisión de un flujo" : "Review of one flow"}
              </a>
              <a
                href={serviciosHref("consultoria-ux")}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary"
              >
                {es ? "Consultoría UX" : "UX consulting"}
              </a>
              <a
                href={serviciosHref("web-pymes")}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground underline underline-offset-4 hover:text-primary"
              >
                {es ? "Web para pymes" : "Website for small businesses"}
              </a>
            </nav>
          </div>
        </section>
      )}
      <Contact />
    </PageShell>
  );
};

export default SobreMi;
