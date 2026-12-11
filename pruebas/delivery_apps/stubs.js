// Lo que Delivery_Apps.gs usa de Panel_Pro.gs y Pagina_Local.gs (además de pruebas/mesas_plano/stubs.js), copiado para probar sin Apps Script.
function ppMismo_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
function ppAhora_() { return Utilities.formatDate(new Date(), PP_TZ, 'dd/MM/yyyy HH:mm'); }
var DA_N = 0; function ppId_(p) { return p + '-' + Utilities.formatDate(new Date(), PP_TZ, 'yyMMdd-HHmmss') + (10 + DA_N++); }
function ppMenu_(ss) { var m = {}; ppLeer_(ss, 'Menú').forEach(function (r) { var p = String(r.Plato || '').trim(); if (p) m[p.toLowerCase()] = r; }); return m; }
function ppCols_(sh, cols) {
  var h = sh.getRange(3, 1, 1, Math.max(sh.getLastColumn(), 1)).getDisplayValues()[0], ult = 0;
  for (var i = 0; i < h.length; i++) if (String(h[i]).trim()) ult = i + 1;
  var faltan = cols.filter(function (x) { return h.indexOf(x) < 0; }); if (faltan.length) sh.getRange(3, ult + 1, 1, faltan.length).setValues([faltan]);
}
function nlActualizar_(ss, hoja, clave, obj, crear) {
  var sh = ss.getSheetByName(hoja), h = nlEncabezados_(sh), c = nlCol_(h, clave), n = sh.getLastRow();
  if (n >= 4) { var v = sh.getRange(4, c, n - 3, 1).getDisplayValues(); for (var i = 0; i < v.length; i++) if (String(v[i][0]).toLowerCase() === String(obj[clave]).toLowerCase()) { nlEscribirFila_(sh, h, i + 4, obj); return i + 4; } }
  return crear ? nlAgregar_(ss, hoja, obj, clave) : 0;
}
var AGREGADOS = [];
var nlAgregar0_ = nlAgregar_; nlAgregar_ = function (ss, hoja, obj, clave) { AGREGADOS.push([hoja, obj]); return nlAgregar0_(ss, hoja, obj, clave); };
