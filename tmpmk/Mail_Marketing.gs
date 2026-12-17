/**
 * Nodelico · Mail marketing automático (va en el mismo proyecto Nodelico_Prospeccion del CRM)
 * ---------------------------------------------------------------------------------------------
 * Suma tres cosas al automático de Ventas_auto.gs (corre en la misma vuelta de 15 minutos):
 *
 *  1. Secuencia para interesados que llegan solos (formulario de nodelico.com, Instagram, anuncios):
 *     4 mails en 10 días (respuesta al toque, día 2, día 5, día 10). Se corta sola si responde,
 *     si agenda la demo, si pide la baja o si cambiás el estado a mano. Nunca reciben el mail "en frío".
 *  2. Link de baja de un toque en todos los mails automáticos (Ley 25.326, art. 27). El link abre
 *     nodelico.com/baja/ y el Apps Script público marca Baja_Solicitada = Sí en Prospectos.
 *  3. Búsqueda automática de comercios nuevos (después de la vuelta, fuera del candado): 1 búsqueda por día hábil rotando rubros y zonas
 *     (regla busqueda_auto), así el automático siempre tiene a quién escribirle. Sin un solo nicho.
 *  + Resumen semanal los lunes a la mañana (enviados, respuestas, demos, bajas).
 *
 * Todo depende de las mismas reglas de Ventas: con envio_automatico en No no manda nada,
 * en Prueba todo te llega a vos y en Sí sale de verdad. Topes: tope_diario_mails lo comparten todos.
 * Instalar: pegar este archivo, correr mkConfigurar una vez (agrega columnas y reglas).
 */

var MK_COLS = ['Secuencia', 'Mail_paso', 'Mail_proximo', 'Baja_Token', 'Pais'];

