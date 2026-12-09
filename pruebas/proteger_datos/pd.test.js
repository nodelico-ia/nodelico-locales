// Pruebas de Proteger_Datos.gs con datos ficticios.
// Uso: GS=/carpeta/con/los/.gs/y/ganchos/aplicados node pruebas/proteger_datos/pd.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), crypto = require('crypto');
const G = (process.env.GS || require('path').join(__dirname, '../../apps-script/_vivo')) + '/';
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const man = fmt(new Date(Date.now() + 864e5), 'X', 'dd/MM/yyyy'), manIso = fmt(new Date(Date.now() + 864e5), 'X', 'yyyy-MM-dd');
const dias = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const TUR = libro('T1', {
  'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','Estudio Prueba',''],['codigo_panel','','DUENO12345',''],['tipo_negocio','','Peluquería',''],['mod_turnos','','Sí','']]),
  Profesionales: H('P', ['Profesional','Especialidad'].concat(dias, ['Activo']), [['Ana','Color'].concat(dias.map(_ => '09-21'), ['Sí'])]),
  Servicios: H('S', ['Categoría','Servicio','Descripción','Duración (min)','Precio','Precio desde','Disponible','Online','Profesionales'], [['Corte','Corte','','30','12000','No','Sí','Sí','Todos']]),
  Turnos: H('T', ['Comercio_ID','ID','Fecha','Hora','Duración (min)','Servicio','Profesional','Nombre','WhatsApp','Precio','Estado','Origen','Notas'], []),
  Clientes: H('C', ['Comercio_ID','WhatsApp','Nombre','Consentimiento','Baja'], []), Opiniones: H('O', ['ID'], []), Fechas_Especiales: H('F', ['Fecha','Desde','Hasta','Profesional','Motivo'], []), Lista_Espera: H('E', ['ID'], [])
});
const RES = libro('R1', {
  'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','La Esquina Prueba',''],['codigo_salon','','SALON123',''],['mod_reservas','','Sí',''],['reserva_duracion_min','','90','']]),
  Espacios: H('E', ['Sector','Capacidad','Se reserva'], [['Salón','10','Sí'],['Vereda','6','No']]),
  Reservas: H('R', ['Comercio_ID','ID','Fecha','Hora','Nombre','WhatsApp','Personas','Sector','Ocasión','Estado','Recordatorio','Origen','Notas'], [['C1','R-1', man,'21:00','Caro Prueba','5491199990033','8','','','Confirmada','','WhatsApp','']]),
  Horarios: H('H', ['Día','Abre','Mediodía desde','Mediodía hasta','Noche desde','Noche hasta'], dias.map(d => [d,'Sí','12:00','15:00','20:00','23:59'])),
  Menú: H('M', ['Plato','Precio','Disponible'], []), Pedidos: H('P', ['ID'], []), Mesas: H('M', ['ID'], []), Opiniones: H('O', ['ID'], []), Clientes: H('Cl', ['WhatsApp','Nombre'], [])
});
const LOC = libro('LOC', { Locales: H('L', ['Slug','Planilla','Rubro','Activo','Comercio_ID'], [['estudio','T1','Turnos','Sí','C2'], ['la-esquina','R1','Restaurante','Sí','C1']]) });
const props = { LOCALES_ID: 'LOC', PUB_URL: 'https://local.nodelico.com/' };
const ctx = crear(['Pagina_Local.gs','Alta.gs','Extras.gs','Panel_Pro.gs','Resto_Plus.gs','Turnos_Local.gs','Temas.gs','Categorias.gs','Belleza.gs','Caja_Turnos.gs','MiLocal_Ideas.gs','Extras_Turnos.gs','Clases.gs','Canchas.gs','Bot.gs','Proteger_Datos.gs'].map(f => G + f), { T1: TUR, R1: RES, LOC }, props);
ctx.nlAvisar_ = () => {};
ctx.Utilities.computeDigest = (a, s) => [...crypto.createHash('md5').update(String(s)).digest()];
ctx.Utilities.base64EncodeWebSafe = b => Buffer.from(b).toString('base64url');
ctx.Utilities.DigestAlgorithm = { MD5: 'md5' };
// Registro de candados: cada escritura tiene que quedar guardada (flush) antes de soltar el candado.
const log = [];
ctx.LockService.getScriptLock = () => ({ waitLock() { log.push('lock'); }, tryLock() { log.push('lock'); return true; }, releaseLock() { log.push('release'); } });
ctx.SpreadsheetApp.flush = () => log.push('flush');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const T = { slug: 'estudio', sheet: 'T1', cid: 'C2' };
const tu = b => ctx.tuManejar_({}, b, T).resp;
const turnos = () => ctx.nlLeer_(TUR, 'Turnos').filter(r => r.ID && !/cancel/i.test(r.Estado));

// 1. Página: dos personas piden el mismo horario; gana una sola.
const pedido = (nom, wa) => ({ accion: 'tu_reservar', servicio: 'Corte', profesional: 'Ana', fecha: manIso, hora: '15:00', nombre: nom, whatsapp: wa });
const a = tu(pedido('Lola Prueba', '5491100000001')), b = tu(pedido('Memo Prueba', '5491100000002'));
ok(a.ok, 'la primera reserva entra'); ok(!b.ok && b.ocupado, 'la segunda no entra'); ok(/se acaba de ocupar/.test(b.error), 'mensaje "se acaba de ocupar"');
ok(turnos().length === 1, 'queda un solo turno');
const i0 = log.lastIndexOf('release'); ok(log[i0 - 1] === 'flush', 'guarda (flush) antes de soltar el candado');

