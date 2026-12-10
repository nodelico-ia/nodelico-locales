// Pruebas de Calendario.gs con planillas y un Google Calendar ficticios: node pruebas/calendario/gc.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path'), crypto = require('crypto');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const sumar = (iso, n) => { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); };
const d2 = sumar(hoy, 2), d5 = sumar(hoy, 5);
const TUR = ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'];
const T1 = libro('T1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Estudio Prueba'], ['codigo_panel', '', 'DUENO1']]),
  Turnos: H('T', TUR, [
    ['X', 'T-1', 'mié ' + dmy(d2), '10:00', '60', 'Corte', 'Ana', 'Lola Prueba', '5491100000001', '$ 1.000', 'Confirmado', 'Página', ''],
    ['X', 'T-2', dmy(d2), '11:00', '45', 'Color', 'Ana', 'Memo Prueba', '', '', 'Seña pendiente', 'WhatsApp', ''],
    ['X', 'T-3', dmy(d2), '12:00', '30', 'Corte', 'Beto', 'Nico Prueba', '', '', 'Cancelado', 'Panel', ''],
    ['X', 'T-4', dmy(sumar(hoy, -30)), '12:00', '30', 'Corte', 'Beto', 'Viejo Prueba', '', '', 'Confirmado', 'Panel', ''],
    ['X', 'T-5', dmy(sumar(hoy, 400)), '12:00', '30', 'Corte', 'Beto', 'Lejos Prueba', '', '', 'Confirmado', 'Panel', '']])
});
const R1 = libro('R1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'La Esquina Prueba'], ['codigo_salon', '', 'SALON1'], ['reserva_duracion_min', '', '120']]),
  Reservas: H('R', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Nombre', 'WhatsApp', 'Personas', 'Sector', 'Ocasión', 'Estado', 'Recordatorio', 'Origen', 'Notas'], [
    ['C', 'R-1', dmy(d5), '21:00', 'Caro Prueba', '5491199990033', '4', 'Terraza', 'Cumpleaños', 'Confirmada', '', 'WhatsApp', 'Traen torta'],
    ['C', 'R-2', dmy(d5), '22:00', 'Rita Prueba', '', '2', '', '', 'Cancelada', '', 'Panel', '']])
});
const C1 = libro('C1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Estudio Lumbre Prueba']]),
  Clases: H('Cl', ['Clase', 'Día', 'Hora', 'Duración (min)', 'Profesor/a', 'Cupo', 'Sala', 'Nivel', 'Precio', 'Descripción', 'Activa'], [['Yoga suave', 'Lunes a domingo', '18:00', '75', 'Inés', '12', 'Sala 1', '', '', '', 'TRUE']]),
  Inscripciones: H('I', ['ID', 'Fecha', 'Hora', 'Clase', 'Profesor/a', 'Nombre', 'WhatsApp', 'Estado'], [
    ['I-1', dmy(d2), '18:00', 'Yoga suave', 'Inés', 'Paula Prueba', '1', 'Anotado'], ['I-2', dmy(d2), '18:00', 'Yoga suave', 'Inés', 'Ramiro Prueba', '2', 'Anotado'],
    ['I-3', dmy(d2), '18:00', 'Yoga suave', 'Inés', 'Sofi Prueba', '3', 'Cancelado'], ['I-4', dmy(d2), '18:00', 'Yoga suave', 'Inés', 'Tomi Prueba', '4', 'Lista de espera']])
});
const LOC = libro('LOC', { Locales: H('L', ['Slug', 'Nombre', 'Planilla', 'Rubro', 'Activo', 'Email'], [
  ['estudio', 'Estudio Prueba', 'T1', 'Turnos', 'Sí', 'dueno@ejemplo.com'], ['la-esquina', 'La Esquina Prueba', 'R1', 'Restaurante', 'Sí', ''],
  ['lumbre', 'Lumbre', 'C1', 'Turnos', 'Sí', ''], ['apagado', 'Apagado', 'T1', 'Turnos', 'No', '']]) });
const props = { LOCALES_ID: 'LOC' };
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Clases.gs'), R('apps-script/Calendario.gs')], { T1, R1, C1, LOC }, props);

