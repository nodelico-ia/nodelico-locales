// Nodelico · Panel Pro para restaurantes: inicio del día, cocina, caja, promociones, costos por plato,
// seña en reservas y puntos de clientes. Se suma a EX_ACCIONES (Extras.gs) y valida el código del panel con exLocal_.
// Las pestañas nuevas de la planilla (Caja, Promociones, Ingredientes, Recetas) se crean solas la primera vez.

var PP_ACCIONES = {
  salon_resumen: function (b) { return ppResumen_(b); },
  salon_caja: function (b) { return ppCaja_(b); },
  salon_pago: function (b) { return ppPago_(b); },
  salon_promos: function (b) { return ppPromos_(b); },
  salon_costos: function (b) { return ppCostos_(b); },
  salon_reservas: function (b) { return ppReservas_(b); },
  salon_clientes: function (b) { return ppClientes_(b); },
  salon_ajustes: function (b) { return ppAjustes_(b); },
  salon_equipo: function (b) { return ppEquipo_(b); },
  salon_historial: function (b) { return ppHistorial_(b); }
};
// Velocidad: en las acciones que solo leen, cada pestaña de la planilla se lee una sola vez por pedido (PP_MEMO).
(function () {
  if (typeof EX_ACCIONES === 'undefined') return;
  Object.keys(PP_ACCIONES).forEach(function (k) {
    var f = PP_ACCIONES[k];
    EX_ACCIONES[k] = function (b) {
      var op = String((b && b.op) || 'ver');
      PP_MEMO = k !== 'salon_pago' && op === 'ver' ? {} : null;
      try { return f(b); } finally { PP_MEMO = null; }
    };
  });
})();
var PP_MEMO = null;
// Igual que nlLeer_ (encabezados en la fila 3, datos desde la 4, salta filas vacías) pero con una sola lectura a la planilla.
// conPrimera: también cuenta filas que solo tienen la primera columna (ej. Códigos de mesa con la mesa libre).
function ppLeer_(ss, hoja, conPrimera) {
  var mk = hoja + (conPrimera ? '|1' : '');
  if (PP_MEMO && PP_MEMO[mk]) return PP_MEMO[mk].slice();
  var sh = ss.getSheetByName(hoja), out = [];
  if (sh) {
    var v = sh.getDataRange().getDisplayValues();
    if (v.length >= 4) {
      var h = v[2], c = h.length;
      for (var i = 3; i < v.length; i++) {
        var vacia = true, o = { row_number: i + 1 };
        for (var j = 0; j < c; j++) { if (!h[j]) continue; o[h[j]] = v[i][j]; if ((j > 0 || conPrimera) && v[i][j] !== '' && v[i][j] !== 'FALSE') vacia = false; }
        if (!vacia) out.push(o);
      }
    }
  }
  if (PP_MEMO) PP_MEMO[mk] = out;
  return out.slice();
}

var PP_TZ = 'America/Argentina/Buenos_Aires';
var PP_PAGOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'];
var PP_DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// ── Ayudas ──
function ppPlata_(v) { return Number(String(v == null ? '' : v).replace(/[^0-9-]/g, '')) || 0; }
function ppCant_(v) { var s = String(v == null ? '' : v).trim().replace(/[^0-9.,-]/g, ''); if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); return Number(s) || 0; }
function ppTxt_(v, n) { return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 120); }
function ppSi_(v) { return v === true || /^(true|s[ií]|1)$/i.test(String(v == null ? '' : v).trim()); }
function ppAhora_() { return Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy HH:mm'); }
function ppHoy_() { return Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy'); }
function ppId_(p) { return p + '-' + Utilities.formatDate(new Date(), PP_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10); }
function ppMismo_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
function ppWa_(v) { var w = String(v || '').replace(/\D/g, '').replace(/^0+/, ''); if (w.length === 10) w = '549' + w; return w; }
// "27/11/2026 13:05", "27/11 13:05", "vie 27/11/2026" → milisegundos (hora de Buenos Aires, UTC-3 fijo).
function ppCuando_(s) {
  var m = String(s || '').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\D+(\d{1,2}):(\d{2}))?/); if (!m) return 0;
  var hoy = new Date(), y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +Utilities.formatDate(hoy, PP_TZ, 'yyyy');
  var t = Date.UTC(y, +m[2] - 1, +m[1], (+m[4] || 0) + 3, +m[5] || 0);
  if (!m[3] && t > hoy.getTime() + 864e5) t = Date.UTC(y - 1, +m[2] - 1, +m[1], (+m[4] || 0) + 3, +m[5] || 0);
  return t;
}
function ppInicioHoy_() { var d = Utilities.formatDate(new Date(), PP_TZ, 'yyyy-MM-dd').split('-'); return Date.UTC(+d[0], +d[1] - 1, +d[2], 3, 0); }
function ppMinutos_(h) { var m = String(h || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : 0; }
function ppHora_(ms) { return Utilities.formatDate(new Date(ms), PP_TZ, 'HH:mm'); }
function ppLock_(f) { var lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } }
function ppCfg_(ss) { var c = {}; ppLeer_(ss, 'Configuración').forEach(function (r) { if (r.Clave) c[r.Clave] = r.Valor; }); return c; }

// Pestaña con encabezados en la fila 3 (como el resto de la planilla). Si no existe la crea; si le faltan columnas, las agrega.
function ppHoja_(ss, nombre, cols, ayuda) {
  var sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    var w = Math.max(cols.length, 6);
    sh.getRange(1, 1, 2, w).setBackground('#2B2622');
    sh.getRange(1, 1).setValue(nombre).setFontWeight('bold').setFontSize(14).setFontColor('#FFFFFF');
    sh.getRange(2, 1).setValue(ayuda || 'La completa el panel del local. También podés editarla acá.').setFontColor('#D8CCBF');
    sh.getRange(3, 1, 1, cols.length).setValues([cols]).setBackground('#C8553D').setFontColor('#FFFFFF').setFontWeight('bold');
    sh.setFrozenRows(3);
    return sh;
  }
  ppCols_(sh, cols);
  return sh;
}
function ppCols_(sh, cols) {
  var ck = 'ppcols_' + sh.getParent().getId() + '_' + sh.getSheetId() + '_' + cols.join('|'), cache = CacheService.getScriptCache();
  if (cache.get(ck)) return;
  ppCols0_(sh, cols);
  cache.put(ck, '1', 21600);
}
function ppCols0_(sh, cols) {
  var c = Math.max(sh.getLastColumn(), 1), h = sh.getRange(3, 1, 1, c).getDisplayValues()[0], ult = 0;
  for (var i = 0; i < h.length; i++) if (String(h[i]).trim()) ult = i + 1;
  var faltan = cols.filter(function (x) { return h.indexOf(x) < 0; });
  if (!faltan.length) return;
  if (ult + faltan.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), ult + faltan.length - sh.getMaxColumns());
  sh.getRange(3, ult + 1, 1, faltan.length).setValues([faltan]).setBackground('#C8553D').setFontColor('#FFFFFF').setFontWeight('bold');
}
function ppBorrarFilas_(sh, filas) { filas.sort(function (a, b) { return b - a; }).forEach(function (n) { sh.deleteRow(n); }); }

// "2 x Muzzarella, 1 x Flan casero" → [{ plato, cant }]
function ppLineas_(txt) {
  var out = [];
  String(txt || '').split(/,|\n| y (?=\d)/).forEach(function (x) {
    var s = x.trim(); if (!s) return;
    var m = s.match(/^(\d+)\s*(?:x\s*)?(.+)$/i);
    out.push({ plato: (m ? m[2] : s).trim(), cant: m ? +m[1] : 1 });
  });
  return out;
}
function ppMenu_(ss) { var m = {}; ppLeer_(ss, 'Menú').forEach(function (r) { var p = String(r.Plato || '').trim(); if (p) m[p.toLowerCase()] = r; }); return m; }

// Pedidos de un período, con el medio de pago resuelto: el del pedido o, en la mesa, el que eligió al pedir la cuenta.
function ppPedidos_(ss, desde, hasta) {
  var cuentas = ppLeer_(ss, 'Mesas').filter(function (r) { return r.ID && /cuenta/i.test(r.Pide || ''); })
    .map(function (r) { return { mesa: ppPlata_(r.Mesa), t: ppCuando_(r['Fecha y hora']), pago: String(r.Pago || '') }; })
    .sort(function (a, b) { return a.t - b.t; });
  return ppLeer_(ss, 'Pedidos').filter(function (r) { return r.ID; }).map(function (r) {
    var t = ppCuando_(r['Fecha y hora']), pago = String(r.Pago || '').trim(), mesa = 0;
    var mm = String(r['Dirección'] || '').match(/^Mesa (\d+)/); if (mm) mesa = +mm[1];
    if (!pago && mesa) { var c = cuentas.filter(function (x) { return x.mesa === mesa && x.t >= t - 6e4 && x.pago; })[0]; if (c) pago = c.pago; }
    return { id: String(r.ID), t: t, hora: t ? ppHora_(t) : '', nombre: String(r.Nombre || ''), wa: String(r.WhatsApp || '').replace(/\D/g, ''),
      pedido: String(r.Pedido || ''), total: ppPlata_(r.Total), tipo: String(r.Entrega || 'Otro') || 'Otro', estado: String(r.Estado || 'Nuevo'),
      pago: PP_PAGOS.indexOf(pago) >= 0 || (typeof DA_PAGO !== 'undefined' && pago === DA_PAGO) ? pago : '', mesa: mesa, cancelado: /cancel/i.test(r.Estado || '') };
  }).filter(function (p) { return p.t >= (desde || 0) && p.t < (hasta || Infinity); });
}

// ── Inicio: el día de un vistazo ──
function ppResumen_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, cfg = c.cfg, d0 = ppInicioHoy_(), ayer = d0 - 864e5;
  var hoy = ppPedidos_(ss, d0).filter(function (p) { return !p.cancelado; });
  var deAyer = ppPedidos_(ss, ayer, d0).filter(function (p) { return !p.cancelado; });
  var total = hoy.reduce(function (s, p) { return s + p.total; }, 0), totAyer = deAyer.reduce(function (s, p) { return s + p.total; }, 0);
  var porHora = {}, porTipo = {}, platos = {};
  hoy.forEach(function (p) {
    var h = +p.hora.slice(0, 2); porHora[h] = (porHora[h] || 0) + p.total; porTipo[p.tipo] = (porTipo[p.tipo] || 0) + 1;
    ppLineas_(p.pedido).forEach(function (l) { platos[l.plato] = (platos[l.plato] || 0) + l.cant; });
  });
  var abiertos = hoy.filter(function (p) { return ['Entregado'].indexOf(p.estado) < 0; });
  var resv = ppLeer_(ss, 'Reservas').filter(function (r) { return r.ID && ppCuando_(r.Fecha) >= d0 - 36e5 && ppCuando_(r.Fecha) < d0 + 864e5 && !/cancel/i.test(r.Estado || ''); });
  var mesas = ppLeer_(ss, 'Códigos de mesa', true).filter(function (r) { return ppPlata_(r.Mesa); });
  var abiertas = mesas.filter(function (r) { return String(r['Código'] || '').replace(/\D/g, ''); }).length;
  var llamados = ppLeer_(ss, 'Mesas').filter(function (r) { return r.ID && r.Estado === 'Pendiente' && ppCuando_(r['Fecha y hora']) >= d0; }).length;
  var opin = ppLeer_(ss, 'Opiniones').filter(function (r) { return r.ID && String(r.Estado || 'Nueva') === 'Nueva'; }).length;
  var sinStock = ppLeer_(ss, 'Menú').filter(function (r) { return String(r.Plato || '').trim() && !ppSi_(r.Disponible); }).map(function (r) { return String(r.Plato).trim(); });
  var caja = ppCajaEstado_(ss);
  var bajos = []; try { bajos = ppIngredientes_(ss).filter(function (i) { return i.bajo; }).map(function (i) { return i.nombre; }); } catch (e) {}
  var promos = ppPromosHoy_(ss).map(function (p) { return p.nombre; });
  var sena = ppSenaCfg_(cfg), senaPend = sena.activa ? resv.filter(function (r) { return ppSenaEstado_(r, sena).falta; }).length : 0;
  return { ok: true, ahora: ppHora_(Date.now()), fecha: Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy'),
    ventas: { total: total, n: hoy.length, ticket: hoy.length ? Math.round(total / hoy.length) : 0, ayer: totAyer, nAyer: deAyer.length, abiertos: abiertos.length,
      porHora: Object.keys(porHora).map(function (h) { return { hora: +h, total: porHora[h] }; }).sort(function (a, b) { return a.hora - b.hora; }), porTipo: porTipo,
      top: Object.keys(platos).map(function (k) { return { plato: k, n: platos[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 5) },
    reservas: { n: resv.length, personas: resv.reduce(function (s, r) { return s + (ppPlata_(r.Personas) || 0); }, 0), senaPendiente: senaPend,
      proximas: resv.map(function (r) { return { hora: String(r.Hora || '').slice(0, 5), nombre: String(r.Nombre || ''), personas: ppPlata_(r.Personas), estado: String(r.Estado || ''), mesa: ppPlata_(r.Mesa) || 0 }; })
        .filter(function (r) { return !/lleg|no vino/i.test(r.estado); }).sort(function (a, b) { return a.hora.localeCompare(b.hora); }).slice(0, 5) },
    mesas: { total: mesas.length, abiertas: abiertas, llamados: llamados },
    opiniones: opin, sinStock: sinStock, bajos: bajos, promos: promos,
    caja: caja.abierta ? { abierta: true, desde: caja.abierta.desde } : { abierta: false } };
}

// ── Caja: apertura, ingresos y egresos, cierre con arqueo ──
var PP_CAJA_COLS = ['ID', 'Fecha y hora', 'Tipo', 'Medio', 'Monto', 'Detalle', 'Esperado', 'Diferencia'];
function ppCajaEstado_(ss) {
  var sh = ss.getSheetByName('Caja'); if (!sh) return { abierta: null, movs: [], cierres: [] };
  var filas = ppLeer_(ss, 'Caja').filter(function (r) { return r.ID; }).map(function (r) {
    return { id: String(r.ID), t: ppCuando_(r['Fecha y hora']), cuando: String(r['Fecha y hora'] || ''), tipo: String(r.Tipo || ''), medio: String(r.Medio || 'Efectivo') || 'Efectivo',
      monto: ppPlata_(r.Monto), detalle: String(r.Detalle || ''), esperado: ppPlata_(r.Esperado), diferencia: String(r.Diferencia || '') === '' ? null : Number(String(r.Diferencia).replace(/[^0-9-]/g, '')) || 0 };
  });
  var ap = null, movs = [];
  filas.forEach(function (f) {
    if (f.tipo === 'Apertura') { ap = { id: f.id, t: f.t, desde: f.cuando, inicial: f.monto }; movs = []; }
    else if (f.tipo === 'Cierre') { ap = null; movs = []; }
    else if (ap && (f.tipo === 'Ingreso' || f.tipo === 'Egreso')) movs.push(f);
  });
  return { abierta: ap, movs: movs, cierres: filas.filter(function (f) { return f.tipo === 'Cierre'; }).reverse().slice(0, 15) };
}
function ppCajaCuenta_(ss, est) {
  var desde = est.abierta ? est.abierta.t : ppInicioHoy_();
  var todos = ppPedidos_(ss, desde), peds = todos.filter(function (p) { return !p.cancelado; }), canc = todos.filter(function (p) { return p.cancelado; });
  var porTipo = {}; peds.forEach(function (p) { var t = porTipo[p.tipo] = porTipo[p.tipo] || { tipo: p.tipo, n: 0, total: 0 }; t.n++; t.total += p.total; });
  var medios = {}; PP_PAGOS.concat(typeof DA_PAGO !== 'undefined' && peds.some(function (p) { return p.pago === DA_PAGO; }) ? [DA_PAGO] : [], ['Sin definir']).forEach(function (m) { medios[m] = { medio: m, total: 0, n: 0 }; });
  peds.forEach(function (p) { var m = medios[p.pago || 'Sin definir']; m.total += p.total; m.n++; });
  var ing = 0, egr = 0, ingEf = 0, egrEf = 0;
  est.movs.forEach(function (m) { if (m.tipo === 'Ingreso') { ing += m.monto; if (m.medio === 'Efectivo') ingEf += m.monto; } else { egr += m.monto; if (m.medio === 'Efectivo') egrEf += m.monto; } });
  var inicial = est.abierta ? est.abierta.inicial : 0;
  return { desde: desde, ventas: peds.reduce(function (s, p) { return s + p.total; }, 0), n: peds.length, medios: Object.keys(medios).map(function (k) { return medios[k]; }),
    ingresos: ing, egresos: egr, inicial: inicial, esperadoEfectivo: inicial + medios.Efectivo.total + ingEf - egrEf,
    porTipo: Object.keys(porTipo).map(function (k) { return porTipo[k]; }).sort(function (a, b) { return b.total - a.total; }),
    cancelados: { n: canc.length, total: canc.reduce(function (s, p) { return s + p.total; }, 0) },
    detalle: todos.slice().sort(function (a, b) { return b.t - a.t; }).slice(0, 300).map(function (p) { return { hora: p.hora, nombre: p.nombre, tipo: p.tipo, mesa: p.mesa, pedido: p.pedido, total: p.total, pago: p.pago || 'Sin definir', cancelado: p.cancelado, estado: p.estado }; }),
    sinPago: ppPedidos_(ss, Math.min(desde, ppInicioHoy_())).filter(function (p) { return !p.cancelado && !p.pago; }).slice(-30).reverse().map(function (p) { return { id: p.id, hora: p.hora, nombre: p.nombre, total: p.total, tipo: p.tipo }; }) };
}
function ppCaja_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  var ver = function () {
    var est = ppCajaEstado_(ss), cu = ppCajaCuenta_(ss, est);
    return { ok: true, abierta: est.abierta, cuenta: cu, movs: est.movs.map(function (m) { return { cuando: m.cuando.replace(/^\d{2}\/\d{2}\/\d{4}\s*/, ''), tipo: m.tipo, medio: m.medio, monto: m.monto, detalle: m.detalle }; }).reverse(),
      cierres: est.cierres.map(function (f) { return { cuando: f.cuando, monto: f.monto, esperado: f.esperado, diferencia: f.diferencia, detalle: f.detalle }; }), pagos: PP_PAGOS };
  };
  if (op === 'ver') return ver();
  return ppLock_(function () {
    var sh = ppHoja_(ss, 'Caja', PP_CAJA_COLS, 'Aperturas, movimientos y cierres de caja. Lo completa el panel.');
    var est = ppCajaEstado_(ss), monto = ppPlata_(b.monto);
    if (op === 'abrir') {
      if (est.abierta) return { ok: false, error: 'La caja ya está abierta desde ' + est.abierta.desde + '.' };
      nlAgregar_(ss, 'Caja', { ID: ppId_('C'), 'Fecha y hora': ppAhora_(), Tipo: 'Apertura', Medio: 'Efectivo', Monto: monto, Detalle: ppTxt_(b.detalle, 120) || 'Cambio inicial' }, 'ID');
      return ver();
    }
    if (op === 'mov') {
      if (!est.abierta) return { ok: false, error: 'Primero abrí la caja.' };
      var tipo = b.tipo === 'Egreso' ? 'Egreso' : 'Ingreso', medio = PP_PAGOS.indexOf(b.medio) >= 0 ? b.medio : 'Efectivo';
      if (!monto) return { ok: false, error: 'Poné el monto.' };
      var det = ppTxt_(b.detalle, 120); if (!det) return { ok: false, error: tipo === 'Egreso' ? '¿En qué se gastó?' : '¿De qué es el ingreso?' };
      nlAgregar_(ss, 'Caja', { ID: ppId_('C'), 'Fecha y hora': ppAhora_(), Tipo: tipo, Medio: medio, Monto: monto, Detalle: det }, 'ID');
      return ver();
    }
    if (op === 'cerrar') {
      if (!est.abierta) return { ok: false, error: 'La caja no está abierta.' };
      if (String(b.monto == null ? '' : b.monto).trim() === '') return { ok: false, error: 'Contá el efectivo y poné cuánto hay.' };
      var cu = ppCajaCuenta_(ss, est), dif = monto - cu.esperadoEfectivo;
      var resumen = cu.medios.filter(function (m) { return m.total; }).map(function (m) { return m.medio + ' $' + m.total; }).join(' · ');
      nlAgregar_(ss, 'Caja', { ID: ppId_('C'), 'Fecha y hora': ppAhora_(), Tipo: 'Cierre', Medio: 'Efectivo', Monto: monto, Esperado: cu.esperadoEfectivo, Diferencia: dif,
        Detalle: ('Ventas $' + cu.ventas + ' en ' + cu.n + ' pedidos' + (resumen ? ' (' + resumen + ')' : '') + (ppTxt_(b.detalle, 80) ? ' · ' + ppTxt_(b.detalle, 80) : '')).slice(0, 300) }, 'ID');
      var r = ver(); r.cerrada = { esperado: cu.esperadoEfectivo, contado: monto, diferencia: dif }; return r;
    }
    return { ok: false, error: 'Acción desconocida.' };
  });
}
function ppPago_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  if (PP_PAGOS.indexOf(b.pago) < 0) return { ok: false, error: 'Elegí el medio de pago.' };
  var ok = ppLock_(function () { return nlActualizar_(c.ss, 'Pedidos', 'ID', { ID: String(b.id || ''), Pago: b.pago }, false); });
  return ok ? { ok: true } : { ok: false, error: 'No encontré ese pedido.' };
}

