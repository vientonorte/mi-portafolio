#!/usr/bin/env node
/* global process, console, fetch */
/**
 * Reporte de QA automático en el PR: un único comentario identificado por `<!-- vn-qa-report -->`,
 * creado la primera vez y actualizado en cada corrida.
 *   QA_RESULTS_DIR=qa-results node scripts/qa/qa-report.mjs [--dry-run]
 *
 * Seguridad (Sprint 5, restricción 4):
 *  - Corre en `pull_request` (nunca `pull_request_target`), con GITHUB_TOKEN de permisos mínimos.
 *  - Del evento solo se leen números/SHA (`pull_request.number`, `pull_request.head.sha`) y en Node, nunca en shell.
 *  - El cuerpo del comentario solo contiene resultados de nuestros scripts; ningún texto del PR (título,
 *    cuerpo, rama, autor) se copia al comentario.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MARKER = '<!-- vn-qa-report -->';
const DRY = process.argv.includes('--dry-run');
const DIR = process.env.QA_RESULTS_DIR || 'qa-results';

const safe = (s) => String(s ?? '').replace(/[`<>|\r\n]/g, ' ').slice(0, 160);
const icon = (ok) => (ok ? '✅' : '❌');

function load() {
  if (!existsSync(DIR)) return {};
  const out = {};
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.json'))) {
    try {
      const data = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
      out[data.name || f.replace(/\.json$/, '')] = data;
    } catch {
      out[f] = { ok: false, error: 'JSON ilegible' };
    }
  }
  return out;
}

function failedItems(r) {
  return (r.results || []).filter((x) => !x.ok).slice(0, 10).map((x) => `  - ${safe(x.label)}${x.detail ? ` — ${safe(x.detail)}` : ''}`);
}

export function render(results, { sha = '', runUrl = '' } = {}) {
  const rows = [];
  const details = [];
  const links = results.links;
  if (links) {
    rows.push(`| Enlaces internos (dist) | ${icon(links.ok)} | ${links.checked ?? 0} revisados en ${links.pages ?? 0} HTML · ${links.broken?.length ?? 0} rotos |`);
    if (!links.ok) details.push('**Enlaces rotos**', ...(links.broken || []).slice(0, 15).map((b) => `  - ${safe(b.page)} → ${safe(b.ref)}`));
  } else rows.push('| Enlaces internos (dist) | ⚠️ | sin resultado |');
  const axe = results.axe;
  if (axe) {
    rows.push(`| axe WCAG A/AA · rutas del sitemap | ${icon(axe.ok)} | ${axe.routes ?? 0} rutas · ${axe.blocking ?? 0} bloqueantes · ${axe.warnings ?? 0} avisos · ${axe.known ?? 0} deuda conocida (baseline) |`);
    const bad = (axe.report || []).filter((r) => r.error || r.blocking?.length);
    if (bad.length) {
      details.push('**axe · violaciones nuevas**');
      for (const r of bad.slice(0, 15)) {
        if (r.error) details.push(`  - ${safe(r.path)} — no cargó: ${safe(r.error)}`);
        for (const v of r.blocking || []) details.push(`  - ${safe(r.path)} · [${safe(v.impact)}] ${safe(v.id)} (${v.nodes}) — ${safe(v.help)}`);
      }
    }
    if (axe.stale?.length) details.push('**axe · baseline para limpiar** (ya no aparecen)', ...axe.stale.slice(0, 15).map((s) => `  - ${safe(s)}`));
  } else rows.push('| axe WCAG A/AA · rutas del sitemap | ⚠️ | sin resultado |');
  const visual = results.visual;
  if (visual) {
    rows.push(`| Capturas 1280 / 390 px | ${icon(visual.ok)} | ${visual.shots ?? 0} capturas · artifact \`qa-visual\` (7 días) |`);
    if (!visual.ok) details.push('**Capturas**', ...failedItems(visual));
  } else rows.push('| Capturas 1280 / 390 px | ⚠️ | sin resultado |');

  const allOk = [links, axe, visual].every((r) => r && r.ok);
  return [
    MARKER,
    `## ${allOk ? '✅' : '❌'} QA automático`,
    '',
    sha ? `Commit \`${safe(sha).slice(0, 12)}\`${runUrl ? ` · [corrida](${runUrl})` : ''}` : '',
    '',
    '| Check | Estado | Detalle |',
    '|---|---|---|',
    ...rows,
    '',
    ...(details.length ? [...details, ''] : []),
    '_Consentimiento a nivel de red (Chromium/WebKit/Firefox) y e2e de GTM: job «QA consentimiento (red aislada)» de CI. Lighthouse de las 5 rutas clave: workflow «Lighthouse CI» (artifact 7 días)._',
    '_Sin tráfico real a Google/Ads/Umami: todo se intercepta y aborta en Playwright._',
  ].join('\n');
}

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${init.method || 'GET'} ${path} → ${res.status}`);
  return res.status === 204 ? null : res.json();
}

async function main() {
  const event = process.env.GITHUB_EVENT_PATH && existsSync(process.env.GITHUB_EVENT_PATH)
    ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
    : {};
  const number = Number(event.pull_request?.number);
  const sha = /^[0-9a-f]{40}$/.test(event.pull_request?.head?.sha || '') ? event.pull_request.head.sha : (process.env.GITHUB_SHA || '');
  const repo = process.env.GITHUB_REPOSITORY || '';
  const runUrl = process.env.GITHUB_RUN_ID && /^[\w.-]+\/[\w.-]+$/.test(repo)
    ? `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : '';
  const body = render(load(), { sha, runUrl });
  if (DRY || !process.env.GITHUB_TOKEN || !Number.isInteger(number) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    console.log(body);
    if (!DRY) console.log('\n(sin token/PR: solo se imprime el reporte)');
    return;
  }
  // Busca el comentario con el marcador (paginado) y lo actualiza; si no existe, lo crea.
  let existing = null;
  for (let page = 1; page <= 10 && !existing; page++) {
    const list = await gh(`/repos/${repo}/issues/${number}/comments?per_page=100&page=${page}`);
    existing = list.find((c) => typeof c.body === 'string' && c.body.startsWith(MARKER) && c.user?.type === 'Bot');
    if (list.length < 100) break;
  }
  if (existing) {
    await gh(`/repos/${repo}/issues/comments/${existing.id}`, { method: 'PATCH', body: JSON.stringify({ body }) });
    console.log(`Comentario QA actualizado (#${existing.id}).`);
  } else {
    const created = await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
    console.log(`Comentario QA creado (#${created.id}).`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // Un PR desde fork recibe un token de solo lectura: el reporte no se puede publicar, pero los checks sí cuentan.
    console.error(`No pude publicar el comentario: ${err.message}`);
    process.exit(process.env.QA_REPORT_STRICT === '1' ? 1 : 0);
  });
}
