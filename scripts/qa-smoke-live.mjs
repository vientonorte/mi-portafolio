#!/usr/bin/env node
/* global process, console, fetch, setTimeout */
/**
 * Smoke post-deploy EN VIVO, estrictamente de solo lectura.
 *   node scripts/qa-smoke-live.mjs prod|qa
 * - Solo GET: cada <loc> del sitemap responde 200 (sin seguir redirecciones; reintenta por propagación de Pages).
 * - /qa/: `QA-SOURCE.txt` existe y trae solo sha/ref/timestamp.
 * - Consentimiento en vivo (Chromium): antes de elegir, 0 intentos a Google/Ads/Umami; al aceptar, en prod se
 *   INTENTA cargar gtm.js y en /qa/ no se intenta nada (GTM/GA4/Ads vacíos). Todo intento se intercepta y ABORTA:
 *   0 hits reales a Google/Ads/Umami.
 * - Nunca envía formularios ni toca /api/leads: cualquier petición que no sea GET/HEAD, o a /api/leads, se aborta
 *   y hace fallar el smoke.
 */
import { chromium } from 'playwright';
import { LEADS_RE, ORIGIN, TRACKER_RE, makeRecorder, sitemapPaths, writeResult } from './qa/qa-lib.mjs';

const TARGET = process.argv[2] === 'prod' ? 'prod' : process.argv[2] === 'qa' ? 'qa' : null;
if (!TARGET) {
  console.error('Uso: node scripts/qa-smoke-live.mjs prod|qa');
  process.exit(2);
}
const BASE = TARGET === 'qa' ? `${ORIGIN}/qa` : ORIGIN;
const RETRIES = Number(process.env.SMOKE_RETRIES ?? 6);
const RETRY_MS = Number(process.env.SMOKE_RETRY_MS ?? 30000);
const { record, results, summary } = makeRecorder();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; ; i++) {
    let status = 0;
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': 'vn-smoke-live (read-only)' } });
      status = res.status;
      if (status === 200) return { status, text: await res.text() };
    } catch { /* red: se reintenta */ }
    if (i >= RETRIES) return { status, text: '' };
    await sleep(RETRY_MS);
  }
}

console.log(`\n🔎 Smoke live (solo lectura) — ${TARGET} · ${BASE}\n`);

// 1 · sitemap 200
for (const path of sitemapPaths()) {
  const { status } = await get(`${BASE}${path}`);
  record(`GET ${path} → 200`, status === 200, `HTTP ${status}`);
}

// 2 · marcador de origen en /qa/
if (TARGET === 'qa') {
  const { status, text } = await get(`${BASE}/QA-SOURCE.txt`);
  const keys = text.split('\n').map((l) => l.split('=')[0].trim()).filter(Boolean);
  record('QA-SOURCE.txt responde 200', status === 200, `HTTP ${status}`);
  record('QA-SOURCE.txt solo trae sha, ref y timestamp', status === 200 && keys.join(',') === 'sha,ref,timestamp', keys.join(','));
  const sha = (text.match(/^sha=([0-9a-f]{40})$/m) || [])[1];
  console.log(`   · /qa/ sirve sha=${sha || 'NO DATO'}`);
  if (process.env.QA_EXPECTED_SHA) record('/qa/ sirve el commit esperado', sha === process.env.QA_EXPECTED_SHA, `sha=${sha || 'NO DATO'}`);
}

// 3 · consentimiento en vivo, red interceptada
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  const net = { trackers: [], writes: [] };
  await context.route('**/*', (route) => {
    const req = route.request();
    const url = req.url();
    if (TRACKER_RE.test(url)) {
      net.trackers.push(url);
      return route.abort('blockedbyclient');
    }
    if (LEADS_RE.test(url) || !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) {
      net.writes.push(`${req.method()} ${url}`);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 60000 });
  const banner = await page.waitForSelector('[data-consent-banner]', { timeout: 20000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(1500);
  record('el aviso de cookies aparece sin elección previa', banner);
  record('antes de elegir: 0 intentos a Google/Ads/Umami', net.trackers.length === 0, net.trackers[0] || '');
  if (banner) {
    await page.getByRole('button', { name: 'Aceptar' }).click();
    for (let i = 0; i < 24 && !net.trackers.some((u) => /gtm\.js/.test(u)); i++) await page.waitForTimeout(250);
    await page.waitForTimeout(1000);
    const gtm = net.trackers.filter((u) => /googletagmanager\.com\/gtm\.js/.test(u));
    if (TARGET === 'prod') record('prod · al aceptar se intenta cargar gtm.js (abortado, 0 hits reales)', gtm.length >= 1, `gtm.js=${gtm.length}`);
    else record('/qa/ · al aceptar no se intenta nada (GTM/GA4/Ads vacíos en /qa/)', net.trackers.length === 0, net.trackers[0] || '');
  }
  record('0 envíos (POST/PUT/…) y 0 peticiones a /api/leads', net.writes.length === 0, net.writes[0] || '');
  console.log(`   · intentos a trackers (todos abortados): ${net.trackers.length}`);
  await context.close();
} finally {
  await browser.close();
}

const { failed } = summary();
writeResult(`smoke-${TARGET}`, { ok: failed === 0, target: TARGET, results });
process.exit(failed ? 1 : 0);