// Google Calendar ficticio
const cals = {}; let nCal = 0;
function evento(cal, t, a, b, o) {
  const ev = { t, a, b, d: (o && o.description) || '', tags: {}, color: '', borrado: false,
    getTag: k => ev.tags[k] || null, setTag: (k, v) => { ev.tags[k] = v; }, getTitle: () => ev.t, setTitle: x => { ev.t = x; },
    getDescription: () => ev.d, setDescription: x => { ev.d = x; }, getStartTime: () => ev.a, getEndTime: () => ev.b, setTime: (x, y) => { ev.a = x; ev.b = y; },
    getColor: () => ev.color, setColor: c => { ev.color = c; }, removeAllReminders() {}, deleteEvent: () => { ev.borrado = true; cal.evs = cal.evs.filter(x => x !== ev); } };
  cal.evs.push(ev); return ev;
}
ctx.CalendarApp = {
  Color: { TURQOISE: '#1' },
  createCalendar: (nombre, o) => { const id = 'cal' + (++nCal) + '@group.calendar.google.com'; const cal = { id, nombre, o, evs: [], getId: () => id, setSelected() {} };
    cal.createEvent = (t, a, b, oo) => evento(cal, t, a, b, oo); cal.getEvents = (a, b) => cal.evs.filter(e => e.a >= a && e.a < b); cals[id] = cal; return cal; },
  getCalendarById: id => cals[id] || null
};
ctx.Utilities.computeDigest = (a, s) => [...crypto.createHash('md5').update(String(s)).digest()];
ctx.Utilities.base64EncodeWebSafe = b => Buffer.from(b).toString('base64url');
ctx.Utilities.base64Encode = s => Buffer.from(String(s)).toString('base64');
ctx.Utilities.DigestAlgorithm = { MD5: 'md5' }; ctx.Utilities.Charset = { UTF_8: 'utf8' };
ctx.Utilities.parseDate = (s, tz, f) => new Date(s.replace(' ', 'T') + ':00-03:00');
ctx.nlProp_ = k => props[k];
T1.getSpreadsheetTimeZone = R1.getSpreadsheetTimeZone = C1.getSpreadsheetTimeZone = () => 'America/Argentina/Buenos_Aires';
const acl = []; ctx.Calendar = { Acl: { insert: (r, id, o) => acl.push([r.scope.value, id, r.role, o.sendNotifications]), remove: (id, q) => acl.push(['-' + q, id]) } };
ctx.exLocal_ = b => b.k === 'SALON1' ? { slug: 'la-esquina', ss: R1 } : { error: 'El link del panel no es válido.' };

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// Las pruebas de 1 a 10 miran la vuelta completa; la vuelta por aviso se prueba en 11.
const sincAviso = ctx.gcSincronizar;
ctx.gcSincronizar = () => { delete props.GC_ULTIMA_COMPLETA; return sincAviso(); };
const calDe = slug => cals[JSON.parse(props['GC_E_' + slug]).cal];
const vivos = slug => calDe(slug).evs;

// 1. Primera corrida: crea un calendario por local y los eventos que corresponden.
let r = ctx.gcSincronizar();
ok(r.locales === 3 && !r.errores.length, 'sincroniza los 3 locales activos ' + JSON.stringify(r));
ok(Object.keys(cals).length === 3, 'un calendario por local');
ok(calDe('estudio').nombre === 'Turnos · Estudio Prueba', 'nombre del calendario: ' + calDe('estudio').nombre);
let ev = vivos('estudio');
ok(ev.length === 2, 'turnos: entran T-1 y T-2; cancelado, viejo y lejano no (' + ev.map(e => e.tags.nid) + ')');
const t1 = ev.find(e => e.tags.nid === 't:T-1');
ok(t1.t === 'Lola Prueba · Corte (Ana)', 'título del turno: ' + t1.t);
ok(t1.a.toISOString() === new Date(d2 + 'T10:00:00-03:00').toISOString() && (t1.b - t1.a) === 3600e3, 'hora y duración correctas');
ok(/wa\.me\/5491100000001/.test(t1.d) && /Precio: \$ 1\.000/.test(t1.d), 'descripción con WhatsApp y precio');
const t2 = ev.find(e => e.tags.nid === 't:T-2');
ok(/^⏳ /.test(t2.t) && t2.color === '5', 'seña pendiente: reloj y amarillo');
const res = vivos('la-esquina');
ok(res.length === 1 && res[0].t === 'Reserva 4 pers. · Caro Prueba (Terraza)', 'reserva: ' + (res[0] && res[0].t));
ok(res[0].b - res[0].a === 120 * 60e3, 'reserva dura reserva_duracion_min (120)');
const cl = vivos('lumbre');
ok(cl.length === 1 && cl[0].t === 'Yoga suave · 2/12 anotados (Inés)', 'clase agrupada: ' + (cl[0] && cl[0].t));
ok(/Paula Prueba/.test(cl[0].d) && /Ramiro Prueba/.test(cl[0].d) && !/Sofi/.test(cl[0].d) && !/Tomi/.test(cl[0].d), 'lista de anotados sin cancelados ni espera');
ok(cl[0].b - cl[0].a === 75 * 60e3, 'duración de la clase desde la grilla');

