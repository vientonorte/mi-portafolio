import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { About } from "@/components/organisms/About";
import { LanguageProvider } from "@/lib/LanguageContext";

vi.mock("@/data/navigable-prototypes", async () => await import("../../ro/navigable-prototypes.ro"));

function wrap() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <About />
      </LanguageProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  window.location.hash = "";
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Explora por perfil en ro", () => {
  it("abre KPIs Marketing primero y deja las pills en el mismo orden", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    wrap();

    const list = screen.getByRole("tablist", { name: "Explora por perfil" });
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "KPIs Marketing",
      "Prototipos",
      "UX Tools y Figma",
      "Copywriting",
    ]);
    expect(screen.getByRole("tab", { name: "KPIs Marketing" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Pareti Kitchenette" })).toBeVisible();
    expect(screen.getAllByText(/28\.478\.486/).length).toBeGreaterThan(1);
    expect(screen.queryByRole("tablist", { name: "Elegir proyecto" })).not.toBeInTheDocument();
  });

  it("el riel Prototipos abre la pestaña aunque KPIs esté activa", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    wrap();

    const rail = document.createElement("button");
    rail.type = "button";
    rail.textContent = "07 Prototipos";
    document.body.appendChild(rail);
    await userEvent.click(rail);
    rail.remove();

    expect(screen.getByRole("tab", { name: "Prototipos" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tablist", { name: "Elegir proyecto" })).toBeInTheDocument();
  });

  it("volver a Prototipos no desplaza si el riel se pulsó con esa pestaña ya activa", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    wrap();

    await userEvent.click(screen.getByRole("tab", { name: "Prototipos" }));
    const rail = document.createElement("button");
    rail.type = "button";
    rail.textContent = "07 Prototipos";
    document.body.appendChild(rail);
    await userEvent.click(rail);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    scrollTo.mockClear();

    await userEvent.click(screen.getByRole("tab", { name: "KPIs Marketing" }));
    await userEvent.click(screen.getByRole("tab", { name: "Prototipos" }));
    rail.remove();

    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it("el hash #prototipos abre Prototipos", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    window.location.hash = "#prototipos";
    wrap();

    expect(await screen.findByRole("tab", { name: "Prototipos" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tablist", { name: "Elegir proyecto" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "KPIs Marketing" })).toHaveAttribute("aria-selected", "false");
  });

  it("en viewport estrecho sigue mostrando las pills, sin apilar las secciones", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("max-width: 767px"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    wrap();

    const list = screen.getByRole("tablist", { name: "Explora por perfil" });
    expect(list.className).toContain("overflow-x-auto");
    expect(list.className).toContain("flex-nowrap");
    expect(screen.getByRole("tab", { name: "KPIs Marketing" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("UX Tools y Figma", { selector: "p" })).not.toBeInTheDocument();
  });

  it("las flechas recorren las pills y conservan el foco", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    wrap();

    const kpis = screen.getByRole("tab", { name: "KPIs Marketing" });
    kpis.focus();
    await userEvent.keyboard("{ArrowRight}");
    const prototipos = screen.getByRole("tab", { name: "Prototipos" });
    expect(prototipos).toHaveAttribute("aria-selected", "true");
    expect(prototipos).toHaveFocus();
  });
});
