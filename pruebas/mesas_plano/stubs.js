// Funciones del panel de restaurantes (Panel_Pro.gs, Extras.gs, nl_base) que usa Mesas_Plano.gs, copiadas para probar sin Apps Script.
var PP_TZ = 'America/Argentina/Buenos_Aires', PP_MEMO = null, PP_ROL = null, PP_PAGOS = ['Efectivo', 'Tarjeta', 'Transferencia', 'Mercado Pago'], SS = null, EX_ACCIONES = {}, RP_ACC = {};
function nlEncabezados_(sh) { return sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; }
function nlCol_(h, nombre) { return h.indexOf(nombre) + 1; }
function nlEscribirFila_(sh, h, fila, obj) { for (var k in obj) { var c = nlCol_(h, k); if (c && obj[k] !== undefined && obj[k] !== null) sh.getRange(fila, c).setValue(obj[k]); } }
function nlAgregar_(ss, hoja, obj, clave) {
  var sh = ss.getSheetByName(hoja); var h = nlEncabezados_(sh), c = nlCol_(h, clave || 'ID') || 2, n = Math.max(sh.getMaxRows(), 4);
  var v = sh.getRange(4, c, n - 3, 1).getDisplayValues(), ult = 3;
  for (var i = v.length - 1; i >= 0; i--) if (v[i][0] !== '') { ult = i + 4; break; }
  nlEscribirFila_(sh, h, ult + 1, obj); return ult + 1;
}
function exLocal_(b) { if (b.k !== 'K') return { error: 'El link del panel no es válido.' }; return { ss: SS, cfg: ppCfg_(SS), slug: 'demo' }; }
function ppLeer_(ss, hoja, conPrimera) {
  var sh = ss.getSheetByName(hoja), out = [];
  if (sh) { var v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
    if (v.length >= 4) { var h = v[2], c = h.length;
      for (var i = 3; i < v.length; i++) { var vacia = true, o = { row_number: i + 1 };
        for (var j = 0; j < c; j++) { if (!h[j]) continue; o[h[j]] = v[i][j]; if ((j > 0 || conPrimera) && v[i][j] !== '' && v[i][j] !== 'FALSE') vacia = false; }
        if (!vacia) out.push(o); } } }
  return out;
}
function ppPlata_(v) { return Number(String(v == null ? '' : v).replace(/[^0-9-]/g, '')) || 0; }
function ppTxt_(v, n) { return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 120); }
function ppCuando_(s) {
  var m = String(s || '').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\D+(\d{1,2}):(\d{2}))?/); if (!m) return 0;
  var hoy = new Date(), y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +Utilities.formatDate(hoy, PP_TZ, 'yyyy');
  return Date.UTC(y, +m[2] - 1, +m[1], (+m[4] || 0) + 3, +m[5] || 0);
}
function ppInicioHoy_() { var d = Utilities.formatDate(new Date(), PP_TZ, 'yyyy-MM-dd').split('-'); return Date.UTC(+d[0], +d[1] - 1, +d[2], 3, 0); }
function ppMinutos_(h) { var m = String(h || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : 0; }
function ppHora_(ms) { return Utilities.formatDate(new Date(ms), PP_TZ, 'HH:mm'); }
function ppLock_(f) { return f(); }
function ppCfg_(ss) { var c = {}; ppLeer_(ss, 'Configuración').forEach(function (r) { if (r.Clave) c[r.Clave] = r.Valor; }); return c; }
function ppHoja_(ss, nombre, cols) { var sh = ss.getSheetByName(nombre); if (!sh) { sh = ss.insertSheet(nombre); sh.getRange(1, 1).setValue(nombre); sh.getRange(2, 1).setValue('ayuda'); sh.getRange(3, 1, 1, cols.length).setValues([cols]); } return sh; }
function ppPedidos_(ss, desde) {
  return ppLeer_(ss, 'Pedidos').filter(function (r) { return r.ID; }).map(function (r) {
    var t = ppCuando_(r['Fecha y hora']), mm = String(r['Dirección'] || '').match(/^Mesa (\d+)/);
    return { id: r.ID, t: t, total: ppPlata_(r.Total), mesa: mm ? +mm[1] : 0, cancelado: /cancel/i.test(r.Estado || '') };
  }).filter(function (p) { return p.t >= (desde || 0); });
}
