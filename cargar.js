// Trae la página del local desde el backend (Apps Script) y la muestra.
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  window.nlCargar = function (params, alListo) {
    var qs = new URLSearchParams(params); qs.set('f', 'json');
    // Google no deja pasar un parámetro llamado "c" al script: lo mandamos como "cod".
    if (qs.has('c')) { qs.set('cod', qs.get('c')); qs.delete('c'); }
    var aviso = document.getElementById('nl-cargando');
    var t = setTimeout(function () { if (aviso) aviso.querySelector('small').textContent = 'Está tardando un poco más de lo normal…'; }, 6000);
    fetch(API + '?' + qs.toString())
      .then(function (r) { return r.json(); })
      .then(function (o) {
        clearTimeout(t);
        var html = (o && o.html) || '';
        if (!html) throw new Error('vacío');
        if (alListo) html = alListo(html);
        document.open(); document.write(html); document.close();
      })
      .catch(function () {
        clearTimeout(t);
        if (aviso) aviso.innerHTML = '<b>No pudimos abrir la página</b><small>Revisá la conexión y probá de nuevo.</small><button onclick="location.reload()">Reintentar</button>';
      });
  };
})();
