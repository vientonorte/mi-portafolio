import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import es from "../../lib/i18n/locales/es";
import en from "../../lib/i18n/locales/en";

const root = process.cwd();
const indexHtml = readFileSync(resolve(root, "index.html"), "utf8");
const polijuegoPrivacy = readFileSync(
  resolve(root, "public/s/polijuego-privacy/index.html"),
  "utf8"
);
const sitemap = readFileSync(resolve(root, "public/sitemap.xml"), "utf8");

describe("SEO P0 · title home vs query", () => {
  it("home title is the consultoría y agencia UX canon", () => {
    expect(es.seo.pages.home.title).toBe(
      "Viento Norte · Consultoría y agencia UX para empresas en Chile"
    );
    expect(en.seo.pages.home.title).toBe(
      "Technology for business · Viento Norte"
    );
    expect(es.seo.pages.home.title.length).toBeLessThanOrEqual(62);
    expect(en.seo.pages.home.title.length).toBeLessThanOrEqual(60);
    expect(indexHtml).toContain(
      "<title>Viento Norte · Consultoría y agencia UX para empresas en Chile</title>"
    );
    expect(indexHtml).toContain('data-vn-route');
    expect(indexHtml).toContain('html[data-vn-route="inner"] #lcp-shell');
  });
});

describe("SEO P0 · /s/polijuego-privacy (única página /s/ publicada, fuera del sitemap)", () => {
  it("polijuego privacy is static, crawlable, and not FO /#/privacy", () => {
    expect(polijuegoPrivacy).toMatch(/<h1>\s*Privacidad · R\.A\.D\.A\.R\. El Polijuego\s*<\/h1>/);
    expect(polijuegoPrivacy).toContain("no account");
    expect(polijuegoPrivacy).toContain("no network for game content");
    expect(polijuegoPrivacy).toContain("AES-256-GCM vault on device");
    expect(polijuegoPrivacy).toContain("Keychain/Keystore ThisDeviceOnly");
    expect(polijuegoPrivacy).toContain("export JSON only on user action");
    expect(polijuegoPrivacy).toContain("purge rotates key and deletes file");
    expect(polijuegoPrivacy).toContain("no ads/analytics");
    expect(polijuegoPrivacy).toContain("Cero red de contenido");
    expect(polijuegoPrivacy).toContain(
      'rel="canonical" href="https://vientonorte.io/s/polijuego-privacy/"'
    );
    expect(polijuegoPrivacy).not.toContain("GTM-PM5LBQRP");
    expect(polijuegoPrivacy).not.toContain("gtag.js");
    expect(polijuegoPrivacy).not.toContain("/#/privacy");
    expect(polijuegoPrivacy).not.toContain("http-equiv=\"refresh\"");
    expect(polijuegoPrivacy).not.toMatch(/<form[\s>]/i);
    expect(polijuegoPrivacy).not.toContain("noIndex");
    expect(polijuegoPrivacy).not.toContain("Ley 21.719");
  });

  it("keeps VN chrome: skip-link, banner, principal nav, main#main, footer", () => {
    for (const s of [
      'href="/s/share.css"',
      'class="skip-link" href="#main"',
      "Ir al contenido principal",
      'role="banner"',
      'aria-label="Principal"',
      'id="main"',
      "<footer",
      'aria-label="Miga de pan"',
    ]) {
      expect(polijuegoPrivacy).toContain(s);
    }
    expect(polijuegoPrivacy).not.toContain('href="/s/news/"');
  });
});

