#!/usr/bin/env node
/* global process, console, window, document, localStorage */
/**
 * E2E Sprint 3 (MM-73) · B1 TL + F1 Hackdr, sobre el build local. Nunca contra producción.
 *   node scripts/e2e-page-location-gtm.mjs [baseUrl]
 * Con un build con VITE_GTM_ID (p. ej. GTM-TESTTEST), tras aceptar cookies verifica en el dataLayer:
 *  - `gtag('set', { page_location })` va ANTES del evento `gtm.js`, con la URL saneada (sin `email`,
 *    con `utm_source=x`), en la home, en una página estática y en una ruta HashRouter;
 *  - un fragmento que no es ruta (`#frag=pii`, `#access_token=…`) no llega a `page_path` ni a `page_location`;
 *  - el formato es el objeto `arguments` de gtag (no un array plano).
 * Google está interceptado (gtm.js → stub): no sale tráfico real. La página se abre como
 * http://vientonorte.io/ (host permitido, #432) y Playwright la sirve desde el build local.
 */
import { chromium } from 'playwright';

const BASE = (process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://127.0.0.1:4173').replace(/\/$/, '');
if (/vientonorte\.io/.test(BASE)) {
  console.error('Este e2e es solo local (build). No se ejecuta contra producción.');
  process.exit(2);
}
const ALLOWED = 'http://vientonorte.io';
const results = [];
function record(label, ok, detail = '') {
  results.push({ label, ok });
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` — ${detail}` : ''}`);
}

const CASES = [
  { name: 'home', url: '/?email=a@b.c&utm_source=x', location: `${ALLOWED}/?utm_source=x` },
  { name: 'página estática /servicios/', url: '/servicios/?email=a@b.c&utm_source=x', location: `${ALLOWED}/servicios/?utm_source=x` },
  { name: 'ruta HashRouter', url: '/#/servicios?email=a@b.c&utm_source=x', location: `${ALLOWED}/#/servicios?utm_source=x` },
  { name: 'home + fragmento #frag=pii (F1)', url: '/?email=a@b.c&utm_source=x#frag=pii', location: `${ALLOWED}/?utm_source=x`, pagePath: '/?utm_source=x' },
  { name: 'home + #access_token=abc123 (F1)', url: '/#access_token=abc123', location: `${ALLOWED}/`, pagePath: '/' },
];
const FORBIDDEN = /a@b\.c|email|frag=pii|frag%3Dpii|access_token|abc123/;

async function launch() {
  try {
    return await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  } catch {
    return chromium.launch({ channel: 'chrome' });
  }
}

async function open(browser, { seedConsent }) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  const google = [];
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|umami\.is|umami\.dev)\//, (route) => {
    const url = route.request().url();
    google.push(url);
    if (/gtm\.js|gtag\/js/.test(url)) {
      route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.__gtmStub=1;' });
      return;
    }
    route.fulfill({ status: 204, body: '' });
  });
  await context.route(/^http:\/\/vientonorte\.io\//, async (route) => {
    try {
      const response = await route.fetch({ url: route.request().url().replace(ALLOWED, BASE) });
      await route.fulfill({ response });
    } catch { /* la página se cerró con peticiones en vuelo */ }
  });
  if (seedConsent) {
    await context.addInitScript(() => {
      try {
        if (!localStorage.getItem('vn-consent-v1')) {
          localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: true, ads: true, ts: 1, version: 1 }));
        }
      } catch { /* sin storage */ }
    });
  }
  const page = await context.newPage();
  return { context, page, google };
}

/** Estado del dataLayer serializado (Arguments → array) + índices clave. */
const readDataLayer = (page) =>
  page.evaluate(() => {
    const dl = window.dataLayer || [];
    const isArgs = (e) => Object.prototype.toString.call(e) === '[object Arguments]';
    const norm = (e) => (isArgs(e) ? { __args: Array.from(e) } : e);
    return {
      entries: dl.map(norm),
      setIdx: dl.findIndex((e) => isArgs(e) && e[0] === 'set' && e[1] && 'page_location' in e[1]),
      setIsArgs: dl.some((e) => isArgs(e) && e[0] === 'set'),
      gtmIdx: dl.findIndex((e) => e && !isArgs(e) && !Array.isArray(e) && e.event === 'gtm.js'),
      pageViews: dl.filter((e) => e && !isArgs(e) && !Array.isArray(e) && e.event === 'page_view'),
    };
  });

function checkCase(c, st, label) {
  const set = st.setIdx >= 0 ? st.entries[st.setIdx].__args[1] : null;
  record(`${label}: gtag('set', { page_location }) saneado`, set?.page_location === c.location, `set=${JSON.stringify(set)} esperado=${c.location}`);
  record(`${label}: el set va ANTES de gtm.js`, st.setIdx >= 0 && st.gtmIdx > st.setIdx, `setIdx=${st.setIdx} gtmIdx=${st.gtmIdx}`);
  record(`${label}: el set usa el objeto \`arguments\` de gtag`, st.setIsArgs);
  const json = JSON.stringify(st.entries);
  record(`${label}: el dataLayer no contiene email / fragmentos con PII`, !FORBIDDEN.test(json), FORBIDDEN.test(json) ? json.match(FORBIDDEN)[0] : '');
  if (c.pagePath) {
    const paths = st.pageViews.map((pv) => pv.page_path);
    record(`${label}: el page_view de la SPA existe y su page_path es el real saneado`, paths.length > 0 && paths.every((p) => p === c.pagePath), `page_paths=${JSON.stringify(paths)} esperado=${c.pagePath}`);
  }
  const badPath = st.pageViews.find((pv) => /frag|access_token/.test(String(pv.page_path)));
  record(`${label}: ningún page_view lleva el fragmento en page_path`, !badPath, badPath ? String(badPath.page_path) : '');
}

async function main() {
  const browser = await launch();
  try {
    for (const c of CASES) {
      const { context, page } = await open(browser, { seedConsent: true });
      await page.goto(`${ALLOWED}${c.url}`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForFunction(() => Boolean(window.__gtmStub) || Boolean(document.querySelector('script[data-gtm-id]')), null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(800);
      checkCase(c, await readDataLayer(page), c.name);
      await context.unrouteAll({ behavior: 'ignoreErrors' });
      await context.close();
    }
    // Aceptar con el botón (flujo real, sin consentimiento previo) en una página estática.
    {
      const c = CASES[1];
      const { context, page } = await open(browser, { seedConsent: false });
      await page.goto(`${ALLOWED}${c.url}`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
      const before = await readDataLayer(page);
      record('sin aceptar: ningún `set` de page_location en el dataLayer', before.setIdx < 0);
      await page.getByRole('button', { name: 'Aceptar' }).click();
      await page.waitForTimeout(1200);
      checkCase(c, await readDataLayer(page), 'aceptar con el botón en /servicios/');
      await context.unrouteAll({ behavior: 'ignoreErrors' });
      await context.close();
    }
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
