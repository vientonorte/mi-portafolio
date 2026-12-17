/**
 * Canonical de la ficha publicada en ro.vientonorte.io (build:ro).
 *
 * El shell sobre-mi/index.html y el SEOHead de la ficha nacen con el URL del apex
 * (https://vientonorte.io/sobre-mi/). En ro eso deja un canonical cruzado: ro apuntaría al apex
 * y el apex (cuando /sobre-mi/ redirija a ro) apuntaría de vuelta. Aquí se reescribe SOLO el
 * HTML de dist-ro; el apex no se toca. Este archivo no importa nada de src/ ni de vite.
 */
export const RO_ORIGIN = 'https://ro.vientonorte.io/';

/** https://vientonorte.io/sobre-mi, con o sin barra final, con o sin www, http o https. */
const APEX_SOBRE_MI = /https?:\/\/(?:www\.)?vientonorte\.io\/sobre-mi\/?(?![\w-])/gi;
/** Lo mismo con las barras escapadas dentro de JSON (https:\/\/vientonorte.io\/sobre-mi\/). */
const APEX_SOBRE_MI_ESCAPED = /https?:\\\/\\\/(?:www\.)?vientonorte\.io\\\/sobre-mi(?:\\\/)?(?![\w-])/gi;
/** href relativo a la ficha en el apex: /sobre-mi, /sobre-mi/, /sobre-mi/?x, /sobre-mi/#x */
const REL_SOBRE_MI = /(\bhref\s*=\s*)(["'])\/sobre-mi\/?(?=[?#"'])/gi;

const SELF_URL_KEYS = new Set(['url', '@id', 'mainEntityOfPage', 'item']);

function retargetJsonLd(node) {
  if (Array.isArray(node)) return node.map(retargetJsonLd);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = typeof v === 'string' && SELF_URL_KEYS.has(k) ? v.replace(APEX_SOBRE_MI, RO_ORIGIN) : retargetJsonLd(v);
    }
    return out;
  }
  return node;
}

/** Reescribe el URL propio de la ficha de apex/sobre-mi/ a ro. Devuelve el HTML nuevo. */
export function retargetRoHtml(html) {
  let out = html
    .replace(APEX_SOBRE_MI, RO_ORIGIN)
    .replace(APEX_SOBRE_MI_ESCAPED, RO_ORIGIN.replace(/\//g, '\\/'))
    .replace(REL_SOBRE_MI, (_m, attr, q) => `${attr}${q}${RO_ORIGIN}`);
  // JSON-LD: url / @id / mainEntityOfPage / item, por si el valor llega con otra forma.
  out = out.replace(/(<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
    try {
      const data = retargetJsonLd(JSON.parse(body));
      return `${open}\n${JSON.stringify(data, null, 2)}\n${close}`;
    } catch {
      return m;
    }
  });
  return out;
}

const tags = (html, re) => [...html.matchAll(re)].map((m) => m[0]);
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'))?.[1] ?? null;

/**
 * Lista de problemas de canonical en un HTML de ro (vacía = ok).
 * canonical (exactamente uno) = RO_ORIGIN; og:url y twitter:url, si existen, = RO_ORIGIN;
 * JSON-LD sin url/@id/item al apex /sobre-mi/; ningún apex /sobre-mi/ en el HTML.
 */
export function roCanonicalProblems(html) {
  const problems = [];
  const canon = tags(html, /<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>/gi);
  if (canon.length !== 1) problems.push(`canonical: ${canon.length} (se espera 1)`);
  for (const c of canon) if (attr(c, 'href') !== RO_ORIGIN) problems.push(`canonical no es ${RO_ORIGIN}`);
  for (const [label, re] of [
    ['og:url', /<meta\b[^>]*\bproperty\s*=\s*["']og:url["'][^>]*>/gi],
    ['twitter:url', /<meta\b[^>]*\bname\s*=\s*["']twitter:url["'][^>]*>/gi],
  ]) {
    for (const t of tags(html, re)) if (attr(t, 'content') !== RO_ORIGIN) problems.push(`${label} no es ${RO_ORIGIN}`);
  }
  if (new RegExp(APEX_SOBRE_MI.source, 'i').test(html) || new RegExp(APEX_SOBRE_MI_ESCAPED.source, 'i').test(html)) {
    problems.push('queda un URL de https://vientonorte.io/sobre-mi/ en el HTML');
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      JSON.parse(m[1]);
    } catch {
      problems.push('JSON-LD inválido');
    }
  }
  return problems;
}

export function assertRoCanonical(html, label = 'dist-ro/index.html') {
  const problems = roCanonicalProblems(html);
  if (problems.length) throw new Error(`[ro-canonical] ${label}: ${problems.join('; ')}`);
}
