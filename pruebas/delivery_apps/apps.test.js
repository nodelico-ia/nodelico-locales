// Pruebas de Delivery_Apps.gs (pedidos de PedidosYa, Rappi y otras apps) con una planilla ficticia: node pruebas/delivery_apps/apps.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path'), fs = require('fs'), vm = require('vm');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'dd/MM/yyyy'), viejo = fmt(new Date(Date.now() - 60 * 864e5), 'X', 'dd/MM/yyyy');
const PCOLS = ['Comercio_ID', 'ID', 'Fecha y hora', 'Nombre', 'WhatsApp', 'Pedido', 'Total', 'Entrega', 'Dirección', 'Pago', 'Estado', 'Notas'];
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'La Esquina'], ['codigo_salon', '', 'K'], ['da_comision_rappi', '', '28']]),
  'Menú': H('M', ['Categoría', 'Plato', 'Precio', 'Disponible'], [['Pizzas', 'Muzzarella', '12000', 'TRUE'], ['Postres', 'Flan casero', '5000', 'TRUE']]),
  'Pedidos': H('P', PCOLS, [['REST-1', 'P-1', hoy + ' 12:00', 'Ana Ficticia', '549110000', '1 x Muzzarella', '12000', 'Retiro', '', 'Efectivo', 'Entregado', ''],
    ['REST-1', 'P-2', viejo + ' 12:00', 'Viejo', '', '1 x Flan casero', '5000', 'Retiro', '', 'Efectivo', 'Entregado', '']])
});
const ctx = crear([R('pruebas/mesas_plano/stubs.js'), R('pruebas/delivery_apps/stubs.js'), R('apps-script/Delivery_Apps.gs')], { S1: S }, {});
ctx.SS = S;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const A = b => ctx.EX_ACCIONES.salon_apps(Object.assign({ slug: 'la-esquina', k: 'K' }, b));
const C = f => A({ op: 'cargar', form: Object.assign({ app: 'PedidosYa', nro: '48213', items: [{ plato: 'Muzzarella', cant: 2 }] }, f) });
const ped = () => ctx.ppLeer_(S, 'Pedidos');

ok(A({ k: 'X' }).error, 'link inválido');
ok(typeof ctx.RP_ACC.salon_apps === 'function', 'registrada en RP_ACC (permisos de Resto_Plus)');
let v = A({});
ok(v.ok && v.apps.map(x => x.nombre).join() === 'PedidosYa,Rappi' && v.apps[1].comision === 28 && v.apps[0].comision === null, 'apps y comisión guardada');
ok(v.resumen.apps.length === 0 && v.resumen.propios.n === 1 && v.resumen.propios.total === 12000, 'resumen vacío, propios de 30 días');

// Validaciones
ok(C({ app: '' }).error.includes('app'), 'pide la app');
ok(C({ app: 'Retiro' }).error.includes('app'), 'no acepta tipos propios como app');
ok(C({ items: [] }).error.includes('plato'), 'pide platos');
ok(C({ items: [{ plato: 'Sushi', cant: 1 }] }).error.includes('Sushi'), 'plato que no está en la carta');

// Carga con total de la carta y comisión nueva
let r = C({ comision: '25', nombre: 'Juan <b>', nota: 'sin sal' });
ok(r.ok && r.total === 24000 && r.comision === 6000 && r.neto === 18000, 'total de la carta y comisión 25%');
let f = ped().find(x => x.ID === r.id);
ok(f.Entrega === 'PedidosYa' && f.Pago === 'App de delivery' && f.Estado === 'Nuevo' && f.Pedido === '2 x Muzzarella' && f.App === 'PedidosYa', 'fila en Pedidos');
ok(f['Nº app'] === '48213' && f['Comisión %'] === '25' && f['Comisión'] === '6000' && f.Nombre === 'PedidosYa #48213 · Juan b' && f.Notas === 'sin sal' && f.WhatsApp === '', 'columnas de app, sin datos de más');
ok(ctx.ppCfg_(S).da_comision_pedidosya === '25', 'recuerda la comisión de PedidosYa');
ok(ctx.AGREGADOS.filter(x => x[0] === 'Pedidos').length === 1, 'pasa por nlAgregar_ (stock y avisos)');
ok(C({}).error.includes('ya está cargado'), 'no duplica el mismo número de la app');

// Rappi: total de la app a mano y comisión guardada
r = C({ app: 'rappi', nro: 'R-77', total: '15.500', items: [{ plato: 'Flan casero', cant: 1 }] });
ok(r.ok && r.app === 'Rappi' && r.total === 15500 && r.comision === 4340, 'Rappi con total a mano y 28% guardado');
f = ped().find(x => x.ID === r.id);
ok(f.Nombre === 'Rappi #R-77', 'nombre por defecto con el número');

