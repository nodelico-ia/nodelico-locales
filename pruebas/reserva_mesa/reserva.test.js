// Pruebas de Reserva_Mesa.gs (reservar mesa viendo el plano) con una planilla ficticia: node pruebas/reserva_mesa/reserva.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const ahora = new Date(), iso = n => fmt(new Date(ahora.getTime() + n * 864e5), 'X', 'yyyy-MM-dd'), dmy = n => fmt(new Date(ahora.getTime() + n * 864e5), 'X', 'dd/MM/yyyy');
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'La Esquina'], ['mod_reservas', '', 'Sí'], ['reserva_max_personas', '', '8'], ['reserva_duracion_min', '', '90'], ['reserva_anticipacion_horas', '', '2'], ['reserva_tolerancia_min', '', '15'], ['whatsapp_local', '', '5491100000000']]),
  'Horarios': H('H', ['Día', 'Abre', 'Mediodía desde', 'Mediodía hasta', 'Noche desde', 'Noche hasta'], DIAS.map(d => [d, d === 'Lunes' ? 'FALSE' : 'TRUE', '12:00', '15:30', '20:00', '00:30'])),
  'Fechas_Especiales': H('F', ['Fecha', 'Qué pasa', 'Detalle'], [[dmy(5), 'Cerrado', 'Inventario']]),
  'Espacios': H('E', ['Sector', 'Mesas', 'Lugares', 'Reservable'], [['Salón', '3', '12', 'TRUE'], ['Barra', '0', '6', 'FALSE']]),
  'Códigos de mesa': H('Co', ['Comercio_ID', 'Mesa', 'Código', 'Desde'], [['REST-1', '1', '', ''], ['REST-1', '2', '', ''], ['REST-1', '3', '', '']]),
  'Reservas': H('R', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Nombre', 'WhatsApp', 'Personas', 'Sector', 'Ocasión', 'Estado', 'Recordatorio', 'Origen', 'Notas', 'Mesa'], []),
  'Plano de mesas': H('P', ['Tipo', 'Mesa', 'Sector', 'X', 'Y', 'Forma', 'Lugares', 'Ancho', 'Alto', 'Texto', 'Giro'], [
    ['Sector', '', 'Salón'], ['Sector', '', 'Barra'],
    ['Mesa', '1', 'Salón', '60', '60', 'Cuadrada', '2', '66', '66', '', ''],
    ['Mesa', '2', 'Salón', '200', '60', 'Cuadrada', '4', '80', '80', '', ''],
    ['Mesa', '3', 'Salón', '340', '60', 'Larga', '8', '154', '78', '', ''],
    ['Ventana', '', 'Salón', '40', '20', '', '', '200', '12', '', ''],
    ['Baño', '', 'Salón', '400', '300', '', '', '120', '100', 'Baños', ''],
    ['Mesa', '9', 'Barra', '60', '60', 'Redonda', '2', '66', '66', '', '']])
});
const ctx = crear([R('pruebas/mesas_plano/stubs.js'), R('pruebas/reserva_mesa/stubs.js'), R('apps-script/Mesas_Plano.gs'), R('apps-script/Reserva_Mesa.gs')], { S1: S }, {});
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const V = b => ctx.EX_ACCIONES.reserva_mesa_ver(Object.assign({ slug: 'la-esquina' }, b));
const RS = b => ctx.EX_ACCIONES.reserva_mesa(Object.assign({ slug: 'la-esquina', nombre: 'Ana Ficticia', wa: '11 2345 6789', acepta: true, personas: 2 }, b));

ok(V({ slug: 'otro' }).error, 'local inexistente');
let v = V({});
ok(v.ok && v.dias.length === 30 && v.max === 8 && v.dur === 90 && v.tol === 15, 'reglas del local');
ok(v.cap === 12, 'capacidad: solo sectores reservables');
const m9 = v.plano.items.find(x => x.mesa === 9), m3 = v.plano.items.find(x => x.mesa === 3);
ok(m9 && m9.reservable === false && m3.reservable === true, 'mesas de la barra (no reservable) marcadas');
ok(v.plano.items.some(x => x.tipo === 'Ventana') && v.plano.items.some(x => x.tipo === 'Baño' && x.texto === 'Baños'), 'ventana y baño llegan al plano público');
ok(!JSON.stringify(v).includes('Nombre') && v.ocupadas.length === 0, 'sin datos de otras reservas');
const d2 = v.dias[2], lunes = v.dias.find(d => new Date(d.iso + 'T12:00Z').getUTCDay() === 1);
ok(!lunes.horarios.length, 'lunes cerrado: sin horarios');
ok(v.dias[5].cerrado === 'Inventario' && !v.dias[5].horarios.length, 'fecha especial cerrada');
const hs = (d2.horarios.length ? d2 : v.dias[3]).horarios.map(x => x.h);
ok(hs[0] === '12:00' && hs.includes('15:00') && !hs.includes('15:30') && hs.includes('20:00') && hs.includes('23:30') && !hs.includes('00:00'), 'horarios cada 30 min hasta media hora antes de cerrar');
const dia = (v.dias[2].horarios.length ? v.dias[2] : v.dias[3]).iso;

