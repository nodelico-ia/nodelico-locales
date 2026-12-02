// Avisos del panel (Web Push). Llegan aunque el panel esté cerrado. El texto viene cifrado desde el Worker de Cloudflare.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { t: 'Aviso del local', b: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.t || 'Aviso del local', {
    body: d.b || '', tag: d.tag || undefined, renotify: !!d.tag, icon: '/icono-192.png', badge: '/icono-192.png',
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
