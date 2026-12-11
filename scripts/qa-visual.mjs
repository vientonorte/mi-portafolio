#!/usr/bin/env node
/* global process */
/**
 * QA · capturas visuales desktop (1280) y mobile (390) de las rutas clave, sobre el build local.
 *   node scripts/qa-visual.mjs [baseUrl] [outDir=qa-visual]
 * Las capturas van a un artifact de Actions con retención corta (7 días); nunca a storage público.
 * Google/Ads/Umami interceptados y abortados (0 tráfico real). Falla si una ruta no responde 200.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { KEY_ROUTES, LEADS_RE, TRACKER_RE, localBase, makeRecorder, writeResult } from './qa/qa-lib.mjs';

const BASE = localBase();
const OUT = process.argv.slice(2).filter((a) => !a.startsWith('--'))[1] || 'qa-visual';
mkdirSync(OUT, { recursive: true });
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];
const { record, results, summary } = makeRecorder();
const shots = [];

const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.mobile ? 2 : 1,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      reducedMotion: 'reduce',
    });
    await context.route(TRACKER_RE, (route) => route.abort());
    await context.route(LEADS_RE, (route) => route.abort());
    const page = await context.newPage();
    for (const path of KEY_ROUTES) {
      const slug = path === '/' ? 'home' : path.replace(/^\/|\/$/g, '').replace(/\//g, '_');
      const file = join(OUT, `${slug}-${vp.name}.png`);
      try {
        const res = await page.goto(`${BASE}${path}`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(600);
        await page.screenshot({ path: file, fullPage: true });
        shots.push(file);
        record(`${path} ${vp.name} (${vp.width}px)`, res && res.status() === 200, `HTTP ${res?.status()}`);
      } catch (err) {
        record(`${path} ${vp.name} (${vp.width}px)`, false, String(err?.message || err).slice(0, 160));
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
const { failed } = summary();
writeResult('visual', { ok: failed === 0, shots: shots.length, results });
process.exit(failed ? 1 : 0);
