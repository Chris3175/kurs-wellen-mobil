# Prueft, dass die App (app/krypto.js) entschluesseln kann, was der Export verschluesselt.
# Aufruf: python test/test_krypto.py   (braucht Node und das Paket cryptography)
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent / "export"))
import mobil_export as me  # noqa: E402

PASSWORT = "test-passwort-äöü-123"
DATEN = {"stand": "01.02.2026 08:15", "fenster": 365, "zoneTief": 15, "zoneHoch": 85,
         "werte": [{"id": "SAP.DE", "name": "SAP <Test> & Co", "kurs": 123.45}], "hinweise": [], "verkaeufe": None}

fehler = 0
def pruefe(ok, text):
    global fehler
    print(("  ok    " if ok else "  FEHLT ") + text)
    fehler += 0 if ok else 1

salz = os.urandom(16)
schluessel = me.leite_schluessel_ab(PASSWORT, salz, 1000)
blob = me.verschluessele(DATEN, salz, 1000, schluessel)
pruefe(me.entschluessele(blob, schluessel) == DATEN, "Python: Hin und zurueck")
pruefe(blob[:4] == b"KWM1" and len(blob) > 52, "Kopf und Laenge")
blob2 = me.verschluessele(DATEN, salz, 1000, schluessel)
pruefe(blob[24:36] != blob2[24:36], "jeder Export hat ein neues IV")

manipuliert = bytearray(blob); manipuliert[5] ^= 1
try:
    me.entschluessele(bytes(manipuliert), schluessel); pruefe(False, "manipulierter Kopf wird abgelehnt")
except Exception:
    pruefe(True, "manipulierter Kopf wird abgelehnt")

with tempfile.TemporaryDirectory() as tmp:
    datei = Path(tmp) / "daten.enc"
    datei.write_bytes(blob)
    js = r"""
const K = require(process.argv[1]);
const fs = require("fs");
(async () => {
  const b = new Uint8Array(fs.readFileSync(process.argv[2]));
  const out = {};
  out.salz = K.salzHex(b);
  out.daten = await K.entschluessele(b, await K.schluessel(process.argv[3], b));
  try { await K.entschluessele(b, await K.schluessel("falsch", b)); out.falsch = "angenommen"; }
  catch (e) { out.falsch = "abgelehnt"; }
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
"""
    r = subprocess.run(["node", "-e", js, str(HIER.parent / "app" / "krypto.js"), str(datei), PASSWORT],
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        print(r.stderr)
    erg = json.loads(r.stdout) if r.returncode == 0 else {}
    pruefe(erg.get("daten") == DATEN, "Node/App entschluesselt die Python-Datei (mit Umlauten)")
    pruefe(erg.get("salz") == salz.hex(), "Salz aus dem Kopf gelesen")
    pruefe(erg.get("falsch") == "abgelehnt", "falsches Passwort wird abgelehnt")

d = me.lies_dashboard_daten
with tempfile.TemporaryDirectory() as tmp:
    seite = Path(tmp) / "dashboard.html"
    seite.write_text('<script>\nvar DATEN = {"stand":"x","werte":[{"name":"a<\\/b"}]};\n/*ui*/</script>', encoding="utf-8")
    pruefe(d(seite)["werte"][0]["name"] == "a</b", "Datenblock aus dashboard.html gelesen")

print("\nAlle Pruefungen bestanden." if not fehler else f"\n{fehler} Pruefung(en) fehlgeschlagen.")
sys.exit(1 if fehler else 0)
