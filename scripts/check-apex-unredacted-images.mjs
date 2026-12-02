#!/usr/bin/env node
// El apex copia public/ completo y empaqueta lo que importa desde src/. Falla si algún archivo de public/, de src/ o de
// un dist (cualquier nombre, cualquier extensión) tiene el sha256 de un original sin redactar, y si falta alguna de las
// rutas de public/ que ahora llevan la versión redactada (para no dejar 404). La lista guarda solo hashes. Falla cerrado
// si la lista queda por debajo del mínimo y si una carpeta a escanear no existe o está vacía (scanned === 0).
// Uso: node scripts/check-apex-unredacted-images.mjs [dir ...]   (sin args: public/, src/ y dist/ o dist-ro/ si existen)
// En CI el paso «Anonimización — dist sin tokens denegados» (check-dist-no-leaks.mjs) lo ejecuta sobre dist.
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

const SKIP = new Set([".git", "node_modules"]);

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/**
 * @param {string[]} dirs carpetas a escanear (cada una debe existir)
 * @param {{ publicDir?: string, list?: ReturnType<typeof loadList> }} [opts] publicDir: si se pasa, exige las rutas redactadas ahí
 * @returns {{ problems: string[], scanned: number }}
 */
export function checkTrees(dirs, { publicDir, list = loadList() } = {}) {
  const problems = [];
  const { replaced, min } = list;
  if (replaced.length < min) problems.push(`lista con ${replaced.length} entradas (mínimo ${min}): falla cerrado`);
  for (const r of replaced) {
    if (!/^[0-9a-f]{64}$/.test(r.sha256 ?? "")) problems.push(`${r.id}: hash inválido`);
  }
  const bad = new Map(replaced.map((r) => [r.sha256, r.id]));
  let scanned = 0;
  for (const dir of dirs) {
    if (!existsSync(dir)) {
      problems.push(`no existe ${dir}`);
      continue;
    }
    const base = dirname(resolve(dir));
    const files = walk(dir);
    // Una carpeta vacía no demuestra nada: falla cerrado (p. ej. un dist que no se generó).
    if (files.length === 0) problems.push(`${relative(base, resolve(dir)) || dir}: 0 archivos escaneados (carpeta vacía)`);
    for (const f of files) {
      scanned += 1;
      const id = bad.get(sha256File(f));
      if (id) problems.push(`${id}: original sin redactar en ${relative(base, f).split("\\").join("/")}`);
    }
  }
  if (scanned === 0) problems.push("0 archivos escaneados en total: falla cerrado");
  if (publicDir) {
    for (const r of replaced) {
      if (r.path && !existsSync(join(publicDir, r.path))) problems.push(`${r.id}: falta public/${r.path} (daría 404)`);
    }
  }
  return { problems, scanned };
}

/** Compat: solo public/. */
export function checkPublic(publicDir, list = loadList()) {
  return checkTrees([publicDir], { publicDir, list });
}

export function defaultDirs(repoRoot = join(HERE, "..")) {
  const dirs = [join(repoRoot, "public"), join(repoRoot, "src")];
  for (const d of ["dist", "dist-ro"]) if (existsSync(join(repoRoot, d))) dirs.push(join(repoRoot, d));
  return dirs;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).map((a) => resolve(a));
  const dirs = args.length ? args : defaultDirs();
  const publicDir = dirs.find((d) => d.endsWith(`${"/"}public`) || d.endsWith("\\public"));
  const { problems, scanned } = checkTrees(dirs, { publicDir });
  if (problems.length) {
    console.error("check-apex-unredacted-images: FALLA\n" + problems.map((p) => ` - ${p}`).join("\n"));
    process.exit(1);
  }
  console.log(`check-apex-unredacted-images: ok (${scanned} archivos en ${dirs.length} carpetas, ${loadList().replaced.length} hashes antiguos ausentes)`);
}
