import { render } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import { LanguageProvider } from "@/lib/LanguageContext";
import SobreMi from "@/pages/SobreMi";

afterEach(() => {
  cleanup();
  localStorage.removeItem("language");
});

describe("/sobre-mi/ enlaces a /servicios/", () => {
  it("enlaza revisión de un flujo, consultoría UX y web pymes sin /#/ ni /s/", () => {
    const { container } = render(
      <HelmetProvider>
        <MemoryRouter initialEntries={["/sobre-mi"]}>
          <LanguageProvider>
            <SobreMi />
          </LanguageProvider>
        </MemoryRouter>
      </HelmetProvider>
    );
    const hrefs = [...container.querySelectorAll("#servicios-vn a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "/servicios/#revision-gratis",
      "/servicios/#consultoria-ux",
      "/servicios/#web-pymes",
    ]);
    for (const href of hrefs) {
      expect(href).not.toContain("/#/");
      expect(href).not.toContain("/s/");
      expect(href).not.toContain("/news/");
    }
    expect(container.querySelector("#servicios-vn")?.textContent).not.toMatch(/gratis/i);
  });
});
