#!/usr/bin/env node
/* global process, console, URL, document */
/**
 * E2E /servicios/ ↔ /en/servicios/ — sobre el build local (serve dist). Nunca contra producción.
 *
 *   npm run build && npx serve dist -l 4173
 *   node scripts/e2e-servicios-en.mjs [baseUrl]   # default http://127.0.0.1:4173
 *
 * 1. /servicios/ y /en/servicios/ responden 200, con <html lang> es / en.
 * 2. Cada hreflang (es, en, x-default) apunta a una URL que responde 200 en el build local.
 * 3. Toggle ES→EN y EN→ES: click en [data-lang-switch] navega a la otra URL (200).
 * 4. El texto visible de /en/servicios/ (incluye aria-label y alt) no tiene marcadores ES.
 * 5. Sin scroll horizontal a 320 px en ambas URLs.
 * 6. LogoWall «Experiencia de Rö» (TL 9-dic): orden Transvip, Karri, Claro; cada li[data-logo] con
 *    texto visible = nombre; cada img con alt="".
 */
import { chromium } from 'playwright';

const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const BASE_PATH = new URL(`${BASE}/`).pathname;
const local = (href) => {
  const u = new URL(href, BASE);
  return `${BASE}${u.pathname.replace(BASE_PATH === '/' ? /^$/ : new RegExp(`^${BASE_PATH.replace(/\/$/, '')}`), '')}`;
};
const ES_MARKERS =
  /[áéíóúñ¿¡]|\b(para|que|con|tu|tus|nuestra|Servicios|Contacto|Noticias|Inicio|Escríbenos|Cuéntanos|Precio|Enviar|Nombre|Correo|Empresa|opcional|Gratis|gratis|Acepto|pymes?|Pymes?|Revisión|Ver|el|la|los|las)\b/;
const PROPER = /Rö|Da Pleisë|\(español(, home page)?\)/g;

const failures = [];
const fail = (m) => {
  failures.push(m);
  console.error(`✗ ${m}`);
};

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  for (const [path, lang] of [['servicios/', 'es'], ['en/servicios/', 'en']]) {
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
  await page.goto(`${BASE}/servicios/`, { waitUntil: 'networkidle' });
  const toEn = page.locator('[data-lang-switch="en"]:visible').first();
  const [enRes] = await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), toEn.click()]);
  if (!new URL(page.url()).pathname.endsWith('/en/servicios/') || enRes?.status() !== 200)
    fail(`toggle ES→EN llegó a ${page.url()} (${enRes?.status()})`);
  await page.waitForLoadState('networkidle');
  const toEs = page.locator('[data-lang-switch="es"]:visible').first();
  const [esRes] = await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), toEs.click()]);
  const esPath = new URL(page.url()).pathname;
  if (!(esPath.endsWith('/servicios/') && !esPath.includes('/en/')) || esRes?.status() !== 200)
    fail(`toggle EN→ES llegó a ${page.url()} (${esRes?.status()})`);

  // Sin texto ES en EN.
  await page.goto(`${BASE}/en/servicios/`, { waitUntil: 'networkidle' });
  const text = await page.evaluate(() => {
    const parts = [document.body.innerText];
    for (const el of document.querySelectorAll('[aria-label], [alt], [title]'))
      parts.push(el.getAttribute('aria-label') ?? '', el.getAttribute('alt') ?? '', el.getAttribute('title') ?? '');
    return parts.join('\n');
  });
  const hits = text.replace(PROPER, '').split('\n').filter((l) => ES_MARKERS.test(l)).map((l) => l.trim().slice(0, 100));
  if (hits.length) fail(`/en/servicios/ con texto ES: ${JSON.stringify(hits.slice(0, 8))}`);

  // 6. TL 9-dic · «Experiencia de Rö» en /servicios/ (ES y EN), a 320 y 1440 px:
  //    orden exacto Transvip, Karri, Claro; cada li[data-logo] con texto visible no vacío;
  //    cada img con alt="" (el nombre no se lee dos veces); sin li vacíos.
  for (const width of [320, 1440]) {
    const c = await browser.newContext({ viewport: { width, height: 900 } });
    const p = await c.newPage();
    for (const path of ['servicios/', 'en/servicios/']) {
      await p.goto(`${BASE}/${path}`, { waitUntil: 'networkidle' });
      const lis = await p.$$eval('[data-logo-wall="servicios-logos"] > li', (els) =>
        els.map((li) => ({
          logo: li.getAttribute('data-logo'),
          text: (li.textContent ?? '').trim(),
          visibleText: (li.innerText ?? '').trim(),
          alts: [...li.querySelectorAll('img')].map((i) => i.getAttribute('alt')),
        })),
      );
      const allLi = await p.$$eval('[data-logo-wall="servicios-logos"] > *', (els) => els.length);
      const where = `/${path} @${width}px`;
      if (allLi !== lis.length) fail(`${where} hay elementos sin data-logo en el LogoWall`);
      const order = lis.map((l) => l.logo);
      if (JSON.stringify(order) !== JSON.stringify(['Transvip', 'Karri', 'Claro']))
        fail(`${where} orden de logos = ${JSON.stringify(order)}`);
      for (const l of lis) {
        if (!l.text) fail(`${where} li[data-logo="${l.logo}"] sin texto`);
        if (l.visibleText !== l.logo) fail(`${where} li[data-logo="${l.logo}"] texto visible "${l.visibleText}"`);
        for (const alt of l.alts) if (alt !== '') fail(`${where} img de ${l.logo} con alt="${alt}" (esperado "")`);
      }
    }
    await c.close();
  }

  // Sin scroll horizontal a 320 px.
  const narrow = await browser.newContext({ viewport: { width: 320, height: 800 } });
  const np = await narrow.newPage();
  for (const path of ['servicios/', 'en/servicios/']) {
    await np.goto(`${BASE}/${path}`, { waitUntil: 'networkidle' });
    const { sw, cw } = await np.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (sw > cw) fail(`/${path} scroll horizontal a 320 px (${sw} > ${cw})`);
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`\n${failures.length} fallo(s) en e2e /servicios/ ↔ /en/servicios/`);
  process.exit(1);
}
console.log('✓ e2e /servicios/ ↔ /en/servicios/: 200, hreflang 200, toggle ES↔EN, sin ES en EN, sin scroll a 320 px, LogoWall con nombres visibles y alt vacío');
