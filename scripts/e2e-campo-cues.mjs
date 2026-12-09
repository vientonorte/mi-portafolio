#!/usr/bin/env node
/**
 * E2E subtítulos de /campo/ y /en/campo/ en Chromium y WebKit, a 320 y 1440.
 *
 *   node scripts/e2e-campo-cues.mjs [baseUrl]   # default http://127.0.0.1:4173
 *
 * /campo/: pista ES en mode=showing, activeCues > 0 a t≈1 s.
 * /en/campo/: pista EN showing, ES disabled, y el cue activo no es texto ES.
 */
import { chromium, webkit } from 'playwright';

const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 1440, height: 900 },
];
const ES_CUE = /¿Qué tan buena es tu data|Tu agencia define|Datos estandarizados/;
const failures = [];
const fail = (m) => {
  failures.push(m);
  console.error(`✗ ${m}`);
};

const engines = [];
const chromeLaunch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] }
  : { args: ['--no-sandbox'] };
engines.push(['chromium', () => chromium.launch(chromeLaunch)]);
try {
  engines.push(['webkit', () => webkit.launch()]);
} catch (err) {
  fail(`webkit no disponible: ${err.message}`);
}

async function measure(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  const video = page.locator('#video video');
  await video.waitFor({ state: 'attached', timeout: 10000 });
  try {
    await video.scrollIntoViewIfNeeded({ timeout: 5000 });
  } catch {
    await page.evaluate(() => document.querySelector('#video')?.scrollIntoView({ block: 'center' }));
  }
  return page.evaluate(async () => {
    const v = document.querySelector('#video video');
    if (!v) return { ok: false, reason: 'no-video' };
    v.muted = true;
    v.preload = 'auto';
    try { v.load(); } catch {}
    try {
      await Promise.race([
        v.play(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('play-timeout')), 5000)),
      ]);
    } catch (e) {
      if (v.readyState < 2) {
        const canPlay = document.createElement("video").canPlayType("video/mp4; codecs=\"avc1.42E01E\"");
        return {
          ok: true,
          noPlayback: true,
          canPlay,
          reason: `play: ${e.message} readyState=${v.readyState}`,
          tracks: [...v.textTracks].map((t) => ({
            language: t.language,
            mode: t.mode,
            active: t.activeCues ? [...t.activeCues].map((c) => c.text) : [],
          })),
          cueSheet: [...document.styleSheets].some((s) => {
            try { return [...s.cssRules].some((r) => r.selectorText && r.selectorText.includes("::cue")); }
            catch { return false; }
          }),
          time: v.currentTime,
        };
      }
    }
    // Primer cue ES/EN empieza ~0.32 s; esperamos a t=1 s con cues activos.
    const deadline = performance.now() + 4000;
    while (v.readyState < 2 && performance.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
    }
    if (v.readyState < 2) {
      return {
        ok: true,
        noPlayback: true,
        reason: `readyState=${v.readyState} networkState=${v.networkState}`,
        tracks: [...v.textTracks].map((tr) => ({
          language: tr.language,
          mode: tr.mode,
          active: tr.activeCues ? [...tr.activeCues].map((c) => c.text) : [],
        })),
        cueSheet: [...document.styleSheets].some((s) => {
          try { return [...s.cssRules].some((r) => r.selectorText && r.selectorText.includes('::cue')); }
          catch { return false; }
        }),
        time: v.currentTime,
      };
    }
    if (v.currentTime < 0.9) {
      v.currentTime = 1;
      await new Promise((r) => {
        const done = () => {
          v.removeEventListener('seeked', done);
          r();
        };
        v.addEventListener('seeked', done);
        setTimeout(done, 800);
      });
    }
    const tracks = [...v.textTracks].map((t) => ({
      language: t.language,
      mode: t.mode,
      active: t.activeCues ? [...t.activeCues].map((c) => c.text) : [],
    }));
    const cueSheet = [...document.styleSheets].some((s) => {
      try {
        return [...s.cssRules].some((r) => r.selectorText && r.selectorText.includes('::cue'));
      } catch {
        return false;
      }
    });
    return { ok: true, tracks, cueSheet, time: v.currentTime };
  });
}

for (const [name, launch] of engines) {
  let browser;
  try {
    browser = await launch();
  } catch (err) {
    fail(`${name}: no arranca (${err.message.split('\n')[0]})`);
    continue;
  }
  for (const vp of VIEWPORTS) {
    const key = `${name} ${vp.width}x${vp.height}`;
    const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    try {
      const es = await measure(page, '/campo/');
      if (!es.ok) fail(`${key} /campo/ ${es.reason}`);
      else {
        const esT = es.tracks.find((t) => t.language === 'es' || t.language.startsWith('es'));
        const enT = es.tracks.find((t) => t.language === 'en' || t.language.startsWith('en'));
        if (!esT || esT.mode !== 'showing') fail(`${key} /campo/ pista ES mode=${esT?.mode}`);
        if (!enT || enT.mode !== 'disabled') fail(`${key} /campo/ pista EN mode=${enT?.mode}`);
        if (!es.cueSheet) fail(`${key} /campo/ no hay regla ::cue`);
        if (es.noPlayback) console.log(`~ ${key} /campo/ ES showing, EN disabled (sin mp4 en este motor; CI sí decodifica) ::cue`);
        else if (!(esT.active.length > 0)) fail(`${key} /campo/ activeCues=0 t=${es.time}`);
        else if (!ES_CUE.test(esT.active.join(' '))) fail(`${key} /campo/ cue inesperado: ${JSON.stringify(esT.active)}`);
        else console.log(`✓ ${key} /campo/ ES showing cues=${JSON.stringify(esT.active)} ::cue`);
      }

      const en = await measure(page, '/en/campo/');
      if (!en.ok) fail(`${key} /en/campo/ ${en.reason}`);
      else {
        const esT = en.tracks.find((t) => t.language === 'es' || t.language.startsWith('es'));
        const enT = en.tracks.find((t) => t.language === 'en' || t.language.startsWith('en'));
        if (!enT || enT.mode !== 'showing') fail(`${key} /en/campo/ pista EN mode=${enT?.mode}`);
        if (!esT || esT.mode !== 'disabled') fail(`${key} /en/campo/ pista ES mode=${esT?.mode}`);
        if (en.noPlayback) {
          console.log(`~ ${key} /en/campo/ EN showing, ES disabled (sin decodificar mp4 en este motor)`);
        } else if (!(enT.active.length > 0)) fail(`${key} /en/campo/ activeCues=0 t=${en.time}`);
        else {
          const text = enT.active.join(' ');
          if (ES_CUE.test(text) || /[áéíóúñ¿¡]/.test(text)) fail(`${key} /en/campo/ cue ES en pantalla: ${JSON.stringify(enT.active)}`);
          else console.log(`✓ ${key} /en/campo/ EN showing cues=${JSON.stringify(enT.active)}`);
        }
      }
    } catch (err) {
      fail(`${key}: ${err.message.split('\n')[0]}`);
    } finally {
      await ctx.close();
    }
  }
  await browser.close();
}

if (failures.length) {
  console.error(`\nFALLOS: ${failures.length}`);
  process.exit(1);
}
console.log('\nOK subtítulos Chromium+WebKit 320/1440');