// 2. Sin cambios: no toca nada.
const antes = JSON.stringify(vivos('estudio').map(e => [e.t, e.a]));
r = ctx.gcSincronizar(); ok(r.cambios === 0, 'segunda corrida sin cambios: 0 cambios');

// 3. Cambios: reprogramar, cancelar, nuevo, y un evento que agregó el dueño a mano.
const filaT = id => T1.getSheetByName('Turnos').v.find(x => x[1] === id);
filaT('T-1')[3] = '15:30'; filaT('T-2')[10] = 'Cancelado';
T1.getSheetByName('Turnos').v.push(['X', 'T-6', dmy(d5), '09:00', '30', 'Barba', 'Beto', 'Oli Prueba', '', '', 'Confirmado', 'Bot', '']);
calDe('estudio').createEvent('Dentista (personal)', new Date(d2 + 'T08:00:00-03:00'), new Date(d2 + 'T09:00:00-03:00'), {});
r = ctx.gcSincronizar();
ev = vivos('estudio');
ok(ev.find(e => e.tags.nid === 't:T-1').a.toISOString() === new Date(d2 + 'T15:30:00-03:00').toISOString(), 'cambio de hora: el evento se mueve');
ok(!ev.find(e => e.tags.nid === 't:T-2'), 'cancelado: el evento se borra');
ok(ev.find(e => e.tags.nid === 't:T-6'), 'turno nuevo: evento nuevo');
ok(ev.find(e => e.t === 'Dentista (personal)'), 'el evento del dueño queda');
ok(r.cambios === 3, '3 cambios: ' + r.cambios);
filaT('T-6')[10] = 'Llegó'; ctx.gcSincronizar();
ok(/^✓ /.test(vivos('estudio').find(e => e.tags.nid === 't:T-6').t) && vivos('estudio').find(e => e.tags.nid === 't:T-6').color === '10', 'llegó: tilde y verde');

// 4. Si alguien edita el evento a mano, vuelve a como dice el panel (cuando cambia el turno o al forzar).
vivos('estudio').find(e => e.tags.nid === 't:T-1').t = 'cualquier cosa';
ctx.gcSincronizarLocal('estudio');
ok(vivos('estudio').find(e => e.tags.nid === 't:T-1').t === 'cualquier cosa', 'con la misma huella no reescribe (solo mira la etiqueta h)');
vivos('estudio').find(e => e.tags.nid === 't:T-1').tags.h = 'x'; ctx.gcSincronizarLocal('estudio');
ok(vivos('estudio').find(e => e.tags.nid === 't:T-1').t === 'Lola Prueba · Corte (Ana)', 'con la etiqueta distinta, lo corrige');

// 5. Duplicados por un corte a mitad de camino: se borran.
const c = calDe('estudio'), dup = c.createEvent('dup', new Date(d2 + 'T15:30:00-03:00'), new Date(d2 + 'T16:30:00-03:00'), {}); dup.setTag('nid', 't:T-1');
ctx.gcSincronizarLocal('estudio');
ok(vivos('estudio').filter(e => e.tags.nid === 't:T-1').length === 1, 'duplicado borrado');

