#!/usr/bin/env node
/* global process, console */
/**
 * E2E · botón de pago oculto (fail-closed) en /servicios/#web-pymes.
 * Sobre el build local. Nunca contra producción ni Mercado Pago real.
 *
 * Uso:
 *   npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort
 *   node scripts/e2e-pay-button-hidden.mjs [baseUrl]
 *
 * Comprueba:
 *  1. enabled=false → el botón no está en el DOM.
 *  2. la llamada a /api/pay/config falla → el botón sigue oculto.
 *  2b. enabled=true sin sesión admin → el botón sigue oculto (checkout MVP solo admin).
 *  3. no hay parpadeo: el botón no aparece en ningún momento.
 *  4. sin layout shift: la caja de #web-pymes no cambia al resolver config.
 *  5. el CTA existente «Quiero mi web» sigue visible.
 */
import { chromium } from 'playwright';

const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const COPY = '[COPY PENDIENTE 52Y9pYi0]';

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

async function cardBox(page) {
  return page.locator('#web-pymes').boundingBox();
}

async function runCase(browser, { name, fulfill, session }) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const seen = [];
  page.on('console', () => {});
  await page.route('https://contact.vientonorte.io/api/pay/config', fulfill);
  await page.route('https://contact.vientonorte.io/api/admin/auth/session', session ?? (async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false }),
    });
  }));
  await page.addInitScript(() => {
    window.__payButtonSeen = false;
    const mark = () => {
      if (document.querySelector('[data-pay-checkout], button')) {
        const buttons = [...document.querySelectorAll('button')];
        if (buttons.some((b) => (b.textContent || '').includes('[COPY PENDIENTE 52Y9pYi0]'))) {
          window.__payButtonSeen = true;
        }
      }
    };
    const obs = new MutationObserver(mark);
    obs.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', mark);
  });

  await page.goto(`${BASE}/servicios/#web-pymes`, { waitUntil: 'domcontentloaded' });
  await page.locator('#web-pymes').waitFor({ state: 'visible' });
  await page.evaluate(() => document.fonts?.ready);
  const before = await cardBox(page);
  await page.waitForTimeout(800);
  const after = await cardBox(page);
  const hidden = (await page.locator('[data-pay-checkout]').count()) === 0;
  const copyGone = (await page.getByRole('button', { name: COPY }).count()) === 0;
  const flickered = await page.evaluate(() => window.__payButtonSeen === true);
  const cta = page.getByRole('link', { name: 'Quiero mi web' });
  const ctaVisible = await cta.isVisible();
  // El botón oculto no reserva hueco: la altura de #web-pymes no cambia al resolver config.
  // La Y puede moverse por fuentes o scroll del ancla; no forma parte de este chequeo.
  const shift = before && after ? Math.abs(before.height - after.height) > 1 : true;

  record(`${name}: botón ausente`, hidden && copyGone);
  record(`${name}: sin parpadeo`, !flickered);
  record(`${name}: sin layout shift`, !shift, before && after ? `h ${before.height}→${after.height}` : 'sin caja');
  record(`${name}: CTA Quiero mi web visible`, ctaVisible);
  await page.close();
  void seen;
}

const browser = await launch();
try {
  await runCase(browser, {
    name: 'enabled=false',
    fulfill: async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ enabled: false }),
      });
    },
  });
  await runCase(browser, {
    name: 'config falla',
    fulfill: async (route) => {
      await route.abort('failed');
    },
  });
  await runCase(browser, {
    name: 'enabled=true sin admin',
    fulfill: async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ enabled: true }),
      });
    },
    session: async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false }),
      });
    },
  });
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.error(`E2E pay button hidden: ${failed.length} fallo(s)`);
  process.exit(1);
}
console.log('E2E pay button hidden: OK');
