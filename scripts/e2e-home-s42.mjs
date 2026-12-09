#!/usr/bin/env node
/* global process, console, URL, setTimeout, window, document, navigator, sessionStorage, getComputedStyle, localStorage */
/**
 * E2E home v2 — `/` sobre el build local (vite preview). Nunca contra producción.
 *
 * Uso:
 *   npm run build && npx vite preview --host 127.0.0.1 --port 4174 --strictPort
 *   node scripts/e2e-home-s42.mjs [baseUrl]            # default http://127.0.0.1:4174
 *   node scripts/e2e-home-s42.mjs [baseUrl] --measure  # solo imprime cajas (para fijar baseline)
 *   E2E_SHOTS_DIR=/ruta node scripts/e2e-home-s42.mjs  # guarda capturas (viewport + recorte mockup)
 *
 * Para cubrir el chequeo GA4 (dr) el build debe tener un ID de medición, p. ej.
 *   VITE_GA_MEASUREMENT_ID=G-E2ETEST00 npm run build
 * gtag.js se reemplaza por un stub local y TODO tráfico a Google se intercepta y se
 * responde vacío (nada sale a GA). El stub emula GA4: un hit /g/collect por cada
 * page_view del documento, con dr = document.referrer.
 *
 * Chequeos:
 *  1. Primera visita (contexto limpio, SW habilitado): exactamente 1 carga de documento
 *     en el main frame (sin location.reload() por el SW) y ningún /g/collect con dr = origen propio.
 *  2. Hero v2: un solo CTA «Pide tu diagnóstico» → #contacto; DeviceMockup en la caja
 *     baseline (±2 px); CTA visible, sin solape con el mockup, y sin quedar bajo el
 *     dock (WCAG 2.4.11) a 320×760, 360×640, 375×667 y 390×844, sin scroll.
 *  3. Secciones v2 presentes: #home-pasos, #home-servicios, #home-casos, #home-logos,
 *     #home-funnel, #contacto.
 *  4. Sin scroll horizontal en 320, 375 y 1440.
 *  5. Sin CTA flotante en / (ni «Agendar» fijo): solo header/nav pueden ser fixed/sticky con enlaces.
 *  6. Mobile: «Empezar» del bottom nav (dock) visible y su href, resuelto contra el origen
 *     y el base path del build, = <base>servicios/#web-pymes.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * El aviso de cookies (#421) ahora vive en la home y empuja el contenido en una primera visita.
 * Este e2e mide el layout de la home (baseline v2), no el consentimiento: parte de una persona
 * que ya eligió. El aviso se cubre en scripts/e2e-consent-banner.mjs.
 */
const PRIOR_CONSENT = () => {
  try {
    localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: false, ads: false, ts: 1, version: 1 }));
  } catch { /* sin storage */ }
};

const args = process.argv.slice(2);
const MEASURE = args.includes('--measure');
const BASE = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:4174').replace(/\/$/, '');
const ORIGIN = new URL(BASE).origin;
const SHOTS = process.env.E2E_SHOTS_DIR || '';
const SHOT_PREFIX = process.env.E2E_SHOT_PREFIX || 'after';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const HERO_CTA_TEXT = 'Pide tu diagnóstico';
const HOME_SECTIONS = ['home-pasos', 'home-servicios', 'home-casos', 'home-logos', 'home-funnel', 'contacto'];
/** Base path del deploy (p. ej. '/' o '/sub/'), derivado de la URL base del preview. */
const BASE_PATH = (() => {
  const p = new URL(`${BASE}/`).pathname;
  return p.endsWith('/') ? p : `${p}/`;
})();
const DOCK_START_EXPECTED = new URL(`${BASE_PATH}servicios/#web-pymes`, ORIGIN).href;

/**
 * Caja del DeviceMockup del hero ([data-testid="hero-mockup"]) en home v2,
 * medida con `--measure` sobre `vite preview` del build de este PR, Chrome,
 * contexto mobile (isMobile, DPR 2), scrollY 0, fuentes cargadas.
 */
const MOCKUP_BASELINE = {
  '360x740': { x: 30, y: 352, width: 300, height: 260.5 },
  '390x844': { x: 45, y: 336, width: 300, height: 260.5 },
};
const TOL = 2;

