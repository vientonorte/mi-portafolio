#!/usr/bin/env node
/* global process, console */
/**
 * Gate de dist-ro (npm run build:ro): canonical propio de ro y ficha sin datos personales.
 *   1. dist-ro/index.html: canonical, og:url, twitter:url y JSON-LD apuntan a https://ro.vientonorte.io/.
 *   2. Ningún teléfono, tel:, wa.me / WhatsApp en dist-ro.
 *   3. Ningún correo fuera de la lista (contacto@vientonorte.io y placeholders de formulario).
 *   4. «Rö, 2027-01-01 21:30 CL, chat de TL: autoriza publicar como Edu 21» (docs/staging/mobiliario-edu-pack/PERMISO.md).
 *   5. Ningún nombre real de terceros de la lista denegada (scripts/ro-denied-names.json: SOLO hashes sha256,
 *      nunca texto plano). Regla de Rö (17-nov): el portafolio público no muestra nombres reales de otras personas.
 *   6. Sección #prototipos-carrera: capturas con alt, tamaño y archivo; sin Figma; sin cifras sin fuente (checkCareerPrototypes).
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
// «Rö, 2027-01-01 21:30 CL, chat de TL: autoriza publicar como Edu 21» (docs/staging/mobiliario-edu-pack/PERMISO.md).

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

const DEFAULT_NAMES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ro-denied-names.json');
/**
 * Mínimo de entradas de la lista real. Falla cerrada: si el JSON falta, no se puede leer, está mal formado o trae menos
 * entradas (p. ej. vaciado por error), el gate sale con código distinto de 0 en ejecución, no solo en una prueba.
 * Al cambiar la lista, subir o bajar este número en el mismo PR.
 */
export const MIN_DENIED_ENTRIES = 16;

let defaultIndex;
/** Índice de scripts/ro-denied-names.json (solo hashes). Lanza si la lista falta, es inválida o es más corta que `min`. */
export function loadDeniedNames(file = DEFAULT_NAMES_FILE, { min = MIN_DENIED_ENTRIES } = {}) {
  const isDefault = file === DEFAULT_NAMES_FILE && min === MIN_DENIED_ENTRIES;
  if (isDefault && defaultIndex) return defaultIndex;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`lista de nombres denegados ilegible o ausente (${path.basename(file)}): ${e.code ?? 'JSON inválido'}`, { cause: e });
  }
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  const bad = entries.filter((e) => !(e && /^[0-9a-f]{64}$/.test(e.h) && Number.isInteger(e.n) && e.n >= 1 && Number.isInteger(e.l) && e.l >= 1));
  if (bad.length) throw new Error(`lista de nombres denegados: ${bad.length} entrada(s) con formato inválido`);
  if (entries.length < min) throw new Error(`lista de nombres denegados con ${entries.length} entradas (mínimo ${min}): el gate no puede garantizar nada`);
  const index = buildNameIndex(entries);
  if (isDefault) defaultIndex = index;
  return index;
}

/** Autoprueba en ejecución con un nombre sintético: si el escáner no detecta atributos, comentarios ni entidades, falla. */
export function selfTest() {
  const idx = buildNameIndex([nameEntry(['zxqvk', 'wmrtl'])]);
  const probes = ['<img alt="Zxqvk Wmrtl">', '<!-- zxqvk wmrtl -->', 'Zxqvk&nbsp;Wmrtl', '<b>Zxqvk</b> <i>Wmrtl</i>'];
  for (const [i, probe] of probes.entries()) {
    if (scanNames(probe, 'self', idx, { html: true }).length !== 1) throw new Error(`autoprueba del escáner de nombres falló (caso ${i + 1})`);
  }
}

/**
 * Enmascara el MARCADO HTML (delimitadores, nombres de etiqueta y de atributo) sin mover posiciones, para que las
 * etiquetas no separen un nombre («<b>Nombre</b> <i>Apellido</i>»). Se CONSERVAN como texto los valores de atributo
 * (alt, title, aria-label, content, data-*, todos), los cuerpos de comentario y el contenido de <script>/<style>.
 * Con `comments: false` los comentarios se borran enteros (vista del texto visible: un comentario entre nombre y
 * apellido no los separa).
 */
