// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Resto Plus (2/12/2026): lo que le faltaba al panel de restaurantes y locales de pedidos.
// 1. Mozos y propinas: quién atendió cada mesa (la abre el mozo o la asigna el encargado) y sus ventas y propinas.
// 2. Delivery: repartidor por pedido, hora de salida y de entrega, minutos de entrega y demorados.
// 3. Compras y proveedores: cada compra suma al stock (ingredientes o productos por unidad) y puede salir de la caja.
// 4. Stock por unidad (vinotecas y productos envasados): Menú › "Stock"; cada venta descuenta y en 0 queda sin stock.
// 5. Gift cards para restaurantes, bares y vinotecas (pestaña Gift_Cards, página ?l=slug&gc=CODIGO).
// 6. Gustos de helado: pestaña Gustos (Hay Sí/No), se ven en la página.
// 7. Estilo del local (temas de Temas.gs) en la página y el panel.
// 8. Avisos al celular con el panel cerrado (Web Push por el Worker de Cloudflare, gratis).
// 9. Resumen al dueño cuando cierra la caja (mail; respeta RESUMEN_MODO como el resumen de cada noche).
// Ganchos: Pagina_Local (doGet rpInterceptar_, nlAgregar_ rpTrasAgregar_, página rpPagina_, panel rpPanel_),
// Panel_Pro (ppPuede_ rpPuede_, ppEsLectura_ RP_ACC, ppQue_ rpQue_, ppAnotar_ rpTrasCambio_), Resumen_Diario (rpYaMandado_).
// ════════════════════════════════════════════════════════════════════════════

var RP_ACC = {
  salon_mozos: function (b) { return rpMozos_(b); },
  salon_reparto: function (b) { return rpReparto_(b); },
  salon_compras: function (b) { return rpCompras_(b); },
  salon_gift: function (b) { return rpGift_(b); },
  salon_gustos: function (b) { return rpGustos_(b); },
  salon_estilo: function (b) { return rpEstilo_(b); },
  salon_avisos: function (b) { return rpAvisos_(b); },
  salon_opiniones: function (b) { return rpOpiniones_(b); },
  salon_calendario: function (b) { return typeof gcResto_ === 'function' ? gcResto_(b) : { ok: false, error: 'No disponible.' }; } // Calendario.gs
};
(function () {
  if (typeof EX_ACCIONES === 'undefined') return;
  Object.keys(RP_ACC).forEach(function (k) {
    EX_ACCIONES[k] = function (b) {
      var op = String((b && b.op) || 'ver');
      if (typeof PP_MEMO !== 'undefined') PP_MEMO = op === 'ver' ? {} : null;
      try { return RP_ACC[k](b); } finally { if (typeof PP_MEMO !== 'undefined') PP_MEMO = null; }
    };
  });
})();
var RP_BORDE = 'https://rapido.nodelico.com';
var RP_MOZO_COLS = ['Fecha y hora', 'Mesa', 'Mozo', 'Cómo'];
var RP_PROP_COLS = ['ID', 'Fecha y hora', 'Mozo', 'Mesa', 'Monto', 'Medio', 'Cargó'];
var RP_PROV_COLS = ['Proveedor', 'Qué vende', 'WhatsApp', 'Notas'];
var RP_COMP_COLS = ['ID', 'Fecha', 'Proveedor', 'Detalle', 'Total', 'Pagado', 'Medio', 'Cargó'];
var RP_GIFT_COLS = ['Código', 'Para', 'De', 'Monto', 'Saldo', 'Mensaje', 'Creada', 'Vence', 'Estado', 'Link', 'Notas'];
var RP_GUST_COLS = ['Gusto', 'Tipo', 'Hay'];
var RP_AV_COLS = ['Endpoint', 'p256dh', 'auth', 'Quién', 'Rol', 'Qué', 'Creado'];

function rpQuien_() { return (typeof PP_ROL !== 'undefined' && PP_ROL) ? { n: PP_ROL.nombre, rol: PP_ROL.rol } : { n: 'Dueño', rol: 'Dueño' }; }
function rpNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
function rpDesde_(dias) { return ppInicioHoy_() - (Math.max(1, Math.min(90, parseInt(dias, 10) || 1)) - 1) * 864e5; }
function rpPlata_(n) { return '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function rpEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function rpSlugDe_(ss) {
  var id = ss.getId(), L = nlLocales_();
  for (var s in L) if (L[s].sheet === id) return s;
  return '';
}
function rpCajaMov_(ss, tipo, medio, monto, detalle) {
  if (!monto || !ss.getSheetByName('Caja')) return false;
  var est = ppCajaEstado_(ss); if (!est.abierta) return false;
  nlAgregar_(ss, 'Caja', { ID: ppId_('C'), 'Fecha y hora': ppAhora_(), Tipo: tipo, Medio: PP_PAGOS.indexOf(medio) >= 0 ? medio : 'Efectivo', Monto: monto, Detalle: ppTxt_(detalle, 120) }, 'ID');
  return true;
}
function rpEsDelivery_(tipo) { return /deliv|env[ií]o|domicil/i.test(String(tipo || '')); }
function rpMin_(a, b) { return a && b && b > a ? Math.round((b - a) / 6e4) : null; }

// ── 1. Mozos y propinas ──
function rpAsignaciones_(ss, desde) {
  if (!ss.getSheetByName('Mozos_Mesas')) return [];
  return ppLeer_(ss, 'Mozos_Mesas').map(function (r) { return { t: ppCuando_(r['Fecha y hora']), mesa: ppPlata_(r.Mesa), mozo: String(r.Mozo || '').trim(), como: String(r['Cómo'] || '') }; })
    .filter(function (a) { return a.mesa && a.mozo && a.t >= desde - 864e5; }).sort(function (a, b) { return a.t - b.t; });
}
function rpMozoDe_(asig, mesa, t) {
  var m = '';
  for (var i = 0; i < asig.length; i++) { var a = asig[i]; if (a.t > t + 6e4) break; if (a.mesa === mesa && t - a.t < 16 * 36e5) m = a.mozo; }
  return m;
}
function rpMozosLista_(ss, asig) {
  var l = [];
  if (ss.getSheetByName('Equipo')) ppLeer_(ss, 'Equipo').forEach(function (r) { if (ppRolNorm_(r.Rol) === 'Mozo' && !/^(no|false)$/i.test(String(r.Activo || '')) && String(r.Nombre || '').trim()) l.push(String(r.Nombre).trim()); });
  (asig || []).forEach(function (a) { if (l.indexOf(a.mozo) < 0) l.push(a.mozo); });
  return l;
}
function rpMozos_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver'), yo = rpQuien_(), soloYo = yo.rol === 'Mozo';
  if (op === 'asignar') {
    if (soloYo) return { ok: false, error: 'Solo el encargado asigna mesas.' };
    var mesa = ppPlata_(b.mesa), mozo = ppTxt_(b.mozo, 40); if (!mesa || !mozo) return { ok: false, error: 'Elegí la mesa y el mozo.' };
    ppLock_(function () { ppHoja_(ss, 'Mozos_Mesas', RP_MOZO_COLS, 'Qué mozo atiende cada mesa. Se completa solo cuando el mozo abre la mesa o el encargado la asigna.'); nlAgregar_(ss, 'Mozos_Mesas', { 'Fecha y hora': ppAhora_(), Mesa: mesa, Mozo: mozo, 'Cómo': 'Asignada por ' + yo.n }, 'Fecha y hora'); });
    b.op = 'ver'; return rpMozos_(b);
  }
  if (op === 'propina') {
    var monto = ppPlata_(b.monto), quien = soloYo ? yo.n : ppTxt_(b.mozo, 40);
    if (!monto) return { ok: false, error: 'Poné el monto de la propina.' };
    if (!quien) return { ok: false, error: '¿De qué mozo es?' };
    ppLock_(function () { ppHoja_(ss, 'Propinas', RP_PROP_COLS, 'Propinas de cada mozo. Se cargan desde el panel (Mozos y propinas).'); nlAgregar_(ss, 'Propinas', { ID: ppId_('P'), 'Fecha y hora': ppAhora_(), Mozo: quien, Mesa: ppPlata_(b.mesa) || '', Monto: monto, Medio: PP_PAGOS.indexOf(b.medio) >= 0 ? b.medio : 'Efectivo', 'Cargó': yo.n }, 'ID'); });
    b.op = 'ver'; return rpMozos_(b);
  }
  if (op === 'borrar_propina') {
    if (soloYo) return { ok: false, error: 'Pedíselo al encargado.' };
    var f = ss.getSheetByName('Propinas') ? ppLeer_(ss, 'Propinas').filter(function (r) { return String(r.ID) === String(b.id || ''); })[0] : null;
    if (!f) return { ok: false, error: 'No encontré esa propina.' };
    ppLock_(function () { ss.getSheetByName('Propinas').deleteRow(f.row_number); });
    b.op = 'ver'; return rpMozos_(b);
  }
  var dias = parseInt(b.dias, 10) || 1, desde = rpDesde_(dias), asig = rpAsignaciones_(ss, desde);
  var peds = ppPedidos_(ss, desde).filter(function (p) { return !p.cancelado && p.mesa; });
  var por = {}, uno = function (n) { return por[n] = por[n] || { mozo: n, mesas: {}, pedidos: 0, ventas: 0, propinas: 0, propNoEf: 0 }; };
  peds.forEach(function (p) {
    var m = rpMozoDe_(asig, p.mesa, p.t) || 'Sin asignar', x = uno(m);
    x.pedidos++; x.ventas += p.total; x.mesas[p.mesa + '|' + Utilities.formatDate(new Date(p.t), PP_TZ, 'dd')] = 1;
  });
  var props = ss.getSheetByName('Propinas') ? ppLeer_(ss, 'Propinas').filter(function (r) { return r.ID && ppCuando_(r['Fecha y hora']) >= desde; }) : [];
  props.forEach(function (r) { var x = uno(String(r.Mozo || 'Sin asignar').trim()), m = ppPlata_(r.Monto); x.propinas += m; if (String(r.Medio || 'Efectivo') !== 'Efectivo') x.propNoEf += m; });
  rpMozosLista_(ss, asig).forEach(uno);
  var filas = Object.keys(por).map(function (k) { var x = por[k], n = Object.keys(x.mesas).length; return { mozo: x.mozo, mesas: n, pedidos: x.pedidos, ventas: x.ventas, ticket: n ? Math.round(x.ventas / n) : 0, propinas: x.propinas, propNoEf: x.propNoEf }; })
    .filter(function (x) { return !soloYo || x.mozo === yo.n; }).sort(function (a, b) { return b.ventas - a.ventas; });
  // Mesas abiertas ahora y su mozo.
  var abiertas = soloYo ? [] : ppLeer_(ss, 'Códigos de mesa', true).filter(function (r) { return ppPlata_(r.Mesa) && String(r['Código'] || '').replace(/\D/g, ''); })
    .map(function (r) { var m = ppPlata_(r.Mesa); return { mesa: m, desde: String(r.Desde || '').replace(/^\d{2}\/\d{2}\/\d{4}\s*/, ''), mozo: rpMozoDe_(asig, m, Date.now()) }; });
  var todasMesas = soloYo ? [] : ppLeer_(ss, 'Códigos de mesa', true).map(function (r) { return ppPlata_(r.Mesa); }).filter(Boolean);
  return { ok: true, dias: dias, filas: filas, abiertas: abiertas, mesas: todasMesas, mozos: rpMozosLista_(ss, asig), soloYo: soloYo, yo: yo.n, pagos: PP_PAGOS,
    propinas: props.filter(function (r) { return !soloYo || String(r.Mozo).trim() === yo.n; }).reverse().slice(0, 60).map(function (r) { return { id: String(r.ID), cuando: String(r['Fecha y hora'] || ''), mozo: String(r.Mozo || ''), mesa: String(r.Mesa || ''), monto: ppPlata_(r.Monto), medio: String(r.Medio || '') }; }) };
}

// ── 2. Delivery ──
function rpPedidosFull_(ss, desde) {
  return ppLeer_(ss, 'Pedidos').filter(function (r) { return r.ID; }).map(function (r) {
    return { id: String(r.ID), t: ppCuando_(r['Fecha y hora']), nombre: String(r.Nombre || ''), wa: String(r.WhatsApp || '').replace(/\D/g, ''), dir: String(r['Dirección'] || ''), pedido: String(r.Pedido || ''),
      total: ppPlata_(r.Total), tipo: String(r.Entrega || ''), estado: String(r.Estado || 'Nuevo'), rep: String(r.Repartidor || '').trim(), salio: ppCuando_(r['Salió']), entregado: ppCuando_(r['Entregado a las']), pago: String(r.Pago || ''), row: r.row_number };
  }).filter(function (p) { return p.t >= desde; });
}
function rpRepartidores_(cfg) { return String(cfg.repartidores || '').split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 30); }
function rpReparto_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  if (op === 'repartidores') {
    var lista = String(b.lista || '').split(/[,;\n]/).map(function (x) { return ppTxt_(x, 30); }).filter(Boolean).slice(0, 30).join(', ');
    ppLock_(function () { nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'repartidores', Valor: lista }, true); });
    c.cfg.repartidores = lista; b.op = 'ver'; return rpReparto_(b);
  }
  if (op === 'asignar') {
    var sh = ss.getSheetByName('Pedidos'); ppCols_(sh, ['Repartidor', 'Salió', 'Entregado a las']);
    var ok = ppLock_(function () { return nlActualizar_(ss, 'Pedidos', 'ID', { ID: String(b.id || ''), Repartidor: ppTxt_(b.repartidor, 30) }, false); });
    if (!ok) return { ok: false, error: 'No encontré ese pedido.' };
    b.op = 'ver'; return rpReparto_(b);
  }
  var dias = parseInt(b.dias, 10) || 1, desde = rpDesde_(dias), ahora = Date.now(), demora = ppPlata_(c.cfg.demora_delivery) || 45;
  var peds = rpPedidosFull_(ss, desde).filter(function (p) { return rpEsDelivery_(p.tipo) && !/cancel/i.test(p.estado); });
  var por = {}, mins = [];
  peds.forEach(function (p) {
    p.min = rpMin_(p.t, p.entregado); p.enCurso = p.estado !== 'Entregado' ? rpMin_(p.t, ahora) : null;
    p.tarde = p.estado !== 'Entregado' && p.enCurso !== null && p.enCurso > demora;
    if (p.min !== null) mins.push(p.min);
    var k = p.rep || 'Sin repartidor', x = por[k] = por[k] || { rep: k, n: 0, entregados: 0, mins: [], total: 0, efectivo: 0 };
    x.n++; x.total += p.total; if (/efectivo/i.test(p.pago)) x.efectivo += p.total;
    if (p.min !== null) { x.entregados++; x.mins.push(p.min); }
  });
  var prom = function (a) { return a.length ? Math.round(a.reduce(function (s, x) { return s + x; }, 0) / a.length) : null; };
  return { ok: true, dias: dias, demora: demora, repartidores: rpRepartidores_(c.cfg), promedio: prom(mins), n: peds.length,
    tarde: peds.filter(function (p) { return p.tarde; }).length,
    porRep: Object.keys(por).map(function (k) { var x = por[k]; return { rep: x.rep, n: x.n, entregados: x.entregados, promedio: prom(x.mins), total: x.total, efectivo: x.efectivo }; }).sort(function (a, b) { return b.n - a.n; }),
    pedidos: peds.sort(function (a, b) { return (a.estado === 'Entregado') - (b.estado === 'Entregado') || b.t - a.t; }).slice(0, 120).map(function (p) {
      return { id: p.id, hora: ppHora_(p.t), dia: Utilities.formatDate(new Date(p.t), PP_TZ, 'dd/MM'), nombre: p.nombre, dir: p.dir, pedido: p.pedido, total: p.total, estado: p.estado, rep: p.rep,
        salio: p.salio ? ppHora_(p.salio) : '', entregado: p.entregado ? ppHora_(p.entregado) : '', min: p.min, enCurso: p.enCurso, tarde: p.tarde, pago: p.pago };
    }) };
}

