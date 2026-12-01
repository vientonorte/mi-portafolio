#!/usr/bin/env node
/* global process, console */
/**
 * Gate de dist-ro (npm run build:ro): canonical propio de ro y ficha sin datos personales.
 *   1. dist-ro/index.html: canonical, og:url, twitter:url y JSON-LD apuntan a https://ro.vientonorte.io/.
 *   2. Ningún teléfono, tel:, wa.me / WhatsApp en dist-ro.
 *   3. Ningún correo fuera de la lista (contacto@vientonorte.io y placeholders de formulario).
 *   4. Ninguna mención de Edu21 (el cliente solo puede salir como «pyme de mobiliario educacional»).
 * Nunca imprime el dato: solo categoría, archivo:línea:columna y un hash corto.
 * Uso: node scripts/check-dist-ro.mjs [dist-ro]
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RO_ORIGIN, roCanonicalProblems } from './ro-canonical.mjs';

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);

/** Correos permitidos: el buzón público de contacto y los placeholders de los formularios. */
export const ALLOWED_EMAILS = new Set(['contacto@vientonorte.io']);
export const ALLOWED_EMAIL_DOMAINS = new Set(['email.com', 'ejemplo.cl', 'example.com']);

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const ASSET_SUFFIX = /\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|js|mjs|css|map|json)$/i;
const PHONE = [
  /\+56[\s-]?9[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g,
  /(?<![\w./:#-])9[\s-]\d{4}[\s-]\d{4}(?!\d)/g,
  /\btel:\s*\+?\d/gi,
];
const WHATSAPP = /\bwa\.me\b|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp:\/\/|\bwa\.link\b/gi;
const EDU21 = /\bedu[\s-]?21\b/gi;

export function scanText(text, rel) {
  const hits = [];
  const at = (m) => {
    const line = text.slice(0, m.index).split('\n').length;
    const col = m.index - (text.lastIndexOf('\n', m.index - 1) + 1) + 1;
    return `${rel}:${line}:${col}`;
  };
  for (const m of text.matchAll(EMAIL)) {
    const v = m[0].toLowerCase();
    if (ASSET_SUFFIX.test(v)) continue;
    if (ALLOWED_EMAILS.has(v) || ALLOWED_EMAIL_DOMAINS.has(v.split('@')[1])) continue;
    hits.push({ cat: 'email', where: at(m), hash: hash(v) });
  }
  // Un mismo número puede casar con dos patrones (+56 9 … y 9 …): se cuenta una vez.
  const phoneRanges = [];
  for (const re of PHONE) {
    for (const m of text.matchAll(re)) {
      const [a, b] = [m.index, m.index + m[0].length];
      if (phoneRanges.some(([x, y]) => a < y && b > x)) continue;
      phoneRanges.push([a, b]);
      hits.push({ cat: 'telefono', where: at(m), hash: hash(m[0].replace(/\D/g, '')) });
    }
  }
  for (const m of text.matchAll(WHATSAPP)) hits.push({ cat: 'whatsapp', where: at(m), hash: hash(m[0].toLowerCase()) });
  for (const m of text.matchAll(EDU21)) hits.push({ cat: 'edu21', where: at(m), hash: hash(m[0].toLowerCase()) });
  return hits;
}

const TEXT = /\.(?:html|js|css|json|svg|txt|webmanifest)$/i;
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });

export function checkDistRo(dist) {
  const errors = [];
  const indexPath = path.join(dist, 'index.html');
  if (!fs.existsSync(indexPath)) return [`falta ${indexPath}`];
  for (const p of roCanonicalProblems(fs.readFileSync(indexPath, 'utf8'))) errors.push(`canonical: ${p}`);
  // El SEOHead del cliente (Helmet) reescribe el canonical al hidratar: su bundle tiene que traer el URL de ro.
  const assets = path.join(dist, 'assets');
  const bundles = fs.existsSync(assets) ? fs.readdirSync(assets).filter((f) => f.endsWith('.js')) : [];
  if (!bundles.some((f) => fs.readFileSync(path.join(assets, f), 'utf8').includes(RO_ORIGIN))) {
    errors.push(`canonical: ningún assets/*.js trae ${RO_ORIGIN} (define VITE_RO_CANONICAL no se aplicó; Helmet volvería al apex)`);
  }
  for (const file of walk(dist)) {
    const rel = path.relative(dist, file);
    // Vendor de /ar (A-Frame, MindAR): bibliotecas de terceros, sin datos de la ficha.
    if (!TEXT.test(file) || rel.startsWith(`ar${path.sep}vendor${path.sep}`)) continue;
    for (const h of scanText(fs.readFileSync(file, 'utf8'), rel)) errors.push(`${h.cat} ${h.where} sha256:${h.hash}`);
  }
  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dist = path.resolve(root, process.argv[2] ?? 'dist-ro');
  const errors = checkDistRo(dist);
  if (errors.length) {
    console.error(`check-dist-ro: ${errors.length} problema(s) en ${path.relative(root, dist) || dist}`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`check-dist-ro: ok (canonical ${RO_ORIGIN}, sin teléfonos, WhatsApp ni correos fuera de lista, sin Edu21)`);
}