// 6. Compartir con el dueño desde el panel (turnos) y desde el panel del restaurante.
let p = ctx.gcPanelTurnos_({ op: 'conectar', email: 'Dueno@Ejemplo.com ' }, { slug: 'estudio' });
ok(p.ok && acl.length === 1 && acl[0][0] === 'dueno@ejemplo.com' && acl[0][2] === 'reader' && acl[0][3] === true, 'comparte solo lectura y Google avisa: ' + JSON.stringify(acl));
ok(/^https:\/\/calendar\.google\.com\/calendar\/u\/0\/r\?cid=/.test(p.link), 'link para abrirlo');
p = ctx.gcPanelTurnos_({ op: 'conectar', email: 'dueno@ejemplo.com' }, { slug: 'estudio' }); ok(p.ok && p.ya && acl.length === 1, 'el mismo mail no se comparte dos veces');
p = ctx.gcPanelTurnos_({ op: 'conectar', email: 'no-es-mail' }, { slug: 'estudio' }); ok(!p.ok, 'mail inválido: ' + p.error);
p = ctx.gcPanelTurnos_({ op: 'ver' }, { slug: 'estudio' }); ok(p.ok && p.mails[0] === 'dueno@ejemplo.com' && p.n === 2, 'ver: mails y cantidad ' + JSON.stringify(p));
p = ctx.gcPanelTurnos_({ op: 'quitar', email: 'dueno@ejemplo.com' }, { slug: 'estudio' }); ok(p.ok && !p.mails.length && acl[1][0] === '-user:dueno@ejemplo.com', 'quitar');
ok(!ctx.gcResto_({ k: 'MAL', op: 'ver' }).ok, 'resto: link inválido no entra');
p = ctx.gcResto_({ k: 'SALON1', op: 'conectar', email: 'resto@ejemplo.com' }); ok(p.ok && acl[2][1] === calDe('la-esquina').id, 'resto: comparte su propio calendario');
const sinApi = ctx.Calendar; ctx.Calendar = undefined;
p = ctx.gcPanelTurnos_({ op: 'conectar', email: 'otro@ejemplo.com' }, { slug: 'estudio' }); ok(!p.ok && /Google Calendar API/.test(p.error), 'sin servicio avanzado: avisa claro');
ctx.Calendar = sinApi;

// 7. Un local que falla no frena a los demás.
const t = T1.getSheetByName('Turnos'); T1.getSheetByName = n0 => { if (n0 === 'Turnos') throw new Error('planilla rota'); return n0 === 'Configuración' ? T1._h[n0] : null; };
r = ctx.gcSincronizar(); ok(r.errores.length === 1 && r.locales === 2, 'un error no frena: ' + JSON.stringify(r));
ok(/planilla rota/.test(JSON.parse(props.GC_E_estudio).error), 'el error queda en el estado');
T1.getSheetByName = n0 => T1._h[n0] || null; r = ctx.gcSincronizar(); ok(!r.errores.length && !JSON.parse(props.GC_E_estudio).error, 'cuando se arregla, sigue solo');

// 8. Interfaz: el JS del navegador se arma (sintaxis válida).
new Function(ctx.gcUi_('turnos').replace(/^<script>|<\/script>$/g, '')); ok(true, 'JS del panel compila');
ok(ctx.gcPanelResto_('<html><body></body></html>', { ok: true }, {}).indexOf("('resto')") > 0 || ctx.gcPanelResto_('<html><body></body></html>', { ok: true }, {}).indexOf('("resto")') > 0, 'resto: se inyecta la tarjeta');

// 9. Velocidad: si la planilla no cambió (misma fecha de modificación, mismo día), no se abre.
{
  const sa = ctx.SpreadsheetApp.openById, abiertas = []; let mod = 1700000000000;
  ctx.DriveApp = { getFileById: () => ({ getLastUpdated: () => new Date(mod) }) };
  ctx.SpreadsheetApp.openById = id => { abiertas.push(id); return sa(id); };
  ctx.gcSincronizar(); const n1 = abiertas.length;
  abiertas.length = 0; r = ctx.gcSincronizar();
  ok(abiertas.filter(x => x !== props.LOCALES_ID).length === 0 && !r.errores.length, 'sin cambios en la planilla: no la abre (' + abiertas.join(',') + ')');
  mod += 60000; abiertas.length = 0; ctx.gcSincronizar();
  ok(abiertas.filter(x => x !== props.LOCALES_ID).length === n1 - 1 || abiertas.length > 1, 'cambió la planilla: la vuelve a leer');
  ctx.SpreadsheetApp.openById = sa;
}

