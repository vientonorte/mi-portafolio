#!/usr/bin/env node
/* global process, console, document, window, localStorage, fetch, Buffer, URL */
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
    return chromium.launch({ channel: 'chrome' });
  }
}

async function ensureAxe() {
  const dest = join(process.cwd(), 'scripts/vendor/axe.min.js');
  if (existsSync(dest)) return dest;
  mkdirSync(join(process.cwd(), 'scripts/vendor'), { recursive: true });
  const url = 'https://cdn.jsdelivr.net/npm/axe-core@4.10.3/axe.min.js';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No pude bajar axe-core: ${res.status}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  return dest;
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
  return { context, page, gtmRequests };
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
  const axePath = await ensureAxe();
  const browser = await launch();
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

    // Accept: update + GTM load
    {
      const { context, page, gtmRequests } = await openPage(browser, { width: 1280, height: 800 });
      await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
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
      record('aceptar carga GTM (petición o script)', gtmJs.length > 0 || state.gtmStub, `gtmReqs=${gtmJs.length} stubOrScript=${state.gtmStub}`);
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
      const gaCookies = cookies.filter((c) => c.name === '_ga' || c.name.startsWith('_ga_') || c.name.startsWith('_gcl'));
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
        gaCookies.length === 0 && !/(^|;\s*)_ga/.test(docCookie),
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
        const h = document.querySelector('header');
        const b = document.querySelector('[data-consent-banner]');
        return h && b && Math.abs(h.getBoundingClientRect().top - b.getBoundingClientRect().bottom) < 2;
      }, { timeout: 5000 });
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