const MOBILE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
];
/** Primer pantalla: el CTA no puede quedar bajo el dock ni fuera del viewport, sin scroll (WCAG 2.4.11). */
const CTA_CLEAR_VIEWPORTS = [
  { width: 320, height: 760 },
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
];
const OVERFLOW_VIEWPORTS = [
  { width: 320, height: 720 },
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
];

const results = [];
function record(label, ok, detail = '') {
  results.push({ label, ok, detail });
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` — ${detail}` : ''}`);
}

async function launch() {
  const channel = process.env.PW_CHANNEL;
  if (channel) return chromium.launch({ channel });
  try {
    return await chromium.launch();
  } catch {
    // Navegador de Playwright no instalado: usar Google Chrome del sistema.
    return chromium.launch({ channel: 'chrome' });
  }
}

/** Stub de gtag.js: procesa dataLayer y emite un hit GA4 por page_view (sin red real). */
const GTAG_STUB = `(() => {
  var dl = (window.dataLayer = window.dataLayer || []);
  var tid = '';
  function hit(en) {
    var q = new URLSearchParams({ v: '2', tid: tid || 'G-STUB', en: en, dl: location.href, dr: document.referrer || '' });
    try { fetch('https://region1.google-analytics.com/g/collect?' + q.toString(), { method: 'POST', mode: 'no-cors', keepalive: true }); } catch (e) {}
  }
  function handle(entry) {
    if (!entry) return;
    if (typeof entry === 'object' && !Array.isArray(entry) && typeof entry.length !== 'number') {
      if (entry.event === 'page_view') hit('page_view');
      return;
    }
    var a = Array.prototype.slice.call(entry);
    if (a[0] === 'config') tid = a[1];
    if (a[0] === 'event' && a[1] === 'page_view') hit('page_view');
  }
  for (var i = 0; i < dl.length; i++) handle(dl[i]);
  var push = dl.push.bind(dl);
  dl.push = function () { for (var j = 0; j < arguments.length; j++) handle(arguments[j]); return push.apply(null, arguments); };
})();`;

async function interceptGoogle(context, sink) {
  await context.route(/^https:\/\/www\.googletagmanager\.com\//, (route) => {
    sink.gtagRequests.push(route.request().url());
    route.fulfill({ status: 200, contentType: 'application/javascript', body: GTAG_STUB });
  });
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(google-analytics\.com|analytics\.google\.com|doubleclick\.net)\//, (route) => {
    sink.collect.push(route.request().url());
    route.fulfill({ status: 204, body: '' });
  });
}

async function checkFirstVisit(browser) {
  const sink = { gtagRequests: [], collect: [] };
  // Contexto nuevo = caché, storage y SW limpios.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await interceptGoogle(context, sink);
  await context.addInitScript(() => {
    try {
      const n = Number(sessionStorage.getItem('__e2e_doc_loads') || '0') + 1;
      sessionStorage.setItem('__e2e_doc_loads', String(n));
    } catch {
      /* noop */
    }
  });
  await context.addInitScript(PRIOR_CONSENT);
  const page = await context.newPage();
  let loadEvents = 0;
  let mainNavRequests = 0;
  page.on('load', () => loadEvents++);
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) mainNavRequests++;
  });
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
    // Esperar a que el SW se instale, active y tome control (clients.claim → controllerchange).
    const swState = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'unsupported';
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((r) => setTimeout(() => r(null), 15000)),
      ]);
      return reg ? 'ready' : 'timeout';
    });
    await page.waitForTimeout(1500);
    await page.waitForLoadState('load');
    await page.waitForTimeout(2500); // margen para una eventual recarga tardía
    const state = await page.evaluate(() => ({
      docLoads: Number(sessionStorage.getItem('__e2e_doc_loads') || '0'),
      controlled: Boolean(navigator.serviceWorker && navigator.serviceWorker.controller),
    }));
    const detail = `docLoads=${state.docLoads} loadEvents=${loadEvents} mainNavRequests=${mainNavRequests} sw=${swState} controlled=${state.controlled}`;
    record(
      'Primera visita: exactamente 1 carga de documento (sin reload del SW)',
      state.docLoads === 1 && loadEvents === 1 && mainNavRequests === 1,
      detail
    );
    const selfDr = sink.collect.filter((u) => {
      try {
        const dr = new URL(u).searchParams.get('dr') || '';
        return dr && new URL(dr).origin === ORIGIN;
      } catch {
        return false;
      }
    });
    if (sink.gtagRequests.length === 0) {
      record('GA4: sin /g/collect con dr = origen propio', selfDr.length === 0,
        'AVISO: build sin VITE_GA_MEASUREMENT_ID (gtag no se cargó); chequeo dr no cubierto');
    } else {
      record('GA4: sin /g/collect con dr = origen propio', selfDr.length === 0,
        `gtag stub=${sink.gtagRequests.length} collect=${sink.collect.length} dr_self=${selfDr.length}`);
    }
  } catch (err) {
    record('Primera visita', false, err.message.split('\n')[0]);
  } finally {
    await context.close();
  }
}

async function measureHero(page) {
  return page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
    };
    const visibleAtCenter = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return Boolean(hit && (hit === el || el.contains(hit)));
    };
    const cta = document.querySelector('#inicio a[data-marketing-cta="hero-primary"]');
    const h1 = document.querySelector('#inicio h1');
    return {
      cta: box(cta),
      ctaText: cta ? (cta.textContent || '').replace(/\s+/g, ' ').trim() : null,
      ctaHref: cta ? cta.getAttribute('href') : null,
      ctaVisibleAtCenter: visibleAtCenter(cta),
      h1: box(h1),
      mockup: box(document.querySelector('#inicio [data-testid="hero-mockup"]')),
      scrollY: window.scrollY,
    };
  });
}

async function openPage(browser, vp, { mobile = false } = {}) {
  const context = await browser.newContext({
    viewport: vp,
    ...(mobile
      ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : {}),
    serviceWorkers: 'block',
  });
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)\//, (r) =>
    r.fulfill({ status: 204, body: '' })
  );
  await context.addInitScript(PRIOR_CONSENT);
  const page = await context.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
  await page.waitForSelector('#inicio [data-testid="hero-mockup"] img', { timeout: 25000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const img = document.querySelector('#inicio [data-testid="hero-mockup"] img');
    if (img && !img.complete) await new Promise((r) => img.addEventListener('load', r, { once: true }));
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
  return { context, page };
}

const inside = (b, vp) => b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height;
const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const near = (a, b) => ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= TOL);

/** Caja y cobertura del CTA vs el dock (elementFromPoint en el centro del CTA). */
async function measureCtaDock(page) {
  return page.evaluate(() => {
    const cta = document.querySelector('#inicio a[data-marketing-cta="hero-primary"]');
    const dock = document.querySelector('nav.bottom-nav-mobile');
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
    };
    if (!cta) return { ok: false, reason: 'no-cta' };
    const ctaBox = box(cta);
    const dockBox = box(dock);
    const cx = ctaBox.x + ctaBox.width / 2;
    const cy = ctaBox.y + ctaBox.height / 2;
    const inViewport =
      ctaBox.y >= 0 &&
      ctaBox.y + ctaBox.height <= window.innerHeight &&
      ctaBox.x >= 0 &&
      ctaBox.x + ctaBox.width <= window.innerWidth;
    const hit = inViewport ? document.elementFromPoint(cx, cy) : null;
    const hitIsCta = Boolean(hit && (hit === cta || cta.contains(hit)));
    const intersectsDock = Boolean(
      dockBox &&
        ctaBox.x < dockBox.x + dockBox.width &&
        dockBox.x < ctaBox.x + ctaBox.width &&
        ctaBox.y < dockBox.y + dockBox.height &&
        dockBox.y < ctaBox.y + ctaBox.height
    );
    return {
      ok: hitIsCta && !intersectsDock && inViewport && window.scrollY === 0,
      hitIsCta,
      intersectsDock,
      inViewport,
      cta: ctaBox,
      dock: dockBox,
      scrollY: window.scrollY,
    };
  });
}

async function checkCtaClearOfDock(browser) {
  for (const vp of CTA_CLEAR_VIEWPORTS) {
    const key = `${vp.width}x${vp.height}`;
    const { context, page } = await openPage(browser, vp, { mobile: true });
    try {
      const m = await measureCtaDock(page);
      record(
        `${key} CTA hero entero en el viewport, sin solape con el dock y sin scroll (2.4.11)`,
        Boolean(m.ok && m.scrollY === 0),
        `hitIsCta=${m.hitIsCta} intersectsDock=${m.intersectsDock} inViewport=${m.inViewport} scrollY=${m.scrollY} cta=${JSON.stringify(m.cta)} dock=${JSON.stringify(m.dock)}`
      );
    } catch (err) {
      record(`${key} CTA hero no queda bajo el dock`, false, err.message.split('\n')[0]);
    } finally {
      await context.close();
    }
  }
}

/** Bottom nav: «Empezar» (CTA central del dock) → /servicios/#web-pymes, resuelto contra origen + base path. */
async function checkDockStart(page, key) {
  try {
    const cta = page.locator('nav.bottom-nav-mobile [data-liquid-cta]');
    await cta.waitFor({ state: 'visible', timeout: 10000 });
    const info = await cta.evaluate((el) => ({
      tag: el.tagName,
      href: el.getAttribute('href'),
      label: (el.textContent || '').replace(/\s+/g, ' ').trim(),
    }));
    const resolved = info.href ? new URL(info.href, page.url()).href : null;
    record(`${key} bottom nav «Empezar» → ${DOCK_START_EXPECTED}`,
      info.tag === 'A' && info.label === 'Empezar' && resolved === DOCK_START_EXPECTED,
      `tag=${info.tag} label=${JSON.stringify(info.label)} href=${JSON.stringify(info.href)} resolved=${resolved}`);
    if (SHOTS) {
      await page.locator('nav.bottom-nav-mobile').screenshot({ path: join(SHOTS, `${SHOT_PREFIX}-bottomnav-${key}.png`) });
    }
  } catch (err) {
    record(`${key} bottom nav «Empezar»`, false, err.message.split('\n')[0]);
  }
}

async function checkMobileHero(browser) {
  for (const vp of MOBILE_VIEWPORTS) {
    const key = `${vp.width}x${vp.height}`;
    const { context, page } = await openPage(browser, vp, { mobile: true });
    try {
      const m = await measureHero(page);
      if (SHOTS) {
        await page.screenshot({ path: join(SHOTS, `${SHOT_PREFIX}-viewport-${key}.png`) });
        await page.locator('#inicio [data-testid="hero-mockup"]').screenshot({ path: join(SHOTS, `${SHOT_PREFIX}-mockup-${key}.png`) });
      }
      if (MEASURE) {
        console.log(`📐 ${key} ${JSON.stringify(m)}`);
        continue;
      }
      const base = MOCKUP_BASELINE[key];
      record(`${key} DeviceMockup = baseline home v2 (±${TOL}px)`, Boolean(m.mockup && base && near(m.mockup, base)),
        `mockup=${JSON.stringify(m.mockup)} baseline=${JSON.stringify(base)}`);
      record(`${key} CTA hero entero en el viewport`, Boolean(m.cta && inside(m.cta, vp)),
        `cta=${JSON.stringify(m.cta)} visibleAtCenter=${m.ctaVisibleAtCenter}`);
      record(`${key} CTA no se solapa con el mockup`, Boolean(m.cta && m.mockup && !overlap(m.cta, m.mockup)));
      await checkDockStart(page, key);
    } catch (err) {
      record(`${key} hero mobile`, false, err.message.split('\n')[0]);
    } finally {
      await context.close();
    }
  }
}

async function checkNoFloatingCta(browser) {
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
    await context.route(/^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)\//, (r) =>
      r.fulfill({ status: 204, body: '' })
    );
    await context.addInitScript(PRIOR_CONSENT);
    const page = await context.newPage();
    const offenders = [];
    try {
      await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('#inicio h1', { timeout: 25000 });
      for (const y of [0, 700, 1500, 3000]) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(900);
        const found = await page.evaluate(() =>
          [...document.querySelectorAll('body *')]
            .filter((el) => {
              const cs = getComputedStyle(el);
              if (cs.position !== 'fixed' && cs.position !== 'sticky') return false;
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return false;
              if (!el.querySelector('a, button')) return false;
              // Permitidos: header del sitio y navegación (dock, índice de secciones).
              const isNav = el.matches('header, nav, [role="navigation"], [role="banner"]') ||
                Boolean(el.closest('header, nav')) || Boolean(el.querySelector('nav, [role="navigation"]'));
              return !isNav;
            })
            .map((el) => (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60))
        );
        for (const t of found) offenders.push(`y=${y}: ${t}`);
      }
      record(`${vp.width}×${vp.height} sin CTA flotante (p. ej. «Agendar →» con ×)`, offenders.length === 0,
        offenders.length ? [...new Set(offenders)].join(' | ') : '');
    } catch (err) {
      record(`${vp.width}×${vp.height} sin CTA flotante`, false, err.message.split('\n')[0]);
    } finally {
      await context.close();
    }
  }
}

const FORBIDDEN = [/\/#\//, /\/news\//, /\/qa\//, /\/mi-portafolio\//, /\/servicios\/diagnostico-accesibilidad-wcag\//, /\/servicios\/consultoria-ux-pymes\//];

async function checkHeroCtas(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.addInitScript(PRIOR_CONSENT);
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForSelector('#inicio a[data-marketing-cta="hero-primary"]', { timeout: 25000 });
    const links = await page.$$eval('#inicio a', (as) =>
      as.map((a) => ({
        href: a.getAttribute('href'),
        cta: a.getAttribute('data-marketing-cta'),
        text: (a.textContent || '').replace(/\s+/g, ' ').trim(),
      }))
    );
    const ok =
      links.length === 1 &&
      links[0].href === '#contacto' &&
      links[0].cta === 'hero-primary' &&
      links[0].text === HERO_CTA_TEXT;
    const canon = links.every((l) => !FORBIDDEN.some((re) => re.test(l.href || '')) && (!/\/s\//.test(l.href || '') || (l.href || '').includes('/s/polijuego-privacy/')));
    record('Hero: un solo CTA «Pide tu diagnóstico» → #contacto, canon OK', ok && canon, JSON.stringify(links));
  } catch (err) {
    record('CTAs hero', false, err.message.split('\n')[0]);
  } finally {
    await context.close();
  }
}

async function checkHomeSections(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await context.addInitScript(PRIOR_CONSENT);
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForSelector('#inicio h1', { timeout: 25000 });
    const found = await page.evaluate((ids) =>
      Object.fromEntries(ids.map((id) => [id, Boolean(document.getElementById(id))])),
    HOME_SECTIONS);
    const missing = HOME_SECTIONS.filter((id) => !found[id]);
    record(`Secciones home v2 presentes (#${HOME_SECTIONS.join(', #')})`, missing.length === 0,
      missing.length ? `faltan: ${missing.join(', ')}` : '');
  } catch (err) {
    record('Secciones home v2', false, err.message.split('\n')[0]);
  } finally {
    await context.close();
  }
}

