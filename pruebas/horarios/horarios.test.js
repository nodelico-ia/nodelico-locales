// Pruebas de Horarios.gs con planillas ficticias: node pruebas/horarios/horarios.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const sumar = (iso, n) => { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); };
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor', 'Para qué sirve'], [['nombre_local', 'Nombre', 'Estudio Prueba', ''], ['codigo_panel', '', 'DUENO12345', ''], ['turno_dias_adelante', 'Hasta cuántos días adelante', '21', '']]),
  Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Comisión %', 'Código acceso']), [
    ['Ana', 'Color', '', '10-19', '10-19', '10-14, 16-20', '10-19', '10-15', '', 'TRUE', '40', ''],
    ['Beto', 'Corte', '', '12-20', 'mañana', '', '', '', '', 'TRUE', '30', '']]),
  Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], [['lun 01/01/2024', 'Todos', '', '', 'Viejo'], [dmy(sumar(hoy, 3)), 'Ana', '14:00', '19:00', 'Curso']]),
  Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado'], [
    ['X', 'T-1', dmy(sumar(hoy, 5)), '11:00', '60', 'Color', 'Ana', 'Laura Prueba', '5491100000001', '1000', 'Confirmado']]),
  Clases: H('Cl', ['Clase', 'Día', 'Hora', 'Duración (min)', 'Profesor/a', 'Cupo', 'Sala', 'Nivel', 'Precio', 'Descripción', 'Activa'], [
    ['Yoga suave', 'Lunes y miércoles', '18:00', '60', 'Inés', '12', '', '', '8000', '', 'TRUE'], ['Pilates', 'Martes', '09:00', '50', 'Paz', '8', '', '', '', '', 'TRUE']]),
  Inscripciones: H('I', ['ID', 'Fecha', 'Hora', 'Clase', 'Profesor/a', 'Nombre', 'WhatsApp', 'Estado'], [['I-1', dmy(sumar(hoy, 2)), '18:00', 'Yoga suave', 'Inés', 'Paula Prueba', '5491100000071', 'Confirmada']])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Clases.gs'), R('apps-script/Horarios.gs')], { S1: S }, {});
const D = () => { const cfg = {}; ctx.nlLeer_(S, 'Configuración').forEach(r => cfg[r.Clave] = r.Valor); return { cfg, cancha: false, profes: [{ nombre: 'Ana' }, { nombre: 'Beto' }] }; };
const lock = f => f();
const L = { slug: 'prueba', api: 'https://script.google.com/macros/s/X/exec' };
const call = (b, R0, d) => ctx.hoManejar_({}, b, {}, S, d || D(), L, lock, R0 === undefined ? { rol: 'Dueño', nombre: 'Dueño' } : R0);
const A = (b, R0, d) => call(b, R0, d).resp;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const fila = (h, nom) => ctx.nlLeer_(S, h).find(r => r.Profesional === nom || r.Clase === nom);

ok(call({ accion: 'panel_agenda' }) === null, 'otras acciones pasan de largo');
ok(A({ accion: 'panel_ho_ver' }, { rol: 'Profesional', nombre: 'Ana' }).error === 'Solo quien administra el local puede cambiar los horarios.', 'profesional no entra');
let v = A({ accion: 'panel_ho_ver' });
ok(v.ok && v.profes.length === 2 && v.conCom, 'ver');
ok(JSON.stringify(v.profes[0].dias[3]) === JSON.stringify([['10:00', '14:00'], ['16:00', '20:00']]), 'rangos con corte');
ok(v.profes[1].raro.join() === 'Miércoles', 'detecta horario que no se entiende');
ok(v.especiales.length === 1 && v.especiales[0].motivo === 'Curso', 'solo especiales próximos');
ok(v.reglas.turno_dias_adelante === 21 && v.reglas.turno_intervalo_min === 30, 'reglas con defecto');

