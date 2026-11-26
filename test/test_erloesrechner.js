// Prüft den Erlösrechner gegen von Hand gerechnete Fälle.  Aufruf: node test_erloesrechner.js
var R = require("../app/erloesrechner.js");
var fehler = 0;
function gleich(ist, soll, text) {
  var ok = Math.abs(ist - soll) < 0.005;
  console.log((ok ? "  ok    " : "  FEHLT ") + text + " (ist " + ist + ", soll " + soll + ")");
  if (!ok) fehler++;
}
function ja(b, text) { console.log((b ? "  ok    " : "  FEHLT ") + text); if (!b) fehler++; }

var basis = { lose: [{ datum: "2025-01-10", stueck: 10, kosten: 1001 }], stueck: 10, kurs: 150,
  verkaufskosten: 1, art: "aktie", vorabpauschalen: 0, freibetragRest: 0,
  aktienTopf: 0, allgTopf: 0, kirchensteuer: false, kistSatz: 9 };
function mit(x) { var o = JSON.parse(JSON.stringify(basis)); for (var k in x) o[k] = x[k]; return o; }

console.log("1. Aktie, ohne Kirchensteuer, ohne Freibetrag");
// 10 x 150 = 1500, minus 1 = 1499, minus 1001 = 498 Gewinn
// KapESt 498 * 0,25 = 124,50; Soli 124,50 * 0,055 = 6,8475 -> 6,85; Summe 131,35
var r = R.berechneVerkauf(basis);
gleich(r.gewinn, 498, "Gewinn");
gleich(r.steuer.kapest, 124.50, "Kapitalertragsteuer");
gleich(r.steuer.soli, 6.85, "Soli");
gleich(r.steuer.summe, 131.35, "Steuer gesamt");
gleich(r.netto, 1367.65, "Netto-Erlös 1499 - 131,35");
gleich(r.gewinnschwelle, 100.2, "Gewinnschwelle (1001 + 1) / 10");

console.log("2. Mit Kirchensteuer 9 %");
// 498 / 4,09 = 121,7604 -> 121,76; Soli 6,6968 -> 6,70; KiSt 10,9584 -> 10,96; Summe 139,42
r = R.berechneVerkauf(mit({ kirchensteuer: true, kistSatz: 9 }));
gleich(r.steuer.kapest, 121.76, "KapESt");
gleich(r.steuer.soli, 6.70, "Soli");
gleich(r.steuer.kist, 10.96, "Kirchensteuer");
gleich(r.steuer.summe, 139.42, "Summe");
ja(Math.abs(r.effektiverSatz - 0.27996) < 0.0002, "effektiver Satz rund 27,99 %");

console.log("3. Kirchensteuer 8 %, Kontrolle effektiver Satz 27,82 %");
r = R.berechneVerkauf(mit({ kurs: 200.2, kirchensteuer: true, kistSatz: 8 })); // Gewinn 1000
gleich(r.gewinn, 1000, "Gewinn 1000");
gleich(r.steuer.summe, 278.19, "245,10 + 13,48 + 19,61");

console.log("4. Freibetrag 300 teilweise");
r = R.berechneVerkauf(mit({ freibetragRest: 300 }));
gleich(r.verrechnet.freibetrag, 300, "Freibetrag verbraucht");
gleich(r.bemessung, 198, "Bemessung");
gleich(r.steuer.summe, 52.22, "49,50 + 2,72");
gleich(r.danach.freibetrag, 0, "Freibetrag danach");

console.log("5. Freibetrag größer als Gewinn");
r = R.berechneVerkauf(mit({ freibetragRest: 1000 }));
gleich(r.steuer.summe, 0, "keine Steuer");
gleich(r.danach.freibetrag, 502, "Freibetrag danach 1000 - 498");

console.log("6. FIFO über zwei Kaufposten, Teilverkauf");
// Lose 5 Stk / 401 und 5 Stk / 601; Verkauf 7 @ 130, Kosten 1
// Einstand 401 + 601 * 2/5 = 641,40; Erlös 909; Gewinn 267,60
r = R.berechneVerkauf(mit({ lose: [{ datum: "2025-01-10", stueck: 5, kosten: 401 },
                                   { datum: "2025-03-10", stueck: 5, kosten: 601 }],
                            stueck: 7, kurs: 130 }));
gleich(r.anschaffung, 641.40, "Anschaffungskosten FIFO");
gleich(r.gewinn, 267.60, "Gewinn");
ja(r.fifo.teile.length === 2 && r.fifo.teile[0].datum === "2025-01-10", "ältester Posten zuerst");

console.log("7. Verlusttöpfe bei Aktie: erst Aktientopf, dann allgemeiner Topf");
r = R.berechneVerkauf(mit({ aktienTopf: 200, allgTopf: 100 }));
gleich(r.verrechnet.aktienTopf, 200, "Aktientopf");
gleich(r.verrechnet.allgTopf, 100, "allgemeiner Topf");
gleich(r.bemessung, 198, "Rest");

console.log("8. Verlusttöpfe bei ETF: Aktientopf darf nicht verrechnet werden");
r = R.berechneVerkauf(mit({ art: "aktienfonds", aktienTopf: 200, allgTopf: 100 }));
gleich(r.verrechnet.aktienTopf, 0, "Aktientopf unberührt");
gleich(r.teilfreistellung, 149.4, "Teilfreistellung 30 % von 498");
gleich(r.steuerlichRelevant, 348.6, "70 % von 498");
gleich(r.verrechnet.allgTopf, 100, "allgemeiner Topf");
gleich(r.bemessung, 248.6, "Bemessung");
gleich(r.danach.aktienTopf, 200, "Aktientopf bleibt");

