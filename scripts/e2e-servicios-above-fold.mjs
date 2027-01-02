#!/usr/bin/env node
/* global process, console, document, getComputedStyle, window, localStorage */
/**
 * E2E /servicios/ · primer pantallazo móvil (TL 4-dic, medición de conversiones Ads).
 * Sobre el build local (vite preview / serve). Nunca contra producción.
 *
 * Uso:
 *   npm run build && npx vite preview --host 127.0.0.1 --port 4175 --strictPort
 *   node scripts/e2e-servicios-above-fold.mjs [baseUrl]    # default http://127.0.0.1:4173
 *   E2E_SHOTS_DIR=/ruta node scripts/e2e-servicios-above-fold.mjs   # guarda capturas
 *
 * Chequeos (viewport 390×844 con scroll 0; el 360×740 va como control de equipos chicos):
 *  1. El precio (oferta «Web en 72h · desde $30.000 CLP · 100%») queda ENTERO dentro del viewport y no tapado.
 *  2. El CTA principal («Escríbenos» → #contacto) queda ENTERO dentro del viewport y no tapado.
 *  3. El CTA mide ≥ 44 px de alto (objetivo táctil, WCAG 2.5.8) y su foco por teclado es visible (outline).
 *  4. Con prefers-reduced-motion: reduce el CTA no tiene transiciones/animaciones largas.
 *  5. Sin scroll horizontal.
 * Todo tráfico a Google/Umami se intercepta (no sale nada a GA ni a GTM).
 *
 * Aviso de cookies (#421 B4): es un overlay fijo sobre el dock. 390×844 se mide con el aviso
 * ABIERTO (primera visita) y es estricto. A 360×740 el CTA queda justo sobre el dock (y≈621–669,
 * dock 675), así que cualquier overlay inferior lo tapa: ahí lo estricto es con elección guardada
 * (visita de vuelta) y con el aviso abierto se informa la medida sin bloquear (decisión TL pendiente).
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:4173').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const PRICE_TEXT = 'Web en 72h · desde $30.000 CLP · 100%';
const VIEWPORTS = [
  { width: 390, height: 844, consent: 'open' },
  { width: 360, height: 740, consent: 'chosen' },
];
const CONSENT_CHOSEN = JSON.stringify({ analytics: false, ads: false, ts: 1, version: 1 });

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

const inside = (b, vp) => b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height;

async function measure(page) {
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
    const price = document.querySelector('#inicio [data-hero-offer]');
    const cta = document.querySelector('#inicio a[href="#contacto"]');
    return {
      scrollY: window.scrollY,
      price: box(price),
      priceText: price ? price.textContent.trim() : null,
      priceVisible: visibleAtCenter(price),
      cta: box(cta),
      ctaText: cta ? cta.textContent.trim() : null,
      ctaVisible: visibleAtCenter(cta),
      hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
}

async function open(browser, vp, extra = {}) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
    ...extra,
  });
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|umami\.is|umami\.dev)\//, (r) =>
    r.fulfill({ status: 204, body: '' })
  );
  if (vp.consent === 'chosen') {
    await context.addInitScript((v) => localStorage.setItem('vn-consent-v1', v), CONSENT_CHOSEN);
  }
  const page = await context.newPage();
  await page.goto(`${BASE}/servicios/`, { waitUntil: 'load', timeout: 45000 });
  await page.waitForSelector('#inicio [data-hero-offer]', { timeout: 25000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
  return { context, page };
}

async function checkAboveFold(browser) {
  for (const vp of VIEWPORTS) {
    const key = `${vp.width}x${vp.height}`;
    const { context, page } = await open(browser, vp);
    try {
      const m = await measure(page);
      const bannerOpen = await page.locator('[data-consent-banner]').isVisible().catch(() => false);
      record(`${key} aviso de cookies ${vp.consent === 'open' ? 'abierto (primera visita)' : 'cerrado (elección guardada)'}`,
        bannerOpen === (vp.consent === 'open'), `visible=${bannerOpen}`);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `servicios-mobile-${key}.png`) });
      record(`${key} scroll inicial = 0`, m.scrollY === 0, `scrollY=${m.scrollY}`);
      record(`${key} precio «${PRICE_TEXT}» presente`, m.priceText === PRICE_TEXT, `text=${JSON.stringify(m.priceText)}`);
      record(`${key} precio entero dentro del viewport y no tapado`, Boolean(m.price && inside(m.price, vp) && m.priceVisible),
        `price=${JSON.stringify(m.price)} visibleAtCenter=${m.priceVisible}`);
      record(`${key} CTA «${m.ctaText}» (→ #contacto) entero dentro del viewport y no tapado`, Boolean(m.cta && inside(m.cta, vp) && m.ctaVisible),
        `cta=${JSON.stringify(m.cta)} visibleAtCenter=${m.ctaVisible}`);
      record(`${key} CTA ≥ 44 px de alto (objetivo táctil)`, Boolean(m.cta && m.cta.height >= 44), `height=${m.cta?.height}`);
      record(`${key} sin scroll horizontal`, !m.hScroll);

      if (key === '390x844') {
        // Foco visible por teclado en el CTA (WCAG 2.4.7 / 2.4.11).
        let reached = false;
        for (let i = 0; i < 25 && !reached; i++) {
          await page.keyboard.press('Tab');
          reached = await page.evaluate(() => document.activeElement?.matches('#inicio a[href="#contacto"]') ?? false);
        }
        const focus = await page.evaluate(() => {
          const el = document.activeElement;
          const cs = getComputedStyle(el);
          return {
            isCta: el.matches('#inicio a[href="#contacto"]'),
            focusVisible: el.matches(':focus-visible'),
            outlineStyle: cs.outlineStyle,
            outlineWidth: parseFloat(cs.outlineWidth),
            boxShadow: cs.boxShadow,
          };
        });
        record(`${key} CTA con foco visible por teclado (outline o anillo box-shadow)`,
          reached && focus.isCta && focus.focusVisible &&
            ((focus.outlineStyle !== 'none' && focus.outlineWidth >= 2) || (focus.boxShadow && focus.boxShadow !== 'none')),
          JSON.stringify(focus));
      }
    } catch (err) {
      record(`${key} primer pantallazo`, false, err.message.split('\n')[0]);
    } finally {
      await context.close();
    }
  }
}

/** 360×740 con el aviso abierto: solo informa (ver cabecera). */
async function reportSmallOpenBanner(browser) {
  const vp = { width: 360, height: 740, consent: 'open' };
  const { context, page } = await open(browser, vp);
  try {
    const m = await measure(page);
    const banner = await page.locator('[data-consent-banner]').boundingBox().catch(() => null);
    console.log(`   ℹ️  360x740 con aviso abierto: CTA ${m.ctaVisible ? 'libre' : 'tapado'} — cta=${JSON.stringify(m.cta)} banner=${JSON.stringify(banner)}`);
  } finally {
    await context.close();
  }
}

