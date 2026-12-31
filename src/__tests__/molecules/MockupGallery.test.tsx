import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockupGallery } from "@/components/molecules/MockupGallery";
import { LanguageProvider } from "@/lib/LanguageContext";

const items = [
  { src: "/images/a.png", alt: "A", label: "Captura A" },
  { src: "/images/b.png", alt: "B", label: "Captura B" },
  { src: "/images/c.png", alt: "C", label: "Captura C" },
];

function renderGallery(props: { maxVisible?: number }) {
  return render(
    <LanguageProvider>
      <MockupGallery mockups={items} language="es" embedded {...props} />
    </LanguageProvider>
  );
}

describe("MockupGallery", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("muestra todas las capturas por defecto, sin Ver n capturas más", async () => {
    renderGallery({});
    expect(await screen.findByText("Captura A")).toBeInTheDocument();
    expect(screen.getByText("Captura B")).toBeInTheDocument();
    expect(screen.getByText("Captura C")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /capturas más/i })).toBeNull();
  });

  it("con maxVisible=1 oculta el resto detrás del expand", async () => {
    renderGallery({ maxVisible: 1 });
    expect(await screen.findByText("Captura A")).toBeInTheDocument();
    expect(screen.queryByText("Captura B")).toBeNull();
    expect(screen.getByRole("button", { name: /capturas más/i })).toBeInTheDocument();
  });

  it("el lightbox avanza con la flecha derecha, vuelve con Escape y devuelve el foco", async () => {
    const user = userEvent.setup();
    renderGallery({});
    const open = screen.getAllByRole("button", { name: "Ampliar imagen" })[0];
    await user.click(open);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Captura A");
    await user.keyboard("{ArrowRight}");
    expect(dialog).toHaveTextContent("Captura B");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Ampliar imagen" })[0]).toHaveFocus();
    });
  });

  it("en inglés el lightbox dice Previous y Next", async () => {
    const user = userEvent.setup();
    localStorage.setItem("language", "en");
    try {
      render(
        <LanguageProvider>
          <MockupGallery mockups={items} language="en" embedded />
        </LanguageProvider>
      );
      await user.click(screen.getAllByRole("button", { name: "Expand image" })[0]);
      expect(await screen.findByRole("button", { name: "Previous" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    } finally {
      localStorage.removeItem("language");
    }
  });

  // El foco al cerrar el lightbox se programa con setTimeout(…, 0). Si la galería se desmonta antes de que
  // corra (fin del test → jsdom cerrado), el timer no puede tocar `document`: se cancela al desmontar.
  it("desmontar después de cerrar el lightbox cancela el timer del foco y no lanza", async () => {
    const user = userEvent.setup();
    const uncaught: unknown[] = [];
    const onUncaught = (err: unknown) => uncaught.push(err);
    process.on("uncaughtException", onUncaught);
    try {
      const { unmount } = renderGallery({});
      await user.click(screen.getAllByRole("button", { name: "Ampliar imagen" })[0]);
      const dialog = await screen.findByRole("dialog");
      fireEvent.keyDown(dialog, { key: "Escape" });
      // Desmontar en el mismo tick en que se cierra: el timer del foco todavía no corrió.
      unmount();
      // Simula el fin del archivo de test: el entorno jsdom ya no existe.
      vi.stubGlobal("document", undefined);
      await new Promise((r) => setTimeout(r, 20));
      vi.unstubAllGlobals();
      expect(uncaught).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
      process.off("uncaughtException", onUncaught);
    }
  });

  it('abre el lightbox al hacer clic en Ampliar imagen', async () => {
    renderGallery({});
    const user = userEvent.setup();
    const button = screen.getAllByRole("button", { name: "Ampliar imagen" })[0];
    await user.click(button);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it('el botón de lightbox está por encima de la imagen', async () => {
    renderGallery({});
    const img = document.querySelector("[data-slide] img") as Element;
    const btn = document.querySelector("[data-slide-open]") as Element;
    const zOf = (el: Element) => Number(/(?:^|\s)z-\[(\d+)\]/.exec(el.getAttribute("class") ?? "")?.[1] ?? 0);
    expect(zOf(btn)).toBeGreaterThan(zOf(img));
  });
});
