// Pruebas de Servicios_Panel.gs (etapa 2) con planillas ficticias: node pruebas/horarios/servicios.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const sumar = (iso, n) => { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); };
const SV = ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Profesionales', 'Online', 'Disponible', 'Volver cada (días)', 'Ficha', 'Antes de venir', 'Cuidados después', 'Seña ($)', 'Consentimiento'];
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor', 'Para qué sirve'], [['nombre_local', 'Nombre', 'Estudio Prueba', ''], ['codigo_panel', '', 'DUENO12345', ''], ['sena_alias', 'Alias', 'viejo.alias', '']]),
  Profesionales: H('P', ['Profesional', 'Especialidad', 'Activo'], [['Ana', 'Color', 'TRUE'], ['Beto', 'Corte', 'TRUE'], ['Ceci', 'Uñas', 'FALSE']]),
  Servicios: H('S', SV, [
    ['Corte', 'Corte y peinado', 'Lavado y brushing', '60', '$ 18.000', 'FALSE', 'Ana, Beto', 'TRUE', 'TRUE', '35', 'Corte', '', '', '', ''],
    ['Color', 'Color raíz', '', '90', '$ 32.000', 'TRUE', 'Ana', 'TRUE', 'TRUE', '42', 'Coloración', '', '', '', 'Sí'],
    ['Uñas', 'Semipermanente', '', '60', '15000', 'FALSE', 'Todos', 'FALSE', 'TRUE', '', '', '', '', '5000', 'No']]),
  Turnos: H('T', ['ID', 'Fecha', 'Hora', 'Servicio', 'Profesional', 'Nombre', 'Estado'], [
    ['T-1', dmy(sumar(hoy, 4)), '11:00', 'Color raíz', 'Ana', 'Laura Prueba', 'Confirmado'],
    ['T-2', dmy(sumar(hoy, -4)), '11:00', 'Semipermanente', 'Ana', 'Laura Prueba', 'Confirmado']]),
  Packs: H('Pk', ['Pack', 'Servicio', 'Sesiones', 'Precio', 'Vence (días)', 'Descripción', 'Activo'], [['4 semis', 'Semipermanente', '4', '50000', '90', '', 'TRUE']]),
  Packs_Clientes: H('PC', ['Fecha', 'Pack', 'Nombre'], [['01/12/2026', '4 semis', 'Paula Prueba']])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Clases.gs'), R('apps-script/Horarios.gs'), R('apps-script/Servicios_Panel.gs')], { S1: S }, {});
const D = () => { const cfg = {}; ctx.nlLeer_(S, 'Configuración').forEach(r => cfg[r.Clave] = r.Valor); return { cfg, cancha: false }; };
const lock = f => f();
const L = { slug: 'prueba', api: 'https://x/exec' };
const call = (b, R0) => ctx.hoManejar_({}, b, {}, S, D(), L, lock, R0 === undefined ? { rol: 'Dueño', nombre: 'Dueño' } : R0);
const A = (b, R0) => call(b, R0).resp;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const serv = nom => ctx.nlLeer_(S, 'Servicios').find(r => r.Servicio === nom);
const cfgv = k => (ctx.nlLeer_(S, 'Configuración').find(r => r.Clave === k) || {}).Valor;

ok(A({ accion: 'panel_sv_ver' }, { rol: 'Profesional', nombre: 'Ana' }).ok === false, 'profesional no entra');
let v = A({ accion: 'panel_sv_ver' });
ok(v.ok && v.servicios.length === 3, 'ver');
ok(v.servicios[0].precio === 18000 && v.servicios[1].desde && v.servicios[1].cons && !v.servicios[2].cons && !v.servicios[2].online, 'lee precio y casillas');
ok(v.profes.join() === 'Ana,Beto', 'solo profesionales activos');
ok(v.packs.length === 1 && v.sena && v.sena.sena_alias === 'viejo.alias', 'packs y seña');
ok(v.fichas.indexOf('Coloración') >= 0, 'fichas propias del local');
ok(v.cats.join() === 'Corte,Color,Uñas', 'categorías');

