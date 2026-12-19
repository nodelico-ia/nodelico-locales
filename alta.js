// Alta de un negocio nuevo: junta los datos y los manda al backend (Apps Script), que arma todo.
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  // Lee fotos o un PDF de la carta con IA (n8n) y devuelve el texto para revisar.
  var CARTA_IA = 'https://cinnamon-mastodon.pikapod.net/webhook/carta-ia';
  var DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var TIPOS = {
    restaurante: ['Restaurante', 'Bar', 'Cafetería', 'Pizzería / delivery', 'Heladería', 'Vinoteca', 'Otro'],
    turnos: ['Peluquería', 'Estética', 'Uñas', 'Spa', 'Barbería', 'Cancha / complejo', 'Clases / estudio', 'Masajes / terapias', 'Lavadero de autos', 'Administración de alquileres', 'Otro']
  };
  // Tipos con botón propio en el paso 1: no se mezclan con la lista de peluquería y estética.
  var PROPIOS = ['Barbería', 'Cancha / complejo', 'Lavadero de autos', 'Administración de alquileres', 'Vinoteca', 'Opiniones y tarjeta', 'Clases / estudio', 'Masajes / terapias'];
  // Tipos que comparten botón: el de clases ofrece también masajes y terapias.
  var GRUPO = { 'Clases / estudio': ['Clases / estudio', 'Masajes / terapias'], 'Masajes / terapias': ['Clases / estudio', 'Masajes / terapias'] };
  var boton = function (t) { return GRUPO[t] ? GRUPO[t][0] : t; };
  var esClases = function () { return !!GRUPO[S.tipo]; };
  var esCancha = function () { return S.tipo === 'Cancha / complejo'; };
  var esLavadero = function () { return S.tipo === 'Lavadero de autos'; };
  var esAlquileres = function () { return S.tipo === 'Administración de alquileres'; };
  // Alquileres contratado por el propio dueño (plan Propietario): sin dirección, redes, horarios ni servicios.
  var esProp = function () { return esAlquileres() && S.quien === 'propietario'; };
  var VISITA = 'Visita a una propiedad - 30 min - $0';
  // Solo opiniones y tarjeta: cualquier comercio, sin carta ni servicios (se saltea el paso de la lista).
  var solo = function () { return S.tipo === 'Opiniones y tarjeta'; };
  var q = new URLSearchParams(location.search);
  var INV = (q.get('inv') || '').trim(), ADMIN = (q.get('k') || '').trim();
  var BORRADOR = 'nl_alta_' + (INV || 'admin');
  // Link personalizado por rubro (?r=lavadero): el formulario ya viene armado para ese rubro y se saltea el paso 1.
  var RUBROS = window.NL_RUBROS || { buscar: function () { return null; } };
  var FIJO = null;
  var S = { rubro: '', tipo: '', quien: '', planInv: '', horario: {}, profes: [{ nombre: '', especialidad: '' }], clases: [{ clase: '', dias: '', hora: '', dur: '60', profe: '', cupo: '10' }] };
  var $ = function (id) { return document.getElementById(id); };
  var pasos = [].slice.call(document.querySelectorAll('.paso'));
  var orden = ['inicio', 'rubro', 'negocio', 'horario', 'lista', 'funciones', 'revisar'];
  var actual = 'inicio';

  // ── Navegación ──
  // Pasos que ve este negocio: sin el de rubro si vino en el link, sin la lista si es solo opiniones.
  function visibles() { return orden.filter(function (p) { return !(p === 'rubro' && FIJO) && !(p === 'lista' && (solo() || esProp())) && !(p === 'horario' && esProp()); }); }
  function ir(nombre) {
    pasos.forEach(function (p) { p.hidden = p.getAttribute('data-paso') !== nombre; });
    actual = nombre;
    var vis = visibles(), i = vis.indexOf(nombre), h = '';
    for (var j = 1; j < vis.length; j++) h += '<i class="' + (i >= j ? 'on' : '') + '"></i>';
    $('pasos').innerHTML = i > 0 ? h : '';
    var eb = document.querySelector('[data-paso="' + nombre + '"] .eyebrow');
    if (eb && i > 0) eb.textContent = 'Paso ' + i + ' de ' + (vis.length - 1) + (FIJO ? ' · ' + FIJO.t.replace('Opiniones y tarjeta', 'Opiniones') : '');
    if (nombre === 'revisar') { pintarResumen(); if (!$('acc_usuario').value) $('acc_usuario').value = sugerirUsuario(); }
    window.scrollTo(0, 0);
    guardarBorrador();
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-sig],[data-atras]'); if (!t) return;
    var paso = function (d) { var vis = visibles(), i = vis.indexOf(actual) + d; return vis[Math.max(0, Math.min(vis.length - 1, i))]; };
    if (t.hasAttribute('data-atras')) { ir(paso(-1)); return; }
    var err = validar(actual); if (err) { avisar(err); return; }
    ir(paso(1));
  });
  function avisar(msg) {
    var p = document.querySelector('.paso:not([hidden])'), n = p.querySelector('.aviso-paso');
    if (!n) { n = document.createElement('p'); n.className = 'error aviso-paso'; var ac = p.querySelector('.acciones'); if (ac) ac.before(n); else p.appendChild(n); }
    n.textContent = msg; n.hidden = false;
    setTimeout(function () { n.hidden = true; }, 5000);
  }

  // ── Invitación ──
  function revisarInvitacion() {
    if (ADMIN) { $('estadoInv').className = 'nota ok'; $('estadoInv').textContent = 'Modo prueba de Nodelico: se crea sin invitación.'; $('empezar').disabled = false; return; }
    if (!INV) { $('estadoInv').className = 'nota mal'; $('estadoInv').innerHTML = 'Para darte de alta necesitás el link que te pasó Nodelico. Si no lo tenés, <a href="https://wa.me/5491132991636?text=' + encodeURIComponent('Hola! Quiero darme de alta en Nodelico') + '" target="_blank" rel="noopener">pedilo por WhatsApp</a>.'; $('empezar').style.display = 'none'; return; }
    // Se puede empezar enseguida: la invitación se revisa por detrás (Google tarda unos segundos) y se vuelve a revisar al crear.
    // Alquileres espera: el plan de la invitación cambia qué datos se piden.
    if (!(FIJO && FIJO.s === 'alquileres')) $('empezar').disabled = false;
    fetch(API + '?alta=alta_invitacion&inv=' + encodeURIComponent(INV)).then(function (r) { return r.json(); }).then(function (o) {
      if (!o.ok) { $('estadoInv').className = 'nota mal'; $('estadoInv').textContent = o.error; $('empezar').disabled = true; if (actual !== 'inicio') ir('inicio'); return; }
      var enInicio = actual === 'inicio';
      $('estadoInv').className = 'nota ok';
      $('estadoInv').textContent = o.para ? 'Invitación para ' + o.para + '. ¡Bienvenido!' : 'Tu invitación está lista.';
      if (o.para && !$('nombre').value) $('nombre').value = o.para;
      if (o.plan && PLAN_N[o.plan]) $('estadoInv').textContent += ' Tu plan: ' + PLAN_N[o.plan] + '.';
      // El plan de la invitación dice si contrata un propietario o una administración: no se pregunta.
      if (/^aq\d$/.test(o.plan || '')) { S.planInv = o.plan; S.quien = o.plan === 'aq0' ? 'propietario' : 'admin'; prepararAlquileres(); }
      // El rubro del link manda; si no vino, el de la invitación (si es uno conocido, el formulario queda armado para ese rubro).
      var ri = enInicio && !FIJO && RUBROS.buscar(o.rubro);
      if (ri && !/^restaurante$/i.test(o.rubro) || ri && !S.rubro) fijar(ri);
      else if (o.rubro && !S.rubro) elegirRubro(/turno|clase|yoga|pilates|gimnas|danza|idioma|cer[aá]mica|masaj|terap|pelu|est[eé]tica|u[ñn]as|spa|barber|cancha|complejo|p[aá]del|f[uú]tbol|lavadero|lava ?autos|car ?wash|detailing|alquiler|inmobiliari/i.test(o.rubro) ? 'turnos' : 'restaurante', /alquiler|inmobiliari/i.test(o.rubro) ? 'Administración de alquileres' : /lavadero|lava ?autos|car ?wash|detailing/i.test(o.rubro) ? 'Lavadero de autos' : /clase|yoga|pilates|gimnas|danza|idioma|cer[aá]mica/i.test(o.rubro) ? 'Clases / estudio' : /masaj|terap/i.test(o.rubro) ? 'Masajes / terapias' : /barber/i.test(o.rubro) ? 'Barbería' : (/cancha|complejo|p[aá]del|f[uú]tbol/i.test(o.rubro) ? 'Cancha / complejo' : (/vino|bodega|licorer|bebida/i.test(o.rubro) ? 'Vinoteca' : '')));
      $('empezar').disabled = false;
    }).catch(function () { $('estadoInv').className = 'nota mal'; $('estadoInv').textContent = 'No pudimos revisar la invitación. Revisá la conexión y recargá.'; });
  }
  $('empezar').onclick = function () { ir(FIJO ? 'negocio' : 'rubro'); };
  $('otroRubro').onclick = function () { soltar(); ir('rubro'); };

  // ── Personalización por rubro ──
  var PLAN_N = { pagina: 'Plan Página', n1: 'Nivel 1 · Recepcionista IA', n2: 'Nivel 2 · Agendador y CRM', n3: 'Nivel 3 · Reactivador', aq0: 'Propietario', aq1: 'Administración', aq2: 'Administración + IA', aq3: 'Inmobiliaria completa' };
  var INICIO = { eyebrow: $('inicioEyebrow').textContent, h1: $('inicioTitulo').textContent, lead: $('saludo').textContent, title: document.title };
  function colores(c) {
    var r = document.documentElement.style;
    document.documentElement.classList.toggle('rubro-fijo', !!c);
    if (!c) { r.removeProperty('--acento'); r.removeProperty('--acento2'); r.removeProperty('--anillo'); return; }
    var n = parseInt(c[0].slice(1), 16);
    r.setProperty('--acento', c[0]); r.setProperty('--acento2', c[1]);
    r.setProperty('--anillo', 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',.16)');
  }
  function fijar(x) {
    FIJO = x;
    elegirRubro(x.r, x.t);
    colores(x.c);
    $('inicioEyebrow').textContent = 'Alta · ' + (x.s === 'opiniones' ? 'Opiniones y tarjeta' : x.t);
    $('inicioTitulo').textContent = 'Armemos la página y el panel de ' + x.tu;
    $('saludo').textContent = x.lead + ' Al terminar te damos el link de tu página, el panel para atender y el QR para imprimir.';
    document.title = 'Alta de ' + x.tu + ' · Nodelico';
    $('nombre').placeholder = x.ph;
    if (x.premio) $('fidelizacion_premio').placeholder = x.premio;
    $('otroRubroCaja').hidden = false;
    var alq = x.s === 'alquileres';
    $('fidelizacion').closest('.tilde').hidden = alq;
    if (alq) { $('fidelizacion').checked = false; sync(); }
  }
  function soltar() {
    FIJO = null; colores(null);
    $('inicioEyebrow').textContent = INICIO.eyebrow; $('inicioTitulo').textContent = INICIO.h1; $('saludo').textContent = INICIO.lead; document.title = INICIO.title;
    $('nombre').placeholder = 'Como aparece en la puerta';
    $('otroRubroCaja').hidden = true;
    $('fidelizacion').closest('.tilde').hidden = false;
  }

  // ── Rubro ──
  function elegirRubro(rubro, tipo) {
    if (S.rubro && S.rubro !== rubro) S.horario = {};
    S.rubro = rubro;
    [].forEach.call(document.querySelectorAll('.opcion'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-rubro') === rubro && (PROPIOS.indexOf(tipo) >= 0 ? b.getAttribute('data-tipo') === boton(tipo) : PROPIOS.indexOf(b.getAttribute('data-tipo')) < 0));
    });
    var sel = $('tipo'), lista = TIPOS[rubro].slice();
    if (GRUPO[tipo]) lista = GRUPO[tipo].slice();
    else if (PROPIOS.indexOf(tipo) >= 0) lista = [tipo];
    else lista = lista.filter(function (x) { return PROPIOS.indexOf(x) < 0; });
    sel.innerHTML = lista.map(function (t) { return '<option>' + t + '</option>'; }).join('');
    sel.value = tipo && lista.indexOf(tipo) >= 0 ? tipo : (S.tipo && lista.indexOf(S.tipo) >= 0 ? S.tipo : lista[0]);
    S.tipo = sel.value;
    $('campoTipo').hidden = lista.length < 2;
    $('sigRubro').disabled = false;
    prepararRubro();
  }
  [].forEach.call(document.querySelectorAll('.opcion'), function (b) {
    b.onclick = function () { elegirRubro(b.getAttribute('data-rubro'), b.getAttribute('data-tipo') || ''); };
  });
  $('tipo').onchange = function () { S.tipo = this.value; prepararRubro(); };
  [].forEach.call(document.querySelectorAll('#estilos input'), function (r) { r.onchange = function () { $('tema').value = r.value; }; });

  function prepararRubro() {
    var rest = S.rubro === 'restaurante';
    $('funRest').hidden = !rest || solo();
    if (solo()) { $('fidelizacion').checked = true; sync(); }
    $('bloqueProfes').hidden = rest;
    $('bloqueClases').hidden = !esClases();
    $('bloqueEstilo').hidden = rest || solo();
    if (S.tipo === 'Clases / estudio') { var sb = document.querySelector('[data-paso="lista"] .subir'); sb.parentNode.insertBefore($('bloqueClases'), sb); }
    else $('bloqueProfes').parentNode.insertBefore($('bloqueClases'), $('bloqueProfes'));
    $('clasesAyuda').textContent = S.tipo === 'Masajes / terapias' ? 'Opcional: si además das clases grupales (yoga, meditación…), cargalas acá con su cupo.' : 'Una fila por clase de la semana, con su cupo. Si la misma clase se da en dos horarios, cargala dos veces.';
    pintarClases();
    var vino = S.tipo === 'Vinoteca';
    $('listaTitulo').textContent = vino ? 'Tu catálogo' : rest ? 'Tu carta' : S.tipo === 'Clases / estudio' ? 'Tus clases' : esAlquileres() ? 'Visitas a propiedades' : 'Tus servicios';
    $('bloqueSubir').hidden = esAlquileres();
    if (esAlquileres() && !$('lista').value.trim()) $('lista').value = VISITA;
    $('cartaBoton').textContent = 'Subir fotos o PDF';
    $('cartaEstado').className = '';
    $('cartaEstado').textContent = (vino ? '¿Ya tenés el catálogo armado?' : rest ? '¿Ya tenés la carta armada?' : '¿Ya tenés la lista de precios?') + ' Subí hasta 6 fotos o un PDF y la pasamos a texto. Después la revisás.';
    $('listaAyuda').textContent = vino
      ? 'Pegalo como lo tengas: un producto por línea con su precio. Los títulos (Tintos, Blancos, Espumantes…) arman las secciones.'
      : rest
      ? 'Pegala como la tengas: un plato por línea con su precio. Los títulos (Entradas, Postres…) arman las secciones.'
      : esAlquileres()
      ? 'Los tipos de visita que pueden pedir los interesados, uno por línea con su duración. Las propiedades, contratos e inquilinos se cargan después desde el panel.'
      : S.tipo === 'Clases / estudio'
      ? 'Cargá tus clases grupales con su cupo. Más abajo, si das sesiones individuales (masajes, clases particulares), ponelas una por línea con duración y precio.'
      : 'Uno por línea, con duración y precio. Los títulos arman las secciones. Si el precio varía, poné "desde".';
    $('lista').placeholder = vino
      ? 'Tintos\nMalbec Reserva 750 ml - Valle de Uco - $14.500\nCabernet Franc 750 ml $19.800\n\nBlancos\nTorrontés 750 ml $8.900\n\nEspumantes\nExtra Brut 750 ml $16.700'
      : rest
      ? 'Entradas\nProvoleta con orégano $9.500\nEmpanada de carne $2.200\n\nPrincipales\nMilanesa napolitana con papas - $16.500\n\nBebidas\nAgua sin gas $2.500'
      : (esAlquileres()
        ? 'Visita a una propiedad - 30 min - $0'
        : esLavadero()
        ? 'Lavado\nLavado exterior - 30 min - $9.000\nLavado completo (con interior) - 60 min - $16.000\n\nDetailing\nPulido y encerado - 3 h - desde $65.000'
        : esCancha()
        ? 'Fútbol\nFútbol 5 (1 hora) - 60 min - $42.000\nFútbol 5 (1 h 30) - 90 min - $60.000\n\nPádel\nPádel (1 hora) - 60 min - $24.000'
        : esClases()
        ? (S.tipo === 'Masajes / terapias' ? 'Masajes\nMasaje descontracturante - 60 min - $28.000\nMasaje relajante - 60 min - $26.000\n\nTerapias\nReflexología - 45 min - $22.000' : 'Opcional: sesiones individuales (masajes, clases particulares)\nClase particular - 60 min - $25.000\nMasaje descontracturante - 60 min - $28.000')
        : S.tipo === 'Barbería'
        ? 'Corte - 40 min - $15.000\nCorte y barba - 1 h - $21.000\nBarba - 30 min - $9.000\nColor o platinado - 90 min - desde $30.000'
        : 'Corte\nCorte de mujer - 45 min - $18.000\nBrushing - 30 min - $9.000\n\nColor\nColor raíz - 90 min - desde $28.000\nMechas - 2 h - desde $45.000');
    $('profesTitulo').textContent = esAlquileres() ? '¿Quién muestra las propiedades?' : esLavadero() ? '¿Cuántos boxes o puestos de lavado tenés?' : esCancha() ? '¿Qué canchas tenés?' : S.tipo === 'Clases / estudio' ? '¿Quién atiende las sesiones?' : '¿Quiénes atienden?';
    $('profesAyuda').textContent = esAlquileres() ? 'Cada persona tiene su agenda de visitas. Si las mostrás vos, poné tu nombre.' : esLavadero() ? 'Cada box tiene su agenda y el cliente no lo elige: le toca el primero libre. Los precios para SUV, camioneta y moto los cargás después desde el panel.' : esCancha() ? 'Cada cancha tiene su agenda. Elegí el deporte: al reservar, cada cliente ve solo las canchas de su deporte.' : S.tipo === 'Clases / estudio' ? 'Solo si cargaste sesiones individuales. Cada persona tiene su agenda.' : (/barber/i.test(S.tipo || '') ? 'Cada persona tiene su agenda. Si atendés solo vos, poné tu nombre.' : 'Cada persona tiene su agenda. En especialidad poné qué hace (ej: uñas, pestañas, cosmetología): al reservar, cada cliente ve solo a quien hace ese servicio. Si atendés solo vos, poné tu nombre.');
    $('masProfe').textContent = esLavadero() ? 'Sumar otro box' : esCancha() ? 'Sumar otra cancha' : 'Sumar otra persona';
    pintarProfes();
    $('horarioAyuda').textContent = rest
      ? 'Marcá los días que abrís. Si cortás a la tarde, sumá el turno noche.'
      : esAlquileres() ? 'Es el horario de atención de la oficina y de las visitas. Después cada persona puede tener el suyo en la planilla.'
      : 'Es el horario del local. Después cada persona puede tener el suyo en la planilla.';
    $('horarioTitulo').textContent = esAlquileres() ? '¿En qué horario atendés?' : '¿Cuándo abrís?';
    prepararAlquileres();
    pintarHorario();
    pintarLista();
  }

  // Alquileres: quién contrata (propietario o administración) cambia qué datos se piden.
  function prepararAlquileres() {
    var alq = esAlquileres(), prop = esProp();
    $('campoQuien').hidden = !alq || !!S.planInv;
    [].forEach.call(document.querySelectorAll('#quien input'), function (i) { i.checked = i.value === S.quien; });
    ['campoDireccion', 'campoMaps', 'campoInstagram', 'campoEncargado'].forEach(function (id) { $(id).hidden = prop; });
    $('negocioTitulo').textContent = prop ? 'Tus datos' : 'Tu negocio';
    $('nombreTxt').textContent = prop ? 'Nombre que ven tus inquilinos' : alq ? 'Nombre de la administración o inmobiliaria' : 'Nombre del negocio';
    $('nombre').placeholder = prop ? 'Ej.: Alquileres Pérez' : FIJO ? FIJO.ph : 'Como aparece en la puerta';
    $('waTxt').textContent = prop ? 'Tu WhatsApp' : 'WhatsApp del negocio';
    $('waAyuda').textContent = alq ? 'El que ven tus inquilinos y los interesados en la página.' : 'El que ven tus clientes en la página.';
    $('mediosTxt').textContent = alq ? '¿Cómo te pagan el alquiler?' : 'Medios de pago';
    $('estiloAyuda').textContent = alq ? 'Colores y letra de tu página y de tu panel. Después lo cambiás cuando quieras desde el panel, botón «Estilo».' : 'Colores y letra de tu página de turnos y de tu panel. Después lo cambiás cuando quieras desde el panel, botón «Estilo».';
    $('campoResena').hidden = alq;
    $('fidelizacion').closest('.tilde').hidden = alq;
    if (alq) { $('fidelizacion').checked = false; sync(); }
  }
  [].forEach.call(document.querySelectorAll('#quien input'), function (i) {
    i.onchange = function () { S.quien = i.value; prepararAlquileres(); guardarBorrador(); };
  });
  // Propietario: sin horario de atención; las visitas se ofrecen de lunes a viernes de 10 a 18 y se cambian después en la planilla.
  function horarioProp() {
    var h = {}; DIAS.forEach(function (d, i) { h[d] = { abre: i < 5, d1: '10:00', h1: '18:00', d2: '', h2: '' }; }); return h;
  }

  // ── Horario ──
  function defHorario() {
    var rest = S.rubro === 'restaurante';
    DIAS.forEach(function (d, i) {
      if (S.horario[d]) return;
      S.horario[d] = rest
        ? { abre: i > 0, d1: '12:00', h1: '15:30', d2: i > 0 ? '20:00' : '', h2: i > 0 ? '00:00' : '' }
        : { abre: i < 6, d1: i === 5 ? '10:00' : '10:00', h1: i === 5 ? '16:00' : '19:00', d2: '', h2: '' };
    });
  }
  function pintarHorario() {
    defHorario();
    $('horario').innerHTML = DIAS.map(function (d) {
      var x = S.horario[d], dos = !!(x.d2 || x.h2);
      return '<div class="dia' + (x.abre ? '' : ' cerrado') + '" data-dia="' + d + '">' +
        '<label><input type="checkbox" data-k="abre"' + (x.abre ? ' checked' : '') + '>' + d + '</label>' +
        '<div class="franjas"><div class="franja"><input type="time" data-k="d1" value="' + x.d1 + '" aria-label="' + d + ' desde"> a <input type="time" data-k="h1" value="' + x.h1 + '" aria-label="' + d + ' hasta"></div>' +
        (dos ? '<div class="franja"><input type="time" data-k="d2" value="' + x.d2 + '" aria-label="' + d + ' segundo turno desde"> a <input type="time" data-k="h2" value="' + x.h2 + '" aria-label="' + d + ' segundo turno hasta"><button type="button" class="link mas" data-quitar>Quitar</button></div>'
          : '<div><button type="button" class="link mas" data-sumar>Sumar ' + (S.rubro === 'restaurante' ? 'turno noche' : 'otro horario') + '</button></div>') +
        '</div></div>';
    }).join('');
  }
  $('horario').addEventListener('input', function (e) {
    var d = e.target.closest('.dia'); if (!d) return;
    var x = S.horario[d.getAttribute('data-dia')], k = e.target.getAttribute('data-k');
    x[k] = k === 'abre' ? e.target.checked : e.target.value;
    if (k === 'abre') d.classList.toggle('cerrado', !x.abre);
    guardarBorrador();
  });
  $('horario').addEventListener('click', function (e) {
    var d = e.target.closest('.dia'); if (!d) return;
    var x = S.horario[d.getAttribute('data-dia')];
    if (e.target.hasAttribute('data-sumar')) { x.d2 = S.rubro === 'restaurante' ? '20:00' : '16:00'; x.h2 = S.rubro === 'restaurante' ? '00:00' : '20:00'; pintarHorario(); }
    if (e.target.hasAttribute('data-quitar')) { x.d2 = ''; x.h2 = ''; pintarHorario(); }
  });
  $('copiarHorario').onclick = function () {
    var l = S.horario.Lunes.abre ? S.horario.Lunes : S.horario[DIAS.filter(function (d) { return S.horario[d].abre; })[0]];
    if (!l) return;
    DIAS.forEach(function (d) { var x = S.horario[d]; if (x.abre) { x.d1 = l.d1; x.h1 = l.h1; x.d2 = l.d2; x.h2 = l.h2; } });
    pintarHorario(); guardarBorrador();
  };

  // ── Carta / servicios: vista previa con la misma lógica que el backend ──
  function capital(s) { s = String(s || '').trim(); if (s === s.toUpperCase()) s = s.toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
  function precio(s) { var m = String(s || '').match(/\$?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,(\d{1,2}))?/); return m ? Number(m[1].replace(/[.\s]/g, '')) : ''; }
  function parsear(txt, conDur) {
    var out = [], cat = '';
    String(txt || '').split(/\r?\n/).slice(0, 300).forEach(function (l) {
      l = l.replace(/^[\s•·*\-–—\d.)]+(?=\D)/, '').trim(); if (!l) return;
      var tiene = /\$\s*\d|\d{3,}/.test(l);
      if (!tiene && (/:$/.test(l) || (l === l.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(l)) || l.split(' ').length <= 3 && !/\d/.test(l))) { cat = capital(l.replace(/:$/, '')).slice(0, 40); return; }
      var dur = '';
      if (conDur) {
        var md = l.match(/(\d{1,3})\s*(?:min|minutos|')\b/i) || l.match(/(\d(?:[.,]\d)?)\s*(?:h|hs|horas?)\b/i);
        if (md) { dur = /h/i.test(md[0]) ? Math.round(parseFloat(md[1].replace(',', '.')) * 60) : +md[1]; l = l.replace(md[0], ' '); }
      }
      var p = precio((l.match(/\$\s*[\d.,\s]+/) || l.match(/(\d{1,3}(?:\.\d{3})+|\d{3,})(?!.*\d)/) || [''])[0]);
      var resto = /\$\s*\d/.test(l) ? l.replace(/\$\s*[\d.,\s]+/, ' ') : l.replace(/(\d{1,3}(?:\.\d{3})+|\d{3,})(?!.*\d)/, ' ');
      var desde = /\bdesde\b/i.test(l); resto = resto.replace(/\bdesde\b/i, ' ');
      var partes = resto.split(/\s+[-–—|]\s+|\s*\|\s*|\s*\.{3,}\s*|\s*:\s+/).map(function (x) { return x.replace(/^[\s\-–—|.,:]+|[\s\-–—|.,:]+$/g, '').trim(); }).filter(Boolean);
      if (!partes.length) return;
      out.push({ cat: cat, nombre: capital(partes[0]).slice(0, 80), desc: partes.slice(1).join(' · '), precio: p, dur: dur, desde: desde });
    });
    return out;
  }
  function plata(n) { return n === '' ? '<span style="color:var(--err)">sin precio</span>' : '$ ' + Number(n).toLocaleString('es-AR'); }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pintarLista() {
    var items = parsear($('lista').value, S.rubro === 'turnos');
    if (!items.length) { $('vistaLista').innerHTML = ''; return; }
    var rest = S.rubro !== 'turnos';
    var h = '<b>' + items.length + (S.tipo === 'Vinoteca' ? ' productos' : rest ? ' platos' : esAlquileres() ? (items.length === 1 ? ' tipo de visita' : ' tipos de visita') : ' servicios') + '</b>, así se van a ver.' + (rest ? ' Si querés, tocá «+ Foto» para sumar la foto de ' + (S.tipo === 'Vinoteca' ? 'un producto.' : 'un plato.') : '') + '<table>', c = null;
    items.slice(0, 60).forEach(function (it) {
      if (it.cat !== c) { c = it.cat; if (c) h += '<tr class="cat"><td colspan="' + (rest ? 3 : 2) + '">' + esc(c) + '</td></tr>'; }
      var f = rest ? FOTOS[it.nombre.toLowerCase()] : '';
      h += '<tr>' + (rest ? '<td class="f"><label class="ft' + (f ? ' con' : '') + '" title="' + (f ? 'Cambiar la foto' : 'Agregar foto') + '">' + (f ? '<img src="' + f + '" alt="">' : '+ Foto') + '<input type="file" accept="image/*" data-p="' + esc(it.nombre) + '" hidden></label></td>' : '') + '<td>' + esc(it.nombre) + (it.desc ? '<br><small>' + esc(it.desc) + '</small>' : '') + (it.dur ? '<br><small>' + it.dur + ' min</small>' : '') + '</td><td class="p">' + (it.desde ? 'desde ' : '') + plata(it.precio) + '</td></tr>';
    });
    $('vistaLista').innerHTML = h + '</table>' + (items.length > 60 ? '<p>… y ' + (items.length - 60) + ' más.</p>' : '');
  }
  $('lista').addEventListener('input', function () { pintarLista(); guardarBorrador(); });

  // ── Fotos de los platos (opcionales): se achican acá y se suben después de crear el local ──
  var FOTOS = {};
  function achicar(f, cb, max) {
    var r = new FileReader();
    r.onload = function () {
      var im = new Image();
      im.onload = function () {
        var s = Math.min(1, (max || 1000) / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = function () { cb(''); };
      im.src = r.result;
    };
    r.onerror = function () { cb(''); };
    r.readAsDataURL(f);
  }
  $('vistaLista').addEventListener('change', function (e) {
    var i = e.target; if (!i.files || !i.files[0]) return;
    achicar(i.files[0], function (d) {
      if (!d) { avisar('No pudimos leer esa foto. Probá con otra.'); return; }
      FOTOS[i.getAttribute('data-p').toLowerCase()] = d; pintarLista();
    });
  });
  // ── Carta desde fotos o PDF ──
  function leerArchivo(f, cb) {
    if (f.type === 'application/pdf') {
      if (f.size > 5e6) { cb(null, 'El PDF pesa más de 5 MB. Probá con fotos.'); return; }
      var r = new FileReader(); r.onload = function () { cb({ nombre: f.name, tipo: f.type, data: r.result }); }; r.onerror = function () { cb(null, 'No pudimos abrir el PDF.'); }; r.readAsDataURL(f);
    } else if (/^image\//.test(f.type)) {
      achicar(f, function (d) { cb(d ? { nombre: f.name, tipo: 'image/jpeg', data: d } : null, d ? '' : 'No pudimos leer una de las fotos.'); }, 1600);
    } else cb(null, 'Solo fotos (JPG, PNG) o PDF.');
  }
  $('cartaArchivos').addEventListener('change', function () {
    var fs = [].slice.call(this.files || []).slice(0, 6), est = $('cartaEstado'), bot = $('cartaBoton');
    this.value = '';
    if (!fs.length) return;
    var arch = [], error = '', n = 0;
    bot.setAttribute('aria-busy', 'true'); est.className = ''; est.textContent = 'Leyendo ' + (fs.length > 1 ? 'los archivos' : 'el archivo') + '… puede tardar hasta un minuto.';
    var fin = function (msg, ok) { bot.removeAttribute('aria-busy'); est.className = ok ? 'ok' : 'mal'; est.textContent = msg; };
    fs.forEach(function (f, i) {
      leerArchivo(f, function (a, err) {
        if (a) arch[i] = a; else error = error || err;
        if (++n < fs.length) return;
        arch = arch.filter(Boolean);
        if (!arch.length) { fin(error || 'No pudimos leer los archivos.'); return; }
        fetch(CARTA_IA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inv: INV, k: ADMIN, rubro: S.rubro, tipo: S.tipo, archivos: arch }) })
          .then(function (r) { return r.json(); })
          .then(function (o) {
            if (!o || !o.ok || !o.texto) { fin((o && o.error) || 'No pudimos leerla. Probá con fotos más nítidas o pegala a mano.'); return; }
            var txt = String(o.texto).split(/\r?\n/).map(function (l) { return l.trim(); }).join('\n').trim(), prev = $('lista').value.trim();
            $('lista').value = prev ? prev + '\n\n' + txt : txt;
            pintarLista(); guardarBorrador();
            var cant = parsear($('lista').value, S.rubro === 'turnos').length;
            fin('Listo: ' + cant + (S.rubro === 'turnos' ? ' servicios' : S.tipo === 'Vinoteca' ? ' productos' : ' platos') + '. Revisá nombres y precios antes de seguir; la IA puede equivocarse.', true);
          })
          .catch(function () { fin('Se cortó la conexión. Probá de nuevo o pegala a mano.'); });
      });
    });
  });

  function subirFotos(o, listo) {
    var k = (String(o.panel || '').match(/[?&]k=([^&]+)/) || [])[1] || '';
    var items = parsear($('lista').value, false).filter(function (it) { return FOTOS[it.nombre.toLowerCase()]; });
    if (o.rubro === 'turnos' || !k || !items.length) { listo(0); return; }
    var n = 0, fallas = 0;
    (function sig() {
      if (n >= items.length) { listo(fallas); return; }
      var it = items[n++];
      $('creandoTxt').textContent = 'Subiendo las fotos de los platos (' + n + ' de ' + items.length + ')…';
      fetch(API, { method: 'POST', body: JSON.stringify({ accion: 'salon_foto', slug: o.slug, k: decodeURIComponent(k), plato: it.nombre, foto: FOTOS[it.nombre.toLowerCase()] }) })
        .then(function (r) { return r.json(); }).then(function (x) { if (!x.ok) fallas++; sig(); }, function () { fallas++; sig(); });
    })();
  }

  // ── Profesionales ──
  function pintarProfes() {
    $('profes').innerHTML = S.profes.map(function (p, i) {
      var deporte = esCancha() ? '<select data-k="deporte" aria-label="Deporte"><option value="">Deporte</option>' + DEPORTES.map(function (d) { return '<option' + (d === p.deporte ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>' : '';
      return '<div class="profe" data-i="' + i + '"><input data-k="nombre" placeholder="' + (esCancha() ? 'Cancha ' + (i + 1) : esLavadero() ? 'Box ' + (i + 1) : 'Nombre') + '" maxlength="40" value="' + esc(p.nombre) + '">' + deporte + '<input data-k="' + (esCancha() ? 'detalle' : 'especialidad') + '" placeholder="' + (esCancha() ? 'Detalle (techada, césped…)' : esLavadero() ? 'Qué se hace (ej: lavado, detailing)' : esAlquileres() ? 'Ej: visitas, tasaciones' : 'Qué hace (ej: uñas y pies)') + '" maxlength="60" value="' + esc(esCancha() ? (p.detalle || '') : p.especialidad) + '">' +
        '<button type="button" aria-label="Quitar"' + (S.profes.length < 2 ? ' hidden' : '') + '>×</button>' +
        (esCancha() || esLavadero() ? '' : '<input data-k="mail" type="email" autocomplete="off" maxlength="80" placeholder="Mail de Google (opcional): ve sus turnos en su calendario" aria-label="Mail de Google (opcional)" value="' + esc(p.mail || '') + '">') + '</div>';
    }).join('');
  }
  // Canchas: el deporte va primero en la especialidad (ej. "Pádel, techada") y de ahí sale el deporte de cada cancha.
  var DEPORTES = ['Fútbol 5', 'Fútbol 7', 'Fútbol 8', 'Fútbol 11', 'Pádel', 'Tenis', 'Básquet', 'Vóley', 'Hockey', 'Squash'];
  function alCambiarProfe(e) {
    var r = e.target.closest('.profe'); if (!r) return;
    var p = S.profes[+r.getAttribute('data-i')]; p[e.target.getAttribute('data-k')] = e.target.value;
    if (esCancha()) p.especialidad = [p.deporte, p.detalle].filter(function (x) { return x && x.trim(); }).join(', ');
    guardarBorrador();
  }
  $('profes').addEventListener('input', alCambiarProfe);
  $('profes').addEventListener('change', alCambiarProfe);
  $('profes').addEventListener('click', function (e) { if (e.target.tagName !== 'BUTTON') return; S.profes.splice(+e.target.closest('.profe').getAttribute('data-i'), 1); pintarProfes(); });
  $('masProfe').onclick = function () { if (S.profes.length < 15) { S.profes.push({ nombre: '', especialidad: '' }); pintarProfes(); } };

  // ── Clases con cupo (rubro clases) ──
  function pintarClases() {
    $('clases').innerHTML = S.clases.map(function (c, i) {
      return '<div class="clase" data-i="' + i + '"><div class="c1"><input data-k="clase" placeholder="Clase (yoga, pilates, cerámica…)" maxlength="60" value="' + esc(c.clase) + '"><button type="button" aria-label="Quitar"' + (S.clases.length < 2 ? ' hidden' : '') + '>×</button></div>' +
        '<input data-k="dias" placeholder="Días: lunes y miércoles" maxlength="60" value="' + esc(c.dias) + '">' +
        '<div class="c3"><label><small>Hora</small><input data-k="hora" type="time" value="' + esc(c.hora) + '"></label><label><small>Minutos</small><input data-k="dur" inputmode="numeric" value="' + esc(c.dur) + '"></label><label><small>Cupo</small><input data-k="cupo" inputmode="numeric" value="' + esc(c.cupo) + '"></label></div>' +
        '<input data-k="profe" placeholder="Quién la da (opcional)" maxlength="40" value="' + esc(c.profe) + '"></div>';
    }).join('');
  }
  var DIA_RE = /\b(lu|ma|mi|ju|vi|sa|s\u00e1|do)/i;
  function clasesOk() {
    var n = 0, mal = '';
    S.clases.forEach(function (c) { if (!c.clase.trim() || mal) return; if (!DIA_RE.test(c.dias)) mal = 'Poné los días de "' + c.clase.trim() + '" (por ejemplo: lunes y miércoles).'; else if (!c.hora) mal = 'Poné la hora de "' + c.clase.trim() + '".'; else if (!(+c.cupo > 0)) mal = 'Poné el cupo de "' + c.clase.trim() + '".'; else n++; });
    return { n: n, mal: mal };
  }
  $('clases').addEventListener('input', function (e) { var r = e.target.closest('.clase'); S.clases[+r.getAttribute('data-i')][e.target.getAttribute('data-k')] = e.target.value; guardarBorrador(); });
  $('clases').addEventListener('click', function (e) { if (e.target.tagName !== 'BUTTON') return; S.clases.splice(+e.target.closest('.clase').getAttribute('data-i'), 1); pintarClases(); guardarBorrador(); });
  $('masClase').onclick = function () { if (S.clases.length < 40) { var u = S.clases[S.clases.length - 1] || {}; S.clases.push({ clase: '', dias: '', hora: '', dur: u.dur || '60', profe: u.profe || '', cupo: u.cupo || '10' }); pintarClases(); } };

  // ── Funciones ──
  function sync() {
    $('subDelivery').hidden = !$('delivery').checked;
    $('campoMesas').hidden = !$('pedido_mesa').checked;
    $('campoDemora').hidden = !$('delivery').checked && !$('retiro').checked;
    $('subFide').hidden = !$('fidelizacion').checked;
  }
  ['delivery', 'pedido_mesa', 'retiro', 'fidelizacion'].forEach(function (id) { $(id).addEventListener('change', sync); });

  // ── Medios de pago (casilleros + otro) ──
  function juntarMedios() {
    var m = [].slice.call(document.querySelectorAll('#pagos input:checked')).map(function (i) { return i.value; });
    var otro = $('medios_otro').value.trim(); if (otro) m.push(otro);
    $('medios_pago').value = m.length > 1 ? m.slice(0, -1).join(', ') + ' y ' + m[m.length - 1] : (m[0] || '');
  }
  function marcarMedios(v) {
    var resto = String(v || '').split(/\s*,\s*|\s+y\s+/).filter(Boolean), cajas = [].slice.call(document.querySelectorAll('#pagos input'));
    if (!resto.length) return;
    cajas.forEach(function (i) { var k = resto.findIndex(function (x) { return x.toLowerCase() === i.value.toLowerCase(); }); i.checked = k >= 0; if (k >= 0) resto.splice(k, 1); });
    $('medios_otro').value = resto.join(', ');
    juntarMedios();
  }
  $('pagos').addEventListener('change', function () { juntarMedios(); guardarBorrador(); });
  $('medios_otro').addEventListener('input', function () { juntarMedios(); guardarBorrador(); });

  // ── Validación por paso ──
  function tel(v) { return String(v || '').replace(/\D/g, '').length >= 8; }
  function validar(p) {
    if (p === 'rubro' && !S.rubro) return 'Elegí el tipo de negocio.';
    if (p === 'negocio') {
      if (esAlquileres() && !S.quien) return 'Elegí si sos propietario o una administración.';
      if (esProp() && $('responsable').value.trim().length < 2) { $('responsable').focus(); return 'Poné tu nombre.'; }
      if ($('nombre').value.trim().length < 2) { $('nombre').focus(); return 'Falta el nombre del negocio.'; }
      if (!tel($('whatsapp_local').value)) { $('whatsapp_local').focus(); return esProp() ? 'Revisá tu WhatsApp (con código de área).' : 'Revisá el WhatsApp del negocio (con código de área).'; }
      if ($('telefono_encargado').value && !tel($('telefono_encargado').value)) { $('telefono_encargado').focus(); return 'Revisá tu WhatsApp.'; }
      if ($('email').value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($('email').value.trim())) { $('email').focus(); return 'Revisá el mail.'; }
      if ($('link_maps').value && !/^https:\/\//.test($('link_maps').value.trim())) { $('link_maps').focus(); return 'El link de Maps tiene que empezar con https://'; }
    }
    if (p === 'horario' && !DIAS.some(function (d) { var x = S.horario[d]; return x.abre && x.d1 && x.h1; })) return 'Marcá al menos un día con horario.';
    if (p === 'lista' && !solo()) {
      var nServ = parsear($('lista').value, S.rubro === 'turnos').length, cls = clasesOk();
      if (esClases() && cls.mal) return cls.mal;
      if (S.tipo === 'Clases / estudio' && !nServ && !cls.n) return 'Cargá al menos una clase.';
      if (!nServ && S.tipo !== 'Clases / estudio') return esAlquileres() ? 'Cargá al menos un tipo de visita.' : S.rubro === 'turnos' ? 'Cargá al menos un servicio.' : 'Cargá al menos un plato.';
      var mailMal = S.profes.filter(function (x) { return x.nombre.trim() && x.mail && x.mail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.mail.trim()); })[0];
      if (S.rubro === 'turnos' && mailMal && !esCancha() && !esLavadero()) return 'Revisá el mail de ' + mailMal.nombre.trim() + '.';
      if (S.rubro === 'turnos' && nServ && !S.profes.some(function (x) { return x.nombre.trim(); })) return esCancha() ? 'Poné al menos una cancha.' : esLavadero() ? 'Poné al menos un box.' : esAlquileres() ? 'Poné al menos una persona que muestre las propiedades.' : 'Poné al menos una persona que atienda.';
    }
    if (p === 'funciones') {
      if ($('link_resena').value && !/^https:\/\//.test($('link_resena').value.trim())) return 'El link de reseñas tiene que empezar con https://';
      if (solo() && !$('fidelizacion').checked && !$('link_resena').value.trim()) return 'Prendé la tarjeta de visitas o poné el link de reseñas de Google.';
      if (S.rubro === 'restaurante' && $('pedido_mesa').checked && !(+$('mesas').value > 0)) return 'Poné cuántas mesas tenés.';
      if (!$('medios_pago').value) return 'Marcá al menos un medio de pago.';
    }
    return '';
  }

  // ── Datos y resumen ──
  var CAMPOS = ['nombre', 'direccion', 'link_maps', 'instagram', 'whatsapp_local', 'telefono_encargado', 'responsable', 'email', 'lista', 'intervalo',
    'reservas', 'delivery', 'retiro', 'pedido_mesa', 'mesas', 'costo_envio', 'pedido_minimo', 'zona_envio', 'demora', 'alias_pago', 'medios_pago',
    'fidelizacion', 'fidelizacion_meta', 'fidelizacion_premio', 'link_resena', 'clases_codigo_si', 'clases_pack', 'tema', 'acepta'];
  function datos() {
    var d = { rubro: S.rubro, tipo: S.tipo, horario: S.horario, profesionales: S.profes.filter(function (p) { return p.nombre.trim(); }) };
    CAMPOS.forEach(function (k) { var el = $(k); d[k] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
    if (S.rubro === 'turnos' || solo()) { d.reservas = d.delivery = d.retiro = d.pedido_mesa = false; d.mesas = 0; }
    if (solo()) d.lista = '';
    d.clases = esClases() ? S.clases.filter(function (c) { return c.clase.trim(); }) : [];
    if (!esClases()) d.clases_codigo_si = d.clases_pack = false;
    if (S.rubro !== 'turnos') d.tema = '';
    d.usuario = $('acc_usuario').value.trim().toLowerCase(); d.clave = $('acc_clave').value;
    if (esAlquileres()) { d.quien = S.quien; d.link_resena = ''; d.fidelizacion = false; }
    if (esProp()) {
      // El propietario no carga dirección, redes, horarios ni servicios: van valores fijos y él muestra sus propiedades.
      d.propietario = true; d.direccion = d.link_maps = d.instagram = d.telefono_encargado = '';
      d.lista = VISITA; d.horario = horarioProp();
      d.profesionales = [{ nombre: (d.responsable.split(' ')[0] || d.nombre).slice(0, 40), especialidad: 'Visitas' }];
    }
    return d;
  }
  function pintarResumen() {
    var d = datos(), items = parsear(d.lista, S.rubro === 'turnos');
    var abiertos = DIAS.filter(function (x) { return S.horario[x].abre; });
    var fun = solo() ? ['opiniones', d.fidelizacion && 'tarjeta de visitas'].filter(Boolean).join(' y ')
      : S.rubro === 'restaurante'
      ? [d.reservas && 'reservas', d.delivery && 'delivery', d.retiro && 'retiro', d.pedido_mesa && ('pedidos desde ' + d.mesas + ' mesas')].filter(Boolean).join(', ') || 'solo la carta'
      : esAlquileres() ? 'cobros, contratos, ajustes, reclamos y visitas'
      : 'turnos online cada ' + d.intervalo + ' min';
    var dias = abiertos.length + ' días (' + abiertos.map(function (x) { return x.slice(0, 3); }).join(', ') + ')';
    var filas = esProp()
      ? [['Nombre', d.nombre + ' · Propietario'], ['Vos', d.responsable], ['WhatsApp', d.whatsapp_local]]
      : [['Negocio', d.nombre + ' · ' + S.tipo + (esAlquileres() ? ' · Administración' : '')], ['Dirección', d.direccion || '—'], ['WhatsApp', d.whatsapp_local], [esAlquileres() ? 'Atiende' : 'Abre', dias]];
    if (!solo() && !esProp()) filas.push([esAlquileres() ? 'Visitas' : S.rubro === 'turnos' ? 'Servicios' : 'Carta', items.length + (esAlquileres() ? (items.length === 1 ? ' tipo de visita' : ' tipos de visita') : S.rubro === 'turnos' ? ' servicios' : ' platos')]);
    if (S.rubro === 'turnos' && !esProp() && (items.length || !esClases())) filas.push([esAlquileres() ? 'Muestran' : 'Equipo', d.profesionales.map(function (p) { return p.nombre; }).join(', ')]);
    if (esClases() && d.clases.length) filas.push(['Clases', d.clases.length + (d.clases.length === 1 ? ' clase por semana' : ' clases por semana') + (d.clases_codigo_si ? ' · solo con código' : '') + (d.clases_pack ? ' · con packs' : '')]);
    filas.push(['Funciones', fun]);
    if (S.rubro === 'turnos' && d.tema) { var et = document.querySelector('#estilos input:checked'); filas.push(['Estilo', et ? et.parentNode.textContent.trim() : d.tema]); }
    if (d.medios_pago && esAlquileres()) filas.push(['Cobro', d.medios_pago]);
    if (d.fidelizacion) filas.push(['Tarjeta', d.fidelizacion_meta + ' visitas' + (d.fidelizacion_premio ? ' · ' + d.fidelizacion_premio : '')]);
    $('resumen').innerHTML = filas.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('');
  }

  // ── Borrador en este equipo (por si se corta) ──
  function guardarBorrador() {
    try { var d = datos(); delete d.acepta; delete d.clave; delete d.usuario; localStorage.setItem(BORRADOR, JSON.stringify({ d: d, profes: S.profes, clases: S.clases, quien: S.quien, paso: actual })); } catch (e) {}
  }
  function cargarBorrador() {
    try {
      var b = JSON.parse(localStorage.getItem(BORRADOR) || 'null'); if (!b) return;
      var d = b.d || {};
      CAMPOS.forEach(function (k) { var el = $(k); if (!el || d[k] === undefined || k === 'acepta') return; if (el.type === 'checkbox') el.checked = !!d[k]; else el.value = d[k]; });
      if (d.horario) S.horario = d.horario;
      if (b.profes && b.profes.length) S.profes = b.profes;
      if (b.clases && b.clases.length) S.clases = b.clases;
      if (b.quien && !S.planInv) S.quien = b.quien;
      if (d.rubro) elegirRubro(d.rubro, d.tipo);
      if (d.medios_pago) marcarMedios(d.medios_pago);
      if (d.tema) [].forEach.call(document.querySelectorAll('#estilos input'), function (r) { r.checked = r.value === d.tema; });
    } catch (e) {}
  }

  // ── Usuario y contraseña del panel ──
  function sugerirUsuario() {
    var b = ($('responsable').value || $('nombre').value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/)[0] || '';
    return b.length >= 3 ? b : '';
  }
  function errorAcceso(d) {
    if (ADMIN && !INV && !d.usuario && !d.clave) return ''; // pruebas de Nodelico: se puede crear sin usuario (lo pide al primer ingreso)
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(d.usuario)) return 'Elegí un usuario para el panel: de 3 a 40 letras o números, sin espacios.';
    if (d.clave.length < 8) return 'La contraseña del panel tiene que tener al menos 8 caracteres.';
    if (d.clave !== $('acc_clave2').value) return 'Las dos contraseñas del panel no coinciden.';
    return '';
  }

  // ── Crear ──
  $('crear').onclick = function () {
    var d = datos();
    var ea = errorAcceso(d);
    if (ea) { $('error').textContent = ea; $('error').hidden = false; return; }
    if (!d.acepta) { $('error').textContent = 'Para seguir, marcá que aceptás.'; $('error').hidden = false; return; }
    $('error').hidden = true;
    ir('creando');
    var t = setTimeout(function () { $('creandoTxt').textContent = 'Ya casi. Estamos copiando tu planilla y cargando todo.'; }, 15000);
    fetch(API, { method: 'POST', body: JSON.stringify({ accion: 'alta_crear', inv: INV, k: ADMIN, datos: d }) })
      .then(function (r) { return r.json(); })
      .then(function (o) {
        clearTimeout(t);
        if (!o.ok) { ir('revisar'); $('error').textContent = o.error || 'No se pudo crear. Probá de nuevo.'; $('error').hidden = false; return; }
        try { localStorage.removeItem(BORRADOR); o.email = o.email || $('email').value.trim(); localStorage.setItem('nl_alta_listo_' + (INV || 'admin'), JSON.stringify(o)); } catch (e) {}
        subirFotos(o, function (fallas) {
          mostrarListo(o);
          if (fallas) avisar(fallas === 1 ? 'Una foto no se pudo subir. La podés cargar desde el panel, en Carta y stock.' : fallas + ' fotos no se pudieron subir. Las podés cargar desde el panel, en Carta y stock.');
        });
      })
      .catch(function () {
        clearTimeout(t); ir('revisar');
        $('error').textContent = 'Se cortó la conexión. Si tocaste dos veces, esperá un minuto y recargá: puede que ya esté creado.'; $('error').hidden = false;
      });
  };

  // Link al kit del local (kit.html), corto y legible: kit.html?l=local&k=código&n=Nombre…
  // (el formato viejo con todo codificado en el # parecía phishing para el detector de Chrome).
  function kitLink(o) {
    var q = new URLSearchParams(), sl = (String(o.panel).match(/[?&]l=([^&]+)/) || [])[1], k = (String(o.panel).match(/[?&]k=([^&]+)/) || [])[1];
    q.set('l', decodeURIComponent(sl || '')); q.set('k', decodeURIComponent(k || '')); q.set('n', o.nombre); q.set('r', o.rubro); q.set('t', o.tipo);
    var a = (String(o.pagina).match(/[?&]a=([^&]+)/) || [])[1]; if (a) q.set('a', decodeURIComponent(a));
    if (o.qr_mesas) q.set('m', '1');
    var s = (String(o.planilla || '').match(/\/d\/([A-Za-z0-9_-]{20,})/) || [])[1]; if (s) q.set('s', s);
    return new URL('kit.html', location.href).href.split(/[?#]/)[0] + '?' + q.toString();
  }

  function mostrarListo(o) {
    ULTIMO = o;
    // Deja lista en Cloudflare la pantalla del panel y la página: así abren al instante también la primera vez
    // (armarlas en Google tarda de 10 a 30 segundos en un local recién creado).
    try {
      var sl = (String(o.panel).match(/[?&]l=([^&]+)/) || [])[1], kp = (String(o.panel).match(/[?&]k=([^&]+)/) || [])[1];
      if (sl && kp) fetch('https://rapido.nodelico.com/_n/panel?l=' + sl + '&k=' + kp + '&vista=salon').catch(function () {});
      if (sl) fetch('https://rapido.nodelico.com/_n/pagina?l=' + sl).catch(function () {});
    } catch (e) {}
    pasos.forEach(function (p) { p.hidden = p.getAttribute('data-paso') !== 'listo'; });
    $('pasos').innerHTML = '';
    $('listoTitulo').textContent = o.nombre + ' ya tiene su página';
    $('lnkPagina').href = o.pagina; $('lnkPagina').textContent = o.pagina.replace(/^https:\/\//, '');
    if (o.usuario) $('listoLead').textContent = 'Guardá esta pantalla. Al panel entrás con tu usuario ' + o.usuario + ' y la contraseña que elegiste.';
    $('lnkPanel').href = o.panel; $('lnkPanel').textContent = o.panel.replace(/^https:\/\//, '');
    $('abrirPanel').href = o.panel;
    var esSolo = o.tipo === 'Opiniones y tarjeta';
    var alq = o.tipo === 'Administración de alquileres';
    $('paginaTxt').textContent = alq ? 'Tus propiedades disponibles y el acceso de tus inquilinos.' : 'La que abren tus clientes con el QR.';
    $('panelTxt').textContent = esSolo ? 'Las opiniones de tus clientes y las visitas de la tarjeta. Abrilo en el celu y agregalo a la pantalla de inicio.'
      : alq ? 'Cobros, contratos, reclamos y liquidaciones. Abrilo en el celu o la compu y agregalo a la pantalla de inicio.'
      : o.rubro === 'turnos'
      ? 'Tu agenda, tus clientes y tus números. Abrilo en el celu o la compu y agregalo a la pantalla de inicio.'
      : 'Pedidos, reservas, opiniones y stock. Abrilo en la tablet o la compu del local y agregalo a la pantalla de inicio.';
    if (o.qr_mesas) { $('tarjetaMesas').hidden = false; $('lnkMesas').href = o.qr_mesas; }
    var kit = kitLink(o); $('lnkKit').href = kit;
    $('kitWa').href = 'https://wa.me/?text=' + encodeURIComponent('Mi kit de Nodelico (' + o.nombre + '): página, panel, guía y ayuda en un solo link.\n' + kit);
    $('qr').innerHTML = '';
    // QR impreso = adentro del local (WiFi, carta, tarjeta, opinión). El link (sin t=) es para Instagram y WhatsApp.
    var qrTxt = alq || /[?&]a=/.test(o.pagina) ? o.pagina : o.pagina + (o.pagina.indexOf('?') < 0 ? '?' : '&') + 't=local';
    if (window.QRCode) new QRCode($('qr'), { text: qrTxt, width: 512, height: 512, colorDark: '#2B2622', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
    var sig = alq ? [
      'Cargá tus propiedades, contratos e inquilinos desde el panel (o importalos desde un Excel).',
      'Compartí el link de tu página con los interesados: ahí ven las propiedades disponibles y piden visita.',
      'Nodelico te va a escribir para compartirte la planilla y activar el asistente de WhatsApp.'
    ] : esSolo ? [
      'Imprimí el QR y ponelo en el mostrador o la vidriera.',
      'Nodelico te deja un sticker NFC en la caja: es el que suma las visitas a la tarjeta.',
      'El premio, las visitas y el link de reseñas se cambian desde tu planilla.'
    ] : [
      'Imprimí el QR y ponelo en la puerta, el mostrador o las mesas.',
      'Abrí tu página y fijate que esté todo bien. Precios, horarios y ' + (o.rubro === 'turnos' ? 'servicios' : 'platos') + ' se cambian desde tu planilla o el panel.',
      'Nodelico te va a escribir para compartirte la planilla y activar el asistente de WhatsApp.'
    ];
    $('sigue').innerHTML = sig.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    window.scrollTo(0, 0);
  }

  // Cartel y QR: cartel.js
  var ULTIMO = null;
  function cartel() { window.nlCartel(ULTIMO, $('qr')); }
  $('bajarCartel').onclick = cartel;

  $('bajarQr').onclick = function () { window.nlBajarQr($('qr'), (ULTIMO && ULTIMO.slug) || (($('lnkPagina').href.match(/l=([^&]+)/) || [])[1])); };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copiar]'); if (!b) return;
    var u = $(b.getAttribute('data-copiar')).href, ok = function () { var t = b.textContent; b.textContent = 'Copiado'; setTimeout(function () { b.textContent = t; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok, function () { prompt('Copiá el link:', u); }); else prompt('Copiá el link:', u);
  });

  // ── Arranque ──
  pintarProfes(); sync(); cargarBorrador(); sync();
  var rLink = RUBROS.buscar(q.get('r'));
  if (rLink) fijar(rLink);
  try {
    var listo = JSON.parse(localStorage.getItem('nl_alta_listo_' + (INV || 'admin')) || 'null');
    if (listo && listo.ok && INV) { mostrarListo(listo); return; }
  } catch (e) {}
  ir('inicio');
  revisarInvitacion();
})();
