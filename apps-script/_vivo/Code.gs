// Nodelico - Fase 1: crea carpeta, CRM y Playbook. Ejecutar UNA sola vez: crearNodelicoFase1
var PLAYBOOK = [
["H1", "Nodelico – Playbook de Ventas"],
["Q", "Uso interno. Todos los mensajes son borradores para enviar a mano por Facu. El sistema no contacta a nadie en frío."],
["Q", "Los precios van siempre como [PRECIO_SETUP] y [PRECIO_ABONO]: los define Facu caso por caso."],
["Q", "Ley 25.326: antes de cargar un teléfono o email en el CRM, registrar de dónde salió y si la persona aceptó seguir la conversación. Si alguien pide no ser contactado, marcar Baja_Solicitada = Sí y no volver a escribirle."],
["H2", "1. Reglas de oro del primer contacto"],
["N", "Un mensaje corto, personalizado y con una sola pregunta al final."],
["N", "Hablar del dolor del negocio (turnos perdidos, mensajes sin responder), no de \"inteligencia artificial\"."],
["N", "Nunca mandar audio ni link en el primer mensaje."],
["N", "Si no responde, un solo seguimiento a las 48 hs. Si tampoco responde, dejarlo en \"Perdido\" o volver en 30 días con algo de valor."],
["N", "Siempre dar una salida fácil: \"si no te interesa, decime y no te escribo más\"."],
["H2", "2. Guiones de primer contacto"],
["H3", "2.1 Clínicas dentales y de estética"],
["B", "WhatsApp"],
["Q", "Hola [NOMBRE], ¿cómo estás? Soy Facu, de Nodelico. Vi que [CLÍNICA] toma turnos por WhatsApp y te quería hacer una pregunta rápida: ¿cuántos mensajes de pacientes quedan sin responder fuera de horario o cuando están atendiendo?"],
["Q", "Armamos un asistente que contesta al toque, muestra los horarios libres reales y agenda el turno en tu Google Calendar, con recordatorio 24 hs antes para bajar los ausentes. ¿Te muestro en 10 minutos cómo funcionaría con tu agenda? Si no te interesa, avisame y no te molesto más."],
["B", "Instagram (DM)"],
["Q", "¡Hola! Me encantó [DETALLE DE SU PERFIL: un antes/después, un tratamiento]. Una consulta: cuando les escriben por acá o por WhatsApp a la noche, ¿quién responde? Trabajo con clínicas que dejaron de perder turnos con un asistente que agenda solo y manda recordatorios. Si te sirve, te paso una demo cortita."],
["H3", "2.2 Talleres mecánicos"],
["B", "WhatsApp"],
["Q", "Hola [NOMBRE], ¿qué tal? Soy Facu, de Nodelico. Te escribo porque sé que en un taller el teléfono no para y con las manos ocupadas es imposible contestar todo."],
["Q", "Hacemos un asistente por WhatsApp que responde consultas de precios y horarios, toma los turnos para service y te deja todo anotado en una planilla. Si un cliente viene con un reclamo, te lo pasa a vos directo. ¿Te interesa que te muestre cómo quedaría para [TALLER]?"],
["B", "Instagram (DM)"],
["Q", "¡Buenas! Vi los trabajos que suben de [TALLER], muy prolijos. Pregunta rápida: ¿cuántas consultas por WhatsApp te quedan colgadas por día? Tengo una solución simple para que ninguna se pierda. ¿Te cuento?"],
["H3", "2.3 Inmobiliarias"],
["B", "WhatsApp"],
["Q", "Hola [NOMBRE], ¿cómo va? Soy Facu, de Nodelico. Vi que [INMOBILIARIA] tiene varias propiedades publicadas y me imagino la cantidad de consultas tipo \"¿sigue disponible?\" que les llegan."],
["Q", "Armamos un asistente que responde esas consultas al instante, filtra a los interesados reales y agenda las visitas en el Calendar del agente. Ustedes solo atienden a los que ya están calificados. ¿Te muestro un ejemplo con una de sus propiedades?"],
["B", "Instagram (DM)"],
["Q", "¡Hola! Vi la publicación de [PROPIEDAD]. Una pregunta: ¿cuánto tardan hoy en responder una consulta que entra un domingo a la noche? Trabajo con un asistente que contesta y agenda visitas solo. Si te interesa, te paso una demo."],
["H2", "3. Secuencia de seguimiento (48 hs)"],
["B", "Seguimiento único, 48 hs después sin respuesta"],
["Q", "Hola [NOMBRE], te escribí hace un par de días por el tema de las consultas por WhatsApp. Sé que estás a mil, así que te lo dejo simple: ¿te sirve que te mande un video de 2 minutos mostrando cómo funcionaría en [COMERCIO]? Con un \"sí\" o un \"no\" me alcanza 🙂"],
["B", "Si respondió pero no avanzó (después de enviar demo)"],
["Q", "Hola [NOMBRE], ¿pudiste ver la demo? Si querés, la semana que viene lo dejamos funcionando de prueba con tus horarios reales y vos ves si te sirve antes de decidir nada."],
["B", "Reglas"],
["L", "Actualizar Estado y Proximo_Seguimiento en el CRM después de cada mensaje."],
["L", "Máximo 1 seguimiento sin respuesta. Después: \"Perdido\" con nota, o reintento a los 30 días solo si hubo interés previo."],
["L", "Si pide no ser contactado: Baja_Solicitada = Sí, Estado = Perdido, y no se le escribe más."],
["H2", "4. Respuestas a objeciones"],
["H3", "\"Es caro\""],
["Q", "Te entiendo. Hagamos la cuenta juntos: ¿cuánto vale un turno/servicio promedio para vos? Si el asistente te recupera solo [2–3] turnos por mes que hoy se pierden por no contestar a tiempo, ya se pagó. Y no tiene sueldo, aguinaldo ni vacaciones. Si querés, arrancamos con el Nivel 1 y vas subiendo cuando veas resultados."],
["H3", "\"Ya tengo secretaria\""],
["Q", "¡Genial, entonces esto la ayuda a ella, no la reemplaza! El asistente contesta lo repetitivo (precios, horarios, dirección) y a la noche o los fines de semana, que es cuando ella no está. Así se enfoca en los pacientes/clientes que están en el local. Todo queda en una planilla que ella misma puede revisar y editar."],
["H3", "\"Lo tengo que pensar\""],
["Q", "Dale, tiene sentido. Para que lo pienses con algo concreto: ¿qué es lo que más te genera duda, el precio, el tiempo de implementación o cómo lo van a tomar tus clientes? Si querés te lo dejo funcionando de prueba unos días con datos de ejemplo y lo decidís viéndolo andar. ¿Te escribo el [DÍA] para ver qué pensaste?"],
["H2", "5. Plantilla de propuesta (1 página)"],
["B", "Propuesta Nodelico para [NOMBRE DEL COMERCIO]"],
["P", "Fecha: [FECHA] · Preparada para: [NOMBRE DEL DUEÑO] · Rubro: [RUBRO]"],
["B", "Lo que vimos"],
["P", "Hoy [COMERCIO] [DOLOR DETECTADO: por ejemplo, pierde consultas fuera de horario / tiene ausentes en los turnos / no hace seguimiento de presupuestos]."],
["B", "La solución: tu empleado digital por WhatsApp"],
["P", "Un asistente que atiende 24/7 por WhatsApp y que vos administrás desde Google Sheets y Google Calendar, herramientas que ya usás."],
["B", "Paquete recomendado: [NIVEL 1 / 2 / 3]"],
["L", "Nivel 1 – Recepcionista IA 24/7: precios, horarios, ubicación, catálogo y preguntas frecuentes. Te deriva los reclamos o casos especiales."],
["L", "Nivel 2 – Agendador y CRM: todo lo anterior + agenda turnos según tu disponibilidad real, registra clientes en tu planilla y manda recordatorio 24 hs antes."],
["L", "Nivel 3 – Reactivador Comercial: todo lo anterior + seguimiento de presupuestos a las 48 hs y reactivación de clientes inactivos cada 30 días."],
["B", "Qué incluye la implementación"],
["L", "Configuración con tus precios, horarios y preguntas frecuentes."],
["L", "Planilla de Google editable por vos para cambiar precios y horarios sin depender de nadie."],
["L", "Capacitación de 30 minutos."],
["L", "[X] días de ajustes después de la puesta en marcha."],
["B", "Inversión"],
["L", "Setup (pago único): [PRECIO_SETUP] [MONEDA]"],
["L", "Abono mensual: [PRECIO_ABONO] [MONEDA]"],
["L", "Costos de WhatsApp Business / Meta, si aplican: [DETALLE]"],
["B", "Plazos"],
["P", "Puesta en marcha en [X] días hábiles desde la confirmación y la entrega de datos."],
["B", "Datos personales"],
["P", "Los datos de tus clientes se guardan en tu propia cuenta de Google. El asistente pide consentimiento y permite darse de baja, según la Ley 25.326."],
["B", "Próximo paso"],
["P", "Si estás de acuerdo, respondé \"Confirmo\" y coordinamos el arranque."],
["P", "Facundo Luna · Nodelico · [CONTACTO]"]
];

