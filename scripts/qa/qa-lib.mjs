/* global process, console, URL */
/**
 * Utilidades compartidas del QA automático (Sprint 5 · ci/qa-automation).
 * Sin dependencias nuevas: solo node:* y playwright (ya en devDependencies).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const ORIGIN = 'https://vientonorte.io';

/** Rutas clave (Lighthouse, capturas). Mantener alineado con .lighthouserc.json. */
export const KEY_ROUTES = ['/', '/servicios/', '/campo/', '/privacidad/', '/sobre-mi/'];

/**
 * Trackers que nunca deben recibir tráfico real desde QA: Google (GTM, GA4, Ads, DoubleClick) y Umami.
 * Se interceptan y se abortan localmente; el intento queda registrado para las aserciones.
 */
export const TRACKER_RE =
  /^https?:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|googleadservices\.com|googlesyndication\.com|doubleclick\.net|umami\.is|umami\.dev)(:\d+)?\//i;

/** El backend de leads nunca se toca desde QA (ni local ni en vivo). */
export const LEADS_RE = /\/api\/leads\b/i;

/** Rutas del sitemap (paths, p. ej. «/campo/»). Prefiere dist/sitemap.xml (build) y cae a public/. */
export function sitemapPaths(cwd = process.cwd()) {
  const candidates = [join(cwd, 'dist/sitemap.xml'), join(cwd, 'public/sitemap.xml')];
  const file = candidates.find((f) => existsSync(f));
  if (!file) throw new Error('No encuentro dist/sitemap.xml ni public/sitemap.xml');
  const xml = readFileSync(file, 'utf8');
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  return [...new Set(locs.map((l) => (l.startsWith(ORIGIN) ? l.slice(ORIGIN.length) || '/' : null)).filter(Boolean))];
}

/** Base local obligatoria: estos scripts nunca corren contra producción salvo que lo digan explícito. */
export function localBase(argv = process.argv.slice(2), fallback = 'http://127.0.0.1:4173') {
  const base = (argv.find((a) => !a.startsWith('--')) || fallback).replace(/\/$/, '');
  const host = new URL(base).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host)) {
    console.error(`Solo build local (127.0.0.1 / localhost). Recibí ${host}.`);
    process.exit(2);
  }
  return base;
}

/** Resultado por script en $QA_RESULTS_DIR/<name>.json (lo lee scripts/qa/qa-report.mjs). */
export function writeResult(name, data) {
  const dir = process.env.QA_RESULTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ name, ...data }, null, 2));
}

export function makeRecorder() {
  const results = [];
  return {
    results,
    record(label, ok, detail = '') {
      results.push({ label, ok: Boolean(ok), detail: String(detail).slice(0, 300) });
      console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` — ${detail}` : ''}`);
    },
    summary() {
      const failed = results.filter((r) => !r.ok);
      console.log(`\n---\nTotal: ${results.length} | OK: ${results.length - failed.length} | FAIL: ${failed.length}\n`);
      return { total: results.length, failed: failed.length };
    },
  };
}
