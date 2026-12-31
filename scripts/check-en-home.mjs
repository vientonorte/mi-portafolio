/* global process, console */
// Comprueba el build: /en/ y las demás rutas EN existen con su idioma y canonical.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const dist = path.resolve(process.argv[2] || 'dist');
const pages = [
  ['/', 'es'],
  ['/en/', 'en'],
  ['/en/servicios/', 'en'],
  ['/en/campo/', 'en'],
];

for (const [route, lang] of pages) {
  const file = path.join(dist, route.slice(1), 'index.html');
  assert.ok(fs.existsSync(file), route + ' no existe: el hosting respondería 404');
  const html = fs.readFileSync(file, 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(html, new RegExp('<html\\b[^>]*\\blang="' + lang + '"'));
  const canonical = [...head.matchAll(/<link\b[^>]*\brel="canonical"[^>]*>/g)].map((m) => m[0].match(/href="([^"]+)"/)?.[1]);
  assert.deepEqual(canonical, ['https://vientonorte.io' + route], route + ' canonical');
  if (route === '/' || route === '/en/') {
    const alternates = [...head.matchAll(/<link\b[^>]*\bhreflang="([^"]+)"[^>]*\bhref="([^"]+)"[^>]*>/g)].map(
      (m) => [m[1], m[2]],
    );
    assert.deepEqual(alternates, [
      ['es', 'https://vientonorte.io/'],
      ['en', 'https://vientonorte.io/en/'],
      ['x-default', 'https://vientonorte.io/'],
    ]);
  }
  console.log('✓ ' + route + ' (' + lang + ')');
}
