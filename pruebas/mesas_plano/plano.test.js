// Pruebas de Mesas_Plano.gs con una planilla ficticia: node pruebas/mesas_plano/plano.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const ahora = new Date(), hoy = fmt(ahora, 'X', 'dd/MM/yyyy'), hm = m => fmt(new Date(ahora.getTime() + m * 6e4), 'X', 'HH:mm');
const hace = m => fmt(new Date(ahora.getTime() - m * 6e4), 'X', 'dd/MM/yyyy HH:mm');
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['comercio_id', '', 'REST-1']]),
  'Espacios': H('E', ['Sector', 'Mesas', 'Lugares'], [['Salón', '4', '16'], ['Terraza', '2', '8']]),
  'Códigos de mesa': H('Co', ['Comercio_ID', 'Mesa', 'Código', 'Desde'], [['REST-1', '1', '1234', hace(50)], ['REST-1', '2', '', ''], ['REST-1', '3', '5555', hace(10)], ['REST-1', '4', '', '']]),
  'Mesas': H('M', ['Comercio_ID', 'ID', 'Fecha y hora', 'Mesa', 'Pide', 'Pago', 'Estado'], [['R', 'L1', hace(3), '3', 'Mozo', '', 'Pendiente'], ['R', 'L2', hace(2), '3', 'Cuenta', 'Tarjeta', 'Pendiente'], ['R', 'L0', hace(30), '1', 'Mozo', '', 'Atendido']]),
  'Pedidos': H('P', ['ID', 'Fecha y hora', 'Dirección', 'Total', 'Estado'], [['P1', hace(40), 'Mesa 1', '$ 10.000', 'Entregado'], ['P2', hace(20), 'Mesa 1', '5000', 'Cancelado'], ['P3', hace(5), 'Mesa 1', '2500', 'Nuevo'], ['P4', hace(90), 'Mesa 1', '9999', 'Entregado']]),
  'Reservas': H('R', ['ID', 'Fecha', 'Hora', 'Nombre', 'Personas', 'Sector', 'Estado', 'Mesa'], [['R1', 'lun ' + hoy, hm(60), 'Martín Ficticio', '2', 'Terraza', 'Confirmada', '2'], ['R2', hoy, hm(90), 'Ana Prueba', '4', 'Salón', 'Confirmada', ''], ['R3', hoy, hm(30), 'Leo', '2', '', 'Cancelada', '4']])
});
const ctx = crear([R('pruebas/mesas_plano/stubs.js'), R('apps-script/Mesas_Plano.gs')], { S1: S }, {});
ctx.SS = S;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const A = (b, rol) => { ctx.PP_ROL = rol || null; return ctx.EX_ACCIONES.salon_plano(Object.assign({ k: 'K' }, b)); };

ok(typeof ctx.RP_ACC.salon_plano === 'function', 'se suma a RP_ACC (permisos e historial de Resto_Plus)');
ok(A({ k: 'mal' }).error, 'link inválido');
let v = A({});
ok(v.ok && v.plano === null && v.mesas.join() === '1,2,3,4', 'sin plano: devuelve las mesas para armar uno de ejemplo');
ok(v.espacios.length === 2 && v.espacios[1].sector === 'Terraza', 'sectores de Espacios');
ok(Math.abs(v.ts - Date.now()) < 5000 && v.estados[2].reservas[0].t > v.ts, 'hora del servidor para contar los minutos que faltan a cada reserva (aviso a los mozos)');
const e1 = v.estados[1], e3 = v.estados[3];
ok(e1.abierta && e1.codigo === '1234' && e1.min >= 49 && e1.min <= 51, 'mesa 1 abierta hace 50 min');
ok(e1.total === 12500 && e1.pedidos === 2, 'consumo: solo pedidos desde que se abrió y sin cancelados');
ok(!e1.llamado, 'llamado atendido no cuenta');
ok(e3.llamado && e3.llamado.pide === 'Cuenta' && e3.llamado.pago === 'Tarjeta', 'la cuenta pesa más que llamar al mozo');
ok(!v.estados[2].abierta && v.estados[2].reservas.length === 1 && v.estados[2].reservas[0].nombre === 'Martín', 'reserva con mesa, solo nombre de pila');
ok(v.estados[4].reservas.length === 0, 'reserva cancelada no aparece');
ok(v.sinMesa.length === 1 && v.sinMesa[0].id === 'R2', 'reservas de hoy sin mesa para sentarlas');
ok(v.puedeEditar && v.puedeReservas, 'el dueño edita');

