import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { About } from "@/components/organisms/About";
import { TrajectoryRail } from "@/components/organisms/TrajectoryRail";
import { LanguageProvider } from "@/lib/LanguageContext";

/** Portafolio público de Direct-Response Copywriting (Google Docs). */
const COPYWRITING_PORTFOLIO_URL =
  "https://docs.google.com/document/d/1Ik0Vwd9WKrZ_MwEdycoijIJ9jT7vlGSf25JshyaxLVk/edit";

function wrap(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <LanguageProvider>{ui}</LanguageProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  localStorage.removeItem("language");
  vi.unstubAllEnvs();
});

function asRoPortfolio() {
  vi.stubEnv("VITE_RO_PORTFOLIO", "1");
}

describe("VB-SOBRE-MI hero", () => {
  it("VB-1 title is UX Manager · Viento Norte, not current Lead UX SURA", () => {
    wrap(<About />);
    expect(screen.getAllByText("UX Manager · Viento Norte").length).toBeGreaterThan(0);
    expect(screen.queryByText("Lead UX · SURA")).not.toBeInTheDocument();
  });

  it("VB-2 SURA is past tense through Jun 2026", () => {
    wrap(<About />);
    expect(
      screen.getByText(/Antes: AI Trainer en micro1 \(jul–nov 2026\) y UX Lead SURA \(regional, hasta jun\. 2026\)/)
    ).toBeInTheDocument();
  });

  it("VB-3 and VB-4 expose 7+ years craft and 3+ lead chips", () => {
    wrap(<About />);
    expect(screen.getByText("7+ años")).toBeInTheDocument();
    expect(screen.getByText("3+ lead")).toBeInTheDocument();
  });

  it("does not render the copywriting pill on the apex build", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "");
    wrap(<About />);
    expect(screen.queryByRole("link", { name: /Portafolio Copywriting|Copywriting Portfolio/ })).not.toBeInTheDocument();
    expect(screen.queryByText(COPYWRITING_PORTFOLIO_URL)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PDF" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Word (ATS)" })).toBeInTheDocument();
  });

  it("apex does not render the ro hero or the January 2020 marketing KPIs", () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "");
    wrap(<About />);
    expect(screen.queryByRole("heading", { level: 1, name: "UX Lead & Product/AI builder" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Explora por perfil/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/\$28\.478\.486/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pareti Kitchenette/)).not.toBeInTheDocument();
    expect(screen.queryByText("Oslo")).not.toBeInTheDocument();
    expect(screen.queryByText("La Creole")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument();
  });

  it("ro hero is the only h1 and keeps copywriting out of the hero", async () => {
    asRoPortfolio();
    wrap(<About />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "UX Lead & Product/AI builder" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "PDF" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Word (ATS)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cita de trabajo/ })).not.toBeInTheDocument();
    expect(screen.queryByText("7+ años")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Perfil" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver trabajo ↓" })).toHaveAttribute("href", "#explora");
    expect(screen.getByRole("link", { name: "Contacto" })).toHaveAttribute("href", "#contacto");
    expect(screen.getByText(/\$28\.478\.486 ventas web transferencias/)).toBeInTheDocument();
    expect(screen.queryByText(/45 %→92 %/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Copywriting" }));
    const link = await screen.findByRole("link", { name: /Portafolio Copywriting/ });
    expect(link).toHaveAttribute("href", COPYWRITING_PORTFOLIO_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.closest("#ro-hero")).toBeNull();
    expect(link.closest("#explora")).not.toBeNull();
  });

  it("labels the ro hero and the copywriting link in English", async () => {
    asRoPortfolio();
    localStorage.setItem("language", "en");
    wrap(<About />);
    expect(screen.getByRole("heading", { level: 1, name: "UX Lead & Product/AI builder" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View work ↓" })).toHaveAttribute("href", "#explora");
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "#contacto");
    expect(screen.queryByRole("button", { name: "PDF" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Copywriting" }));
    const link = await screen.findByRole("link", { name: /Copywriting Portfolio/ });
    expect(link).toHaveAttribute("href", COPYWRITING_PORTFOLIO_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.queryByRole("link", { name: /Portafolio Copywriting/ })).not.toBeInTheDocument();
  });

  it("VB-5 rail ends at Viento Norte now and marks SURA 23–26", () => {
    wrap(<TrajectoryRail />);
    expect(screen.getByText("Viento Norte")).toBeInTheDocument();
    expect(screen.getByText(/ahora · UX Manager n2n/)).toBeInTheDocument();
    expect(screen.getByText(/SURA 23–26/)).toBeInTheDocument();
  });
});
