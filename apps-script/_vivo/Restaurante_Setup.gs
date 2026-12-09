// Nodelico - Plantilla de planilla para restaurantes y negocios gastronómicos.
// Ejecutar: crearPlantillaRestaurante  (crea una planilla nueva con datos ficticios en NODELICO_OPERACIONES)
var FOLDER_ID = '1BvgR7nGlRigXP9ZECmo2fUPN0xbSaFEY';
var CID = 'REST-DEMO-001';
var FONT = 'Montserrat';
var C = {
  dark: '#2B2622', dark2: '#3A332D', sub: '#D8CCBF', accent: '#C8553D', cream: '#FBF7F1', white: '#FFFFFF',
  line: '#E6DCCF', muted: '#8A7F75', text: '#2B2622',
  green: ['#DDEFD8', '#2F6B3A'], yellow: ['#FFF1C9', '#7A5B00'], red: ['#F8D9D4', '#9B2C1F'],
  blue: ['#DCE8F7', '#24538F'], grey: ['#ECE8E3', '#5F5852'], orange: ['#FCE3CF', '#9A4A12']
};

function crearPlantillaRestaurante() {
  var ss = SpreadsheetApp.create('Nodelico_Restaurante_DEMO_La_Esquina');
  DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(FOLDER_ID));
  ss.setSpreadsheetLocale('es_AR');
  ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires');
  var inicio = ss.getSheets()[0];
  inicio.setName('Inicio');

  var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  var d = function (n) { var x = new Date(hoy); x.setDate(x.getDate() + n); return x; };

  hojaConfig(ss);

  var menu = tabla(ss, 'Menú', 'Menú', 'Lo que cargues acá es lo que el asistente ofrece. Destildá "Disponible" cuando algo se termina.', [
    { n: 'Categoría', w: 130, lista: ['Entradas', 'Principales', 'Pastas', 'Pizzas', 'Minutas', 'Postres', 'Bebidas', 'Promos'] },
    { n: 'Plato', w: 240, bold: true, wrap: true },
    { n: 'Descripción', w: 330, wrap: true },
    { n: 'Precio', w: 110, precio: true },
    { n: 'Disponible', w: 100, check: true },
    { n: 'Etiqueta', w: 130, lista: ['Vegetariano', 'Vegano', 'Sin TACC', 'Picante', 'Para compartir'] },
    { n: 'Destacado', w: 100, check: true },
    { n: 'Foto (link)', w: 160 }
  ], [
    ['Entradas', 'Provoleta', 'Con orégano, ají molido y tomates asados', 9500, true, 'Vegetariano', false, ''],
    ['Entradas', 'Empanadas de carne (x3)', 'Cortadas a cuchillo, al horno', 7800, true, '', true, ''],
    ['Entradas', 'Rabas', 'Con limón y alioli de la casa', 12500, true, 'Para compartir', false, ''],
    ['Principales', 'Bife de chorizo', '400 g, con papas fritas o ensalada', 21000, true, '', true, ''],
    ['Principales', 'Milanesa napolitana', 'De ternera, con papas fritas', 16500, true, '', true, ''],
    ['Principales', 'Pollo al limón', 'Suprema grillada con puré de calabaza', 14800, true, 'Sin TACC', false, ''],
    ['Pastas', 'Sorrentinos de calabaza', 'Con salsa de crema y nuez', 13900, true, 'Vegetariano', false, ''],
    ['Pastas', 'Ñoquis de papa', 'Con estofado o fileto', 11800, false, '', false, ''],
    ['Pizzas', 'Muzzarella', 'Grande, 8 porciones', 12000, true, 'Vegetariano', false, ''],
    ['Pizzas', 'Fugazzeta rellena', 'Grande, 8 porciones', 15500, true, 'Para compartir', true, ''],
    ['Postres', 'Flan casero', 'Con dulce de leche o crema', 5200, true, 'Sin TACC', false, ''],
    ['Postres', 'Panqueques con dulce de leche', 'Dos unidades', 5900, true, '', false, ''],
    ['Bebidas', 'Agua sin gas 500 ml', '', 2200, true, '', false, ''],
    ['Bebidas', 'Gaseosa línea Coca-Cola 500 ml', '', 2900, true, '', false, ''],
    ['Bebidas', 'Malbec de la casa (copa)', '', 4800, true, '', false, ''],
    ['Promos', 'Promo mediodía', 'Plato del día + bebida + postre (lunes a viernes, 12 a 15)', 15900, true, '', true, '']
  ], {});

  var horarios = tabla(ss, 'Horarios', 'Horarios', 'Dejá vacíos los turnos en los que no abrís. Las fechas especiales tienen prioridad.', [
    { n: 'Día', w: 120, bold: true },
    { n: 'Abre', w: 90, check: true },
    { n: 'Mediodía desde', w: 130, hora: true },
    { n: 'Mediodía hasta', w: 130, hora: true },
    { n: 'Noche desde', w: 120, hora: true },
    { n: 'Noche hasta', w: 120, hora: true },
    { n: 'Delivery', w: 100, check: true },
    { n: 'Notas', w: 260, wrap: true }
  ], [
    ['Lunes', false, '', '', '', '', false, 'Cerrado'],
    ['Martes', true, '12:00', '15:30', '20:00', '00:00', true, ''],
    ['Miércoles', true, '12:00', '15:30', '20:00', '00:00', true, ''],
    ['Jueves', true, '12:00', '15:30', '20:00', '00:30', true, ''],
    ['Viernes', true, '12:00', '15:30', '20:00', '01:00', true, ''],
    ['Sábado', true, '12:00', '16:00', '20:00', '01:00', true, ''],
    ['Domingo', true, '12:00', '16:00', '', '', false, 'Solo mediodía']
  ], { extra: 2 });

  tabla(ss, 'Fechas_Especiales', 'Fechas especiales', 'Feriados, eventos o cierres. El asistente lo avisa antes de tomar una reserva para ese día.', [
    { n: 'Fecha', w: 120, fecha: true },
    { n: 'Qué pasa', w: 170, lista: ['Cerrado', 'Horario especial', 'Evento'], estados: { 'Cerrado': C.red, 'Horario especial': C.yellow, 'Evento': C.blue } },
    { n: 'Detalle', w: 420, wrap: true }
  ], [
    [new Date(hoy.getFullYear(), 11, 25), 'Cerrado', 'Navidad'],
    [new Date(hoy.getFullYear(), 11, 31), 'Horario especial', 'Solo mediodía, de 12 a 16'],
    [d(10), 'Evento', 'Noche de tango con menú fijo. Reservas solo con seña']
  ], {});

  tabla(ss, 'Espacios', 'Espacios y capacidad', 'Cuántos lugares hay por sector. El asistente no reserva más allá de esto.', [
    { n: 'Sector', w: 140, bold: true },
    { n: 'Mesas', w: 90, num: true },
    { n: 'Lugares', w: 90, num: true },
    { n: 'Reservable', w: 110, check: true },
    { n: 'Notas', w: 340, wrap: true }
  ], [
    ['Salón', 12, 44, true, ''],
    ['Terraza', 6, 24, true, 'Se cierra si llueve'],
    ['Barra', 0, 8, false, 'Sin reserva, por orden de llegada']
  ], {});

  var reservas = tabla(ss, 'Reservas', 'Reservas', 'Las carga el asistente o vos. Cambiá el Estado cuando la gente llega o cancela.', [
    { n: 'ID', w: 95, muted: true },
    { n: 'Fecha', w: 105, fecha: true },
    { n: 'Hora', w: 75, hora: true },
    { n: 'Nombre', w: 170, bold: true },
    { n: 'WhatsApp', w: 135, textoPlano: true },
    { n: 'Personas', w: 90, num: true },
    { n: 'Sector', w: 110, lista: ['Salón', 'Terraza', 'Barra', 'Indistinto'] },
    { n: 'Ocasión', w: 120, lista: ['Cumpleaños', 'Aniversario', 'Trabajo', 'Otra'] },
    { n: 'Estado', w: 125, lista: ['Pendiente', 'Confirmada', 'Llegó', 'No vino', 'Cancelada'], estados: { 'Pendiente': C.yellow, 'Confirmada': C.blue, 'Llegó': C.green, 'No vino': C.red, 'Cancelada': C.grey } },
    { n: 'Recordatorio', w: 120, lista: ['Pendiente', 'Enviado', 'No quiere'] },
    { n: 'Origen', w: 110, lista: ['WhatsApp', 'Teléfono', 'Instagram', 'Presencial'] },
    { n: 'Notas', w: 240, wrap: true }
  ], [
    ['R-0001', d(0), '13:00', 'Lucía Prueba', '5491100000101', 4, 'Salón', '', 'Confirmada', 'Enviado', 'WhatsApp', ''],
    ['R-0002', d(0), '21:30', 'Martín Ficticio', '5491100000102', 2, 'Terraza', 'Aniversario', 'Confirmada', 'Enviado', 'WhatsApp', 'Pidió mesa tranquila'],
    ['R-0003', d(1), '21:00', 'Grupo Ejemplo', '5491100000103', 8, 'Salón', 'Cumpleaños', 'Pendiente', 'Pendiente', 'Instagram', 'Traen torta'],
    ['R-0004', d(2), '13:30', 'Ana Demo', '5491100000104', 3, 'Indistinto', '', 'Confirmada', 'Pendiente', 'Teléfono', ''],
    ['R-0005', d(-1), '20:30', 'Diego Prueba', '5491100000105', 2, 'Salón', '', 'No vino', 'Enviado', 'WhatsApp', '']
  ], { cid: true });

  var pedidos = tabla(ss, 'Pedidos', 'Pedidos', 'Delivery y retiro. Mové el Estado a medida que avanza: el asistente le avisa al cliente.', [
    { n: 'ID', w: 95, muted: true },
    { n: 'Fecha y hora', w: 135, fechaHora: true },
    { n: 'Nombre', w: 160, bold: true },
    { n: 'WhatsApp', w: 135, textoPlano: true },
    { n: 'Pedido', w: 300, wrap: true },
    { n: 'Total', w: 110, precio: true },
    { n: 'Entrega', w: 105, lista: ['Delivery', 'Retiro'] },
    { n: 'Dirección', w: 220, wrap: true },
    { n: 'Pago', w: 130, lista: ['Efectivo', 'Transferencia', 'Mercado Pago'] },
    { n: 'Estado', w: 135, lista: ['Nuevo', 'En preparación', 'Listo', 'En camino', 'Entregado', 'Cancelado'], estados: { 'Nuevo': C.yellow, 'En preparación': C.orange, 'Listo': C.blue, 'En camino': C.blue, 'Entregado': C.green, 'Cancelado': C.grey } },
    { n: 'Notas', w: 220, wrap: true }
  ], [
    ['P-0001', new Date(new Date().getTime() - 25 * 60000), 'Sofía Demo', '5491100000201', '1 Fugazzeta rellena, 2 gaseosas', 21300, 'Delivery', 'Calle Falsa 123, 2° B', 'Transferencia', 'En preparación', 'Sin cebolla en una mitad'],
    ['P-0002', new Date(new Date().getTime() - 10 * 60000), 'Juan Ejemplo', '5491100000202', '3 empanadas de carne, 1 flan', 13000, 'Retiro', '', 'Efectivo', 'Nuevo', ''],
    ['P-0003', new Date(new Date().getTime() - 26 * 3600000), 'Carla Prueba', '5491100000203', '1 Milanesa napolitana, 1 agua', 18700, 'Delivery', 'Av. Ficticia 456', 'Mercado Pago', 'Entregado', '']
  ], { cid: true });

  tabla(ss, 'Preguntas', 'Preguntas frecuentes', 'Respuestas que el asistente usa tal cual. Escribilas como se las dirías a un cliente.', [
    { n: 'Pregunta', w: 300, bold: true, wrap: true },
    { n: 'Respuesta', w: 480, wrap: true },
    { n: 'Activa', w: 90, check: true }
  ], [
    ['¿Tienen opciones sin TACC?', 'Sí, en el menú están marcadas con la etiqueta Sin TACC. Avisanos al reservar y la cocina toma precauciones.', true],
    ['¿Se puede ir con mascotas?', 'En la terraza sí, en el salón no.', true],
    ['¿Hacen eventos privados?', 'Sí, para grupos de más de 20 personas. Te paso con el encargado para armarlo.', true],
    ['¿Tienen estacionamiento?', 'No, pero hay un estacionamiento a media cuadra (dato ficticio).', true],
    ['¿Cobran cubierto?', 'No cobramos cubierto.', true],
    ['¿Puedo llevar mi vino?', 'Sí, con un descorche de $3.000 por botella.', true]
  ], {});

  var clientes = tabla(ss, 'Clientes', 'Clientes', 'Se completa solo. Si el asistente te pasó un chat, cuando termines poné "Asistente pausado" en No.', [
    { n: 'WhatsApp', w: 135, textoPlano: true, bold: true },
    { n: 'Nombre', w: 170 },
    { n: 'Primer contacto', w: 130, fecha: true },
    { n: 'Última visita', w: 120, fecha: true },
    { n: 'Visitas', w: 85, num: true },
    { n: 'Acepta novedades', w: 145, lista: ['Sí', 'No', 'Sin responder'], estados: { 'Sí': C.green, 'No': C.grey } },
    { n: 'Asistente pausado', w: 150, lista: ['No', 'Sí'], estados: { 'Sí': C.orange } },
    { n: 'Motivo de la pausa', w: 220, wrap: true },
    { n: 'Baja', w: 80, lista: ['No', 'Sí'], estados: { 'Sí': C.red } },
    { n: 'Último mensaje', w: 140, fechaHora: true }
  ], [
    ['5491100000101', 'Lucía Prueba', d(-40), d(-12), 3, 'Sí', 'No', '', 'No', new Date()],
    ['5491100000102', 'Martín Ficticio', d(-5), '', 0, 'Sin responder', 'No', '', 'No', new Date()],
    ['5491100000105', 'Diego Prueba', d(-3), '', 0, 'No', 'Sí', 'Reclamo por una reserva', 'No', new Date()]
  ], { cid: true });

  hojaInicio(ss, inicio, { menu: menu, reservas: reservas, pedidos: pedidos, clientes: clientes });
  SpreadsheetApp.flush();
  arreglarFormulasInicio(ss);
  ss.setActiveSheet(inicio);
  ss.moveActiveSheet(1);
  var colores = { 'Inicio': C.dark, 'Configuración': C.accent, 'Menú': '#E09F3E', 'Horarios': '#E09F3E', 'Fechas_Especiales': '#E09F3E', 'Espacios': '#E09F3E', 'Preguntas': '#E09F3E', 'Reservas': '#5B8E7D', 'Pedidos': '#5B8E7D', 'Clientes': '#5B8E7D' };
  ss.getSheets().forEach(function (s) { if (colores[s.getName()]) s.setTabColor(colores[s.getName()]); });
  Logger.log(ss.getUrl());
}

