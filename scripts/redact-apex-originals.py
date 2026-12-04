#!/usr/bin/env python3
"""
Reemplaza EN SITIO tres capturas sin redactar de public/images/ (el apex copia public/ completo).

Mismo nombre y formato (PNG), para que ninguna referencia dé 404. Determinista: mismas entradas → mismos bytes.
Orden: aplanar transparencia a blanco → relleno plano (sobre el original, ANTES de recortar o reducir) → recorte.
No hay desenfoque, pixelado ni overlay: los píxeles tapados no existen en el archivo de salida.
Sin EXIF, XMP, ICC, gAMA, sRGB, dpi ni texto (Pillow no escribe nada de eso si no se le pasa).

Las coordenadas son geometría de las mismas redacciones de «ro» (scripts/ro-prototipos-capturas.py, #409), pero en
coordenadas del original (el recorte de #409 desplaza x/y) y sin reducir tamaño.

Uso: python3 scripts/redact-apex-originals.py --src DIR_CON_ORIGINALES [--out public/images]
  DIR_CON_ORIGINALES: los 3 PNG originales con su nombre de archivo (salen del historial de git: `git show <sha>:<ruta>`).
Los originales NO se versionan aquí; scripts/apex-unredacted-image-sha256.json guarda solo sus hashes.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

# ruta bajo public/images → (recorte (x0, y0, x1, y1) o None, rellenos [(x0, y0, x1, y1)])
SPEC = {
    # tablero OKRs: 3 etiquetas de responsable con nombre propio. Solo relleno; mismas dimensiones que el original.
    "karri/okrs-board.png": (
        None,
        [(252, 1838, 385, 1874), (922, 1846, 1050, 1878), (1608, 1827, 1748, 1862)],
    ),
    # portal comercial: se quita el bloque de un tercero que está bajo el resumen del pedido (y ≥ 1600).
    "vn-assets/claro-portal-carrito.png": ((0, 0, 435, 1600), []),
    # comparador de tienda: se quita la barra superior con la dirección de una tienda (y < 52) y el pie (y ≥ 1930).
    "vn-assets/claro-tienda-comparar.png": ((0, 52, 1700, 1930), []),
}


def load(path: Path) -> Image.Image:
    im = Image.open(path)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))  # transparencia → blanco, no negro
        im = Image.alpha_composite(bg, im)
    return im.convert("RGB")


def render(rel: str, src: Path, out_dir: Path) -> None:
    box, fills = SPEC[rel]
    im = load(src)
    for x0, y0, x1, y1 in fills:
        # color plano: el de un píxel de la propia imagen justo a la derecha del relleno (igual que #409)
        px = im.getpixel((min(x1 + 6, im.width - 1), (y0 + y1) // 2))
        for x in range(x0, x1):
            for y in range(y0, y1):
                im.putpixel((x, y), px)
    if box:
        im = im.crop(box)
    out = out_dir / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, "PNG", optimize=True, compress_level=9)
    print(f"{rel}: {im.width}x{im.height} {out.stat().st_size // 1024} KB")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, type=Path)
    ap.add_argument("--out", type=Path, default=ROOT / "public" / "images")
    a = ap.parse_args()
    for rel in SPEC:
        render(rel, a.src / Path(rel).name, a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