// Editar sin cambios de nombre
const base = s => ({ accion: 'panel_sv_guardar', fila: s.fila, original: s.nombre, nombre: s.nombre, cat: s.cat, dur: s.dur, precio: s.precio, desde: s.desde, profes: s.profes.split(', '),
  online: s.online, disp: s.disp, volver: s.volver, ficha: s.ficha, desc: s.desc, antes: s.antes, cuidados: s.cuidados, sena: s.sena, cons: s.cons });
let r = A(Object.assign(base(v.servicios[0]), { precio: '20000', profes: ['Beto'], antes: 'Venir con el pelo seco' }));
ok(r.ok, 'guarda servicio');
let f = serv('Corte y peinado');
ok(f.Precio == 20000 && f.Profesionales === 'Beto' && f['Antes de venir'] === 'Venir con el pelo seco' && /^true$/i.test(f.Online), 'escribe columnas y mantiene casillas');
r = A(Object.assign(base(v.servicios[0]), { profes: ['Todos', 'Ana'] }));
ok(serv('Corte y peinado').Profesionales === 'Todos', 'Todos gana');
// Renombrar con turnos próximos: no
r = A(Object.assign(base(v.servicios[1]), { nombre: 'Color de raíz' }));
ok(!r.ok && /turno/.test(r.error), 'no renombra con turnos próximos');
// Renombrar sin turnos próximos (el turno es pasado): sí
r = A(Object.assign(base(v.servicios[2]), { nombre: 'Semi manos' }));
ok(r.ok && serv('Semi manos') && serv('Semi manos').Consentimiento === '', 'renombra y consentimiento No queda vacío');
// Duplicado
v = A({ accion: 'panel_sv_ver' });
r = A(Object.assign(base(v.servicios[0]), { nombre: 'color raíz' }));
ok(!r.ok && /Ya hay/.test(r.error), 'duplicado');
// Seña mayor al precio
r = A(Object.assign(base(v.servicios[0]), { sena: '999999' }));
ok(!r.ok && /seña/.test(r.error), 'seña no supera el precio');
// Duración inválida
ok(!A(Object.assign(base(v.servicios[0]), { dur: '2' })).ok, 'duración mínima');
// Lista cambiada
ok(!A(Object.assign(base(v.servicios[0]), { original: 'Otro' })).ok, 'detecta lista cambiada');
// Nuevo
r = A({ accion: 'panel_sv_guardar', nombre: 'Lifting de pestañas', cat: 'Pestañas', dur: '60', precio: '22000', profes: [], cons: true, desde: false, online: true, disp: true });
f = serv('Lifting de pestañas');
ok(r.ok && f && f.Profesionales === 'Todos' && f.Consentimiento === 'Sí' && /^false$/i.test(f['Precio desde']) && /^true$/i.test(f.Disponible), 'servicio nuevo');
// Borrar
v = A({ accion: 'panel_sv_ver' });
const color = v.servicios.find(s => s.nombre === 'Color raíz'), lift = v.servicios.find(s => s.nombre === 'Lifting de pestañas');
ok(!A({ accion: 'panel_sv_borrar', fila: color.fila, original: color.nombre }).ok, 'no borra con turnos próximos');
ok(!A({ accion: 'panel_sv_borrar', fila: lift.fila, original: 'Otro' }).ok, 'borrar verifica nombre');
ok(A({ accion: 'panel_sv_borrar', fila: lift.fila, original: lift.nombre }).ok && !serv('Lifting de pestañas'), 'borra');

