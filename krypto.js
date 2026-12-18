// Entschluesselt daten.enc (Format siehe export/mobil_export.py).
// Laeuft im Browser und unter Node (fuer test/test_krypto.js).
(function (wurzel) {
  "use strict";
  var MAGIE = "KWM1", KOPF = 36;
  var subtle = (wurzel.crypto || {}).subtle;

  function leseKopf(bytes) {
    if (bytes.length < KOPF + 16) throw new Error("Datei zu kurz");
    var magie = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magie !== MAGIE) throw new Error("Unbekanntes Dateiformat");
    var runden = ((bytes[4] << 24) >>> 0) + (bytes[5] << 16) + (bytes[6] << 8) + bytes[7];
    return { runden: runden, salz: bytes.slice(8, 24), iv: bytes.slice(24, 36), kopf: bytes.slice(0, KOPF) };
  }

  function salzHex(bytes) {
    return Array.prototype.map.call(leseKopf(bytes).salz, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  // Leitet aus Passwort und Salz der Datei den AES-Schluessel ab. Nicht exportierbar.
  async function schluessel(passwort, bytes) {
    var k = leseKopf(bytes);
    var basis = await subtle.importKey("raw", new TextEncoder().encode(passwort), "PBKDF2", false, ["deriveKey"]);
    return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: k.salz, iterations: k.runden },
      basis, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  }

  async function entpacke(gz) {
    var strom = new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(strom).text();
  }

  // Wirft bei falschem Schluessel (AES-GCM prueft die Echtheit) einen Fehler.
  async function entschluessele(bytes, key) {
    var k = leseKopf(bytes);
    var klar = await subtle.decrypt({ name: "AES-GCM", iv: k.iv, additionalData: k.kopf }, key, bytes.slice(KOPF));
    return JSON.parse(await entpacke(new Uint8Array(klar)));
  }

  var api = { leseKopf: leseKopf, salzHex: salzHex, schluessel: schluessel, entschluessele: entschluessele };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else wurzel.Krypto = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
