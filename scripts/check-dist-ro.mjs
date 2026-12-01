#!/usr/bin/env node
/* global process, console */
/**
 * Gate de dist-ro (npm run build:ro): canonical propio de ro y ficha sin datos personales.
 *   1. dist-ro/index.html: canonical, og:url, twitter:url y JSON-LD apuntan a https://ro.vientonorte.io/.
 *   2. Ningún teléfono, tel:, wa.me / WhatsApp en dist-ro.
 *   3. Ningún correo fuera de la lista (contacto@vientonorte.io y placeholders de formulario).
 *   4. Ninguna mención de Edu21 (el cliente solo puede salir como «pyme de mobiliario educacional»).
 *   5. Ningún nombre real de terceros de la lista denegada (scripts/ro-denied-names.json: SOLO hashes sha256,
 *      nunca texto plano). Regla de Rö (17-nov): el portafolio público no muestra nombres reales de otras personas.
 * Nunca imprime el dato: solo categoría, archivo:línea:columna y un hash corto.
 * Uso: node scripts/check-dist-ro.mjs [dist-ro]
 *      node scripts/check-dist-ro.mjs --names-only <dir>   (solo el chequeo 5; p. ej. dist del apex)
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


// ── Nombres de terceros (solo hashes) ─────────────────────────────────────────────────────────────
/**
 * Plegado de texto para comparar nombres: NFKC, minúsculas, NFD, sin marcas (\p{M}: tildes) y sin
 * caracteres de formato (\p{Cf}: ancho cero, soft hyphen, bidi…).
 */
export const foldText = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\p{Cf}/gu, '');

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = /[\p{L}\p{M}\p{N}\p{Cf}]+/gu;

/** Tokens plegados con su posición en el texto original (los vacíos, p. ej. solo ancho cero, se descartan). */
export function foldedTokens(text) {
  const out = [];
  for (const m of text.matchAll(TOKEN)) {
    const tok = foldText(m[0]);
    if (tok) out.push({ tok, index: m.index });
  }
  return out;
}

/** sha256 del nombre plegado (tokens unidos por un espacio). Entrada de la lista = { h, n: tokens, l: largo plegado }. */
export function nameEntry(tokens) {
  const folded = tokens.map(foldText).filter(Boolean);
  const joined = folded.join(' ');
  return { h: sha256(joined), n: folded.length, l: joined.length };
}

/**
 * Entradas a guardar para una persona. `parts` = nombre completo en orden (p. ej. [nombre, apellido]).
 * Se guardan: el nombre completo, el nombre sin apellidos del medio, el orden invertido de nombre+apellido
 * final y cada token de `distinctive` (apellidos poco comunes) por separado. Un nombre de pila o un
 * apellido común NUNCA va solo: daría falsos positivos (p. ej. una palabra común del vocabulario).
 * `forms` = otras formas presentes tal como se publican (p. ej. el nombre corto y el largo con inicial):
 * se hashea cada una por separado. Así no depende de comparar el texto exacto ni de que el n-grama
 * corto esté contenido en el largo; se detecta la forma larga (n-grama más largo) y la corta.
 */
export function deniedEntriesFor(parts, distinctive = [], forms = []) {
  const first = parts[0];
  const last = parts[parts.length - 1];
  const sets = [parts, [first, last], [last, first], ...parts.slice(1, -1).map((mid) => [mid, last]), ...distinctive.map((d) => [d]), ...forms];
  const seen = new Map();
  for (const set of sets) {
    if (set.length === 1 && !distinctive.includes(set[0])) continue;
    const e = nameEntry(set);
    seen.set(e.h, e);
  }
  return [...seen.values()];
}

export function buildNameIndex(entries) {
  return {
    hashes: new Set(entries.map((e) => e.h)),
    // Prefiltro barato: solo se calcula sha256 de n-gramas con un largo posible.
    lengths: new Set(entries.map((e) => e.l)),
    maxN: Math.max(1, ...entries.map((e) => e.n)),
  };
}

let defaultIndex;
/** Índice de scripts/ro-denied-names.json (solo hashes). */
export function loadDeniedNames() {
  if (!defaultIndex) {
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ro-denied-names.json');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    defaultIndex = buildNameIndex(data.entries);
  }
  return defaultIndex;
}

