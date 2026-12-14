// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Planilla para negocios con turnos (peluquerías, barberías, estética, uñas)
// Ejecutar: crearDemoTurnos  → planilla demo "Estudio Bruma" con datos ficticios.
// Después:  crearPlantillaVaciaTurnos → copia sin datos para clientes nuevos.
// Usa los helpers de Restaurante_Setup.gs (tabla, banda, limpiar, letra, aLocal, colDe).
// ════════════════════════════════════════════════════════════════════════════
var TU_CID = 'TURN-DEMO-001';
var TU_ACCENT = '#8E5A6B';   // ciruela suave: distingue el rubro sin salir de la paleta Nodelico

function tuConAcento_(f) { var prev = C.accent; C.accent = TU_ACCENT; try { return f(); } finally { C.accent = prev; } }
function tuCodigoPanelNuevo_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

function crearDemoTurnos() {
  return tuConAcento_(function () {
    var ss = SpreadsheetApp.create('Nodelico_Turnos_DEMO_Estudio_Bruma');
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(FOLDER_ID));
    ss.setSpreadsheetLocale('es_AR');
    ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires');
    var inicio = ss.getSheets()[0]; inicio.setName('Inicio');
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var d = function (n) { var x = new Date(hoy); x.setDate(x.getDate() + n); return x; };
    var cid = function (filas) { return filas.map(function (f) { return [TU_CID].concat(f); }); };
    var CIDCOL = { n: 'Comercio_ID', w: 110, oculto: true };

    tuHojaConfig_(ss, true);

    var servicios = tabla(ss, 'Servicios', 'Servicios', 'Lo que se puede reservar. Destildá "Online" si un servicio se coordina solo por WhatsApp.', [
      { n: 'Categoría', w: 140, lista: ['Corte', 'Color', 'Peinado', 'Tratamientos', 'Barbería', 'Uñas', 'Cejas y pestañas', 'Depilación', 'Faciales', 'Masajes', 'Otro'] },
      { n: 'Servicio', w: 230, bold: true, wrap: true },
      { n: 'Descripción', w: 300, wrap: true },
      { n: 'Duración (min)', w: 110, num: true },
      { n: 'Precio', w: 110, precio: true },
      { n: 'Precio desde', w: 100, check: true },
      { n: 'Profesionales', w: 200, wrap: true },
      { n: 'Online', w: 80, check: true },
      { n: 'Disponible', w: 90, check: true }
    ], [
      ['Corte', 'Corte y peinado', 'Lavado, corte y brushing', 60, 18000, false, 'Carla, Nico', true, true],
      ['Corte', 'Corte de puntas', 'Sin lavado', 30, 11000, false, 'Carla', true, true],
      ['Color', 'Color raíz', 'Retoque de raíz con lavado y secado', 90, 32000, true, 'Carla', true, true],
      ['Color', 'Mechas / balayage', 'Incluye tratamiento. Se confirma el precio en el local', 180, 68000, true, 'Carla', false, true],
      ['Barbería', 'Corte de barbería', 'Máquina y tijera, con terminación a navaja', 45, 14000, false, 'Nico', true, true],
      ['Barbería', 'Perfilado de barba', 'Con toalla caliente', 30, 9000, false, 'Nico', true, true],
      ['Uñas', 'Esmaltado semipermanente', 'Manos', 60, 15000, false, 'Vale', true, true],
      ['Uñas', 'Kapping gel', 'Manos', 90, 21000, false, 'Vale', true, true],
      ['Cejas y pestañas', 'Perfilado de cejas', 'Con pinza e hilo', 30, 8500, false, 'Vale', true, true],
      ['Cejas y pestañas', 'Lifting de pestañas', 'Con tinte', 60, 19000, false, 'Vale', true, false]
    ], {});

    var profes = tabla(ss, 'Profesionales', 'Profesionales', 'Horario de cada uno por día, por ejemplo "10-19" o "10-14, 16-20". Vacío = ese día no atiende.', [
      { n: 'Profesional', w: 150, bold: true },
      { n: 'Especialidad', w: 190, wrap: true },
      { n: 'Lunes', w: 100 }, { n: 'Martes', w: 100 }, { n: 'Miércoles', w: 100 }, { n: 'Jueves', w: 100 },
      { n: 'Viernes', w: 100 }, { n: 'Sábado', w: 100 }, { n: 'Domingo', w: 100 },
      { n: 'Activo', w: 80, check: true }
    ], [
      ['Carla', 'Corte y color', '', '10-19', '10-19', '10-19', '10-20', '10-15', '', true],
      ['Nico', 'Barbería', '', '12-20', '12-20', '12-20', '12-21', '10-16', '', true],
      ['Vale', 'Uñas, cejas y pestañas', '', '10-14, 16-19', '', '10-14, 16-19', '10-19', '10-15', '', true]
    ], {});
    profes.getRange(4, 3, 60, 7).setNumberFormat('@').setHorizontalAlignment('center');

    tabla(ss, 'Fechas_Especiales', 'Fechas especiales', 'Feriados, vacaciones o un rato bloqueado. Si dejás "Desde" y "Hasta" vacíos, se bloquea el día entero.', [
      { n: 'Fecha', w: 140, fecha: true },
      { n: 'Profesional', w: 140, lista: ['Todos', 'Carla', 'Nico', 'Vale'] },
      { n: 'Desde', w: 90, hora: true },
      { n: 'Hasta', w: 90, hora: true },
      { n: 'Motivo', w: 300, wrap: true }
    ], [
      [d(9), 'Todos', '', '', 'Feriado: cerrado'],
      [d(2), 'Vale', '14:00', '19:00', 'Curso de capacitación']
    ], {});

    var ESTADOS = { 'Confirmado': C.blue, 'Llegó': C.green, 'No vino': C.red, 'Cancelado': C.grey };
    var turnos = tabla(ss, 'Turnos', 'Turnos', 'Los que se sacan por la página, por WhatsApp o los que cargues vos. Cambiá el Estado cuando llegan.', [
      CIDCOL,
      { n: 'ID', w: 120, muted: true },
      { n: 'Fecha', w: 130, fecha: true },
      { n: 'Hora', w: 70, hora: true },
      { n: 'Duración (min)', w: 100, num: true },
      { n: 'Servicio', w: 200, bold: true, wrap: true },
      { n: 'Profesional', w: 110 },
      { n: 'Nombre', w: 150 },
      { n: 'WhatsApp', w: 140, textoPlano: true },
      { n: 'Precio', w: 100, precio: true },
      { n: 'Estado', w: 110, lista: Object.keys(ESTADOS), estados: ESTADOS },
      { n: 'Origen', w: 100, lista: ['Página', 'WhatsApp', 'Panel', 'Teléfono'] },
      { n: 'Notas', w: 240, wrap: true }
    ], cid([
      ['T-0001', d(0), '10:00', 60, 'Corte y peinado', 'Carla', 'Lucía Demo', '5491100000201', 18000, 'Llegó', 'Página', ''],
      ['T-0002', d(0), '12:00', 45, 'Corte de barbería', 'Nico', 'Tomás Ficticio', '5491100000202', 14000, 'Confirmado', 'WhatsApp', ''],
      ['T-0003', d(0), '16:00', 60, 'Esmaltado semipermanente', 'Vale', 'Ana Prueba', '5491100000203', 15000, 'Confirmado', 'Página', 'Color nude'],
      ['T-0004', d(0), '17:30', 90, 'Color raíz', 'Carla', 'Marta Demo', '5491100000204', 32000, 'Confirmado', 'Teléfono', 'Tono 6.1'],
      ['T-0005', d(1), '11:00', 30, 'Perfilado de cejas', 'Vale', 'Sol Ejemplo', '5491100000205', 8500, 'Confirmado', 'Página', ''],
      ['T-0006', d(1), '13:00', 45, 'Corte de barbería', 'Nico', 'Juan Demo', '5491100000206', 14000, 'Confirmado', 'Página', ''],
      ['T-0007', d(-1), '15:00', 60, 'Corte y peinado', 'Carla', 'Paula Ficticia', '5491100000207', 18000, 'No vino', 'Página', '']
    ]), {});
    turnos.setConditionalFormatRules(turnos.getConditionalFormatRules().concat([
      SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$C4=TODAY()').setBold(true).setFontColor(TU_ACCENT).setRanges([turnos.getRange(4, 3, turnos.getMaxRows() - 3, 2)]).build()
    ]));

    var clientes = tabla(ss, 'Clientes', 'Clientes', 'Quién vino y cuándo. Solo se guardan datos de quien aceptó (Ley 25.326). "Baja" = no se le escribe más.', [
      CIDCOL,
      { n: 'WhatsApp', w: 140, textoPlano: true },
      { n: 'Nombre', w: 160, bold: true },
      { n: 'Consentimiento', w: 120, lista: ['Sí', 'No'], estados: { 'Sí': C.green, 'No': C.grey } },
      { n: 'Visitas', w: 80, num: true },
      { n: 'Último turno', w: 130, fecha: true },
      { n: 'Profesional habitual', w: 140 },
      { n: 'Notas', w: 260, wrap: true },
      { n: 'Baja', w: 70, lista: ['Sí', 'No'] }
    ], cid([
      ['5491100000201', 'Lucía Demo', 'Sí', 5, d(0), 'Carla', 'Prefiere turnos a la mañana', 'No'],
      ['5491100000204', 'Marta Demo', 'Sí', 9, d(-28), 'Carla', 'Fórmula: 6.1 + oxidante 20 vol', 'No'],
      ['5491100000207', 'Paula Ficticia', 'Sí', 1, d(-1), 'Carla', '', 'No']
    ]), {});

    tabla(ss, 'Opiniones', 'Opiniones', 'Lo que dejan desde la página. Leelas y marcá Vista o Resuelta.', [
      { n: 'ID', w: 120, muted: true },
      { n: 'Fecha y hora', w: 130, fechaHora: true },
      { n: 'Estrellas', w: 90, num: true },
      { n: 'Comentario', w: 340, wrap: true },
      { n: 'Profesional', w: 120 },
      { n: 'WhatsApp', w: 140, textoPlano: true },
      { n: 'Estado', w: 110, lista: ['Nueva', 'Vista', 'Resuelta'], estados: { 'Nueva': C.yellow, 'Vista': C.blue, 'Resuelta': C.green } }
    ], [
      ['O-0001', new Date(d(-1).getTime() + 17 * 36e5), 5, 'Re atenta Carla, quedé feliz con el corte', 'Carla', '', 'Vista']
    ], {});

    tuHojaInicio_(ss, inicio);
    SpreadsheetApp.flush();
    arreglarFormulasInicio(ss);
    ss.setActiveSheet(inicio); ss.moveActiveSheet(1);
    var colores = { 'Inicio': C.dark, 'Configuración': TU_ACCENT, 'Servicios': '#C9A66B', 'Profesionales': '#C9A66B', 'Fechas_Especiales': '#C9A66B', 'Turnos': '#5B8E7D', 'Clientes': '#5B8E7D', 'Opiniones': '#5B8E7D' };
    ss.getSheets().forEach(function (s) { if (colores[s.getName()]) s.setTabColor(colores[s.getName()]); });
    PropertiesService.getScriptProperties().setProperty('TURNOS_DEMO_ID', ss.getId());
    Logger.log('ok ' + ss.getId() + ' ' + ss.getUrl());
  });
}

