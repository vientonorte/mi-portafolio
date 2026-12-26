#!/usr/bin/env node
/* global process, console, window, document */
/**
 * QA · axe (WCAG 2.x A/AA) en TODAS las rutas del sitemap, sobre el build local.
 *   node scripts/qa-axe-sitemap.mjs [baseUrl]
 * Usa axe-core 4.10.3 versionado en scripts/vendor/axe.min.js (sin CDN). Google/Ads/Umami se
 * interceptan y abortan: 0 tráfico real. Falla con cualquier violación NUEVA de impacto critical/serious;
 * moderate/minor quedan como aviso (QA_AXE_STRICT=1 las vuelve bloqueantes).
 * Deuda conocida (ruta + regla) en scripts/qa/axe-baseline.json: se reporta como aviso, no bloquea, y
 * solo puede achicarse (trinquete). Si una entrada ya no aparece, el reporte pide sacarla del baseline.
 */
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEADS_RE, TRACKER_RE, localBase, sitemapPaths, writeResult } from './qa/qa-lib.mjs';

const BASE = localBase();
const AXE = join(process.cwd(), 'scripts/vendor/axe.min.js');
if (!existsSync(AXE)) {
  console.error('Falta scripts/vendor/axe.min.js (axe-core 4.10.3 versionado).');
  process.exit(2);
}
const STRICT = process.env.QA_AXE_STRICT === '1';
const BLOCKING = STRICT ? ['critical', 'serious', 'moderate', 'minor'] : ['critical', 'serious'];
const routes = sitemapPaths();
const BASELINE_FILE = join(process.cwd(), 'scripts/qa/axe-baseline.json');
const baseline = existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8')).known || {} : {};
const isKnown = (path, id) => (baseline[path] || []).includes(id);
const seenKnown = new Set();

const browser = await chromium.launch();
const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
await context.route(TRACKER_RE, (route) => route.abort());
await context.route(LEADS_RE, (route) => route.abort());
const page = await context.newPage();

const report = [];
let blocking = 0;
let warnings = 0;
let knownCount = 0;
try {
  for (const path of routes) {
    const url = `${BASE}${path}`;
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(800);
      await page.addScriptTag({ path: AXE });
      const runAxe = () =>
        page.evaluate(async () => {
          const r = await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            resultTypes: ['violations'],
          });
          return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(' ') || '' }));
        });
      let violations = await runAxe();
      // Anti-flake: una violación nueva bloqueante se confirma con una 2.ª pasada (animaciones/transiciones a medias).
      if (violations.some((v) => !isKnown(path, v.id) && BLOCKING.includes(v.impact))) {
        await page.waitForTimeout(1500);
        const again = new Set((await runAxe()).map((v) => v.id));
        violations = violations.filter((v) => isKnown(path, v.id) || !BLOCKING.includes(v.impact) || again.has(v.id));
      }
      const known = violations.filter((v) => isKnown(path, v.id));
      known.forEach((v) => seenKnown.add(`${path}|${v.id}`));
      const fresh = violations.filter((v) => !isKnown(path, v.id));
      const block = fresh.filter((v) => BLOCKING.includes(v.impact));
      const warn = fresh.filter((v) => !BLOCKING.includes(v.impact));
      blocking += block.length;
      warnings += warn.length;
      knownCount += known.length;
      console.log(`${block.length ? '❌' : '✅'} ${path} — ${block.length} bloqueantes, ${warn.length} avisos, ${known.length} deuda conocida`);
      for (const v of violations) console.log(`   · [${v.impact}]${isKnown(path, v.id) ? ' (baseline)' : ''} ${v.id} (${v.nodes}) ${v.help} → ${v.target}`);
      report.push({ path, blocking: block, warnings: warn, known });
    } catch (err) {
      blocking++;
      console.log(`❌ ${path} — no cargó: ${String(err?.message || err).slice(0, 160)}`);
      report.push({ path, error: String(err?.message || err).slice(0, 160) });
    }
  }
} finally {
  await browser.close();
}
const stale = Object.entries(baseline).flatMap(([path, ids]) => ids.filter((id) => !seenKnown.has(`${path}|${id}`)).map((id) => `${path} ${id}`));
for (const s of stale) console.log(`ℹ️  ya no aparece, sacar del baseline: ${s}`);
console.log(`\nqa-axe-sitemap: ${routes.length} rutas, ${blocking} violaciones bloqueantes, ${warnings} avisos, ${knownCount} deuda conocida.`);
writeResult('axe', { ok: blocking === 0, routes: routes.length, blocking, warnings, known: knownCount, stale, report });
process.exit(blocking ? 1 : 0);
