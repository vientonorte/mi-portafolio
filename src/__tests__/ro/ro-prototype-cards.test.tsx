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

const SLUGS = [
  "sura-ria",
  "claro-tienda",
  "claro-portal",
  "valuesite-avem",
  "karri-shopper",
  "valuesite-mobile",
  "valuesite-ava",
  "valuesite-avex",
];

function asRo() {
  vi.stubEnv("VITE_RO_PORTFOLIO", "1");
}

describe("visor de prototipos en ro", () => {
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

  it("muestra un caso a la vez, con selector de todos los proyectos", async () => {
    asRo();
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider>
          <About />
        </LanguageProvider>
      </MemoryRouter>,
    );
    expect(container.querySelector("iframe")).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: "Prototipos" }));
    expect(container.querySelector("[data-prototype-viewer]")).not.toBeNull();
    expect(document.getElementById("prototipos")).not.toBeNull();

    const picker = screen.getByRole("tablist", { name: "Elegir proyecto" });
    const picks = picker.querySelectorAll('[role="tab"]');
    expect(picks).toHaveLength(SLUGS.length);
    expect(RO_PROTOTYPES.map((item) => item.id)).toEqual(SLUGS);
    expect(screen.getByRole("tab", { name: "SURA RIA" })).toHaveAttribute("aria-selected", "true");

    const visible = container.querySelectorAll("[data-prototype-id]");
    expect(visible).toHaveLength(1);
    expect(visible[0]).toHaveAttribute("data-prototype-id", SLUGS[0]);

    const open = screen.getByRole("link", { name: /Abrir en Figma/ });
    expect(open).toHaveAttribute("href", RO_PROTOTYPES[0].url);
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("Abre sin cuenta.")).toBeInTheDocument();
    expect(screen.getByText(/Tres flujos de autenticación/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Probar prototipo aquí" }));
    const frame = screen.getByTitle(RO_PROTOTYPES[0].title.es);
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("loading", "lazy");
    expect(frame.getAttribute("src")).toContain("embed.figma.com");

    await userEvent.click(screen.getByRole("button", { name: "Cerrar embed" }));
    expect(container.querySelector("iframe")).toBeNull();

    await userEvent.click(screen.getByRole("tab", { name: "Tienda Claro 2021" }));
    expect(container.querySelector("[data-prototype-id]")).toHaveAttribute("data-prototype-id", "claro-tienda");
    expect(screen.queryByRole("button", { name: "Probar prototipo aquí" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver embed interactivo" })).not.toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("link", { name: /Abrir en Figma/ })).toHaveAttribute("href", RO_PROTOTYPES[1].url);
    expect(screen.getByText(/archivo de diseño se abre en Figma/)).toBeInTheDocument();
    expect(screen.getByText("Contexto.")).toBeInTheDocument();
    expect(screen.getByText("Rol.")).toBeInTheDocument();
    expect(screen.getByText("Enfoque y decisiones.")).toBeInTheDocument();
  });
  it("no muestra la línea Rol cuando el caso no tiene un rol con fuente", async () => {
    asRo();
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider>
          <About />
        </LanguageProvider>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("tab", { name: "Prototipos" }));
    for (const label of ["Karri Shopper", "Valuesite móvil", "AVA Alertas", "AVEX móvil"]) {
      await userEvent.click(screen.getByRole("tab", { name: label }));
      const panel = container.querySelector("[data-prototype-id]") as HTMLElement;
      expect(panel.textContent).not.toMatch(/NO DATO|NO DATA/);
      expect(panel.textContent).not.toMatch(/\bRol\./);
    }
    await userEvent.click(screen.getByRole("tab", { name: "SURA RIA" }));
    expect(screen.getByText("Rol.")).toBeInTheDocument();
  });
});
