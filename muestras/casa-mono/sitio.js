/* Casa Mono · vista previa de web (Nodelico)
   Carta real (carta.js). Horarios, ubicación de las mesas en el plano y ocupación son de ejemplo.
   Nada se envía: el pedido y la reserva se muestran como le llegarían al local. */
(function () {
  'use strict';

  var LOCAL = {
    zona: 'America/Argentina/Buenos_Aires',
    // Horario de ejemplo. 0 = domingo. Minutos desde las 00:00 (1440 = medianoche).
    horarios: { 0: [[720, 930], [1200, 1440]], 1: null, 2: [[720, 930], [1200, 1440]], 3: [[720, 930], [1200, 1440]], 4: [[720, 930], [1200, 1440]], 5: [[720, 930], [1200, 1440]], 6: [[720, 930], [1200, 1440]] },
    turnos: ['12:30', '13:00', '13:30', '14:00', '20:30', '21:00', '21:30', '22:00', '22:30'],
    mapa: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Calle 8 1265, 25 de Mayo, Buenos Aires')
  };

  // Las 12 mesas reales del local (lugares tal cual los pasó Casa Mono). Posición en el plano: de ejemplo.
  var MESAS = [
    { n: 1, l: 2, x: 80, y: 100, f: 'r' }, { n: 2, l: 4, x: 190, y: 100 }, { n: 3, l: 4, x: 300, y: 100 }, { n: 4, l: 6, x: 440, y: 100, w: 124 },
    { n: 5, l: 4, x: 80, y: 228 }, { n: 6, l: 4, x: 190, y: 228 }, { n: 7, l: 4, x: 300, y: 228 }, { n: 8, l: 6, x: 440, y: 228, w: 124 },
    { n: 9, l: 8, x: 125, y: 360, w: 180 }, { n: 10, l: 4, x: 285, y: 360 }, { n: 11, l: 4, x: 385, y: 360 }, { n: 12, l: 2, x: 478, y: 360, f: 'r' }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var plata = function (n) { return '$ ' + Math.round(n).toLocaleString('es-AR'); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function aviso(t) { var a = $('aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(aviso.t); aviso.t = setTimeout(function () { a.classList.remove('ver'); }, 1800); }

  // ── Hora en Argentina ──
  function ahoraAR() {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: LOCAL.zona, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), min: (+o.hour % 24) * 60 + (+o.minute) };
  }
  function hhmm(m) { m = m % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

  function estado() {
    var a = ahoraAR(), h = LOCAL.horarios[a.dia], el = $('estado'), txt = el.querySelector('span');
    var abierto = h && h.some(function (r) { return a.min >= r[0] && a.min < r[1]; });
    el.classList.toggle('abierto', !!abierto);
    if (abierto) {
      var r = h.filter(function (r) { return a.min >= r[0] && a.min < r[1]; })[0];
      txt.textContent = 'Abierto ahora · cocina hasta las ' + hhmm(r[1]) + ' h';
    } else {
      var prox = null;
      for (var i = 0; i < 8 && !prox; i++) {
        var d = (a.dia + i) % 7, hs = LOCAL.horarios[d];
        if (!hs) continue;
        for (var j = 0; j < hs.length; j++) if (i > 0 || hs[j][0] > a.min) { prox = { i: i, d: d, h: hs[j][0] }; break; }
      }
      txt.textContent = prox ? 'Cerrado · abrimos ' + (prox.i === 0 ? 'hoy' : prox.i === 1 ? 'mañana' : 'el ' + DIAS[prox.d]) + ' a las ' + hhmm(prox.h) + ' h' : 'Cerrado';
    }
    var hor = $('horario'), orden = [2, 3, 4, 5, 6, 0, 1];
    hor.innerHTML = orden.map(function (d) {
      var hs = LOCAL.horarios[d];
      var t = hs ? hs.map(function (r) { return hhmm(r[0]) + ' a ' + hhmm(r[1]); }).join(' y ') : 'Cerrado';
      return '<div class="' + (d === a.dia ? 'hoy' : '') + '"><span>' + DIAS[d].charAt(0).toUpperCase() + DIAS[d].slice(1) + '</span><span>' + t + '</span></div>';
    }).join('');
  }

  // ── Carta ──
  var C = window.CARTA_MONO || [], grupo = 'cocina', pedido = {};
  C.forEach(function (c, ci) { c.id = 'c' + ci; c.items = c.items.map(function (it, ii) { return { id: ci + '-' + ii, n: it[0], d: it[1], p: it[2], agotado: it[3] === 'agotado', cat: c.cat }; }); });
  var PORID = {}; C.forEach(function (c) { c.items.forEach(function (it) { PORID[it.id] = it; }); });

  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  function pintarCarta() {
    var q = norm($('buscar').value.trim());
    var cats = C.filter(function (c) { return q ? true : c.g === grupo; }).map(function (c) {
      var its = q ? c.items.filter(function (it) { return norm(it.n + ' ' + it.d + ' ' + c.cat).indexOf(q) >= 0; }) : c.items;
      return { c: c, its: its };
    }).filter(function (x) { return x.its.length; });
    $('cats').innerHTML = q ? '' : cats.map(function (x) { return '<a href="#' + x.c.id + '">' + esc(x.c.cat) + '</a>'; }).join('');
    $('carta-lista').innerHTML = cats.length ? cats.map(function (x) {
      return '<section class="cat" id="' + x.c.id + '"><h3>' + esc(x.c.cat) + '<small>' + x.its.length + '</small></h3><ul class="platos">' + x.its.map(function (it) {
        var cant = pedido[it.id] || 0;
        return '<li class="plato' + (it.agotado ? ' agotado' : '') + '"><b>' + esc(it.n) + (it.agotado ? '<span class="etq">Agotado</span>' : '') + '</b>' +
          (it.d ? '<span class="desc">' + esc(it.d) + '</span>' : '') +
          '<span class="precio">' + plata(it.p) + '</span>' +
          (it.agotado ? '<span></span>' : '<button type="button" class="mas' + (cant ? ' tiene' : '') + '" data-id="' + it.id + '" aria-label="Sumar ' + esc(it.n) + ' al pedido">' + (cant ? cant : '+') + '</button>') + '</li>';
      }).join('') + '</ul></section>';
    }).join('') : '<p class="sin-res">No encontramos eso en la carta. Probá con otra palabra.</p>';
    espiarCats();
  }

  var obs;
  function espiarCats() {
    if (obs) obs.disconnect();
    if (!('IntersectionObserver' in window)) return;
    obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var links = $('cats').querySelectorAll('a');
        links.forEach(function (a) {
          var on = a.getAttribute('href') === '#' + e.target.id;
          a.classList.toggle('activa', on);
          if (on && a.scrollIntoView) { var p = a.parentNode; p.scrollTo({ left: a.offsetLeft - 24, behavior: 'smooth' }); }
        });
      });
    }, { rootMargin: '-140px 0px -70% 0px' });
    document.querySelectorAll('.cat').forEach(function (s) { obs.observe(s); });
  }

  document.querySelectorAll('.grupos button').forEach(function (b) {
    b.addEventListener('click', function () {
      grupo = b.dataset.g; $('buscar').value = '';
      document.querySelectorAll('.grupos button').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      pintarCarta();
    });
  });
  $('buscar').addEventListener('input', pintarCarta);
  $('carta-lista').addEventListener('click', function (e) {
    var b = e.target.closest('.mas'); if (!b) return;
    var it = PORID[b.dataset.id];
    pedido[it.id] = (pedido[it.id] || 0) + 1;
    b.classList.add('tiene'); b.textContent = pedido[it.id];
    aviso(it.n + ' al pedido');
    resumen();
  });

  // ── Pedido ──
  function lineas() { return Object.keys(pedido).filter(function (k) { return pedido[k] > 0; }).map(function (k) { return { it: PORID[k], c: pedido[k] }; }); }
  function resumen() {
    var ls = lineas(), cant = ls.reduce(function (a, l) { return a + l.c; }, 0), tot = ls.reduce(function (a, l) { return a + l.c * l.it.p; }, 0);
    $('cuenta-barra').hidden = !cant; $('cuenta-barra').textContent = cant;
    var panelAbierto = !$('pedido').hidden;
    $('flotante').hidden = !cant || panelAbierto;
    $('flot-cant').textContent = cant + (cant === 1 ? ' plato' : ' platos');
    $('flot-total').textContent = plata(tot);
    $('ped-total').textContent = plata(tot);
    $('ped-vacio').hidden = !!cant; $('ped-form').hidden = !cant; $('ped-pie').hidden = !cant;
    $('ped-items').innerHTML = ls.map(function (l) {
      return '<li><span class="nom">' + esc(l.it.n) + (l.it.d ? '<small>' + esc(l.it.d) + '</small>' : '') + '</span><span class="sub">' + plata(l.c * l.it.p) + '</span>' +
        '<span class="cant"><button type="button" data-q="-1" data-id="' + l.it.id + '" aria-label="Uno menos">−</button><span>' + l.c + '</span><button type="button" data-q="1" data-id="' + l.it.id + '" aria-label="Uno más">+</button></span></li>';
    }).join('');
  }
  function abrir() { $('pedido').hidden = false; $('velo').hidden = false; $('ped-ok').hidden = true; $('ped-cuerpo').hidden = false; resumen(); document.body.style.overflow = 'hidden'; $('cerrar-pedido').focus(); }
  function cerrar() { $('pedido').hidden = true; $('velo').hidden = true; document.body.style.overflow = ''; resumen(); }
  $('abrir-pedido').addEventListener('click', abrir);
  $('flotante').addEventListener('click', abrir);
  $('cerrar-pedido').addEventListener('click', cerrar);
  $('velo').addEventListener('click', cerrar);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('pedido').hidden) cerrar(); });
  $('ped-items').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-q]'); if (!b) return;
    pedido[b.dataset.id] = Math.max(0, (pedido[b.dataset.id] || 0) + (+b.dataset.q));
    resumen(); pintarCarta();
  });
  document.querySelectorAll('input[name=modo]').forEach(function (r) { r.addEventListener('change', function () { $('lbl-dir').hidden = document.querySelector('input[name=modo]:checked').value !== 'Delivery'; }); });
  $('enviar-pedido').addEventListener('click', function () {
    var modo = document.querySelector('input[name=modo]:checked').value, nom = $('p-nombre').value.trim(), dir = $('p-dir').value.trim();
    if (!nom) { $('p-error').textContent = 'Falta tu nombre.'; return; }
    if (modo === 'Delivery' && !dir) { $('p-error').textContent = 'Falta la dirección para el delivery.'; return; }
    $('p-error').textContent = '';
    var ls = lineas(), tot = ls.reduce(function (a, l) { return a + l.c * l.it.p; }, 0);
    var msg = 'Hola Casa Mono! Quiero hacer un pedido para ' + modo.toLowerCase() + ':\n\n' +
      ls.map(function (l) { return l.c + ' × ' + l.it.n + (l.it.d && l.it.d.length < 40 ? ' (' + l.it.d + ')' : '') + ' · ' + plata(l.c * l.it.p); }).join('\n') +
      '\n\nTotal: ' + plata(tot) + '\nNombre: ' + nom + (modo === 'Delivery' ? '\nDirección: ' + dir : '\nLo paso a buscar por Calle 8 N° 1265') +
      '\nPago: ' + $('p-pago').value + ($('p-nota').value.trim() ? '\nAclaración: ' + $('p-nota').value.trim() : '');
    $('burbuja').textContent = msg;
    $('ped-cuerpo').hidden = true; $('ped-pie').hidden = true; $('ped-ok').hidden = false;
  });
  $('nuevo-pedido').addEventListener('click', function () { pedido = {}; $('p-nota').value = ''; pintarCarta(); $('ped-ok').hidden = true; $('ped-cuerpo').hidden = false; resumen(); });
  $('copiar-alias').addEventListener('click', function () {
    try { navigator.clipboard.writeText('casamono.mp').then(function () { aviso('Alias copiado'); }); } catch (e) { aviso('Alias: casamono.mp'); }
  });

  // ── Reservas con plano ──
  var R = { dia: null, hora: null, personas: 2, mesa: null };
  function fechasDisponibles() {
    var out = [], base = new Date(), a = ahoraAR();
    for (var i = 0; out.length < 7 && i < 14; i++) {
      var f = new Date(base.getTime() + i * 864e5), d = (a.dia + i) % 7;
      if (!LOCAL.horarios[d]) continue;
      out.push({ i: i, d: d, f: f });
    }
    return out;
  }
  function pintarDias() {
    var fs = fechasDisponibles();
    if (R.dia === null) R.dia = fs[0].i;
    $('dias').innerHTML = fs.map(function (x) {
      var lab = x.i === 0 ? 'Hoy' : x.i === 1 ? 'Mañana' : DIAS[x.d].slice(0, 3);
      return '<button type="button" data-i="' + x.i + '" aria-pressed="' + (R.dia === x.i) + '"><small>' + lab + '</small>' + x.f.getDate() + ' ' + MESES[x.f.getMonth()] + '</button>';
    }).join('');
  }
  function pintarHoras() {
    var a = ahoraAR();
    var hs = LOCAL.turnos.filter(function (t) { if (R.dia !== 0) return true; var p = t.split(':'); return (+p[0]) * 60 + (+p[1]) > a.min + 30; });
    if (!hs.length) { R.dia = fechasDisponibles()[1].i; pintarDias(); return pintarHoras(); }
    if (hs.indexOf(R.hora) < 0) R.hora = hs.indexOf('21:00') >= 0 ? '21:00' : hs[0];
    $('horas').innerHTML = hs.map(function (t) { return '<button type="button" data-h="' + t + '" aria-pressed="' + (R.hora === t) + '">' + t + '</button>'; }).join('');
  }
  // Ocupación de ejemplo, fija para cada día y hora (para que no cambie al tocar).
  function ocupadas() {
    var s = R.dia * 31 + LOCAL.turnos.indexOf(R.hora) * 7 + 3, o = {};
    var cuantas = 3 + (s % 3);
    for (var k = 0; k < cuantas; k++) { s = (s * 9301 + 49297) % 233280; o[1 + (s % 12)] = true; }
    return o;
  }
  function silla(x, y, w, h) { return '<rect class="silla" x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '" rx="4"/>'; }
  function pintarPlano() {
    var oc = ocupadas();
    if (R.mesa && (oc[R.mesa] || MESAS[R.mesa - 1].l < R.personas)) R.mesa = null;
    var svg = '<rect class="zona" x="16" y="14" width="608" height="26" rx="8"/><text class="zona-txt" x="320" y="31" text-anchor="middle">Ventana a la calle</text>' +
      '<rect class="zona" x="548" y="168" width="76" height="288" rx="10"/><text class="zona-txt" x="586" y="318" text-anchor="middle" transform="rotate(-90 586 318)">Barra · cocina</text>' +
      '<text class="zona-txt" x="24" y="458">Entrada ↓</text>';
    MESAS.forEach(function (m) {
      var w = m.w || 72, h = m.f === 'r' ? 56 : 62, cl = 'mesa', sillas = '';
      if (oc[m.n]) cl += ' ocupada'; else if (m.l < R.personas) cl += ' chica';
      if (R.mesa === m.n) cl += ' sel';
      if (m.f === 'r') {
        sillas = silla(m.x - 40, m.y, 12, 24) + silla(m.x + 40, m.y, 12, 24);
      } else {
        var porLado = Math.min(m.l / 2, Math.max(1, Math.round(w / 48)));
        var extremos = (m.l - porLado * 2) / 2;
        for (var i = 0; i < porLado; i++) {
          var sx = m.x - w / 2 + (w / porLado) * (i + .5);
          sillas += silla(sx, m.y - h / 2 - 10, 26, 10) + silla(sx, m.y + h / 2 + 10, 26, 10);
        }
        if (extremos >= 1) sillas += silla(m.x - w / 2 - 10, m.y, 10, 26) + silla(m.x + w / 2 + 10, m.y, 10, 26);
      }
      var tabla = m.f === 'r' ? '<circle class="tabla" cx="' + m.x + '" cy="' + m.y + '" r="28"/>' : '<rect class="tabla" x="' + (m.x - w / 2) + '" y="' + (m.y - h / 2) + '" width="' + w + '" height="' + h + '" rx="10"/>';
      var est = oc[m.n] ? 'ocupada' : m.l < R.personas ? 'no entran ' + R.personas : 'libre';
      svg += '<g class="' + cl + '" data-n="' + m.n + '" tabindex="' + (cl === 'mesa' || cl === 'mesa sel' ? 0 : -1) + '" role="button" aria-label="Mesa ' + m.n + ', ' + m.l + ' lugares, ' + est + '">' + sillas + tabla +
        '<text x="' + m.x + '" y="' + (m.y + 2) + '" text-anchor="middle">' + m.n + '</text><text class="lug" x="' + m.x + '" y="' + (m.y + 17) + '" text-anchor="middle">' + m.l + ' lug.</text></g>';
    });
    $('plano').innerHTML = svg;
    var el = $('elegida');
    if (R.mesa) { var M = MESAS[R.mesa - 1]; el.className = 'elegida ok'; el.innerHTML = '<b>Mesa ' + M.n + '</b> · ' + M.l + ' lugares · ' + R.personas + (R.personas === 1 ? ' persona' : ' personas'); }
    else {
      var libres = MESAS.filter(function (m) { return !oc[m.n] && m.l >= R.personas; }).length;
      el.className = 'elegida';
      el.textContent = libres ? 'Hay ' + libres + (libres === 1 ? ' mesa libre' : ' mesas libres') + ' para ' + R.personas + '. Tocá la que quieras en el plano.' : 'No quedan mesas para ' + R.personas + ' a esa hora. Probá otro horario.';
    }
  }
  function elegirMesa(n) {
    var oc = ocupadas(), m = MESAS[n - 1];
    if (oc[n]) return aviso('La mesa ' + n + ' ya está reservada a esa hora');
    if (m.l < R.personas) return aviso('La mesa ' + n + ' es para ' + m.l);
    R.mesa = n; pintarPlano();
  }
  $('plano').addEventListener('click', function (e) { var g = e.target.closest('.mesa'); if (g) elegirMesa(+g.dataset.n); });
  $('plano').addEventListener('keydown', function (e) { var g = e.target.closest('.mesa'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); elegirMesa(+g.dataset.n); } });
  $('dias').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; R.dia = +b.dataset.i; pintarDias(); pintarHoras(); pintarPlano(); });
  $('horas').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; R.hora = b.dataset.h; pintarHoras(); pintarPlano(); });
  $('menos').addEventListener('click', function () { R.personas = Math.max(1, R.personas - 1); $('personas').textContent = R.personas; pintarPlano(); });
  $('mas').addEventListener('click', function () { if (R.personas >= 8) return aviso('Para más de 8, escribinos y juntamos mesas'); R.personas++; $('personas').textContent = R.personas; pintarPlano(); });
  $('ficha').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('r-error');
    if (!R.mesa) { err.textContent = 'Elegí una mesa libre en el plano.'; return; }
    if (!$('r-nombre').value.trim()) { err.textContent = 'Falta el nombre.'; return; }
    if ($('r-tel').value.replace(/\D/g, '').length < 8) { err.textContent = 'Revisá el WhatsApp.'; return; }
    if (!$('r-acepto').checked) { err.textContent = 'Falta aceptar el uso de tus datos para la reserva.'; return; }
    err.textContent = '';
    var f = new Date(Date.now() + R.dia * 864e5), d = (ahoraAR().dia + R.dia) % 7;
    $('conf-texto').textContent = $('r-nombre').value.trim() + ', te esperamos el ' + DIAS[d] + ' ' + f.getDate() + ' de ' + MESES[f.getMonth()] + ' a las ' + R.hora + ' h en la mesa ' + R.mesa + ' (' + R.personas + (R.personas === 1 ? ' persona' : ' personas') + ').';
    $('ficha').closest('.res-in').hidden = true; $('confirmada').hidden = false;
    $('confirmada').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('otra').addEventListener('click', function () { $('confirmada').hidden = true; document.querySelector('.res-in').hidden = false; R.mesa = null; pintarPlano(); });

  $('mapa').href = LOCAL.mapa;

  estado(); setInterval(estado, 60000);
  pintarCarta(); resumen();
  pintarDias(); pintarHoras(); pintarPlano();
})();
