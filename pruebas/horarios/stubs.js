// Copias fieles (mínimas) de utilidades de Pagina_Local.gs y Turnos_Local.gs para probar Horarios.gs solo.
var NL_TZ = 'America/Argentina/Buenos_Aires';
var TU_DCORTO = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'], TU_MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function nlLeer_(ss, hoja) {
  var sh = ss.getSheetByName(hoja); if (!sh) return [];
  var n = sh.getLastRow(), c = sh.getLastColumn(); if (n < 4 || c < 1) return [];
  var h = sh.getRange(3, 1, 1, c).getDisplayValues()[0], v = sh.getRange(4, 1, n - 3, c).getDisplayValues(), out = [];
  for (var i = 0; i < v.length; i++) { var vacia = true, o = { row_number: i + 4 };
    for (var j = 0; j < c; j++) { if (!h[j]) continue; o[h[j]] = v[i][j]; if (j > 0 && v[i][j] !== '' && v[i][j] !== 'FALSE') vacia = false; }
    if (!vacia) out.push(o); }
  return out;
}
function nlEncabezados_(sh) { return sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; }
function nlCol_(h, nombre) { return h.indexOf(nombre) + 1; }
function nlEscribirFila_(sh, h, fila, obj) { for (var k in obj) { var c = nlCol_(h, k); if (c && obj[k] !== undefined && obj[k] !== null) sh.getRange(fila, c).setValue(nlSinFormula_(obj[k])); } }
function nlSinFormula_(x) { return typeof x === 'string' && /^\s*([=@]|[+\-]\s*[A-Za-z(])/.test(x) ? "'" + x : x; }
function nlAgregar_(ss, hoja, obj, clave) {
  var sh = ss.getSheetByName(hoja); if (!sh) throw new Error('Falta la pestaña ' + hoja);
  var h = nlEncabezados_(sh), c = nlCol_(h, clave || 'ID') || 2, n = Math.max(sh.getMaxRows(), 4);
  var v = sh.getRange(4, c, n - 3, 1).getDisplayValues(), ult = 3;
  for (var i = 0; i < v.length; i++) if (v[i][0] !== '') ult = i + 4;
  nlEscribirFila_(sh, h, ult + 1, obj); return ult + 1;
}
function nlActualizar_(ss, hoja, clave, obj, crear) {
  var sh = ss.getSheetByName(hoja), h = nlEncabezados_(sh), r = nlLeer_(ss, hoja).find(function (x) { return String(x[clave]) === String(obj[clave]); });
  if (r) { nlEscribirFila_(sh, h, r.row_number, obj); return r.row_number; }
  if (crear) return nlAgregar_(ss, hoja, obj, clave);
}
function tuHoy_() { return Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd'); }
function tuSumarDias_(iso, n) { var p = iso.split('-'); return Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n, 15)), 'UTC', 'yyyy-MM-dd'); }
function tuDiaSemana_(iso) { var p = iso.split('-'); return +Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 15)), 'UTC', 'u'); }
function tuIsoDe_(v) { var m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : ''; }
function tuEtiqueta_(iso) { var p = iso.split('-'); return TU_DCORTO[tuDiaSemana_(iso)] + ' ' + (+p[2]) + ' ' + TU_MES[+p[1] - 1]; }
function tuMin_(h) { var m = String(h || '').match(/(\d{1,2})(?::(\d{2}))?/); return m ? +m[1] * 60 + (+m[2] || 0) : -1; }
function tuHora_(n) { return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2); }
function tuRangos_(txt) { var out = []; String(txt || '').split(/[,;y]+/).forEach(function (p) {
  var m = p.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|a|–)\s*(\d{1,2})(?:[:.](\d{2}))?/);
  if (m) { var a = +m[1] * 60 + (+m[2] || 0), b = +m[3] * 60 + (+m[4] || 0); if (b > a) out.push([a, b]); } }); return out; }
function tuNum_(v) { return Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0; }
function tuSi_(v) { return v === true || /^(true|s[ií])$/i.test(String(v == null ? '' : v).trim()); }
function tuJ_(o) { return JSON.stringify(o).replace(/</g, '\\u003c'); }