// ---------- Tabla genérica: banda de título, encabezado y filas con formato ----------
function tabla(ss, nombre, titulo, subtitulo, cols, filas, o) {
  var sh = ss.insertSheet(nombre);
  if (o.cid) cols = [{ n: 'Comercio_ID', w: 110, oculto: true }].concat(cols);
  var nc = cols.length, n0 = 4, nf = Math.max(filas.length + 60, 100);
  sh.setHiddenGridlines(true);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setFontFamily(FONT).setFontSize(10).setFontColor(C.text).setVerticalAlignment('middle');
  banda(sh, nc, titulo, subtitulo);
  var head = sh.getRange(3, 1, 1, nc);
  head.setValues([cols.map(function (c) { return c.n; })]).setBackground(C.accent).setFontColor(C.white).setFontWeight('bold').setFontSize(10)
    .setVerticalAlignment('middle').setHorizontalAlignment('left');
  sh.setRowHeight(3, 34);
  var datos = sh.getRange(n0, 1, nf, nc);
  datos.setBorder(null, null, true, null, null, true, C.line, SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeights(n0, nf, 30);
  var band = datos.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  band.setFirstRowColor(C.white).setSecondRowColor(C.cream);
  var reglas = [];
  cols.forEach(function (c, i) {
    var col = i + 1, r = sh.getRange(n0, col, nf, 1);
    sh.setColumnWidth(col, c.w || 120);
    if (c.oculto) { sh.hideColumns(col); r.setFontColor(C.muted); }
    if (c.bold) r.setFontWeight('bold');
    if (c.muted) r.setFontColor(C.muted).setFontSize(9);
    if (c.wrap) r.setWrap(true); else r.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    if (c.precio) r.setNumberFormat('"$" #,##0').setHorizontalAlignment('right');
    if (c.num) r.setNumberFormat('0').setHorizontalAlignment('center');
    if (c.fecha) r.setNumberFormat('ddd dd/mm/yyyy').setHorizontalAlignment('left');
    if (c.fechaHora) r.setNumberFormat('dd/mm HH:mm').setHorizontalAlignment('left');
    if (c.hora) r.setNumberFormat('HH:mm').setHorizontalAlignment('center');
    if (c.textoPlano) r.setNumberFormat('@');
    if (c.check) { r.insertCheckboxes(); r.setHorizontalAlignment('center'); sh.getRange(3, col).setHorizontalAlignment('center'); }
    if (c.lista) r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(c.lista, true).setAllowInvalid(false).build());
    if (c.estados) Object.keys(c.estados).forEach(function (v) {
      reglas.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(v).setBackground(c.estados[v][0]).setFontColor(c.estados[v][1]).setBold(true).setRanges([r]).build());
    });
  });
  if (cols.some(function (c) { return c.check; }) && nombre === 'Menú') {
    var dispCol = letra(cols.map(function (c) { return c.n; }).indexOf('Disponible') + 1);
    reglas.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(aLocal('=AND($B' + n0 + '<>"",$' + dispCol + n0 + '=FALSE)')).setFontColor('#B4ABA2').setStrikethrough(true).setRanges([sh.getRange(n0, 1, nf, nc)]).build());
  }
  if (nombre === 'Reservas') {
    reglas.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$C' + n0 + '=TODAY()').setBold(true).setRanges([sh.getRange(n0, 3, nf, 1)]).setFontColor(C.accent).build());
  }
  if (filas.length) {
    var vals = filas.map(function (f) { return o.cid ? [CID].concat(f) : f; });
    sh.getRange(n0, 1, vals.length, nc).setValues(vals);
  }
  // Filas libres sin FALSE en los checkboxes: así lo que agrega el asistente cae en la primera fila vacía
  cols.forEach(function (c, i) { if (c.check) sh.getRange(n0 + filas.length, i + 1, nf - filas.length, 1).clearContent(); });
  sh.setConditionalFormatRules(reglas);
  sh.setFrozenRows(3);
  sh.getRange(1, 1, 3, nc).protect().setDescription('Encabezados de ' + nombre).setWarningOnly(true);
  limpiar(sh, nc, n0 + nf);
  return sh;
}

