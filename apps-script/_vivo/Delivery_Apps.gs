// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Pedidos de apps de delivery (11/12/2026): PedidosYa, Rappi u otra app en el panel del restaurante.
// - Hoy PedidosYa y Rappi solo dejan conectar software aprobado como integrador (NDA, contacto comercial).
//   Mientras tanto el local carga el pedido en dos toques desde Pedidos › "Pedido de app":
//   app, número de pedido de la app, platos, total cobrado en la app y % de comisión.
// - El pedido entra a la hoja Pedidos como cualquier otro (Entrega = nombre de la app, Pago = "App de delivery"),
//   así lo ven Pedidos y Cocina, descuenta stock, suma en Caja (aparte del efectivo) y en Números.
// - Columnas nuevas en Pedidos (se crean solas): App, Nº app, Comisión %, Comisión.
// - Números › "Apps de delivery": por app, pedidos, vendido, comisión y lo que le queda al local,
//   comparado con los pedidos propios (página, WhatsApp, mostrador) que no pagan comisión.
// - El % de comisión de cada app se recuerda en Configuración (da_comision_<app>).
// Acción: salon_apps (op ver | cargar). Ganchos: Resto_Plus (rpQue_ › daQue_, rpPanel_ › daPanel_),
// Panel_Pro (ppPedidos_ y ppCajaCuenta_ aceptan el medio DA_PAGO).
// ════════════════════════════════════════════════════════════════════════════

var DA_PAGO = 'App de delivery';
var DA_APPS = ['PedidosYa', 'Rappi'];
var DA_COLS = ['App', 'Nº app', 'Comisión %', 'Comisión'];
var DA_PROPIOS = ['Mesa', 'Retiro', 'Delivery'];

if (typeof RP_ACC !== 'undefined') RP_ACC.salon_apps = function (b) { return daApps_(b); };
(function () {
  if (typeof EX_ACCIONES === 'undefined') return;
  EX_ACCIONES.salon_apps = function (b) {
    var op = String((b && b.op) || 'ver');
    if (typeof PP_MEMO !== 'undefined') PP_MEMO = op === 'ver' ? {} : null;
    try { return daApps_(b); } finally { if (typeof PP_MEMO !== 'undefined') PP_MEMO = null; }
  };
})();