// ── 3 y 4. Compras, proveedores y stock por unidad ──
function rpMenuStock_(ss) {
  var sh = ss.getSheetByName('Menú'); if (!sh) return { activo: false, items: [] };
  var h = nlEncabezados_(sh); if (h.indexOf('Stock') < 0) return { activo: false, items: [] };
  return { activo: true, items: ppLeer_(ss, 'Menú').filter(function (r) { return String(r.Plato || '').trim(); }).map(function (r) {
    return { nombre: String(r.Plato).trim(), stock: String(r.Stock || '').trim() === '' ? null : ppCant_(r.Stock), disp: ppSi_(r.Disponible), cat: String(r['Categoría'] || ''), fila: r.row_number };
  }) };
}
// Escribe Stock (y Disponible si se agotó o volvió) en una fila del Menú. disp: true/false/null (no tocar).
function rpSetStockMenu_(ss, fila, stock, disp) {
  var sh = ss.getSheetByName('Menú'), h = nlEncabezados_(sh), cs = h.indexOf('Stock') + 1, cd = h.indexOf('Disponible') + 1;
  if (cs) sh.getRange(fila, cs).setValue(stock);
  if (cd && disp !== null && disp !== undefined) {
    var cel = sh.getRange(fila, cd), v = cel.getValue();
    cel.setValue(typeof v === 'boolean' ? !!disp : (disp ? 'Sí' : 'No'));
  }
}
function rpDescontarStock_(ss, pedidoTxt, signo) {
  var ms = rpMenuStock_(ss); if (!ms.activo) return;
  var idx = {}; ms.items.forEach(function (i) { idx[rpNorm_(i.nombre)] = i; });
  ppLineas_(pedidoTxt).forEach(function (l) {
    var i = idx[rpNorm_(l.plato.replace(/\s*\(.*\)\s*$/, ''))]; if (!i || i.stock === null) return;
    var nuevo = Math.max(0, i.stock - signo * l.cant); i.stock = nuevo;
    rpSetStockMenu_(ss, i.fila, nuevo, nuevo <= 0 ? false : (signo < 0 && !i.disp ? true : null));
  });
}
function rpCompras_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver'), yo = rpQuien_();
  var hojas = function () {
    ppHoja_(ss, 'Proveedores', RP_PROV_COLS, 'Tus proveedores. Se cargan desde el panel (Compras y proveedores).');
    ppHoja_(ss, 'Compras', RP_COMP_COLS, 'Cada compra a un proveedor. Lo que comprás se suma solo al stock de ingredientes o productos.');
  };
  if (op === 'proveedor') {
    var nom = ppTxt_(b.nombre, 60); if (!nom) return { ok: false, error: 'Falta el nombre del proveedor.' };
    ppLock_(function () {
      hojas();
      var fila = { Proveedor: nom, 'Qué vende': ppTxt_(b.que, 80), WhatsApp: ppWa_(b.wa), Notas: ppTxt_(b.notas, 160) };
      var orig = ppTxt_(b.original, 60);
      if (orig && !ppMismo_(orig, nom)) { var x = ppLeer_(ss, 'Proveedores', true).filter(function (r) { return ppMismo_(r.Proveedor, orig); })[0]; if (x) ss.getSheetByName('Proveedores').deleteRow(x.row_number); }
      nlActualizar_(ss, 'Proveedores', 'Proveedor', fila, true);
    });
    b.op = 'ver'; return rpCompras_(b);
  }
  if (op === 'proveedor_borrar') {
    var p = ss.getSheetByName('Proveedores') ? ppLeer_(ss, 'Proveedores', true).filter(function (r) { return ppMismo_(r.Proveedor, b.nombre); })[0] : null;
    if (!p) return { ok: false, error: 'No encontré ese proveedor.' };
    ppLock_(function () { ss.getSheetByName('Proveedores').deleteRow(p.row_number); });
    b.op = 'ver'; return rpCompras_(b);
  }
  if (op === 'stock_unidad') { // prende la columna Stock del Menú o guarda el conteo de un producto
    var sh = ss.getSheetByName('Menú'); if (!sh) return { ok: false, error: 'Falta la pestaña Menú.' };
    ppLock_(function () {
      ppCols0_(sh, ['Stock']);
      if (b.producto) {
        var i = rpMenuStock_(ss).items.filter(function (x) { return ppMismo_(x.nombre, b.producto); })[0];
        if (i) { var v = String(b.stock == null ? '' : b.stock).trim(); var n = v === '' ? '' : Math.max(0, ppCant_(v)); rpSetStockMenu_(ss, i.fila, n, n === '' ? null : n > 0); }
      }
    });
    b.op = 'ver'; return rpCompras_(b);
  }
  if (op === 'compra') {
    var prov = ppTxt_(b.proveedor, 60), items = (b.items || []).slice(0, 40).map(function (i) { return { nombre: ppTxt_(i.nombre, 60), cant: ppCant_(i.cant), precio: ppCant_(i.precio), unidad: ppTxt_(i.unidad, 12), nuevo: !!i.nuevo }; })
      .filter(function (i) { return i.nombre && i.cant > 0; });
    if (!prov) return { ok: false, error: '¿A qué proveedor le compraste?' };
    if (!items.length && !ppPlata_(b.total)) return { ok: false, error: 'Cargá al menos un producto o el total.' };
    var res = ppLock_(function () {
      hojas();
      var ings = ppIngredientes_(ss), ms = rpMenuStock_(ss), det = [], sumado = [];
      items.forEach(function (i) {
        var ing = ings.filter(function (x) { return ppMismo_(x.nombre, i.nombre); })[0];
        if (ing) {
          var shI = ss.getSheetByName('Ingredientes'), hI = nlEncabezados_(shI);
          shI.getRange(ing.fila, hI.indexOf('Stock') + 1).setValue(Math.round((ing.stock + i.cant) * 100) / 100);
          if (i.precio > 0) shI.getRange(ing.fila, hI.indexOf('Costo por unidad') + 1).setValue(i.precio);
          sumado.push(i.nombre); det.push(i.cant + ' ' + (ing.unidad || '') + ' ' + i.nombre); return;
        }
        var pr = ms.items.filter(function (x) { return ppMismo_(x.nombre, i.nombre); })[0];
        if (pr) { var n = (pr.stock || 0) + i.cant; rpSetStockMenu_(ss, pr.fila, n, true); sumado.push(i.nombre); det.push(i.cant + ' u ' + i.nombre); return; }
        if (i.nuevo) {
          ppHoja_(ss, 'Ingredientes', PP_ING_COLS, 'Ingredientes con su costo y stock. El stock baja solo con cada pedido según las recetas.');
          nlAgregar_(ss, 'Ingredientes', { Ingrediente: i.nombre, Unidad: i.unidad || 'u', 'Costo por unidad': i.precio || '', Stock: i.cant, 'Mínimo': '', 'Contado el': ppAhora_() }, 'Ingrediente');
          sumado.push(i.nombre); det.push(i.cant + ' ' + (i.unidad || 'u') + ' ' + i.nombre); return;
        }
        det.push(i.cant + ' ' + i.nombre);
      });
      var total = ppPlata_(b.total) || Math.round(items.reduce(function (s, i) { return s + i.cant * i.precio; }, 0));
      var pagado = !!b.pagado, medio = PP_PAGOS.indexOf(b.medio) >= 0 ? b.medio : 'Efectivo';
      var id = ppId_('CO');
      nlAgregar_(ss, 'Compras', { ID: id, Fecha: ppAhora_(), Proveedor: prov, Detalle: nlSinFormula_(det.join(', ').slice(0, 400) || ppTxt_(b.detalle, 200)), Total: total, Pagado: pagado ? 'Sí' : 'No', Medio: pagado ? medio : '', 'Cargó': yo.n }, 'ID');
      if (!ppLeer_(ss, 'Proveedores', true).some(function (r) { return ppMismo_(r.Proveedor, prov); })) nlAgregar_(ss, 'Proveedores', { Proveedor: prov }, 'Proveedor');
      var caja = pagado && b.deCaja ? rpCajaMov_(ss, 'Egreso', medio, total, 'Compra a ' + prov) : false;
      return { total: total, sumado: sumado, caja: caja };
    });
    b.op = 'ver'; var out = rpCompras_(b); out.hecho = res; return out;
  }
  if (op === 'pagar') {
    var co = ss.getSheetByName('Compras') ? ppLeer_(ss, 'Compras').filter(function (r) { return String(r.ID) === String(b.id || ''); })[0] : null;
    if (!co) return { ok: false, error: 'No encontré esa compra.' };
    var medio2 = PP_PAGOS.indexOf(b.medio) >= 0 ? b.medio : 'Efectivo';
    var enCaja = ppLock_(function () {
      nlActualizar_(ss, 'Compras', 'ID', { ID: co.ID, Pagado: 'Sí', Medio: medio2 }, false);
      return b.deCaja ? rpCajaMov_(ss, 'Egreso', medio2, ppPlata_(co.Total), 'Pago a ' + co.Proveedor) : false;
    });
    b.op = 'ver'; var o2 = rpCompras_(b); o2.caja = enCaja; return o2;
  }
  // ver
  var provs = ss.getSheetByName('Proveedores') ? ppLeer_(ss, 'Proveedores', true).filter(function (r) { return String(r.Proveedor || '').trim(); }) : [];
  var comps = ss.getSheetByName('Compras') ? ppLeer_(ss, 'Compras').filter(function (r) { return r.ID; }) : [];
  var deuda = {}, mes = {}, d30 = Date.now() - 30 * 864e5;
  comps.forEach(function (r) { var p = String(r.Proveedor || ''); if (!ppSi_(r.Pagado)) deuda[p] = (deuda[p] || 0) + ppPlata_(r.Total); if (ppCuando_(r.Fecha) >= d30) mes[p] = (mes[p] || 0) + ppPlata_(r.Total); });
  var ings = []; try { ings = ppIngredientes_(ss); } catch (e) {}
  var ms = rpMenuStock_(ss), tipo = String(c.cfg.tipo_negocio || '');
  return { ok: true, pagos: PP_PAGOS, cajaAbierta: !!(ss.getSheetByName('Caja') && ppCajaEstado_(ss).abierta),
    proveedores: provs.map(function (r) { var n = String(r.Proveedor).trim(); return { nombre: n, que: String(r['Qué vende'] || ''), wa: String(r.WhatsApp || ''), notas: String(r.Notas || ''), deuda: deuda[n] || 0, mes: mes[n] || 0 }; }),
    compras: comps.reverse().slice(0, 80).map(function (r) { return { id: String(r.ID), fecha: String(r.Fecha || ''), prov: String(r.Proveedor || ''), detalle: String(r.Detalle || ''), total: ppPlata_(r.Total), pagado: ppSi_(r.Pagado), medio: String(r.Medio || '') }; }),
    deudaTotal: Object.keys(deuda).reduce(function (s, k) { return s + deuda[k]; }, 0),
    ingredientes: ings.map(function (i) { return { nombre: i.nombre, unidad: i.unidad, costo: i.costo, actual: i.actual, minimo: i.minimo, bajo: i.bajo }; }),
    stockUnidad: ms, sugerirUnidad: !ms.activo && /vino|bebida|bodega|licor|almac|kiosco|dietet/i.test(tipo) };
}

