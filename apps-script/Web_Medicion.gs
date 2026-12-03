// Nodelico · Medición de nodelico.com (visitas y clics en los botones importantes).
// Lo llama EX_ACCIONES.evento_web (Extras.gs), por sendBeacon desde web/sitio.js.
// Privacidad (Ley 25.326): no usa cookies ni identificadores, no guarda IP, nombre, teléfono
// ni nada que permita saber quién visitó. Solo suma contadores por día, página, evento y origen
// (por ejemplo "instagram" o "google"). Todo queda en el CRM, pestaña Web_Medicion.

const WM_EVENTOS = ['visita', 'cta_demo', 'probar_demo', 'whatsapp', 'whatsapp_flotante', 'agenda', 'mail',
  'formulario_enviado', 'calculadora_uso', 'calculadora_cta', 'plan_consultar', 'rubro'];
const WM_HOJA = 'Web_Medicion', WM_RESUMEN = 'Web_Resumen';

function exEventoWeb_(b) {
  const e = String((b && b.e) || '');
  if (WM_EVENTOS.indexOf(e) < 0) return { ok: false };
  const pag = String(b.p || '/').toLowerCase().replace(/[^a-z0-9\/\-_]/g, '').slice(0, 60) || '/';
  const ori = String(b.o || 'directo').toLowerCase().replace(/[^a-z0-9.\-_]/g, '').slice(0, 40) || 'directo';

  // Tope total por hora, para que nadie llene la planilla
  const cache = CacheService.getScriptCache(), kh = 'wm_h_' + Utilities.formatDate(new Date(), AL_TZ, 'yyyyMMddHH');
  const n = Number(cache.get(kh) || 0);
  if (n >= 1500) return { ok: false };
  cache.put(kh, String(n + 1), 3600);

  return exConLock_(() => {
    const ss = SpreadsheetApp.openById(AL_CRM_ID);
    const sh = wmHoja_(ss);
    const dia = Utilities.formatDate(new Date(), AL_TZ, 'yyyy-MM-dd');
    const clave = [dia, pag, e, ori].join('|');
    const hit = sh.getRange('F:F').createTextFinder(clave).matchEntireCell(true).findNext();
    if (hit) { const c = sh.getRange(hit.getRow(), 5); c.setValue(Number(c.getValue() || 0) + 1); }
    else sh.appendRow([Utilities.parseDate(dia, AL_TZ, 'yyyy-MM-dd'), pag, e, ori, 1, clave]);
    return { ok: true };
  });
}

function wmHoja_(ss) {
  let sh = ss.getSheetByName(WM_HOJA);
  if (sh) return sh;
  sh = ss.insertSheet(WM_HOJA);
  sh.getRange(1, 1, 1, 6).setValues([['Fecha', 'Pagina', 'Evento', 'Origen', 'Cantidad', 'Clave']]).setFontWeight('bold');
  sh.setFrozenRows(1); sh.getRange('A:A').setNumberFormat('yyyy-mm-dd'); sh.hideColumns(6);
  sh.setTabColor('#16A05A');
  wmResumen_(ss);
  return sh;
}

