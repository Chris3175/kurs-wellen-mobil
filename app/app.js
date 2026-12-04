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
  if (!ZR[Z.zr]) Z.zr = "1J";
  if (Z.dar !== "kerze") Z.dar = "linie";
  if (Z.wvar !== "filter") Z.wvar = "regel";
  if (Z.hl == null) Z.hl = true;
  if (Z.fvg == null) Z.fvg = true;
  Z.tab = Z.tab || "kennzahlen"; Z.dsort = Z.dsort || "standard"; Z.wsort = Z.wsort || "standard";
  Z.wfilter = Z.wfilter || "alle"; Z.dansicht = Z.dansicht || "positionen";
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
      rsi: [function (w) { return w.rsi; }, 1]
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
    if (Z.dansicht === "positionen" && gehalten.length) h += auswahlFeld("dsort", [["standard", "Sortiert nach Wert"], ["name", "Name"], ["tag", "Tagesänderung"], ["gv", "Gewinn/Verlust in %"], ["rang", "Position im Jahr"], ["fair", "Abstand zum fairen Wert"], ["rsi", "RSI"]], Z.dsort, "Sortierung");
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
      auswahlFeld("wsort", [["standard", "Sortiert nach Position im Jahr"], ["name", "Name"], ["tag", "Tagesänderung"], ["fair", "Abstand zum fairen Wert"], ["rsi", "RSI"]], Z.wsort, "Sortierung") +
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
    h += '<div class="karte"><div class="charttools">' +
      segment("zr", Object.keys(ZR).map(function (k) { return [k, k]; }), Z.zr) +
      segment("dar", [["linie", "Linie"], ["kerze", "Kerzen", !w.kerzen]], Z.dar === "kerze" && w.kerzen ? "kerze" : "linie") +
      '<div class="segment" role="group" aria-label="Markierungen ein- oder ausblenden" data-seg="mark">' +
      '<button type="button" data-wert="hl"' + (Z.hl ? ' class="aktiv"' : "") + ">Hochs/Tiefs</button>" +
      '<button type="button" data-wert="fvg"' + (Z.fvg ? ' class="aktiv"' : "") + ">Fair Value Gaps</button></div>" +
      '</div><div class="chart" id="chart" role="img" aria-label="Kursverlauf"></div><div class="legende" id="legende"></div><div class="kleiner chartnotiz" id="chartnotiz"></div></div>';
    var tabs = [["kennzahlen", "Kennzahlen"], ["fair", "Fairer Wert"]];
    if (w.ticker) tabs.push(["wellen", "Wellen-Test"]);
    if (hat(w)) tabs.push(["verkauf", "Verkauf"]);
    var tab = tabs.some(function (t) { return t[0] === Z.tab; }) ? Z.tab : "kennzahlen";
    h += '<div class="reiter">' + segment("tab", tabs, tab) + '</div><div id="panel"></div>';
    el.innerHTML = h;
    zeichneChart(w);
    zeichnePanel(w, tab);
  }
  function zeichnePanel(w, tab) {
    var el = $("panel");
    if (tab === "fair") el.innerHTML = fairHtml(w);
    else if (tab === "wellen") el.innerHTML = wellenHtml(w);
    else if (tab === "verkauf") { el.innerHTML = rechnerHtml(); rechnerStart(w); }
    else el.innerHTML = kennzahlenHtml(w);
  }

  function aufSegment(name, wert) {
    if (name === "tab") { Z.tab = wert; sichereZ(); markiereSegment(name, wert); zeichnePanel(auswahl, wert); return; }
    if (name === "zr" || name === "dar") { Z[name] = wert; sichereZ(); markiereSegment(name, wert); zeichneChart(auswahl); return; }
    if (name === "wvar") { Z.wvar = wert; sichereZ(); $("panel").innerHTML = wellenHtml(auswahl); return; }
    if (name === "vjahr") { Z.vjahr = wert; sichereZ(); zeichne(true); return; }
    if (name === "mark") { Z[wert] = !Z[wert]; sichereZ(); markiereMarken(); zeichneChart(auswahl); return; }
    if (name === "thema") { setzeThema(wert); markiereSegment(name, wert); return; }
    if (name === "wfilter") { Z.wfilter = wert; sichereZ(); markiereSegment(name, wert); zeichneWatchListe(); return; }
    Z[name] = wert; sichereZ(); zeichne(true);
  }
  function markiereSegment(name, wert) {
    document.querySelectorAll('[data-seg="' + name + '"] button').forEach(function (b) { b.classList.toggle("aktiv", b.getAttribute("data-wert") === wert); });
  }
  function markiereMarken() {
    document.querySelectorAll('[data-seg="mark"] button').forEach(function (b) { b.classList.toggle("aktiv", !!Z[b.getAttribute("data-wert")]); });
  }
  function aufAktion(a, el) {
    if (a === "alle-signale") { alleSignale = !alleSignale; zeichne(true); }
    else if (a === "tab") { Z.tab = el.getAttribute("data-tab"); sichereZ(); markiereSegment("tab", Z.tab); zeichnePanel(auswahl, Z.tab); }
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
    h += (w.hinweise || []).map(function (x) { return '<div class="meldung">' + esc(x) + "</div>"; }).join("");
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

  // ---------- Chart ----------
  var MONATE_KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  function schoeneSchritte(lo, hi, n) {
    var roh = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(roh))), f = roh / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function addTage(iso, n) { return new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10); }
  function chartDaten(w) {
    if (!w.serie || w.serie.length < 2) return null;
    var tage = ZR[Z.zr], ende = w.serie[w.serie.length - 1][0], grenze = addTage(ende, -tage);
    var kerze = Z.dar === "kerze" && !!w.kerzen, woche = false, punkte;
    function ab(l) { return l.filter(function (p) { return p[0] >= grenze; }); }
    if (kerze) { woche = tage > ZR["6M"]; punkte = ab(woche ? w.kerzen.woche : w.kerzen.tag); }
    else if (tage > 365 && w.kerzen && w.kerzen.woche.length) { woche = true; punkte = ab(w.kerzen.woche).map(function (p) { return [p[0], p[4]]; }); }
    else punkte = ab(w.serie);
    return { kerze: kerze, woche: woche, punkte: punkte, grenze: grenze };
  }
  function achsenTicks(t0, t1, zr, B) {
    var res = [], maxN = Math.max(2, Math.floor((B - 60) / 54));
    if (zr === "1M") {
      var d = new Date(t0), add = (8 - d.getUTCDay()) % 7;
      for (var t = t0 + add * 864e5; t <= t1; t += 7 * 864e5) { var dd = new Date(t); res.push({ t: t, text: String(dd.getUTCDate()).padStart(2, "0") + "." + String(dd.getUTCMonth() + 1).padStart(2, "0") + "." }); }
    } else {
      var a = new Date(t0), m = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + (a.getUTCDate() > 1 ? 1 : 0), 1), schritt = zr === "3J" ? 3 : 1;
      while (m <= t1) {
        var dm = new Date(m);
        if (dm.getUTCMonth() % schritt === 0) res.push({ t: m, text: MONATE_KURZ[dm.getUTCMonth()] + (zr === "3J" || dm.getUTCMonth() === 0 ? " " + String(dm.getUTCFullYear()).slice(2) : "") });
        m = Date.UTC(dm.getUTCFullYear(), dm.getUTCMonth() + 1, 1);
      }
    }
    var k = Math.ceil(res.length / maxN);
    return k > 1 ? res.filter(function (_, i) { return i % k === 0; }) : res;
  }
  function zeichneChart(w) {
    var chartEl = $("chart"); if (!chartEl || !w) return;
    chartEl.innerHTML = "";
    var cd = chartDaten(w), noten = [];
    if (!cd || cd.punkte.length < 2) {
      chartEl.innerHTML = '<div class="leer">' + (cd ? "Für diesen Zeitraum liegen zu wenige Kurse vor." : "Keine Kursdaten für diesen Wert.") + "</div>";
      $("legende").innerHTML = ""; $("chartnotiz").textContent = ""; return;
    }
    var punkte = cd.punkte, kerze = cd.kerze;
    var B = chartEl.clientWidth || 320, H = chartEl.clientHeight || 240;
    var R = { l: 2, r: 50, o: 10, u: 24 }, plotB = B - R.l - R.r;
    var t0 = Date.parse(punkte[0][0]), t1 = Date.parse(punkte[punkte.length - 1][0]);
    if (t0 - Date.parse(cd.grenze) > 12 * 864e5) noten.push("Kurse liegen erst ab " + datumDe(punkte[0][0]) + " vor.");
    var lo = Infinity, hi = -Infinity;
    punkte.forEach(function (p) { var a = kerze ? p[3] : p[1], b = kerze ? p[2] : p[1]; if (a < lo) lo = a; if (b > hi) hi = b; });
    var wenden = Z.hl ? (w.wenden || []).filter(function (p) { var t = Date.parse(p[0]); return t >= t0 && t <= t1; }) : [];
    wenden.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); });   // Wochenkurse treffen das Extrem nicht immer
    var spanne = hi - lo || hi * 0.02 || 1;
    function nah(v) { return v != null && v >= lo - spanne * 0.5 && v <= hi + spanne * 0.5; }
    var breit = Z.zr === "1J" || Z.zr === "3J";
    var medians = [[w.medTief, "übl. Tief"], [w.medHoch, "übl. Hoch"]].filter(function (m) { return m[0] != null && (breit || nah(m[0])); });
    medians.forEach(function (m) { lo = Math.min(lo, m[0]); hi = Math.max(hi, m[0]); });
    function imZeitraum(k) { var t = Date.parse(k.datum); return t >= t0 - 864e5 && t <= t1 + 864e5; }
    var trades = [], ausserhalb = 0;
    (w.kaeufe || []).forEach(function (k) { if (imZeitraum(k)) trades.push({ k: k, kauf: true }); });
    (w.verkaeufe || []).forEach(function (k) { if (imZeitraum(k)) trades.push({ k: k, kauf: false }); });
    trades = trades.filter(function (tr) {
      if (tr.k.kurs >= lo - spanne * 0.6 && tr.k.kurs <= hi + spanne * 0.6) { lo = Math.min(lo, tr.k.kurs); hi = Math.max(hi, tr.k.kurs); return true; }
      ausserhalb++; return false;
    });
    if (ausserhalb) noten.push(ausserhalb + (ausserhalb === 1 ? " Trade liegt" : " Trades liegen") + " weit außerhalb des Kursbereichs.");
    var zielZeichnen = zielKurs != null && hat(w) && zielKurs >= lo - spanne * 0.6 && zielKurs <= hi + spanne * 0.6;
    if (zielZeichnen) { lo = Math.min(lo, zielKurs); hi = Math.max(hi, zielKurs); }
    else if (zielKurs != null && hat(w)) noten.push("Zielkurs " + nf2.format(zielKurs) + " liegt außerhalb der Kursachse.");
    var pad = (hi - lo) * (wenden.length ? 0.13 : 0.06) || 1; lo -= pad; hi += pad;   // Platz fuer Dreieck und Kurs
    function x(d) { return R.l + (Date.parse(d) - t0) / Math.max(1, t1 - t0) * plotB; }
    function y(v) { return R.o + (1 - (v - lo) / (hi - lo)) * (H - R.o - R.u); }
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", B); svg.setAttribute("height", H);
    var s = "", schritt = schoeneSchritte(lo, hi, 4);
    for (var v = Math.ceil(lo / schritt) * schritt; v <= hi; v += schritt) {
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="var(--linie)"/>' +
        '<text x="' + (B - R.r + 6) + '" y="' + (y(v) + 4).toFixed(1) + '" font-size="11" fill="var(--ink3)" style="font-variant-numeric:tabular-nums">' + nf2.format(v) + "</text>";
    }
    achsenTicks(t0, t1, Z.zr, B).forEach(function (tk) {
      var xm = R.l + (tk.t - t0) / Math.max(1, t1 - t0) * plotB;
      s += '<line x1="' + xm.toFixed(1) + '" x2="' + xm.toFixed(1) + '" y1="' + (H - R.u) + '" y2="' + (H - R.u + 4) + '" stroke="var(--achse)"/>' +
        '<text x="' + xm.toFixed(1) + '" y="' + (H - 6) + '" font-size="11" text-anchor="middle" fill="var(--ink3)">' + tk.text + "</text>";
    });
    s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + (H - R.u) + '" y2="' + (H - R.u) + '" stroke="var(--achse)"/>';
    medians.forEach(function (p) {
      s += '<line x1="' + R.l + '" x2="' + (B - R.r) + '" y1="' + y(p[0]).toFixed(1) + '" y2="' + y(p[0]).toFixed(1) + '" stroke="var(--ink3)" stroke-dasharray="3 4"/>' +
        '<text x="' + (R.l + 4) + '" y="' + (y(p[0]) - 5).toFixed(1) + '" font-size="11" fill="var(--ink2)">' + p[1] + " " + nf2.format(p[0]) + "</text>";
    });
    // Offene Fair Value Gaps: Band von der mittleren Kerze bis zum rechten Rand, unter dem Kurs
    var fvgSichtbar = 0;
    if (Z.fvg && w.kerzen && w.kerzen.fvg) {
      w.kerzen.fvg.forEach(function (g) {
        if (Date.parse(g.von) > t1) return;
        var x1 = Math.max(R.l, x(g.von)), x2 = B - R.r;
        var y1 = Math.max(R.o, y(g.oben)), y2 = Math.min(H - R.u, y(g.unten));
        if (y2 - y1 < 1 || x2 <= x1) return;
        var farbe = g.typ === "steigend" ? "var(--plus)" : "var(--minus)";
        fvgSichtbar++;
        s += '<rect x="' + x1.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + (x2 - x1).toFixed(1) + '" height="' + (y2 - y1).toFixed(1) +
          '" fill="' + farbe + '" fill-opacity="0.13" stroke="' + farbe + '" stroke-opacity="0.45" stroke-width="1"/>';
      });
    }
    if (kerze) {
      var spanTage = Math.max(1, (t1 - t0) / 864e5), proKerze = cd.woche ? 7 : 1.4;
      var kb = Math.max(1, Math.min(14, plotB / Math.max(1, spanTage / proKerze) * 0.68));
      punkte.forEach(function (p) {
        var cx = x(p[0]), farbe = p[4] >= p[1] ? "var(--plus)" : "var(--minus)";
        var oben = y(Math.max(p[1], p[4])), unten = y(Math.min(p[1], p[4]));
        s += '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="' + y(p[2]).toFixed(1) + '" y2="' + y(p[3]).toFixed(1) + '" stroke="' + farbe + '"/>' +
          '<rect x="' + (cx - kb / 2).toFixed(1) + '" y="' + oben.toFixed(1) + '" width="' + kb.toFixed(1) + '" height="' + Math.max(1, unten - oben).toFixed(1) + '" fill="' + farbe + '"/>';
      });
    } else {
      var pfad = punkte.map(function (p, i) { return (i ? "L" : "M") + x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1); }).join("");
      s += '<path d="' + pfad + "L" + x(punkte[punkte.length - 1][0]).toFixed(1) + "," + (H - R.u) + "L" + x(punkte[0][0]).toFixed(1) + "," + (H - R.u) + 'Z" fill="var(--serie-weich)"/>' +
        '<path d="' + pfad + '" fill="none" stroke="var(--serie)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    // Bestaetigte Hochs (▼) und Tiefs (▲); Kurse daneben nur bei wenigen Punkten, sonst beim Antippen
    var mitKurs = wenden.length <= 10, belegt = [];
    medians.forEach(function (m) { belegt.push([R.l + 20, y(m[0]) - 5], [R.l + 70, y(m[0]) - 5]); });   // Beschriftung von uebl. Tief/Hoch freihalten
    wenden.forEach(function (p) {
      var px = x(p[0]), py = y(p[1]), hoch = p[2] === "hoch", farbe = hoch ? "var(--minus)" : "var(--plus)";
      s += hoch
        ? '<path d="M' + (px - 4).toFixed(1) + "," + (py - 11).toFixed(1) + "h8l-4,6z" + '" fill="' + farbe + '"/>'
        : '<path d="M' + (px - 4).toFixed(1) + "," + (py + 11).toFixed(1) + "h8l-4,-6z" + '" fill="' + farbe + '"/>';
      if (mitKurs) {
        var ty = hoch ? Math.max(R.o + 9, py - 14) : Math.min(H - R.u - 3, py + 21);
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
    trades.forEach(function (tr) {
      var mx = Math.max(R.l, Math.min(B - R.r, x(tr.k.datum))), my = y(tr.k.kurs);
      s += tr.kauf
        ? '<path d="M' + mx.toFixed(1) + "," + (my - 6).toFixed(1) + 'l5,9h-10z" fill="var(--ink)" stroke="var(--flaeche)" stroke-width="1.5"/>'
        : '<path d="M' + mx.toFixed(1) + "," + (my + 6).toFixed(1) + 'l5,-9h-10z" fill="var(--flaeche)" stroke="var(--ink)" stroke-width="1.5"/>';
    });
    var letzt = punkte[punkte.length - 1];
    if (!kerze) s += '<circle cx="' + x(letzt[0]).toFixed(1) + '" cy="' + y(letzt[1]).toFixed(1) + '" r="4" fill="var(--serie)" stroke="var(--flaeche)" stroke-width="2"/>';
    s += '<g class="fk" style="display:none"><line class="fk-l" y1="' + R.o + '" y2="' + (H - R.u) + '" stroke="var(--ink3)"/>' +
      (kerze ? "" : '<circle class="fk-p" r="5" fill="var(--serie)" stroke="var(--flaeche)" stroke-width="2"/>') + "</g>";
    svg.innerHTML = s;
    chartEl.appendChild(svg);
    var tip = document.createElement("div"); tip.className = "tip"; tip.style.display = "none"; chartEl.appendChild(tip);
    var fk = svg.querySelector(".fk"), fkl = svg.querySelector(".fk-l"), fkp = svg.querySelector(".fk-p");
    var xs = punkte.map(function (p) { return x(p[0]); });
    function zeigeTip(ev) {
      var r = svg.getBoundingClientRect(), mx = ev.clientX - r.left, i = 0, best = Infinity;
      for (var j = 0; j < xs.length; j++) { var dx = Math.abs(xs[j] - mx); if (dx < best) { best = dx; i = j; } }
      var p = punkte[i], px = xs[i], schluss = kerze ? p[4] : p[1], py = y(schluss);
      fk.style.display = ""; fkl.setAttribute("x1", px); fkl.setAttribute("x2", px);
      if (fkp) { fkp.setAttribute("cx", px); fkp.setAttribute("cy", py); }
      var von = i > 0 ? punkte[i - 1][0] : addTage(p[0], -1);
      function imFenster(k) { return k.datum > von && k.datum <= p[0]; }
      var vergleich = w.kurs != null ? " · heute " + pz(w.kurs / schluss - 1) : "";
      var ereignis = (w.kaeufe || []).filter(imFenster).map(function (k) { return "<br>Kauf " + nf4.format(k.stueck) + " Stk zu " + nf2.format(k.kurs); }).join("") +
        (w.verkaeufe || []).filter(imFenster).map(function (k) { return "<br>Verkauf " + nf4.format(k.stueck) + " Stk zu " + nf2.format(k.kurs); }).join("") +
        wenden.filter(function (k) { return k[0] > von && k[0] <= p[0]; }).map(function (k) { return "<br>" + (k[2] === "hoch" ? "▼ Hoch " : "▲ Tief ") + nf2.format(k[1]); }).join("");
      var kopf = (cd.woche ? "Woche bis " : "") + datumDe(p[0]);
      tip.innerHTML = kerze
        ? kopf + "<br>Eröffn. " + nf2.format(p[1]) + " · Hoch " + nf2.format(p[2]) + "<br>Tief " + nf2.format(p[3]) + " · <b>Schluss " + nf2.format(p[4]) + '</b><br><span class="kleiner">' + vergleich.slice(3) + "</span>" + ereignis
        : kopf + " · <b>" + nf2.format(p[1]) + '</b><br><span class="kleiner">' + vergleich.slice(3) + "</span>" + ereignis;
      tip.style.display = "";
      var tx = px + 12; if (tx + tip.offsetWidth > B) tx = px - tip.offsetWidth - 12;
      tip.style.left = Math.max(0, tx) + "px"; tip.style.top = Math.max(0, py - tip.offsetHeight - 12) + "px";
    }
    function verstecke() { fk.style.display = "none"; tip.style.display = "none"; }
    svg.addEventListener("pointerdown", zeigeTip);
    svg.addEventListener("pointermove", function (ev) { if (ev.pointerType === "mouse" || ev.buttons || ev.pressure) zeigeTip(ev); });
    svg.addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse") verstecke(); });
    svg.addEventListener("pointercancel", verstecke);
    var lg = kerze
      ? '<span><i style="color:var(--plus);font-style:normal">▮</i> Schluss über Eröffnung</span><span><i style="color:var(--minus);font-style:normal">▮</i> darunter</span>'
      : '<span class="lg-serie">' + (cd.woche ? "Wochenschluss" : "Schlusskurs") + "</span>";
    if (medians.length) lg += '<span class="lg-median">übliches Tief/Hoch</span>';
    if ((w.kaeufe || []).length || (w.verkaeufe || []).length) lg += "<span>▲ Kauf ▽ Verkauf</span>";
    if (zielZeichnen) lg += '<span class="lg-ziel">Zielkurs</span>';
    if (wenden.length) lg += '<span><i style="color:var(--minus);font-style:normal">▼</i> Hoch <i style="color:var(--plus);font-style:normal">▲</i> Tief</span>';
    if (fvgSichtbar) lg += '<span><i style="color:var(--plus);font-style:normal">▮</i> <i style="color:var(--minus);font-style:normal">▮</i> offene Fair Value Gaps (' + fvgSichtbar + ")</span>";
    $("legende").innerHTML = lg;
    $("chartnotiz").textContent = noten.join(" ") || "Finger auf den Chart legen und ziehen zeigt Datum und Kurs.";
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
    var V = D.verkaeufe || { liste: [], summen: [] };
    if (!V.liste || !V.liste.length) { el.innerHTML = '<div class="karte leer">Keine Verkäufe im Depot-Import. depot_import.bat am PC holt die Transaktionen von Trade Republic.</div>'; return; }
    var jahre = V.summen.filter(function (z) { return !z.monat; });
    var jahr = jahre.some(function (z) { return z.jahr === Z.vjahr; }) ? Z.vjahr : jahre[0].jahr;
    var J = jahre.filter(function (z) { return z.jahr === jahr; })[0];
    function betrag(x) { return x == null ? "–" : '<span class="' + kl(x) + '">' + eurVz(x) + "</span>"; }
    var h = '<div class="jahre" data-seg="vjahr">' + jahre.map(function (z) { return '<button type="button" data-wert="' + z.jahr + '"' + (z.jahr === jahr ? ' class="aktiv"' : "") + ">" + z.jahr + "</button>"; }).join("") + "</div>";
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
      "<h3>Kennzahlen</h3><p>RSI 14 Tage: unter 30 gilt als überverkauft, über 70 als überkauft. Größter Rückgang: stärkster Fall vom Hoch zum Tief in 12 Monaten. KGV: Kurs geteilt durch den Gewinn je Aktie des letzten Geschäftsjahrs.</p>" +
      "<h3>Chart</h3><p>Als Linie Tagesschlusskurse, bei 3 Jahren Wochenschlusskurse. Kerzen: ein Tag (bis 6 Monate) oder eine Woche, Körper von Eröffnung bis Schluss, Strich von Tief bis Hoch. ▲ und ▽ sind deine Käufe und Verkäufe laut Trade Republic. Finger auf den Chart legen und seitlich ziehen zeigt die Kurse.</p>" +
      "<h3>Hochs, Tiefs und Fair Value Gaps</h3><p>Rotes ▼ und grünes ▲ sind bestätigte Hochs und Tiefs: Danach lief der Kurs mindestens 5 % in die Gegenrichtung. Das jüngste Extrem fehlt, bis das passiert. Die Regel ist dieselbe wie bei den Schwüngen im Report, einzelne Punkte können abweichen. Schwarze ▲ und weiße ▽ sind deine Trades.</p>" +
      "<p>Eine Fair Value Gap ist eine Lücke aus drei Tageskerzen: Das Tief der dritten liegt über dem Hoch der ersten (grün, steigend) oder ihr Hoch unter dem Tief der ersten (rot, fallend). Gezeigt werden offene Lücken ab 1 % des Kurses im sichtbaren Kursbereich. Die Kerze des laufenden Tages ist vorläufig, Lücken daraus können wieder verschwinden. Beides beschreibt vergangene Kurse und ist kein Signal.</p>" +
      "<h3>Wellen-Test</h3><p>Spielt die Zonenregel (Kauf bis Rang " + D.zoneTief + ", Verkauf ab Rang " + D.zoneHoch + ") auf den gespeicherten Kursen durch, zum Schlusskurs, ohne Gebühren, Steuern und Dividenden. Ein Rückblick, keine Prognose.</p>" +
      "<h3>Fairer Wert</h3><p>Zweistufiges DCF auf den freien Cashflow, bei Versicherern und Banken auf die Dividenden. Konservativ: halbes Wachstum, Zins plus 1 Punkt, ewig 1,5 %. Optimistisch: Wachstum mal 1,25, Zins minus 1 Punkt, ewig 2,5 %. Eine Bandbreite, kein Kursziel.</p>" +
      "<h3>Verkauf rechnen und Zielkurs</h3><p>Verkauft werden zuerst die ältesten Kaufposten (FIFO). Aktiengewinne werden erst mit dem Aktienverlusttopf, dann mit dem allgemeinen Topf, dann mit dem Sparerpauschbetrag verrechnet. Aktienfonds 30 %, Mischfonds 15 % steuerfrei. 25 % Kapitalertragsteuer, 5,5 % Soli darauf, Kirchensteuer nach Ertrag geteilt durch (4 plus Satz). Der Zielkurs ist der kleinste Kurs, bei dem nach Kosten und Steuern mindestens der Wunschgewinn bleibt.</p>" +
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
