#!/usr/bin/env node
/* global process, console, window, URL */
/**
 * QA · gate de consentimiento a nivel de RED, en Chromium, WebKit y Firefox. Solo build local.
 *   node scripts/qa-consent-network.mjs [baseUrl]      (QA_BROWSERS=chromium,webkit,firefox)
 *
 * Complementa (no duplica) a:
 *   - e2e-consent-banner.mjs: Consent Mode v2, banner, layout, axe del aviso (solo Chromium, gtm.js con stub).
 *   - e2e-page-location-gtm.mjs: orden `set page_location` → `gtm.js` y saneo de PII (Chromium).
 * Aquí se mira solo la red, con TODO Google/Ads/Umami interceptado y ABORTADO (0 hits reales):
 *   0. host-guard (#432): en 127.0.0.1, aun aceptando, 0 intentos (GTM no se inicializa fuera de la allowlist).
 *   1. Host permitido (http://vientonorte.io servido por Playwright desde el build): antes de elegir, 0 intentos.
 *   2. Rechazar: 0 intentos y 0 page_view en el dataLayer, también tras navegar.
 *   3. Aceptar: se intenta gtm.js (abortado) y se encola exactamente 1 page_view.
 * Requiere un build con VITE_GTM_ID (id de prueba, p. ej. GTM-TESTTEST) — solo el job aislado de consentimiento.
 */
import { chromium, firefox, webkit } from 'playwright';
import { LEADS_RE, TRACKER_RE, localBase, makeRecorder, writeResult } from './qa/qa-lib.mjs';

const BASE = localBase();
const ALLOWED = 'http://vientonorte.io';
const ENGINES = { chromium, webkit, firefox };
const wanted = (process.env.QA_BROWSERS || 'chromium,webkit,firefox').split(',').map((s) => s.trim()).filter(Boolean);
const { record, results, summary } = makeRecorder();
const SETTLE = 1500;

async function openContext(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  const net = { trackers: [], leads: [], external: [] };
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (TRACKER_RE.test(url)) {
      net.trackers.push(url);
      return route.abort('blockedbyclient');
    }
    if (LEADS_RE.test(url)) {
      net.leads.push(url);
      return route.abort('blockedbyclient');
    }
    const { hostname } = new URL(url);
    if (hostname === '127.0.0.1' || hostname === 'localhost') return route.continue();
    if (url.startsWith(`${ALLOWED}/`)) {
      try {
        // Cuerpo + content-type explícitos: no se reusan los headers de compresión de `serve`.
        // Host del build local: Firefox reenvía `Host: vientonorte.io` y `serve` lo rechaza (403).
        const headers = { ...route.request().headers(), host: new URL(BASE).host };
        const res = await route.fetch({ url: BASE + url.slice(ALLOWED.length), headers });
        const contentType = res.headers()['content-type'];
        return route.fulfill({ status: res.status(), headers: contentType ? { 'content-type': contentType } : {}, body: await res.body() });
      } catch {
        return route.abort().catch(() => {}); // la página se cerró con peticiones en vuelo
      }
    }
    if (/^(data|blob|about):/.test(url)) return route.continue();
    net.external.push(url);
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  return { context, page, net };
}

const pageViews = (page) =>
  page.evaluate(() => (window.dataLayer || []).filter((e) => e && !Array.isArray(e) && typeof e === 'object' && e.event === 'page_view').length);

async function openWithBanner(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
  await page.waitForTimeout(SETTLE);
}

async function run(name) {
  let browser;
  try {
    browser = await ENGINES[name].launch();
  } catch (err) {
    record(`[${name}] navegador disponible`, false, String(err?.message || err).split('\n')[0]);
    return;
  }
  try {
    // 0 · host-guard (#432)
    {
      const { context, page, net } = await openContext(browser);
      await openWithBanner(page, `${BASE}/servicios/`);
      await page.getByRole('button', { name: 'Aceptar' }).click();
      await page.waitForTimeout(SETTLE);
      record(`[${name}] host-guard: en 127.0.0.1, aun aceptando, 0 intentos a Google/Ads/Umami`, net.trackers.length === 0, net.trackers[0] || '');
      await context.close();
    }
    // 1 + 2 · antes de elegir y al rechazar, en host permitido
    {
      const { context, page, net } = await openContext(browser);
      await openWithBanner(page, `${ALLOWED}/`);
      await page.goto(`${ALLOWED}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
      await page.waitForTimeout(SETTLE);
      record(`[${name}] antes de elegir (/ y /servicios/): 0 intentos`, net.trackers.length === 0, net.trackers[0] || '');
      record(`[${name}] antes de elegir: 0 page_view en el dataLayer`, (await pageViews(page)) === 0);
      await page.getByRole('button', { name: 'Rechazar' }).click();
      await page.waitForTimeout(SETTLE);
      await page.goto(`${ALLOWED}/campo/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(SETTLE);
      const bannerGone = (await page.locator('[data-consent-banner]').count()) === 0 || !(await page.locator('[data-consent-banner]').isVisible());
      record(`[${name}] rechazar: el aviso no vuelve al navegar`, bannerGone);
      record(`[${name}] rechazar: 0 intentos (también tras navegar a /campo/)`, net.trackers.length === 0, net.trackers[0] || '');
      record(`[${name}] rechazar: 0 page_view en el dataLayer`, (await pageViews(page)) === 0);
      record(`[${name}] 0 peticiones a /api/leads`, net.leads.length === 0, net.leads[0] || '');
      await context.close();
    }
    // 3 · aceptar
    {
      const { context, page, net } = await openContext(browser);
      // Home: la SPA deja el page_view pendiente hasta la elección (N1) y lo emite una sola vez al aceptar.
      // (Las landings estáticas como /servicios/ no encolan page_view propio: GA4 se apoya en el evento gtm.js.)
      await openWithBanner(page, `${ALLOWED}/`);
      const before = net.trackers.length;
      await page.getByRole('button', { name: 'Aceptar' }).click();
      for (let i = 0; i < 20 && !net.trackers.some((u) => /gtm\.js/.test(u)); i++) await page.waitForTimeout(250);
      await page.waitForTimeout(SETTLE);
      const gtm = net.trackers.filter((u) => /googletagmanager\.com\/gtm\.js/.test(u));
      const pv = await pageViews(page);
      record(`[${name}] aceptar: 0 intentos antes del clic`, before === 0);
      record(`[${name}] aceptar: se intenta cargar gtm.js (interceptado y abortado)`, gtm.length >= 1, `gtm.js=${gtm.length}`);
      record(`[${name}] aceptar: exactamente 1 page_view en el dataLayer`, pv === 1, `page_view=${pv}`);
      record(`[${name}] 0 peticiones a /api/leads`, net.leads.length === 0, net.leads[0] || '');
      console.log(`   · [${name}] intentos a trackers (todos abortados): ${net.trackers.length}; otros externos abortados: ${net.external.length}`);
      await context.close();
    }
  } catch (err) {
    record(`[${name}] flujo completo sin errores`, false, String(err?.message || err).split('\n')[0]);
  } finally {
    await browser.close();
  }
}

console.log(`\n🔍 QA consentimiento (red) — ${BASE} servido como ${ALLOWED} · ${wanted.join(', ')}\n`);
for (const name of wanted) {
  if (!ENGINES[name]) {
    record(`navegador conocido: ${name}`, false);
    continue;
  }
  await run(name);
}
const { failed } = summary();
writeResult('consent-network', { ok: failed === 0, browsers: wanted, results });
process.exit(failed ? 1 : 0);
