"""Hulp bij antwoordbladen.mjs: zet een pdf om naar PGM (P5, grijs), per bladzijde een bestand.

Gebruik:
  python -I antwoordbladen-render.py <invoer.pdf> <uitmap> <naam> <dpi> [--vuil <zaad>]

Schrijft <uitmap>/<naam>-pN.pgm en print die paden. Met --vuil wordt het blad een nagemaakte scan: minder contrast, vaagheid,
een kleine draaiing en ruis (zoals automatisering/vervuil.py, maar snel genoeg voor veel bladen). Met hetzelfde zaad komt er
hetzelfde uit. Vraagt pymupdf en Pillow (alleen voor de meting, niet voor de app).
"""
import random
import sys
from pathlib import Path

import pymupdf
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

RUIS = 18


def vervuil(beeld, dpi, kans):
    beeld = ImageEnhance.Contrast(beeld).enhance(0.8)
    beeld = beeld.filter(ImageFilter.GaussianBlur(radius=0.6 * dpi / 200))
    hoek = kans.choice((-1, 1)) * kans.uniform(0.4, 0.8)
    beeld = beeld.rotate(hoek, resample=Image.BICUBIC, expand=False, fillcolor=255)
    # Gelijk verdeelde ruis van -RUIS tot en met RUIS: bytes 0..2*RUIS erbij en RUIS eraf.
    tabel = bytes(i % (2 * RUIS + 1) for i in range(256))
    ruis = Image.frombytes("L", beeld.size, kans.randbytes(beeld.width * beeld.height).translate(tabel))
    return ImageChops.add(beeld, ruis, 1, -RUIS)


def main():
    invoer, uitmap, naam, dpi = sys.argv[1:5]
    dpi = int(dpi)
    kans = random.Random(int(sys.argv[6])) if "--vuil" in sys.argv else None
    for nummer, pagina in enumerate(pymupdf.open(invoer), start=1):
        pix = pagina.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY)
        beeld = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        if kans:
            beeld = vervuil(beeld, dpi, kans)
        uit = Path(uitmap) / f"{naam}-p{nummer}.pgm"
        uit.write_bytes(b"P5\n%d %d\n255\n" % beeld.size + beeld.tobytes())
        print(uit)


if __name__ == "__main__":
    main()
