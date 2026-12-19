/**
 * Nodelico · Prospección (vender los servicios de Nodelico)
 * ----------------------------------------------------------
 * Vive dentro de la planilla Nodelico_CRM_2026 (Extensiones → Apps Script) y usa su pestaña Prospectos.
 * Busca comercios por rubro y zona, elige qué servicio ofrecerle a cada uno (pestaña Ofertas),
 * arma el mensaje con el link a la demo de su rubro y, si le interesa, agenda la demo en tu Google Calendar.
 *
 * Nada sale solo: el primer contacto siempre lo mandás vos (WhatsApp con el texto listo o mail con un toque).
 * El modo automático (Ventas_auto.gs) solo contesta a quien ya te respondió y está apagado de fábrica.
 *
 * Archivos: Ventas.gs (este), Ventas_buscar.gs (Google Places y mails de las webs), Ventas_auto.gs, PanelVentas.html.
 * No usa API keys: la de Google Places vive en las Credentials de tu n8n.
 */

var PV_TZ = 'America/Argentina/Buenos_Aires';
/** Dirección de las páginas. Se cambia en la regla "sitio" (hoy https://local.nodelico.com) sin tocar código. */
var PV_SITIO = 'https://local.nodelico.com';

/** Columnas que ya tiene Prospectos (Fase 1). No se mueven. */
var PV_COLS_CRM = ['ID', 'Fecha_Contacto', 'Nombre_Comercio', 'Rubro', 'Zona_Barrio', 'WhatsApp', 'Instagram_Web', 'Dolor_Detectado',
  'Paquete_Ofrecido', 'Estado', 'Proximo_Seguimiento', 'Notas', 'Origen_Dato', 'Consentimiento', 'Baja_Solicitada', 'Fecha_Baja'];
/** Columnas nuevas que se agregan al final. */
var PV_COLS_EXTRA = ['Producto', 'Email', 'Telefono', 'Direccion', 'Place_ID', 'Ultimo_contacto', 'Seguimientos',
  'Demo_fecha', 'Demo_evento', 'Opciones_demo', 'Hilo', 'Leido', 'Mail_buscado', 'Auto_pausa', 'Mejoras', 'Investigado'];
var PV_COLS_FECHA = ['Fecha_Contacto', 'Proximo_Seguimiento', 'Fecha_Baja', 'Ultimo_contacto'];

var PV_ESTADOS = ['Nuevo', 'Contactado', 'Respondió', 'Demo agendada', 'Demo Enviada', 'Negociación', 'Cerrado', 'Perdido', 'Baja'];
var PV_FIN = ['Cerrado', 'Perdido', 'Baja'];

var PV_HOJAS = {
  Ofertas: ['Rubro', 'Producto', 'Paquete', 'Demo', 'Gancho', 'Buscar_como', 'Palabras', 'Funciones'],
  Movimientos_Ventas: ['Fecha', 'Prospecto_ID', 'Comercio', 'Sentido', 'Canal', 'Texto'],
  Reglas_Ventas: ['Clave', 'Valor', 'Para qué sirve']
};

/** Qué se le ofrece a cada rubro. Se edita en la pestaña Ofertas, sin tocar código. */
var PV_OFERTAS = [
  ['Restaurante/Delivery', 'Carta con QR, pedidos y reservas por WhatsApp', 'Nivel 2', '#resto', 'que los pedidos y las reservas entren solos, sin atender el teléfono en pleno servicio', 'restaurantes', 'restaurante, parrilla, bodegón, bodegon, cantina, comida, sushi, hamburgues, rotiser, empanad, restaurant', 'Tomar pedidos y reservas por WhatsApp a cualquier hora | Mostrar la carta con un QR en la mesa | Avisarle al cliente cuándo sale su delivery | Responder horarios, medios de pago y preguntas frecuentes'],
  ['Cafetería', 'Carta con QR y pedidos para retirar', 'Nivel 2', '#resto', 'que te pidan desde el celular y lo pasen a buscar listo, sin fila en el mostrador', 'cafeterías', 'cafeter, café, cafe, coffee, panader, pasteler, brunch', 'Mostrar la carta con un QR | Tomar pedidos para retirar, así los pasan a buscar listos | Responder horarios y preguntas frecuentes por WhatsApp'],
  ['Heladería', 'Pedidos por WhatsApp con gustos y delivery', 'Nivel 2', '#resto', 'que te pidan el kilo con los gustos elegidos, sin errores ni llamadas', 'heladerías', 'helad, gelato', 'Tomar pedidos por WhatsApp con los gustos elegidos | Avisarle al cliente cuándo sale su delivery | Responder horarios, precios y gustos del día'],
  ['Pizzería', 'Pedidos por WhatsApp y delivery con aviso de estado', 'Nivel 2', '#resto', 'que los pedidos de delivery entren ordenados y el cliente sepa cuándo sale', 'pizzerías', 'pizz', 'Tomar pedidos de delivery y para retirar por WhatsApp | Avisarle al cliente cuándo sale su pedido | Responder horarios, zonas de envío y medios de pago'],
  ['Bar', 'Carta con QR y pedidos desde la mesa', 'Nivel 2', '#resto', 'que pidan desde la mesa con el QR y no se pierda ninguna ronda', 'bares', 'bar, cervecer, pub, coctel, cocktail, vermut', 'Mostrar la carta con un QR para pedir desde la mesa | Tomar reservas por WhatsApp | Responder horarios y preguntas frecuentes'],
  ['Vinoteca', 'Catálogo online y pedidos por WhatsApp', 'Nivel 2', '#vino', 'que tus clientes vean el catálogo y te pidan por WhatsApp, con envío o para retirar', 'vinotecas', 'vinoteca, vinos, bodega, licor, bebidas, almacén de bebidas', 'Mostrar un catálogo online para ver los vinos desde el celular | Tomar pedidos por WhatsApp, con envío o para retirar | Confirmar la mayoría de edad antes de vender | Responder precios, stock y horarios'],
  ['Peluquería', 'Turnos online y recordatorio por WhatsApp', 'Nivel 2', '#pelu', 'que saquen turno solos a cualquier hora y que el recordatorio del día anterior te baje las faltas', 'peluquerías', 'peluquer, peinad, colorista, hair', 'Dar turnos solo, a cualquier hora, según tu agenda | Mandar el recordatorio el día anterior para que falten menos | Responder precios y servicios por WhatsApp | Pasarte la charla a vos cuando hace falta'],
  ['Barbería', 'Turnos online y recordatorio por WhatsApp', 'Nivel 2', '#barber', 'que tus clientes saquen turno en tres toques y no te falten', 'barberías', 'barber', 'Dar turnos solo, a cualquier hora, según tu agenda | Mandar el recordatorio el día anterior para que falten menos | Responder precios y servicios por WhatsApp | Pasarte la charla a vos cuando hace falta'],
  ['Estética', 'Turnos online, ficha de clienta y recordatorios', 'Nivel 2', '#estetica', 'que saquen turno online, con la ficha de cada clienta a mano y menos faltas', 'centros de estética', 'estétic, estetic, spa, uñas, unas, manicur, depila, pestañ, cejas, cosmet, salón de belleza, salon de belleza, belleza', 'Dar turnos online según tu agenda | Guardar la ficha de cada clienta con sus tratamientos | Mandar el recordatorio el día anterior | Responder precios y tratamientos por WhatsApp'],
  ['Cancha', 'Reservas de cancha online, sin llamadas', 'Nivel 2', '#cancha', 'que reserven la cancha solos y vos veas la grilla llena sin atender el teléfono', 'canchas de fútbol 5', 'cancha, fútbol, futbol, pádel, padel, tenis, complejo deportivo, club deportivo', 'Que reserven la cancha solos, viendo los horarios libres | Recordarles la reserva el mismo día | Responder precios y disponibilidad por WhatsApp'],
  ['Clínica dental', 'Recepcionista por WhatsApp y turnos con recordatorio', 'Nivel 2', '', 'contestar al instante por WhatsApp, dar turnos y mandar el recordatorio del día anterior', 'clínicas dentales', 'dent, odontolog, ortodonc', 'Contestar al instante horarios, precios y obras sociales | Dar turnos según tu agenda | Mandar el recordatorio el día anterior para que falten menos | Pasarte la charla a vos cuando el paciente necesita algo puntual'],
  ['Taller mecánico', 'Recepcionista por WhatsApp y seguimiento de presupuestos', 'Nivel 3', '', 'contestar consultas al toque y hacer el seguimiento de los presupuestos que quedan sin respuesta', 'talleres mecánicos', 'taller, mecánic, mecanic, automotor, neumátic, neumatic, chapa y pintura, lubricentro, reparación de automóviles', 'Contestar consultas al toque por WhatsApp | Hacer el seguimiento de los presupuestos que quedan sin respuesta | Avisarle al cliente cuándo puede pasar a buscar el auto'],
  ['Inmobiliaria', 'Respuesta inmediata a consultas y agenda de visitas', 'Nivel 2', '', 'responder cada consulta al instante y agendar las visitas sin ida y vuelta', 'inmobiliarias', 'inmobiliar, bienes raíces, bienes raices, propiedades', 'Responder al instante cada consulta por una propiedad | Agendar las visitas sin ida y vuelta | Preguntar qué busca cada interesado antes de pasártelo'],
  ['Otro', 'Recepcionista por WhatsApp 24/7', 'Nivel 1', '', 'contestar precios, horarios y preguntas frecuentes por WhatsApp a cualquier hora', '', '', 'Responder precios, horarios y preguntas frecuentes a cualquier hora | Tomar los datos de cada consulta | Pasarte la charla a vos cuando hace falta']
];

