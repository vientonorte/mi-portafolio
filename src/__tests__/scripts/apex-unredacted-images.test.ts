import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { checkPublic, checkTrees, defaultDirs, loadList } from "../../../scripts/check-apex-unredacted-images.mjs";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { scanDist } from "../../../scripts/check-dist-no-leaks.mjs";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const PUBLIC = resolve(__dirname, "../../../public");
const tmp: string[] = [];
afterEach(() => {
  while (tmp.length) rmSync(tmp.pop()!, { recursive: true, force: true });
});

function fakePublic(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "apex-pub-"));
  tmp.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const p = join(dir, rel);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body);
  }
  return dir;
}

describe("apex: sin originales sin redactar en public/", () => {
  it("la lista real tiene al menos 3 hashes sha256 válidos y únicos, sin contenido", () => {
    const { replaced } = loadList();
    expect(replaced.length).toBeGreaterThanOrEqual(3);
    expect(new Set(replaced.map((r: { sha256: string }) => r.sha256)).size).toBe(replaced.length);
    for (const r of replaced) {
      expect(Object.keys(r).sort()).toEqual(["id", "path", "sha256"]);
      expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("árbol real: ni public/ ni src/ ni dist/ (si existe) tienen el hash de un original, y las rutas existen", () => {
    const dirs = defaultDirs();
    expect(dirs.some((d: string) => d.endsWith("src"))).toBe(true);
    const { problems, scanned } = checkTrees(dirs, { publicDir: PUBLIC });
    expect(scanned).toBeGreaterThan(500);
    expect(problems).toEqual([]);
  });

  it("detecta un original aunque se copie con otro nombre o extensión", () => {
    const list = { min: 3, replaced: [
      { id: "X1", path: "a.png", sha256: sha("uno") },
      { id: "X2", path: "b.png", sha256: sha("dos") },
      { id: "X3", path: "c.png", sha256: sha("tres") },
    ] };
    const ok = fakePublic({ "a.png": "A", "b.png": "B", "c.png": "C" });
    expect(checkPublic(ok, list).problems).toEqual([]);
    const bad = fakePublic({ "a.png": "A", "b.png": "B", "c.png": "C", "otra/copia.webp": "dos" });
    expect(checkPublic(bad, list).problems).toEqual([`X2: original sin redactar en ${basename(bad)}/otra/copia.webp`]);
  });

  it("detecta un original en src/ (p. ej. un asset importado) o en un dist", () => {
    const list = { min: 3, replaced: [
      { id: "X1", path: "a.png", sha256: sha("uno") },
      { id: "X2", path: "b.png", sha256: sha("dos") },
      { id: "X3", path: "c.png", sha256: sha("tres") },
    ] };
    const root = fakePublic({ "public/a.png": "A", "public/b.png": "B", "public/c.png": "C", "src/assets/h.png": "tres", "dist/assets/x-1.png": "uno" });
    const r = checkTrees([join(root, "public"), join(root, "src"), join(root, "dist")], { publicDir: join(root, "public"), list });
    expect(r.problems).toEqual([
      "X3: original sin redactar en src/assets/h.png",
      "X1: original sin redactar en dist/assets/x-1.png",
    ]);
    expect(checkTrees([join(root, "public")], { publicDir: join(root, "public"), list }).problems).toEqual([]);
  });

  it("falla si falta la ruta redactada (404) o si la lista queda corta (falla cerrado)", () => {
    const list = { min: 3, replaced: [
      { id: "X1", path: "a.png", sha256: sha("uno") },
      { id: "X2", path: "b.png", sha256: sha("dos") },
      { id: "X3", path: "c.png", sha256: sha("tres") },
    ] };
    const missing = fakePublic({ "a.png": "A", "b.png": "B" });
    expect(checkPublic(missing, list).problems.join(" ")).toMatch(/X3: falta public\/c\.png/);
    const short = fakePublic({ "a.png": "A" });
    expect(checkPublic(short, { min: 3, replaced: [list.replaced[0]] }).problems.join(" ")).toMatch(/falla cerrado/);
    expect(checkPublic(short, { min: 3, replaced: [] }).problems.join(" ")).toMatch(/falla cerrado/);
  });

  it("falla cerrado cuando no se escaneó ningún archivo (carpeta vacía o inexistente)", () => {
    const list = { min: 3, replaced: [
      { id: "X1", path: "a.png", sha256: sha("uno") },
      { id: "X2", path: "b.png", sha256: sha("dos") },
      { id: "X3", path: "c.png", sha256: sha("tres") },
    ] };
    const empty = mkdtempSync(join(tmpdir(), "apex-empty-"));
    tmp.push(empty);
    const r = checkTrees([empty], { list });
    expect(r.scanned).toBe(0);
    expect(r.problems.join(" ")).toMatch(/0 archivos escaneados \(carpeta vacía\)/);
    expect(r.problems.join(" ")).toMatch(/0 archivos escaneados en total/);
    const gone = checkTrees([join(empty, "no-existe")], { list });
    expect(gone.problems.join(" ")).toMatch(/no existe/);
    expect(gone.problems.join(" ")).toMatch(/0 archivos escaneados en total/);
    expect(checkTrees([], { list }).problems.join(" ")).toMatch(/0 archivos escaneados en total/);
  });

  it("una carpeta vacía no tapa a otra con un original: ambos problemas salen", () => {
    const list = { min: 3, replaced: [
      { id: "X1", path: "a.png", sha256: sha("uno") },
      { id: "X2", path: "b.png", sha256: sha("dos") },
      { id: "X3", path: "c.png", sha256: sha("tres") },
    ] };
    const empty = mkdtempSync(join(tmpdir(), "apex-empty-"));
    tmp.push(empty);
    const full = fakePublic({ "a.png": "uno" });
    const r = checkTrees([full, empty], { list });
    expect(r.problems.some((p: string) => p.startsWith("X1: original sin redactar"))).toBe(true);
    expect(r.problems.some((p: string) => /carpeta vacía/.test(p))).toBe(true);
  });
});

describe("check-dist-no-leaks: dist vacío falla cerrado", () => {
  it("scanDist sobre una carpeta sin archivos devuelve un hallazgo; con archivos limpios, ninguno", () => {
    const empty = mkdtempSync(join(tmpdir(), "dist-empty-"));
    tmp.push(empty);
    const e = scanDist(empty);
    expect(e.files).toBe(0);
    expect(e.hits.join(" ")).toMatch(/0 archivos revisados/);
    const ok = fakePublic({ "index.html": "<p>hola</p>" });
    const c = scanDist(ok);
    expect(c.files).toBe(1);
    expect(c.hits).toEqual([]);
  });
});