// ── 5. Gift cards ──
function rpGiftCodigo_() {
  var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
  for (var i = 0; i < 8; i++) s += a.charAt(Math.floor(Math.random() * a.length));
  return s.slice(0, 4) + '-' + s.slice(4);
}
function rpGiftLink_(slug, cod) { return 'https://' + slug + '.nodelico.com/?gc=' + encodeURIComponent(cod); }
function rpGiftEstado_(r) {
  if (/anulad/i.test(r.Estado || '')) return 'Anulada';
  var saldo = ppPlata_(r.Saldo === '' ? r.Monto : r.Saldo), v = ppCuando_(r.Vence);
  return saldo <= 0 ? 'Usada' : (v && v + 864e5 < Date.now() ? 'Vencida' : 'Activa');
}
function rpGift_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver'), yo = rpQuien_(), dias = ppPlata_(c.cfg.gift_vence_dias) || 90;
  var hoja = function () { return ppHoja_(ss, 'Gift_Cards', RP_GIFT_COLS, 'Gift cards. Se crean desde el panel. El código y el link se completan solos; mandá el link a quien la regala.'); };
  var buscar = function (cod) { cod = String(cod || '').trim().toUpperCase(); return ss.getSheetByName('Gift_Cards') ? ppLeer_(ss, 'Gift_Cards').filter(function (r) { return String(r['Código'] || '').trim().toUpperCase() === cod; })[0] : null; };
  if (op === 'crear') {
    var monto = ppPlata_(b.monto); if (!monto) return { ok: false, error: 'Poné el monto.' };
    var cod = rpGiftCodigo_(), vence = Utilities.formatDate(new Date(Date.now() + dias * 864e5), PP_TZ, 'dd/MM/yyyy');
    ppLock_(function () {
      hoja();
      nlAgregar_(ss, 'Gift_Cards', { 'Código': cod, Para: ppTxt_(b.para, 60), De: ppTxt_(b.de, 60), Monto: monto, Saldo: monto, Mensaje: ppTxt_(b.mensaje, 200), Creada: ppHoy_(), Vence: vence, Estado: 'Activa', Link: rpGiftLink_(c.slug, cod),
        Notas: (b.medio ? 'Cobrada con ' + b.medio + '. ' : '') + 'Creó ' + yo.n }, 'Código');
      if (b.medio) rpCajaMov_(ss, 'Ingreso', b.medio, monto, 'Gift card ' + cod);
    });
    b.op = 'ver'; var o = rpGift_(b); o.creada = { codigo: cod, link: rpGiftLink_(c.slug, cod), monto: monto, para: ppTxt_(b.para, 60) }; return o;
  }
  if (op === 'usar' || op === 'anular') {
    var g = buscar(b.codigo); if (!g) return { ok: false, error: 'No encontré esa gift card. Revisá el código.' };
    var est = rpGiftEstado_(g); if (est !== 'Activa') return { ok: false, error: 'Esa gift card está ' + est.toLowerCase() + '.' };
    var saldo = ppPlata_(g.Saldo === '' ? g.Monto : g.Saldo), usa = op === 'anular' ? saldo : ppPlata_(b.monto);
    if (!usa) return { ok: false, error: 'Poné cuánto se usa.' };
    if (usa > saldo) return { ok: false, error: 'Le quedan ' + rpPlata_(saldo) + '. Cobrá la diferencia aparte.' };
    var nuevo = saldo - usa;
    ppLock_(function () {
      nlActualizar_(ss, 'Gift_Cards', 'Código', { 'Código': g['Código'], Saldo: nuevo, Estado: op === 'anular' ? 'Anulada' : (nuevo <= 0 ? 'Usada' : 'Activa'),
        Notas: (String(g.Notas || '') + ' · ' + Utilities.formatDate(new Date(), PP_TZ, 'dd/MM') + (op === 'anular' ? ' anulada por ' : ' usó ' + rpPlata_(usa) + ' (') + yo.n + (op === 'anular' ? '' : ')')).slice(-480) }, false);
    });
    b.op = 'ver'; var o3 = rpGift_(b); o3.usada = { codigo: g['Código'], usa: usa, saldo: nuevo }; return o3;
  }
  if (op === 'montos') {
    var m = String(b.montos || '').split(/[,;\/\s]+/).map(ppPlata_).filter(function (x) { return x > 0; }).slice(0, 6).join(', ');
    ppLock_(function () { nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'gift_montos', Valor: m }, true); });
    c.cfg.gift_montos = m; b.op = 'ver'; return rpGift_(b);
  }
  var lista = ss.getSheetByName('Gift_Cards') ? ppLeer_(ss, 'Gift_Cards').filter(function (r) { return String(r['Código'] || '').trim(); }) : [];
  var filas = lista.reverse().slice(0, 150).map(function (r) { return { codigo: String(r['Código']).trim().toUpperCase(), para: String(r.Para || ''), de: String(r.De || ''), monto: ppPlata_(r.Monto), saldo: ppPlata_(r.Saldo === '' ? r.Monto : r.Saldo), vence: String(r.Vence || ''), estado: rpGiftEstado_(r), creada: String(r.Creada || ''), link: String(r.Link || '') || rpGiftLink_(c.slug, String(r['Código']).trim().toUpperCase()) }; });
  var act = filas.filter(function (f) { return f.estado === 'Activa'; });
  return { ok: true, filas: filas, pagos: PP_PAGOS, vence: dias, montos: String(c.cfg.gift_montos || ''), activas: act.length, saldo: act.reduce(function (s, f) { return s + f.saldo; }, 0),
    vendido: filas.filter(function (f) { return ppCuando_(f.creada) >= Date.now() - 30 * 864e5; }).reduce(function (s, f) { return s + f.monto; }, 0) };
}
function rpGiftHtml_(ss, cfg, slug, cod) {
  cod = String(cod || '').trim().toUpperCase();
  var g = /^[A-Z0-9-]{4,20}$/.test(cod) && ss.getSheetByName('Gift_Cards') ? ppLeer_(ss, 'Gift_Cards').filter(function (r) { return String(r['Código'] || '').trim().toUpperCase() === cod; })[0] : null;
  var nom = String(cfg.nombre_local || ''), e = tmLeer_(cfg), t = TM_TEMAS[e.tema], acc = e.color || (t ? t.acc : '') || (/vino|bodega/i.test(cfg.tipo_negocio || '') ? '#7A1F33' : '#C8553D');
  var volver = 'https://' + slug + '.nodelico.com/';
  var cuerpo;
  if (!g) cuerpo = '<div class="top">' + rpEsc_(nom) + '</div><h1>No encontramos esa gift card</h1><p class="s">Revisá el código o escribinos.</p>';
  else {
    var est = rpGiftEstado_(g), saldo = ppPlata_(g.Saldo === '' ? g.Monto : g.Saldo);
    cuerpo = '<div class="top">Gift card</div><h1>Un regalo para vos' + (g.Para ? ', ' + rpEsc_(String(g.Para).split(' ')[0]) : '') + '</h1>' +
      '<div class="card"><div class="n">' + rpEsc_(nom) + '</div><div><div class="m">' + rpPlata_(ppPlata_(g.Monto)) + '</div><div class="p">' + (g.Para ? 'Para ' + rpEsc_(g.Para) : '') + (g.De ? (g.Para ? ' · ' : '') + 'De ' + rpEsc_(g.De) : '') + '</div></div></div>' +
      '<div class="cod">' + rpEsc_(cod) + '</div>' + (g.Mensaje ? '<p class="s msj">“' + rpEsc_(g.Mensaje) + '”</p>' : '') +
      '<div class="dt"><span>Saldo</span><b>' + rpPlata_(saldo) + '</b></div><div class="dt"><span>Vence</span><b>' + rpEsc_(g.Vence || '') + '</b></div><div class="dt"><span>Estado</span><b>' + est + '</b></div>' +
      '<p class="s" style="margin-top:16px">Mostrá este código cuando vengas o al pedir. Se descuenta de tu consumo en ' + rpEsc_(nom) + '.</p>';
  }
  cuerpo += '<a class="vol" href="' + rpEsc_(volver) + '">← Ir a ' + rpEsc_(nom) + '</a>';
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="' + acc + '"><title>Gift card · ' + rpEsc_(nom) + '</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"><style>:root{--c:' + acc + '}*{box-sizing:border-box}' +
    'body{margin:0;background:#FBF8F5;color:#2A2522;font-family:"DM Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}.w{max-width:480px;margin:0 auto;padding:30px 18px 48px}' +
    '.top{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--c);font-weight:600}h1{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:30px;line-height:1.15;margin:6px 0 18px}' +
    'p.s{margin:0 0 14px;color:#6F655E;font-size:15px;line-height:1.5}.msj{font-style:italic;margin-top:14px}' +
    '.card{position:relative;border-radius:22px;padding:26px 24px;color:#fff;background:linear-gradient(135deg,var(--c),#1d1a18);box-shadow:0 18px 40px -18px rgba(0,0,0,.45);overflow:hidden;aspect-ratio:1.6/1;display:flex;flex-direction:column;justify-content:space-between}' +
    '.card:after{content:"";position:absolute;right:-60px;top:-60px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.12)}.card .n{font-size:13px;letter-spacing:.16em;text-transform:uppercase;opacity:.9}' +
    '.card .m{font-family:Fraunces,Georgia,serif;font-size:44px;font-weight:500;line-height:1}.card .p{font-size:15px;opacity:.95;margin-top:8px}' +
    '.cod{font-family:ui-monospace,Menlo,monospace;font-size:20px;letter-spacing:.12em;background:#fff;border:1px dashed var(--c);border-radius:12px;padding:12px;text-align:center;margin:18px 0 8px}' +
    '.dt{display:flex;justify-content:space-between;font-size:14px;color:#6F655E;padding:9px 0;border-bottom:1px solid #EEE6DF}.dt b{color:#2A2522}.vol{display:inline-block;margin-top:22px;color:#7C726B;font-size:14px}' +
    '</style></head><body><div class="w">' + cuerpo + '</div></body></html>';
}

// ── 6. Gustos de helado ──
function rpGustos_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  if (op !== 'ver') {
    var r = ppLock_(function () {
      ppHoja_(ss, 'Gustos', RP_GUST_COLS, 'Gustos de helado. "Hay" en No = se muestra tachado en la página. Se cambia desde el panel.');
      var g = ppTxt_(b.gusto, 40); if (!g) return { ok: false, error: 'Falta el gusto.' };
      var fila = ppLeer_(ss, 'Gustos').filter(function (x) { return ppMismo_(x.Gusto, g); })[0];
      if (op === 'agregar') { if (fila) return { ok: false, error: 'Ese gusto ya está.' }; nlAgregar_(ss, 'Gustos', { Gusto: g, Tipo: ppTxt_(b.tipo, 30), Hay: 'Sí' }, 'Gusto'); return { ok: true }; }
      if (!fila) return { ok: false, error: 'No encontré ese gusto.' };
      if (op === 'hay') { nlActualizar_(ss, 'Gustos', 'Gusto', { Gusto: fila.Gusto, Hay: b.hay ? 'Sí' : 'No' }, false); return { ok: true }; }
      if (op === 'borrar') { ss.getSheetByName('Gustos').deleteRow(fila.row_number); return { ok: true }; }
      return { ok: false, error: 'Operación no válida.' };
    });
    if (!r.ok) return r;
  }
  var l = rpGustosLista_(ss);
  return { ok: true, gustos: l, sin: l.filter(function (g) { return !g.hay; }).length };
}
// ── Opiniones resueltas: historial para volver a verlas (y pasarlas de nuevo a pendientes) ──
function rpOpiniones_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  if (!ss.getSheetByName('Opiniones')) return { ok: true, opiniones: [], total: 0 };
  if (op === 'reabrir') {
    var id = String(b.id || '').trim(); if (!id) return { ok: false, error: 'Falta la opinión.' };
    var r = ppLock_(function () {
      var f = ppLeer_(ss, 'Opiniones').filter(function (x) { return String(x.ID) === id; })[0];
      if (!f) return { ok: false, error: 'No encontré esa opinión.' };
      nlActualizar_(ss, 'Opiniones', 'ID', { ID: id, Estado: 'Vista' }, false); return { ok: true };
    });
    if (!r.ok) return r;
  } else if (op !== 'ver') return { ok: false, error: 'Operación no válida.' };
  var l = ppLeer_(ss, 'Opiniones').filter(function (x) { return x.ID && String(x.Estado || '').trim() === 'Resuelta'; })
    .map(function (x) { return { id: String(x.ID), t: ppCuando_(x['Fecha y hora']), cuando: String(x['Fecha y hora'] || ''), estrellas: Math.max(0, Math.min(5, Math.round(Number(x.Estrellas) || 0))), comentario: String(x.Comentario || ''), mesa: String(x.Mesa || ''), wa: ppWa_(x.WhatsApp) }; })
    .sort(function (a, z) { return z.t - a.t; });
  var porEst = [0, 0, 0, 0, 0, 0]; l.forEach(function (x) { porEst[x.estrellas]++; });
  var prom = l.length ? Math.round(l.reduce(function (s, x) { return s + x.estrellas; }, 0) / l.length * 10) / 10 : 0;
  return { ok: true, total: l.length, promedio: prom, porEstrellas: porEst, opiniones: l.slice(0, 300).map(function (x) { delete x.t; return x; }) };
}
function rpGustosLista_(ss) {
  if (!ss.getSheetByName('Gustos')) return [];
  return ppLeer_(ss, 'Gustos').filter(function (r) { return String(r.Gusto || '').trim(); }).map(function (r) { return { gusto: String(r.Gusto).trim(), tipo: String(r.Tipo || '').trim(), hay: !/^(no|false)$/i.test(String(r.Hay || '').trim()) }; });
}

// ── 7. Estilo ──
function rpEstilo_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  if (op === 'guardar') {
    var tema = String(b.tema || ''), letra = String(b.letra || ''), color = String(b.color || '').toUpperCase();
    if (tema && !TM_TEMAS[tema]) return { ok: false, error: 'Ese tema no existe.' };
    if (letra && !TM_LETRAS[letra]) return { ok: false, error: 'Esa letra no existe.' };
    if (color && !/^#[0-9A-F]{6}$/.test(color)) return { ok: false, error: 'Ese color no es válido.' };
    ppLock_(function () {
      tmMigrar_(ss);
      var val = { tema: tema ? TM_TEMAS[tema].nombre : TM_AUTO, tema_color: color, tema_letra: letra ? TM_LETRAS[letra].nombre : 'Del tema' };
      Object.keys(val).forEach(function (k) { nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: val[k] }, false); });
    });
    c.cfg.tema = tema ? TM_TEMAS[tema].nombre : ''; c.cfg.tema_color = color; c.cfg.tema_letra = letra ? TM_LETRAS[letra].nombre : '';
  }
  return { ok: true, actual: tmLeer_(c.cfg), acentos: TM_ACENTOS, link: 'https://' + c.slug + '.nodelico.com/',
    temas: Object.keys(TM_TEMAS).map(function (k) { var t = TM_TEMAS[k]; return { id: k, nombre: t.nombre, desc: t.desc, bg: t.bg, acc: t.acc, hero: t.hero, ink: t.ink }; }),
    letras: Object.keys(TM_LETRAS).map(function (k) { return { id: k, nombre: TM_LETRAS[k].nombre }; }) };
}
// CSS de la página del restaurante con el estilo elegido ('' = diseño del rubro).
function rpTemaPagina_(cfg) {
  if (typeof tmLeer_ !== 'function') return '';
  var e = tmLeer_(cfg), t = TM_TEMAS[e.tema], f = TM_LETRAS[e.letra || (t ? t.letra : '')];
  if (!t && !f && !e.color) return '';
  var link = f ? '<link href="https://fonts.googleapis.com/css2?' + f.q + '&display=swap" rel="stylesheet">' : '';
  var css = '';
  if (t) {
    var raiz = (tmCss_(t, f || TM_LETRAS[t.letra], e.color).pagina.match(/^:root\{[^}]*\}/) || [''])[0];
    css += raiz + 'body{background:var(--bg);color:var(--ink)}header{background:var(--hero);color:var(--heroink)}header .tipo,.nota{color:var(--heromut)}' +
      'header .estado,.estado{background:var(--pill);color:var(--heroink)}.panel,.ac,.tj,.hor ul,.top a,.cats a,.chip,.pagos button,.step button{background:var(--card);border-color:var(--line)}' +
      '.ic{background:var(--acc2)}.ic svg,.ac svg{stroke:var(--acc)}.aviso{background:var(--acc2);color:var(--ink)}.pdd,.barra a,.mesa,.btn,.btn-g,.sello.lleno,.step .mas{background:var(--acc);color:var(--onacc);border-color:var(--acc)}' +
      '.pdd .eyebrow{color:var(--onacc);opacity:.8}.cat h3,.tj .eyebrow,.chip-a{color:var(--acc)}.chip-a{background:var(--acc2);border-color:var(--acc2)}.top{background:var(--bg);border-color:var(--line)}' +
      '.barra{background:linear-gradient(transparent,var(--bg) 30%)}input,textarea{background:var(--field);color:var(--ink);border-color:var(--line)}.filtros button.on{background:var(--acc);border-color:var(--acc);color:var(--onacc)}';
  } else if (e.color) {
    css += ':root{--acc:' + e.color + '}.pdd,.barra a,.btn,.mesa,.sello.lleno,.step .mas{background:' + e.color + ';border-color:' + e.color + '}';
  }
  if (f) css += 'body{font-family:' + f.b + '}header h1,.top h2,.tj h3,.ok-big h3,h1,h2,h3{font-family:' + f.t + ';font-weight:' + f.tw + ';letter-spacing:' + f.ls + '}';
  return link + '<style>' + css + '</style>';
}
function rpAccento_(cfg) {
  if (typeof tmLeer_ !== 'function') return '';
  var e = tmLeer_(cfg), t = TM_TEMAS[e.tema], c = e.color || (t ? t.acc : '');
  return /^#[0-9A-F]{6}$/i.test(c) ? c : '';
}
function rpMezcla_(a, b, w) {
  var hx = function (h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); };
  var x = hx(a), y = hx(b); return '#' + x.map(function (v, i) { return ('0' + Math.round(v * w + y[i] * (1 - w)).toString(16)).slice(-2); }).join('');
}