var PV_REGLAS = [
  ['firma', 'Facu', 'Tu nombre en los mensajes.'],
  ['sitio', PV_SITIO, 'Dónde están las demos y la invitación de alta. Si algún día cambia la dirección, cambiala acá.'],
  ['dias_seguimiento', 2, 'Días sin respuesta para mandar el seguimiento (48 hs = 2).'],
  ['dias_cierre', 5, 'Días después del seguimiento para dar por perdido a quien no contestó.'],
  ['horas_demo', '11:00, 16:00, 10:00, 15:00, 12:00, 17:00', 'Horarios que se ofrecen para la demo, en orden de preferencia.'],
  ['dias_demo', 'lun, mar, mié, jue, vie', 'Días en que hacés demos.'],
  ['duracion_demo', 20, 'Minutos que bloquea en tu Calendar cada demo.'],
  ['opciones_demo', 3, 'Cuántos horarios se ofrecen (en días distintos).'],
  ['plantilla_contacto', 'Hola, ¿qué tal? Soy {firma}, de Nodelico. Nos especializamos en armar asistentes automatizados para negocios: atienden por WhatsApp las 24 horas y se manejan desde el celular, sin instalar nada.\nEstuve mirando {comercio} y se me ocurren algunas cosas en las que te podemos dar una mano:\n{mejoras}\n{demo_linea}\n¿Te muestro cómo quedaría en una videollamada de 15 minutos?', 'Primer mensaje. Lo mandás vos.'],
  ['demo_linea', 'Te dejo un ejemplo con datos inventados para que lo veas: {demo}', 'Se agrega al primer mensaje si el rubro tiene demo.'],
  ['demo_linea_sin_link', '', 'Se usa cuando el rubro no tiene demo.'],
  ['linea_baja', 'Si preferís que no te escriba más, respondé BAJA y listo.', 'Va en el primer mensaje (Ley 25.326).'],
  ['plantilla_seguimiento', 'Hola, te escribo de nuevo por lo de {producto_min} para {comercio}. Si ahora no es momento, avisame y no te molesto más. ¡Gracias!', 'Un solo seguimiento a quien no contestó.'],
  ['plantilla_horarios', '¡Buenísimo! Te propongo estos horarios para mostrártelo, son 15 minutos por videollamada:\n{opciones}\n¿Cuál te queda mejor? Si ninguno te sirve, decime día y hora.', 'Cuando le interesa: le ofrece horarios libres de tu Calendar.'],
  ['plantilla_confirmar', 'Listo, quedamos el {cuando}. Ese día te escribo un rato antes con el link. ¡Gracias!', 'Confirma la demo.'],
  ['plantilla_recordatorio', 'Hola, ¿cómo va? Te recuerdo que hoy a las {hora} te muestro lo de {producto_min}. ¿Seguimos en pie?', 'Recordatorio el día de la demo.'],
  ['plantilla_post_demo', 'Hola, gracias por el rato de ayer. ¿Qué te pareció? Si querés te paso la propuesta para {comercio} con los precios.', 'Al día siguiente de la demo.'],
  ['excluir', "McDonald's, Burger King, Starbucks, Mostaza, Havanna, Grido, Freddo, Kentucky, KFC, Subway, Wendy's, Café Martínez, Bonafide, Rapanui, Lucciano's, Megatlon, SportClub", 'Cadenas que no se suman al buscar (no compran esto).'],
  ['investigar', 'Sí', 'Antes del primer mensaje busca cada comercio en internet y arma las mejoras para ese negocio (unos USD 0,03 por comercio). No = usa lo típico del rubro.'],
  ['tope_investigar_dia', 15, 'Cuántos comercios se investigan por día como máximo.'],
  ['tope_busquedas_dia', 15, 'Máximo de búsquedas en Google por día. La agencia de influencers usa la misma clave: entre las dos, que no pasen de 30 por día.'],
  ['envio_automatico', 'No', 'No = vos tocás Enviar. Prueba = hace todo solo por mail, pero cada mail te llega a vos. Sí = manda y contesta solo, desde tu Gmail y con tu firma.'],
  ['primer_contacto_automatico', 'Sí', 'Con el automático prendido: Sí = también manda solo el primer mail a los comercios nuevos que tienen mail. No = el primero lo mandás vos.'],
  ['tope_primeros_dia', 15, 'Máximo de primeros mails por día. Pocos y repartidos para que Gmail no los marque como spam.'],
  ['horario_envio', '9-19', 'Horas en que manda primeros mails y seguimientos (lunes a viernes), como lo harías vos.'],
  ['tope_diario_mails', 30, 'Máximo de mails automáticos por día.'],
  ['aviso_a', '', 'Mail donde te avisa cuando tenés que intervenir. Vacío = tu Gmail.']
];

/* ============================== Instalación ============================== */

function pvConfigurar() {
  var ss = SpreadsheetApp.getActive();
  var p = ss.getSheetByName('Prospectos');
  if (!p) throw new Error('Esta planilla no tiene la pestaña Prospectos. Abrí Apps Script desde Nodelico_CRM_2026.');
  var cab = pvCab_(p);
  var faltan = PV_COLS_CRM.concat(PV_COLS_EXTRA).filter(function (c) { return cab.indexOf(c) < 0; });
  if (faltan.length) {
    p.getRange(1, cab.length + 1, 1, faltan.length).setValues([faltan]).setFontWeight('bold').setBackground('#E6EFEA');
    cab = cab.concat(faltan);
  }
  // Las listas desplegables de la Fase 1 se amplían (lo que ya estaba sigue valiendo).
  pvValidar_(p, cab, 'Estado', PV_ESTADOS);
  pvValidar_(p, cab, 'Rubro', PV_OFERTAS.map(function (o) { return o[0]; }));
  Object.keys(PV_HOJAS).forEach(function (n) {
    var h = ss.getSheetByName(n) || ss.insertSheet(n);
    var c = PV_HOJAS[n];
    if (h.getLastRow() < 1) h.getRange(1, 1, 1, c.length).setValues([c]).setFontWeight('bold').setBackground('#E6EFEA');
    h.setFrozenRows(1);
  });
  var o = ss.getSheetByName('Ofertas');
  pvMigrarOfertas_(o);
  var hay = o.getLastRow() < 2 ? [] : o.getRange(2, 1, o.getLastRow() - 1, 1).getValues().map(function (x) { return x[0]; });
  PV_OFERTAS.filter(function (x) { return hay.indexOf(x[0]) < 0; }).forEach(function (x) { o.appendRow(x); });
  var r = ss.getSheetByName('Reglas_Ventas');
  var ya = r.getLastRow() < 2 ? [] : r.getRange(2, 1, r.getLastRow() - 1, 1).getValues().map(function (x) { return x[0]; });
  PV_REGLAS.filter(function (x) { return ya.indexOf(x[0]) < 0; }).forEach(function (x) { r.appendRow(x); });
  pvMigrarReglas_(r);
  r.setColumnWidth(2, 420); r.setColumnWidth(3, 380);
  return 'Listo';
}

