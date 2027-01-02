import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import es from "@/lib/i18n/locales/es";
import en from "@/lib/i18n/locales/en";

const mocked = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n")>();
  return {
    ...actual,
    useTranslation: (lang: Parameters<typeof actual.useTranslation>[0]) =>
      mocked.value ? (mocked.value as ReturnType<typeof actual.useTranslation>) : actual.useTranslation(lang),
  };
});

import { Testimonials } from "@/components/organisms/Testimonials";
import { LanguageProvider } from "@/lib/LanguageContext";

const renderIt = () =>
  render(
    <LanguageProvider>
      <Testimonials />
    </LanguageProvider>
  );

describe("Referencias · sin nombres de terceros (regla de Rö, 17-nov)", () => {
  it("los datos de es y en traen solo cargo y organización: ni `author` ni nombre", () => {
    for (const locale of [es, en]) {
      const items = locale.testimonials.items as ReadonlyArray<Record<string, unknown>>;
      expect(items).toHaveLength(3);
      for (const item of items) {
        expect(Object.keys(item).sort()).toEqual(["company", "context", "quote", "role"]);
        expect(String(item.role).trim()).not.toBe("");
        expect(String(item.company).trim()).not.toBe("");
      }
    }
    expect(es.testimonials.items.map((i) => i.company)).toEqual(["firma de asesoría de inversión registrada (EE. UU.)", "SURA", "Transvip Chile"]);
    expect(en.testimonials.items.map((i) => i.company)).toEqual(["registered investment advisory firm (US)", "SURA", "Transvip Chile"]);
    // La referencia 1 no lleva ciudad ni razón social: cargo genérico + tipo de organización.
    for (const locale of [es, en]) {
      const blob = JSON.stringify(locale.testimonials.items);
      expect(blob).not.toMatch(/Miami|Principal \||Registered Investment Advisor/);
    }
    expect(es.testimonials.items.map((i) => i.role)).toEqual([
      "CEO",
      "Product Owner — Digital MX",
      "Subgerente de productos",
    ]);
    expect(en.testimonials.items.map((i) => i.role)).toEqual([
      "CEO",
      "Product Owner — Digital MX",
      "Deputy Product Manager",
    ]);
  });

  it("sin nombre, el cargo es la línea principal y la organización va debajo, sin separador colgado", () => {
    mocked.value = null;
    const { container } = renderIt();
    const cites = [...container.querySelectorAll("cite")];
    expect(cites).toHaveLength(3);
    for (const [i, cite] of cites.entries()) {
      const lines = [...cite.querySelectorAll(":scope > div")].map((d) => d.textContent?.trim());
      expect(lines[0]).toBe(es.testimonials.items[i].role);
      expect(lines[1]).toBe(es.testimonials.items[i].company);
      expect(lines[0]).not.toContain("·");
      expect(lines[1]).not.toContain("·");
      expect(cite.textContent ?? "").not.toMatch(/^\s*[·—-]|[·—-]\s*$/);
    }
  });

  it("con un nombre autorizado (author opcional) se mantiene el diseño anterior: nombre, y cargo · organización", () => {
    mocked.value = {
      testimonials: {
        badge: "x",
        title: "t",
        description: "d",
        linkedInCta: "c",
        linkedInHref: "https://example.com/",
        items: [{ quote: "q", author: "Nombre Sintético", role: "Cargo", company: "Org", context: "ctx" }],
      },
    };
    const { container } = renderIt();
    const cite = container.querySelector("cite")!;
    const lines = [...cite.querySelectorAll(":scope > div")].map((d) => d.textContent?.trim());
    expect(lines).toEqual(["Nombre Sintético", "Cargo · Org", "ctx"]);
    mocked.value = null;
  });
});
