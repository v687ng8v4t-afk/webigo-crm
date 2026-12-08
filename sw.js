// Webigo CRM — fa funzionare l'app anche senza internet.
// I file dell'app restano nel telefono; i DATI non passano mai di qui
// (stanno in IndexedDB). Cambiando VERSIONE il telefono scarica i file nuovi.
const VERSIONE = "webigo-v1";
const FILE = [
  "./", "index.html", "stile.css", "manifest.json",
  "icona-180.png", "icona-192.png", "icona-512.png",
  "vendor/sql-wasm.js", "vendor/sql-wasm.wasm",
  "js/app.js", "js/nucleo.js", "js/server.js", "js/archivio.js", "js/esito.js", "js/chiamata.js",
  "js/viste/agenda.js", "js/viste/azienda.js", "js/viste/aziende.js", "js/viste/clienti.js",
  "js/viste/comuni.js", "js/viste/dashboard.js", "js/viste/esporta.js", "js/viste/impostazioni.js",
  "js/viste/oggi.js", "js/viste/pipeline.js", "js/viste/preventivi.js", "js/viste/preventivo.js",
  "js/viste/rapporti.js", "js/viste/rinnovi.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((x) => x !== VERSIONE).map((x) => caches.delete(x))))
    .then(() => self.clients.claim()));
});
// Prima la rete (così gli aggiornamenti arrivano subito), poi la copia salvata.
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r).then((risp) => {
      if (risp.ok) { const copia = risp.clone(); caches.open(VERSIONE).then((c) => c.put(r, copia)); }
      return risp;
    }).catch(() => caches.match(r, { ignoreSearch: true })
      .then((x) => x || caches.match("index.html")))
  );
});
