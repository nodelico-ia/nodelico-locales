// Pruebas de Lavadero.gs con planillas ficticias: node pruebas/lavadero/lv.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const SERV = ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Profesionales', 'Online', 'Disponible', 'Precio SUV / pick-up', 'Precio camioneta grande', 'Precio moto'];
const TUR = ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas', 'Vehículo', 'Patente', 'Modelo y color', 'Lavado'];
const L1 = libro('L1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Lavadero Prueba'], ['tipo_negocio', '', 'Lavadero de autos']]),
  Servicios: H('S', SERV, [
    ['Lavado', 'Lavado exterior', '', '30', '$ 9.000', 'FALSE', 'Todos', 'TRUE', 'TRUE', '11000', '13500', '6000'],
    ['Lavado', 'Lavado completo', '', '60', '16000', 'FALSE', '', 'TRUE', 'TRUE', '19.000', '', 'No'],
    ['Detailing', 'Pulido', '', '180', '65000', 'TRUE', 'Box 3', 'TRUE', 'TRUE', '', '', '']]),
  Profesionales: H('P', ['Profesional', 'Especialidad', 'Activo'], [['Box 1', '', 'TRUE'], ['Box 2', '', 'TRUE'], ['Box 3', 'Detailing', 'TRUE']]),
  Turnos: H('T', TUR, [
    ['X', 'T-1', dmy(hoy), '09:00', '30', 'Lavado exterior', 'Box 1', 'Martín Prueba', '5491100000801', '9000', 'Llegó', 'Página', 'Auto · Patente AB123CD', 'Auto', 'AB123CD', 'Gol gris', 'Entregado'],
    ['X', 'T-2', dmy(hoy), '10:00', '60', 'Lavado completo', 'Box 2', 'Carla Prueba', '5491100000802', '19000', 'Confirmado', 'WhatsApp', 'Vehículo: SUV · Patente: AE 456 FG', '', '', '', ''],
    ['X', 'T-3', dmy(hoy), '11:00', '60', 'Lavado completo', 'Box 2', 'Nadie', '', '16000', 'Cancelado', 'Página', '', '', '', '', ''],
    ['X', 'T-4', '01/01/2026', '11:00', '30', 'Lavado exterior', 'Box 1', 'Martín Prueba', '5491100000801', '9000', 'Llegó', 'Página', '', 'Auto', 'AB123CD', 'Gol gris', 'Entregado']]),
  Clientes: H('Cl', ['Comercio_ID', 'WhatsApp', 'Nombre', 'Visitas', 'Último turno', 'Profesional habitual', 'Baja'], [['X', '5491100000802', 'Carla Prueba', '2', '', '', 'No']])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Lavadero.gs')], { L1 }, {});
// Utilidades de Turnos_Local que usa Lavadero.gs
Object.assign(ctx, {
  tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: n => '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  tuDdmm_: iso => iso.split('-').reverse().join('/'), tuAhoraMin_: () => 12 * 60 + 7,
  tuOcupado_: () => ({ occ: { [hoy + '|Box 1']: [[720, 780]] }, bloq: [] }),
  tuLibre_: (O, iso, p, a, b) => !(O.occ[iso + '|' + p] || []).some(x => a < x[1] && b > x[0])
});
const ss = L1;
// tuDatos_ simplificado: lo que arma Turnos_Local antes del gancho
const D = { cfg: { tipo_negocio: 'Lavadero de autos' }, profes: ['Box 1', 'Box 2', 'Box 3'].map(n => ({ nombre: n, esp: '' })),
  servicios: ctx.nlLeer_(ss, 'Servicios').map(r => ({ nombre: r.Servicio, cat: r['Categoría'], precio: ctx.tuNum_(r.Precio), dur: ctx.tuNum_(r['Duración (min)']), online: true, desde: ctx.tuSi_(r['Precio desde']),
    profes: r.Profesionales === 'Box 3' ? ['Box 3'] : ['Box 3'] /* lo que dedujo mal por especialidad */ })), estetica: true };

