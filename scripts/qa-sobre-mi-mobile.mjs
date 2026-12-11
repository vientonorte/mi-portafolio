#!/usr/bin/env node
// QA móvil /sobre-mi/ — WebKit 390x844: imágenes visibles (naturalWidth>0, opacity≠0),
// sin overflow horizontal y el inicio de la página no queda bajo la barra fija.
// Uso: node scripts/qa-sobre-mi-mobile.mjs http://127.0.0.1:4173 [dir-capturas]
import { mkdirSync } from "node:fs";
import { webkit } from "playwright";

const base = (process.argv[2] || "http://127.0.0.1:4173").replace(/\/$/, "");
const shots = process.argv[3];
const browser = await webkit.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage();
await page.goto(`${base}/sobre-mi/`, { waitUntil: "networkidle" });
const errors = [];

const height = await page.evaluate(() => document.documentElement.scrollHeight);
for (let y = 0; y <= height; y += 500) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.waitForTimeout(80);
}
// Forzar carga de las lazy (WebKit headless en CI no siempre las pide al hacer scroll)
// y esperar decode: lo que se valida es que, cargadas, queden visibles (opacity) en la UI.
await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll("img")];
  imgs.forEach((i) => { i.loading = "eager"; });
  await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); setTimeout(r, 8000); }))));
});
await page.waitForTimeout(800);
// transition-opacity 300ms tras onLoad/efecto post-hidratación: esperar a que asiente
// (si alguna queda en opacity 0 tras 6s, el check de abajo falla igual).
await page
  .waitForFunction(
    () =>
      [...document.querySelectorAll("img")]
        .filter((i) => i.getBoundingClientRect().width > 0 && i.naturalWidth > 0)
        .every((i) => Number(getComputedStyle(i).opacity) > 0),
    null,
    { timeout: 6000, polling: 200 },
  )
  .catch(() => {});

const r = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("img")].map((i) => ({
    src: i.getAttribute("src"),
    nw: i.naturalWidth,
    op: Number(getComputedStyle(i).opacity),
    shown: i.getBoundingClientRect().width > 0,
  }));
  // Cada fila del Trayecto: el primer hijo es la caja del logo (img o ícono fallback).
  // (el botón "-dot-" es el punto del riel; la fila con logo es el otro botón expandible)
  const boxes = [...document.querySelectorAll("#experiencia button[aria-expanded]")]
    .filter((b) => b.querySelector("p"))
    .map((b) => b.firstElementChild)
    .filter(Boolean);
  const rows = boxes.length;
  const logos = boxes.filter((b) => b.querySelector("img, svg")).length;
  return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, imgs, logos, rows };
});

if (r.sw > r.iw) errors.push(`overflow horizontal: scrollWidth ${r.sw} > innerWidth ${r.iw}`);
const shown = r.imgs.filter((i) => i.shown);
if (shown.length < 10) errors.push(`solo ${shown.length} imágenes en la página`);
for (const i of shown) {
  if (i.nw === 0) errors.push(`imagen sin cargar: ${i.src}`);
  if (i.op === 0) errors.push(`imagen invisible (opacity 0): ${i.src}`);
}
if (r.rows > 0 && r.logos < r.rows) errors.push(`Trayecto: ${r.logos}/${r.rows} cajas de logo con imagen o ícono (las demás quedan vacías)`);

// scroll-behavior: smooth en html: forzar salto instantáneo y esperar a que llegue a 0.
await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(300);
const overlap = await page.evaluate(() => {
  const nav = document.querySelector(".process-nav-mobile");
  const first = document.querySelector("#sobre-mi");
  if (!nav || !first) return null;
  return { navBottom: nav.getBoundingClientRect().bottom, firstTop: first.getBoundingClientRect().top };
});
if (overlap && overlap.firstTop < overlap.navBottom - 1)
  errors.push(`la barra de secciones tapa el inicio (#sobre-mi top ${overlap.firstTop} < nav ${overlap.navBottom})`);

if (shots) {
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: `${shots}/sobre-mi-390-top.png` });
  for (const id of ["experiencia", "evidencia-vn"]) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/sobre-mi-390-${id}.png` });
  }
}
await browser.close();
console.log(`/sobre-mi/ móvil: ${shown.length} imágenes, ${r.logos}/${r.rows} logos, scrollWidth ${r.sw}/${r.iw}`);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