async function checkReducedMotion(browser) {
  const vp = VIEWPORTS[0];
  const { context, page } = await open(browser, vp, { reducedMotion: 'reduce' });
  try {
    const m = await measure(page);
    const motion = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('#inicio a[href="#contacto"]'));
      const secs = (v) => v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 0.001 : 1));
      return {
        reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        anim: Math.max(...secs(cs.animationDuration)),
      };
    });
    record(`${vp.width}x${vp.height} reduced-motion: precio y CTA siguen en el primer pantallazo`,
      Boolean(m.price && m.cta && inside(m.price, vp) && inside(m.cta, vp)), `price=${JSON.stringify(m.price)} cta=${JSON.stringify(m.cta)}`);
    record(`${vp.width}x${vp.height} reduced-motion activo y CTA sin animaciones`, motion.reduce && motion.anim <= 0.001, JSON.stringify(motion));
  } catch (err) {
    record('reduced-motion', false, err.message.split('\n')[0]);
  } finally {
    await context.close();
  }
}

async function main() {
  if (/vientonorte\.io/.test(BASE)) {
    console.error('Este e2e es solo local (build). No se ejecuta contra producción.');
    process.exit(2);
  }
  console.log(`\n🔍 E2E /servicios/ primer pantallazo móvil — ${BASE}\n`);
  const browser = await launch();
  try {
    await checkAboveFold(browser);
    await reportSmallOpenBanner(browser);
    await checkReducedMotion(browser);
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