function crearNodelicoFase1() {
  if (DriveApp.getFoldersByName('NODELICO_OPERACIONES').hasNext()) throw new Error('Ya existe NODELICO_OPERACIONES: no se crea de nuevo.');
  var folder = DriveApp.createFolder('NODELICO_OPERACIONES');
  var ss = SpreadsheetApp.create('Nodelico_CRM_2026');
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  ss.setSpreadsheetLocale('es_AR'); ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires');
  var p = ss.getSheets()[0]; p.setName('Prospectos');
  header(p, ['ID','Fecha_Contacto','Nombre_Comercio','Rubro','Zona_Barrio','WhatsApp','Instagram_Web','Dolor_Detectado','Paquete_Ofrecido','Estado','Proximo_Seguimiento','Notas','Origen_Dato','Consentimiento','Baja_Solicitada','Fecha_Baja']);
  lista(p, 4, ['Clínica dental','Estética','Taller mecánico','Inmobiliaria','Restaurante/Delivery','Cancha','Otro']);
  lista(p, 9, ['Nivel 1','Nivel 2','Nivel 3']);
  lista(p, 10, ['Nuevo','Contactado','Demo Enviada','Negociación','Cerrado','Perdido']);
  lista(p, 14, ['Pendiente','Sí','No']);
  lista(p, 15, ['No','Sí']);
  [2,11,16].forEach(function(k){ fecha(p,k); });
  p.getRange('F2:F').setNumberFormat('@');
  p.getRange(1,13).setNote('De dónde salió el dato (ej: Instagram público, referido, me escribió).');
  p.getRange(1,14).setNote('Ley 25.326: ¿aceptó que lo contactemos y que guardemos sus datos?');
  p.getRange(1,15).setNote('Si pide no ser contactado: Sí. No volver a escribirle.');
  var rules = [];
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$O2="Sí"').setBackground('#f4cccc').setRanges([p.getRange('A2:P1000')]).build());
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($K2<>"",$K2<=TODAY(),$J2<>"Cerrado",$J2<>"Perdido",$O2<>"Sí")').setBackground('#fff2cc').setRanges([p.getRange('A2:P1000')]).build());
  p.setConditionalFormatRules(rules);

  var c = ss.insertSheet('Clientes_Activos');
  header(c, ['Cliente','Rubro','Paquete','Fecha_Alta','Setup_Cobrado','Abono_Mensual','Estado_Bot','Link_Sheet_Cliente','Vencimiento_Mensual']);
  lista(c, 3, ['Nivel 1','Nivel 2','Nivel 3']);
  lista(c, 7, ['Activo','Pausado']);
  [4,9].forEach(function(k){ fecha(c,k); });
  c.getRange('E2:F').setNumberFormat('#,##0.00');

  var f = ss.insertSheet('Finanzas_APIs');
  header(f, ['Fecha','Concepto','Categoría','Monto','Moneda','Notas']);
  fecha(f,1);
  lista(f, 3, ['API','Hosting','Dominio','Cobro']);
  lista(f, 5, ['ARS','USD']);
  f.getRange('D2:D').setNumberFormat('#,##0.00');

  var doc = DocumentApp.create('Nodelico_Playbook_Ventas');
  DriveApp.getFileById(doc.getId()).moveTo(folder);
  var body = doc.getBody();
  var H = {H1: DocumentApp.ParagraphHeading.TITLE, H2: DocumentApp.ParagraphHeading.HEADING1, H3: DocumentApp.ParagraphHeading.HEADING2};
  PLAYBOOK.forEach(function(b){
    var t = b[0], txt = b[1];
    if (H[t]) { body.appendParagraph(txt).setHeading(H[t]); }
    else if (t==='L') { body.appendListItem(txt).setGlyphType(DocumentApp.GlyphType.BULLET); }
    else if (t==='N') { body.appendListItem(txt).setGlyphType(DocumentApp.GlyphType.NUMBER); }
    else if (t==='Q') { var q = body.appendParagraph(txt); q.setIndentStart(28).setIndentFirstLine(28); q.editAsText().setItalic(true).setForegroundColor('#1f4e79'); }
    else if (t==='B') { body.appendParagraph(txt).editAsText().setBold(true); }
    else { body.appendParagraph(txt); }
  });
  var first = body.getChild(0);
  if (first.getType()===DocumentApp.ElementType.PARAGRAPH && first.asParagraph().getText()==='') first.removeFromParent();
  doc.saveAndClose();
  Logger.log('CARPETA ' + folder.getUrl());
  Logger.log('CRM ' + ss.getUrl());
  Logger.log('PLAYBOOK ' + doc.getUrl());
}
function header(sh, cols) {
  sh.getRange(1,1,1,cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  if (sh.getMaxColumns() > cols.length) sh.deleteColumns(cols.length+1, sh.getMaxColumns()-cols.length);
  sh.autoResizeColumns(1, cols.length);
}
function lista(sh, col, vals) {
  sh.getRange(2,col,999,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(vals,true).setAllowInvalid(false).build());
}
function fecha(sh, col) {
  var r = sh.getRange(2,col,999,1);
  r.setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('Fecha dd/mm/aaaa').build());
  r.setNumberFormat('dd/mm/yyyy');
}