// ── Promociones: 2x1, segunda unidad, descuento y combo ──
var PP_PROMO_COLS = ['Nombre', 'Tipo', 'Platos', 'Precio', 'Porcentaje', 'Días', 'Activa'];
var PP_PROMO_TIPOS = ['2x1', 'Segunda unidad', 'Descuento', 'Combo'];
function ppPromosTodas_(ss) {
  return ppLeer_(ss, 'Promociones').filter(function (r) { return String(r.Nombre || '').trim(); }).map(function (r) {
    var tipo = PP_PROMO_TIPOS.filter(function (t) { return ppMismo_(t, r.Tipo); })[0] || '2x1';
    var dias = String(r['Días'] || '').trim();
    return { nombre: String(r.Nombre).trim(), tipo: tipo, platos: String(r.Platos || '').split(/\s*[+,;]\s*/).map(function (s) { return s.trim(); }).filter(Boolean),
      precio: ppPlata_(r.Precio), pct: Math.max(0, Math.min(100, ppPlata_(r.Porcentaje))), dias: dias && !/todos/i.test(dias) ? dias : 'Todos', activa: ppSi_(r.Activa), fila: r.row_number };
  });
}
function ppPromoHoy_(p) {
  if (!p.activa) return false;
  if (p.dias === 'Todos') return true;
  var hoy = PP_DIAS[+Utilities.formatDate(new Date(), PP_TZ, 'u') % 7];
  var nd = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 2); };
  return p.dias.split(/[\s,;y]+/).some(function (d) { return d && nd(d) === nd(hoy); });
}
function ppPromosHoy_(ss) { if (!ss.getSheetByName('Promociones')) return []; return ppPromosTodas_(ss).filter(ppPromoHoy_); }
// Aplica las promos de hoy a una lista [{ plato, cant, precio }]. Combos primero, después 2x1 / segunda unidad y al final descuentos.
// Cada unidad se usa en una sola promo. Devuelve { descuento, detalle: [{ promo, monto }] }.
function ppAplicar_(promos, lineas) {
  var uds = {}, precio = {}, det = [], total = 0;
  lineas.forEach(function (l) { var k = l.plato.toLowerCase(); uds[k] = (uds[k] || 0) + l.cant; precio[k] = l.precio; });
  var orden = { Combo: 0, '2x1': 1, 'Segunda unidad': 1, Descuento: 2 };
  promos.slice().sort(function (a, b) { return orden[a.tipo] - orden[b.tipo]; }).forEach(function (p) {
    var ks = p.platos.map(function (s) { return s.toLowerCase(); }), m = 0;
    if (p.tipo === 'Combo') {
      if (!ks.length || !p.precio) return;
      var necesita = {}; ks.forEach(function (k) { necesita[k] = (necesita[k] || 0) + 1; });
      var veces = Math.min.apply(null, Object.keys(necesita).map(function (k) { return Math.floor((uds[k] || 0) / necesita[k]); }));
      if (!veces || !isFinite(veces)) return;
      var suelto = Object.keys(necesita).reduce(function (s, k) { return s + (precio[k] || 0) * necesita[k]; }, 0);
      if (suelto <= p.precio) return;
      Object.keys(necesita).forEach(function (k) { uds[k] -= necesita[k] * veces; });
      m = (suelto - p.precio) * veces;
    } else if (p.tipo === '2x1' || p.tipo === 'Segunda unidad') {
      var pct = p.tipo === '2x1' ? 100 : p.pct; if (!pct) return;
      (ks.length ? ks : Object.keys(uds)).forEach(function (k) {
        var pares = Math.floor((uds[k] || 0) / 2); if (!pares || !precio[k]) return;
        m += Math.round(precio[k] * pct / 100) * pares; uds[k] -= pares * 2;
      });
    } else if (p.tipo === 'Descuento') {
      if (!p.pct) return;
      (ks.length ? ks : Object.keys(uds)).forEach(function (k) { if (!uds[k] || !precio[k]) return; m += Math.round(precio[k] * uds[k] * p.pct / 100); uds[k] = 0; });
    }
    if (m > 0) { det.push({ promo: p.nombre, monto: m }); total += m; }
  });
  return { descuento: total, detalle: det };
}
// Para los pedidos (mesa, panel y WhatsApp): recibe el texto "2 x Plato, ..." y devuelve el descuento de hoy.
function ppDescuento_(ss, pedidoTxt) {
  try {
    var promos = ppPromosHoy_(ss); if (!promos.length) return { descuento: 0, detalle: [], texto: '' };
    var menu = ppMenu_(ss), lineas = ppLineas_(pedidoTxt).map(function (l) { var r = menu[l.plato.toLowerCase()]; return { plato: r ? String(r.Plato).trim() : l.plato, cant: l.cant, precio: r ? ppPlata_(r.Precio) : 0 }; });
    var a = ppAplicar_(promos, lineas);
    a.texto = a.detalle.map(function (d) { return 'Promo ' + d.promo + ' −$' + String(d.monto).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }).join(' · ');
    return a;
  } catch (e) { console.log('Promos: ' + e); return { descuento: 0, detalle: [], texto: '' }; }
}
// Lo llama nlManejarSinError_ antes de guardar un pedido de la mesa o del panel.
function ppPromoFila_(ss, r) {
  if (!r || !r.fila || !r.fila.Pedido) return;
  var d = ppDescuento_(ss, r.fila.Pedido); if (!d.descuento) return;
  r.fila.Total = Math.max(0, ppPlata_(r.fila.Total) - d.descuento);
  r.fila.Notas = ((r.fila.Notas ? r.fila.Notas + ' · ' : '') + d.texto).slice(0, 300);
  if (r.resp) { r.resp.total = r.fila.Total; r.resp.promo = d.texto; }
  if (r.aviso) r.aviso += ' · ' + d.texto;
}
function ppPromos_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  var ver = function () {
    var carta = Object.keys(ppMenu_(ss)).map(function (k) { return k; });
    var menu = ppMenu_(ss);
    return { ok: true, tipos: PP_PROMO_TIPOS, platos: carta.map(function (k) { return String(menu[k].Plato).trim(); }),
      promos: ss.getSheetByName('Promociones') ? ppPromosTodas_(ss).map(function (p) { var o = Object.assign({}, p); o.hoy = ppPromoHoy_(p); delete o.fila; return o; }) : [] };
  };
  if (op === 'ver') return ver();
  return ppLock_(function () {
    var sh = ppHoja_(ss, 'Promociones', PP_PROMO_COLS, 'Promos de la carta. Tipo: 2x1, Segunda unidad, Descuento o Combo. Días: Todos o Lun, Mar…');
    var todas = ppPromosTodas_(ss), orig = ppTxt_(b.original, 60), fila = orig ? todas.filter(function (p) { return ppMismo_(p.nombre, orig); })[0] : null;
    if (orig && !fila) return { ok: false, error: 'Esa promo ya no está. Actualizá la pantalla.' };
    if (op === 'borrar') { if (fila) sh.deleteRow(fila.fila); return ver(); }
    if (op === 'activar') { if (!fila) return { ok: false, error: 'Falta la promo.' }; nlEscribirFila_(sh, nlEncabezados_(sh), fila.fila, { Activa: b.activa ? 'Sí' : 'No' }); return ver(); }
    if (op !== 'guardar') return { ok: false, error: 'Acción desconocida.' };
    var nombre = ppTxt_(b.nombre, 60); if (!nombre) return { ok: false, error: 'Poné un nombre para la promo.' };
    if (todas.some(function (p) { return ppMismo_(p.nombre, nombre) && (!fila || p.fila !== fila.fila); })) return { ok: false, error: 'Ya hay una promo con ese nombre.' };
    var tipo = PP_PROMO_TIPOS.indexOf(b.tipo) >= 0 ? b.tipo : '2x1';
    var menu = ppMenu_(ss), platos = (Array.isArray(b.platos) ? b.platos : String(b.platos || '').split(/\s*[+,;]\s*/)).map(function (s) { var r = menu[String(s).trim().toLowerCase()]; return r ? String(r.Plato).trim() : ''; }).filter(Boolean);
    var pct = Math.max(0, Math.min(100, ppPlata_(b.pct))), precio = ppPlata_(b.precio);
    if (tipo === 'Combo' && platos.length < 2) return { ok: false, error: 'Un combo lleva al menos 2 platos.' };
    if (tipo === 'Combo' && !precio) return { ok: false, error: 'Poné el precio del combo.' };
    if ((tipo === 'Segunda unidad' || tipo === 'Descuento') && !pct) return { ok: false, error: 'Poné el porcentaje de descuento.' };
    if (tipo === '2x1' && !platos.length) return { ok: false, error: 'Elegí a qué platos se aplica el 2x1.' };
    var dias = Array.isArray(b.dias) && b.dias.length && b.dias.length < 7 ? b.dias.filter(function (d) { return PP_DIAS.indexOf(d) >= 0; }).join(', ') : 'Todos';
    var obj = { Nombre: nombre, Tipo: tipo, Platos: platos.join(tipo === 'Combo' ? ' + ' : ', '), Precio: tipo === 'Combo' ? precio : '', Porcentaje: tipo === 'Segunda unidad' || tipo === 'Descuento' ? pct : '', 'Días': dias, Activa: b.activa === false ? 'No' : 'Sí' };
    if (fila) nlEscribirFila_(sh, nlEncabezados_(sh), fila.fila, obj); else nlAgregar_(ss, 'Promociones', obj, 'Nombre');
    return ver();
  });
}

// ── Costos: ingredientes con stock y receta de cada plato ──
var PP_ING_COLS = ['Ingrediente', 'Unidad', 'Costo por unidad', 'Stock', 'Mínimo', 'Contado el'];
var PP_REC_COLS = ['Plato', 'Ingrediente', 'Cantidad'];
function ppIngredientes_(ss, peds) {
  if (!ss.getSheetByName('Ingredientes')) return [];
  var ings = ppLeer_(ss, 'Ingredientes').filter(function (r) { return String(r.Ingrediente || '').trim(); });
  var rec = ss.getSheetByName('Recetas') ? ppLeer_(ss, 'Recetas').filter(function (r) { return String(r.Plato || '').trim() && String(r.Ingrediente || '').trim(); }) : [];
  var porPlato = {}; rec.forEach(function (r) { var k = String(r.Plato).trim().toLowerCase(); (porPlato[k] = porPlato[k] || []).push({ ing: String(r.Ingrediente).trim().toLowerCase(), cant: ppCant_(r.Cantidad) }); });
  var pedidos = peds || ppPedidos_(ss, Date.now() - 120 * 864e5).filter(function (p) { return !p.cancelado; });
  return ings.map(function (r) {
    var nombre = String(r.Ingrediente).trim(), k = nombre.toLowerCase(), desde = ppCuando_(r['Contado el']), uso = 0;
    pedidos.forEach(function (p) {
      if (desde && p.t < desde) return;
      ppLineas_(p.pedido).forEach(function (l) { (porPlato[l.plato.toLowerCase()] || []).forEach(function (x) { if (x.ing === k) uso += x.cant * l.cant; }); });
    });
    var stock = ppCant_(r.Stock), actual = Math.round((stock - uso) * 100) / 100, min = ppCant_(r['Mínimo']);
    return { nombre: nombre, unidad: String(r.Unidad || ''), costo: ppCant_(r['Costo por unidad']), stock: stock, usado: Math.round(uso * 100) / 100, actual: actual, minimo: min,
      contado: String(r['Contado el'] || ''), bajo: String(r.Stock || '').trim() !== '' && actual <= min, fila: r.row_number };
  });
}
function ppCostos_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  var ver = function () {
    var ings = ppIngredientes_(ss), costo = {}; ings.forEach(function (i) { costo[i.nombre.toLowerCase()] = i; });
    var rec = ss.getSheetByName('Recetas') ? ppLeer_(ss, 'Recetas').filter(function (r) { return String(r.Plato || '').trim() && String(r.Ingrediente || '').trim(); }) : [];
    var porPlato = {}; rec.forEach(function (r) { var k = String(r.Plato).trim().toLowerCase(); (porPlato[k] = porPlato[k] || []).push({ ing: String(r.Ingrediente).trim(), cant: ppCant_(r.Cantidad) }); });
    var menu = ppMenu_(ss);
    var platos = Object.keys(menu).map(function (k) {
      var r = menu[k], items = porPlato[k] || [], cst = 0, falta = [];
      items.forEach(function (x) { var i = costo[x.ing.toLowerCase()]; if (i) cst += i.costo * x.cant; else falta.push(x.ing); });
      var precio = ppPlata_(r.Precio);
      return { plato: String(r.Plato).trim(), cat: String(r['Categoría'] || ''), precio: precio, costo: Math.round(cst), margen: items.length && precio ? Math.round((precio - cst) / precio * 100) : null,
        ganancia: items.length ? Math.round(precio - cst) : null, receta: items, falta: falta };
    });
    return { ok: true, ingredientes: ings.map(function (i) { var o = Object.assign({}, i); delete o.fila; return o; }), platos: platos };
  };
  if (op === 'ver') return ver();
  return ppLock_(function () {
    var shI = ppHoja_(ss, 'Ingredientes', PP_ING_COLS, 'Ingredientes con su costo. Stock: lo que contaste; el panel descuenta lo que se vende desde ese día.');
    var shR = ppHoja_(ss, 'Recetas', PP_REC_COLS, 'Qué lleva cada plato. La cantidad va en la unidad del ingrediente (kg, unidad, litro…).');
    var ings = ppIngredientes_(ss);
    if (op === 'ing_guardar') {
      var orig = ppTxt_(b.original, 60), fila = orig ? ings.filter(function (i) { return ppMismo_(i.nombre, orig); })[0] : null;
      var nombre = ppTxt_(b.nombre, 60); if (!nombre) return { ok: false, error: 'Poné el nombre del ingrediente.' };
      if (ings.some(function (i) { return ppMismo_(i.nombre, nombre) && (!fila || i.fila !== fila.fila); })) return { ok: false, error: 'Ya hay un ingrediente con ese nombre.' };
      var obj = { Ingrediente: nombre, Unidad: ppTxt_(b.unidad, 20) || 'unidad', 'Costo por unidad': ppCant_(b.costo), 'Mínimo': String(b.minimo || '').trim() === '' ? '' : ppCant_(b.minimo) };
      var st = String(b.stock == null ? '' : b.stock).trim();
      if (st !== '' && (!fila || ppCant_(st) !== fila.actual)) { obj.Stock = ppCant_(st); obj['Contado el'] = ppAhora_(); }
      if (fila) nlEscribirFila_(shI, nlEncabezados_(shI), fila.fila, obj); else nlAgregar_(ss, 'Ingredientes', obj, 'Ingrediente');
      if (fila && !ppMismo_(fila.nombre, nombre)) ppLeer_(ss, 'Recetas').forEach(function (r) { if (ppMismo_(r.Ingrediente, fila.nombre)) nlEscribirFila_(shR, nlEncabezados_(shR), r.row_number, { Ingrediente: nombre }); });
      return ver();
    }
    if (op === 'ing_borrar') {
      var f = ings.filter(function (i) { return ppMismo_(i.nombre, b.original); })[0]; if (!f) return { ok: false, error: 'No encontré ese ingrediente.' };
      if (ppLeer_(ss, 'Recetas').some(function (r) { return ppMismo_(r.Ingrediente, f.nombre); })) return { ok: false, error: 'Ese ingrediente está en alguna receta. Sacalo de las recetas primero.' };
      shI.deleteRow(f.fila); return ver();
    }
    if (op === 'receta_guardar') {
      var menu = ppMenu_(ss), p = menu[String(b.plato || '').trim().toLowerCase()]; if (!p) return { ok: false, error: 'Ese plato no está en la carta.' };
      var plato = String(p.Plato).trim(), nombres = {}; ings.forEach(function (i) { nombres[i.nombre.toLowerCase()] = i.nombre; });
      var items = (Array.isArray(b.items) ? b.items : []).slice(0, 30).map(function (x) { return { ing: nombres[String(x.ing || '').trim().toLowerCase()], cant: ppCant_(x.cant) }; }).filter(function (x) { return x.ing && x.cant > 0; });
      ppBorrarFilas_(shR, ppLeer_(ss, 'Recetas').filter(function (r) { return ppMismo_(r.Plato, plato); }).map(function (r) { return r.row_number; }));
      items.forEach(function (x) { nlAgregar_(ss, 'Recetas', { Plato: plato, Ingrediente: x.ing, Cantidad: x.cant }, 'Plato'); });
      return ver();
    }
    return { ok: false, error: 'Acción desconocida.' };
  });
}

// ── Reservas por día, con seña ──
function ppSenaCfg_(cfg) {
  var monto = ppPlata_(cfg.sena_por_persona), desde = ppPlata_(cfg.sena_desde_personas) || 1;
  return { activa: ppSi_(cfg.sena_activa) && monto > 0, monto: monto, desde: desde, link: String(cfg.sena_link || '').trim(), alias: String(cfg.alias_pago || '').trim() };
}
function ppSenaEstado_(r, s) {
  var v = String(r['Seña'] || '').trim(), pers = ppPlata_(r.Personas);
  if (/pagad/i.test(v)) return { estado: 'Pagada', falta: false, monto: s.monto * pers };
  if (/no hace|sin se/i.test(v)) return { estado: 'Sin seña', falta: false, monto: 0 };
  if (!s.activa || pers < s.desde) return { estado: '', falta: false, monto: 0 };
  return { estado: 'Pendiente', falta: true, monto: s.monto * pers };
}
function ppReservas_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, s = ppSenaCfg_(c.cfg), op = String(b.op || 'ver');
  if (op === 'sena') {
    var est = { Pagada: 'Pagada', 'Sin seña': 'No hace falta', Pendiente: '' }[b.estado];
    if (est === undefined) return { ok: false, error: 'Estado de seña no válido.' };
    var ok = ppLock_(function () { ppCols_(ss.getSheetByName('Reservas'), ['Seña']); return nlActualizar_(ss, 'Reservas', 'ID', { ID: String(b.id || ''), 'Seña': est }, false); });
    if (!ok) return { ok: false, error: 'No encontré esa reserva.' };
  }
  var numMesas = ppLeer_(ss, 'Códigos de mesa', true).map(function (r) { return ppPlata_(r.Mesa); }).filter(Boolean)
    .filter(function (m, i, a) { return a.indexOf(m) === i; }).sort(function (a, b) { return a - b; });
  if (op === 'mesa') {
    var m = String(b.mesa || '').replace(/\D/g, '');
    if (m && numMesas.indexOf(+m) < 0) return { ok: false, error: 'Esa mesa no existe en Códigos de mesa.' };
    var okm = ppLock_(function () { ppCols_(ss.getSheetByName('Reservas'), ['Mesa']); return nlActualizar_(ss, 'Reservas', 'ID', { ID: String(b.id || ''), Mesa: m }, false); });
    if (!okm) return { ok: false, error: 'No encontré esa reserva.' };
  }
  var d0 = ppInicioHoy_(), off = Math.max(-30, Math.min(60, parseInt(b.dia, 10) || 0)), desde = d0 + off * 864e5;
  var lista = ppLeer_(ss, 'Reservas').filter(function (r) { var t = ppCuando_(r.Fecha); return r.ID && t >= desde - 36e5 && t < desde + 864e5 - 36e5 && !/cancel/i.test(r.Estado || ''); })
    .map(function (r) { var se = ppSenaEstado_(r, s); return { id: String(r.ID), hora: String(r.Hora || '').slice(0, 5), nombre: String(r.Nombre || ''), personas: ppPlata_(r.Personas), sector: String(r.Sector || ''),
      ocasion: String(r['Ocasión'] || ''), estado: String(r.Estado || 'Pendiente'), notas: String(r.Notas || ''), wa: String(r.WhatsApp || '').replace(/\D/g, ''), origen: String(r.Origen || ''), sena: se.estado, senaMonto: se.monto,
      mesa: ppPlata_(r.Mesa) || 0, t: ppCuando_(r.Fecha) + ppMinutos_(r.Hora) * 6e4 }; })
    .sort(function (a, b) { return a.hora.localeCompare(b.hora); });
  // Misma mesa con menos de 2 horas de diferencia: se avisa en el panel.
  lista.forEach(function (x) { x.choca = !!x.mesa && !/lleg|no vino/i.test(x.estado) && lista.some(function (y) { return y !== x && y.mesa === x.mesa && !/lleg|no vino/i.test(y.estado) && Math.abs(y.t - x.t) < 2 * 36e5; }); });
  var semana = [];
  for (var i = 0; i < 7; i++) semana.push({ dia: i, etiqueta: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : PP_DIAS[new Date(d0 + i * 864e5 - 3 * 36e5).getUTCDay()] + ' ' + Utilities.formatDate(new Date(d0 + i * 864e5), PP_TZ, 'dd/MM') });
  return { ok: true, dia: off, fecha: Utilities.formatDate(new Date(desde), PP_TZ, 'dd/MM/yyyy'), reservas: lista, semana: semana, sena: s, mesas: numMesas,
    resumen: { n: lista.length, personas: lista.reduce(function (a, r) { return a + r.personas; }, 0), pendientes: lista.filter(function (r) { return r.estado === 'Pendiente'; }).length, senas: lista.filter(function (r) { return r.sena === 'Pendiente'; }).length } };
}
// Para el bot y el panel: si la reserva necesita seña, cuánto es y cómo pagarla.
function ppSenaReserva_(cfg, personas) {
  var s = ppSenaCfg_(cfg); if (!s.activa || personas < s.desde) return null;
  return { monto: s.monto * personas, link: s.link, alias: s.alias };
}

// ── Clientes y puntos ──
function ppPuntosCfg_(cfg) { return { activa: ppSi_(cfg.puntos_activa), cada: ppPlata_(cfg.puntos_cada) || 1000, canje: ppPlata_(cfg.puntos_canje) || 100, premio: String(cfg.puntos_premio || '').trim() }; }
function ppClientes_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, pc = ppPuntosCfg_(c.cfg), op = String(b.op || 'ver');
  var gasto = {};
  ppPedidos_(ss, 0).forEach(function (p) { if (!p.wa || p.cancelado || p.estado !== 'Entregado') return; var g = gasto[p.wa] = gasto[p.wa] || { total: 0, n: 0, ult: 0 }; g.total += p.total; g.n++; g.ult = Math.max(g.ult, p.t); });
  var lista = ppLeer_(ss, 'Clientes').filter(function (r) { return String(r.WhatsApp || '').replace(/\D/g, ''); }).map(function (r) {
    var wa = String(r.WhatsApp).replace(/\D/g, ''), g = gasto[wa] || { total: 0, n: 0, ult: 0 }, canj = ppPlata_(r['Puntos canjeados']);
    var ganados = Math.floor(g.total / pc.cada);
    return { nombre: String(r.Nombre || ''), wa: wa, visitas: ppPlata_(r.Visitas), primer: String(r['Primer contacto'] || ''), gastado: g.total, pedidos: g.n,
      ultimo: g.ult ? Utilities.formatDate(new Date(g.ult), PP_TZ, 'dd/MM/yyyy') : '', puntos: Math.max(0, ganados - canj), canjeados: canj, baja: /baja|no/i.test(String(r.Consentimiento || r['Acepta mensajes'] || '')) };
  });
  if (op === 'canjear') {
    if (!pc.activa) return { ok: false, error: 'Los puntos no están activos. Prendelos en Ajustes.' };
    var cl = lista.filter(function (x) { return x.wa === String(b.wa || '').replace(/\D/g, ''); })[0];
    if (!cl) return { ok: false, error: 'No encontré ese cliente.' };
    if (cl.puntos < pc.canje) return { ok: false, error: 'Le faltan ' + (pc.canje - cl.puntos) + ' puntos para el premio.' };
    ppLock_(function () { ppCols_(ss.getSheetByName('Clientes'), ['Puntos canjeados']); nlActualizar_(ss, 'Clientes', 'WhatsApp', { WhatsApp: cl.wa, 'Puntos canjeados': cl.canjeados + pc.canje }, false); });
    cl.canjeados += pc.canje; cl.puntos -= pc.canje;
  }
  lista.sort(function (a, b) { return b.gastado - a.gastado || b.visitas - a.visitas; });
  var d30 = Date.now() - 30 * 864e5;
  return { ok: true, puntos: pc, clientes: lista.slice(0, 300), resumen: { total: lista.length, conPedidos: lista.filter(function (x) { return x.pedidos; }).length,
    paraCanjear: pc.activa ? lista.filter(function (x) { return x.puntos >= pc.canje; }).length : 0, inactivos: lista.filter(function (x) { return x.ultimo && ppCuando_(x.ultimo) < d30; }).length } };
}