let n = 0; const t = (nombre, f) => { f(); n++; console.log('  ✓ ' + nombre); };
console.log('Lavadero.gs');
t('detecta el rubro', () => { assert(ctx.lvEs_('Lavadero de autos')); assert(ctx.lvEs_('Car wash')); assert(ctx.lvEs_('Estética vehicular')); assert(!ctx.lvEs_('Estética')); assert(!ctx.lvEs_('Barbería')); });
ctx.lvDatos_(D, ss);
t('datos: "Todos" y vacío = todos los boxes, estética apagada', () => {
  assert.strictEqual(D.estetica, false);
  assert.deepStrictEqual([...D.servicios[0].profes], ['Box 1', 'Box 2', 'Box 3']); assert.deepStrictEqual([...D.servicios[1].profes], ['Box 1', 'Box 2', 'Box 3']);
  assert.deepStrictEqual([...D.servicios[2].profes], ['Box 3']);
});
t('datos: precios por vehículo y "No"', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(D.servicios[0].pv)), { suv: 11000, grande: 13500, moto: 6000 });
  assert.strictEqual(D.servicios[1].pv.suv, 19000); assert.strictEqual(D.servicios[1].pv.grande, undefined); assert.strictEqual(D.servicios[1].pv.moto, -1);
  assert.deepStrictEqual([...D.lvVeh.map(v => v.k)], ['auto', 'suv', 'grande', 'moto']);
  assert.strictEqual(ctx.lvPrecioV_(D.servicios[1], 'grande'), 16000);
});
t('texto: vehículo y patente', () => {
  assert.strictEqual(ctx.lvVehTexto_('es una Hilux'), 'suv'); assert.strictEqual(ctx.lvVehTexto_('Vehículo: Moto'), 'moto'); assert.strictEqual(ctx.lvVehTexto_('Kangoo'), 'grande');
  assert.strictEqual(ctx.lvVehTexto_('Gol gris'), ''); assert.strictEqual(ctx.lvPatenteTexto_('Patente: ae 456 fg'), 'AE456FG'); assert.strictEqual(ctx.lvPatenteTexto_('ABC123'), 'ABC123');
  assert.strictEqual(ctx.lvPatenteTexto_('moto A123BCD'), 'A123BCD');
});
t('reserva desde la página: precio SUV y notas con patente', () => {
  const b = { accion: 'tu_reservar', vehiculo: 'suv', patente: 'ab-123-cd', modelo: 'Ecosport <b>', notas: '' };
  const S = ctx.lvReservar_(D, D.servicios[0], b);
  assert.strictEqual(S.precio, 11000); assert.strictEqual(D.servicios[0].precio, 9000, 'no toca el original');
  assert.strictEqual(b.notas, 'SUV o pick-up · Patente AB123CD · Ecosport b'); assert.deepStrictEqual(JSON.parse(JSON.stringify(b._lv)), { vk: 'suv', pat: 'AB123CD', mod: 'Ecosport b' });
});
t('reserva del bot: lee vehículo y patente de las notas, sin duplicar', () => {
  const b = { accion: 'tu_reservar', notas: 'Vehículo: camioneta grande · Patente: AD 321 KL · Kangoo blanca' };
  const S = ctx.lvReservar_(D, D.servicios[0], b);
  assert.strictEqual(S.precio, 13500); assert.strictEqual(b.notas, 'Vehículo: camioneta grande · Patente: AD 321 KL · Kangoo blanca'); assert.strictEqual(b._lv.pat, 'AD321KL');
});
t('reserva: servicio que no se hace para moto se rechaza (panel sí deja)', () => {
  assert.strictEqual(ctx.lvReservar_(D, D.servicios[1], { accion: 'tu_reservar', vehiculo: 'moto' }), null);
  assert.ok(ctx.lvReservar_(D, D.servicios[1], { accion: 'panel_nuevo', vehiculo: 'moto' }));
});
t('reserva: auto sin datos deja todo igual', () => { const b = { accion: 'tu_reservar', notas: 'llego 10 min tarde' }; const S = ctx.lvReservar_(D, D.servicios[0], b); assert.strictEqual(S, D.servicios[0]); assert.strictEqual(b.notas, 'llego 10 min tarde'); });
t('guardar: vehículo y patente en sus columnas', () => {
  ctx.lvGuardar_(ss, 'T-2', { _lv: { vk: 'suv', pat: 'AE456FG', mod: '' } });
  const r = ctx.nlLeer_(ss, 'Turnos').find(x => x.ID === 'T-2'); assert.strictEqual(r['Vehículo'], 'SUV o pick-up'); assert.strictEqual(r.Patente, 'AE456FG');
});
t('tablero: etapas del día, sin cancelados', () => {
  const ts = ctx.lvTurnos_(ss, hoy); assert.deepStrictEqual([...ts.map(x => x.id)], ['T-1', 'T-2']);
  assert.strictEqual(ts[0].etapa, 'Entregado'); assert.strictEqual(ts[1].etapa, 'Por llegar'); assert.strictEqual(ts[1].pat, 'AE456FG');
});
t('etapa: a lavar marca Llegó y suma la visita; volver deshace', () => {
  assert.ok(ctx.lvEtapa_(ss, { id: 'T-2', etapa: 'Lavando' }).ok);
  let r = ctx.nlLeer_(ss, 'Turnos').find(x => x.ID === 'T-2'); assert.strictEqual(r.Estado, 'Llegó'); assert.strictEqual(r.Lavado, 'Lavando');
  assert.strictEqual(ctx.nlLeer_(ss, 'Clientes')[0].Visitas, '3');
  ctx.lvEtapa_(ss, { id: 'T-2', etapa: 'Listo' }); r = ctx.nlLeer_(ss, 'Turnos').find(x => x.ID === 'T-2'); assert.strictEqual(r.Lavado, 'Listo');
  ctx.lvEtapa_(ss, { id: 'T-2', etapa: 'Por llegar' }); r = ctx.nlLeer_(ss, 'Turnos').find(x => x.ID === 'T-2'); assert.strictEqual(r.Estado, 'Confirmado'); assert.strictEqual(r.Lavado, '');
  assert.strictEqual(ctx.lvEtapa_(ss, { id: 'T-2', etapa: 'Volando' }).ok, false);
});
t('patente: encuentra el último y cuenta visitas', () => {
  const r = ctx.lvBuscarPatente_(ss, 'ab 123 cd'); assert.ok(r.encontrado); assert.strictEqual(r.nombre, 'Martín Prueba'); assert.strictEqual(r.visitas, 2); assert.strictEqual(r.veh, 'auto'); assert.strictEqual(r.mod, 'Gol gris');
  assert.strictEqual(ctx.lvBuscarPatente_(ss, 'ZZ999ZZ').encontrado, false);
});
t('llegó sin turno: box libre, precio del vehículo, entra Lavando', () => {
  const r = ctx.lvIngreso_(ss, D, { cid: 'X' }, { servicio: 'Lavado exterior', vehiculo: 'suv', patente: 'af654mn', whatsapp: '5491100000899', modelo: 'Tracker' });
  assert.ok(r.ok, r.error); assert.strictEqual(r.box, 'Box 2', 'Box 1 está ocupado a las 12'); assert.strictEqual(r.precio, 11000);
  const x = ctx.lvTurnos_(ss, hoy).find(z => z.id === r.id); assert.strictEqual(x.etapa, 'Lavando'); assert.strictEqual(x.pat, 'AF654MN'); assert.strictEqual(x.nombre, 'Patente AF654MN'); assert.strictEqual(x.hora, '12:05');
  assert.strictEqual(ctx.lvIngreso_(ss, D, { cid: 'X' }, { servicio: 'Lavado completo', vehiculo: 'moto', patente: 'A123BCD' }).ok, false);
  assert.strictEqual(ctx.lvIngreso_(ss, D, { cid: 'X' }, { servicio: 'Lavado exterior' }).ok, false);
});
t('bot: precios por vehículo y regla de patente', () => {
  const txt = ctx.lvBotContexto_(D, ss);
  assert(/Lavado exterior: Auto \$9\.000; SUV o pick-up \$11\.000; Camioneta grande \$13\.500; Moto \$6\.000/.test(txt), txt);
  assert(/Lavado completo: .*Moto no se hace/.test(txt)); assert(/Pulido: Auto desde \$65\.000/.test(txt)); assert(/Patente: <patente>/.test(txt));
});
t('página: datos sin servicios fuera de línea', () => { const p = ctx.lvDatosPagina_(D); assert.strictEqual(p.veh.length, 4); assert.strictEqual(p.pv['Lavado completo'].moto, -1); assert.ok(!p.pv['Pulido']); });
console.log(n + ' pruebas OK');
t('precios desde el panel', () => {
  const r = ctx.lvPrecios_(ss, D, { precios: { 'Pulido': { suv: '$ 78.000', grande: 'no', moto: '' }, 'Inventado': { suv: 1 } } });
  assert.strictEqual(r.guardados, 1);
  const x = ctx.nlLeer_(ss, 'Servicios').find(z => z.Servicio === 'Pulido'); assert.strictEqual(x['Precio SUV / pick-up'], '78000'); assert.strictEqual(x['Precio camioneta grande'], 'No'); assert.strictEqual(x['Precio moto'], '');
});
