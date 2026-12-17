// Service worker del panel (local.nodelico.com y nombre.nodelico.com).
// 1) Avisos del panel (Web Push). Llegan aunque el panel esté cerrado. El texto viene cifrado desde el Worker de Cloudflare.
// 2) Panel sin conexión: guarda panel.html y sus archivos (siempre se pide la versión nueva primero; si no hay internet,
//    sale lo guardado). La pantalla y los datos del panel ya los guarda cargar.js en este equipo.
var CAJA = 'nl-app-v2';
var BASE = ['/panel.html', '/cargar.js?v=13', '/acceso.js?v=2', '/instalar.js?v=1', '/estilo.css', '/manifest.webmanifest', '/icono-panel-192.png', '/icono-panel-180.png'];
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CAJA).then(function (c) { return Promise.all(BASE.map(function (u) { return c.add(u).catch(function () {}); })); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return /^nl-app-/.test(k) && k !== CAJA; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// Solo el panel y sus archivos; todo lo demás (páginas públicas, Apps Script, Cloudflare) pasa como siempre.
function esDelPanel(u) {
  return u.origin === self.location.origin && /^\/(panel\.html|cargar\.js|acceso\.js|instalar\.js|estilo\.css|manifest\.webmanifest|icono-panel-\d+\.png)$/.test(u.pathname);
}
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (!esDelPanel(u)) return;
  var esPanel = u.pathname === '/panel.html';
  e.respondWith(fetch(r).then(function (res) {
    if (res && res.ok) { var copia = res.clone(); caches.open(CAJA).then(function (c) { c.put(esPanel ? '/panel.html' : r, copia); }); }
    return res;
  }).catch(function () {
    return caches.open(CAJA).then(function (c) {
      return c.match(esPanel ? '/panel.html' : r).then(function (m) { return m || c.match(r, { ignoreSearch: true }); });
    }).then(function (m) { return m || new Response('Sin conexión', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }); });
  }));
});
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { t: 'Aviso del local', b: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.t || 'Aviso del local', {
    body: d.b || '', tag: d.tag || undefined, renotify: !!d.tag, icon: '/icono-panel-192.png', badge: '/icono-panel-192.png',
    data: { u: d.u || '/panel.html' }, vibrate: [120, 60, 120]
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var u = new URL((e.notification.data && e.notification.data.u) || '/panel.html', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    for (var i = 0; i < l.length; i++) if (l[i].url.indexOf('/panel.html') >= 0 && 'focus' in l[i]) return l[i].focus();
    return self.clients.openWindow(u);
  }));
});