/** Agrega la columna Funciones a una pestaña Ofertas vieja y la completa donde esté vacía. */
function pvMigrarOfertas_(o) {
  var cab = pvCab_(o), i = cab.indexOf('Funciones');
  if (i < 0) { i = cab.length; o.getRange(1, i + 1, 1, 1).setValues([['Funciones']]).setFontWeight('bold').setBackground('#E6EFEA'); }
  if (o.getLastRow() < 2) return;
  var filas = o.getRange(2, 1, o.getLastRow() - 1, i + 1).getValues();
  filas.forEach(function (f, k) {
    if (String(f[i] || '').trim()) return;
    var x = PV_OFERTAS.filter(function (y) { return y[0] === f[0]; })[0];
    if (x) o.getRange(k + 2, i + 1, 1, 1).setValues([[x[7]]]);
  });
}

/** Mensajes de la versión anterior que se reemplazan si nadie los tocó. */
var PV_REGLAS_VIEJAS = {
  plantilla_contacto: ['Hola, ¿qué tal? Soy {firma}, de Nodelico. Armo sistemas para {plural} de {zona} para {gancho}. {demo_linea}\n¿Te gustaría que te lo muestre armado con lo de {comercio}? Son 15 minutos.',
    'Hola, ¿qué tal? Soy {firma}, de Nodelico. Armamos asistentes por WhatsApp para {plural} que atienden a los clientes las 24 horas. En {comercio} podría:\n{funciones}\nSe maneja desde el celular y no hay que instalar nada. {demo_linea}\n¿Te lo muestro en una videollamada de 15 minutos?'],
  demo_linea: 'Te dejo un ejemplo con datos inventados para que lo veas en el celular: {demo}',
  demo_linea_sin_link: 'Te lo puedo mostrar en una videollamada corta.'
};
function pvMigrarReglas_(r) {
  if (r.getLastRow() < 2) return;
  var v = r.getRange(2, 1, r.getLastRow() - 1, 2).getValues();
  v.forEach(function (f, k) {
    var viejo = PV_REGLAS_VIEJAS[f[0]];
    if (viejo === undefined || [].concat(viejo).indexOf(String(f[1]).replace(/\r/g, '')) < 0) return;
    var nuevo = PV_REGLAS.filter(function (x) { return x[0] === f[0]; })[0][1];
    r.getRange(k + 2, 2, 1, 1).setValues([[nuevo]]);
  });
}

function pvValidar_(h, cab, col, valores) {
  var i = cab.indexOf(col) + 1;
  if (i < 1) return;
  h.getRange(2, i, 999, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build());
}

/** Comercios ficticios para probar el panel. Teléfonos 5491199990xxx y mails @ejemplo.com: no son de nadie. */
function pvDemo() {
  var hoy = pvHoy_();
  var base = { Origen_Dato: 'Demo ficticia (borrar con pvBorrarDemo)', Consentimiento: 'Pendiente', Baja_Solicitada: 'No', Estado: 'Nuevo' };
  var filas = [
    { Nombre_Comercio: 'Bodegón Ficticio', Rubro: 'Restaurante/Delivery', Zona_Barrio: 'Palermo', WhatsApp: '5491199990101', Email: 'bodegon@ejemplo.com', Instagram_Web: '', Dolor_Detectado: 'No tiene web propia: la página con QR le sirve de web.', Notas: '4,4★ (512)' },
    { Nombre_Comercio: 'Peluquería Prueba', Rubro: 'Peluquería', Zona_Barrio: 'Caballito', WhatsApp: '5491199990102', Email: 'pelu@ejemplo.com', Instagram_Web: 'peluprueba.com.ar', Dolor_Detectado: 'Mucho movimiento (380 opiniones): muchas consultas de turnos.', Notas: '4,7★ (380)' },
    { Nombre_Comercio: 'Complejo Demo', Rubro: 'Cancha', Zona_Barrio: 'Villa Urquiza', WhatsApp: '', Telefono: '011 4555-0000', Email: 'complejo@ejemplo.com', Dolor_Detectado: 'Atiende por teléfono fijo: las reservas online le sacan llamadas.', Notas: '4,2★ (210)' },
    { Nombre_Comercio: 'Taller Ejemplo', Rubro: 'Taller mecánico', Zona_Barrio: 'Belgrano', WhatsApp: '5491199990104', Email: '', Dolor_Detectado: '', Notas: '4,8★ (95)', Estado: 'Contactado', Fecha_Contacto: pvSumarDias(hoy, -3), Ultimo_contacto: pvSumarDias(hoy, -3), Proximo_Seguimiento: pvSumarDias(hoy, -1), Seguimientos: 0 },
    { Nombre_Comercio: 'Estética Prueba', Rubro: 'Estética', Zona_Barrio: 'Recoleta', WhatsApp: '5491199990105', Email: 'estetica@ejemplo.com', Dolor_Detectado: '', Notas: '', Estado: 'Respondió', Fecha_Contacto: pvSumarDias(hoy, -1), Ultimo_contacto: hoy }
  ];
  var R = pvReglas_(), of = pvOfertas_();
  filas.forEach(function (f) {
    var o = pvOfertaDe(f.Rubro, of);
    var x = Object.assign({}, base, f, { ID: pvNuevoId_(), Producto: o.Producto, Paquete_Ofrecido: o.Paquete });
    pvEscribir_('Prospectos', x);
  });
  return 'Demo cargada: 5 comercios ficticios.';
}

/** Borra solo las filas de la demo ficticia. */
function pvBorrarDemo() {
  var h = pvHoja_('Prospectos'), filas = pvLeer_('Prospectos').filter(function (p) { return /^Demo ficticia/.test(p.Origen_Dato); });
  filas.reverse().forEach(function (p) { h.deleteRow(p._fila); });
  return 'Borradas ' + filas.length + ' filas de prueba.';
}

/* ============================== Web app ============================== */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('PanelVentas')
    .setTitle('Nodelico · Prospección')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ============================== Planilla ============================== */

function pvHoy_() { return Utilities.formatDate(new Date(), PV_TZ, 'yyyy-MM-dd'); }
function pvAhora_() { return Utilities.formatDate(new Date(), PV_TZ, 'yyyy-MM-dd HH:mm'); }
function pvHoja_(n) { return SpreadsheetApp.getActive().getSheetByName(n); }
function pvCab_(h) { return h.getLastColumn() < 1 ? [] : h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0].map(String); }

