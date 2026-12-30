// Pruebas de Controles_Bot.gs con datos ficticios. Uso: GS=/carpeta/con/los/.gs node pruebas/controles_bot/cb.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert');
const G = (process.env.GS || require('path').join(__dirname, '../../apps-script/_vivo')) + '/';
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'dd/MM/yyyy'), mes = fmt(new Date(), 'X', 'yyyy-MM');
const dias = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const RES = libro('R1', {
  'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','La Esquina Prueba',''],['codigo_salon','','SALON123',''],['mod_pedidos','','Sí',''],['bot_respuesta','','Pausa humana',''],['email_resumen','','dueno@ejemplo.com','']]),
  Pedidos: H('P', ['Comercio_ID','ID','Fecha y hora','Nombre','WhatsApp','Pedido','Total','Entrega','Dirección','Pago','Estado','Notas'], [
    ['C1','P-1', hoy + ' 12:00','Ana Prueba','5491199990001','2 x Milanesa','20000','Retiro','','Efectivo','Entregado',''],
    ['C1','P-2', hoy + ' 13:00','Beto Prueba','5491199990002','1 x Flan','5000','Delivery','Calle Falsa 123','Efectivo','Cancelado',''],
    ['C1','P-3', '01/01/2020 13:00','Viejo','549119999','1 x Flan','5000','Delivery','x','Efectivo','Entregado','']]),
  Reservas: H('R', ['Comercio_ID','ID','Fecha','Hora','Nombre','WhatsApp','Personas','Sector','Ocasión','Estado','Recordatorio','Origen','Notas'], [
    ['C1','R-1', hoy,'21:00','Caro Prueba','5491199990033','4','','','Llegó','','WhatsApp',''],
    ['C1','R-2', hoy,'22:00','Dani Prueba','5491199990034','2','','','No vino','','Panel','']]),
  Menú: H('M', ['Plato','Precio','Disponible'], [['Flan','5000','Sí']]), Opiniones: H('O', ['ID'], []), Clientes: H('Cl', ['WhatsApp','Nombre'], [])
});
const TUR = libro('T1', {
  'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','Estudio Prueba',''],['codigo_panel','','DUENO12345',''],['tipo_negocio','','Peluquería',''],['mod_turnos','','Sí','']]),
  Profesionales: H('P', ['Profesional','Especialidad'].concat(dias, ['Activo','Comisión %','Código acceso']), [['Ana','Color'].concat(dias.map(_ => '10-19'), ['Sí','40','pANA1234567890'])]),
  Servicios: H('S', ['Categoría','Servicio','Descripción','Duración (min)','Precio','Precio desde','Disponible','Online','Profesionales'], [['Corte','Corte','','30','12000','No','Sí','Sí','Todos']]),
  Turnos: H('T', ['Comercio_ID','ID','Fecha','Hora','Duración (min)','Servicio','Profesional','Nombre','WhatsApp','Precio','Estado','Origen','Notas'], [
    ['C2','T-1', hoy,'10:00','30','Corte','Ana','Laura Prueba','5491199990011','12000','Llegó','WhatsApp',''],
    ['C2','T-2', hoy,'11:00','30','Corte','Ana','Juan Prueba','5491199990012','12000','No vino','Página',''],
    ['C2','T-3', hoy,'12:00','30','Corte','Ana','Sofía Prueba','5491199990013','12000','Cancelado','Panel','']]),
  Clientes: H('C', ['Comercio_ID','WhatsApp','Nombre'], []), Opiniones: H('O', ['ID'], []), Fechas_Especiales: H('F', ['Fecha'], []), Lista_Espera: H('E', ['ID'], [])
});
const LOC = libro('LOC', { Locales: H('L', ['Slug','Planilla','Rubro','Activo','Comercio_ID','WhatsApp_ID','Bot_activo','Instagram_ID'], [
  ['la-esquina','R1','Restaurante','Sí','C1','WA-ESQ','Sí','17840000000000001'], ['estudio','T1','Turnos','Sí','C2','WA-EST','Sí','']]) });
const props = { LOCALES_ID: 'LOC', BOT_CLAVE: 'clave-prueba', PUB_URL: 'https://local.nodelico.com/' };
const ctx = crear(['Pagina_Local.gs','Alta.gs','Extras.gs','Panel_Pro.gs','Resto_Plus.gs','Turnos_Local.gs','Temas.gs','Categorias.gs','Belleza.gs','Caja_Turnos.gs','MiLocal_Ideas.gs','Extras_Turnos.gs','Clases.gs','Bot.gs','Reactivador.gs','Controles_Bot.gs'].map(f => G + f), { R1: RES, T1: TUR, LOC }, props);
ctx.nlAvisar_ = () => {}; let mails = []; ctx.MailApp.sendEmail = m => mails.push(m);
ctx.PropertiesService.getScriptProperties = () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props) });
const bot = b => JSON.parse(ctx.botInterceptar_({ parameter: { clave: 'clave-prueba' } }, b)._txt);
ctx.ContentService = { createTextOutput: t => ({ _txt: t, setMimeType() { return this; } }), MimeType: {} };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const act = ss => ctx.nlLeer_(ss, 'Bot_Actividad');

