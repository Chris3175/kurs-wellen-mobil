// Erlösrechner: reine Rechenfunktionen ohne Bildschirmbezug.
// Wird in dashboard.html eingebettet und mit Node getestet (test_erloesrechner.js).
//
// Rechtsgrundlagen (Stand der Recherche September 2026):
//  - Abgeltungsteuer 25 %, Soli 5,5 % darauf, Kirchensteuer 8 % oder 9 % darauf;
//    mit Kirchensteuer Kapitalertragsteuer = Ertrag / (4 + k), § 32d Abs. 1 EStG
//  - FIFO: zuerst gekaufte Stücke gelten als zuerst verkauft, § 20 Abs. 4 Satz 7 EStG
//  - Aktienverluste nur mit Aktiengewinnen verrechenbar, § 20 Abs. 6 Satz 4 EStG
//    (beim BVerfG anhängig, 2 BvL 3/21)
//  - Teilfreistellung Aktienfonds 30 %, Mischfonds 15 %, § 20 InvStG
//  - Vorabpauschalen mindern den Veräußerungsgewinn, § 19 Abs. 1 InvStG

var TEILFREISTELLUNG = { aktie: 0, aktienfonds: 0.30, mischfonds: 0.15, fonds: 0 };
var ARTEN = {
  aktie: "Aktie",
  aktienfonds: "Aktien-ETF / Aktienfonds (30 % frei)",
  mischfonds: "Mischfonds (15 % frei)",
  fonds: "Sonstiger Fonds (0 % frei)"
};

function cent(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }

function fifoVerbrauch(lose, stueck) {
  var rest = stueck, kosten = 0, teile = [];
  for (var i = 0; i < lose.length && rest > 1e-9; i++) {
    var los = lose[i];
    var nimm = Math.min(rest, los.stueck);
    var anteil = los.kosten * (nimm / los.stueck);
    teile.push({ datum: los.datum, stueck: nimm, kosten: anteil, einstand: los.kosten / los.stueck });
    kosten += anteil;
    rest -= nimm;
  }
  return { kosten: kosten, teile: teile, fehlend: rest > 1e-9 ? rest : 0 };
}

function steuerAuf(bemessung, kirchensteuer, kistSatz) {
  var k = kirchensteuer ? kistSatz / 100 : 0;
  var kapest = cent(bemessung / (4 + k));
  var soli = cent(kapest * 0.055);
  var kist = cent(kapest * k);
  return { kapest: kapest, soli: soli, kist: kist, summe: cent(kapest + soli + kist) };
}

