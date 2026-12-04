import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Condiciones TL (#418) para el liquid glass: una utilidad, nunca detrás de texto/CTA, solo hover/focus-visible. */
const CSS = readFileSync(join(process.cwd(), "src/styles/glass.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (sel: string) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return CSS.match(new RegExp(`(^|\\n)${esc}\\s*\\{[\\s\\S]*?\\n\\}`))?.[0] ?? "";
};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? (f === "__tests__" ? [] : walk(p)) : [p];
  });
}

describe("liquid glass: utilidad acotada (.vn-glass)", () => {
  it("el área de contenido de la card es --card sólido (sin translucidez ni blur detrás del texto)", () => {
    const base = rule(".vn-glass");
    expect(base).toMatch(/background-color:\s*var\(--card\);/);
    expect(base).not.toMatch(/backdrop-filter|transparent/);
    // backdrop-filter solo en el canto decorativo ::before, que está enmascarado al anillo.
    const filters = [...CSS.matchAll(/([^{}]+)\{[^{}]*?\bbackdrop-filter:/g)].map((m) => m[1].trim());
    expect(filters.every((s) => s.endsWith(".vn-glass::before"))).toBe(true);
    expect(CSS).toMatch(/mask:\s*\n\s*linear-gradient\(#000 0 0\) content-box exclude/);
  });

  it("interacción solo en :hover y :focus-visible (sin :active, :focus-within ni reveal)", () => {
    expect(CSS).not.toMatch(/:active|:focus-within|data-vn-reveal|vn-press/);
    const states = [...CSS.matchAll(/\.vn-glass(:[a-z-]+(?:\([^)]*\))?)/g)].map((m) => m[1]);
    for (const s of states) expect([":hover", ":has(:focus-visible)"]).toContain(s);
  });

  it("prefers-reduced-motion apaga transform, transición y brillo", () => {
    const rm = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(rm).toMatch(/transition:\s*none/);
    expect(rm).toMatch(/transform:\s*none/);
    expect(rm).toMatch(/display:\s*none/);
  });

  it("un solo punto de definición: ningún componente redefine el vidrio por su cuenta", () => {
    const offenders = walk(join(process.cwd(), "src"))
      .filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith("styles/glass.css") && !f.endsWith("ui/glass.tsx"))
      .filter((f) => /vn-glass|--vn-glass-/.test(readFileSync(f, "utf8")) && !/GlassCard|GLASS_CLASS/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