export function maskHtml(src, { comments = true } = {}) {
  const out = src.split('');
  const n = src.length;
  const blank = (a, b) => {
    for (let i = a; i < b; i++) out[i] = ' ';
  };
  const ws = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
  let i = 0;
  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt === -1) break;
    if (src.startsWith('<!--', lt)) {
      blank(lt, lt + 4);
      const end = src.indexOf('-->', lt + 4);
      if (end === -1) {
        if (!comments) blank(lt, n);
        break;
      }
      blank(end, end + 3);
      if (!comments) blank(lt, end + 3); // vista «solo texto visible»: el comentario desaparece entero
      i = end + 3;
      continue;
    }
    if (src[lt + 1] === '!' || src[lt + 1] === '?') {
      const end = src.indexOf('>', lt);
      blank(lt, end === -1 ? n : end + 1);
      i = end === -1 ? n : end + 1;
      continue;
    }
    const m = /^<(\/?)([A-Za-z][^\s/>]*)/.exec(src.slice(lt, lt + 80));
    if (!m) {
      i = lt + 1; // un «<» suelto (p. ej. 1 < 2) es texto
      continue;
    }
    let p = lt + m[0].length;
    blank(lt, p);
    for (;;) {
      while (p < n && (ws(src[p]) || src[p] === '/')) {
        if (src[p] === '/') out[p] = ' ';
        p++;
      }
      if (p >= n) break;
      if (src[p] === '>') {
        out[p++] = ' ';
        break;
      }
      const s0 = p;
      while (p < n && !ws(src[p]) && src[p] !== '=' && src[p] !== '/' && src[p] !== '>') p++;
      if (p === s0) {
        out[p++] = ' '; // «=» suelto
        continue;
      }
      blank(s0, p);
      let q = p;
      while (q < n && ws(src[q])) q++;
      if (src[q] !== '=') continue;
      blank(q, q + 1);
      q++;
      while (q < n && ws(src[q])) q++;
      if (src[q] === '"' || src[q] === "'") {
        const end = src.indexOf(src[q], q + 1);
        blank(q, q + 1);
        if (end === -1) {
          p = n;
        } else {
          blank(end, end + 1);
          p = end + 1;
        }
      } else {
        while (q < n && !ws(src[q]) && src[q] !== '>') q++; // valor sin comillas: se conserva
        p = q;
      }
    }
    i = p;
    const tag = m[2].toLowerCase();
    if (!m[1] && (tag === 'script' || tag === 'style')) {
      const closeRe = new RegExp(`</${tag}`, 'gi');
      closeRe.lastIndex = p;
      const close = closeRe.exec(src);
      i = close ? close.index : n; // el cuerpo es texto: no se enmascara
    }
  }
  return out.join('');
}

// ── Entidades HTML ────────────────────────────────────────────────────────────────────────────────
const NAMED_ENTITIES = (() => {
  const m = new Map(
    Object.entries({
      nbsp: '\u00a0', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", shy: '\u00ad', zwj: '\u200d', zwnj: '\u200c',
      lrm: '\u200e', rlm: '\u200f', ensp: '\u2002', emsp: '\u2003', emsp13: '\u2004', emsp14: '\u2005', numsp: '\u2007',
      puncsp: '\u2008', thinsp: '\u2009', hairsp: '\u200a', ndash: '\u2013', mdash: '\u2014', hyphen: '\u2010', dash: '\u2010',
      middot: '\u00b7', bull: '\u2022', hellip: '\u2026', szlig: 'ß', aelig: 'æ', AElig: 'Æ', oelig: 'œ', OElig: 'Œ',
      eth: 'ð', ETH: 'Ð', thorn: 'þ', THORN: 'Þ', oslash: 'ø', Oslash: 'Ø', ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Ntilde: 'Ñ',
    }),
  );
  const marks = { acute: ['AEIOUYaeiouy', '\u0301'], grave: ['AEIOUaeiou', '\u0300'], circ: ['AEIOUaeiou', '\u0302'], uml: ['AEIOUYaeiouy', '\u0308'], tilde: ['ANOano', '\u0303'], ring: ['Aa', '\u030a'] };
  for (const [name, [bases, mark]] of Object.entries(marks)) for (const b of bases) m.set(b + name, (b + mark).normalize('NFC'));
  return m;
})();