var MK_REGLAS = [
  ['secuencia_entrantes', 'Sí', 'Sí = a quien deja sus datos en la web o por Instagram le llega la secuencia de 4 mails. No = solo te aviso y le escribís vos.'],
  ['origenes_entrantes', 'Formulario, Instagram, Anuncio, Agenda', 'Palabras de Origen_Dato que marcan a alguien que nos escribió primero (no es contacto en frío).'],
  ['agenda', 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ1DrhCNzMBUuc9piOTDBOqHPZKmsn5cwPkCoe9izjHcSz11N4s_RxBee5GcghoG5xBxjH2K-HWc', 'Tu página de turnos de Google Calendar para que elijan horario de demo.'],
  ['link_planes', 'https://nodelico.com/planes/', 'Página de planes que se menciona en la secuencia.'],
  ['link_baja', 'https://nodelico.com/baja/?c={token}', 'Link de baja de un toque. {token} se completa solo.'],
  ['pie_mail', '{firma}\nNodelico · nodelico.com\n\nSi no querés que te escriba más, respondé BAJA o tocá acá: {link_baja}', 'Va al final de cada mail automático.'],
  ['dias_secuencia', '0, 2, 5, 10', 'Días después de que nos escribió en que sale cada mail de la secuencia.'],
  ['asunto_entrante', '{comercio} + Nodelico', 'Asunto del primer mail a interesados (los demás van en la misma conversación).'],
  ['entrante_1', 'Hola {nombre}, ¿cómo estás? Soy {firma}, de Nodelico. Vi que dejaste tus datos en la web por {comercio}, gracias por escribir.\n\n{demo_linea_entrante}Si te sirve, lo vemos juntos en una videollamada de 15 minutos y te muestro cómo quedaría con tus servicios y tus precios. Elegí el horario que te quede cómodo acá: {agenda}\n\nSi preferís, respondeme este mail con tus dudas y te contesto yo.\n\nUn dato: el primer mes es sin cargo, empezás a pagar recién desde el segundo.', 'Mail 1 (al toque, entre 10 y 40 minutos después).'],
  ['demo_linea_entrante', 'Te paso un ejemplo armado para {plural}, con datos inventados, para que veas cómo lo usaría un cliente tuyo: {demo}\n\n', 'Línea del ejemplo en el mail 1 (si el rubro tiene demo).'],
  ['entrante_2', 'Hola {nombre}, ¿llegaste a ver el ejemplo? Para {plural} lo que más se usa es:\n{funciones}\n\nTodo se maneja desde el celular, sin instalar nada. Si querés, lo armo con los datos de {comercio} y lo ves funcionando antes de decidir nada.', 'Mail 2 (día 2).'],
  ['entrante_3', 'Hola {nombre}, una pregunta que me hacen mucho: "¿y si ya tengo a alguien que contesta los mensajes?".\n\nLa idea no es reemplazar a nadie. El asistente contesta lo que se repite todo el día (precios, horarios, turnos, pedidos) a cualquier hora, y le pasa a tu equipo o a vos lo que necesita una persona. Así no se pierden las consultas de la noche ni del fin de semana.\n\nEl primer mes no tiene costo y no hay permanencia: si no te sirve, lo das de baja y listo. Los planes están acá: {link_planes}', 'Mail 3 (día 5).'],
  ['entrante_4', 'Hola {nombre}, te escribo por última vez para no llenarte la bandeja. Si ahora no es el momento, no hay drama: cuando quieras, respondé este mail y lo retomamos.\n\nSi preferís verlo antes, la agenda sigue abierta: {agenda}', 'Mail 4 (día 10). Después queda como Perdido.'],
  ['busqueda_auto', 'Estética: Palermo, Pocitos Montevideo, Polanco Ciudad de México, Belgrano, Chapinero Bogotá, Providencia Santiago de Chile | Peluquería: Villa Crespo, Cordón Montevideo, Condesa Ciudad de México, Núñez, El Poblado Medellín | Inmobiliaria: Belgrano, Punta Carretas Montevideo, Roma Norte Ciudad de México, Caballito, Las Condes Santiago de Chile | Clínica dental: Recoleta, Usaquén Bogotá, Del Valle Ciudad de México | Restaurante/Delivery: Palermo, Ciudad Vieja Montevideo, Laureles Medellín, San Telmo | Cancha: Villa Devoto, Malvín Montevideo, Saavedra | Taller mecánico: Villa Pueyrredón, Zapopan Guadalajara, Liniers', 'Rubros y zonas que el automático busca solo, uno por día hábil, rotando. No = no busca solo.'],
  ['busquedas_auto_dia', '2', 'Cuántas búsquedas automáticas por día hábil (cada una trae hasta 20 comercios).'],
  ['remitente', 'contacto@nodelico.com', 'Desde qué dirección salen los mails (tiene que estar en Gmail → Enviar como). Si no está, salen desde la cuenta.'],
  ['remitente_nombre', 'Facu de Nodelico', 'Nombre que ve el comercio en la bandeja.'],
  ['resumen_semanal', 'Sí', 'Los lunes a las 9 te manda un resumen de la semana (mails, respuestas, demos, bajas).']
];

/** Una vez, después de pegar el archivo. No toca lo que ya existe. */
function mkConfigurar() {
  var ss = SpreadsheetApp.getActive(), p = ss.getSheetByName('Prospectos'), cab = pvCab_(p);
  var faltan = MK_COLS.filter(function (c) { return cab.indexOf(c) < 0; });
  if (faltan.length) p.getRange(1, cab.length + 1, 1, faltan.length).setValues([faltan]).setFontWeight('bold').setBackground('#E6EFEA');
  // Formato fijo: si no, Sheets convierte "1" en fecha y "2026-12-19 10:00" en número.
  cab = pvCab_(p);
  MK_COLS.forEach(function (c) { var i = cab.indexOf(c); if (i >= 0) p.getRange(2, i + 1, Math.max(p.getMaxRows() - 1, 1), 1).setNumberFormat(c === 'Mail_paso' ? '0' : '@'); });
  var r = ss.getSheetByName('Reglas_Ventas');
  var ya = r.getLastRow() < 2 ? [] : r.getRange(2, 1, r.getLastRow() - 1, 1).getValues().map(function (x) { return String(x[0]); });
  MK_REGLAS.concat(MK_REGLAS_TU).filter(function (x) { return ya.indexOf(x[0]) < 0; }).forEach(function (x) { r.appendRow(x); });
  return 'Listo: ' + (faltan.length ? 'columnas ' + faltan.join(', ') + '. ' : '') + 'Reglas de mail marketing en Reglas_Ventas.';
}

/** Reglas de Ventas + las de mail marketing (con valores por defecto si faltan). */
function mkReglas_(R) {
  MK_REGLAS.concat(typeof MK_REGLAS_TU !== 'undefined' ? MK_REGLAS_TU : []).forEach(function (d) { if (R[d[0]] === undefined || R[d[0]] === '') R[d[0]] = d[1]; });
  return R;
}

/** Lo llama pvAutomatico en cada vuelta, después de leer respuestas. */
function mkCorrer_(ctx) {
  var R = mkReglas_(ctx.R);
  mkEntrantes_(ctx, R);
  try { mkResumenSemanal_(ctx, R); } catch (e) { console.error(e); }
}

/* ============================== 1. Interesados que llegan solos ============================== */

function mkEntrantes_(ctx, R) {
  if (pvNorm(R.secuencia_entrantes) !== 'si') return;
  var dias = String(R.dias_secuencia).split(',').map(pvNum);
  pvLeer_('Prospectos').forEach(function (p) {
    if (ctx.enviados >= ctx.tope || !mkEsEntrante(p, R) || !mkMailValido(p.Email)) return;
    var paso = mkPasoEntrante(p, dias, ctx.ahora);
    if (!paso) return;
    if (paso.cortar) { p.Secuencia = paso.cortar; pvEscribir_('Prospectos', p); return; }
    if (paso.n > 1 && !mkHorarioHumano(mkAhoraLocal(ctx.ahora, p))) return;
    var texto = mkTextoEntrante(p, paso.n, mkReglasPara(R, p), ctx.of);
    if (!pvMandar_(ctx, p, texto, 'Mail auto (lead ' + paso.n + ')', paso.n === 1 ? pvRellenar(R.asunto_entrante, { comercio: p.Nombre_Comercio }) : '')) return;
    p.Mail_paso = paso.n;
    p.Secuencia = paso.n >= dias.length ? 'lead terminada' : 'lead';
    p.Mail_proximo = paso.n < dias.length ? pvSumarDias(String(p.Fecha_Contacto || ctx.hoy).slice(0, 10), dias[paso.n]) + ' 10:00' : '';
    if (paso.n === 1) { p.Estado = 'Contactado'; p.Ultimo_contacto = ctx.hoy; p.Proximo_Seguimiento = ''; }
    if (paso.n >= dias.length) { p.Estado = 'Perdido'; p.Notas = [p.Notas, 'Secuencia terminada sin respuesta ' + ctx.hoy].filter(String).join(' · '); }
    pvEscribir_('Prospectos', p);
    ctx.hechos.push('Secuencia: mail ' + paso.n + ' de ' + dias.length + ' a ' + p.Nombre_Comercio + '.');
  });
}

/** ¿Nos escribió primero (web, Instagram, anuncio) y dio su consentimiento? */
function mkEsEntrante(p, R) {
  if (String(p.Secuencia || '').indexOf('lead') === 0) return true;
  var origen = pvNorm(p.Origen_Dato), palabras = String(R.origenes_entrantes || '').split(',').map(function (x) { return pvNorm(x).trim(); }).filter(String);
  return palabras.some(function (w) { return origen.indexOf(w) >= 0; }) && /^s[ií]/i.test(String(p.Consentimiento || '').trim());
}

function mkMailValido(m) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(m || '').trim()); }

