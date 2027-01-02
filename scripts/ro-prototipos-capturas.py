#!/usr/bin/env python3
"""
Genera public/images/ro-prototipos/*.webp (capturas de la sección «Prototipos de trayectoria» de ro).

Determinista: mismas entradas → mismos bytes. Solo recorta, rellena con un color plano muestreado (nombre de
tercero tapado, sin posibilidad de recuperarlo) y reduce de tamaño. Nada de retoque a mano.

Fuentes:
  repo  → public/images/** (ya versionadas).
  figma → exports PNG de nodos concretos (conector de Figma, get_screenshot) que se pasan en --raw DIR.
          Los PNG crudos NO se versionan: algunos traen nombres de ejemplo que esta misma tabla tapa.

Uso: python3 scripts/ro-prototipos-capturas.py --raw /ruta/a/figma-raw
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public" / "images"
OUT = PUB / "ro-prototipos"

# nombre → (fuente, recorte (x0, y0, x1, y1) o None, rellenos [(x0, y0, x1, y1)], ancho máximo)
# Un relleno es (x0, y0, x1, y1[, color]). Se aplican sobre la imagen ya recortada, en coordenadas del recorte.
WHITE = (255, 255, 255)


def spec():
    return {
        "b1-transvip-system-design": ("repo:cases/transvip/system-design-proposito.png", None, [], 1200),
        "a1-sura-onboarding": ("repo:sura/ria-onboarding.png", (95, 212, 1406, 908), [], 1100),
        "d1-claro-tienda-equipos": ("repo:cases/claro/tienda-equipos-screen.png", None, [], 1200),
        "d1-claro-tienda-mobile": ("figma:d1-mobile-page.png", (38, 1228, 444, 2600), [], 406),
        "d2-claro-carrito-mobile": ("repo:vn-assets/claro-portal-carrito.png", (0, 0, 435, 1600), [], 435),
        "d3-claro-comparador": ("repo:vn-assets/claro-tienda-comparar.png", (0, 52, 1700, 1930), [], 1200),
        "c1-karri-calculadora": ("figma:karri-calc-tab.png", None, [], 383),
        "c3-karri-menu": ("figma:karri-menu.png", (143, 93, 518, 760), [(109, 73, 293, 99)], 375),
        "c3-karri-capacitacion": ("figma:karri-paso2.png", (205, 88, 527, 648), [(93, 64, 235, 92)], 322),
        "c4-karri-okrs": (
            "repo:karri/okrs-board.png",
            (100, 100, 3996, 2700),
            [(152, 1738, 285, 1774), (822, 1746, 950, 1778), (1508, 1727, 1648, 1762)],
            1600,
        ),
        "f1-avem-hero": ("figma:avem-home.png", (0, 0, 320, 560), [], 320),
        "f1-avem-plataforma": ("figma:avem-home.png", (0, 575, 320, 1220), [], 320),
        "h1-vecinal-onboarding": ("figma:h1-page.png", (0, 850, 1790, 1650), [], 1200),
        "h1-vecinal-categorias": ("figma:h1-page.png", (730, 1650, 1080, 2985), [], 350),
        "h2-landing-ecommerce": (
            "figma:h2-landing.png",
            (0, 360, 375, 1650),
            [(126, 323, 350, 339, WHITE), (126, 434, 350, 450, WHITE), (126, 602, 350, 618, WHITE), (126, 714, 350, 730, WHITE)],
            375,
        ),
        "h3-pedidos-inicio": ("figma:h3-food.png", None, [], 411),
        "h3-pedidos-detalle": ("figma:h3-detail.png", None, [], 411),
        "a5-sura-sistema-diseno": ("repo:sura/component-pipeline.png", None, [], 1200),
        "a6-sura-analisis-dei": ("repo:sura/ia-automation-dashboard.png", None, [], 1200),
        "a9-sura-celula-evolutiva": ("repo:sura/celula-evolutiva-flow.png", None, [], 1400),
        "b3-transvip-reserva-desktop": ("repo:transvip/app-desktop.png", None, [], 1100),
        "b3-transvip-reserva-mobile": ("repo:transvip/app-mobile.png", (60, 222, 485, 1060), [], 425),
        "b4-transvip-flujo-reserva": ("repo:sura/booking-flowchart.png", (0, 80, 1442, 1735), [], 1000),
        "c5-karri-registro-shopper": ("repo:vn-assets/karri-shopper-onboarding.png", (445, 187, 770, 638), [], 325),
        "d4-claro-internet-satelital": ("repo:vn-assets/claro-portal-mobile.jpg", None, [], 375),
        "f2-avex-landing": ("repo:vn-assets/avex-mobile.png", None, [], 1200),
        "f3-ava-alertas": ("repo:vn-assets/ava-alertas.png", None, [], 1200),
        "f4-valuesite-sitio-mobile": ("repo:vn-assets/valuesite-mobile.png", None, [], 1200),
    }


def load(src: str, raw: Path) -> Image.Image:
    kind, name = src.split(":", 1)
    path = (PUB / name) if kind == "repo" else (raw / name)
    im = Image.open(path)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))  # transparencia → blanco, no negro
        im = Image.alpha_composite(bg, im)
    return im.convert("RGB")


def render(name, src, box, fills, max_w, raw: Path) -> Path:
    im = load(src, raw)
    if box:
        im = im.crop(box)
    for fill in fills:
        x0, y0, x1, y1 = fill[:4]
        # color plano: el indicado, o el de un píxel de la propia imagen justo a la derecha del relleno
        px = fill[4] if len(fill) > 4 else im.getpixel((min(x1 + 6, im.width - 1), (y0 + y1) // 2))
        for x in range(x0, x1):
            for y in range(y0, y1):
                im.putpixel((x, y), px)
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / f"{name}.webp"
    im.save(out, "WEBP", quality=82, method=6)
    print(f"{name}: {im.width}x{im.height} {out.stat().st_size // 1024} KB")
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True, type=Path)
    ap.add_argument("--only", nargs="*")
    a = ap.parse_args()
    for name, (src, box, fills, max_w) in spec().items():
        if a.only and name not in a.only:
            continue
        render(name, src, box, fills, max_w, a.raw)
    return 0


if __name__ == "__main__":
    sys.exit(main())