// e: { lose, stueck, kurs, verkaufskosten, art, vorabpauschalen,
//      freibetragRest, aktienTopf, allgTopf, kirchensteuer, kistSatz }
function berechneVerkauf(e) {
  var art = e.art in TEILFREISTELLUNG ? e.art : "aktie";
  var istFonds = art !== "aktie";
  var brutto = e.stueck * e.kurs;
  var kostenVerkauf = e.verkaufskosten || 0;
  var erloesVorSteuer = brutto - kostenVerkauf;
  var fifo = fifoVerbrauch(e.lose || [], e.stueck);
  var vorab = istFonds ? (e.vorabpauschalen || 0) : 0;

  var gewinn = erloesVorSteuer - fifo.kosten - vorab;
  var tfSatz = TEILFREISTELLUNG[art];
  var teilfrei = gewinn * tfSatz;
  var relevant = gewinn - teilfrei;

  var aktienTopf = Math.max(0, e.aktienTopf || 0);
  var allgTopf = Math.max(0, e.allgTopf || 0);
  var freibetrag = Math.max(0, e.freibetragRest || 0);
  var v = { aktienTopf: 0, allgTopf: 0, freibetrag: 0, verlustInTopf: 0, zielTopf: null };

  var rest = relevant;
  if (rest > 0) {
    if (art === "aktie") { v.aktienTopf = Math.min(rest, aktienTopf); rest -= v.aktienTopf; }
    v.allgTopf = Math.min(rest, allgTopf); rest -= v.allgTopf;
    v.freibetrag = Math.min(rest, freibetrag); rest -= v.freibetrag;
  } else if (rest < 0) {
    v.verlustInTopf = -rest;
    v.zielTopf = art === "aktie" ? "aktien" : "allgemein";
    rest = 0;
  }
  var bemessung = cent(Math.max(0, rest));
  var steuer = steuerAuf(bemessung, e.kirchensteuer, e.kistSatz);
  var netto = cent(erloesVorSteuer - steuer.summe);

  return {
    brutto: cent(brutto),
    verkaufskosten: cent(kostenVerkauf),
    erloesVorSteuer: cent(erloesVorSteuer),
    anschaffung: cent(fifo.kosten),
    fifo: fifo,
    vorabpauschalen: cent(vorab),
    gewinn: cent(gewinn),
    teilfreistellungSatz: tfSatz,
    teilfreistellung: cent(teilfrei),
    steuerlichRelevant: cent(relevant),
    verrechnet: {
      aktienTopf: cent(v.aktienTopf), allgTopf: cent(v.allgTopf), freibetrag: cent(v.freibetrag)
    },
    verlust: v.verlustInTopf > 0 ? { betrag: cent(v.verlustInTopf), topf: v.zielTopf } : null,
    bemessung: bemessung,
    steuer: steuer,
    netto: netto,
    gewinnNachSteuer: cent(netto - fifo.kosten),
    effektiverSatz: gewinn > 0 ? steuer.summe / gewinn : 0,
    danach: {
      aktienTopf: cent(aktienTopf - v.aktienTopf + (v.zielTopf === "aktien" ? v.verlustInTopf : 0)),
      allgTopf: cent(allgTopf - v.allgTopf + (v.zielTopf === "allgemein" ? v.verlustInTopf : 0)),
      freibetrag: cent(freibetrag - v.freibetrag)
    },
    // Kurs, bei dem der Verkauf nach Kosten ohne Gewinn und Verlust aufgeht
    gewinnschwelle: e.stueck > 0 ? (fifo.kosten + kostenVerkauf + vorab) / e.stueck : null
  };
}

// Kleinster Kurs (auf den Cent), bei dem der Verkauf nach Kosten und Steuern mindestens
// zielNetto Gewinn bringt. e wie bei berechneVerkauf, e.kurs ist nur der Startwert der Suche.
// Der Gewinn nach Steuern steigt mit dem Kurs, deshalb genügt eine Intervallhalbierung.
function zielkurs(e, zielNetto) {
  if (!(e.stueck > 0) || !(zielNetto > 0)) return null;
  function gewinnBei(kurs) {
    var x = {};
    for (var k in e) x[k] = e[k];
    x.kurs = kurs;
    return berechneVerkauf(x).gewinnNachSteuer;
  }
  var lo = 0, hi = Math.max(e.kurs || 0, 1), n = 0;
  while (gewinnBei(hi) < zielNetto && n++ < 60) hi *= 2;
  if (gewinnBei(hi) < zielNetto) return null;
  for (var i = 0; i < 60; i++) {
    var mitte = (lo + hi) / 2;
    if (gewinnBei(mitte) >= zielNetto) hi = mitte; else lo = mitte;
  }
  var kurs = Math.ceil(hi * 100 - 1e-9) / 100;
  for (var a = 0; a < 200 && gewinnBei(kurs) < zielNetto; a++) kurs = cent(kurs + 0.01);
  for (var b = 0; b < 5 && kurs > 0.01 && gewinnBei(cent(kurs - 0.01)) >= zielNetto; b++) kurs = cent(kurs - 0.01);
  return kurs;
}

if (typeof module !== "undefined") {
  module.exports = { berechneVerkauf: berechneVerkauf, fifoVerbrauch: fifoVerbrauch, zielkurs: zielkurs,
                     steuerAuf: steuerAuf, TEILFREISTELLUNG: TEILFREISTELLUNG, ARTEN: ARTEN };
}