/**
 * Qué mail de la secuencia toca. null = nada por ahora. {cortar: '...'} = se termina sin mandar.
 * Corta si: pidió baja, respondió (Respondió/Demo/Negociación/Cerrado), lo pausaste o lo pasaste a otro estado a mano.
 */
function mkPasoEntrante(p, dias, ahora) {
  var sec = String(p.Secuencia || ''), n = pvNum(p.Mail_paso);
  if (sec === 'lead terminada' || sec === 'lead cortada') return null;
  if (p.Baja_Solicitada === 'Sí' || p.Estado === 'Baja') return n ? { cortar: 'lead cortada' } : null;
  if (p.Auto_pausa) return n ? { cortar: 'lead cortada' } : null;
  if (!n) return p.Estado === 'Nuevo' && !p.Hilo && mkYaPasaron(p, ahora, 10) ? { n: 1 } : null;
  if (p.Estado !== 'Contactado') return { cortar: 'lead cortada' };
  if (n >= dias.length) return null;
  if (!p.Mail_proximo || String(p.Mail_proximo) > String(ahora)) return null;
  return { n: n + 1 };
}

/** El primer mail sale entre 10 y 40 minutos después, como si lo hubieras visto vos. */
function mkYaPasaron(p, ahora, minutos) {
  var id = String(p.ID || '').match(/(\d{8})-(\d{2})(\d{2})/);
  if (!id) return true;
  var cargado = id[1].slice(0, 4) + '-' + id[1].slice(4, 6) + '-' + id[1].slice(6, 8) + ' ' + id[2] + ':' + id[3];
  var a = new Date(cargado.replace(' ', 'T') + ':00Z'), b = new Date(String(ahora).replace(' ', 'T') + ':00Z');
  return (b - a) / 6e4 >= minutos;
}

