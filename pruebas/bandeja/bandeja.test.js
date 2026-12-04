// Pruebas de Bandeja.gs con datos ficticios. Correr: node pruebas/bandeja/bandeja.test.js
const { crear, libro } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const AS = path.join(__dirname, '../../apps-script/');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const RES = libro('R1', { 'Configuración': H('C', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['nombre_local', '', 'La Esquina Prueba', '']]), Clientes: H('Cl', ['WhatsApp', 'Nombre'], []) });
const TUR = libro('T1', { 'Configuración': H('C', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['nombre_local', '', 'Estudio Prueba', '']]), Clientes: H('Cl', ['WhatsApp', 'Nombre'], []) });
const LOC = libro('LOC', { Locales: H('L', ['Slug', 'Planilla', 'Rubro', 'Activo', 'Comercio_ID', 'WhatsApp_ID', 'Bot_activo', 'Instagram_ID'], [
  ['la-esquina', 'R1', 'Restaurante', 'Sí', 'C1', '1458827587314205', 'Sí', '17840000000000001'], ['estudio', 'T1', 'Turnos', 'Sí', 'C2', 'PRUEBA-EST', 'Sí', '']]) });
const props = { LOCALES_ID: 'LOC', BOT_CLAVE: 'clave-prueba' };
// Bot.gs del repo no trae los ganchos de Controles_Bot: se aplican en una copia
const fs = require('fs'), os = require('os'), TMP = fs.mkdtempSync(os.tmpdir() + '/bj-');
let botGs = fs.readFileSync(AS + 'Bot.gs', 'utf8');
for (const [a, x, y] of JSON.parse(fs.readFileSync(AS + 'Controles_Bot_ganchos.json', 'utf8'))) if (a === 'Bot' && !botGs.includes(y)) botGs = botGs.split(x).join(y);
fs.writeFileSync(TMP + '/Bot.gs', botGs);
const ctx = crear([__dirname + '/stubs.js', TMP + '/Bot.gs', AS + 'Controles_Bot.gs', AS + 'Bandeja.gs'], { R1: RES, T1: TUR, LOC }, props);
ctx.PropertiesService.getScriptProperties = () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props) });
ctx.ContentService = { createTextOutput: t => ({ _txt: t, setMimeType() { return this; } }), MimeType: {} };
ctx.botContextoResto_ = () => ({ local: 'La Esquina Prueba' }); ctx.botContextoTurnos_ = () => ({ local: 'Estudio Prueba' }); ctx.reAnotar_ = undefined;
ctx.EX_ACCIONES = {}; // el gancho de Controles_Bot se registra al cargar; acá llamamos a cbSalon_ directo
const bot = b => JSON.parse(ctx.botInterceptar_({ parameter: { clave: 'clave-prueba' } }, b)._txt);
const panel = b => ctx.cbSalon_(Object.assign({ slug: 'la-esquina', k: 'SALON123', accion: 'salon_bot' }, b));
const tur = b => ctx.cbManejarTurnos_({}, Object.assign({ accion: 'panel_bot' }, b), { slug: 'estudio' }, TUR, {}, {}, f => f(), { rol: 'Dueño' }).resp;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// n8n simulado: guarda lo que le piden y responde como Meta
let pedidos = [], falla = '';
ctx.UrlFetchApp.fetch = (url, o) => {
  ok(/\/webhook\/bandeja-enviar$/.test(url), 'webhook ' + url);
  const id = JSON.parse(o.payload).id; ok(/^[\w-]{30,}$/.test(id) && !/texto|549/.test(o.payload), 'por el webhook solo viaja el id');
  const t = bot({ accion: 'bot_bandeja_tomar', id }); pedidos.push(t);
  const t2 = bot({ accion: 'bot_bandeja_tomar', id }); ok(!t2.ok, 'el id sirve una sola vez');
  return { getResponseCode: () => 200, getContentText: () => JSON.stringify(falla ? { ok: false, error: falla } : { ok: true }) };
};
const filas = ss => ctx.nlLeer_(ss, 'Bot_Mensajes').map(x => Object.assign(x, { Clave: x.Clave.replace(/^'/, '') })); // en Sheets el ' no se ve

// 1. Entra un mensaje, contesta el bot (n8n anota la respuesta)
let r = bot({ accion: 'bot_local', wa_id: '1458827587314205', whatsapp: '5491199990061', texto: 'hola, tienen mesa para hoy?', nombre: 'Martina Prueba' });
ok(r.ok && r.existe && !r.pausado, 'bot_local ' + JSON.stringify(r).slice(0, 120));
r = bot({ accion: 'bot_bandeja', wa_id: '1458827587314205', whatsapp: '5491199990061', texto: 'Hola Martina! Sí, a qué hora y para cuántos?' });
ok(r.ok, 'bot_bandeja ok');
bot({ accion: 'bot_bandeja', wa_id: '1458827587314205', whatsapp: '5491199990061', texto: '' }); // vacío no se anota
let f = filas(RES); ok(f.length === 2 && f[0].De === 'Cliente' && f[1].De === 'Bot' && f[0].Clave === '5491199990061' && f[0].Canal === 'WhatsApp', 'dos filas ' + JSON.stringify(f));
// Instagram
bot({ accion: 'bot_local', wa_id: 'ig:17840000000000001', whatsapp: 'ig98765000000000071', texto: 'precio del menú ejecutivo?', nombre: 'Sofi Prueba' });
f = filas(RES); ok(f[2].Canal === 'Instagram' && f[2].Clave === '998765000000000071', 'instagram clave 9+id ' + JSON.stringify(f[2]));
// Clave inválida no anota
ok(JSON.parse(ctx.botInterceptar_({ parameter: { clave: 'mala' } }, { accion: 'bot_bandeja_tomar', id: 'x' })._txt).ok === false, 'sin clave no toma nada');

// 2. Panel: lista
r = panel({ op: 'bandeja_lista' });
ok(r.ok && r.chats.length === 2 && r.chats[0].canal === 'Instagram' && r.chats[1].nombre === 'Martina Prueba' && r.chats[1].de === 'Bot' && r.chats[1].ventana, 'lista ' + JSON.stringify(r.chats.map(c => [c.clave, c.canal, c.nombre, c.de, c.ms])));
ok(!r.prueba && r.tiene_ig, 'local real con IG');
const v = r.version; ok(panel({ op: 'bandeja_lista', version: v }).igual === true, 'sin cambios → igual');
r = panel({ op: 'bandeja_chat', clave: '5491199990061' });
ok(r.ok && r.mensajes.length === 2 && r.chat.pausado === false, 'chat ' + JSON.stringify(r).slice(0, 200));

// 3. Contestar a mano: pausa el bot 12 h y manda por n8n
r = panel({ op: 'bandeja_enviar', clave: '5491199990061', texto: 'Hola Martina, soy Carlos del local. Te guardo la mesa de la ventana!' });
ok(r.ok, 'enviar ' + JSON.stringify(r));
ok(pedidos[0].ok && pedidos[0].canal === 'whatsapp' && pedidos[0].wa_id === '1458827587314205' && pedidos[0].from === '5491199990061' && /Carlos/.test(pedidos[0].texto), 'n8n recibe lo justo ' + JSON.stringify(pedidos[0]));
ok(ctx.botPausa_('la-esquina', '5491199990061') > Date.now() + 11 * 3600e3, 'bot en pausa 12 h');
f = filas(RES); ok(f[3].De === 'Local' && f[3].Estado === 'Enviado', 'anotado como Local ' + JSON.stringify(f[3]));
ok(ctx.nlLeer_(RES, 'Bot_Actividad').find(x => x.Clave.replace(/^'/, '') === '5491199990061').Atendió === 'Pasó a una persona', 'Bot_Actividad marca persona');
ok(panel({ op: 'bandeja_lista', version: v }).igual !== true, 'cambió la versión');
// el cliente contesta: bot_local dice pausado → n8n no responde; queda "te espera"
r = bot({ accion: 'bot_local', wa_id: '1458827587314205', whatsapp: '5491199990061', texto: 'genial, gracias!' });
ok(r.pausado === true, 'bot callado');
r = panel({ op: 'bandeja_lista' }); let c = r.chats.find(x => x.clave === '5491199990061');
ok(c.pausado && c.espera && r.esperan === 1, 'te espera ' + JSON.stringify(c));
// Devolver al bot
ok(panel({ op: 'bandeja_soltar', clave: '5491199990061' }).ok && !ctx.botPausa_('la-esquina', '5491199990061'), 'devolver al bot');
ok(panel({ op: 'bandeja_tomar', clave: '5491199990061' }).ok && ctx.botPausa_('la-esquina', '5491199990061') > 0, 'atender yo');

// 4. Errores
falla = 'Graph 131047: re-engagement';
r = panel({ op: 'bandeja_enviar', clave: '5491199990061', texto: 'otra' });
ok(!r.ok && /No salió/.test(r.error), 'error de Meta ' + JSON.stringify(r)); falla = '';
ok(filas(RES).slice(-1)[0].Estado === 'No salió', 'anota que no salió');
ok(!panel({ op: 'bandeja_enviar', clave: '5491199990061', texto: '  ' }).ok, 'vacío');
ok(!panel({ op: 'bandeja_enviar', clave: '5491100000000', texto: 'hola' }).ok, 'charla inexistente');
ok(!panel({ op: 'bandeja_enviar', clave: '5491199990061', texto: 'x'.repeat(1600) }).ok, 'muy largo');
// ventana de 24 h vencida
const sh = RES.getSheetByName('Bot_Mensajes'); const viejo = Date.now() - 25 * 3600e3;
sh.appendRow(['', "'5491199990099", 'WhatsApp', 'Cliente', 'hola de ayer', '', viejo]);
r = panel({ op: 'bandeja_enviar', clave: '5491199990099', texto: 'perdón la demora' });
ok(!r.ok && r.ventana, 'ventana 24 h ' + JSON.stringify(r));
ok(panel({ op: 'bandeja_lista' }).chats.find(x => x.clave === '5491199990099').ventana === false, 'lista marca ventana cerrada');
// BAJA
bot({ accion: 'bot_local', wa_id: '1458827587314205', whatsapp: '5491199990062', texto: 'BAJA' });
r = panel({ op: 'bandeja_enviar', clave: '5491199990062', texto: 'hola' }); ok(!r.ok && /baja/.test(r.error), 'baja ' + JSON.stringify(r));
ok(!panel({ op: 'bandeja_soltar', clave: '5491199990062' }).ok, 'no se puede devolver al bot a alguien con baja');
// Instagram por el panel
const antes = pedidos.length;
r = panel({ op: 'bandeja_enviar', clave: '998765000000000071', texto: 'Sofi, el ejecutivo está $9.500' });
ok(r.ok && pedidos[antes].canal === 'instagram' && pedidos[antes].from === 'ig98765000000000071' && pedidos[antes].wa_id === 'ig:17840000000000001', 'IG ' + JSON.stringify(pedidos[antes]));
// Mozo/cocina no
ctx.PP_ROL = { rol: 'Mozo' }; ok(!panel({ op: 'bandeja_lista' }).ok, 'mozo no'); ctx.PP_ROL = null;

// 5. Turnos (local de prueba: no manda nada)
bot({ accion: 'bot_local', wa_id: 'PRUEBA-EST', whatsapp: '5491199990063', texto: 'tenés turno mañana?', nombre: 'Lucía Prueba' });
r = tur({ op: 'bandeja_lista' }); ok(r.ok && r.prueba && r.chats.length === 1, 'turnos lista ' + JSON.stringify(r).slice(0, 200));
const n0 = pedidos.length;
r = tur({ op: 'bandeja_enviar', clave: '5491199990063', texto: 'Hola Lucía! mañana 10:30 tengo libre' });
ok(r.ok && r.prueba && pedidos.length === n0, 'prueba no manda');
ok(filas(TUR).slice(-1)[0].Estado === 'Prueba (no se envió)', 'anota prueba');
ok(ctx.cbManejarTurnos_({}, { accion: 'panel_bot', op: 'bandeja_lista' }, { slug: 'estudio' }, TUR, {}, {}, f => f(), { rol: 'Profesional' }).resp.ok === false, 'profesional no');

// 6. Limpieza a los 35 días
sh.deleteRows = (a, k) => sh.v.splice(a - 1, k);
sh.v.splice(3, 0, ['', "'5491199990001", 'WhatsApp', 'Cliente', 'muy viejo', '', Date.now() - 40 * 864e5]);
const tot = filas(RES).length; ok(ctx.bjLimpiar_(RES) === 1 && filas(RES).length === tot - 1, 'limpia lo viejo');

// 7. Panel: se inyecta el botón y no rompe los controles
const html = ctx.cbPanelResto_('<html><body><nav></nav></body></html>', { ok: true, vista: 'salon' }, {});
ok(/bjAbrir/.test(html) && /Mensajes/.test(html) && /PP_ROL/.test(html), 'resto inyecta');
ok(/bjAbrir/.test(ctx.cbPanelTurnos_({}, {}, '')), 'turnos inyecta');
console.log('Bandeja: ' + n + ' OK');
module.exports = { ctx, panel, tur, bot, RES, TUR };
