import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error — módulo .mjs sin tipos (script de QA)
import { checkPublic, loadList } from "../../../scripts/check-apex-unredacted-images.mjs";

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

  it("public/ real: ningún archivo (con cualquier nombre) tiene el hash de un original, y las rutas existen", () => {
    const { problems, scanned } = checkPublic(PUBLIC);
    expect(scanned).toBeGreaterThan(100);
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
    expect(checkPublic(bad, list).problems).toEqual(["X2: original sin redactar en public/otra/copia.webp"]);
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
});