async function checkNoHorizontalScroll(browser) {
  for (const vp of OVERFLOW_VIEWPORTS) {
    const mobile = vp.width < 800;
    const { context, page } = await openPage(browser, vp, { mobile });
    try {
      const info = await page.evaluate(() => {
        const doc = document.documentElement;
        const before = window.scrollX;
        window.scrollTo(40, 0);
        const afterRight = window.scrollX;
        window.scrollTo(-40, 0);
        const afterLeft = window.scrollX;
        window.scrollTo(0, before);
        return {
          clientWidth: doc.clientWidth,
          scrollWidth: doc.scrollWidth,
          afterRight,
          afterLeft,
        };
      });
      const overflow = info.scrollWidth > info.clientWidth + 1 || info.afterRight !== 0 || info.afterLeft !== 0;
      record(`${vp.width}×${vp.height} sin scroll horizontal`, !overflow,
        `clientWidth=${info.clientWidth} scrollWidth=${info.scrollWidth} scrollX=${info.afterRight}/${info.afterLeft}`);
    } catch (err) {
      record(`${vp.width}×${vp.height} sin scroll horizontal`, false, err.message.split('\n')[0]);
    } finally {
      await context.close();
    }
  }
}

async function main() {
  if (/vientonorte\.io/.test(BASE)) {
    console.error('Este e2e es solo local (vite preview). No se ejecuta contra producción.');
    process.exit(2);
  }
  console.log(`\n🔍 E2E home v2 — ${BASE}${MEASURE ? ' (measure)' : ''}\n`);
  const browser = await launch();
  try {
    if (MEASURE) {
      await checkMobileHero(browser);
      return;
    }
    await checkFirstVisit(browser);
    await checkHeroCtas(browser);
    await checkHomeSections(browser);
    await checkMobileHero(browser);
    await checkCtaClearOfDock(browser);
    await checkNoHorizontalScroll(browser);
    await checkNoFloatingCta(browser);
  } finally {
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n---\nTotal: ${results.length} | OK: ${results.length - failed.length} | FAIL: ${failed.length}\n`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