// ── Ajustes del panel: seña, puntos y datos de cobro ──
var PP_AJUSTES = ['sena_activa', 'sena_por_persona', 'sena_desde_personas', 'sena_link', 'alias_pago', 'puntos_activa', 'puntos_cada', 'puntos_canje', 'puntos_premio',
  'envio_base', 'envio_por_km', 'envio_km_max', 'mp_cobro', 'meta_pixel_id', 'google_analytics_id'];
function ppAjustes_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  if (String(b.op || 'ver') === 'guardar') {
    var v = b.valores || {};
    if (v.sena_link && !/^https:\/\//i.test(String(v.sena_link).trim())) return { ok: false, error: 'El link de pago tiene que empezar con https://' };
    ppLock_(function () {
      PP_AJUSTES.forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(v, k)) return;
        var x = /_activa$|^mp_cobro$/.test(k) ? (v[k] ? 'Sí' : 'No') : /link/.test(k) ? String(v[k] || '').trim().slice(0, 300) : ppTxt_(v[k], 120);
        if (/(por_persona|desde|cada|canje)$|^envio_(base|por_km)$/.test(k)) x = String(ppPlata_(x) || '');
        if (k === 'envio_km_max') x = String(x).replace(/[^0-9.,]/g, '').slice(0, 6);
        if (k === 'meta_pixel_id') x = String(x).replace(/\D/g, '').slice(0, 20);
        if (k === 'google_analytics_id') x = String(x).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
        nlActualizar_(c.ss, 'Configuración', 'Clave', { Clave: k, Valor: x }, true);
      });
    });
    c.cfg = ppCfg_(c.ss);
  }
  var o = {}; PP_AJUSTES.forEach(function (k) { o[k] = c.cfg[k] == null ? '' : String(c.cfg[k]); });
  return { ok: true, valores: o };
}

// ── Página pública: franja "Promos de hoy" arriba de la carta ──
function ppDescPromo_(p) {
  var pl = p.platos.join(', ') || 'toda la carta';
  if (p.tipo === 'Combo') return p.platos.join(' + ') + ' a $' + String(p.precio).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (p.tipo === '2x1') return '2x1 en ' + pl;
  if (p.tipo === 'Segunda unidad') return p.pct + '% off en la segunda unidad de ' + pl;
  return p.pct + '% off en ' + pl;
}
function ppPaginaPromos_(html, ss) {
  try {
    var ps = ppPromosHoy_(ss); if (!ps.length) return html;
    var a = html.indexOf('<div id="v-menu" class="vista">'); if (a < 0) return html;
    var t = html.indexOf('<div class="top">', a); if (t < 0) return html;
    var b = html.indexOf('</div>', t); if (b < 0) return html; b += 6;
    var e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var band = '<div class="pp-promos" style="margin:4px 0 18px;padding:12px 14px;border-radius:14px;background:rgba(200,85,61,.10);border:1px solid rgba(200,85,61,.28);color:inherit">' +
      '<b style="display:block;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#C8553D;margin-bottom:6px">Promos de hoy</b>' +
      ps.map(function (p) { return '<div style="font-size:14.5px;padding:2px 0"><b>' + e(p.nombre) + '</b> · ' + e(ppDescPromo_(p)) + '</div>'; }).join('') +
      '<div style="font-size:12px;opacity:.7;margin-top:4px">El descuento se aplica solo en el pedido.</div></div>';
    return html.slice(0, b) + band + html.slice(b);
  } catch (err) { console.log('Promos en la página: ' + err); return html; }
}

// ── Equipo y accesos: cada persona tiene su propio link con un rol ──
// Dueño: todo. Encargado: la operación del día y lo que el dueño le habilite (Permisos).
// Mozo: mesas y pedidos de mesa. Cocina: solo la pantalla de cocina.
// El link principal (codigo_salon de Configuración) sigue siendo de dueño. Cada cambio queda en la pestaña Historial.
var PP_ROL = null, PP_DENTRO = false;
var PP_ROLES = ['Dueño', 'Encargado', 'Mozo', 'Cocina'];
var PP_EQ_COLS = ['Nombre', 'Rol', 'Código', 'Activo', 'Creado', 'Permisos'];
var PP_PERMISOS = [
  ['reservas', 'Reservas', 'Ver y cargar reservas, mesa y seña'],
  ['caja', 'Caja', 'Abrir y cerrar caja, movimientos y medios de pago'],
  ['carta', 'Cambiar la carta', 'Agregar y editar platos, precios y fotos'],
  ['promos', 'Cambiar promos', 'Crear, editar, prender y apagar promociones'],
  ['clientes', 'Clientes y puntos', 'Ver clientes y canjear puntos'],
  ['opiniones', 'Opiniones', 'Ver y responder opiniones'],
  ['numeros', 'Números', 'Ventas de los últimos días'],
  ['costos', 'Costos', 'Ingredientes, recetas y margen por plato'],
  ['horarios', 'Horarios', 'Cambiar horarios y fechas especiales'],
  ['ajustes', 'Ajustes', 'Seña, puntos y pantallas (no el equipo)']
];
var PP_PERM_ENC = ['reservas', 'caja', 'carta', 'promos', 'clientes', 'opiniones'];
var PP_HIST_COLS = ['Fecha y hora', 'Quién', 'Rol', 'Qué', 'Detalle'];
function ppRolNorm_(r) {
  r = String(r || '').toLowerCase();
  if (/encarg/.test(r)) return 'Encargado';
  if (/cocin/.test(r)) return 'Cocina';
  if (/due|admin|todo/.test(r)) return 'Dueño';
  return 'Mozo';
}
function ppPerms_(rol, txt) {
  if (rol !== 'Encargado') return [];
  var t = String(txt || '').trim();
  if (!t) return PP_PERM_ENC.slice();
  if (/^ninguno$/i.test(t)) return [];
  var ok = PP_PERMISOS.map(function (p) { return p[0]; });
  return t.split(/[,;\s]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return ok.indexOf(x) >= 0; });
}
function ppCodigo_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function ppEquipoDatos_(slug) {
  var cache = CacheService.getScriptCache(), ck = 'pp_eq2_' + slug, c = cache.get(ck);
  if (c) return JSON.parse(c);
  var L = nlLocales_()[slug]; if (!L) return null;
  var ss = SpreadsheetApp.openById(L.sheet), cfg = ppCfg_(ss);
  var eq = ss.getSheetByName('Equipo') ? ppLeer_(ss, 'Equipo').filter(function (r) { return String(r['Código'] || '').trim(); }).map(function (r) {
    var rol = ppRolNorm_(r.Rol);
    return { n: String(r.Nombre || '').trim(), rol: rol, k: String(r['Código']).trim(), activo: !/^(no|false)$/i.test(String(r.Activo || '').trim()), perms: ppPerms_(rol, r.Permisos) };
  }) : [];
  var d = { master: String(cfg.codigo_salon || '').trim(), eq: eq, sheet: L.sheet };
  cache.put(ck, JSON.stringify(d), 120);
  return d;
}
// Solo lectura: no cambia nada en la planilla (no va al historial).
function ppEsLectura_(b) {
  var a = String(b.accion || ''), op = String(b.op || 'ver');
  if (['salon_datos', 'salon_resumen', 'salon_numeros', 'salon_historial'].indexOf(a) >= 0) return true;
  if (typeof RP_ACC !== 'undefined' && RP_ACC[a]) return op === 'ver' || (a === 'salon_avisos' && op === 'estado');
  if (a === 'salon_plato' && op === 'listas') return true;
  if (['salon_horario', 'salon_caja', 'salon_promos', 'salon_costos', 'salon_reservas', 'salon_clientes', 'salon_ajustes', 'salon_equipo'].indexOf(a) >= 0) return op === 'ver';
  return false;
}
function ppPuede_(p, b) {
  var rol = p.rol, a = String(b.accion || ''), op = String(b.op || 'ver'), tiene = function (x) { return (p.perms || []).indexOf(x) >= 0; };
  var rpx = typeof rpPuede_ === 'function' ? rpPuede_(p, b) : null; if (rpx !== null) return rpx;
  if (rol === 'Dueño') return true;
  if (rol === 'Encargado') {
    if (a === 'salon_equipo' || a === 'salon_historial') return false;
    if (a === 'salon_caja' || a === 'salon_pago') return tiene('caja');
    if (a === 'salon_numeros') return tiene('numeros');
    if (a === 'salon_costos') return tiene('costos');
    if (a === 'salon_clientes') return tiene('clientes');
    if (a === 'salon_ajustes') return tiene('ajustes');
    if (a === 'salon_plato' || a === 'salon_foto') return tiene('carta');
    if (a === 'salon_promos') return op === 'ver' || tiene('promos');
    if (a === 'salon_horario') return op === 'ver' || tiene('horarios');
    if (a === 'salon_reservas' || a === 'salon_reserva') return tiene('reservas');
    if (a === 'salon_datos' && b.parte === 'reservas') return tiene('reservas');
    if (a === 'salon_datos' && b.parte === 'opiniones') return tiene('opiniones');
    if (a === 'salon_estado' && b.hoja === 'Reservas') return tiene('reservas');
    if (a === 'salon_estado' && b.hoja === 'Opiniones') return tiene('opiniones');
    return true; // resumen, pedidos, cocina, mesas, stock, pedidos manuales
  }
  if (rol === 'Mozo') {
    if (a === 'salon_datos') return ['', 'mesas', 'carta'].indexOf(String(b.parte || '')) >= 0;
    if (a === 'salon_estado') return b.hoja === 'Mesas' || b.hoja === 'Pedidos';
    if (a === 'salon_mesa') return true;
    if (a === 'salon_pedido') return !!b.form && b.form.tipo === 'Mesa';
    if (a === 'salon_reservas') return op === 'ver';
    return false;
  }
  if (rol === 'Cocina') {
    if (a === 'salon_datos') return !b.parte;
    if (a === 'salon_estado') return b.hoja === 'Pedidos';
    return false;
  }
  return false;
}
function ppJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
// Se llama al principio de doGet y doPost. Devuelve una respuesta para cortar ahí, o null para seguir como siempre.
function ppAccesos_(e, b) {
  if (PP_DENTRO) return null;
  PP_ROL = null;
  var q = (e && e.parameter) || {}, a = String((b && b.accion) || ''), esPost = !!a;
  if (esPost && !/^salon_/.test(a)) return null;
  if (!esPost && ['salon', 'cocina', 'manifest', 'icono', 'qr'].indexOf(String(q.vista || '')) < 0) return null;
  var slug = String((esPost ? b.slug : q.l) || '').toLowerCase().trim(), k = String((esPost ? b.k : q.k) || '').trim();
  if (!slug || !k) return null;
  var d; try { d = ppEquipoDatos_(slug); } catch (x) { console.log('Equipo: ' + x); return null; }
  if (!d || !d.master) return null;
  var p;
  if (k === d.master) p = { n: 'Dueño (link principal)', rol: 'Dueño', k: k, principal: true };
  else p = d.eq.filter(function (x) { return x.k === k && x.activo; })[0];
  if (!p) return null; // código que no existe o está apagado: lo rechaza la validación de siempre
  if (!p.principal) PP_ROL = { rol: p.rol, nombre: p.n, slug: slug, k: k, perms: p.perms || [] };
  if (!esPost) {
    if (q.vista === 'qr' && ['Dueño', 'Encargado'].indexOf(p.rol) < 0) return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">Tu acceso no incluye esta pantalla.</p>');
    return null;
  }
  if (!ppPuede_(p, b)) return ppJson_({ ok: false, sinPermiso: true, error: 'Tu acceso no incluye esto. Pedíselo al dueño del local.' });
  var lee = ppEsLectura_(b);
  var filtrar = (p.rol === 'Mozo' || p.rol === 'Cocina') && ((a === 'salon_datos' && !b.parte) || a === 'salon_reservas');
  if (lee && !filtrar) { b.k = d.master; return null; }
  // Corre el pedido completo acá adentro para poder filtrar la respuesta o anotar el cambio en el historial.
  b.k = d.master;
  var out, r;
  PP_DENTRO = true;
  try { out = doPost({ postData: { contents: JSON.stringify(b) }, parameter: q }); } finally { PP_DENTRO = false; }
  try { r = JSON.parse(out.getContent()); } catch (x) { return out; }
  if (filtrar && r && r.ok) {
    if (a === 'salon_reservas') {
      r.reservas = (r.reservas || []).map(function (x) { return { id: x.id, hora: x.hora, nombre: String(x.nombre || '').split(' ')[0], personas: x.personas, estado: x.estado, mesa: x.mesa, sector: x.sector, choca: x.choca, notas: '', wa: '', sena: '', ocasion: '' }; });
      r.sena = { activa: false };
    } else if (r.pedidos) {
      if (p.rol === 'Mozo') r.pedidos = r.pedidos.filter(function (x) { return x.tipo === 'Mesa'; });
      else { r.llamados = []; r.pedidos.forEach(function (x) { if (!/^Mesa/.test(x.dir || '')) x.dir = ''; }); }
    }
  }
  if (!lee && r && r.ok) { try { ppAnotar_(d.sheet, p, b, r); } catch (x) { console.log('Historial: ' + x); } }
  return ppJson_(r);
}
// Qué se hizo, en palabras.
function ppQue_(b, r) {
  var a = String(b.accion || ''), op = String(b.op || ''), f = b.form || {}, t = function (x) { return String(x == null ? '' : x).slice(0, 160); };
  var it = function (items) { return (items || []).map(function (i) { return i.cant + ' x ' + i.plato; }).join(', '); };
  var rpq = typeof rpQue_ === 'function' ? rpQue_(b, r) : null; if (rpq) return rpq;
  switch (a) {
    case 'salon_estado': return [{ Pedidos: 'Pedido', Mesas: 'Llamado de mesa', Reservas: 'Reserva', Opiniones: 'Opinión' }[b.hoja] || t(b.hoja), t(b.id) + ' → ' + t(b.estado)];
    case 'salon_stock': return ['Stock', t(b.plato) + (b.disp === false || /no/i.test(String(b.disp)) ? ' sin stock' : ' con stock')];
    case 'salon_mesa': return ['Mesa', 'Mesa ' + t(b.mesa) + (b.estado === 'abrir' ? ' abierta' : ' cerrada')];
    case 'salon_pedido': return ['Pedido cargado a mano', t(f.tipo) + (f.mesa ? ' ' + f.mesa : f.nombre ? ' · ' + f.nombre : '') + ' · ' + t(it(f.items))];
    case 'salon_reserva': return ['Reserva cargada', t(f.nombre) + ' · ' + t(f.fecha) + ' ' + t(f.hora) + ' · ' + t(f.personas) + ' personas'];
    case 'salon_reservas': return ['Reserva', op === 'mesa' ? t(b.id) + (b.mesa ? ' → mesa ' + t(b.mesa) : ' sin mesa') : op === 'sena' ? t(b.id) + ' seña ' + t(b.estado) : t(op)];
    case 'salon_plato': return ['Carta', t(op || 'cambio') + ' · ' + t(b.plato || (b.datos && b.datos.plato) || b.original) + (b.precio ? ' · $' + t(b.precio) : '')];
    case 'salon_foto': return ['Carta', 'Foto de ' + t(b.plato)];
    case 'salon_horario': return ['Horarios', t(op)];
    case 'salon_caja': return ['Caja', { abrir: 'Apertura', mov: t(b.tipo || 'Movimiento'), cerrar: 'Cierre' }[op] + (b.monto ? ' · $' + t(b.monto) : '') + (b.detalle ? ' · ' + t(b.detalle) : '')];
    case 'salon_pago': return ['Medio de pago', t(b.id) + ' → ' + t(b.medio || b.pago)];
    case 'salon_promos': return ['Promo', { guardar: 'Guardada', borrar: 'Borrada', activar: b.activa ? 'Prendida' : 'Apagada' }[op] + ' · ' + t(b.nombre || b.original)];
    case 'salon_costos': return ['Costos', { ing_guardar: 'Ingrediente guardado', ing_borrar: 'Ingrediente borrado', receta_guardar: 'Receta guardada' }[op] + ' · ' + t(b.nombre || b.plato || b.original)];
    case 'salon_clientes': return ['Puntos', 'Canje · ' + (r && r.cliente ? t(r.cliente) : '…' + String(b.wa || '').replace(/\D/g, '').slice(-4))];
    case 'salon_ajustes': return ['Ajustes', 'Guardados'];
    case 'salon_equipo': return ['Equipo', { agregar: 'Agregó a ' + t(b.nombre) + ' (' + t(b.rol) + ')', activar: (b.activo ? 'Prendió' : 'Apagó') + ' un acceso', rol: 'Cambió un rol a ' + t(b.rol), permisos: 'Cambió permisos', borrar: 'Quitó un acceso', maestro: 'Generó link principal nuevo' }[op] || t(op)];
  }
  return [a.replace(/^salon_/, ''), t(op)];
}
function ppAnotar_(sheetId, p, b, r) {
  var ss = SpreadsheetApp.openById(sheetId), q = ppQue_(b, r);
  var sh = ppHoja_(ss, 'Historial', PP_HIST_COLS, 'Quién hizo cada cambio desde el panel. Se completa solo.');
  sh.appendRow([Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy HH:mm:ss'), p.n, p.rol, q[0], nlSinFormula_(String(q[1] || ''))]);
  if (sh.getLastRow() > 6003) sh.deleteRows(4, 1000);
  if (typeof rpTrasCambio_ === 'function') try { rpTrasCambio_(ss, p, b, r); } catch (x) { console.log('rpTrasCambio_: ' + x); }
}
function ppHistorial_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var sh = c.ss.getSheetByName('Historial'); if (!sh) return { ok: true, filas: [], quienes: [] };
  var n = sh.getLastRow(), cant = Math.max(1, Math.min(500, parseInt(b.n, 10) || 60)), quien = String(b.quien || '');
  if (n < 4) return { ok: true, filas: [], quienes: [] };
  var desde = Math.max(4, n - 1999), v = sh.getRange(desde, 1, n - desde + 1, 5).getDisplayValues().reverse();
  var quienes = []; v.forEach(function (x) { if (x[1] && quienes.indexOf(x[1]) < 0) quienes.push(x[1]); });
  var filas = v.filter(function (x) { return x[0] && (!quien || x[1] === quien); }).slice(0, cant).map(function (x) { return { cuando: x[0], quien: x[1], rol: x[2], que: x[3], detalle: x[4] }; });
  return { ok: true, filas: filas, quienes: quienes };
}
function ppEquipo_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver'), cache = CacheService.getScriptCache();
  var listar = function () {
    var sh = ss.getSheetByName('Equipo');
    return { ok: true, roles: PP_ROLES, permisos: PP_PERMISOS.map(function (p) { return { id: p[0], nombre: p[1], ayuda: p[2] }; }), equipo: sh ? ppLeer_(ss, 'Equipo').filter(function (r) { return String(r['Código'] || '').trim(); }).map(function (r) {
      var rol = ppRolNorm_(r.Rol);
      return { nombre: String(r.Nombre || ''), rol: rol, codigo: String(r['Código']).trim(), activo: !/^(no|false)$/i.test(String(r.Activo || '').trim()), creado: String(r.Creado || ''), perms: ppPerms_(rol, r.Permisos) };
    }) : [] };
  };
  if (op === 'ver') return listar();
  var res = ppLock_(function () {
    var sh = ppHoja_(ss, 'Equipo', PP_EQ_COLS, 'Quién usa el panel y con qué rol. Cada código es un link distinto. Activo en No = ese link deja de andar.');
    if (op === 'agregar') {
      var nom = String(b.nombre || '').trim().slice(0, 40); if (!nom) return { ok: false, error: 'Falta el nombre.' };
      var rol = PP_ROLES.indexOf(b.rol) >= 0 ? b.rol : 'Mozo', cod = ppCodigo_();
      nlAgregar_(ss, 'Equipo', { Nombre: nom, Rol: rol, 'Código': cod, Activo: 'Sí', Creado: Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy'), Permisos: rol === 'Encargado' ? PP_PERM_ENC.join(', ') : '' }, 'Código');
      return { ok: true, codigo: cod };
    }
    var cod2 = String(b.codigo || '').trim();
    if (op === 'activar' || op === 'rol' || op === 'permisos') {
      var obj = { 'Código': cod2 };
      if (op === 'activar') obj.Activo = b.activo ? 'Sí' : 'No';
      else if (op === 'rol') { if (PP_ROLES.indexOf(b.rol) < 0) return { ok: false, error: 'Rol no válido.' }; obj.Rol = b.rol; if (b.rol === 'Encargado') obj.Permisos = PP_PERM_ENC.join(', '); }
      else { var ok = PP_PERMISOS.map(function (p) { return p[0]; }), lista = (b.permisos || []).filter(function (x) { return ok.indexOf(x) >= 0; }); obj.Permisos = lista.length ? lista.join(', ') : 'ninguno'; }
      return nlActualizar_(ss, 'Equipo', 'Código', obj, false) ? { ok: true } : { ok: false, error: 'No encontré a esa persona.' };
    }
    if (op === 'borrar') {
      var f = ppLeer_(ss, 'Equipo').filter(function (r) { return String(r['Código'] || '').trim() === cod2; })[0];
      if (!f) return { ok: false, error: 'No encontré a esa persona.' };
      sh.deleteRow(f.row_number); return { ok: true, nombre: f.Nombre };
    }
    if (op === 'maestro') {
      var nuevo = ppCodigo_();
      if (!nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'codigo_salon', Valor: nuevo }, false)) return { ok: false, error: 'No encontré codigo_salon en Configuración.' };
      return { ok: true, maestro: nuevo };
    }
    return { ok: false, error: 'Operación no válida.' };
  });
  cache.remove('pp_eq2_' + c.slug);
  if (!res.ok) return res;
  var out = listar(); out.codigo = res.codigo; out.maestro = res.maestro; return out;
}

