"""Ontcijfert JPEG's (of andere plaatjes) naar grijs, verkleind zoals de browserversie van de herkenning
(app/public/js/herken-worker.js): hooguit 2600 breed en 16 miljoen beeldpunten.

Gebruik: python -I automatisering/herkenning-meting/jpeg-grijs.py
Blijft draaien zolang er invoer is: per beeld eerst de lengte (4 bytes) en dan de bytes; het antwoord is een regel
"<breedte> <hoogte>" met daarachter de grijze pixels, of een regel "fout <melding>". Zo kost een scan in duizenden stroken niet
voor elke strook een nieuw proces en twee bestanden.
Hulp voor browserbladen.mjs.
"""
import io
import struct
import sys

from PIL import Image

invoer, uitvoer = sys.stdin.buffer, sys.stdout.buffer
while len(kop := invoer.read(4)) == 4:
    data = invoer.read(struct.unpack('>I', kop)[0])
    try:
        beeld = Image.open(io.BytesIO(data)).convert('L')
        factor = max(1, beeld.width / 2600, ((beeld.width * beeld.height) / 16e6) ** 0.5)
        if factor > 1:
            beeld = beeld.resize((int(beeld.width // factor), int(beeld.height // factor)), Image.LANCZOS)
        uitvoer.write(f'{beeld.width} {beeld.height}\n'.encode() + beeld.tobytes())
    except Exception as fout:
        uitvoer.write(('fout ' + ' '.join(str(fout).split()) + '\n').encode())
    uitvoer.flush()
