#!/usr/bin/env node
/* global process, console, URL, document, getComputedStyle */
/**
 * E2E /campo/ ↔ /en/campo/ — sobre el build local (serve dist). Nunca contra producción.
 *
 *   npm run build && npx serve dist -l 4173
 *   node scripts/e2e-campo-en.mjs [baseUrl]   # default http://127.0.0.1:4173
 *
 * 1. /campo/ y /en/campo/ responden 200, con <html lang> es / en.
 * 2. Cada hreflang (es, en, x-default) apunta a una URL que responde 200 en el build local.
 * 3. Toggle ES→EN y EN→ES: click en [data-lang-switch] navega a la otra URL (200).
 * 4. El texto visible de /en/campo/ (incluye aria-label y alt) no tiene marcadores ES.
 * 5. Sin scroll horizontal a 320 px en ambas URLs.
 * 6. UX writing (PO vía TL, 8-dic), en las dos URLs: 0 «en desarrollo» / «in development» / «Autoría»;
 *    la frase de custodia ≤ 2; honeypot no visible y fuera del orden de tabulación; toggle «English» /
 *    «Español» con lang y hreflang correctos; <head> sin «gratis» / «free».
 */
import { chromium } from 'playwright';

const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const BASE_PATH = new URL(`${BASE}/`).pathname;
const local = (href) => {
  const u = new URL(href, BASE);
  return `${BASE}${u.pathname.replace(BASE_PATH === '/' ? /^$/ : new RegExp(`^${BASE_PATH.replace(/\/$/, '')}`), '')}`;
};
const ES_MARKERS =
  /[áéíóúñ¿¡]|\b(para|que|con|tu|tus|nuestra|Servicios|Contacto|Noticias|Inicio|Escríbenos|Cuéntanos|Precio|Enviar|Nombre|Correo|Empresa|opcional|Acepto|el|la|los|las|terreno|desarrollo)\b/;
const PROPER = /Rö|Viento Norte|Rodrigo Gaete|\(español(, home page)?\)|«My studies»|^\s*Español\s*$/gm;

const failures = [];
const fail = (m) => {
  failures.push(m);
  console.error(`✗ ${m}`);
};

const launch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] }
  : {};
