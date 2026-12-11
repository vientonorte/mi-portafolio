#!/usr/bin/env node
/* global process, console, document, window, localStorage, fetch, URL, PerformanceObserver */
/**
 * E2E Consent Mode v2 + banner (TL 4-dic). Sobre el build local. Nunca contra producción.
 *   node scripts/e2e-consent-banner.mjs [baseUrl]
 *   E2E_SHOTS_DIR=/ruta node scripts/e2e-consent-banner.mjs
 * Intercepta GTM/GA: no sale tráfico real a Google.
 */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:4173').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const results = [];
/** Errores de consola de todas las páginas abiertas (se revisan al final). */
const allConsoleErrors = [];
function record(label, ok, detail = '') {
  results.push({ label, ok, detail });
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` — ${detail}` : ''}`);
}

async function launch(extraArgs = []) {
  const channel = process.env.PW_CHANNEL;
  const args = extraArgs;
  if (channel) return chromium.launch({ channel, args });
  try {
    return await chromium.launch({ args });
  } catch {
    return chromium.launch({ channel: 'chrome', args });
  }
}

// A7 · axe-core 4.10.3 (MPL-2.0) versionado en scripts/vendor/: no se baja de jsdelivr en cada corrida.
async function ensureAxe() {
  const vendored = join(process.cwd(), 'scripts/vendor/axe.min.js');
  if (existsSync(vendored)) return vendored;
  throw new Error('Falta scripts/vendor/axe.min.js (axe-core 4.10.3 versionado).');
}

async function openPage(browser, { width, height, extra = {} }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: width < 800 ? 2 : 1,
    isMobile: width < 800,
    hasTouch: width < 800,
    serviceWorkers: 'block',
    ...extra,
  });
  const gtmRequests = [];
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|umami\.is|umami\.dev)\//, (route) => {
    gtmRequests.push(route.request().url());
    const url = route.request().url();
    if (url.includes('gtm.js') || url.includes('gtag/js')) {
      route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.__gtmStub=1;' });
      return;
    }
    route.fulfill({ status: 204, body: '' });
  });
  const page = await context.newPage();
  page._gtmRequests = gtmRequests;
  // TL B5: cualquier error de consola (p. ej. React #418 de hidratación) hace fallar el e2e.
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // Peticiones a hosts externos (p. ej. el worker en contact.vientonorte.io: CORS desde 127.0.0.1)
    // no son errores de hidratación ni del aviso; en CI hay red real y fallan, en local no.
    const externalFetch = /^Access to fetch at 'https?:\/\/(?!127\.0\.0\.1|localhost)/.test(text);
    const externalLoad = /^Failed to load resource/.test(text) && !String(msg.location()?.url || '').startsWith(BASE);
    if (externalFetch || externalLoad) return;
    consoleErrors.push(text.slice(0, 200));
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${String(err?.message || err).slice(0, 200)}`));
  allConsoleErrors.push({ consoleErrors, page });
  return { context, page, gtmRequests, consoleErrors };
}

