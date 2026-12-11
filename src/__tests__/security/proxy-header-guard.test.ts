import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * #433 (TL D1/D2): PROXY_HEADER no debe llegar al navegador.
 * - frontend/vite.config.ts no puede definir `process.env.PROXY_HEADER` (Vite lo inlinea en el bundle).
 * - El shim no puede tener un literal tipo secreto ni enviar X-App-Proxy; el header lo agrega
 *   el dev server de Vite desde Node.
 * El test nunca lee ni imprime el valor.
 */
const root = process.cwd();
const viteConfig = readFileSync(resolve(root, "frontend/vite.config.ts"), "utf8");
const shim = readFileSync(resolve(root, "frontend/vertex-ai-proxy-interceptor.js"), "utf8");

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("PROXY_HEADER no llega al bundle del frontend (#433)", () => {
  it("vite.config.ts no define process.env.PROXY_HEADER", () => {
    const code = stripComments(viteConfig);
    expect(code).not.toMatch(/["'`]process\.env\.PROXY_HEADER["'`]\s*:/);
    expect(code).not.toMatch(/define\s*:\s*\{[^}]*PROXY_HEADER/);
  });

  it("el shim no envía X-App-Proxy", () => {
    expect(stripComments(shim)).not.toMatch(/x-app-proxy/i);
  });

  it("el shim no tiene un literal tipo secreto", () => {
    const literals = stripComments(shim).match(/["'`][A-Za-z0-9_-]{24,}["'`]/g) ?? [];
    expect(literals.length).toBe(0);
  });

  it("el dev server de Vite agrega X-App-Proxy en /api-proxy y /ws-proxy", () => {
    const code = stripComments(viteConfig);
    expect(code).toMatch(/["']\/api-proxy["']\s*:\s*\{[^}]*headers\s*:\s*\{\s*["']X-App-Proxy["']\s*:\s*proxyHeader/);
    expect(code).toMatch(/proxyReqWs[\s\S]*setHeader\(\s*["']X-App-Proxy["']\s*,\s*proxyHeader\s*\)/);
  });
});