// 9b. Local sin turnos ni calendario (demos, locales nuevos): tampoco se abre en cada vuelta si la planilla no cambió (10/12).
{
  const sa = ctx.SpreadsheetApp.openById, abiertas = [];
  const V = libro('V0', { 'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Vacío Prueba']]), Turnos: H('T', TUR, []) });
  V.getSpreadsheetTimeZone = () => 'America/Argentina/Buenos_Aires';
  ctx.DriveApp = { getFileById: () => ({ getLastUpdated: () => new Date(1700000000000) }) };
  ctx.SpreadsheetApp.openById = id => { abiertas.push(id); return id === 'V0' ? V : sa(id); };
  LOC.getSheetByName('Locales').v.push(['vacio-prueba', 'Vacío Prueba', 'V0', 'Turnos', 'Sí', '']);
  ctx.gcSincronizar(); ok(abiertas.includes('V0') && JSON.parse(props['GC_E_vacio-prueba']).vacio, 'local vacío: la primera vez se lee y queda marcado');
  abiertas.length = 0; ctx.gcSincronizar(); ok(!abiertas.includes('V0'), 'local vacío sin cambios: no se abre (' + abiertas.join(',') + ')');
  ok(!Object.values(cals).some(c => /Vacío Prueba/.test(c.nombre || '')), 'no se le crea calendario');
  LOC.getSheetByName('Locales').v.pop(); ctx.SpreadsheetApp.openById = sa;
}

