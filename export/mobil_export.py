#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Export fuer die Handy-App
=========================
Liest die Daten aus report/dashboard.html von Kurs-Wellen, verschluesselt sie
mit AES-256-GCM und veroeffentlicht sie zusammen mit der App auf dem Zweig
gh-pages dieses Repositorys (GitHub Pages).

  python mobil_export.py --einrichten   Passwort festlegen (einmalig, fragt zweimal)
  python mobil_export.py                Daten verschluesseln und hochladen
  python mobil_export.py --ohne-push    nur verschluesseln, nichts hochladen
  python mobil_export.py --datei X      verschluesselte Daten nach X schreiben (zum Testen)

Das Passwort selbst wird nirgends gespeichert. Gespeichert wird nur der daraus
abgeleitete Schluessel, geschuetzt mit der Windows-Datenschutz-API (DPAPI) und
damit nur fuer dein Windows-Konto lesbar:
  %LOCALAPPDATA%\\kurs-wellen-mobil\\schluessel.dpapi

Dateiformat daten.enc (alle Zahlen Big Endian):
  4 Byte  "KWM1"
  4 Byte  PBKDF2-Runden
 16 Byte  Salz
 12 Byte  IV
  Rest    AES-256-GCM(gzip(JSON)), die 36 Kopfbytes sind als Zusatzdaten authentifiziert
"""

from __future__ import annotations

import argparse
import ctypes
import datetime as dt
import getpass
import gzip
import json
import os
import struct
import subprocess
import sys
import tempfile
from ctypes import wintypes
from pathlib import Path

MAGIE = b"KWM1"
RUNDEN = 600_000
MIN_LAENGE = 10
REPO = Path(__file__).resolve().parents[1]
PAKET_STANDARD = Path(r"C:\kurs_wellen_paket")
ABLAGE_STANDARD = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "kurs-wellen-mobil" / "schluessel.dpapi"
ZWEIG = "gh-pages"


# ----------------------------------------------------------------------------
# DPAPI: Schluessel nur fuer das eigene Windows-Konto lesbar ablegen
# ----------------------------------------------------------------------------

class _Blob(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]


def _dpapi(daten: bytes, schuetzen: bool) -> bytes:
    puffer = ctypes.create_string_buffer(daten, len(daten))
    ein = _Blob(len(daten), ctypes.cast(puffer, ctypes.POINTER(ctypes.c_char)))
    aus = _Blob()
    crypt32 = ctypes.windll.crypt32
    funktion = crypt32.CryptProtectData if schuetzen else crypt32.CryptUnprotectData
    ok = funktion(ctypes.byref(ein), "kurs-wellen-mobil" if schuetzen else None,
                  None, None, None, 0x1, ctypes.byref(aus))
    if not ok:
        raise OSError("Windows-Datenschutz-API meldet einen Fehler (" + str(ctypes.GetLastError()) + ")")
    try:
        return ctypes.string_at(aus.pbData, aus.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(aus.pbData)


def leite_schluessel_ab(passwort: str, salz: bytes, runden: int = RUNDEN) -> bytes:
    import hashlib
    return hashlib.pbkdf2_hmac("sha256", passwort.encode("utf-8"), salz, runden, dklen=32)


def speichere_schluessel(ablage: Path, salz: bytes, runden: int, schluessel: bytes) -> None:
    inhalt = json.dumps({"salz": salz.hex(), "runden": runden, "schluessel": schluessel.hex()}).encode()
    ablage.parent.mkdir(parents=True, exist_ok=True)
    ablage.write_bytes(_dpapi(inhalt, True))


def lade_schluessel(ablage: Path):
    if not ablage.exists():
        return None
    d = json.loads(_dpapi(ablage.read_bytes(), False))
    return bytes.fromhex(d["salz"]), int(d["runden"]), bytes.fromhex(d["schluessel"])


# ----------------------------------------------------------------------------
# Daten aus dem Dashboard lesen und verschluesseln
# ----------------------------------------------------------------------------

def lies_dashboard_daten(pfad: Path) -> dict:
    """Holt das Objekt hinter 'var DATEN = ' aus der fertigen Dashboard-Seite."""
    text = pfad.read_text(encoding="utf-8")
    marke = "var DATEN = "
    i = text.find(marke)
    if i < 0:
        raise ValueError(f"In {pfad} steht kein Datenblock (var DATEN). Ist das die Seite von dashboard.py?")
    daten, _ = json.JSONDecoder().raw_decode(text, i + len(marke))
    if not isinstance(daten, dict) or "werte" not in daten:
        raise ValueError(f"Der Datenblock in {pfad} hat nicht das erwartete Format.")
    return daten


def verschluessele(daten: dict, salz: bytes, runden: int, schluessel: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    roh = json.dumps(daten, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    kopf = MAGIE + struct.pack(">I", runden) + salz + os.urandom(12)
    iv = kopf[-12:]
    return kopf + AESGCM(schluessel).encrypt(iv, gzip.compress(roh, 9), kopf)


def entschluessele(blob: bytes, schluessel: bytes) -> dict:
    """Gegenprobe fuer Tests: dasselbe, was die App im Browser macht."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if blob[:4] != MAGIE:
        raise ValueError("kein daten.enc")
    kopf, iv = blob[:36], blob[24:36]
    return json.loads(gzip.decompress(AESGCM(schluessel).decrypt(iv, blob[36:], kopf)))