function tuHojaConfig_(ss, demo) {
  var sh = ss.insertSheet('Configuración'), SI_NO = ['Sí', 'No'];
  var v = function (x) { return demo ? x : ''; };
  var filas = [
    ['', 'Hoy', '', ''],
    ['aviso_del_dia', 'Aviso del día', '', 'Algo para mostrar hoy en la página. Ej.: "hoy cerramos a las 17".'],
    ['novedades_fecha', 'Válido para el día', '', 'El aviso se muestra solo si esta fecha es hoy (dd/mm/aaaa).'],
    ['', 'Tu negocio', '', ''],
    ['comercio_id', 'ID Nodelico', demo ? TU_CID : '', 'Lo usa Nodelico. No lo cambies.'],
    ['nombre_local', 'Nombre del negocio', v('Estudio Bruma'), 'Como aparece en la página.'],
    ['tipo_negocio', 'Tipo de negocio', 'Peluquería', '', ['Peluquería', 'Barbería', 'Estética', 'Uñas', 'Spa', 'Otro']],
    ['direccion', 'Dirección', v('Thames 1500, Palermo (dato ficticio)'), ''],
    ['link_maps', 'Link de Google Maps', '', 'Para el botón "Cómo llegar".'],
    ['instagram', 'Instagram', v('@estudiobruma.demo'), ''],
    ['whatsapp_local', 'WhatsApp del negocio', v('5491100000300'), 'Para el botón de WhatsApp de la página.'],
    ['telefono_encargado', 'WhatsApp del encargado', v('5491100000399'), 'Recibe los avisos de turnos nuevos y cancelaciones.'],
    ['email_resumen', 'Mail para el resumen de cada noche', '', 'Todas las noches llega la agenda de mañana y cómo fue el día. Vacío = no se manda.'],
    ['', 'Turnos', '', ''],
    ['mod_turnos', 'Sacar turno desde la página', 'Sí', '', SI_NO],
    ['turno_anticipacion_horas', 'Anticipación mínima (horas)', 2, 'No se puede sacar un turno para dentro de menos tiempo.'],
    ['turno_dias_adelante', 'Hasta cuántos días adelante', 21, ''],
    ['turno_intervalo_min', 'Cada cuántos minutos se ofrecen horarios', 30, 'En minutos: 15, 30, 60, 90, 120 (2 h), 180 (3 h)… entre 5 y 480.'],
    ['turno_cancelar_horas', 'Cancelar sin costo hasta (horas antes)', 4, 'Se muestra al confirmar el turno.'],
    ['turno_mensaje', 'Mensaje al confirmar', v('¡Listo! Te esperamos. Si no podés venir, avisanos así le damos el lugar a otra persona.'), 'Lo ve el cliente al terminar.'],
    ['medios_pago', 'Medios de pago', v('Efectivo, transferencia y Mercado Pago'), ''],
    ['', 'Panel', '', ''],
    ['codigo_panel', 'Código del panel', tuCodigoPanelNuevo_(), 'Va en el link del panel. Si lo cambiás, el link viejo deja de andar.'],
    ['', 'Opiniones y fidelización', '', ''],
    ['mod_resena', 'Pedir opinión después del turno', 'Sí', '', SI_NO],
    ['link_resena', 'Link para dejar reseña en Google', '', 'Se ofrece a todos por igual, sin premios (lo exige Google).'],
    ['mod_fidelizacion', 'Tarjeta de visitas', 'Sí', '', SI_NO],
    ['fidelizacion_meta', 'Visitas para el premio', 6, ''],
    ['fidelizacion_premio', 'Premio', v('Un perfilado de cejas o de barba sin cargo'), ''],
    ['', 'Asistente de WhatsApp (próximamente)', '', ''],
    ['nombre_asistente', 'Nombre del asistente', v('Bruma'), ''],
    ['tono', 'Tono', 'Cercano', '', ['Cercano', 'Formal', 'Canchero']]
  ];
  var nc = 4, n0 = 4;
  sh.setHiddenGridlines(true);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setFontFamily(FONT).setFontSize(10).setFontColor(C.text).setVerticalAlignment('middle');
  banda(sh, nc, 'Configuración', 'Cambiá solo la columna Valor. La página y el panel lo toman en el momento.');
  sh.getRange(3, 1, 1, nc).setValues([['Clave', 'Opción', 'Valor', 'Para qué sirve']]).setBackground(C.accent).setFontColor(C.white).setFontWeight('bold');
  sh.setRowHeight(3, 34);
  sh.getRange(n0, 1, filas.length, nc).setValues(filas.map(function (f) { return f.slice(0, 4); }));
  sh.setRowHeights(n0, filas.length, 32);
  filas.forEach(function (f, i) {
    var row = n0 + i;
    if (!f[0]) {
      sh.getRange(row, 2, 1, 3).setBackground(C.cream).setFontColor(C.accent).setFontWeight('bold').setFontSize(11)
        .setBorder(null, null, true, null, null, null, C.accent, SpreadsheetApp.BorderStyle.SOLID);
      sh.setRowHeight(row, 38); sh.getRange(row, 2).setVerticalAlignment('bottom');
      return;
    }
    var c = sh.getRange(row, 3);
    c.setBackground('#FFFDF9').setFontWeight('bold').setBorder(true, true, true, true, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID).setWrap(true);
    if (f[4]) c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(f[4], true).setAllowInvalid(false).build());
    if (/^(novedades_fecha|comercio_id|whatsapp_local|telefono_encargado|codigo_panel)$/.test(f[0])) c.setNumberFormat('@').setValue(String(f[2]));
    if (typeof f[2] === 'number') c.setHorizontalAlignment('left');
    if (f[0] === 'comercio_id' || f[0] === 'codigo_panel') c.setFontColor(C.muted).setFontWeight('normal');
  });
  sh.getRange(n0, 2, filas.length, 1).setWrap(true);
  sh.getRange(n0, 4, filas.length, 1).setFontColor(C.muted).setFontSize(9).setWrap(true);
  var r = sh.getRange(n0, 3, filas.length, 1);
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Sí').setBackground(C.green[0]).setFontColor(C.green[1]).setRanges([r]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('No').setBackground(C.grey[0]).setFontColor(C.grey[1]).setRanges([r]).build()
  ]);
  sh.setColumnWidth(1, 150); sh.setColumnWidth(2, 300); sh.setColumnWidth(3, 330); sh.setColumnWidth(4, 360);
  sh.hideColumns(1); sh.setFrozenRows(3);
  sh.protect().setDescription('Configuración: solo la columna Valor').setWarningOnly(true);
  limpiar(sh, nc, n0 + filas.length + 2);
  return sh;
}

