/* Cruzzolin · demo de Nodelico
   Productos, fotos y precios de referencia: tienda online pública de Cruzzolin al 2/12/2026 (IVA incluido).
   En la versión real salen del sistema del local y se actualizan solos. Acá el pedido, las charlas,
   el seguimiento y la cotización son de ejemplo: no se guarda ni se envía nada. */
(function () {
  'use strict';

  var LOCAL = {
    zona: 'America/Argentina/Buenos_Aires',
    // 0 = domingo. Minutos desde las 00:00.
    horarios: { 0: null, 1: [480, 1020], 2: [480, 1020], 3: [480, 1020], 4: [480, 1020], 5: [480, 1020], 6: [510, 780] }
  };

  var IMG = 'https://tienda.cruzzolin.com.ar/wp-content/uploads/';
  function P(n, marca, p, f, desde) { return { n: n, m: marca, p: p, f: IMG + f, d: !!desde }; }

  var CATALOGO = [
    { cat: 'Cables', items: [
      P('Cable unipolar 2,5 mm · rollo 100 m', 'IMSA', 103414, '2021/05/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-_1__1.webp', 1),
      P('Cable unipolar 4 mm', 'IMSA', 1748, '2024/10/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-_3_.webp', 1),
      P('Cable unipolar 6 mm', 'IMSA', 2535, '2024/10/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-_4_.webp', 1),
      P('Cable subterráneo Sintenax · por metro', 'Prysmian', 2420, '2021/05/interruptores.jeluz-2-13.png', 1),
      P('Cable subterráneo Payton · por metro', 'IMSA', 2350, '2021/05/interruptores.jeluz-2-15.png', 1),
      P('Cable preensamblado Cu 4 x (4-10 mm)', 'IMSA', 8024, '2021/05/interruptores.jeluz-9-1.png', 1),
      P('Cable blindado', 'Marlew', 1435, '2021/08/interruptores.jeluz-16.png', 1),
      P('Cable vaina plana 2 x (0,75-1,5 mm)', 'Derluz', 459, '2021/08/interruptores.jeluz-5.png', 1)
    ]},
    { cat: 'Protección', items: [
      P('Térmica 4,5 kA', 'ABB', 8054, '2021/05/174.png', 1),
      P('Térmica Easy9 4,5 kA', 'Schneider', 8349, '2021/05/179.png', 1),
      P('Térmica 4,5 kA curva C', 'Siemens', 9385, '2021/08/187.png', 1),
      P('Térmica iK60 curva C', 'Schneider', 12624, '2021/05/200.png', 1),
      P('Térmica 6 kA', 'Steck', 8392, '2023/05/215.png', 1),
      P('Térmica 3 kA', 'Sica', 3637, '2021/05/163.png', 1),
      P('Disyuntor diferencial', 'ABB', 67067, '2021/05/171.png', 1),
      P('Disyuntor diferencial', 'Sica', 35065, '2021/05/168.png', 1)
    ]},
    { cat: 'Llaves y tomas', items: [
      P('Módulo tomacorriente Línea Roda', 'Schneider', 1469, '2021/05/bloque-de-conacto-steck-LED-STECK-8.png', 1),
      P('Tapa rectangular Línea Roda', 'Schneider', 655, '2023/06/bloque-de-conacto-steck-LED-STECK-3.png', 1),
      P('Módulo tomacorriente', 'Cambre', 2180, '2021/05/IMAGENES-PARA-TIENDA-ONLINE-500X500-2-1.png', 1),
      P('Bastidor', 'Cambre', 683, '2021/05/BASTIDOR-CAMBRE-7.png', 1),
      P('Bastidor', 'Jeluz', 403, '2021/05/15080.jpg', 1),
      P('Tapa para bastidor', 'Kalop', 755, '2021/05/tapas.kalop-2.png', 1)
    ]},
    { cat: 'Iluminación', items: [
      P('Lámpara LED E27 bulbo 10 W', 'Signify', 1427, '2024/01/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-21.png', 1),
      P('Lámpara LED E27 bulbo 7 W', 'Ledvance', 904, '2021/05/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-19.png', 1),
      P('Lámpara LED GU10 7 W', 'Macroled', 1968, '2021/05/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-14.png', 1),
      P('Tubo LED 16 W 1200 mm', 'Ledvance', 2265, '2021/05/90x90x55-3-1.png', 1),
      P('Spot de embutir para dicroica', 'San Lorenzo', 4030, '2024/03/90x90x55-2.png', 1),
      P('Lámpara LED GU10 7 W', 'Multiled', 1025, '2022/01/WEB-TIENDA-ONLINE-IMAGENES-PRODUCTOS-12.png', 1)
    ]},
    { cat: 'Caños y cajas', items: [
      P('Cablecanal blanco con adhesivo Dexson', 'Schneider', 1674, '2021/05/09.-0597809.png', 1),
      P('Curva a 90° de PVC', 'Genrod', 380, '2021/05/5-4.png', 1),
      P('Caja de embutir rectangular PVC', 'Genrod', 452, '2021/05/11-4.png', 1),
      P('Conector de PVC', 'Genrod', 170, '2021/05/6-3.png', 1),
      P('Grampa para caño PVC', 'Genrod', 172, '2021/05/7-3.png', 1),
      P('Grampa para caños', 'Milano', 161, '2021/05/3-14.png', 1)
    ]},
    { cat: 'Medición', items: [
      P('Multímetro digital Fluke 106', 'Fluke', 272356, '2021/05/106-1.png'),
      P('Multímetro digital autorrango', 'Gralf', 68354, '2022/02/tester-digital-autorango-91b.png'),
      P('Medidor trifásico de consumo', 'Gralf', 199903, '2022/02/tester-digital-autorango-91b-3.png'),
      P('Protector de tensión configurable', 'Gralf', 86190, '2022/02/protectordetension.schneider.png'),
      P('Protector de tensión enchufable', 'Gralf', 18145, '2022/02/tester-digital-autorango-91b-2-1.png'),
      P('Voltímetro modular trifásico', 'Gralf', 47330, '2023/02/25GF-500VR3.png')
    ]}
  ];

  /* Charlas de ejemplo. q = cliente, b = asistente, s = separador, a = adjunto del cliente. */
  var ESCENAS = [
    { t: 'Precio y stock', d: 'Un instalador pregunta precio y stock a las 7:40, antes de que abra el local. Se lleva el pedido armado a las 8:30.', h: '07:40', m: [
      { q: 'Buen día! Tienen cable unipolar 2,5 IMSA? Necesito 2 rollos de 100 y un disyuntor Schneider' },
      { b: '¡Buen día! Sí, hay stock de los dos.\n• Cable unipolar 2,5 mm IMSA, rollo 100 m: $ 103.414 c/u\n• Disyuntor Easy9 Schneider 2x25 30 mA: desde $ 68.364\nTotal aprox. $ 275.192 con IVA. ¿Te lo dejo armado para retirar? Tengo lugar 8:30 o 9:00.' },
      { q: '8:30 dale. A nombre de Martín' },
      { b: 'Listo, Martín. Pedido C-2481 para retirar hoy a las 8:30. Te aviso por acá cuando esté armado y pasás directo por el mostrador 2, sin sacar número.' },
      { s: '8:12' },
      { b: 'Martín, tu pedido C-2481 ya está listo en el mostrador 2. ¡Te esperamos!' }
    ]},
    { t: 'Cotización de obra', d: 'Una constructora manda la lista a las 21:40. El asistente la ordena y la pasa al comercial de obra; a las 48 h hace el seguimiento solo.', h: '21:40', m: [
      { q: 'Hola, necesito cotizar esto para una obra en Ituzaingó' },
      { a: 'lista_materiales_obra.pdf · 38 ítems' },
      { b: '¡Hola! Recibí la lista: 38 ítems entre cables, tableros, cañería y luminarias. Se la paso al comercial de obra y mañana antes de las 10 te llega la cotización por acá. ¿A nombre de qué empresa y CUIT la hacemos?' },
      { q: 'Constructora Ficticia SRL, 30-00000000-0' },
      { b: 'Anotado. Tu número de cotización es Q-1093. Si querés agregar algo, mandalo por acá y lo suma.' },
      { s: '48 horas después' },
      { b: 'Hola Laura, ¿pudiste ver la cotización Q-1093? Si querés cambiar cantidades o pasar a otra marca la ajustamos. El precio se mantiene hasta el viernes.' }
    ]},
    { t: '¿Dónde está mi pedido?', d: 'El cliente pregunta por un envío. El asistente lo consulta y responde con el estado real, sin pasar por un vendedor.', h: '11:05', m: [
      { q: 'Hola, compré online ayer, pedido 18822. ¿Cuándo llega?' },
      { b: 'Hola, Sofía. Tu pedido 18822 salió hoy a las 9:40 en el reparto Moreno · Merlo. Llega entre las 13 y las 16 h.' },
      { b: 'Te aviso por acá cuando el chofer esté a dos paradas.' },
      { q: 'Genial, gracias!' },
      { s: '14:20' },
      { b: 'Sofía, el reparto está a dos paradas de tu casa. Llega en unos 20 minutos.' }
    ]},
    { t: 'Reclamo', d: 'Si hay un reclamo, enojo o algo fuera de regla, el asistente no discute: abre un caso y lo deriva a una persona del equipo con la información completa.', h: '16:10', m: [
      { q: 'Me llegaron 4 cajas y pagué 5. Es la segunda vez que pasa' },
      { b: 'Perdón, Julio, tenés razón en reclamar. Para no hacerte esperar, ¿me mandás una foto del remito?' },
      { a: 'foto_remito.jpg' },
      { b: 'Gracias. Abrí el caso R-207 con la foto y tu pedido. Ya lo tiene Atención al cliente: una persona del equipo te escribe hoy antes de las 17 h con la solución.' },
      { s: 'Aviso interno al encargado' },
      { b: '⚠ Reclamo R-207 · Julio · faltante en entrega (pagó 5 cajas, recibió 4). Cliente molesto, segunda vez. Respuesta prometida: hoy antes de las 17 h.', interno: 1 }
    ]}
  ];

  var $ = function (id) { return document.getElementById(id); };
  var plata = function (n) { return '$ ' + Math.round(n).toLocaleString('es-AR'); };
  var DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function ahoraBA() {
    var partes = new Intl.DateTimeFormat('en-US', { timeZone: LOCAL.zona, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    var v = {}; partes.forEach(function (p) { v[p.type] = +p.value; });
    return new Date(v.year, v.month - 1, v.day, v.hour, v.minute);
  }
  function hhmm(min) { min = ((min % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }

  /* Abierto o cerrado */
  function estado() {
    var a = ahoraBA(), d = a.getDay(), m = a.getHours() * 60 + a.getMinutes();
    var hoy = LOCAL.horarios[d], caja = $('estado'), txt = caja.querySelector('span');
    if (hoy && m >= hoy[0] && m < hoy[1]) { caja.className = 'estado abierto'; txt.textContent = 'Abierto ahora · cierra a las ' + hhmm(hoy[1]) + ' · el WhatsApp atiende siempre'; return; }
    if (hoy && m < hoy[0]) { caja.className = 'estado cerrado'; txt.textContent = 'Abre hoy a las ' + hhmm(hoy[0]) + ' · el WhatsApp ya te atiende'; return; }
    for (var i = 1; i <= 7; i++) {
      var dd = (d + i) % 7, h = LOCAL.horarios[dd];
      if (h) { caja.className = 'estado cerrado'; txt.textContent = 'Abre ' + (i === 1 ? 'mañana' : 'el ' + DIAS[dd].toLowerCase()) + ' a las ' + hhmm(h[0]) + ' · el WhatsApp ya te atiende'; return; }
    }
  }

  function horarios() {
    var hoy = ahoraBA().getDay(), ul = $('horarios');
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      var h = LOCAL.horarios[d], li = el('li', (d === hoy ? 'hoy ' : '') + (h ? '' : 'libre'));
      li.appendChild(el('span', '', DIAS[d] + (d === hoy ? ' (hoy)' : '')));
      li.appendChild(el('b', '', h ? hhmm(h[0]) + ' a ' + hhmm(h[1]) : 'Cerrado'));
      ul.appendChild(li);
    });
  }

  /* Catálogo */
  var catActual = 0;
  function tarjeta(it) {
    var card = el('article', 'producto');
    var marco = el('div', 'foto');
    var img = new Image(); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = it.f;
    img.onerror = function () { marco.classList.add('sin-foto'); img.remove(); };
    marco.appendChild(img); card.appendChild(marco);
    var cuerpo = el('div', 'cuerpo');
    cuerpo.appendChild(el('span', 'marca-prod', it.m));
    cuerpo.appendChild(el('h3', '', it.n));
    var pie = el('div', 'pie-prod');
    var precio = el('p', 'precio');
    if (it.d) precio.appendChild(el('small', '', 'desde '));
    precio.appendChild(document.createTextNode(plata(it.p)));
    pie.appendChild(precio);
    var mas = el('button', 'mas', 'Sumar'); mas.type = 'button'; mas.setAttribute('aria-label', 'Sumar ' + it.n + ' ' + it.m + ' al pedido');
    mas.onclick = function () { sumar(it); mas.textContent = 'Sumado ✓'; mas.classList.add('hecho'); setTimeout(function () { mas.textContent = 'Sumar'; mas.classList.remove('hecho'); }, 900); };
    pie.appendChild(mas);
    cuerpo.appendChild(el('p', 'stock', 'En stock'));
    cuerpo.appendChild(pie);
    card.appendChild(cuerpo);
    return card;
  }
  function pintar() {
    var q = $('buscar').value.trim().toLowerCase(), g = $('grilla'), lista = [];
    g.innerHTML = '';
    var pest = $('pestanas');
    pest.classList.toggle('apagadas', !!q);
    pest.querySelectorAll('button').forEach(function (b, j) { b.setAttribute('aria-selected', !q && j === catActual ? 'true' : 'false'); });
    if (q) {
      var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }, nq = norm(q);
      CATALOGO.forEach(function (c) { c.items.forEach(function (it) { if (norm(it.n + ' ' + it.m + ' ' + c.cat).indexOf(nq) >= 0) lista.push(it); }); });
      if (!lista.length) {
        var vacio = el('div', 'vacio');
        vacio.appendChild(el('b', '', 'No está en esta muestra.'));
        vacio.appendChild(el('span', '', 'En la versión real el WhatsApp busca entre los 40.000 artículos y, si no hay, ofrece una alternativa o lo pasa a un vendedor.'));
        g.appendChild(vacio); return;
      }
    } else lista = CATALOGO[catActual].items;
    lista.forEach(function (it) { g.appendChild(tarjeta(it)); });
  }
  function catalogo() {
    var pest = $('pestanas');
    CATALOGO.forEach(function (c, i) {
      var b = el('button', '', c.cat); b.type = 'button'; b.setAttribute('role', 'tab');
      b.onclick = function () { $('buscar').value = ''; catActual = i; pintar(); };
      pest.appendChild(b);
    });
    $('buscar').addEventListener('input', pintar);
    pintar();
  }

  /* Pedido */
  var pedido = [];
  function clave(it) { return it.n + ' · ' + it.m; }
  function sumar(it) {
    var l = pedido.filter(function (x) { return x.k === clave(it); })[0];
    if (l) l.c++; else pedido.push({ k: clave(it), n: it.n, m: it.m, p: it.p, d: it.d, c: 1 });
    actualizar();
  }
  function totales() { return pedido.reduce(function (a, x) { a.c += x.c; a.t += x.c * x.p; return a; }, { c: 0, t: 0 }); }
  function actualizar(sinPintar) {
    var t = totales();
    $('cuenta-barra').textContent = t.c;
    $('flotante-cant').textContent = t.c;
    $('flotante-total').textContent = plata(t.t);
    $('flotante').hidden = !t.c || !$('carrito').hidden;
    if (!$('carrito').hidden && !sinPintar) pintarCarrito();
  }

  function franjas() {
    // Próximas franjas de 30 min, al menos 45 min después de ahora, dentro del horario.
    var a = ahoraBA(), out = [];
    for (var i = 0; i < 8 && out.length < 6; i++) {
      var dia = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i), h = LOCAL.horarios[dia.getDay()];
      if (!h) continue;
      var desde = h[0];
      if (i === 0) desde = Math.max(h[0], Math.ceil((a.getHours() * 60 + a.getMinutes() + 45) / 30) * 30);
      for (var m = desde; m + 30 <= h[1] && out.length < 6; m += 30) {
        out.push({ etiqueta: (i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : DIAS[dia.getDay()]) + ' ' + hhmm(m), dia: i });
      }
    }
    return out;
  }

  function pintarCarrito() {
    var c = $('carrito-cuerpo'); c.innerHTML = '';
    if (!pedido.length) {
      c.appendChild(el('p', 'vacio-carrito', 'Todavía no sumaste nada. Elegí productos del catálogo.'));
      return;
    }
    var ul = el('ul', 'items');
    pedido.forEach(function (x) {
      var li = el('li');
      var txt = el('div', 'item-txt'); txt.appendChild(el('b', '', x.n)); txt.appendChild(el('small', '', x.m + ' · ' + (x.d ? 'desde ' : '') + plata(x.p)));
      li.appendChild(txt);
      var cant = el('div', 'cant');
      var menos = el('button', '', '−'); menos.type = 'button'; menos.setAttribute('aria-label', 'Uno menos');
      var mas = el('button', '', '+'); mas.type = 'button'; mas.setAttribute('aria-label', 'Uno más');
      menos.onclick = function () { x.c--; if (!x.c) pedido.splice(pedido.indexOf(x), 1); actualizar(); };
      mas.onclick = function () { x.c++; actualizar(); };
      cant.appendChild(menos); cant.appendChild(el('span', '', String(x.c))); cant.appendChild(mas);
      li.appendChild(cant);
      ul.appendChild(li);
    });
    c.appendChild(ul);
    var t = totales();
    var tot = el('p', 'total'); tot.appendChild(el('span', '', 'Total aproximado')); tot.appendChild(el('b', '', plata(t.t)));
    c.appendChild(tot);

    var f = el('form', 'ficha ficha-carrito'); f.noValidate = true;
    f.innerHTML =
      '<fieldset class="modo"><legend>¿Cómo lo querés?</legend>' +
      '<label><input type="radio" name="modo" value="retiro" checked> Retiro en mostrador</label>' +
      '<label><input type="radio" name="modo" value="envio"> Envío a obra o domicilio</label></fieldset>' +
      '<div id="c-retiro"><p class="rotulo">Horario de retiro</p><div class="franjas" id="c-franjas"></div></div>' +
      '<label id="c-envio" hidden>Localidad<input id="c-loc" placeholder="Ej.: Moreno"></label>' +
      '<label>Nombre<input id="c-nombre" autocomplete="name" placeholder="Nombre y apellido"></label>' +
      '<label>WhatsApp<input id="c-tel" inputmode="tel" placeholder="11 5555 5555"></label>' +
      '<label>Cortes de cable u observaciones<input id="c-obs" placeholder="Ej.: el 4 mm en 3 tramos de 15 m"></label>' +
      '<button class="boton boton-amarillo" type="submit">Confirmar pedido de prueba</button>' +
      '<p class="error" id="c-error" role="alert"></p>';
    c.appendChild(f);
    var fr = $('c-franjas'), elegida = null;
    franjas().forEach(function (x, i) {
      var b = el('button', '', x.etiqueta); b.type = 'button'; b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      if (i === 0) elegida = x.etiqueta;
      b.onclick = function () { elegida = x.etiqueta; fr.querySelectorAll('button').forEach(function (y) { y.setAttribute('aria-pressed', y === b ? 'true' : 'false'); }); };
      fr.appendChild(b);
    });
    f.querySelectorAll('input[name=modo]').forEach(function (r) {
      r.onchange = function () { var env = f.modo.value === 'envio'; $('c-retiro').hidden = env; $('c-envio').hidden = !env; };
    });
    f.onsubmit = function (e) {
      e.preventDefault();
      var env = f.modo.value === 'envio', nom = $('c-nombre').value.trim(), tel = $('c-tel').value.replace(/\D/g, '');
      if (!nom || tel.length < 8) { $('c-error').textContent = 'Poné tu nombre y un WhatsApp para avisarte.'; return; }
      if (env && !$('c-loc').value.trim()) { $('c-error').textContent = 'Decinos a qué localidad lo enviamos.'; return; }
      var num = 'C-' + (2400 + Math.floor(Math.random() * 500));
      c.innerHTML = '';
      var ok = el('div', 'confirmado');
      ok.appendChild(el('span', 'sello', '✓'));
      ok.appendChild(el('h4', '', 'Pedido ' + num + ' recibido'));
      ok.appendChild(el('p', '', env
        ? 'Te escribimos por WhatsApp con el costo de envío a ' + $('c-loc').value.trim() + ' y el día de entrega.'
        : 'Te lo dejamos armado para ' + elegida.toLowerCase() + '. Te avisamos por WhatsApp apenas esté listo, con el número de mostrador.'));
      ok.appendChild(el('p', 'aclara', 'Esto es una demo: no se guardó ni se envió nada.'));
      c.appendChild(ok);
      pedido = []; actualizar(true);
    };
  }
  function carrito(abrir) {
    $('carrito').hidden = !abrir;
    document.body.classList.toggle('sin-scroll', abrir);
    if (abrir) { pintarCarrito(); setTimeout(function () { var x = document.querySelector('.carrito .cerrar'); if (x) x.focus(); }, 50); }
    actualizar();
  }

  /* Seguimiento */
  function seguimiento() {
    $('seg-form').onsubmit = function (e) {
      e.preventDefault();
      var n = $('seg-num').value.replace(/\D/g, '') || '18822', ol = $('linea'), a = ahoraBA();
      ol.innerHTML = ''; ol.hidden = false;
      var pasos = [
        ['Pedido recibido', 'Ayer 17:52 · web'],
        ['Armado y controlado', 'Hoy 8:15 · depósito'],
        ['En camino', 'Hoy 9:40 · reparto Moreno · Merlo'],
        ['Entregado', 'Entre 13 y 16 h']
      ];
      var cab = el('li', 'cab-linea'); cab.appendChild(el('b', '', 'Pedido ' + n)); cab.appendChild(el('span', '', 'Actualizado ' + hhmm(a.getHours() * 60 + a.getMinutes())));
      ol.appendChild(cab);
      pasos.forEach(function (p, i) {
        var li = el('li', i < 2 ? 'hecho' : i === 2 ? 'ahora' : '');
        li.appendChild(el('b', '', p[0])); li.appendChild(el('span', '', p[1]));
        ol.appendChild(li);
      });
    };
  }

  /* Cotización */
  function cotizacion() {
    $('cot').onsubmit = function (e) {
      e.preventDefault();
      var nom = $('cot-nombre').value.trim(), tel = $('cot-tel').value.replace(/\D/g, ''), lista = $('cot-lista').value.trim();
      var err = $('cot-error');
      if (!nom) { err.textContent = 'Poné tu nombre o el de la empresa.'; return; }
      if (tel.length < 8) { err.textContent = 'Poné un WhatsApp para mandarte la cotización.'; return; }
      if (!lista) { err.textContent = 'Pegá la lista de materiales.'; return; }
      if (!$('cot-acepto').checked) { err.textContent = 'Necesitamos tu OK para guardar los datos.'; return; }
      err.textContent = '';
      var renglones = lista.split(/\n+/).filter(function (x) { return x.trim(); }).length;
      var ok = $('cot-ok'); ok.innerHTML = ''; ok.hidden = false;
      ok.appendChild(el('b', '', 'Cotización Q-' + (1000 + Math.floor(Math.random() * 900)) + ' · ' + renglones + (renglones === 1 ? ' ítem' : ' ítems')));
      ok.appendChild(el('span', '', 'Pasa al comercial que atiende a ' + $('cot-tipo').selectedOptions[0].textContent.toLowerCase().replace(/^particular$/, 'particulares') + '. Te avisamos por WhatsApp cuando esté lista y, si en 48 h no la viste, te escribimos para ajustarla. Demo: no se guardó nada.'));
    };
  }

  /* Charlas */
  var corriendo = 0, escenaActual = 0;
  function charla(i) {
    escenaActual = i;
    var esc = ESCENAS[i], id = ++corriendo, chat = $('chat'), k = 0;
    chat.innerHTML = '';
    $('escena-texto').textContent = esc.d;
    $('escenas').querySelectorAll('button').forEach(function (b, j) { b.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
    chat.appendChild(el('div', 'hora-chat', 'Hoy ' + esc.h));
    function poner(m) {
      var e;
      if (m.s) e = el('div', 'sep', m.s);
      else if (m.a) { e = el('div', 'msg yo adjunto'); e.appendChild(el('span', 'clip', '📎')); e.appendChild(el('span', '', m.a)); }
      else { e = el('div', 'msg ' + (m.q ? 'yo' : 'ellos') + (m.interno ? ' interno' : ''), m.q || m.b); }
      chat.appendChild(e); chat.scrollTop = chat.scrollHeight;
    }
    (function paso() {
      if (id !== corriendo || k >= esc.m.length) { if (id === corriendo) $('tel-estado').textContent = 'en línea'; return; }
      var m = esc.m[k++];
      if (!m.b) { poner(m); setTimeout(paso, m.s ? 700 : 1000); return; }
      $('tel-estado').textContent = 'escribiendo…';
      var e = el('div', 'msg ellos tipeando'); e.innerHTML = '<i></i><i></i><i></i>';
      chat.appendChild(e); chat.scrollTop = chat.scrollHeight;
      setTimeout(function () { if (id !== corriendo) return; e.remove(); $('tel-estado').textContent = 'en línea'; poner(m); setTimeout(paso, 1000); }, 1000 + Math.min(m.b.length * 8, 1300));
    })();
  }
  function escenas() {
    var cont = $('escenas');
    ESCENAS.forEach(function (s, i) {
      var b = el('button', '', s.t); b.type = 'button'; b.setAttribute('role', 'tab');
      b.onclick = function () { charla(i); };
      cont.appendChild(b);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    estado(); setInterval(estado, 60000);
    horarios(); catalogo(); escenas(); seguimiento(); cotizacion();
    document.querySelectorAll('[data-abrir-carrito]').forEach(function (b) { b.onclick = function () { carrito(true); }; });
    document.querySelectorAll('[data-cerrar-carrito]').forEach(function (b) { b.onclick = function () { carrito(false); }; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('carrito').hidden) carrito(false); });
    $('escena-texto').textContent = ESCENAS[0].d;
    $('escenas').querySelector('button').setAttribute('aria-selected', 'true');
    var visto = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es, o) { if (es[0].isIntersecting && !visto) { visto = true; charla(0); o.disconnect(); } }, { threshold: .15 }).observe($('chat'));
    } else charla(0);
  });
})();