function pvTxt_(col, v) {
  if (!(v instanceof Date)) return v;
  return Utilities.formatDate(v, PV_TZ, col === 'Demo_fecha' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
}

function pvLeer_(nombre) {
  var h = pvHoja_(nombre);
  if (!h || h.getLastRow() < 1) return [];
  var v = h.getDataRange().getValues(), cab = v.shift().map(String);
  return v.map(function (f, i) {
    var o = { _fila: i + 2 };
    Object.defineProperty(o, '_fechas', { value: {}, enumerable: false });
    cab.forEach(function (c, j) { if (c) { if (f[j] instanceof Date) o._fechas[c] = 1; o[c] = pvTxt_(c, f[j]); } });
    return o;
  }).filter(function (o) { return cab.some(function (c) { return c && o[c] !== '' && o[c] != null; }); });
}

/** Escribe por nombre de columna, respetando el orden real de la hoja. Fechas como fecha (la hoja las valida). */
function pvEscribir_(nombre, obj) {
  var h = pvHoja_(nombre), cab = pvCab_(h);
  var fila = cab.map(function (c) {
    var v = obj[c];
    if (v === undefined || v === null) return '';
    var esFecha = PV_COLS_FECHA.indexOf(c) >= 0 || /fecha/i.test(c) || (obj._fechas && obj._fechas[c]);
    if (esFecha && c !== 'Demo_fecha' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return Utilities.parseDate(v + ' 12:00', PV_TZ, 'yyyy-MM-dd HH:mm');
    if (c === 'Demo_fecha' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(v))) return Utilities.parseDate(v, PV_TZ, 'yyyy-MM-dd HH:mm');
    return pvSinFormula(v);
  });
  if (obj._fila) h.getRange(obj._fila, 1, 1, cab.length).setValues([fila]);
  else { h.appendRow(fila); obj._fila = h.getLastRow(); }
  return obj;
}

/** Evita que un nombre de comercio que empieza con = + - @ se tome como fórmula. */
function pvSinFormula(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) && !/^-?\d/.test(v) ? "'" + v : v; }

/** P-001 … P-999, P-1000 … (los leads de la web usan P-AAAAMMDD-HHMMSS y no cuentan). */
function pvIdCorto(n) { return 'P-' + (n < 1000 ? ('00' + n).slice(-3) : String(n)); }

function pvNuevoId_() {
  var max = 0;
  pvLeer_('Prospectos').forEach(function (p) { var m = String(p.ID).trim().match(/^P-(\d{1,5})$/); if (m) max = Math.max(max, Number(m[1])); });
  return pvIdCorto(max + 1);
}

function pvReglas_() {
  var r = {};
  pvLeer_('Reglas_Ventas').forEach(function (f) { r[f.Clave] = f.Valor; });
  PV_REGLAS.forEach(function (d) { if (r[d[0]] === undefined || r[d[0]] === '') r[d[0]] = d[1]; });
  ['dias_seguimiento', 'dias_cierre', 'duracion_demo', 'opciones_demo', 'tope_busquedas_dia', 'tope_diario_mails', 'tope_primeros_dia', 'tope_investigar_dia'].forEach(function (k) { r[k] = pvNum(r[k]); });
  return r;
}

function pvOfertas_() {
  var o = pvLeer_('Ofertas');
  return o.length ? o : PV_OFERTAS.map(function (x) { var y = {}; PV_HOJAS.Ofertas.forEach(function (c, i) { y[c] = x[i]; }); return y; });
}

function pvMov_(p, sentido, canal, texto) {
  pvEscribir_('Movimientos_Ventas', { Fecha: pvAhora_(), Prospecto_ID: p.ID, Comercio: p.Nombre_Comercio, Sentido: sentido, Canal: canal || '', Texto: String(texto || '').slice(0, 1500) });
}

function pvBuscar_(id) {
  var p = pvLeer_('Prospectos').filter(function (x) { return String(x.ID) === String(id); })[0];
  if (!p) throw new Error('No encontré el prospecto ' + id);
  return p;
}

function pvConLock_(fn) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ============================== Datos para el panel ============================== */

function pv_datos() {
  var R = pvReglas_(), of = pvOfertas_(), hoy = pvHoy_(), ahora = pvAhora_();
  var movs = pvLeer_('Movimientos_Ventas');
  var ps = pvLeer_('Prospectos').filter(function (p) { return p.Nombre_Comercio; });
  ps.forEach(function (p) {
    var o = pvOfertaDe(p.Rubro, of);
    p.oferta = { Producto: p.Producto || o.Producto, Paquete: p.Paquete_Ofrecido || o.Paquete, Demo: pvDemoUrl(o.Demo, R) };
    p.paso = pvPaso(p, o, R, ahora);
    p.historial = movs.filter(function (m) { return String(m.Prospecto_ID) === String(p.ID); }).slice(-30);
    p.opciones = pvJson(p.Opciones_demo, []);
  });
  return { hoy: hoy, ahora: ahora, reglas: R, ofertas: of.map(function (o) { return Object.assign({}, o, { Demo: pvDemoUrl(o.Demo, R) }); }), prospectos: ps, invitar: pvSitio(R) + '/invitar.html',
    places: !!PropertiesService.getScriptProperties().getProperty('PV_N8N_URL') };
}

/* ============================== Acciones del panel ============================== */

/** Lo mandaste vos (WhatsApp u otro): se anota y avanza el estado. */
function pv_enviado(id, tipo, canal, texto) {
  return pvConLock_(function () {
    var p = pvBuscar_(id), R = pvReglas_();
    if (p.Estado === 'Baja' || p.Baja_Solicitada === 'Sí') throw new Error('Este comercio pidió la baja.');
    pvAplicarEnvio(p, tipo, pvHoy_(), R);
    pvEscribir_('Prospectos', p);
    pvMov_(p, 'Enviado', canal, texto);
    return p.Estado;
  });
}

/** Manda el mail desde tu Gmail (solo cuando tocás "Mandar mail" y confirmás). */
function pv_mandarMail(id, tipo, texto) {
  return pvConLock_(function () {
    var p = pvBuscar_(id), R = pvReglas_();
    if (p.Estado === 'Baja' || p.Baja_Solicitada === 'Sí') throw new Error('Este comercio pidió la baja.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.Email))) throw new Error('No tiene un mail válido.');
    var hilo = pvEnviarMail_(p, texto, false);
    p.Hilo = hilo.id; p.Leido = hilo.ultimo;
    pvAplicarEnvio(p, tipo, pvHoy_(), R);
    pvEscribir_('Prospectos', p);
    pvMov_(p, 'Enviado', 'Mail', texto);
    return p.Estado;
  });
}

function pvAsunto_(p) { return 'Nodelico para ' + p.Nombre_Comercio; }

/** Manda (o contesta en el mismo hilo). prueba=true: va a tu propio Gmail. */
function pvEnviarMail_(p, cuerpo, prueba, yo, asunto) {
  var hilo = null;
  if (p.Hilo) try { hilo = GmailApp.getThreadById(p.Hilo); } catch (e) { hilo = null; }
  if (prueba) cuerpo += '\n\n— Modo prueba: para simular la respuesta del comercio, contestá este mail empezando con "RESPUESTA:".';
  if (hilo) {
    var ms = hilo.getMessages(), suyo = null;
    for (var i = ms.length - 1; i >= 0 && !suyo; i--) if (!yo || String(ms[i].getFrom()).toLowerCase().indexOf(yo.toLowerCase()) < 0) suyo = ms[i];
    var opR = typeof mkRemitente_ === 'function' ? mkRemitente_() : {};
    if (suyo && !prueba) suyo.reply(cuerpo, opR); else ms[ms.length - 1].replyAll(cuerpo, opR);
  } else {
    var para = prueba ? yo : p.Email;
    asunto = (prueba ? '[PRUEBA → ' + p.Email + '] ' : '') + (asunto || pvAsunto_(p));
    hilo = GmailApp.createDraft(para, asunto, cuerpo, typeof mkRemitente_ === 'function' ? mkRemitente_() : {}).send().getThread();
  }
  try { hilo.addLabel(GmailApp.getUserLabelByName('Nodelico ventas') || GmailApp.createLabel('Nodelico ventas')); } catch (e) {}
  var m = hilo.getMessages();
  return { id: hilo.getId(), ultimo: m.length ? m[m.length - 1].getId() : '' };
}

/** Pegaste lo que te respondió: el lector sugiere qué hacer. */
function pv_respuesta(id, texto) {
  return pvConLock_(function () {
    var p = pvBuscar_(id), R = pvReglas_();
    var opciones = pvJson(p.Opciones_demo, []);
    var l = pvLeerRespuesta(texto, opciones);
    pvMov_(p, 'Recibido', 'Pegado', texto);
    var r = pvAplicarLectura(p, l, R, pvHoy_());
    if (r.ofrecerHorarios) {
      var o = pvHuecosDeCalendar_(R);
      p.Opciones_demo = JSON.stringify(o);
      r.mensaje = pvMensajeHorarios(o, R);
    }
    pvEscribir_('Prospectos', p);
    return { lectura: l.tipo, que: r.que, mensaje: r.mensaje || '', elegido: l.indice >= 0 ? opciones[l.indice] : null };
  });
}

/** Le interesa: le ofrece horarios libres de tu Calendar. */
function pv_ofrecerHorarios(id) {
  return pvConLock_(function () {
    var p = pvBuscar_(id), R = pvReglas_();
    var o = pvHuecosDeCalendar_(R);
    if (!o.length) throw new Error('No encontré horarios libres en los próximos 10 días. Revisá horas_demo en Reglas_Ventas.');
    p.Opciones_demo = JSON.stringify(o);
    if (PV_FIN.indexOf(p.Estado) < 0 && p.Estado !== 'Demo agendada') p.Estado = 'Respondió';
    pvEscribir_('Prospectos', p);
    return { opciones: o, mensaje: pvMensajeHorarios(o, R) };
  });
}

/** Agenda la demo en tu Calendar. cuando = 'yyyy-MM-dd HH:mm'. No invita a nadie: el evento es solo tuyo. */
function pv_agendar(id, cuando) {
  return pvConLock_(function () {
    var p = pvBuscar_(id), R = pvReglas_();
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(cuando))) throw new Error('Elegí día y hora.');
    pvCrearEvento_(p, cuando, R);
    pvEscribir_('Prospectos', p);
    pvMov_(p, 'Nota', 'Calendar', 'Demo agendada: ' + pvCuando(cuando));
    return { cuando: pvCuando(cuando), mensaje: pvRellenar(R.plantilla_confirmar, { cuando: pvCuando(cuando) }) };
  });
}

