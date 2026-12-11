#!/usr/bin/env node
/* global process, console, URL */
/**
 * QA · enlaces internos rotos en el build local (dist/). Sin red ni navegador.
 *   node scripts/qa-links.mjs [distDir]
 * Revisa href/src/srcset de cada dist/**\/*.html que apunten al propio sitio (relativos, «/…» o
 * https://vientonorte.io/…) y exige que el destino exista en dist (archivo, carpeta/index.html o .html).
 * Rutas HashRouter («/#/…») apuntan al shell «/», que debe existir.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ORIGIN, writeResult } from './qa/qa-lib.mjs';

const DIST = process.argv[2] || 'dist';
if (!existsSync(join(DIST, 'index.html'))) {
  console.error(`No hay build en ${DIST}/ (falta index.html). Corre npm run build primero.`);
  process.exit(2);
}

/** Paths que se publican fuera de este repo o los arma el deploy (no están en dist/). */
const EXTERNAL_PREFIXES = ['/qa/', '/mi-portafolio/', '/poc/', '/cdn-cgi/'];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

const ATTR_RE = /<(a|link|img|script|source|iframe|video|audio)\b([^>]*)>/gi;
function refsOf(html) {
  const refs = [];
  for (const m of html.matchAll(ATTR_RE)) {
    const [, tag, attrs] = m;
    const rel = (attrs.match(/\brel\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
    if (tag.toLowerCase() === 'link' && /preconnect|dns-prefetch/i.test(rel)) continue;
    for (const a of attrs.matchAll(/\b(href|src)\s*=\s*["']([^"']*)["']/gi)) refs.push(a[2]);
    const srcset = (attrs.match(/\bsrcset\s*=\s*["']([^"']*)["']/i) || [])[1];
    if (srcset) for (const part of srcset.split(',')) refs.push(part.trim().split(/\s+/)[0]);
  }
  return refs;
}

function toSitePath(ref, pageUrl) {
  const raw = ref.trim();
  if (!raw || raw.startsWith('#')) return null;
  if (/^(mailto|tel|javascript|data|blob|sms|whatsapp):/i.test(raw)) return null;
  if (/[{}$]/.test(raw)) return null; // plantillas sin resolver: las cubre check-dist-no-placeholders
  let url;
  try {
    url = new URL(raw, pageUrl);
  } catch {
    return { bad: raw };
  }
  if (url.origin !== ORIGIN) return null; // externo o subdominio: fuera de alcance
  let path = decodeURIComponent(url.pathname);
  if (EXTERNAL_PREFIXES.some((p) => path.startsWith(p))) return null;
  return { path };
}

function existsInDist(path) {
  const clean = path.replace(/^\/+/, '');
  const candidates = path.endsWith('/')
    ? [join(DIST, clean, 'index.html')]
    : [join(DIST, clean), join(DIST, clean, 'index.html'), join(DIST, `${clean}.html`)];
  return candidates.some((c) => existsSync(c) && statSync(c).isFile());
}

const files = walk(DIST);
const broken = [];
let checked = 0;
for (const file of files) {
  const rel = relative(DIST, file).split(sep).join('/');
  const pageUrl = `${ORIGIN}/${rel.replace(/index\.html$/, '')}`;
  const html = readFileSync(file, 'utf8');
  for (const ref of refsOf(html)) {
    const target = toSitePath(ref, pageUrl);
    if (!target) continue;
    checked++;
    if (target.bad || !existsInDist(target.path)) broken.push({ page: `/${rel}`, ref: ref.slice(0, 200) });
  }
}

const uniq = [...new Map(broken.map((b) => [`${b.page}|${b.ref}`, b])).values()];
for (const b of uniq) console.log(`❌ ${b.page} → ${b.ref}`);
console.log(`\nqa-links: ${files.length} HTML, ${checked} enlaces internos revisados, ${uniq.length} rotos.`);
writeResult('links', { ok: uniq.length === 0, pages: files.length, checked, broken: uniq.slice(0, 50) });
process.exit(uniq.length ? 1 : 0);
