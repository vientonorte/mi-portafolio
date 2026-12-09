#!/usr/bin/env node
/* global process, console, window, URL, localStorage */
/**
 * E2E medición de clics de la ficha (ro): GTM-PM5LBQRP → GA4 G-G7JXJKGCDV.
 * Sobre el build local `npm run build:ro` (dist-ro). Nunca contra producción: GTM/GA van interceptados.
 *   node scripts/e2e-ro-tracking.mjs [dist-dir=dist-ro]
 *   PW_CHROMIUM_PATH=/ruta/chrome  E2E_SHOTS_DIR=/ruta  (opcionales)
 *
 * A. local (127.0.0.1): 0 requests a googletagmanager.com / google-analytics.
 * B. ro.vientonorte.io (mapeado al dist local) con consentimiento: cada clic empuja exactamente 1
 *    evento gtag('event') con los parámetros exactos, sin {event} en el dataLayer y sin PII.
 * C. ro.vientonorte.io sin consentimiento (y tras Rechazar): 0 eventos, 0 requests a GTM/GA.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const DIST = resolve(process.argv.find((a, i) => i >= 2 && !a.startsWith('--')) || 'dist-ro');
const SHOTS = process.env.E2E_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const RO = 'https://ro.vientonorte.io';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.txt': 'text/plain' };
const GOOGLE = /^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net)\//;

const results = [];
function check(label, ok, detail = '') {
  results.push({ label, ok, detail });
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` — ${detail}` : ''}`);
}
const SEND_TO = 'G-G7JXJKGCDV';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function fileFor(pathname) {
  let p = decodeURIComponent(pathname.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = join(DIST, p);
  if (!f.startsWith(DIST)) return null;
  if (existsSync(f) && statSync(f).isFile()) return f;
  return join(DIST, 'index.html'); // SPA fallback
}
function serve() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const f = fileFor(new URL(req.url, 'http://x').pathname);
      res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      res.end(readFileSync(f));
    });
    s.listen(0, '127.0.0.1', () => ok(s));
  });
}

async function launch() {
  const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
  return chromium.launch(executablePath ? { executablePath } : {});
}

/** Contexto: GTM/GA interceptados (se cuentan, no salen), popups externos abortados, worker bloqueado. */
async function newCtx(browser, { mapRo, consent }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const google = [];
  await ctx.route(GOOGLE, (route) => {
    const url = route.request().url();
    google.push(url);
    if (/gtm\.js|gtag\/js/.test(url)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.__gtmStub=1;' });
    return route.fulfill({ status: 204, body: '' });
  });
  await ctx.route(/^https:\/\/(contact\.vientonorte\.io|calendar\.app\.google|www\.linkedin\.com|www\.figma\.com|cloud\.umami\.is|api-gateway\.umami\.dev)\//, (r) => r.abort());
  if (mapRo) {
    await ctx.route(`${RO}/**`, (route) => {
      const f = fileFor(new URL(route.request().url()).pathname);
      return route.fulfill({ status: 200, contentType: MIME[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
    });
  }
  if (consent !== undefined) {
    await ctx.addInitScript((c) => {
      try {
        if (c) localStorage.setItem('vn-consent-v1', JSON.stringify({ analytics: true, ads: true, ts: Date.now(), version: 1 }));
      } catch { /* sin storage */ }
    }, consent);
  }
  return { ctx, google };
}

/** Comandos gtag('event') (objetos arguments) y pushes {event} del dataLayer, en orden. */
const readLayer = (page) =>
  page.evaluate(() => {
    const layer = window.dataLayer || [];
    return layer.map((e) => {
      const tag = Object.prototype.toString.call(e);
      if (tag === '[object Arguments]') return { kind: 'gtag', args: Array.from(e) };
      if (tag === '[object Array]') return { kind: 'array', args: e };
      return { kind: 'object', obj: e };
    });
  });
const eventsOf = (layer) => layer.filter((e) => e.kind === 'gtag' && e.args[0] === 'event').map((e) => [e.args[1], e.args[2] || {}]);
const objEvents = (layer) => layer.filter((e) => e.kind === 'object' && 'event' in e.obj && !String(e.obj.event).startsWith('gtm.')).map((e) => e.obj.event);

async function openRo(page, url = `${RO}/`) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#sobre-mi-root', { state: 'attached' });
  await page.waitForTimeout(800);
}

/** Hace el clic y devuelve los eventos gtag nuevos + pushes {event} nuevos. */
async function clickAndDiff(page, action) {
  const before = (await readLayer(page)).length;
  await action();
  await page.waitForTimeout(250);
  const after = await readLayer(page);
  const added = after.slice(before);
  return { events: eventsOf(added), objs: objEvents(added), all: added };
}

async function main() {
  const server = await serve();
  const port = server.address().port;
  const browser = await launch();
  try {
    // ── A. Local: 0 requests a GTM/GA aunque haya consentimiento ───────────────
    {
      const { ctx, google } = await newCtx(browser, { mapRo: false, consent: true });
      const page = await ctx.newPage();
      const seen = [];
      page.on('request', (r) => { if (/googletagmanager|google-analytics|analytics\.google|doubleclick/.test(r.url())) seen.push(r.url()); });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
      await page.waitForSelector('#sobre-mi-root', { state: 'attached' });
      await page.waitForTimeout(1500);
      check('A. local 127.0.0.1 (con consentimiento): 0 requests a googletagmanager.com / google-analytics', seen.length === 0 && google.length === 0, `requests=${seen.length}`);
      check('A. local: ningún <script> de GTM/gtag en el DOM', (await page.$$('script[src*="googletagmanager"]')).length === 0);
      await page.getByRole('link', { name: /contacto@vientonorte\.io/i }).first().click();
      const layer = await readLayer(page);
      check('A. local: un clic no empuja eventos al dataLayer', eventsOf(layer).length === 0, `eventos=${eventsOf(layer).length}`);
      await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' });
      await page.waitForTimeout(800);
      check('A. localhost (mismo caso): 0 requests a GTM/GA', google.length === 0, `requests=${google.length}`);
      await ctx.close();
    }

    // ── B. ro con consentimiento: 1 evento exacto por clic ────────────────────
    {
      const { ctx, google } = await newCtx(browser, { mapRo: true, consent: true });
      const page = await ctx.newPage();
      await openRo(page);
      check('B. ro con consentimiento: carga gtm.js del contenedor GTM-PM5LBQRP', google.some((u) => u.includes('gtm.js?id=GTM-PM5LBQRP')), `google=${google.length}`);
      check('B. ro con consentimiento: el aviso de cookies no se muestra (ya eligió)', (await page.$('#vn-consent-banner')) === null);

      const expectOne = (label, d, name, params) => {
        const ok = d.events.length === 1 && d.events[0][0] === name && same(d.events[0][1], params) && d.objs.length === 0;
        check(`B. ${label} → 1 evento ${name} ${JSON.stringify(params)}`, ok, ok ? '' : `eventos=${JSON.stringify(d.events)} objs=${JSON.stringify(d.objs)}`);
        const piiLeak = /@|mailto|link_url/.test(JSON.stringify(d.all));
        check(`B. ${label}: sin PII ni link_url`, !piiLeak);
      };

      // correo (tarjeta Contacto)
      let d = await clickAndDiff(page, () => page.locator('a[href^="mailto:"]').filter({ hasText: /@/ }).first().click());
      expectOne('correo', d, 'click_contact', { method: 'email', send_to: SEND_TO });
      // LinkedIn (tarjeta Contacto: enlace con aria-label)
      d = await clickAndDiff(page, () => page.locator('a[aria-label="LinkedIn"]').first().click({ noWaitAfter: true }));
      expectOne('LinkedIn (Contacto)', d, 'click_contact', { method: 'linkedin', send_to: SEND_TO });
      // LinkedIn (Voces)
      d = await clickAndDiff(page, () => page.locator('#testimonios a[href*="linkedin.com"]').first().click({ noWaitAfter: true }).catch(() => page.locator('a[href*="linkedin.com"]:not([aria-label])').first().click({ noWaitAfter: true })));
      expectOne('LinkedIn (Voces)', d, 'click_contact', { method: 'linkedin', send_to: SEND_TO });
      // CV PDF / Word ATS
      d = await clickAndDiff(page, () => page.getByRole('button', { name: /^PDF$/ }).first().click());
      expectOne('CV PDF', d, 'download_cv', { cv_language: 'es', file_type: 'pdf', label: 'CV Download', send_to: SEND_TO });
      d = await clickAndDiff(page, () => page.getByRole('button', { name: /Word \(ATS\)/ }).first().click());
      expectOne('CV Word (ATS)', d, 'download_cv', { cv_language: 'es', file_type: 'docx_ats', label: 'CV Download', send_to: SEND_TO });
      // Agenda
      const agenda = page.getByRole('button', { name: /abrir agenda online/i }).first();
      if (await agenda.count()) {
        d = await clickAndDiff(page, () => agenda.click());
        const mine = d.events.filter(([n]) => n === 'book_call_click');
        const okAg = mine.length === 1 && same(mine[0][1], { method: 'agenda', send_to: SEND_TO }) && !d.events.some(([n]) => n === 'book_call');
        check('B. «Abrir agenda online» → 1 book_call_click {"method":"agenda"} (y ningún book_call)', okAg, `eventos=${JSON.stringify(d.events.map((e) => e[0]))}`);
        console.log(`ℹ️  eventos previos que ya emite ese mismo clic (otros helpers): ${JSON.stringify(d.events.map((e) => e[0]))} · {event}: ${JSON.stringify(d.objs)}`);
      } else {
        check('B. «Abrir agenda online» visible en la ficha', false, 'no se encontró el botón');
      }
      // Pestañas Figma: la lista está vacía en este build (#402)
      const protos = await page.$$('a[data-prototype-id]');
      console.log(`ℹ️  pestañas Figma en este build: ${protos.length} (NAVIGABLE_PROTOTYPES vacío en main desde #402; cubierto por test unitario con 4 slugs)`);
      for (const p of protos) {
        const slug = await p.getAttribute('data-prototype-id');
        d = await clickAndDiff(page, () => p.click({ noWaitAfter: true }));
        expectOne(`Figma ${slug}`, d, 'select_content', { content_type: 'prototype', item_id: slug, send_to: SEND_TO });
      }
      // Ningún evento lleva page_path ni PII fuera de lo esperado
      const layer = await readLayer(page);
      check('B. dataLayer sin patrón dataLayer.push({event}) para los eventos de clic', objEvents(layer).filter((e) => /^(click_contact|book_call_click|select_content|download_cv)$/.test(e)).length === 0);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'e2e-b-ro-consentido.png') });
      await ctx.close();
    }

    // ── C. ro sin consentimiento / rechazando: 0 eventos, 0 collect ───────────
    {
      const { ctx, google } = await newCtx(browser, { mapRo: true });
      const page = await ctx.newPage();
      await openRo(page);
      check('C. ro sin elección: el aviso de cookies se muestra', (await page.$('#vn-consent-banner')) !== null);
      check('C. ro sin elección: 0 requests a GTM/GA al cargar', google.length === 0, `requests=${google.length}`);
      await page.locator('a[href^="mailto:"]').filter({ hasText: /@/ }).first().click();
      await page.locator('a[aria-label="LinkedIn"]').first().click({ noWaitAfter: true });
      await page.getByRole('button', { name: /^PDF$/ }).first().click();
      const agenda = page.getByRole('button', { name: /abrir agenda online/i }).first();
      if (await agenda.count()) await agenda.click();
      await page.waitForTimeout(400);
      let layer = await readLayer(page);
      check('C. sin consentimiento: 0 eventos gtag(event) tras todos los clics', eventsOf(layer).length === 0, `eventos=${JSON.stringify(eventsOf(layer).map((e) => e[0]))}`);
      check('C. sin consentimiento: 0 pushes {event} (ni nav_click, ni page_view)', objEvents(layer).length === 0, JSON.stringify(objEvents(layer)));
      check('C. sin consentimiento: 0 requests a GTM/GA tras los clics', google.length === 0, `requests=${google.length}`);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'e2e-c-ro-sin-consentimiento.png') });

      // Rechazar: tampoco carga nada ni emite eventos
      await page.getByRole('button', { name: 'Rechazar' }).click();
      await page.locator('a[href^="mailto:"]').filter({ hasText: /@/ }).first().click();
      await page.waitForTimeout(300);
      layer = await readLayer(page);
      check('C. tras Rechazar: 0 eventos y 0 requests a GTM/GA', eventsOf(layer).length === 0 && google.length === 0, `eventos=${eventsOf(layer).length} requests=${google.length}`);
      await ctx.close();

      // Aceptar: ahora sí carga GTM y el siguiente clic empuja exactamente 1 evento
      const second = await newCtx(browser, { mapRo: true });
      const p2 = await second.ctx.newPage();
      await openRo(p2);
      await p2.getByRole('button', { name: 'Aceptar' }).click();
      await p2.waitForTimeout(500);
      check('C. tras Aceptar: carga gtm.js del contenedor', second.google.some((u) => u.includes('gtm.js?id=GTM-PM5LBQRP')), `google=${second.google.length}`);
      const dd = await clickAndDiff(p2, () => p2.locator('a[href^="mailto:"]').filter({ hasText: /@/ }).first().click());
      check('C. tras Aceptar: el clic en el correo empuja 1 click_contact {"method":"email"}', dd.events.length === 1 && same(dd.events[0], ['click_contact', { method: 'email', send_to: SEND_TO }]), JSON.stringify(dd.events));
      await second.ctx.close();
    }

    // ── D. Cambiar o retirar el consentimiento; orden de foco; EN; enlaces del menú ──
    {
      // D1. Skip-link primero en el orden de tabulación, antes del aviso
      const { ctx } = await newCtx(browser, { mapRo: true });
      const page = await ctx.newPage();
      await openRo(page);
      check('D. el aviso de cookies está abierto (sin elección previa)', (await page.$('#vn-consent-banner')) !== null);
      await page.keyboard.press('Tab');
      const first = await page.evaluate(() => ({ cls: document.activeElement.className, text: document.activeElement.textContent.trim() }));
      check('D. Tab 1 → skip-link «Ir al contenido principal» (antes del aviso)', /sobre-mi-skip-link/.test(first.cls) && /Ir al contenido principal/.test(first.text), JSON.stringify(first));
      const visibleSkips = await page.$$eval('.skip-link', (es) => es.filter((e) => getComputedStyle(e).display !== 'none').length);
      check('D. un solo skip-link visible (el del marco React queda oculto en la ficha)', visibleSkips === 1, `visibles=${visibleSkips}`);
      await ctx.close();
    }
    {
      // D2. Retirar el consentimiento desde el menú (móvil 390: ahí vive el menú)
      const { ctx, google } = await newCtx(browser, { mapRo: true });
      const page = await ctx.newPage();
      await page.setViewportSize({ width: 390, height: 850 });
      await openRo(page);
      await page.getByRole('button', { name: 'Aceptar' }).click();
      await page.waitForTimeout(1500);
      check('D. tras Aceptar: GTM cargó', google.some((u) => u.includes('gtm.js?id=GTM-PM5LBQRP')), `google=${google.length}`);
      await page.getByRole('button', { name: 'Abrir menú de navegación' }).click();
      await page.waitForTimeout(600);
      const prefs = page.locator('[data-consent-preferences]').first();
      check('D. el menú ofrece «Preferencias de cookies»', (await prefs.count()) === 1 && /Preferencias de cookies/.test(await prefs.textContent()));
      await prefs.click();
      await page.waitForTimeout(600);
      const banner = page.locator('#vn-consent-banner');
      check('D. «Preferencias de cookies» reabre el aviso', (await banner.count()) === 1);
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.id === 'vn-consent-banner');
      check('D. al reabrir, el foco va al aviso', focused);
      await banner.getByRole('button', { name: 'Rechazar' }).click();
      await page.waitForTimeout(600);
      const stored = await page.evaluate(() => localStorage.getItem('vn-consent-v1'));
      check('D. tras Rechazar: la elección guardada es rechazo', /"analytics":false/.test(stored || ''), stored || 'null');
      const n0 = google.length;
      // clics medibles después de retirar
      await page.locator('a[href^="mailto:"]').filter({ hasText: /@/ }).first().click();
      await page.locator('a[aria-label="LinkedIn"]').first().click({ noWaitAfter: true });
      await page.getByRole('button', { name: /^PDF$/ }).first().click();
      await page.waitForTimeout(800);
      const layer = await readLayer(page);
      const mine = eventsOf(layer).filter(([n]) => /^(click_contact|book_call_click|select_content|download_cv)$/.test(n));
      check('D. tras retirar el consentimiento: 0 requests nuevas a GTM/GA', google.length === n0, `antes=${n0} después=${google.length}`);
      check('D. tras retirar el consentimiento: los clics no empujan eventos de la ficha', mine.length === 0, JSON.stringify(mine));
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'e2e-d-retirar-consentimiento.png') });
      await ctx.close();
    }
    {
      // D3. Enlaces de contacto del menú (móvil): correo y LinkedIn
      const { ctx } = await newCtx(browser, { mapRo: true, consent: true });
      const page = await ctx.newPage();
      await page.setViewportSize({ width: 390, height: 850 });
      await openRo(page);
      const openMenu = async () => {
        await page.getByRole('button', { name: 'Abrir menú de navegación' }).click();
        await page.waitForTimeout(600);
      };
      await openMenu();
      let d = await clickAndDiff(page, () => page.locator('a[href^="mailto:"]').filter({ hasText: /^Contacto$/ }).first().click());
      let mine = d.events.filter(([n]) => n === 'click_contact');
      check('D. menú → Contacto (correo): 1 click_contact {"method":"email"}', mine.length === 1 && same(mine[0][1], { method: 'email', send_to: SEND_TO }), JSON.stringify(d.events));
      await openMenu();
      d = await clickAndDiff(page, () => page.locator('a[href*="linkedin.com"]').filter({ hasText: /^LinkedIn$/ }).first().click({ noWaitAfter: true }));
      mine = d.events.filter(([n]) => n === 'click_contact');
      check('D. menú → LinkedIn: 1 click_contact {"method":"linkedin"}', mine.length === 1 && same(mine[0][1], { method: 'linkedin', send_to: SEND_TO }), JSON.stringify(d.events));
      await ctx.close();
    }
    {
      // D4. Aviso en inglés cuando la ficha está en inglés
      const { ctx } = await newCtx(browser, { mapRo: true });
      await ctx.addInitScript(() => { try { localStorage.setItem('language', 'en'); } catch { /* sin storage */ } });
      const page = await ctx.newPage();
      await openRo(page);
      const banner = page.locator('#vn-consent-banner');
      const txt = (await banner.count()) ? await banner.innerText() : '';
      check('D. ficha en EN: el aviso está en inglés (Measurement cookies · Reject · Accept)', /Measurement cookies/.test(txt) && /Reject/.test(txt) && /Accept/.test(txt), txt.replace(/\n/g, ' | ').slice(0, 160));
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} comprobaciones OK`);
  if (SHOTS) writeFileSync(join(SHOTS, 'e2e-ro-tracking-results.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
