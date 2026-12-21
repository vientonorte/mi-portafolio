import React from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/lib/LanguageContext";

vi.mock("@/data/navigable-prototypes", async () => await import("../../ro/navigable-prototypes.ro"));

import { About } from "@/components/organisms/About";
import { RO_PROTOTYPES } from "@/ro/navigable-prototypes.ro";

const SLUGS = ["sura-ria", "claro-tienda", "claro-portal", "valuesite-avem"];

function asRo() {
  vi.stubEnv("VITE_RO_PORTFOLIO", "1");
}

describe("fichas de prototipos en ro", () => {
  it("vite.ro.config resuelve la lista solo en el build de ro", () => {
    const cfg = readFileSync(join(process.cwd(), "vite.ro.config.ts"), "utf8");
    expect(cfg).toContain("vn-ro-prototypes");
    expect(cfg).toContain("src/ro/navigable-prototypes.ro.ts");
  });

  it("ningún módulo de la app importa el archivo de ro", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const file = join(dir, name);
        if (statSync(file).isDirectory()) walk(file);
        else if (/\.(ts|tsx)$/.test(name) && !file.includes("__tests__") && name !== "navigable-prototypes.ro.ts") {
          if (readFileSync(file, "utf8").includes("navigable-prototypes.ro")) {
            hits.push(relative(process.cwd(), file));
          }
        }
      }
    };
    walk(join(process.cwd(), "src"));
    expect(hits).toEqual([]);
  });

  it("la pestaña muestra las cuatro fichas, sin iframe hasta pedirlo", async () => {
    asRo();
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider>
          <About />
        </LanguageProvider>
      </MemoryRouter>,
    );
    expect(container.querySelector("iframe")).toBeNull();
    const cards = container.querySelectorAll("[data-prototype-id]");
    expect(Array.from(cards).map((node) => node.getAttribute("data-prototype-id"))).toEqual(SLUGS);
    expect(document.getElementById("prototipos")).not.toBeNull();

    const open = screen.getAllByRole("link", { name: /Abrir en Figma/ });
    expect(open).toHaveLength(4);
    open.forEach((link, index) => {
      expect(link).toHaveAttribute("href", RO_PROTOTYPES[index].url);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });
    expect(screen.getAllByText("Abre sin cuenta.")).toHaveLength(4);

    await userEvent.click(screen.getAllByRole("button", { name: "Probar prototipo aquí" })[0]);
    const frame = screen.getByTitle(RO_PROTOTYPES[0].title.es);
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("loading", "lazy");
    expect(frame.getAttribute("src")).toContain("embed.figma.com");

    await userEvent.click(screen.getByRole("button", { name: "Cerrar embed" }));
    expect(container.querySelector("iframe")).toBeNull();
  });
});
