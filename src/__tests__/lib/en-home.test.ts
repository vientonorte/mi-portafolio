// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error módulo de build sin tipos
import { englishHomeHtml } from "../../../scripts/en-home.mjs";
import { persistLanguage, readStoredLanguage } from "@/lib/language-storage";

const source = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

afterEach(() => {
  document.documentElement.removeAttribute("data-vn-home-locale");
  localStorage.clear();
});

describe("home en inglés /en/", () => {
  it("genera el home inglés con canonical y hreflang propios", () => {
    const doc = parse(englishHomeHtml(source));
    expect(doc.documentElement.lang).toBe("en");
    expect(doc.documentElement.getAttribute("data-vn-home-locale")).toBe("en");
    expect([...doc.querySelectorAll('link[rel="canonical"]')].map((e) => e.getAttribute("href"))).toEqual([
      "https://vientonorte.io/en/",
    ]);
    expect(
      [...doc.querySelectorAll('link[rel="alternate"][hreflang]')].map((e) => [
        e.getAttribute("hreflang"),
        e.getAttribute("href"),
      ])
    ).toEqual([
      ["es", "https://vientonorte.io/"],
      ["en", "https://vientonorte.io/en/"],
      ["x-default", "https://vientonorte.io/"],
    ]);
    expect(doc.title).toBe("Technology for business · Viento Norte");
    expect(doc.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(doc.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe("https://vientonorte.io/en/");
    expect(doc.querySelector("#lcp-shell h1")?.textContent).toBe("Technology for business.");
    expect(doc.querySelector("#root")).not.toBeNull();
  });

  it("falla si el shell no tiene canonical", () => {
    expect(() => englishHomeHtml('<html lang="es"><head></head><body></body></html>')).toThrow();
  });

  it("/en/ abre en inglés aunque el visitante tenga guardado español y permite cambiar idioma", () => {
    localStorage.setItem("language", "es");
    expect(readStoredLanguage()).toBe("es");
    document.documentElement.setAttribute("data-vn-home-locale", "en");
    expect(readStoredLanguage()).toBe("en");
    persistLanguage("es");
    expect(readStoredLanguage()).toBe("es");
  });
});
