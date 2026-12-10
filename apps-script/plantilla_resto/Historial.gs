// Nodelico · Historial a mano (va DENTRO de la plantilla de restaurantes: Extensiones › Apps Script de esa planilla).
// Es un activador simple (onEdit): Google lo copia con cada planilla nueva del alta y no cuenta para el tope de
// 20 activadores del proyecto principal (10/12). Anota en la pestaña Historial cada cambio hecho a mano en la planilla.
// Guardado en la plantilla el 10/12/2026 (probado en una copia: anota mail, pestaña y cambio). instalarHistorialPlanillas
// (Panel_Pro.gs) no le pone activador a las planillas creadas desde entonces (PP_HIST_DESDE).
// Ojo: no usar otros servicios de Google acá (un activador simple no puede pedir permisos).
var HM_COLS = ['Fecha y hora', 'Quién', 'Rol', 'Qué', 'Detalle'];

function onEdit(e) {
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
    var vacio = function (v) { return v == null || v === '' ? '(vacío)' : String(v); };
    var det = una ? (col || e.range.getA1Notation()) + (quienFila ? ' (' + quienFila + ')' : '') + ': ' + vacio(e.oldValue) + ' → ' + vacio(e.value)
      : 'Cambió el rango ' + e.range.getA1Notation();
    det = det.slice(0, 300); if (/^\s*([=@]|[+\-]\s*[A-Za-z(])/.test(det)) det = "'" + det;
    var h = hmHoja_(e.source);
    h.appendRow([Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm:ss'), quien || 'Alguien con acceso a la planilla', 'Planilla', 'A mano · ' + nom, det]);
  } catch (err) { console.log('Historial planilla: ' + err); }
}

function hmHoja_(ss) {
  var sh = ss.getSheetByName('Historial');
  if (sh) return sh;
  sh = ss.insertSheet('Historial');
  sh.getRange(1, 1, 2, 6).setBackground('#2B2622');
  sh.getRange(1, 1).setValue('Historial').setFontWeight('bold').setFontSize(14).setFontColor('#FFFFFF');
  sh.getRange(2, 1).setValue('Quién hizo cada cambio desde el panel o a mano en la planilla. Se completa solo.').setFontColor('#D8CCBF');
  sh.getRange(3, 1, 1, HM_COLS.length).setValues([HM_COLS]).setBackground('#C8553D').setFontColor('#FFFFFF').setFontWeight('bold');
  sh.setFrozenRows(3);
  return sh;
}