function tuHojaInicio_(ss, sh) {
  sh.clear(); sh.setHiddenGridlines(true);
  var anchos = [24, 170, 16, 170, 16, 170, 16, 170, 16, 170, 24];
  anchos.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (sh.getMaxColumns() > anchos.length) sh.deleteColumns(anchos.length + 1, sh.getMaxColumns() - anchos.length);
  sh.getRange(1, 1, sh.getMaxRows(), anchos.length).setFontFamily(FONT).setFontColor(C.text).setVerticalAlignment('middle').setBackground(C.cream);
  sh.getRange(1, 1, 4, anchos.length).setBackground(C.dark);
  sh.setRowHeight(1, 18);
  sh.getRange('B2:J2').merge().setFormula('=IFERROR(VLOOKUP("nombre_local",\'Configuración\'!A:C,3,FALSE),"Tu negocio")').setFontColor(C.white).setFontSize(24).setFontWeight('bold');
  sh.getRange('B3:J3').merge().setFormula('="Agenda · "&TEXT(TODAY(),"dddd d ""de"" mmmm")').setFontColor(C.sub).setFontSize(11);
  sh.setRowHeight(2, 50); sh.setRowHeight(3, 26); sh.setRowHeight(4, 20); sh.setRowHeight(5, 22);
  var t = ss.getSheetByName('Turnos'), cl = ss.getSheetByName('Clientes'), op = ss.getSheetByName('Opiniones');
  var R = function (s, n) { return letra(colDe(s, n)); };
  var T = "'Turnos'!", F = R(t, 'Fecha'), E = R(t, 'Estado'), P = R(t, 'Precio');
  var kpis = [
    ['Turnos hoy', '=COUNTIFS(' + T + F + '4:' + F + ',TODAY(),' + T + E + '4:' + E + ',"<>Cancelado")', '0'],
    ['Próximos 7 días', '=COUNTIFS(' + T + F + '4:' + F + ',">"&TODAY(),' + T + F + '4:' + F + ',"<="&TODAY()+7,' + T + E + '4:' + E + ',"<>Cancelado")', '0'],
    ['Facturado hoy', '=SUMIFS(' + T + P + '4:' + P + ',' + T + F + '4:' + F + ',TODAY(),' + T + E + '4:' + E + ',"Llegó")', '"$" #,##0'],
    ['No vinieron (30 días)', '=COUNTIFS(' + T + F + '4:' + F + ',">="&TODAY()-30,' + T + E + '4:' + E + ',"No vino")', '0'],
    ['Opiniones nuevas', "=COUNTIF('Opiniones'!" + R(op, 'Estado') + '4:' + R(op, 'Estado') + ',"Nueva")', '0']
  ];
  kpis.forEach(function (k, i) {
    var col = 2 + i * 2;
    sh.getRange(6, col).setValue(k[0].toUpperCase()).setFontSize(8).setFontColor(C.muted).setFontWeight('bold').setBackground(C.white).setVerticalAlignment('bottom');
    sh.getRange(7, col).setFormula(k[1]).setFontSize(24).setFontWeight('bold').setFontColor(i === 4 ? TU_ACCENT : C.text).setBackground(C.white).setHorizontalAlignment('left').setVerticalAlignment('top').setNumberFormat(k[2]);
    sh.getRange(6, col, 2, 1).setBorder(true, true, true, true, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(6, col, 1, 1).setBorder(true, null, null, null, null, null, i === 4 ? TU_ACCENT : C.dark, SpreadsheetApp.BorderStyle.SOLID_THICK);
  });
  sh.setRowHeight(6, 30); sh.setRowHeight(7, 48); sh.setRowHeight(8, 26);
  sh.getRange('B9:J9').merge().setValue('Cómo usar esta planilla').setFontSize(13).setFontWeight('bold').setFontColor(TU_ACCENT);
  sh.setRowHeight(9, 34);
  var guia = [
    ['Configuración', 'Nombre, datos de contacto y cómo se toman los turnos.'],
    ['Servicios', 'Qué se puede reservar, cuánto dura y quién lo hace.'],
    ['Profesionales', 'Quién atiende y en qué horario, día por día.'],
    ['Fechas_Especiales', 'Feriados, vacaciones o un rato bloqueado.'],
    ['Turnos', 'La agenda completa. Cambiá el Estado cuando llegan o faltan.'],
    ['Clientes', 'Historial de cada cliente y sus notas (fórmulas, preferencias).'],
    ['Opiniones', 'Lo que dejan desde la página.']
  ];
  guia.forEach(function (g, i) {
    var row = 10 + i, gid = ss.getSheetByName(g[0]).getSheetId();
    sh.getRange(row, 2).setFormula('=HYPERLINK("#gid=' + gid + '","' + g[0].replace('_', ' ') + '  →")').setFontWeight('bold').setFontColor(C.text).setBackground(C.white);
    sh.getRange(row, 4, 1, 7).merge().setValue(g[1]).setFontColor(C.muted).setBackground(C.white);
    sh.getRange(row, 2, 1, 9).setBorder(null, null, true, null, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(row, 3).setBackground(C.white); sh.setRowHeight(row, 30);
  });
  var r0 = 10 + guia.length + 1;
  sh.getRange(r0, 2, 1, 9).merge().setValue('Colores de estado').setFontSize(13).setFontWeight('bold').setFontColor(TU_ACCENT);
  sh.setRowHeight(r0, 34);
  [['Confirmado', C.blue], ['Llegó', C.green], ['No vino', C.red], ['Cancelado', C.grey]].forEach(function (l, i) {
    sh.getRange(r0 + 1, 2 + i * 2).setValue(l[0]).setBackground(l[1][0]).setFontColor(l[1][1]).setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center');
  });
  sh.setRowHeight(r0 + 1, 28);
  sh.getRange(r0 + 3, 2, 1, 9).merge().setValue('Hecho por Nodelico · Los datos de esta planilla son ficticios').setFontSize(8).setFontColor(C.muted);
  if (sh.getMaxRows() > r0 + 5) sh.deleteRows(r0 + 6, sh.getMaxRows() - (r0 + 5));
  sh.protect().setDescription('Inicio').setWarningOnly(true);
}

// Plantilla vacía para clientes nuevos: copia la demo y borra los datos ficticios.
function crearPlantillaVaciaTurnos() {
  var demo = PropertiesService.getScriptProperties().getProperty('TURNOS_DEMO_ID');
  var copia = DriveApp.getFileById(demo).makeCopy('Nodelico_Turnos_PLANTILLA (no editar)', DriveApp.getFolderById(FOLDER_ID));
  var ss = SpreadsheetApp.openById(copia.getId());
  ['Servicios', 'Profesionales', 'Fechas_Especiales', 'Turnos', 'Clientes', 'Opiniones'].forEach(function (n) {
    var sh = ss.getSheetByName(n); if (sh.getMaxRows() > 3) sh.getRange(4, 1, sh.getMaxRows() - 3, sh.getMaxColumns()).clearContent();
  });
  var cf = ss.getSheetByName('Configuración');
  var vaciar = ['comercio_id', 'nombre_local', 'direccion', 'link_maps', 'instagram', 'whatsapp_local', 'telefono_encargado', 'email_resumen', 'turno_mensaje', 'medios_pago', 'codigo_panel', 'link_resena', 'fidelizacion_premio', 'nombre_asistente', 'aviso_del_dia', 'novedades_fecha'];
  cf.getRange(4, 1, cf.getLastRow() - 3, 1).getValues().forEach(function (r, i) { if (vaciar.indexOf(r[0]) >= 0) cf.getRange(4 + i, 3).clearContent(); });
  var ini = ss.getSheetByName('Inicio'), f = ini.createTextFinder('Los datos de esta planilla son ficticios').findNext();
  if (f) f.setValue('Hecho por Nodelico');
  PropertiesService.getScriptProperties().setProperty('TURNOS_PLANTILLA_ID', copia.getId());
  Logger.log('PLANTILLA_ID ' + copia.getId() + ' ' + ss.getUrl());
}