const browser = await chromium.launch(launch);
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  for (const [path, lang] of [['campo/', 'es'], ['en/campo/', 'en']]) {
    const res = await page.goto(`${BASE}/${path}`, { waitUntil: 'domcontentloaded' });
    if (res?.status() !== 200) fail(`/${path} → ${res?.status()}`);
    const htmlLang = await page.getAttribute('html', 'lang');
    if (htmlLang !== lang) fail(`/${path} <html lang="${htmlLang}"> (esperado ${lang})`);
    const alts = await page.$$eval('link[rel="alternate"][hreflang]', (ls) => ls.map((l) => [l.hreflang, l.href]));
    const langs = alts.map(([h]) => h).sort().join(',');
    if (langs !== 'en,es,x-default') fail(`/${path} hreflang = ${langs}`);
    for (const [h, href] of alts) {
      const r = await ctx.request.get(local(href));
      if (r.status() !== 200) fail(`/${path} hreflang ${h} ${href} → ${r.status()}`);
    }
    const canonical = await page.getAttribute('link[rel="canonical"]', 'href');
    if (canonical !== `https://vientonorte.io/${path}`) fail(`/${path} canonical ${canonical}`);
  }

  // Toggle ES → EN → ES (primer switch visible).
  await page.goto(`${BASE}/campo/`, { waitUntil: 'networkidle' });
  const toEn = page.locator('[data-lang-switch="en"]:visible').first();
  const [enRes] = await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), toEn.click()]);
  if (!new URL(page.url()).pathname.endsWith('/en/campo/') || enRes?.status() !== 200)
    fail(`toggle ES→EN llegó a ${page.url()} (${enRes?.status()})`);
  await page.waitForLoadState('networkidle');
  const toEs = page.locator('[data-lang-switch="es"]:visible').first();
  const [esRes] = await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), toEs.click()]);
  const esPath = new URL(page.url()).pathname;
  if (!(esPath.endsWith('/campo/') && !esPath.includes('/en/')) || esRes?.status() !== 200)
    fail(`toggle EN→ES llegó a ${page.url()} (${esRes?.status()})`);

  // Sin texto ES en EN.
  await page.goto(`${BASE}/en/campo/`, { waitUntil: 'networkidle' });
  const text = await page.evaluate(() => {
    const parts = [document.body.innerText];
    for (const el of document.querySelectorAll('[aria-label], [alt], [title]'))
      parts.push(el.getAttribute('aria-label') ?? '', el.getAttribute('alt') ?? '', el.getAttribute('title') ?? '');
    return parts.join('\n');
  });
  const hits = text.replace(PROPER, '').split('\n').filter((l) => ES_MARKERS.test(l)).map((l) => l.trim().slice(0, 100));
  if (hits.length) fail(`/en/campo/ con texto ES: ${JSON.stringify(hits.slice(0, 8))}`);

  // UX writing en las dos URLs.
  const UX = {
    'campo/': {
      toggle: { text: 'English', lang: 'en' },
    },
    'en/campo/': {
      toggle: { text: 'Español', lang: 'es' },
    },
  };
  for (const vp of [{ width: 1440, height: 900 }, { width: 320, height: 800 }]) {
    const c = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
    const p = await c.newPage();
    for (const [path, want] of Object.entries(UX)) {
      const key = `/${path} @${vp.width}`;
      await p.goto(`${BASE}/${path}`, { waitUntil: 'networkidle' });
      const r = await p.evaluate(() => {
        const html = document.documentElement.outerHTML;
        const n = (h, re) => (h.match(re) || []).length;
        // Todas las variantes de la frase de custodia (TL, 8-dic), con alt/aria y head. Se decodifican entidades.
        const decoded = html.replace(/&#x27;|&#39;|&apos;/gi, "'").replace(/[\u2018\u2019]/g, "'");
        const variants = decoded.match(/\bno(?:\s+(?:lo|la|los|las))?\s+guarda(?:mos)?\b|\b(?:does\s+not|doesn't|don't)\s+store\b/gi) || [];
        return {
          dev: n(html, /en desarrollo/gi) + n(html, /in development/gi),
          autoria: n(html, /Autoría/g),
          sentence: variants.length,
          variants,
          head: document.head.outerHTML,
        };
      });
      if (r.dev) fail(`${key}: ${r.dev} «en desarrollo»/«in development»`);
      if (r.autoria) fail(`${key}: ${r.autoria} «Autoría»`);
      if (r.sentence > 2) fail(`${key}: variantes de la frase de custodia ${r.sentence} (máx. 2): ${JSON.stringify(r.variants)}`);
      if (/\b(gratis|free)\b/i.test(r.head)) fail(`${key}: <head> con gratis/free`);

      const hp = p.locator('input[name="_gotcha"]');
      if ((await hp.count()) !== 1) fail(`${key}: honeypot ausente`);
      else {
        const box = await hp.boundingBox();
        const offscreen = !box || box.x + box.width <= 0 || box.y + box.height <= 0;
        if (!offscreen) fail(`${key}: honeypot dentro de la pantalla ${JSON.stringify(box)}`);
        const disp = await hp.evaluate((el) => getComputedStyle(el.parentElement).display);
        if (disp === 'none') fail(`${key}: honeypot con display:none`);
      }
      // Recorre el orden de tabulación: el honeypot nunca recibe el foco.
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      let reached = false;
      for (let i = 0; i < 120; i++) {
        await p.keyboard.press('Tab');
        const name = await p.evaluate(() => document.activeElement?.getAttribute('name'));
        if (name === '_gotcha') { reached = true; break; }
        if (name === 'consent') break; // el honeypot va justo antes del consentimiento
      }
      if (reached) fail(`${key}: el honeypot entra en el orden de tabulación`);

      const toggle = p.locator('a[data-lang-switch]:visible').first();
      const t = await toggle.evaluate((a) => ({ text: a.textContent.trim(), lang: a.getAttribute('lang'), hreflang: a.getAttribute('hreflang') }));
      if (t.text !== want.toggle.text || t.lang !== want.toggle.lang || t.hreflang !== want.toggle.lang)
        fail(`${key}: toggle ${JSON.stringify(t)} (esperado ${JSON.stringify(want.toggle)})`);
    }
    await c.close();
  }

  // Sin scroll horizontal a 320 px.
  const narrow = await browser.newContext({ viewport: { width: 320, height: 800 }, serviceWorkers: 'block' });
  const np = await narrow.newPage();
  for (const path of ['campo/', 'en/campo/']) {
    await np.goto(`${BASE}/${path}`, { waitUntil: 'networkidle' });
    const { sw, cw } = await np.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (sw > cw) fail(`/${path} scroll horizontal a 320 px (${sw} > ${cw})`);
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`\n${failures.length} fallo(s) en e2e /campo/ ↔ /en/campo/`);
  process.exit(1);
}
console.log('✓ e2e /campo/ ↔ /en/campo/: 200, hreflang 200, toggle ES↔EN, sin ES en EN, sin scroll a 320 px, UX writing (0 en desarrollo/Autoría, custodia ≤ 2, honeypot, toggle, head)');
