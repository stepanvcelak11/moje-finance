/* ---------------------------------------------------------------
   sw.js – aby aplikace fungovala i bez signálu

   POZOR: po každé úpravě souborů zvedněte VERZE o jedna,
   jinak telefon podrží starou verzi z mezipaměti.
   --------------------------------------------------------------- */

var VERZE = 'moje-finance-v13';
var SDILENI = 'moje-finance-sdileni';   // výpis poslaný přes „Sdílet“

var SOUBORY = [
  './',
  './index.html',
  './css/styl.css',
  './css/vzhled.css',
  './pismo/figtree-latin.woff2',
  './pismo/figtree-latin-ext.woff2',
  './js/data.js',
  './js/ikony.js',
  './js/grafy.js',
  './js/import.js',
  './js/rozbory.js',
  './js/prehledy.js',
  './js/plany.js',
  './js/posta.js',
  './js/nacitani.js',
  './js/zamek.js',
  './js/app.js',
  './manifest.webmanifest',
  './ikony/appka-192.png',
  './ikony/appka-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERZE)
      .then(function (c) { return c.addAll(SOUBORY); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { /* offline při instalaci nevadí */ })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (klice) {
      return Promise.all(klice.map(function (k) {
        return (k === VERZE || k === SDILENI) ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);

  // „Sdílet → Moje finance“ s výpisem z banky: soubor se odloží
  // do mezipaměti a appka si ho po přesměrování vyzvedne.
  if (e.request.method === 'POST' && url.origin === self.location.origin &&
      url.searchParams.get('akce') === 'sdileni') {
    e.respondWith(
      e.request.formData().then(function (fd) {
        var soubor = fd.get('vypis');
        if (!soubor) return null;
        return caches.open(SDILENI).then(function (c) {
          return c.put('./sdileny-vypis', new Response(soubor, {
            headers: { 'x-nazev': encodeURIComponent(soubor.name || 'vypis.csv') }
          }));
        });
      }).catch(function () { return null; }).then(function () {
        return Response.redirect('./?akce=sdileni', 303);
      })
    );
    return;
  }

  if (e.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  // Stránku ber nejdřív ze sítě (ať se nové verze projeví),
  // ostatní soubory z mezipaměti (ať je start okamžitý).
  var jeStranka = e.request.mode === 'navigate';

  if (jeStranka) {
    e.respondWith(
      fetch(e.request).then(function (odpoved) {
        var kopie = odpoved.clone();
        caches.open(VERZE).then(function (c) { c.put(e.request, kopie); });
        return odpoved;
      }).catch(function () {
        return caches.match(e.request).then(function (v) {
          return v || caches.match('./index.html');
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then(function (v) {
      if (v) return v;
      return fetch(e.request).then(function (odpoved) {
        if (odpoved && odpoved.status === 200 && odpoved.type === 'basic') {
          var kopie = odpoved.clone();
          caches.open(VERZE).then(function (c) { c.put(e.request, kopie); });
        }
        return odpoved;
      });
    })
  );
});
