#!/usr/bin/env node
/* global process, console */
/**
 * El apex (vientonorte.io, `npm run build` → dist/) no publica archivos ni prototipos Figma de clientes (#402).
 * Solo ro (dist-ro/) los lleva, desde src/ro/navigable-prototypes.ro.ts. Falla si alguna key aparece en dist/.
 *   node scripts/qa-apex-no-client-figma.mjs [dist=dist]
 */
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'dist');
// Keys partidas para que este archivo no las contenga literal.
const KEYS = [
  ['MOhbYMwU', 'tCSZ8IuJxG41ho'], // SURA · proto RIA
  ['lrMqvUER', 'ZjDwTwZpQRBSC5'], // Claro · Tienda 2021
  ['D39xjsA7', 'ObbhntcDEyPWQG'], // Claro · Portal comercial
  ['xqCj0eIo', 'cn9cG6pbPKu6Vy'], // AVEM · proto
].map(([a, b]) => a + b);

if (!fs.existsSync(dist)) {
  console.error(`qa-apex-no-client-figma: no existe ${dist} (corre npm run build antes)`);
  process.exit(1);
}
const hits = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const f = path.join(dir, name);
    if (fs.statSync(f).isDirectory()) walk(f);
    else if (/\.(js|mjs|css|html|json|txt|xml|map)$/.test(name)) {
      const body = fs.readFileSync(f, 'utf8');
      for (const k of KEYS) if (body.includes(k)) hits.push(`${path.relative(dist, f)} · ${k.slice(0, 6)}…`);
    }
  }
})(dist);
if (hits.length) {
  console.error(`❌ dist con keys Figma de clientes (${hits.length}):\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`✅ ${path.basename(dist)}/ sin keys Figma de clientes (${KEYS.length} comprobadas)`);