/** Los mails 2 a 4 salen de lunes a sábado entre 9 y 20 (el 1 sale cuando llega, salvo de madrugada). */
function mkHorarioHumano(ahora) {
  var h = Number(String(ahora).slice(11, 13)), dia = new Date(String(ahora).slice(0, 10) + 'T12:00:00Z').getUTCDay();
  return dia >= 1 && dia <= 6 && h >= 9 && h < 20;
}

function mkNombre(p) {
  var m = String(p.Notas || '').match(/Contacto:\s*([^·]+)/);
  var n = m ? m[1].trim().split(/\s+/)[0] : '';
  return n && n.length <= 20 ? n.charAt(0).toUpperCase() + n.slice(1) : '';
}

function mkTextoEntrante(p, n, R, ofertas) {
  var rubroNotas = (String(p.Notas || '').match(/Rubro:\s*([^·]+)/) || [])[1];
  var oferta = pvOfertaDe(p.Rubro && p.Rubro !== 'Otro' ? p.Rubro : (pvDetectarRubro(rubroNotas || '', '', ofertas) || p.Rubro), ofertas);
  var d = pvDatosMensaje(p, oferta, R);
  d.nombre = mkNombre(p);
  d.agenda = R.agenda; d.link_planes = R.link_planes;
  d.demo_linea_entrante = d.demo ? pvRellenar(R.demo_linea_entrante, d) + '\n\n' : '';
  var t = pvRellenar(R['entrante_' + n], d);
  return t.replace(/^Hola ,/, 'Hola,');
}

/* ============================== 2. Baja de un toque ============================== */

/** Token al azar por prospecto (no revela el mail ni el ID). Lo lee el Apps Script público. */
function mkToken_(p) {
  if (!p.Baja_Token) p.Baja_Token = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
  return p.Baja_Token;
}

/** Pie de cada mail automático. */
function mkPie(p, R) {
  R = mkReglasPara(mkReglas_(R), p);
  var link = pvRellenar(R.link_baja, { token: mkToken_(p) });
  return pvRellenar(R.pie_mail, { firma: R.firma, link_baja: link });
}

/** Remitente de los mails: contacto@nodelico.com con tu nombre, si está configurado en Enviar como. */
function mkRemitente_() {
  var R = mkReglas_(pvReglas_()), op = {};
  if (R.remitente_nombre) op.name = String(R.remitente_nombre);
  try { if (R.remitente && GmailApp.getAliases().indexOf(String(R.remitente).trim()) >= 0) op.from = String(R.remitente).trim(); } catch (e) {}
  return op;
}

/* ============================== 3. Búsqueda automática ============================== */

/** "Estética: Palermo, Belgrano | Peluquería: Flores" → [{rubro, zona}, ...] en orden de rotación (alterna rubros). */
function mkRotacion(texto) {
  var grupos = String(texto || '').split('|').map(function (g) {
    var m = g.split(':'); if (m.length < 2) return null;
    return { rubro: m[0].trim(), zonas: m.slice(1).join(':').split(',').map(function (z) { return z.trim(); }).filter(String) };
  }).filter(function (g) { return g && g.rubro && g.zonas.length; });
  var out = [], max = Math.max.apply(null, [0].concat(grupos.map(function (g) { return g.zonas.length; })));
  for (var i = 0; i < max; i++) grupos.forEach(function (g) { if (g.zonas[i]) out.push({ rubro: g.rubro, zona: g.zonas[i] }); });
  return out;
}