function ajustarAnchos() {
  var ss = SpreadsheetApp.openById('1A4KHN5O7OWIRm5yfsGMew5HYVoAkSQZNO5bUqfvHe18');
  ss.getSheets().forEach(function(sh){ var n = sh.getLastColumn(); for (var i=1;i<=n;i++){ var w = String(sh.getRange(1,i).getValue()).length*9+30; sh.setColumnWidth(i, Math.max(w,110)); } });
  Logger.log('ANCHOS OK ' + ss.getSheets().map(function(s){return s.getName()+':'+s.getLastColumn();}).join(', '));
}

function arreglarNegritas() {
  var body = DocumentApp.openById('111xUTX5NtwAEJ0E9uGPVqStKLkObziEuFRf8X3W5A3E').getBody();
  var q = 0, o = 0;
  for (var k = 0; k < body.getNumChildren(); k++) {
    var el = body.getChild(k), t = el.getType();
    if (t !== DocumentApp.ElementType.PARAGRAPH && t !== DocumentApp.ElementType.LIST_ITEM) continue;
    var p = t === DocumentApp.ElementType.PARAGRAPH ? el.asParagraph() : el.asListItem();
    if (!p.getText()) continue;
    var tx = p.editAsText();
    if (t === DocumentApp.ElementType.PARAGRAPH && p.getIndentStart() === 28) { tx.setBold(false).setItalic(true).setForegroundColor('#1f4e79'); q++; }
    else if (p.getHeading() === DocumentApp.ParagraphHeading.NORMAL) { var esB = PLAYBOOK.some(function(x){ return x[0]==='B' && x[1]===p.getText(); }); tx.setItalic(false).setBold(esB).setForegroundColor('#000000'); o++; }
    else { tx.setItalic(false).setBold(false).setForegroundColor(null); o++; }
  }
  Logger.log('CITAS ' + q + ' / RESTO ' + o);
}


