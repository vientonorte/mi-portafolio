import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Hackdr (#421, criterio b): /sw.js se salta la interceptación de rutas de Playwright y sirve
 * chunks vivos. Todo contexto de los scripts e2e-*, qa-* debe abrirse con serviceWorkers: 'block'.
 */
describe("scripts e2e/qa de Playwright", () => {
  const dir = join(process.cwd(), "scripts");
  const files = readdirSync(dir).filter((f) => /^(e2e|qa)-.*\.mjs$/.test(f));

  it.each(files)("%s: cada newContext bloquea service workers", (file) => {
    const src = readFileSync(join(dir, file), "utf8");
    const offenders: number[] = [];
    let at = src.indexOf("newContext(");
    while (at !== -1) {
      const call = src.slice(at, at + 400); // ventana: los argumentos pueden tener llaves anidadas
      if (!/serviceWorkers:\s*['"]block['"]/.test(call)) offenders.push(src.slice(0, at).split("\n").length);
      at = src.indexOf("newContext(", at + 1);
    }
    expect(offenders, `líneas sin bloqueo en ${file}`).toEqual([]);
  });
});
