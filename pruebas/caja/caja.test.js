const { crear, libro, fmt } = require('./mock');
const assert = require('assert');
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
function nuevoLibro() {
  return libro('S1', {
    'Configuración': H('Config', ['Clave','Qué es','Valor','Ayuda'], [['comercio_id','','TURN-T',''],['nombre_local','','Estudio Prueba',''],['tipo_negocio','','Peluquería',''],['codigo_panel','','DUENO12345',''],['mod_turnos','','Sí',''],['caja_fondo','','10000','']]),
    Profesionales: H('P', ['Profesional','Especialidad'].concat(dias, ['Activo','Comisión %','Código acceso']), [['Ana','Color'].concat(dias.map(_=>'10-19'), ['Sí','40','']), ['Beto','Corte'].concat(dias.map(_=>'10-19'), ['Sí','30',''])]),
    Servicios: H('S', ['Categoría','Servicio','Descripción','Duración (min)','Precio','Precio desde','Disponible','Online','Profesionales','Seña ($)'], [['Color','Color completo','','90','30000','No','Sí','Sí','Ana','5000'],['Corte','Corte','','30','12000','No','Sí','Sí','Todos','']]),
    Turnos: H('T', ['Comercio_ID','ID','Fecha','Hora','Duración (min)','Servicio','Profesional','Nombre','WhatsApp','Precio','Estado','Origen','Notas'], [
      ['TURN-T','T-1',dmy(hoy),'10:00','90','Color completo','Ana','Laura Prueba','5491100000001','30000','Llegó','Panel',''],
      ['TURN-T','T-2',dmy(hoy),'11:00','30','Corte','Beto','Juan Prueba','5491100000002','12000','Llegó','Panel',''],
      ['TURN-T','T-3',dmy(hoy),'12:00','90','Color completo','Ana','Sofía Prueba','5491100000003','30000','Seña pendiente','Página','']]),
    Clientes: H('C', ['Comercio_ID','WhatsApp','Nombre','Visitas','Último turno','Profesional habitual','Alergias o cuidados','Preferencias','Baja'], []),
    Opiniones: H('O', ['ID','Fecha y hora','Estrellas','Comentario','Profesional','Estado'], []),
    Fechas_Especiales: H('F', ['Fecha','Profesional','Desde','Hasta','Motivo'], []),
    Lista_Espera: H('E', ['ID','Fecha alta','Nombre','WhatsApp','Servicio','Profesional','Cuándo le sirve','Estado','Notas'], [])
  });
}
const S = nuevoLibro();
const LOC = libro('LOC', { Locales: H('L', ['Slug','Planilla','Rubro','Activo','Comercio_ID'], [['prueba','S1','Turnos','Sí','TURN-T']]) });
const G = (process.env.GS || require('path').join(__dirname, '../../apps-script/_vivo')) + '/';
const ctx = crear(['Pagina_Local.gs','Alta.gs','Code.gs','Extras.gs','Panel_Pro.gs','Turnos_Local.gs','Temas.gs','Categorias.gs','Belleza.gs','Resumen_Diario.gs','Resumen_Turnos.gs','Caja_Turnos.gs'].map(f => G + f), { S1: S, LOC }, { LOCALES_ID: 'LOC', PANEL_URL: 'https://local.nodelico.com/panel.html', PUB_URL: 'https://local.nodelico.com/' });
ctx.nlSalida_ = r => r; ctx.nlAvisar_ = () => {};
const call = (b, k, q) => ctx.tuDespachar_({ parameter: Object.assign({ l: 'prueba' }, q || {}) }, Object.assign({ slug: 'prueba', k: k || 'DUENO12345' }, b));
const R = (b, k) => call(b, k).resp;
const hist = () => ctx.nlLeer_(S, 'Historial');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Dueño: panel html incluye la UI nueva
const html = call({}, 'DUENO12345', { vista: 'salon' }).html; ok(/cj-m-cob/.test(html) && /CJC=/.test(html), 'panel con caja');
// agenda trae cobrado null
let a = R({ accion: 'panel_agenda' }); ok(a.ok && a.turnos.length === 3 && a.turnos[0].cobrado === null, 'agenda');
// cobrar T-1 en dos partes
let r = R({ accion: 'panel_cj_cobrar', id: 'T-1', monto: 20000, medio: 'Efectivo', propina: 2000 }); ok(r.ok && r.cobrado === 20000 && r.falta === 10000, 'cobro 1 ' + JSON.stringify(r));
r = R({ accion: 'panel_cj_cobrar', id: 'T-1', monto: 10000, medio: 'Mercado Pago' }); ok(r.ok && r.cobrado === 30000, 'cobro 2');
ok(R({ accion: 'panel_cj_cobrar', id: 'T-3', monto: 100 }).error === 'Primero marcá que llegó.', 'no llegó');
// seña recibida
r = R({ accion: 'panel_estado', id: 'T-3', estado: 'Confirmado' }); ok(r.ok, 'seña ok');
ok(ctx.nlLeer_(S, 'Cobros').some(c => c.Turno === 'T-3' && c.Tipo === 'Seña' && c.Monto == 5000), 'seña en caja');
// productos
r = R({ accion: 'panel_cj_producto', producto: 'Shampoo', tipo: 'Venta', precio: 9000, costo: 4000, stock: 5, min: 2 }); ok(r.ok, 'producto');
r = R({ accion: 'panel_cj_producto', producto: 'Oxidante', tipo: 'Insumo', costo: 3000, stock: 2, min: 3 }); ok(r.ok, 'insumo');
r = R({ accion: 'panel_cj_venta', items: [{ producto: 'Shampoo', cant: 2 }], medio: 'Débito', profesional: 'Ana' }); ok(r.ok && r.total === 18000, 'venta ' + JSON.stringify(r));
ok(R({ accion: 'panel_cj_venta', items: [{ producto: 'Shampoo', cant: 9 }], medio: 'Débito' }).error === 'De Shampoo quedan 3.', 'stock insuf');
ok(R({ accion: 'panel_cj_venta', items: [{ producto: 'Oxidante', cant: 1 }] }).ok === false, 'insumo no se vende');
r = R({ accion: 'panel_cj_stock', producto: 'Oxidante', motivo: 'Compra', cant: '4', costo: 12000, gasto: true, medio: 'Transferencia' }); ok(r.ok && r.stock === 6, 'compra ' + JSON.stringify(r));
r = R({ accion: 'panel_cj_stock', producto: 'Oxidante', motivo: 'Uso', cant: '1' }); ok(r.ok && r.stock === 5, 'uso');
r = R({ accion: 'panel_cj_stock', producto: 'Oxidante', motivo: 'Conteo', cant: '2' }); ok(r.ok && r.stock === 2, 'conteo');
let p = R({ accion: 'panel_cj_productos' }); ok(p.ok && p.productos.find(x => x.producto === 'Oxidante').bajo === true && p.productos.find(x => x.producto === 'Shampoo').stock === 3, 'lista productos');
// gasto
r = R({ accion: 'panel_cj_gasto', concepto: 'Algodón', monto: 3000, cat: 'Insumos y productos', medio: 'Efectivo' }); ok(r.ok, 'gasto');
// día
let d = R({ accion: 'panel_cj_dia' }); const t = d.tot;
ok(t.cobrado === 30000 + 5000 + 18000 && t.propinas === 2000 && t.efectivo === 22000 && t.gastos === 15000 && t.gastosEf === 3000, 'totales ' + JSON.stringify(t));
ok(d.sinCobrar.length === 1 && d.sinCobrar[0].id === 'T-2', 'sin cobrar');
// anular venta → stock vuelve
const cv = d.cobros.find(c => c.tipo === 'Producto'); r = R({ accion: 'panel_cj_anular', id: cv.id }); ok(r.ok && R({ accion: 'panel_cj_productos' }).productos.find(x => x.producto === 'Shampoo').stock === 5, 'anular venta');
r = R({ accion: 'panel_cj_producto', original: 'Shampoo', producto: 'Shampoo reparador', tipo: 'Venta e insumo', precio: 9500, min: 2 }); ok(r.ok && R({ accion: 'panel_cj_productos' }).productos.some(x => x.producto === 'Shampoo reparador' && x.stock === 5), 'renombrar');
// anular cobro de servicio → Cobrado recalcula
const c2 = d.cobros.find(c => c.medio === 'Mercado Pago'); R({ accion: 'panel_cj_anular', id: c2.id });
ok(R({ accion: 'panel_agenda' }).turnos.find(x => x.id === 'T-1').cobrado === 20000, 'recalcula cobrado');
// cierre
r = R({ accion: 'panel_cj_cierre', fecha: hoy, inicial: 10000, contado: 28000 }); ok(r.ok && r.esperado === 29000 && r.dif === -1000, 'cierre ' + JSON.stringify(r));
ok(/cerrada/.test(R({ accion: 'panel_cj_gasto', concepto: 'xx', monto: 1 }).error), 'cerrada bloquea');
d = R({ accion: 'panel_cj_dia' }); ok(d.cierre && d.cierre.dif === -1000, 'cierre leído ' + JSON.stringify(d.cierre));
ok(R({ accion: 'panel_cj_reabrir', fecha: hoy }).ok && !R({ accion: 'panel_cj_dia' }).cierre, 'reabrir');
// números
let nu = R({ accion: 'panel_numeros', periodo: 'mes' });
ok(nu.ok && nu.filas.find(f => f.nombre === 'Ana').plata === 20000 && nu.filas.find(f => f.nombre === 'Beto').plata === 12000 && nu.total.sinCobrar === 1 && nu.caja.gastos === 15000, 'números ' + JSON.stringify(nu.total));
ok(nu.filas.find(f => f.nombre === 'Ana').comision === 8000, 'comisión sobre lo cobrado');
// equipo y acceso
let e = R({ accion: 'panel_cj_equipo' }); ok(e.ok && e.profes.length === 2 && !e.profes[0].acceso, 'equipo');
r = R({ accion: 'panel_cj_acceso', profesional: 'Ana' }); ok(r.ok && /panel\.html\?l=prueba&k=p/.test(r.link), 'link ' + r.link);
const kA = r.link.split('k=')[1];
// profesional
const hp = call({}, kA, { vista: 'salon', k: kA }).html; ok(/"rol":"Profesional"/.test(hp) && /"yo":"Ana"/.test(hp) && hp.indexOf(kA) > 0 && hp.indexOf('DUENO12345') < 0, 'html profesional sin código del dueño');
a = R({ accion: 'panel_agenda' }, kA); ok(a.ok && a.turnos.every(x => x.profesional === 'Ana') && a.turnos.length === 2 && a.profes.length === 1, 'agenda filtrada');
ok(R({ accion: 'panel_estado', id: 'T-2', estado: 'No vino' }, kA).error === 'Ese turno no es tuyo.', 'turno ajeno');
ok(R({ accion: 'panel_cj_cobrar', id: 'T-2', monto: 12000 }, kA).error === 'Ese turno no es tuyo.', 'cobro ajeno');
ok(R({ accion: 'panel_cj_dia' }, kA).ok === false, 'caja bloqueada');
ok(R({ accion: 'panel_clientes' }, kA).ok === false, 'clientes bloqueado');
ok(R({ accion: 'panel_estilo' }, kA).ok === false, 'estilo bloqueado');
ok(R({ accion: 'panel_cj_acceso', profesional: 'Beto' }, kA).ok === false, 'acceso bloqueado');
ok(R({ accion: 'panel_bot', texto: 'ayuda' }, kA).ok === false, 'asistente bloqueado');
nu = R({ accion: 'panel_numeros', periodo: 'mes' }, kA); ok(nu.ok && nu.filas.length === 1 && nu.filas[0].nombre === 'Ana' && nu.caja.soloYo && nu.caja.propinas === 2000, 'números prof ' + JSON.stringify(nu.caja));
r = R({ accion: 'panel_cj_venta', items: [{ producto: 'Shampoo reparador', cant: 1, precio: 1 }], medio: 'Efectivo', profesional: 'Beto' }, kA); ok(r.ok && r.total === 9500, 'prof vende a precio de lista');
ok(ctx.nlLeer_(S, 'Cobros').slice(-1)[0].Profesional === 'Ana', 'venta queda a nombre de Ana');
ok(R({ accion: 'panel_cj_stock', producto: 'Oxidante', motivo: 'Compra', cant: '3' }, kA).ok === false, 'prof no carga compras');
// otro código inválido
ok(R({ accion: 'panel_agenda' }, 'pxxxxxxxxxxxxx').ok === false, 'código malo');
// quitar acceso
R({ accion: 'panel_cj_acceso', profesional: 'Ana', op: 'quitar' }); ok(R({ accion: 'panel_agenda' }, kA).ok === false, 'acceso quitado');
// historial
const hs = hist(); ok(hs.length >= 10 && hs.some(h => h['Quién'] === 'Ana' && /Venta/.test(h['Qué'])) && hs.every(h => !/panel_agenda/.test(h['Qué'])), 'historial ' + hs.length);
const hh = R({ accion: 'panel_cj_historial' }); ok(hh.ok && hh.filas[0] && hh.quienes.indexOf('Ana') >= 0, 'historial lee');
console.log(hs.slice(0, 6).map(h => h['Quién'] + ' | ' + h['Qué'] + ' | ' + h.Detalle).join('\n'));
// resumen nocturno
const rs = ctx.rtResumen_('S1'); ok(rs.caja && rs.caja.cobrado > 0, 'resumen'); ok(/Caja de hoy/.test(ctx.rtHtml_(rs, true)), 'resumen html');
// migración
ctx.cjMigrar_('S1'); ok(ctx.nlLeer_(S, 'Configuración').filter(r => r.Clave === 'caja_fondo').length === 1, 'migrar idempotente');
require('fs').writeFileSync(require('os').tmpdir() + '/panel_dueno.html', call({}, 'DUENO12345', { vista: 'salon' }).html);
require('fs').writeFileSync(require('os').tmpdir() + '/panel_prof.html', hp);
console.log('OK', n, 'pruebas');