/** Lo llama pvAutomatico después de soltar el candado (pv_buscar toma el suyo). Solo con el automático en Sí o Prueba. */
function mkBuscarDelDia_() {
  var R = mkReglas_(pvReglas_()), modo = pvNorm(R.envio_automatico || 'No');
  if (modo !== 'si' && modo !== 'prueba') return null;
  var lista = mkRotacion(R.busqueda_auto), cuantas = pvNum(R.busquedas_auto_dia), hoy = pvHoy_();
  if (!lista.length || !cuantas || !pvEnHorario(pvAhora_(), R.horario_envio)) return null;
  var props = PropertiesService.getScriptProperties(), k = 'mk_busco_' + hoy, hechas = Number(props.getProperty(k) || 0);
  if (hechas >= cuantas) return null;
  var i = Number(props.getProperty('mk_rotacion') || 0) % lista.length, b = lista[i];
  props.setProperty('mk_rotacion', String(i + 1));
  props.setProperty(k, String(hechas + 1));
  try { return pv_buscar(b.rubro, b.zona); } catch (e) { console.error('Búsqueda automática: ' + e.message); return null; }
}

/* ============================== Resumen semanal ============================== */

function mkResumenSemanal_(ctx, R) {
  if (pvNorm(R.resumen_semanal) !== 'si') return;
  var dia = new Date(ctx.hoy + 'T12:00:00Z').getUTCDay(), h = Number(String(ctx.ahora).slice(11, 13));
  if (dia !== 1 || h < 9) return;
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('mk_resumen') === ctx.hoy) return;
  props.setProperty('mk_resumen', ctx.hoy);
  var desde = pvSumarDias(ctx.hoy, -7);
  var movs = pvLeer_('Movimientos_Ventas').filter(function (m) { return String(m.Fecha).slice(0, 10) >= desde && String(m.Fecha).slice(0, 10) < ctx.hoy; });
  var c = mkContar(movs), ps = pvLeer_('Prospectos');
  if (!c.enviados && !c.recibidos) return; // semana sin movimiento: no te llena la bandeja
  var demos = ps.filter(function (p) { return p.Demo_fecha && String(p.Demo_fecha).slice(0, 10) >= desde; }).length;
  var bajas = ps.filter(function (p) { return p.Fecha_Baja && String(p.Fecha_Baja).slice(0, 10) >= desde; }).length;
  var cuerpo = 'Semana del ' + desde + ' al ' + pvSumarDias(ctx.hoy, -1) + '\n\n' +
    '• Primeros mails a comercios: ' + c.frio + '\n• Mails a interesados (web/Instagram): ' + c.lead + '\n• Seguimientos y otros: ' + c.otros +
    '\n• Respuestas recibidas: ' + c.recibidos + '\n• Demos agendadas: ' + demos + '\n• Bajas: ' + bajas +
    (c.enviados ? '\n\nTasa de respuesta: ' + Math.round(100 * c.recibidos / c.enviados) + '%' : '') +
    '\n\nTodo el detalle está en el CRM, pestaña Movimientos_Ventas.';
  GmailApp.sendEmail(R.aviso_a || ctx.yo, 'Nodelico · resumen semanal de mails', cuerpo);
}

function mkContar(movs) {
  var c = { frio: 0, lead: 0, otros: 0, recibidos: 0, enviados: 0 };
  movs.forEach(function (m) {
    if (m.Sentido === 'Recibido') { c.recibidos++; return; }
    if (m.Sentido !== 'Enviado' || !/^Mail/.test(m.Canal)) return;
    c.enviados++;
    if (m.Canal === 'Mail auto (1er)') c.frio++; else if (/lead/.test(m.Canal)) c.lead++; else c.otros++;
  });
  return c;
}

if (typeof module !== 'undefined') module.exports = { mkPais: mkPais, mkReglasPara: mkReglasPara, mkAhoraLocal: mkAhoraLocal, mkHorariosLocales: mkHorariosLocales, mkPaisPermitido: mkPaisPermitido, mkEsEntrante: mkEsEntrante, mkPasoEntrante: mkPasoEntrante, mkRotacion: mkRotacion, mkHorarioHumano: mkHorarioHumano, mkNombre: mkNombre, mkYaPasaron: mkYaPasaron, mkContar: mkContar, MK_REGLAS: MK_REGLAS };