// 10. Cada profesional con mail recibe su propio calendario con solo sus turnos (10/12).
{
  const PRO = ['Profesional', 'Especialidad', 'Lunes', 'Activo'];
  const T2 = libro('T2', {
    'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Salvia Prueba']]),
    Profesionales: H('P', PRO, [['Ana', 'Uñas', '10-18', 'TRUE'], ['Beto', 'Cejas', '10-18', 'TRUE']]),
    Turnos: H('T', TUR, [
      ['X', 'E-1', dmy(d2), '10:00', '60', 'Kapping', 'Ana', 'Lola Prueba', '5491100000001', '', 'Confirmado', 'Página', ''],
      ['X', 'E-2', dmy(d2), '11:00', '30', 'Perfilado', 'Beto', 'Memo Prueba', '', '', 'Confirmado', 'Bot', ''],
      ['X', 'E-3', dmy(d5), '12:00', '30', 'Esculpidas', 'ana', 'Nina Prueba', '', '', 'Seña pendiente', 'Bot', '']])
  });
  T2.getSpreadsheetTimeZone = () => 'America/Argentina/Buenos_Aires';
  ctx.SpreadsheetApp.openById = (o => id => id === 'T2' ? T2 : o(id))(ctx.SpreadsheetApp.openById);
  LOC.getSheetByName('Locales').v.push(['equipo', 'Salvia Prueba', 'T2', 'Turnos', 'Sí', '']);
  Object.values(cals).forEach(c => { c.setName = x => { c.nombre = x; }; });
  const crear0 = ctx.CalendarApp.createCalendar;
  ctx.CalendarApp.createCalendar = (nm, o) => { const c = crear0(nm, o); c.setName = x => { c.nombre = x; }; c.deleteCalendar = () => { delete cals[c.id]; }; return c; };
  const est = () => JSON.parse(props.GC_E_equipo);
  let modN = 1800000000000; ctx.DriveApp = { getFileById: () => ({ getLastUpdated: () => new Date(modN += 1000) }) }; // cada vuelta: planilla cambiada
  acl.length = 0;

  // Sin mails: solo el calendario del local.
  ctx.gcSincronizarLocal('equipo');
  ok(!Object.keys(est().p || {}).length && !acl.length, 'sin mails no se arma nada por persona');

  // Mail desde la pestaña Calendario: se agrega la columna Mail y se comparte en el momento.
  let q = ctx.gcPanelTurnos_({ op: 'profe', nombre: 'Ana', email: ' Ana@Ejemplo.com', equipo: 1 }, { slug: 'equipo' });
  ok(q.ok && T2.getSheetByName('Profesionales').v[2].indexOf('Mail') >= 0, 'columna Mail creada ' + JSON.stringify(q.error || ''));
  const pa = est().p.ana; ok(pa && pa.mail === 'ana@ejemplo.com' && cals[pa.cal], 'Ana tiene su calendario');
  ok(cals[pa.cal].nombre === 'Turnos · Ana · Salvia Prueba', 'nombre: ' + cals[pa.cal].nombre);
  ok(acl.length === 1 && acl[0][0] === 'ana@ejemplo.com' && acl[0][1] === pa.cal && acl[0][2] === 'reader' && acl[0][3] === true, 'se le comparte solo lectura con aviso de Google ' + JSON.stringify(acl));
  let evA = cals[pa.cal].evs;
  ok(evA.length === 2 && evA.every(e => /^t:E-[13]$/.test(e.tags.nid)), 'solo sus turnos (E-1 y E-3, sin importar mayúsculas): ' + evA.map(e => e.tags.nid));
  ok(evA.find(e => e.tags.nid === 't:E-1').t === 'Lola Prueba · Kapping' && /^⏳ /.test(evA.find(e => e.tags.nid === 't:E-3').t), 'título sin su nombre y con estado');
  ok(calDe('equipo').evs.length === 3, 'el calendario del dueño sigue con todos');
  ok(q.equipo.length === 2 && q.equipo[0].listo && q.equipo[0].n === 2 && !q.equipo[1].mail, 'equipo para el panel: ' + JSON.stringify(q.equipo));
  q = ctx.gcPanelTurnos_({ op: 'profe', nombre: 'Ana', email: 'mal', equipo: 1 }, { slug: 'equipo' }); ok(!q.ok, 'mail inválido no se guarda');
  q = ctx.gcPanelTurnos_({ op: 'profe', nombre: 'Nadie', email: 'x@ejemplo.com' }, { slug: 'equipo' }); ok(!q.ok, 'persona que no existe: ' + q.error);

  // Sin cambios: no comparte de nuevo. Turno nuevo de Ana: aparece en los dos calendarios.
  ctx.gcSincronizarLocal('equipo'); ok(acl.length === 1, 'no comparte dos veces');
  T2.getSheetByName('Turnos').v.push(['X', 'E-4', dmy(d5), '15:00', '30', 'Kapping', 'Ana', 'Oli Prueba', '', '', 'Confirmado', 'Bot', '']);
  ctx.gcSincronizar();
  ok(cals[pa.cal].evs.some(e => e.tags.nid === 't:E-4') && calDe('equipo').evs.some(e => e.tags.nid === 't:E-4'), 'turno nuevo en su calendario y en el del dueño');
  // Lo pasan a Beto: sale del de Ana.
  T2.getSheetByName('Turnos').v.find(x => x[1] === 'E-4')[6] = 'Beto'; ctx.gcSincronizar();
  ok(!cals[pa.cal].evs.some(e => e.tags.nid === 't:E-4'), 'turno pasado a otra persona: sale de su calendario');

  // Mail desde la planilla/Horarios para Beto: lo toma la sincronización automática.
  const filaP = nm => T2.getSheetByName('Profesionales').v.find(x => x[0] === nm), cM = T2.getSheetByName('Profesionales').v[2].indexOf('Mail');
  filaP('Beto')[cM] = 'beto@ejemplo.com'; ctx.gcSincronizar();
  const pb = est().p.beto; ok(pb && acl.some(x => x[0] === 'beto@ejemplo.com' && x[1] === pb.cal), 'Beto compartido por la vuelta automática');
  ok(cals[pb.cal].evs.map(e => e.tags.nid).sort().join() === 't:E-2,t:E-4', 'Beto ve E-2 y E-4');

  // Cambio de mail: se le saca al viejo y se comparte al nuevo, mismo calendario.
  filaP('Ana')[cM] = 'ana.nueva@ejemplo.com'; ctx.gcSincronizar();
  ok(acl.some(x => x[0] === '-user:ana@ejemplo.com' && x[1] === pa.cal) && acl.some(x => x[0] === 'ana.nueva@ejemplo.com' && x[1] === pa.cal) && est().p.ana.cal === pa.cal, 'cambio de mail: saca al viejo, comparte al nuevo');

  // Le cambian el nombre (mismo mail): se reusa el calendario y se renombra, sin compartir de nuevo.
  const n0 = acl.length; filaP('Ana')[0] = 'Anita'; T2.getSheetByName('Turnos').v.filter(x => String(x[6] || '').toLowerCase() === 'ana').forEach(x => { x[6] = 'Anita'; });
  ctx.gcSincronizar();
  ok(est().p.anita && est().p.anita.cal === pa.cal && !est().p.ana && cals[pa.cal].nombre === 'Turnos · Anita · Salvia Prueba' && acl.length === n0, 'renombre: mismo calendario, sin otro mail de Google');
  ok(cals[pa.cal].evs.length === 2, 'sigue con sus turnos');

  // Borran el mail: se le saca el acceso y se borra su calendario.
  q = ctx.gcPanelTurnos_({ op: 'profe', nombre: 'Beto', email: '', equipo: 1 }, { slug: 'equipo' });
  ok(q.ok && !est().p.beto && !cals[pb.cal] && acl.some(x => x[0] === '-user:beto@ejemplo.com'), 'sin mail: se quita el acceso y se borra su calendario');

  // Si falla compartir (sin servicio avanzado), queda el error y se reintenta en la próxima vuelta.
  const sinApi2 = ctx.Calendar; ctx.Calendar = undefined; filaP('Beto')[cM] = 'beto@ejemplo.com'; ctx.gcSincronizar();
  ok(/Google Calendar API/.test(est().p.beto.error) && !est().huella, 'error a la vista y sin huella: ' + est().perr);
  q = ctx.gcPanelTurnos_({ op: 'ver', equipo: 1 }, { slug: 'equipo' }); ok(q.equipo.find(x => x.nombre === 'Beto').error, 'el panel muestra el error');
  ctx.Calendar = sinApi2; ctx.gcSincronizar();
  ok(est().p.beto.mail === 'beto@ejemplo.com' && !est().p.beto.error && est().huella, 'se arregla solo en la vuelta siguiente');

  // Alta: los mails que puso el dueño quedan en Profesionales.
  T2.getSheetByName('Profesionales').v.push(['Caro', '', '', 'TRUE']);
  ok(ctx.gcAltaMails_(T2, [{ n: 'Caro', m: 'caro@ejemplo.com' }, { n: 'Anita', m: 'no' }]) === 1 && filaP('Caro')[cM] === 'caro@ejemplo.com', 'alta: guarda el mail válido');

  // Canchas no muestran la sección de equipo; el JS compila.
  new Function(ctx.gcUi_('turnos').replace(/^<script>|<\/script>$/g, '')); ok(true, 'JS con equipo compila');
}
// 11. Por aviso (10/12): cada 10 min solo se miran los locales con un pedido que escribe; la vuelta completa cada 60 min.
{
  const sa = ctx.SpreadsheetApp.openById, abiertas = [];
  ctx.SpreadsheetApp.openById = id => { abiertas.push(id); return sa(id); };
  const c = ctx.CacheService.getScriptCache();
  ok(ctx.gcAnotar_({ accion: 'panel_agenda', slug: 'estudio' }) === false && !c.get('gcs_estudio'), 'una lectura no avisa');
  ok(ctx.gcAnotar_({ accion: 'ad_guardar', slug: 'estudio' }) === false, 'el panel de admin no avisa');
  ok(ctx.gcAnotar_({}, { l: 'estudio' }) === false, 'la página pública sin acción no avisa');
  r = ctx.gcSincronizar(); ok(!r.porAviso && props.GC_ULTIMA_COMPLETA, 'vuelta completa guarda la hora');
  abiertas.length = 0; r = sincAviso();
  ok(r.porAviso && r.locales === 0 && abiertas.every(x => x === 'LOC'), 'sin avisos: no mira ningún local ' + JSON.stringify(r));
  ok(ctx.gcAnotar_({ accion: 'tu_reservar', slug: 'Estudio' }) === true && c.get('gcs_estudio'), 'un turno nuevo avisa');
  filaT('T-1')[3] = '16:30'; let mod = 1800000000000; ctx.DriveApp = { getFileById: () => ({ getLastUpdated: () => new Date(mod) }) };
  c.put('gcs_estudio', String(Date.now() - 120000));
  r = sincAviso(); ok(r.porAviso && r.locales === 1 && r.cambios >= 1, 'con aviso: solo ese local y pasa el cambio ' + JSON.stringify(r));
  ok(!c.get('gcs_estudio'), 'el aviso viejo se borra');
  ok(abiertas.every(x => x === 'T1' || x === 'LOC'), 'no abre las otras planillas: ' + abiertas.join(','));
  c.put('gcs_estudio', String(Date.now())); sincAviso(); ok(c.get('gcs_estudio'), 'un aviso de recién (pedido escribiendo) queda para la próxima');
  c.remove('gcs_estudio');
  props.GC_ULTIMA_COMPLETA = String(Date.now() - 61 * 60000); r = sincAviso(); ok(!r.porAviso && r.locales >= 3, 'pasada la hora: vuelta completa');
  props.GC_ULTIMA_COMPLETA = String(Date.now() - 86400000 - 1000); r = sincAviso(); ok(!r.porAviso, 'cambio de día: vuelta completa');
  ctx.SpreadsheetApp.openById = sa;
}
console.log(n + ' pruebas OK');