/**
 * Decodifica entidades HTML (con nombre, decimales y hexadecimales) antes del plegado. Devuelve el texto decodificado y
 * `locate(i)`: posición en el texto original, para que línea:col sigan siendo exactas. Una entidad desconocida queda tal cual.
 */
export function decodeEntities(text) {
  if (!text.includes('&')) return { text, locate: (i) => i };
  const re = /&(?:#(\d{1,8})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));?/g;
  const parts = [];
  const dStarts = [0];
  const oStarts = [0];
  const fixed = [false];
  let last = 0;
  let dLen = 0;
  for (const m of text.matchAll(re)) {
    let rep;
    if (m[3] !== undefined) rep = NAMED_ENTITIES.get(m[3]);
    else {
      const cp = m[1] !== undefined ? Number(m[1]) : parseInt(m[2], 16);
      if (cp > 0 && cp <= 0x10ffff) rep = String.fromCodePoint(cp);
    }
    if (rep === undefined) continue;
    const plain = text.slice(last, m.index);
    parts.push(plain);
    dLen += plain.length;
    dStarts.push(dLen);
    oStarts.push(m.index);
    fixed.push(true);
    parts.push(rep);
    dLen += rep.length;
    last = m.index + m[0].length;
    dStarts.push(dLen);
    oStarts.push(last);
    fixed.push(false);
  }
  parts.push(text.slice(last));
  const locate = (i) => {
    let lo = 0;
    let hi = dStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (dStarts[mid] <= i) lo = mid;
      else hi = mid - 1;
    }
    return fixed[lo] ? oStarts[lo] : oStarts[lo] + (i - dStarts[lo]);
  };
  return { text: parts.join(''), locate };
}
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
 * solapar). El marcado HTML se enmascara sin mover posiciones (los valores de atributo y los comentarios SÍ se escanean) y
 * las entidades se decodifican antes del plegado.
 * Devuelve { cat: 'nombre', where: archivo:línea:col, hash: prefijo } y nunca el texto.
 */