function pvCrearEvento_(p, cuando, R) {
  var ini = Utilities.parseDate(cuando, PV_TZ, 'yyyy-MM-dd HH:mm');
  var fin = new Date(ini.getTime() + (R.duracion_demo || 20) * 60000);
  var cal = CalendarApp.getDefaultCalendar();
  if (p.Demo_evento) try { var viejo = cal.getEventById(p.Demo_evento); if (viejo) viejo.deleteEvent(); } catch (e) {}
  var desc = [p.Producto || '', p.Rubro + ' · ' + (p.Zona_Barrio || ''), p.WhatsApp ? 'WhatsApp: https://wa.me/' + String(p.WhatsApp).replace(/\D/g, '') : '',
    p.Email ? 'Mail: ' + p.Email : '', p.Dolor_Detectado ? 'Para charlar: ' + p.Dolor_Detectado : '', 'Prospecto ' + p.ID + ' en Nodelico_CRM_2026'].filter(String).join('\n');
  var ev = cal.createEvent('Demo Nodelico · ' + p.Nombre_Comercio, ini, fin, { description: desc });
  p.Demo_evento = ev.getId();
  p.Demo_fecha = cuando;
  p.Estado = 'Demo agendada';
  p.Opciones_demo = '';
  p.Proximo_Seguimiento = cuando.slice(0, 10);
  p.Auto_pausa = '';
  return ev;
}

/** Cambia el estado a mano (Cerrado, Perdido, Negociación, Baja...). */
function pv_estado(id, estado) {
  return pvConLock_(function () {
    if (PV_ESTADOS.indexOf(estado) < 0) throw new Error('Estado inválido');
    var p = pvBuscar_(id);
    pvCambiarEstado(p, estado, pvHoy_());
    pvEscribir_('Prospectos', p);
    pvMov_(p, 'Nota', '', 'Estado: ' + estado);
    return estado;
  });
}

/** Esperar unos días más antes de volver a mostrarlo en Hoy. */
function pv_posponer(id, dias) {
  return pvConLock_(function () {
    var p = pvBuscar_(id);
    p.Proximo_Seguimiento = pvSumarDias(pvHoy_(), dias || 5);
    pvEscribir_('Prospectos', p);
    return p.Proximo_Seguimiento;
  });
}

function pv_reanudar(id) {
  var p = pvBuscar_(id); p.Auto_pausa = ''; pvEscribir_('Prospectos', p); return 'ok';
}

function pv_nota(id, texto) {
  var p = pvBuscar_(id); p.Notas = [p.Notas, String(texto || '').trim()].filter(String).join(' · '); pvEscribir_('Prospectos', p); return p.Notas;
}

/** Horarios libres según tus eventos de los próximos 10 días. */
function pvHuecosDeCalendar_(R) {
  var ahora = new Date(), hasta = new Date(ahora.getTime() + 10 * 864e5);
  var ocupado = CalendarApp.getDefaultCalendar().getEvents(ahora, hasta).filter(function (e) { return !e.isAllDayEvent(); }).map(function (e) {
    return { ini: Utilities.formatDate(e.getStartTime(), PV_TZ, 'yyyy-MM-dd HH:mm'), fin: Utilities.formatDate(e.getEndTime(), PV_TZ, 'yyyy-MM-dd HH:mm') };
  });
  return pvHuecos(ocupado, R, pvAhora_());
}

/* =====================================================================
 * Lógica pura (sin Apps Script). Se prueba fuera de Google con pruebas/ventas.test.js
 * ===================================================================== */

