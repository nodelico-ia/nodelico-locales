// Pruebas del núcleo del Nivel 3 (reElegir_), sin Google. Uso: node pruebas/reactivador.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(`function botTel_(v) {
  let d = String(v || '').replace(/\\D/g, '').replace(/^0+/, '');
  if (d.length === 10) d = '549' + d; else if (d.length === 12 && /^54(?!9)/.test(d)) d = '549' + d.slice(2);
  return d.slice(0, 15);
}`, ctx);
vm.runInContext(`function botNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }`, ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Reactivador.gs'), 'utf8'), ctx);

let fallas = 0, total = 0;
function ok(c, n) { total++; if (c) console.log('  ✓ ' + n); else { fallas++; console.log('  ✗ ' + n); } }
const H = 36e5, D = 864e5;
const AHORA = ctx.reMs_('05/12/2026 10:30');
const f = ms => { const d = new Date(ms - 3 * H); const z = n => String(n).padStart(2, '0'); return z(d.getUTCDate()) + '/' + z(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ' ' + z(d.getUTCHours()) + ':' + z(d.getUTCMinutes()); };
function base(extra) {
  return Object.assign({ ahora: AHORA, registro: [], volvio: () => false, bloqueado: () => false, volver: [], tope: 15 }, extra);
}
const seg = (id, wa, hace, estado, escrito) => ({ ID: id, Fecha: f(AHORA - hace), Tipo: 'Seguimiento', WhatsApp: wa, Nombre: 'rocío fernández', Motivo: 'depilación láser', Estado: estado || 'Pendiente', Escrito: escrito || '' });

console.log('Fechas');
ok(ctx.reMs_('05/12/2026 10:30') === Date.UTC(2026, 11, 5, 13, 30), 'lee la hora argentina');
ok(f(AHORA) === '05/12/2026 10:30', 'el helper de la prueba ida y vuelta');

console.log('Seguimiento a las 48 h');
{
  const r = ctx.reElegir_(base({ registro: [seg('A', '1155550001', 49 * H), seg('B', '1155550002', 20 * H)] }));
  ok(r.enviar.length === 1 && r.enviar[0].id === 'A', 'solo escribe a quien preguntó hace más de 48 h');
  ok(r.enviar[0].nombre === 'Rocío' && r.enviar[0].wa === '5491155550001', 'usa el primer nombre y el número completo');
}
{
  const r = ctx.reElegir_(base({ registro: [seg('A', '1155550001', 50 * H)], volvio: wa => wa === '5491155550001' }));
  ok(!r.enviar.length && r.cambios[0].Estado === 'Reservó solo', 'si reservó solo, no le escribe');
}
{
  const r = ctx.reElegir_(base({ registro: [seg('A', '1155550001', 50 * H)], bloqueado: () => true }));
  ok(!r.enviar.length && r.cambios[0].Estado === 'Baja', 'respeta la baja');
}
{
  const r = ctx.reElegir_(base({ registro: [seg('A', '1155550001', 8 * D)] }));
  ok(!r.enviar.length && r.cambios[0].Estado === 'Vencido', 'una consulta vieja vence sin escribir');
}
{
  const r = ctx.reElegir_(base({ registro: [seg('A', '1155550001', 50 * H), seg('Z', '1155550001', 20 * D, 'Escrito', f(AHORA - 10 * D))] }));
  ok(!r.enviar.length, 'no escribe dos veces en 30 días a la misma persona');
}

console.log('Clientes que no vuelven');
{
  const volver = [{ wa: '1155550010', nombre: 'Ana Prueba', dias: 35, servicio: 'Limpieza facial', motivo: 'x' }, { wa: '1155550011', nombre: 'Lucía', dias: 40, servicio: 'Uñas', motivo: 'y' }];
  const r = ctx.reElegir_(base({ volver, bloqueado: wa => wa === '5491155550011' }));
  ok(r.enviar.length === 1 && r.enviar[0].tipo === 'volver' && r.enviar[0].nombre === 'Ana', 'invita a la que no vuelve y salta la baja');
  const r2 = ctx.reElegir_(base({ volver, registro: [{ ID: 'V', Tipo: 'Volver', WhatsApp: '5491155550010', Estado: 'Pendiente', Fecha: f(AHORA - D) }] }));
  ok(r2.enviar.filter(m => m.wa === '5491155550010').length === 1 && r2.enviar.find(m => m.wa === '5491155550010').id === 'V', 'si quedó pendiente de ayer, reusa la misma fila');
  const r3 = ctx.reElegir_(base({ volver, registro: [{ ID: 'W', Tipo: 'Volver', WhatsApp: '5491155550010', Estado: 'Escrito', Fecha: f(AHORA - 3 * D), Escrito: f(AHORA - 3 * D) }] }));
  ok(!r3.enviar.some(m => m.wa === '5491155550010'), 'no le vuelve a escribir a quien ya se le escribió');
  const r4 = ctx.reElegir_(base({ registro: [{ ID: 'X', Tipo: 'Volver', WhatsApp: '5491155550010', Estado: 'Pendiente', Fecha: f(AHORA - 9 * D) }] }));
  ok(r4.cambios.some(c => c.ID === 'X' && c.Estado === 'Vencido'), 'un pendiente viejo vence');
}
{
  const volver = Array.from({ length: 30 }, (_, i) => ({ wa: '11555501' + String(i).padStart(2, '0'), nombre: 'C' + i, dias: 31, motivo: '' }));
  const r = ctx.reElegir_(base({ volver, tope: 5 }));
  ok(r.enviar.length === 5, 'respeta el tope diario');
}
{
  const r = ctx.reElegir_(base({ registro: [seg('A', '1155550001', 50 * H)], volver: [{ wa: '1155550001', nombre: 'Rocío', dias: 40, motivo: '' }] }));
  ok(r.enviar.length === 1, 'una persona recibe un solo mensaje por día');
}

console.log('Resultado');
{
  const reg = [seg('E', '1155550003', 5 * D, 'Escrito', f(AHORA - 3 * D)), seg('F', '1155550004', 20 * D, 'Escrito', f(AHORA - 16 * D))];
  const r = ctx.reElegir_(base({ registro: reg, volvio: wa => wa === '5491155550003' }));
  ok(r.cambios.some(c => c.ID === 'E' && c.Estado === 'Volvió'), 'marca Volvió si reservó después del mensaje');
  ok(r.cambios.some(c => c.ID === 'F' && c.Estado === 'Sin respuesta'), 'a las 2 semanas sin respuesta lo cierra');
}

console.log('Mensajes');
{
  const m = ctx.reMensaje_({ slug: 's', wa_id: '1', rubro: 'turnos' }, 'Salvia Estética', { id: 'X', tipo: 'volver', wa: '549', nombre: 'Ana', dias: 35, servicio: 'limpieza facial' });
  ok(m.plantilla === 'nodelico_volver' && m.variables.length === 4 && /BAJA/.test(m.texto), 'plantilla de volver con 4 variables y baja');
  const s = ctx.reMensaje_({ slug: 's', wa_id: '1', rubro: 'restaurante' }, 'Cantina', { id: 'Y', tipo: 'seguimiento', wa: '549', nombre: '', motivo: 'reserva para 8' });
  ok(s.plantilla === 'nodelico_seguimiento' && !/[¿¡]/.test(s.texto), 'seguimiento sin signos de apertura');
  ok(/^Hola de nuevo, cómo va/.test(s.texto) && s.variables[0] === 'de nuevo', 'sin nombre saluda con "Hola de nuevo"');
}
console.log('Qué consultó');
{
  const serv = ['Limpieza facial profunda', 'Depilación láser piernas completas', 'Esmaltado semipermanente'];
  ok(ctx.reTema_('hola! cuánto sale la limpieza facial profunda?', serv) === 'limpieza facial profunda', 'reconoce el servicio por el que pregunta');
  ok(ctx.reTema_('tenés turno para semipermanente el sábado?', serv) === 'esmaltado semipermanente', 'reconoce el servicio por una palabra clave');
  ok(ctx.reTema_('gracias, nos vemos', serv) === '', 'un saludo no es una consulta');
  ok(ctx.reTema_('hay lugar para 6 el viernes? quiero reservar', []) === 'una reserva', 'en restaurantes reconoce una reserva');
  ok(ctx.reTema_('cuánto sale el envío?', serv) === '', 'sin algo concreto no anota');
}
console.log(`\n${total - fallas} de ${total} pruebas pasaron.`);
process.exit(fallas ? 1 : 0);