/* ============================== 4. Otros países ============================== */
// País por comercio (columna Pais o, si falta, la dirección de Google). Cada país usa su trato (vos/tú),
// su horario local para mandar y muestra los horarios de demo en su hora. Los precios nunca van en el mail.

var MK_PAISES = {
  'Argentina': { tz: 'America/Argentina/Buenos_Aires', utc: -3, trato: 'vos', ciudad: 'Argentina' },
  'Uruguay': { tz: 'America/Montevideo', utc: -3, trato: 'vos', ciudad: 'Uruguay' },
  'México': { tz: 'America/Mexico_City', utc: -6, trato: 'tu', ciudad: 'Ciudad de México' },
  'Colombia': { tz: 'America/Bogota', utc: -5, trato: 'tu', ciudad: 'Colombia' },
  'Chile': { tz: 'America/Santiago', utc: -3, trato: 'tu', ciudad: 'Chile' },
  'Perú': { tz: 'America/Lima', utc: -5, trato: 'tu', ciudad: 'Perú' }
};

/** Textos con "tú" para México, Colombia, Chile y Perú. Se cargan en Reglas_Ventas con sufijo _tu y se editan ahí. */
var MK_REGLAS_TU = [
  ['plantilla_contacto_tu', 'Hola, ¿qué tal? Soy {firma}, de Nodelico. Armamos asistentes automatizados para negocios: atienden por WhatsApp las 24 horas y se manejan desde el celular, sin instalar nada.\nEstuve viendo {comercio} y se me ocurren algunas cosas en las que te podemos ayudar:\n{mejoras}\n{demo_linea}\n¿Te muestro cómo quedaría en una videollamada de 15 minutos?', 'Primer mensaje con "tú" (México, Colombia, Chile, Perú).'],
  ['linea_baja_tu', 'Si prefieres que no te escriba más, responde BAJA y listo.', 'Línea de baja con "tú".'],
  ['plantilla_seguimiento_tu', 'Hola, te escribo de nuevo por lo de {producto_min} para {comercio}. Si ahora no es buen momento, avísame y no te molesto más. ¡Gracias!', 'Seguimiento con "tú".'],
  ['plantilla_horarios_tu', '¡Excelente! Te propongo estos horarios para mostrártelo, son 15 minutos por videollamada:\n{opciones}\n¿Cuál te queda mejor? Si ninguno te sirve, dime día y hora.', 'Horarios con "tú".'],
  ['plantilla_confirmar_tu', 'Listo, quedamos el {cuando}. Ese día te escribo un rato antes con el link. ¡Gracias!', 'Confirmación con "tú".'],
  ['plantilla_recordatorio_tu', 'Hola, ¿cómo vas? Te recuerdo que hoy a las {hora} te muestro lo de {producto_min}. ¿Seguimos en pie?', 'Recordatorio con "tú".'],
  ['plantilla_post_demo_tu', 'Hola, gracias por el rato de ayer. ¿Qué te pareció? Si quieres te paso la propuesta para {comercio} con los precios.', 'Después de la demo, con "tú".'],
  ['pie_mail_tu', '{firma}\nNodelico · nodelico.com\n\nSi no quieres que te escriba más, responde BAJA o haz clic aquí: {link_baja}', 'Pie con "tú".'],
  ['entrante_1_tu', 'Hola {nombre}, ¿cómo estás? Soy {firma}, de Nodelico. Vi que dejaste tus datos en la web por {comercio}, gracias por escribir.\n\n{demo_linea_entrante}Si te sirve, lo vemos juntos en una videollamada de 15 minutos y te muestro cómo quedaría con tus servicios y tus precios. Elige el horario que te quede cómodo aquí: {agenda}\n\nSi prefieres, respóndeme este mail con tus dudas y te contesto yo.\n\nUn dato: el primer mes es sin costo, empiezas a pagar recién desde el segundo.', 'Mail 1 a interesados con "tú".'],
  ['demo_linea_entrante_tu', 'Te paso un ejemplo armado para {plural}, con datos inventados, para que veas cómo lo usaría un cliente tuyo: {demo}\n\n', 'Línea del ejemplo con "tú".'],
  ['entrante_2_tu', 'Hola {nombre}, ¿alcanzaste a ver el ejemplo? Para {plural} lo que más se usa es:\n{funciones}\n\nTodo se maneja desde el celular, sin instalar nada. Si quieres, lo armo con los datos de {comercio} y lo ves funcionando antes de decidir nada.', 'Mail 2 con "tú".'],
  ['entrante_3_tu', 'Hola {nombre}, una pregunta que me hacen mucho: "¿y si ya tengo a alguien que contesta los mensajes?".\n\nLa idea no es reemplazar a nadie. El asistente contesta lo que se repite todo el día (precios, horarios, citas, pedidos) a cualquier hora, y le pasa a tu equipo o a ti lo que necesita una persona. Así no se pierden las consultas de la noche ni del fin de semana.\n\nEl primer mes no tiene costo y no hay permanencia: si no te sirve, lo cancelas y listo. Los planes están aquí: {link_planes}', 'Mail 3 con "tú".'],
  ['entrante_4_tu', 'Hola {nombre}, te escribo por última vez para no llenarte la bandeja. Si ahora no es el momento, no hay problema: cuando quieras, responde este mail y lo retomamos.\n\nSi prefieres verlo antes, la agenda sigue abierta: {agenda}', 'Mail 4 con "tú".'],
  ['paises_frio', 'Argentina, Uruguay, México, Colombia, Chile', 'Países a los que el automático les escribe en frío. España no (su ley pide permiso previo para mails comerciales).']
];

