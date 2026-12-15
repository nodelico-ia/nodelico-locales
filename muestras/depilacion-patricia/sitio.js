// Depilación Patricia · vista previa de web (Nodelico)
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };

  // Servicios y precios (de referencia: los mismos que la página de turnos).
  var SERVICIOS = {
    laser: [
      ['Axilas', 15000, '15 min'],
      ['Bozo', 10000, '10 min'],
      ['Rostro completo', 18000, '20 min'],
      ['Cavado completo', 20000, '20 min'],
      ['Media pierna', 24000, '30 min'],
      ['Pierna entera', 34000, '45 min'],
      ['Combo piernas, cavado y axilas', 55000, '60 min · el más elegido', true]
    ],
    cera: [
      ['Bozo', 5000, '10 min'],
      ['Axilas', 7000, '15 min'],
      ['Rostro completo', 9000, '20 min'],
      ['Media pierna', 10000, '25 min'],
      ['Cavado completo', 11000, '30 min'],
      ['Pierna entera', 15000, '40 min']
    ],
    cejas: [
      ['Perfilado de cejas', 9000, '30 min · diseño según tu rostro'],
      ['Diseño de cejas con henna', 13000, '45 min · perfilado + henna'],
      ['Laminado de cejas', 16000, '45 min · prolijas por semanas'],
      ['Lifting de pestañas', 19000, '60 min · curva natural, sin extensiones']
    ],
    facial: [
      ['Limpieza facial profunda', 24000, '60 min · higiene, extracción y máscara según tu piel']
    ]
  };
  var precio = function (n) { return '$' + n.toLocaleString('es-AR'); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function mostrar(tab) {
    var items = SERVICIOS[tab] || [];
    $('#lista').innerHTML = items.map(function (s) {
      return '<li' + (s[3] ? ' class="dest"' : '') + '><span class="nom">' + esc(s[0]) + '</span><span class="pre">' + precio(s[1]) + '</span><span class="det">' + esc(s[2]) + '</span></li>';
    }).join('');
    document.querySelectorAll('.pestanas button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'); });
  }
  document.querySelectorAll('.pestanas button').forEach(function (b) { b.addEventListener('click', function () { mostrar(b.dataset.tab); }); });
  document.querySelectorAll('a[data-tab]').forEach(function (a) { a.addEventListener('click', function () { mostrar(a.dataset.tab); }); });
  mostrar('laser');

  // Abierto / cerrado (hora de Buenos Aires). Lunes a viernes 10-20, sábados 10-14.
  var HOR = { 1: [10, 20], 2: [10, 20], 3: [10, 20], 4: [10, 20], 5: [10, 20], 6: [10, 14] };
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function ahoraBA() {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
    var g = function (t) { return (p.filter(function (x) { return x.type === t; })[0] || {}).value; };
    var d = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday'));
    return { d: d, h: (+g('hour') % 24) + (+g('minute')) / 60 };
  }
  function estado() {
    var a = ahoraBA(), h = HOR[a.d], el = $('#estado'), txt;
    if (h && a.h >= h[0] && a.h < h[1]) { el.classList.add('abierto'); txt = 'Abierto ahora · hasta las ' + h[1] + ' h'; }
    else {
      el.classList.remove('abierto');
      var d = a.d, hoyAntes = h && a.h < h[0];
      if (!hoyAntes) { do { d = (d + 1) % 7; } while (!HOR[d]); }
      txt = 'Cerrado · abrimos ' + (hoyAntes ? 'hoy' : (d === (a.d + 1) % 7 ? 'mañana' : 'el ' + DIAS[d])) + ' a las ' + HOR[d][0] + ' h';
    }
    el.querySelector('span').textContent = txt + '. Turnos online siempre.';
    var fila = a.d === 0 ? 2 : a.d === 6 ? 1 : 0;
    document.querySelectorAll('#horarios dt, #horarios dd').forEach(function (x, i) { x.classList.toggle('hoy', Math.floor(i / 2) === fila); });
  }
  estado(); setInterval(estado, 60000);

  // Botón flotante en el celular: se esconde cuando ya se ve el bloque de turnos.
  // También se esconde mientras se ven los botones de la portada, para no taparlos.
  var flot = $('.flotante'), mirar = [$('.portada .acciones'), $('#turnos')], vis = {};
  if ('IntersectionObserver' in window && flot) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { vis[mirar.indexOf(e.target)] = e.isIntersecting; });
      flot.classList.toggle('oculto', !!(vis[0] || vis[1]));
    }, { threshold: 0 });
    mirar.forEach(function (el) { if (el) io.observe(el); });
  }
  $('#anio').textContent = new Date().getFullYear();
})();
