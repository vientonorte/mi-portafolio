#!/usr/bin/env node
/* global process, console, window, document, URL */
/**
 * E2E generate_lead con toda la red interceptada, sobre el build local.
 *   node scripts/e2e-generate-lead.mjs [baseUrl]
 * El worker, GA4, GTM y Ads se simulan; cualquier otra petición externa se bloquea.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { localBase } from './qa/qa-lib.mjs';

const BASE = localBase();
if (!['127.0.0.1', 'localhost'].includes(new URL(BASE).hostname)) {
  console.error('Este e2e es solo local.');
  process.exit(2);
}
const ORIGIN = 'https://vientonorte.io';
const ENDPOINT = 'https://contact.vientonorte.io/api/contact';
const CORS = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const PERSON = {
  nombre: 'Persona Sintetica Qaz',
  correo: 'persona.sintetica@example.test',
  empresa: 'Empresa Sintetica Xyz',
  detalle: 'Mensaje privado sintetico para comprobar el formulario.',
};
const PII = Object.values(PERSON);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
};

const CASES = [
  { path: '/servicios/', consent: 'accept', status: 200, ok: true },
  { path: '/en/servicios/', consent: 'accept', status: 200, ok: true },
  { path: '/servicios/', consent: 'none', status: 200, ok: true },
  { path: '/servicios/', consent: 'reject', status: 200, ok: true },
  { path: '/servicios/', consent: 'accept', status: 500, ok: false },
  { path: '/servicios/', consent: 'accept', status: 200, ok: false },
];

async function launch() {
  try {
    return await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  } catch {
    return chromium.launch({ channel: 'chrome' });
  }
}

async function readEvents(page) {
  return page.evaluate(() => {
    const dl = [];
    const gtag = [];
    const server = [];
    for (const entry of window.dataLayer || []) {
      if (!entry || typeof entry !== 'object') continue;
      const args = Object.prototype.toString.call(entry) === '[object Arguments]' || Array.isArray(entry)
        ? Array.from(entry)
        : null;
      if (entry.event === 'generate_lead') dl.push(entry);
      if (args && args[0] === 'event' && args[1] === 'generate_lead') gtag.push(args[2] || {});
      if (entry.event === 'lead_server' || (args && args[0] === 'event' && args[1] === 'lead_server')) {
        server.push(args || entry);
      }
    }
    const serialized = (window.dataLayer || []).map((e) =>
      e && Object.prototype.toString.call(e) === '[object Arguments]' ? Array.from(e) : e,
    );
    return { dl, gtag, server, all: JSON.stringify(serialized) };
  });
}

async function runCase(browser, c) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  const submissions = [];
  const tracking = [];
  const leadsBeforeResponse = [];
  let page;
  try {
    if (typeof context.routeWebSocket === 'function') {
      await context.routeWebSocket('**/*', (ws) => ws.close());
    }
    await context.route(() => true, async (route) => {
      const req = route.request();
      const url = req.url();
      if (url.split('?')[0] === ENDPOINT) {
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
        submissions.push(JSON.parse(req.postData() || '{}'));
        if (page) leadsBeforeResponse.push((await readEvents(page)).dl.length);
        return route.fulfill({
          status: c.status,
          headers: CORS,
          contentType: 'application/json',
          body: JSON.stringify({ ok: c.ok }),
        });
      }
      if (url.startsWith(ORIGIN + '/') && ['GET', 'HEAD'].includes(req.method())) {
        // Servir desde el build local en disco; no se consulta el dominio público.
        const dist = path.resolve('dist');
        let file = path.resolve(dist, '.' + decodeURIComponent(new URL(url).pathname));
        try {
          if (file !== dist && !file.startsWith(dist + path.sep)) throw new Error('ruta fuera de dist');
          if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
          const body = await fs.readFile(file);
          return await route.fulfill({
            status: 200,
            contentType: MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
            body,
          });
        } catch {
          return await route.fulfill({ status: 404, body: 'not found' });
        }
      }
      if (/google|doubleclick|umami|analytic/i.test(url)) {
        tracking.push(url + ' ' + (req.postData() || ''));
      }
      if (/googletagmanager\.com\/(gtm\.js|gtag\/js)/.test(url)) {
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.__gtmStub=1;' });
      }
      return route.abort();
    });

    page = await context.newPage();
    await page.goto(ORIGIN + c.path, { waitUntil: 'load', timeout: 45000 });
    const form = page.locator('form[data-source="servicios"]');
    await form.waitFor({ state: 'visible' });
    await page.waitForTimeout(1000);
    const banner = page.locator('[data-consent-banner]');
    if (c.consent === 'accept' || c.consent === 'reject') {
      await banner.waitFor({ state: 'visible' });
      const buttonName = c.consent === 'accept' ? (c.path === '/servicios/' ? 'Aceptar' : 'Accept') : 'Rechazar';
      await banner.getByRole('button', { name: buttonName, exact: true }).click();
      await banner.waitFor({ state: 'hidden' });
    }

    await form.locator('[name="nombre"]').fill(PERSON.nombre);
    await form.locator('[name="correo"]').fill(PERSON.correo);
    await form.locator('[name="empresa"]').fill(PERSON.empresa);
    await form.locator('[name="detalle"]').fill(PERSON.detalle);
    await form.locator('input[name="intent"]').first().check({ force: true });
    await form.locator('[name="consent"]').check();

    await form.locator('button[type="submit"]').click();

    const success = c.status === 200 && c.ok;
    await page.waitForFunction(
      (ok) => {
        const text = document.querySelector('form[data-source="servicios"] [role="status"]')?.textContent || '';
        return ok
          ? /Recibimos tu mensaje|We received your message/.test(text)
          : /No pudimos enviar el mensaje/.test(text);
      },
      success,
      { timeout: 10000 },
    );

    await page.waitForTimeout(300);

    const events = await readEvents(page);

    assert.strictEqual(submissions.length, 1);
    assert.ok(Object.values(submissions[0]).includes(PERSON.correo), 'el envío simulado contiene el correo de prueba');
    assert.strictEqual(submissions[0].consent_analytics, c.consent === 'accept');
    assert.deepStrictEqual(leadsBeforeResponse, [0]);

    const expected = c.consent === 'accept' && c.status === 200 && c.ok ? 1 : 0;
    assert.strictEqual(events.dl.length, expected);
    assert.strictEqual(events.gtag.length, expected);
    assert.strictEqual(events.server.length, 0);

    if (expected === 1) {
      assert.strictEqual(events.dl[0].form_id, 'servicios');
      assert.strictEqual(events.dl[0].lead_type, 'contact_form');
      assert.strictEqual(events.dl[0].category, 'conversion');
    }

    for (const p of PII) {
      assert(!events.all.includes(p));
      assert(!tracking.join(' ').includes(p));
      assert(!tracking.join(' ').includes(encodeURIComponent(p)));
    }

    if (c.consent !== 'accept') {
      assert.strictEqual(tracking.length, 0);
    }
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
}

const browser = await launch();
let failed = 0;
try {
  for (const c of CASES) {
    const label = c.path + ' consentimiento=' + c.consent + ' HTTP=' + c.status + ' ok=' + c.ok;
    try {
      await runCase(browser, c);
      console.log('✅ ' + label);
    } catch (err) {
      failed++;
      console.error('❌ ' + label + '\n' + (err?.stack || err));
    }
  }
} finally {
  await browser.close();
}
console.log('e2e-generate-lead: ' + (CASES.length - failed) + '/' + CASES.length + ' casos aprobados');
process.exit(failed ? 1 : 0);
