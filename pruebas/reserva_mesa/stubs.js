// Lo mínimo de Pagina_Local.gs / Panel_Pro.gs que usa Reserva_Mesa.gs (además de stubs de mesas_plano).
var NL_TZ = 'America/Argentina/Buenos_Aires', AVISOS = [];
function nlLeer_(ss, hoja) { return ppLeer_(ss, hoja); }
function nlLocales_() { return { 'la-esquina': { sheet: 'S1', cid: 'REST-1' } }; }
function nlAvisar_(L, tipo, d) { AVISOS.push({ tipo: tipo, d: d }); }
function ppCols_(sh, cols) { var h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; cols.forEach(function (c) { if (h.indexOf(c) < 0) sh.getRange(3, h.length + 1).setValue(c), h.push(c); }); }
