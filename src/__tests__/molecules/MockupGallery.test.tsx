import { afterEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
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

// El foco vuelve con un setTimeout(0) (de Radix y de la galería). Se vacía antes de cerrar cada test
// para que ningún timer sobreviva al desmontaje y toque un document ya liberado.
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 20));
});

describe("MockupGallery", () => {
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

  it("un clic en la lámina abre el lightbox y conserva el nombre «Ampliar imagen»", async () => {
    const user = userEvent.setup();
    renderGallery({});
    const tile = document.querySelectorAll<HTMLElement>("[data-slide]")[1];
    const open = within(tile).getByRole("button", { name: "Ampliar imagen" });
    await user.click(open);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Captura B");
  });

  it("Enter sobre el botón enfocado abre el lightbox", async () => {
    const user = userEvent.setup();
    renderGallery({});
    const open = screen.getAllByRole("button", { name: "Ampliar imagen" })[0];
    open.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog")).toHaveTextContent("Captura A");
  });

  it("el botón de ampliar queda por encima de la imagen (un clic real no cae en la <img>)", () => {
    renderGallery({});
    const zOf = (el: Element) => Number(/(?:^|\s)z-\[(\d+)\]/.exec(el.getAttribute("class") ?? "")?.[1] ?? 0);
    const tile = document.querySelectorAll<HTMLElement>("[data-slide]")[0];
    const img = tile.querySelector("img") as HTMLImageElement;
    const button = within(tile).getByRole("button", { name: "Ampliar imagen" });
    expect(zOf(button)).toBeGreaterThan(zOf(img));
  });

  it("desmontar justo después de cerrar no deja el foco en un nodo suelto ni lanza errores", async () => {
    const user = userEvent.setup();
    const { unmount } = renderGallery({});
    await user.click(screen.getAllByRole("button", { name: "Ampliar imagen" })[0]);
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).toBe(document.body);
  });
});