console.log("9. ETF mit Vorabpauschalen");
// Gewinn 498 - 100 = 398; 30 % frei -> 278,60
r = R.berechneVerkauf(mit({ art: "aktienfonds", vorabpauschalen: 100 }));
gleich(r.gewinn, 398, "Gewinn nach Vorabpauschalen");
gleich(r.bemessung, 278.6, "Bemessung");
r = R.berechneVerkauf(mit({ vorabpauschalen: 100 }));
gleich(r.gewinn, 498, "bei Aktien wirken Vorabpauschalen nicht");

console.log("10. Verlust bei Aktie landet im Aktientopf");
r = R.berechneVerkauf(mit({ kurs: 70 })); // 699 - 1001 = -302
gleich(r.gewinn, -302, "Verlust");
gleich(r.steuer.summe, 0, "keine Steuer");
ja(r.verlust && r.verlust.topf === "aktien" && Math.abs(r.verlust.betrag - 302) < 0.005, "302 in den Aktientopf");
gleich(r.danach.aktienTopf, 302, "Aktientopf danach");

console.log("11. Verlust bei Aktien-ETF: 70 % zählen, allgemeiner Topf");
r = R.berechneVerkauf(mit({ kurs: 70, art: "aktienfonds" }));
ja(r.verlust.topf === "allgemein" && Math.abs(r.verlust.betrag - 211.4) < 0.005, "211,40 in den allgemeinen Topf");

console.log("12. Mehr Stück verkauft als vorhanden");
r = R.berechneVerkauf(mit({ stueck: 12 }));
gleich(r.fifo.fehlend, 2, "2 Stück ohne Einstand gemeldet");

console.log("13. Mischfonds 15 %");
r = R.berechneVerkauf(mit({ art: "mischfonds" }));
gleich(r.bemessung, 423.3, "85 % von 498");

console.log("14. Zielkurs: Kurs für einen Wunschgewinn nach Steuern");
// Basis: 10 Stück, Einstand 1001, Verkaufskosten 1, Aktie, keine Töpfe.
// Gewinn G vor Steuern: 10 * Kurs - 1 - 1001. Steuer = G * 0,25 * 1,055 = 0,26375 G.
// Netto-Gewinn 250: G = 250 / (1 - 0,26375) = 339,5 -> Kurs 134,15; wegen der Cent-Rundung der
// Steuer (84,875 -> 84,88) ergibt 134,15 erst 249,95, also ist der kleinste passende Kurs 134,16.
var z = R.zielkurs(basis, 250);
gleich(z, 134.16, "250 € netto: Zielkurs 134,16");
gleich(R.berechneVerkauf(mit({ kurs: z })).gewinnNachSteuer >= 250 ? 1 : 0, 1, "bei diesem Kurs sind es mindestens 250 €");
gleich(R.berechneVerkauf(mit({ kurs: z - 0.01 })).gewinnNachSteuer < 250 ? 1 : 0, 1, "einen Cent tiefer reicht es nicht");
// ohne Steuer (Freibetrag deckt alles): G = 250, Kurs = (1002 + 250) / 10 = 125,20
gleich(R.zielkurs(mit({ freibetragRest: 1000 }), 250), 125.20, "mit Freibetrag 1000 € keine Steuer: 125,20");
// Kirchensteuer 9 %: Steuer = G / 4,09 * 1,145 = 0,279951 G; G = 250 / 0,720049 = 347,21 -> Kurs 134,92
gleich(R.zielkurs(mit({ kirchensteuer: true, kistSatz: 9 }), 250), 134.92, "mit Kirchensteuer 9 %: 134,92");
// Verlusttopf 5000 € deckt den Gewinn 100: Kurs = (1002 + 100) / 10 = 110,20
gleich(R.zielkurs(mit({ aktienTopf: 5000 }), 100), 110.20, "Aktienverlusttopf deckt den Gewinn: 110,20");
// Aktien-ETF: 30 % frei. Gewinn G, steuerlich 0,7 G, Steuer 0,7 G * 0,26375 = 0,184625 G; G = 100 / 0,815375 = 122,64
// Kurs = (1002 + 122,6416) / 10 = 112,4642, auf den nächsten Cent: 112,47
gleich(R.zielkurs(mit({ art: "aktienfonds" }), 100), 112.47, "Teilfreistellung 30 %: Kurs 112,47");
// Gegenprobe über alle Cent-Kurse von 120 bis 140
var erster = null;
for (var k = 12000; k <= 14000; k++) { if (R.berechneVerkauf(mit({ kurs: k / 100 })).gewinnNachSteuer >= 250) { erster = k / 100; break; } }
gleich(R.zielkurs(basis, 250), erster, "stimmt mit dem ersten passenden Cent-Kurs überein");
ja(R.zielkurs(mit({ stueck: 0 }), 250) === null, "ohne Stück kein Zielkurs");
ja(R.zielkurs(basis, 0) === null && R.zielkurs(basis, -5) === null, "Wunschgewinn muss positiv sein");
// Position, die im Minus liegt: Zielkurs liegt über dem aktuellen Kurs
ja(R.zielkurs(mit({ kurs: 50 }), 250) > 120, "unabhängig vom aktuellen Kurs (Startwert 50)");
ja(R.zielkurs(mit({ stueck: 0.5, lose: [{ datum: "2025-01-10", stueck: 0.5, kosten: 50.5 }] }), 100) > 200, "Bruchstück-Position: Kurs > 200");

console.log(fehler ? fehler + " Prüfung(en) fehlgeschlagen." : "\nAlle Prüfungen bestanden.");
process.exit(fehler ? 1 : 0);
