import React from "react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { About } from "@/components/organisms/About";
import { LanguageProvider } from "@/lib/LanguageContext";
import { getExperiences } from "@/data/experience-data";
import { RO_PUBLIC_FIGMA_LINKS } from "@/ro/ro-public-figma";
import { RO_STATIC_PROTOTYPES } from "@/ro/ro-static-prototypes";
import { RO_UX_TOOLS, RO_UX_TOOLS_BLOCKED_HREFS, RO_UX_TOOLS_REPO } from "@/ro/ro-ux-tools";

/** File keys that must not ship from the profile tabs. */
const INTERNAL_FIGMA_KEYS = [
  "h5663L39FoCWJ3vup0Qp3d",
  "31Krz3o3QKftMZxJLOgakk",
  "UeFKuIVdcUcHEUw2NG9grC",
  "Ihb2NtY0rBWoAJgdEi7TPn",
  "XHlBZYksezyvxKCYAUON92",
  "OR8iCIpokgaPKjerCyZAKy",
  "GkKsVobp04RD2rjGPJN7tv",
] as const;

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

  it("the ux tools tab lists the public repo, built tools, and four figma files", async () => {
    vi.stubEnv("VITE_RO_PORTFOLIO", "1");
    wrap(<About />);
    const tab = screen.getByRole("tab", { name: "UX Tools y Figma" });
    await userEvent.click(tab);
    const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
    expect(panel).not.toBeNull();
    const hrefs = [...panel!.querySelectorAll("a")].map((anchor) => anchor.getAttribute("href"));
    const figmaHrefs = hrefs.filter((href) => href?.includes("figma.com"));
    expect(figmaHrefs).toEqual(RO_PUBLIC_FIGMA_LINKS.map((item) => item.href));
    expect(hrefs).toContain(RO_UX_TOOLS_REPO);
    expect(hrefs).toEqual(expect.arrayContaining(RO_UX_TOOLS.map((item) => item.href)));
    expect(RO_PUBLIC_FIGMA_LINKS).toHaveLength(4);
    expect(panel!.textContent).toContain("Fundación Belén Educa");
    expect(panel!.textContent).not.toMatch(/NO DATO|NO DATA/);
    const cards = [...panel!.querySelectorAll(".ro-ux-tool-card")];
    expect(cards).toHaveLength(RO_UX_TOOLS.length);
    for (const card of cards) {
      expect(card.className).toContain("rounded-2xl");
      expect(card.className).toContain("border-border");
      expect(card.className).toContain("bg-card");
      expect(card.className).toContain("text-card-foreground");
    }
    const previewSrcs = [...panel!.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(previewSrcs).toEqual(RO_UX_TOOLS.map((item) => `/${item.preview}`));

    const shipped = [
      readFileSync(path.join(root, "src/ro/RoProfileTabs.tsx"), "utf8"),
      readFileSync(path.join(root, "src/ro/ro-public-figma.ts"), "utf8"),
      readFileSync(path.join(root, "src/ro/ro-ux-tools.ts"), "utf8"),
      panel!.innerHTML,
    ].join("\n");
    expect(shipped).not.toContain("figma-assets-ssot");
    expect(shipped).not.toContain("images/ux-tools/");
    for (const key of INTERNAL_FIGMA_KEYS) {
      expect(shipped).not.toContain(key);
    }
    for (const blocked of RO_UX_TOOLS_BLOCKED_HREFS) {
      expect(hrefs.join("\n").toLowerCase()).not.toContain(blocked);
    }
  });

  it("los prototipos estáticos existen en public/", () => {
    for (const item of RO_STATIC_PROTOTYPES) {
      expect(existsSync(path.join(root, "public", item.publicPath)), item.publicPath).toBe(true);
    }
  });

  it("las previews de las tarjetas de UX Tools existen en public/", () => {
    for (const item of RO_UX_TOOLS) {
      expect(existsSync(path.join(root, "public", item.preview)), item.preview).toBe(true);
    }
  });

  it("las tarjetas de UX Tools usan el mismo patrón de superficie que Prototipos", () => {
    const tabs = readFileSync(path.join(root, "src/ro/RoProfileTabs.tsx"), "utf8");
    const prototypes = readFileSync(path.join(root, "src/ro/RoPrototypeCards.tsx"), "utf8");
    const css = readFileSync(path.join(root, "src/styles/ro-portfolio.css"), "utf8");
    const tokens = readFileSync(path.join(root, "src/data/design-tokens.ts"), "utf8");
    const vn = readFileSync(path.join(root, "src/styles/vn-tokens.css"), "utf8");

    expect(prototypes).toContain("overflow-hidden rounded-2xl border border-border bg-card");
    expect(tabs).toContain("overflow-hidden rounded-2xl border border-border bg-card");
    expect(tabs).toContain("text-card-foreground");
    expect(tabs).toContain("p-4 sm:p-5");
    expect(tabs).toContain("text-xl font-semibold tracking-tight text-foreground");
    expect(tabs).toContain("text-sm leading-relaxed text-muted-foreground");
    const uxStart = tabs.indexOf("function UxToolsPanel");
    const uxPanel = tabs.slice(uxStart, tabs.indexOf("function CopywritingPanel"));
    expect(uxPanel).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(uxPanel).not.toMatch(/\b\d+px\b/);
    expect(css).toContain("--card:");
    expect(css).toContain("--border:");
    expect(css).toContain('html[data-ro-portfolio="1"].dark');
    expect(tokens).toContain('cssVar: "--radius-xl"');
    expect(tokens).toContain('value: "16px"');
    expect(vn).toContain("--vn-radius-lg:   16px");
    expect(tabs).toContain('className="ro-ux-tools flex flex-col gap-6"');
    expect(css).toContain("scroll-margin-bottom: calc(var(--back-to-top-offset) + var(--vn-touch-comfort) + var(--vn-space-2))");
    expect(css).toContain("scroll-margin-top: calc(var(--header-height) + var(--vn-space-3))");
  });

  it("las previews del visor de prototipos existen en public/", async () => {
    const { RO_PROTOTYPES } = await import("@/ro/navigable-prototypes.ro");
    for (const item of RO_PROTOTYPES) {
      if (!item.preview) continue;
      expect(existsSync(path.join(root, "public", item.preview)), item.preview).toBe(true);
    }
  });

  it("cada prototipo del visor de ro tiene preview", async () => {
    const { RO_PROTOTYPES } = await import("@/ro/navigable-prototypes.ro");
    for (const item of RO_PROTOTYPES) {
      expect(item.preview, item.id).toBeTruthy();
    }
  });

  it("el CSS de ro deja de forzar modo claro cuando html.dark", () => {
    const css = readFileSync(path.join(root, "src/styles/ro-portfolio.css"), "utf8");
    expect(css).toContain('html[data-ro-portfolio="1"].dark');
    expect(css).toContain("--background: #171717");
    expect(css).toContain("--foreground: #f4f1ea");
    expect(css).not.toMatch(/html\[data-ro-portfolio="1"\],\s*html\[data-ro-portfolio="1"\]\.dark/);
  });

  it("build:ro copia los CV que la ficha enlaza", () => {
    const script = readFileSync(path.join(root, "scripts/build-ro.mjs"), "utf8");
    expect(script).toContain("cv-rodrigo-gaete-ux.pdf");
    expect(script).toContain("cv-rodrigo-gaete-ux-en.pdf");
    expect(script).toContain("Rodrigo-Gaete-CV-ES-ATS.docx");
    expect(script).toContain("Rodrigo-Gaete-CV-EN-ATS.docx");
    for (const file of [
      "cv-rodrigo-gaete-ux.pdf",
      "cv-rodrigo-gaete-ux-en.pdf",
      "Rodrigo-Gaete-CV-ES-ATS.docx",
      "Rodrigo-Gaete-CV-EN-ATS.docx",
    ]) {
      expect(existsSync(path.join(root, "public", file)), file).toBe(true);
    }
  });
});