// Guardar horario de Ana
const semana = [[], [['09:30', '13:00'], ['14:00', '18:00']], [['10:00', '19:00']], [], [['10:00', '00:00']], [['10:00', '15:00']], []];
let r = A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', esp: 'Color y mechas', com: '45', activo: true, dias: semana });
ok(r.ok, 'guardar ' + JSON.stringify(r));
let a = fila('Profesionales', 'Ana');
ok(a.Martes === '9:30-13, 14-18' && a.Lunes === '' && a.Viernes === '10-24' && a['Comisión %'] === '45' && a.Especialidad === 'Color y mechas', 'escribe como a mano ' + JSON.stringify(a));
ok(ctx.tuRangos_(a.Martes).length === 2 && ctx.tuRangos_(a.Viernes)[0][1] === 1440, 'lo entiende el motor de turnos');
// Mail para Google Calendar (10/12): sin columna Mail, la suma (Calendario.gs) y guarda; mail inválido no.
ctx.gcColMail_ = ss => { const sh = ss.getSheetByName('Profesionales'); sh.getRange(3, ctx.nlEncabezados_(sh).length + 1).setValue('Mail'); };
ok(/mail/i.test(A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', mail: 'ana@', dias: semana }).error), 'mail inválido');
r = A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', mail: ' Ana@Ejemplo.com ', dias: semana });
ok(r.ok && fila('Profesionales', 'Ana').Mail === 'ana@ejemplo.com' && A({ accion: 'panel_ho_ver' }).profes[0].mail === 'ana@ejemplo.com', 'guarda el mail en minúscula ' + JSON.stringify(fila('Profesionales', 'Ana')));
r = A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', mail: '', dias: semana }); ok(r.ok && fila('Profesionales', 'Ana').Mail === '', 'borrar el mail');
ok(A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', dias: [[['10:00', '14:00'], ['13:00', '18:00']]] }).error === 'Lunes: los horarios se pisan.', 'pisados');
ok(/después/.test(A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', dias: [[['14:00', '10:00']]] }).error), 'al revés');
ok(/turno/.test(A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana María', dias: semana }).error), 'no renombra con turnos próximos');
ok(/cambió/.test(A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Beto', nombre: 'Beto', dias: semana }).error), 'fila que no coincide');
ok(/Comisión|comisión/.test(A({ accion: 'panel_ho_profe', fila: v.profes[0].fila, original: 'Ana', nombre: 'Ana', com: '150', dias: semana }).error), 'comisión fuera de rango');
// Desactivar a Beto y sumar a Caro
r = A({ accion: 'panel_ho_profe', fila: v.profes[1].fila, original: 'Beto', nombre: 'Beto', activo: false, dias: [[], [['12:00', '20:00']], [], [], [], [], []] }); ok(r.ok, 'beto');
ok(fila('Profesionales', 'Beto').Activo === 'false' || fila('Profesionales', 'Beto').Activo === 'FALSE', 'inactivo');
ok(/Ya hay/.test(A({ accion: 'panel_ho_profe', nombre: 'ana', dias: [] }).error), 'nombre repetido');
r = A({ accion: 'panel_ho_profe', nombre: 'Caro Prueba', esp: 'Uñas', com: '35', activo: true, dias: [[['10:00', '18:00']], [], [], [], [], [], []] }); ok(r.ok, 'nueva');
const c = fila('Profesionales', 'Caro Prueba'); ok(c && c.row_number === 6 && c.Lunes === '10-18' && /true/i.test(c.Activo), 'nueva fila ' + JSON.stringify(c));

// Días especiales
r = A({ accion: 'panel_ho_especial', fecha: sumar(hoy, 5), hasta_fecha: sumar(hoy, 6), p: 'Ana', todo: true, motivo: 'Vacaciones' });
ok(r.ok && r.dias === 2 && r.choques === 1, 'especial con choque ' + JSON.stringify(r));
r = A({ accion: 'panel_ho_especial', fecha: sumar(hoy, 8), p: 'Todos', todo: false, desde: '13:00', hasta: '15:00' }); ok(r.ok && r.choques === 0, 'rato');
ok(A({ accion: 'panel_ho_especial', fecha: '2020-01-01', todo: true }).error === 'Esa fecha ya pasó.', 'pasada');
ok(/No encontré/.test(A({ accion: 'panel_ho_especial', fecha: sumar(hoy, 2), p: 'Nadie', todo: true }).error), 'persona rara');
v = A({ accion: 'panel_ho_ver' });
ok(v.especiales.length === 4 && v.especiales.some(x => x.motivo === 'Bloqueado' && x.desde === '13:00' && x.hasta === '15:00'), 'lista ' + JSON.stringify(v.especiales));
const bloq = ctx.nlLeer_(S, 'Fechas_Especiales').filter(x => x.Motivo === 'Vacaciones'); ok(bloq.length === 2 && bloq[0].Desde === '' && bloq[0].Profesional === 'Ana', 'escribe bloqueo de día entero');
const x0 = v.especiales[0];
ok(/cambió/.test(A({ accion: 'panel_ho_especial_borrar', fila: x0.fila, iso: x0.iso, motivo: 'otro' }).error), 'borrar exige coincidencia');
ok(A({ accion: 'panel_ho_especial_borrar', fila: x0.fila, iso: x0.iso, motivo: x0.motivo }).ok, 'borrar');
ok(A({ accion: 'panel_ho_ver' }).especiales.length === 3, 'borrado');

// Reglas
r = A({ accion: 'panel_ho_reglas', turno_anticipacion_horas: '3', turno_dias_adelante: '500', turno_intervalo_min: '22', turno_cancelar_horas: '' }); ok(r.ok && r.n === 3, 'reglas');
const cfg = D().cfg; ok(cfg.turno_anticipacion_horas === '3' && cfg.turno_dias_adelante === '60' && cfg.turno_intervalo_min === '20' && cfg.turno_cancelar_horas === undefined, 'reglas acotadas ' + JSON.stringify(cfg));
r = A({ accion: 'panel_ho_reglas', turno_intervalo_min: '120' }); ok(r.ok && D().cfg.turno_intervalo_min === '120', 'intervalo de 2 horas');
r = A({ accion: 'panel_ho_reglas', turno_intervalo_min: '1000' }); ok(r.ok && D().cfg.turno_intervalo_min === '480', 'intervalo máximo 8 h');
r = A({ accion: 'panel_ho_reglas', turno_intervalo_min: '20' }); ok(r.ok && D().cfg.turno_intervalo_min === '20', 'vuelve a 20');
ok(ctx.nlLeer_(S, 'Configuración').find(x => x.Clave === 'turno_dias_adelante')['Opción'] === 'Hasta cuántos días adelante', 'no pisa el texto de la planilla');
const dc = Object.assign(D(), { cancha: true });
ok(A({ accion: 'panel_ho_reglas', hora_noche: '19:30' }, undefined, dc).ok && D().cfg.hora_noche === '19:30', 'hora noche canchas');
ok(A({ accion: 'panel_ho_ver' }, undefined, Object.assign(D(), { cancha: true })).reglas.hora_noche === '19:30', 'ver hora noche');

// Clases
let cl = A({ accion: 'panel_ho_clases' }); ok(cl.ok && cl.clases.length === 2 && cl.clases[0].clase === 'Yoga suave' && cl.clases[0].dias.join() === '1,3' && cl.profes.join() === 'Inés,Paz', 'clases ' + JSON.stringify(cl.clases[0]));
const yoga = cl.clases[0];
r = A({ accion: 'panel_ho_clase', fila: yoga.fila, original: 'Yoga suave', clase: 'Yoga suave', dias: [1, 3], hora: '18:00', dur: 75, cupo: 14, profe: 'Inés', precio: '9000', activa: true });
ok(r.ok && fila('Clases', 'Yoga suave')['Duración (min)'] === '75' && fila('Clases', 'Yoga suave').Cupo === '14', 'cambia cupo sin preguntar');
r = A({ accion: 'panel_ho_clase', fila: yoga.fila, original: 'Yoga suave', clase: 'Yoga suave', dias: [2, 4], hora: '19:00', dur: 75, cupo: 14, profe: 'Inés', activa: true });
ok(!r.ok && r.confirmar, 'avisa anotados');
r = A({ accion: 'panel_ho_clase', fila: yoga.fila, original: 'Yoga suave', clase: 'Yoga suave', dias: [2, 4], hora: '19:00', dur: 75, cupo: 14, profe: 'Inés', activa: true, igual: true });
ok(r.ok && fila('Clases', 'Yoga suave')['Día'] === 'Martes y jueves' && fila('Clases', 'Yoga suave').Hora === '19:00', 'guardar igual');
ok(ctx.clDias_('Martes y jueves').join() === '2,4' && ctx.clDias_(ctx.hoDiasTxt_([1, 2, 3, 4, 5])).join() === '1,2,3,4,5' && ctx.clDias_(ctx.hoDiasTxt_([1, 3, 5])).join() === '1,3,5' && ctx.clDias_(ctx.hoDiasTxt_([1,2,3,4,5,6,7])).length === 7, 'días legibles por Clases.gs');
r = A({ accion: 'panel_ho_clase', clase: 'Cerámica Prueba', dias: [6], hora: '10:30', dur: 120, cupo: 6, profe: 'Lola', precio: '', activa: true }); ok(r.ok, 'nueva clase');
ok(fila('Clases', 'Cerámica Prueba')['Día'] === 'Sábado' && /true/i.test(fila('Clases', 'Cerámica Prueba').Activa), 'nueva clase en planilla');
ok(A({ accion: 'panel_ho_clase', clase: 'X', dias: [], hora: '10:00', dur: 60, cupo: 5 }).error === 'Elegí al menos un día.', 'sin días');
const yo2 = A({ accion: 'panel_ho_clases' }).clases.find(x => x.clase === 'Cerámica Prueba');
ok(A({ accion: 'panel_ho_clase_borrar', fila: yo2.fila, original: 'Cerámica Prueba' }).ok && !fila('Clases', 'Cerámica Prueba'), 'borrar clase');
ok(A({ accion: 'panel_ho_reglas_cl', clases_dias_adelante: '40', clases_cancelar_horas: '12' }).ok && D().cfg.clases_dias_adelante === '28' && D().cfg.clases_cancelar_horas === '12', 'reglas clases');

// UI: solo el dueño
ok(ctx.hoPanelUi_(D(), L, 'DUENO12345').indexOf('HOC=') > 0 && ctx.hoPanelUi_(D(), L, 'potro') === '', 'ui solo dueño');
ok(ctx.hoPanelClases_(D(), L).indexOf('"modo":"clases"') > 0, 'ui clases');
console.log(n + ' pruebas OK');