export function scanNames(text, rel, index = loadDeniedNames(), { html = false } = {}) {
  const hits = [];
  const seen = new Set();
  const run = (src, label, masked = html ? maskHtml(src) : src) => {
    // 1) marcado HTML fuera (conserva atributos y comentarios)  2) entidades decodificadas  3) plegado por tokens
    const { text: decoded, locate } = decodeEntities(masked);
    const toks = foldedTokens(decoded);
    const starts = lineStarts(src);
    for (let i = 0; i < toks.length; ) {
      let matched = 0;
      for (let n = Math.min(index.maxN, toks.length - i); n >= 1; n--) {
        const joined = toks.slice(i, i + n).map((t) => t.tok).join(' ');
        if (!index.lengths.has(joined.length)) continue;
        const h = sha256(joined);
        if (index.hashes.has(h)) {
          const where = `${label}:${lineCol(starts, locate(toks[i].index))}`;
          if (!seen.has(`${where} ${h}`)) {
            seen.add(`${where} ${h}`);
            hits.push({ cat: 'nombre', where, hash: h.slice(0, 8) });
          }
          matched = n;
          break;
        }
      }
      i += matched || 1;
    }
  };
  run(text, rel);
  // Segunda vista del HTML sin comentarios: así un comentario intercalado no parte el nombre.
  if (html && text.includes('<!--')) run(text, rel, maskHtml(text, { comments: false }));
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
const isVendor = (rel) => rel.startsWith('ar/vendor/');

/** Nombres de terceros en los archivos de texto de un directorio (dist-ro, dist, …). */
export function checkNamesInDir(dir, index = loadDeniedNames()) {
  const errors = [];
  let scanned = 0;
  for (const file of walk(dir)) {
    const rel = path.relative(dir, file).split(path.sep).join('/');
    if (!TEXT.test(file) || isVendor(rel)) continue;
    scanned++;
    for (const h of scanNames(fs.readFileSync(file, 'utf8'), rel, index, { html: /\.html$/i.test(file) })) {
      errors.push(`${h.cat} ${h.where} sha256:${h.hash}`);
    }
  }
  if (!scanned) errors.push(`falla cerrada: ningún archivo de texto que escanear en ${path.basename(dir) || dir}`);
  return errors;
}

/**
 * Sección «Prototipos de trayectoria» (#prototipos-carrera) en dist-ro/index.html:
 *   - existe y trae al menos MIN_CAREER_SHOTS capturas;
 *   - cada <img> con alt no vacío, ancho y alto, y src bajo /images/ro-prototipos/ que existe en dist-ro y no está vacío;
 *   - ningún enlace ni embed de Figma (NAVIGABLE_PROTOTYPES sigue vacío);
 *   - ninguna cifra sin fuente (92 %, Premio Microsoft, «en producción»).
 * Nunca imprime el alt ni el texto: solo la posición de la captura y la categoría.
 */
export const MIN_CAREER_SHOTS = 12;
export function checkCareerPrototypes(dist) {
  const errors = [];
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const start = html.indexOf('id="prototipos-carrera"');
  if (start < 0) return ['prototipos-carrera: falta la sección #prototipos-carrera'];
  const end = html.indexOf('</section>', start);
  const section = html.slice(start, end < 0 ? undefined : end);
  const imgs = [...section.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  if (imgs.length < MIN_CAREER_SHOTS) errors.push(`prototipos-carrera: ${imgs.length} capturas (mínimo ${MIN_CAREER_SHOTS})`);
  for (const [i, tag] of imgs.entries()) {
    const attr = (n) => tag.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
    if (!attr('alt')?.trim()) errors.push(`prototipos-carrera: captura ${i + 1} sin alt`);
    if (!(Number(attr('width')) > 1 && Number(attr('height')) > 1)) errors.push(`prototipos-carrera: captura ${i + 1} sin width/height`);
    const src = attr('src') ?? '';
    const rel = decodeURIComponent(src.split(/[?#]/)[0]).replace(/^\//, '');
    if (!rel.startsWith('images/ro-prototipos/') || !rel.endsWith('.webp')) errors.push(`prototipos-carrera: captura ${i + 1} fuera de images/ro-prototipos/*.webp`);
    else if (!fs.existsSync(path.join(dist, rel)) || fs.statSync(path.join(dist, rel)).size === 0) errors.push(`prototipos-carrera: captura ${i + 1} no existe en dist-ro`);
  }
  if (/figma\.com|<iframe\b/i.test(section)) errors.push('prototipos-carrera: enlace o embed de Figma en la sección');
  if (/\b92\s?%|premio\s+microsoft|microsoft\s+award|en\s+producci[oó]n|in\s+production/i.test(section)) errors.push('prototipos-carrera: cifra o afirmación sin fuente');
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
    const rel = path.relative(dist, file).split(path.sep).join('/');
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
  let errors;
  try {
    selfTest();
    loadDeniedNames(); // lista ausente, inválida o corta: lanza
    errors = namesOnly ? checkNamesInDir(dist) : [...checkDistRo(dist), ...checkCareerPrototypes(dist)];
  } catch (e) {
    console.error(`check-dist-ro: ERROR, falla cerrada: ${e.message}`);
    process.exit(1);
  }
  const label = path.relative(root, dist) || dist;
  if (errors.length) {
    console.error(`check-dist-ro${namesOnly ? ' --names-only' : ''}: ${errors.length} problema(s) en ${label}`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(
    namesOnly
      ? `check-dist-ro --names-only: ok (${label} sin nombres de terceros de la lista denegada)`
      : `check-dist-ro: ok (canonical ${RO_ORIGIN}, sin teléfonos, WhatsApp, correos fuera de lista ni nombres de terceros; prototipos de trayectoria con alt y sin Figma)`,
  );
}