const mozo = { rol: 'Mozo', nombre: 'Juli', perms: [] };
v = A({}, mozo);
ok(v.ok && !v.puedeEditar && !v.puedeReservas && v.sinMesa.length === 0, 'el mozo ve el plano pero no edita ni ve reservas sin mesa');
ok(A({ op: 'guardar', plano: { sectores: ['Salón'], items: [] } }, mozo).error, 'el mozo no puede guardar');
ok(ctx.mplPuede_({ rol: 'Cocina' }, { op: 'ver' }) === false && ctx.mplPuede_({ rol: 'Mozo' }, { op: 'ver' }) === true, 'permisos de ver');
ok(ctx.mplPuede_({ rol: 'Encargado', perms: ['ajustes'] }, { op: 'guardar' }) && !ctx.mplPuede_({ rol: 'Encargado', perms: ['caja'] }, { op: 'guardar' }), 'encargado con Ajustes acomoda');

// Guardar
const plano = { sectores: ['Salón', 'Terraza', '<b>Patio</b>'], items: [
  { tipo: 'Mesa', mesa: 1, sector: 'Salón', x: 60, y: 60, w: 80, h: 80, forma: 'Cuadrada', lugares: 4 },
  { tipo: 'Mesa', mesa: 2, sector: 'Terraza', x: 60.4, y: -5, w: 84, h: 84, forma: 'Redonda', lugares: 4 },
  { tipo: 'Mesa', mesa: 9, sector: 'Inventado', x: 200, y: 60, w: 114, h: 78, forma: 'Larga', lugares: 6 },
  { tipo: 'Barra', sector: 'Salón', x: 40, y: 300, w: 300, h: 54, lugares: 6, texto: 'Barra' },
  { tipo: 'Hackeo', sector: 'Salón' }] };
ok(A({ op: 'guardar', plano: { sectores: ['Salón'], items: [plano.items[0], plano.items[0]] } }).error.indexOf('dos veces') > 0, 'mesa repetida');
ok(A({ op: 'guardar', plano: { sectores: ['Salón'], items: [{ tipo: 'Mesa', sector: 'Salón' }] } }).error, 'mesa sin número');
v = A({ op: 'guardar', plano });
ok(v.ok && v.guardado && v.nuevas.join() === '9', 'guarda y suma la mesa 9 a Códigos de mesa');
ok(v.plano.sectores.join() === 'Salón,Terraza,bPatio/b', 'sectores (texto limpio)');
ok(v.plano.items.length === 4, 'tipo desconocido descartado');
const m2 = v.plano.items.find(x => x.mesa === 2), m9 = v.plano.items.find(x => x.mesa === 9);
ok(m2.x === 60 && m2.y === 0 && m2.forma === 'Redonda', 'números redondeados y sin negativos');
ok(m9.sector === 'Salón', 'sector que no existe va al primero');
ok(ctx.ppLeer_(S, 'Códigos de mesa', true).some(r => r.Mesa === '9' && r.Comercio_ID === 'REST-1' && !r['Código']), 'mesa 9 libre en Códigos de mesa');
v = A({ op: 'guardar', plano: { sectores: ['Salón'], items: [plano.items[0]] } });
ok(v.plano.items.length === 1 && v.plano.sectores.join() === 'Salón' && v.nuevas.length === 0, 'volver a guardar pisa el plano anterior');
ok(ctx.ppLeer_(S, 'Plano de mesas').length === 2, 'la hoja queda solo con lo nuevo (sector + mesa)');
ok(ctx.mplQue_({ accion: 'salon_plano', plano }, { nuevas: [9] })[1].indexOf('3 mesas') > 0, 'historial');
// Puertas y paredes (9/12)
v = A({ op: 'guardar', plano: { sectores: ['Salón'], items: [plano.items[0],
  { tipo: 'Puerta', sector: 'Salón', x: 0, y: 200, w: 80, h: 80, forma: 'Doble', giro: 270, texto: 'Entrada' },
  { tipo: 'Puerta', sector: 'Salón', x: 300, y: 0, w: 70, h: 70, forma: 'Giratoria', giro: 45, lugares: 5 },
  { tipo: 'Pared', sector: 'Salón', x: 0, y: 0, w: 400, h: 12, forma: 'Redonda', lugares: 3 }] } });
ok(v.ok && v.plano.items.length === 4, 'guarda puertas y paredes');
const pu = v.plano.items.filter(x => x.tipo === 'Puerta'), pa = v.plano.items.find(x => x.tipo === 'Pared');
ok(pu[0].forma === 'Doble' && pu[0].giro === 270 && pu[0].texto === 'Entrada', 'puerta doble girada, con nombre');
ok(pu[1].forma === 'Simple' && pu[1].giro === 90 && pu[1].lugares === 0, 'forma desconocida pasa a Simple y el giro se redondea a 90');
ok(pa.h === 12 && pa.forma === '' && pa.lugares === 0, 'pared fina, sin forma ni lugares');
ok(ctx.ppLeer_(S, 'Plano de mesas').some(r => r.Tipo === 'Puerta' && r.Giro === '270'), 'el giro queda en la columna Giro');
ok(v.plano.items.find(x => x.tipo === 'Mesa').giro === 0, 'las mesas no tienen giro');
console.log('Mesas_Plano: ' + n + ' pruebas OK');
