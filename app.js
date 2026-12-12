// Kurs-Wellen fuer das Smartphone.
// Inhalt wie report/dashboard.html am PC (Signale, Depot, Watchlist, Wert mit Chart,
// Kennzahlen, fairer Wert, Wellen-Test, Verkauf rechnen, Verkaeufe), Bedienung fuer den Finger.
(function () {
  "use strict";

  // ---------- Formate ----------
  var nf2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nf1 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var nf4 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });
  var nf0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
  function leer(x) { return x == null || isNaN(x); }
  function eur(x) { return leer(x) ? "–" : nf2.format(x) + " €"; }
  function eurKurz(x) { return leer(x) ? "–" : (Math.abs(x) >= 10000 ? nf0.format(x) : nf2.format(x)) + " €"; }
  function zahl(x) { return leer(x) ? "–" : nf2.format(x); }
  function pz(x) { return leer(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf1.format(Math.abs(x * 100)) + " %"; }
  function eurVz(x) { return leer(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf2.format(Math.abs(x)) + " €"; }
  function kl(x) { return x > 0 ? "plus" : x < 0 ? "minus" : ""; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function datumDe(iso) { if (!iso) return "–"; var t = String(iso).slice(0, 10).split("-"); return t[2] + "." + t[1] + "." + t[0]; }
  function $(id) { return document.getElementById(id); }

  // ---------- Speicher ----------
  function lade(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
  function sichere(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} }
  var Z = lade("kwm-ansicht-v1");
  var einst = lade("kwm-rechner-v1");
  var ZR = { "1M": 31, "3M": 92, "6M": 183, "1J": 365, "3J": 1095 };
  // Kerzen im Tagesverlauf (wie am PC): Zeitraeume in Handelstagen, je Raster eigene Auswahl
  var RASTER_NAME = { tag: "Tag", h4: "H4", h1: "H1", m5: "M5" };
  var RASTER_TEXT = { tag: "Tageskerzen", h4: "4-Stunden-Kerzen", h1: "Stunden-Kerzen", m5: "5-Minuten-Kerzen" };
  var ZRI = { h4: [["1M", 21], ["3M", 63]], h1: [["1W", 5], ["2W", 10], ["1M", 21]], m5: [["1T", 1], ["3T", 3]] };
  var ZRI_STANDARD = { h4: "3M", h1: "2W", m5: "1T" };
  if (!ZR[Z.zr]) Z.zr = "1J";
  if (Z.dar !== "kerze") Z.dar = "linie";
  if (!RASTER_NAME[Z.raster]) Z.raster = "tag";
  if (!Z.zri || typeof Z.zri !== "object") Z.zri = {};
  Object.keys(ZRI).forEach(function (r) { if (!ZRI[r].some(function (e) { return e[0] === Z.zri[r]; })) Z.zri[r] = ZRI_STANDARD[r]; });
  if (Z.wvar !== "filter") Z.wvar = "regel";
  if (Z.lvar !== "mitte") Z.lvar = "abpraller";
  if (Z.lstopp !== "kerze") Z.lstopp = "kante";
  if (["marke", "abprall", "ausbruch"].indexOf(Z.tvar) < 0) Z.tvar = "marke";
  if (["wellen", "luecken", "trend", "ausstieg", "trendfolge"].indexOf(Z.test) < 0) Z.test = "wellen";
  if (Z.avar !== "ausbruch") Z.avar = "kauf";
  if (!RASTER_NAME[Z.araster]) Z.araster = "tag";
  ["hl", "fvg", "fvgtag", "tl", "ma", "vol", "rsi"].forEach(function (k) { if (Z[k] == null) Z[k] = true; });
  if (Z.tab === "wellen") Z.tab = "tests";     // frueher eigener Reiter, jetzt unter "Tests"
  Z.tab = Z.tab || "kennzahlen"; Z.dsort = Z.dsort || "standard"; Z.wsort = Z.wsort || "standard";
  Z.wfilter = Z.wfilter || "alle"; Z.dansicht = Z.dansicht || "positionen";
  if (Z.vansicht !== "tagebuch") Z.vansicht = "verkaeufe";
  if (Z.tbart !== "verkauf") Z.tbart = "kauf";
  if (["offen", "eigene", "alle"].indexOf(Z.tbfilter) < 0) Z.tbfilter = "eigene";
  if (Z.tbzeit !== "zeitnah") Z.tbzeit = "alle";
  function sichereZ() { sichere("kwm-ansicht-v1", Z); }

  // IndexedDB: der Schluessel als nicht exportierbares CryptoKey-Objekt
  function idb(modus, arbeit) {
    return new Promise(function (ok, fehler) {
      var anf = indexedDB.open("kurs-wellen-mobil", 1);
      anf.onupgradeneeded = function () { anf.result.createObjectStore("kv"); };
      anf.onerror = function () { fehler(anf.error); };
      anf.onsuccess = function () {
        var db = anf.result, tx = db.transaction("kv", modus), r = arbeit(tx.objectStore("kv"));
        tx.oncomplete = function () { db.close(); ok(r && r.result); };
        tx.onerror = tx.onabort = function () { db.close(); fehler(tx.error); };
      };
    });
  }
  function idbHole(k) { return idb("readonly", function (s) { return s.get(k); }).catch(function () { return null; }); }
  function idbSetze(k, v) { return idb("readwrite", function (s) { s.put(v, k); }); }
  function idbLoesche(k) { return idb("readwrite", function (s) { s.delete(k); }).catch(function () {}); }

  // ---------- Laden und Entsperren ----------
  var D = null, schluessel = null, datei = null, geladenUm = 0;

  function holeDatei() {
    return fetch("daten.enc?v=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (r.status === 404) throw { art: "fehlt" };
      if (!r.ok) throw { art: "netz" };
      var offline = r.headers.get("X-KWM-Offline") === "1";
      return r.arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), offline: offline }; });
    }, function () { throw { art: "netz" }; });
  }

  function zeigeStart(text, mitSperre, mitErneut) {
    $("app").hidden = true; $("start").hidden = false;
    $("start-text").textContent = text;
    $("sperre").hidden = !mitSperre; $("erneut").hidden = !mitErneut;
    if (mitSperre) setTimeout(function () { $("passwort").focus(); }, 50);
  }
  function startFehler(e) {
    if (e && e.art === "fehlt") zeigeStart("Noch keine Daten veröffentlicht. Am PC einmal den Handy-Export ausführen (siehe README).", false, true);
    else if (e && e.art === "netz") zeigeStart("Keine Verbindung und noch kein gespeicherter Stand auf diesem Gerät.", false, true);
    else zeigeStart("Die Datei ließ sich nicht lesen: " + ((e && e.message) || e), false, true);
  }

  async function start() {
    zeigeStart("Daten werden geladen …");
    try { datei = await holeDatei(); Krypto.leseKopf(datei.bytes); } catch (e) { return startFehler(e); }
    var gespeichert = await idbHole("schluessel");
    if (gespeichert && gespeichert.salz === Krypto.salzHex(datei.bytes)) {
      try { var d = await Krypto.entschluessele(datei.bytes, gespeichert.key); schluessel = gespeichert.key; return oeffne(d); }
      catch (e) { /* Schluessel passt nicht mehr */ }
    }
    zeigeStart(gespeichert ? "Das Passwort wurde am PC neu festgelegt. Bitte das neue Passwort eingeben." : "Die Daten sind verschlüsselt. Passwort vom PC-Export eingeben.", true);
  }

  $("sperre").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var pw = $("passwort").value, knopf = $("entsperren");
    if (!pw) return;
    knopf.disabled = true; knopf.textContent = "Prüfe …"; $("sperre-fehler").textContent = "";
    try {
      var key = await Krypto.schluessel(pw, datei.bytes);
      var d = await Krypto.entschluessele(datei.bytes, key);
      schluessel = key;
      if ($("merken").checked) { try { await idbSetze("schluessel", { salz: Krypto.salzHex(datei.bytes), key: key }); } catch (e) {} }
      else await idbLoesche("schluessel");
      $("passwort").value = "";
      oeffne(d);
    } catch (e) {
      $("sperre-fehler").textContent = e && e.name === "OperationError" ? "Das Passwort passt nicht." : "Fehler beim Entschlüsseln: " + (e.message || e);
    } finally { knopf.disabled = false; knopf.textContent = "Öffnen"; }
  });
  $("erneut").addEventListener("click", start);

  async function neuLaden(still) {
    var k = $("neu-laden");
    k.classList.add("dreht");
    try {
      var neu = await holeDatei();
      var d;
      try { d = await Krypto.entschluessele(neu.bytes, schluessel); }
      catch (e) { datei = neu; await idbLoesche("schluessel"); zeigeStart("Das Passwort wurde am PC neu festgelegt. Bitte das neue Passwort eingeben.", true); return; }
      datei = neu; oeffne(d);
    } catch (e) {
      if (!still) zeigeOffline("Neu laden nicht möglich: keine Verbindung. Angezeigt wird der Stand vom " + (D ? D.stand : "–") + ".");
    } finally { k.classList.remove("dreht"); }
  }
  $("neu-laden").addEventListener("click", function () { neuLaden(false); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && D && Date.now() - geladenUm > 10 * 60 * 1000) neuLaden(true);
  });

  function zeigeOffline(text) { var el = $("offline"); el.hidden = !text; el.textContent = text || ""; }

  function oeffne(d) {
    D = d; geladenUm = Date.now();
    bereite();
    $("start").hidden = true; $("app").hidden = false;
    zeigeOffline(datei && datei.offline ? "Offline. Angezeigt wird der zuletzt geladene Stand, Kurse vom " + D.stand + "." : "");
    zeichne(true);
  }

  // ---------- Abgeleitete Zahlen (wie am PC) ----------
  var TREND = { aufwaerts: "aufwärts", abwaerts: "abwärts", seitwaerts: "seitwärts", unbekannt: "unbekannt" };
  var WARN_TAGE = 14;
  var gehalten = [], depotwert = 0, einstand = 0, tagAend = 0, gv = 0, branchenWert = {}, branchenSumme = 0, SIG = [], sigJeId = {}, jeId = {};
  function hat(w) { return w.stueck > 1e-9; }
  function positionswerte(w) {
    var kosten = (w.lose || []).reduce(function (s, l) { return s + l.kosten; }, 0);
    var wert = w.kurs != null && w.euro ? w.stueck * w.kurs : null;
    return { kosten: kosten, wert: wert, gv: wert != null ? wert - kosten : null };
  }
  function zoneInfo(w) {
    if (!w.zone) return null;
    if (w.zone === "tief") return w.trend === "abwaerts" ? { text: "Tief, Abwärtstrend", zeichen: "⚠", klasse: "z-ernst" } : { text: "Kaufzone", zeichen: "▼", klasse: "z-gut" };
    if (w.zone === "hoch") return { text: hat(w) ? "Verkaufszone" : "Oberes Ende", zeichen: "▲", klasse: "z-warnung" };
    return { text: "Mitte", zeichen: "●", klasse: "z-neutral" };
  }
  function inTagenText(n) { return n === 0 ? "heute" : n === 1 ? "morgen" : "in " + n + " T"; }
  function terminTexte(w) {
    var t = w.termine || {}, teile = [];
    if (t.zahlen && t.zahlen.inTagen <= WARN_TAGE) teile.push({ kurz: "Zahlen " + inTagenText(t.zahlen.inTagen), lang: "Quartalszahlen am " + datumDe(t.zahlen.datum) });
    if (t.exDividende && t.exDividende.inTagen <= WARN_TAGE) teile.push({ kurz: "Ex-Div. " + inTagenText(t.exDividende.inTagen), lang: "Ex-Dividenden-Tag " + datumDe(t.exDividende.datum) });
    return teile;
  }
  function fairAbstand(w) {
    var f = w.fair;
    if (!f || f.status !== "ok" || !f.werte.neutral || w.kurs == null || !w.euro) return null;
    return w.kurs / f.werte.neutral - 1;
  }
  function abstandText(a) { return a == null ? "" : Math.abs(a) < 0.005 ? "Kurs etwa gleich" : "Kurs " + nf1.format(Math.abs(a) * 100) + " % " + (a < 0 ? "darunter" : "darüber"); }
  function branchenAnteil(b) { return branchenSumme ? (branchenWert[b] || 0) / branchenSumme : 0; }

  // ---------- Ampel (wie im Dashboard am PC, ampel.py) ----------
  var LICHTER = ["bewertung", "lage", "trend", "marke"], RUECK_LICHTER = ["lage", "trend", "marke"];
  var LICHT = { bewertung: "Bewertung", lage: "Lage", trend: "Trend", marke: "Marke" };
  var FARBE = { gruen: "grün", gelb: "gelb", rot: "rot" };
  var FAIR_GRAU = { etf: "Fonds", negativ: "nicht sinnvoll", fehlend: "keine Daten", keins: "ausgenommen" };
  function lichtKurz(w, n) {
    var l = w.ampel && w.ampel[n];
    if (!l || !l.f) {
      if (n === "bewertung") return w.fair && w.fair.status !== "ok" ? FAIR_GRAU[w.fair.status] || "keine" : "keine";
      if (n === "marke" && l && l.ohne) return "keine Hochs/Tiefs";
      return "zu wenig Kurse";
    }
    if (n === "bewertung") return Math.abs(l.abstand) < 0.005 ? "etwa fair" : Math.round(Math.abs(l.abstand) * 100) + " % " + (l.abstand < 0 ? "unter" : "über") + " fair";
    if (n === "lage") return "Rang " + Math.round(l.rang) + " · " + (l.zone === "tief" ? "Kaufzone" : l.zone === "hoch" ? "oberes Ende" : "Mitte");
    if (n === "trend") return TREND[l.trend] || l.trend;
    if (l.crv != null) return "Chance/Risiko " + nf1.format(l.crv);
    return l.stuetze == null ? "kein Tief darunter" : "kein Hoch darüber";
  }
  function lichtPunkt(f) { return '<span class="licht ' + (f || "grau") + '"></span>'; }
  function ampelPunkte(w) {
    if (!w.ampel) return "";
    return '<span class="ampel" aria-label="' + esc(LICHTER.map(function (n) { return LICHT[n] + " " + (w.ampel[n].f ? FARBE[w.ampel[n].f] : "grau"); }).join(", ")) + '">' +
      LICHTER.map(function (n) { return lichtPunkt(w.ampel[n].f); }).join("") + "</span>";
  }
  function ampelWert(w) { return w.ampel ? w.ampel.gruen - w.ampel.rot + w.ampel.gruen / 10 : null; }

  function bereite() {
    jeId = {}; D.werte.forEach(function (w) { jeId[w.id] = w; });
    gehalten = D.werte.filter(hat);
    depotwert = 0; einstand = 0; tagAend = 0; branchenWert = {}; branchenSumme = 0;
    gehalten.forEach(function (w) {
      var p = positionswerte(w); if (p.wert == null) return;
      depotwert += p.wert; einstand += p.kosten;
      if (w.tag != null) tagAend += p.wert * (1 - 1 / (1 + w.tag));
      var b = w.branche || "unbekannt";
      branchenWert[b] = (branchenWert[b] || 0) + p.wert; branchenSumme += p.wert;
    });
    gv = depotwert - einstand;
    SIG = []; sigJeId = {};
    D.werte.forEach(function (w) {
      // ETFs und Fonds: keine Signale, wie im Dashboard am PC (Schalter SIGNALE_FUER_FONDS in dashboard.py)
      if (!D.signaleFonds && w.art && w.art !== "aktie") return;
      var t = [], prio = 9, z = zoneInfo(w);
      if (w.neu && z && w.zone !== "mitte") { t.push("neu: " + z.text); prio = 0; }
      else if (w.zone === "tief" && w.trend !== "abwaerts") { t.push("Kaufzone"); prio = 1; }
      else if (w.zone === "hoch" && hat(w)) { t.push("Verkaufszone"); prio = 2; }
      else if (w.zone === "tief" && hat(w)) { t.push("Tief, Abwärtstrend"); prio = 2; }
      terminTexte(w).forEach(function (x) { t.push(x.kurz); prio = Math.min(prio, 3); });
      if (t.length) { SIG.push({ w: w, text: t.join(" · "), prio: prio }); sigJeId[w.id] = true; }
    });
    SIG.sort(function (a, b) { return a.prio - b.prio || (hat(b.w) - hat(a.w)) || a.w.name.localeCompare(b.w.name, "de"); });
  }

  // ---------- Kleine Bausteine ----------
  function glyph(w) {
    var z = zoneInfo(w);
    return z ? '<span class="zglyph ' + z.klasse + '" title="' + z.text + '">' + z.zeichen + "</span>" : '<span class="zglyph">·</span>';
  }
  function zoneHtml(w) {
    var z = zoneInfo(w);
    if (!z) return "";
    return '<span class="abzeichen"><span class="' + z.klasse + '">' + z.zeichen + "</span>" + z.text + (w.neu ? " · neu" : "") + "</span>";
  }
  function terminAbzeichen(w) { return terminTexte(w).map(function (t) { return '<span class="termin" title="' + t.lang + '">' + t.kurz + "</span>"; }).join(" "); }
  function rsiText(v) { return v == null ? "" : v < 30 ? "überverkauft" : v > 70 ? "überkauft" : "neutral"; }
  function balken(rang) {
    if (rang == null) return "";
    return '<div class="balken" title="Rang ' + Math.round(rang) + ' von 100"><div class="band" style="left:0;width:' + D.zoneTief + '%"></div>' +
      '<div class="band" style="left:' + D.zoneHoch + "%;width:" + (100 - D.zoneHoch) + '%"></div>' +
      '<div class="marke" style="left:calc(' + rang.toFixed(1) + '% - 1.5px)"></div></div>';
  }
  function sparkline(serie, b, h) {
    if (!serie || serie.length < 2) return "";
    var ws = serie.map(function (p) { return p[1]; });
    var lo = Math.min.apply(null, ws), hi = Math.max.apply(null, ws); if (hi <= lo) hi = lo + 1;
    var pts = ws.map(function (v, i) { return (i / (ws.length - 1) * b).toFixed(1) + "," + (h - 3 - (v - lo) / (hi - lo) * (h - 6)).toFixed(1); }).join(" ");
    return '<svg width="' + b + '" height="' + h + '" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="var(--serie)" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  }
  function zeileHtml(w, mitSpark) {
    var unter;
    if (hat(w)) {
      var p = positionswerte(w);
      unter = p.wert != null ? eurKurz(p.wert) + ' · <span class="' + kl(p.gv) + '">' + pz(p.kosten ? p.gv / p.kosten : null) + "</span>" : nf4.format(w.stueck) + " Stk · kein Kurs";
    } else unter = esc(w.ticker || w.isin);
    terminTexte(w).forEach(function (t) { unter += " · " + t.kurz; });
    if (w.ampel) unter = ampelPunkte(w) + unter;
    return '<li><button class="zeile' + (mitSpark === false ? " ohne-spark" : "") + '" data-id="' + esc(w.id) + '">' + glyph(w) +
      '<span class="zname"><b>' + esc(w.name) + "</b><small>" + unter + "</small></span>" +
      (mitSpark === false ? "" : '<span class="zspark">' + sparkline(w.serie && w.serie.slice(-130), 52, 26) + "</span>") +
      '<span class="zkurs"><b>' + (w.kurs != null ? zahl(w.kurs) : "–") + '</b><small class="' + kl(w.tag) + '">' + pz(w.tag) + "</small></span></button></li>";
  }
  function liste(werte, mitSpark) { return '<div class="karte dicht"><ul class="liste">' + werte.map(function (w) { return zeileHtml(w, mitSpark); }).join("") + "</ul></div>"; }
  function segment(name, optionen, aktiv) {
    return '<div class="segment" role="group" data-seg="' + name + '">' + optionen.map(function (o) {
      return '<button type="button" data-wert="' + o[0] + '"' + (o[0] === aktiv ? ' class="aktiv"' : "") + (o[2] ? " disabled" : "") + ">" + o[1] + "</button>";
    }).join("") + "</div>";
  }
  function sortiere(werte, schluessel, standard) {
    var SORT = {
      name: [function (w) { return w.name.toLowerCase(); }, 1],
      tag: [function (w) { return w.tag; }, -1],
      gv: [function (w) { var p = positionswerte(w); return p.gv != null && p.kosten ? p.gv / p.kosten : null; }, -1],
      rang: [function (w) { return w.rang; }, 1],
      fair: [fairAbstand, 1],
      rsi: [function (w) { return w.rsi; }, 1],
      ampel: [ampelWert, -1]
    };
    var s = SORT[schluessel] || standard;
    return werte.slice().sort(function (a, b) {
      var x = s[0](a), y = s[0](b);
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * s[1];
    });
  }
  function auswahlFeld(name, optionen, aktiv, label) {
    return '<select class="auswahl" data-sel="' + name + '" aria-label="' + label + '">' + optionen.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === aktiv ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("") + "</select>";
  }

  // ---------- Navigation ----------
  var TITEL = { heute: "Heute", depot: "Depot", watchlist: "Watchlist", verkaeufe: "Verkäufe", mehr: "Mehr" };
  var scrollJe = {}, letzteRoute = null, imApp = 0;
  function route() {
    var h = decodeURIComponent(location.hash.slice(1) || "heute");
    if (h.indexOf("wert/") === 0) return { r: "wert", id: h.slice(5) };
    return { r: TITEL[h] ? h : "heute" };
  }
  function geheZu(hash, ersetzen) {
    if (ersetzen) location.replace("#" + hash); else { imApp++; location.hash = hash; }
  }
  window.addEventListener("hashchange", function () { if (route().r !== "wert") imApp = 0; zeichne(false); });
  $("leiste").addEventListener("click", function (ev) {
    var a = ev.target.closest("a[data-r]"); if (!a) return;
    ev.preventDefault();
    var r = a.getAttribute("data-r");
    if (route().r === r) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    imApp = 0; geheZu(r, true);
  });
  $("zurueck").addEventListener("click", function () {
    if (imApp > 0) { imApp--; history.back(); } else geheZu(Z.letzterTab || "heute", true);
  });

  function zeichne(neuGeladen) {
    if (!D) return;
    var rt = route(), schl = rt.r === "wert" ? "wert/" + rt.id : rt.r;
    if (letzteRoute && !neuGeladen) scrollJe[letzteRoute] = window.scrollY;
    if (rt.r !== "wert") { Z.letzterTab = rt.r; sichereZ(); }
    $("leiste").querySelectorAll("a").forEach(function (a) {
      a.classList.toggle("aktiv", a.getAttribute("data-r") === (rt.r === "wert" ? Z.letzterTab : rt.r));
    });
    $("zurueck").hidden = rt.r !== "wert";
    var el = $("inhalt");
    if (rt.r === "wert") {
      var w = jeId[rt.id];
      if (!w) { geheZu("heute", true); return; }
      $("titel").textContent = w.name; $("kopfsub").textContent = w.ticker || w.isin;
      zeichneWert(el, w);
    } else {
      $("titel").textContent = TITEL[rt.r]; $("kopfsub").textContent = "Kurse vom " + D.stand;
      ({ heute: zeichneHeute, depot: zeichneDepot, watchlist: zeichneWatchlist, verkaeufe: zeichneVerkaeufe, mehr: zeichneMehr })[rt.r](el);
    }
    var ziel = neuGeladen && schl === letzteRoute ? window.scrollY : (rt.r === "wert" ? 0 : scrollJe[schl] || 0);
    window.scrollTo(0, ziel);
    letzteRoute = schl;
  }

  // Ein Klick-Verteiler fuer alles, was im Inhalt neu gezeichnet wird
  $("inhalt").addEventListener("click", function (ev) {
    var seg = ev.target.closest("[data-seg] button");
    if (seg && !seg.disabled) { aufSegment(seg.parentNode.getAttribute("data-seg"), seg.getAttribute("data-wert")); return; }
    var akt = ev.target.closest("[data-aktion]");
    if (akt) { aufAktion(akt.getAttribute("data-aktion"), akt); return; }
    var z = ev.target.closest("[data-id]");
    if (z && jeId[z.getAttribute("data-id")]) geheZu("wert/" + z.getAttribute("data-id"));
  });
  $("inhalt").addEventListener("change", function (ev) {
    var s = ev.target.closest("[data-sel]"); if (!s) return;
    Z[s.getAttribute("data-sel")] = s.value; sichereZ(); zeichne(true);
  });

  // ---------- Heute ----------
  var alleSignale = false;
  function summenHtml() {
    if (!gehalten.length) return '<div class="karte klein">Noch kein Depot-Import. depot_import.bat am PC holt den Bestand von Trade Republic.</div>';
    return '<div class="karte summen">' +
      '<div class="gross"><div class="bez">Depotwert</div><div class="wert">' + eur(depotwert) + "</div></div>" +
      '<div><div class="bez">Gewinn/Verlust</div><div class="wert ' + kl(gv) + '">' + eurVz(gv) + (einstand ? "<small>" + pz(gv / einstand) + "</small>" : "") + "</div></div>" +
      '<div><div class="bez">Heute</div><div class="wert ' + kl(tagAend) + '">' + eurVz(tagAend) + (depotwert - tagAend ? "<small>" + pz(tagAend / (depotwert - tagAend)) + "</small>" : "") + "</div></div>" +
      (depotInfo() ? '<div class="fuss kleiner">' + esc(depotInfo()) + "</div>" : "") + "</div>";
  }
  function depotInfo() {
    var teile = [], ohneTicker = gehalten.filter(function (w) { return !w.ticker; }).length,
      ohneDaten = gehalten.filter(function (w) { return w.ticker && w.kurs == null; }).length,
      ohneFx = gehalten.filter(function (w) { return w.ticker && w.kurs != null && !w.euro; }).length;
    if (ohneTicker) teile.push(ohneTicker + " ohne Ticker");
    if (ohneDaten) teile.push(ohneDaten + " ohne Kursdaten");
    if (ohneFx) teile.push(ohneFx + " ohne Wechselkurs");
    return teile.length ? "Nicht im Depotwert: " + teile.join(" · ") : "";
  }
  function zeichneHeute(el) {
    var h = summenHtml();
    h += '<div class="abschnitt"><span>Signale</span><span class="rechts">' + SIG.length + "</span></div>";
    if (!SIG.length) h += '<div class="karte klein">Heute keine Signale.</div>';
    else {
      var zeige = alleSignale ? SIG : SIG.slice(0, 8);
      h += '<div class="karte dicht"><ul class="liste">' + zeige.map(function (s) {
        return '<li><button class="zeile ohne-spark" data-id="' + esc(s.w.id) + '">' + glyph(s.w) +
          '<span class="zname"><b>' + esc(s.w.name) + "</b><small>" + esc(s.text) + (hat(s.w) ? " · im Depot" : "") + "</small></span>" +
          '<span class="zkurs"><b>' + (s.w.kurs != null ? zahl(s.w.kurs) : "–") + '</b><small class="' + kl(s.w.tag) + '">' + pz(s.w.tag) + "</small></span></button></li>";
      }).join("") + "</ul>" +
        (SIG.length > 8 ? '<button class="mehrzeile" data-aktion="alle-signale">' + (alleSignale ? "Weniger zeigen" : "Alle " + SIG.length + " Signale zeigen") + "</button>" : "") + "</div>";
    }
    var mit = D.werte.filter(function (w) { return w.ticker && w.tag != null && Math.abs(w.tag) >= 0.0005; });
    var auf = mit.filter(function (w) { return w.tag > 0; }).sort(function (a, b) { return b.tag - a.tag; }).slice(0, 3);
    var ab = mit.filter(function (w) { return w.tag < 0; }).sort(function (a, b) { return a.tag - b.tag; }).slice(0, 3);
    h += '<div class="abschnitt"><span>Größte Gewinner</span></div>' + (auf.length ? liste(auf) : '<div class="karte klein">Keine Gewinner seit dem Vortag.</div>');
    h += '<div class="abschnitt"><span>Größte Verlierer</span></div>' + (ab.length ? liste(ab) : '<div class="karte klein">Keine Verlierer seit dem Vortag.</div>');
    if (D.hinweise && D.hinweise.length) h += '<a class="meldung" style="display:block;text-decoration:none" href="#mehr">' + D.hinweise.length + (D.hinweise.length === 1 ? " Hinweis" : " Hinweise") + " aus dem Depot-Import ›</a>";
    el.innerHTML = h;
  }

  // ---------- Depot ----------
  function zeichneDepot(el) {
    var h = '<div class="werkzeuge">' + segment("dansicht", [["positionen", "Positionen"], ["branchen", "Branchen"]], Z.dansicht);
    if (Z.dansicht === "positionen" && gehalten.length) h += auswahlFeld("dsort", [["standard", "Sortiert nach Wert"], ["name", "Name"], ["tag", "Tagesänderung"], ["gv", "Gewinn/Verlust in %"], ["rang", "Position im Jahr"], ["fair", "Abstand zum fairen Wert"], ["rsi", "RSI"], ["ampel", "Ampel, grün zuerst"]], Z.dsort, "Sortierung");
    h += "</div>";
    if (!gehalten.length) { el.innerHTML = h + '<div class="karte klein">Noch kein Depot-Import. depot_import.bat am PC holt den Bestand von Trade Republic.</div>'; return; }
    h += '<div class="abschnitt"><span>' + gehalten.length + " Positionen</span><span class=\"rechts\">" + eur(depotwert) + "</span></div>";
    if (Z.dansicht === "branchen") {
      var namen = Object.keys(branchenWert).sort(function (a, b) { return branchenWert[b] - branchenWert[a]; });
      var max = branchenWert[namen[0]] || 1;
      h += '<div class="karte">' + (namen.length ? namen.map(function (b) {
        return '<div class="bzeile' + (b === "ETF / Fonds" ? " fonds" : "") + '"><div class="bname">' + esc(b) + '</div><div class="bwert">' + nf1.format(branchenAnteil(b) * 100) + " %</div>" +
          '<div class="bspur"><div class="bfuell" style="width:' + (branchenWert[b] / max * 100).toFixed(1) + '%"></div></div><div class="kleiner">' + eur(branchenWert[b]) + "</div></div>";
      }).join("") : '<div class="leer">Ohne bewerteten Bestand gibt es keine Branchenverteilung.</div>') + "</div>" +
        '<div class="kleiner" style="margin:0 4px">Anteil am bewerteten Depotwert. Branchen laut Yahoo, ETFs als eine Gruppe.</div>';
    } else {
      h += liste(sortiere(gehalten, Z.dsort, [function (w) { return positionswerte(w).wert; }, -1]));
      if (depotInfo()) h += '<div class="meldung">' + esc(depotInfo()) + ". Die Liste dazu steht am PC in fehlende_ticker.csv.</div>";
    }
    el.innerHTML = h;
  }

  // ---------- Watchlist ----------
  var suche = "";
  function watchWerte() {
    return sortiere(D.werte.filter(function (w) {
      if (hat(w)) return false;
      if (Z.wfilter === "signale" && !sigJeId[w.id]) return false;
      if (Z.wfilter === "kauf" && !(w.zone === "tief" && w.trend !== "abwaerts")) return false;
      return !suche || (w.name + " " + w.ticker + " " + w.isin).toLowerCase().indexOf(suche) >= 0;
    }), Z.wsort, [function (w) { return w.rang; }, 1]);
  }
  function zeichneWatchListe() {
    var werte = watchWerte();
    $("wl-liste").innerHTML = '<div class="abschnitt"><span>' + werte.length + (werte.length === 1 ? " Wert" : " Werte") + "</span></div>" +
      (werte.length ? liste(werte) : '<div class="karte leer">Keine Treffer.</div>');
  }
  function zeichneWatchlist(el) {
    el.innerHTML = '<div class="werkzeuge"><input type="search" class="suche" id="wl-suche" placeholder="Wert, Ticker oder ISIN suchen" aria-label="Suchen" value="' + esc(suche) + '">' +
      segment("wfilter", [["alle", "Alle"], ["signale", "Signale"], ["kauf", "Kaufzone"]], Z.wfilter) +
      auswahlFeld("wsort", [["standard", "Sortiert nach Position im Jahr"], ["name", "Name"], ["tag", "Tagesänderung"], ["fair", "Abstand zum fairen Wert"], ["rsi", "RSI"], ["ampel", "Ampel, grün zuerst"]], Z.wsort, "Sortierung") +
      '</div><div id="wl-liste"></div>';
    $("wl-suche").addEventListener("input", function () { suche = this.value.trim().toLowerCase(); zeichneWatchListe(); });
    zeichneWatchListe();
  }

  // ---------- Wertansicht ----------
  var auswahl = null, zielKurs = null;
  function zeichneWert(el, w) {
    if (auswahl !== w) zielKurs = null;
    auswahl = w;
    var unter = [esc(w.ticker || "kein Ticker"), esc(w.isin)];
    if (w.branche && w.branche !== "unbekannt") unter.push(esc(w.branche));
    if (w.umgerechnet) unter.push("umgerechnet aus " + esc(w.waehrung));
    var h = '<div class="wkopf"><h1>' + esc(w.name) + '</h1><div class="wsub">' + unter.join(" · ") + "</div>" +
      '<div class="wpreis"><span class="gross">' + (w.kurs != null ? zahl(w.kurs) + (w.euro ? " €" : " " + esc(w.waehrung)) : "–") + "</span>" +
      '<span class="klein">heute <span class="' + kl(w.tag) + '">' + pz(w.tag) + '</span> · 12 Monate <span class="' + kl(w.jahr) + '">' + pz(w.jahr) + "</span></span></div>" +
      '<div class="wmarken">' + zoneHtml(w) + " " + terminAbzeichen(w) + "</div></div>";
    if (w.ampel) h += '<div class="ampelzeile">' + LICHTER.map(function (n) {
      return '<button type="button" data-aktion="tab" data-tab="ampel">' + lichtPunkt(w.ampel[n].f) + "<span><b>" + LICHT[n] + "</b><small>" + esc(lichtKurz(w, n)) + "</small></span></button>";
    }).join("") + "</div>";
    if (hat(w)) {
      var p = positionswerte(w);
      h += '<div class="karte posgitter">' + [
        ["Stück", nf4.format(w.stueck), ""],
        ["Einstand/Stk", zahl(p.kosten / w.stueck) + " €", ""],
        ["Wert", eur(p.wert), ""],
        ["Gewinn/Verlust", p.gv == null ? "–" : eurVz(p.gv) + "<small>" + pz(p.kosten ? p.gv / p.kosten : null) + "</small>", kl(p.gv)],
        ["Depotanteil", p.wert != null && depotwert ? nf1.format(p.wert / depotwert * 100) + " %" : "–", ""]
      ].map(function (x) { return '<div><div class="bez">' + x[0] + '</div><div class="wert ' + x[2] + '">' + x[1] + "</div></div>"; }).join("") + "</div>";
    }
    h += '<div class="karte"><div class="charttools" id="charttools"></div>' +
      '<div class="chart" id="chart" role="img" aria-label="Kursverlauf"></div><div class="legende" id="legende"></div><div class="kleiner chartnotiz" id="chartnotiz"></div></div>';
    var tabs = [["kennzahlen", "Kennzahlen"]];
    if (w.ampel) tabs.push(["ampel", "Ampel"]);
    tabs.push(["fair", "Fairer Wert"]);
    if (w.ticker) tabs.push(["tests", "Tests"]);
    if (hat(w)) tabs.push(["verkauf", "Verkauf"]);
    var tab = tabs.some(function (t) { return t[0] === Z.tab; }) ? Z.tab : "kennzahlen";
    var leiste = segment("tab", tabs, tab);
    if (tabs.length > 4) leiste = leiste.replace('class="segment"', 'class="segment mehrzeilig"');   // passt am Handy nicht in eine Zeile
    h += '<div class="reiter">' + leiste + '</div><div id="panel"></div>';
    el.innerHTML = h;
    chartGesten($("chart"));
    zeichneChart(w);
    zeichnePanel(w, tab);
  }
  function zeichnePanel(w, tab) {
    var el = $("panel");
    if (tab === "fair") el.innerHTML = fairHtml(w);
    else if (tab === "ampel") el.innerHTML = ampelHtml(w);
    else if (tab === "tests") el.innerHTML = testsHtml(w);
    else if (tab === "verkauf") { el.innerHTML = rechnerHtml(); rechnerStart(w); }
    else el.innerHTML = kennzahlenHtml(w);
  }

  function aufSegment(name, wert) {
    if (name === "tab") { Z.tab = wert; sichereZ(); markiereSegment(name, wert); zeichnePanel(auswahl, wert); return; }
    if (name === "zr") {
      var r = rasterVon(auswahl);
      if (r === "tag") Z.zr = wert; else Z.zri[r] = wert;
      ausschnitt = null;           // auch derselbe Zeitraum noch einmal: Ausschnitt zuruecksetzen
      sichereZ(); zeichneChart(auswahl); return;
    }
    if (name === "dar") {          // Linie, Kerzen (Tag) oder Kerzen im Tagesverlauf
      if (wert === "linie") Z.dar = "linie"; else { Z.dar = "kerze"; Z.raster = wert; }
      sichereZ(); zeichneChart(auswahl); return;
    }
    if (name === "mark") { Z[wert] = !Z[wert]; sichereZ(); zeichneChart(auswahl); return; }
    if (name === "wvar" || name === "test" || name === "lvar" || name === "lstopp" || name === "tvar" || name === "avar" || name === "araster") {
      Z[name] = wert; sichereZ(); $("panel").innerHTML = testsHtml(auswahl); return;
    }
    if (name === "vjahr") { Z.vjahr = wert; sichereZ(); zeichne(true); return; }
    if (name === "thema") { setzeThema(wert); markiereSegment(name, wert); return; }
    if (name === "wfilter") { Z.wfilter = wert; sichereZ(); markiereSegment(name, wert); zeichneWatchListe(); return; }
    Z[name] = wert; sichereZ(); zeichne(true);
  }
  function markiereSegment(name, wert) {
    document.querySelectorAll('[data-seg="' + name + '"] button').forEach(function (b) { b.classList.toggle("aktiv", b.getAttribute("data-wert") === wert); });
  }
  function aufAktion(a, el) {
    if (a === "alle-signale") { alleSignale = !alleSignale; zeichne(true); }
    else if (a === "tab") {
      Z.tab = el.getAttribute("data-tab"); sichereZ(); markiereSegment("tab", Z.tab); zeichnePanel(auswahl, Z.tab);
      if (el.closest(".ampelzeile")) $("panel").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    else if (a === "vergessen") vergessen();
    else if (a === "neu-laden") neuLaden(false);
  }

  function kennzahlenHtml(w) {
    var k = [];
    if (w.rang != null) k.push(["Position im Jahr", "Rang " + Math.round(w.rang) + " von 100", balken(w.rang) +
      (w.medTief != null ? "übliches Tief " + nf2.format(w.medTief) : "") + (w.medHoch != null ? "<br>übliches Hoch " + nf2.format(w.medHoch) : "") +
      "<br>Trend " + (TREND[w.trend] || "unbekannt"), "", true]);
    var f = w.fair;
    if (f && f.status === "ok" && f.werte.neutral) k.push(["Fairer Wert, neutral", eur(f.werte.neutral), abstandText(fairAbstand(w)) + "<br>Spanne " + (f.werte.konservativ ? nf2.format(f.werte.konservativ) : "–") + " bis " + (f.werte.optimistisch ? nf2.format(f.werte.optimistisch) : "–"), "fair"]);
    if (w.rsi != null) k.push(["RSI 14 Tage", nf1.format(w.rsi), rsiText(w.rsi)]);
    var r = w.rueckgang;
    if (r && r.tiefe < 0) k.push(["Größter Rückgang 12 M.", "−" + nf1.format(Math.abs(r.tiefe) * 100) + " %",
      datumDe(r.hochDatum) + " bis " + datumDe(r.tiefDatum) + "<br>" +
      (r.erholtTage != null ? "nach " + r.erholtTage + " Tagen wieder am Hoch" : "noch nicht erholt, heute " + nf1.format(Math.abs(r.abstandHeute) * 100) + " % unter dem Hoch")]);
    var g = w.kgv;
    if (g && g.kgv) {
      var t2 = [];
      if (g.kgvErwartet) t2.push("erwartet " + nf1.format(g.kgvErwartet));
      if (g.kgvMedian) t2.push("Schnitt der Vorjahre " + nf1.format(g.kgvMedian));
      k.push(["KGV " + (g.epsJahr || "").slice(0, 4), nf1.format(g.kgv), t2.join("<br>") || "&nbsp;"]);
    } else if (g && g.text) k.push(["KGV", "–", esc(g.text)]);
    var tm = w.termine || {};
    if (tm.zahlen || tm.exDividende) {
      var t3 = [];
      if (tm.zahlen) t3.push("Quartalszahlen " + datumDe(tm.zahlen.datum));
      if (tm.exDividende) t3.push("Ex-Dividende " + datumDe(tm.exDividende.datum));
      var nah = Math.min(tm.zahlen ? tm.zahlen.inTagen : 999, tm.exDividende ? tm.exDividende.inTagen : 999);
      k.push(["Nächster Termin", nah === 0 ? "heute" : nah === 1 ? "morgen" : "in " + nah + " Tagen", t3.join("<br>")]);
    }
    var kauf = (w.kaeufe || []).slice().sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
    var verk = (w.verkaeufe || []).slice().sort(function (a, b) { return a.datum < b.datum ? -1 : 1; });
    var bil = w.bilanz;
    if (kauf.length || verk.length) {
      var tt = [];
      if (verk.length) tt.push(verk.length + (verk.length === 1 ? " Verkauf" : " Verkäufe") + ", " + kauf.length + (kauf.length === 1 ? " Kauf" : " Käufe"));
      if (kauf.length) tt.push("Letzter Kauf " + datumDe(kauf[kauf.length - 1].datum) + " zu " + nf2.format(kauf[kauf.length - 1].kurs));
      if (verk.length) tt.push("Letzter Verkauf " + datumDe(verk[verk.length - 1].datum) + " zu " + nf2.format(verk[verk.length - 1].kurs));
      if (bil && bil.summe != null && bil.bekannt < bil.anzahl) tt.push("Gewinn nur für " + bil.bekannt + " von " + bil.anzahl + " Verkäufen bekannt");
      if (bil && bil.summe != null) k.push(["Deine Verkäufe, realisiert", '<span class="' + kl(bil.summe) + '">' + eurVz(bil.summe) + "</span>", tt.join("<br>"), "", true]);
      else k.push(["Deine Trades", kauf.length + (kauf.length === 1 ? " Kauf" : " Käufe"), tt.join("<br>"), "", true]);
    }
    if (w.branche && w.branche !== "unbekannt") k.push(["Branche im Depot", nf1.format(branchenAnteil(w.branche) * 100) + " %", esc(w.branche)]);
    var h = k.length ? '<div class="kacheln">' + k.map(function (x) {
      var klasse = "kachel" + (x[4] ? " breit" : "");
      var auf = x[3] ? '<button class="' + klasse + '" data-aktion="tab" data-tab="' + x[3] + '">' : '<div class="' + klasse + '">';
      return auf + '<div class="bez">' + x[0] + '</div><div class="wert">' + x[1] + '</div><div class="text">' + x[2] + "</div>" + (x[3] ? "</button>" : "</div>");
    }).join("") + "</div>" : '<div class="karte leer">Für diesen Wert liegen noch keine Kennzahlen vor.</div>';
    if (bil && bil.liste && bil.liste.length) {
      h += '<details class="mehr"><summary>Deine Verkäufe dieses Werts (' + bil.anzahl + ')</summary><div class="karte dicht tabrahmen"><table class="t"><thead><tr><th>Datum</th><th class="zahl">Stück</th><th class="zahl">Gewinn v. St.</th><th class="zahl">Tage</th></tr></thead><tbody>' +
        bil.liste.slice().reverse().map(function (v) {
          return "<tr><td>" + datumDe(v.datum) + '</td><td class="zahl">' + nf4.format(v.stueck) + '</td><td class="zahl">' +
            (v.gewinn == null ? '<span class="kleiner">unbekannt</span>' : '<span class="' + kl(v.gewinn) + '">' + eurVz(v.gewinn) + "</span>") +
            '</td><td class="zahl">' + (v.halte == null ? "–" : v.halte) + "</td></tr>";
        }).join("") + "</tbody></table></div></details>";
    }
    h += tbDiesesWerts(w);
    h += (w.hinweise || []).map(function (x) { return '<div class="meldung">' + esc(x) + "</div>"; }).join("");
    return h;
  }

  function ampelHtml(w) {
    var A = D.ampel || {}, a = w.ampel;
    if (!a) return '<div class="karte leer">Ohne Ticker gibt es keine Ampel.</div>';
    var nfk = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
    function nf2Max(x) { return nfk.format(x); }
    function prozent(x) { return nf2Max(x * 100) + " %"; }
    function lang(n) {
      var l = a[n];
      if (n === "bewertung") {
        if (!l.f) return (w.fair && w.fair.text ? esc(w.fair.text) + ". " : "") + "Ohne fairen Wert in Euro bleibt das Licht grau, etwa bei Fonds.";
        return "Kurs " + eur(w.kurs) + ", fairer Wert (neutral) " + eur(l.fair) + ". Grün ab " + prozent(A.fairGrenze) + " darunter (Sicherheitsabstand), rot ab " + prozent(A.fairGrenze) + " darüber.";
      }
      if (n === "lage") {
        if (!l.f) return "Für die Lage braucht der Wert mindestens 30 Schlusskurse.";
        return "Rang " + Math.round(l.rang) + " von 100 unter den Schlusskursen der letzten 12 Monate. Grün in der Kaufzone (bis Rang " + D.zoneTief + "), rot am oberen Ende (ab Rang " + D.zoneHoch + ")." +
          (l.zone === "tief" && w.trend === "abwaerts" ? " Mit rotem Trend ist das die Warnung „Tief, Abwärtstrend“." : "");
      }
      if (n === "trend") {
        var rs = w.trendfolge && w.trendfolge.rs;
        return (l.f ? "" : "Für den Trend braucht der Wert 220 Schlusskurse. ") +
          "Aufwärts (grün): Kurs über dem Durchschnitt der letzten 200 Schlusskurse, und der Durchschnitt ist in 20 Handelstagen um mehr als " + prozent(A.trendSchwelle / 100) + " gestiegen. Abwärts (rot): darunter und gefallen. Sonst seitwärts." +
          (rs ? " Relative Stärke heute: Platz " + rs.platz + " von " + rs.von + (rs.oben ? ", stärkstes Fünftel" : rs.unten ? ", schwächstes Fünftel" : "") + " (zählt nicht zur Farbe)." : "");
      }
      if (!l.f) return l.ohne ? "In den letzten 12 Monaten gab es kein Hoch und kein Tief mit " + prozent(A.zigzag) + " Gegenbewegung." : "Für die Marke braucht der Wert mindestens " + A.atrTage + " Kerzen.";
      var t = [];
      t.push(l.stuetze != null ? "Stütze: Tief " + zahl(l.stuetze) + " vom " + datumDe(l.stuetzeDatum) + ". Stopp " + nf2Max(A.stoppAtr) + " ATR darunter bei " + zahl(l.stopp) + " (" + pz(l.risiko) + ", ATR " + zahl(l.atr) + ")."
        : "Kein Tief der letzten 12 Monate liegt unter dem Kurs, es gibt keine Stütze für einen Stopp.");
      t.push(l.ziel != null ? "Ziel: Hoch " + zahl(l.ziel) + " vom " + datumDe(l.zielDatum) + " (" + pz(l.chance) + ")." : "Kein Hoch der letzten 12 Monate liegt über dem Kurs, ein Ziel aus Marken gibt es nicht.");
      if (l.crv != null) t.push("Chance/Risiko " + nf2.format(l.crv) + ".");
      t.push("Grün ab " + nf2Max(A.crvGruen) + ", rot unter " + nf2Max(A.crvRot) + "; ohne Stütze rot, ohne Ziel gelb. Hochs und Tiefs wie im Chart.");
      return t.join(" ");
    }
    function zelle(st) {
      if (!st) return '<td class="zahl"><span class="kleiner">kein Tag</span></td>';
      return aZelle(aPz(st.schnitt), Math.round(st.plus) + " %<br>" + nf4.format(st.n) + " T");
    }
    function tabelle(r) {
      var h = '<div class="kleiner" style="margin:0 2px 6px">Alle Tage: Ø ' + aPz(r.alle.schnitt) + " in " + A.horizont + " Handelstagen, Median " + pz(r.alle.median / 100) + ", " + Math.round(r.alle.plus) + " % mit Gewinn, " + nf4.format(r.alle.n) + " Tage.</div>";
      h += aKopf(["Grün", "Gelb", "Rot"], "Licht");
      RUECK_LICHTER.forEach(function (n) { h += '<tr><td class="aname">' + LICHT[n] + "</td>" + ["gruen", "gelb", "rot"].map(function (f) { return zelle(r.lichter[n][f]); }).join("") + "</tr>"; });
      h += "</tbody></table></div>" + aKopf(["0", "1", "2", "3"], "Grün") +
        '<tr><td class="aname">Lage, Trend, Marke</td>' + r.gruen.map(zelle).join("") + "</tr></tbody></table></div>";
      return h;
    }
    var h = '<div class="karte"><div class="klein" style="margin-bottom:4px">Vier Lichter, jedes für sich: grün spricht für Kauf oder Halten, rot dagegen, grau heißt ohne Daten. Sie werden nicht verrechnet und widersprechen sich oft.</div><div class="lichter">' +
      LICHTER.map(function (n) { return '<div class="lzeile">' + lichtPunkt(a[n].f) + "<div><b>" + LICHT[n] + ": " + esc(lichtKurz(w, n)) + '</b><div class="kleiner">' + lang(n) + "</div></div></div>"; }).join("") + "</div></div>";
    h += '<div class="vergleich">Rückblick: was der Kurs in den ' + A.horizont + " Handelstagen nach einem Tag mit dieser Farbe machte</div>";
    if (a.rueck) h += '<div class="vergleich">Dieser Wert, Starttage ' + datumDe(a.rueck.von) + " bis " + datumDe(a.rueck.bis) + "</div>" + tabelle(a.rueck);
    else h += '<div class="karte leer">Für den Rückblick braucht der Wert mehr als ein Jahr Kurse und ' + A.horizont + " Handelstage danach.</div>";
    if (D.ampelAlle) h += '<div class="vergleich">Alle deine Werte zusammen (' + D.ampelAlle.werte + " Werte, Starttage " + datumDe(D.ampelAlle.von) + " bis " + datumDe(D.ampelAlle.bis) + ")</div>" + tabelle(D.ampelAlle);
    h += '<div class="kleiner" style="margin:8px 2px;line-height:1.5">Je Zelle oben der Durchschnitt der Rendite vom Schlusskurs des Tags bis ' + A.horizont + " Handelstage später, darunter der Anteil der Tage mit Gewinn und die Zahl der Tage (T). Die Lichter jedes Tags stammen nur aus den Kursen bis zu diesem Tag. Unter <b>Grün</b> nach der Zahl grüner Lichter. Die Bewertung fehlt, weil es faire Werte nur für heute gibt.</div>" +
      '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Nachbartage haben fast dieselbe Farbe und fast dieselbe Rendite; viele Tage sind weit weniger unabhängige Fälle, als die Zahl vermuten lässt. Die Watchlist ist heute zusammengestellt, der Zeitraum war meist ein Aufwärtsmarkt. Ohne Gebühren, Steuern und Dividenden.</div>';
    return h;
  }

  function fairHtml(w) {
    var f = w.fair;
    if (!f || f.status !== "ok") {
      var meldung = esc(f ? f.text : "Keine Bewertung vorhanden.");
      if (f && f.status === "fehlend" && /Grunddaten/.test(f.text)) meldung += ". Kurs-Wellen holt sie beim nächsten Lauf am PC von Yahoo; fehlen sie danach noch, steht der Grund in lauf.log.";
      return '<div class="karte leer">' + meldung + "</div>";
    }
    var S = ["konservativ", "neutral", "optimistisch"];
    var h = '<div class="karte"><div class="szenarien">' + S.map(function (k) {
      var v = f.werte[k], a = v && w.kurs != null && w.euro ? w.kurs / v - 1 : null;
      return '<div class="szenario"><div class="bez">' + k + '</div><div class="wert">' + (v ? eur(v) : "–") + '</div><div class="kleiner">' + (abstandText(a).replace("Kurs ", "") || "&nbsp;") + "</div></div>";
    }).join("") + "</div>";
    var vs = S.map(function (k) { return f.werte[k]; }).filter(function (v) { return v; });
    if (vs.length && w.kurs != null && w.euro) {
      var lo = Math.min.apply(null, vs.concat([w.kurs])), hi = Math.max.apply(null, vs.concat([w.kurs]));
      var pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
      var pos = function (v) { return ((v - lo) / (hi - lo) * 100).toFixed(2) + "%"; };
      var ko = f.werte.konservativ || vs[0], op = f.werte.optimistisch || vs[vs.length - 1];
      h += '<div class="spanne" role="img" aria-label="Kurs im Verhältnis zur Spanne des fairen Werts"><div class="achse"></div>' +
        '<div class="band" style="left:' + pos(Math.min(ko, op)) + ";width:calc(" + pos(Math.max(ko, op)) + " - " + pos(Math.min(ko, op)) + ')"></div>' +
        (f.werte.neutral ? '<div class="neutral" style="left:' + pos(f.werte.neutral) + '"></div>' : "") +
        '<div class="kurs" style="left:calc(' + pos(w.kurs) + ' - 1.5px)"></div><div class="lbl" style="left:' + pos(w.kurs) + '">Kurs ' + nf2.format(w.kurs) + "</div></div>";
    }
    h += "</div>";
    var a = f.annahmen, b = f.basis;
    function reihe(titel, feld) { return "<tr><td>" + titel + "</td>" + S.map(function (k) { return '<td class="zahl">' + nf1.format(a[k][feld]) + " %</td>"; }).join("") + "</tr>"; }
    h += '<div class="karte"><div class="klein" style="margin-bottom:6px">Modell: ' + (f.modell === "dcf" ? "DCF auf den freien Cashflow" : "Dividendenmodell") + '</div><div class="tabrahmen"><table class="t"><thead><tr><th>Annahmen</th>' +
      S.map(function (k) { return '<th class="zahl">' + k.slice(0, 5) + ".</th>"; }).join("") + "</tr></thead><tbody>" +
      reihe("Wachstum 5 J.", "wachstum") + reihe(esc(b.diskontText), "diskont") + reihe("ewiges Wachstum", "ewig") + "</tbody></table></div>";
    var mio = function (x) { return nf1.format(x / 1e6) + " Mio. " + esc(f.waehrung); };
    h += '<details class="mehr"><summary>Datenbasis</summary><div class="klein" style="line-height:1.7">' + esc(b.art) + ": " + mio(b.wert) +
      (f.modell === "dcf" ? "<br>Nettoschulden: " + mio(b.schulden - b.kasse) : "") +
      "<br>Beta " + nf2.format(b.beta) + ", Eigenkapitalkosten " + nf1.format(b.ekKosten) + " %" +
      "<br>Wachstum: " + esc(b.wachstumQuelle) +
      (f.waehrung !== "EUR" ? "<br>Umgerechnet zu " + nf4.format(f.fx) + " " + esc(f.waehrung) + " je Euro" : "") +
      (f.abgerufen ? "<br>Daten vom " + datumDe(f.abgerufen.slice(0, 10)) : "") +
      (f.eigeneNotiz ? "<br>annahmen.csv: " + esc(f.eigeneNotiz) : "") + "</div></details></div>";
    h += (f.hinweise || []).map(function (x) { return '<div class="meldung">' + esc(x) + "</div>"; }).join("");
    return h;
  }

  function wellenHtml(w) {
    var t = w.wellentest;
    if (!w.ticker) return '<div class="karte leer">Ohne Ticker gibt es keine Kurse für den Test.</div>';
    if (!t) return '<div class="karte leer">Für den Test braucht der Wert mehr als ' + D.fenster + " Tage gespeicherte Kurse.</div>";
    var v = t[Z.wvar] || t.regel;
    function kachel(bez, wert, text) { return '<div class="kachel"><div class="bez">' + bez + '</div><div class="wert">' + wert + '</div><div class="text">' + text + "</div></div>"; }
    function pzp(x) { return x == null ? "–" : '<span class="' + kl(x) + '">' + pz(x / 100) + "</span>"; }
    var h = '<div class="werkzeuge">' + segment("wvar", [["regel", "Nur die Regel"], ["filter", "Mit Trendfilter"]], Z.wvar) + "</div>";
    h += '<div class="klein" style="margin:0 2px 10px">Was die Regel „kaufen bei Rang ≤ ' + t.zone_tief + ", verkaufen bei Rang ≥ " + t.zone_hoch + "“ zwischen " + datumDe(t.von) + " und " + datumDe(t.bis) + " gebracht hätte." +
      (Z.wvar === "filter" ? " Mit Trendfilter wird nicht gekauft, solange der Kurs unter dem fallenden 200-Tage-Durchschnitt liegt." : "") + "</div>";
    if (v.anzahl > 0) {
      h += '<div class="kacheln">' +
        kachel("Trades", String(v.anzahl), "abgeschlossen, Kauf in der Kaufzone") +
        kachel("Im Plus", v.treffer == null ? "–" : Math.round(v.treffer) + " %", "Anteil mit Gewinn") +
        kachel("Ø je Trade", pzp(v.schnitt), "Median " + (v.median == null ? "–" : pz(v.median / 100))) +
        kachel("Ø Haltedauer", v.halte == null ? "–" : Math.round(v.halte) + " Tage", "Kauf bis Verkauf") +
        kachel("Alle verkettet", pzp(v.gesamt), "ohne Gebühren, Steuern") +
        kachel("Kaufen und halten", pzp(t.kaufen_halten), "zum Vergleich") + "</div>";
      if (v.anzahl < 5) h += '<div class="meldung">Bei nur ' + v.anzahl + (v.anzahl === 1 ? " Trade" : " Trades") + " sagen die Kennzahlen wenig aus.</div>";
    } else h += '<div class="karte leer">Im Testzeitraum gab es keinen abgeschlossenen Trade. Kaufen und halten brachte ' + pzp(t.kaufen_halten) + ".</div>";
    if (v.offen) h += '<div class="meldung">Offen: Kauf am ' + datumDe(v.offen.kauf) + " zu " + nf2.format(v.offen.kurs) + ", seitdem " + pzp(v.offen.rendite) + " nach " + v.offen.tage + " Tagen.</div>";
    if (v.trades && v.trades.length) {
      h += '<div class="karte dicht tabrahmen" style="margin-top:12px"><table class="t"><thead><tr><th>Kauf / Verkauf</th><th class="zahl">Kurse</th><th class="zahl">Ergebnis</th><th class="zahl">Tage</th></tr></thead><tbody>' +
        v.trades.slice().reverse().map(function (x) {
          return "<tr><td>" + datumDe(x.kauf) + '<br><span class="kleiner">' + datumDe(x.verkauf) + '</span></td><td class="zahl">' + nf2.format(x.kurs_kauf) + '<br><span class="kleiner">' + nf2.format(x.kurs_verkauf) + '</span></td><td class="zahl">' + pzp(x.rendite) + '</td><td class="zahl">' + x.tage + "</td></tr>";
        }).join("") + "</tbody></table></div>";
      if (v.anzahl > v.trades.length) h += '<div class="kleiner" style="margin:6px 4px">Gezeigt sind die letzten ' + v.trades.length + " von " + v.anzahl + " Trades.</div>";
    }
    h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Gekauft und verkauft wird zum Schlusskurs; Gebühren, Steuern und Dividenden fehlen.</div>';
    return h;
  }

  // ---------- Tests: Wellen, Luecken, Trendlinien ----------
  function hatLueckenTest(w) { return !!(w && w.kerzen && w.kerzen.test && Object.keys(w.kerzen.test).length); }
  function hatTrendTest(w) { return !!(w && w.kerzen && w.kerzen.ttest && Object.keys(w.kerzen.ttest).length); }
  function testsHtml(w) {
    var wahl = [["wellen", "Wellen"], ["luecken", "Lücken", !hatLueckenTest(w)], ["trend", "Trendlinien", !hatTrendTest(w)], ["ausstieg", "Ausstieg"], ["trendfolge", "Trendfolge"]];
    var t = wahl.some(function (x) { return x[0] === Z.test && !x[2]; }) ? Z.test : "wellen";
    return '<div class="werkzeuge">' + segment("test", wahl, t).replace('class="segment"', 'class="segment mehrzeilig"') + "</div>" +
      (t === "luecken" ? lueckenHtml(w) : t === "trend" ? trendHtml(w) : t === "ausstieg" ? ausstiegHtml(w) : t === "trendfolge" ? trendfolgeHtml(w) : wellenHtml(w));
  }
  // Umschalter mit laengeren Texten: duerfen auf schmalen Handys zweizeilig werden
  function segmentUmbruch(name, optionen, aktiv) { return segment(name, optionen, aktiv).replace('class="segment"', 'class="segment umbruch"'); }
  var RASTER_REIHE = ["tag", "h4", "h1", "m5"];
  function testKopf(spalten) {
    return '<div class="karte dicht tabrahmen"><table class="t ltest"><thead><tr><th>Raster</th>' +
      spalten.map(function (sp) { return '<th class="zahl">' + sp + "</th>"; }).join("") + "</tr></thead><tbody>";
  }
  var TEST_FUSS = "</tbody></table></div>";
  function vorzeichen(x, stellen) {
    var f = stellen ? new Intl.NumberFormat("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) : null;
    return (x > 0 ? "+" : x < 0 ? "−" : "±") + (f ? f.format(Math.abs(x)) : String(Math.abs(x)));
  }
  function anteilText(a, b, mindestens) { return b >= (mindestens || 1) ? Math.round(100 * a / b) + " %" : "–"; }
  function alleWerteZahl(alle) { return Math.max.apply(null, Object.keys(alle).map(function (r) { return alle[r].werte || 0; })); }
  var GEPRUEFT = "Geprüft über die gespeicherten Kerzen: Tag 3 Jahre, H4 3 Monate, H1 1 Monat, M5 3 Handelstage.";

  function lueckenHtml(w) {
    var test = w.kerzen.test, mitte = Z.lvar === "mitte", alle = D.lueckenAlle || {};
    var zielRZahl = (test.tag || test.h1 || test.h4 || test.m5 || {}).zielR || 2, zielR = nf1.format(zielRZahl).replace(/,0$/, "");
    function median(x) { return x == null ? "–" : nf1.format(x).replace(/,0$/, ""); }
    function tabelleAbpraller(quelle) {
      var h = testKopf(["Lücken", "Abpraller", "Vergl.", "Diff.", "erreicht", "geschl."]);
      RASTER_REIHE.forEach(function (r) {
        var x = quelle[r]; if (!x) return;
        var genug = x.entschieden >= 5 && x.vEntschieden >= 5;
        var diff = genug ? Math.round(100 * x.abpraller / x.entschieden) - Math.round(100 * x.vAbpraller / x.vEntschieden) : null;
        h += "<tr><td>" + RASTER_NAME[r] + '</td><td class="zahl">' + x.anzahl + '</td><td class="zahl">' + anteilText(x.abpraller, x.entschieden, 5) +
          '</td><td class="zahl">' + anteilText(x.vAbpraller, x.vEntschieden, 5) + '</td><td class="zahl ' + (diff == null ? "" : kl(diff)) + '">' + (diff == null ? "–" : vorzeichen(diff)) +
          '</td><td class="zahl">' + anteilText(x.erreicht, x.anzahl) + '</td><td class="zahl">' + anteilText(x.geschlossen, x.anzahl) + "</td></tr>";
      });
      return h + TEST_FUSS;
    }
    function erwartung(ziele, stopps, r) { return ziele + stopps ? (r * ziele - stopps) / (ziele + stopps) : null; }
    function tabelleMitte(quelle) {
      var h = testKopf(["Trades", "Treffer", "Ø R", "Vergl.", "Diff.", "Stopp"]);
      RASTER_REIHE.forEach(function (r) {
        var q = quelle[r]; if (!q || !q.mitte || !q.mitte[Z.lstopp]) return;
        var x = q.mitte[Z.lstopp], n = x.ziele + x.stopps, vn = x.vZiele + x.vStopps, genug = n >= 5 && vn >= 5;
        var er = genug ? erwartung(x.ziele, x.stopps, q.zielR) : null, ver = genug ? erwartung(x.vZiele, x.vStopps, q.zielR) : null, diff = genug ? er - ver : null;
        h += "<tr><td>" + RASTER_NAME[r] + '</td><td class="zahl">' + n + '</td><td class="zahl">' + anteilText(x.ziele, n, 5) +
          '</td><td class="zahl ' + (er == null ? "" : kl(er)) + '">' + (er == null ? "–" : vorzeichen(er, 2)) +
          '</td><td class="zahl">' + (ver == null ? "–" : vorzeichen(ver, 2)) + '</td><td class="zahl ' + (diff == null ? "" : kl(diff)) + '">' + (diff == null ? "–" : vorzeichen(diff, 2)) +
          '</td><td class="zahl">' + (x.risiko == null ? "–" : nf2.format(x.risiko * 100) + " %") + "</td></tr>";
      });
      return h + TEST_FUSS;
    }
    var tabelle = mitte ? tabelleMitte : tabelleAbpraller;
    var h = '<div class="werkzeuge">' + segmentUmbruch("lvar", [["abpraller", "Abpraller"], ["mitte", "Einstieg Mitte, Ziel " + zielR + "R"]], mitte ? "mitte" : "abpraller") +
      (mitte ? segmentUmbruch("lstopp", [["kante", "Stopp an der Lückenkante"], ["kerze", "Stopp an der 1. Kerze"]], Z.lstopp) : "") + "</div>";
    h += '<div class="klein testtext">' + (mitte
      ? "Was ein Kauf in der Mitte jeder Fair Value Gap dieses Werts gebracht hätte: Stopp " +
        (Z.lstopp === "kerze" ? "an der ersten der drei Kerzen (steigend ihr Tief, fallend ihr Hoch)" : "an der fernen Kante der Lücke") + ", Kursziel " + zielR + " mal das Risiko. "
      : "Was nach den Fair Value Gaps dieses Werts geschah, gleiche Regel wie im Chart. ") + GEPRUEFT + "</div>";
    h += tabelle(test);
    if (Object.keys(alle).length) h += '<div class="vergleich">Alle deine Werte zusammen (' + alleWerteZahl(alle) + " Werte):</div>" + tabelle(alle);
    if (mitte) {
      var sofort = 0, stopps = 0;
      Object.keys(alle).forEach(function (r) { var x = alle[r].mitte && alle[r].mitte[Z.lstopp]; if (x) { sofort += x.stoppsSofort; stopps += x.stopps; } });
      h += '<details class="mehr"><summary>Was die Spalten bedeuten</summary><div class="klein spalten">' +
        "<p><b>Trades</b>: Lücken, deren Mitte der Kurs später erreichte und bei denen bis heute Ziel oder Stopp fiel. <b>Treffer</b>: Anteil, der zuerst das Kursziel erreichte. Ohne Kosten trägt sich die Regel erst ab " + Math.round(100 / (1 + zielRZahl)) + " %.</p>" +
        "<p><b>Ø R</b>: durchschnittliches Ergebnis je Trade in Vielfachen des Risikos (+" + zielR + " für ein Ziel, −1 für einen Stopp). <b>Vergl.</b>: dasselbe für zufällige Vergleichszonen gleicher Größe. <b>Diff.</b>: Ø R minus Vergleich.</p>" +
        "<p><b>Stopp</b>: typischer Abstand vom Einstieg zum Stopp. Gebühr (1 € je Order) und Spread kommen dazu und wiegen bei kleinen Abständen schwer." +
        (stopps ? " Über alle Werte fielen " + Math.round(100 * sofort / stopps) + " % der Stopps schon in der Kerze des Einstiegs" + (sofort / stopps >= 0.5 ? ": Der Abstand zum Stopp ist meist kleiner, als eine einzige Kerze schwankt." : ".") : "") + "</p></div></details>";
      h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Erreicht dieselbe Kerze Einstieg und Stopp, zählt der Stopp; erreicht eine spätere Kerze Stopp und Ziel, ebenfalls. Fallende Lücken sind als Leerverkauf gerechnet, bei Trade Republic geht das nur über Derivate. Gebühren, Spread und Steuern fehlen. Unter 5 Trades steht „–“.</div>';
    } else {
      h += '<details class="mehr"><summary>Was die Spalten bedeuten</summary><div class="klein spalten">' +
        "<p><b>Abpraller</b>: Von den erreichten Lücken, bei denen sich bis heute etwas entschieden hat, lief der Kurs danach mindestens eine Lückenhöhe in Richtung der Lücke weiter, bevor er sie ganz durchquerte.</p>" +
        "<p><b>Vergl.</b>: dasselbe für gleich hohe Zonen an zufällig gewählten anderen Kerzen derselben Reihe. <b>Diff.</b>: Abpraller minus Vergleich in Prozentpunkten. Nahe null heißt: Die Lücken verhielten sich wie beliebige Zonen gleicher Größe.</p>" +
        "<p><b>erreicht</b>: Der Kurs kam später in die Lücke zurück. <b>geschl.</b>: Die Lücke wurde später ganz durchquert.</p></div></details>";
      h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Bei wenigen Lücken schwanken die Anteile stark; unter 5 entschiedenen Fällen steht „–“. Gebühren und Steuern fehlen.</div>';
    }
    return h;
  }

  function trendHtml(w) {
    var T = D.trend || {}, zielR = nf1.format(T.zielR || 3).replace(/,0$/, ""), retest = T.retestMax || 20, v = Z.tvar, alle = D.trendAlle || {};
    function tabelle(quelle) {
      var h = testKopf(["Trades", "Treffer", "Ø R", "Vergl.", "Diff.", "Stopp"]);
      RASTER_REIHE.forEach(function (r) {
        var x = quelle[r] && quelle[r][v]; if (!x) return;
        var n = x.trades, vn = x.vTrades, genug = n >= 5 && vn >= 5;
        var er = genug ? x.summeR / n : null, ver = genug ? x.vSummeR / vn : null, diff = genug ? er - ver : null;
        h += "<tr><td>" + RASTER_NAME[r] + '</td><td class="zahl">' + n + '</td><td class="zahl">' + anteilText(x.treffer, n, 5) +
          '</td><td class="zahl ' + (er == null ? "" : kl(er)) + '">' + (er == null ? "–" : vorzeichen(er, 2)) +
          '</td><td class="zahl">' + (ver == null ? "–" : vorzeichen(ver, 2)) + '</td><td class="zahl ' + (diff == null ? "" : kl(diff)) + '">' + (diff == null ? "–" : vorzeichen(diff, 2)) +
          '</td><td class="zahl">' + (x.risiko == null ? "–" : nf2.format(x.risiko * 100) + " %") + "</td></tr>";
      });
      return h + TEST_FUSS;
    }
    var text = {
      marke: "Strategie 1: Kauf, wenn der Kurs an eine Aufwärtstrendlinie zurückkommt, dort eine waagerechte Marke die Linie kreuzt (mindestens zwei frühere Hochs oder Tiefs auf dieser Höhe, darunter ein Hoch: früherer Widerstand, jetzt Unterstützung) und eine grüne Kerze über der Linie schließt. Einstieg zu ihrem Schluss, Stopp knapp unter ihr, Kursziel " + zielR + " mal das Risiko. ",
      abprall: "Wie Strategie 1, aber ohne die Marke: jeder bestätigte Abprall an einer Trendlinie. Der Vergleich mit „Abprall an Marke“ zeigt, ob die Marke etwas bringt. ",
      ausbruch: "Strategie 2: Eine Abwärtstrendlinie wird nach oben gebrochen, der Körper der Ausbruchskerze ist die Retest-Zone. Kauf, wenn der Kurs die Zone erst nach oben verlässt, dann zurückkommt und eine grüne Kerze über der Zone schließt (höchstens " + retest + " Kerzen nach dem Ausbruch). Stopp knapp unter der Zone. Je die Hälfte wird an den beiden jüngsten Berührungspunkten der Linie verkauft, nach dem ersten Ziel rückt der Stopp auf den Einstieg. "
    }[v];
    var h = '<div class="werkzeuge">' + segmentUmbruch("tvar", [["marke", "Abprall an Marke"], ["abprall", "Jeder Abprall"], ["ausbruch", "Ausbruch und Retest"]], v) + "</div>";
    h += '<div class="klein testtext">' + text + (v === "ausbruch" ? "Gebrochene Aufwärtslinien" : "An Abwärtstrendlinien") + " spiegelbildlich als Leerverkauf. Linien und Regeln wie im Chart. " + GEPRUEFT + "</div>";
    h += tabelle(w.kerzen.ttest);
    if (Object.keys(alle).length) h += '<div class="vergleich">Alle deine Werte zusammen (' + alleWerteZahl(alle) + " Werte):</div>" + tabelle(alle);
    h += '<details class="mehr"><summary>Was die Spalten bedeuten</summary><div class="klein spalten">' +
      "<p><b>Trades</b>: abgeschlossene Trades, bei denen bis heute Ziel oder Stopp fiel. <b>Treffer</b>: Anteil mit Gewinn" +
      (v === "ausbruch" ? "; dazu zählt auch ein Trade, der das erste Ziel erreichte und danach am Einstieg ausgestoppt wurde.</p>"
        : ". Bei einem Kursziel von " + zielR + " mal dem Risiko trägt sich die Regel ohne Kosten ab " + Math.round(100 / (1 + (T.zielR || 3))) + " %.</p>") +
      "<p><b>Ø R</b>: durchschnittliches Ergebnis je Trade in Vielfachen des Risikos (−1 ist ein voller Stopp). <b>Vergl.</b>: dasselbe für zufällig gewählte Kerzen derselben Farbe, mit gleichem Abstand zum Stopp und gleichen Zielen; der Unterschied ist nur der Ort. <b>Diff.</b>: Ø R minus Vergleich. Nahe null heißt: Die Trendlinie war kein besserer Einstieg als eine beliebige Kerze.</p>" +
      "<p><b>Stopp</b>: typischer Abstand vom Einstieg zum Stopp. Gebühr (1 € je Order) und Spread kommen dazu und wiegen bei kleinen Abständen schwer.</p></div></details>";
    h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Eine Linie zählt erst ab der Kerze, die ihren dritten Berührungspunkt bestätigt. Erreicht eine Kerze nach dem Einstieg Stopp und Ziel, zählt der Stopp. Je Richtung läuft höchstens ein Trade zur selben Zeit. Leerverkäufe gehen bei Trade Republic nur über Derivate. Gebühren, Spread und Steuern fehlen. Unter 5 Trades steht „–“.</div>';
    return h;
  }

  // Ausstiegs-Test: dieselben Einstiege, verschiedene Ausstiege (wie am PC)
  var nf2Max = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
  function ausstiegNamen() {
    var A = D.ausstieg || {}, f = nf2Max;
    return {
      kauf: [["zone", "Verkaufszone", "bisher"], ["mitte", "Mitte der Spanne", "Rang " + A.mitte],
        ["zone_stopp", "Verkaufszone + Stopp", f.format(A.stoppAtr) + " ATR"], ["zone_zeit", "Verkaufszone + Zeitstopp", A.zeitTage + " Handelstage"],
        ["nachziehen", "Nachgezogener Stopp", f.format(A.nachziehAtr) + " ATR"], ["ziel", "Stopp + Ziel " + f.format(A.zielR) + " R", "Stopp " + f.format(A.zielStoppAtr) + " ATR"]],
      ausbruch: [["bisher", "Zwei Ziele", "bisher"], ["ziel2", "Ziel 2 R", ""], ["ziel3", "Ziel 3 R", ""],
        ["nachziehen", "Nachgezogener Stopp", f.format(A.nachziehAtr) + " ATR"], ["zeit", "Ziel 2 R + Zeitstopp", A.zeitKerzen + " Kerzen"]]
    };
  }
  function aPz(x) { return x == null ? "–" : '<span class="' + kl(x) + '">' + pz(x / 100) + "</span>"; }
  function aR(x) { return x == null ? "–" : '<span class="' + kl(x) + '">' + vorzeichen(x, 2) + "</span>"; }
  function aZelle(oben, unten) { return '<td class="zahl">' + oben + (unten ? '<div class="unter">' + unten + "</div>" : "") + "</td>"; }
  function aName(n) { return '<td class="aname">' + n[1] + (n[2] ? '<div class="unter">' + n[2] + "</div>" : "") + "</td>"; }
  function aKopf(spalten, erste) {
    return '<div class="karte dicht tabrahmen"><table class="t ltest atest"><thead><tr><th>' + (erste || "Ausstieg") + "</th>" +
      spalten.map(function (sp) { return '<th class="zahl">' + sp + "</th>"; }).join("") + "</tr></thead><tbody>";
  }
  function tabelleAusstiegKauf(q, alle) {
    var namen = ausstiegNamen().kauf, beste = null;
    namen.forEach(function (n) { var x = q.ausstiege[n[0]]; if (x && x.gesamt != null && (beste == null || x.gesamt > beste)) beste = x.gesamt; });
    var h = aKopf([alle ? "Je Wert" : "Gesamt", "Trades", "Ø Trade", "Offen", "Tage"]);
    namen.forEach(function (n) {
      var x = q.ausstiege[n[0]]; if (!x) return;
      var offen = alle ? String(x.offen) : (x.offen ? aPz(x.offen.rendite) : "–");
      var offenUnter = alle ? (x.offen ? "Ø " + pz(x.offenSchnitt / 100) : "") : (x.offen ? "seit " + x.offen.tage + " T." : "");
      var gesamt = aPz(x.gesamt);
      if (x.gesamt != null && x.gesamt === beste) gesamt = "<b>" + gesamt + "</b>";
      h += "<tr" + (n[0] === "zone" ? ' class="bisher"' : "") + ">" + aName(n) +
        aZelle(gesamt, alle ? x.besser + " von " + q.werte : "") +
        aZelle(String(x.n), x.n ? Math.round(100 * x.plus / x.n) + " % Plus" : "") +
        aZelle(aPz(x.schnitt), x.min == null ? "" : "min. " + pz(x.min / 100)) +
        aZelle(offen, offenUnter) +
        aZelle(x.tage == null ? "–" : String(Math.round(x.tage)), "") + "</tr>";
    });
    return h + TEST_FUSS;
  }
  function tabelleAusstiegAusbruch(q) {
    var namen = ausstiegNamen().ausbruch, beste = null;
    namen.forEach(function (n) { var x = q[n[0]]; if (x && x.n >= 5 && (beste == null || x.summeR / x.n > beste)) beste = x.summeR / x.n; });
    var h = aKopf(["Ø R", "Ø alle", "Trades", "Offen", "Kerzen"]);
    namen.forEach(function (n) {
      var x = q[n[0]]; if (!x) return;
      var er = x.n >= 5 ? x.summeR / x.n : null, alleN = x.n + x.offen, mit = alleN >= 5 ? (x.summeR + x.offenR) / alleN : null;
      var erText = aR(er);
      if (er != null && er === beste) erText = "<b>" + erText + "</b>";
      h += "<tr" + (n[0] === "bisher" ? ' class="bisher"' : "") + ">" + aName(n) +
        aZelle(erText, "") + aZelle(aR(mit), "") +
        aZelle(String(x.n), x.n ? Math.round(100 * x.plus / x.n) + " % Treffer" : "") +
        aZelle(String(x.offen), x.offen ? "Ø " + vorzeichen(x.offenR / x.offen, 2) + " R" : "") +
        aZelle(x.n ? nf1.format(x.kerzen / x.n) : "–", "") + "</tr>";
    });
    return h + TEST_FUSS;
  }
  function ausstiegHtml(w) {
    var A = D.ausstieg || {}, alle = D.ausstiegAlle || {}, v = Z.avar === "ausbruch" ? "ausbruch" : "kauf", f = nf2Max;
    var h = '<div class="werkzeuge">' + segmentUmbruch("avar", [["kauf", "Einstieg Kaufzone"], ["ausbruch", "Einstieg Ausbruch"]], v);
    if (v === "kauf") {
      h += "</div>" + '<div class="klein testtext">Gekauft wird wie im Wellen-Test zum Schlusskurs, sobald der Rang bis ' + D.zoneTief + " fällt. Die Zeilen zeigen sechs Arten, wieder zu verkaufen. " +
        "Nach einem Verkauf wird erst wieder gekauft, wenn der Rang zwischendurch über " + D.zoneTief + " lag. ATR ist die übliche Tagesschwankung (Schnitt der letzten " + A.atrTage + " Tage).</div>";
      var t = w.ausstieg;
      if (!t) h += '<div class="karte leer">Für den Test braucht der Wert mehr als ' + D.fenster + " Tage gespeicherte Kurse.</div>";
      else h += '<div class="vergleich">Dieser Wert, ' + datumDe(t.von) + " bis " + datumDe(t.bis) + ". Kaufen und halten: " + aPz(t.kaufen_halten) + "</div>" + tabelleAusstiegKauf(t, false);
      if (alle.kauf) h += '<div class="vergleich">Alle deine Werte (' + alle.kauf.werte + "). Kaufen und halten im Schnitt: " + aPz(alle.kauf.halten) + " je Wert</div>" + tabelleAusstiegKauf(alle.kauf, true);
      h += '<details class="mehr"><summary>Ausstiege und Spalten</summary><div class="klein spalten">' +
        "<p><b>Verkaufszone</b>: die bisherige Regel, Verkauf ab Rang " + D.zoneHoch + ". <b>Mitte der Spanne</b>: Verkauf schon ab Rang " + A.mitte + ". <b>+ Stopp</b>: dazu ein fester Stopp " + f.format(A.stoppAtr) + " ATR unter dem Kauf. " +
        "<b>+ Zeitstopp</b>: spätestens nach " + A.zeitTage + " Handelstagen (etwa 3 Monate). <b>Nachgezogener Stopp</b>: kein Kursziel, der Stopp läuft " + f.format(A.nachziehAtr) + " ATR unter dem höchsten Kurs seit dem Kauf mit und sinkt nie. " +
        "<b>Stopp + Ziel</b>: Stopp " + f.format(A.zielStoppAtr) + " ATR unter dem Kauf, Ziel beim " + f.format(A.zielR) + "-fachen Abstand darüber.</p>" +
        "<p><b>Trades</b>: abgeschlossene Trades, darunter der Anteil mit Gewinn. <b>Ø Trade</b>: Durchschnitt je abgeschlossenem Trade, darunter der schlechteste. <b>Tage</b>: durchschnittliche Haltedauer. <b>Offen</b>: Käufe, die bis heute nicht verkauft sind, zum letzten Kurs.</p>" +
        "<p><b>Gesamt</b> und <b>Je Wert</b>: alle Trades hintereinander, der offene zum letzten Kurs; das lässt sich mit kaufen und halten vergleichen. Über alle Werte der Durchschnitt je Wert, darunter bei wie vielen Werten das mehr brachte als kaufen und halten. Fett: der beste Ausstieg. " +
        "Eine hohe Trefferquote allein sagt wenig: Ohne Stopp endet fast jeder abgeschlossene Trade im Plus, die Verluste stecken in den offenen.</p></div></details>";
      h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Stopps und Ziele gelten im Lauf des Tages; öffnet der Kurs schon unter dem Stopp, zählt der Eröffnungskurs. Erreicht ein Tag Stopp und Ziel, zählt der Stopp. Die Einstellungen sind vorher festgelegt, nicht an deinen Kursen ausgesucht. Gebühren, Steuern und Dividenden fehlen.</div>';
      return h;
    }
    var aus = alle.ausbruch || {}, eigene = (w.kerzen && w.kerzen.atest) || {};
    var raster = RASTER_REIHE.filter(function (x) { return aus[x] || eigene[x]; });
    if (!raster.length) return h + '</div><div class="karte leer">Keine Kerzen für den Test.</div>';
    var r = raster.indexOf(Z.araster) >= 0 ? Z.araster : raster[0];
    h += segment("araster", raster.map(function (x) { return [x, RASTER_NAME[x]]; }), r) + "</div>";
    h += '<div class="klein testtext">Einstieg und Anfangsstopp wie im Trendlinien-Test bei „Ausbruch und Retest“, hier mit fünf Arten auszusteigen. Ergebnis in R, also in Vielfachen des Risikos vom Einstieg bis zum Anfangsstopp. Gebrochene Aufwärtslinien spiegelbildlich als Leerverkauf.</div>';
    h += '<div class="vergleich">Dieser Wert, ' + RASTER_TEXT[r] + ":</div>" +
      (eigene[r] ? tabelleAusstiegAusbruch(eigene[r]) : '<div class="kleiner" style="margin:0 4px 6px">Bei diesem Wert gab es in diesem Raster keinen Einstieg nach Ausbruch und Retest.</div>');
    if (aus[r]) h += '<div class="vergleich">Alle deine Werte (' + aus[r].werte + "):</div>" + tabelleAusstiegAusbruch(aus[r].ausstiege);
    h += '<details class="mehr"><summary>Ausstiege und Spalten</summary><div class="klein spalten">' +
      "<p><b>Zwei Ziele</b>: wie im Trendlinien-Test je die Hälfte an den beiden jüngsten Berührungspunkten der Linie, danach Stopp auf den Einstieg. <b>Ziel 2 R</b>, <b>Ziel 3 R</b>: die ganze Position beim doppelten bzw. dreifachen Risiko. " +
      "<b>Nachgezogener Stopp</b>: kein Kursziel, der Stopp läuft " + f.format(A.nachziehAtr) + " ATR hinter dem besten Kurs mit, nie hinter den Anfangsstopp zurück. <b>Zeitstopp</b>: Ziel 2 R, spätestens nach " + A.zeitKerzen + " Kerzen.</p>" +
      "<p><b>Trades</b>: abgeschlossene Trades, darunter der Anteil mit Gewinn. <b>Ø R</b>: Durchschnitt je Trade, unter 5 Trades „–“; fett der beste Ausstieg. <b>Kerzen</b>: durchschnittlich gehalten. <b>Offen</b>: Trades ohne Stopp oder Ziel bis heute, darunter ihr Stand in R. <b>Ø alle</b>: Ø R einschließlich der offenen.</p></div></details>";
    h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Kurslücken zählen mit: Öffnet eine Kerze schon jenseits von Stopp oder Ziel, gilt ihr Eröffnungskurs; deshalb weicht „Zwei Ziele“ leicht vom Trendlinien-Test ab. Erreicht eine Kerze Stopp und Ziel, zählt der Stopp. Leerverkäufe gehen bei Trade Republic nur über Derivate. Gebühren, Spread und Steuern fehlen.</div>';
    return h;
  }

  // Trendfolge-Test (wie am PC)
  var MONAT_DE = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
  function monatDe(m) { return m ? MONAT_DE[+m.slice(5, 7) - 1] + " " + m.slice(0, 4) : "–"; }
  function monatKurz(iso) { return iso ? iso.slice(5, 7) + "/" + iso.slice(2, 4) : "–"; }
  function trendfolgeNamen() {
    var T = D.trendfolge || {};
    return [["kreuz", "Ø" + T.kurz + "/" + T.lang + "-Kreuz", "täglich"], ["linie", T.lang + "-Tage-Linie", "monatlich"],
      ["momentum", "12-Monats-Trend", "monatlich"], ["hoch", "52-Wochen-Hoch", "6 Monate halten"]];
  }
  function tabelleTrendfolge(q, alle) {
    var namen = trendfolgeNamen(), besteG = q.halten, besteR = q.haltenRueckgang;
    namen.forEach(function (n) { var x = q.regeln[n[0]]; if (!x) return; besteG = Math.max(besteG, x.gesamt); besteR = Math.max(besteR, x.rueckgang); });
    function fett(t, x, beste) { return x != null && x === beste ? "<b>" + t + "</b>" : t; }
    var h = aKopf([alle ? "Je Wert" : "Gesamt", "Rückgang", "Markt", "Trades", alle ? "Ø Trade" : "Heute"], "Regel");
    h += '<tr class="bisher"><td class="aname">Kaufen und halten<div class="unter">Vergleich</div></td>' +
      aZelle(fett(aPz(q.halten), q.halten, besteG), "") + aZelle(fett(aPz(q.haltenRueckgang), q.haltenRueckgang, besteR), "") +
      aZelle("100 %", "") + aZelle("–", "") + aZelle(alle ? "–" : "ja", "") + "</tr>";
    namen.forEach(function (n) {
      var x = q.regeln[n[0]]; if (!x) return;
      h += "<tr>" + aName(n) +
        aZelle(fett(aPz(x.gesamt), x.gesamt, besteG), alle ? x.besser + " von " + q.werte : "") +
        aZelle(fett(aPz(x.rueckgang), x.rueckgang, besteR), alle ? x.wenigerRueckgang + " kleiner" : "") +
        aZelle(Math.round(x.zeit) + " %", "") +
        aZelle(String(x.n), x.n ? Math.round(100 * x.plus / x.n) + " % Plus" : "") +
        (alle ? aZelle(aPz(x.schnitt), "") : aZelle(x.heute ? "ja" : "nein", x.heute && x.offen ? "seit " + monatKurz(x.offen.kauf) : "")) + "</tr>";
    });
    return h + TEST_FUSS;
  }
  function hochVergleich(q, alle) {
    var x = q && q.regeln && q.regeln.hoch, T = D.trendfolge || {};
    if (!x || q.beliebig == null || !x.n) return "";
    return '<div class="kleiner" style="margin:6px 4px 0">52-Wochen-Hoch: im Schnitt ' + aPz(x.schnitt) + " je Trade" + (alle ? "" : " (" + x.n + (x.n === 1 ? " Trade" : " Trades") + ")") +
      ". Zum Vergleich " + T.halteTage + " Handelstage ab einem beliebigen Tag: " + aPz(q.beliebig) + ".</div>";
  }
  function trendfolgeHtml(w) {
    var T = D.trendfolge || {}, alle = D.trendfolgeAlle, rs = D.relStaerke, t = w.trendfolge;
    var h = '<div class="klein testtext">Vier bekannte Trendregeln auf den Kursen dieses Werts, alle zum Schlusskurs; außerhalb des Markts bringt das Geld hier nichts. Zum Vergleich Kaufen und halten im selben Zeitraum. Trendfolge soll vor allem große Rückgänge vermeiden, deshalb steht neben dem Ergebnis der größte Rückgang.</div>';
    if (!t) h += '<div class="karte leer">Für den Test braucht der Wert mehr als ' + T.hochTage + " Handelstage und 12 Monate gespeicherte Kurse.</div>";
    else h += '<div class="vergleich">Dieser Wert, ' + datumDe(t.von) + " bis " + datumDe(t.bis) + ":</div>" + tabelleTrendfolge(t, false) + hochVergleich(t, false);
    var st = rs && rs.stand, p = t && t.rs;
    if (p && st) h += '<div class="vergleich">Relative Stärke heute: Platz ' + p.platz + " von " + p.von + " (" + aPz(p.rendite) + " von Ende " + monatDe(st.von) + " bis Ende " + monatDe(st.bis) + ")" +
      (p.oben ? ", im stärksten Fünftel" : p.unten ? ", im schwächsten Fünftel" : "") + ".</div>";
    if (alle) h += '<div class="vergleich">Alle deine Werte (' + alle.werte + ", je Wert eigener Zeitraum):</div>" + tabelleTrendfolge(alle, true) + hochVergleich(alle, true);
    if (rs && rs.monate) {
      var F = Math.round((T.fuenftel || 0.2) * 100), G = rs.gruppen;
      h += '<div class="vergleich">Relative Stärke, ' + monatDe(rs.von) + " bis " + monatDe(rs.bis) + " (" + rs.monate + " Monate):</div>" + aKopf(["Gesamt", "Ø Monat", "Rückgang"], "Gruppe");
      [["oben", "Stärkstes Fünftel", "obere " + F + " %"], ["alle", "Alle Werte", "gleich gewichtet"], ["unten", "Schwächstes Fünftel", "untere " + F + " %"]].forEach(function (g) {
        var x = G[g[0]]; if (!x) return;
        h += "<tr" + (g[0] === "alle" ? ' class="bisher"' : "") + '><td class="aname">' + g[1] + '<div class="unter">' + g[2] + "</div></td>" + aZelle(aPz(x.gesamt), "") + aZelle(aPz(x.schnitt), "") + aZelle(aPz(x.rueckgang), "") + "</tr>";
      });
      h += TEST_FUSS + '<div class="kleiner" style="margin:6px 4px 0">Das stärkste Fünftel lag in ' + rs.besser + " von " + rs.monate + " Monaten vor allen Werten.</div>";
    }
    h += '<details class="mehr"><summary>Regeln und Spalten</summary><div class="klein spalten">' +
      "<p><b>Ø" + T.kurz + "/" + T.lang + "-Kreuz</b>: investiert, solange der " + T.kurz + "-Tage-Durchschnitt über dem " + T.lang + "-Tage-Durchschnitt liegt. <b>" + T.lang + "-Tage-Linie</b>: am Monatsende investiert, wenn der Kurs darüber liegt. " +
      "<b>12-Monats-Trend</b>: am Monatsende investiert, wenn der Kurs höher steht als vor 12 Monaten. <b>52-Wochen-Hoch</b>: Kauf bei einem neuen Jahreshoch, Verkauf nach " + T.halteTage + " Handelstagen.</p>" +
      "<p><b>Gesamt</b>: alle Trades hintereinander, der offene zum letzten Kurs. <b>Rückgang</b>: größter Rückgang des Depotwerts vom bisherigen Hoch. <b>Markt</b>: Anteil der Tage im Markt. <b>Heute</b>: ob die Regel zum letzten Kurs investiert ist, darunter seit wann (Monat/Jahr). " +
      "Über alle Werte steht unter Je Wert, bei wie vielen Werten die Regel mehr brachte als kaufen und halten, unter Rückgang, bei wie vielen ihr Rückgang kleiner war. Fett: das beste Ergebnis und der kleinste Rückgang.</p>" +
      "<p><b>Relative Stärke</b>: Am Ende jedes Monats werden alle Werte nach ihrer Rendite der letzten 12 Monate ohne den jüngsten Monat geordnet, das stärkste Fünftel wird den nächsten Monat zu gleichen Teilen gehalten. Mitgezählt wird ein Wert, sobald er 12 Monate Kurse hat.</p></div></details>";
    h += '<div class="meldung">Rückblick auf vergangene Kurse, keine Prognose. Der Zeitraum ist kurz und war für die meisten Werte ein Aufwärtsmarkt; ihren Nutzen zeigt Trendfolge vor allem in langen Abwärtsphasen. Die Watchlist ist heute zusammengestellt, gut gelaufene Werte landen eher darauf; das schönt besonders die relative Stärke. Die Regeln sind vorher festgelegt. Gebühren, Steuern, Dividenden und Zinsen fehlen.</div>';
    return h;
  }

  // ---------- Chart ----------
  var MONATE_KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  function schoeneSchritte(lo, hi, n) {
    var roh = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(roh))), f = roh / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function addTage(iso, n) { return new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10); }
  function hatRaster(w, r) { return !!(w && w.kerzen && w.kerzen[r] && w.kerzen[r].length >= 2); }
  // Raster, das der Chart tatsaechlich zeigt: das gewaehlte, wenn der Wert Kerzen dafuer hat, sonst Tag
  function rasterVon(w) {
    if (Z.dar !== "kerze" || !w || !w.kerzen) return "tag";
    return Z.raster !== "tag" && hatRaster(w, Z.raster) ? Z.raster : "tag";
  }
  function zriTage(r) { for (var i = 0; i < ZRI[r].length; i++) if (ZRI[r][i][0] === Z.zri[r]) return ZRI[r][i][1]; return ZRI[r][0][1]; }
  function ersterAb(liste, ab) { var i = 0; while (i < liste.length && liste[i][0] < ab) i++; return i; }
  // Die ganze Reihe steht zum Verschieben bereit ("alle"); gezeigt wird zunaechst ab dem gewaehlten Zeitraum.
  // Kerzen: Tageskerzen bis 6 Monate, Wochenkerzen darueber. Linie: Tagesschluss bis 1 Jahr, Wochenschluss bei 3 Jahren.
  function chartDaten(w) {
    var r = rasterVon(w);
    if (r !== "tag") {
      // Kerzen im Tagesverlauf: die letzten n Handelstage, ohne Luecken fuer Naechte und Wochenenden
      var liste = w.kerzen[r], n = zriTage(r), tage = [];
      for (var i = liste.length - 1; i >= 0 && tage.length <= n; i--) { var d = liste[i][0].slice(0, 10); if (tage[tage.length - 1] !== d) tage.push(d); }
      var ab = tage.length > n ? tage[n - 1] : "";
      return { kerze: true, intra: r, woche: false, alle: liste, start: ersterAb(liste, ab), tageDa: Math.min(n, tage.length), tageGewollt: n };
    }
    if (!w.serie || w.serie.length < 2) return null;
    var tg = ZR[Z.zr], ende = w.serie[w.serie.length - 1][0], grenze = addTage(ende, -tg);
    var kerze = Z.dar === "kerze" && !!w.kerzen, woche = false, alle;
    if (kerze) { woche = tg > ZR["6M"]; alle = woche ? w.kerzen.woche : w.kerzen.tag; }
    else if (tg > 365 && w.kerzen && w.kerzen.woche.length) { woche = true; alle = w.kerzen.woche.map(function (p) { return [p[0], p[4]]; }); }
    else alle = w.serie;
    return { kerze: kerze, woche: woche, alle: alle, start: ersterAb(alle, grenze), grenze: grenze };
  }

  // Gleitende Durchschnitte: Tag und Linie 50 und 200 Handelstage, Wochen 10 und 40 Wochen (etwa dasselbe),
  // Kerzen im Tagesverlauf 50 und 200 Kerzen des Rasters. "vor" sind die Schlusskurse vor der Serie.
  var MA = { tag: [50, 200], woche: [10, 40], intra: [50, 200] };
  function gleitend(werte, laenge) {
    var aus = new Array(werte.length), summe = 0;
    for (var i = 0; i < werte.length; i++) {
      summe += werte[i];
      if (i >= laenge) summe -= werte[i - laenge];
      aus[i] = i >= laenge - 1 ? summe / laenge : null;
    }
    return aus;
  }
  function durchschnitte(w, cd) {
    var art = cd.intra ? "intra" : cd.woche ? "woche" : "tag", L = MA[art], werte;
    if (art === "intra") {
      var s = cd.alle.map(function (p) { return p[4]; });
      werte = L.map(function (l) { return gleitend(s, l).slice(cd.versatz, cd.versatz + cd.punkte.length); });
    } else {
      var daten, kurse;
      if (art === "woche") { daten = w.kerzen.woche.map(function (p) { return p[0]; }); kurse = w.kerzen.woche.map(function (p) { return p[4]; }); }
      else {
        var vor = w.vor || [];
        daten = vor.map(function () { return null; }).concat(w.serie.map(function (p) { return p[0]; }));
        kurse = vor.concat(w.serie.map(function (p) { return p[1]; }));
      }
      werte = L.map(function (l) {
        var g = gleitend(kurse, l), je = {};
        daten.forEach(function (d, i) { if (d) je[d] = g[i]; });
        return cd.punkte.map(function (p) { return je[p[0]] == null ? null : je[p[0]]; });
      });
    }
    return { art: art, laengen: L, werte: werte };
  }
  // RSI nach Wilder ueber 14 Schlusskurse des gezeigten Rasters, wie am PC (kennzahlen.rsi); bei Tagen
  // aus Vorlauf und Serie, deshalb steht am letzten Tag der Wert der Kachel "RSI 14 Tage"
  var RSI_LAENGE = 14, RSI_OBEN = 70, RSI_UNTEN = 30;
  function rsiReihe(kurse, laenge) {
    var aus = [], g = 0, v = 0, i;
    for (i = 0; i < kurse.length; i++) aus.push(null);
    if (kurse.length < laenge + 1) return aus;
    for (i = 1; i <= laenge; i++) { var d = kurse[i] - kurse[i - 1]; g += Math.max(d, 0); v += Math.max(-d, 0); }
    g /= laenge; v /= laenge;
    aus[laenge] = v === 0 ? 100 : 100 - 100 / (1 + g / v);
    for (i = laenge + 1; i < kurse.length; i++) {
      var e = kurse[i] - kurse[i - 1];
      g = (g * (laenge - 1) + Math.max(e, 0)) / laenge;
      v = (v * (laenge - 1) + Math.max(-e, 0)) / laenge;
      aus[i] = v === 0 ? 100 : 100 - 100 / (1 + g / v);
    }
    return aus;
  }
  function rsiDaten(w, cd) {
    var art = cd.intra ? "intra" : cd.woche ? "woche" : "tag";
    if (art === "intra") return { art: art, werte: rsiReihe(cd.alle.map(function (p) { return p[4]; }), RSI_LAENGE).slice(cd.versatz, cd.versatz + cd.punkte.length) };
    var daten, kurse;
    if (art === "woche") { daten = w.kerzen.woche.map(function (p) { return p[0]; }); kurse = w.kerzen.woche.map(function (p) { return p[4]; }); }
    else {
      var vor = w.vor || [];
      daten = vor.map(function () { return null; }).concat(w.serie.map(function (p) { return p[0]; }));
      kurse = vor.concat(w.serie.map(function (p) { return p[1]; }));
    }
    var r = rsiReihe(kurse, RSI_LAENGE), je = {};
    daten.forEach(function (d, i) { if (d) je[d] = r[i]; });
    return { art: art, werte: cd.punkte.map(function (p) { return je[p[0]] == null ? null : je[p[0]]; }) };
  }
  function rsiName(art) { return "RSI " + RSI_LAENGE + (art === "woche" ? " Wochen" : art === "intra" ? " Kerzen" : " Tage"); }
  function maName(art, l) { return "Ø " + l + (art === "woche" ? " Wochen" : art === "intra" ? " Kerzen" : " Tage"); }
  var nfMenge = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  function menge(v) { return v >= 1e6 ? nfMenge.format(v / 1e6) + " Mio." : v >= 1e4 ? nfMenge.format(v / 1e3) + " Tsd." : nf4.format(v); }

  function achsenTicks(t0, t1, art, B) {
    var res = [], maxN = Math.max(2, Math.floor((B - 60) / 54));
    if (art === "1M") {
      var d = new Date(t0), add = (8 - d.getUTCDay()) % 7;
      for (var t = t0 + add * 864e5; t <= t1; t += 7 * 864e5) { var dd = new Date(t); res.push({ t: t, text: String(dd.getUTCDate()).padStart(2, "0") + "." + String(dd.getUTCMonth() + 1).padStart(2, "0") + "." }); }
    } else {
      var a = new Date(t0), m = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + (a.getUTCDate() > 1 ? 1 : 0), 1), schritt = art === "3J" ? 3 : 1;
      while (m <= t1) {
        var dm = new Date(m);
        if (dm.getUTCMonth() % schritt === 0) res.push({ t: m, text: MONATE_KURZ[dm.getUTCMonth()] + (art === "3J" || dm.getUTCMonth() === 0 ? " " + String(dm.getUTCFullYear()).slice(2) : "") });
        m = Date.UTC(dm.getUTCFullYear(), dm.getUTCMonth() + 1, 1);
      }
    }
    var k = Math.ceil(res.length / maxN);
    return k > 1 ? res.filter(function (_, i) { return i % k === 0; }) : res;
  }
  function intraTicks(punkte, xi, B) {
    var res = [], maxN = Math.max(2, Math.floor((B - 60) / 54)), starts = [];
    punkte.forEach(function (p, i) { if (i === 0 || p[0].slice(0, 10) !== punkte[i - 1][0].slice(0, 10)) starts.push(i); });
    function tagText(iso) { return iso.slice(8, 10) + "." + iso.slice(5, 7) + "."; }
    if (starts.length <= 2) {
      punkte.forEach(function (p, i) {
        if (starts.indexOf(i) >= 0) res.push({ x: xi(i), text: tagText(p[0]) });
        else if (p[0].slice(11, 13) !== punkte[i - 1][0].slice(11, 13)) res.push({ x: xi(i), text: p[0].slice(11, 16) });
      });
    } else starts.forEach(function (i) { res.push({ x: xi(i), text: tagText(punkte[i][0]) }); });
    var k = Math.ceil(res.length / maxN);
    return k > 1 ? res.filter(function (_, i) { return i % k === 0; }) : res;
  }
  function wochentag(iso) { return ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(iso.slice(0, 10) + "T12:00:00Z").getUTCDay()]; }
  function standDe(s) { return s ? datumDe(s.slice(0, 10)) + ", " + s.slice(11, 16) + " Uhr" : "unbekannt"; }

  // Bedienleisten ueber dem Chart: Darstellung und Raster in einer Zeile, Zeitraum, Schalter zum Einblenden
  function chartLeistenHtml(w) {
    var kerzeAn = Z.dar === "kerze" && !!(w && w.kerzen), r = rasterVon(w);
    var satz = r === "tag" ? Object.keys(ZR) : ZRI[r].map(function (e) { return e[0]; });
    var h = segment("dar", [["linie", "Linie"], ["tag", "Kerzen", !(w && w.kerzen)], ["h4", "H4", !hatRaster(w, "h4")], ["h1", "H1", !hatRaster(w, "h1")], ["m5", "M5", !hatRaster(w, "m5")]],
      kerzeAn ? r : "linie");
    h += segment("zr", satz.map(function (z) { return [z, z]; }), r === "tag" ? Z.zr : Z.zri[r]);
    var k = w && w.kerzen, wocheAn = kerzeAn && r === "tag" && ZR[Z.zr] > ZR["6M"];
    var volListe = kerzeAn ? (r !== "tag" ? k[r] : wocheAn ? k.woche : k.tag) : null;
    var volDa = !!(volListe && volListe.some(function (p) { return p[5] != null; }));
    var knoepfe = [["ma", "Ø 50/200", !(w && w.serie && w.serie.length > 1)]];
    if (kerzeAn) knoepfe.push(["vol", "Volumen", !volDa]);
    knoepfe.push(["rsi", "RSI", !(w && w.serie && w.serie.length > RSI_LAENGE)]);
    knoepfe.push(["hl", "Hochs/Tiefs", r !== "tag" && !k["hl_" + r]], ["fvg", "Fair Value Gaps", !k]);
    if (r !== "tag") knoepfe.push(["fvgtag", "Tages-Lücken", !(k && k.fvg)]);
    knoepfe.push(["tl", "Trendlinien", !(k && k.linien && k.linien[r] && k.linien[r].length)]);
    h += '<div class="marken" role="group" aria-label="Einblenden" data-seg="mark">' + knoepfe.map(function (b) {
      var an = !b[2] && !!Z[b[0]];
      return '<button type="button" data-wert="' + b[0] + '" aria-pressed="' + an + '"' + (an ? ' class="aktiv"' : "") + (b[2] ? " disabled" : "") + ">" + b[1] + "</button>";
    }).join("") + "</div>";
    return h;
  }

  // Ausschnitt (Zoomen und Verschieben): gilt, bis Wert, Raster, Darstellung oder Zeitraum wechseln.
  // tipBei/tipWeg zeigen und verbergen den Kurs an einer Stelle, gesetzt vom zuletzt gezeichneten Chart.
  var ausschnitt = null, chartGeo = null, tipBei = null, tipWeg = null, plan = 0;
  function zeichneChart(w) {
    var chartEl = $("chart"), leisten = $("charttools"); if (!chartEl || !w) return;
    var lh = chartLeistenHtml(w);
    if (leisten._html !== lh) { leisten.innerHTML = lh; leisten._html = lh; }
    chartEl.innerHTML = ""; tipBei = tipWeg = null; chartGeo = null;
    var cd = chartDaten(w), noten = [];
    if (Z.dar === "kerze" && w.kerzen && Z.raster !== "tag" && rasterVon(w) === "tag") noten.push("Für diesen Wert liegen keine " + RASTER_TEXT[Z.raster] + " vor, gezeigt sind Tageskerzen.");
    if (cd) {
      var schl = [w.id, cd.intra || (cd.woche ? "woche" : "tag"), cd.kerze ? "kerze" : "linie", cd.intra ? Z.zri[cd.intra] : Z.zr, cd.alle.length].join("|");
      if (!ausschnitt || ausschnitt.schl !== schl) ausschnitt = { schl: schl, fa: cd.start, fb: cd.alle.length, gezoomt: false };
      var za = Math.max(0, Math.round(ausschnitt.fa)), ze = Math.min(cd.alle.length, Math.round(ausschnitt.fb));
      cd.punkte = cd.alle.slice(za, ze); cd.versatz = za;
    }
    if (!cd || cd.punkte.length < 2) {
      chartEl.classList.remove("mitrsi");
      chartEl.innerHTML = '<div class="leer">' + (cd ? "Für diesen Zeitraum liegen zu wenige Kurse vor." : "Keine Kursdaten für diesen Wert.") + "</div>";
      $("legende").innerHTML = ""; $("chartnotiz").textContent = noten.join(" "); return;
    }
    var punkte = cd.punkte, kerze = cd.kerze, intra = cd.intra || null, n = punkte.length;
    // RSI: eigener Streifen ganz unten; der Chart wird dafuer hoeher (Klasse mitrsi)
    var rsi = Z.rsi ? rsiDaten(w, cd) : null;
    if (rsi && !rsi.werte.some(function (v) { return v != null; })) {
      noten.push(rsiName(rsi.art) + " fehlt: Dafür braucht es mehr als " + RSI_LAENGE + " Kurse vor dem Ausschnitt.");
      rsi = null;
    }
    chartEl.classList.toggle("mitrsi", !!rsi);
    chartEl.setAttribute("aria-label", "Kursverlauf " + (intra ? RASTER_NAME[intra] + " " + Z.zri[intra] : Z.zr) + (kerze ? " als Kerzen" : " als Linie"));
    var B = chartEl.clientWidth || 320, H = chartEl.clientHeight || 240;
    var R = { l: 2, r: 50, o: 10, u: 24 }, plotB = B - R.l - R.r;
    chartGeo = { l: R.l, b: plotB, max: cd.alle.length };
    var gezoomt = ausschnitt.gezoomt;
    // Volumen: eigener Streifen unter dem Kurs; U ist die Unterkante des Kursbereichs
    var volZeigen = kerze && Z.vol && punkte.some(function (p) { return p[5] != null; });
    var RH = rsi ? Math.round((H - R.o - R.u) * 0.22) : 0, rsiUnten = H - R.u - 4, rsiOben = rsiUnten - RH;
    var VH = volZeigen ? Math.round((H - R.o - R.u - (RH ? RH + 14 : 0)) * 0.2) : 0;
    var U = H - R.u - (RH ? RH + 14 : 0) - (VH ? VH + 8 : 0);
    var t0 = intra ? 0 : Date.parse(punkte[0][0]), t1 = intra ? 1 : Date.parse(punkte[n - 1][0]);
    if (intra) {
      if (cd.tageDa < cd.tageGewollt && !gezoomt) noten.push(RASTER_TEXT[intra] + " liegen nur für " + (cd.tageDa === 1 ? "einen Handelstag" : cd.tageDa + " Handelstage") + " vor.");
      noten.push(RASTER_TEXT[intra] + " vom Lauf am " + standDe(w.kerzen.stand && w.kerzen.stand[intra]) + ", deutsche Zeit.");
      // Wenig Umsatz: Abschnitte ohne Handel haben keine Kerze (gezaehlt gegen die moeglichen Kerzen je Tag)
      var schrittMin = { m5: 5, h1: 60 }[intra];
      if (schrittMin) {
        var moeglich = 0, tagAnfang = 0;
        var minuten = function (p) { return +p[0].slice(11, 13) * 60 + +p[0].slice(14, 16); };
        punkte.forEach(function (p, i) {
          if (i === 0 || p[0].slice(0, 10) !== punkte[i - 1][0].slice(0, 10)) tagAnfang = minuten(p);
          if (i === n - 1 || p[0].slice(0, 10) !== punkte[i + 1][0].slice(0, 10)) moeglich += Math.round((minuten(p) - tagAnfang) / schrittMin) + 1;
        });
        if (n < moeglich * 0.5) noten.push("Wenig Umsatz an dieser Börse: In vielen Abschnitten gab es keinen Handel und damit keine Kerze.");
      }
    } else if (!gezoomt && Date.parse(punkte[0][0]) - Date.parse(cd.grenze) > 12 * 864e5) noten.push("Kurse liegen erst ab " + datumDe(punkte[0][0]) + " vor.");
    var lo = Infinity, hi = -Infinity;
    punkte.forEach(function (p) { var a = kerze ? p[3] : p[1], b = kerze ? p[2] : p[1]; if (a < lo) lo = a; if (b > hi) hi = b; });
    // Bestaetigte Hochs und Tiefs: bei Tag aus den Schlusskursen der ganzen Historie, sonst aus dem Raster
    var wenden = [], kerzeNr = {};
    if (Z.hl && intra) {
      punkte.forEach(function (p, i) { kerzeNr[p[0]] = i; });
      wenden = (w.kerzen["hl_" + intra] || []).filter(function (p) { return kerzeNr[p[0]] != null; });
    } else if (Z.hl) wenden = (w.wenden || []).filter(function (p) { var t = Date.parse(p[0]); return t >= t0 && t <= t1; });
    if (!intra) wenden.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); });   // Wochenkurse treffen das Extrem nicht immer
    var spanne = hi - lo || hi * 0.02 || 1;
    function nah(v) { return v != null && v >= lo - spanne * 0.5 && v <= hi + spanne * 0.5; }
    var breit = !intra && (Z.zr === "1J" || Z.zr === "3J");
    var medians = [[w.medTief, "übl. Tief"], [w.medHoch, "übl. Hoch"]].filter(function (m) { return m[0] != null && (breit || nah(m[0])); });
    medians.forEach(function (m) { lo = Math.min(lo, m[0]); hi = Math.max(hi, m[0]); });
    function imZeitraum(k) { var t = Date.parse(k.datum); return t >= t0 - 864e5 && t <= t1 + 864e5; }
    var trades = [];
    if (intra) {
      // Trade an die Kerze, in deren Zeitspanne er faellt; vor Handelsbeginn an die erste, danach an die letzte des Tages
      var tagSpanne = {};
      punkte.forEach(function (p, i) { var d = p[0].slice(0, 10); if (!tagSpanne[d]) tagSpanne[d] = [i, i]; else tagSpanne[d][1] = i; });
      var kerzeFuer = function (k) {
        if (!k.zeit) return -1;
        var sp = tagSpanne[k.zeit.slice(0, 10)]; if (!sp) return -1;
        var j = sp[0]; for (var i = sp[0]; i <= sp[1]; i++) if (punkte[i][0] <= k.zeit) j = i;
        return j;
      };
      (w.kaeufe || []).forEach(function (k) { var i = kerzeFuer(k); if (i >= 0) trades.push({ k: k, kauf: true, i: i }); });
      (w.verkaeufe || []).forEach(function (k) { var i = kerzeFuer(k); if (i >= 0) trades.push({ k: k, kauf: false, i: i }); });
    } else {
      (w.kaeufe || []).forEach(function (k) { if (imZeitraum(k)) trades.push({ k: k, kauf: true }); });
      (w.verkaeufe || []).forEach(function (k) { if (imZeitraum(k)) trades.push({ k: k, kauf: false }); });
    }
    var alleTrades = trades.slice(), ausserhalb = 0;
    trades = trades.filter(function (tr) {
      if (tr.k.kurs >= lo - spanne * 0.6 && tr.k.kurs <= hi + spanne * 0.6) { lo = Math.min(lo, tr.k.kurs); hi = Math.max(hi, tr.k.kurs); return true; }
      ausserhalb++; return false;
    });
    if (ausserhalb) noten.push(ausserhalb + (ausserhalb === 1 ? " Trade liegt" : " Trades liegen") + " weit außerhalb des Kursbereichs.");
    var zielZeichnen = zielKurs != null && hat(w) && zielKurs >= lo - spanne * 0.6 && zielKurs <= hi + spanne * 0.6;
    if (zielZeichnen) { lo = Math.min(lo, zielKurs); hi = Math.max(hi, zielKurs); }
    else if (zielKurs != null && hat(w)) noten.push("Zielkurs " + nf2.format(zielKurs) + " liegt außerhalb der Kursachse.");
    // Einstand: dein Durchschnittskurs je Stueck wie in der Leiste darueber, nur bei Kursen in Euro.
    // Liegt er weit ausserhalb des Kursbereichs, steht er als Schild am oberen oder unteren Rand.
    var esPos = null;
    if (hat(w) && w.euro) {
      var pos = positionswerte(w);
      if (pos.kosten > 0) {
        esPos = { kurs: pos.kosten / w.stueck, gv: pos.gv, rand: 0 };
        if (esPos.kurs >= lo - spanne * 0.6 && esPos.kurs <= hi + spanne * 0.6) { lo = Math.min(lo, esPos.kurs); hi = Math.max(hi, esPos.kurs); }
        else esPos.rand = esPos.kurs > hi ? 1 : -1;
      }
    }
    var pad = (hi - lo) * (wenden.length ? 0.13 : 0.06) || 1; lo -= pad; hi += pad;   // Platz fuer Dreieck und Kurs
    function x(d) { return R.l + (Date.parse(d) - t0) / Math.max(1, t1 - t0) * plotB; }
    function xi(i) { return R.l + (i + 0.5) / n * plotB; }
    function y(v) { return R.o + (1 - (v - lo) / (hi - lo)) * (U - R.o); }
    var spanTage = Math.max(1, (t1 - t0) / 864e5), proKerze = cd.woche ? 7 : 1.4;
    var kb = Math.max(1, Math.min(14, (intra ? plotB / n : plotB / Math.max(1, spanTage / proKerze)) * 0.68));
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", B); svg.setAttribute("height", H);
    var s = "", schritt = schoeneSchritte(lo, hi, 4);
    for (var v = Math.ceil(lo / schritt) * schritt; v <= hi; v += schritt) {
      if (y(v) > U + 0.5) continue;
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="var(--linie)"/>' +
        '<text x="' + (B - R.r + 6) + '" y="' + (y(v) + 4).toFixed(1) + '" font-size="11" fill="var(--ink3)" style="font-variant-numeric:tabular-nums">' + nf2.format(v) + "</text>";
    }
    if (intra && n / Math.max(1, cd.tageDa) >= 5) {
      // Trennlinien zwischen den Handelstagen (nicht bei H4, dort waeren es zu viele)
      punkte.forEach(function (p, i) {
        if (i === 0 || p[0].slice(0, 10) === punkte[i - 1][0].slice(0, 10)) return;
        var xt = (xi(i) - plotB / n / 2).toFixed(1);
        s += '<line x1="' + xt + '" x2="' + xt + '" y1="' + R.o + '" y2="' + (H - R.u) + '" stroke="var(--linie)"/>';
      });
    }
    // Beschriftung der Zeitachse nach der gezeigten Spanne (beim Zoomen aendert sie sich)
    (intra ? intraTicks(punkte, xi, B) : achsenTicks(t0, t1, spanTage <= 45 ? "1M" : spanTage <= 800 ? "6M" : "3J", B)).forEach(function (tk) {
      var xm = tk.x != null ? tk.x : R.l + (tk.t - t0) / Math.max(1, t1 - t0) * plotB;
      var anker = xm < R.l + 20 ? "start" : "middle";
      s += '<line x1="' + xm.toFixed(1) + '" x2="' + xm.toFixed(1) + '" y1="' + (H - R.u) + '" y2="' + (H - R.u + 4) + '" stroke="var(--achse)"/>' +
        '<text x="' + (anker === "start" ? R.l : xm).toFixed(1) + '" y="' + (H - 6) + '" font-size="11" text-anchor="' + anker + '" fill="var(--ink3)">' + tk.text + "</text>";
    });
    s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + (H - R.u) + '" y2="' + (H - R.u) + '" stroke="var(--achse)"/>';
    medians.forEach(function (p) {
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + y(p[0]).toFixed(1) + '" y2="' + y(p[0]).toFixed(1) + '" stroke="var(--ink3)" stroke-dasharray="3 4"/>' +
        '<text x="' + (R.l + 4) + '" y="' + (y(p[0]) - 5).toFixed(1) + '" font-size="11" fill="var(--ink2)">' + p[1] + " " + nf2.format(p[0]) + "</text>";
    });
    // Offene Fair Value Gaps: Band von der mittleren Kerze bis zum rechten Rand, hinter dem Kurs.
    // tag: Luecken aus Tageskerzen im Tagesverlauf (gestrichelt). Begann die Luecke frueher, beginnt das Band links.
    var fvgSichtbar = 0, fvgTagSichtbar = 0, fvgListe = !w.kerzen ? null : intra ? w.kerzen["fvg_" + intra] : w.kerzen.fvg;
    function luecke(g, tag) {
      var x1, x2 = B - R.r;
      if (intra) {
        if (g.von > punkte[n - 1][0]) return false;
        var j = 0; while (j < n && punkte[j][0] < g.von) j++;
        x1 = j === 0 && punkte[0][0] > g.von ? R.l : xi(j);
      } else {
        if (Date.parse(g.von) > t1) return false;
        x1 = Math.max(R.l, x(g.von));
      }
      var y1 = Math.max(R.o, y(g.oben)), y2 = Math.min(U, y(g.unten));
      if (y2 - y1 < 1 || x2 <= x1) return false;
      var farbe = g.typ === "steigend" ? "var(--plus)" : "var(--minus)";
      s += '<rect x="' + x1.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + (x2 - x1).toFixed(1) + '" height="' + (y2 - y1).toFixed(1) +
        '" fill="' + farbe + '" fill-opacity="' + (tag ? "0.06" : "0.13") + '" stroke="' + farbe + '" stroke-opacity="' + (tag ? "0.7" : "0.45") + '" stroke-width="1"' + (tag ? ' stroke-dasharray="5 3"' : "") + "/>";
      return true;
    }
    if (intra && Z.fvgtag && w.kerzen.fvg) w.kerzen.fvg.forEach(function (g) { if (luecke(g, true)) fvgTagSichtbar++; });
    if (Z.fvg && fvgListe) fvgListe.forEach(function (g) { if (luecke(g, false)) fvgSichtbar++; });
    s += '<defs><clipPath id="preis-rahmen"><rect x="' + R.l + '" y="' + R.o + '" width="' + plotB + '" height="' + (U - R.o) + '"/></clipPath></defs>';
    if (VH) {
      // Volumen: Balken in der Farbe der Kerze, Hoehe im Verhaeltnis zum groessten im Ausschnitt
      var vmax = 0, vy0 = H - R.u - (RH ? RH + 14 : 0);
      punkte.forEach(function (p) { if (p[5] > vmax) vmax = p[5]; });
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + (vy0 - VH - 4) + '" y2="' + (vy0 - VH - 4) + '" stroke="var(--linie)"/>' +
        '<text x="' + (R.l + 2) + '" y="' + (vy0 - VH + 7) + '" font-size="10" fill="var(--ink3)">Volumen</text>' +
        '<text x="' + (B - R.r + 6) + '" y="' + (vy0 - VH + 7) + '" font-size="10" fill="var(--ink3)">' + (vmax ? menge(vmax) : "") + "</text>";
      if (vmax) punkte.forEach(function (p, i) {
        if (p[5] == null) return;
        var cx = intra ? xi(i) : x(p[0]), hv = Math.max(0.5, p[5] / vmax * VH);
        s += '<rect x="' + (cx - kb / 2).toFixed(1) + '" y="' + (vy0 - hv).toFixed(1) + '" width="' + kb.toFixed(1) + '" height="' + hv.toFixed(1) +
          '" fill="' + (p[4] >= p[1] ? "var(--plus)" : "var(--minus)") + '" fill-opacity="0.4"/>';
      });
    }
    if (RH) {
      // RSI: Linie zwischen 0 und 100, Hilfslinien bei 30 und 70; ueber 70 rot, unter 30 gruen gefuellt
      var ry = function (v) { return rsiOben + (1 - v / 100) * RH; };
      var y70 = ry(RSI_OBEN), y30 = ry(RSI_UNTEN), rLinie = "", rFlaeche = "", offen = false;
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + (rsiOben - 8) + '" y2="' + (rsiOben - 8) + '" stroke="var(--linie)"/>' +
        '<rect x="' + R.l + '" y="' + y70.toFixed(1) + '" width="' + plotB + '" height="' + (y30 - y70).toFixed(1) + '" fill="var(--flaeche2)"/>' +
        [RSI_OBEN, 50, RSI_UNTEN].map(function (v) {
          return '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + ry(v).toFixed(1) + '" y2="' + ry(v).toFixed(1) + '" stroke="var(--achse)"' + (v === 50 ? ' stroke-opacity="0.5"' : ' stroke-dasharray="3 3"') + "/>" +
            (v === 50 ? "" : '<text x="' + (B - R.r + 6) + '" y="' + (ry(v) + 4).toFixed(1) + '" font-size="10" fill="var(--ink3)">' + v + "</text>");
        }).join("") +
        '<text x="' + (R.l + 2) + '" y="' + (rsiOben + 7) + '" font-size="10" fill="var(--ink3)">' + rsiName(rsi.art) + "</text>";
      rsi.werte.forEach(function (v, i) {
        if (v == null) { offen = false; return; }
        var px = intra ? xi(i) : x(punkte[i][0]);
        if (!offen) { offen = true; rLinie += "M"; rFlaeche += "M" + px.toFixed(1) + ",{Y}L"; }
        else { rLinie += "L"; rFlaeche += "L"; }
        rLinie += px.toFixed(1) + "," + ry(v).toFixed(1);
        rFlaeche += px.toFixed(1) + "," + ry(v).toFixed(1);
        if (i + 1 >= rsi.werte.length || rsi.werte[i + 1] == null) rFlaeche += "L" + px.toFixed(1) + ",{Y}Z";
      });
      s += '<defs><clipPath id="rsi-ueber"><rect x="' + R.l + '" y="' + rsiOben + '" width="' + plotB + '" height="' + (y70 - rsiOben).toFixed(1) + '"/></clipPath>' +
        '<clipPath id="rsi-unter"><rect x="' + R.l + '" y="' + y30.toFixed(1) + '" width="' + plotB + '" height="' + (rsiUnten - y30).toFixed(1) + '"/></clipPath></defs>' +
        '<path d="' + rFlaeche.split("{Y}").join(y70.toFixed(1)) + '" fill="var(--minus)" fill-opacity="0.3" clip-path="url(#rsi-ueber)"/>' +
        '<path d="' + rFlaeche.split("{Y}").join(y30.toFixed(1)) + '" fill="var(--plus)" fill-opacity="0.3" clip-path="url(#rsi-unter)"/>' +
        '<path d="' + rLinie + '" fill="none" stroke="var(--rsi)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    if (kerze) {
      punkte.forEach(function (p, i) {
        var cx = intra ? xi(i) : x(p[0]), farbe = p[4] >= p[1] ? "var(--plus)" : "var(--minus)";
        var oben = y(Math.max(p[1], p[4])), unten = y(Math.min(p[1], p[4]));
        s += '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="' + y(p[2]).toFixed(1) + '" y2="' + y(p[3]).toFixed(1) + '" stroke="' + farbe + '"/>' +
          '<rect x="' + (cx - kb / 2).toFixed(1) + '" y="' + oben.toFixed(1) + '" width="' + kb.toFixed(1) + '" height="' + Math.max(1, unten - oben).toFixed(1) + '" fill="' + farbe + '"/>';
      });
    } else {
      var pfad = punkte.map(function (p, i) { return (i ? "L" : "M") + x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1); }).join("");
      s += '<path d="' + pfad + "L" + x(punkte[n - 1][0]).toFixed(1) + "," + U + "L" + x(punkte[0][0]).toFixed(1) + "," + U + 'Z" fill="var(--serie-weich)"/>' +
        '<path d="' + pfad + '" fill="none" stroke="var(--serie)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    // Gleitende Durchschnitte: Linie nur, wo genug Kurse davor liegen
    var ma = Z.ma ? durchschnitte(w, cd) : null, maSichtbar = [];
    if (ma) {
      var maInhalt = "";
      ma.werte.forEach(function (reihe, k) {
        var d = "", offen = false;
        reihe.forEach(function (v, i) {
          if (v == null) { offen = false; return; }
          d += (offen ? "L" : "M") + (intra ? xi(i) : x(punkte[i][0])).toFixed(1) + "," + y(v).toFixed(1); offen = true;
        });
        if (d) { maInhalt += '<path d="' + d + '" fill="none" stroke="var(--' + (k ? "malang" : "makurz") + ')" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>'; maSichtbar.push(k); }
        else noten.push(maName(ma.art, ma.laengen[k]) + " fehlt: " + (ma.art === "intra" ? "Dafür reichen die gespeicherten " + RASTER_TEXT[intra] + " nicht." : "Dafür reicht die gespeicherte Historie nicht."));
      });
      s += '<g clip-path="url(#preis-rahmen)">' + maInhalt + "</g>";
    }
    // Trendlinien: Gerade ab dem ersten Beruehrungspunkt bis heute (intakt) oder bis zur Kerze, die jenseits
    // schloss (gestrichelt). Achse der Linie: Kalendertage bei Tageskerzen, sonst Kerzennummer der ganzen Reihe.
    var tlSichtbar = 0, tlDa = 0, tlListe = Z.tl && w.kerzen && w.kerzen.linien ? (w.kerzen.linien[intra || "tag"] || []) : [];
    if (tlListe.length) {
      var kNr = {}, tlInhalt = "", versatz = intra ? cd.versatz : 0;
      if (intra) cd.alle.forEach(function (p, i) { kNr[p[0]] = i; });
      var achse = function (z) { return intra ? kNr[z] : Date.parse(z.slice(0, 10)) / 864e5; };
      var xA = intra ? function (u) { return R.l + (u - versatz + 0.5) / n * plotB; } : function (u) { return R.l + (u * 864e5 - t0) / Math.max(1, t1 - t0) * plotB; };
      var aLinks = intra ? versatz - 0.5 : t0 / 864e5, aRechts = intra ? versatz + n - 0.5 : t1 / 864e5;
      tlListe.forEach(function (L) {
        var a0 = achse(L.t), a1 = L.bis ? achse(L.bis) : aRechts;
        if (a0 == null || a1 == null) return;
        tlDa++;
        var von = Math.max(a0, aLinks), bis = Math.min(a1, aRechts);
        if (bis <= von) return;
        var wert = function (u) { return L.p + L.m * (u - a0); };
        var y1 = y(wert(von)), y2 = y(wert(bis));
        if (Math.max(y1, y2) < R.o || Math.min(y1, y2) > U) return;
        tlInhalt += '<line x1="' + xA(von).toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + xA(bis).toFixed(1) + '" y2="' + y2.toFixed(1) +
          '" stroke="var(--ink)" stroke-opacity="0.75" stroke-width="1.5"' + (L.bis ? ' stroke-dasharray="6 4"' : "") + "/>";
        L.pkt.forEach(function (z) {
          var u = achse(z); if (u == null || u < aLinks || u > aRechts) return;
          tlInhalt += '<circle cx="' + xA(u).toFixed(1) + '" cy="' + y(wert(u)).toFixed(1) + '" r="5" fill="none" stroke="var(--ink)" stroke-opacity="0.65" stroke-dasharray="2 2"/>';
        });
        tlSichtbar++;
      });
      s += '<g clip-path="url(#preis-rahmen)">' + tlInhalt + "</g>";
    }
    // Hochs (▼) und Tiefs (▲); Kurse daneben nur bei wenigen Punkten, sonst beim Antippen
    var mitKurs = wenden.length <= 10, belegt = [];
    medians.forEach(function (m) { belegt.push([R.l + 20, y(m[0]) - 5], [R.l + 70, y(m[0]) - 5]); });   // Beschriftung von uebl. Tief/Hoch freihalten
    wenden.forEach(function (p) {
      var px = intra ? xi(kerzeNr[p[0]]) : x(p[0]), py = y(p[1]), hoch = p[2] === "hoch", farbe = hoch ? "var(--minus)" : "var(--plus)";
      s += hoch
        ? '<path d="M' + (px - 4).toFixed(1) + "," + (py - 11).toFixed(1) + "h8l-4,6z" + '" fill="' + farbe + '"/>'
        : '<path d="M' + (px - 4).toFixed(1) + "," + (py + 11).toFixed(1) + "h8l-4,-6z" + '" fill="' + farbe + '"/>';
      if (mitKurs) {
        var ty = hoch ? Math.max(R.o + 9, py - 14) : Math.min(U - 3, py + 21);
        var anker = px > B - R.r - 26 ? "end" : px < R.l + 26 ? "start" : "middle";
        var mitte = anker === "end" ? px - 18 : anker === "start" ? px + 18 : px;
        if (belegt.some(function (b) { return Math.abs(b[0] - mitte) < 38 && Math.abs(b[1] - ty) < 12; })) return;
        belegt.push([mitte, ty]);
        s += '<text x="' + px.toFixed(1) + '" y="' + ty.toFixed(1) + '" font-size="10" text-anchor="' + anker + '" fill="var(--ink2)" style="font-variant-numeric:tabular-nums">' + nf2.format(p[1]) + "</text>";
      }
    });
    if (zielZeichnen) {
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + y(zielKurs).toFixed(1) + '" y2="' + y(zielKurs).toFixed(1) + '" stroke="var(--warnung)" stroke-width="1.5" stroke-dasharray="6 4"/>' +
        '<text x="' + (B - R.r - 4) + '" y="' + (y(zielKurs) - 5).toFixed(1) + '" font-size="11" font-weight="600" text-anchor="end" fill="var(--ink)">Zielkurs ' + nf2.format(zielKurs) + "</text>";
    }
    if (esPos) {
      // Linie mit Kursmarke an der Achse, links ein Schild mit Stueckzahl und Gewinn/Verlust zum aktuellen Kurs
      var esY = esPos.rand > 0 ? R.o + 10 : esPos.rand < 0 ? U - 10 : y(esPos.kurs), esX = R.l + 4;
      var esText = esPos.rand ? (esPos.rand > 0 ? "↑ " : "↓ ") + "Einstand " + nf2.format(esPos.kurs) : nf4.format(w.stueck) + " Stk";
      var esGv = esPos.gv != null ? eurVz(esPos.gv) : "";
      // Randschild rechtsbuendig; sonst links, aber nicht ueber der Beschriftung von uebliches Tief/Hoch
      var esBreite = (esText.length + esGv.length + 3) * 6.6 + 12, esRechts = !!esPos.rand;
      var esStoert = function (yy, xx) { return medians.some(function (m) { return Math.abs(yy - (y(m[0]) - 8)) < 19 && xx < R.l + 10 + (m[1].length + 10) * 6.2; }); };
      if (!esRechts && esStoert(esY, esX)) esX = R.l + 105;
      if (esRechts || esX + esBreite > B - R.r - 4) { esRechts = true; esX = Math.max(2, B - R.r - 4 - esBreite); }
      if (esPos.rand && esStoert(esY, esX)) esY += esPos.rand > 0 ? 22 : -22;     // Randschild weicht nach innen aus
      if (!esPos.rand) {
        s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + esY.toFixed(1) + '" y2="' + esY.toFixed(1) + '" stroke="var(--serie)" stroke-width="1.25"/>' +
          '<rect x="' + (B - R.r + 2) + '" y="' + (esY - 8).toFixed(1) + '" width="' + (R.r - 3) + '" height="16" rx="3" fill="var(--serie)"/>' +
          '<text x="' + (B - R.r + 5) + '" y="' + (esY + 4).toFixed(1) + '" font-size="11" font-weight="600" fill="#fff" style="font-variant-numeric:tabular-nums">' + nf2.format(esPos.kurs) + "</text>";
      }
      s += '<rect class="es-schild" x="' + esX.toFixed(1) + '" y="' + (esY - 9).toFixed(1) + '" width="' + esBreite.toFixed(1) + '"' + (esRechts ? ' data-rechts="' + (B - R.r - 4) + '"' : "") + ' height="18" rx="4" fill="var(--flaeche)" stroke="var(--serie)" stroke-width="1.25"/>' +
        '<text class="es-text" x="' + (esX + 6) + '" y="' + (esY + 4).toFixed(1) + '" font-size="11" font-weight="600" fill="var(--ink)" style="font-variant-numeric:tabular-nums">' + esText +
        (esGv ? ' · <tspan fill="' + (esPos.gv > 0 ? "var(--plus)" : esPos.gv < 0 ? "var(--minus)" : "var(--ink)") + '">' + esGv + "</tspan>" : "") + "</text>";
    }
    trades.forEach(function (tr) {
      var mx = Math.max(R.l, Math.min(B - R.r, intra ? xi(tr.i) : x(tr.k.datum))), my = y(tr.k.kurs);
      s += tr.kauf
        ? '<path d="M' + mx.toFixed(1) + "," + (my - 6).toFixed(1) + 'l5,9h-10z" fill="var(--ink)" stroke="var(--flaeche)" stroke-width="1.5"/>'
        : '<path d="M' + mx.toFixed(1) + "," + (my + 6).toFixed(1) + 'l5,-9h-10z" fill="var(--flaeche)" stroke="var(--ink)" stroke-width="1.5"/>';
    });
    var letzt = punkte[n - 1];
    if (!kerze) s += '<circle cx="' + x(letzt[0]).toFixed(1) + '" cy="' + y(letzt[1]).toFixed(1) + '" r="4" fill="var(--serie)" stroke="var(--flaeche)" stroke-width="2"/>';
    s += '<g class="fk" style="display:none"><line class="fk-l" y1="' + R.o + '" y2="' + (H - R.u) + '" stroke="var(--ink3)"/>' +
      (kerze ? "" : '<circle class="fk-p" r="5" fill="var(--serie)" stroke="var(--flaeche)" stroke-width="2"/>') +
      (RH ? '<circle class="fk-r" r="4" fill="var(--rsi)" stroke="var(--flaeche)" stroke-width="1.5"/>' : "") + "</g>";
    svg.innerHTML = s;
    chartEl.appendChild(svg);
    var esT = svg.querySelector(".es-text"), esR = svg.querySelector(".es-schild");
    if (esT && esR) {
      // Schild so breit wie der Text; ein rechtsbuendiges endet am rechten Rand des Kursbereichs
      var esB = 0; try { esB = esT.getBBox().width; } catch (e) {}
      if (esB > 0) {
        esR.setAttribute("width", (esB + 12).toFixed(1));
        var esRe = esR.getAttribute("data-rechts");
        if (esRe) { var esNx = Math.max(2, +esRe - esB - 12); esR.setAttribute("x", esNx.toFixed(1)); esT.setAttribute("x", (esNx + 6).toFixed(1)); }
      }
    }
    if (gezoomt) {
      var zz = document.createElement("button"); zz.type = "button"; zz.className = "zoom-zurueck";
      zz.textContent = "Zeitraum " + (intra ? Z.zri[intra] : Z.zr) + " zeigen";
      chartEl.appendChild(zz);
    }
    var tip = document.createElement("div"); tip.className = "tip"; tip.style.display = "none"; chartEl.appendChild(tip);
    var fk = svg.querySelector(".fk"), fkl = svg.querySelector(".fk-l"), fkp = svg.querySelector(".fk-p"), fkr = svg.querySelector(".fk-r");
    var xs = punkte.map(function (p, i) { return intra ? xi(i) : x(p[0]); });
    tipBei = function (clientX) {
      var r = svg.getBoundingClientRect(), mx = clientX - r.left, i = 0, best = Infinity;
      for (var j = 0; j < xs.length; j++) { var dx = Math.abs(xs[j] - mx); if (dx < best) { best = dx; i = j; } }
      var p = punkte[i], px = xs[i], schluss = kerze ? p[4] : p[1], py = y(schluss);
      fk.style.display = ""; fkl.setAttribute("x1", px); fkl.setAttribute("x2", px);
      if (fkp) { fkp.setAttribute("cx", px); fkp.setAttribute("cy", py); }
      if (fkr) {
        var rv = rsi.werte[i];
        fkr.style.display = rv == null ? "none" : "";
        if (rv != null) { fkr.setAttribute("cx", px); fkr.setAttribute("cy", ry(rv)); }
      }
      var vergleich = w.kurs != null ? "heute " + pz(w.kurs / schluss - 1) : "", ereignis, kopf;
      // Veraenderung zum Schluss der vorigen Kerze (auch wenn sie links ausserhalb des Ausschnitts liegt)
      var vor = cd.alle[cd.versatz + i - 1], vorS = vor ? (kerze ? vor[4] : vor[1]) : null, zumVor = "";
      if (vorS > 0) {
        var dv = schluss - vorS;
        zumVor = "<br>" + (intra ? "zur Vorkerze " : cd.woche ? "zur Vorwoche " : "zum Vortag ") + '<span class="' + kl(dv) + '">' +
          (Math.abs(dv) < 0.005 ? "±" : dv > 0 ? "+" : "−") + nf2.format(Math.abs(dv)) + " (" + pz(schluss / vorS - 1) + ")</span>";
      }
      if (intra) {
        ereignis = alleTrades.filter(function (tr) { return tr.i === i; }).map(function (tr) {
          return "<br>" + (tr.kauf ? "Kauf " : "Verkauf ") + nf4.format(tr.k.stueck) + " Stk zu " + nf2.format(tr.k.kurs) + " (" + tr.k.zeit.slice(11, 16) + " Uhr)" + tbTipp(w, tr.k, tr.kauf);
        }).join("");
        kopf = wochentag(p[0]) + " " + datumDe(p[0].slice(0, 10)) + ", ab " + p[0].slice(11, 16) + " Uhr";
      } else {
        var von = i > 0 ? punkte[i - 1][0] : addTage(p[0], -1);
        var imFenster = function (k) { return k.datum > von && k.datum <= p[0]; };
        ereignis = (w.kaeufe || []).filter(imFenster).map(function (k) { return "<br>Kauf " + nf4.format(k.stueck) + " Stk zu " + nf2.format(k.kurs) + tbTipp(w, k, true); }).join("") +
          (w.verkaeufe || []).filter(imFenster).map(function (k) { return "<br>Verkauf " + nf4.format(k.stueck) + " Stk zu " + nf2.format(k.kurs) + tbTipp(w, k, false); }).join("");
        kopf = (cd.woche ? "Woche bis " : "") + datumDe(p[0]);
      }
      ereignis += wenden.filter(function (k) { return intra ? k[0] === p[0] : k[0] > von && k[0] <= p[0]; })
        .map(function (k) { return "<br>" + (k[2] === "hoch" ? "▼ Hoch " : "▲ Tief ") + nf2.format(k[1]); }).join("");
      var zusatz = "";
      if (ma) {
        var mt = ma.werte.map(function (reihe, k) { return reihe[i] == null ? null : maName(ma.art, ma.laengen[k]) + " " + nf2.format(reihe[i]); }).filter(Boolean);
        if (mt.length) zusatz += '<br><span class="kleiner">' + mt.join(" · ") + "</span>";
      }
      if (VH && p[5] != null) zusatz += '<br><span class="kleiner">Volumen ' + menge(p[5]) + " Stück</span>";
      if (RH && rsi.werte[i] != null) zusatz += '<br><span class="kleiner">' + rsiName(rsi.art) + " " + nf1.format(rsi.werte[i]) + ", " + rsiText(rsi.werte[i]) + "</span>";
      tip.innerHTML = kerze
        ? kopf + "<br>Eröffn. " + nf2.format(p[1]) + " · Hoch " + nf2.format(p[2]) + "<br>Tief " + nf2.format(p[3]) + " · <b>Schluss " + nf2.format(p[4]) + "</b>" + zumVor + '<br><span class="kleiner">' + vergleich + "</span>" + zusatz + ereignis
        : kopf + " · <b>" + nf2.format(p[1]) + "</b>" + zumVor + '<br><span class="kleiner">' + vergleich + "</span>" + zusatz + ereignis;
      tip.style.display = "";
      var tx = px + 12; if (tx + tip.offsetWidth > B) tx = px - tip.offsetWidth - 12;
      if (tx < 0) tx = Math.max(0, B - tip.offsetWidth);
      tip.style.left = tx + "px"; tip.style.top = Math.max(0, py - tip.offsetHeight - 12) + "px";
    };
    tipWeg = function () { fk.style.display = "none"; tip.style.display = "none"; };
    var lg = kerze
      ? '<span><i style="color:var(--plus);font-style:normal">▮</i> Schluss über Eröffnung</span><span><i style="color:var(--minus);font-style:normal">▮</i> darunter</span><span>' + (intra ? RASTER_TEXT[intra] : cd.woche ? "Wochenkerzen" : "Tageskerzen") + "</span>"
      : '<span class="lg-serie">' + (cd.woche ? "Wochenschluss" : "Schlusskurs") + "</span>";
    if (ma) maSichtbar.forEach(function (k) { lg += '<span class="lg-' + (k ? "malang" : "makurz") + '">' + maName(ma.art, ma.laengen[k]) + "</span>"; });
    if (RH) lg += '<span class="lg-rsi">' + rsiName(rsi.art) + ", Linien 30 und 70</span>";
    if (medians.length) lg += '<span class="lg-median">übliches Tief/Hoch</span>';
    if ((w.kaeufe || []).length || (w.verkaeufe || []).length) lg += "<span>▲ Kauf ▽ Verkauf</span>";
    if (zielZeichnen) lg += '<span class="lg-ziel">Zielkurs</span>';
    if (esPos && !esPos.rand) lg += '<span class="lg-einstand">dein Einstand ' + nf2.format(esPos.kurs) + "</span>";
    if (wenden.length) lg += '<span><i style="color:var(--minus);font-style:normal">▼</i> Hoch <i style="color:var(--plus);font-style:normal">▲</i> Tief</span>';
    if (fvgSichtbar) lg += '<span><i style="color:var(--plus);font-style:normal">▮</i> <i style="color:var(--minus);font-style:normal">▮</i> offene Fair Value Gaps (' + fvgSichtbar + ")</span>";
    if (fvgTagSichtbar) lg += '<span><i style="font-style:normal;letter-spacing:-1px">┆┆</i> Lücken aus Tageskerzen (' + fvgTagSichtbar + ")</span>";
    if (tlSichtbar) lg += '<span><i style="font-style:normal">╱</i> Trendlinien (' + tlSichtbar + '), <i style="font-style:normal">◌</i> Berührungen</span>';
    else if (tlDa) noten.push("Die Trendlinien liegen außerhalb des gezeigten Ausschnitts.");
    if (!fvgSichtbar && Z.fvg && fvgListe) noten.push("Keine offene Fair Value Gap im sichtbaren Kursbereich.");
    if (kerze && Z.vol && !volZeigen) noten.push("Volumen ist für diese Kerzen noch nicht gespeichert, es kommt mit dem nächsten Lauf am PC.");
    $("legende").innerHTML = lg;
    $("chartnotiz").textContent = noten.concat(["Antippen zeigt Datum und Kurs, gedrückt halten und ziehen fährt die Kurse ab. Seitlich wischen verschiebt, zwei Finger zoomen."]).join(" ");
  }

  // ---------- Zoomen und Verschieben ----------
  // Ein Finger seitwaerts verschiebt, zwei Finger zoomen, Antippen zeigt den Kurs, gedrueckt halten und
  // ziehen faehrt die Kurse ab. Zweimal Antippen oder der Knopf im Chart stellt den Zeitraum wieder her.
  // Mit Maus: Rad zoomt, Ziehen verschiebt, Zeigen zeigt den Kurs.
  function neuZeichnen() { if (plan) return; plan = requestAnimationFrame(function () { plan = 0; if (route().r === "wert" && auswahl) zeichneChart(auswahl); }); }
  function setzeAusschnitt(a, b) {
    var g = chartGeo; if (!g || !ausschnitt) return false;
    var len = Math.max(Math.min(8, g.max), Math.min(b - a, g.max)), mitte = (a + b) / 2;
    a = mitte - len / 2; b = mitte + len / 2;
    if (a < 0) { b -= a; a = 0; }
    if (b > g.max) { a = Math.max(0, a - (b - g.max)); b = g.max; }
    if (Math.abs(a - ausschnitt.fa) < 1e-6 && Math.abs(b - ausschnitt.fb) < 1e-6) return false;
    ausschnitt.fa = a; ausschnitt.fb = b; ausschnitt.gezoomt = true;
    neuZeichnen(); return true;
  }
  function zuruecksetzen() { if (ausschnitt && ausschnitt.gezoomt) { ausschnitt = null; neuZeichnen(); } }
  function chartGesten(el) {
    var zeiger = {}, zug = null, halten = 0, modus = null, letzterTipp = null;
    function anzahl() { return Object.keys(zeiger).length; }
    function anteilX(cx) { var r = el.getBoundingClientRect(); return Math.min(1, Math.max(0, (cx - r.left - chartGeo.l) / chartGeo.b)); }
    function neuerZug() {
      var ids = Object.keys(zeiger);
      zug = null;
      if (!ausschnitt || !chartGeo) return;
      if (ids.length === 1) zug = { x0: zeiger[ids[0]].x, y0: zeiger[ids[0]].y, a0: ausschnitt.fa, b0: ausschnitt.fb };
      else if (ids.length === 2) {
        var p = zeiger[ids[0]], q = zeiger[ids[1]];
        zug = { abst0: Math.abs(p.x - q.x) || 1, mitte0: (p.x + q.x) / 2, a0: ausschnitt.fa, b0: ausschnitt.fb };
      }
    }
    el.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    el.addEventListener("pointerdown", function (ev) {
      if (ev.target.closest(".zoom-zurueck") || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      zeiger[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      clearTimeout(halten);
      if (anzahl() === 1) {
        modus = null; neuerZug();
        var sx = ev.clientX;
        if (ev.pointerType !== "mouse") halten = setTimeout(function () { if (modus === null && anzahl() === 1) { modus = "tip"; if (tipBei) tipBei(sx); } }, 350);
      } else if (anzahl() === 2) { modus = "zoom"; if (tipWeg) tipWeg(); neuerZug(); }
    });
    el.addEventListener("pointermove", function (ev) {
      if (!(ev.pointerId in zeiger)) { if (ev.pointerType === "mouse" && tipBei) tipBei(ev.clientX); return; }
      zeiger[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (modus === "tip") { if (tipBei) tipBei(ev.clientX); return; }
      if (!zug || !chartGeo) return;
      var len0 = zug.b0 - zug.a0;
      if (modus === "zoom") {
        if (anzahl() !== 2) return;
        var ids = Object.keys(zeiger), x1 = zeiger[ids[0]].x, x2 = zeiger[ids[1]].x, neu = len0 * zug.abst0 / (Math.abs(x2 - x1) || 1);
        var f = anteilX(zug.mitte0), anker = zug.a0 + f * len0, schub = -((x1 + x2) / 2 - zug.mitte0) / chartGeo.b * neu;
        setzeAusschnitt(anker - f * neu + schub, anker + (1 - f) * neu + schub);
        return;
      }
      if (anzahl() !== 1 || modus === "senkrecht") return;
      var dx = ev.clientX - zug.x0, dy = ev.clientY - zug.y0;
      if (modus === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        clearTimeout(halten);
        if (Math.abs(dy) > Math.abs(dx)) { modus = "senkrecht"; return; }     // die Seite scrollt
        modus = "zug"; if (tipWeg) tipWeg(); el.classList.add("zieht");
        try { el.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      var d = -dx / chartGeo.b * len0;
      setzeAusschnitt(zug.a0 + d, zug.b0 + d);
    });
    function weg(ev, abbruch) {
      if (!(ev.pointerId in zeiger)) return;
      clearTimeout(halten);
      var war = modus, einzeln = anzahl() === 1;
      delete zeiger[ev.pointerId];
      el.classList.remove("zieht");
      if (!abbruch && einzeln && war === null) {
        var jetzt = Date.now();
        if (letzterTipp && jetzt - letzterTipp.t < 350 && Math.abs(ev.clientX - letzterTipp.x) < 30 && ausschnitt && ausschnitt.gezoomt) { letzterTipp = null; zuruecksetzen(); }
        else { letzterTipp = { t: jetzt, x: ev.clientX }; if (tipBei) tipBei(ev.clientX); }
      }
      if (abbruch && tipWeg) tipWeg();
      if (anzahl() === 1) { modus = "zug"; neuerZug(); } else if (!anzahl()) { modus = null; zug = null; }
    }
    el.addEventListener("pointerup", function (ev) { weg(ev, false); });
    el.addEventListener("pointercancel", function (ev) { weg(ev, true); });
    el.addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse" && !(ev.pointerId in zeiger) && tipWeg) tipWeg(); });
    el.addEventListener("wheel", function (ev) {
      if (!chartGeo || !ausschnitt) return;
      var einheit = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1, dx = ev.deltaX * einheit, dy = ev.deltaY * einheit;
      var a = ausschnitt.fa, b = ausschnitt.fb, len = b - a, geaendert;
      if (Math.abs(dx) > Math.abs(dy)) geaendert = setzeAusschnitt(a + dx / chartGeo.b * len, b + dx / chartGeo.b * len);
      else {
        var f = anteilX(ev.clientX), anker = a + f * len, neu = len * Math.exp(dy * 0.0015);
        geaendert = setzeAusschnitt(anker - f * neu, anker + (1 - f) * neu);
      }
      if (geaendert) ev.preventDefault();      // sonst (ganz herausgezoomt) scrollt die Seite wie gewohnt
    }, { passive: false });
    el.addEventListener("dblclick", zuruecksetzen);
    el.addEventListener("click", function (ev) { if (ev.target.closest(".zoom-zurueck")) { ausschnitt = null; neuZeichnen(); } });
  }
  var groesse = null, breiteVorher = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === breiteVorher) return;      // Tastatur oder Adressleiste aendern nur die Hoehe
    breiteVorher = window.innerWidth;
    clearTimeout(groesse); groesse = setTimeout(function () { if (route().r === "wert") zeichneChart(auswahl); }, 150);
  });

  // ---------- Verkauf rechnen ----------
  function rechnerHtml() {
    return '<div class="karte"><div class="formular">' +
      '<label>Stück <input type="number" id="r-stueck" min="0" step="any" inputmode="decimal"></label>' +
      '<label>Verkaufskurs € <input type="number" id="r-kurs" min="0" step="0.01" inputmode="decimal"></label>' +
      '<div class="breit schnell" id="r-schnell"></div>' +
      '<label>Verkaufskosten € <input type="number" id="r-kosten" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label>Art <select id="r-art">' + Object.keys(ARTEN).map(function (k) { return '<option value="' + k + '">' + ARTEN[k].replace(/ \(.*\)/, "") + "</option>"; }).join("") + "</select></label>" +
      '<label class="breit" id="r-vorab-feld">Bereits versteuerte Vorabpauschalen € <input type="number" id="r-vorab" min="0" step="0.01" inputmode="decimal"></label>' +
      "</div>" +
      '<details class="einstellungen" id="r-einst"><summary>Steuerliche Ausgangslage</summary><div class="formular">' +
      '<label>Freibetrag noch frei € <input type="number" id="r-frei" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label>Aktienverlusttopf € <input type="number" id="r-atopf" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label>Allg. Verlusttopf € <input type="number" id="r-gtopf" min="0" step="0.01" inputmode="decimal"></label>' +
      '<label>Kirchensteuersatz <select id="r-kist-satz"><option value="9">9 %</option><option value="8">8 % (BY, BW)</option></select></label>' +
      '<label class="schalter breit"><input type="checkbox" id="r-kist"> Kirchensteuer berücksichtigen</label>' +
      '<div class="kleiner breit">Stände aus der Trade-Republic-App unter Steuern. Gespeichert nur auf diesem Gerät.</div>' +
      "</div></details>" +
      '<div class="ergebnis" id="r-ergebnis"></div></div>' +
      '<div class="karte"><h3 style="font-size:15px">Zielkurs für einen Wunschgewinn</h3>' +
      '<div class="kleiner" style="margin:4px 0 8px">Kleinster Kurs, bei dem nach Kosten und Steuern mindestens dieser Gewinn bleibt. Zeile antippen: Kurs übernehmen und im Chart markieren.</div>' +
      '<div class="tabrahmen" id="r-ziel-tab"></div>' +
      '<div class="zielfeld"><label class="klein" for="r-zielbetrag">Eigener Betrag €</label><input type="number" id="r-zielbetrag" min="0" step="10" inputmode="decimal">' +
      '<span class="schnell"><button type="button" id="r-ziel-weg">Marke entfernen</button></span></div></div>';
  }
  function num(id) { var v = parseFloat(String($(id).value).replace(",", ".")); return isNaN(v) ? 0 : v; }
  function rechnerStart(w) {
    var felder = { frei: "r-frei", atopf: "r-atopf", gtopf: "r-gtopf", kosten: "r-kosten" }, vorgaben = { frei: 1000, atopf: 0, gtopf: 0, kosten: 1 };
    Object.keys(felder).forEach(function (k) { $(felder[k]).value = einst[k] != null ? einst[k] : vorgaben[k]; });
    $("r-kist").checked = !!einst.kist;
    $("r-kist-satz").value = String(einst.kistSatz || 9);
    if (einst.offen) $("r-einst").open = true;
    $("r-einst").addEventListener("toggle", function () { einst.offen = this.open; sichere("kwm-rechner-v1", einst); });
    $("r-stueck").value = +w.stueck.toFixed(6);
    $("r-kurs").value = zielKurs != null ? zielKurs.toFixed(2) : w.kurs != null && w.euro ? w.kurs.toFixed(2) : "";
    $("r-art").value = w.art; $("r-vorab").value = 0;
    $("r-zielbetrag").value = einst.ziel > 0 ? einst.ziel : "";
    var sch = [];
    if (w.kurs != null && w.euro) sch.push(["aktuell", w.kurs]);
    if (w.medHoch != null) sch.push(["übl. Hoch", w.medHoch]);
    if (w.fair && w.fair.status === "ok" && w.fair.werte.neutral) sch.push(["fairer Wert", w.fair.werte.neutral]);
    $("r-schnell").innerHTML = sch.map(function (x) { return '<button type="button" data-kurs="' + x[1].toFixed(2) + '">' + x[0] + " " + nf2.format(x[1]) + "</button>"; }).join("");
    $("r-schnell").addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b) { $("r-kurs").value = b.getAttribute("data-kurs"); rechne(); } });
    ["r-stueck", "r-kurs", "r-kosten", "r-art", "r-vorab", "r-frei", "r-atopf", "r-gtopf", "r-kist", "r-kist-satz"].forEach(function (id) {
      $(id).addEventListener("input", rechne); $(id).addEventListener("change", rechne);
    });
    $("r-ziel-tab").addEventListener("click", function (ev) {
      var tr = ev.target.closest("tr[data-kurs]"); if (!tr) return;
      zielKurs = parseFloat(tr.getAttribute("data-kurs"));
      $("r-kurs").value = zielKurs.toFixed(2); rechne(); zeichneChart(auswahl);
      $("chart").scrollIntoView({ behavior: "smooth", block: "center" });
    });
    $("r-zielbetrag").addEventListener("input", function () {
      var v = parseFloat(String(this.value).replace(",", "."));
      einst.ziel = v > 0 ? v : 0; sichere("kwm-rechner-v1", einst); zeichneZiel();
    });
    $("r-ziel-weg").addEventListener("click", function () { zielKurs = null; zeichneZiel(); zeichneChart(auswahl); });
    rechne();
  }
  function rechne() { rechneErgebnis(); zeichneZiel(); }
  function rechneErgebnis() {
    ["frei", "atopf", "gtopf", "kosten"].forEach(function (k) { einst[k] = num({ frei: "r-frei", atopf: "r-atopf", gtopf: "r-gtopf", kosten: "r-kosten" }[k]); });
    einst.kist = $("r-kist").checked; einst.kistSatz = parseInt($("r-kist-satz").value, 10);
    sichere("kwm-rechner-v1", einst);
    var art = $("r-art").value;
    $("r-vorab-feld").style.display = art === "aktie" ? "none" : "";
    var w = auswahl, aus = $("r-ergebnis");
    var stueck = num("r-stueck"), kurs = num("r-kurs");
    if (stueck <= 0 || kurs <= 0) { aus.innerHTML = '<div class="leer">Stückzahl und Verkaufskurs eingeben.</div>'; return; }
    var r = berechneVerkauf({
      lose: w.lose, stueck: stueck, kurs: kurs, verkaufskosten: einst.kosten, art: art,
      vorabpauschalen: num("r-vorab"), freibetragRest: einst.frei, aktienTopf: einst.atopf,
      allgTopf: einst.gtopf, kirchensteuer: einst.kist, kistSatz: einst.kistSatz
    });
    function zeile(t, v, extra) { return "<tr" + (extra ? ' class="' + extra + '"' : "") + "><td>" + t + '</td><td class="zahl">' + v + "</td></tr>"; }
    var h = '<div class="unter">Bleibt nach Verkauf, Kosten und Steuern</div><div class="haupt">' + eur(r.netto) + "</div>" +
      '<div class="ergzahlen">' +
      '<div><div class="bez">Gewinn netto</div><div class="wert ' + kl(r.gewinnNachSteuer) + '">' + eurVz(r.gewinnNachSteuer) + "</div></div>" +
      '<div><div class="bez">Steuern</div><div class="wert">' + eur(r.steuer.summe) + (r.gewinn > 0 ? '<div class="kleiner">' + nf1.format(r.effektiverSatz * 100) + " %</div>" : "") + "</div></div>" +
      '<div><div class="bez">Gewinnschwelle</div><div class="wert">' + zahl(r.gewinnschwelle) + " €</div></div></div>";
    h += '<details class="mehr" id="r-weg"' + (einst.weg ? " open" : "") + '><summary>Rechenweg</summary><table class="t">';
    h += zeile(nf4.format(stueck) + " Stk × " + zahl(kurs) + " €", eur(r.brutto));
    h += zeile("Verkaufskosten", "−" + eur(r.verkaufskosten));
    h += zeile("Anschaffungskosten (FIFO)", "−" + eur(r.anschaffung));
    if (r.vorabpauschalen) h += zeile("Vorabpauschalen", "−" + eur(r.vorabpauschalen));
    h += zeile("Gewinn/Verlust", '<span class="' + kl(r.gewinn) + '">' + eurVz(r.gewinn) + "</span>", "summe");
    if (r.teilfreistellungSatz) h += zeile("Teilfreistellung " + Math.round(r.teilfreistellungSatz * 100) + " %", "−" + eur(Math.abs(r.teilfreistellung)));
    if (r.verrechnet.aktienTopf) h += zeile("Aktienverlusttopf", "−" + eur(r.verrechnet.aktienTopf));
    if (r.verrechnet.allgTopf) h += zeile("allg. Verlusttopf", "−" + eur(r.verrechnet.allgTopf));
    if (r.verrechnet.freibetrag) h += zeile("Sparerpauschbetrag", "−" + eur(r.verrechnet.freibetrag));
    h += zeile("zu versteuern", eur(r.bemessung), "summe");
    h += zeile("Kapitalertragsteuer", eur(r.steuer.kapest));
    h += zeile("Solidaritätszuschlag", eur(r.steuer.soli));
    if (einst.kist) h += zeile("Kirchensteuer " + einst.kistSatz + " %", eur(r.steuer.kist));
    h += zeile("Steuern gesamt", eur(r.steuer.summe), "summe");
    r.fifo.teile.forEach(function (t, i) {
      h += zeile((i ? "" : "Kaufposten: ") + (t.datum ? datumDe(t.datum) : "ohne Datum") + ", " + nf4.format(t.stueck) + " Stk zu " + zahl(t.einstand), eur(t.kosten), i ? "" : "summe");
    });
    h += zeile("Danach frei: Freibetrag", eur(r.danach.freibetrag), "summe");
    h += zeile("Danach: Aktienverlusttopf", eur(r.danach.aktienTopf));
    h += zeile("Danach: allg. Verlusttopf", eur(r.danach.allgTopf));
    h += "</table></details>";
    if (r.verlust) h += '<div class="meldung">Der Verlust von ' + eur(r.verlust.betrag) + " geht in den " + (r.verlust.topf === "aktien" ? "Aktienverlusttopf und ist nur mit späteren Aktiengewinnen verrechenbar." : "allgemeinen Verlusttopf.") + "</div>";
    var abgl = r.fifo.teile.filter(function (t) { return !t.datum; });
    if (abgl.length) h += '<div class="meldung">' + nf4.format(abgl.reduce(function (s, t) { return s + t.stueck; }, 0)) + " Stück ohne Kaufdatum: Einstand ist der Durchschnittskurs laut Trade Republic, die Steuer kann abweichen.</div>";
    if (r.fifo.fehlend > 0) h += '<div class="meldung ernst">' + nf4.format(r.fifo.fehlend) + " Stück mehr als im Bestand. Für sie fehlen Anschaffungskosten, die Steuer ist zu hoch gerechnet.</div>";
    if (w.umgerechnet) h += '<div class="meldung">Kurs aus ' + esc(w.waehrung) + " umgerechnet. Der tatsächliche Verkaufskurs in Euro kann abweichen.</div>";
    if (!w.euro) h += '<div class="meldung ernst">Für diesen Wert fehlt der Wechselkurs. Verkaufskurs in Euro von Hand eintragen.</div>';
    h += '<div class="kleiner" style="margin-top:10px">Schätzung, keine Steuerberatung. Verbindlich rechnet die Bank ab.</div>';
    aus.innerHTML = h;
    $("r-weg").addEventListener("toggle", function () { einst.weg = this.open; sichere("kwm-rechner-v1", einst); });
  }
  var ZIELE = [100, 250, 500];
  function zeichneZiel() {
    var w = auswahl, el = $("r-ziel-tab"); if (!el) return;
    var e = { lose: w.lose, stueck: num("r-stueck"), kurs: w.kurs || 1, verkaufskosten: einst.kosten, art: $("r-art").value,
      vorabpauschalen: num("r-vorab"), freibetragRest: einst.frei, aktienTopf: einst.atopf, allgTopf: einst.gtopf,
      kirchensteuer: einst.kist, kistSatz: einst.kistSatz };
    if (!(e.stueck > 0)) { el.innerHTML = '<div class="leer">Stückzahl eingeben.</div>'; return; }
    var betraege = ZIELE.slice();
    if (einst.ziel > 0 && betraege.indexOf(einst.ziel) < 0) betraege.push(einst.ziel);
    var zeilen = betraege.map(function (b) {
      var k = zielkurs(e, b);
      if (k == null) return "<tr><td>" + eurVz(b) + '</td><td class="zahl" colspan="3">nicht erreichbar</td></tr>';
      var r = berechneVerkauf(Object.assign({}, e, { kurs: k }));
      var abst = w.kurs != null && w.euro ? pz(k / w.kurs - 1) : "–";
      return '<tr data-kurs="' + k.toFixed(2) + '"' + (zielKurs != null && Math.abs(zielKurs - k) < 0.005 ? ' class="aktiv"' : "") + "><td>" + eurVz(b) + '</td><td class="zahl"><b>' + zahl(k) + ' €</b></td><td class="zahl">' + abst + '</td><td class="zahl">' + eur(r.steuer.summe) + "</td></tr>";
    }).join("");
    el.innerHTML = '<table class="t"><thead><tr><th>Gewinn netto</th><th class="zahl">Zielkurs</th><th class="zahl">zu jetzt</th><th class="zahl">Steuern</th></tr></thead><tbody>' + zeilen + "</tbody></table>";
  }

  // ---------- Verkaeufe ----------
  var MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  function zeichneVerkaeufe(el) {
    var umschalter = D.tagebuch ? '<div class="werkzeuge">' + segment("vansicht", [["verkaeufe", "Verkäufe"], ["tagebuch", "Tagebuch"]], Z.vansicht) + "</div>" : "";
    if (D.tagebuch && Z.vansicht === "tagebuch") { el.innerHTML = umschalter + tagebuchHtml(); return; }
    var V = D.verkaeufe || { liste: [], summen: [] };
    if (!V.liste || !V.liste.length) { el.innerHTML = umschalter + '<div class="karte leer">Keine Verkäufe im Depot-Import. depot_import.bat am PC holt die Transaktionen von Trade Republic.</div>'; return; }
    var jahre = V.summen.filter(function (z) { return !z.monat; });
    var jahr = jahre.some(function (z) { return z.jahr === Z.vjahr; }) ? Z.vjahr : jahre[0].jahr;
    var J = jahre.filter(function (z) { return z.jahr === jahr; })[0];
    function betrag(x) { return x == null ? "–" : '<span class="' + kl(x) + '">' + eurVz(x) + "</span>"; }
    var h = umschalter + '<div class="jahre" data-seg="vjahr">' + jahre.map(function (z) { return '<button type="button" data-wert="' + z.jahr + '"' + (z.jahr === jahr ? ' class="aktiv"' : "") + ">" + z.jahr + "</button>"; }).join("") + "</div>";
    var zusatz = [];
    if (J.unbekannt) zusatz.push(J.unbekannt + " ohne Gewinnangabe");
    if (J.abweichungen) zusatz.push(J.abweichungen + (J.abweichungen === 1 ? " Abweichung" : " Abweichungen"));
    h += '<div class="karte summen"><div class="gross"><div class="bez">Gewinn nach Steuern ' + jahr + '</div><div class="wert ' + kl(J.nach) + '">' + eurVz(J.nach) + "</div></div>" +
      '<div><div class="bez">vor Steuern</div><div class="wert">' + betrag(J.vor) + "</div></div>" +
      '<div><div class="bez">Steuern</div><div class="wert">' + eur(J.steuern) + "</div></div>" +
      '<div><div class="bez">Aktien</div><div class="wert">' + betrag(J.aktien) + "</div></div>" +
      '<div><div class="bez">Sonstiges</div><div class="wert">' + betrag(J.sonstiges) + "</div></div>" +
      '<div class="fuss kleiner">' + J.anzahl + (J.anzahl === 1 ? " Verkauf" : " Verkäufe") + (zusatz.length ? " · " + zusatz.join(" · ") : "") + ". Sonstiges: ETFs, Fonds, Anleihen.</div></div>";
    var A = V.auswertung || {}, a = A[jahr], g = A.alle;
    if (a && g) {
      var kor = g.korridor || [100, 500];
      var zeile = function (titel, f) { return "<tr><td>" + titel + '</td><td class="zahl">' + f(a) + '</td><td class="zahl">' + f(g) + "</td></tr>"; };
      var pr = function (x) { return x == null ? "–" : nf1.format(x) + " %"; };
      var best = function (b) { return b ? '<span class="' + kl(b.gewinn) + '">' + eurVz(b.gewinn) + '</span><div class="kleiner">' + esc(b.name) + "</div>" : "–"; };
      h += '<details class="mehr"><summary>Auswertung ' + jahr + ' und alle Jahre</summary><div class="karte dicht tabrahmen"><table class="t"><thead><tr><th></th><th class="zahl">' + jahr + '</th><th class="zahl">Alle</th></tr></thead><tbody>' +
        zeile("Verkäufe", function (x) { return x.anzahl; }) +
        zeile("Plus / Minus", function (x) { return x.gewinner + " / " + x.verlierer; }) +
        zeile("Trefferquote", function (x) { return pr(x.treffer); }) +
        zeile("Summe vor Steuern", function (x) { return betrag(x.summe); }) +
        zeile("Ø je Verkauf", function (x) { return betrag(x.schnitt); }) +
        zeile("Ø je Gewinner", function (x) { return betrag(x.schnitt_gewinner); }) +
        zeile("Ø je Verlierer", function (x) { return betrag(x.schnitt_verlierer); }) +
        zeile("Profitfaktor", function (x) { return x.profitfaktor != null ? nf2.format(x.profitfaktor) : (x.gewinner ? "keine Verluste" : "–"); }) +
        zeile("Ø Haltedauer", function (x) { return x.halte == null ? "–" : Math.round(x.halte) + " Tage"; }) +
        zeile("Gewinn " + kor[0] + "–" + kor[1] + " €", function (x) { return x.bekannt ? x.im_korridor + " (" + pr(x.anteil_korridor) + ")" : "–"; }) +
        zeile("Bester", function (x) { return best(x.bester); }) +
        zeile("Schlechtester", function (x) { return best(x.schlechtester); }) +
        "</tbody></table></div></details>";
    }
    function idZu(isin) { for (var i = 0; i < D.werte.length; i++) if (D.werte[i].isin === isin) return D.werte[i].id; return ""; }
    function kontrolle(v) {
      if (v.quelle === "TR" && v.abweichung) return ' · <span class="vwarn">eigene Rechnung ' + eurVz(v.gewinn_eigen) + "</span>";
      if (v.quelle === "eigen") return " · eigene Rechnung";
      if (!v.quelle || v.gewinn == null) return ' · <span class="vwarn">Gewinn unbekannt</span>';
      return "";
    }
    var neuesteZuerst = function (a, b) { return a < b ? 1 : a > b ? -1 : 0; };
    h += V.summen.filter(function (z) { return z.jahr === jahr && z.monat; }).sort(function (a, b) { return neuesteZuerst(a.monat, b.monat); }).map(function (m) {
      var posten = V.liste.filter(function (v) { return v.datum.slice(0, 4) === jahr && v.datum.slice(5, 7) === m.monat; })
        .sort(function (a, b) { return neuesteZuerst(a.datum, b.datum); });
      return '<div class="karte dicht"><div class="vmonat"><span>' + MONATE[+m.monat - 1] + ' <span class="kleiner">' + m.anzahl + "</span></span><span>" + betrag(m.nach) + "</span></div>" +
        posten.map(function (v) {
          var id = idZu(v.isin);
          return '<button class="vzeile"' + (id ? ' data-id="' + esc(id) + '"' : "") + "><b>" + esc(v.name) + "</b><span class=\"zahl\">" + betrag(v.gewinn) + "</span>" +
            "<small>" + datumDe(v.datum) + " · " + nf4.format(v.stueck) + " Stk · Erlös " + eurKurz(v.erloes) + kontrolle(v) + '</small><small class="zahl">nach St. ' + eurVz(v.nach_steuern) + "</small></button>";
        }).join("") + "</div>";
    }).join("");
    h += '<div class="kleiner" style="margin:4px">Gewinn vor Steuern laut Trade Republic, sonst eigene FIFO-Rechnung. „Nach St.“ zieht die beim Verkauf abgezogenen Steuern ab.</div>';
    el.innerHTML = h;
  }


  // ---------- Tagebuch ----------
  var TB_TYP = { sparplan: "Sparplan", saveback: "Saveback" }, tbFuer = null, tbJe = {};
  function tbListeJe(isin) {
    var T = D && D.tagebuch; if (!T) return [];
    if (tbFuer !== D) { tbFuer = D; tbJe = {}; T.trades.forEach(function (t) { (tbJe[t.isin] = tbJe[t.isin] || []).push(t); }); }
    return tbJe[(isin || "").toUpperCase()] || [];
  }
  function tbZuTrade(w, k, kauf) {
    var l = tbListeJe(w.isin), a = kauf ? "kauf" : "verkauf";
    for (var i = 0; i < l.length; i++) if (l[i].a === a && l[i].d === k.datum && Math.abs(l[i].st - k.stueck) < 1e-6) return l[i];
    return null;
  }
  function tbGrundText(t) { return t.typ !== "order" ? TB_TYP[t.typ] || "" : t.g; }
  function tbTipp(w, k, kauf) { var t = tbZuTrade(w, k, kauf), g = t ? tbGrundText(t) : ""; return g ? " · " + esc(g) : ""; }
  function tbWert(x, verkauf) { return x == null ? '<span class="kleiner">–</span>' : '<span class="' + kl(verkauf ? -x : x) + '">' + pz(x) + "</span>"; }
  function tbStat(liste, feld, verkauf) {
    var x = liste.map(function (t) { return t[feld]; }).filter(function (v) { return v != null; });
    if (!x.length) return null;
    var s = 0, gut = 0;
    x.forEach(function (v) { s += v; if (verkauf ? v < 0 : v > 0) gut++; });
    return { n: x.length, schnitt: s / x.length, gut: gut / x.length };
  }
  function tbTabelle(zeilen, verkauf, erste) {
    var T = D.tagebuch, h = T.horizonte, lang = "n" + h[h.length - 1];
    return aKopf(["1 Monat", "3 Monate", "Vergl."], erste) + zeilen.map(function (z) {
      var l = z[1], unter = l.length + (l.length === 1 ? " Trade" : " Trades");
      if (verkauf) {
        var g = l.filter(function (t) { return t.gew != null; }), s = 0;
        g.forEach(function (t) { s += t.gew; });
        if (g.length) unter += '<br>Ø <span class="' + kl(s) + '">' + eurVz(s / g.length) + "</span> realisiert";
      }
      var b = l.filter(function (t) { return t[lang] != null && t.basis != null; }), bs = 0;
      b.forEach(function (t) { bs += t.basis; });
      return '<tr class="' + (z[2] || "") + '"><td class="aname">' + z[0] + '<div class="unter">' + unter + "</div></td>" +
        h.map(function (x) {
          var st = tbStat(l, "n" + x, verkauf);
          return st ? aZelle(tbWert(st.schnitt, verkauf), st.n + " · " + Math.round(st.gut * 100) + " %") : '<td class="zahl"><span class="kleiner">–</span></td>';
        }).join("") +
        '<td class="zahl"><span class="kleiner">' + (b.length ? pz(bs / b.length) : "–") + "</span></td></tr>";
    }).join("") + "</tbody></table></div>";
  }
  function tbZeileHtml(t) {
    var verkauf = t.a === "verkauf", h = D.tagebuch.horizonte;
    var amp = t.amp ? ' <span class="ampel">' + t.amp.map(lichtPunkt).join("") + "</span>" : "";
    var grund = tbGrundText(t);
    var text = grund ? "<b>" + esc(grund) + "</b>" + (t.no ? " · " + esc(t.no) : "") : (t.no ? esc(t.no) : '<span class="kleiner">kein Grund</span>');
    if (t.g && t.zn === false) text += ' <span class="kleiner">(nachträglich)</span>';
    return '<button class="vzeile tbzeile' + (t.typ === "order" && !t.g ? " tboffen" : "") + '"' + (t.id && jeId[t.id] ? ' data-id="' + esc(t.id) + '"' : "") + "><b>" + esc(t.name) + '</b><span class="zahl">' + tbWert(t["n" + h[h.length - 1]], verkauf) + "</span>" +
      "<small>" + datumDe(t.d) + " · " + (verkauf ? "Verkauf " : "Kauf ") + nf4.format(t.st) + " zu " + (t.kurs != null ? nf2.format(t.kurs) : "–") + amp + '</small><small class="zahl">1 M ' + tbWert(t["n" + h[0]], verkauf) + "</small>" +
      '<small class="tbtext">' + text + "</small></button>";
  }
  function tagebuchHtml() {
    var T = D.tagebuch, verkauf = Z.tbart === "verkauf", art = Z.tbart, zeitnah = Z.tbzeit === "zeitnah";
    var eig = T.trades.filter(function (t) { return t.typ === "order"; });
    var nK = eig.filter(function (t) { return t.a === "kauf"; }).length, mit = eig.filter(function (t) { return t.g; });
    var h = '<div class="karte klein">' + nK + " eigene Käufe und " + (eig.length - nK) + " Verkäufe, " + mit.length + " davon mit Grund (" +
      mit.filter(function (t) { return t.zn === true; }).length + " zeitnah eingetragen). Eintragen geht nur am PC mit <b>tagebuch.bat</b>; hier steht der Stand vom letzten Lauf." +
      (T.ohneEreignisse ? " all_events.json fehlte, Sparpläne sind deshalb nicht erkannt." : "") + "</div>";
    h += '<div class="werkzeuge">' + segment("tbart", [["kauf", "Käufe"], ["verkauf", "Verkäufe"]], art) +
      segment("tbzeit", [["alle", "Alle Gründe"], ["zeitnah", "Nur zeitnah eingetragene"]], Z.tbzeit) + "</div>";
    var eigene = eig.filter(function (t) { return t.a === art; });
    var gezaehlt = eigene.filter(function (t) { return t.g && (!zeitnah || t.zn === true); });
    var namen = (T.gruende[art] || []).slice();
    gezaehlt.forEach(function (t) { if (namen.indexOf(t.g) < 0) namen.push(t.g); });
    var zeilen = namen.map(function (g) { return [esc(g), gezaehlt.filter(function (t) { return t.g === g; })]; }).filter(function (z) { return z[1].length; });
    zeilen.push(["ohne Grund", eigene.filter(function (t) { return !t.g; }), "neben"]);
    if (art === "kauf") ["sparplan", "saveback"].forEach(function (typ) {
      var l = T.trades.filter(function (t) { return t.a === art && t.typ === typ; });
      if (l.length) zeilen.push([TB_TYP[typ], l, "neben"]);
    });
    zeilen.push(["Alle eigenen", eigene, "summe"]);
    h += '<div class="vergleich">Nach deinem Grund</div>' + tbTabelle(zeilen, verkauf, "Grund");
    var mitAmp = eigene.filter(function (t) { return t.amp; }), az = [];
    ["lage", "trend", "marke"].forEach(function (n, i) {
      ["gruen", "gelb", "rot"].forEach(function (f) { az.push([lichtPunkt(f) + " " + LICHT[n] + " " + FARBE[f], mitAmp.filter(function (t) { return t.amp[i] === f; }), f === "gruen" ? "gruppe" : ""]); });
    });
    az.push(["Alle mit Ampel", mitAmp, "summe"]);
    h += '<div class="vergleich">Nach der Ampel am Vortag</div>' + tbTabelle(az, verkauf, "Licht");
    h += '<div class="kleiner" style="margin:8px 2px;line-height:1.5">' + (verkauf
      ? "Kurs nach dem Verkauf, vom Verkaufskurs bis zum Schlusskurs 21 bzw. 63 Handelstage später. Grün heißt, er fiel danach: Der Verkauf war gut. Darunter die Zahl mit Kursen und der Anteil, bei dem der Kurs danach tiefer stand."
      : "Vom Kaufkurs bis zum Schlusskurs 21 bzw. 63 Handelstage später. Darunter die Zahl mit Kursen und der Anteil im Plus.") +
      " Vergl.: was dieselben Werte im Schnitt über " + T.vergleich + " Handelstage machten, von jedem Handelstag seit " + datumDe(T.vergleichAb) + " aus. Ampel am Vortag: Lage, Trend, Marke am Handelstag vor dem Trade. Nur eigene Trades; wenige Trades je Zeile sagen wenig.</div>";
    var zaehl = { offen: 0, eigene: eig.length, alle: T.trades.length };
    eig.forEach(function (t) { if (!t.g) zaehl.offen++; });
    var liste = T.trades.filter(function (t) {
      if (Z.tbfilter === "offen") return t.typ === "order" && !t.g;
      if (Z.tbfilter === "eigene") return t.typ === "order";
      return true;
    }).slice().reverse();
    h += '<div class="abschnitt"><span>Trades</span><span class="rechts">neueste zuerst</span></div>' +
      '<div class="werkzeuge">' + segmentUmbruch("tbfilter", [["offen", "Ohne Grund (" + zaehl.offen + ")"], ["eigene", "Eigene (" + zaehl.eigene + ")"], ["alle", "Alle (" + zaehl.alle + ")"]], Z.tbfilter) + "</div>";
    h += liste.length ? '<div class="karte dicht">' + liste.map(tbZeileHtml).join("") + "</div>"
      : '<div class="karte leer">' + (Z.tbfilter === "offen" ? "Alle eigenen Trades haben einen Grund." : "Keine Trades im Depot-Import.") + "</div>";
    return h;
  }
  function tbDiesesWerts(w) {
    if (!D.tagebuch) return "";
    var l = tbListeJe(w.isin).filter(function (t) { return t.typ === "order" || t.g; });
    if (!l.length) return "";
    var n = "n" + D.tagebuch.horizonte[D.tagebuch.horizonte.length - 1];
    var mit = l.filter(function (t) { return t.g || t.no; }).length;
    return '<details class="mehr"><summary>Tagebuch dieses Werts (' + mit + " von " + l.length + ' mit Eintrag)</summary><div class="karte dicht tabrahmen"><table class="t"><thead><tr><th>Trade</th><th class="zahl">3 Mon.</th><th>Grund</th></tr></thead><tbody>' +
      l.slice().reverse().map(function (t) {
        var verkauf = t.a === "verkauf";
        return "<tr><td>" + datumDe(t.d) + '<div class="kleiner">' + (verkauf ? "Verkauf " : "Kauf ") + nf4.format(t.st) + " zu " + (t.kurs != null ? nf2.format(t.kurs) : "–") + '</div></td><td class="zahl">' + tbWert(t[n], verkauf) + "</td><td>" +
          (t.g ? esc(t.g) : '<span class="kleiner">–</span>') + (t.no ? '<div class="kleiner">' + esc(t.no) + "</div>" : "") + "</td></tr>";
      }).join("") + "</tbody></table></div></details>";
  }

  // ---------- Mehr ----------
  function themaJetzt() { try { return localStorage.getItem("kwm-thema") || "auto"; } catch (e) { return "auto"; } }
  function setzeThema(t) {
    var w = document.documentElement;
    if (t === "auto") { w.removeAttribute("data-theme"); try { localStorage.removeItem("kwm-thema"); } catch (e) {} }
    else { w.setAttribute("data-theme", t); try { localStorage.setItem("kwm-thema", t); } catch (e) {} }
  }
  async function vergessen() {
    await idbLoesche("schluessel"); schluessel = null; D = null;
    zeigeStart("Das Passwort ist auf diesem Gerät vergessen.", true);
  }
  function zeichneMehr(el) {
    var h = '<div class="karte dicht">' +
      '<div class="einstzeile"><div><div>Kurse vom</div><div class="kleiner">Daten des letzten Laufs am PC</div></div><b>' + esc(D.stand) + "</b></div>" +
      '<div class="einstzeile"><div>Daten neu laden</div><button class="knopf" data-aktion="neu-laden">Neu laden</button></div>' +
      '<div class="einstzeile" style="display:grid;gap:8px"><div>Darstellung</div>' + segment("thema", [["auto", "Automatisch"], ["light", "Hell"], ["dark", "Dunkel"]], themaJetzt()) + "</div>" +
      "</div>";
    if (D.hinweise && D.hinweise.length) h += '<div class="abschnitt"><span>Hinweise aus dem Depot-Import</span></div><div class="karte hilfe"><ul>' + D.hinweise.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";
    h += '<div class="abschnitt"><span>Erklärungen</span></div><div class="karte hilfe">' + hilfeHtml() + "</div>";
    h += '<div class="abschnitt"><span>Sicherheit</span></div><div class="karte dicht"><div class="einstzeile"><div><div>Passwort auf diesem Gerät vergessen</div><div class="kleiner">Beim nächsten Öffnen wird es wieder abgefragt.</div></div><button class="knopf" data-aktion="vergessen">Vergessen</button></div></div>';
    h += '<div class="kleiner" style="margin:12px 4px">Kurs-Wellen mobil. Die Daten liegen verschlüsselt (AES-256) auf GitHub Pages und werden nur auf diesem Gerät entschlüsselt. Nichts hier ist eine Kauf- oder Verkaufsempfehlung.</div>';
    el.innerHTML = h;
  }
  function hilfeHtml() {
    return "<h3>Zonen und Signale</h3>" +
      "<p>Die Position im Jahr ist der Rang des aktuellen Kurses unter allen Schlusskursen der letzten " + D.fenster + " Tage. Bis Rang " + D.zoneTief + " gilt ein Wert als Kaufzone, ab Rang " + D.zoneHoch + " als oberes Ende, bei Bestand als Verkaufszone. Fällt gleichzeitig der Durchschnitt der letzten 200 Tage, steht statt der Kaufzone die Warnung Tief, Abwärtstrend.</p>" +
      "<p>Signale sind Zonenwechsel seit dem letzten Lauf, Werte in der Kaufzone, Bestand in der Verkaufszone oder im Abwärtstrend und Termine in den nächsten " + WARN_TAGE + " Tagen." + (D.signaleFonds ? "" : " ETFs und Fonds stehen nicht in den Signalen, weil sie langfristig gehalten werden; ihre Zone zeigt der Wert selbst.") + "</p>" +
      "<h3>Ampel</h3><p>Vier Lichter je Wert, als Zeile unter dem Kopf und als Punkte in den Listen, immer in der Reihenfolge Bewertung, Lage, Trend, Marke. Grün spricht für Kauf oder Halten, rot dagegen, grau heißt ohne Daten. <b>Bewertung</b>: grün ab " + Math.round(((D.ampel && D.ampel.fairGrenze) || 0.2) * 100) + " % unter dem neutralen fairen Wert, rot ab " + Math.round(((D.ampel && D.ampel.fairGrenze) || 0.2) * 100) + " % darüber. <b>Lage</b>: die Zone. <b>Trend</b>: grün aufwärts, rot abwärts. <b>Marke</b>: Chance/Risiko aus dem nächsten Tief unter dem Kurs (Stopp eine halbe ATR darunter) und dem nächsten Hoch darüber; grün ab 2, rot unter 1. Die Lichter werden nicht verrechnet. Der Reiter Ampel nennt die Zahlen dahinter und zeigt, was der Kurs in den 3 Monaten nach Tagen mit grünem, gelbem oder rotem Licht machte. Rückblick, keine Prognose.</p>" +
      "<h3>Kennzahlen</h3><p>RSI 14 Tage: unter 30 gilt als überverkauft, über 70 als überkauft. Größter Rückgang: stärkster Fall vom Hoch zum Tief in 12 Monaten. KGV: Kurs geteilt durch den Gewinn je Aktie des letzten Geschäftsjahrs.</p>" +
      "<h3>Chart</h3><p>Als Linie Tagesschlusskurse, bei 3 Jahren Wochenschlusskurse. „Kerzen“: eine Kerze je Tag (bis 6 Monate) oder je Woche (ab 1 Jahr), Körper von Eröffnung bis Schluss, Strich von Tief bis Hoch, grün bei Schluss über Eröffnung, rot darunter. Die Farbe vergleicht also nur Anfang und Ende derselben Kerze, nicht den Vortag: Springt der Kurs über Nacht nach oben und gibt tagsüber etwas nach, ist die Kerze rot, obwohl der Tag im Plus schloss. Die Veränderung zum Vortag steht beim Antippen einer Kerze („zum Vortag“). Kürzel mit .DE sind Xetra-Kurse (9:00 bis 17:30 Uhr); LS Exchange bei Trade Republic handelt von 7:30 bis 23:00 Uhr, seine Kerzen sehen deshalb anders aus, besonders bei US-Aktien. ▲ und ▽ sind deine Käufe und Verkäufe laut Trade Republic. Bei Werten im Depot zeigt die blaue waagerechte Linie deinen Einstand je Stück, links mit Stückzahl und Gewinn oder Verlust zum aktuellen Kurs; liegt er weit außerhalb des Ausschnitts, steht er als Schild am Rand.</p>" +
      "<p>H4, H1 und M5 sind Kerzen im Tagesverlauf: je 4 Stunden, je Stunde, je 5 Minuten. Die Zeiträume passen sich an: H4 1 oder 3 Monate, H1 1 Woche bis 1 Monat, M5 der letzte oder die letzten 3 Handelstage. Nächte und Wochenenden fehlen, eine dünne Linie trennt die Handelstage. Die Uhrzeiten sind deutsche Zeit, auch bei Werten aus New York. Diese Kerzen stammen vom letzten Lauf am PC; ein wenig gehandelter Wert hat bei M5 Lücken, weil es ohne Umsatz keine Kerze gibt.</p>" +
      "<p><b>Bedienung:</b> Antippen zeigt Datum und Kurse an dieser Stelle. Gedrückt halten und dann ziehen fährt die Kurse ab. Seitlich wischen verschiebt den Ausschnitt, zwei Finger zoomen. Der Knopf oben im Chart, zweimal schnell Antippen oder ein Tipp auf den Zeitraum stellt die Ansicht zurück. Verschieben geht so weit zurück, wie Kurse gespeichert sind: Kerzen 6 Monate, Linie 1 Jahr, Wochen 3 Jahre, H4 3 Monate, H1 1 Monat, M5 3 Handelstage.</p>" +
      "<h3>Durchschnitte und Volumen</h3><p><b>Ø 50/200</b>: der Durchschnitt der letzten 50 (lila) bzw. 200 (orange) Schlusskurse, für jeden Tag neu gerechnet. Der 200-Tage-Durchschnitt ist die bekannte „200-Tage-Linie“: Liegt der Kurs darüber und steigt die Linie, gilt der Wert als im Aufwärtstrend, darunter mit fallender Linie als im Abwärtstrend. Dieselbe Linie nutzt die Warnung „Tief, Abwärtstrend“. Die 50-Tage-Linie reagiert schneller. Kreuzt sie die 200-Tage-Linie von unten, heißt das „Golden Cross“, von oben „Death Cross“; beides läuft dem Kurs hinterher und ist kein sicheres Signal. In der Wochenansicht sind es 10 und 40 Wochen (etwa 50 und 200 Tage), bei H4, H1 und M5 50 und 200 Kerzen des Rasters. Reichen die gespeicherten Kurse nicht, fehlt die Linie, die Notiz unter dem Chart sagt es.</p>" +
      "<p><b>RSI</b>: der Relative Strength Index nach Wilder als Linie im untersten Streifen. Er vergleicht die Kursgewinne der letzten 14 Kurse mit den Verlusten und liegt zwischen 0 und 100: über 70 gilt ein Wert als überkauft (rot gefüllt), unter 30 als überverkauft (grün gefüllt). Bei Tageskerzen und der Linie 14 Handelstage, in der Wochenansicht 14 Wochen, bei H4, H1 und M5 14 Kerzen des Rasters. Am letzten Tag steht derselbe Wert wie in der Kachel „RSI 14 Tage“. In starken Trends bleibt der RSI oft lange über 70 oder unter 30; das allein ist kein Signal.</p>" +
      "<p><b>Volumen</b> (nur bei Kerzen): die gehandelten Stück je Kerze als Balken unter dem Chart, grün bei steigender, rot bei fallender Kerze; rechts steht der größte Wert im Ausschnitt. Yahoo meldet das Volumen der Börse des Kürzels (bei .DE Xetra), Käufe über Trade Republic sind darin nicht enthalten. Bei ETFs ist das Börsenvolumen oft klein.</p>" +
      "<h3>Hochs, Tiefs und Fair Value Gaps</h3><p>Rotes ▼ und grünes ▲ sind bestätigte Hochs und Tiefs: Danach lief der Kurs mindestens 5 % in die Gegenrichtung. Das jüngste Extrem fehlt, bis das passiert. Die Regel ist dieselbe wie bei den Schwüngen im Report, einzelne Punkte können abweichen. Bei H4, H1 und M5 zählen Kerzenhoch und -tief, ab 3 % (H4), 1 % (H1) oder 0,2 % (M5) Gegenbewegung. Schwarze ▲ und weiße ▽ sind deine Trades.</p>" +
      "<p>Eine Fair Value Gap ist eine Lücke aus drei Kerzen: Das Tief der dritten liegt über dem Hoch der ersten (grün, steigend) oder ihr Hoch unter dem Tief der ersten (rot, fallend). Gezeigt werden offene Lücken im sichtbaren Kursbereich, bei Tageskerzen ab 1 % des Kurses, bei H4 ab 0,5 %, H1 ab 0,25 %, M5 ab 0,1 %. Bei H4, H1 und M5 zählen nur Kerzen, die direkt aufeinander folgen. „Tages-Lücken“ blendet dort zusätzlich die offenen Lücken aus den Tageskerzen ein, gestrichelt umrandet. Die letzte Kerze kann vorläufig sein, Lücken daraus können wieder verschwinden. Beides beschreibt vergangene Kurse und ist kein Signal.</p>" +
      "<h3>Trendlinien</h3><p>Eine Aufwärtstrendlinie verbindet steigende Tiefs, eine Abwärtstrendlinie fallende Hochs, nach festen Regeln: durch zwei bestätigte Hochs oder Tiefs, mit mindestens einem dritten in ihrer Zone (eine halbe übliche Kerzenspanne zu beiden Seiten), gemessen an den Dochten. Gültig ist eine Linie ab der Kerze, die ihren dritten Punkt bestätigt; gebrochen, sobald eine Kerze jenseits der Zone schließt. Der Chart zeigt je Richtung die zwei intakten Linien mit der jüngsten Berührung (durchgezogen) und die zuletzt gebrochene (gestrichelt bis zum Bruch). Die gestrichelten Kreise sind die Berührungspunkte. Auch die Linien beschreiben vergangene Kurse und sind kein Signal.</p>" +
      "<h3>Tests</h3><p><b>Wellen-Test</b>: spielt die Zonenregel (Kauf bis Rang " + D.zoneTief + ", Verkauf ab Rang " + D.zoneHoch + ") auf den gespeicherten Kursen durch, zum Schlusskurs, ohne Gebühren, Steuern und Dividenden.</p>" +
      "<p><b>Lücken</b>: was nach den Fair Value Gaps eines Werts geschah, je Raster und über alle deine Werte. „Abpraller“: Der Kurs kam in die Lücke zurück und lief danach eine Lückenhöhe weiter, bevor er sie durchquerte. „Einstieg Mitte“: Kauf in der Mitte der Lücke mit Stopp und Kursziel.</p>" +
      "<p><b>Trendlinien</b>: drei Lesarten mit den Linien aus dem Chart. „Abprall an Marke“ (Strategie 1), „Jeder Abprall“ ohne Marke und „Ausbruch und Retest“ (Strategie 2). Der Test kennt an jedem Tag nur, was bis dahin feststand.</p>" +
      "<p><b>Ausstieg</b>: hält den Einstieg fest und vergleicht, wie man wieder aussteigt. Beim Einstieg Kaufzone (wie im Wellen-Test) sechs Arten zu verkaufen, darunter die bisherige Verkaufszone, ein fester und ein nachgezogener Stopp nach der ATR (der üblichen Schwankung je Kerze) und ein Zeitstopp, in Prozent und verglichen mit kaufen und halten. Beim Einstieg Ausbruch und Retest (wie im Trendlinien-Test) fünf Arten, in R je Raster.</p>" +
      "<p><b>Trendfolge</b>: vier bekannte Trendregeln (Ø50/200-Kreuz, 200-Tage-Linie und 12-Monats-Trend am Monatsende, Kauf beim 52-Wochen-Hoch für 6 Monate) im Vergleich mit Kaufen und halten, mit größtem Rückgang und Zeit im Markt. Über alle Werte dazu die relative Stärke: jeden Monat das stärkste Fünftel nach der Rendite der letzten 12 Monate ohne den jüngsten.</p>" +
      "<p>Der wichtigste Teil ist jeweils der Vergleich mit zufällig gewählten Stellen derselben Reihe: Liegen Ergebnis und Vergleich nah beieinander, war die Regel bei diesen Kursen nicht besser als Zufall. Alles sind Rückblicke, keine Prognosen.</p>" +
      "<h3>Fairer Wert</h3><p>Zweistufiges DCF auf den freien Cashflow, bei Versicherern und Banken auf die Dividenden. Konservativ: halbes Wachstum, Zins plus 1 Punkt, ewig 1,5 %. Optimistisch: Wachstum mal 1,25, Zins minus 1 Punkt, ewig 2,5 %. Eine Bandbreite, kein Kursziel.</p>" +
      "<h3>Verkauf rechnen und Zielkurs</h3><p>Verkauft werden zuerst die ältesten Kaufposten (FIFO). Aktiengewinne werden erst mit dem Aktienverlusttopf, dann mit dem allgemeinen Topf, dann mit dem Sparerpauschbetrag verrechnet. Aktienfonds 30 %, Mischfonds 15 % steuerfrei. 25 % Kapitalertragsteuer, 5,5 % Soli darauf, Kirchensteuer nach Ertrag geteilt durch (4 plus Satz). Der Zielkurs ist der kleinste Kurs, bei dem nach Kosten und Steuern mindestens der Wunschgewinn bleibt.</p>" +
      "<h3>Tagebuch</h3><p>Unter Verkäufe, Umschalter Tagebuch. Zu jedem eigenen Kauf und Verkauf ein Grund aus einer festen Liste und eine Notiz; eintragen geht nur am PC über tagebuch.bat, hier stehen die Einträge vom letzten Lauf. Sparplan- und Saveback-Käufe erkennt das Programm selbst, sie zählen ohne Grund als eigene Gruppe. Die Auswertung zeigt je Grund und je Ampel-Licht am Vortag, wie sich der Kurs 21 und 63 Handelstage nach dem Trade entwickelte (bei Verkäufen: fiel er danach, war der Verkauf gut), verglichen mit dem Schnitt derselben Werte von jedem Handelstag aus. Gründe, die mehr als " + ((D.tagebuch && D.tagebuch.zeitnahTage) || 7) + " Tage nach dem Trade eingetragen wurden, gelten als nachträglich und lassen sich weglassen. Rückblick, keine Prognose.</p>" +
      "<h3>Verkäufe</h3><p>Gewinn je Verkauf aus den Daten von Trade Republic; zur Kontrolle rechnet das Programm jeden Verkauf selbst nach FIFO. Trefferquote: Anteil der Verkäufe mit Gewinn. Profitfaktor: Summe der Gewinne geteilt durch Summe der Verluste.</p>" +
      "<h3>Daten</h3><p>Das Handy zeigt den Stand des letzten Laufs von Kurs-Wellen am PC. Die Kurse sind nicht in Echtzeit. Ohne Netz zeigt die App den zuletzt geladenen Stand.</p>" +
      "<h3>Grenzen</h3><p>Der Rechner schätzt, die Bank rechnet verbindlich ab. Nicht berücksichtigt sind Erstattungen nach Verlusten, anrechenbare Quellensteuer und Kryptowerte. Nichts hier ist eine Kauf- oder Verkaufsempfehlung.</p>";
  }

  // ---------- Start ----------
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
  start();
})();