// Mensajes que llegan: se anotan en Bot_Actividad
let r = bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990050', texto: 'hola', nombre: 'Martina Prueba' });
ok(r.ok && r.existe && !r.pausado, 'bot_local normal ' + JSON.stringify(r).slice(0, 200));
bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990050', texto: 'tienen flan?', nombre: 'Martina Prueba' });
let a = act(RES); ok(a.length === 1 && a[0].Mensajes === '2' && a[0].Atendió === 'El bot' && a[0].Contacto === '+5491199990050', 'una conversación, 2 mensajes ' + JSON.stringify(a));
bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990051', texto: 'hola', nombre: 'Pablo Prueba' });
ok(act(RES).length === 2, 'segunda conversación');
// Instagram
bot({ accion: 'bot_local', wa_id: 'ig:17840000000000001', whatsapp: 'ig778899', texto: 'hola' });
// Pausa de todo el local desde el panel
const panel = b => ctx.EX_ACCIONES.salon_bot(Object.assign({ slug: 'la-esquina', k: 'SALON123' }, b));
ok(panel({ op: 'ver' }).ok && panel({ op: 'ver' }).conversaciones.length === 3, 'panel ve conversaciones');
ok(panel({ k: 'mal', op: 'ver' }).ok === false, 'clave mala');
r = panel({ op: 'pausar_local', horas: '1' }); ok(r.ok && /hasta hoy a las|hasta el/.test(r.pausa_local_hasta), 'pausa local 1h ' + r.pausa_local_hasta);
r = bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990052', texto: 'hola', nombre: 'Nuevo Prueba' });
ok(r.pausado && r.pausa_local && !r.menu, 'bot no contesta con el local pausado');
ok(act(RES).slice(-1)[0].Atendió === 'En pausa', 'anotada como en pausa');
r = panel({ op: 'pausar_local', horas: 'siempre' }); ok(r.pausa_local_hasta === 'hasta que lo vuelvas a prender', 'pausa siempre');
ok(panel({ op: 'retomar_local' }).ok && !bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990052', texto: 'y?' }).pausado, 'retomar local');
r = panel({ op: 'pausar_local', horas: 'manana' }); ok(/hasta el .* a las 08:00/.test(r.pausa_local_hasta), 'hasta mañana ' + r.pausa_local_hasta); panel({ op: 'retomar_local' });
// Pausa por chat
r = panel({ op: 'pausar_chat', clave: '5491199990050' }); ok(r.ok && r.hasta, 'pausa chat');
ok(bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990050', texto: 'hola?' }).pausado, 'chat pausado no contesta');
ok(panel({ op: 'ver' }).conversaciones.find(c => c.clave === '5491199990050').pausado, 'panel muestra pausado');
ok(panel({ op: 'retomar_chat', clave: '5491199990050' }).ok && !bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990050', texto: 'hola' }).pausado, 'retomar chat');
ok(panel({ op: 'pausar_chat', clave: '11 2345 6789' }).ok && props['bp_la-esquina_5491123456789'], 'número escrito a mano');
ok(panel({ op: 'pausar_chat', clave: '12' }).ok === false, 'número inválido');
// Derivación marca la conversación
bot({ accion: 'bot_derivar', wa_id: 'WA-ESQ', whatsapp: '5491199990051', nombre: 'Pablo Prueba', motivo: 'reclamo' });
ok(act(RES).find(x => x.Clave.replace(/^'/, '') === '5491199990051').Atendió === 'Pasó a una persona', 'derivada');
// Velocidad
ok(panel({ op: 'velocidad', modo: 'inmediata' }).velocidad === 'inmediata' && ctx.botCfg_(RES).bot_respuesta === 'Inmediata', 'velocidad inmediata');
ok(bot({ accion: 'bot_local', wa_id: 'WA-ESQ', whatsapp: '5491199990060', texto: 'hola' }).respuesta === 'inmediata', 'n8n recibe inmediata');
panel({ op: 'velocidad', modo: 'humana' }); ok(ctx.botCfg_(RES).bot_respuesta === 'Pausa humana', 'vuelve a humana');
// Permisos por rol
ctx.PP_ROL = { rol: 'Mozo' }; ok(panel({ op: 'ver' }).ok === false, 'mozo no'); ctx.PP_ROL = null;
ok(ctx.rpPuede_({ rol: 'Mozo' }, { accion: 'salon_bot' }) === false && ctx.rpPuede_({ rol: 'Encargado', perms: [] }, { accion: 'salon_bot' }) === true, 'rpPuede_');
// Reporte restaurante
r = panel({ op: 'ver', parte: 'reporte' });
ok(r.ok && r.mes === mes && r.pedidos.total === 1 && r.pedidos.cancelados === 1 && r.pedidos.vendido === 20000, 'reporte pedidos ' + JSON.stringify(r.pedidos));
ok(r.reservas.total === 2 && r.reservas.ausencias === 1 && r.reservas.por_asistente === 1 && r.reservas.personas === 6, 'reporte reservas');
ok(r.bot.conversaciones >= 5 && r.bot.a_persona === 1 && r.bot.instagram === 1, 'reporte bot ' + JSON.stringify(r.bot));
let r2 = panel({ op: 'ver', parte: 'reporte', mes: '2020-01' }); ok(r2.bot.sin_registro && r2.pedidos.total === 1, 'mes sin registro');
ok(/Reporte de/.test(ctx.cbReporteHtml_(r, true)) && /Ausencias/.test(ctx.cbReporteHtml_(r, true)), 'html del reporte');
mails = []; ok(panel({ op: 'reporte_mail' }).ok && mails.length === 1 && /\[PRUEBA\]/.test(mails[0].subject), 'mail de prueba');
// Turnos
const tur = (b, k) => ctx.tuDespachar_({ parameter: { l: 'estudio' } }, Object.assign({ slug: 'estudio', k: k || 'DUENO12345' }, b));
bot({ accion: 'bot_local', wa_id: 'WA-EST', whatsapp: '5491199990070', texto: 'turno?', nombre: 'Luz Prueba' });
ctx.nlSalida_ = x => x;
r = tur({ accion: 'panel_bot', op: 'ver' }).resp; ok(r.ok && r.conversaciones.length === 1 && r.velocidad === 'humana', 'turnos ver ' + JSON.stringify(r).slice(0, 200));
r = tur({ accion: 'panel_bot', op: 'ver', parte: 'reporte' }).resp; ok(r.turnos.total === 2 && r.turnos.ausencias === 1 && r.turnos.vinieron === 1 && r.turnos.cancelados === 1 && r.turnos.por_asistente === 1, 'reporte turnos ' + JSON.stringify(r.turnos));
ok(tur({ accion: 'panel_bot', op: 'pausar_local', horas: '4' }).resp.ok && bot({ accion: 'bot_local', wa_id: 'WA-EST', whatsapp: '5491199990070', texto: 'hola' }).pausado, 'turnos pausa local');
ok(tur({ accion: 'panel_bot', op: 'ver' }, 'pANA1234567890').resp.ok === false, 'profesional no puede');
r = tur({ accion: 'panel_bot', texto: 'ayuda' }).resp; ok(r.ok && r.txt && !r.conversaciones, 'sin op contesta el asistente del panel ' + JSON.stringify(r).slice(0, 200));
ok(tur({ accion: 'panel_bot', op: 'ver' }, 'mal').resp.ok === false, 'clave mala turnos');
const tq = ctx.tuDespachar_({ parameter: { l: 'estudio', vista: 'salon', k: 'DUENO12345' } }, {}); const html = (tq && (tq.html || (tq.resp && tq.resp.html))) || JSON.stringify(tq).slice(0,300); if (!/CB_ACC/.test(html)) console.log(String(html).slice(0,300)); ok(/CB_ACC="panel_bot"/.test(html), 'panel de turnos trae el botón');
// Salud y mes
ok(bot({ accion: 'bot_salud' }).ok && bot({ accion: 'bot_salud' }).pausados.indexOf('estudio') >= 0, 'bot_salud');
ok(bot({ accion: 'bot_salud', clave: 'x' }, ) && JSON.parse(ctx.botInterceptar_({ parameter: { clave: 'otra' } }, { accion: 'bot_salud' })._txt).ok === false, 'bot_salud pide clave');
mails = []; props.RESUMEN_MODO = ''; ctx.cbReportesDelMes(); ok(mails.length === 1 && /2 locales/.test(mails[0].subject), 'reporte mensual junto en prueba ' + (mails[0] || {}).subject);
props.RESUMEN_MODO = 'real'; mails = []; ctx.cbReportesDelMes(); ok(mails.length === 1 && mails[0].to === 'dueno@ejemplo.com', 'reporte real solo a quien tiene mail');
// Olvidar contactos viejos
const sh = RES.getSheetByName('Bot_Actividad'); sh.getRange(4, 2).setValue('01/01/2020 10:00'); ok(ctx.cbOlvidar_(RES) === 1 && act(RES)[0].Contacto === '' && act(RES)[0].Mensajes, 'borra contacto viejo');
// Panel resto: inyección
const hp = ctx.cbPanelResto_('<html><body><nav><button data-t="ajustes">A</button></nav><script>x</script></body></html>', { ok: true, vista: 'salon' }, {});
ok(/CB_ACC="salon_bot"/.test(hp) && /cbCancelar_/.test(hp) && hp.indexOf('</body>') === hp.lastIndexOf('</body>'), 'inyección resto');
ok(ctx.cbPanelResto_('<body></body>', { ok: true, vista: 'cocina' }, {}) === '<body></body>', 'cocina sin botón');
console.log('OK ' + n + ' pruebas');
module.exports = { ctx, bot, panel, tur, RES, TUR, props };