# ----------------------------------------------------------------------------
# Veroeffentlichen: gh-pages = App aus main:app + daten.enc, immer genau ein Commit
# ----------------------------------------------------------------------------

def _git(*args, eingabe: bytes | None = None, env=None) -> str:
    r = subprocess.run(["git", "-C", str(REPO), *args], input=eingabe, capture_output=True, env=env)
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr.decode('utf-8', 'replace').strip()}")
    return r.stdout.decode("utf-8", "replace").strip()


def veroeffentliche(blob: bytes, stand: str, push: bool = True) -> str:
    daten_id = _git("hash-object", "-w", "--stdin", eingabe=blob)
    leer_id = _git("hash-object", "-w", "--stdin", eingabe=b"")
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(os.environ, GIT_INDEX_FILE=os.path.join(tmp, "index"))
        _git("read-tree", "refs/heads/main:app", env=env)
        _git("update-index", "--add", "--cacheinfo", f"100644,{daten_id},daten.enc", env=env)
        _git("update-index", "--add", "--cacheinfo", f"100644,{leer_id},.nojekyll", env=env)
        baum = _git("write-tree", env=env)
    commit = _git("commit-tree", baum, "-m", f"Daten vom {stand}")
    _git("update-ref", f"refs/heads/{ZWEIG}", commit)
    if push:
        _git("push", "--force", "--quiet", "origin", f"{commit}:refs/heads/{ZWEIG}")
    return commit


# ----------------------------------------------------------------------------

def veroeffentlichtes_salz(runden: int = RUNDEN) -> bytes | None:
    """Salz der zuletzt veroeffentlichten daten.enc (Zweig gh-pages auf GitHub), sofern lesbar und
    mit denselben Runden erzeugt. Mit demselben Salz ergibt dasselbe Passwort auf jedem PC denselben
    Schluessel: Das Handy bleibt dann angemeldet, egal welcher PC zuletzt hochgeladen hat."""
    try:
        holen = subprocess.run(["git", "-C", str(REPO), "fetch", "--quiet", "origin", ZWEIG],
                               capture_output=True, timeout=60)
        if holen.returncode != 0:
            return None
        r = subprocess.run(["git", "-C", str(REPO), "show", "FETCH_HEAD:daten.enc"], capture_output=True, timeout=60)
    except Exception:
        return None
    kopf = r.stdout[:24] if r.returncode == 0 else b""
    if len(kopf) < 24 or kopf[:4] != MAGIE or struct.unpack(">I", kopf[4:8])[0] != runden:
        return None
    return kopf[8:24]