// Pestaña de lectura rápida: últimos 30 días.
function wmResumen_(ss) {
  let r = ss.getSheetByName(WM_RESUMEN);
  if (!r) r = ss.insertSheet(WM_RESUMEN);
  r.clear();
  const desde = 'TODAY()-30', desdeQ = 'TEXT(TODAY()-30,"yyyy-mm-dd")';
  const nombres = [['visita', 'Visitas (páginas vistas)'], ['cta_demo', 'Clics en "Pedí una demo"'], ['agenda', 'Clics en "Agendá una demo"'],
    ['whatsapp', 'Clics en WhatsApp (contacto)'], ['whatsapp_flotante', 'Clics en WhatsApp (botón flotante)'], ['formulario_enviado', 'Formularios enviados'],
    ['probar_demo', 'Clics en "Probar una demo"'], ['plan_consultar', 'Clics en "Consultar" de un plan'], ['calculadora_uso', 'Usaron la calculadora'],
    ['calculadora_cta', 'Calculadora → pedir demo'], ['rubro', 'Entraron a una página de rubro'], ['mail', 'Clics en el mail']];
  r.getRange('A1').setValue('Nodelico · nodelico.com, últimos 30 días').setFontWeight('bold').setFontSize(13);
  r.getRange('A2').setValue('Sin cookies ni datos personales: solo contadores. Se actualiza solo.').setFontColor('#646A71');
  r.getRange('A4:B4').setValues([['Qué', 'Cantidad']]).setFontWeight('bold');
  nombres.forEach((x, i) => {
    r.getRange(5 + i, 1).setValue(x[1]);
    r.getRange(5 + i, 2).setFormula('=IFERROR(SUMIFS(' + WM_HOJA + '!E:E,' + WM_HOJA + '!C:C,"' + x[0] + '",' + WM_HOJA + '!A:A,">="&' + desde + '),0)');
  });
  const fin = 5 + nombres.length + 1;
  r.getRange(fin, 1).setValue('Contactos (agenda + WhatsApp + formulario) cada 100 visitas').setFontWeight('bold');
  r.getRange(fin, 2).setFormula('=IFERROR(ROUND((B7+B8+B9+B10)/B5*100,1),0)').setFontWeight('bold');
  r.getRange(fin + 2, 1).setValue('De dónde vienen las visitas').setFontWeight('bold');
  r.getRange(fin + 3, 1).setFormula('=IFERROR(QUERY(' + WM_HOJA + '!A:E,"select D, sum(E) where C = \'visita\' and A >= date \'"&' + desdeQ + '&"\' group by D order by sum(E) desc label D \'Origen\', sum(E) \'Visitas\'",1),"Todavía sin datos")');
  r.getRange(fin + 2, 4).setValue('Páginas más vistas').setFontWeight('bold');
  r.getRange(fin + 3, 4).setFormula('=IFERROR(QUERY(' + WM_HOJA + '!A:E,"select B, sum(E) where C = \'visita\' and A >= date \'"&' + desdeQ + '&"\' group by B order by sum(E) desc label B \'Página\', sum(E) \'Visitas\'",1),"Todavía sin datos")');
  wmSeparador_(r);
  r.setColumnWidth(1, 380); r.setColumnWidth(2, 90); r.setColumnWidth(4, 200);
  r.setTabColor('#16A05A');
}

// Las fórmulas se escriben con coma; si la planilla usa punto y coma (es_AR), se corrigen.
function wmSeparador_(r) {
  SpreadsheetApp.flush();
  const rg = r.getDataRange(), f = rg.getFormulas(), v = rg.getDisplayValues();
  f.forEach((fila, i) => fila.forEach((x, j) => {
    if (!x || v[i][j] !== '#ERROR!') return;
    let dentro = false, out = '';
    for (const ch of x) { if (ch === '"') dentro = !dentro; out += (ch === ',' && !dentro) ? ';' : ch; }
    r.getRange(i + 1, j + 1).setFormula(out);
  }));
}

// Rehace la pestaña Web_Resumen (correr a mano si se cambia el diseño).
function rehacerResumenWeb() { wmResumen_(SpreadsheetApp.openById(AL_CRM_ID)); }

// Prueba (correr a mano): suma una visita de prueba en la página /prueba. Después borrar esa fila.
function probarMedicionWeb() {
  console.log(JSON.stringify(exEventoWeb_({ e: 'visita', p: '/prueba', o: 'prueba' })));
}

// Registro de la acción (este archivo va después de Extras.gs en la lista).
if (typeof EX_ACCIONES !== 'undefined') EX_ACCIONES.evento_web = function (b) { return exEventoWeb_(b); };
