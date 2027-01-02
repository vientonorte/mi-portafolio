/* global console */
import fs from 'node:fs';
import path from 'node:path';

const CANONICAL = '<link rel="canonical" href="https://vientonorte.io/" />';
export const HOME_ALTERNATES = [
  '<link rel="alternate" hreflang="es" href="https://vientonorte.io/" />',
  '<link rel="alternate" hreflang="en" href="https://vientonorte.io/en/" />',
  '<link rel="alternate" hreflang="x-default" href="https://vientonorte.io/" />',
];

const TITLE = 'Technology for business · Viento Norte';
const DESCRIPTION =
  'UX consulting and agency for businesses in Chile. Review of one flow and websites for small businesses.';
const URL_EN = 'https://vientonorte.io/en/';

const VALUES = {
  'name=description': DESCRIPTION,
  'property=og:description': DESCRIPTION,
  'name=twitter:description': DESCRIPTION,
  'property=og:title': TITLE,
  'name=twitter:title': TITLE,
  'property=og:url': URL_EN,
  'name=twitter:url': URL_EN,
  'property=og:locale': 'en_US',
};

/** El mismo shell de la home, con idioma y metadatos del home en inglés. */
export function englishHomeHtml(html) {
  if (!html.includes(CANONICAL)) throw new Error('[en-home] falta el canonical de la home');
  if (!html.includes('<html lang="es">')) throw new Error('[en-home] falta <html lang="es">');

  let result = html
    .replace('<html lang="es">', '<html lang="en" data-vn-home-locale="en">')
    .replace(CANONICAL, () => ['<link rel="canonical" href="' + URL_EN + '" />', ...HOME_ALTERNATES].join('\n    '))
    .replace(/<title>[^<]*<\/title>/, '<title>' + TITLE + '</title>');

  result = result.replace(/<meta\b[^>]*>/gi, (tag) => {
    const match = tag.match(/\b(name|property)\s*=\s*"([^"]*)"/);
    if (!match) return tag;
    const value = VALUES[match[1] + '=' + match[2]];
    if (value === undefined) return tag;
    return tag.replace(/\bcontent\s*=\s*"[^"]*"/, () => 'content="' + value + '"');
  });

  return result
    .replace('<h1>Tecnología para empresas.</h1>', '<h1>Technology for business.</h1>')
    .replace(
      /(<div id="lcp-shell"[^>]*>[\s\S]*?<p class="section-header__description">)[\s\S]*?(<\/p>)/,
      (_, open, close) => open + 'Websites and digital products people understand, use, and that convert.' + close,
    );
}

export function publishEnglishHome(outDir) {
  const indexPath = path.join(outDir, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  const target = path.join(outDir, 'en', 'index.html');
  if (fs.existsSync(target)) throw new Error('[en-home] ' + target + ' ya existe');
  const english = englishHomeHtml(html);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, english, 'utf8');
  fs.writeFileSync(
    indexPath,
    html.replace(CANONICAL, () => [CANONICAL, ...HOME_ALTERNATES].join('\n    ')),
    'utf8',
  );
  console.log('[en-home] en/index.html');
}
