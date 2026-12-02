#!/usr/bin/env node
// El apex copia public/ completo. Falla si algún archivo de public/ (cualquier nombre, cualquier extensión)
// tiene el sha256 de un original sin redactar, y si falta alguna de las rutas que ahora llevan la versión redactada
// (para no dejar 404). La lista guarda solo hashes. Falla cerrado si la lista queda por debajo del mínimo.
// Uso: node scripts/check-apex-unredacted-images.mjs [publicDir]
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIST = join(HERE, "apex-unredacted-image-sha256.json");

export function loadList(file = LIST) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  const replaced = Array.isArray(data.replaced) ? data.replaced : [];
  const min = Number.isInteger(data.min) ? data.min : 3;
  return { replaced, min: Math.max(min, 3) };
}

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** @returns {{ problems: string[], scanned: number }} */
export function checkPublic(publicDir, list = loadList()) {
  const problems = [];
  const { replaced, min } = list;
  if (replaced.length < min) problems.push(`lista con ${replaced.length} entradas (mínimo ${min}): falla cerrado`);
  for (const r of replaced) {
    if (!/^[0-9a-f]{64}$/.test(r.sha256 ?? "")) problems.push(`${r.id}: hash inválido`);
  }
  if (!existsSync(publicDir)) return { problems: [...problems, `no existe ${publicDir}`], scanned: 0 };
  const bad = new Map(replaced.map((r) => [r.sha256, r.id]));
  const files = walk(publicDir);
  for (const f of files) {
    const id = bad.get(sha256File(f));
    if (id) problems.push(`${id}: original sin redactar en public/${relative(publicDir, f).split("\\").join("/")}`);
  }
  for (const r of replaced) {
    if (r.path && !existsSync(join(publicDir, r.path))) problems.push(`${r.id}: falta public/${r.path} (daría 404)`);
  }
  return { problems, scanned: files.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const publicDir = resolve(process.argv[2] ?? join(HERE, "..", "public"));
  const { problems, scanned } = checkPublic(publicDir);
  if (problems.length) {
    console.error("check-apex-unredacted-images: FALLA\n" + problems.map((p) => ` - ${p}`).join("\n"));
    process.exit(1);
  }
  console.log(`check-apex-unredacted-images: ok (${scanned} archivos de public/, ${loadList().replaced.length} hashes antiguos ausentes)`);
}
