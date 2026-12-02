// Alta de un negocio nuevo: junta los datos y los manda al backend (Apps Script), que arma todo.
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  // Lee fotos o un PDF de la carta con IA (n8n) y devuelve el texto para revisar.
  var CARTA_IA = 'https://cinnamon-mastodon.pikapod.net/webhook/carta-ia';
  var DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var TIPOS = {
    restaurante: ['Restaurante', 'Bar', 'Cafetería', 'Pizzería / delivery', 'Heladería', 'Vinoteca', 'Otro'],
    turnos: ['Peluquería', 'Estética', 'Uñas', 'Spa', 'Barbería', 'Cancha / complejo', 'Clases / estudio', 'Masajes / terapias', 'Otro']
  };
  // Tipos con botón propio en el paso 1: no se mezclan con la lista de peluquería y estética.
  var PROPIOS = ['Barbería', 'Cancha / complejo', 'Vinoteca', 'Opiniones y tarjeta', 'Clases / estudio', 'Masajes / terapias'];
  // Tipos que comparten botón: el de clases ofrece también masajes y terapias.
  var GRUPO = { 'Clases / estudio': ['Clases / estudio', 'Masajes / terapias'], 'Masajes / terapias': ['Clases / estudio', 'Masajes / terapias'] };
  var boton = function (t) { return GRUPO[t] ? GRUPO[t][0] : t; };
  var esClases = function () { return !!GRUPO[S.tipo]; };
  var esCancha = function () { return S.tipo === 'Cancha / complejo'; };
  // Solo opiniones y tarjeta: cualquier comercio, sin carta ni servicios (se saltea el paso de la lista).
  var solo = function () { return S.tipo === 'Opiniones y tarjeta'; };
  var q = new URLSearchParams(location.search);
  var INV = (q.get('inv') || '').trim(), ADMIN = (q.get('k') || '').trim();
  var BORRADOR = 'nl_alta_' + (INV || 'admin');
  var S = { rubro: '', tipo: '', horario: {}, profes: [{ nombre: '', especialidad: '' }], clases: [{ clase: '', dias: '', hora: '', dur: '60', profe: '', cupo: '10' }] };
  var $ = function (id) { return document.getElementById(id); };
  var pasos = [].slice.call(document.querySelectorAll('.paso'));
  var orden = ['inicio', 'rubro', 'negocio', 'horario', 'lista', 'funciones', 'revisar'];
  var actual = 'inicio';

  // ── Navegación ──
  function ir(nombre) {
    pasos.forEach(function (p) { p.hidden = p.getAttribute('data-paso') !== nombre; });
    actual = nombre;
    var i = orden.indexOf(nombre), h = '';
    for (var j = 1; j < orden.length; j++) h += '<i class="' + (i >= j ? 'on' : '') + '"></i>';
    $('pasos').innerHTML = i > 0 ? h : '';
    if (nombre === 'revisar') pintarResumen();
    window.scrollTo(0, 0);
    guardarBorrador();
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-sig],[data-atras]'); if (!t) return;
    var paso = function (d) { var i = orden.indexOf(actual) + d; if (orden[i] === 'lista' && solo()) i += d; return orden[Math.max(0, i)]; };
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
    if (!INV) { $('estadoInv').className = 'nota mal'; $('estadoInv').textContent = 'Para darte de alta necesitás el link que te pasó Nodelico.'; return; }
    fetch(API + '?alta=alta_invitacion&inv=' + encodeURIComponent(INV)).then(function (r) { return r.json(); }).then(function (o) {
      if (!o.ok) { $('estadoInv').className = 'nota mal'; $('estadoInv').textContent = o.error; return; }
      $('estadoInv').className = 'nota ok';
      $('estadoInv').textContent = o.para ? 'Invitación para ' + o.para + '. ¡Bienvenido!' : 'Tu invitación está lista.';
      if (o.para && !$('nombre').value) $('nombre').value = o.para;
      if (o.rubro && !S.rubro) elegirRubro(/turno|clase|yoga|pilates|gimnas|danza|idioma|cer[aá]mica|masaj|terap|pelu|est[eé]tica|u[ñn]as|spa|barber|cancha|complejo|p[aá]del|f[uú]tbol/i.test(o.rubro) ? 'turnos' : 'restaurante', /clase|yoga|pilates|gimnas|danza|idioma|cer[aá]mica/i.test(o.rubro) ? 'Clases / estudio' : /masaj|terap/i.test(o.rubro) ? 'Masajes / terapias' : /barber/i.test(o.rubro) ? 'Barbería' : (/cancha|complejo|p[aá]del|f[uú]tbol/i.test(o.rubro) ? 'Cancha / complejo' : (/vino|bodega|licorer|bebida/i.test(o.rubro) ? 'Vinoteca' : '')));
      $('empezar').disabled = false;
    }).catch(function () { $('estadoInv').className = 'nota mal'; $('estadoInv').textContent = 'No pudimos revisar la invitación. Revisá la conexión y recargá.'; });
  }
  $('empezar').onclick = function () { ir('rubro'); };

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
    $('listaTitulo').textContent = vino ? 'Tu catálogo' : rest ? 'Tu carta' : S.tipo === 'Clases / estudio' ? 'Tus clases' : 'Tus servicios';
    $('cartaBoton').textContent = 'Subir fotos o PDF';
    $('cartaEstado').className = '';
    $('cartaEstado').textContent = (vino ? '¿Ya tenés el catálogo armado?' : rest ? '¿Ya tenés la carta armada?' : '¿Ya tenés la lista de precios?') + ' Subí hasta 6 fotos o un PDF y la pasamos a texto. Después la revisás.';
    $('listaAyuda').textContent = vino
      ? 'Pegalo como lo tengas: un producto por línea con su precio. Los títulos (Tintos, Blancos, Espumantes…) arman las secciones.'
      : rest
      ? 'Pegala como la tengas: un plato por línea con su precio. Los títulos (Entradas, Postres…) arman las secciones.'
      : S.tipo === 'Clases / estudio'
      ? 'Cargá tus clases grupales con su cupo. Más abajo, si das sesiones individuales (masajes, clases particulares), ponelas una por línea con duración y precio.'
      : 'Uno por línea, con duración y precio. Los títulos arman las secciones. Si el precio varía, poné "desde".';
    $('lista').placeholder = vino
      ? 'Tintos\nMalbec Reserva 750 ml - Valle de Uco - $14.500\nCabernet Franc 750 ml $19.800\n\nBlancos\nTorrontés 750 ml $8.900\n\nEspumantes\nExtra Brut 750 ml $16.700'
      : rest
      ? 'Entradas\nProvoleta con orégano $9.500\nEmpanada de carne $2.200\n\nPrincipales\nMilanesa napolitana con papas - $16.500\n\nBebidas\nAgua sin gas $2.500'
      : (esCancha()
        ? 'Fútbol\nFútbol 5 (1 hora) - 60 min - $42.000\nFútbol 5 (1 h 30) - 90 min - $60.000\n\nPádel\nPádel (1 hora) - 60 min - $24.000'
        : esClases()
        ? (S.tipo === 'Masajes / terapias' ? 'Masajes\nMasaje descontracturante - 60 min - $28.000\nMasaje relajante - 60 min - $26.000\n\nTerapias\nReflexología - 45 min - $22.000' : 'Opcional: sesiones individuales (masajes, clases particulares)\nClase particular - 60 min - $25.000\nMasaje descontracturante - 60 min - $28.000')
        : S.tipo === 'Barbería'
        ? 'Corte - 40 min - $15.000\nCorte y barba - 1 h - $21.000\nBarba - 30 min - $9.000\nColor o platinado - 90 min - desde $30.000'
        : 'Corte\nCorte de mujer - 45 min - $18.000\nBrushing - 30 min - $9.000\n\nColor\nColor raíz - 90 min - desde $28.000\nMechas - 2 h - desde $45.000');
    $('profesTitulo').textContent = esCancha() ? '¿Qué canchas tenés?' : S.tipo === 'Clases / estudio' ? '¿Quién atiende las sesiones?' : '¿Quiénes atienden?';
    $('profesAyuda').textContent = esCancha() ? 'Cada cancha tiene su agenda. Elegí el deporte: al reservar, cada cliente ve solo las canchas de su deporte.' : S.tipo === 'Clases / estudio' ? 'Solo si cargaste sesiones individuales. Cada persona tiene su agenda.' : (/barber/i.test(S.tipo || '') ? 'Cada persona tiene su agenda. Si atendés solo vos, poné tu nombre.' : 'Cada persona tiene su agenda. En especialidad poné qué hace (ej: uñas, pestañas, cosmetología): al reservar, cada cliente ve solo a quien hace ese servicio. Si atendés solo vos, poné tu nombre.');
    $('masProfe').textContent = esCancha() ? 'Sumar otra cancha' : 'Sumar otra persona';
    pintarProfes();
    $('horarioAyuda').textContent = rest
      ? 'Marcá los días que abrís. Si cortás a la tarde, sumá el turno noche.'
      : 'Es el horario del local. Después cada persona puede tener el suyo en la planilla.';
    pintarHorario();
    pintarLista();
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
    var h = '<b>' + items.length + (S.tipo === 'Vinoteca' ? ' productos' : rest ? ' platos' : ' servicios') + '</b>, así se van a ver.' + (rest ? ' Si querés, tocá «+ Foto» para sumar la foto de ' + (S.tipo === 'Vinoteca' ? 'un producto.' : 'un plato.') : '') + '<table>', c = null;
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
      return '<div class="profe" data-i="' + i + '"><input data-k="nombre" placeholder="' + (esCancha() ? 'Cancha ' + (i + 1) : 'Nombre') + '" maxlength="40" value="' + esc(p.nombre) + '">' + deporte + '<input data-k="' + (esCancha() ? 'detalle' : 'especialidad') + '" placeholder="' + (esCancha() ? 'Detalle (techada, césped…)' : 'Qué hace (ej: uñas y pies)') + '" maxlength="60" value="' + esc(esCancha() ? (p.detalle || '') : p.especialidad) + '">' +
        '<button type="button" aria-label="Quitar"' + (S.profes.length < 2 ? ' hidden' : '') + '>×</button></div>';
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
      if ($('nombre').value.trim().length < 2) { $('nombre').focus(); return 'Falta el nombre del negocio.'; }
      if (!tel($('whatsapp_local').value)) { $('whatsapp_local').focus(); return 'Revisá el WhatsApp del negocio (con código de área).'; }
      if ($('telefono_encargado').value && !tel($('telefono_encargado').value)) { $('telefono_encargado').focus(); return 'Revisá tu WhatsApp.'; }
      if ($('email').value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($('email').value.trim())) { $('email').focus(); return 'Revisá el mail.'; }
      if ($('link_maps').value && !/^https:\/\//.test($('link_maps').value.trim())) { $('link_maps').focus(); return 'El link de Maps tiene que empezar con https://'; }
    }
    if (p === 'horario' && !DIAS.some(function (d) { var x = S.horario[d]; return x.abre && x.d1 && x.h1; })) return 'Marcá al menos un día con horario.';
    if (p === 'lista' && !solo()) {
      var nServ = parsear($('lista').value, S.rubro === 'turnos').length, cls = clasesOk();
      if (esClases() && cls.mal) return cls.mal;
      if (S.tipo === 'Clases / estudio' && !nServ && !cls.n) return 'Cargá al menos una clase.';
      if (!nServ && S.tipo !== 'Clases / estudio') return S.rubro === 'turnos' ? 'Cargá al menos un servicio.' : 'Cargá al menos un plato.';
      if (S.rubro === 'turnos' && nServ && !S.profes.some(function (x) { return x.nombre.trim(); })) return esCancha() ? 'Poné al menos una cancha.' : 'Poné al menos una persona que atienda.';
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
    return d;
  }
  function pintarResumen() {
    var d = datos(), items = parsear(d.lista, S.rubro === 'turnos');
    var abiertos = DIAS.filter(function (x) { return S.horario[x].abre; });
    var fun = solo() ? ['opiniones', d.fidelizacion && 'tarjeta de visitas'].filter(Boolean).join(' y ')
      : S.rubro === 'restaurante'
      ? [d.reservas && 'reservas', d.delivery && 'delivery', d.retiro && 'retiro', d.pedido_mesa && ('pedidos desde ' + d.mesas + ' mesas')].filter(Boolean).join(', ') || 'solo la carta'
      : 'turnos online cada ' + d.intervalo + ' min';
    var filas = [['Negocio', d.nombre + ' · ' + S.tipo], ['Dirección', d.direccion || '—'], ['WhatsApp', d.whatsapp_local], ['Abre', abiertos.length + ' días (' + abiertos.map(function (x) { return x.slice(0, 3); }).join(', ') + ')']];
    if (!solo()) filas.push([S.rubro === 'turnos' ? 'Servicios' : 'Carta', items.length + (S.rubro === 'turnos' ? ' servicios' : ' platos')]);
    if (S.rubro === 'turnos' && (items.length || !esClases())) filas.push(['Equipo', d.profesionales.map(function (p) { return p.nombre; }).join(', ')]);
    if (esClases() && d.clases.length) filas.push(['Clases', d.clases.length + (d.clases.length === 1 ? ' clase por semana' : ' clases por semana') + (d.clases_codigo_si ? ' · solo con código' : '') + (d.clases_pack ? ' · con packs' : '')]);
    filas.push(['Funciones', fun]);
    if (S.rubro === 'turnos' && d.tema) { var et = document.querySelector('#estilos input:checked'); filas.push(['Estilo', et ? et.parentNode.textContent.trim() : d.tema]); }
    if (d.fidelizacion) filas.push(['Tarjeta', d.fidelizacion_meta + ' visitas' + (d.fidelizacion_premio ? ' · ' + d.fidelizacion_premio : '')]);
    $('resumen').innerHTML = filas.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('');
  }

  // ── Borrador en este equipo (por si se corta) ──
  function guardarBorrador() {
    try { var d = datos(); delete d.acepta; localStorage.setItem(BORRADOR, JSON.stringify({ d: d, profes: S.profes, clases: S.clases, paso: actual })); } catch (e) {}
  }
  function cargarBorrador() {
    try {
      var b = JSON.parse(localStorage.getItem(BORRADOR) || 'null'); if (!b) return;
      var d = b.d || {};
      CAMPOS.forEach(function (k) { var el = $(k); if (!el || d[k] === undefined || k === 'acepta') return; if (el.type === 'checkbox') el.checked = !!d[k]; else el.value = d[k]; });
      if (d.horario) S.horario = d.horario;
      if (b.profes && b.profes.length) S.profes = b.profes;
      if (b.clases && b.clases.length) S.clases = b.clases;
      if (d.rubro) elegirRubro(d.rubro, d.tipo);
      if (d.medios_pago) marcarMedios(d.medios_pago);
      if (d.tema) [].forEach.call(document.querySelectorAll('#estilos input'), function (r) { r.checked = r.value === d.tema; });
    } catch (e) {}
  }

  // ── Crear ──
  $('crear').onclick = function () {
    var d = datos();
    if (!d.acepta) { $('error').textContent = 'Para seguir, marcá que aceptás.'; $('error').hidden = false; return; }
    $('error').hidden = true;
    ir('creando');
    var t = setTimeout(function () { $('creandoTxt').textContent = 'Ya casi. Estamos copiando tu planilla y cargando todo.'; }, 15000);
    fetch(API, { method: 'POST', body: JSON.stringify({ accion: 'alta_crear', inv: INV, k: ADMIN, datos: d }) })
      .then(function (r) { return r.json(); })
      .then(function (o) {
        clearTimeout(t);
        if (!o.ok) { ir('revisar'); $('error').textContent = o.error || 'No se pudo crear. Probá de nuevo.'; $('error').hidden = false; return; }
        try { localStorage.removeItem(BORRADOR); localStorage.setItem('nl_alta_listo_' + (INV || 'admin'), JSON.stringify(o)); } catch (e) {}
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

  function mostrarListo(o) {
    ULTIMO = o;
    pasos.forEach(function (p) { p.hidden = p.getAttribute('data-paso') !== 'listo'; });
    $('pasos').innerHTML = '';
    $('listoTitulo').textContent = o.nombre + ' ya tiene su página';
    $('lnkPagina').href = o.pagina; $('lnkPagina').textContent = o.pagina.replace(/^https:\/\//, '');
    $('lnkPanel').href = o.panel; $('lnkPanel').textContent = o.panel.replace(/^https:\/\//, '');
    $('abrirPanel').href = o.panel;
    var esSolo = o.tipo === 'Opiniones y tarjeta';
    $('panelTxt').textContent = esSolo ? 'Las opiniones de tus clientes y las visitas de la tarjeta. Abrilo en el celu y agregalo a la pantalla de inicio.'
      : o.rubro === 'turnos'
      ? 'Tu agenda, tus clientes y tus números. Abrilo en el celu o la compu y agregalo a la pantalla de inicio.'
      : 'Pedidos, reservas, opiniones y stock. Abrilo en la tablet o la compu del local y agregalo a la pantalla de inicio.';
    if (o.qr_mesas) { $('tarjetaMesas').hidden = false; $('lnkMesas').href = o.qr_mesas; }
    $('qr').innerHTML = '';
    if (window.QRCode) new QRCode($('qr'), { text: o.pagina, width: 512, height: 512, colorDark: '#2B2622', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
    var sig = esSolo ? [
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

  // Cartel A6 listo para imprimir: nombre del local, QR grande y el link.
  var ULTIMO = null;
  function cartel() {
    var o = ULTIMO || {}, qr = $('qr').querySelector('canvas') || $('qr').querySelector('img'); if (!qr) return;
    var W = 1240, H = 1748, c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'), barber = /barber/i.test(o.tipo || ''), turnos = o.rubro === 'turnos', esSolo = o.tipo === 'Opiniones y tarjeta';
    var tinta = barber ? '#141619' : '#2B2622', acento = barber ? '#B08D57' : '#C8553D', fondo = barber ? '#F3F1EE' : '#FBF7F1';
    var f = function (peso, tam) { return peso + ' ' + tam + 'px Montserrat, system-ui, sans-serif'; };
    var partir = function (txt, max, fuente) { x.font = fuente; var pal = String(txt).split(' '), l = [], a = ''; pal.forEach(function (p) { var t = a ? a + ' ' + p : p; if (x.measureText(t).width > max && a) { l.push(a); a = p; } else a = t; }); if (a) l.push(a); return l.slice(0, 2); };
    x.fillStyle = fondo; x.fillRect(0, 0, W, H);
    x.fillStyle = tinta; x.fillRect(0, 0, W, 520);
    x.textAlign = 'center'; x.fillStyle = '#D8CCBF'; x.font = f(600, 34);
    x.fillText(String(esSolo ? 'Tarjeta de beneficios' : o.tipo || (turnos ? 'Turnos online' : 'Carta y pedidos')).toUpperCase().split('').join(String.fromCharCode(8202)), W / 2, 150);
    x.fillStyle = '#FFFFFF';
    var lineas = partir(o.nombre || 'Tu negocio', W - 160, f(700, 96)), y0 = lineas.length > 1 ? 270 : 320;
    lineas.forEach(function (l, i) { x.fillText(l, W / 2, y0 + i * 110); });
    var card = 820, cx = (W - card) / 2, cy = 430;
    x.fillStyle = 'rgba(43,38,34,.10)'; x.beginPath(); x.roundRect ? x.roundRect(cx, cy + 14, card, card, 48) : x.rect(cx, cy + 14, card, card); x.fill();
    x.fillStyle = '#FFFFFF'; x.beginPath(); x.roundRect ? x.roundRect(cx, cy, card, card, 48) : x.rect(cx, cy, card, card); x.fill();
    var dib = function (img) {
      x.imageSmoothingEnabled = false; x.drawImage(img, cx + 70, cy + 70, card - 140, card - 140);
      x.fillStyle = tinta; x.font = f(700, 64);
      x.fillText(esSolo ? 'Escaneá y contanos' : turnos ? 'Escaneá y sacá tu turno' : 'Escaneá y mirá la carta', W / 2, 1400);
      x.fillStyle = '#7A6F66'; x.font = f(500, 38);
      x.fillText(esSolo ? 'Tu opinión nos ayuda y tus visitas suman premios' : turnos ? 'Elegís el servicio, el día y la hora' : 'Precios, horarios y novedades de hoy', W / 2, 1468);
      x.fillStyle = acento; x.fillRect(W / 2 - 60, 1540, 120, 6);
      x.fillStyle = '#9A8F86'; x.font = f(500, 30); x.fillText('Hecho con Nodelico', W / 2, 1640);
      var a = document.createElement('a'); a.download = 'cartel-' + (o.slug || 'local') + '.png'; a.href = c.toDataURL('image/png'); a.click();
    };
    var listo = function () { if (qr.tagName === 'CANVAS') dib(qr); else { var im = new Image(); im.onload = function () { dib(im); }; im.src = qr.src; } };
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load(f(700, 96)), document.fonts.load(f(500, 38))]).then(listo, listo); else listo();
  }
  $('bajarCartel').onclick = cartel;

  $('bajarQr').onclick = function () {
    var img = $('qr').querySelector('canvas') || $('qr').querySelector('img'); if (!img) return;
    var src = img.tagName === 'CANVAS' ? img : null, c = document.createElement('canvas'), m = 64, n = 512;
    c.width = c.height = n + m * 2;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    var dibujar = function (fuente) { x.drawImage(fuente, m, m, n, n); var a = document.createElement('a'); a.download = 'qr-' + (($('lnkPagina').href.match(/l=([^&]+)/) || [])[1] || 'local') + '.png'; a.href = c.toDataURL('image/png'); a.click(); };
    if (src) dibujar(src); else { var im = new Image(); im.onload = function () { dibujar(im); }; im.src = img.src; }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copiar]'); if (!b) return;
    var u = $(b.getAttribute('data-copiar')).href, ok = function () { var t = b.textContent; b.textContent = 'Copiado'; setTimeout(function () { b.textContent = t; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok, function () { prompt('Copiá el link:', u); }); else prompt('Copiá el link:', u);
  });

  // ── Arranque ──
  pintarProfes(); sync(); cargarBorrador(); sync();
  try {
    var listo = JSON.parse(localStorage.getItem('nl_alta_listo_' + (INV || 'admin')) || 'null');
    if (listo && listo.ok && INV) { mostrarListo(listo); return; }
  } catch (e) {}
  ir('inicio');
  revisarInvitacion();
})();
