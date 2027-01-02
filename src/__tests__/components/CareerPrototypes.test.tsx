import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { CareerPrototypes } from "@/components/organisms/CareerPrototypes";
import { LanguageProvider } from "@/lib/LanguageContext";
import { LANGUAGE_STORAGE_KEY } from "@/lib/language-storage";
import { CAREER_PROTOTYPES } from "@/data/career-prototypes";

const renderIn = (lang: "es" | "en") => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  return render(
    <LanguageProvider>
      <CareerPrototypes />
    </LanguageProvider>
  );
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("CareerPrototypes", () => {
  it("renderiza la sección con sus 22 ítems y un encabezado enlazado", () => {
    const { container } = renderIn("es");
    const section = container.querySelector("section#prototipos-carrera");
    expect(section).not.toBeNull();
    const heading = container.querySelector("#prototipos-carrera-heading");
    expect(heading?.textContent).toBe("Prototipos de trayectoria");
    expect(section?.getAttribute("aria-labelledby")).toBe("prototipos-carrera-heading");
    const items = [...container.querySelectorAll("li[data-career-prototype]")];
    expect(items.map((li) => li.getAttribute("data-career-prototype"))).toEqual(CAREER_PROTOTYPES.map((p) => p.id));
  });

  it("cada ítem muestra proyecto, cliente o agencia, rol y descripción (es)", () => {
    const { container } = renderIn("es");
    for (const p of CAREER_PROTOTYPES) {
      const li = container.querySelector(`li[data-career-prototype="${p.id}"]`)!;
      const text = li.textContent ?? "";
      expect(text).toContain(p.project.es);
      expect(text).toContain(p.org.es);
      if (p.role) expect(text).toContain(p.role.es);
      expect(text).toContain(p.description.es);
      if (p.year) expect(text).toContain(p.year.es);
    }
  });

  it("image-alt: toda captura tiene alt no vacío en el idioma activo, ancho, alto y carga diferida", () => {
    for (const lang of ["es", "en"] as const) {
      const { container, unmount } = renderIn(lang);
      const imgs = [...container.querySelectorAll("img")];
      expect(imgs).toHaveLength(CAREER_PROTOTYPES.reduce((n, p) => n + p.shots.length, 0));
      const expected = CAREER_PROTOTYPES.flatMap((p) => p.shots.map((s) => ({ file: s.file, alt: s.alt[lang], w: s.width, h: s.height })));
      imgs.forEach((img, i) => {
        expect(img.getAttribute("alt")?.trim(), `${lang} #${i}`).toBeTruthy();
        expect(img.getAttribute("alt")).toBe(expected[i].alt);
        expect(img.getAttribute("src")).toMatch(new RegExp(`/images/ro-prototipos/${expected[i].file}$`));
        expect(img.getAttribute("width")).toBe(String(expected[i].w));
        expect(img.getAttribute("height")).toBe(String(expected[i].h));
        expect(img.getAttribute("loading")).toBe("lazy");
      });
      unmount();
    }
  });

  it("en inglés usa los textos en", () => {
    const { container } = renderIn("en");
    expect(container.querySelector("#prototipos-carrera-heading")?.textContent).toBe("Career prototypes");
    const li = container.querySelector('li[data-career-prototype="h1-app-participacion-vecinal"]')!;
    expect(li.textContent).toContain("Client not named · via agency");
  });

  it("sin enlaces ni embeds de Figma: los únicos enlaces abren la propia captura (webp) en pestaña nueva", () => {
    const { container } = renderIn("es");
    expect(container.querySelectorAll("iframe")).toHaveLength(0);
    const links = [...container.querySelectorAll("a")];
    expect(links).toHaveLength(CAREER_PROTOTYPES.reduce((n, p) => n + p.shots.length, 0));
    for (const a of links) {
      expect(a.getAttribute("href")).toMatch(/\/images\/ro-prototipos\/[a-z0-9-]+\.webp$/);
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("target")).toBe("_blank");
    }
    expect(container.innerHTML).not.toMatch(/figma\.com/i);
  });
});