// Packs
r = A({ accion: 'panel_sv_pack', pack: '3 cortes', servicio: 'Corte y peinado', sesiones: '3', precio: '50000', vence: '', activo: true });
ok(r.ok, 'pack nuevo');
let pk = ctx.nlLeer_(S, 'Packs').find(x => x.Pack === '3 cortes');
ok(pk && pk.Sesiones == 3 && pk['Vence (días)'] === '' && /^true$/i.test(pk.Activo), 'pack escrito');
ok(!A({ accion: 'panel_sv_pack', pack: 'x', servicio: 'No existe', sesiones: '3', precio: '1' }).ok, 'pack con servicio que no existe');
ok(!A({ accion: 'panel_sv_pack', pack: '4 SEMIS', servicio: 'Corte y peinado', sesiones: '3', precio: '1' }).ok, 'pack duplicado');
ok(!A({ accion: 'panel_sv_pack', pack: 'y', servicio: 'Corte y peinado', sesiones: '0', precio: '1' }).ok, 'sesiones mínimas');
v = A({ accion: 'panel_sv_ver' });
const p0 = v.packs.find(x => x.pack === '4 semis'), p1 = v.packs.find(x => x.pack === '3 cortes');
ok(!A({ accion: 'panel_sv_pack_borrar', fila: p0.fila, original: p0.pack }).ok, 'no borra pack vendido');
ok(A({ accion: 'panel_sv_pack_borrar', fila: p1.fila, original: p1.pack }).ok && ctx.nlLeer_(S, 'Packs').length === 1, 'borra pack sin ventas');

// Seña
ok(!A({ accion: 'panel_sv_sena', sena_link: 'http://inseguro' }).ok, 'link sin https');
ok(!A({ accion: 'panel_sv_sena', sena_minutos: '5' }).ok, 'minutos mínimos');
ok(!A({ accion: 'panel_sv_sena', sena_auto: 'mucho' }).ok, 'seña automática inválida');
r = A({ accion: 'panel_sv_sena', sena_alias: 'nuevo.alias', sena_auto: '150 %', sena_minutos: '45', sena_link: '', consentimiento_texto: 'Acepto.\nLínea 2' });
ok(r.ok && cfgv('sena_alias') === 'nuevo.alias' && cfgv('sena_auto') === '100%' && cfgv('sena_minutos') === '45' && cfgv('consentimiento_texto') === 'Acepto.\nLínea 2', 'guarda seña');
r = A({ accion: 'panel_sv_sena', sena_auto: '$ 5.000' });
ok(r.ok && cfgv('sena_auto') === '5000', 'monto con signo y puntos');
ok(ctx.nlLeer_(S, 'Configuración').filter(x => x.Clave === 'sena_alias').length === 1, 'no duplica claves');

// Canchas
const C = libro('C1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['codigo_panel', '', 'X']]),
  Profesionales: H('P', ['Profesional', 'Deporte', 'Activo'], [['Cancha 1', 'Pádel', 'Sí']]),
  Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Profesionales', 'Disponible', 'Deporte', 'Precio noche', 'Precio finde'], [['Canchas', 'Pádel 1 hora', '', '60', '30000', 'Todos', 'Sí', 'Pádel', '36000', '']]),
  Turnos: H('T', ['ID', 'Fecha', 'Servicio', 'Estado'], [])
});
const ctxc = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Clases.gs'), R('apps-script/Horarios.gs'), R('apps-script/Servicios_Panel.gs')], { C1: C }, {});
const Ac = b => ctxc.hoManejar_({}, b, {}, C, { cfg: { codigo_panel: 'X' }, cancha: true }, L, lock, { rol: 'Dueño' }).resp;
v = Ac({ accion: 'panel_sv_ver' });
ok(v.ok && v.cancha && v.cols.pn && v.servicios[0].pn === 36000 && v.servicios[0].dep === 'Pádel' && v.packs === null && v.sena === null, 'canchas: ver');
r = Ac({ accion: 'panel_sv_guardar', fila: v.servicios[0].fila, original: 'Pádel 1 hora', nombre: 'Pádel 1 hora', dur: '60', precio: '32000', pn: '38000', pf: '35000', dep: 'Pádel', disp: true });
const fc = ctxc.nlLeer_(C, 'Servicios')[0];
ok(r.ok && fc['Precio noche'] == 38000 && fc['Precio finde'] == 35000 && fc.Disponible === 'Sí', 'canchas: precio noche/finde y casilla Sí/No');
console.log(n + ' pruebas OK');