function pvNum(v) {
  if (typeof v === 'number') return v;
  var n = parseFloat(String(v || '').replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function pvNorm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

function pvJson(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }

function pvSumarDias(fecha, dias) {
  var d = new Date(String(fecha).slice(0, 10) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + Number(dias || 0));
  return d.toISOString().slice(0, 10);
}

function pvDiasEntre(a, b) {
  if (!a || !b) return 0;
  return Math.round((new Date(String(b).slice(0, 10) + 'T12:00:00Z') - new Date(String(a).slice(0, 10) + 'T12:00:00Z')) / 864e5);
}

var PV_DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** '2026-12-01 11:00' → 'martes 1/12 a las 11:00' */
function pvCuando(f) {
  var d = new Date(String(f).slice(0, 10) + 'T12:00:00Z');
  var h = String(f).slice(11, 16);
  return PV_DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + (h ? ' a las ' + h : '');
}

function pvRellenar(plantilla, datos) {
  return String(plantilla || '').replace(/\{(\w+)\}/g, function (_, k) { return datos[k] === undefined || datos[k] === null ? '' : datos[k]; })
    .replace(/[ \t]+([,.])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/ de \./g, '.').replace(/[ \t]+\n/g, '\n').trim();
}

function pvOfertaDe(rubro, ofertas) {
  var n = pvNorm(rubro);
  return ofertas.filter(function (o) { return pvNorm(o.Rubro) === n; })[0]
    || ofertas.filter(function (o) { return pvNorm(o.Rubro) === 'otro'; })[0] || { Rubro: 'Otro', Producto: 'Recepcionista por WhatsApp 24/7', Paquete: 'Nivel 1', Demo: '', Gancho: '' };
}

/** Rubro de Nodelico según el tipo que da Google y el nombre del comercio. */
function pvDetectarRubro(tipo, nombre, ofertas) {
  var t = ' ' + pvNorm(tipo + ' ' + nombre) + ' ';
  var mejor = null, largo = 0;
  ofertas.forEach(function (o) {
    String(o.Palabras || '').split(',').map(function (x) { return pvNorm(x).trim(); }).filter(String).forEach(function (w) {
      var ok = w.length <= 4 ? new RegExp('[^a-z]' + w + '[^a-z]').test(t) : t.indexOf(w) >= 0;
      if (ok && w.length > largo) { mejor = o.Rubro; largo = w.length; }
    });
  });
  return mejor || 'Otro';
}

/** Lo que se ve en los datos públicos y le sirve a Facu para la charla. */
function pvDolor(lugar, rubro) {
  var tel = String(lugar.telefono || '').replace(/\D/g, '');
  var celular = /^549\d{10}$/.test(tel);
  var r = pvNum(lugar.rating), n = pvNum(lugar.opiniones), d = [];
  var turnos = /peluquer|barber|estetic|cancha|dental/.test(pvNorm(rubro));
  if (!lugar.web) d.push('No tiene web propia: la página con QR le sirve de web.');
  if (tel && !celular) d.push('Atiende por teléfono fijo: ' + (turnos ? 'los turnos online' : 'los pedidos por WhatsApp') + ' le sacan llamadas.');
  if (n >= 300) d.push('Mucho movimiento (' + n + ' opiniones): muchas consultas para contestar.');
  if (r && r < 4.3 && n >= 20) d.push('Opiniones flojas (' + String(r).replace('.', ',') + '★): le sirve pedir opinión después de cada visita.');
  return d.slice(0, 2).join(' ');
}

function pvClave(nombre) { return pvNorm(nombre).replace(/[^a-z0-9]/g, ''); }

/** Pasa los resultados de Places a filas de Prospectos, sin repetir y sin cadenas ni clientes actuales. */
function pvProspectosNuevos(lugares, existentes, o) {
  var ids = {}, nombres = {}, tels = {};
  var marcar = function (nombre, tel, pid) { if (pid) ids[pid] = 1; if (nombre) nombres[pvClave(nombre)] = 1; tel = String(tel || '').replace(/\D/g, ''); if (tel.length >= 8) tels[tel.slice(-8)] = 1; };
  existentes.forEach(function (p) { marcar(p.Nombre_Comercio, p.WhatsApp, p.Place_ID); marcar('', p.Telefono, ''); });
  (o.clientes || []).forEach(function (c) { marcar(c, '', ''); });
  var fuera = String(o.excluir || '').split(',').map(function (x) { return pvClave(x); }).filter(String);
  var n = o.ultimoId || 0, out = [];
  (lugares || []).forEach(function (l) {
    var tel = String(l.telefono || '').replace(/\D/g, ''), k = pvClave(l.nombre);
    if (!l.nombre || ids[l.place_id] || nombres[k] || (tel.length >= 8 && tels[tel.slice(-8)])) return;
    if (fuera.some(function (f) { return k.indexOf(f) === 0 || k === f; })) return;
    var celular = /^549\d{10}$/.test(tel);
    var rubro = o.rubro || pvDetectarRubro(l.rubro, l.nombre, o.ofertas);
    var of = pvOfertaDe(rubro, o.ofertas);
    n++;
    out.push({
      ID: pvIdCorto(n), Fecha_Contacto: '', Nombre_Comercio: l.nombre, Rubro: of.Rubro, Zona_Barrio: o.zona || pvZonaDeDireccion(l.direccion),
      WhatsApp: celular ? tel : '', Instagram_Web: l.web || '', Dolor_Detectado: pvDolor(l, of.Rubro),
      Paquete_Ofrecido: of.Paquete, Estado: 'Nuevo', Proximo_Seguimiento: '',
      Notas: [l.rating ? String(l.rating).replace('.', ',') + '★ (' + (l.opiniones || 0) + ')' : '', l.rubro ? 'Google: ' + l.rubro : ''].filter(String).join(' · '),
      Origen_Dato: 'Google Places, dato público del negocio (' + o.hoy + ')', Consentimiento: 'Pendiente', Baja_Solicitada: 'No', Fecha_Baja: '',
      Producto: of.Producto, Email: '', Telefono: !celular && l.telefono ? l.telefono : '', Direccion: l.direccion || '', Place_ID: l.place_id || '', Seguimientos: 0
    });
    marcar(l.nombre, tel, l.place_id);
  });
  return out;
}

/** "Av. Corrientes 1234, C1043 CABA, Argentina" → "CABA". Solo si no se dio una zona. */
function pvZonaDeDireccion(dir) {
  var p = String(dir || '').split(',').map(function (x) { return x.trim(); });
  if (p.length < 3) return '';
  return p[p.length - 2].replace(/^[A-Z]?\d{4}[A-Z]{0,3}\s*/, '');
}

function pvSitio(R) { return String((R && R.sitio) || PV_SITIO).trim().replace(/\/+$/, ''); }

/** "#pelu" → <sitio>/demo.html#pelu. Un link completo queda como está. */
function pvDemoUrl(demo, R) {
  demo = String(demo || '').trim();
  if (!demo) return '';
  if (/^https?:\/\//.test(demo)) return demo;
  return pvSitio(R) + '/' + (demo.charAt(0) === '#' ? 'demo.html' + demo : demo.replace(/^\//, ''));
}

/** "a | b | c" → una línea con viñeta por función. */
function pvFunciones(s) {
  return String(s || 'Responder precios, horarios y preguntas frecuentes a cualquier hora').split('|').map(function (x) { return x.trim(); }).filter(String).map(function (x) { return '• ' + x; }).join('\n');
}

/**
 * Qué le podemos mejorar a este comercio (3 o 4 puntos). Primero lo que salió de investigarlo (columna Mejoras),
 * después lo que se ve en sus datos de Google y al final lo típico de su rubro.
 */
function pvMejoras(p, oferta) {
  // Lo que dice "no tenés / no encontré" suena a reproche o a que no miramos bien: eso no se manda.
  var propias = String(p.Mejoras || '').split('|').map(function (x) { return x.trim(); }).filter(function (x) {
    return x && !/^vi que no\b|no encontr[eé]|no hay informaci[oó]n|no tiene[sn]? (?:informaci|datos)/i.test(x);
  });
  if (propias.length >= 2) return propias.slice(0, 4);
  var out = propias.slice(), notas = String(p.Notas || ''), m = notas.match(/(\d+(?:[.,]\d+)?)★\s*\((\d+)\)/);
  var rating = m ? Number(m[1].replace(',', '.')) : 0, opiniones = m ? Number(m[2]) : 0;
  if (opiniones >= 300) out.push('Con ' + opiniones + ' opiniones en Google seguro te llegan muchas consultas: que se contesten al instante, aunque estés con las manos ocupadas');
  if (p.Telefono && !p.WhatsApp) out.push('Que en vez de llamar al fijo te puedan escribir por WhatsApp y el asistente conteste solo');
  if (!p.Instagram_Web) out.push('Una página propia del negocio con toda la info y un QR para compartirla (no encontré una web)');
  if (rating && rating < 4.3 && opiniones >= 20) out.push('Pedirle la opinión a cada cliente después de su visita, para que las reseñas reflejen mejor cómo trabajás');
  var del_rubro = String(oferta.Funciones || '').split('|').map(function (x) { return x.trim(); }).filter(String);
  for (var i = 0; out.length < 4 && i < del_rubro.length; i++) out.push(del_rubro[i]);
  return out.slice(0, 4);
}

function pvProductoMin(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }

/** Datos para rellenar los mensajes. */
function pvDatosMensaje(p, oferta, R) {
  var zona = String(p.Zona_Barrio || '').trim();
  var demo = pvDemoUrl(oferta.Demo, R);
  return {
    firma: R.firma, comercio: p.Nombre_Comercio, zona: zona || 'la zona',
    plural: oferta.Buscar_como || 'comercios', gancho: oferta.Gancho || 'atender por WhatsApp sin perder consultas',
    funciones: pvFunciones(oferta.Funciones), mejoras: pvFunciones(pvMejoras(p, oferta).join(' | ')),
    producto: p.Producto || oferta.Producto, producto_min: pvProductoMin(p.Producto || oferta.Producto),
    demo: demo, demo_linea: demo ? pvRellenar(R.demo_linea, { demo: demo }) : R.demo_linea_sin_link,
    hora: String(p.Demo_fecha || '').slice(11, 16), cuando: p.Demo_fecha ? pvCuando(p.Demo_fecha) : ''
  };
}

/**
 * Agente redactor y de seguimiento: qué toca hoy con este comercio y el mensaje listo.
 * tipo: contacto | seguimiento | sin_respuesta | horarios | recordatorio | como_salio | propuesta
 */
function pvPaso(p, oferta, R, ahora) {
  var hoy = String(ahora).slice(0, 10);
  if (PV_FIN.indexOf(p.Estado) >= 0 || p.Baja_Solicitada === 'Sí') return null;
  var d = pvDatosMensaje(p, oferta, R);
  var contacto = !!(p.WhatsApp || p.Email);
  var e = p.Estado;
  if (e === 'Nuevo') {
    if (!contacto) return { tipo: 'sin_datos', titulo: 'Falta un WhatsApp o mail', mensaje: '', nota: p.Telefono ? 'Solo tiene teléfono fijo (' + p.Telefono + '). Podés llamar o buscar su Instagram.' : 'Buscá su WhatsApp o Instagram y cargalo en la planilla.' };
    return { tipo: 'contacto', titulo: 'Primer contacto', mensaje: pvRellenar(R.plantilla_contacto, d) + (R.linea_baja ? '\n\n' + R.linea_baja : '') };
  }
  if (e === 'Contactado' || e === 'Demo Enviada') {
    var seg = pvNum(p.Seguimientos);
    var vence = p.Proximo_Seguimiento || pvSumarDias(p.Ultimo_contacto || p.Fecha_Contacto || hoy, R.dias_seguimiento);
    if (String(vence) > hoy) return null;
    if (!seg) return { tipo: 'seguimiento', titulo: 'Sin respuesta hace ' + pvDiasEntre(p.Ultimo_contacto || p.Fecha_Contacto, hoy) + ' días', mensaje: pvRellenar(R.plantilla_seguimiento, d) };
    return { tipo: 'sin_respuesta', titulo: 'No contestó el seguimiento', mensaje: '', nota: '¿Lo damos por perdido? Si más adelante te escribe, lo retomás.' };
  }
  if (e === 'Respondió') {
    var op = pvJson(p.Opciones_demo, []);
    if (op.length) return { tipo: 'esperando_horario', titulo: 'Esperando que elija horario', mensaje: '', nota: 'Le ofreciste: ' + op.map(function (x) { return x.texto; }).join(' · ') };
    return { tipo: 'horarios', titulo: 'Le interesa: ofrecele horarios', mensaje: '', nota: 'Tocá "Ofrecer horarios" y te armo el mensaje con huecos libres de tu Calendar.' };
  }
  if (e === 'Demo agendada' && p.Demo_fecha) {
    var dia = String(p.Demo_fecha).slice(0, 10);
    if (dia === hoy && String(p.Demo_fecha) > ahora) return { tipo: 'recordatorio', titulo: 'Demo hoy a las ' + d.hora, mensaje: pvRellenar(R.plantilla_recordatorio, d) };
    if (String(p.Demo_fecha) <= ahora) return { tipo: 'como_salio', titulo: '¿Cómo salió la demo?', mensaje: pvRellenar(R.plantilla_post_demo, d), nota: 'Si le gustó, mandale esto y pasa a Negociación.' };
    return null;
  }
  if (e === 'Negociación') {
    if (p.Proximo_Seguimiento && String(p.Proximo_Seguimiento) > hoy) return null;
    return { tipo: 'propuesta', titulo: 'Propuesta con precios', mensaje: '', nota: 'Los precios los ponés vos. Podés armar la propuesta desde el bot de Telegram y cuando cierre, tocá Cerrado.' };
  }
  return null;
}

/** La persona mandó el mensaje del paso. */
function pvAplicarEnvio(p, tipo, hoy, R) {
  p.Ultimo_contacto = hoy;
  p.Auto_pausa = '';
  if (tipo === 'contacto') {
    p.Estado = 'Contactado'; p.Fecha_Contacto = hoy; p.Seguimientos = 0;
    p.Proximo_Seguimiento = pvSumarDias(hoy, R.dias_seguimiento);
  } else if (tipo === 'seguimiento') {
    p.Seguimientos = pvNum(p.Seguimientos) + 1;
    p.Proximo_Seguimiento = pvSumarDias(hoy, R.dias_cierre);
  } else if (tipo === 'horarios') {
    if (p.Estado !== 'Demo agendada') p.Estado = 'Respondió';
    p.Proximo_Seguimiento = pvSumarDias(hoy, R.dias_seguimiento);
  } else if (tipo === 'como_salio') {
    p.Estado = 'Negociación'; p.Proximo_Seguimiento = pvSumarDias(hoy, R.dias_seguimiento);
  } else if (tipo === 'recordatorio') {
    p.Notas = p.Notas; // queda en el historial
  }
}

function pvCambiarEstado(p, estado, hoy) {
  p.Estado = estado;
  if (estado === 'Baja') { p.Baja_Solicitada = 'Sí'; p.Fecha_Baja = hoy; p.Proximo_Seguimiento = ''; p.Opciones_demo = ''; }
  if (estado === 'Perdido' || estado === 'Cerrado') { p.Proximo_Seguimiento = ''; p.Opciones_demo = ''; }
  if (estado === 'Negociación') p.Proximo_Seguimiento = hoy;
}

/**
 * Agente lector. Entiende la respuesta del comercio.
 * tipo: baja | enojo | precio | rechaza | elige | otro_horario | interes | duda
 */
function pvLeerRespuesta(texto, opciones) {
  var t = pvNorm(texto), crudo = String(texto || '');
  if (/\bbaja\b|no (me|nos) (escriban|escribas|contacten|contactes|manden|mandes)|dejen de (escribir|mandar)|desuscrib|borren mis datos|borrame/.test(t)) return { tipo: 'baja' };
  if (/\b(sos|eres|es|son) (un |una )?(bot|robot|ia|inteligencia artificial|maquina|contestador)\b|respuesta automatica|mensaje automatico|sos (una )?persona|sos real|es real esto|hablo con (una persona|alguien)/.test(t)) return { tipo: 'bot' };
  if (/denuncia|estafa|\bspam\b|basta\b|me tienen (harto|podrido)|verguenza|abogado|como consiguieron mi numero|de donde sacaron/.test(t)) return { tipo: 'enojo' };
  if (opciones && opciones.length) {
    var i = pvElegirHueco(crudo, opciones);
    if (i >= 0) return { tipo: 'elige', indice: i };
  }
  if (/cuanto (sale|cuesta|cobr|es|vale|seria)|\bprecio|\bcosto|\btarifa|\babono|\bvalor\b|\$\s?\d/.test(t)) return { tipo: 'precio' };
  var no = /\b(no (me|nos) interesa|no gracias|no, gracias|no por ahora|ya tenemos|ya tengo|no estamos|no necesito|no necesitamos|no es para nosotros|paso,? gracias)/.test(t);
  if (no) return { tipo: 'rechaza' };
  if (opciones && opciones.length && /\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo|manana|pasado|semana que viene|\d{1,2}(:\d{2})?\s*(hs|h\b)|a las \d)/.test(t)) return { tipo: 'otro_horario' };
  var si = /\b(dale|si,? (claro|me interesa|nos interesa|mostrame|de una|por favor|obvio)|me interesa|nos interesa|mostrame|contame|contanos|pasame|mandame|de una|me encantaria|buenisimo|genial|obvio|joya|ok\b|okey|perfecto)/.test(t) || /^\s*si\b/.test(t);
  if (si && !/\?/.test(crudo)) return { tipo: 'interes' };
  if (si) return { tipo: 'interes', pregunta: true };
  return { tipo: 'duda' };
}

/** Aplica lo que entendió. Devuelve qué hacer y si hay que ofrecer horarios. */
function pvAplicarLectura(p, l, R, hoy) {
  p.Ultimo_contacto = hoy;
  var r = { que: '', ofrecerHorarios: false, escalar: false };
  if (l.tipo === 'baja') { pvCambiarEstado(p, 'Baja', hoy); r.que = 'Pidió la baja. No se le escribe más.'; return r; }
  if (l.tipo === 'enojo') { p.Estado = 'Respondió'; p.Auto_pausa = 'Sí'; r.escalar = true; r.que = 'Parece molesto. Contestale vos (o marcá la baja).'; return r; }
  if (l.tipo === 'bot') { p.Estado = 'Respondió'; p.Auto_pausa = 'Sí'; r.escalar = true; r.que = 'Preguntó si le escribe una persona. Contestale vos.'; return r; }
  if (l.tipo === 'rechaza') { pvCambiarEstado(p, 'Perdido', hoy); r.que = 'Dijo que no. Queda como perdido.'; return r; }
  if (l.tipo === 'precio') { if (p.Estado !== 'Demo agendada') p.Estado = 'Respondió'; p.Auto_pausa = 'Sí'; r.escalar = true; r.que = 'Preguntó el precio. Los precios los das vos: contestale y, si podés, proponé la demo.'; return r; }
  if (l.tipo === 'elige') { r.que = 'Eligió un horario: agendalo.'; return r; }
  if (l.tipo === 'otro_horario') { p.Auto_pausa = 'Sí'; r.escalar = true; r.que = 'Propuso otro día u hora. Agendalo vos con "Otro horario".'; return r; }
  if (l.tipo === 'interes') {
    if (p.Estado === 'Demo agendada') { r.que = 'Respondió sobre la demo ya agendada.'; r.escalar = !!l.pregunta; return r; }
    p.Estado = 'Respondió';
    if (l.pregunta) { p.Auto_pausa = 'Sí'; r.escalar = true; r.que = 'Le interesa pero hizo una pregunta. Contestale vos y ofrecele horarios.'; return r; }
    r.ofrecerHorarios = true; r.que = 'Le interesa. Te armé el mensaje con horarios libres.';
    return r;
  }
  p.Estado = PV_FIN.indexOf(p.Estado) >= 0 ? p.Estado : 'Respondió'; p.Auto_pausa = 'Sí'; r.escalar = true;
  r.que = 'No entendí bien la respuesta. Miralo vos.';
  return r;
}

/** "1", "la primera", "opción 2", "el martes", "el 3/12", "a las 16" → índice de la opción, o -1. */
function pvElegirHueco(texto, opciones) {
  var t = pvNorm(texto).replace(/[¡!¿?.,]/g, ' ');
  if (!opciones || !opciones.length) return -1;
  var ord = [/\b(1|uno|primera|primer|primero)\b/, /\b(2|dos|segunda|segundo)\b/, /\b(3|tres|tercera|tercero)\b/, /\b(4|cuatro|cuarta|cuarto)\b/];
  var corto = t.trim().split(/\s+/).length <= 6;
  for (var i = 0; i < opciones.length && i < ord.length; i++) {
    if (corto && new RegExp('^\\s*(la |el |opcion |va |dale |me queda |prefiero )*' + ord[i].source.slice(2, -2) + '(?![\\/:\\d])\\b').test(t)) return i;
  }
  var cand = [];
  opciones.forEach(function (o, i) {
    var f = String(o.ini), d = new Date(f.slice(0, 10) + 'T12:00:00Z');
    var dia = pvNorm(PV_DIAS[d.getUTCDay()]), num = d.getUTCDate() + '/' + (d.getUTCMonth() + 1), hora = Number(f.slice(11, 13));
    var pts = 0;
    if (new RegExp('\\b' + dia + '\\b').test(t)) pts += 2;
    if (new RegExp('\\b' + num.replace('/', '\\/') + '\\b').test(t)) pts += 2;
    if (new RegExp('\\b(a las |las )?' + hora + '(:00)?\\s*(hs|h)?\\b').test(t) && /\d/.test(t)) pts += 1;
    if (pts) cand.push({ i: i, pts: pts });
  });
  if (!cand.length) return -1;
  cand.sort(function (a, b) { return b.pts - a.pts; });
  if (cand.length > 1 && cand[0].pts === cand[1].pts) return -1;
  // Si nombra un día y también otra hora que no es la ofrecida, no es esta opción.
  var o = opciones[cand[0].i], hm = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(hs|h)\b|\ba las (\d{1,2})/);
  if (hm) { var h = Number(hm[1] || hm[4]); if (h && h !== Number(String(o.ini).slice(11, 13))) return -1; }
  return cand[0].i;
}

/**
 * Agente agendador: hasta N horarios libres en días distintos, desde mañana, según horas_demo y dias_demo.
 * ocupado: [{ini:'yyyy-MM-dd HH:mm', fin:'yyyy-MM-dd HH:mm'}], ahora: 'yyyy-MM-dd HH:mm'.
 */
function pvHuecos(ocupado, R, ahora) {
  var horas = String(R.horas_demo || '11:00').split(',').map(function (h) { h = h.trim(); return /^\d:/.test(h) ? '0' + h : h; }).filter(function (h) { return /^\d{2}:\d{2}$/.test(h); });
  var dias = pvNorm(R.dias_demo || 'lun, mar, mie, jue, vie').split(',').map(function (x) { return x.trim().slice(0, 2); });
  var dur = R.duracion_demo || 20, cuantos = R.opciones_demo || 3, out = [];
  var mas = function (f, min) { var d = new Date(f.replace(' ', 'T') + ':00Z'); d.setUTCMinutes(d.getUTCMinutes() + min); return d.toISOString().slice(0, 16).replace('T', ' '); };
  for (var k = 1; k <= 14 && out.length < cuantos; k++) {
    var dia = pvSumarDias(String(ahora).slice(0, 10), k), dd = new Date(dia + 'T12:00:00Z');
    if (dias.indexOf(pvNorm(PV_DIAS[dd.getUTCDay()]).slice(0, 2)) < 0) continue;
    for (var j = 0; j < horas.length; j++) {
      var ini = dia + ' ' + horas[j], fin = mas(ini, dur);
      var choca = ocupado.some(function (e) { return e.ini < fin && e.fin > ini; });
      if (!choca) { out.push({ ini: ini, texto: pvCuando(ini) }); break; }
    }
  }
  return out;
}

function pvMensajeHorarios(opciones, R) {
  return pvRellenar(R.plantilla_horarios, { opciones: opciones.map(function (o, i) { return (i + 1) + ') ' + o.texto; }).join('\n') });
}

/** Link de WhatsApp con el texto escrito. Números argentinos sin 54 se completan con 549. */
function pvLinkWhatsApp(numero, texto) {
  var d = String(numero || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.indexOf('54') !== 0) d = '549' + d.replace(/^0/, '').replace(/^(\d{2,4})15/, '$1');
  return 'https://wa.me/' + d + '?text=' + encodeURIComponent(texto || '');
}

if (typeof module !== 'undefined') module.exports = {
  pvPaso: pvPaso, pvHuecos: pvHuecos, pvElegirHueco: pvElegirHueco, pvLeerRespuesta: pvLeerRespuesta,
  pvProspectosNuevos: pvProspectosNuevos, pvDetectarRubro: pvDetectarRubro, pvDolor: pvDolor, PV_OFERTAS: PV_OFERTAS
};