// 2. Bot de WhatsApp: mismo camino, mismo resultado.
const bot = ctx.botTurno_({ slug: 'estudio', sheet: 'T1', cid: 'C2' }, { servicio: 'Corte', profesional: 'Ana', fecha: manIso, hora: '15:00', nombre: 'Nico Prueba', whatsapp: '5491100000003' });
ok(!bot.ok && /se acaba de ocupar/i.test(bot.error || bot.mensaje || JSON.stringify(bot)), 'el bot también recibe "se acaba de ocupar"');
ok(turnos().length === 1, 'sigue un solo turno');

// 3. Panel: avisa que está ocupado; si el dueño toca Guardar otra vez, lo da igual.
const pn = { accion: 'panel_nuevo', k: 'DUENO12345', servicio: 'Corte', profesional: 'Ana', fecha: manIso, hora: '15:15', nombre: 'Oli Prueba', whatsapp: '' };
const p1 = tu(pn); ok(!p1.ok && p1.ocupado && /Guardar otra vez/.test(p1.error), 'panel avisa el choque: ' + p1.error);
ok(/15:00 Lola Prueba/.test(p1.error), 'dice con quién se pisa');
ok(turnos().length === 1, 'el aviso no escribe nada');
const p2 = tu(pn); ok(p2.ok, 'segundo Guardar: lo da igual'); ok(turnos().length === 2, 'ahora hay dos');
const p3 = tu(Object.assign({}, pn, { hora: '17:00', nombre: 'Pía Prueba' })); ok(p3.ok, 'horario libre en el panel: entra de una');

// 4. Restaurante, reserva cargada desde el panel: respeta la capacidad (10 lugares en Salón; Vereda no se reserva).
const salon = (nom, pers) => ctx.nlManejarSinError_({ query: {}, body: { slug: 'la-esquina', k: 'SALON123', accion: 'salon_reserva', form: { nombre: nom, fecha: man, hora: '21:30', personas: pers } } }).resp;
const reservas = () => ctx.nlLeer_(RES, 'Reservas').filter(r => r.ID);
const r1 = salon('Quique Prueba', 2); ok(r1.ok, 'entra: 8 + 2 = 10 lugares'); ok(/^R-\d{6}-\d{6}\d{2}$/.test(r1.id), 'el ID lleva dos cifras al azar: ' + r1.id);
const r2 = salon('Rita Prueba', 2); ok(!r2.ok && r2.lleno && /10 de 10/.test(r2.error), 'lleno: avisa ' + r2.error);
ok(reservas().length === 2, 'el aviso no escribe');
const r3 = salon('Rita Prueba', 2); ok(r3.ok, 'segundo Guardar: la carga igual'); ok(reservas().length === 3, 'quedan 3 reservas');

// 5. Bot de restaurante: ya respetaba la capacidad; sigue igual.
const br = ctx.botReservar_({ slug: 'la-esquina', sheet: 'R1', cid: 'C1' }, { fecha: man.slice(0, 5), hora: '21:00', personas: 2, nombre: 'Santi Prueba', whatsapp: '5491100000009' });
ok(!br.ok && br.lleno, 'bot resto: lleno ' + JSON.stringify(br));

// 6. Mensaje amable si el candado no llega a tiempo.
ctx.LockService.getScriptLock = () => ({ waitLock() { throw new Error('Lock timeout: another process was holding the lock for too long.'); }, releaseLock() {} });
let msg = ''; ctx.nlSalida_ = r => { msg = r.resp.error; return {}; }; ctx.tuLocales_ = () => ({ estudio: { sheet: 'T1', cid: 'C2' } });
ctx.tuDespachar_({ parameter: {} }, Object.assign({ slug: 'estudio' }, pedido('Tom Prueba', '5491100000010')));
ok(/mucha gente reservando/.test(msg), 'timeout del candado: ' + msg);

// 7. Backups: lista de planillas a copiar (registro + cada local, sin repetir) y limpieza de más de 8 semanas.
ok(ctx.pdIdDe_('https://docs.google.com/spreadsheets/d/1JfRL8gbBfkfqXV3XCQeyJh-4oLd0aFCJv750OL5StCg/edit') === '1JfRL8gbBfkfqXV3XCQeyJh-4oLd0aFCJv750OL5StCg', 'saca el ID de un link');
ok(ctx.pdIdDe_('T1') === '', 'ignora lo que no es un ID');
const carpetas = ['2026-09-01', '2026-10-01', fmt(new Date(), 'X', 'yyyy-MM-dd'), 'antes de restaurar'].map(nm => ({ nm, t: false, getName: () => nm, setTrashed(v) { this.t = v; } }));
let k = 0; const fake = { getFolders: () => ({ hasNext: () => k < carpetas.length, next: () => carpetas[k++] }) };
const fuera = ctx.pdLimpiarViejos_(fake);
ok(carpetas[2].t === false && carpetas[3].t === false, 'no toca la de hoy ni otras carpetas');
const lim = fmt(new Date(Date.now() - 57 * 864e5), 'X', 'yyyy-MM-dd');
ok(fuera.every(x => x < lim) && fuera.length === carpetas.slice(0, 2).filter(c => c.nm < lim).length, 'manda a la papelera solo lo de más de 8 semanas: ' + fuera);
console.log('Proteger_Datos: ' + n + ' pruebas OK');
