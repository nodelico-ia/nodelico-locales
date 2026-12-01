/* Capri's · demo de Nodelico
   El menú y los precios son los públicos del local (1/12/2026). En la versión real salen de la planilla
   del local y se actualizan solos. Acá el pedido, la charla y los puntos son de ejemplo: no se guarda nada. */
(function () {
  'use strict';

  var LOCAL = {
    zona: 'America/Argentina/Buenos_Aires',
    // 0 = domingo. Minutos desde las 00:00. Martes cerrado.
    horarios: { 0: [1140, 1440], 1: [1140, 1440], 2: null, 3: [1140, 1440], 4: [1140, 1440], 5: [1140, 1440], 6: [1140, 1440] }
  };

  var DESC = {
    apple: 'Carne smash, queso, cebolla, manzana caramelizada y bacon.',
    capri: 'Carne smash, queso, cebolla, pepinillos y salsa Capri.',
    chili: 'Carne smash, queso, cebolla, mostaza y fried jalapeños.'
  };

  // Fotos reales: las mismas que el local usa hoy en su tienda online de Bistrosoft.
  var FOTOS = 'https://static.bistrosoft.com/images/5830/';
  function tres(base) { return { Simple: FOTOS + base + '%20simple.jpg', Doble: FOTOS + base + '%20doble.jpg', Triple: FOTOS + base + '%20triple.jpg' }; }
  var F = { capri: tres('Cheese'), apple: tres('Bacon'), chili: tres('Jalapen%CC%83o') };

  var MENU = [
    { cat: 'Burgers', items: [
      { n: 'Capri Cheeseburger', d: DESC.capri, f: F.capri, t: { Simple: 10500, Doble: 14000, Triple: 17500 } },
      { n: 'Apple Bacon Burger', d: DESC.apple, f: F.apple, t: { Simple: 12500, Doble: 16000, Triple: 19500 } },
      { n: 'Mustard Chili Burger', d: DESC.chili, f: F.chili, t: { Simple: 13500, Doble: 17000, Triple: 20500 } }
    ]},
    { cat: 'Veggie', items: [
      { n: 'Veggie Capri Cheeseburger', d: 'La Capri con medallón veggie.', f: F.capri, t: { Simple: 10500, Doble: 14000 }, v: 1 },
      { n: 'Veggie Apple Bacon Burger', d: 'La Apple Bacon con medallón veggie.', f: F.apple, t: { Simple: 12500, Doble: 16000 }, v: 1 },
      { n: 'Veggie Mustard Chili Burger', d: 'La Mustard Chili con medallón veggie.', f: F.chili, t: { Simple: 13500, Doble: 17000 }, v: 1 }
    ]},
    { cat: 'Sides', items: [
      { n: 'Capri Fries', d: 'Papas crisper, sazón de la casa y salsa Capri.', f: FOTOS + 'CAPRI%20BURGERS-4.jpg', p: 4500 },
      { n: 'Crinkle Fries', d: 'Papas onduladas, bien crocantes.', f: FOTOS + 'crinkle%20.jpg', p: 4500 },
      { n: 'Fried Jalapeños', d: 'Jalapeños fritos.', f: FOTOS + 'jalapen%CC%83os.jpg', p: 5500 }
    ]},
    { cat: 'Dips', items: [
      { n: 'Capri Dip', d: 'La salsa de la casa, para mojar.', f: FOTOS + 'capri%20dip.jpg', p: 3000 },
      { n: 'Capri Dip XL', d: 'Para compartir.', f: FOTOS + 'capri%20dip%20xl.jpg', p: 7000 }
    ]},
    { cat: 'Drinks', items: [
      { n: 'Coca Cola lata', p: 4500 }, { n: 'Coca Cola Zero lata', p: 4500 },
      { n: 'Sprite lata', p: 4500 }, { n: 'Sprite Zero lata', p: 4500 },
      { n: 'Agua mineral', p: 4500 }, { n: 'Agua con gas', p: 4500 },
      { n: 'Stella Artois', p: 6000 }, { n: 'Stella Artois sin alcohol', p: 6000 }
    ]}
  ];

  var $ = function (id) { return document.getElementById(id); };
  var plata = function (n) { return '$ ' + n.toLocaleString('es-AR'); };
  var DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function ahoraBA() {
    var partes = new Intl.DateTimeFormat('en-US', { timeZone: LOCAL.zona, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    var v = {}; partes.forEach(function (p) { v[p.type] = +p.value; });
    return new Date(v.year, v.month - 1, v.day, v.hour, v.minute);
  }
  function hhmm(min) { min = min % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }

  /* Abierto o cerrado */
  function estado() {
    var a = ahoraBA(), d = a.getDay(), m = a.getHours() * 60 + a.getMinutes();
    var hoy = LOCAL.horarios[d], caja = $('estado'), txt = caja.querySelector('span');
    if (hoy && m >= hoy[0] && m < hoy[1]) { caja.className = 'estado abierto'; txt.textContent = 'Abierto ahora · cierra a las ' + hhmm(hoy[1]); return; }
    if (hoy && m < hoy[0]) { caja.className = 'estado cerrado'; txt.textContent = 'Cerrado · abre hoy a las ' + hhmm(hoy[0]); return; }
    for (var i = 1; i <= 7; i++) {
      var dd = (d + i) % 7, h = LOCAL.horarios[dd];
      if (h) { caja.className = 'estado cerrado'; txt.textContent = 'Cerrado · abre ' + (i === 1 ? 'mañana' : 'el ' + DIAS[dd].toLowerCase()) + ' a las ' + hhmm(h[0]); return; }
    }
  }

  function horarios() {
    var hoy = ahoraBA().getDay(), ul = $('horarios');
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      var h = LOCAL.horarios[d], li = el('li', (d === hoy ? 'hoy ' : '') + (h ? '' : 'libre'));
      li.appendChild(el('span', '', DIAS[d] + (d === hoy ? ' (hoy)' : '')));
      li.appendChild(el('span', '', h ? hhmm(h[0]) + ' a ' + hhmm(h[1]) + ' h' : 'Cerrado'));
      ul.appendChild(li);
    });
  }

  /* Menú */
  var pedido = [];
  function pintarMenu(i) {
    var pest = $('pestanas'), lista = $('lista');
    pest.querySelectorAll('button').forEach(function (b, j) { b.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
    lista.innerHTML = '';
    MENU[i].items.forEach(function (it) {
      var card = el('article', 'plato');
      var tam = it.t ? Object.keys(it.t)[it.t.Doble ? 1 : 0] : null;
      var foto = null;
      if (it.f) {
        var marco = el('div', 'plato-foto');
        foto = el('img'); foto.alt = it.n; foto.loading = 'lazy'; foto.decoding = 'async';
        foto.src = typeof it.f === 'string' ? it.f : it.f[tam];
        foto.onerror = function () { marco.remove(); card.classList.remove('con-foto'); };
        marco.appendChild(foto); card.appendChild(marco); card.classList.add('con-foto');
      }
      card.appendChild(el('h3', '', it.n));
      if (it.t && window.Visor360) {
        var v = el('button', 'ver360'); v.type = 'button';
        v.setAttribute('aria-label', 'Ver ' + it.n + ' en 360°');
        v.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="9.5" ry="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.5v17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".55"/><path d="M18.6 15.4l2.4-.9-.6 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>360°</span>';
        v.onclick = function () { window.Visor360.abrir({ nombre: it.n, precios: it.t, tamano: tam, fotos: it.f, desc: it.d, alSumar: sumar }); };
        card.appendChild(v);
      }
      if (it.d) card.appendChild(el('p', '', it.d));
      if (it.v) { var e = el('span', 'etq', 'Veggie'); e.style.alignSelf = 'flex-start'; card.appendChild(e); }
      var precio = el('span', 'precio');
      if (it.t) {
        var grupo = el('div', 'tamanos'); grupo.setAttribute('role', 'group'); grupo.setAttribute('aria-label', 'Tamaño');
        Object.keys(it.t).forEach(function (k) {
          var b = el('button'); b.type = 'button';
          b.appendChild(document.createTextNode(k)); b.appendChild(el('small', '', plata(it.t[k])));
          b.setAttribute('aria-pressed', k === tam ? 'true' : 'false');
          b.onclick = function () {
            tam = k; grupo.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            precio.textContent = plata(it.t[k]);
            if (foto && it.f[k]) foto.src = it.f[k];
          };
          grupo.appendChild(b);
        });
        card.appendChild(grupo);
      }
      precio.textContent = plata(it.t ? it.t[tam] : it.p);
      var pie = el('div', 'plato-pie'), mas = el('button', 'sumar', '+');
      mas.type = 'button'; mas.setAttribute('aria-label', 'Sumar ' + it.n + ' al pedido');
      mas.onclick = function () { sumar(it.n + (tam ? ' ' + tam : ''), it.t ? it.t[tam] : it.p); mas.textContent = '✓'; setTimeout(function () { mas.textContent = '+'; }, 700); };
      pie.appendChild(precio); pie.appendChild(mas); card.appendChild(pie);
      lista.appendChild(card);
    });
  }
  function menu() {
    var pest = $('pestanas');
    MENU.forEach(function (c, i) { var b = el('button', '', c.cat); b.type = 'button'; b.setAttribute('role', 'tab'); b.onclick = function () { pintarMenu(i); }; pest.appendChild(b); });
    pintarMenu(0);
  }

  /* Pedido */
  function sumar(n, p) {
    var l = pedido.filter(function (x) { return x.n === n; })[0];
    if (l) l.c++; else pedido.push({ n: n, p: p, c: 1 });
    actualizar();
  }
  function totales() { return pedido.reduce(function (a, x) { a.c += x.c; a.t += x.c * x.p; return a; }, { c: 0, t: 0 }); }
  function actualizar() {
    var t = totales();
    $('cuenta-barra').textContent = t.c;
    $('flotante').hidden = t.c === 0;
    $('flotante-cant').textContent = t.c === 1 ? '1 cosa' : t.c + ' cosas';
    $('flotante-total').textContent = plata(t.t);
    if (!$('carrito').hidden) pintarCarrito();
  }
  function pintarCarrito() {
    var c = $('carrito-cuerpo'); c.innerHTML = '';
    if (!pedido.length) { c.appendChild(el('p', 'vacio', 'Todavía no sumaste nada. Elegí algo del menú.')); return; }
    pedido.forEach(function (x) {
      var li = el('div', 'linea'), d = el('div');
      d.appendChild(el('b', '', x.n)); d.appendChild(el('small', '', plata(x.p)));
      var cant = el('div', 'cant'), menos = el('button', '', '−'), mas = el('button', '', '+');
      menos.type = mas.type = 'button';
      menos.setAttribute('aria-label', 'Uno menos'); mas.setAttribute('aria-label', 'Uno más');
      menos.onclick = function () { x.c--; if (!x.c) pedido.splice(pedido.indexOf(x), 1); actualizar(); };
      mas.onclick = function () { x.c++; actualizar(); };
      cant.appendChild(menos); cant.appendChild(el('span', '', x.c)); cant.appendChild(mas);
      li.appendChild(d); li.appendChild(cant); c.appendChild(li);
    });
    var t = el('div', 'total'); t.appendChild(el('span', '', 'Total')); t.appendChild(el('span', '', plata(totales().t))); c.appendChild(t);
    var f = el('form', 'ficha'); f.noValidate = true;
    f.innerHTML = '<label>Nombre<input id="p-nombre" autocomplete="given-name" placeholder="A nombre de quién" required></label>' +
      '<label>WhatsApp<input id="p-tel" inputmode="tel" placeholder="Te avisamos cuando esté lista" required></label>' +
      '<label>¿Cuándo lo retirás?<select id="p-hora">' + horasRetiro() + '</select></label>' +
      '<label class="check"><input type="checkbox" id="p-acepto"> Quiero sumar puntos en Capri Lovers. Capri\'s guarda mi nombre y WhatsApp y puedo pedir la baja cuando quiera.</label>' +
      '<button class="boton" type="submit">Confirmar pedido</button><p class="error" id="p-error"></p>';
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!$('p-nombre').value.trim() || $('p-tel').value.replace(/\D/g, '').length < 8) { $('p-error').textContent = 'Poné tu nombre y un WhatsApp para avisarte.'; return; }
      var nombre = $('p-nombre').value.trim().split(' ')[0], total = totales().t, nro = 100 + Math.floor(Math.random() * 80), hora = $('p-hora').value;
      pedido = []; actualizar();
      c.innerHTML = '';
      var ok = el('div', 'listo');
      ok.appendChild(el('span', 'rotulo', 'Pedido confirmado'));
      ok.appendChild(el('p', 'numero-pedido', '#' + nro));
      ok.appendChild(el('p', '', 'Gracias, ' + nombre + '. ' + (hora === 'ya' ? 'Está listo en 10 a 15 minutos' : 'Lo tenemos listo para ' + hora) + ' y te avisamos por WhatsApp. Total ' + plata(total) + '.'));
      c.appendChild(ok);
      c.appendChild(el('p', 'nota', 'Esto es una demo y no se guardó nada. En la versión real, el pedido aparece al instante en la pantalla de la cocina y en el panel del dueño, y el aviso de "listo" sale solo.'));
    };
    c.appendChild(f);
    c.appendChild(el('p', 'nota', 'Pago en el local. Con la versión real se puede sumar el cobro con Mercado Pago.'));
  }
  // Horarios para retirar: ahora si está abierto, y cada 15 minutos dentro del horario del día (o del próximo día abierto).
  function horasRetiro() {
    var a = ahoraBA(), d = a.getDay(), m = a.getHours() * 60 + a.getMinutes(), h = LOCAL.horarios[d], ops = [], dia = 'hoy';
    if (h && m >= h[0] && m < h[1] - 15) ops.push('<option value="ya">Lo antes posible (10 a 15 min)</option>');
    if (!h || m >= h[1] - 30) { for (var i = 1; i <= 7; i++) { var dd = (d + i) % 7; if (LOCAL.horarios[dd]) { h = LOCAL.horarios[dd]; dia = i === 1 ? 'mañana' : 'el ' + DIAS[dd].toLowerCase(); m = 0; break; } } }
    for (var t = Math.max(h[0], Math.ceil((m + 30) / 15) * 15); t <= h[1] - 15; t += 15) { var x = dia + ' a las ' + hhmm(t); ops.push('<option>' + x + '</option>'); }
    return ops.join('');
  }
  function carrito(abrir) {
    $('carrito').hidden = !abrir;
    document.body.style.overflow = abrir ? 'hidden' : '';
    if (abrir) pintarCarrito();
  }

  /* Charla de WhatsApp */
  var GUION = [
    { s: 'Hoy' },
    { c: 'buenas! se puede dejar un pedido encargado para la noche?', h: '04:12' },
    { b: 'Hola! Sí, claro. Abrimos a las 19 y lo podés programar para retirar a la hora que quieras hasta las 00. Qué te preparamos?', h: '04:12' },
    { c: 'una apple bacon doble, unas capri fries y una coca. para las 20:30', h: '04:13' },
    { b: 'Buenísimo. Apple Bacon doble $16.000 + Capri Fries $4.500 + Coca Cola lata $4.500.\nTotal $25.000, para retirar hoy a las 20:30. A nombre de quién?', h: '04:13' },
    { c: 'martín', h: '04:14' },
    { b: 'Listo Martín, queda programado para las 20:30. Te escribo por acá cuando esté lista', h: '04:14' },
    { sys: 'Pedido programado · hoy 20:30 · $25.000' },
    { s: 'Más tarde' },
    { b: 'Martín, tu pedido ya está listo. Pasá por el mostrador de RETIRÁ ACÁ', h: '20:27' },
    { c: 'voy!! 🙌', h: '20:28' },
    { sys: 'Martín suma 1 punto en Capri Lovers · 4 de 7' }
  ];
  var corriendo = 0;
  function charla() {
    var id = ++corriendo, chat = $('chat'), i = 0;
    chat.innerHTML = '';
    var quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function poner(m) {
      var e;
      if (m.s) e = el('div', 'msj dia', m.s);
      else if (m.sys) e = el('div', 'msj sys', m.sys);
      else { e = el('div', 'msj ' + (m.c ? 'cli' : 'bot'), m.c || m.b); e.appendChild(el('time', '', m.h)); }
      chat.appendChild(e); chat.scrollTop = chat.scrollHeight;
    }
    if (quieto) { GUION.forEach(poner); return; }
    (function paso() {
      if (id !== corriendo || i >= GUION.length) { $('tel-estado').textContent = 'en línea'; return; }
      var m = GUION[i++];
      if (m.b) {
        $('tel-estado').textContent = 'escribiendo…';
        var e = el('div', 'escribe'); e.innerHTML = '<i></i><i></i><i></i>';
        chat.appendChild(e); chat.scrollTop = chat.scrollHeight;
        setTimeout(function () { if (id !== corriendo) return; e.remove(); $('tel-estado').textContent = 'en línea'; poner(m); setTimeout(paso, 900); }, 1300 + Math.min(m.b.length * 12, 1400));
      } else { poner(m); setTimeout(paso, m.c ? 1100 : 700); }
    })();
  }

  /* Capri Lovers */
  var visitas = 3;
  function tarjeta() {
    var s = $('sellos'); s.innerHTML = '';
    for (var i = 1; i <= 7; i++) {
      var c = el('span', 'sello' + (i <= visitas ? ' lleno' : '') + (i === 7 && visitas < 7 ? ' premio' : ''), i === 7 ? 'GRATIS' : String(i));
      if (i === 7) c.style.fontSize = '8px';
      s.appendChild(c);
    }
    var faltan = 7 - visitas;
    $('tarjeta-pie').textContent = faltan > 0 ? (faltan === 1 ? 'Te falta 1 visita para tu burger gratis.' : 'Te faltan ' + faltan + ' visitas para tu burger gratis.') : 'Tu próxima burger va por la casa.';
    $('sumar').textContent = visitas >= 7 ? 'Empezar de nuevo' : 'Sumar una visita';
  }

  /* Formulario de búsqueda de personal */
  function cv() {
    $('cv').onsubmit = function (e) {
      e.preventDefault();
      var ok = $('cv-nombre').value.trim() && $('cv-tel').value.replace(/\D/g, '').length >= 8;
      if (!ok) { $('cv-error').textContent = 'Completá tu nombre y un WhatsApp.'; return; }
      if (!$('cv-acepto').checked) { $('cv-error').textContent = 'Falta que aceptes el uso de tus datos.'; return; }
      $('cv-error').textContent = ''; $('cv-ok').hidden = false; this.reset();
    };
  }

  document.addEventListener('DOMContentLoaded', function () {
    estado(); setInterval(estado, 60000);
    horarios(); menu(); tarjeta(); cv();
    $('sumar').onclick = function () { visitas = visitas >= 7 ? 0 : visitas + 1; tarjeta(); };
    $('repetir').onclick = charla;
    document.querySelectorAll('[data-abrir-carrito]').forEach(function (b) { b.onclick = function () { carrito(true); }; });
    document.querySelectorAll('[data-cerrar-carrito]').forEach(function (b) { b.onclick = function () { carrito(false); }; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') carrito(false); });
    var visto = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es, o) { if (es[0].isIntersecting && !visto) { visto = true; charla(); o.disconnect(); } }, { threshold: .15 }).observe($('chat'));
    } else charla();
  });
})();
