import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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

  it("links the Direct-Response Copywriting portfolio as a secondary hero action", () => {
    asRoPortfolio();
    wrap(<About />);
    const pdf = screen.getByRole("button", { name: "PDF" });
    expect(screen.getByRole("button", { name: "Word (ATS)" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Portafolio Copywriting/ });
    expect(link).toHaveAttribute("href", COPYWRITING_PORTFOLIO_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.closest("#sobre-mi")).not.toBeNull();
    expect(pdf.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("labels the copywriting portfolio link in English", () => {
    asRoPortfolio();
    localStorage.setItem("language", "en");
    wrap(<About />);
    const link = screen.getByRole("link", { name: /Copywriting Portfolio/ });
    expect(link).toHaveAttribute("href", COPYWRITING_PORTFOLIO_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.queryByRole("link", { name: /Portafolio Copywriting/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PDF" })).toBeInTheDocument();
  });

  it("VB-5 rail ends at Viento Norte now and marks SURA 23–26", () => {
    wrap(<TrajectoryRail />);
    expect(screen.getByText("Viento Norte")).toBeInTheDocument();
    expect(screen.getByText(/ahora · UX Manager n2n/)).toBeInTheDocument();
    expect(screen.getByText(/SURA 23–26/)).toBeInTheDocument();
  });
});