function mkSinTilde_(s) { return pvNorm(s).replace(/[^a-z ]/g, ' ').trim(); }

/** País del comercio: columna Pais, o el final de la dirección / zona. Sin pistas = Argentina. */
function mkPais(p) {
  var claro = String(p.Pais || '').trim();
  var texto = ' ' + mkSinTilde_([claro, p.Direccion, p.Zona_Barrio].join(' ')) + ' ';
  var hit = Object.keys(MK_PAISES).filter(function (k) { return texto.indexOf(' ' + mkSinTilde_(k) + ' ') >= 0; })[0];
  if (hit) return hit;
  if (/ (cdmx|guadalajara|monterrey|mexico) /.test(texto)) return 'México';
  if (/ (montevideo|punta del este) /.test(texto)) return 'Uruguay';
  if (/ (bogota|medellin|cali) /.test(texto)) return 'Colombia';
  if (/ (santiago de chile|vina del mar|valparaiso) /.test(texto)) return 'Chile';
  if (/ (espana|madrid|barcelona|brasil|brazil|sao paulo|estados unidos|usa|canada) /.test(texto)) return 'Otro';
  return claro || 'Argentina';
}

/** ¿Se le puede escribir en frío a este país? (regla paises_frio) */
function mkPaisPermitido(p, R) {
  var lista = String((R && R.paises_frio) || 'Argentina').split(',').map(function (x) { return mkSinTilde_(x); });
  return lista.indexOf(mkSinTilde_(mkPais(p))) >= 0;
}

/** Reglas con los textos del trato del país ("_tu"), sin tocar las originales. */
function mkReglasPara(R, p) {
  var info = MK_PAISES[mkPais(p)] || MK_PAISES['México'];
  if (info.trato !== 'tu') return R;
  var out = {}; Object.keys(R).forEach(function (k) { out[k] = R[k]; });
  MK_REGLAS_TU.forEach(function (d) { var k = d[0], base = k.replace(/_tu$/, ''); if (base !== k) out[base] = R[k] !== undefined && R[k] !== '' ? R[k] : d[1]; });
  return out;
}

/** Hora local del comercio ("yyyy-MM-dd HH:mm") a partir de la hora de Buenos Aires. */
function mkAhoraLocal(ahoraBA, p) {
  var info = MK_PAISES[mkPais(p)] || MK_PAISES['Argentina'];
  var d = new Date(String(ahoraBA).replace(' ', 'T') + ':00Z');
  d.setUTCHours(d.getUTCHours() + (info.utc + 3));
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

/** Horarios de demo (en hora de Buenos Aires) mostrados en la hora del comercio. */
function mkHorariosLocales(opciones, p) {
  var pais = mkPais(p), info = MK_PAISES[pais];
  if (!info || info.utc === -3) return opciones;
  return opciones.map(function (o) {
    var loc = mkAhoraLocal(o.ini, p);
    return { ini: o.ini, fin: o.fin, texto: pvCuando(loc) + ' (hora de ' + info.ciudad + ')' };
  });
}