const maskTags = (html) => html.replace(/<[^>]*>/g, (m) => ' '.repeat(m.length));
const decodeUnicodeEscapes = (t) => t.replace(/\\u([0-9a-fA-F]{4})/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));

function lineStarts(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
}
function lineCol(starts, index) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return `${lo + 1}:${index - starts[lo] + 1}`;
}

/**
 * Busca nombres denegados token a token (n-gramas de hasta `maxN` tokens, el más largo primero, sin
 * solapar). El HTML se enmascara sin mover posiciones para que las etiquetas no separen un nombre.
 * Devuelve { cat: 'nombre', where: archivo:línea:col, hash: prefijo } y nunca el texto.
 */
export function scanNames(text, rel, index = loadDeniedNames(), { html = false } = {}) {
  const hits = [];
  const run = (src, label) => {
    const toks = foldedTokens(html ? maskTags(src) : src);
    const starts = lineStarts(src);
    for (let i = 0; i < toks.length; ) {
      let matched = 0;
      for (let n = Math.min(index.maxN, toks.length - i); n >= 1; n--) {
        const joined = toks.slice(i, i + n).map((t) => t.tok).join(' ');
        if (!index.lengths.has(joined.length)) continue;
        const h = sha256(joined);
        if (index.hashes.has(h)) {
          hits.push({ cat: 'nombre', where: `${label}:${lineCol(starts, toks[i].index)}`, hash: h.slice(0, 8) });
          matched = n;
          break;
        }
      }
      i += matched || 1;
    }
  };
  run(text, rel);
  // Nombres escritos con \uXXXX dentro de JS/JSON: se vuelve a buscar sobre el texto decodificado (posición `~u`).
  if (/\\u[0-9a-fA-F]{4}/.test(text)) run(decodeUnicodeEscapes(text), `${rel}~u`);
  return hits;
}

const TEXT = /\.(?:html|js|css|json|svg|txt|xml|webmanifest)$/i;
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
// Vendor de /ar (A-Frame, MindAR): bibliotecas de terceros, sin datos de la ficha.
const isVendor = (rel) => rel.startsWith(`ar${path.sep}vendor${path.sep}`);

/** Nombres de terceros en los archivos de texto de un directorio (dist-ro, dist, …). */
export function checkNamesInDir(dir, index = loadDeniedNames()) {
  const errors = [];
  for (const file of walk(dir)) {
    const rel = path.relative(dir, file);
    if (!TEXT.test(file) || isVendor(rel)) continue;
    for (const h of scanNames(fs.readFileSync(file, 'utf8'), rel, index, { html: /\.html$/i.test(file) })) {
      errors.push(`${h.cat} ${h.where} sha256:${h.hash}`);
    }
  }
  return errors;
}

export function checkDistRo(dist, { names = loadDeniedNames() } = {}) {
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
    if (!TEXT.test(file) || isVendor(rel)) continue;
    for (const h of scanText(fs.readFileSync(file, 'utf8'), rel)) errors.push(`${h.cat} ${h.where} sha256:${h.hash}`);
  }
  return [...errors, ...checkNamesInDir(dist, names)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const namesOnly = args[0] === '--names-only';
  const dist = path.resolve(root, (namesOnly ? args[1] : args[0]) ?? (namesOnly ? 'dist' : 'dist-ro'));
  if (!fs.existsSync(dist)) {
    console.error(`check-dist-ro: no existe ${dist}`);
    process.exit(1);
  }
  const errors = namesOnly ? checkNamesInDir(dist) : checkDistRo(dist);
  const label = path.relative(root, dist) || dist;
  if (errors.length) {
    console.error(`check-dist-ro${namesOnly ? ' --names-only' : ''}: ${errors.length} problema(s) en ${label}`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(
    namesOnly
      ? `check-dist-ro --names-only: ok (${label} sin nombres de terceros de la lista denegada)`
      : `check-dist-ro: ok (canonical ${RO_ORIGIN}, sin teléfonos, WhatsApp, correos fuera de lista, Edu21 ni nombres de terceros)`,
  );
}
