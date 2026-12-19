# Kurs-Wellen mobil

Das Dashboard von Kurs-Wellen als App für das Smartphone: Signale, Depot,
Branchen, Watchlist, jeder Wert mit Chart, Ampel, Kennzahlen, fairem Wert, den Tests
(Wellen, Lücken, Trendlinien, Ausstieg, Trendfolge) und Verkaufsrechner samt Zielkurs, dazu die
Verkäufe mit Auswertung und das Trade-Tagebuch (nur lesen; eintragen geht am PC mit
`tagebuch.bat`). Die Inhalte sind dieselben wie in
`report/dashboard.html` am PC, die Bedienung ist für den Finger gebaut.

Der Chart kann wie am PC Linie, Tages- und Wochenkerzen sowie Kerzen im
Tagesverlauf (H4, H1, M5) zeigen, dazu wahlweise Ø 50/200, Volumen,
Hochs/Tiefs, Fair Value Gaps (auch die Lücken aus Tageskerzen) und
Trendlinien. Bei Werten im Depot zeigt eine blaue Linie den Einstand je Stück
mit Stückzahl und Gewinn oder Verlust; beim Antippen steht auch die
Veränderung zum Vortag. Bedienung: Antippen zeigt Datum und Kurs, gedrückt halten und
ziehen fährt die Kurse ab, seitlich wischen verschiebt, zwei Finger zoomen,
zweimal Antippen oder der Knopf im Chart stellt den Zeitraum zurück.

Adresse der App: **https://chris3175.github.io/kurs-wellen-mobil/**

## So funktioniert es

```
PC: kurs_wellen.py  ──>  report/dashboard.html
                              │
        export/mobil_export.py liest die Daten daraus,
        verschlüsselt sie (AES-256-GCM) und lädt sie hoch
                              │
GitHub Pages (Zweig gh-pages): App + daten.enc  ──>  Handy entschlüsselt mit deinem Passwort
```

- Das Handy zeigt den Stand des letzten Laufs am PC. Neue Kurse holt nur der PC.
- Ohne Netz zeigt die App den zuletzt geladenen Stand und sagt das oben an.
- Der Zweig `gh-pages` enthält immer genau einen Commit (App und aktuelle
  Daten), damit das Repository nicht mit jedem Lauf wächst. Frühere,
  verschlüsselte Datenstände können bei GitHub über ihre Commit-Nummer trotzdem
  noch eine Zeit lang abrufbar sein.

## Einrichten (einmalig, am PC)

1. Paket für die Verschlüsselung installieren:

       pip install cryptography

2. Passwort festlegen. Es wird nicht gespeichert, nur der daraus abgeleitete
   Schlüssel, geschützt für dein Windows-Konto
   (`%LOCALAPPDATA%\kurs-wellen-mobil\schluessel.dpapi`):

       python export\mobil_export.py --einrichten

   Nimm ein langes Passwort (mindestens 10 Zeichen, besser ein Satz). Die
   verschlüsselte Datei ist öffentlich abrufbar, das Passwort ist der einzige
   Schutz.

3. Ersten Stand hochladen:

       python export\mobil_export.py

Danach laden `kurs_wellen_start.bat` (Aufgabenplanung) und `depot_import.bat`
im Ordner `C:\kurs_wellen_paket` nach jedem Lauf automatisch hoch. Das Ergebnis
steht als eine Zeile „Handy-Export: …“ bei `kurs_wellen_start.bat` in `lauf.log`,
bei `depot_import.bat` im Konsolenfenster.

## Auf dem Handy

1. Die Adresse oben im Browser öffnen, Passwort eingeben, „Auf diesem Gerät
   merken“ angehakt lassen.
2. Als App ablegen:
   - **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“
   - **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“
3. Ab jetzt öffnet das Symbol die App ohne Browserleiste und ohne Passwort.

Unter **Mehr** stehen Darstellung (hell/dunkel), Hinweise aus dem
Depot-Import, alle Erklärungen und „Passwort auf diesem Gerät vergessen“.

## Sicherheit

- Öffentlich im Repository: der App-Code, der Erlösrechner und die
  verschlüsselte Datei `daten.enc`. Nicht im Repository: das PC-Programm,
  `transaktionen.csv`, `kurse.db`, deine Klartextdaten und der Schlüssel.
- Schlüssel: PBKDF2-SHA256 mit 600.000 Runden aus dem Passwort, Verschlüsselung
  AES-256-GCM mit neuem Zufallswert bei jedem Export. Ein falsches Passwort oder
  eine veränderte Datei wird erkannt.
- Auf dem Handy liegt der Schlüssel als nicht exportierbares Objekt im
  Browser-Speicher der App. Wer dein entsperrtes Handy hat, kann die App öffnen.
- Passwort ändern oder vergessen: im Ordner von Kurs-Wellen `handy_passwort.bat`
  doppelklicken (dasselbe wie `--einrichten` und danach ein Export). Das Handy
  fragt beim nächsten Öffnen nach dem neuen Passwort. Lädt mehr als ein PC
  hoch, auf jedem PC dasselbe Passwort festlegen: `--einrichten` übernimmt das
  Salz der veröffentlichten Datei, dann ergibt dasselbe Passwort auf allen PCs
  denselben Schlüssel, und das Handy bleibt angemeldet, egal welcher PC
  zuletzt hochgeladen hat. Frühere Datenstände, die
  noch abrufbar sind oder die jemand gespeichert hat, schützt weiterhin nur das
  alte Passwort. Deshalb schon beim ersten Mal ein starkes wählen.
- Die Seite ist für Suchmaschinen gesperrt (`noindex`), aber nicht geheim: wer
  die Adresse kennt, sieht die Sperrseite.

## Grenzen

- GitHub Pages hält Dateien bis zu 10 Minuten im Zwischenspeicher. Ein neuer
  Stand kann deshalb kurz verzögert ankommen; „Neu laden“ oben rechts holt ihn.
- Läuft die Aufgabenplanung mit „Unabhängig von der Benutzeranmeldung
  ausführen“, kann `git push` ohne angemeldete Sitzung an den
  GitHub-Zugangsdaten scheitern. Dann steht „Handy-Export fehlgeschlagen“ in
  `lauf.log`, und der nächste Lauf mit Anmeldung lädt hoch.
- Kurse sind nicht in Echtzeit. Nichts in der App ist eine Kauf- oder
  Verkaufsempfehlung; der Verkaufsrechner schätzt, die Bank rechnet verbindlich ab.

## Für Änderungen

| Datei | Zweck |
|---|---|
| `app/index.html`, `app/app.css`, `app/app.js` | die App |
| `app/krypto.js` | Entschlüsselung im Browser |
| `app/erloesrechner.js` | Kopie aus Kurs-Wellen, bei Änderungen dort mitkopieren |
| `app/sw.js` | Offline-Betrieb (Service Worker) |
| `export/mobil_export.py` | Verschlüsseln und Veröffentlichen |
| `export/symbole.py` | erzeugt die App-Symbole |
| `test/test_krypto.py` | Python verschlüsselt, App entschlüsselt (`python test\test_krypto.py`) |
| `test/test_erloesrechner.js` | Prüffälle des Erlösrechners (`node test\test_erloesrechner.js`) |

Änderungen an `app/` committen und auf `main` pushen; der nächste Export
veröffentlicht sie zusammen mit den Daten. Sofort geht es mit
`python export\mobil_export.py`.