describe("SEO P0 · sitemap HTTP only (canon 2026-09-27)", () => {
  it("lists home + /servicios/ + rubros + /noticias/ + /s/polijuego-privacy/: no otro /s/, no hash, no fichas", () => {
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect([...locs].sort()).toEqual([
      "https://vientonorte.io/",
      "https://vientonorte.io/campo/",
      "https://vientonorte.io/casos/mobiliario-edu/",
      "https://vientonorte.io/contacto/",
      "https://vientonorte.io/en/",
      "https://vientonorte.io/en/campo/",
      "https://vientonorte.io/en/servicios/",
      "https://vientonorte.io/nosotros/",
      "https://vientonorte.io/noticias/",
      "https://vientonorte.io/noticias/accesibilidad-transvip/",
      "https://vientonorte.io/noticias/automatizacion-sura/",
      "https://vientonorte.io/noticias/privacidad-flujo/",
      "https://vientonorte.io/privacidad/",
      "https://vientonorte.io/s/polijuego-privacy/",
      "https://vientonorte.io/servicios/",
      "https://vientonorte.io/servicios/web-dental/",
      "https://vientonorte.io/sobre-mi/",
    ]);
    expect(sitemap.replace("/s/polijuego-privacy/", "")).not.toContain("/s/");
    expect(sitemap).not.toContain("#");
    expect(sitemap).not.toContain("/news");
    expect(sitemap).not.toContain("/admin");
    expect(sitemap).not.toContain("finanzas.vientonorte.io");
    expect(sitemap).not.toMatch(/<lastmod>2026-08-/);
  });
});

describe("SEO P0 · legacy HTTP redirects (GSC)", () => {
  const legacyPortfolio = readFileSync(
    resolve(root, "public/mi-portafolio/index.html"),
    "utf8"
  );
  const legacyPoc = readFileSync(resolve(root, "public/poc/index.html"), "utf8");

  it(" /mi-portafolio refreshes to apex HTTP, not hash", () => {
    expect(legacyPortfolio).toContain('http-equiv="refresh"');
    expect(legacyPortfolio).toContain('content="0;url=https://vientonorte.io/"');
    expect(legacyPortfolio).toContain('name="robots" content="noindex, follow"');
    expect(legacyPortfolio).not.toContain('id="root"');
    expect(legacyPortfolio).not.toContain("/#/");
  });


  it("/poc refreshes straight to /servicios/ (no /s/consultoria/ hop, no hash)", () => {
    expect(legacyPoc).toContain('http-equiv="refresh"');
    expect(legacyPoc).toContain('content="0;url=../servicios/"');
    expect(legacyPoc).toContain('rel="canonical" href="https://vientonorte.io/servicios/"');
    expect(legacyPoc).toContain('name="robots" content="noindex, follow"');
    expect(legacyPoc).not.toContain('id="root"');
    expect(legacyPoc).not.toContain("/s/consultoria");
    expect(legacyPoc).not.toContain("/#/");
  });

  it("SPA fallback hops /poc to /servicios/ (HTTP), not /s/ nor hash", () => {
    expect(indexHtml).toContain('location.origin + "/servicios/"');
    expect(indexHtml).not.toContain('location.origin + "/s/consultoria/"');
    expect(indexHtml).not.toContain('location.origin + "/#/consultoria"');
  });

  it("bare /sobre-mi hops to the HTTP ficha, not a hash route", () => {
    expect(indexHtml).toContain('basePath + "sobre-mi/"');
    expect(indexHtml).not.toContain('basePath + "sobre-mi/#');
  });

  it("#/sobre-mi hops to /sobre-mi/ before the SPA mounts", () => {
    const head = indexHtml.slice(0, indexHtml.indexOf('<div id="root"'));
    expect(head).toContain('location.replace("%BASE_URL%sobre-mi/" + sms)');
    expect(head).toMatch(/\^#\\\/sobre-mi/);
    expect(head).not.toContain('location.replace("%BASE_URL%#/sobre-mi');
  });
});

describe("SEO P0 · /s/news purged", () => {
  it("does not ship public/s/news; public/news/ is only a noindex redirect to /noticias/ (S42 v3)", () => {
    expect(existsSync(resolve(root, "public/s/news"))).toBe(false);
    const newsDir = resolve(root, "public/news");
    expect(readdirSync(newsDir)).toEqual(["index.html"]);
    const hop = readFileSync(resolve(newsDir, "index.html"), "utf8");
    expect(hop).toContain('<meta name="robots" content="noindex, follow" />');
    expect(hop).toContain('<link rel="canonical" href="https://vientonorte.io/noticias/" />');
    expect(hop).toContain('<meta http-equiv="refresh" content="0;url=../noticias/" />');
    expect(hop).toContain("location.replace(");
    expect(hop).toContain("target.search = location.search");
    expect(hop).toContain("target.hash = location.hash");
    expect(existsSync(resolve(root, "public/images/news"))).toBe(false);
  });
});