// Otra app
r = C({ app: 'mercado delivery', nro: '', comision: '' , items: [{ plato: 'Flan casero', cant: 1 }] });
ok(r.ok && r.app === 'Mercado delivery' && r.comision === 0, 'otra app sin comisión');
v = A({});
ok(v.apps.some(x => x.nombre === 'Mercado delivery'), 'la otra app queda en la lista');

// Resumen
const R0 = v.resumen;
ok(R0.apps.length === 3 && R0.apps[0].app === 'PedidosYa' && R0.apps[0].comision === 6000 && R0.apps[0].neto === 18000, 'resumen por app');
ok(R0.total.n === 3 && R0.total.total === 24000 + 15500 + 5000 && R0.total.comision === 10340, 'total de apps');
ok(R0.propios.n === 1, 'los pedidos de app no cuentan como propios');
ctx.nlActualizar_(S, 'Pedidos', 'ID', { ID: r.id, Estado: 'Cancelado' }, false);
ok(A({}).resumen.total.n === 2, 'cancelados no suman');
ok(A({ dias: 90 }).resumen.propios.n === 2, 'período de 90 días');

// Encargado sin Números: puede cargar pero no ve el resumen
ctx.PP_ROL = { rol: 'Encargado', perms: ['caja'] };
v = A({}); ok(v.ok && !v.resumen, 'encargado sin Números no ve plata');
ctx.PP_ROL = null;

// Historial
ok(ctx.daQue_({ op: 'cargar', form: { nro: '1' } }, { app: 'Rappi', total: 100 })[1] === 'Rappi #1 · $100', 'historial');
ok(ctx.daQue_({ op: 'ver' }, {}) === null, 'ver no va al historial');

// Panel: inyecta el botón para dueño, no para mozo
const html = '<html><body><main><div class="acc"><button class="btn acc" id="nuevo-pd">Cargar pedido</button></div></main></body></html>';
let p = ctx.daPanel_(html, { ok: true }, { slug: 'x' });
ok(p.includes('daCliente_') || p.includes('nuevoPedidoApp'), 'inyecta el código del navegador');
ctx.PP_ROL = { rol: 'Mozo', perms: [] }; ok(ctx.daPanel_(html, { ok: true }, {}) === html, 'mozo: sin botón'); ctx.PP_ROL = null;
new vm.Script('(' + ctx.daCliente_.toString() + ')'); n++;

// Ganchos: Panel_Pro y Resto_Plus en vivo los tienen
const pp = fs.readFileSync(R('apps-script/_vivo/Panel_Pro.gs'), 'utf8'), rp = fs.readFileSync(R('apps-script/_vivo/Resto_Plus.gs'), 'utf8');
ok(pp.includes("pago === DA_PAGO) ? pago : ''") && pp.includes('return p.pago === DA_PAGO;'), 'ganchos Panel_Pro');
ok(rp.includes('daPanel_(html, V, L)') && rp.includes("a === 'salon_apps'"), 'ganchos Resto_Plus');
ok(fs.readFileSync(R('apps-script/_vivo/Delivery_Apps.gs'), 'utf8') === fs.readFileSync(R('apps-script/Delivery_Apps.gs'), 'utf8'), '_vivo igual al archivo del PR');

// Listas desplegables de Entrega y Pago: suma la app sin perder las opciones de siempre
{ let puesta = null; const dv = { getCriteriaType: () => 'LIST', getCriteriaValues: () => [['Delivery', 'Retiro', 'Mesa'], true] };
  const sh = { getRange: (r, c, nr) => ({ getDisplayValues: () => [['ID', 'Entrega', 'Pago']], getDataValidation: () => dv, setDataValidation: x => { puesta = x; } }), getLastColumn: () => 3, getMaxRows: () => 100 };
  ctx.SpreadsheetApp.DataValidationCriteria = { VALUE_IN_LIST: 'LIST' };
  ctx.SpreadsheetApp.newDataValidation = () => { const o = { l: null, requireValueInList(l) { o.l = l; return o; }, setAllowInvalid() { return o; }, build() { return o; } }; return o; };
  ctx.daPermitir_(sh, 'Entrega', 'PedidosYa');
  ok(puesta && puesta.l.join() === 'Delivery,Retiro,Mesa,PedidosYa', 'agrega la app a la lista de Entrega');
  puesta = null; ctx.daPermitir_(sh, 'Entrega', 'Retiro'); ok(puesta === null, 'no toca si ya está'); }
console.log(n + ' OK');
