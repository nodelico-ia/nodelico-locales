// Versiones mínimas de las utilidades de otros .gs (Pagina_Local, Panel_Pro, Extras, Turnos_Local) para probar Bandeja.gs solo.
var NL_TZ = 'America/Argentina/Buenos_Aires';
function nlProp_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function tuSi_(v) { return /^s[ií]/i.test(String(v || '')); }
function nlSinFormula_(s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function nlLeer_(ss, n) {
  var sh = ss.getSheetByName(n); if (!sh || sh.getLastRow() < 4) return [];
  var v = sh.getRange(3, 1, sh.getLastRow() - 2, sh.getLastColumn()).getDisplayValues(), h = v[0];
  return v.slice(1).map(function (f) { var o = {}; h.forEach(function (c, i) { o[c] = f[i]; }); return o; });
}
function ppHoja_(ss, n, cols, ayuda) { var sh = ss.getSheetByName(n); if (sh) return sh; sh = ss.insertSheet(n); sh.getRange(1, 1, 3, cols.length).setValues([[n].concat(cols.slice(1).map(function () { return ''; })), [ayuda].concat(cols.slice(1).map(function () { return ''; })), cols]); return sh; }
function ppCols_() {}
function nlActualizar_() {}
function nlAvisar_() {}
function nlLocales_() { var o = {}; botLocales_().forEach(function (x) { o[x.slug] = { sheet: x.sheet }; }); return o; }
function exLocal_(b) { var R = botRegistro_({ slug: b.slug }); if (!R || b.k !== 'SALON123') return { error: 'Sin acceso' }; return { ss: SpreadsheetApp.openById(R.sheet), slug: R.slug }; }