// ── 8. Avisos al celular (Web Push) ──
function rpVapid_() {
  var p = PropertiesService.getScriptProperties(), k = p.getProperty('RP_VAPID_PUB');
  if (k) return k;
  try {
    var r = UrlFetchApp.fetch(RP_BORDE + '/_n/push/clave', { muteHttpExceptions: true });
    var o = JSON.parse(r.getContentText()); if (o && o.clave) { p.setProperty('RP_VAPID_PUB', o.clave); return o.clave; }
  } catch (e) { console.log('VAPID: ' + e); }
  return '';
}
function rpAvisos_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver'), yo = rpQuien_();
  if (op === 'alta') {
    var s = b.sub || {}, ep = String(s.endpoint || ''), k = s.keys || {};
    if (!/^https:\/\//.test(ep) || !k.p256dh || !k.auth) return { ok: false, error: 'El navegador no dio los datos para avisar.' };
    var que = (b.que || []).filter(function (x) { return ['pedidos', 'reservas', 'mesas'].indexOf(x) >= 0; });
    if (!que.length) que = yo.rol === 'Cocina' ? ['pedidos'] : yo.rol === 'Mozo' ? ['mesas'] : ['pedidos', 'reservas', 'mesas'];
    ppLock_(function () {
      var sh = ppHoja_(ss, 'Avisos', RP_AV_COLS, 'Celulares y compus que reciben avisos del panel. Borrá una fila para dejar de avisarle.');
      nlActualizar_(ss, 'Avisos', 'Endpoint', { Endpoint: ep, p256dh: String(k.p256dh), auth: String(k.auth), 'Quién': yo.n, Rol: yo.rol, 'Qué': que.join(', '), Creado: ppAhora_() }, true);
      try { sh.hideSheet(); } catch (e) {}
    });
    rpEnviarPush_([{ endpoint: ep, keys: { p256dh: String(k.p256dh), auth: String(k.auth) } }], { t: 'Avisos activados', b: 'Vas a recibir acá los avisos de ' + (c.cfg.nombre_local || 'tu local') + '.', u: '/panel.html', tag: 'prueba' }, ss);
    return { ok: true, que: que };
  }
  if (op === 'baja') {
    var f = ss.getSheetByName('Avisos') ? ppLeer_(ss, 'Avisos').filter(function (r) { return r.Endpoint === String(b.endpoint || ''); })[0] : null;
    if (f) ppLock_(function () { ss.getSheetByName('Avisos').deleteRow(f.row_number); });
    return { ok: true };
  }
  if (op === 'estado') {
    var g = ss.getSheetByName('Avisos') ? ppLeer_(ss, 'Avisos').filter(function (r) { return r.Endpoint === String(b.endpoint || ''); })[0] : null;
    return { ok: true, activo: !!g, que: g ? String(g['Qué'] || '').split(/,\s*/) : [], clave: rpVapid_() };
  }
  return { ok: true, clave: rpVapid_() };
}
function rpEnviarPush_(subs, msg, ss) {
  if (!subs.length) return;
  try {
    var r = UrlFetchApp.fetch(RP_BORDE + '/_n/push', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ subs: subs, msg: msg }) });
    var o = JSON.parse(r.getContentText() || '{}'), muertos = (o.resultados || []).filter(function (x) { return x.status === 404 || x.status === 410; }).map(function (x) { return x.endpoint; });
    if (muertos.length && ss && ss.getSheetByName('Avisos')) {
      var filas = ppLeer_(ss, 'Avisos').filter(function (x) { return muertos.indexOf(x.Endpoint) >= 0; }).map(function (x) { return x.row_number; });
      ppBorrarFilas_(ss.getSheetByName('Avisos'), filas);
    }
  } catch (e) { console.log('Push: ' + e); }
}
function rpAvisar_(ss, que, msg, soloMesa) {
  if (!ss.getSheetByName('Avisos')) return;
  var subs = nlLeer_(ss, 'Avisos').filter(function (r) {
    if (!r.Endpoint) return false;
    var q = String(r['Qué'] || '');
    if (q.indexOf(que) >= 0) return true;
    return que === 'pedidos' && soloMesa && /mesas/.test(q) && r.Rol === 'Mozo';
  }).map(function (r) { return { endpoint: r.Endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }; });
  rpEnviarPush_(subs, msg, ss);
}

// ── Ganchos ──
// Después de cada fila nueva (nlAgregar_): stock por unidad y avisos al celular.
function rpTrasAgregar_(ss, hoja, obj) {
  if (['Pedidos', 'Reservas', 'Mesas'].indexOf(hoja) < 0 || !obj) return;
  try {
    if (hoja === 'Pedidos') {
      rpDescontarStock_(ss, obj.Pedido, 1);
      var mesa = /^Mesa \d+/.test(String(obj['Dirección'] || '')) ? String(obj['Dirección']).match(/^Mesa \d+/)[0] : '';
      rpAvisar_(ss, 'pedidos', { t: 'Pedido nuevo · ' + (mesa || obj.Entrega || '') + (obj.Nombre && !mesa ? ' · ' + obj.Nombre : ''), b: String(obj.Pedido || '').slice(0, 160) + (obj.Total ? ' · ' + rpPlata_(ppPlata_(obj.Total)) : ''), u: '/panel.html', tag: 'p-' + obj.ID }, !!mesa);
    } else if (hoja === 'Reservas') {
      rpAvisar_(ss, 'reservas', { t: 'Reserva nueva · ' + (obj.Nombre || ''), b: (obj.Fecha || '') + ' ' + (obj.Hora || '') + ' · ' + (obj.Personas || '') + ' personas', u: '/panel.html', tag: 'r-' + obj.ID });
    } else {
      var pide = String(obj.Pide || obj.Tipo || 'llama al mozo');
      rpAvisar_(ss, 'mesas', { t: 'Mesa ' + (obj.Mesa || '') + (/cuenta/i.test(pide) ? ' pide la cuenta' : ' llama'), b: pide + (obj.Pago ? ' · paga con ' + obj.Pago : ''), u: '/panel.html', tag: 'm-' + (obj.ID || obj.Mesa) });
    }
  } catch (e) { console.log('rpTrasAgregar_: ' + e); }
}
// Después de cada cambio hecho desde el panel (ppAnotar_).
function rpTrasCambio_(ss, p, b, r) {
  var a = String(b.accion || ''), f = b.form || {};
  if (a === 'salon_mesa' && b.estado === 'abrir' && p.rol === 'Mozo') {
    ppHoja_(ss, 'Mozos_Mesas', RP_MOZO_COLS, 'Qué mozo atiende cada mesa.'); nlAgregar_(ss, 'Mozos_Mesas', { 'Fecha y hora': ppAhora_(), Mesa: ppPlata_(b.mesa), Mozo: p.n, 'Cómo': 'Abrió la mesa' }, 'Fecha y hora');
  }
  if (a === 'salon_pedido' && f.tipo === 'Mesa' && p.rol === 'Mozo' && ppPlata_(f.mesa)) {
    ppHoja_(ss, 'Mozos_Mesas', RP_MOZO_COLS, 'Qué mozo atiende cada mesa.'); nlAgregar_(ss, 'Mozos_Mesas', { 'Fecha y hora': ppAhora_(), Mesa: ppPlata_(f.mesa), Mozo: p.n, 'Cómo': 'Cargó un pedido' }, 'Fecha y hora');
  }
  if (a === 'salon_estado' && b.hoja === 'Pedidos') {
    var sh = ss.getSheetByName('Pedidos');
    if (b.estado === 'En camino' || b.estado === 'Entregado') {
      ppCols_(sh, ['Repartidor', 'Salió', 'Entregado a las']);
      var o = { ID: String(b.id) }; o[b.estado === 'En camino' ? 'Salió' : 'Entregado a las'] = ppAhora_();
      nlActualizar_(ss, 'Pedidos', 'ID', o, false);
    }
    if (b.estado === 'Cancelado') {
      var ped = ppLeer_(ss, 'Pedidos').filter(function (x) { return String(x.ID) === String(b.id); })[0];
      if (ped) rpDescontarStock_(ss, ped.Pedido, -1);
    }
  }
  if (a === 'salon_caja' && b.op === 'cerrar' && r && r.cerrada) {
    try { rpResumenCierre_(ss, String(b.slug || '').toLowerCase(), r.cerrada, p); } catch (e) { console.log('Resumen cierre: ' + e); }
  }
}
function rpPuede_(p, b) {
  var a = String(b.accion || '');
  if (a === 'salon_plano' && typeof mplPuede_ === 'function') return mplPuede_(p, b); // Mesas_Plano.gs
  if (!RP_ACC[a]) return null;
  if (p.rol === 'Dueño' || a === 'salon_avisos') return true;
  if (a === 'salon_calendario') return false; // solo el dueño
  if (a === 'salon_opiniones') return p.rol === 'Encargado' && (p.perms || []).indexOf('opiniones') >= 0;
  var tiene = function (x) { return (p.perms || []).indexOf(x) >= 0; }, op = String(b.op || 'ver');
  if (p.rol === 'Encargado') {
    if (a === 'salon_mozos') return tiene('caja') || tiene('numeros');
    if (a === 'salon_compras') return tiene('costos') || tiene('caja');
    if (a === 'salon_gift') return tiene('caja') || tiene('clientes');
    if (a === 'salon_estilo') return tiene('ajustes');
    return true; // reparto y gustos son de la operación del día
  }
  if (p.rol === 'Mozo') return a === 'salon_mozos' && ['ver', 'propina'].indexOf(op) >= 0 || a === 'salon_gustos';
  if (p.rol === 'Cocina') return a === 'salon_gustos';
  return false;
}
function rpQue_(b, r) {
  var a = String(b.accion || ''), op = String(b.op || ''), t = function (x) { return String(x == null ? '' : x).slice(0, 120); };
  if (!RP_ACC[a]) return null;
  if (a === 'salon_plano') return typeof mplQue_ === 'function' ? mplQue_(b, r) : null; // Mesas_Plano.gs
  if (a === 'salon_apps') return typeof daQue_ === 'function' ? daQue_(b, r) : null; // Delivery_Apps.gs
  if (a === 'salon_mozos') return ['Mozos', op === 'asignar' ? 'Mesa ' + t(b.mesa) + ' → ' + t(b.mozo) : op === 'propina' ? 'Propina $' + t(b.monto) + ' · ' + t(b.mozo || 'propia') : 'Borró una propina'];
  if (a === 'salon_reparto') return ['Delivery', op === 'asignar' ? t(b.id) + ' → ' + (t(b.repartidor) || 'sin repartidor') : 'Repartidores: ' + t(b.lista)];
  if (a === 'salon_compras') return ['Compras', op === 'compra' ? 'Compra a ' + t(b.proveedor) + (r && r.hecho ? ' · $' + r.hecho.total : '') : op === 'pagar' ? 'Pagó la compra ' + t(b.id) : op === 'stock_unidad' ? 'Stock ' + t(b.producto || 'por unidad') + (b.producto ? ' → ' + t(b.stock) : ' activado') : 'Proveedor ' + t(b.nombre)];
  if (a === 'salon_gift') return ['Gift card', op === 'crear' ? 'Creó ' + (r && r.creada ? r.creada.codigo : '') + ' por $' + t(b.monto) : op === 'usar' ? 'Usó $' + t(b.monto) + ' de ' + t(b.codigo) : op === 'anular' ? 'Anuló ' + t(b.codigo) : 'Montos: ' + t(b.montos)];
  if (a === 'salon_gustos') return ['Gustos', t(b.gusto) + (op === 'hay' ? (b.hay ? ' hay' : ' sin stock') : ' ' + op)];
  if (a === 'salon_estilo') return ['Estilo', 'Cambió el estilo'];
  if (a === 'salon_calendario') return op === 'ver' || !op ? null : ['Google Calendar', op === 'conectar' ? 'Conectó ' + t(b.email) : op === 'quitar' ? 'Quitó ' + t(b.email) : 'Actualizó el calendario'];
  if (a === 'salon_opiniones') return op === 'reabrir' ? ['Opiniones', 'Volvió a pendientes ' + t(b.id)] : null;
  if (a === 'salon_avisos') return ['Avisos', op === 'alta' ? 'Activó avisos en un equipo' : 'Desactivó avisos'];
  return null;
}

