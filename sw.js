// Guarda la app en el móvil para que se abra sin cobertura. Al cambiar algo, subir el número de versión.
// El nombre empieza por "faspyc-director-" a propósito: la app de capturas, al actualizarse, borra todo lo demás de esta dirección.
var P = 'faspyc-director-embdep-', V = P + '2';
var F = ['./', 'index.html', 'tabla.html', 'plica.html', 'sorteo.html', 'app.js', 'manifest.json', 'icono192.png', 'icono512.png'];
function llenar() {
  return caches.open(V).then(function (c) {
    return c.addAll(F.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  });
}
// Si otra app ha borrado lo guardado, se guarda otra vez al abrir con cobertura
function repasar() {
  return caches.open(V).then(function (c) { return c.keys(); })
    .then(function (k) { if (k.length < F.length) return llenar(); }).catch(function () {});
}
self.addEventListener('install', function (e) {
  e.waitUntil(llenar().then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (x) { return (x.indexOf(P) === 0 || x.indexOf('emb-dep-') === 0) && x !== V; }).map(function (x) { return caches.delete(x); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.mode === 'navigate') e.waitUntil(repasar());
  e.respondWith(caches.open(V).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (r) { return r || fetch(e.request); });
  }));
});