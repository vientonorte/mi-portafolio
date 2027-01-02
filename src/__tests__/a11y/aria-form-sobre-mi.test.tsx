import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Skills } from "@/components/organisms/Skills";
import { LanguageProvider } from "@/lib/LanguageContext";
import { ServiciosContactForm } from "@/servicios/ServiciosContactForm";

afterEach(cleanup);

describe("accesibilidad del formulario y de las habilidades", () => {
  it.each(["es", "en"] as const)("expone la intención como radiogrupo válido (%s)", (locale) => {
    const { container } = render(
      <ServiciosContactForm locale={locale} intent="" onIntentChange={vi.fn()} />
    );
    const group = container.querySelector<HTMLFieldSetElement>('fieldset[id$="-intent"]');
    expect(group).not.toBeNull();
    expect(screen.getByRole("radiogroup")).toBe(group);
    expect(group).toHaveAttribute("aria-required", "true");
    const legend = group!.querySelector('legend');
    expect(legend).not.toBeNull();
    expect(legend!.textContent).not.toBe("");
    const radios = Array.from(group!.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios.length).toBeGreaterThan(0);
    radios.forEach(radio => {
      expect(radio).toHaveAttribute("required");
    });
  });

  it("expone cada herramienta como elemento de lista", () => {
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider>
          <Skills />
        </LanguageProvider>
      </MemoryRouter>
    );
    const list = screen.getByRole("list", { name: "Herramientas" });
    const items = Array.from(list.children);
    expect(items.length).toBeGreaterThan(0);
    items.forEach(item => {
      expect(item).toHaveAttribute("role", "listitem");
    });
    const lists = container.querySelectorAll('[role="list"]');
    lists.forEach((roleList) => {
      Array.from(roleList.children).forEach((child) => {
        expect(child.tagName === "LI" || child.getAttribute("role") === "listitem").toBe(true);
      });
    });
  });
});
