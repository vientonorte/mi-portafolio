import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/lib/LanguageContext";
import PocProductOnboarding from "@/pages/PocProductOnboarding";
import { POC_MODULES } from "@/data/poc-product-modules";
import { CAMPO_PATH } from "@/campo/campo-content";
import { CAMPO_EN_PATH } from "@/campo/campo-content.en";

const navigate = vi.fn();

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
});

beforeEach(() => {
  navigate.mockClear();
  localStorage.removeItem("language");
});

afterEach(() => {
  cleanup();
  localStorage.removeItem("language");
});

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

vi.mock("@/lib/free-radar-entry", () => ({
  freeRadarHasSchedule: () => true,
  openFreeRadarEntry: vi.fn(),
}));

function renderTour() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <PocProductOnboarding initialModuleId="dashboard" />
      </LanguageProvider>
    </MemoryRouter>
  );
}

describe("PocProductOnboarding CTA hierarchy", () => {
  it("skip Empezar goes to SEM funnel /consultoria, not home", async () => {
    const user = userEvent.setup();
    renderTour();
    await user.click(screen.getByTestId("offer-skip"));
    expect(navigate).toHaveBeenCalledWith("/consultoria");
    expect(navigate).not.toHaveBeenCalledWith("/");
  });

  it("start fold: one primary Agendar, Empezar is ghost to funnel", () => {
    renderTour();
    expect(screen.getByTestId("offer-cta-schedule")).toBeInTheDocument();
    expect(screen.getByTestId("offer-cta-funnel")).toBeInTheDocument();
    expect(screen.getByTestId("offer-cta-demo")).toBeInTheDocument();
    expect(screen.getByTestId("offer-cta-module")).toBeInTheDocument();
  });

  it("cada módulo muestra Conversar este módulo y lleva a /consultoria", async () => {
    const user = userEvent.setup();
    renderTour();

    for (const module of POC_MODULES) {
      const cta = screen.getByTestId(`offer-cta-talk-${module.id}`);
      expect(cta).toHaveTextContent("Conversar este módulo");
      expect(cta.textContent).not.toMatch(/gratis/i);
      await user.click(cta);
      expect(navigate).toHaveBeenCalledWith("/consultoria");
      navigate.mockClear();
    }
  });

  it("en inglés el CTA del módulo dice Talk about this module", () => {
    localStorage.setItem("language", "en");
    renderTour();
    expect(screen.getByTestId("offer-cta-talk-dashboard")).toHaveTextContent(
      "Talk about this module"
    );
  });

  it("agrega el chip Campo al final de la nav de módulos y abre /campo/", () => {
    renderTour();
    const nav = screen.getByRole("navigation", { name: "Módulos" });
    const chips = [...nav.querySelectorAll("button, a")].map((el) =>
      el.textContent?.trim()
    );
    expect(chips).toEqual([
      ...POC_MODULES.map((module) => module.chip.es),
      "Campo",
    ]);

    const campo = screen.getByTestId("offer-chip-campo");
    expect(campo.tagName).toBe("A");
    expect(campo).toHaveAttribute("href", CAMPO_PATH);
    expect(campo).toHaveAttribute("href", "/campo/");
  });

  it("en inglés el chip Campo abre /en/campo/", () => {
    localStorage.setItem("language", "en");
    renderTour();
    expect(screen.getByRole("navigation", { name: "Modules" })).toBeInTheDocument();
    expect(screen.getByTestId("offer-chip-campo")).toHaveAttribute(
      "href",
      CAMPO_EN_PATH
    );
    expect(screen.getByTestId("offer-chip-campo")).toHaveAttribute(
      "href",
      "/en/campo/"
    );
  });
});