function daRol_() { return (typeof PP_ROL !== 'undefined' && PP_ROL) ? PP_ROL : { rol: 'Dueño', perms: [] }; }
function daVeNumeros_() { var p = daRol_(); return p.rol === 'Dueño' || (p.rol === 'Encargado' && (p.perms || []).indexOf('numeros') >= 0); }
function daClave_(app) { return 'da_comision_' + String(app || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); }
function daPct_(v) {
  var s = String(v == null ? '' : v).replace('%', '').replace(',', '.').trim(); if (s === '') return null;
  var n = Number(s); if (!isFinite(n)) return null; return Math.max(0, Math.min(60, Math.round(n * 10) / 10));
}
// Nombre de la app: PedidosYa / Rappi tal cual; otra, con mayúscula y sin caracteres raros.
function daApp_(v) {
  var s = ppTxt_(v, 30).replace(/[^\wÁÉÍÓÚÑáéíóúñ .&-]/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  var std = DA_APPS.filter(function (a) { return a.toLowerCase().replace(/\s/g, '') === s.toLowerCase().replace(/\s/g, ''); })[0];
  if (std) return std;
  if (DA_PROPIOS.concat(['Otro', 'Otra']).some(function (x) { return ppMismo_(x, s); })) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function daApps_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  if (!ss.getSheetByName('Pedidos')) return { ok: false, error: 'Este local no toma pedidos.' };
  if (op === 'cargar') return daCargar_(c, b.form || {});
  return daVer_(c, +b.dias || 30);
}

// Apps conocidas (las dos grandes + las que ya cargó el local) con su comisión guardada.
function daLista_(ss, cfg) {
  var vistas = {};
  DA_APPS.forEach(function (a) { vistas[a] = 1; });
  ppLeer_(ss, 'Pedidos').forEach(function (r) { var a = String(r.App || '').trim(); if (a && !vistas[a]) vistas[a] = 1; });
  return Object.keys(vistas).slice(0, 8).map(function (a) { var p = daPct_(cfg[daClave_(a)]); return { nombre: a, comision: p }; });
}

function daVer_(c, dias) {
  var ss = c.ss, cfg = c.cfg || {}, r = { ok: true, apps: daLista_(ss, cfg), pago: DA_PAGO };
  if (!daVeNumeros_()) return r;
  dias = [7, 30, 90].indexOf(dias) >= 0 ? dias : 30;
  var desde = ppInicioHoy_() - (dias - 1) * 864e5, por = {}, propios = { n: 0, total: 0 };
  ppLeer_(ss, 'Pedidos').forEach(function (f) {
    if (!f.ID || /cancel/i.test(f.Estado || '') || ppCuando_(f['Fecha y hora']) < desde) return;
    var app = String(f.App || '').trim(), total = ppPlata_(f.Total);
    if (!app) { if (DA_PROPIOS.indexOf(String(f.Entrega || '')) >= 0) { propios.n++; propios.total += total; } return; }
    var x = por[app] = por[app] || { app: app, n: 0, total: 0, comision: 0 };
    x.n++; x.total += total; x.comision += ppPlata_(f['Comisión']);
  });
  var lista = Object.keys(por).map(function (k) { var x = por[k]; x.neto = x.total - x.comision; return x; }).sort(function (a, b) { return b.total - a.total; });
  var tot = lista.reduce(function (s, x) { return { n: s.n + x.n, total: s.total + x.total, comision: s.comision + x.comision }; }, { n: 0, total: 0, comision: 0 });
  r.resumen = { dias: dias, apps: lista, total: tot, propios: propios };
  return r;
}

function daCargar_(c, f) {
  var ss = c.ss, cfg = c.cfg || {}, err = function (e) { return { ok: false, error: e }; };
  var app = daApp_(f.app); if (!app) return err('¿De qué app es el pedido?');
  var nro = ppTxt_(f.nro, 30).replace(/[^\w#.-]/g, '');
  var menu = ppMenu_(ss), lineas = [], faltan = [], deCarta = 0;
  (Array.isArray(f.items) ? f.items.slice(0, 40) : []).forEach(function (it) {
    var cant = Math.max(0, Math.min(50, parseInt(it && it.cant, 10) || 0)); if (!cant) return;
    var m = menu[String(it.plato || '').trim().toLowerCase()];
    if (!m) { faltan.push(ppTxt_(it.plato, 40)); return; }
    deCarta += ppPlata_(m.Precio) * cant; lineas.push(cant + ' x ' + String(m.Plato).trim());
  });
  if (faltan.length) return err('No está en la carta: ' + faltan.join(', ') + '.');
  if (!lineas.length) return err('Agregá al menos un plato.');
  var total = String(f.total == null ? '' : f.total).trim() === '' ? deCarta : ppPlata_(f.total);
  if (total <= 0) return err('Poné el total que cobró la app.');
  if (total > 50000000) return err('Revisá el total.');
  var pct = daPct_(f.comision); if (pct === null) pct = daPct_(cfg[daClave_(app)]); if (pct === null) pct = 0;
  var comision = Math.round(total * pct / 100);
  // El nombre arranca con la app: así se ve en Pedidos, Cocina y Caja sin pedir nada más al servidor.
  var cli = ppTxt_(f.nombre, 40), nombre = (app + (nro ? ' #' + nro : '') + (cli ? ' · ' + cli : '')).slice(0, 80);
  return ppLock_(function () {
    var sh = ss.getSheetByName('Pedidos'); ppCols_(sh, DA_COLS); daPermitir_(sh, 'Entrega', app); daPermitir_(sh, 'Pago', DA_PAGO);
    if (nro && ppLeer_(ss, 'Pedidos').some(function (r) { return ppMismo_(r.App, app) && ppMismo_(r['Nº app'], nro) && !/cancel/i.test(r.Estado || ''); }))
      return err('El pedido #' + nro + ' de ' + app + ' ya está cargado.');
    var id = ppId_('P');
    var fila = { Comercio_ID: c.L && c.L.cid || '', ID: id, 'Fecha y hora': ppAhora_(), Nombre: nombre, WhatsApp: '', Pedido: lineas.join(', '), Total: total,
      Entrega: app, 'Dirección': '', Pago: DA_PAGO, Estado: 'Nuevo', Notas: ppTxt_(f.nota, 300), App: app, 'Nº app': nro ? "'" + nro : '', 'Comisión %': pct, 'Comisión': comision };
    if (nlEncabezados_(sh).indexOf('Origen') >= 0) fila.Origen = app;
    nlAgregar_(ss, 'Pedidos', fila, 'ID');
    var guardada = daPct_(cfg[daClave_(app)]);
    if (String(f.comision == null ? '' : f.comision).trim() !== '' && guardada !== pct) {
      try { nlActualizar_(ss, 'Configuración', 'Clave', { Clave: daClave_(app), Valor: pct }, true); } catch (e) { console.log('Comisión app: ' + e); }
    }
    return { ok: true, id: id, app: app, total: total, comision: comision, neto: total - comision };
  });
}

// Las planillas de restaurante traen listas desplegables en Entrega (Delivery/Retiro/Mesa) y Pago que rechazan otros valores:
// se suma la app (o "App de delivery") a la lista para que la fila se guarde completa.
function daPermitir_(sh, col, valor) {
  try {
    var c = nlEncabezados_(sh).indexOf(col) + 1, T = SpreadsheetApp.DataValidationCriteria; if (!c || !T) return;
    var dv = sh.getRange(4, c).getDataValidation(); if (!dv || dv.getCriteriaType() !== T.VALUE_IN_LIST) return;
    var lista = (dv.getCriteriaValues()[0] || []).map(String); if (lista.indexOf(valor) >= 0) return;
    sh.getRange(4, c, Math.max(sh.getMaxRows() - 3, 1), 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista.concat([valor]), true).setAllowInvalid(false).build());
  } catch (e) { console.log('daPermitir_ ' + col + ': ' + e); }
}

// Historial del panel (lo llama rpQue_).
function daQue_(b, r) {
  if (String(b.op || 'ver') !== 'cargar') return null;
  var f = b.form || {};
  return ['Pedido de app', String(r && r.app || f.app || '').slice(0, 30) + (f.nro ? ' #' + String(f.nro).slice(0, 30) : '') + (r && r.total ? ' · $' + r.total : '')];
}

// ── Panel: botón "Pedido de app" en Pedidos y bloque en Números (lo llama rpPanel_) ──
function daPanel_(html, V, L) {
  try {
    if (!V || !V.ok || html.indexOf('id="nuevo-pd"') < 0) return html;
    var p = daRol_();
    if (p.rol === 'Mozo' || p.rol === 'Cocina') return html;
    var datos = { numeros: daVeNumeros_(), apps: DA_APPS };
    var i = html.lastIndexOf('</body>');
    return html.slice(0, i) + '<style>' + DA_CSS_ + '</style><script>var DA=' + JSON.stringify(datos).replace(/</g, '\\u003c') + ';(' + daCliente_.toString() + ')();</script>' + html.slice(i);
  } catch (e) { console.log('daPanel_: ' + e); return html; }
}

var DA_CSS_ = [
  '.da-chip{display:inline-block;font-size:11.5px;font-weight:700;border-radius:99px;padding:2px 9px;margin-left:6px;vertical-align:1px;background:#FBE9E3;color:#A33B22}',
  '.da-chip.rappi{background:#FDEBE7;color:#C6361C}.da-chip.pya{background:#FCE4E8;color:#B0123B}',
  '.da-neto{margin:2px 0 0;font-size:13.5px;color:var(--mut,#7A6F66)}.da-neto b{color:var(--ink,#2B2622)}',
  '#da-num{margin:0 0 22px}#da-num h2{margin-bottom:10px}',
  '.da-card{background:#fff;border:1px solid var(--line,#E7E1DA);border-radius:16px;padding:16px 18px}',
  '.da-tab{width:100%;border-collapse:collapse;font-size:14.5px}.da-tab th{text-align:right;font-size:12px;font-weight:700;color:var(--mut,#7A6F66);padding:0 0 8px}',
  '.da-tab th:first-child,.da-tab td:first-child{text-align:left}.da-tab td{text-align:right;padding:9px 0;border-top:1px solid var(--line2,#F1ECE6);font-variant-numeric:tabular-nums}',
  '.da-tab td.com{color:#A33B22}.da-tab tr.tot td{font-weight:800}',
  '.da-nota{margin:12px 0 0;font-size:13.5px;line-height:1.45;color:var(--ink2,#4A423C)}',
  '.da-vacio{font-size:14px;color:var(--mut,#7A6F66)}',
  '@media (max-width:640px){.da-tab{font-size:13.5px}.da-tab .opc{display:none}}'
].join('\n');

// ── Código del navegador (usa api, abrir, seg, ligarSeg, segVal, val, esc, plata, CARTA, cargarAhora, estado del panel) ──
function daCliente_() {
  var APPS = null, NMD_DA = 30;
  function $(id) { return document.getElementById(id); }
  function pct(v) { var n = Number(String(v == null ? '' : v).replace('%', '').replace(',', '.')); return isFinite(n) && String(v).trim() !== '' ? Math.max(0, Math.min(60, n)) : null; }
  function cargarApps() { return api({ accion: 'salon_apps', op: 'ver', dias: NMD_DA }).then(function (r) { if (r && r.ok) APPS = r; return r; }).catch(function () { return null; }); }

  function nuevoPedidoApp() {
    var CANT = {}, totalMano = false, app = DA.apps[0];
    var com = function (a) { var x = (APPS && APPS.apps || []).filter(function (y) { return y.nombre === a; })[0]; return x && x.comision != null ? x.comision : ''; };
    var dibujar = function () {
      var t = 0, h = '';
      (CARTA || []).forEach(function (p, i) {
        if (!p.hay && !CANT[i]) return; var c = CANT[i] || 0; t += c * p.precio;
        h += '<div class="pk"><span class="n">' + esc(p.plato) + '</span><span class="p">' + plata(p.precio) + '</span><span class="st"><button type="button" data-i="' + i + '" data-d="-1">−</button><span>' + c + '</span><button type="button" data-i="' + i + '" data-d="1">+</button></span></div>';
      });
      var pk = $('da-pk'); if (!pk) return;
      pk.innerHTML = CARTA ? h || '<div class="pk"><span class="n">No hay platos con stock.</span></div>' : '<div class="pk"><span class="n">Cargando la carta…</span></div>';
      if (!totalMano) $('da-t').value = t ? t : '';
      pk.querySelectorAll('button').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-i'); CANT[i] = Math.max(0, Math.min(50, (CANT[i] || 0) + (+b.getAttribute('data-d')))); dibujar(); }; });
      neto();
    };
    var neto = function () {
      var t = Number(String(val('da-t')).replace(/\D/g, '')) || 0, p = pct(val('da-c')), e = $('da-neto'); if (!e) return;
      e.innerHTML = t && p != null ? 'La app se queda con <b>' + plata(Math.round(t * p / 100)) + '</b>. A vos te quedan <b>' + plata(t - Math.round(t * p / 100)) + '</b>.' : 'Poné la comisión que te cobra la app para ver cuánto te queda.';
    };
    abrir('Pedido de app',
      '<p class="ayuda" style="margin:0 0 12px">Cargá acá los pedidos que te entran por PedidosYa, Rappi u otra app, así pasan a la cocina y suman en caja, stock y números.</p>' +
      seg('da-app', DA.apps.concat(['Otra']), app) + '<div id="da-otra"></div>' +
      '<div class="fila2"><div><label class="f" for="da-nro">Nº de pedido en la app</label><input class="in" id="da-nro" maxlength="30" inputmode="numeric" autocomplete="off" placeholder="Ej. 48213"></div>' +
      '<div><label class="f" for="da-n">Cliente (opcional)</label><input class="in" id="da-n" maxlength="60" autocomplete="off"></div></div>' +
      '<label class="f">Platos</label><div class="picker" id="da-pk"></div>' +
      '<div class="fila2"><div><label class="f" for="da-t">Total que cobró la app</label><input class="in" id="da-t" inputmode="numeric" placeholder="$"></div>' +
      '<div><label class="f" for="da-c">Comisión de la app (%)</label><input class="in" id="da-c" inputmode="decimal" maxlength="5" placeholder="Ej. 25" value="' + esc(com(app)) + '"></div></div>' +
      '<p class="da-neto" id="da-neto"></p>' +
      '<label class="f" for="da-o">Nota para la cocina (opcional)</label><input class="in" id="da-o" maxlength="300">',
      function () {
        var items = []; for (var i in CANT) if (CANT[i]) items.push({ plato: CARTA[i].plato, cant: CANT[i] });
        var a = segVal('da-app'); if (a === 'Otra') a = val('da-on');
        return api({ accion: 'salon_apps', op: 'cargar', form: { app: a, nro: val('da-nro'), nombre: val('da-n'), items: items, total: String(val('da-t')).replace(/\D/g, ''), comision: val('da-c'), nota: val('da-o') } })
          .then(function (r) { if (r.ok) { if (typeof cargarAhora === 'function') cargarAhora(); cargarApps(); } return r; });
      });
    var b = $('m-ok'); if (b) b.textContent = 'Mandar a la cocina';
    var otra = function (v) {
      $('da-otra').innerHTML = v === 'Otra' ? '<label class="f" for="da-on">¿Qué app?</label><input class="in" id="da-on" maxlength="30" autocomplete="off" placeholder="Nombre de la app">' : '';
      if (v !== 'Otra') { var c = com(v); $('da-c').value = c; } else $('da-c').value = '';
      neto();
    };
    ligarSeg('da-app', otra); otra(app);
    $('da-t').oninput = function () { totalMano = true; neto(); };
    $('da-c').oninput = neto;
    dibujar();
    if (!CARTA) api({ accion: 'salon_datos', parte: 'carta' }).then(function (r) { if (r.ok) { CARTA = r.carta; dibujar(); } });
    if (!APPS) cargarApps().then(function () { var a = segVal('da-app'); if (a !== 'Otra' && !val('da-c')) { $('da-c').value = com(a); neto(); } });
  }

  // Botón al lado de "Cargar pedido"
  var bt = $('nuevo-pd');
  if (bt && !$('nuevo-pd-app')) {
    var n = document.createElement('button'); n.className = 'btn sec'; n.id = 'nuevo-pd-app'; n.type = 'button';
    n.innerHTML = '+ Pedido de app'; n.style.marginLeft = '8px'; n.onclick = nuevoPedidoApp;
    bt.parentNode.insertBefore(n, bt.nextSibling);
  }

  // Etiqueta de la app en las tarjetas de pedidos y cocina (el nombre del pedido empieza con la app).
  function nombres() { var n = DA.apps.slice(); (APPS && APPS.apps || []).forEach(function (a) { if (n.indexOf(a.nombre) < 0) n.push(a.nombre); }); return n; }
  function marcar() {
    var ns = nombres();
    document.querySelectorAll('.card').forEach(function (c) {
      var big = c.querySelector('.big'), tipo = c.querySelector('.tipo'); if (!big || !tipo || tipo.getAttribute('data-da')) return;
      var t = (big.textContent || '').trim(), app = ns.filter(function (a) { return t.indexOf(a + ' #') === 0 || t.indexOf(a + ' ·') === 0 || t === a; })[0];
      if (!app) return;
      tipo.setAttribute('data-da', '1'); tipo.textContent = app; tipo.classList.add('da-chip');
      if (app === 'PedidosYa') tipo.classList.add('pya'); else if (app === 'Rappi') tipo.classList.add('rappi');
    });
  }
  marcar();
  try { new MutationObserver(marcar).observe(document.querySelector('main') || document.body, { childList: true, subtree: true }); } catch (e) {}

  // Números › Apps de delivery
  function dibujarNumeros(r) {
    var nm = $('nm'); if (!nm || !r || !r.resumen) return;
    var box = $('da-num'); if (!box) { box = document.createElement('div'); box.id = 'da-num'; nm.parentNode.insertBefore(box, nm.nextSibling); }
    var R = r.resumen, h = '<h2>Apps de delivery · últimos ' + R.dias + ' días</h2><div class="da-card">';
    if (!R.apps.length) h += '<div class="da-vacio">Todavía no cargaste pedidos de apps. Usá "+ Pedido de app" en Pedidos y acá vas a ver cuánto vendiste por cada una y cuánto se llevó de comisión.</div>';
    else {
      h += '<table class="da-tab"><tr><th>App</th><th>Pedidos</th><th class="opc">Vendido</th><th>Comisión</th><th>Te quedó</th></tr>' +
        R.apps.map(function (x) { return '<tr><td>' + esc(x.app) + '</td><td>' + x.n + '</td><td class="opc">' + plata(x.total) + '</td><td class="com">' + plata(x.comision) + '</td><td>' + plata(x.neto) + '</td></tr>'; }).join('') +
        (R.apps.length > 1 ? '<tr class="tot"><td>Total apps</td><td>' + R.total.n + '</td><td class="opc">' + plata(R.total.total) + '</td><td class="com">' + plata(R.total.comision) + '</td><td>' + plata(R.total.total - R.total.comision) + '</td></tr>' : '') +
        '<tr><td>Tus pedidos propios</td><td>' + R.propios.n + '</td><td class="opc">' + plata(R.propios.total) + '</td><td>$0</td><td>' + plata(R.propios.total) + '</td></tr></table>';
      if (R.total.comision > 0) h += '<p class="da-nota">Las apps se llevaron <b>' + plata(R.total.comision) + '</b> en ' + R.dias + ' días. Cada cliente que vuelve a pedirte por tu página o tu WhatsApp, en vez de por la app, te ahorra esa comisión.</p>';
    }
    box.innerHTML = h + '</div>';
  }
  function numeros() { if (!DA.numeros) return; setTimeout(function () { cargarApps().then(dibujarNumeros); }, 50); }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('nav button[data-t="numeros"], [data-nd]'); if (!t) return;
    var d = +t.getAttribute('data-nd'); if (d) NMD_DA = d; numeros();
  }, true);
  if (document.querySelector('#t-numeros.on')) numeros();
}
