import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as surfaces from "@/lib/admin-surfaces";

const robots = readFileSync(resolve(process.cwd(), "public/robots.txt"), "utf8");
const adminHub = readFileSync(resolve(process.cwd(), "src/pages/AdminHub.tsx"), "utf8");
const adminSurfaces = readFileSync(resolve(process.cwd(), "src/lib/admin-surfaces.ts"), "utf8");

describe("admin surfaces", () => {
  it("keeps admin noIndex and robots Disallow; no iframe in hub", () => {
    expect(robots).toContain("Disallow: /admin");
    // Canon 2026-09-27: sin líneas /#/ (el fragmento no llega al servidor).
    expect(robots).not.toContain("Disallow: /#/");
    expect(adminHub).toContain("noIndex");
    expect(adminHub).not.toContain("iframe");
  });

  it("no longer references finanzas.vientonorte.io (Finanzas VN deprecado por Rö 16-dic)", () => {
    expect(adminSurfaces).not.toContain("finanzas.vientonorte.io");
    expect(adminHub).not.toContain("finanzas");
    expect("fetchFinanzasSurface" in surfaces).toBe(false);
  });
});