function banda(sh, nc, titulo, subtitulo) {
  var t = sh.getRange(1, 1, 1, nc), s = sh.getRange(2, 1, 1, nc);
  t.merge().setValue(titulo).setBackground(C.dark).setFontColor(C.white).setFontSize(18).setFontWeight('bold').setVerticalAlignment('bottom');
  s.merge().setValue(subtitulo).setBackground(C.dark).setFontColor(C.sub).setFontSize(10).setFontStyle('italic').setVerticalAlignment('top');
  sh.setRowHeight(1, 46); sh.setRowHeight(2, 30);
  t.setHorizontalAlignment('left'); s.setHorizontalAlignment('left');
  sh.getRange(1, 1, 2, 1).setFontFamily(FONT);
}

function limpiar(sh, nc, nr) {
  if (sh.getMaxColumns() > nc) sh.deleteColumns(nc + 1, sh.getMaxColumns() - nc);
  if (sh.getMaxRows() > nr) sh.deleteRows(nr + 1, sh.getMaxRows() - nr);
}

function letra(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

// ---------- Configuración: opciones del local y del asistente ----------
function hojaConfig(ss) {
  var sh = ss.insertSheet('Configuración');
  var SI_NO = ['Sí', 'No'];
  var filas = [
    ['', 'Novedades de hoy', '', ''],
    ['plato_del_dia', 'Plato del día', '', 'Lo cambiás acá o mandándole un WhatsApp al asistente desde tu número.'],
    ['plato_del_dia_precio', 'Precio del plato del día', '', ''],
    ['aviso_del_dia', 'Aviso del día', '', 'Algo que el asistente tiene que contar hoy. Ej.: "hoy no hay delivery".'],
    ['novedades_fecha', 'Válido para el día', '', 'El asistente usa el plato y el aviso solo si esta fecha es hoy. Se completa sola.'],
    ['', 'Tu local', '', ''],
    ['comercio_id', 'ID Nodelico', CID, 'Lo usa Nodelico. No lo cambies.'],
    ['nombre_local', 'Nombre del local', 'Cantina La Esquina', 'Como querés que el asistente lo nombre.'],
    ['tipo_negocio', 'Tipo de negocio', 'Restaurante', '', ['Restaurante', 'Bar', 'Cafetería', 'Pizzería / delivery', 'Heladería', 'Cancha / complejo', 'Otro']],
    ['direccion', 'Dirección', 'Av. Siempreviva 742, Palermo (dato ficticio)', ''],
    ['link_maps', 'Link de Google Maps', '', 'Se lo manda a quien pregunte cómo llegar.'],
    ['instagram', 'Instagram', '@laesquina.demo', ''],
    ['telefono_encargado', 'WhatsApp del encargado', '5491100000099', 'Recibe los avisos: reclamos, grupos grandes, pedidos especiales.'],
    ['', 'El asistente', '', ''],
    ['nombre_asistente', 'Nombre del asistente', 'Sofi', 'Con este nombre se presenta.'],
    ['tono', 'Tono', 'Cercano', 'Cercano: tutea y es cálido. Formal: trata de usted. Canchero: más relajado, para bares.', ['Cercano', 'Formal', 'Canchero']],
    ['emojis', 'Emojis', 'Pocos', '', ['Ninguno', 'Pocos', 'Varios']],
    ['bienvenida', 'Saludo inicial', '¡Hola! Soy Sofi, de Cantina La Esquina. ¿Querés reservar, hacer un pedido o ver el menú?', 'Primer mensaje a quien escribe por primera vez.'],
    ['palabras_derivar', 'Palabras que pasan el chat a una persona', 'reclamo, queja, encargado, gerente', 'Separadas por coma. Además de estas, siempre deriva si alguien está enojado.'],
    ['', 'Funciones', '', ''],
    ['mod_consultas', 'Responder consultas (menú, horarios, precios)', 'Sí', '', SI_NO],
    ['mod_reservas', 'Tomar reservas', 'Sí', '', SI_NO],
    ['mod_pedidos', 'Tomar pedidos (delivery y retiro)', 'Sí', '', SI_NO],
    ['mod_recordatorio', 'Recordar la reserva el día anterior', 'Sí', 'Necesita una plantilla aprobada por Meta.', SI_NO],
    ['mod_resena', 'Pedir reseña en Google después de la visita', 'No', 'Usa el link de reseñas de abajo.', SI_NO],
    ['mod_fidelizacion', 'Programa de puntos', 'No', 'Próximamente.', SI_NO],
    ['', 'Reservas', '', ''],
    ['reserva_max_personas', 'Máximo de personas por reserva', 8, 'Grupos más grandes se pasan al encargado.'],
    ['reserva_anticipacion_horas', 'Anticipación mínima (horas)', 2, ''],
    ['reserva_duracion_min', 'Duración de una mesa (minutos)', 90, 'Para calcular cuándo se libera el lugar.'],
    ['reserva_tolerancia_min', 'Tolerancia de llegada (minutos)', 15, 'El asistente lo aclara al confirmar.'],
    ['', 'Pedidos', '', ''],
    ['pedido_minimo', 'Pedido mínimo para delivery', 8000, ''],
    ['costo_envio', 'Costo de envío', 1500, ''],
    ['zona_envio', 'Zona de entrega', 'Palermo, Villa Crespo y Almagro', ''],
    ['tiempo_estimado_min', 'Demora estimada (minutos)', 40, ''],
    ['medios_pago', 'Medios de pago', 'Efectivo, transferencia y Mercado Pago', ''],
    ['alias_pago', 'Alias para transferencias', 'laesquina.demo (ficticio)', 'Se lo pasa al cliente al confirmar el pedido.'],
    ['', 'Reseñas', '', ''],
    ['link_resena', 'Link para dejar reseña en Google', '', 'Lo usan el asistente y los carteles con QR o NFC.']
  ];
  var nc = 4, n0 = 4;
  sh.setHiddenGridlines(true);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setFontFamily(FONT).setFontSize(10).setFontColor(C.text).setVerticalAlignment('middle');
  banda(sh, nc, 'Configuración', 'Cambiá solo la columna Valor. El asistente usa estos datos en el próximo mensaje.');
  sh.getRange(3, 1, 1, nc).setValues([['Clave', 'Opción', 'Valor', 'Para qué sirve']]).setBackground(C.accent).setFontColor(C.white).setFontWeight('bold');
  sh.setRowHeight(3, 34);
  sh.getRange(n0, 1, filas.length, nc).setValues(filas.map(function (f) { return f.slice(0, 4); }));
  sh.setRowHeights(n0, filas.length, 32);
  filas.forEach(function (f, i) {
    var row = n0 + i;
    if (!f[0]) {
      sh.getRange(row, 2, 1, 3).setBackground(C.cream).setFontColor(C.accent).setFontWeight('bold').setFontSize(11)
        .setBorder(null, null, true, null, null, null, C.accent, SpreadsheetApp.BorderStyle.SOLID);
      sh.setRowHeight(row, 38);
      sh.getRange(row, 2).setVerticalAlignment('bottom');
      return;
    }
    var v = sh.getRange(row, 3);
    v.setBackground('#FFFDF9').setFontWeight('bold').setBorder(true, true, true, true, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID).setWrap(true);
    if (f[4]) v.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(f[4], true).setAllowInvalid(false).build());
    if (f[0] === 'novedades_fecha') v.setNumberFormat('@');
    if (/pedido_minimo|costo_envio|plato_del_dia_precio/.test(f[0])) v.setNumberFormat('"$" #,##0').setHorizontalAlignment('left');
    if (typeof f[2] === 'number') v.setHorizontalAlignment('left');
    if (f[0] === 'telefono_encargado' || f[0] === 'comercio_id') v.setNumberFormat('@').setValue(String(f[2]));
    if (f[0] === 'comercio_id') v.setFontColor(C.muted).setFontWeight('normal');
  });
  sh.getRange(n0, 2, filas.length, 1).setFontColor(C.text).setWrap(true);
  sh.getRange(n0, 4, filas.length, 1).setFontColor(C.muted).setFontSize(9).setWrap(true);
  var reglas = [
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Sí').setBackground(C.green[0]).setFontColor(C.green[1]).setRanges([sh.getRange(n0, 3, filas.length, 1)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('No').setBackground(C.grey[0]).setFontColor(C.grey[1]).setRanges([sh.getRange(n0, 3, filas.length, 1)]).build()
  ];
  sh.setConditionalFormatRules(reglas);
  sh.setColumnWidth(1, 150); sh.setColumnWidth(2, 300); sh.setColumnWidth(3, 330); sh.setColumnWidth(4, 360);
  sh.hideColumns(1);
  sh.setFrozenRows(3);
  var p = sh.protect().setDescription('Configuración: solo la columna Valor').setWarningOnly(true);
  limpiar(sh, nc, n0 + filas.length + 2);
  return sh;
}