// ── Historial de cambios hechos a mano en la planilla ──
// Un activador "al editar" por planilla de local. Los cambios que hace el panel no lo disparan (los hace el script),
// así que no se anotan dos veces. Google da el mail de quien editó solo cuando lo permite; si no, queda "Alguien con acceso".
function ppEdicionPlanilla(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet(), nom = sh.getName(), fila = e.range.getRow();
    if (nom === 'Historial' || fila < 4) return;
    var quien = '';
    try { quien = (e.user && e.user.getEmail && e.user.getEmail()) || Session.getActiveUser().getEmail() || ''; } catch (x) {}
    var una = e.range.getNumRows() === 1 && e.range.getNumColumns() === 1;
    var col = String(sh.getRange(3, e.range.getColumn()).getDisplayValue() || '').trim();
    var clave = String(sh.getRange(fila, 1).getDisplayValue() || '').trim(), clave2 = String(sh.getRange(fila, 2).getDisplayValue() || '').trim();
    var quienFila = clave && clave.length < 40 ? clave : clave2.slice(0, 40);
    var det = una ? (col || e.range.getA1Notation()) + (quienFila ? ' (' + quienFila + ')' : '') + ': ' + (e.oldValue == null || e.oldValue === '' ? '(vacío)' : String(e.oldValue)) + ' → ' + (e.value == null || e.value === '' ? '(vacío)' : String(e.value))
      : 'Cambió el rango ' + e.range.getA1Notation();
    var h = ppHoja_(e.source, 'Historial', PP_HIST_COLS, 'Quién hizo cada cambio desde el panel o a mano en la planilla. Se completa solo.');
    h.appendRow([Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy HH:mm:ss'), quien || 'Alguien con acceso a la planilla', 'Planilla', 'A mano · ' + nom, nlSinFormula_(det.slice(0, 300))]);
  } catch (err) { console.log('Historial planilla: ' + err); }
}
// Correr una vez desde el editor. Pone el activador en cada planilla de restaurante y se revisa solo todos los días
// para sumar los locales nuevos. Ojo: Google permite 20 activadores por persona en este proyecto, y los del sistema
// (facturación automática, backups por tandas, Calendar) también los necesitan: se dejan siempre PP_HIST_LIBRES libres.
// También saca el activador de las planillas de locales pausados o eliminados (Activo = No), para no gastar lugares.
var PP_HIST_LIBRES = 4;
// Las planillas copiadas de la plantilla de restaurantes desde el 10/12/2026 04:30 (BA) traen su propio activador simple
// (onEdit de apps-script/plantilla_resto/Historial.gs, guardado dentro de la plantilla): no usan lugares del proyecto.
// También vale la clave historial_mano = planilla en Configuración (para marcar a mano una planilla vieja a la que se le pegó el script).
var PP_HIST_DESDE = Date.UTC(2026, 11, 10, 7, 30);
function ppHistPropio_(ss) {
  try { if (DriveApp.getFileById(ss.getId()).getDateCreated().getTime() >= PP_HIST_DESDE) return true; } catch (x) {}
  var c = ss.getSheetByName('Configuración'); if (!c) return false;
  var f = c.createTextFinder('historial_mano').matchEntireCell(true).findNext(); if (!f) return false;
  return /^planilla$/i.test(String(c.getRange(f.getRow(), 3).getDisplayValue() || c.getRange(f.getRow(), 2).getDisplayValue() || '').trim());
}
function instalarHistorialPlanillas() {
  var tr = ScriptApp.getProjectTriggers(), ya = {}, diario = false, sacados = [];
  var locs = nlLocales_(), vivas = {};
  Object.keys(locs).forEach(function (slug) { if (locs[slug].sheet) vivas[locs[slug].sheet] = slug; });
  tr = tr.filter(function (t) {
    if (t.getHandlerFunction() !== 'ppEdicionPlanilla') { if (t.getHandlerFunction() === 'instalarHistorialPlanillas') diario = true; return true; }
    var id = t.getTriggerSourceId();
    var propio = false; if (vivas[id] && !ya[id]) try { propio = ppHistPropio_(SpreadsheetApp.openById(id)); } catch (x) {}
    if (nlProp_('LOCALES_ID') && Object.keys(vivas).length > 3 && (!vivas[id] || ya[id] || propio)) { try { ScriptApp.deleteTrigger(t); sacados.push(id); return false; } catch (x) {} }
    ya[id] = 1; return true;
  });
  var hechos = [], saltados = [];
  Object.keys(locs).forEach(function (slug) {
    var id = locs[slug].sheet; if (!id || ya[id]) return;
    try {
      var ss = SpreadsheetApp.openById(id); if (!ss.getSheetByName('Pedidos')) return; // solo restaurantes
      if (ppHistPropio_(ss)) return; // trae su propio onEdit (plantilla_resto/Historial.gs): no gasta activador
      if (tr.length + hechos.length + (diario ? 0 : 1) >= 20 - PP_HIST_LIBRES) { saltados.push(slug); return; }
      ScriptApp.newTrigger('ppEdicionPlanilla').forSpreadsheet(id).onEdit().create(); ya[id] = 1; hechos.push(slug);
    } catch (x) { saltados.push(slug + ' (' + x.message + ')'); }
  });
  if (!diario) ScriptApp.newTrigger('instalarHistorialPlanillas').timeBased().everyDays(1).atHour(5).create();
  var msg = 'Historial a mano activado en: ' + (hechos.join(', ') || 'ninguno nuevo') + (saltados.length ? '. Sin activar (sin lugar): ' + saltados.join(', ') : '') +
    (sacados.length ? '. Sacado de ' + sacados.length + ' planilla(s) de locales pausados o eliminados' : '') + '. Activadores en uso: ' + ScriptApp.getProjectTriggers().length + ' de 20.';
  console.log(msg); return msg;
}
// Nodelico · Panel Pro: diseño nuevo del panel del restaurante (menú lateral, Inicio, Cocina, Caja, Promos, Costos, Clientes, Ajustes).
// N_salon arma el panel viejo y llama a PP_panel_: se reusa su código (pedidos, mesas, carta, horarios, números) con otra cara.

function PP_panel_(viejo, V, L) {
  var i = viejo.lastIndexOf('<script>'), j = viejo.lastIndexOf('</script>');
  if (i < 0 || j < i || !V.ok) return viejo;
  var head = viejo.slice(0, viejo.indexOf('<style>'));
  var guion = viejo.slice(i + 8, j);
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nombre = esc(V.nombre), inicial = esc(String(V.nombre || 'N').trim().charAt(0).toUpperCase());
  var cocina = V.vista === 'cocina';
  var rolP = (typeof PP_ROL !== 'undefined' && PP_ROL) ? { rol: PP_ROL.rol, nombre: PP_ROL.nombre, perms: PP_ROL.perms || [] } : { rol: 'Dueño', nombre: '' };
  if (rolP.rol === 'Cocina') cocina = true;
  var I = PP_ICONOS_;
  var item = function (t, ico, txt, badge) { return '<button data-t="' + t + '"' + (t === 'inicio' ? ' class="on"' : '') + '>' + I[ico] + '<span>' + txt + '</span>' + (badge ? '<i id="b-' + t + '"></i>' : '') + '</button>'; };
  var nav = '<nav>' +
    '<div class="grupo">Operación</div>' + item('inicio', 'casa', 'Inicio') + item('ahora', 'ticket', 'Pedidos', 1) + item('cocina', 'olla', 'Cocina', 1) + item('mesas', 'mesa', 'Mesas') + item('reservas', 'cal', 'Reservas', 1) +
    '<div class="grupo">Ventas</div>' + item('caja', 'caja', 'Caja') + item('numeros', 'graf', 'Números') +
    '<div class="grupo">Carta</div>' + item('carta', 'libro', 'Carta y stock') + item('promos', 'tag', 'Promociones') + item('costos', 'calc', 'Costos') +
    '<div class="grupo">Clientes</div>' + item('clientes', 'gente', 'Clientes y puntos') + item('opiniones', 'estrella', 'Opiniones', 1) +
    '<div class="grupo">Local</div>' + item('horarios', 'reloj', 'Horarios') + item('ajustes', 'ajuste', 'Ajustes') + '</nav>';
  var sec = function (id, html, on) { return '<section class="tab' + (on ? ' on' : '') + '" id="t-' + id + '">' + html + '</section>'; };
  var cuerpo =
    sec('inicio', '<div id="in"><div class="vacio">Cargando el día…</div></div>', !cocina) +
    sec('ahora', '<div class="acc"><button class="btn acc" id="nuevo-pd">' + I.mas + 'Cargar pedido</button></div><h2>Llamados de mesas <b id="nl">0</b></h2><div class="grid" id="ll"></div><h2>Pedidos abiertos de hoy <b id="np">0</b></h2><div class="grid" id="pd"></div>') +
    sec('cocina', '<div class="acc solo-panel"><a class="btn sec" id="abrir-cocina" target="_blank" rel="noopener">' + I.pantalla + 'Abrir pantalla de cocina</a></div><div class="kds" id="kds"><div class="vacio">Cargando comandas…</div></div>', cocina) +
    sec('mesas', '<p class="ayuda">El QR queda fijo en la mesa. Abrila cuando se sientan y cerrala cuando pagan: con la mesa cerrada se ve la carta, pero no se puede pedir.</p><div class="acc"><a class="btn sec" id="imp-qr" target="_blank" rel="noopener">' + I.qr + 'Imprimir QR de mesas</a></div><div class="grid" id="ms"><div class="vacio">Cargando…</div></div>') +
    sec('reservas', '<div class="acc"><button class="btn acc" id="nueva-rs">' + I.mas + 'Cargar reserva</button></div><div id="rs"><div class="vacio">Cargando…</div></div><b id="nr" hidden></b>') +
    sec('caja', '<div id="cj"><div class="vacio">Cargando la caja…</div></div>') +
    sec('numeros', '<div class="acc" id="nm-per"></div><div id="nm"><div class="vacio">Cargando…</div></div>') +
    sec('carta', '<p class="ayuda">Tocá el nombre de un plato para cambiarlo. El botón de la derecha lo marca sin stock: en la carta aparece como "Sin stock hoy" y no se puede pedir.</p><div class="acc"><a class="btn sec" id="carta-pdf" target="_blank" rel="noopener">' + I.libro + 'Carta en PDF</a><button class="btn acc" id="nuevo-pl">' + I.mas + 'Agregar plato</button></div><div id="ct"><div class="vacio">Cargando…</div></div>') +
    sec('promos', '<div class="acc"><button class="btn acc" id="nueva-pr">' + I.mas + 'Nueva promo</button></div><div id="pr"><div class="vacio">Cargando…</div></div>') +
    sec('costos', '<div class="sub" id="cs-sub"><button data-s="platos" class="on">Platos y margen</button><button data-s="ing">Ingredientes y stock</button></div><div id="cs"><div class="vacio">Cargando…</div></div>') +
    sec('clientes', '<div id="cl"><div class="vacio">Cargando…</div></div>') +
    sec('opiniones', '<h2>Opiniones sin resolver <b id="no">0</b></h2><div class="grid" id="op"><div class="vacio">Cargando…</div></div>') +
    sec('horarios', '<p class="ayuda">Son los horarios que ven tus clientes en la página. Si un día cerrás o abrís distinto, cargalo en Fechas especiales.</p><div id="hz"><div class="vacio">Cargando…</div></div>') +
    sec('ajustes', '<div id="aj"><div class="vacio">Cargando…</div></div>');
  var body = '<body class="' + (cocina ? 'solo-cocina' : '') + '"><div class="app">' +
    '<aside class="side" id="side"><div class="marca"><div class="logo">' + inicial + '</div><div><b>' + nombre + '</b><small>Panel del local</small></div></div>' + nav +
    '<div class="side-pie">Hecho con <b>Nodelico</b></div></aside>' +
    '<div class="velo" id="velo"></div>' +
    '<div class="main"><header class="top"><button class="menu" id="menu" aria-label="Menú">' + I.menu + '</button><div class="tit"><h1 id="titulo">' + (cocina ? 'Cocina' : 'Inicio') + '</h1><small id="fecha"></small></div><div class="sp"></div>' +
    '<span class="vivo" title="Se actualiza solo"><i></i><span id="est">Conectando…</span></span><button class="son" id="son">Activar sonido</button><span class="reloj" id="reloj"></span></header>' +
    '<div class="inst" id="inst"><span id="inst-t"></span></div><main>' + cuerpo + '</main></div></div>' +
    '<div class="modal" id="modal"><div class="caja" role="dialog" aria-modal="true"><div class="mtop"><h3 id="m-t"></h3><button class="x" id="m-x" aria-label="Cerrar">×</button></div><div id="m-c"></div><p class="merr" id="m-e"></p><button class="btn acc ancho" id="m-ok">Guardar</button></div></div>' +
    '<div class="toast" id="toast"></div>';
  return head + '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>' + PP_CSS_ + '</style></head>' + body +
    '<script>' + guion + '</script><script>var PP_ROL=' + JSON.stringify(rolP).replace(/</g, '\\u003c') + ';var PP_ICO=' + JSON.stringify(PP_ICONOS_) + ';(' + ppCliente_.toString() + ')();</script></body></html>';
}

var PP_ICONOS_ = (function () {
  var s = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  return {
    casa: s('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'),
    ticket: s('<path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
    olla: s('<path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M2 11h20"/><path d="M9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3"/>'),
    mesa: s('<path d="M3 8h18"/><path d="M6 8v12M18 8v12"/><path d="M6 14h12"/>'),
    cal: s('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    caja: s('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="12" cy="14.5" r="2"/>'),
    graf: s('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    libro: s('<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3"/>'),
    tag: s('<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
    calc: s('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>'),
    gente: s('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>'),
    estrella: s('<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8L3.6 9.6l5.8-.8z"/>'),
    reloj: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    ajuste: s('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
    menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    mas: s('<path d="M12 5v14M5 12h14"/>'),
    pantalla: s('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    qr: s('<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>'),
    alerta: s('<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>'),
    ok: s('<path d="M5 12.5l4.2 4.2L19 7"/>'),
    flecha: s('<path d="M9 6l6 6-6 6"/>')
  };
})();

var PP_CSS_ = [
  ':root{--bg:#F5F2EE;--card:#fff;--ink:#231F1C;--ink2:#4A433D;--mut:#7D746C;--line:#E8E1D9;--line2:#F0EBE5;--acc:#C8553D;--accs:#FBEBE6;--acct:#9E3E2A;',
  '--yel:#FFF3CF;--yelt:#7A5B06;--ora:#FDE6D3;--orat:#9A4A12;--blu:#E1ECF8;--blut:#24538A;--grn:#E0F0DF;--grnt:#2F6B3A;--red:#F8E0DA;--redt:#8A2E1F;--sh:0 1px 2px rgba(35,31,28,.05),0 1px 1px rgba(35,31,28,.03)}',
  '*{box-sizing:border-box;margin:0;padding:0}html{-webkit-text-size-adjust:100%}',
  'body{background:var(--bg);color:var(--ink);font:14.5px/1.45 Manrope,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}',
  'svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}',
  '.app{display:flex;min-height:100vh}',
  '.side{width:236px;flex:none;background:#fff;border-right:1px solid var(--line);position:sticky;top:0;height:100vh;display:flex;flex-direction:column;z-index:30}',
  '.marca{display:flex;gap:10px;align-items:center;padding:18px 16px 14px}.marca b{display:block;font-size:14.5px;line-height:1.2;font-weight:800}.marca small{color:var(--mut);font-size:12px}',
  '.logo{width:36px;height:36px;border-radius:10px;background:var(--ink);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;flex:none}',
  '.side nav{flex:1;overflow-y:auto;padding:4px 10px 12px}.grupo{font-size:10.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#A79D93;padding:14px 10px 6px}',
  '.side nav button{width:100%;display:flex;align-items:center;gap:10px;font:inherit;font-weight:600;font-size:14px;color:var(--ink2);background:none;border:0;border-radius:9px;padding:8.5px 10px;cursor:pointer;text-align:left}',
  '.side nav button:hover{background:var(--line2)}.side nav button.on{background:var(--accs);color:var(--acct)}.side nav button span{flex:1}',
  '.side nav i{font-style:normal;background:var(--acc);color:#fff;border-radius:99px;font-size:11px;font-weight:700;padding:1px 7px;min-width:20px;text-align:center}.side nav i:empty{display:none}',
  '.side-pie{padding:12px 18px 16px;border-top:1px solid var(--line2);font-size:11.5px;color:#A79D93}',
  '.main{flex:1;min-width:0;display:flex;flex-direction:column}',
  'header.top{position:sticky;top:0;z-index:20;background:rgba(245,242,238,.92);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;gap:12px;padding:14px 28px;border-bottom:1px solid var(--line)}',
  '.tit h1{font-size:20px;font-weight:800;letter-spacing:-.01em;line-height:1.15}.tit small{color:var(--mut);font-size:12.5px}.sp{flex:1}',
  '.menu{display:none;background:#fff;border:1px solid var(--line);border-radius:9px;padding:7px;cursor:pointer;color:var(--ink)}',
  '.vivo{display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--mut);white-space:nowrap}.vivo i{width:8px;height:8px;border-radius:99px;background:#3BA55C;box-shadow:0 0 0 3px rgba(59,165,92,.18)}',
  '.son{font:inherit;font-size:12.5px;font-weight:700;background:#fff;color:var(--ink);border:1px solid var(--line);border-radius:99px;padding:7px 12px;cursor:pointer;white-space:nowrap}.son.on{background:var(--acc);border-color:var(--acc);color:#fff}',
  '.reloj{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.01em}',
  'main{padding:22px 28px 48px;max-width:1320px;width:100%}',
  '.tab{display:none}.tab.on{display:block}',
  'h2{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);font-weight:700;margin:4px 0 10px;display:flex;gap:8px;align-items:center}h2 b{background:var(--ink);color:#fff;border-radius:99px;padding:1px 8px;font-size:11px;letter-spacing:0}',
  '.card h2{margin-top:0}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px;margin-bottom:26px}',
  '.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:8px;box-shadow:var(--sh)}',
  '.card.nuevo{animation:pop 1.2s ease 2}@keyframes pop{50%{box-shadow:0 0 0 4px rgba(200,85,61,.3)}}',
  '.ll{background:var(--yel);border-color:#F1DE9F}.ll.cuenta{background:var(--blu);border-color:#C6D8EE}',
  '.top2,.card .top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
  '.big{font-size:19px;font-weight:800;letter-spacing:-.01em}.hora{color:var(--mut);font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums}',
  '.tipo{font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}',
  '.items{list-style:none;font-size:14.5px}.items li{padding:4px 0;border-bottom:1px dashed var(--line)}.items li:last-child{border-bottom:0}',
  '.nota{font-size:13px;background:#FAF6F1;border-radius:8px;padding:8px 10px;color:var(--ink2)}.meta{font-size:13px;color:var(--mut)}',
  '.pie{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:4px;flex-wrap:wrap}',
  '.chip{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;border-radius:99px;padding:3px 9px;background:#EFEAE4;color:#6B625A;white-space:nowrap}',
  '.e-Nuevo,.e-Pendiente,.e-Nueva{background:var(--yel);color:var(--yelt)}.e-En-preparación{background:var(--ora);color:var(--orat)}',
  '.e-Listo,.e-En-camino,.e-Confirmada,.e-Vista{background:var(--blu);color:var(--blut)}.e-Llegó,.e-Pagada,.e-Entregado,.e-Resuelta{background:var(--grn);color:var(--grnt)}.e-No-vino{background:var(--red);color:var(--redt)}',
  '.btns{display:flex;gap:6px;flex-wrap:wrap}',
  '.btn{display:inline-flex;align-items:center;gap:7px;font:inherit;font-weight:700;font-size:13.5px;border:1px solid var(--ink);border-radius:10px;padding:9px 13px;background:var(--ink);color:#fff;cursor:pointer;text-decoration:none;white-space:nowrap}',
  '.btn svg{width:16px;height:16px}.btn.acc{background:var(--acc);border-color:var(--acc)}.btn.sec{background:#fff;color:var(--ink);border-color:var(--line)}.btn.sec:hover{border-color:#CFC5BA}',
  '.btn.chico{padding:6px 10px;font-size:12.5px}.btn[disabled]{opacity:.5}a.btn{text-decoration:none}',
  '.est{color:var(--acc);font-size:17px;letter-spacing:1px}',
  '.vacio{color:var(--mut);font-size:14px;padding:22px;border:1px dashed #D8CDC1;border-radius:14px;text-align:center;background:rgba(255,255,255,.4)}',
  '.cat{font-size:11.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);font-weight:800;margin:20px 0 8px}',
  '.lista{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;max-width:820px;box-shadow:var(--sh)}',
  '.pl{display:flex;align-items:center;gap:12px;padding:11px 14px;border-bottom:1px solid var(--line2)}.pl:last-child{border-bottom:0}.pl .n{flex:1;font-weight:700}.pl .p{color:var(--mut);font-size:13px;margin-right:6px;font-variant-numeric:tabular-nums}',
  '.pl.sin .n{color:#B3A89C;text-decoration:line-through}',
  '.sw{position:relative;width:112px;flex:none;font:inherit;font-size:12px;font-weight:800;border:0;border-radius:99px;padding:7px 0;cursor:pointer;background:var(--grn);color:var(--grnt)}.pl.sin .sw{background:var(--red);color:var(--redt)}',
  '.ft{flex:none;width:44px;height:44px;border-radius:9px;overflow:hidden;background:var(--line2);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:10px;font-weight:700;color:var(--mut);text-align:center;line-height:1.1}.ft img{width:100%;height:100%;object-fit:cover}.ft.subiendo{opacity:.4;pointer-events:none}',
  '.n.ed{font:inherit;font-weight:700;background:none;border:0;padding:0;text-align:left;color:inherit;cursor:pointer}.n.ed:hover{text-decoration:underline}.etq{font-size:11px;font-weight:600;color:var(--mut)}',
  '.chk{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;padding:8px 0;cursor:pointer}.chk input{width:18px;height:18px;accent-color:var(--acc)}',
  '.link-x{font:inherit;font-size:13px;color:var(--redt);background:none;border:0;text-decoration:underline;margin-top:14px;cursor:pointer}',
  '.hz{display:grid;gap:4px}.hz-d{display:grid;grid-template-columns:140px 1fr 1fr;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line2)}.hz-d:last-child{border-bottom:0}.hz-d.off .hz-t{opacity:.3;pointer-events:none}.hz-t{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--mut)}.hz-t .in{padding:8px 6px;margin:0;min-width:0}',
  '.kpis{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}.kpi{gap:4px}.kpi .big{font-size:25px}.kpi .tipo{margin-bottom:2px}',
  '.br{display:grid;grid-template-columns:minmax(70px,42%) 1fr 40px;gap:8px;align-items:center;font-size:13px;padding:3px 0}.br span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.br i{height:9px;background:var(--line2);border-radius:99px;overflow:hidden}.br b{display:block;height:100%;background:var(--acc);border-radius:99px}.br em{font-style:normal;font-weight:800;text-align:right;font-variant-numeric:tabular-nums}',
  '.ayuda{font-size:13px;color:var(--mut);margin-bottom:10px;max-width:760px}',
  '.acc{display:flex;gap:8px;justify-content:flex-end;margin:-2px 0 12px;flex-wrap:wrap}',
  '.mesa .cod{font-size:28px;font-weight:800}.mesa .cod.sin{font-size:15px;color:var(--mut);font-weight:700}',
  '.mesa.reservada{border-color:#D9B36C;background:#FFF9EE}.mesa.reservada .cod{color:#9A6B12}.mesa .resv{font-size:13px;color:#7A5410;background:#FBF0D9;border-radius:10px;padding:7px 10px;margin:8px 0;display:grid;gap:2px}',
  '.pagado{background:#E3F1E6;color:#1F7A3A;font-size:12px;font-weight:800;border-radius:99px;padding:3px 10px;align-self:flex-start}',
  'tr.clic{cursor:pointer}tr.clic:hover td,tr.sel td{background:#F7EFE9}tr.suma td{font-weight:800;border-top:2px solid var(--line)}',
  'button.link{background:none;border:0;padding:0;color:var(--acc);font:inherit;font-weight:700;cursor:pointer;text-decoration:underline}',
  'select.in.chico{padding:6px 8px;font-size:13px;min-width:104px;margin:0}select.in.mal{border-color:#C0392B}.mal-t{color:#C0392B;font-size:12px}',
  '.modal{display:none;position:fixed;inset:0;background:rgba(35,31,28,.5);z-index:50;align-items:flex-end;justify-content:center}.modal.on{display:flex}',
  '.caja{background:#fff;width:100%;max-width:580px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom))}@media(min-width:700px){.modal{align-items:center}.caja{border-radius:18px}}',
  '.mtop{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}.mtop h3{font-size:18px;font-weight:800}.x{font-size:26px;line-height:1;background:none;border:0;cursor:pointer;color:var(--mut);padding:4px 8px}',
  '.f{display:block;font-size:12.5px;font-weight:700;margin:12px 0 5px;color:var(--ink2)}.in{width:100%;font:inherit;font-size:14.5px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}.in:focus{outline:2px solid rgba(200,85,61,.35);border-color:var(--acc)}',
  '.fila2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fila3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}',
  '.seg{display:flex;gap:6px;flex-wrap:wrap}.seg button{flex:1;font:inherit;font-weight:700;font-size:13.5px;padding:9px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;color:var(--ink)}.seg button.on{background:var(--ink);color:#fff;border-color:var(--ink)}',
  '.picker{background:#fff;border:1px solid var(--line);border-radius:12px;max-height:280px;overflow:auto;margin-top:6px}.pk{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line2)}.pk:last-child{border-bottom:0}.pk .n{flex:1;font-size:14px;font-weight:600}.pk .p{font-size:12px;color:var(--mut)}',
  '.st{display:flex;align-items:center;gap:6px}.st button{width:30px;height:30px;border-radius:99px;border:1px solid var(--line);background:#fff;font-size:17px;cursor:pointer;color:var(--ink)}.st span{min-width:18px;text-align:center;font-weight:800}',
  '.tot{display:flex;justify-content:space-between;font-weight:800;margin-top:12px;font-size:16px}.merr{color:#A03B2A;font-size:13px;margin-top:10px;min-height:1em}.ancho{width:100%;margin-top:8px;padding:12px;justify-content:center}',
  '.inst{display:none;margin:12px 28px 0;background:var(--ink);color:#EDE4DA;font-size:12.5px;border-radius:10px;padding:10px 12px}.inst.on{display:block}.inst button{font:inherit;font-weight:700;color:#fff;background:var(--acc);border:0;border-radius:8px;padding:5px 10px;margin-left:8px;cursor:pointer}',
  // Inicio
  '.dash{display:grid;grid-template-columns:repeat(12,1fr);gap:14px}.c3{grid-column:span 3}.c4{grid-column:span 4}.c5{grid-column:span 5}.c6{grid-column:span 6}.c7{grid-column:span 7}.c8{grid-column:span 8}.c12{grid-column:span 12}',
  '.kpi .delta{font-size:12px;font-weight:700}.up{color:var(--grnt)}.down{color:var(--redt)}',
  '.money{color:var(--acc)}',
  '.barras{display:flex;align-items:flex-end;gap:6px;height:150px;padding-top:10px}.barras div{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;height:100%;justify-content:flex-end;min-width:0}',
  '.barras b{display:block;width:100%;max-width:34px;background:var(--acc);border-radius:6px 6px 2px 2px;min-height:3px;opacity:.9}.barras small{font-size:10.5px;color:var(--mut);font-weight:700}',
  '.fila{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line2);font-size:14px}.fila:last-child{border-bottom:0}.fila .n{flex:1;min-width:0;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.aviso{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:10px;background:#FAF6F1;font-size:13.5px;cursor:pointer;border:0;font:inherit;text-align:left;width:100%;color:var(--ink)}.aviso+.aviso{margin-top:8px}.aviso svg{color:var(--acc);margin-top:1px}.aviso.ok svg{color:var(--grnt)}.aviso b{font-weight:800}',
  '.pill{display:inline-flex;gap:6px;align-items:center;font-size:12px;font-weight:700;color:var(--mut)}',
  // Cocina
  '.kds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:start}.col{background:#EDE8E2;border-radius:14px;padding:10px;min-height:200px}',
  '.col>h3{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--ink2);padding:4px 6px 10px}.col>h3 b{background:#fff;border-radius:99px;padding:1px 9px;font-size:12px;color:var(--ink)}',
  '.com{background:#fff;border-radius:12px;border:1px solid var(--line);border-top:4px solid #CFC5BA;padding:12px;margin-bottom:10px;box-shadow:var(--sh)}.com.t1{border-top-color:#E0A526}.com.t2{border-top-color:var(--acc)}',
  '.com .cab{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.com .cab b{font-size:15.5px;font-weight:800;line-height:1.25}.com .cab small{display:block;font-size:11.5px;color:var(--mut);font-weight:700;text-transform:uppercase;letter-spacing:.05em}',
  '.tmr{font-size:12.5px;font-weight:800;border-radius:99px;padding:3px 9px;background:#F1ECE6;color:var(--ink2);font-variant-numeric:tabular-nums;white-space:nowrap}.t1 .tmr{background:var(--yel);color:var(--yelt)}.t2 .tmr{background:var(--red);color:var(--redt)}',
  '.com ul{list-style:none;margin:10px 0;font-size:15.5px;font-weight:600}.com li{padding:3px 0}.com li em{font-style:normal;font-weight:800;color:var(--acc);margin-right:6px}',
  '.com .pie{padding-top:6px}.deshacer{font:inherit;font-size:12.5px;font-weight:700;color:var(--mut);background:none;border:0;cursor:pointer;padding:6px 2px}',
  '.solo-cocina .side,.solo-cocina .menu,.solo-cocina .solo-panel,.solo-cocina .inst{display:none!important}.solo-cocina main{max-width:none}.solo-cocina .com ul{font-size:18px}.solo-cocina .com .cab b{font-size:18px}',
  // Tablas y varios
  '.tabla{width:100%;border-collapse:collapse;font-size:13.5px}.tabla th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);font-weight:800;text-align:left;padding:8px 10px;border-bottom:1px solid var(--line)}',
  '.tabla td{padding:10px;border-bottom:1px solid var(--line2);vertical-align:middle}.tabla tr:last-child td{border-bottom:0}.tabla .r{text-align:right;font-variant-numeric:tabular-nums}.tabla .n{font-weight:700}',
  '.tw{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:auto;box-shadow:var(--sh);margin-bottom:22px}',
  '.sub{display:inline-flex;background:#EAE4DD;border-radius:11px;padding:3px;margin-bottom:16px;gap:2px;flex-wrap:wrap}.sub button{font:inherit;font-size:13.5px;font-weight:700;border:0;background:none;border-radius:9px;padding:7px 13px;cursor:pointer;color:var(--ink2)}.sub button.on{background:#fff;color:var(--ink);box-shadow:var(--sh)}',
  '.hero{display:flex;gap:18px;align-items:center;flex-wrap:wrap;justify-content:space-between}.hero .num{font-size:30px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
  '.mini{display:flex;flex-direction:column;gap:2px}.mini>span:first-child{font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}.mini b{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}',
  '.dias{display:flex;gap:6px;flex-wrap:wrap}.dias button{font:inherit;font-size:13px;font-weight:700;border:1px solid var(--line);background:#fff;border-radius:99px;padding:6px 12px;cursor:pointer;color:var(--ink2)}.dias button.on{background:var(--ink);border-color:var(--ink);color:#fff}',
  '.switch{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0}.switch b{font-size:15px}.tg{position:relative;display:inline-block;width:44px;height:26px;flex:none;vertical-align:middle}.tg input{opacity:0;width:0;height:0}',
  '.tg span{position:absolute;inset:0;background:#D9D0C6;border-radius:99px;transition:.2s;cursor:pointer}.tg span:before{content:"";position:absolute;width:20px;height:20px;left:3px;top:3px;background:#fff;border-radius:99px;transition:.2s;box-shadow:0 1px 2px rgba(0,0,0,.2)}',
  '.tg input:checked+span{background:var(--acc)}.tg input:checked+span:before{transform:translateX(18px)}',
  '.marg{font-weight:800;font-variant-numeric:tabular-nums}.m-b{color:var(--redt)}.m-m{color:var(--yelt)}.m-a{color:var(--grnt)}',
  '.buscar{max-width:320px;margin-bottom:12px}',
  '.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);background:var(--ink);color:#fff;font-size:13.5px;font-weight:700;padding:10px 16px;border-radius:99px;opacity:0;transition:.25s;pointer-events:none;z-index:60}.toast.on{opacity:1;transform:translateX(-50%)}',
  '.velo{display:none}',
  '@media (max-width:1100px){.c3{grid-column:span 6}.c4,.c5,.c7,.c8{grid-column:span 12}.c6{grid-column:span 12}}',
  '@media (max-width:900px){.side{position:fixed;left:0;top:0;transform:translateX(-100%);transition:transform .2s;box-shadow:0 0 40px rgba(0,0,0,.15)}.side.abierta{transform:none}',
  '.velo.on{display:block;position:fixed;inset:0;background:rgba(35,31,28,.35);z-index:25}.menu{display:inline-flex}header.top{padding:10px 16px;gap:10px}main{padding:16px 16px 40px}.inst{margin:12px 16px 0}',
  '.kds{grid-template-columns:1fr}.son{display:none}.vivo span{display:none}.tit h1{font-size:18px}.reloj{font-size:17px}}',
  '@media (max-width:640px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.kpi{padding:13px}.kpi .big{font-size:21px}.c3{grid-column:span 12}.hz-d{grid-template-columns:1fr 1fr}.hz-d .chk{grid-column:1/-1;padding:2px 0}.fila3{grid-template-columns:1fr 1fr}.hero .num{font-size:26px}}'
].join('\n');

// ── Código que corre en el navegador (se inyecta como texto). Usa las funciones del panel viejo (api, esc, plata, boton, ligar, abrir…). ──
function ppCliente_() {
  var $ = function (id) { return document.getElementById(id); };
  var I = PP_ICO;
  var TITULOS = { inicio: 'Inicio', ahora: 'Pedidos', cocina: 'Cocina', mesas: 'Mesas', reservas: 'Reservas', caja: 'Caja', numeros: 'Números', carta: 'Carta y stock', promos: 'Promociones', costos: 'Costos', clientes: 'Clientes y puntos', opiniones: 'Opiniones', horarios: 'Horarios', ajustes: 'Ajustes' };
  var SOLO_COCINA = document.body.classList.contains('solo-cocina');
  var ROL = (window.PP_ROL && PP_ROL.rol) || 'Dueño', QUIEN = (window.PP_ROL && PP_ROL.nombre) || '';
  var PERMS = (window.PP_ROL && PP_ROL.perms) || [], tiene = function (x) { return ROL === 'Dueño' || PERMS.indexOf(x) >= 0; };
  var TABS_ROL = { 'Encargado': ['inicio', 'ahora', 'cocina', 'mesas', 'carta', 'promos'].concat(['reservas', 'caja', 'numeros', 'clientes', 'opiniones', 'costos', 'horarios', 'ajustes'].filter(function (x) { return PERMS.indexOf(x) >= 0; })), 'Mozo': ['mesas', 'ahora', 'cocina'], 'Cocina': ['cocina'] };
  var PERMITIDAS = TABS_ROL[ROL] || null;
  var puede = function (t) { return !PERMITIDAS || PERMITIDAS.indexOf(t) >= 0; };
  var CJF = '', ULTIMO = null, RSDIA = 0, CSSUB = 'platos', CS = null, PR = null, CLQ = '', CJ = null;
  var pesos = function (n) { return '$' + Math.round(Number(n) || 0).toLocaleString('es-AR'); };
  var aviso = function (t) { var x = $('toast'); x.textContent = t; x.classList.add('on'); clearTimeout(aviso.t); aviso.t = setTimeout(function () { x.classList.remove('on'); }, 2400); };
  var hoyTxt = function () { var d = new Date(); return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }); };
  var fallo = function (cont, r) { $(cont).innerHTML = '<div class="vacio">' + esc((r && r.error) || 'No se pudo cargar. Revisá la conexión.') + '</div>'; };
  var minDesde = function (hora) { var m = String(hora || '').match(/(\d{1,2}):(\d{2})/); if (!m) return 0; var d = new Date(), t = d.getHours() * 60 + d.getMinutes(), x = +m[1] * 60 + +m[2]; return Math.max(0, t - x < -60 ? t + 1440 - x : t - x); };

  // ── Velocidad: cada pestaña muestra al instante lo último que se vio y se actualiza sola en segundo plano ──
  var apiRed = window.api, CK = 'ppc1_' + D.slug + '_', MEM = {}, VUELO = {}, FRESCO = {};
  var LEE = { salon_resumen: 1, salon_reservas: 1, salon_caja: 1, salon_promos: 1, salon_costos: 1, salon_clientes: 1, salon_ajustes: 1, salon_datos: 1, salon_horario: 1, salon_numeros: 1, salon_equipo: 1, salon_historial: 1 };
  var SOLO_MEM = { salon_clientes: 1, salon_equipo: 1, salon_historial: 1 }; // los datos de clientes (WhatsApp) no se guardan en el dispositivo
  var TAB_DE = { salon_resumen: 'inicio', salon_reservas: 'reservas', salon_caja: 'caja', salon_promos: 'promos', salon_costos: 'costos', salon_clientes: 'clientes', salon_ajustes: 'ajustes', salon_horario: 'horarios', salon_numeros: 'numeros' };
  var esLectura = function (o) { return LEE[o.accion] && (!o.op || o.op === 'ver'); };
  var clave = function (o) { return CK + JSON.stringify([o.accion, o.op || '', o.parte || '', o.dia || 0, o.dias || '']); };
  var deCache = function (k, a) { if (MEM[k]) return MEM[k]; if (SOLO_MEM[a]) return null; try { var v = localStorage.getItem(k); return v ? (MEM[k] = JSON.parse(v)) : null; } catch (e) { return null; } };
  var aCache = function (k, a, r) { MEM[k] = r; if (SOLO_MEM[a]) return; try { localStorage.setItem(k, JSON.stringify(r)); } catch (e) {} };
  var vaciar = function () { MEM = {}; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CK) === 0) localStorage.removeItem(k); }); } catch (e) {} };
  var traer = function (o, k) {
    if (VUELO[k]) return VUELO[k];
    var a = o.accion, p = apiRed(JSON.parse(JSON.stringify(o))).then(function (r) { delete VUELO[k]; if (r && r.ok) aCache(k, a, r); return r; }, function (e) { delete VUELO[k]; throw e; });
    return (VUELO[k] = p);
  };
  var escribiendo = function () { var x = document.activeElement; return x && /INPUT|TEXTAREA|SELECT/.test(x.tagName) && !(x.closest && x.closest('#modal')); };
  window.api = function (o) {
    if (!esLectura(o)) return apiRed(o).then(function (r) { if (r && r.ok) vaciar(); return r; });
    var k = clave(o);
    if (FRESCO[k]) { var f = FRESCO[k]; delete FRESCO[k]; return Promise.resolve(f); }
    var viejo = deCache(k, o.accion), sondeo = o.accion === 'salon_datos' && !o.parte;
    if (!viejo || (sondeo && ULTIMO)) return traer(o, k);
    var antes = JSON.stringify(viejo);
    traer(o, k).then(function (r) {
      if (!r || !r.ok || JSON.stringify(r) === antes) return;
      var t = sondeo ? 'ahora' : (o.accion === 'salon_datos' ? o.parte : TAB_DE[o.accion]);
      if (sondeo) { FRESCO[k] = r; cargarAhora(); return; }
      if (o.accion === 'salon_reservas' && TAB === 'mesas') { marcarMesas(r); return; }
      if (t !== TAB || escribiendo() || (o.accion === 'salon_reservas' && (o.dia || 0) !== RSDIA)) return;
      FRESCO[k] = r; cargarParte(TAB);
    }).catch(function () {});
    return Promise.resolve(viejo);
  };
  // Al abrir, trae de a una las demás pestañas para que después aparezcan al toque.
  function precargar() {
    var cola = [{ accion: 'salon_resumen' }, { accion: 'salon_reservas', dia: 0 }, { accion: 'salon_caja', op: 'ver' }, { accion: 'salon_datos', parte: 'mesas' }, { accion: 'salon_datos', parte: 'carta' },
      { accion: 'salon_promos', op: 'ver' }, { accion: 'salon_costos', op: 'ver' }, { accion: 'salon_clientes' }, { accion: 'salon_ajustes' }, { accion: 'salon_datos', parte: 'opiniones' }, { accion: 'salon_horario', op: 'ver' }];
    var TAB_PRE = { salon_resumen: 'inicio', salon_reservas: ROL === 'Mozo' ? 'mesas' : 'reservas', salon_caja: 'caja', salon_promos: 'promos', salon_costos: 'costos', salon_clientes: 'clientes', salon_ajustes: 'ajustes', salon_horario: 'horarios' };
    cola = cola.filter(function (o) { var t = o.accion === 'salon_datos' ? (o.parte === 'carta' && ROL === 'Mozo' ? 'mesas' : o.parte) : TAB_PRE[o.accion]; return puede(t); });
    (function sig() { var o = cola.shift(); if (!o) return; var k = clave(o); (MEM[k] && o.accion !== 'salon_resumen' ? Promise.resolve() : traer(o, k)).catch(function () {}).then(function () { setTimeout(sig, 150); }); })();
  }
  if (!SOLO_COCINA) setTimeout(precargar, 1500);

  // ── Mesas: muestra las reservadas de hoy ──
  var dibMesasViejo = DIB.mesas;
  DIB.mesas = function (r) { dibMesasViejo(r); api({ accion: 'salon_reservas', dia: 0 }).then(marcarMesas).catch(function () {}); };
  function marcarMesas(rr) {
    if (!rr || !rr.ok) return;
    var ahora = new Date(), min = ahora.getHours() * 60 + ahora.getMinutes(), por = {};
    rr.reservas.forEach(function (x) {
      if (!x.mesa || /lleg|no vino|cancel/i.test(x.estado)) return;
      var m = String(x.hora).match(/(\d{1,2}):(\d{2})/); if (m && +m[1] * 60 + +m[2] < min - 90) return;
      (por[x.mesa] = por[x.mesa] || []).push(x);
    });
    // Las mesas libres (sin código) no siempre llegan en la lista vieja: se suman acá para poder abrirlas y verlas reservadas.
    var cont = $('ms'), hay = {};
    if (!cont) return;
    cont.querySelectorAll('.card.mesa .big').forEach(function (b) { var m = b.textContent.match(/(\d+)/); if (m) hay[+m[1]] = 1; });
    var falt = (rr.mesas || []).filter(function (m) { return !hay[m]; });
    if (falt.length) {
      var vac = cont.querySelector('.vacio'); if (vac) vac.remove();
      falt.forEach(function (m) { var d = document.createElement('div'); d.className = 'card mesa'; d.innerHTML = '<div class="top"><span class="big">Mesa ' + m + '</span><span class="hora"></span></div><div class="cod sin">Libre</div><div class="pie"><span></span><button class="btn" data-cobrar="' + m + '" data-op="abrir">Abrir mesa</button></div>'; cont.appendChild(d); });
      Array.prototype.slice.call(cont.querySelectorAll('.card.mesa')).sort(function (a, b) { return (+(a.querySelector('.big').textContent.match(/\d+/) || [0])[0]) - (+(b.querySelector('.big').textContent.match(/\d+/) || [0])[0]); }).forEach(function (c) { cont.appendChild(c); });
      ligarCobrar(cont, function () {});
    }
    cont.querySelectorAll('.card.mesa').forEach(function (c) {
      var n = (c.querySelector('.big') || {}).textContent || '', mm = n.match(/(\d+)/), q = c.querySelector('.resv'); if (q) q.remove();
      c.classList.remove('reservada');
      var pie = c.querySelector('.pie'), abierta = c.querySelector('.cod') && !c.querySelector('.cod.sin');
      if (mm && pie && abierta && !pie.querySelector('[data-pedir]')) { var bp = document.createElement('button'); bp.className = 'btn sec'; bp.setAttribute('data-pedir', mm[1]); bp.textContent = 'Cargar pedido'; bp.onclick = function () { pedidoMesa(+bp.getAttribute('data-pedir')); }; pie.insertBefore(bp, pie.lastChild); }
      if (!mm || !por[+mm[1]]) return;
      var lista = por[+mm[1]], d = document.createElement('div'); d.className = 'resv';
      d.innerHTML = lista.map(function (x) { return '<div><b>Reservada ' + esc(x.hora) + '</b> · ' + esc(x.nombre.split(' ')[0] || 'Sin nombre') + ' · ' + x.personas + ' p.</div>'; }).join('');
      var cod = c.querySelector('.cod'); if (cod && cod.classList.contains('sin')) { cod.textContent = 'Reservada'; c.classList.add('reservada'); }
      c.insertBefore(d, c.querySelector('.pie'));
    });
  }

  // Pedido para una mesa: abre el formulario con la mesa puesta (el mozo solo elige platos).
  function pedidoMesa(n) {
    nuevoPedido();
    var b = document.querySelector('#p-tipo button[data-v="Mesa"]'); if (b) b.click();
    var m = $('p-m'); if (m && n) m.value = n;
    if (ROL === 'Mozo') { var sg = $('p-tipo'); if (sg) sg.style.display = 'none'; var w = $('p-w'); if (w) { w.style.display = 'none'; var lw = document.querySelector('label[for="p-w"]'); if (lw) lw.style.display = 'none'; } }
    $('m-t').textContent = n ? 'Pedido · Mesa ' + n : 'Pedido de mesa';
    $('m-ok').textContent = 'Mandar a la cocina';
  }

  // ── Equipo y accesos (solo dueño) ──
  var ROL_TXT = { 'Dueño': 'Ve y cambia todo.', 'Encargado': 'La operación del día y lo que vos le habilites.', 'Mozo': 'Solo mesas y pedidos de mesa. No ve plata ni datos de clientes.', 'Cocina': 'Solo la pantalla de cocina.' };
  var linkDe = function (cod) { return D.panel.replace(/([?&]k=)[^&]*/, function (m, a) { return a + encodeURIComponent(cod); }); };
  function cargarEquipo() { if (ROL !== 'Dueño' || !$('eq')) return; api({ accion: 'salon_equipo' }).then(dibujarEquipo).catch(function () {}); }
  function dibujarEquipo(r) {
    var c = $('eq'); if (!c) return;
    if (!r.ok) { c.innerHTML = '<div class="meta">' + esc(r.error || 'No se pudo cargar el equipo.') + '</div>'; return; }
    var h = '<h2>Equipo y accesos</h2><p class="meta" style="margin:-4px 0 12px">Cada persona tiene su propio link. Si alguien deja de trabajar, apagalo y su link deja de andar en unos 2 minutos.</p>';
    h += r.equipo.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Nombre</th><th>Rol</th><th>Activo</th><th></th></tr></thead><tbody>' + r.equipo.map(function (x) {
      var l = linkDe(x.codigo), msj = 'Hola ' + x.nombre.split(' ')[0] + ', este es tu acceso al panel de ' + D.nombre + ': ' + l;
      return '<tr' + (x.activo ? '' : ' style="opacity:.55"') + '><td><span class="n">' + esc(x.nombre) + '</span>' + (x.creado ? '<div class="meta">Desde ' + esc(x.creado) + '</div>' : '') + '</td>' +
        '<td><select class="in chico" data-eqrol="' + esc(x.codigo) + '">' + r.roles.map(function (o) { return '<option' + (o === x.rol ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select><div class="meta" style="max-width:280px">' + (x.rol === 'Encargado' ? esc(x.perms.length ? 'Puede: ' + x.perms.map(function (id) { return (r.permisos.filter(function (q) { return q.id === id; })[0] || {}).nombre || id; }).join(', ') : 'Solo pedidos, cocina, mesas y stock') + ' · <button class="link" data-eqperm="' + esc(x.codigo) + '">Elegir qué puede</button>' : esc(ROL_TXT[x.rol])) + '</div></td>' +
        '<td><label class="tg"><input type="checkbox" data-eqon="' + esc(x.codigo) + '"' + (x.activo ? ' checked' : '') + '><span></span></label></td>' +
        '<td><div class="btns" style="justify-content:flex-end"><button class="btn sec chico" data-eqcp="' + esc(l) + '">Copiar link</button><a class="btn sec chico" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msj) + '">Mandar por WhatsApp</a><button class="btn sec chico" data-eqx="' + esc(x.codigo) + '">Quitar</button></div></td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="vacio" style="margin-bottom:12px">Todavía no agregaste a nadie. Sumá a tus mozos, encargados y a la cocina para que cada uno vea solo lo suyo.</div>';
    h += '<div class="fila3" style="align-items:end;margin-top:12px"><div><label class="f" for="eq-n">Nombre</label><input class="in" id="eq-n" maxlength="40" placeholder="Ej: Juan"></div><div><label class="f" for="eq-r">Rol</label><select class="in" id="eq-r">' + r.roles.map(function (o) { return '<option' + (o === 'Mozo' ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div><div><button class="btn acc" id="eq-a" style="width:100%">Agregar persona</button></div></div>';
    h += '<div class="switch" style="margin-top:18px;border-top:1px solid var(--line);padding-top:14px"><span><b>Link principal del dueño</b><br><span class="meta">Ve todo. Si lo compartiste con alguien que no tendría que verlo todo, generá uno nuevo: el viejo deja de andar y este panel se abre con el nuevo.</span></span><button class="btn sec" id="eq-m">Generar link nuevo</button></div>';
    c.innerHTML = h;
    var hecho = function (x, txt) { if (!x.ok) { aviso(x.error); cargarEquipo(); return; } if (txt) aviso(txt); dibujarEquipo(x); };
    $('eq-a').onclick = function () { var b = this, n = val('eq-n'); if (!n) { $('eq-n').focus(); return; } b.disabled = true; api({ accion: 'salon_equipo', op: 'agregar', nombre: n, rol: $('eq-r').value }).then(function (x) { b.disabled = false; hecho(x, n + ' agregado. Mandale su link.'); }).catch(function () { b.disabled = false; aviso('Sin conexión. Probá de nuevo.'); }); };
    c.querySelectorAll('[data-eqrol]').forEach(function (s) { s.onchange = function () { s.disabled = true; api({ accion: 'salon_equipo', op: 'rol', codigo: s.getAttribute('data-eqrol'), rol: s.value }).then(function (x) { hecho(x, 'Rol cambiado'); }); }; });
    c.querySelectorAll('[data-eqon]').forEach(function (s) { s.onchange = function () { s.disabled = true; api({ accion: 'salon_equipo', op: 'activar', codigo: s.getAttribute('data-eqon'), activo: s.checked }).then(function (x) { hecho(x, s.checked ? 'Acceso prendido' : 'Acceso apagado'); }); }; });
    c.querySelectorAll('[data-eqperm]').forEach(function (b) { b.onclick = function () {
      var cod = b.getAttribute('data-eqperm'), x = r.equipo.filter(function (y) { return y.codigo === cod; })[0]; if (!x) return;
      abrir('Qué puede hacer ' + x.nombre.split(' ')[0], '<p class="meta" style="margin:0 0 10px">Siempre ve Inicio, Pedidos, Cocina, Mesas, la carta y las promos, y puede marcar platos sin stock. Elegí qué más:</p>' + r.permisos.map(function (q) {
        return '<div class="switch"><span><b>' + esc(q.nombre) + '</b><br><span class="meta">' + esc(q.ayuda) + '</span></span><label class="tg"><input type="checkbox" data-pm="' + q.id + '"' + (x.perms.indexOf(q.id) >= 0 ? ' checked' : '') + '><span></span></label></div>'; }).join(''),
        function () { var l = []; document.querySelectorAll('#m-c [data-pm]').forEach(function (i) { if (i.checked) l.push(i.getAttribute('data-pm')); });
          return api({ accion: 'salon_equipo', op: 'permisos', codigo: cod, permisos: l }).then(function (y) { if (y.ok) { dibujarEquipo(y); aviso('Permisos guardados. Se aplican en unos 2 minutos.'); } return y; }); });
    }; });
    c.querySelectorAll('[data-eqcp]').forEach(function (b) { b.onclick = function () { var l = b.getAttribute('data-eqcp'); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { aviso('Link copiado'); }, function () { prompt('Copiá el link:', l); }); }; });
    c.querySelectorAll('[data-eqx]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = 'Tocá de nuevo para quitar'; return; } b.disabled = true; api({ accion: 'salon_equipo', op: 'borrar', codigo: b.getAttribute('data-eqx') }).then(function (x) { hecho(x, 'Quitado'); }); }; });
    $('eq-m').onclick = function () { var b = this; if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = 'Tocá de nuevo para confirmar'; return; } b.disabled = true;
      api({ accion: 'salon_equipo', op: 'maestro' }).then(function (x) { if (!x.ok) { b.disabled = false; aviso(x.error); return; } aviso('Listo. Abriendo el link nuevo…'); setTimeout(function () { location.href = location.href.replace(/([?&]k=)[^&]*/, function (m, a) { return a + x.maestro; }); }, 1200); }); };
  }

  var HIQ = '', HIN = 60;
  function cargarHistorial() { if (ROL !== 'Dueño' || !$('hi')) return; api({ accion: 'salon_historial', quien: HIQ, n: HIN }).then(dibujarHistorial).catch(function () {}); }
  function dibujarHistorial(r) {
    var c = $('hi'); if (!c) return;
    if (!r.ok) { c.innerHTML = '<div class="meta">' + esc(r.error || 'No se pudo cargar el historial.') + '</div>'; return; }
    var h = '<div class="top2"><h2>Historial de cambios</h2><select class="in chico" style="width:auto;max-width:240px" id="hi-q" aria-label="Filtrar por persona"><option value="">Todos</option>' + r.quienes.map(function (q) { return '<option' + (q === HIQ ? ' selected' : '') + '>' + esc(q) + '</option>'; }).join('') + '</select></div>';
    h += '<p class="meta" style="margin:-4px 0 12px">Cada cambio hecho desde el panel, con quién y cuándo. También queda en la pestaña Historial de la planilla.</p>';
    h += r.filas.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Detalle</th></tr></thead><tbody>' + r.filas.map(function (x) {
      return '<tr><td class="hora" style="white-space:nowrap">' + esc(x.cuando.replace(/:\d{2}$/, '')) + '</td><td><span class="n">' + esc(x.quien) + '</span><div class="meta">' + esc(x.rol) + '</div></td><td>' + esc(x.que) + '</td><td class="meta">' + esc(x.detalle) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (r.filas.length >= HIN ? '<div class="acc" style="margin-top:10px"><button class="btn sec" id="hi-mas">Ver más</button></div>' : '') : '<div class="vacio">Todavía no hay cambios anotados.</div>';
    c.innerHTML = h;
    $('hi-q').onchange = function () { HIQ = this.value; HIN = 60; cargarHistorial(); };
    var mas = $('hi-mas'); if (mas) mas.onclick = function () { HIN += 100; mas.disabled = true; cargarHistorial(); };
  }

  // Navegación
  var tabViejo = window.tab;
  window.tab = function (t) {
    if (!TITULOS[t]) t = 'inicio';
    if (!puede(t)) t = PERMITIDAS[0];
    TAB = t;
    document.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    document.querySelectorAll('.tab').forEach(function (s) { s.classList.toggle('on', s.id === 't-' + t); });
    $('titulo').textContent = TITULOS[t];
    $('side').classList.remove('abierta'); $('velo').classList.remove('on');
    if (t !== 'ahora' && t !== 'cocina') cargarParte(t); else if (ULTIMO) { dibujarCocina(ULTIMO); }
    window.scrollTo(0, 0); try { sessionStorage.setItem('tab', t); } catch (e) {}
  };
  var cpViejo = window.cargarParte;
  window.cargarParte = function (p) {
    if (p === 'inicio') return api({ accion: 'salon_resumen' }).then(dibujarInicio).catch(function () {});
    if (p === 'reservas') { ULT.reservas = Date.now(); return api({ accion: 'salon_reservas', dia: RSDIA }).then(dibujarReservas2).catch(function () {}); }
    if (p === 'caja') return api({ accion: 'salon_caja', op: 'ver' }).then(dibujarCaja).catch(function () {});
    if (p === 'promos') return api({ accion: 'salon_promos', op: 'ver' }).then(dibujarPromos).catch(function () {});
    if (p === 'costos') return api({ accion: 'salon_costos', op: 'ver' }).then(dibujarCostos).catch(function () {});
    if (p === 'clientes') return api({ accion: 'salon_clientes' }).then(dibujarClientes).catch(function () {});
    if (p === 'ajustes') return api({ accion: 'salon_ajustes' }).then(dibujarAjustes).catch(function () {});
    return cpViejo(p);
  };
  var daViejo = window.dibujarAhora;
  window.dibujarAhora = function (r) { ULTIMO = r; daViejo(r); dibujarCocina(r); sellarPagados(r); };
  // Sello "Pagado" cuando Mercado Pago confirmó el pago (columna Pagado de Pedidos).
  function sellarPagados(r) {
    var cards = $('pd') ? $('pd').children : [];
    (r.pedidos || []).forEach(function (x, i) {
      var c = cards[i]; if (!c || !/^s[ií]/i.test(String(x.pagado || ''))) return;
      var t = c.querySelector('.top'); if (t && !t.querySelector('.pagado')) { var s = document.createElement('span'); s.className = 'pagado'; s.textContent = 'Pagado'; s.title = String(x.pagado); t.appendChild(s); }
    });
  }

  // ── Inicio ──
  function delta(a, b) { if (!b) return a ? '<span class="delta up">Primer día con ventas</span>' : ''; var d = Math.round((a - b) / b * 100); return '<span class="delta ' + (d >= 0 ? 'up' : 'down') + '">' + (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + '% contra ayer</span>'; }
  function dibujarInicio(r) {
    if (!r.ok) return fallo('in', r);
    var v = r.ventas, h = '';
    h += '<div class="grid kpis">' +
      kpiP('Vendido hoy', '<span class="money">' + pesos(v.total) + '</span>', delta(v.total, v.ayer)) +
      kpiP('Pedidos', v.n, v.abiertos ? v.abiertos + ' abiertos ahora' : 'Ninguno abierto') +
      kpiP('Ticket promedio', v.ticket ? pesos(v.ticket) : '—', v.n ? 'Por pedido' : '') +
      kpiP('Reservas de hoy', r.reservas.n, r.reservas.personas + ' personas') +
      kpiP('Mesas abiertas', r.mesas.abiertas + (r.mesas.total > r.mesas.abiertas ? '<small class="meta"> / ' + r.mesas.total + '</small>' : ''), r.mesas.llamados ? r.mesas.llamados + ' llamando' : 'Nadie llamando') + '</div>';
    var horas = []; var max = 1; v.porHora.forEach(function (x) { max = Math.max(max, x.total); });
    var desde = v.porHora.length ? Math.min(v.porHora[0].hora, 11) : 11, hasta = v.porHora.length ? Math.max(v.porHora[v.porHora.length - 1].hora, 23) : 23, por = {};
    v.porHora.forEach(function (x) { por[x.hora] = x.total; });
    for (var i = desde; i <= hasta; i++) horas.push('<div title="' + pesos(por[i] || 0) + '"><b style="height:' + Math.round((por[i] || 0) / max * 100) + '%"></b><small>' + i + '</small></div>');
    h += '<div class="dash">';
    h += '<div class="card c8"><div class="top2"><h2>Ventas por hora</h2><span class="pill">' + pesos(v.total) + ' en ' + v.n + ' pedidos</span></div><div class="barras">' + horas.join('') + '</div></div>';
    var av = [];
    if (!r.caja.abierta) av.push(['caja', 'La caja está cerrada', 'Abrila para llevar el control del efectivo del día.']);
    if (r.mesas.llamados) av.push(['ahora', r.mesas.llamados + (r.mesas.llamados === 1 ? ' mesa está llamando' : ' mesas están llamando'), 'Mirá Pedidos.']);
    if (r.opiniones) av.push(['opiniones', r.opiniones + (r.opiniones === 1 ? ' opinión nueva' : ' opiniones nuevas'), 'Respondé antes de que se enfríe.']);
    if (r.reservas.senaPendiente) av.push(['reservas', r.reservas.senaPendiente + ' reserva' + (r.reservas.senaPendiente === 1 ? '' : 's') + ' sin seña', 'Mandales el link de pago.']);
    if (r.bajos.length) av.push(['costos', 'Se está acabando: ' + r.bajos.slice(0, 3).join(', ') + (r.bajos.length > 3 ? '…' : ''), 'Reponé o contá el stock.']);
    if (r.sinStock.length) av.push(['carta', r.sinStock.length + ' plato' + (r.sinStock.length === 1 ? '' : 's') + ' sin stock', r.sinStock.slice(0, 3).join(', ') + (r.sinStock.length > 3 ? '…' : '')]);
    h += '<div class="card c4"><h2>Para atender</h2>' + (av.length ? av.map(function (a) { return '<button class="aviso" data-ir="' + a[0] + '">' + I.alerta + '<span><b>' + esc(a[1]) + '</b><br><span class="meta">' + esc(a[2]) + '</span></span></button>'; }).join('') : '<div class="aviso ok">' + I.ok + '<span><b>Todo en orden</b><br><span class="meta">No hay nada pendiente.</span></span></div>') + '</div>';
    h += '<div class="card c4"><div class="top2"><h2>Próximas reservas</h2><button class="btn sec chico" data-ir="reservas">Ver todas</button></div>' + (r.reservas.proximas.length ? r.reservas.proximas.map(function (x) { return '<div class="fila"><span class="hora">' + esc(x.hora) + '</span><span class="n">' + esc(x.nombre) + '</span><span class="meta">' + x.personas + ' p.' + (x.mesa ? ' · Mesa ' + x.mesa : '') + '</span><span class="' + cls(x.estado) + '">' + esc(x.estado) + '</span></div>'; }).join('') : '<div class="meta">No quedan reservas para hoy.</div>') + '</div>';
    h += '<div class="card c4"><h2>Lo más vendido hoy</h2>' + (v.top.length ? barras(v.top, function (x) { return x.plato; }) : '<div class="meta">Todavía no hay ventas hoy.</div>') + '</div>';
    var tipos = Object.keys(v.porTipo);
    h += '<div class="card c4"><h2>Cómo pidieron</h2>' + (tipos.length ? barras(tipos.map(function (k) { return { t: k, n: v.porTipo[k] }; }), function (x) { return x.t; }) : '<div class="meta">Sin pedidos todavía.</div>') +
      (r.promos.length ? '<div class="meta" style="margin-top:8px">Promos de hoy: <b>' + r.promos.map(esc).join(', ') + '</b></div>' : '') + '</div>';
    h += '</div>';
    $('in').innerHTML = h;
    $('in').querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { tab(b.getAttribute('data-ir')); }; });
  }
  function kpiP(t, v, s) { return '<div class="card kpi"><span class="tipo">' + t + '</span><span class="big">' + v + '</span>' + (s ? '<span class="meta">' + s + '</span>' : '') + '</div>'; }

  // ── Cocina ──
  var FL = { Nuevo: 'En preparación', 'En preparación': 'Listo' };
  function dibujarCocina(r) {
    var k = $('kds'); if (!k) return;
    var peds = (r.pedidos || []).filter(function (p) { return ['Nuevo', 'En preparación', 'Listo', 'En camino'].indexOf(p.estado) >= 0; });
    var cols = [['Nuevo', 'Para hacer'], ['En preparación', 'En preparación'], ['Listo', 'Listo para entregar']];
    badge('cocina', peds.filter(function (p) { return p.estado === 'Nuevo'; }).length);
    k.innerHTML = cols.map(function (c) {
      var ps = peds.filter(function (p) { return c[0] === 'Listo' ? (p.estado === 'Listo' || p.estado === 'En camino') : p.estado === c[0]; });
      return '<div class="col"><h3>' + c[1] + ' <b>' + ps.length + '</b></h3>' + (ps.map(function (p) {
        var m = minDesde(p.hora), t = c[0] === 'Listo' ? '' : m >= 25 ? ' t2' : m >= 15 ? ' t1' : '';
        var quien = p.tipo === 'Mesa' ? esc(p.dir || p.nombre) + (p.nombre.indexOf(' · ') > 0 ? ' · ' + esc(p.nombre.split(' · ')[1]) : '') : esc(p.nombre || 'Sin nombre');
        var sig = c[0] === 'Listo' ? (p.tipo === 'Delivery' && p.estado === 'Listo' ? 'En camino' : 'Entregado') : FL[c[0]];
        var txt = { 'En preparación': 'Empezar', Listo: 'Listo', 'En camino': 'Salió', Entregado: 'Entregado' }[sig];
        var ant = { 'En preparación': 'Nuevo', Listo: 'En preparación', 'En camino': 'Listo' }[p.estado];
        return '<div class="com' + t + '"><div class="cab"><span><small>' + esc(p.tipo || 'Pedido') + ' · ' + esc(p.hora) + '</small><b>' + quien + '</b></span><span class="tmr">' + m + ' min</span></div>' +
          '<ul>' + String(p.pedido || '').split(/,\s*/).map(function (x) { var mm = x.match(/^(\d+)\s*x\s*(.+)$/i); return '<li>' + (mm ? '<em>' + mm[1] + '</em>' + esc(mm[2]) : esc(x)) + '</li>'; }).join('') + '</ul>' +
          (p.notas ? '<div class="nota">' + esc(p.notas) + '</div>' : '') +
          '<div class="pie">' + (ant ? '<button class="deshacer" data-id="' + esc(p.id) + '" data-h="Pedidos" data-e="' + ant + '">↶ Deshacer</button>' : '<span></span>') +
          '<button class="btn' + (c[0] === 'Nuevo' ? ' acc' : '') + '" data-id="' + esc(p.id) + '" data-h="Pedidos" data-e="' + sig + '">' + txt + '</button></div></div>';
      }).join('') || '<div class="meta" style="padding:6px">Nada por acá.</div>') + '</div>';
    }).join('');
    ligar(k, cargarAhora);
  }

  // ── Reservas (por día, con seña) ──
  function dibujarReservas2(r) {
    if (!r.ok) return fallo('rs', r);
    var s = r.sena, h = '<div class="dias" style="margin-bottom:14px">' + r.semana.map(function (d) { return '<button data-dia="' + d.dia + '"' + (d.dia === r.dia ? ' class="on"' : '') + '>' + esc(d.etiqueta) + '</button>'; }).join('') + '</div>';
    h += '<div class="grid kpis">' + kpiP('Reservas', r.resumen.n, r.fecha) + kpiP('Personas', r.resumen.personas, '') + kpiP('Sin confirmar', r.resumen.pendientes, '') + (s.activa ? kpiP('Seña pendiente', r.resumen.senas, pesos(s.monto) + ' por persona desde ' + s.desde) : '') + '</div>';
    h += r.reservas.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Hora</th><th>Nombre</th><th class="r">Personas</th><th>Mesa</th><th>Sector</th><th>Estado</th>' + (s.activa ? '<th>Seña</th>' : '') + '<th></th></tr></thead><tbody>' + r.reservas.map(function (x) {
      var b = '';
      if (x.estado === 'Pendiente') b += boton('Reservas', x.id, 'Confirmada', 'Confirmar', true);
      if (r.dia === 0 && (x.estado === 'Pendiente' || x.estado === 'Confirmada')) b += boton('Reservas', x.id, 'Llegó') + boton('Reservas', x.id, 'No vino', 'No vino', true);
      var msj = x.sena === 'Pendiente' ? 'Hola ' + x.nombre.split(' ')[0] + ', para confirmar tu reserva de ' + x.personas + ' personas a las ' + x.hora + ' te pedimos una seña de ' + pesos(x.senaMonto) + (s.link ? ': ' + s.link : s.alias ? '. Alias: ' + s.alias : '.') : '';
      var sena = s.activa ? '<td>' + (x.sena ? '<span class="' + cls(x.sena) + '">' + esc(x.sena) + (x.senaMonto && x.sena !== 'Sin seña' ? ' · ' + pesos(x.senaMonto) : '') + '</span>' : '<span class="meta">—</span>') +
        (x.sena === 'Pendiente' ? ' <button class="btn sec chico" data-sena="' + esc(x.id) + '" data-se="Pagada">Pagada</button>' : '') + '</td>' : '';
      return '<tr><td class="hora">' + esc(x.hora || '--:--') + '</td><td><span class="n">' + esc(x.nombre || 'Sin nombre') + '</span>' + (x.notas ? '<div class="meta">' + esc(x.notas) + '</div>' : '') + '</td><td class="r">' + x.personas + '</td><td>' + selMesa(r.mesas, x) + '</td><td>' + esc([x.sector, x.ocasion].filter(Boolean).join(' · ')) + '</td>' +
        '<td><span class="' + cls(x.estado) + '">' + esc(x.estado) + '</span></td>' + sena + '<td><div class="btns" style="justify-content:flex-end">' + (x.wa ? '<a class="btn sec chico" href="https://wa.me/' + esc(x.wa) + (msj ? '?text=' + encodeURIComponent(msj) : '') + '" target="_blank" rel="noopener">' + (msj ? 'Pedir seña' : 'WhatsApp') + '</a>' : '') + b + '</div></td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="vacio">No hay reservas para ' + (r.dia === 0 ? 'hoy' : 'ese día') + '.</div>';
    $('rs').innerHTML = h; $('nr').textContent = r.reservas.length;
    if (r.dia === 0) badge('reservas', r.reservas.filter(function (x) { return x.estado === 'Pendiente' || x.estado === 'Confirmada'; }).length);
    $('rs').querySelectorAll('[data-dia]').forEach(function (b) { b.onclick = function () { RSDIA = +b.getAttribute('data-dia'); cargarParte('reservas'); }; });
    $('rs').querySelectorAll('[data-sena]').forEach(function (b) { b.onclick = function () { b.disabled = true; api({ accion: 'salon_reservas', op: 'sena', id: b.getAttribute('data-sena'), estado: b.getAttribute('data-se'), dia: RSDIA }).then(function (x) { if (!x.ok) { b.disabled = false; aviso(x.error); return; } aviso('Seña marcada como pagada'); dibujarReservas2(x); }); }; });
    $('rs').querySelectorAll('[data-rmesa]').forEach(function (sel) { sel.onchange = function () { sel.disabled = true; api({ accion: 'salon_reservas', op: 'mesa', id: sel.getAttribute('data-rmesa'), mesa: sel.value, dia: RSDIA }).then(function (x) { if (!x.ok) { sel.disabled = false; aviso(x.error); return; } aviso(sel.value ? 'Mesa ' + sel.value + ' apartada' : 'Mesa liberada'); dibujarReservas2(x); }).catch(function () { sel.disabled = false; aviso('Sin conexión. Probá de nuevo.'); }); }; });
    ligar($('rs'), function () { cargarParte('reservas'); });
    RSUL = r;
  }
  var RSUL = null;
  function selMesa(mesas, x) {
    if (!mesas || !mesas.length) return '<span class="meta">—</span>';
    return '<select class="in chico' + (x.choca ? ' mal' : '') + '" data-rmesa="' + esc(x.id) + '" aria-label="Mesa de ' + esc(x.nombre) + '"><option value="">Sin mesa</option>' + mesas.map(function (m) { return '<option value="' + m + '"' + (m === x.mesa ? ' selected' : '') + '>Mesa ' + m + '</option>'; }).join('') + '</select>' + (x.choca ? '<div class="meta mal-t">Se superpone con otra reserva</div>' : '');
  }
  window.nuevaReserva = function () {
    var d = new Date(), hh = String(Math.min(23, d.getHours() + 1)).padStart(2, '0') + ':00', iso = function (x) { return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    var dd = new Date(Date.now() + RSDIA * 864e5);
    abrir('Cargar reserva', '<label class="f" for="r-n">Nombre</label><input class="in" id="r-n" maxlength="60" autocomplete="off"><div class="fila3"><div><label class="f" for="r-f">Día</label><input class="in" id="r-f" type="date" value="' + iso(dd) + '" min="' + iso(d) + '"></div><div><label class="f" for="r-h">Hora</label><input class="in" id="r-h" type="time" value="' + hh + '"></div><div><label class="f" for="r-p">Personas</label><input class="in" id="r-p" type="number" min="1" max="60" value="2"></div></div>' + (RSUL && RSUL.mesas && RSUL.mesas.length ? '<label class="f" for="r-m">Mesa (opcional)</label><select class="in" id="r-m"><option value="">Sin mesa por ahora</option>' + RSUL.mesas.map(function (m) { return '<option value="' + m + '">Mesa ' + m + '</option>'; }).join('') + '</select>' : '') + '<label class="f" for="r-s">Sector (opcional)</label><input class="in" id="r-s" maxlength="40" placeholder="Salón, terraza…"><label class="f" for="r-w">WhatsApp (opcional)</label><input class="in" id="r-w" inputmode="tel" placeholder="11 2345 6789"><label class="f" for="r-o">Notas (opcional)</label><input class="in" id="r-o" maxlength="200">',
      function () { var f = val('r-f').split('-'); return api({ accion: 'salon_reserva', form: { nombre: val('r-n'), fecha: f.length === 3 ? f[2] + '/' + f[1] + '/' + f[0] : '', hora: val('r-h'), personas: val('r-p'), sector: val('r-s'), wa: val('r-w'), notas: val('r-o') } }).then(function (r) {
        var m = $('r-m') ? $('r-m').value : '';
        if (r.ok && m && r.id) return api({ accion: 'salon_reservas', op: 'mesa', id: r.id, mesa: m, dia: RSDIA }).then(function (x) { if (x.ok) dibujarReservas2(x); return { ok: true }; });
        if (r.ok) cargarParte('reservas'); return r; }); });
  };

  // ── Caja ──
  function dibujarCaja(r) {
    if (!r.ok) return fallo('cj', r);
    CJ = r; var c = r.cuenta, a = r.abierta, h = '';
    h += '<div class="card" style="margin-bottom:18px"><div class="hero"><div class="mini"><span>' + (a ? 'Caja abierta desde ' + esc(a.desde.replace(/^\d{2}\/\d{2}\/\d{4}\s*/, '')) : 'Caja cerrada · ventas de hoy') + '</span><span class="num money">' + pesos(c.ventas) + '</span><span class="meta">' + c.n + ' pedidos</span></div>' +
      (a ? '<div class="mini"><span>Efectivo que tiene que haber</span><b>' + pesos(c.esperadoEfectivo) + '</b><span class="meta">Inicio ' + pesos(c.inicial) + ' · ingresos ' + pesos(c.ingresos) + ' · egresos ' + pesos(c.egresos) + '</span></div>' : '') +
      '<div class="btns">' + (a ? '<button class="btn sec" id="cj-in">+ Ingreso</button><button class="btn sec" id="cj-eg">− Egreso</button><button class="btn acc" id="cj-ce">Cerrar caja</button>' : '<button class="btn acc" id="cj-ab">Abrir caja</button>') + '</div></div></div>';
    h += '<div class="dash"><div class="c6"><h2>Ventas por medio de pago</h2><div class="tw"><table class="tabla"><thead><tr><th>Medio</th><th class="r">Pedidos</th><th class="r">Total</th><th class="r">%</th></tr></thead><tbody>' +
      c.medios.filter(function (m) { return m.n || m.medio !== 'Sin definir'; }).map(function (m) { return '<tr class="clic' + (CJF === m.medio ? ' sel' : '') + '" data-cjf="' + esc(m.medio) + '"><td class="n">' + esc(m.medio) + '</td><td class="r">' + m.n + '</td><td class="r">' + pesos(m.total) + '</td><td class="r meta">' + (c.ventas ? Math.round(m.total / c.ventas * 100) : 0) + '%</td></tr>'; }).join('') +
      '<tr class="suma"><td class="n">Total</td><td class="r">' + c.n + '</td><td class="r">' + pesos(c.ventas) + '</td><td></td></tr></tbody></table></div>' +
      '<h2 style="margin-top:18px">Cómo se vendió</h2><div class="tw"><table class="tabla"><tbody>' +
      '<tr><td class="n">Ticket promedio</td><td class="r">' + (c.n ? pesos(c.ventas / c.n) : '—') + '</td><td></td></tr>' +
      (c.porTipo || []).map(function (t) { return '<tr><td class="n">' + esc(t.tipo) + '</td><td class="r">' + pesos(t.total) + '</td><td class="r meta">' + t.n + (t.n === 1 ? ' pedido' : ' pedidos') + '</td></tr>'; }).join('') +
      '<tr class="clic" data-cjf="Cancelados"><td class="n">Cancelados</td><td class="r">' + pesos((c.cancelados || {}).total || 0) + '</td><td class="r meta">' + ((c.cancelados || {}).n || 0) + ' sin cobrar</td></tr>' +
      '</tbody></table></div></div>';
    h += '<div class="c6"><h2>Pedidos sin medio de pago <b>' + c.sinPago.length + '</b></h2>' + (c.sinPago.length ? '<div class="tw"><table class="tabla"><tbody>' + c.sinPago.map(function (p) { return '<tr><td class="hora">' + esc(p.hora) + '</td><td class="n">' + esc(p.nombre) + '<div class="meta">' + esc(p.tipo) + '</div></td><td class="r">' + pesos(p.total) + '</td><td><select class="in" data-pg="' + esc(p.id) + '" style="padding:6px 8px;font-size:13px"><option value="">Cobrado con…</option>' + r.pagos.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="vacio">Todos los pedidos tienen medio de pago.</div>') + '</div></div>';
    if (a) h += '<h2>Movimientos de esta caja</h2>' + (r.movs.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Hora</th><th>Tipo</th><th>Detalle</th><th>Medio</th><th class="r">Monto</th></tr></thead><tbody>' + r.movs.map(function (m) { return '<tr><td class="hora">' + esc(m.cuando) + '</td><td><span class="chip ' + (m.tipo === 'Egreso' ? 'e-No-vino' : 'e-Llegó') + '">' + m.tipo + '</span></td><td>' + esc(m.detalle) + '</td><td>' + esc(m.medio) + '</td><td class="r">' + (m.tipo === 'Egreso' ? '−' : '') + pesos(m.monto) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="vacio" style="margin-bottom:22px">Sin ingresos ni egresos todavía.</div>');
    var det = (c.detalle || []).filter(function (p) { return !CJF || (CJF === 'Cancelados' ? p.cancelado : !p.cancelado && p.pago === CJF); });
    h += '<div class="top2" style="margin-top:22px"><h2>Detalle de ventas' + (a ? ' de esta caja' : ' de hoy') + '</h2><div class="dias">' + ['', 'Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta', 'Sin definir', 'Cancelados'].map(function (f) { return '<button data-cjf="' + f + '"' + (f === CJF ? ' class="on"' : '') + '>' + (f || 'Todos') + '</button>'; }).join('') + '</div></div>' +
      (det.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Hora</th><th>Cliente o mesa</th><th>Pedido</th><th>Tipo</th><th>Medio</th><th class="r">Total</th></tr></thead><tbody>' + det.map(function (p) {
        return '<tr' + (p.cancelado ? ' style="opacity:.5;text-decoration:line-through"' : '') + '><td class="hora">' + esc(p.hora) + '</td><td class="n">' + esc(p.mesa ? 'Mesa ' + p.mesa : p.nombre || 'Sin nombre') + '</td><td class="meta" style="max-width:320px">' + esc(p.pedido) + '</td><td>' + esc(p.tipo) + '</td><td>' + esc(p.pago) + '</td><td class="r">' + pesos(p.total) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="vacio">No hay ventas' + (CJF ? ' con ' + esc(CJF.toLowerCase()) : '') + ' en este período.</div>');
    h += '<h2>Cierres anteriores</h2>' + (r.cierres.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Cierre</th><th>Ventas</th><th class="r">Esperado</th><th class="r">Contado</th><th class="r">Diferencia</th></tr></thead><tbody>' + r.cierres.map(function (x) { var d = x.diferencia || 0; return '<tr><td class="hora">' + esc(x.cuando) + '</td><td class="meta">' + esc(x.detalle) + '</td><td class="r">' + pesos(x.esperado) + '</td><td class="r">' + pesos(x.monto) + '</td><td class="r"><span class="chip ' + (d === 0 ? 'e-Llegó' : d > 0 ? 'e-Confirmada' : 'e-No-vino') + '">' + (d > 0 ? '+' : d < 0 ? '−' : '') + pesos(Math.abs(d)) + '</span></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="vacio">Todavía no cerraste ninguna caja.</div>');
    $('cj').innerHTML = h;
    $('cj').querySelectorAll('[data-cjf]').forEach(function (x) { x.onclick = function () { var f = x.getAttribute('data-cjf'); CJF = CJF === f && x.tagName === 'TR' ? '' : f; dibujarCaja(CJ); }; });
    var b = function (id, f) { var e = $(id); if (e) e.onclick = f; };
    b('cj-ab', function () { abrir('Abrir caja', '<label class="f" for="c-m">¿Con cuánto efectivo arrancás? (cambio)</label><input class="in" id="c-m" inputmode="numeric" placeholder="0">', function () { return api({ accion: 'salon_caja', op: 'abrir', monto: val('c-m') }).then(function (x) { if (x.ok) dibujarCaja(x); return x; }); }); });
    var mov = function (tipo) { abrir(tipo === 'Egreso' ? 'Registrar egreso' : 'Registrar ingreso', '<div class="fila2"><div><label class="f" for="c-m">Monto</label><input class="in" id="c-m" inputmode="numeric"></div><div><label class="f" for="c-md">Medio</label><select class="in" id="c-md">' + r.pagos.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></div></div><label class="f" for="c-d">' + (tipo === 'Egreso' ? '¿En qué se gastó?' : '¿De qué es?') + '</label><input class="in" id="c-d" maxlength="120" placeholder="' + (tipo === 'Egreso' ? 'Proveedor de verduras, hielo…' : 'Cambio extra, venta de mostrador…') + '">', function () { return api({ accion: 'salon_caja', op: 'mov', tipo: tipo, monto: val('c-m'), medio: val('c-md'), detalle: val('c-d') }).then(function (x) { if (x.ok) dibujarCaja(x); return x; }); }); };
    b('cj-in', function () { mov('Ingreso'); }); b('cj-eg', function () { mov('Egreso'); });
    b('cj-ce', function () {
      abrir('Cerrar caja', '<p class="meta">Contá el efectivo del cajón. Tiene que haber <b>' + pesos(c.esperadoEfectivo) + '</b>.</p><label class="f" for="c-m">Efectivo contado</label><input class="in" id="c-m" inputmode="numeric"><p class="meta" id="c-dif" style="margin-top:8px"></p><label class="f" for="c-d">Nota (opcional)</label><input class="in" id="c-d" maxlength="80">',
        function () { return api({ accion: 'salon_caja', op: 'cerrar', monto: val('c-m'), detalle: val('c-d') }).then(function (x) { if (x.ok) { dibujarCaja(x); var d = x.cerrada.diferencia; aviso(d === 0 ? 'Caja cerrada, sin diferencias' : 'Caja cerrada con diferencia de ' + (d > 0 ? '+' : '−') + pesos(Math.abs(d))); } return x; }); });
      $('m-ok').textContent = 'Cerrar caja';
      $('c-m').oninput = function () { var n = Number(String(this.value).replace(/\D/g, '')) || 0, d = n - c.esperadoEfectivo; $('c-dif').innerHTML = this.value ? (d === 0 ? 'Justo, sin diferencia.' : 'Diferencia: <b class="' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '−') + pesos(Math.abs(d)) + '</b>') : ''; };
    });
    $('cj').querySelectorAll('[data-pg]').forEach(function (s) { s.onchange = function () { if (!s.value) return; s.disabled = true; api({ accion: 'salon_pago', id: s.getAttribute('data-pg'), pago: s.value }).then(function (x) { if (!x.ok) { s.disabled = false; aviso(x.error); return; } aviso('Guardado'); cargarParte('caja'); }); }; });
  }

  // ── Promociones ──
  var DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  function descPromo(p) {
    if (p.tipo === 'Combo') return p.platos.join(' + ') + ' a ' + pesos(p.precio);
    if (p.tipo === '2x1') return '2x1 en ' + (p.platos.join(', ') || 'toda la carta');
    if (p.tipo === 'Segunda unidad') return p.pct + '% off en la segunda unidad de ' + (p.platos.join(', ') || 'toda la carta');
    return p.pct + '% off en ' + (p.platos.join(', ') || 'toda la carta');
  }
  function dibujarPromos(r) {
    if (!r.ok) return fallo('pr', r);
    PR = r;
    $('pr').innerHTML = '<p class="ayuda">Las promos activas se aplican solas en los pedidos de la mesa, del panel y de WhatsApp, y el descuento queda anotado en el pedido.</p>' + (r.promos.length ? '<div class="grid">' + r.promos.map(function (p) {
      return '<div class="card"><div class="top2"><span class="chip">' + esc(p.tipo) + '</span>' + (p.hoy ? '<span class="chip e-Llegó">Activa hoy</span>' : p.activa ? '<span class="chip">Otro día</span>' : '<span class="chip e-No-vino">Pausada</span>') + '</div>' +
        '<div class="big">' + esc(p.nombre) + '</div><div class="meta">' + esc(descPromo(p)) + '</div><div class="meta">Días: ' + esc(p.dias) + '</div>' +
        '<div class="pie"><label class="switch" style="padding:0"><span class="tg"><input type="checkbox" data-act="' + esc(p.nombre) + '"' + (p.activa ? ' checked' : '') + '><span></span></span></label><button class="btn sec chico" data-ep="' + esc(p.nombre) + '">Editar</button></div></div>';
    }).join('') + '</div>' : '<div class="vacio">Todavía no hay promos. Creá un 2x1, un combo o un descuento por día.</div>');
    $('pr').querySelectorAll('[data-ep]').forEach(function (b) { b.onclick = function () { editarPromo(b.getAttribute('data-ep')); }; });
    $('pr').querySelectorAll('[data-act]').forEach(function (x) { x.onchange = function () { api({ accion: 'salon_promos', op: 'activar', original: x.getAttribute('data-act'), activa: x.checked }).then(function (y) { if (y.ok) { dibujarPromos(y); aviso(x.checked ? 'Promo activada' : 'Promo pausada'); } else aviso(y.error); }); }; });
  }
  function editarPromo(nombre) {
    var cargar = PR ? Promise.resolve(PR) : api({ accion: 'salon_promos', op: 'ver' });
    cargar.then(function (r) {
      PR = r; var p = r.promos.filter(function (x) { return x.nombre === nombre; })[0] || { nombre: '', tipo: '2x1', platos: [], precio: '', pct: '', dias: 'Todos', activa: true };
      var dias = p.dias === 'Todos' ? DIAS.slice() : p.dias.split(/,\s*/);
      abrir(nombre ? 'Editar promo' : 'Nueva promo', '<label class="f" for="pr-n">Nombre</label><input class="in" id="pr-n" maxlength="60" value="' + esc(p.nombre) + '" placeholder="Martes de 2x1, Combo burger…">' +
        '<label class="f">Tipo</label>' + seg('pr-t', r.tipos, p.tipo) + '<div id="pr-x"></div>' +
        '<label class="f">Platos</label><div class="picker" id="pr-p">' + r.platos.map(function (x, i) { return '<label class="pk chk" style="padding:8px 12px"><input type="checkbox" value="' + esc(x) + '"' + (p.platos.indexOf(x) >= 0 ? ' checked' : '') + '><span class="n">' + esc(x) + '</span></label>'; }).join('') + '</div>' +
        '<label class="f">Días</label><div class="dias" id="pr-d">' + DIAS.map(function (d) { return '<button type="button" data-d="' + d + '"' + (dias.indexOf(d) >= 0 ? ' class="on"' : '') + '>' + d + '</button>'; }).join('') + '</div>' +
        (nombre ? '<button type="button" class="link-x" id="pr-b">Borrar esta promo</button>' : ''),
        function () {
          var pl = []; document.querySelectorAll('#pr-p input:checked').forEach(function (i) { pl.push(i.value); });
          var ds = []; document.querySelectorAll('#pr-d button.on').forEach(function (b) { ds.push(b.getAttribute('data-d')); });
          return api({ accion: 'salon_promos', op: 'guardar', original: nombre, nombre: val('pr-n'), tipo: segVal('pr-t'), platos: pl, precio: val('pr-pr'), pct: val('pr-pc'), dias: ds, activa: p.activa }).then(function (x) { if (x.ok) dibujarPromos(x); return x; });
        });
      var extra = function (t) { $('pr-x').innerHTML = t === 'Combo' ? '<label class="f" for="pr-pr">Precio del combo</label><input class="in" id="pr-pr" inputmode="numeric" value="' + (p.precio || '') + '"><p class="meta" style="margin-top:6px">Elegí abajo los platos que forman el combo.</p>' : (t === 'Segunda unidad' || t === 'Descuento') ? '<label class="f" for="pr-pc">Porcentaje de descuento</label><input class="in" id="pr-pc" inputmode="numeric" value="' + (p.pct || '') + '" placeholder="50">' + (t === 'Descuento' ? '<p class="meta" style="margin-top:6px">Si no elegís platos, vale para toda la carta.</p>' : '') : '<p class="meta" style="margin-top:8px">Cada 2 unidades del mismo plato, una es gratis.</p>'; };
      extra(p.tipo); ligarSeg('pr-t', extra);
      document.querySelectorAll('#pr-d button').forEach(function (b) { b.onclick = function () { b.classList.toggle('on'); }; });
      var x = $('pr-b'); if (x) x.onclick = function () { if (x.getAttribute('data-ok') !== '1') { x.setAttribute('data-ok', '1'); x.textContent = 'Tocá de nuevo para borrarla'; return; } api({ accion: 'salon_promos', op: 'borrar', original: nombre }).then(function (y) { cerrar(); if (y.ok) { dibujarPromos(y); aviso('Promo borrada'); } }); };
    });
  }

  // ── Costos ──
  function margenCls(m) { return m == null ? '' : m < 50 ? 'm-b' : m < 65 ? 'm-m' : 'm-a'; }
  function dibujarCostos(r) {
    if (!r.ok) return fallo('cs', r);
    CS = r; var h = '';
    if (CSSUB === 'platos') {
      var con = r.platos.filter(function (p) { return p.receta.length; }), prom = con.length ? Math.round(con.reduce(function (s, p) { return s + (p.margen || 0); }, 0) / con.length) : 0;
      h += '<div class="grid kpis">' + kpiP('Platos con receta', con.length + '<small class="meta"> / ' + r.platos.length + '</small>', con.length < r.platos.length ? 'Cargá la receta para saber cuánto ganás' : 'Toda la carta tiene costo') +
        kpiP('Margen promedio', con.length ? '<span class="marg ' + margenCls(prom) + '">' + prom + '%</span>' : '—', 'Precio menos costo de ingredientes') +
        kpiP('Ingredientes', r.ingredientes.length, r.ingredientes.filter(function (i) { return i.bajo; }).length + ' por acabarse') + '</div>';
      h += r.ingredientes.length ? '' : '<div class="vacio" style="margin-bottom:16px">Primero cargá los ingredientes con su costo en la pestaña <b>Ingredientes y stock</b>.</div>';
      h += '<div class="tw"><table class="tabla"><thead><tr><th>Plato</th><th class="r">Precio</th><th class="r">Costo</th><th class="r">Ganancia</th><th class="r">Margen</th><th></th></tr></thead><tbody>' + r.platos.map(function (p) {
        return '<tr><td><span class="n">' + esc(p.plato) + '</span><div class="meta">' + esc(p.cat) + (p.falta.length ? ' · falta costo de ' + esc(p.falta.join(', ')) : '') + '</div></td><td class="r">' + pesos(p.precio) + '</td><td class="r">' + (p.receta.length ? pesos(p.costo) : '—') + '</td><td class="r">' + (p.ganancia == null ? '—' : pesos(p.ganancia)) + '</td>' +
          '<td class="r"><span class="marg ' + margenCls(p.margen) + '">' + (p.margen == null ? '—' : p.margen + '%') + '</span></td><td class="r"><button class="btn sec chico" data-rec="' + esc(p.plato) + '">' + (p.receta.length ? 'Receta' : '+ Receta') + '</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    } else {
      h += '<div class="acc"><button class="btn acc" id="cs-ni">' + I.mas + 'Agregar ingrediente</button></div><p class="ayuda">El stock es lo que contaste. El panel le resta lo que se vende desde ese momento, según las recetas. Cuando vuelvas a contar, actualizalo.</p>';
      h += r.ingredientes.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Ingrediente</th><th class="r">Costo</th><th class="r">Contado</th><th class="r">Usado</th><th class="r">Queda</th><th class="r">Mínimo</th><th></th></tr></thead><tbody>' + r.ingredientes.map(function (i) {
        var u = esc(i.unidad);
        return '<tr><td class="n">' + esc(i.nombre) + '<div class="meta">' + (i.contado ? 'Contado el ' + esc(i.contado) : 'Sin stock cargado') + '</div></td><td class="r">' + pesos(i.costo) + ' / ' + u + '</td><td class="r">' + (i.contado ? i.stock + ' ' + u : '—') + '</td><td class="r">' + (i.usado ? i.usado + ' ' + u : '—') + '</td>' +
          '<td class="r">' + (i.contado ? '<span class="chip ' + (i.bajo ? 'e-No-vino' : 'e-Llegó') + '">' + i.actual + ' ' + u + '</span>' : '—') + '</td><td class="r">' + (i.minimo ? i.minimo + ' ' + u : '—') + '</td><td class="r"><button class="btn sec chico" data-ing="' + esc(i.nombre) + '">Editar</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="vacio">No hay ingredientes cargados.</div>';
    }
    $('cs').innerHTML = h;
    $('cs').querySelectorAll('[data-rec]').forEach(function (b) { b.onclick = function () { editarReceta(b.getAttribute('data-rec')); }; });
    $('cs').querySelectorAll('[data-ing]').forEach(function (b) { b.onclick = function () { editarIng(b.getAttribute('data-ing')); }; });
    var ni = $('cs-ni'); if (ni) ni.onclick = function () { editarIng(''); };
  }
  function editarIng(nombre) {
    var i = (CS.ingredientes.filter(function (x) { return x.nombre === nombre; })[0]) || { nombre: '', unidad: 'kg', costo: '', actual: '', minimo: '', contado: '' };
    abrir(nombre ? 'Editar ingrediente' : 'Agregar ingrediente', '<label class="f" for="i-n">Nombre</label><input class="in" id="i-n" maxlength="60" value="' + esc(i.nombre) + '" placeholder="Queso muzzarella">' +
      '<div class="fila2"><div><label class="f" for="i-u">Unidad</label><select class="in" id="i-u">' + ['kg', 'g', 'litro', 'ml', 'unidad', 'docena', 'paquete'].map(function (u) { return '<option' + (u === i.unidad ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div><div><label class="f" for="i-c">Costo por unidad</label><input class="in" id="i-c" inputmode="decimal" value="' + (i.costo || '') + '" placeholder="8000"></div></div>' +
      '<div class="fila2"><div><label class="f" for="i-s">Stock (lo que hay hoy)</label><input class="in" id="i-s" inputmode="decimal" value="' + (i.contado ? i.actual : '') + '" placeholder="Opcional"></div><div><label class="f" for="i-m">Avisar cuando quede menos de</label><input class="in" id="i-m" inputmode="decimal" value="' + (i.minimo || '') + '" placeholder="Opcional"></div></div>' +
      (nombre ? '<button type="button" class="link-x" id="i-b">Quitar ingrediente</button>' : ''),
      function () { return api({ accion: 'salon_costos', op: 'ing_guardar', original: nombre, nombre: val('i-n'), unidad: val('i-u'), costo: val('i-c'), stock: val('i-s'), minimo: val('i-m') }).then(function (x) { if (x.ok) dibujarCostos(x); return x; }); });
    var b = $('i-b'); if (b) b.onclick = function () { api({ accion: 'salon_costos', op: 'ing_borrar', original: nombre }).then(function (x) { if (!x.ok) { $('m-e').textContent = x.error; return; } cerrar(); dibujarCostos(x); aviso('Ingrediente quitado'); }); };
  }
  function editarReceta(plato) {
    var p = CS.platos.filter(function (x) { return x.plato === plato; })[0], ings = CS.ingredientes;
    if (!ings.length) { CSSUB = 'ing'; subCostos(); aviso('Primero cargá los ingredientes'); return; }
    var filas = p.receta.length ? p.receta.slice() : [{ ing: '', cant: '' }];
    var opc = function (v) { return '<option value="">Elegí…</option>' + ings.map(function (i) { return '<option' + (i.nombre.toLowerCase() === String(v).toLowerCase() ? ' selected' : '') + '>' + esc(i.nombre) + '</option>'; }).join(''); };
    var unidad = function (n) { var i = ings.filter(function (x) { return x.nombre === n; })[0]; return i ? i.unidad : ''; };
    var pinta = function () {
      $('rc').innerHTML = filas.map(function (f, k) { return '<div class="fila2" style="grid-template-columns:1fr 120px 36px;align-items:end;margin-bottom:6px"><select class="in" data-k="' + k + '" data-c="ing">' + opc(f.ing) + '</select><input class="in" data-k="' + k + '" data-c="cant" inputmode="decimal" value="' + (f.cant || '') + '" placeholder="' + (unidad(f.ing) || 'cant.') + '"><button type="button" class="x" data-q="' + k + '" aria-label="Quitar">×</button></div>'; }).join('');
      $('rc').querySelectorAll('[data-c]').forEach(function (e) { e.onchange = e.oninput = function () { filas[+e.getAttribute('data-k')][e.getAttribute('data-c')] = e.value; if (e.tagName === 'SELECT') pinta(); calc(); }; });
      $('rc').querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { filas.splice(+b.getAttribute('data-q'), 1); if (!filas.length) filas.push({ ing: '', cant: '' }); pinta(); calc(); }; });
    };
    var calc = function () { var c = 0; filas.forEach(function (f) { var i = ings.filter(function (x) { return x.nombre.toLowerCase() === String(f.ing).toLowerCase(); })[0]; if (i) c += i.costo * (Number(String(f.cant).replace(',', '.')) || 0); }); var m = p.precio ? Math.round((p.precio - c) / p.precio * 100) : 0; $('rc-t').innerHTML = 'Costo <b>' + pesos(c) + '</b> · ganás <b>' + pesos(p.precio - c) + '</b> · margen <b class="marg ' + margenCls(m) + '">' + m + '%</b>'; };
    abrir('Receta de ' + plato, '<p class="meta">Precio en la carta: <b>' + pesos(p.precio) + '</b>. Poné cuánto lleva una porción de cada ingrediente.</p><div id="rc" style="margin-top:12px"></div><button type="button" class="btn sec chico" id="rc-a">+ Ingrediente</button><p class="tot" style="font-weight:600;font-size:14px" id="rc-t"></p>',
      function () { return api({ accion: 'salon_costos', op: 'receta_guardar', plato: plato, items: filas.map(function (f) { return { ing: f.ing, cant: f.cant }; }) }).then(function (x) { if (x.ok) dibujarCostos(x); return x; }); });
    $('rc-a').onclick = function () { filas.push({ ing: '', cant: '' }); pinta(); };
    pinta(); calc();
  }
  function subCostos() { document.querySelectorAll('#cs-sub button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-s') === CSSUB); }); if (CS) dibujarCostos(CS); else cargarParte('costos'); }

  // ── Clientes y puntos ──
  function dibujarClientes(r) {
    if (!r.ok) return fallo('cl', r);
    var pc = r.puntos, q = CLQ.toLowerCase();
    var lista = r.clientes.filter(function (c) { return !q || c.nombre.toLowerCase().indexOf(q) >= 0 || c.wa.indexOf(q) >= 0; });
    var h = '<div class="grid kpis">' + kpiP('Clientes', r.resumen.total, 'Dejaron su WhatsApp con permiso') + kpiP('Compraron', r.resumen.conPedidos, 'Con pedidos entregados') +
      (pc.activa ? kpiP('Listos para el premio', r.resumen.paraCanjear, pc.canje + ' puntos' + (pc.premio ? ' = ' + esc(pc.premio) : '')) : kpiP('Puntos', 'Apagados', 'Prendelos en Ajustes')) + kpiP('Hace +30 días', r.resumen.inactivos, 'Para invitarlos a volver') + '</div>';
    h += '<input class="in buscar" id="cl-q" placeholder="Buscar por nombre o número" value="' + esc(CLQ) + '">';
    h += lista.length ? '<div class="tw"><table class="tabla"><thead><tr><th>Cliente</th><th class="r">Visitas</th><th class="r">Pedidos</th><th class="r">Gastó</th><th>Último pedido</th>' + (pc.activa ? '<th class="r">Puntos</th>' : '') + '<th></th></tr></thead><tbody>' + lista.slice(0, 150).map(function (c) {
      return '<tr><td><span class="n">' + esc(c.nombre || 'Sin nombre') + '</span><div class="meta">+' + esc(c.wa) + (c.baja ? ' · pidió no recibir mensajes' : '') + '</div></td><td class="r">' + c.visitas + '</td><td class="r">' + c.pedidos + '</td><td class="r">' + pesos(c.gastado) + '</td><td>' + esc(c.ultimo || '—') + '</td>' +
        (pc.activa ? '<td class="r" style="white-space:nowrap"><b>' + c.puntos + '</b>' + (c.puntos >= pc.canje ? ' <button class="btn acc chico" data-cj="' + esc(c.wa) + '">Canjear</button>' : '') + '</td>' : '') +
        '<td class="r">' + (c.baja ? '' : '<a class="btn sec chico" href="https://wa.me/' + esc(c.wa) + '" target="_blank" rel="noopener">WhatsApp</a>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="vacio">' + (q ? 'No hay clientes con esa búsqueda.' : 'Todavía no hay clientes. Se suman cuando dejan su WhatsApp en la tarjeta de visitas o al opinar.') + '</div>';
    if (pc.activa) h += '<p class="meta">1 punto cada ' + pesos(pc.cada) + ' de pedidos entregados. Se cuentan los pedidos con WhatsApp (retiro, delivery y bot).</p>';
    $('cl').innerHTML = h;
    var inp = $('cl-q'); inp.oninput = function () { CLQ = inp.value; clearTimeout(inp.t); inp.t = setTimeout(function () { dibujarClientes(r); var x = $('cl-q'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 250); };
    $('cl').querySelectorAll('[data-cj]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = '¿Seguro?'; return; } b.disabled = true; api({ accion: 'salon_clientes', op: 'canjear', wa: b.getAttribute('data-cj') }).then(function (x) { if (!x.ok) { aviso(x.error); b.disabled = false; return; } aviso('Premio canjeado'); dibujarClientes(x); }); }; });
  }

  // ── Ajustes ──
  function dibujarAjustes(r) {
    if (!r.ok) return fallo('aj', r);
    var v = r.valores, sw = function (id, t, d, on) { return '<div class="switch"><span><b>' + t + '</b><br><span class="meta">' + d + '</span></span><label class="tg"><input type="checkbox" id="' + id + '"' + (/^s[ií]/i.test(on) ? ' checked' : '') + '><span></span></label></div>'; };
    var inp = function (id, t, val, ph, im) { return '<div><label class="f" for="' + id + '">' + t + '</label><input class="in" id="' + id + '" value="' + esc(val) + '" placeholder="' + esc(ph || '') + '"' + (im ? ' inputmode="' + im + '"' : '') + '></div>'; };
    $('aj').innerHTML = '<div class="dash">' +
      '<div class="card c6">' + sw('a-sa', 'Seña para reservas', 'Pedí una seña por persona para las reservas grandes. El cobro va directo a tu cuenta de Mercado Pago.', v.sena_activa) +
      '<div class="fila2">' + inp('a-sm', 'Monto por persona', v.sena_por_persona, '2000', 'numeric') + inp('a-sd', 'Desde cuántas personas', v.sena_desde_personas, '6', 'numeric') + '</div>' +
      inp('a-sl', 'Link de pago de Mercado Pago', v.sena_link, 'https://mpago.la/…') + inp('a-al', 'Alias o CBU para transferencias', v.alias_pago, 'mi.local.mp') + '</div>' +
      '<div class="card c6">' + sw('a-pa', 'Puntos para clientes', 'Cada compra entregada suma puntos. Cuando llegan al número, les das el premio.', v.puntos_activa) +
      '<div class="fila2">' + inp('a-pc', 'Pesos por cada punto', v.puntos_cada, '1000', 'numeric') + inp('a-pn', 'Puntos para el premio', v.puntos_canje, '100', 'numeric') + '</div>' +
      inp('a-pp', 'Premio', v.puntos_premio, 'Postre o café gratis') + '</div>' +
      '<div class="card c6"><h2>Delivery</h2><p class="meta" style="margin:-4px 0 10px">Si cargás el precio por km, el envío se calcula solo por la distancia desde el local.</p><div class="fila3">' + inp('a-eb', 'Envío base ($)', v.envio_base, '1000', 'numeric') + inp('a-ek', 'Por km ($)', v.envio_por_km, '300', 'numeric') + inp('a-em', 'Hasta cuántos km', v.envio_km_max, '5', 'decimal') + '</div></div>' +
      '<div class="card c6">' + sw('a-mp', 'Cobro con Mercado Pago', 'El pedido trae el link de pago del local y se marca Pagado solo cuando Mercado Pago lo confirma.', v.mp_cobro) +
      '<div class="fila2">' + inp('a-px', 'Meta Pixel (opcional)', v.meta_pixel_id, 'Solo números', 'numeric') + inp('a-ga', 'Google Analytics (opcional)', v.google_analytics_id, 'G-XXXXXXX') + '</div><p class="meta">Para medir las visitas a tu página en Instagram/Facebook y Google.</p></div>' +
      '<div class="card c12"><h2>Pantallas</h2><div class="btns"><a class="btn sec" id="a-kds" target="_blank" rel="noopener">' + I.pantalla + 'Pantalla de cocina</a><a class="btn sec" id="a-qr" target="_blank" rel="noopener">' + I.qr + 'Imprimir QR de mesas</a></div><p class="meta">La pantalla de cocina muestra solo las comandas, en grande. Abrila en la tablet de la cocina y agregala a la pantalla de inicio.</p></div>' +
      '</div><div class="acc" style="margin-top:16px"><button class="btn acc" id="a-g">Guardar ajustes</button></div>' +
      (ROL === 'Dueño' ? '<div class="card" id="eq" style="margin-top:18px"><div class="meta">Cargando el equipo…</div></div><div class="card" id="hi" style="margin-top:18px"><div class="meta">Cargando el historial…</div></div>' : '');
    cargarEquipo(); cargarHistorial();
    $('a-kds').href = D.panel + '&vista=cocina'; $('a-qr').href = D.panel + '&vista=qr';
    $('a-g').onclick = function () {
      var b = this; b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'salon_ajustes', op: 'guardar', valores: { sena_activa: $('a-sa').checked, sena_por_persona: val('a-sm'), sena_desde_personas: val('a-sd'), sena_link: val('a-sl'), alias_pago: val('a-al'), puntos_activa: $('a-pa').checked, puntos_cada: val('a-pc'), puntos_canje: val('a-pn'), puntos_premio: val('a-pp'), envio_base: val('a-eb'), envio_por_km: val('a-ek'), envio_km_max: val('a-em'), mp_cobro: $('a-mp').checked, meta_pixel_id: val('a-px'), google_analytics_id: val('a-ga') } })
        .then(function (x) { b.disabled = false; b.textContent = 'Guardar ajustes'; if (!x.ok) { aviso(x.error); return; } aviso('Ajustes guardados'); dibujarAjustes(x); })
        .catch(function () { b.disabled = false; b.textContent = 'Guardar ajustes'; aviso('Sin conexión. Probá de nuevo.'); });
    };
  }

  // ── Arranque ──
  $('fecha').textContent = hoyTxt().replace(/^./, function (c) { return c.toUpperCase(); });
  $('menu').onclick = function () { $('side').classList.add('abierta'); $('velo').classList.add('on'); };
  $('velo').onclick = function () { $('side').classList.remove('abierta'); $('velo').classList.remove('on'); };
  document.querySelectorAll('nav button').forEach(function (b) { b.onclick = function () { tab(b.getAttribute('data-t')); }; });
  $('nueva-rs').onclick = window.nuevaReserva;
  $('nueva-pr').onclick = function () { editarPromo(''); };
  document.querySelectorAll('#cs-sub button').forEach(function (b) { b.onclick = function () { CSSUB = b.getAttribute('data-s'); subCostos(); }; });
  var ak = $('abrir-cocina'); if (ak) ak.href = D.panel + '&vista=cocina';
  var iq = $('imp-qr'); if (iq) iq.href = D.panel + '&vista=qr';
  var cp = $('carta-pdf'); if (cp) cp.href = D.api + (D.api.indexOf('?') < 0 ? '?' : '&') + 'ml=carta_pdf&l=' + encodeURIComponent(D.slug);
  setInterval(function () { if (ULTIMO) dibujarCocina(ULTIMO); }, 30000);
  setInterval(function () { if (TAB === 'inicio' && !document.hidden) cargarParte('inicio'); }, 60000);
  if (PERMITIDAS) {
    document.querySelectorAll('nav button').forEach(function (b) { if (!puede(b.getAttribute('data-t'))) b.style.display = 'none'; });
    document.querySelectorAll('nav .grupo').forEach(function (g) { var x = g.nextElementSibling, alguno = false; while (x && !x.classList.contains('grupo')) { if (x.style.display !== 'none') alguno = true; x = x.nextElementSibling; } if (!alguno) g.style.display = 'none'; });
    var sm = document.querySelector('.marca small'); if (sm) sm.textContent = ROL + (QUIEN ? ' · ' + QUIEN : '');
    if (ROL === 'Encargado') { if (!tiene('carta')) { var x1 = $('nuevo-pl'); if (x1) x1.style.display = 'none'; } if (!tiene('promos')) { var x2 = $('nueva-pr'); if (x2) x2.style.display = 'none'; } }
    if (ROL === 'Mozo') { var iq2 = $('imp-qr'); if (iq2) iq2.style.display = 'none'; var np = $('nuevo-pd'); if (np) np.onclick = function () { pedidoMesa(0); }; var ac = $('abrir-cocina'); if (ac) ac.style.display = 'none'; }
  }
  if (SOLO_COCINA) { TAB = 'cocina'; $('titulo').textContent = 'Cocina · ' + D.nombre; }
  else { var t0 = 'inicio'; try { t0 = sessionStorage.getItem('tab') || 'inicio'; } catch (e) {} tab(TITULOS[t0] && puede(t0) ? t0 : (PERMITIDAS ? PERMITIDAS[0] : 'inicio')); }
}
