/**
 * Imágenes de /campo/ y /en/campo/ (Prospecto, 9-dic-2026): OG 1200×630 y póster 1280×720 por idioma,
 * peso razonable, y cada idioma apunta a su archivo en og:image, twitter:image y en el póster de la página.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render, localizeCampoShell } from "@/campo/entry-server";
import { CAMPO_POSTER } from "@/campo/campo-content";

const root = process.cwd();
const shell = readFileSync(resolve(root, "campo/index.html"), "utf8");

/** Dimensiones desde la cabecera: PNG (IHDR) y WebP (VP8 / VP8L / VP8X). */
function dimensions(file: string): { width: number; height: number } {
  const b = readFileSync(file);
  if (b.subarray(1, 4).toString("ascii") === "PNG") return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") {
    const chunk = b.subarray(12, 16).toString("ascii");
    if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  }
  throw new Error(`formato no reconocido: ${file}`);
}

const ASSETS = {
  es: { og: "public/images/campo/og-campo-1200.png", poster: "public/images/campo/campo-video-poster-v4.4.webp" },
  en: { og: "public/images/campo/og-campo-1200-en.png", poster: "public/images/campo/campo-video-poster-v4.4-en.webp" },
} as const;

describe.each(["es", "en"] as const)("imágenes de Campo (%s)", (locale) => {
  const og = resolve(root, ASSETS[locale].og);
  const poster = resolve(root, ASSETS[locale].poster);

  it("el OG existe, mide 1200×630 y pesa ≤ 150 KB", () => {
    expect(existsSync(og)).toBe(true);
    expect(dimensions(og)).toEqual({ width: 1200, height: 630 });
    expect(statSync(og).size).toBeLessThanOrEqual(150 * 1024);
  });

  it("el póster existe, mide 1280×720 y pesa ≤ 150 KB", () => {
    expect(existsSync(poster)).toBe(true);
    expect(dimensions(poster)).toEqual({ width: 1280, height: 720 });
    expect(statSync(poster).size).toBeLessThanOrEqual(150 * 1024);
  });

  it("og:image, twitter:image y el póster de la página apuntan al archivo del idioma", () => {
    const head = new DOMParser().parseFromString(localizeCampoShell(shell, locale), "text/html");
    const ogUrl = `https://vientonorte.io/images/campo/${locale === "es" ? "og-campo-1200.png" : "og-campo-1200-en.png"}`;
    expect(head.querySelector('meta[property="og:image"]')!.getAttribute("content")).toBe(ogUrl);
    expect(head.querySelector('meta[name="twitter:image"]')!.getAttribute("content")).toBe(ogUrl);
    expect(head.querySelector('meta[property="og:image:width"]')!.getAttribute("content")).toBe("1200");
    expect(head.querySelector('meta[property="og:image:height"]')!.getAttribute("content")).toBe("630");
    // JSON-LD «image» también apunta al OG del idioma
    const ld = [...head.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? "").join(" ");
    expect(ld).toContain(ogUrl);
    if (locale === "en") expect(ld).not.toContain("/images/campo/og-campo-1200.png");

    const body = new DOMParser().parseFromString(`<body>${render({ locale })}</body>`, "text/html");
    const posterSrc = body.querySelector("#video img[data-campo-poster]")!.getAttribute("src")!;
    expect(posterSrc).toBe(`/${CAMPO_POSTER[locale]}`);
    expect(posterSrc.endsWith(locale === "es" ? "campo-video-poster-v4.4.webp" : "campo-video-poster-v4.4-en.webp")).toBe(true);
  });
});