// ===== Fase 2: plantilla de propuesta con diseño (la usa n8n: copia + reemplazo de {{CAMPOS}}) =====
function crearPlantillaPropuesta() {
  var FOLDER_ID = '1BvgR7nGlRigXP9ZECmo2fUPN0xbSaFEY';
  var AZUL = '#1F3A5F', VERDE = '#2BB673', GRIS = '#5F6B7A', TEXTO = '#222222', FONDO = '#EEF5F1', LINEA = '#D5DCE3';
  var doc = DocumentApp.create('Plantilla_Propuesta_Nodelico (no borrar)');
  var body = doc.getBody();
  body.setMarginTop(54).setMarginBottom(54).setMarginLeft(62).setMarginRight(62);
  body.clear();
  function estilo(el, size, color, bold) {
    var t = el.editAsText();
    t.setFontFamily('Arial').setFontSize(size).setForegroundColor(color).setBold(!!bold);
    return el;
  }
  function par(texto, size, color, bold, antes, despues) {
    var p = body.appendParagraph(texto);
    estilo(p, size, color, bold);
    p.setSpacingBefore(antes || 0).setSpacingAfter(despues || 6).setLineSpacing(1.15);
    return p;
  }
  function titulo(texto) { return par(texto, 13, AZUL, true, 16, 4); }
  function viñeta(texto) {
    var li = body.appendListItem(texto);
    li.setGlyphType(DocumentApp.GlyphType.BULLET);
    estilo(li, 11, TEXTO, false);
    li.setSpacingAfter(3).setLineSpacing(1.15);
    return li;
  }
  var p0 = body.getParagraphs()[0];
  p0.setText('NODELICO  ·  Empleados digitales con IA');
  estilo(p0, 9, GRIS, false); p0.editAsText().setBold(0, 7, true).setForegroundColor(0, 7, VERDE);
  par('Propuesta para {{COMERCIO}}', 22, AZUL, true, 10, 2);
  par('{{FECHA}}{{PREPARADA_PARA}}  ·  {{RUBRO}}', 10, GRIS, false, 0, 6);
  body.appendHorizontalRule();
  titulo('Lo que vimos');
  par('{{DIAGNOSTICO}}', 11, TEXTO, false);
  titulo('Tu empleado digital por WhatsApp');
  par('{{SOLUCION}}', 11, TEXTO, false);
  viñeta('{{BENEFICIOS}}');
  titulo('Paquete recomendado');
  var tp = body.appendTable([['']]);
  tp.setBorderWidth(0);
  var celda = tp.getCell(0, 0);
  celda.setBackgroundColor(FONDO).setPaddingTop(10).setPaddingBottom(10).setPaddingLeft(14).setPaddingRight(14);
  var cp = celda.getChild(0).asParagraph(); cp.setText('{{PAQUETE_NOMBRE}}'); estilo(cp, 12, AZUL, true); cp.setSpacingAfter(4);
  var cl = celda.appendListItem('{{PAQUETE_ITEMS}}'); cl.setGlyphType(DocumentApp.GlyphType.BULLET); estilo(cl, 11, TEXTO, false); cl.setSpacingAfter(2);
  titulo('Qué incluye la implementación');
  ['Configuración con tus precios, horarios y preguntas frecuentes.',
   'Planilla de Google editable por vos, para cambiar precios y horarios sin depender de nadie.',
   'Capacitación de 30 minutos.',
   '[X] días de ajustes después de la puesta en marcha.'].forEach(viñeta);
  titulo('Inversión');
  var ti = body.appendTable([['Setup (pago único)', '[PRECIO_SETUP] [MONEDA]'], ['Abono mensual', '[PRECIO_ABONO] [MONEDA]'], ['Costos de WhatsApp Business / Meta, si aplican', '[DETALLE]']]);
  ti.setBorderColor(LINEA).setBorderWidth(1);
  for (var r = 0; r < 3; r++) {
    for (var c = 0; c < 2; c++) {
      var ce = ti.getCell(r, c); ce.setPaddingTop(6).setPaddingBottom(6).setPaddingLeft(8).setPaddingRight(8);
      var pp = ce.getChild(0).asParagraph();
      estilo(pp, r === 2 ? 10 : 11, r === 2 ? GRIS : (c === 1 ? AZUL : TEXTO), c === 1 && r < 2);
      if (c === 1) pp.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
    }
  }
  titulo('Plazos');
  par('Puesta en marcha en [X] días hábiles desde la confirmación y la entrega de datos.', 11, TEXTO, false);
  titulo('Tus datos, protegidos');
  par('Los datos de tus clientes se guardan en tu propia cuenta de Google. El asistente pide consentimiento y permite darse de baja, según la Ley 25.326.', 11, TEXTO, false);
  titulo('Próximo paso');
  var pf = par('Si estás de acuerdo, respondé "Confirmo" y coordinamos el arranque.', 11, TEXTO, false);
  pf.editAsText().setBold(30, 39, true);
  body.appendHorizontalRule();
  par('Facundo Luna  ·  Nodelico  ·  [CONTACTO]', 10, GRIS, false, 6, 0);
  doc.saveAndClose();
  var file = DriveApp.getFileById(doc.getId());
  file.moveTo(DriveApp.getFolderById(FOLDER_ID));
  Logger.log('PLANTILLA_ID=' + doc.getId());
}
