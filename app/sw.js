// Service Worker: App offline verfuegbar, Daten zuerst aus dem Netz, sonst letzter Stand.
var SCHALE = "kwm-schale-v10", DATEN = "kwm-daten-v1";
var DATEIEN = ["./", "index.html", "app.css", "app.js", "krypto.js", "erloesrechner.js", "manifest.webmanifest",
  "icons/symbol-192.png", "icons/symbol-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png"];

self.addEventListener("install", function (ev) {
  ev.waitUntil(caches.open(SCHALE).then(function (c) {
    return c.addAll(DATEIEN.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(caches.keys().then(function (namen) {
    return Promise.all(namen.filter(function (n) { return n !== SCHALE && n !== DATEN; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

// Die Antwort wird erst weitergegeben, wenn der Stand fuer offline gespeichert ist.
function datenAusNetz(req) {
  return fetch(req, { cache: "no-store" }).then(function (antwort) {
    if (!antwort.ok) return antwort;
    return antwort.arrayBuffer().then(function (inhalt) {
      var kopf = { "Content-Type": "application/octet-stream" };
      return caches.open(DATEN)
        .then(function (c) { return c.put("daten.enc", new Response(inhalt.slice(0), { headers: kopf })); })
        .catch(function () {})
        .then(function () { return new Response(inhalt, { status: 200, headers: kopf }); });
    });
  }).catch(function () {
    return caches.open(DATEN).then(function (c) { return c.match("daten.enc"); }).then(function (gespeichert) {
      if (!gespeichert) return new Response("offline", { status: 503 });
      return gespeichert.arrayBuffer().then(function (inhalt) {
        return new Response(inhalt, { status: 200, headers: { "X-KWM-Offline": "1", "Content-Type": "application/octet-stream" } });
      });
    });
  });
}

// App-Dateien: sofort aus dem Speicher, im Hintergrund aktualisieren (beim naechsten Start aktuell).
function schale(req) {
  return caches.open(SCHALE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (gespeichert) {
      var netz = fetch(req, { cache: "no-cache" }).then(function (antwort) {
        if (antwort.ok) c.put(req, antwort.clone());
        return antwort;
      }).catch(function () { return gespeichert || Response.error(); });
      return gespeichert || netz;
    });
  });
}

self.addEventListener("fetch", function (ev) {
  var url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.slice(-9) === "daten.enc") ev.respondWith(datenAusNetz(ev.request));
  else if (ev.request.mode === "navigate") ev.respondWith(schale(new Request("index.html")));
  else ev.respondWith(schale(ev.request));
});