def einrichten(ablage: Path) -> int:
    print("Passwort fuer die Handy-App festlegen. Es wird nicht gespeichert, nur der daraus")
    print(f"abgeleitete Schluessel (geschuetzt fuer dein Windows-Konto) in {ablage}.")
    print("Auf dem Handy gibst du dasselbe Passwort einmal ein.")
    passwort = os.environ.get("KWM_PASSWORT")       # nur fuer automatische Tests
    if passwort is None:
        passwort = getpass.getpass("Passwort: ")
        if getpass.getpass("Noch einmal: ") != passwort:
            print("Die beiden Eingaben stimmen nicht ueberein. Nichts geaendert.")
            return 1
    if len(passwort) < MIN_LAENGE:
        print(f"Bitte mindestens {MIN_LAENGE} Zeichen. Die Datei liegt oeffentlich im Netz, das Passwort ist der einzige Schutz.")
        return 1
    salz = veroeffentlichtes_salz()
    if salz:
        print("Salz der veroeffentlichten Daten uebernommen: Mit demselben Passwort auf beiden PCs")
        print("bleibt das Handy angemeldet, egal welcher PC zuletzt hochgeladen hat.")
    else:
        salz = os.urandom(16)
    print("Schluessel wird abgeleitet ...")
    speichere_schluessel(ablage, salz, RUNDEN, leite_schluessel_ab(passwort, salz))
    print("Fertig. Ab jetzt laedt jeder Lauf die Daten verschluesselt hoch.")
    return 0


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description="Daten fuer die Handy-App verschluesseln und veroeffentlichen")
    ap.add_argument("--einrichten", action="store_true", help="Passwort festlegen")
    ap.add_argument("--paket", type=Path, default=PAKET_STANDARD, help="Ordner von Kurs-Wellen")
    ap.add_argument("--ablage", type=Path, default=ABLAGE_STANDARD, help=argparse.SUPPRESS)
    ap.add_argument("--ohne-push", action="store_true", help="gh-pages nur lokal bauen, nicht hochladen")
    ap.add_argument("--datei", type=Path, help="verschluesselte Daten zusaetzlich in diese Datei schreiben, nichts veroeffentlichen")
    a = ap.parse_args()

    if a.einrichten:
        return einrichten(a.ablage)

    zeit = dt.datetime.now().strftime("%d.%m.%Y %H:%M")
    gespeichert = lade_schluessel(a.ablage)
    if gespeichert is None:
        print(f"{zeit} Handy-Export: noch kein Passwort festgelegt. Einmalig: python \"{Path(__file__)}\" --einrichten")
        return 0
    salz, runden, schluessel = gespeichert
    daten = lies_dashboard_daten(a.paket / "report" / "dashboard.html")
    blob = verschluessele(daten, salz, runden, schluessel)
    if entschluessele(blob, schluessel)["stand"] != daten["stand"]:
        raise RuntimeError("Gegenprobe der Verschluesselung fehlgeschlagen")
    groesse = f"{len(blob) / 1024:.0f} KB"
    if a.datei:
        a.datei.write_bytes(blob)
        print(f"{zeit} Handy-Export: {a.datei} geschrieben ({groesse}, Kurse vom {daten['stand']})")
        return 0
    commit = veroeffentliche(blob, daten["stand"], push=not a.ohne_push)
    ziel = "lokal gebaut" if a.ohne_push else "hochgeladen"
    print(f"{zeit} Handy-Export: {len(daten['werte'])} Werte, Kurse vom {daten['stand']}, {groesse}, {ziel} ({commit[:7]})")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as fehler:      # im Lauf-Protokoll eine klare Zeile statt eines Tracebacks
        print(f"{dt.datetime.now():%d.%m.%Y %H:%M} Handy-Export fehlgeschlagen: {fehler}")
        sys.exit(1)
