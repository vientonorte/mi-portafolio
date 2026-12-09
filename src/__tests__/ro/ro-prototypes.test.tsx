import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/lib/LanguageContext";

// El build de ro resuelve `data/navigable-prototypes` a src/ro/navigable-prototypes.ro.ts (vite.ro.config.ts).
vi.mock("@/data/navigable-prototypes", async () => await import("../../ro/navigable-prototypes.ro"));

import { NAVIGABLE_PROTOTYPES as RO_LIST, RO_PROTOTYPES } from "@/ro/navigable-prototypes.ro";
import { NavigablePrototypes } from "@/components/organisms/NavigablePrototypes";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SLUGS = ["sura-ria", "claro-tienda", "claro-portal", "valuesite-avem"];
const FORBIDDEN = /\b92\s?%|premio|award|microsoft|en producción|in production|[-–]\s?40\s?%|\+58/i;

describe("prototipos navegables de ro", () => {
  it("la lista de ro NO está vacía y son exactamente los 4 de siempre", () => {
    expect(RO_LIST.length).toBeGreaterThan(0);
    expect(RO_LIST.map((p) => p.id)).toEqual(SLUGS);
    expect(RO_PROTOTYPES).toHaveLength(RO_LIST.length);
  });

  it("solo figma.com (proto/design), sin token t=, sin bypass; títulos es/en", () => {
    for (const p of RO_LIST) {
      const u = new URL(p.url);
      expect(u.protocol, p.id).toBe("https:");
      expect(u.hostname, p.id).toBe("www.figma.com");
      expect(u.pathname, p.id).toMatch(/^\/(proto|design)\//);
      for (const k of ["t", "share", "bypass", "token", "hide-ui"]) expect(u.searchParams.has(k), `${p.id}:${k}`).toBe(false);
      expect(p.title.es.length, p.id).toBeGreaterThan(3);
      expect(p.title.en.length, p.id).toBeGreaterThan(3);
    }
  });

  it("canon: Claro va vía Havas; sin cifras, premios ni «en producción»", () => {
    for (const p of RO_LIST.filter((x) => x.id.startsWith("claro"))) expect(p.client).toMatch(/Havas/);
    expect(RO_LIST.find((p) => p.id === "valuesite-avem")?.client).toMatch(/Valuesite/);
    for (const p of RO_LIST) expect(`${p.client} ${p.title.es} ${p.title.en}`).not.toMatch(FORBIDDEN);
  });

  it("ningún archivo de src importa la lista de ro salvo el test y el propio módulo (solo vite.ro.config.ts)", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const f = join(dir, name);
        if (statSync(f).isDirectory()) walk(f);
        else if (/\.(ts|tsx)$/.test(name) && !f.includes("__tests__") && !name.startsWith("navigable-prototypes.ro")) {
          if (/navigable-prototypes\.ro/.test(readFileSync(f, "utf8"))) hits.push(relative(process.cwd(), f));
        }
      }
    };
    walk(join(process.cwd(), "src"));
    expect(hits).toEqual([]);
  });

  it("la sección se pinta con los 4 links, encuadrada como experiencia de Rö", () => {
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider>
          <NavigablePrototypes />
        </LanguageProvider>
      </MemoryRouter>,
    );
    const links = container.querySelectorAll("a[data-prototype-id]");
    expect(Array.from(links).map((a) => a.getAttribute("data-prototype-id"))).toEqual(SLUGS);
    for (const a of Array.from(links)) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toMatch(/noopener/);
    }
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText(/Experiencia de Rö antes de Viento Norte/i)).toBeTruthy();
  });
});
