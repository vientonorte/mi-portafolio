import { describe, expect, it } from "vitest";
import {
  applyStaticLocaleHead,
  localizedStaticPath,
  parseStaticPath,
  readHreflangLinks,
  setHtmlLang,
  sitemapAlternatesXml,
  staticAlternates,
  staticCanonicalUrl,
  staticHeadLinks,
  staticHref,
  staticLanguageSwitch,
} from "../../lib/static-locale";
// @ts-expect-error módulo .mjs sin tipos
import { alternatesXml, hreflangLinks } from "../../../scripts/generate-sitemap.mjs";

const SHELL = `<!DOCTYPE html>
<html lang="es" data-nav="site">
  <head>
    <title>Servicios</title>
    <link rel="canonical" href="https://vientonorte.io/servicios/" />
  </head>
  <body></body>
</html>`;

describe("static-locale", () => {
  it("rutas ES/EN con y sin base", () => {
    expect(localizedStaticPath("/servicios/", "en")).toBe("/en/servicios/");
    expect(localizedStaticPath("servicios", "es")).toBe("/servicios/");
    expect(staticHref("/servicios/", "en", "/qa/")).toBe("/qa/en/servicios/");
    expect(staticHref("/servicios/", "es", "/")).toBe("/servicios/");
    expect(parseStaticPath("/qa/en/servicios/", "/qa/")).toEqual({ locale: "en", path: "/servicios/" });
    expect(parseStaticPath("/servicios/#contacto")).toEqual({ locale: "es", path: "/servicios/" });
  });

  it("canonical propio y hreflang es/en/x-default a producción", () => {
    expect(staticCanonicalUrl("/servicios/", "en")).toBe("https://vientonorte.io/en/servicios/");
    expect(staticAlternates("/servicios/")).toEqual([
      { hreflang: "es", href: "https://vientonorte.io/servicios/" },
      { hreflang: "en", href: "https://vientonorte.io/en/servicios/" },
      { hreflang: "x-default", href: "https://vientonorte.io/servicios/" },
    ]);
    // Una ruta sin par EN no anuncia hreflang.
    expect(staticAlternates("/nosotros/")).toEqual([]);
    expect(staticHeadLinks("/nosotros/", "es")).toBe('<link rel="canonical" href="https://vientonorte.io/nosotros/" />');
  });

  it("<html lang> y head del idioma con un solo canonical", () => {
    expect(setHtmlLang(SHELL, "en")).toMatch(/<html lang="en" data-nav="site">/);
    const en = applyStaticLocaleHead(SHELL, "/servicios/", "en");
    expect(en).toMatch(/<html[^>]*\slang="en"/);
    expect(en).not.toMatch(/<html[^>]*\slang="es"/);
    expect(en.match(/rel="canonical"/g)).toHaveLength(1);
    expect(en).toContain('<link rel="canonical" href="https://vientonorte.io/en/servicios/" />');
    expect(readHreflangLinks(en).map((a) => a.hreflang)).toEqual(["es", "en", "x-default"]);
    // Idempotente: aplicar dos veces no duplica.
    const twice = applyStaticLocaleHead(en, "/servicios/", "en");
    expect(twice.match(/rel="canonical"/g)).toHaveLength(1);
    expect(twice.match(/hreflang=/g)).toHaveLength(3);
  });

  it("toggle ES↔EN al par (y a la home si no hay par)", () => {
    expect(staticLanguageSwitch("/servicios/", "es", "/qa/")).toMatchObject({
      targetLocale: "en",
      currentLocale: "es",
      href: "/qa/en/servicios/",
      hrefLang: "en",
      label: "es",
    });
    expect(staticLanguageSwitch("/servicios/", "en")).toMatchObject({ targetLocale: "es", href: "/servicios/" });
    expect(staticLanguageSwitch("/nosotros/", "es", "/qa/").href).toBe("/qa/");
  });

  it("el sitemap lee y escribe las alternates igual que el helper", () => {
    const html = applyStaticLocaleHead(SHELL, "/servicios/", "es");
    expect(hreflangLinks(html)).toEqual(readHreflangLinks(html));
    expect(alternatesXml(hreflangLinks(html))).toBe(sitemapAlternatesXml(readHreflangLinks(html)));
    expect(sitemapAlternatesXml(staticAlternates("/servicios/"))).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://vientonorte.io/en/servicios/" />',
    );
  });
});