// ---------- Inicio: panel del día y guía de la planilla ----------
function hojaInicio(ss, sh, hojas) {
  sh.clear();
  sh.setHiddenGridlines(true);
  var anchos = [24, 170, 16, 170, 16, 170, 16, 170, 16, 170, 24];
  anchos.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (sh.getMaxColumns() > anchos.length) sh.deleteColumns(anchos.length + 1, sh.getMaxColumns() - anchos.length);
  sh.getRange(1, 1, sh.getMaxRows(), anchos.length).setFontFamily(FONT).setFontColor(C.text).setVerticalAlignment('middle').setBackground(C.cream);
  sh.getRange(1, 1, 4, anchos.length).setBackground(C.dark);
  sh.setRowHeight(1, 18);
  sh.getRange('B2:J2').merge().setFormula('=IFERROR(VLOOKUP("nombre_local",\'Configuración\'!A:C,3,FALSE),"Tu local")').setFontColor(C.white).setFontSize(24).setFontWeight('bold');
  sh.getRange('B3:J3').merge().setFormula('="Panel del día · "&TEXT(TODAY(),"dddd d ""de"" mmmm")').setFontColor(C.sub).setFontSize(11);
  sh.setRowHeight(2, 50); sh.setRowHeight(3, 26); sh.setRowHeight(4, 20);
  sh.setRowHeight(5, 22);

  var R = function (h, nombreCol) { return letra(colDe(h, nombreCol)); };
  var rs = "'Reservas'!", pd = "'Pedidos'!", mn = "'Menú'!", cl = "'Clientes'!";
  var kpis = [
    ['Reservas hoy', '=COUNTIFS(' + rs + R(hojas.reservas, 'Fecha') + '4:' + R(hojas.reservas, 'Fecha') + ',TODAY(),' + rs + R(hojas.reservas, 'Estado') + '4:' + R(hojas.reservas, 'Estado') + ',"<>Cancelada")'],
    ['Personas hoy', '=SUMIFS(' + rs + R(hojas.reservas, 'Personas') + '4:' + R(hojas.reservas, 'Personas') + ',' + rs + R(hojas.reservas, 'Fecha') + '4:' + R(hojas.reservas, 'Fecha') + ',TODAY(),' + rs + R(hojas.reservas, 'Estado') + '4:' + R(hojas.reservas, 'Estado') + ',"<>Cancelada")'],
    ['Pedidos en curso', '=COUNTIFS(' + pd + R(hojas.pedidos, 'ID') + '4:' + R(hojas.pedidos, 'ID') + ',"<>",' + pd + R(hojas.pedidos, 'Estado') + '4:' + R(hojas.pedidos, 'Estado') + ',"<>Entregado",' + pd + R(hojas.pedidos, 'Estado') + '4:' + R(hojas.pedidos, 'Estado') + ',"<>Cancelado")'],
    ['Platos sin stock', '=COUNTIFS(' + mn + R(hojas.menu, 'Plato') + '4:' + R(hojas.menu, 'Plato') + ',"<>",' + mn + R(hojas.menu, 'Disponible') + '4:' + R(hojas.menu, 'Disponible') + ',FALSE)'],
    ['Chats para atender', '=COUNTIF(' + cl + R(hojas.clientes, 'Asistente pausado') + '4:' + R(hojas.clientes, 'Asistente pausado') + ',"Sí")']
  ];
  kpis.forEach(function (k, i) {
    var col = 2 + i * 2;
    sh.getRange(6, col).setValue(k[0].toUpperCase()).setFontSize(8).setFontColor(C.muted).setFontWeight('bold').setBackground(C.white).setVerticalAlignment('bottom');
    sh.getRange(7, col).setFormula(k[1]).setFontSize(26).setFontWeight('bold').setFontColor(i === 4 ? C.accent : C.text).setBackground(C.white).setHorizontalAlignment('left').setVerticalAlignment('top').setNumberFormat('0');
    sh.getRange(6, col, 2, 1).setBorder(true, true, true, true, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(6, col, 1, 1).setBorder(true, null, null, null, null, null, i === 4 ? C.accent : C.dark, SpreadsheetApp.BorderStyle.SOLID_THICK);
  });
  sh.setRowHeight(6, 30); sh.setRowHeight(7, 48); sh.setRowHeight(8, 26);

  sh.getRange('B9:J9').merge().setValue('Cómo usar esta planilla').setFontSize(13).setFontWeight('bold').setFontColor(C.accent);
  sh.setRowHeight(9, 34);
  var guia = [
    ['Configuración', 'Nombre del local, tono del asistente y qué funciones están prendidas.'],
    ['Menú', 'Platos, precios y disponibilidad. Destildá lo que se terminó y el asistente deja de ofrecerlo.'],
    ['Horarios', 'Días y turnos de apertura, y si hay delivery.'],
    ['Fechas_Especiales', 'Feriados, cierres y eventos.'],
    ['Espacios', 'Sectores y cantidad de lugares para reservas.'],
    ['Preguntas', 'Respuestas a las preguntas que más te hacen.'],
    ['Reservas', 'Las que toma el asistente y las que cargues vos. Cambiá el Estado cuando llegan o cancelan.'],
    ['Pedidos', 'Delivery y retiro, con su estado.'],
    ['Clientes', 'Quién te escribió y qué chats esperan una respuesta tuya.']
  ];
  guia.forEach(function (g, i) {
    var row = 10 + i, gid = ss.getSheetByName(g[0]).getSheetId();
    var nombre = g[0].replace('_', ' ');
    sh.getRange(row, 2).setFormula('=HYPERLINK("#gid=' + gid + '","' + nombre + '  →")').setFontWeight('bold').setFontColor(C.text).setBackground(C.white);
    sh.getRange(row, 4, 1, 7).merge().setValue(g[1]).setFontColor(C.muted).setBackground(C.white);
    sh.getRange(row, 2, 1, 9).setBorder(null, null, true, null, null, null, C.line, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(row, 3).setBackground(C.white);
    sh.setRowHeight(row, 30);
  });
  var r0 = 10 + guia.length + 1;
  sh.getRange(r0, 2, 1, 9).merge().setValue('Colores de estado').setFontSize(13).setFontWeight('bold').setFontColor(C.accent);
  sh.setRowHeight(r0, 34);
  var leyenda = [['Pendiente / Nuevo', C.yellow], ['Confirmada / Listo', C.blue], ['Llegó / Entregado', C.green], ['No vino / Baja', C.red], ['Cancelada', C.grey]];
  leyenda.forEach(function (l, i) {
    sh.getRange(r0 + 1, 2 + i * 2).setValue(l[0]).setBackground(l[1][0]).setFontColor(l[1][1]).setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center');
  });
  sh.setRowHeight(r0 + 1, 28);
  sh.getRange(r0 + 3, 2, 1, 9).merge().setValue('Hecho por Nodelico · Los datos de esta planilla son ficticios').setFontSize(8).setFontColor(C.muted);
  if (sh.getMaxRows() > r0 + 5) sh.deleteRows(r0 + 6, sh.getMaxRows() - (r0 + 5));
  sh.protect().setDescription('Inicio').setWarningOnly(true);
}


// Sheets en es_AR usa ";" como separador de fórmulas.
function aLocal(f) { var out = '', q = false; for (var i = 0; i < f.length; i++) { var ch = f[i]; if (ch === '"') q = !q; out += (!q && ch === ',') ? ';' : ch; } return out; }

function arreglarFormulasDemo() { arreglarFormulasInicio(SpreadsheetApp.openById('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA')); }

function arreglarFormulasInicio(ss) {
  var sh = ss.getSheetByName('Inicio');
  var r = sh.getDataRange(), fs = r.getFormulas();
  for (var i = 0; i < fs.length; i++) for (var j = 0; j < fs[i].length; j++) if (fs[i][j]) sh.getRange(i + 1, j + 1).setFormula(aLocal(fs[i][j]));
  sh.getRange('B2:J3').setHorizontalAlignment('left');
  sh.getRange('B10:B18').setHorizontalAlignment('left');
}

function pulirDemo() {
  var ss = SpreadsheetApp.openById('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA');
  var ini = ss.getSheetByName('Inicio');
  ini.getRange('B3').setFormula(aLocal('="Panel del día · "&TEXT(TODAY(),"dddd d ""de"" mmmm")'));
  var mn = ss.getSheetByName('Menú');
  mn.setColumnWidth(2, 240); mn.getRange('B4:B').setWrap(true);
  var rules = mn.getConditionalFormatRules().filter(function (r) { return !r.getBooleanCondition() || r.getBooleanCondition().getCriteriaType() !== SpreadsheetApp.BooleanCriteria.CUSTOM_FORMULA; });
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(aLocal('=AND($B4<>"",$E4=FALSE)')).setFontColor('#B4ABA2').setStrikethrough(true).setRanges([mn.getRange('A4:H')]).build());
  mn.setConditionalFormatRules(rules);
  ss.getSheetByName('Configuración').getRange('B4:B').setWrap(true);
}

function colDe(sh, nombre) {
  var h = sh.getRange(3, 1, 1, sh.getLastColumn()).getValues()[0];
  return h.indexOf(nombre) + 1;
}


// ---------- One-off: agrega "Novedades de hoy" a la planilla demo ----------
var NOVEDADES = [
  ['', 'Novedades de hoy', '', ''],
  ['plato_del_dia', 'Plato del día', '', 'Lo cambiás acá o mandándole un WhatsApp al asistente desde tu número.'],
  ['plato_del_dia_precio', 'Precio del plato del día', '', ''],
  ['aviso_del_dia', 'Aviso del día', '', 'Algo que el asistente tiene que contar hoy. Ej.: "hoy no hay delivery".'],
  ['novedades_fecha', 'Válido para el día', '', 'El asistente usa el plato y el aviso solo si esta fecha es hoy. Se completa sola.']
];
function agregarNovedadesDemo() {
  var ss = SpreadsheetApp.openById('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA');
  var sh = ss.getSheetByName('Configuración');
  var claves = sh.getRange(4, 1, sh.getLastRow() - 3, 1).getValues().map(function (r) { return r[0]; });
  if (claves.indexOf('plato_del_dia') >= 0) { Logger.log('ya estaba'); return; }
  var n = NOVEDADES.length;
  sh.insertRowsBefore(4, n);
  sh.getRange(4, 1, n, 4).setValues(NOVEDADES);
  var sec = 4 + n, normal = sec + 3;
  sh.getRange(sec, 1, 1, 4).copyTo(sh.getRange(4, 1, 1, 4), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.setRowHeight(4, 38);
  for (var i = 1; i < n; i++) {
    sh.getRange(normal, 1, 1, 4).copyTo(sh.getRange(4 + i, 1, 1, 4), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.setRowHeight(4 + i, 32);
  }
  sh.getRange(6, 3).setNumberFormat('"$" #,##0').setHorizontalAlignment('left');
  sh.getRange(8, 3).setNumberFormat('@');
  var last = sh.getLastRow();
  var reglas = sh.getConditionalFormatRules().map(function (r) { return r.copy().setRanges([sh.getRange(4, 3, last - 3, 1)]).build(); });
  sh.setConditionalFormatRules(reglas);
  Logger.log('ok');
}


// ---------- One-off: vacía los checkboxes de las filas libres en la planilla demo ----------
function vaciarFilasLibresDemo() {
  var ss = SpreadsheetApp.openById('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA');
  var log = [];
  ['Menú', 'Preguntas', 'Espacios', 'Horarios'].forEach(function (nombre) {
    var sh = ss.getSheetByName(nombre); if (!sh) return;
    var nr = sh.getMaxRows() - 3, nc = sh.getLastColumn();
    var rg = sh.getRange(4, 1, nr, nc), v = rg.getValues();
    var libres = 0, movidas = [];
    var ultimaReal = 0;
    v.forEach(function (fila, i) { if (fila.some(function (x) { return x !== '' && x !== false && x !== true; })) ultimaReal = i; });
    // filas con datos que quedaron lejos (agregadas al final por el bug): las junto arriba
    var primeraLibre = -1;
    for (var i = 0; i < v.length; i++) { if (!v[i].some(function (x) { return x !== '' && x !== false && x !== true; })) { primeraLibre = i; break; } }
    for (var j = primeraLibre + 1; primeraLibre >= 0 && j < v.length; j++) {
      if (v[j].some(function (x) { return x !== '' && x !== false && x !== true; })) { movidas.push(v[j]); sh.getRange(4 + j, 1, 1, nc).clearContent(); v[j] = v[j].map(function () { return ''; }); }
    }
    if (movidas.length) { sh.getRange(4 + primeraLibre, 1, movidas.length, nc).setValues(movidas); for (var k = 0; k < movidas.length; k++) v[primeraLibre + k] = movidas[k]; }
    v.forEach(function (fila, i) {
      var vacia = !fila.some(function (x) { return x !== '' && x !== false && x !== true; });
      if (vacia && fila.some(function (x) { return x === false || x === true; })) { sh.getRange(4 + i, 1, 1, nc).clearContent(); libres++; }
    });
    log.push(nombre + ': ' + libres + ' filas libres, ' + movidas.length + ' movidas');
  });
  Logger.log(log.join(' | '));
}


// ---------- Plantilla vacía para clientes nuevos (la copia el formulario de alta en n8n) ----------
// Copia la demo y borra todos los datos ficticios, dejando formato, listas, checkboxes y fórmulas.
var DEMO_ID = '1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA';
function crearPlantillaVaciaRestaurante() {
  var copia = DriveApp.getFileById(DEMO_ID).makeCopy('Nodelico_Restaurante_PLANTILLA (no editar)', DriveApp.getFolderById(FOLDER_ID));
  var ss = SpreadsheetApp.openById(copia.getId());
  ['Menú', 'Fechas_Especiales', 'Espacios', 'Reservas', 'Pedidos', 'Preguntas', 'Clientes'].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    if (sh.getMaxRows() > 3) sh.getRange(4, 1, sh.getMaxRows() - 3, sh.getMaxColumns()).clearContent();
  });
  var ho = ss.getSheetByName('Horarios');
  ho.getRange(4, 2, 7, ho.getLastColumn() - 1).clearContent();
  var cf = ss.getSheetByName('Configuración');
  var vaciar = ['comercio_id', 'nombre_local', 'direccion', 'link_maps', 'instagram', 'telefono_encargado', 'bienvenida', 'plato_del_dia', 'plato_del_dia_precio', 'aviso_del_dia', 'novedades_fecha', 'zona_envio', 'alias_pago', 'link_resena'];
  var claves = cf.getRange(4, 1, cf.getLastRow() - 3, 1).getValues();
  claves.forEach(function (r, i) { if (vaciar.indexOf(r[0]) >= 0) cf.getRange(4 + i, 3).clearContent(); });
  Logger.log('PLANTILLA_ID ' + copia.getId());
}


// ── Fidelización y página del local (2026-11-27) ──
function agregarFidelizacion_(id, demo) {
  var sh = SpreadsheetApp.openById(id).getSheetByName('Configuración');
  var fila = function (k) { var v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues(); for (var i = 0; i < v.length; i++) if (v[i][0] === k) return i + 1; return 0; };
  if (fila('fidelizacion_meta')) return 'ya estaba';
  var ri = fila('instagram');
  sh.insertRowAfter(ri);
  sh.getRange(ri, 1, 1, 4).copyTo(sh.getRange(ri + 1, 1, 1, 4));
  sh.getRange(ri + 1, 3).setNumberFormat('@');
  sh.getRange(ri + 1, 1, 1, 4).setValues([['whatsapp_local', 'WhatsApp del asistente', demo ? '5491100000000' : '', 'El número que atiende el asistente. Lo usan la página del local y los QR.']]);
  var rm = fila('mod_fidelizacion');
  sh.getRange(rm, 2).setValue('Tarjeta de fidelización');
  sh.getRange(rm, 4).setValue('Se ve en la página del local (QR o NFC).');
  if (demo) sh.getRange(rm, 3).setValue('Sí');
  var rs = fila('link_resena');
  sh.insertRowsAfter(rs, 4);
  sh.getRange(rs - 1, 1, 1, 4).copyTo(sh.getRange(rs + 1, 1, 1, 4));
  for (var j = 2; j <= 4; j++) sh.getRange(rs, 1, 1, 4).copyTo(sh.getRange(rs + j, 1, 1, 4));
  sh.getRange(rs + 1, 1, 4, 4).setValues([
    ['', 'Fidelización', '', ''],
    ['fidelizacion_meta', 'Visitas para el premio', 6, 'Cuántas visitas hacen falta. Se suma una por día desde la página del local.'],
    ['fidelizacion_premio', 'Premio', demo ? 'Un postre de regalo' : '', 'Lo que gana el cliente al completar la tarjeta.'],
    ['fidelizacion_condiciones', 'Condiciones', 'Una visita por día. El premio se canjea en el local.', 'Se muestra debajo de la tarjeta.']
  ]);
  return 'ok ' + ri + ' ' + rs;
}
function agregarFidelizacionTodo() {
  Logger.log('demo: ' + agregarFidelizacion_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', true));
  Logger.log('plantilla: ' + agregarFidelizacion_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo', false));
}


function agregarCodigoNfc_(id, demo) {
  var sh = SpreadsheetApp.openById(id).getSheetByName('Configuración');
  var v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  var fila = function (k) { for (var i = 0; i < v.length; i++) if (v[i][0] === k) return i + 1; return 0; };
  if (fila('codigo_nfc')) return 'ya estaba';
  var rc = fila('fidelizacion_condiciones');
  sh.insertRowAfter(rc);
  sh.getRange(rc, 1, 1, 4).copyTo(sh.getRange(rc + 1, 1, 1, 4));
  sh.getRange(rc + 1, 3).setNumberFormat('@');
  var cod = demo ? Utilities.getUuid().replace(/-/g, '').slice(0, 8) : '';
  sh.getRange(rc + 1, 1, 1, 4).setValues([['codigo_nfc', 'Código del NFC de la caja', cod, 'Va grabado en el tag NFC. Solo con ese tag se suman visitas. Si lo cambiás, volvé a grabar el tag.']]);
  return 'ok ' + (rc + 1) + ' ' + cod;
}
function agregarCodigoNfcTodo() {
  Logger.log('demo: ' + agregarCodigoNfc_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', true));
  Logger.log('plantilla: ' + agregarCodigoNfc_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo', false));
}


// ── Pedidos desde la mesa (2026-11-27) ──
function agregarMesas_(id, demo) {
  var ss = SpreadsheetApp.openById(id), out = [];
  var ped = ss.getSheetByName('Pedidos');
  var hdr = ped.getRange(3, 1, 1, ped.getLastColumn()).getValues()[0];
  var lista = function (nombre, valores) { var c = hdr.indexOf(nombre) + 1; if (!c) return; ped.getRange(4, c, ped.getMaxRows() - 3, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build()); };
  lista('Entrega', ['Delivery', 'Retiro', 'Mesa']);
  lista('Pago', ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta']);
  out.push('pedidos ok');
  if (!ss.getSheetByName('Mesas')) {
    var sh = tabla(ss, 'Mesas', 'Mesas', 'Llamados desde la mesa: mozo y cuenta. Poné Atendido cuando lo resuelvas.', [
      { n: 'ID', w: 95, muted: true },
      { n: 'Fecha y hora', w: 120, fechaHora: true },
      { n: 'Mesa', w: 80, num: true, bold: true },
      { n: 'Pide', w: 120, lista: ['Mozo', 'Cuenta'], estados: { 'Cuenta': C.blue } },
      { n: 'Pago', w: 130, lista: ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'] },
      { n: 'Estado', w: 120, lista: ['Pendiente', 'Atendido'], estados: { 'Pendiente': C.yellow, 'Atendido': C.green } },
      { n: 'Notas', w: 260, wrap: true }
    ], [], { cid: true });
    ss.setActiveSheet(sh); ss.moveActiveSheet(ss.getSheetByName('Pedidos').getIndex() + 1);
    sh.setTabColor('#5B8E7D');
    out.push('mesas creada');
  }
  var cf = ss.getSheetByName('Configuración');
  var v = cf.getRange(1, 1, cf.getLastRow(), 1).getValues();
  var fila = function (k) { for (var i = 0; i < v.length; i++) if (v[i][0] === k) return i + 1; return 0; };
  if (!fila('mod_mesa')) {
    var rf = fila('mod_fidelizacion');
    cf.insertRowAfter(rf);
    cf.getRange(rf, 1, 1, 4).copyTo(cf.getRange(rf + 1, 1, 1, 4));
    cf.getRange(rf + 1, 1, 1, 4).setValues([['mod_mesa', 'Pedidos desde la mesa (QR o NFC)', demo ? 'Sí' : 'No', 'Carta con carrito, llamar al mozo y pedir la cuenta. Usa el código del NFC.']]);
    out.push('config ok');
  }
  return out.join(', ');
}
function agregarMesasTodo() {
  Logger.log('demo: ' + agregarMesas_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', true));
  Logger.log('plantilla: ' + agregarMesas_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo', false));
}

function agregarCodigoSalon_(id, demo) {
  var sh = SpreadsheetApp.openById(id).getSheetByName('Configuración');
  var v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  var fila = function (k) { for (var i = 0; i < v.length; i++) if (v[i][0] === k) return i + 1; return 0; };
  if (fila('codigo_salon')) return 'ya estaba';
  var rc = fila('mod_mesa');
  sh.insertRowAfter(rc);
  sh.getRange(rc, 1, 1, 4).copyTo(sh.getRange(rc + 1, 1, 1, 4));
  sh.getRange(rc + 1, 3).clearDataValidations().setNumberFormat('@');
  var cod = demo ? Utilities.getUuid().replace(/-/g, '').slice(0, 10) : '';
  sh.getRange(rc + 1, 1, 1, 4).setValues([['codigo_salon', 'Código de la pantalla del salón', cod, 'Va en el link de la pantalla de pedidos del local. Si lo cambiás, el link viejo deja de andar.']]);
  return 'ok ' + (rc + 1) + ' ' + cod;
}
function agregarCodigoSalonTodo() {
  Logger.log('demo: ' + agregarCodigoSalon_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', true));
  Logger.log('plantilla: ' + agregarCodigoSalon_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo', false));
}

function agregarOpiniones_(id, demo) {
  var ss = SpreadsheetApp.openById(id), out = [];
  if (!ss.getSheetByName('Opiniones')) {
    var sh = tabla(ss, 'Opiniones', 'Opiniones', 'Lo que dejan los clientes desde el QR. Leelas y marcá Vista o Resuelta.', [
      { n: 'ID', w: 95, muted: true },
      { n: 'Fecha y hora', w: 120, fechaHora: true },
      { n: 'Estrellas', w: 90, num: true, bold: true },
      { n: 'Comentario', w: 320, wrap: true },
      { n: 'Mesa', w: 70, num: true },
      { n: 'WhatsApp', w: 130 },
      { n: 'Estado', w: 110, lista: ['Nueva', 'Vista', 'Resuelta'], estados: { 'Nueva': C.yellow, 'Resuelta': C.green } }
    ], [], { cid: true });
    ss.setActiveSheet(sh); ss.moveActiveSheet(ss.getSheetByName('Mesas').getIndex() + 1);
    sh.setTabColor('#C8553D');
    out.push('opiniones creada');
  }
  var cl = ss.getSheetByName('Clientes');
  var lc = cl.getLastColumn(), hdr = cl.getRange(3, 1, 1, lc).getValues()[0];
  if (hdr.indexOf('Opinión premiada') < 0) {
    cl.insertColumnAfter(lc);
    cl.getRange(3, lc, cl.getMaxRows() - 2, 1).copyTo(cl.getRange(3, lc + 1, cl.getMaxRows() - 2, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    cl.getRange(4, lc + 1, cl.getMaxRows() - 3, 1).clearDataValidations().clearContent();
    cl.getRange(3, lc + 1).setValue('Opinión premiada');
    cl.setColumnWidth(lc + 1, 130);
    out.push('clientes ok');
  }
  var cf = ss.getSheetByName('Configuración');
  var v = cf.getRange(1, 1, cf.getLastRow(), 3).getValues();
  var fila = function (k) { for (var i = 0; i < v.length; i++) if (v[i][0] === k) return i + 1; return 0; };
  if (!fila('opinion_estampita')) {
    var rr = fila('link_resena'), rm = fila('mod_resena');
    cf.insertRowAfter(rr);
    cf.getRange(rm, 1, 1, 4).copyTo(cf.getRange(rr + 1, 1, 1, 4));
    cf.getRange(rr + 1, 1, 1, 4).setValues([['opinion_estampita', 'Estampita extra por dejar su opinión', 'Sí', 'Una sola vez por cliente. Se da por opinar, no por reseñar en Google (Google no permite premiar reseñas).']]);
    if (demo && !String(v[rr - 1][2] || '')) cf.getRange(rr, 3).setValue('https://search.google.com/local/writereview?placeid=DEMO');
    out.push('config ok');
  }
  return out.join(', ');
}
function agregarOpinionesTodo() {
  Logger.log('demo: ' + agregarOpiniones_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', true));
  Logger.log('plantilla: ' + agregarOpiniones_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo', false));
}

function activarResenaDemo() {
  var cf = SpreadsheetApp.openById('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA').getSheetByName('Configuración');
  var v = cf.getRange(1, 1, cf.getLastRow(), 1).getValues();
  for (var i = 0; i < v.length; i++) if (v[i][0] === 'mod_resena') { cf.getRange(i + 1, 3).setValue('Sí'); Logger.log('ok fila ' + (i + 1)); }
}

// ── Aviso al cliente cuando el pedido está listo o en camino (2026-11-27) ──
function agregarAvisoPedido_(id) {
  var cf = SpreadsheetApp.openById(id).getSheetByName('Configuración');
  var v = cf.getRange(1, 1, cf.getLastRow(), 1).getValues();
  var fila = function (k) { for (var i = 0; i < v.length; i++) if (v[i][0] === k) return i + 1; return 0; };
  if (fila('aviso_pedido')) return 'ya estaba';
  var rt = fila('tiempo_estimado_min'), rm = fila('mod_pedidos'), rx = fila('fidelizacion_condiciones');
  cf.insertRowsAfter(rt, 3);
  cf.getRange(rm, 1, 1, 4).copyTo(cf.getRange(rt + 1, 1, 1, 4));
  cf.getRange(rx + 3, 1, 1, 4).copyTo(cf.getRange(rt + 2, 1, 2, 4));
  cf.getRange(rt + 1, 1, 3, 4).setValues([
    ['aviso_pedido', 'Avisar al cliente por WhatsApp', 'Sí', 'Cuando en el panel marcás un retiro como Listo o un delivery como En camino, le llega un mensaje.'],
    ['aviso_listo_texto', 'Mensaje: listo para retirar', 'Hola {nombre}, tu pedido ya está listo. Te esperamos en {local}.', 'Podés usar {nombre} y {local}.'],
    ['aviso_camino_texto', 'Mensaje: delivery en camino', 'Hola {nombre}, tu pedido ya salió de {local} y va para {direccion}.', 'Podés usar {nombre}, {local} y {direccion}.']
  ]);
  return 'ok ' + (rt + 1);
}
function agregarAvisoPedidoTodo() {
  Logger.log('demo: ' + agregarAvisoPedido_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA'));
  Logger.log('plantilla: ' + agregarAvisoPedido_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo'));
}

// ── Códigos de mesa y registro de locales (2026-11-27) ──
function agregarCodigosMesa_(id, demo) {
  var ss = SpreadsheetApp.openById(id);
  if (ss.getSheetByName('Códigos de mesa')) return 'ya estaba';
  var filas = [];
  for (var i = 1; i <= (demo ? 6 : 10); i++) filas.push([i, demo ? String(1000 + Math.floor(Math.random() * 9000)) : '', '']);
  var sh = tabla(ss, 'Códigos de mesa', 'Códigos de mesa', 'El mozo le dice el código a cada mesa para que puedan pedir desde el QR. Cambia cuando marcás "Cobrada" en el panel. Para sumar mesas, agregá filas.', [
    { n: 'Mesa', w: 80, num: true, bold: true },
    { n: 'Código', w: 110, textoPlano: true, bold: true },
    { n: 'Desde', w: 150, fechaHora: true }
  ], filas, { cid: true });
  if (!demo) sh.getRange(4, 1, filas.length, 1).clearContent();
  ss.setActiveSheet(sh); ss.moveActiveSheet(ss.getSheetByName('Mesas').getIndex() + 1);
  sh.setTabColor('#C8553D');
  return 'ok';
}
function agregarCodigosMesaTodo() {
  Logger.log('demo: ' + agregarCodigosMesa_('1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', true));
  Logger.log('plantilla: ' + agregarCodigosMesa_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo', false));
}
// Planilla con la lista de locales: de acá la página y el panel saben qué planilla usar para cada link.
function crearRegistroLocales() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('LOCALES_ID')) { Logger.log('ya estaba: ' + props.getProperty('LOCALES_ID')); return; }
  var ss = SpreadsheetApp.create('Nodelico_Locales (no borrar)');
  DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(FOLDER_ID));
  ss.setSpreadsheetLocale('es_AR'); ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires');
  var hoyTxt = Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy');
  var sh = tabla(ss, 'Locales', 'Locales de Nodelico', 'Cada fila es un local con su página, su panel y su planilla. El slug es lo que va en el link (?l=slug).', [
    { n: 'Slug', w: 150, bold: true, textoPlano: true },
    { n: 'Nombre', w: 200 },
    { n: 'Planilla', w: 330, textoPlano: true, muted: true },
    { n: 'Comercio_ID', w: 130, textoPlano: true },
    { n: 'Activo', w: 90, lista: ['Sí', 'No'], estados: { 'Sí': C.green, 'No': C.red } },
    { n: 'Alta', w: 110, fecha: true }
  ], [['la-esquina', 'Cantina La Esquina (demo)', '1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', 'REST-DEMO-001', 'Sí', hoyTxt]], {});
  ss.getSheets().forEach(function (s) { if (s.getName() !== 'Locales') ss.deleteSheet(s); });
  props.setProperty('LOCALES_ID', ss.getId());
  Logger.log('ok ' + ss.getId() + ' ' + ss.getUrl());
}
