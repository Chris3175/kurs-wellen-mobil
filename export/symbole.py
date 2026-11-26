# Erzeugt die App-Symbole (PNG) in app/icons. Aufruf: python export/symbole.py
# Blaue Flaeche, weisse Welle, Punkt am Wellental (Kaufzone). Ohne Zusatzpakete ausser numpy.
import struct
import zlib
from pathlib import Path

import numpy as np

ZIEL = Path(__file__).resolve().parents[1] / "app" / "icons"
BLAU = np.array([42, 120, 214], float)
WEISS = np.array([255, 255, 255], float)


def png(pfad: Path, bild: np.ndarray) -> None:
    h, b, _ = bild.shape
    roh = b"".join(b"\x00" + bild[y].astype(np.uint8).tobytes() for y in range(h))
    def block(typ, daten):
        return struct.pack(">I", len(daten)) + typ + daten + struct.pack(">I", zlib.crc32(typ + daten) & 0xFFFFFFFF)
    pfad.write_bytes(b"\x89PNG\r\n\x1a\n" + block(b"IHDR", struct.pack(">IIBBBBB", b, h, 8, 2, 0, 0, 0))
                     + block(b"IDAT", zlib.compress(roh, 9)) + block(b"IEND", b""))


def symbol(n: int, inhalt: float) -> np.ndarray:
    """inhalt: Anteil der Kantenlaenge, den die Welle einnimmt (kleiner fuer maskierbare Symbole)."""
    y, x = np.mgrid[0:n, 0:n].astype(float) + 0.5
    u = (x / n - 0.5) / inhalt            # -0.5 .. 0.5 im Inhaltsbereich
    v = (y / n - 0.5) / inhalt
    # Welle ueber die Breite: oben beginnen, Tal, Berg, Tal (1,5 Perioden)
    amp, rand = 0.16, 0.40
    k = 3 * np.pi / (2 * rand)
    phase = k * (u + rand)
    welle = -amp * np.cos(phase)
    steigung = amp * k * np.sin(phase)
    abstand = np.abs(v - welle) / np.sqrt(1 + steigung ** 2)
    # runde Enden: ausserhalb der Breite zaehlt der Abstand zum Endpunkt
    for ue in (-rand, rand):
        ve = -amp * np.cos(k * (ue + rand))
        aussen = (u < -rand) if ue < 0 else (u > rand)
        abstand = np.where(aussen, np.sqrt((u - ue) ** 2 + (v - ve) ** 2), abstand)
    staerke, px = 0.042, 1 / (n * inhalt)
    linie = np.clip((staerke - abstand) / px + 0.5, 0, 1)
    # Punkt im ersten Wellental (Kaufzone), mit blauem Ring abgesetzt
    u0, v0 = -rand + np.pi / k, amp
    r = np.sqrt((u - u0) ** 2 + (v - v0) ** 2)
    ring = np.clip((0.115 - r) / px + 0.5, 0, 1)
    punkt = np.clip((0.078 - r) / px + 0.5, 0, 1)
    a = (np.maximum(linie * (1 - ring), punkt))[..., None]
    return BLAU * (1 - a) + WEISS * a


def main():
    ZIEL.mkdir(parents=True, exist_ok=True)
    for n in (192, 512):
        png(ZIEL / f"symbol-{n}.png", symbol(n, 0.78))
        png(ZIEL / f"symbol-maskierbar-{n}.png", symbol(n, 0.62))
    png(ZIEL / "apple-touch-icon.png", symbol(180, 0.74))
    png(ZIEL / "favicon-32.png", symbol(32, 0.9))
    print("Symbole in", ZIEL)


if __name__ == "__main__":
    main()
