import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeSteps } from "@/components/organisms/HomeFunnel";
import { LanguageProvider } from "@/lib/LanguageContext";
import { ServiciosPage } from "@/servicios/ServiciosPage";
import { SERVICIOS_CARDS } from "@/servicios/servicios-content";
import { SERVICIOS_CARDS_EN } from "@/servicios/servicios-content.en";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const steps = (root: ParentNode, id: string) => {
  const section = root.querySelector("section#" + id);
  return {
    exists: !!section,
    heading: section?.querySelector("h2")?.textContent,
    labelled: section?.getAttribute("aria-labelledby") === section?.querySelector("h2")?.id,
    lead: section?.querySelector("h2 + p")?.textContent,
    items: [...(section?.querySelectorAll("[data-funnel-step]") ?? [])].map((el) => ({
      title: el.querySelector("h3")?.textContent,
      text: el.querySelector("[data-step-text]")?.textContent,
      htmlClass: el.className,
    })),
  };
};

describe("servicios y home comparten Cómo partimos", () => {
  for (const locale of ["es", "en"] as const) {
    it("muestra los mismos pasos en " + locale, async () => {
      localStorage.setItem("language", locale);
      const home = render(
        <LanguageProvider>
          <HomeSteps />
        </LanguageProvider>,
      );
      const expected = steps(home.container, "home-pasos");
      const doc = new DOMParser().parseFromString(renderToStaticMarkup(<ServiciosPage locale={locale} />), "text/html");
      const actual = steps(doc, "servicios-pasos");
      expect(expected.exists).toBe(true);
      expect(actual).toEqual(expected);
      expect(actual.heading).toBe(locale === "es" ? "Cómo partimos" : "How we start");
      expect(actual.labelled).toBe(true);
      expect(actual.items).toHaveLength(3);
      expect(doc.getElementById("home-pasos")).toBeNull();
      const cards = locale === "en" ? SERVICIOS_CARDS_EN : SERVICIOS_CARDS;
      for (const card of cards) {
        const price = doc.querySelector("#" + card.id + " [data-price]");
        if (card.price) expect(price?.textContent).toBe(card.price);
        else expect(price).toBeNull();
      }
    });
  }
});
