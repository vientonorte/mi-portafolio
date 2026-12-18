import React from "react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { About } from "@/components/organisms/About";
import { LanguageProvider } from "@/lib/LanguageContext";
import { getExperiences } from "@/data/experience-data";
import { RO_STATIC_PROTOTYPES, RO_UX_TOOL_IMAGES } from "@/ro/ro-static-prototypes";

const root = path.resolve(__dirname, "../../..");

function wrap(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <LanguageProvider>{ui}</LanguageProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("apex isolation · hero de ro y KPIs", () => {
  it("vite.config.ts fija VITE_RO_PORTFOLIO en cadena vacía", () => {
    const cfg = readFileSync(path.join(root, "vite.config.ts"), "utf8");
    expect(cfg).toContain("'import.meta.env.VITE_RO_PORTFOLIO': JSON.stringify('')");
  });

  it("el apex no renderiza el hero nuevo ni los KPIs de enero 2020", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "");
    wrap(<About />);
    expect(screen.queryByRole("heading", { level: 1, name: "UX Lead & Product/AI builder" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Explora por perfil/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/28\.478\.486/)).not.toBeInTheDocument();
    expect(screen.queryByText("Pareti Kitchenette")).not.toBeInTheDocument();
    expect(screen.queryByText("La Creole")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PDF" })).toBeInTheDocument();
  });

  it("en ro el trayecto omite Maas & Fruta y el apex lo conserva", () => {
    expect(getExperiences("es").some((item) => /Fruta|Maas/.test(item.company))).toBe(true);
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    const ro = getExperiences("es");
    expect(ro.some((item) => /Fruta|Maas/.test(item.company))).toBe(false);
    expect(ro.some((item) => item.company === "SURA Investments")).toBe(true);
  });

  it("los prototipos y las cartas de UX Tools existen en public/", () => {
    for (const item of [...RO_STATIC_PROTOTYPES, ...RO_UX_TOOL_IMAGES]) {
      expect(existsSync(path.join(root, "public", item.publicPath)), item.publicPath).toBe(true);
    }
  });
});
