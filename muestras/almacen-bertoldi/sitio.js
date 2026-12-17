/* Almacén Bertoldi · web de muestra (Nodelico)
   En una web real estos datos salen de la planilla del local (pestañas Menú, Horarios y Reservas).
   Acá están fijos y todo es ficticio: la reserva no se guarda en ningún lado. */
(function () {
  'use strict';

  var LOCAL = {
    zona: 'America/Argentina/Buenos_Aires',
    // 0 = domingo. Horario en minutos desde las 00:00; el cierre pasa la medianoche.
    horarios: { 0: [1200, 1470], 1: null, 2: null, 3: [1200, 1470], 4: [1200, 1470], 5: [1200, 1530], 6: [1200, 1530] },
    turnos: ['20:00', '20:30', '21:00', '21:30', '22:00', '22:30', '23:00'],
    whatsapp: '11 0000-0000'
  };

  var CARTA = [
    { cat: 'Para empezar', items: [
      { n: 'Empanada de carne cortada a cuchillo', d: 'Masa de grasa, horno de barro.', p: 3200, t: [] },
      { n: 'Provoleta de cabra', d: 'Miel de caña, tomillo y nueces tostadas.', p: 9800, t: ['STACC', 'VEG'] },
      { n: 'Mollejas al limón', d: 'Corazón de molleja, limón asado y sal gruesa.', p: 14500, t: ['STACC'] },
      { n: 'Morcilla vasca', d: 'Con cebolla quemada y pan de campo.', p: 7200, t: [] }
    ]},
    { cat: 'Fuego', items: [
      { n: 'Ojo de bife madurado', d: '400 g, 21 días de maduración en seco.', p: 32000, t: ['STACC'], parrilla: true },
      { n: 'Tira de asado banderita', d: 'Fuego bajo, cuatro horas.', p: 24500, t: ['STACC'], parrilla: true },
      { n: 'Entraña fina', d: 'Chimichurri de la casa.', p: 26800, t: ['STACC'], parrilla: true },
      { n: 'Bondiola de cerdo de campo', d: 'Glaseada en mostaza y miel.', p: 21000, t: ['STACC'], parrilla: true },
      { n: 'Pesca del día a la chapa', d: 'Según lo que llegue del puerto de Mar del Plata.', p: 25500, t: ['STACC'], agotado: true, parrilla: true }
    ]},
    { cat: 'Del huerto', items: [
      { n: 'Calabaza al rescoldo', d: 'Queso de cabra, semillas y aceite de oliva.', p: 9200, t: ['STACC', 'VEG'], parrilla: true },
      { n: 'Ensalada de hojas de Escobar', d: 'Rabanitos, hinojo y vinagreta de miel.', p: 7800, t: ['STACC', 'VEG'] },
      { n: 'Papas rotas', d: 'Fritas dos veces, alioli de ajo asado.', p: 6900, t: ['STACC', 'VEG'] }
    ]},
    { cat: 'Postres', items: [
      { n: 'Flan de dulce de leche', d: 'Crema batida sin azúcar.', p: 6500, t: ['STACC', 'VEG'] },
      { n: 'Peras al vino tinto', d: 'Con helado de crema y canela.', p: 7400, t: ['STACC', 'VEG'] },
      { n: 'Queso y dulce', d: 'Queso de Tandil y dulce de batata casero.', p: 6200, t: ['STACC', 'VEG'] }
    ]}
  ];

  var $ = function (id) { return document.getElementById(id); };
  var plata = function (n) { return '$ ' + n.toLocaleString('es-AR'); };
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // Hora de Buenos Aires, sin importar dónde esté quien mira.
  function ahoraBA() {
    var partes = new Intl.DateTimeFormat('en-US', { timeZone: LOCAL.zona, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    var v = {}; partes.forEach(function (p) { v[p.type] = +p.value; });
    return new Date(v.year, v.month - 1, v.day, v.hour, v.minute);
  }
  function hhmm(min) { min = min % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }

  // Abierto o cerrado
  function estado() {
    var a = ahoraBA(), d = a.getDay(), m = a.getHours() * 60 + a.getMinutes();
    var hoy = LOCAL.horarios[d], ayer = LOCAL.horarios[(d + 6) % 7];
    var el = $('estado'), txt = el.querySelector('span');
    if (ayer && ayer[1] > 1440 && m < ayer[1] - 1440) { el.className = 'estado abierto'; txt.textContent = 'Abierto ahora · cierra a las ' + hhmm(ayer[1]); return; }
    if (hoy && m >= hoy[0]) { el.className = 'estado abierto'; txt.textContent = 'Abierto ahora · cierra a las ' + hhmm(hoy[1]); return; }
    if (hoy) { el.className = 'estado cerrado'; txt.textContent = 'Cerrado · hoy abrimos a las ' + hhmm(hoy[0]); return; }
    for (var i = 1; i < 7; i++) {
      var h = LOCAL.horarios[(d + i) % 7];
      if (h) { el.className = 'estado cerrado'; txt.textContent = 'Cerrado · abrimos el ' + DIAS[(d + i) % 7] + ' a las ' + hhmm(h[0]); return; }
    }
  }

  // Pizarra de la portada
  function pizarra() {
    var a = ahoraBA();
    // Si hoy está cerrado, la pizarra muestra la próxima noche que abre.
    var f = new Date(a), i = 0;
    while (!LOCAL.horarios[f.getDay()] && i++ < 7) f.setDate(f.getDate() + 1);
    if (i > 0) document.querySelector('.pizarra-cab span').textContent = 'Próxima noche';
    $('hoy-fecha').textContent = DIAS[f.getDay()] + ' ' + f.getDate() + ' de ' + MESES[f.getMonth()];
    var html = '';
    CARTA.forEach(function (c) { c.items.forEach(function (it) {
      if (it.parrilla && !it.agotado) html += '<li><div><b>' + it.n + '</b><small>' + it.d + '</small></div><span>' + plata(it.p) + '</span></li>';
    }); });
    $('pizarra-lista').innerHTML = html;
  }

  // Carta con pestañas
  function carta() {
    var tabs = $('pestanas'), lista = $('carta-lista');
    CARTA.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.role = 'tab'; b.textContent = c.cat;
      b.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      b.addEventListener('click', function () { mostrar(i); });
      tabs.appendChild(b);
    });
    function mostrar(i) {
      Array.prototype.forEach.call(tabs.children, function (b, j) { b.setAttribute('aria-selected', i === j ? 'true' : 'false'); });
      lista.innerHTML = CARTA[i].items.map(function (it) {
        var etq = it.t.map(function (t) { return '<span class="etq">' + t + '</span>'; }).join('');
        if (it.agotado) etq += '<span class="etq etq-agotado">HOY NO</span>';
        return '<article class="plato' + (it.agotado ? ' agotado' : '') + '"><div class="plato-cab"><h3>' + it.n + etq + '</h3><span class="puntos"></span><span class="precio">' + plata(it.p) + '</span></div><p>' + it.d + '</p></article>';
      }).join('');
    }
    mostrar(0);
  }

  // Grilla de horarios
  function horario() {
    var hoy = ahoraBA().getDay(), orden = [1, 2, 3, 4, 5, 6, 0];
    $('horario').innerHTML = orden.map(function (d) {
      var h = LOCAL.horarios[d];
      return '<div class="' + (d === hoy ? 'hoy' : '') + '"><b>' + DIAS[d].slice(0, 3) + '</b><span>' + (h ? hhmm(h[0]) + '–' + hhmm(h[1]) : 'Cerrado') + '</span></div>';
    }).join('');
  }

  // Reservas
  var reserva = { dia: null, hora: null, personas: 2 };
  function ocupado(fecha, hora) {
    // Ocupación de ejemplo, siempre igual para el mismo día y horario.
    var s = fecha.getDate() * 7 + fecha.getMonth() * 3 + hora.charCodeAt(1) + hora.charCodeAt(3);
    return s % 5 === 0;
  }
  function dias() {
    var cont = $('dias'), base = ahoraBA(), puestos = 0;
    cont.innerHTML = '';
    for (var i = 0; puestos < 10 && i < 21; i++) {
      var f = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      if (!LOCAL.horarios[f.getDay()]) continue;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip';
      b.innerHTML = '<small>' + (i === 0 ? 'hoy' : i === 1 ? 'mañana' : DIAS[f.getDay()].slice(0, 3)) + '</small><b>' + f.getDate() + '</b>';
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', DIAS[f.getDay()] + ' ' + f.getDate() + ' de ' + MESES[f.getMonth()]);
      (function (f, b) { b.addEventListener('click', function () { elegirDia(f, b); }); })(f, b);
      cont.appendChild(b);
      if (puestos === 0) elegirDia(f, b);
      puestos++;
    }
  }
  function elegirDia(f, boton) {
    reserva.dia = f; reserva.hora = null;
    Array.prototype.forEach.call($('dias').children, function (b) { b.setAttribute('aria-pressed', b === boton ? 'true' : 'false'); });
    var a = ahoraBA(), esHoy = f.toDateString() === a.toDateString(), mAhora = a.getHours() * 60 + a.getMinutes();
    $('horas').innerHTML = '';
    LOCAL.turnos.forEach(function (h) {
      var b = document.createElement('button');
      var m = +h.slice(0, 2) * 60 + +h.slice(3);
      b.type = 'button'; b.className = 'chip'; b.innerHTML = '<b>' + h + '</b>';
      b.setAttribute('aria-pressed', 'false');
      if (ocupado(f, h) || (esHoy && m < mAhora + 30)) { b.disabled = true; b.title = 'Sin lugar'; }
      b.addEventListener('click', function () {
        reserva.hora = h;
        Array.prototype.forEach.call($('horas').children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      });
      $('horas').appendChild(b);
    });
  }
  function reservas() {
    dias();
    $('menos').addEventListener('click', function () { reserva.personas = Math.max(1, reserva.personas - 1); $('personas').textContent = reserva.personas; });
    $('mas').addEventListener('click', function () {
      if (reserva.personas >= 8) { $('error').textContent = 'Para más de 8 personas, escribinos por WhatsApp.'; return; }
      reserva.personas++; $('personas').textContent = reserva.personas; $('error').textContent = '';
    });
    document.querySelectorAll('[data-sector]').forEach(function (a) {
      a.addEventListener('click', function () {
        var s = $('sector'), v = a.getAttribute('data-sector');
        if (![].some.call(s.options, function (o) { return o.text === v; })) s.add(new Option(v));
        s.value = v;
      });
    });
    $('ficha').addEventListener('submit', function (e) {
      e.preventDefault();
      var nombre = $('nombre').value.trim(), tel = $('tel').value.replace(/\D/g, '');
      var err = !reserva.hora ? 'Elegí un horario.' : nombre.length < 2 ? 'Falta tu nombre.' : tel.length < 8 ? 'Revisá el WhatsApp: tiene que tener al menos 8 números.' : !$('acepto').checked ? 'Necesitamos tu permiso para guardar el contacto de la reserva.' : '';
      $('error').textContent = err;
      if (err) return;
      var f = reserva.dia;
      $('conf-texto').textContent = nombre.split(' ')[0] + ', te esperamos el ' + DIAS[f.getDay()] + ' ' + f.getDate() + ' de ' + MESES[f.getMonth()] + ' a las ' + reserva.hora + ', ' + reserva.personas + (reserva.personas === 1 ? ' persona' : ' personas') + ' en ' + $('sector').value.toLowerCase() + '. El día anterior te escribimos por WhatsApp para confirmar.';
      $('ficha').hidden = true; $('confirmada').hidden = false;
    });
    $('otra').addEventListener('click', function () { $('ficha').reset(); $('personas').textContent = reserva.personas = 2; dias(); $('confirmada').hidden = true; $('ficha').hidden = false; });
  }

  // Chat de muestra: así contesta el empleado digital del local.
  var GUION = {
    '¿Tienen lugar hoy?': 'Hola! Hoy a las 21:30 tengo una mesa para 2 en el patio y otra a las 22:30 en el salón. Te anoto alguna?',
    'Quiero ver la carta': 'Te paso la carta. Hoy la pesca del día no salió, pero el ojo de bife madurado está buenísimo',
    '¿Tienen opciones sin TACC?': 'Sí, casi toda la parrilla es sin TACC y la cocina separa las tablas. Las empanadas no, esas tienen harina',
    '¿Dónde quedan?': 'Calle Ejemplo 1450, Chacarita. A cuatro cuadras del subte B, estación Dorrego, y tenemos convenio con la cochera de la esquina'
  };
  function chat() {
    var boton = $('chat-boton'), caja = $('chat'), cuerpo = $('chat-cuerpo'), op = $('chat-opciones'), iniciado = false;
    function burbuja(t, clase) { var p = document.createElement('p'); p.className = 'burbuja ' + (clase || ''); p.textContent = t; cuerpo.appendChild(p); cuerpo.scrollTop = cuerpo.scrollHeight; return p; }
    function abrir(si) {
      caja.hidden = !si; boton.setAttribute('aria-expanded', si ? 'true' : 'false');
      if (si && !iniciado) { iniciado = true; burbuja('Hola, soy de Almacén Bertoldi. En qué te ayudo?'); }
    }
    boton.addEventListener('click', function () { abrir(caja.hidden); });
    $('chat-cerrar').addEventListener('click', function () { abrir(false); });
    Object.keys(GUION).forEach(function (q) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = q;
      b.addEventListener('click', function () {
        burbuja(q.replace('¿', '').toLowerCase(), 'yo');
        var e = burbuja('escribiendo…', 'escribiendo');
        setTimeout(function () { e.remove(); burbuja(GUION[q]); if (q === 'Quiero ver la carta') burbuja('Carta Almacén Bertoldi.pdf · 2 páginas', 'archivo'); }, 1100);
      });
      op.appendChild(b);
    });
  }

  estado(); pizarra(); carta(); horario(); reservas(); chat();
  setInterval(estado, 60000);
})();