function overlap(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function main() {
  if (/vientonorte\.io/.test(BASE)) {
    console.error('Este e2e es solo local (build). No se ejecuta contra producción.');
    process.exit(2);
  }
  console.log(`\n🔍 E2E Consent Mode + banner — ${BASE}\n`);
  // N6 · el check «aceptar carga GTM» necesita un build con VITE_GTM_ID. Se busca la variable real del
  // build (`VITE_GTM_ID:\`GTM-…\``), no cualquier texto «GTM-» (el copy de /privacidad/ nombra el contenedor).
  // Un servidor que no responde tiene su propio error.
  let homeHtml;
  try {
    const res = await fetch(`${BASE}/`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    homeHtml = await res.text();
  } catch (err) {
    console.error(`❌ No pude conectar con ${BASE} (${err?.cause?.code || err?.message || err}). ¿Está levantado el preview?`);
    process.exit(2);
  }
  const GTM_ENV_RE = /VITE_GTM_ID:\s*[`'"]GTM-[A-Z0-9]+[`'"]/;
  const assetHasGtmEnv = async (url, seen) => {
    if (seen.has(url) || seen.size > 120) return false;
    seen.add(url);
    const text = await fetch(url).then((r) => (r.ok ? r.text() : '')).catch(() => '');
    if (GTM_ENV_RE.test(text)) return true;
    const deps = [...text.matchAll(/["'`](?:\.\/|\/assets\/)([A-Za-z0-9_.-]+\.js)["'`]/g)].map((m) => `${BASE}/assets/${m[1]}`);
    for (const d of deps) if (await assetHasGtmEnv(d, seen)) return true;
    return false;
  };
  const seen = new Set();
  let hasGtmId = GTM_ENV_RE.test(homeHtml);
  const entryAssets = [...homeHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => `${BASE}${m[1]}`);
  for (const u of entryAssets) if (!hasGtmId && (await assetHasGtmEnv(u, seen))) hasGtmId = true;
  if (!hasGtmId) {
    console.error(
      `❌ El build servido en ${BASE} no tiene VITE_GTM_ID: el check «aceptar carga GTM» fallaría. ` +
        'Reconstruye con VITE_GTM_ID=GTM-PM5LBQRP npm run build (o un id de prueba GTM-TESTTEST).'
    );
    process.exit(2);
  }
  const browser = await launch();
  const axePath = await ensureAxe();
  const base = new URL(BASE);
  const isLocal = ['127.0.0.1', 'localhost'].includes(base.hostname);
  const ALLOWED_BASE = isLocal ? 'http://vientonorte.io' : BASE;
  /** En local, http://vientonorte.io/* se sirve desde el build (route.fetch a BASE): nunca sale a internet. */
  const serveAllowedHostFromBuild = async (context) => {
    if (!isLocal) return;
    await context.route(/^http:\/\/vientonorte\.io\//, async (route) => {
      const url = route.request().url().replace(ALLOWED_BASE, BASE);
      const response = await route.fetch({ url });
      await route.fulfill({ response });
    });
  };
  try {
    // HTML: default before any gtm.js in the document
    {
      const { context, page } = await openPage(browser, { width: 1280, height: 800 });
      const html = await (await page.request.get(`${BASE}/servicios/`)).text();
      const defAt = html.indexOf("gtag('consent','default'");
      const gtmAt = html.search(/googletagmanager\.com\/gtm\.js/);
      record('default denied está en /servicios/ y precede a gtm.js (si aparece en el HTML)', defAt >= 0 && (gtmAt < 0 || defAt < gtmAt), `defaultAt=${defAt} gtmAt=${gtmAt}`);
      record('el HTML declara wait_for_update 500 y los 4 storage denied', /wait_for_update:500/.test(html) && /ad_storage:'denied'/.test(html) && /analytics_storage:'denied'/.test(html) && /ad_user_data:'denied'/.test(html) && /ad_personalization:'denied'/.test(html));
      await context.close();
    }

    // Without choice: GTM does not load; banner visible
    {
      const { context, page, gtmRequests } = await openPage(browser, { width: 1280, height: 800 });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
      await page.waitForTimeout(800);
      const gtmJs = gtmRequests.filter((u) => /gtm\.js|gtag\/js/.test(u));
      record('sin aceptar, GTM no carga (0 peticiones gtm.js/gtag.js)', gtmJs.length === 0, `n=${gtmJs.length} ${gtmJs[0] || ''}`);
      record('el banner está visible sin elección previa', await page.locator('[data-consent-banner]').isVisible());
      await context.close();
    }

    // Accept: update + GTM load. Host-aware (#432): GTM solo carga en hosts permitidos, así que en
    // un build local la página se abre como http://vientonorte.io/ y Playwright la sirve desde el
    // build local (route). Nada sale a internet: Google también está interceptado.
    {
      const { context, page, gtmRequests } = await openPage(browser, { width: 1280, height: 800 });
      await serveAllowedHostFromBuild(context);
      await page.goto(`${ALLOWED_BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]');
      await page.getByRole('button', { name: 'Aceptar' }).click();
      await page.waitForTimeout(1000);
      const state = await page.evaluate(() => {
        const dl = window.dataLayer || [];
        const asArgs = (e) => {
          if (!e) return null;
          if (Array.isArray(e)) return e;
          if (typeof e === 'object' && '0' in e) return [e[0], e[1], e[2]];
          return null;
        };
        const updates = dl.map(asArgs).filter((e) => e && e[0] === 'consent' && e[1] === 'update');
        let stored = null;
        try { stored = JSON.parse(localStorage.getItem('vn-consent-v1') || 'null'); } catch { /* JSON inválido: se trata como sin elección */ }
        return { updates, stored, gtmStub: Boolean(window.__gtmStub) || Boolean(document.querySelector('script[data-gtm-id], script[src*="gtm.js"]')) };
      });
      const gtmJs = gtmRequests.filter((u) => /gtm\.js|gtag\/js/.test(u));
      const lastUpdate = [...state.updates].reverse()[0];
      const granted = Boolean(lastUpdate && lastUpdate[2] && lastUpdate[2].analytics_storage === 'granted');
      record('aceptar guarda vn-consent-v1 {analytics,ads,true}', Boolean(state.stored && state.stored.analytics === true && state.stored.ads === true && state.stored.version === 1 && !/@/.test(JSON.stringify(state.stored))));
      record('aceptar hace gtag consent update granted', granted, JSON.stringify(lastUpdate));
      record(`aceptar carga GTM en un host permitido (${new URL(ALLOWED_BASE).host})`, gtmJs.length > 0 || state.gtmStub, `gtmReqs=${gtmJs.length} stubOrScript=${state.gtmStub}`);
      await context.close();
    }

    // Reject: no GTM
    {
      const { context, page, gtmRequests } = await openPage(browser, { width: 1280, height: 800 });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]');
      await page.getByRole('button', { name: 'Rechazar' }).click();
      await page.waitForTimeout(800);
      const gtmJs = gtmRequests.filter((u) => /gtm\.js|gtag\/js/.test(u));
      record('rechazar no carga GTM', gtmJs.length === 0, `n=${gtmJs.length}`);
      record('rechazar oculta el banner y deja analytics/ads en false', await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('vn-consent-v1') || 'null');
        return !document.querySelector('[data-consent-banner]') && c && c.analytics === false && c.ads === false;
      }));
      await context.close();
    }

    // Perfil nuevo: rechazar y recorrer 3 páginas distintas y volver → 0 requests a Google, sin cookie _ga
    {
      const { context, page, gtmRequests } = await openPage(browser, { width: 1280, height: 800 });
      const allGoogle = [];
      context.on('request', (req) => {
        const u = req.url();
        if (/googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|\/collect(\?|$)/.test(u) && !u.startsWith(BASE)) {
          allGoogle.push(u);
        }
      });
      // dist/casos/index.html no existe (el build lo borra): /casos/ cae en la shell SPA sin footer.
      // Se usa una ficha de caso real, que sí monta el footer y el aviso.
      const route = ['/casos/mobiliario-edu/', '/servicios/', '/privacidad/', '/casos/mobiliario-edu/'];
      await page.goto(`${BASE}${route[0]}`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
      await page.getByRole('button', { name: 'Rechazar' }).click();
      await page.waitForTimeout(500);
      for (const path of route.slice(1)) {
        await page.goto(`${BASE}${path}`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(1200);
      }
      // Volver atrás con el historial: /privacidad/ → /servicios/ → /casos/ (la página del rechazo)
      for (let i = 0; i < 3; i++) {
        await page.goBack({ waitUntil: 'load' });
        await page.waitForTimeout(1000);
      }
      const cookies = await context.cookies();
      const gaCookies = cookies.filter((c) => /^(_ga|_gid|_gat|_gcl|_gac)/.test(c.name));
      const docCookie = await page.evaluate(() => document.cookie);
      const stored = await page.evaluate(() => localStorage.getItem('vn-consent-v1'));
      const google = [...new Set([...gtmRequests, ...allGoogle])];
      const backPath = new URL(page.url()).pathname;
      let choice = null;
      try { choice = JSON.parse(stored || 'null'); } catch { /* JSON inválido: se trata como sin elección */ }
      record(
        'perfil nuevo: rechazar en /casos/mobiliario-edu/ → /servicios/ → /privacidad/ → /casos/ → volver atrás: 0 requests a googletagmanager/google-analytics/collect',
        google.length === 0,
        `n=${google.length} ${google.slice(0, 3).join(' ')} vueltaEn=${backPath}`,
      );
      record(
        'perfil nuevo: tras rechazar y recorrer 3 páginas, no hay cookie _ga/_gcl',
        gaCookies.length === 0 && !/(^|;\s*)(_ga|_gid)/.test(docCookie),
        `cookies=${gaCookies.map((c) => `${c.name}@${c.domain}`).join(',') || 'ninguna'}`,
      );
      record(
        'la elección «rechazado» se mantiene al navegar y el aviso no reaparece',
        Boolean(choice && choice.analytics === false && choice.ads === false) && (await page.locator('[data-consent-banner]').count()) === 0,
        stored || 'null',
      );
      await context.close();
    }

    // Perfil nuevo sin elección: /campo/ (vino de main) tampoco carga GTM
    {
      const { context, page, gtmRequests } = await openPage(browser, { width: 1280, height: 800 });
      const res = await page.goto(`${BASE}/campo/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(1200);
      const banner = await page.locator('[data-consent-banner]').count();
      const defAt = (await res.text()).indexOf("gtag('consent','default'");
      record(
        'perfil nuevo en /campo/: default denied en el HTML, aviso visible y 0 requests a Google',
        res.status() === 200 && defAt >= 0 && banner === 1 && gtmRequests.length === 0,
        `status=${res.status()} defaultAt=${defAt} banner=${banner} google=${gtmRequests.length}`,
      );
      await context.close();
    }

    // Reopen from footer
    {
      const { context, page } = await openPage(browser, { width: 1280, height: 800 });
      await page.addInitScript(() => {
        localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: true, ads: true, ts: 1, version: 1 }));
      });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(400);
      record('con elección previa el banner no está al cargar', await page.locator('[data-consent-banner]').count() === 0);
      await page.getByRole('button', { name: 'Preferencias de cookies' }).click();
      record('Preferencias de cookies en el footer reabre el banner', await page.locator('[data-consent-banner]').isVisible());
      await context.close();
    }

    // 375 px: banner does not cover form CTA + screenshot
    {
      const { context, page } = await openPage(browser, { width: 375, height: 812 });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]');
      await page.evaluate(() => document.fonts.ready);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'consent-mobile-375.png'), fullPage: false });
      await page.evaluate(() => document.getElementById('contacto')?.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(300);
      const boxes = await page.evaluate(() => {
        const box = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        return {
          banner: box(document.querySelector('[data-consent-banner]')),
          cta: box(document.querySelector('form button[type="submit"], form button')),
        };
      });
      const covers = boxes.banner && boxes.cta && overlap(boxes.banner, boxes.cta);
      record('a 375 px el banner no tapa el CTA del formulario', !covers, JSON.stringify(boxes));
      await context.close();
    }

    // Desktop screenshot
    {
      const { context, page } = await openPage(browser, { width: 1440, height: 900 });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => {
        const b = document.querySelector('[data-consent-banner]');
        return b && Math.abs(b.getBoundingClientRect().bottom - window.innerHeight) < 2;
      }, { timeout: 5000 });
      const headerTop = await page.evaluate(() => document.querySelector('header')?.getBoundingClientRect().top ?? -1);
      record('desktop: el aviso es un overlay abajo y el header no se desplaza (top = 0)', Math.abs(headerTop) < 1, `headerTop=${headerTop}`);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'consent-desktop.png'), fullPage: false });
      record('captura desktop del banner', true, SHOTS || 'sin E2E_SHOTS_DIR');
      await context.close();
    }

    // axe of the banner
    {
      const { context, page } = await openPage(browser, { width: 1280, height: 800 });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]');
      await page.addScriptTag({ path: axePath });
      const report = await page.evaluate(async () => {
        const el = document.querySelector('[data-consent-banner]');
        const r = await window.axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }));
      });
      record('axe del banner: 0 violaciones WCAG 2.2 AA (y 2.0/2.1 AA)', report.length === 0, report.length ? JSON.stringify(report) : '');
      await context.close();
    }

    // «Preferencias de cookies»: visible y alcanzable con Tab en desktop (1440 y 1024 px),
    // en cada superficie (SPA sin footer y páginas estáticas con footer). Reabre el aviso con
    // el foco en él y, al elegir, el foco vuelve al control (no se pierde al tope).
    const SURFACES = ['/', '/sobre-mi/', '/contacto/', '/servicios/', '/privacidad/'];
    for (const width of [1440, 1024]) {
      for (const path of SURFACES) {
        const { context, page } = await openPage(browser, { width, height: 900 });
        await context.addInitScript(() => {
          try {
            if (!localStorage.getItem('vn-consent-v1')) {
              localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: false, ads: false, ts: 1, version: 1 }));
            }
          } catch { /* sin storage */ }
        });
        await page.goto(`${BASE}${path}`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(600);
        const tag = `${width}px ${path}`;
        const visible = await page.locator('[data-consent-preferences]:visible').count();
        record(`${tag}: hay al menos 1 control «Preferencias de cookies» visible (privacidad tiene 2: texto + footer)`, visible >= 1, `visibles=${visible}`);
        // Tab llega a él
        let reached = false;
        for (let i = 0; i < 200 && !reached; i++) {
          await page.keyboard.press('Tab');
          reached = await page.evaluate(() => document.activeElement?.matches?.('[data-consent-preferences]') ?? false);
        }
        record(`${tag}: Tab llega al control`, reached);
        if (reached) {
          await page.keyboard.press('Enter');
          await page.waitForSelector('[data-consent-banner]', { timeout: 3000 });
          const focusOnBanner = await page.evaluate(() => document.activeElement?.id === 'vn-consent-banner');
          record(`${tag}: Enter reabre el aviso y el foco queda en él`, focusOnBanner);
          await page.getByRole('button', { name: 'Rechazar' }).click();
          await page.waitForTimeout(200);
          const back = await page.evaluate(() => document.activeElement?.matches?.('[data-consent-preferences]') ?? false);
          record(`${tag}: al elegir, el foco vuelve al control`, back);
        }
        await context.close();
      }
    }

    // Menú móvil (375 px): el ítem «Preferencias de cookies» funciona en cada superficie donde aparece.
    for (const path of SURFACES) {
      const { context, page } = await openPage(browser, { width: 375, height: 812 });
      await context.addInitScript(() => {
        try {
          if (!localStorage.getItem('vn-consent-v1')) {
            localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: false, ads: false, ts: 1, version: 1 }));
          }
        } catch { /* sin storage */ }
      });
      await page.goto(`${BASE}${path}`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(600);
      const tag = `375px ${path}`;
      await page.locator('button[aria-controls="mobile-menu"]').click();
      const item = page.locator('#mobile-menu [data-consent-preferences], [role="dialog"] [data-consent-preferences]').first();
      const shown = await item.isVisible().catch(() => false);
      record(`${tag}: el menú muestra «Preferencias de cookies»`, shown);
      if (shown) {
        await item.click();
        await page.waitForSelector('[data-consent-banner]', { timeout: 3000 }).catch(() => {});
        const open = await page.locator('[data-consent-banner]').isVisible().catch(() => false);
        record(`${tag}: el ítem del menú reabre el aviso`, open);
        if (open) {
          await page.getByRole('button', { name: 'Aceptar' }).click();
          await page.waitForTimeout(200);
          const back = await page.evaluate(() => document.activeElement?.matches?.('button[aria-controls="mobile-menu"]') ?? false);
          record(`${tag}: al elegir, el foco vuelve al botón del menú`, back);
        }
      }
      await context.close();
    }

    // TL B5: sin errores de consola (React #418) en las páginas hidratadas, con y sin elección.
    for (const path of ['/', '/sobre-mi/', '/contacto/', '/servicios/', '/privacidad/']) {
      for (const prior of [false, true]) {
        const { context, page, consoleErrors } = await openPage(browser, { width: 1280, height: 800 });
        if (prior) {
          await context.addInitScript(() => {
            try { localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: false, ads: false, ts: 1, version: 1 })); } catch { /* sin storage */ }
          });
        }
        await page.goto(`${BASE}${path}`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(1200);
        record(`${path} ${prior ? 'con elección' : 'sin elección'}: 0 errores de consola (hidratación)`, consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '));
        await context.close();
      }
    }

    // TL B4: CLS con throttling (CPU 4× + slow 4G), presupuesto < 0.05 en la home desktop y mobile,
    // con el aviso abierto (perfil nuevo). También /servicios/ y /sobre-mi/ como referencia.
    const CLS_CASES = [
      { path: '/', width: 1440, height: 900, budget: true },
      { path: '/', width: 390, height: 844, budget: true },
      { path: '/', width: 360, height: 640, budget: true },
      { path: '/', width: 360, height: 740, budget: true },
      { path: '/', width: 360, height: 800, budget: true },
      { path: '/servicios/', width: 1440, height: 900, budget: true },
      { path: '/servicios/', width: 390, height: 844, budget: true },
      { path: '/sobre-mi/', width: 390, height: 844, budget: true },
    ];
    const clsRows = [];
    for (const c of CLS_CASES) {
      const { context, page } = await openPage(browser, { width: c.width, height: c.height });
      await context.addInitScript(() => {
        window.__cls = 0;
        try {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
        } catch { /* sin API */ }
      });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 150,
        downloadThroughput: (1.6 * 1024 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      });
      await page.goto(`${BASE}${c.path}`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForSelector('[data-consent-banner]', { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(3000);
      const cls = await page.evaluate(() => window.__cls);
      const bannerH = await page.evaluate(() => document.querySelector('[data-consent-banner]')?.getBoundingClientRect().height ?? 0);
      clsRows.push({ ...c, cls: Number(cls.toFixed(4)), bannerH });
      if (c.budget) record(`CLS ${c.path} ${c.width}×${c.height} (CPU 4× + slow 4G, aviso abierto) < 0.05`, cls < 0.05, `CLS=${cls.toFixed(4)} banner=${bannerH}px`);
      else console.log(`   CLS ${c.path} ${c.width}×${c.height}: ${cls.toFixed(4)} (referencia)`);
      await context.close();
    }
    if (process.env.E2E_CLS_JSON) writeFileSync(process.env.E2E_CLS_JSON, JSON.stringify(clsRows, null, 2));

    // TL B4 / v2 · alto del aviso ≤ 140 px y CTA «Pide tu diagnóstico» de la home sin tapar (ni por el
    // dock ni por el aviso) con el aviso abierto. Bloqueante en 360×640, 360×740, 360×800, 390×844 y 412×915.
    // Con el aviso pendiente el hero reordena (html[data-consent-pending]): CTA sobre el mockup.
    // Tras elegir se compara la geometría del hero (y, si hay E2E_MAIN_BASE, contra el build de main).
    const MAIN_BASE = (process.env.E2E_MAIN_BASE || '').replace(/\/$/, '');
    const heroGeometry = (page) =>
      page.evaluate(() => {
        const box = (el) => {
          if (!el) return null;
          const b = el.getBoundingClientRect();
          const f = (v) => Math.round(v * 10) / 10;
          return [f(b.left), f(b.top + window.scrollY), f(b.width), f(b.height)];
        };
        const hero = document.querySelector('#inicio');
        const cta = [...document.querySelectorAll('main a, main button')].find(
          (el) => el.textContent.trim() === 'Pide tu diagnóstico' && el.getBoundingClientRect().height > 0
        );
        return { hero: box(hero), kids: hero ? [...hero.querySelectorAll('.container > *')].map(box) : [], cta: box(cta) };
      });
    const CTA_VPS = [
      { width: 360, height: 640 },
      { width: 360, height: 740 },
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
    ];
    for (const vp of CTA_VPS) {
      const tag = `${vp.width}×${vp.height}`;
      const { context, page } = await openPage(browser, vp);
      await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const box = (el) => {
          if (!el) return null;
          const b = el.getBoundingClientRect();
          const f = (v) => Math.round(v * 10) / 10;
          return { top: f(b.top), bottom: f(b.bottom), height: f(b.height) };
        };
        const cta = [...document.querySelectorAll('main a, main button')].find(
          (el) => el.textContent.trim() === 'Pide tu diagnóstico' && el.getBoundingClientRect().height > 0
        );
        return {
          pending: document.documentElement.hasAttribute('data-consent-pending'),
          cta: box(cta),
          banner: box(document.querySelector('[data-consent-banner]')),
          dock: box(document.querySelector('.bottom-nav-mobile')),
          vh: window.innerHeight,
        };
      });
      record(`${tag}: el aviso mide ≤ 140 px`, r.banner && r.banner.height <= 140, `alto=${r.banner?.height}`);
      const limit = Math.min(r.banner?.top ?? r.vh, r.dock && r.dock.height > 0 ? r.dock.top : r.vh);
      const clear = Boolean(r.cta) && r.cta.bottom <= limit;
      record(`${tag} aviso abierto: CTA «Pide tu diagnóstico» no queda bajo el dock ni bajo el aviso`, clear && r.pending, JSON.stringify(r));
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `consent-home-${vp.width}x${vp.height}.png`) });

      // Elegir (rechazar) desde el aviso: el atributo se quita y el hero vuelve al orden de main.
      await page.locator('[data-consent-banner]').getByRole('button', { name: 'Rechazar' }).click();
      await page.waitForTimeout(500);
      const after = await heroGeometry(page);
      const pendingAfter = await page.evaluate(() => document.documentElement.hasAttribute('data-consent-pending'));
      record(`${tag} tras elegir: se quita data-consent-pending y el aviso se oculta`, !pendingAfter && !(await page.locator('[data-consent-banner]').isVisible().catch(() => false)));
      if (MAIN_BASE) {
        const mctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
        const mp = await mctx.newPage();
        await mp.goto(`${MAIN_BASE}/`, { waitUntil: 'load', timeout: 45000 });
        await mp.waitForTimeout(800);
        // Desde #421 main ya trae el aviso: si la base lo muestra (pendiente), elegir «Rechazar» igual que en
        // la página bajo prueba y esperar a que desaparezca, para comparar ambos lados tras elegir.
        // Si la base no tiene aviso (main anterior a #421), se mide tal cual.
        const mainBanner = mp.locator('[data-consent-banner]');
        const mainReject = mainBanner.getByRole('button', { name: 'Rechazar' });
        const mainShowsBanner =
          (await mp.evaluate(() => document.documentElement.hasAttribute('data-consent-pending'))) ||
          (await mainReject.isVisible().catch(() => false));
        if (mainShowsBanner && (await mainReject.isVisible().catch(() => false))) {
          await mainReject.click();
          await mainBanner.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
          await mp.waitForTimeout(500);
        }
        const mainGeo = await heroGeometry(mp);
        record(`${tag} tras elegir: la home tiene la misma geometría del hero que main`, JSON.stringify(after) === JSON.stringify(mainGeo), `pr=${JSON.stringify(after)} main=${JSON.stringify(mainGeo)}`);
        await mctx.close();
      } else {
        console.log(`   ℹ️  ${tag}: sin E2E_MAIN_BASE; geometría tras elegir = ${JSON.stringify(after)}`);
      }
      await context.close();
    }
    // #421 D2 / D3 · casos borde a 360×740: vn-consent-v1 corrupto y aviso reabierto desde «Preferencias».
    {
      const vp = { width: 360, height: 740 };
      const measureCta = (page) =>
        page.evaluate(() => {
          const box = (el) => {
            if (!el) return null;
            const b = el.getBoundingClientRect();
            const f = (v) => Math.round(v * 10) / 10;
            return { top: f(b.top), bottom: f(b.bottom) };
          };
          const cta = [...document.querySelectorAll('main a, main button')].find(
            (el) => el.textContent.trim() === 'Pide tu diagnóstico' && el.getBoundingClientRect().height > 0
          );
          return {
            pending: document.documentElement.hasAttribute('data-consent-pending'),
            cta: box(cta),
            banner: box(document.querySelector('[data-consent-banner]')),
            dock: box(document.querySelector('.bottom-nav-mobile')),
            vh: window.innerHeight,
          };
        });
      const isClear = (r) => {
        const limit = Math.min(r.banner?.top ?? r.vh, r.dock && r.dock.bottom > r.dock.top ? r.dock.top : r.vh);
        return Boolean(r.cta) && r.cta.bottom <= limit;
      };

      // D2 · valor corrupto: la app lo trata como «sin elección» (aviso visible) y el script inline marca pendiente.
      {
        const { context, page } = await openPage(browser, vp);
        await context.addInitScript(() => localStorage.setItem('vn-consent-v1', '{not json'));
        await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForSelector('[data-consent-banner]', { timeout: 15000 });
        await page.waitForTimeout(800);
        const r = await measureCta(page);
        record('360×740 vn-consent-v1 corrupto: data-consent-pending puesto y CTA «Pide tu diagnóstico» sin tapar', r.pending && isClear(r), JSON.stringify(r));
        await context.close();
      }

      // D3 · elección previa (rechazado) → reabrir desde el menú «Preferencias de cookies» → pendiente otra vez;
      // al elegir de nuevo se quita.
      {
        const { context, page } = await openPage(browser, vp);
        await context.addInitScript(() =>
          localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: false, ads: false, ts: 1, version: 1 }))
        );
        await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(1200);
        const before = await page.evaluate(() => document.documentElement.hasAttribute('data-consent-pending'));
        record('360×740 con elección previa: sin data-consent-pending y sin aviso', !before && !(await page.locator('[data-consent-banner]').isVisible().catch(() => false)));
        const menuButton = page.locator('button[aria-label*="menú" i], button[aria-label*="menu" i]').first();
        await menuButton.click();
        await page.waitForTimeout(400);
        const pref = page.getByRole('button', { name: 'Preferencias de cookies' }).filter({ visible: true }).first();
        await pref.click();
        await page.waitForSelector('[data-consent-banner]', { timeout: 10000 });
        await page.waitForTimeout(600);
        const r = await measureCta(page);
        record('360×740 aviso reabierto desde «Preferencias»: data-consent-pending vuelve y CTA sin tapar', r.pending && isClear(r), JSON.stringify(r));
        await page.locator('[data-consent-banner]').getByRole('button', { name: 'Rechazar' }).click();
        await page.waitForTimeout(500);
        const afterPending = await page.evaluate(() => document.documentElement.hasAttribute('data-consent-pending'));
        record('360×740 tras elegir de nuevo: se quita data-consent-pending', !afterPending);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  const pagesWithErrors = allConsoleErrors.filter((e) => e.consoleErrors.length > 0);
  record(
    'ninguna página del e2e tuvo errores de consola',
    pagesWithErrors.length === 0,
    pagesWithErrors.slice(0, 3).map((e) => e.consoleErrors[0]).join(' | ')
  );
  const failed = results.filter((r) => !r.ok);
  console.log(`\n---\nTotal: ${results.length} | OK: ${results.length - failed.length} | FAIL: ${failed.length}\n`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