// ── 9. Resumen al cerrar la caja ──
function rpResumenCierre_(ss, slug, cerrada, p) {
  var real = nlProp_('RESUMEN_MODO') === 'real', yo = Session.getEffectiveUser().getEmail();
  var R = resumenDeLocal_(ss.getId()), para = real ? R.email : yo;
  if (!para) return;
  var hoyMs = ppInicioHoy_(), mz = rpMozos_({ slug: slug, k: ppCfg_(ss).codigo_salon, dias: 1 }), dl = rpReparto_({ slug: slug, k: ppCfg_(ss).codigo_salon, dias: 1 });
  var comp = ss.getSheetByName('Compras') ? ppLeer_(ss, 'Compras').filter(function (r) { return r.ID && ppCuando_(r.Fecha) >= hoyMs; }) : [];
  var est = ppCajaEstado_(ss), ult = est.cierres[0] || {};
  var fila = function (a, b) { return '<tr><td style="padding:6px 0;color:#6B625B">' + a + '</td><td style="padding:6px 0;text-align:right;font-weight:600">' + b + '</td></tr>'; };
  var bloque = function (titulo, cuerpo) { return '<div style="margin:18px 0 0"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#C8553D;font-weight:700;margin-bottom:6px">' + titulo + '</div>' + cuerpo + '</div>'; };
  var tabla = function (filas) { return '<table style="width:100%;border-collapse:collapse;font-size:14px">' + filas.join('') + '</table>'; };
  var d = cerrada.diferencia || 0, extra = bloque('Cierre de caja', tabla([fila('Ventas de esta caja', rpEsc_(String(ult.detalle || '').replace(/\s*·.*$/, ''))), fila('Efectivo esperado', rpPlata_(cerrada.esperado)), fila('Efectivo contado', rpPlata_(cerrada.contado)),
    fila('Diferencia', '<span style="color:' + (d === 0 ? '#2F6B3A' : '#A03B2A') + '">' + (d > 0 ? '+' : d < 0 ? '−' : '') + rpPlata_(Math.abs(d)) + '</span>'), fila('Cerró', rpEsc_(p && p.n || 'Dueño'))]));
  var mozos = (mz.filas || []).filter(function (x) { return x.ventas || x.propinas; });
  if (mozos.length) extra += bloque('Mozos', tabla(mozos.map(function (x) { return fila(rpEsc_(x.mozo) + ' · ' + x.mesas + ' mesas', rpPlata_(x.ventas) + (x.propinas ? ' + ' + rpPlata_(x.propinas) + ' propina' : '')); })));
  if (dl.n) extra += bloque('Delivery', tabla([fila('Pedidos', dl.n), dl.promedio !== null ? fila('Entrega promedio', dl.promedio + ' min') : '', dl.tarde ? fila('Sin entregar a tiempo', dl.tarde) : ''].concat((dl.porRep || []).map(function (x) { return fila(rpEsc_(x.rep), x.n + ' pedidos' + (x.promedio !== null ? ' · ' + x.promedio + ' min' : '')); }))));
  if (comp.length) extra += bloque('Compras de hoy', tabla(comp.map(function (r) { return fila(rpEsc_(r.Proveedor) + (ppSi_(r.Pagado) ? '' : ' (a pagar)'), rpPlata_(ppPlata_(r.Total))); })));
  var h = resumenHtml_(R, !real), i = h.lastIndexOf('</div></div><div style="max-width:520px');
  h = i > 0 ? h.slice(0, i) + extra + h.slice(i) : h + extra;
  h = h.replace('Resumen del ' + R.dia, 'Cierre de caja · ' + R.dia + ' ' + ppHora_(Date.now()));
  MailApp.sendEmail({ to: para, name: 'Nodelico', subject: (real ? '' : '[PRUEBA] ') + 'Cierre de caja · ' + R.local + ' · ' + R.dia, htmlBody: h,
    body: R.local + ': caja cerrada. Esperado ' + rpPlata_(cerrada.esperado) + ', contado ' + rpPlata_(cerrada.contado) + '.' });
  PropertiesService.getScriptProperties().setProperty('rp_cierre_' + slug, String(Date.now()));
}
// El resumen de la noche no se manda si la caja se cerró hace menos de 3 horas (ya le llegó el del cierre).
function rpYaMandado_(slug) { var t = +nlProp_('rp_cierre_' + slug) || 0; return Date.now() - t < 3 * 36e5; }

// ── Página pública del restaurante ──
function rpInterceptar_(e) {
  var q = (e && e.parameter) || {};
  if (!q.gc || !q.l) return null;
  var slug = String(q.l).toLowerCase().trim(), L = nlLocales_()[slug]; if (!L) return null;
  try {
    var ss = SpreadsheetApp.openById(L.sheet); if (!ss.getSheetByName('Pedidos')) return null; // los de turnos van por Belleza.gs
    return nlSalida_({ html: rpGiftHtml_(ss, ppCfg_(ss), slug, q.gc), titulo: 'Gift card' }, e);
  } catch (err) { console.log('rpInterceptar_: ' + err); return null; }
}
function rpPagina_(html, ss, L) {
  try {
    var cfg = ppCfg_(ss), tipo = String(cfg.tipo_negocio || '');
    var tema = rpTemaPagina_(cfg);
    if (tema) { var ih = html.indexOf('</head>'); if (ih > 0) html = html.slice(0, ih) + tema + html.slice(ih); }
    var dh = html.indexOf('<details class="hor">');
    // Gustos de helado (heladerías con la pestaña Gustos).
    if (dh > 0 && /helad/i.test(tipo)) {
      var gs = rpGustosLista_(ss);
      if (gs.length) {
        var hay = gs.filter(function (g) { return g.hay; }).length;
        var box = '<details class="hor gustos" open><summary>Gustos de hoy · ' + hay + ' de ' + gs.length + '</summary><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px">' +
          gs.map(function (g) { return '<span class="chip' + (g.hay ? '' : ' chip-x') + '"' + (g.hay ? '' : ' style="text-decoration:line-through"') + '>' + rpEsc_(g.gusto) + '</span>'; }).join('') + '</div></details>';
        html = html.slice(0, dh) + box + html.slice(dh); dh += box.length;
      }
    }
    // Gift cards (si el local cargó montos).
    var montos = String(cfg.gift_montos || '').split(/[,;\/\s]+/).map(ppPlata_).filter(function (x) { return x > 0; });
    var wa = String(cfg.whatsapp_local || '').replace(/\D/g, '');
    if (dh > 0 && montos.length && wa) {
      var cierre = html.lastIndexOf('</div>', dh);
      var row = '<a class="row" href="https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola! Quiero regalar una gift card de ' + rpPlata_(montos[0]) + '. Es para: ') + '" target="_blank" rel="noopener">' +
        '<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M3 12h18M12 8v13"/><path d="M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z"/></svg></span>' +
        '<span class="rt"><b>Gift cards para regalar</b><small>Desde ' + rpPlata_(Math.min.apply(null, montos)) + ' · te la mandamos por WhatsApp</small></span><span class="go">›</span></a>';
      if (cierre > 0) html = html.slice(0, cierre) + row + html.slice(cierre);
    }
  } catch (e) { console.log('rpPagina_: ' + e); }
  return html;
}

// ── Panel: pestañas nuevas, estilo y avisos ──
function rpPanel_(html, V, L) {
  try {
    if (!V || !V.ok || html.indexOf('<nav>') < 0) return html;
    var cfg = {}, ss = null;
    try { ss = SpreadsheetApp.openById(L.sheet); cfg = ppCfg_(ss); } catch (e) {}
    var tipo = String(cfg.tipo_negocio || ''), I = PP_ICONOS_, s = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
    var ICO = { mozo: I.gente, moto: s('<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17h7l3-7h3M13 17l-2-6H8M15 6h3"/>'), caja2: s('<path d="M3 7h18l-2 13H5z"/><path d="M8 7a4 4 0 0 1 8 0"/>'),
      gift: s('<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M3 12h18M12 8v13"/><path d="M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z"/>'),
      helado: s('<path d="M7 10a5 5 0 0 1 10 0z"/><path d="M7.5 10 12 21l4.5-11"/>'), paleta: s('<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.6-1.3-.6-2.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/>'),
      campana: s('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>') };
    var it = function (t, ico, txt) { return '<button data-t="' + t + '" data-rp="1">' + ico + '<span>' + txt + '</span></button>'; };
    var esHelad = /helad/i.test(tipo);
    html = html.replace('<div class="grupo">Carta</div>', it('mozos', ICO.mozo, 'Mozos y propinas') + it('delivery', ICO.moto, 'Delivery') + it('gift', ICO.gift, 'Gift cards') + '<div class="grupo">Carta</div>');
    html = html.replace('<div class="grupo">Clientes</div>', it('compras', ICO.caja2, 'Compras y proveedores') + (esHelad ? it('gustos', ICO.helado, 'Gustos') : '') + '<div class="grupo">Clientes</div>');
    html = html.replace('</nav>', it('estilo', ICO.paleta, 'Estilo') + '</nav>');
    var sec = function (id, cont) { return '<section class="tab" id="t-' + id + '"><div id="rp-' + id + '"><div class="vacio">Cargando…</div></div></section>'; };
    html = html.replace('</main>', ['mozos', 'delivery', 'gift', 'compras', 'gustos', 'estilo'].map(sec).join('') + '</main>');
    html = html.replace('<button class="son" id="son">', '<button class="son" id="rp-av" title="Avisos en este equipo aunque el panel esté cerrado">' + ICO.campana.replace('<svg ', '<svg style="width:15px;height:15px;vertical-align:-3px;margin-right:4px" ') + 'Avisos</button><button class="son" id="son">');
    var acc = rpAccento_(cfg), css = RP_CSS_;
    if (acc) css += ':root{--acc:' + acc + ';--accs:' + rpMezcla_(acc, '#FFFFFF', .12) + ';--acct:' + rpMezcla_(acc, '#000000', .8) + '}.logo{background:' + acc + '}';
    var datos = { tipo: tipo, helad: esHelad, slug: L.slug, panelLink: 'https://' + L.slug + '.nodelico.com/panel.html' };
    var i = html.lastIndexOf('</body>');
    html = html.slice(0, i) + '<style>' + css + '</style><script>var RP=' + JSON.stringify(datos).replace(/</g, '\\u003c') + ';(' + rpCliente_.toString() + ')();</script>' + html.slice(i);
    if (typeof gcPanelResto_ === 'function') html = gcPanelResto_(html, V, L); // Calendario.gs
    if (typeof mplPanel_ === 'function') html = mplPanel_(html, V, L); // Mesas_Plano.gs: plano de mesas
    if (typeof daPanel_ === 'function') html = daPanel_(html, V, L); // Delivery_Apps.gs: pedidos de PedidosYa, Rappi y otras apps
    return html;
  } catch (e) { console.log('rpPanel_: ' + e); return html; }
}

var RP_CSS_ = [
  '.rp-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin-bottom:18px}',
  '.rp-chips{display:flex;flex-wrap:wrap;gap:8px}.rp-g{display:inline-flex;align-items:center;gap:8px;font:inherit;font-size:14px;font-weight:700;border:1px solid var(--line);background:#fff;border-radius:99px;padding:8px 14px;cursor:pointer;color:var(--ink)}',
  '.rp-g.no{background:var(--red);color:var(--redt);border-color:transparent;text-decoration:line-through}.rp-g i{font-style:normal;font-size:11px;font-weight:800;opacity:.7;text-decoration:none}',
  '.rp-temas{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.rp-tema{font:inherit;text-align:left;border:2px solid var(--line);border-radius:14px;overflow:hidden;background:#fff;cursor:pointer;padding:0}',
  '.rp-tema.on{border-color:var(--acc);box-shadow:0 0 0 3px var(--accs)}.rp-tema .pv{height:64px;display:flex;align-items:flex-end;padding:8px}.rp-tema .pv b{width:34px;height:10px;border-radius:99px}.rp-tema span{display:block;padding:8px 10px 10px;font-size:13px;font-weight:800}.rp-tema small{display:block;font-weight:600;color:var(--mut);font-size:11.5px}',
  '.rp-col{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.rp-col button{width:32px;height:32px;border-radius:99px;border:2px solid #fff;box-shadow:0 0 0 1px var(--line);cursor:pointer}.rp-col button.on{box-shadow:0 0 0 2px var(--ink)}',
  '.rp-it{display:grid;grid-template-columns:1fr 80px 100px 28px;gap:6px;margin-top:6px;align-items:center}.rp-it .in{margin:0;padding:8px}.rp-it button{background:none;border:0;font-size:20px;color:var(--mut);cursor:pointer}',
  '.rp-tarde td{background:#FDF1EE}.rp-linea{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.rp-sel{padding:6px 8px;font-size:13px;margin:0;width:auto;min-width:120px}',
  '#rp-av.on{background:var(--grn);color:var(--grnt);border-color:transparent}',
  '@media (max-width:900px){#rp-av{display:inline-flex;padding:7px 10px}}',
  '@media (max-width:640px){.rp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.rp-it{grid-template-columns:1fr 64px 84px 24px}.tabla{font-size:13px}.tabla td,.tabla th{padding:8px 7px}}'
].join('\n');

