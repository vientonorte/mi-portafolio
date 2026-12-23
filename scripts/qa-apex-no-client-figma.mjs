#!/usr/bin/env node
/* global process, console */
/**
 * El apex (vientonorte.io, `npm run build` → dist/) no publica archivos ni prototipos Figma de clientes.
 * Solo ro (dist-ro/) los lleva, desde src/ro/navigable-prototypes.ro.ts.
 *   node scripts/qa-apex-no-client-figma.mjs [dist=dist]
 */
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'dist');
// Keys partidas para que este archivo no las contenga literal.
const KEYS = [
  ['MOhbYMwU', 'tCSZ8IuJxG41ho'],
  ['lrMqvUER', 'ZjDwTwZpQRBSC5'],
  ['D39xjsA7', 'ObbhntcDEyPWQG'],
  ['xqCj0eIo', 'cn9cG6pbPKu6Vy'],
  ['APn3mOxo', 'PNYpdmzy5McknV'],
  ['hdIHkcS0', 'NX9UFua6tDWUaj'],
  ['OgKa9iet', 'wkcNl2PjqeExSP'],
  ['yhwluC3Q', 'Uir9hpbCzRG5k5'],
].map(([a, b]) => a + b);

if (!fs.existsSync(dist)) {
  console.error(`qa-apex-no-client-figma: no existe ${dist} (corre npm run build antes)`);
  process.exit(1);
}
const hits = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    if (fs.statSync(file).isDirectory()) walk(file);
    else if (/\.(js|mjs|css|html|json|txt|xml|map)$/.test(name)) {
      const body = fs.readFileSync(file, 'utf8');
      for (const key of KEYS) if (body.includes(key)) hits.push(`${path.relative(dist, file)} · ${key.slice(0, 6)}…`);
    }
  }
})(dist);
if (hits.length) {
  console.error(`❌ dist con keys Figma de clientes (${hits.length}):\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`✅ ${path.basename(dist)}/ sin keys Figma de clientes (${KEYS.length} comprobadas)`);