// Validaciones
ok(RS({ fecha: dia, hora: '21:00', acepta: false }).error.includes('permiso'), 'pide el permiso (Ley 25.326)');
ok(RS({ fecha: dia, hora: '21:00', wa: '123' }).error.includes('WhatsApp'), 'WhatsApp válido');
ok(RS({ fecha: dia, hora: '21:15' }).error.includes('horario'), 'hora fuera de la grilla');
ok(RS({ fecha: dia, hora: '21:00', personas: 9 }).error.includes('WhatsApp'), 'grupo grande: al WhatsApp');
ok(RS({ fecha: dia, hora: '21:00', mesa: 9 }).error.includes('orden de llegada'), 'mesa de sector no reservable');
ok(RS({ fecha: dia, hora: '21:00', mesa: 3 }).error.includes('es para 8'), 'mesa grande para 2: no');
ok(RS({ fecha: dia, hora: '21:00', mesa: 77 }).error, 'mesa que no está');
ok(RS({ fecha: iso(40), hora: '21:00' }).error, 'más de 30 días');

// Reserva con mesa
let r = RS({ fecha: dia, hora: '21:00', mesa: 2, ocasion: 'Cumpleaños', notas: '<b>torta</b>' });
ok(r.ok && r.mesa === 2 && r.sector === 'Salón' && r.tolerancia === 15, 'reserva la mesa 2');
const fila = ctx.ppLeer_(S, 'Reservas').find(x => x.ID === r.id);
ok(fila.Mesa === '2' && fila.Origen === 'Página' && fila.Estado === 'Confirmada' && fila['Ocasión'] === 'Cumpleaños' && fila.WhatsApp === '5491123456789', 'fila en Reservas con mesa y origen');
ok(fila.Notas.includes('mesa 2') && !fila.Notas.includes('<'), 'nota limpia');
ok(ctx.AVISOS.length === 1 && ctx.AVISOS[0].d.mesa === 2, 'aviso al local');
ok(RS({ fecha: dia, hora: '21:00', mesa: 2, wa: '11 9999 0000', nombre: 'Leo Prueba' }).ocupada, 'misma mesa a la misma hora: ocupada');
ok(RS({ fecha: dia, hora: '22:00', mesa: 2, wa: '11 9999 0000', nombre: 'Leo Prueba' }).ocupada, 'se pisa dentro de la duración (90 min)');
r = RS({ fecha: dia, hora: '22:30', mesa: 2, wa: '11 9999 0000', nombre: 'Leo Prueba' });
ok(r.ok, 'a los 90 min la mesa se libera');
ok(RS({ fecha: dia, hora: '20:00', mesa: 1 }).error.includes('Ya tenés'), 'mismo WhatsApp, mismo día');
v = V({});
ok(v.ocupadas.filter(o => o.f === dia).map(o => o.m).sort().join() === '2,2', 'ocupadas sin nombres');
// Capacidad
r = RS({ fecha: dia, hora: '21:00', personas: 8, wa: '11 5555 0000', nombre: 'Grupo Ficticio' });
ok(r.ok && !r.mesa && r.sector === '', 'sin preferencia de mesa');
ok(RS({ fecha: dia, hora: '21:00', personas: 3, wa: '11 5555 1111', nombre: 'Otro Ficticio' }).lleno, 'capacidad del salón');
// Apagado
S.getSheetByName('Configuración').v.push(['reserva_mesa_online', '', 'No']);
ok(V({}).ok, 'en caché 5 min');
ctx.CacheService.getScriptCache().remove('rvm_e_la-esquina');
ok(V({}).apagado, 'reserva_mesa_online = No lo apaga');

// Página: la fila se inyecta antes de la portada
const pag = '<html><head></head><body><div class="panel"><div class="aviso">Hoy hay pastas</div><a class="row" href="#menu">x</a></div><script>fetch(\'/webhook/local-tarjeta\')</script></body></html>';
const out = ctx.rvmInyectar_(pag);
ok(/<div class="aviso">Hoy hay pastas<\/div><a class="row" href="#reservar">/.test(out), 'fila Reservar mesa después del aviso (la portada la toma como acción principal)');
ok(out.includes('id="rvm-css"') && out.includes('rvmCliente_') && (out.match(/<\/body>/g) || []).length === 1, 'estilos y código de la pantalla');
ok(ctx.rvmPagina_(pag, { l: 'la-esquina', m: '3' }) === pag, 'en la mesa (QR de mesa) no se muestra');
ok(ctx.rvmPagina_(pag, { l: 'la-esquina' }) === pag, 'apagado: no se muestra');
console.log('Reserva_Mesa: ' + n + ' pruebas OK');
// El código inyectado tiene que quedar entero (String.replace con "$'" lo rompía).
const js = out.match(/<script>\(function rvmCliente_[\s\S]*?\)\(\);<\/script><\/body>/);
assert.ok(js, 'script completo'); new Function(js[0].replace(/^<script>|<\/script><\/body>$/g, ''));
console.log('Reserva_Mesa: código inyectado OK');