// ── Código del navegador para las pestañas nuevas (se inyecta como texto; usa api, abrir, val, esc del panel) ──
function rpCliente_() {
  var $ = function (id) { return document.getElementById(id); };
  var ROL = (window.PP_ROL && PP_ROL.rol) || 'Dueño', PERMS = (window.PP_ROL && PP_ROL.perms) || [];
  var tiene = function (x) { return ROL === 'Dueño' || PERMS.indexOf(x) >= 0; };
  var TIT = { mozos: ROL === 'Mozo' ? 'Mis ventas' : 'Mozos y propinas', delivery: 'Delivery', gift: 'Gift cards', compras: 'Compras y proveedores', gustos: 'Gustos', estilo: 'Estilo' };
  var VE = { mozos: ROL === 'Dueño' || ROL === 'Mozo' || tiene('caja') || tiene('numeros'), delivery: ROL === 'Dueño' || ROL === 'Encargado', gift: tiene('caja') || tiene('clientes'),
    compras: tiene('costos') || tiene('caja'), gustos: ROL !== 'Mozo' && !!RP.helad || (ROL === 'Mozo' && !!RP.helad), estilo: ROL === 'Dueño' || (ROL === 'Encargado' && tiene('ajustes')) };
  if (ROL === 'Cocina') VE = { gustos: !!RP.helad };
  var pesos = function (n) { return '$' + Math.round(Number(n) || 0).toLocaleString('es-AR'); };
  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var tostada = function (t) { var x = $('toast'); if (!x) return; x.textContent = t; x.classList.add('on'); clearTimeout(tostada.t); tostada.t = setTimeout(function () { x.classList.remove('on'); }, 2600); };
  var kpi = function (t, v, s) { return '<div class="card kpi"><span class="tipo">' + t + '</span><span class="big">' + v + '</span>' + (s ? '<span class="meta">' + s + '</span>' : '') + '</div>'; };
  var opts = function (l, sel, vacio) { return (vacio !== undefined ? '<option value="">' + e(vacio) + '</option>' : '') + l.map(function (x) { return '<option' + (x === sel ? ' selected' : '') + '>' + e(x) + '</option>'; }).join(''); };
  var periodo = function (id, dias) { return '<div class="dias" id="' + id + '">' + [[1, 'Hoy'], [7, '7 días'], [30, '30 días']].map(function (d) { return '<button data-d="' + d[0] + '"' + (d[0] === dias ? ' class="on"' : '') + '>' + d[1] + '</button>'; }).join('') + '</div>'; };
  var error = function (id, r) { $(id).innerHTML = '<div class="vacio">' + e((r && r.error) || 'No se pudo cargar. Revisá la conexión.') + '</div>'; };
  var llamar = function (o, dib, id) { return api(o).then(function (r) { if (!r || !r.ok) { if (id && o.op === undefined) error(id, r); else tostada((r && r.error) || 'No se pudo'); return r; } dib(r); return r; }).catch(function () { tostada('Sin conexión. Probá de nuevo.'); }); };

  // Menú: mostrar lo que corresponde a cada rol.
  document.querySelectorAll('nav button[data-rp]').forEach(function (b) {
    var t = b.getAttribute('data-t');
    b.style.display = VE[t] ? '' : 'none';
    if (t === 'mozos') b.querySelector('span').textContent = TIT.mozos;
    b.onclick = function () { tab(t); };
  });
  document.querySelectorAll('nav .grupo').forEach(function (g) { var x = g.nextElementSibling, alguno = false; while (x && !x.classList.contains('grupo')) { if (x.style.display !== 'none') alguno = true; x = x.nextElementSibling; } g.style.display = alguno ? '' : 'none'; });

  var DIAS = { mozos: 1, delivery: 1 };
  var CARGAR = {
    mozos: function () { return llamar({ accion: 'salon_mozos', dias: DIAS.mozos }, dibMozos, 'rp-mozos'); },
    delivery: function () { return llamar({ accion: 'salon_reparto', dias: DIAS.delivery }, dibDelivery, 'rp-delivery'); },
    gift: function () { return llamar({ accion: 'salon_gift' }, dibGift, 'rp-gift'); },
    compras: function () { return llamar({ accion: 'salon_compras' }, dibCompras, 'rp-compras'); },
    gustos: function () { return llamar({ accion: 'salon_gustos' }, dibGustos, 'rp-gustos'); },
    estilo: function () { return llamar({ accion: 'salon_estilo' }, dibEstilo, 'rp-estilo'); }
  };
  var tab0 = window.tab;
  window.tab = function (t) {
    if (!CARGAR[t]) return tab0(t);
    if (!VE[t]) return tab0('inicio');
    document.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    document.querySelectorAll('.tab').forEach(function (s) { s.classList.toggle('on', s.id === 't-' + t); });
    $('titulo').textContent = TIT[t];
    $('side').classList.remove('abierta'); $('velo').classList.remove('on');
    CARGAR[t]();
    window.scrollTo(0, 0); try { sessionStorage.setItem('tab', t); } catch (x) {}
  };
  try { var guardada = sessionStorage.getItem('tab'); if (CARGAR[guardada] && VE[guardada]) setTimeout(function () { tab(guardada); }, 50); } catch (x) {}

  // ── Opiniones: botón "Ver resueltas" (historial con filtro por estrellas) ──
  (function () {
    var h2 = $('t-opiniones') && $('t-opiniones').querySelector('h2'); if (!h2 || !tiene('opiniones')) return;
    var bar = document.createElement('div'); bar.className = 'acc'; bar.innerHTML = '<button class="btn sec" id="op-res">Ver resueltas</button>';
    h2.parentNode.insertBefore(bar, h2);
    var caja = document.createElement('div'); caja.id = 'op-hist'; caja.style.display = 'none'; caja.style.marginTop = '26px';
    $('t-opiniones').appendChild(caja);
    var FIL = 0, ULT = null;
    var est = function (n) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= n ? '★' : '☆'; return s; };
    function dib(r) {
      ULT = r;
      var l = r.opiniones.filter(function (x) { return !FIL || x.estrellas === FIL; });
      var h = '<h2>Resueltas <b>' + r.total + '</b>' + (r.total ? ' <span class="meta" style="font-weight:600;margin-left:6px">promedio ' + String(r.promedio).replace('.', ',') + ' ★</span>' : '') + '</h2>';
      if (r.total) h += '<div class="dias" id="op-f" style="margin-bottom:14px"><button data-e="0"' + (FIL ? '' : ' class="on"') + '>Todas</button>' + [5, 4, 3, 2, 1].map(function (n) { return '<button data-e="' + n + '"' + (FIL === n ? ' class="on"' : '') + '>' + n + ' ★ <span style="opacity:.6">' + r.porEstrellas[n] + '</span></button>'; }).join('') + '</div>';
      h += l.length ? '<div class="grid">' + l.map(function (x) {
        return '<div class="card"><div class="top"><span class="est">' + est(x.estrellas) + '</span><span class="hora">' + e(x.cuando) + (x.mesa ? ' · Mesa ' + e(x.mesa) : '') + '</span></div>' +
          (x.comentario ? '<div style="font-size:15px">' + e(x.comentario) + '</div>' : '<div class="meta">Sin comentario</div>') +
          '<div class="pie"><span class="chip e-Resuelta">Resuelta</span><div class="btns">' + (x.wa ? '<a class="btn sec chico" target="_blank" rel="noopener" href="https://wa.me/' + e(x.wa) + '">WhatsApp</a>' : '') + '<button class="btn sec chico" data-ra="' + e(x.id) + '">Volver a pendientes</button></div></div></div>';
      }).join('') + '</div>' + (r.total > r.opiniones.length ? '<p class="meta" style="margin-top:10px">Se muestran las últimas ' + r.opiniones.length + '. Las demás están en la planilla, pestaña Opiniones.</p>' : '') :
        '<div class="vacio">' + (r.total ? 'No hay resueltas con ' + FIL + ' ★.' : 'Todavía no hay opiniones resueltas. Cuando marques una como Resuelta, aparece acá.') + '</div>';
      caja.innerHTML = h;
      caja.querySelectorAll('#op-f [data-e]').forEach(function (b) { b.onclick = function () { FIL = +b.getAttribute('data-e'); dib(ULT); }; });
      caja.querySelectorAll('[data-ra]').forEach(function (b) { b.onclick = function () { b.disabled = true; llamar({ accion: 'salon_opiniones', op: 'reabrir', id: b.getAttribute('data-ra') }, function (x) { dib(x); tostada('Volvió a pendientes'); if (typeof cargarParte === 'function') cargarParte('opiniones'); }); }; });
    }
    $('op-res').onclick = function () {
      var abierto = caja.style.display !== 'none';
      if (abierto) { caja.style.display = 'none'; this.textContent = 'Ver resueltas'; return; }
      caja.style.display = ''; this.textContent = 'Ocultar resueltas'; caja.innerHTML = '<div class="vacio">Cargando…</div>';
      llamar({ accion: 'salon_opiniones' }, dib, 'op-hist');
      setTimeout(function () { caja.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    };
  })();

  // ── Mozos y propinas ──
  function dibMozos(r) {
    var c = $('rp-mozos'), h = periodo('mz-d', r.dias);
    var tv = r.filas.reduce(function (s, x) { return s + x.ventas; }, 0), tp = r.filas.reduce(function (s, x) { return s + x.propinas; }, 0), tm = r.filas.reduce(function (s, x) { return s + x.mesas; }, 0);
    h += '<div class="rp-kpis" style="margin-top:14px">' + kpi(r.soloYo ? 'Mis ventas' : 'Ventas en mesas', pesos(tv)) + kpi('Mesas atendidas', tm) + kpi('Propinas', pesos(tp)) + kpi('Ticket por mesa', pesos(tm ? tv / tm : 0)) + '</div>';
    h += '<div class="acc"><button class="btn acc" id="mz-p">+ Cargar propina</button></div>';
    if (!r.soloYo) {
      h += '<h2>Por mozo</h2>' + (r.filas.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Mozo</th><th class="r">Mesas</th><th class="r">Ventas</th><th class="r">Ticket</th><th class="r">Propinas</th></tr></thead><tbody>' + r.filas.map(function (x) {
        return '<tr><td class="n">' + e(x.mozo) + '</td><td class="r">' + x.mesas + '</td><td class="r">' + pesos(x.ventas) + '</td><td class="r">' + pesos(x.ticket) + '</td><td class="r">' + pesos(x.propinas) + (x.propNoEf ? '<div class="meta">' + pesos(x.propNoEf) + ' con tarjeta o MP: dáselas en efectivo</div>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="vacio">Todavía no hay mozos. Sumalos en Ajustes › Equipo con el rol Mozo: cada uno abre sus mesas con su link y sus ventas se cuentan solas.</div>');
      h += '<h2>Mesas abiertas ahora</h2>' + (r.abiertas.length ? '<div class="tw"><table class="tabla"><tbody>' + r.abiertas.map(function (m) {
        return '<tr><td class="n">Mesa ' + m.mesa + '<div class="meta">desde ' + e(m.desde) + '</div></td><td><select class="in rp-sel" data-mz="' + m.mesa + '">' + opts(r.mozos, m.mozo, 'Sin mozo') + '</select></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="vacio" style="margin-bottom:22px">No hay mesas abiertas.</div>');
    }
    h += '<h2>Propinas cargadas</h2>' + (r.propinas.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Cuándo</th><th>Mozo</th><th>Medio</th><th class="r">Monto</th>' + (r.soloYo ? '' : '<th></th>') + '</tr></thead><tbody>' + r.propinas.map(function (p) {
      return '<tr><td class="hora">' + e(p.cuando) + '</td><td>' + e(p.mozo) + (p.mesa ? '<div class="meta">Mesa ' + e(p.mesa) + '</div>' : '') + '</td><td>' + e(p.medio) + '</td><td class="r">' + pesos(p.monto) + '</td>' + (r.soloYo ? '' : '<td class="r"><button class="link" data-bp="' + e(p.id) + '">Borrar</button></td>') + '</tr>';
    }).join('') + '</tbody></table></div>' : '<div class="vacio">Sin propinas en este período.</div>');
    c.innerHTML = h;
    c.querySelectorAll('#mz-d [data-d]').forEach(function (b) { b.onclick = function () { DIAS.mozos = +b.getAttribute('data-d'); CARGAR.mozos(); }; });
    c.querySelectorAll('[data-mz]').forEach(function (s) { s.onchange = function () { if (!s.value) return; s.disabled = true; llamar({ accion: 'salon_mozos', op: 'asignar', mesa: s.getAttribute('data-mz'), mozo: s.value, dias: DIAS.mozos }, function (x) { dibMozos(x); tostada('Mesa asignada a ' + s.value); }); }; });
    c.querySelectorAll('[data-bp]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = '¿Seguro?'; return; } llamar({ accion: 'salon_mozos', op: 'borrar_propina', id: b.getAttribute('data-bp'), dias: DIAS.mozos }, dibMozos); }; });
    $('mz-p').onclick = function () {
      abrir('Cargar propina', (r.soloYo ? '' : '<label class="f" for="mz-m">Mozo</label><select class="in" id="mz-m">' + opts(r.mozos, '') + '</select>') +
        '<div class="fila2"><div><label class="f" for="mz-$">Monto</label><input class="in" id="mz-$" inputmode="numeric" placeholder="0"></div><div><label class="f" for="mz-md">Cómo la dejaron</label><select class="in" id="mz-md">' + opts(r.pagos, 'Efectivo') + '</select></div></div>' +
        (r.mesas && r.mesas.length ? '<label class="f" for="mz-ms">Mesa (opcional)</label><select class="in" id="mz-ms">' + opts(r.mesas.map(String), '', 'Sin mesa') + '</select>' : ''),
        function () { return api({ accion: 'salon_mozos', op: 'propina', mozo: val('mz-m'), monto: val('mz-$'), medio: val('mz-md'), mesa: val('mz-ms'), dias: DIAS.mozos }).then(function (x) { if (x.ok) { dibMozos(x); tostada('Propina cargada'); } return x; }); });
    };
  }

  // ── Delivery ──
  function dibDelivery(r) {
    var c = $('rp-delivery'), h = periodo('dl-d', r.dias);
    h += '<div class="rp-kpis" style="margin-top:14px">' + kpi('Pedidos de delivery', r.n) + kpi('Entrega promedio', r.promedio === null ? '—' : r.promedio + ' min') + kpi('Demorados', r.tarde, 'más de ' + r.demora + ' min sin entregar') + kpi('Repartidores', r.repartidores.length) + '</div>';
    h += '<div class="acc"><button class="btn sec" id="dl-r">Repartidores</button></div>';
    var abiertos = r.pedidos.filter(function (p) { return p.estado !== 'Entregado'; }), hechos = r.pedidos.filter(function (p) { return p.estado === 'Entregado'; });
    var filaP = function (p) {
      var t = p.estado === 'Entregado' ? (p.min !== null ? p.min + ' min' : '') : (p.enCurso !== null ? p.enCurso + ' min' : '');
      return '<tr' + (p.tarde ? ' class="rp-tarde"' : '') + '><td class="hora">' + (r.dias > 1 ? e(p.dia) + ' ' : '') + e(p.hora) + '</td><td class="n">' + e(p.nombre) + '<div class="meta">' + e(p.dir) + '</div><div class="meta">' + e(p.pedido) + '</div></td><td class="r">' + pesos(p.total) + (p.pago ? '<div class="meta">' + e(p.pago) + '</div>' : '') + '</td>' +
        '<td><select class="in rp-sel" data-rep="' + e(p.id) + '">' + opts(r.repartidores.indexOf(p.rep) < 0 && p.rep ? r.repartidores.concat([p.rep]) : r.repartidores, p.rep, 'Sin repartidor') + '</select></td>' +
        '<td><span class="chip e-' + e(p.estado.replace(/ /g, '-')) + '">' + e(p.estado) + '</span>' + (p.salio ? '<div class="meta">Salió ' + e(p.salio) + '</div>' : '') + (p.entregado ? '<div class="meta">Llegó ' + e(p.entregado) + '</div>' : '') + '</td>' +
        '<td class="r"><b' + (p.tarde ? ' style="color:var(--redt)"' : '') + '>' + t + '</b></td><td class="r">' +
        (p.estado === 'Entregado' ? '' : p.estado === 'En camino' ? '<button class="btn chico" data-est="Entregado" data-pid="' + e(p.id) + '">Entregado</button>' : '<button class="btn chico acc" data-est="En camino" data-pid="' + e(p.id) + '">Salió</button>') + '</td></tr>';
    };
    var tabla = function (l) { return '<div class="tw"><table class="tabla"><thead><tr><th>Hora</th><th>Cliente</th><th class="r">Total</th><th>Repartidor</th><th>Estado</th><th class="r">Tiempo</th><th></th></tr></thead><tbody>' + l.map(filaP).join('') + '</tbody></table></div>'; };
    h += '<h2>En curso <b>' + abiertos.length + '</b></h2>' + (abiertos.length ? tabla(abiertos) : '<div class="vacio" style="margin-bottom:22px">No hay deliveries en curso.</div>');
    if (r.porRep.length) h += '<h2>Por repartidor</h2><div class="tw"><table class="tabla"><thead><tr><th>Repartidor</th><th class="r">Pedidos</th><th class="r">Promedio</th><th class="r">Cobrado</th><th class="r">En efectivo</th></tr></thead><tbody>' + r.porRep.map(function (x) {
      return '<tr><td class="n">' + e(x.rep) + '</td><td class="r">' + x.n + '</td><td class="r">' + (x.promedio === null ? '—' : x.promedio + ' min') + '</td><td class="r">' + pesos(x.total) + '</td><td class="r">' + pesos(x.efectivo) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    h += '<h2>Entregados <b>' + hechos.length + '</b></h2>' + (hechos.length ? tabla(hechos) : '<div class="vacio">Todavía no hay entregas en este período.</div>');
    c.innerHTML = h;
    c.querySelectorAll('#dl-d [data-d]').forEach(function (b) { b.onclick = function () { DIAS.delivery = +b.getAttribute('data-d'); CARGAR.delivery(); }; });
    c.querySelectorAll('[data-rep]').forEach(function (s) { s.onchange = function () { s.disabled = true; llamar({ accion: 'salon_reparto', op: 'asignar', id: s.getAttribute('data-rep'), repartidor: s.value, dias: DIAS.delivery }, function (x) { dibDelivery(x); tostada(s.value ? 'Asignado a ' + s.value : 'Sin repartidor'); }); }; });
    c.querySelectorAll('[data-est]').forEach(function (b) { b.onclick = function () { b.disabled = true; api({ accion: 'salon_estado', hoja: 'Pedidos', id: b.getAttribute('data-pid'), estado: b.getAttribute('data-est') }).then(function (x) { if (!x.ok) { b.disabled = false; tostada(x.error || 'No se pudo'); return; } tostada(b.getAttribute('data-est') === 'Entregado' ? 'Entregado' : 'En camino'); CARGAR.delivery(); }).catch(function () { b.disabled = false; tostada('Sin conexión'); }); }; });
    $('dl-r').onclick = function () {
      abrir('Repartidores', '<p class="meta">Uno por línea o separados por coma. Después los elegís en cada pedido.</p><textarea class="in" id="dl-l" rows="5" placeholder="Juan&#10;Moto 2">' + e(r.repartidores.join('\n')) + '</textarea>' +
        '<p class="meta" style="margin-top:10px">Un pedido cuenta como demorado si pasan más de ' + r.demora + ' minutos sin entregarse (Configuración › demora_delivery).</p>',
        function () { return api({ accion: 'salon_reparto', op: 'repartidores', lista: val('dl-l'), dias: DIAS.delivery }).then(function (x) { if (x.ok) dibDelivery(x); return x; }); });
    };
  }

  // ── Gift cards ──
  function dibGift(r) {
    var c = $('rp-gift'), h = '<div class="rp-kpis">' + kpi('Activas', r.activas) + kpi('Saldo a usar', pesos(r.saldo), 'lo que todavía pueden consumir') + kpi('Vendido en 30 días', pesos(r.vendido)) + '</div>';
    h += '<div class="acc"><button class="btn sec" id="gc-m">Montos en la página</button><button class="btn sec" id="gc-u">Usar una gift card</button><button class="btn acc" id="gc-n">+ Nueva gift card</button></div>';
    h += r.filas.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Código</th><th>Para</th><th class="r">Monto</th><th class="r">Saldo</th><th>Vence</th><th>Estado</th><th></th></tr></thead><tbody>' + r.filas.map(function (g) {
      return '<tr><td class="n" style="font-family:ui-monospace,Menlo,monospace">' + e(g.codigo) + '</td><td>' + e(g.para) + (g.de ? '<div class="meta">De ' + e(g.de) + '</div>' : '') + '</td><td class="r">' + pesos(g.monto) + '</td><td class="r">' + pesos(g.saldo) + '</td><td class="hora">' + e(g.vence) + '</td>' +
        '<td><span class="chip ' + (g.estado === 'Activa' ? 'e-Confirmada' : g.estado === 'Usada' ? 'e-Llegó' : 'e-No-vino') + '">' + e(g.estado) + '</span></td><td class="r"><button class="link" data-gl="' + e(g.link) + '" data-gp="' + e(g.para) + '">Compartir</button>' +
        (g.estado === 'Activa' ? ' · <button class="link" data-gu="' + e(g.codigo) + '">Usar</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="vacio">Todavía no hay gift cards. Creá una cuando alguien quiera regalar: le mandás el link y el código se descuenta cuando vienen.</div>';
    c.innerHTML = h;
    var compartir = function (link, para) {
      var t = '¡Hola! Te regalaron una gift card' + (para ? ' para ' + para : '') + '. Mirala acá: ' + link;
      abrir('Compartir gift card', '<p class="meta">Mandale este link a quien la compró o a quien la recibe.</p><input class="in" id="gc-l" readonly value="' + e(link) + '"><div class="btns" style="margin-top:12px"><a class="btn acc" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(t) + '">Mandar por WhatsApp</a><button class="btn sec" id="gc-c">Copiar link</button><a class="btn sec" target="_blank" rel="noopener" href="' + e(link) + '">Ver</a></div>', null);
      $('m-ok').style.display = 'none';
      $('gc-c').onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { tostada('Link copiado'); }, function () { $('gc-l').select(); }); };
    };
    var usar = function (cod) {
      abrir('Usar gift card', '<label class="f" for="gc-cod">Código</label><input class="in" id="gc-cod" value="' + e(cod || '') + '" placeholder="ABCD-1234" style="text-transform:uppercase"><label class="f" for="gc-$">Cuánto se usa</label><input class="in" id="gc-$" inputmode="numeric" placeholder="Total de la cuenta o parte">' +
        '<p class="meta" style="margin-top:8px">Se descuenta del saldo. Si la cuenta es mayor, cobrá la diferencia aparte.</p>',
        function () { return api({ accion: 'salon_gift', op: 'usar', codigo: val('gc-cod'), monto: val('gc-$') }).then(function (x) { if (x.ok) { dibGift(x); tostada('Listo. Le quedan ' + pesos(x.usada.saldo)); } return x; }); });
      $('m-ok').textContent = 'Descontar';
    };
    c.querySelectorAll('[data-gl]').forEach(function (b) { b.onclick = function () { compartir(b.getAttribute('data-gl'), b.getAttribute('data-gp')); }; });
    c.querySelectorAll('[data-gu]').forEach(function (b) { b.onclick = function () { usar(b.getAttribute('data-gu')); }; });
    $('gc-u').onclick = function () { usar(''); };
    $('gc-n').onclick = function () {
      var sug = String(r.montos || '').split(/[,;\s]+/).filter(Boolean);
      abrir('Nueva gift card', '<div class="fila2"><div><label class="f" for="gc-p">Para</label><input class="in" id="gc-p" maxlength="60" placeholder="Quién la recibe"></div><div><label class="f" for="gc-d">De</label><input class="in" id="gc-d" maxlength="60" placeholder="Quién la regala"></div></div>' +
        '<label class="f" for="gc-$">Monto</label><input class="in" id="gc-$" inputmode="numeric" placeholder="20000">' + (sug.length ? '<div class="dias" style="margin-top:8px">' + sug.map(function (m) { return '<button type="button" data-gm="' + e(m) + '">' + pesos(m) + '</button>'; }).join('') + '</div>' : '') +
        '<label class="f" for="gc-ms">Mensaje (opcional)</label><input class="in" id="gc-ms" maxlength="200" placeholder="¡Feliz cumple!"><label class="f" for="gc-md">¿Ya la cobraste?</label><select class="in" id="gc-md"><option value="">Todavía no</option>' + opts(r.pagos, '') + '</select>' +
        '<p class="meta" style="margin-top:8px">Vale ' + r.vence + ' días. Si la cobraste y la caja está abierta, entra como ingreso.</p>',
        function () { return api({ accion: 'salon_gift', op: 'crear', para: val('gc-p'), de: val('gc-d'), monto: val('gc-$'), mensaje: val('gc-ms'), medio: val('gc-md') }).then(function (x) { if (x.ok) { dibGift(x); setTimeout(function () { compartir(x.creada.link, x.creada.para); }, 50); } return x; }); });
      document.querySelectorAll('#m-c [data-gm]').forEach(function (b) { b.onclick = function () { $('gc-$').value = b.getAttribute('data-gm'); }; });
    };
    $('gc-m').onclick = function () {
      abrir('Gift cards en tu página', '<p class="meta">Si cargás montos, tu página muestra "Gift cards para regalar" y te escriben por WhatsApp para comprarla. Vacío = no se muestra.</p><label class="f" for="gc-mm">Montos</label><input class="in" id="gc-mm" value="' + e(r.montos) + '" placeholder="20000, 35000, 50000">',
        function () { return api({ accion: 'salon_gift', op: 'montos', montos: val('gc-mm') }).then(function (x) { if (x.ok) { dibGift(x); tostada('Guardado. La página se actualiza en unos minutos.'); } return x; }); });
    };
  }

  // ── Compras y proveedores ──
  var CSUB = 'compras';
  function dibCompras(r) {
    var c = $('rp-compras'), h = '<div class="sub" id="co-sub">' + [['compras', 'Compras'], ['prov', 'Proveedores'], ['unidad', 'Stock por unidad']].map(function (s) { return '<button data-s="' + s[0] + '"' + (s[0] === CSUB ? ' class="on"' : '') + '>' + s[1] + '</button>'; }).join('') + '</div>';
    if (CSUB === 'compras') {
      h += '<div class="rp-kpis">' + kpi('A pagar a proveedores', pesos(r.deudaTotal)) + kpi('Compras cargadas', r.compras.length) + kpi('Ingredientes bajos', r.ingredientes.filter(function (i) { return i.bajo; }).length) + '</div>';
      h += '<div class="acc"><button class="btn acc" id="co-n">+ Cargar compra</button></div>';
      h += r.compras.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Fecha</th><th>Proveedor</th><th>Qué</th><th class="r">Total</th><th>Pago</th></tr></thead><tbody>' + r.compras.map(function (x) {
        return '<tr><td class="hora">' + e(x.fecha) + '</td><td class="n">' + e(x.prov) + '</td><td class="meta">' + e(x.detalle) + '</td><td class="r">' + pesos(x.total) + '</td><td>' + (x.pagado ? '<span class="chip e-Llegó">Pagada' + (x.medio ? ' · ' + e(x.medio) : '') + '</span>' : '<button class="btn chico sec" data-pg="' + e(x.id) + '">Pagar</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="vacio">Cargá lo que te trae cada proveedor: se suma solo al stock de ingredientes (Costos) o de productos por unidad, y si lo pagás de la caja queda como egreso.</div>';
    } else if (CSUB === 'prov') {
      h += '<div class="acc"><button class="btn acc" id="pv-n">+ Proveedor</button></div>';
      h += r.proveedores.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Proveedor</th><th>Qué vende</th><th class="r">Compras 30 días</th><th class="r">A pagar</th><th></th></tr></thead><tbody>' + r.proveedores.map(function (p) {
        return '<tr><td class="n"><button class="link" data-pe="' + e(p.nombre) + '">' + e(p.nombre) + '</button>' + (p.notas ? '<div class="meta">' + e(p.notas) + '</div>' : '') + '</td><td>' + e(p.que) + '</td><td class="r">' + pesos(p.mes) + '</td><td class="r">' + (p.deuda ? '<b style="color:var(--redt)">' + pesos(p.deuda) + '</b>' : '—') + '</td><td class="r">' +
          (p.wa ? '<a class="btn chico sec" target="_blank" rel="noopener" href="https://wa.me/' + e(p.wa) + '?text=' + encodeURIComponent('Hola! Te escribo de ' + (document.querySelector('.marca b') || {}).textContent + '. Quería hacerte un pedido:') + '">Pedir por WhatsApp</a>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="vacio">Todavía no cargaste proveedores. También se suman solos cuando cargás una compra.</div>';
    } else {
      var su = r.stockUnidad;
      h += '<p class="ayuda">Para productos que se venden por unidad (vinos, bebidas, envasados). Cargás cuántos hay; cada venta descuenta y en 0 pasa a "Sin stock" solo. Las compras suman.</p>';
      if (!su.activo) h += '<div class="vacio">' + (r.sugerirUnidad ? 'Ideal para tu local. ' : '') + '<button class="btn acc" id="su-on" style="margin-top:8px">Llevar stock por unidad</button></div>';
      else h += '<input class="in buscar" id="su-q" placeholder="Buscar producto"><div class="tw"><table class="tabla"><thead><tr><th>Producto</th><th class="r">Hay</th><th></th></tr></thead><tbody>' + su.items.map(function (i) {
        return '<tr data-su="' + e(i.nombre.toLowerCase()) + '"><td class="n">' + e(i.nombre) + '<div class="meta">' + e(i.cat) + (i.disp ? '' : ' · sin stock') + '</div></td><td class="r"><input class="in rp-sel" style="width:90px;min-width:0;text-align:right" inputmode="numeric" data-sn="' + e(i.nombre) + '" value="' + (i.stock === null ? '' : i.stock) + '" placeholder="no se cuenta"></td><td class="meta">' + (i.stock !== null && i.stock <= 2 ? '<span class="chip e-No-vino">' + (i.stock <= 0 ? 'Agotado' : 'Quedan pocos') + '</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    c.innerHTML = h;
    c.querySelectorAll('#co-sub [data-s]').forEach(function (b) { b.onclick = function () { CSUB = b.getAttribute('data-s'); dibCompras(r); }; });
    var bt = function (id, f) { var x = $(id); if (x) x.onclick = f; };
    bt('su-on', function () { this.disabled = true; llamar({ accion: 'salon_compras', op: 'stock_unidad' }, function (x) { dibCompras(x); tostada('Listo. Cargá cuántos hay de cada producto.'); }); });
    var q = $('su-q'); if (q) q.oninput = function () { var t = q.value.toLowerCase(); c.querySelectorAll('[data-su]').forEach(function (tr) { tr.style.display = tr.getAttribute('data-su').indexOf(t) >= 0 ? '' : 'none'; }); };
    c.querySelectorAll('[data-sn]').forEach(function (i) { i.onchange = function () { i.disabled = true; api({ accion: 'salon_compras', op: 'stock_unidad', producto: i.getAttribute('data-sn'), stock: i.value }).then(function (x) { i.disabled = false; if (x.ok) { r = x; tostada('Stock guardado'); } else tostada(x.error); }); }; });
    c.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () {
      abrir('Pagar compra', '<label class="f" for="co-md">Medio</label><select class="in" id="co-md">' + opts(r.pagos, 'Efectivo') + '</select>' + (r.cajaAbierta ? '<label class="chk"><input type="checkbox" id="co-cj" checked> Sale de la caja (egreso)</label>' : '<p class="meta" style="margin-top:8px">La caja está cerrada: no se anota como egreso.</p>'),
        function () { return api({ accion: 'salon_compras', op: 'pagar', id: b.getAttribute('data-pg'), medio: val('co-md'), deCaja: !!($('co-cj') && $('co-cj').checked) }).then(function (x) { if (x.ok) { dibCompras(x); tostada('Pagada' + (x.caja ? ' y anotada en la caja' : '')); } return x; }); });
    }; });
    var editarProv = function (p) {
      p = p || { nombre: '', que: '', wa: '', notas: '' };
      abrir(p.nombre ? 'Editar proveedor' : 'Nuevo proveedor', '<label class="f" for="pv-n1">Nombre</label><input class="in" id="pv-n1" maxlength="60" value="' + e(p.nombre) + '"><label class="f" for="pv-q">Qué te vende</label><input class="in" id="pv-q" maxlength="80" value="' + e(p.que) + '" placeholder="Verdura, carnes, bebidas…">' +
        '<label class="f" for="pv-w">WhatsApp (opcional)</label><input class="in" id="pv-w" inputmode="tel" value="' + e(p.wa) + '"><label class="f" for="pv-o">Notas (opcional)</label><input class="in" id="pv-o" maxlength="160" value="' + e(p.notas) + '" placeholder="Entrega martes y viernes">' +
        (p.nombre ? '<button class="link-x" id="pv-x">Borrar proveedor</button>' : ''),
        function () { return api({ accion: 'salon_compras', op: 'proveedor', nombre: val('pv-n1'), que: val('pv-q'), wa: val('pv-w'), notas: val('pv-o'), original: p.nombre }).then(function (x) { if (x.ok) dibCompras(x); return x; }); });
      var bx = $('pv-x'); if (bx) bx.onclick = function () { if (bx.getAttribute('data-ok') !== '1') { bx.setAttribute('data-ok', '1'); bx.textContent = 'Tocá de nuevo para borrar'; return; } api({ accion: 'salon_compras', op: 'proveedor_borrar', nombre: p.nombre }).then(function (x) { if (x.ok) { $('modal').classList.remove('on'); dibCompras(x); } }); };
    };
    bt('pv-n', function () { editarProv(); });
    c.querySelectorAll('[data-pe]').forEach(function (b) { b.onclick = function () { editarProv(r.proveedores.filter(function (p) { return p.nombre === b.getAttribute('data-pe'); })[0]); }; });
    bt('co-n', function () {
      var nombres = r.ingredientes.map(function (i) { return i.nombre; }).concat(r.stockUnidad.activo ? r.stockUnidad.items.map(function (i) { return i.nombre; }) : []);
      abrir('Cargar compra', '<label class="f" for="co-p">Proveedor</label><input class="in" id="co-p" list="co-pl" maxlength="60" placeholder="Nombre del proveedor"><datalist id="co-pl">' + r.proveedores.map(function (p) { return '<option value="' + e(p.nombre) + '">'; }).join('') + '</datalist>' +
        '<datalist id="co-il">' + nombres.map(function (n) { return '<option value="' + e(n) + '">'; }).join('') + '</datalist>' +
        '<label class="f">Qué trajo <span class="meta" style="font-weight:600">(producto · cantidad · precio por unidad)</span></label><div id="co-it"></div><button type="button" class="btn sec chico" id="co-a" style="margin-top:8px">+ Otro producto</button>' +
        '<p class="tot"><span>Total</span><span id="co-t">$0</span></p><label class="f" for="co-tt">Total de la factura (si es distinto)</label><input class="in" id="co-tt" inputmode="numeric" placeholder="Opcional">' +
        '<label class="chk"><input type="checkbox" id="co-pd"> Ya la pagué</label><div id="co-pg" style="display:none"><select class="in" id="co-md">' + opts(r.pagos, 'Efectivo') + '</select>' + (r.cajaAbierta ? '<label class="chk"><input type="checkbox" id="co-cj" checked> Sale de la caja (egreso)</label>' : '') + '</div>' +
        '<p class="meta" style="margin-top:8px">Si el producto es un ingrediente o un producto con stock por unidad, se suma solo. Si es nuevo, se crea como ingrediente.</p>',
        function () {
          var items = [];
          document.querySelectorAll('#co-it .rp-it').forEach(function (f) { var n = f.querySelector('[data-i=n]').value.trim(); if (n) items.push({ nombre: n, cant: f.querySelector('[data-i=c]').value, precio: f.querySelector('[data-i=p]').value, nuevo: nombres.map(function (x) { return x.toLowerCase(); }).indexOf(n.toLowerCase()) < 0 }); });
          return api({ accion: 'salon_compras', op: 'compra', proveedor: val('co-p'), items: items, total: val('co-tt'), pagado: $('co-pd').checked, medio: val('co-md'), deCaja: !!($('co-cj') && $('co-cj').checked) }).then(function (x) {
            if (x.ok) { dibCompras(x); tostada('Compra cargada' + (x.hecho.sumado.length ? '. Stock sumado: ' + x.hecho.sumado.join(', ') : '') + (x.hecho.caja ? '. Egreso en caja.' : '')); } return x;
          });
        });
      var suma = function () { var t = 0; document.querySelectorAll('#co-it .rp-it').forEach(function (f) { t += (parseFloat(String(f.querySelector('[data-i=c]').value).replace(',', '.')) || 0) * (parseFloat(String(f.querySelector('[data-i=p]').value).replace(/\./g, '').replace(',', '.')) || 0); }); $('co-t').textContent = pesos(t); };
      var linea = function () { var d = document.createElement('div'); d.className = 'rp-it'; d.innerHTML = '<input class="in" data-i="n" list="co-il" placeholder="Producto"><input class="in" data-i="c" inputmode="decimal" placeholder="Cant."><input class="in" data-i="p" inputmode="numeric" placeholder="$ c/u"><button type="button" aria-label="Quitar">×</button>'; d.querySelector('button').onclick = function () { d.remove(); suma(); }; d.oninput = suma; $('co-it').appendChild(d); };
      linea(); linea(); $('co-a').onclick = linea;
      $('co-pd').onchange = function () { $('co-pg').style.display = this.checked ? '' : 'none'; };
    });
  }

  // ── Gustos ──
  function dibGustos(r) {
    var c = $('rp-gustos'), h = '<p class="ayuda">Tocá un gusto para marcarlo sin stock (se ve tachado en tu página). Tocá de nuevo cuando vuelva.</p>';
    h += '<div class="acc"><button class="btn acc" id="gu-n">+ Gusto</button></div>';
    var tipos = {}; r.gustos.forEach(function (g) { (tipos[g.tipo || 'Gustos'] = tipos[g.tipo || 'Gustos'] || []).push(g); });
    h += r.gustos.length ? Object.keys(tipos).map(function (t) { return '<div class="cat">' + e(t) + '</div><div class="rp-chips">' + tipos[t].map(function (g) { return '<button class="rp-g' + (g.hay ? '' : ' no') + '" data-gu="' + e(g.gusto) + '" data-h="' + (g.hay ? 0 : 1) + '">' + e(g.gusto) + (g.hay ? '' : '<i>SIN</i>') + '</button>'; }).join('') + '</div>'; }).join('') :
      '<div class="vacio">Cargá tus gustos (Dulce de leche, Chocolate, Limón…). Los ve el cliente en tu página.</div>';
    c.innerHTML = h;
    c.querySelectorAll('[data-gu]').forEach(function (b) { b.onclick = function () { b.disabled = true; var hay = b.getAttribute('data-h') === '1'; llamar({ accion: 'salon_gustos', op: 'hay', gusto: b.getAttribute('data-gu'), hay: hay }, function (x) { dibGustos(x); tostada(b.getAttribute('data-gu') + (hay ? ': hay' : ': sin stock')); }); }; });
    $('gu-n').onclick = function () {
      abrir('Agregar gusto', '<label class="f" for="gu-g">Gusto</label><input class="in" id="gu-g" maxlength="40" placeholder="Dulce de leche granizado"><label class="f" for="gu-t">Grupo (opcional)</label><input class="in" id="gu-t" maxlength="30" list="gu-tl" placeholder="Cremas, Chocolates, Al agua…"><datalist id="gu-tl">' + Object.keys(tipos).map(function (t) { return '<option value="' + e(t) + '">'; }).join('') + '</datalist>',
        function () { return api({ accion: 'salon_gustos', op: 'agregar', gusto: val('gu-g'), tipo: val('gu-t') }).then(function (x) { if (x.ok) dibGustos(x); return x; }); });
    };
  }

  // ── Estilo ──
  function dibEstilo(r) {
    var est = { tema: r.actual.tema, letra: r.actual.letra, color: r.actual.color };
    var pintar = function () {
      var h = '<p class="ayuda">Elegí cómo se ve tu página y el color del panel. Los cambios se ven en la página en unos minutos.</p><h2>Tema</h2><div class="rp-temas">' +
        '<button class="rp-tema' + (!est.tema ? ' on' : '') + '" data-tm=""><div class="pv" style="background:linear-gradient(135deg,#2B2622,#C8553D)"><b style="background:#fff"></b></div><span>Automático<small>El diseño de tu rubro</small></span></button>' +
        r.temas.map(function (t) { return '<button class="rp-tema' + (est.tema === t.id ? ' on' : '') + '" data-tm="' + t.id + '"><div class="pv" style="background:' + t.hero + '"><b style="background:' + t.acc + '"></b></div><span>' + e(t.nombre) + '<small>' + e(t.desc) + '</small></span></button>'; }).join('') + '</div>' +
        '<h2 style="margin-top:22px">Color principal</h2><div class="rp-col"><button data-cl="" title="El del tema" style="background:conic-gradient(#C8553D,#735F9E,#5F7D66,#C8553D)"' + (!est.color ? ' class="on"' : '') + '></button>' +
        r.acentos.map(function (a) { return '<button data-cl="' + a + '" style="background:' + a + '"' + (est.color === a ? ' class="on"' : '') + '></button>'; }).join('') + '<input type="color" id="es-c" value="' + (est.color || '#C8553D') + '" style="width:40px;height:34px;border:0;background:none;cursor:pointer" title="Otro color"></div>' +
        '<h2 style="margin-top:22px">Letra</h2><div class="dias"><button data-lt=""' + (!est.letra ? ' class="on"' : '') + '>Del tema</button>' + r.letras.map(function (l) { return '<button data-lt="' + l.id + '"' + (est.letra === l.id ? ' class="on"' : '') + '>' + e(l.nombre) + '</button>'; }).join('') + '</div>' +
        '<div class="acc" style="justify-content:flex-start;margin-top:22px"><button class="btn acc" id="es-g">Guardar estilo</button><a class="btn sec" target="_blank" rel="noopener" href="' + e(r.link) + '">Ver mi página</a></div>';
      var c = $('rp-estilo'); c.innerHTML = h;
      c.querySelectorAll('[data-tm]').forEach(function (b) { b.onclick = function () { est.tema = b.getAttribute('data-tm'); pintar(); }; });
      c.querySelectorAll('[data-cl]').forEach(function (b) { b.onclick = function () { est.color = b.getAttribute('data-cl'); pintar(); }; });
      c.querySelectorAll('[data-lt]').forEach(function (b) { b.onclick = function () { est.letra = b.getAttribute('data-lt'); pintar(); }; });
      $('es-c').onchange = function () { est.color = this.value.toUpperCase(); pintar(); };
      $('es-g').onclick = function () { var b = this; b.disabled = true; api({ accion: 'salon_estilo', op: 'guardar', tema: est.tema, letra: est.letra, color: est.color }).then(function (x) { b.disabled = false; if (!x.ok) { tostada(x.error); return; } tostada('Estilo guardado. El panel toma el color la próxima vez que abra.'); try { fetch((window.NL_BORDE || '') + '/_n/refrescar?l=' + encodeURIComponent(RP.slug)); } catch (z) {} }); };
    };
    pintar();
  }

  // ── Avisos al celular (Web Push) ──
  var AV = $('rp-av'), SW = null;
  var b64 = function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; };
  var soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && /nodelico\.com$/.test(location.hostname);
  var marcar = function (on) { if (AV) { AV.classList.toggle('on', !!on); AV.lastChild.textContent = on ? 'Avisos activos' : 'Avisos'; } };
  if (AV && ROL !== 'Cocina' || AV) {
    if (soporta) navigator.serviceWorker.register('/sw.js').then(function (reg) { SW = reg; return reg.pushManager.getSubscription(); }).then(function (s) { if (s) { marcar(true); api({ accion: 'salon_avisos', op: 'estado', endpoint: s.endpoint }).then(function (x) { if (x && x.ok && !x.activo) marcar(false); }); } }).catch(function () {});
    AV.onclick = function () {
      var ios = /iPhone|iPad|iPod/.test(navigator.userAgent), app = window.matchMedia && matchMedia('(display-mode: standalone)').matches;
      if (!soporta) { abrir('Avisos en este equipo', '<p class="meta">' + (ios && !app ? 'En iPhone primero instalá el panel: tocá Compartir y "Agregar a inicio". Después abrilo desde el ícono y activá los avisos.' : 'Este navegador no permite avisos. Probá con Chrome en Android o en la compu.') + '</p>', null); $('m-ok').style.display = 'none'; return; }
      var rolTxt = ROL === 'Cocina' ? 'pedidos nuevos' : ROL === 'Mozo' ? 'llamados de mesa y pedidos de tus mesas' : 'pedidos, reservas y llamados de mesa';
      abrir('Avisos en este equipo', '<p class="meta" style="margin-bottom:10px">Te llega una notificación aunque el panel esté cerrado. Gratis.</p>' +
        (ROL === 'Dueño' || ROL === 'Encargado' ? ['pedidos', 'reservas', 'mesas'].map(function (q) { return '<label class="chk"><input type="checkbox" data-av="' + q + '" checked> ' + { pedidos: 'Pedidos nuevos', reservas: 'Reservas nuevas', mesas: 'Llamados de mesa y pedidos de cuenta' }[q] + '</label>'; }).join('') : '<p>Vas a recibir: ' + rolTxt + '.</p>') +
        (ios && !app ? '<p class="meta" style="margin-top:10px">En iPhone tiene que estar instalado (Compartir › Agregar a inicio) y abierto desde el ícono.</p>' : '') + '<button class="link-x" id="av-x">Desactivar en este equipo</button>',
        function () {
          var que = []; document.querySelectorAll('#m-c [data-av]').forEach(function (i) { if (i.checked) que.push(i.getAttribute('data-av')); });
          return Notification.requestPermission().then(function (p) {
            if (p !== 'granted') return { ok: false, error: 'No diste permiso de notificaciones. Activalo en la configuración del navegador.' };
            return api({ accion: 'salon_avisos' }).then(function (k) {
              if (!k.ok || !k.clave) return { ok: false, error: 'Los avisos todavía no están listos. Probá en un rato.' };
              return (SW ? Promise.resolve(SW) : navigator.serviceWorker.register('/sw.js')).then(function (reg) { SW = reg; return navigator.serviceWorker.ready; }).then(function (reg) {
                return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.clave) }); });
              }).then(function (s) { return api({ accion: 'salon_avisos', op: 'alta', sub: JSON.parse(JSON.stringify(s)), que: que }); }).then(function (x) { if (x.ok) { marcar(true); tostada('Listo. Te mandamos un aviso de prueba.'); } return x; });
            });
          }).catch(function (er) { return { ok: false, error: 'No se pudo activar: ' + (er && er.message || er) }; });
        });
      $('m-ok').textContent = 'Activar avisos';
      $('av-x').onclick = function () { (SW ? SW.pushManager.getSubscription() : Promise.resolve(null)).then(function (s) { if (!s) { $('modal').classList.remove('on'); return; } return api({ accion: 'salon_avisos', op: 'baja', endpoint: s.endpoint }).then(function () { return s.unsubscribe(); }).then(function () { marcar(false); $('modal').classList.remove('on'); tostada('Avisos desactivados en este equipo'); }); }); };
    };
  }
}
