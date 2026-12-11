#!/usr/bin/env node
/**
 * E2E sección del video en /campo/ y /en/campo/ en Chromium y WebKit, a 320 y 1440.
 *
 *   node scripts/e2e-campo-cues.mjs [baseUrl]   # default http://127.0.0.1:4173
 *
 * Con el video oculto (CAMPO_SHOW_VIDEO = false, #427):
 * - 0 <video>, 0 <track>, 0 pedidos a .mp4/.vtt (incluye preload/prefetch) en ES y EN.
 * - En su lugar, el póster estático del idioma (ES → campo-video-poster-v4.4.webp, EN → …-en.webp), con alt,
 *   y la transcripción debajo.
 * Los subtítulos .vtt se validan como archivos (siguen en public/videos/), incluido el cue 2
 * «Tu equipo define el protocolo…» / «Your team defines the protocol…».
 * Con CAMPO_SHOW_VIDEO = true habría que volver a comprobar las pistas activas del <video> (versión anterior del script).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 1440, height: 900 },
];
const failures = [];
const fail = (m) => {
  failures.push(m);
  console.error(`✗ ${m}`);
};

// ---- .vtt como archivos ----
const vtt = (lang) =>
  readFileSync(resolve(process.cwd(), `public/videos/campo-20s-v4.4.${lang}.vtt`), 'utf8').replace(/\r\n/g, '\n');
const cues = (text) =>
  [...text.matchAll(/^(\d+)\n(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})[^\n]*\n([^\n]+)/gm)].map((m) => ({
    id: m[1],
    start: m[2],
    end: m[3],
    text: m[4],
  }));
{
  const es = cues(vtt('es'));
  const en = cues(vtt('en'));
  if (!vtt('es').startsWith('WEBVTT') || !vtt('en').startsWith('WEBVTT')) fail('vtt: falta la cabecera WEBVTT');
  if (es.length !== 7 || en.length !== 7) fail(`vtt: cues ES=${es.length} EN=${en.length} (se esperan 7)`);
  if (JSON.stringify(es.map((c) => [c.start, c.end])) !== JSON.stringify(en.map((c) => [c.start, c.end])))
    fail('vtt: los tiempos ES y EN no coinciden');
  const cue2es = es.find((c) => c.id === '2');
  const cue2en = en.find((c) => c.id === '2');
  if (cue2es?.text !== 'Tu equipo define el protocolo…' || cue2es?.start !== '00:00:01.850' || cue2es?.end !== '00:00:03.610')
    fail(`vtt ES cue 2 inesperado: ${JSON.stringify(cue2es)}`);
  if (cue2en?.text !== 'Your team defines the protocol…' || cue2en?.start !== '00:00:01.850' || cue2en?.end !== '00:00:03.610')
    fail(`vtt EN cue 2 inesperado: ${JSON.stringify(cue2en)}`);
  if (/agencia/i.test(vtt('es')) || /agency/i.test(vtt('en'))) fail('vtt: queda «agencia»/«agency»');
  if (!failures.length) console.log('✓ .vtt ES/EN como archivos: 7 cues, mismos tiempos, cue 2 «Tu equipo…»/«Your team…»');
}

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

const EXPECTED_POSTER = { '/campo/': /\/images\/campo\/campo-video-poster-v4\.4\.webp$/, '/en/campo/': /\/images\/campo\/campo-video-poster-v4\.4-en\.webp$/ };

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
    for (const path of ['/campo/', '/en/campo/']) {
      const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const media = [];
      page.on('request', (req) => {
        if (/\.(mp4|vtt)(\?|$)/i.test(req.url())) media.push(`${req.resourceType()} ${req.url()}`);
      });
      try {
        await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 20000 });
        await page.evaluate(() => document.querySelector('#video')?.scrollIntoView({ block: 'center' }));
        await page.waitForLoadState('networkidle');
        const info = await page.evaluate(() => ({
          videos: document.querySelectorAll('video').length,
          tracks: document.querySelectorAll('track').length,
          mediaLinks: [...document.querySelectorAll('link[href], source[src]')]
            .map((n) => n.getAttribute('href') || n.getAttribute('src') || '')
            .filter((u) => /\.(mp4|vtt)(\?|$)/i.test(u)),
          poster: document.querySelector('#video img[data-campo-poster]')?.getAttribute('src') ?? null,
          posterAlt: document.querySelector('#video img[data-campo-poster]')?.getAttribute('alt') ?? '',
          posterWidth: document.querySelector('#video img[data-campo-poster]')?.getAttribute('width') ?? null,
          posterHeight: document.querySelector('#video img[data-campo-poster]')?.getAttribute('height') ?? null,
          posterLoading: document.querySelector('#video img[data-campo-poster]')?.getAttribute('loading') ?? null,
          transcript: document.querySelector('#video figcaption [data-campo-video-transcript]')?.textContent?.trim() ?? '',
          videoObject: [...document.querySelectorAll('script[type="application/ld+json"]')].some((s) =>
            /VideoObject|contentUrl/.test(s.textContent || '')
          ),
        }));
        const problems = [];
        if (info.videos !== 0) problems.push(`<video>=${info.videos}`);
        if (info.tracks !== 0) problems.push(`<track>=${info.tracks}`);
        if (media.length) problems.push(`pedidos mp4/vtt: ${JSON.stringify(media)}`);
        if (info.mediaLinks.length) problems.push(`links a mp4/vtt: ${JSON.stringify(info.mediaLinks)}`);
        if (!info.poster || !EXPECTED_POSTER[path].test(info.poster)) problems.push(`póster=${info.poster}`);
        if (!info.posterAlt.trim()) problems.push('póster sin alt');
        if (info.posterWidth !== '1280' || info.posterHeight !== '720') problems.push(`póster width/height=${info.posterWidth}/${info.posterHeight}`);
        if (info.posterLoading !== 'lazy') problems.push(`póster loading=${info.posterLoading}`);
        if (!info.transcript) problems.push('sin transcripción');
        if (info.videoObject) problems.push('JSON-LD con VideoObject/contentUrl');
        if (problems.length) fail(`${key} ${path}: ${problems.join('; ')}`);
        else console.log(`✓ ${key} ${path}: 0 video, 0 mp4/vtt, póster ${info.poster}, transcripción ok`);
      } catch (err) {
        fail(`${key} ${path}: ${err.message.split('\n')[0]}`);
      } finally {
        await ctx.close();
      }
    }
  }
  await browser.close();
}

if (failures.length) {
  console.error(`\nFALLOS: ${failures.length}`);
  process.exit(1);
}
console.log('\nOK video oculto y .vtt como archivos · Chromium+WebKit 320/1440');
