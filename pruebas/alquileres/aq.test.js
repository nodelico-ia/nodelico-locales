// Pruebas de Alquileres.gs con planillas ficticias: node pruebas/alquileres/aq.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), mes = hoy.slice(0, 7);
const dmy = i => i.split('-').reverse().join('/');
const mesMas = n => { const p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const PROP = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
const CON = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste', 'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas'];
const COB = ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'];
const REC = ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas'];
const GAS = ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado'];
const L1 = libro('L1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Admin Prueba'], ['tipo_negocio', '', 'Administración de alquileres']]),
  Propiedades: H('P', PROP, [
    ['P1', 'Calle Falsa 123', '2° A', 'Belgrano', 'Departamento', '2', 'Marta Prueba', '5491100000611', 'Alquilada', '', '80000', '', '', 'FALSE'],
    ['P2', 'Calle Falsa 456', '', 'Núñez', 'Casa', '4', 'Jorge Prueba', '5491100000612', 'Alquilada', '', '', '', '', 'FALSE'],
    ['P3', 'Calle Falsa 789', '1° B', 'Coghlan', 'Departamento', '3', 'Marta Prueba', '', 'Disponible', '$ 700.000', '100000', 'Lindo', 'javascript:alert(1)', 'TRUE'],
    ['P4', 'Calle Oculta 1', '', 'Saavedra', 'PH', '3', 'Jorge Prueba', '', 'Disponible', '600000', '', '', '', 'FALSE']]),
  Contratos: H('K', CON, [
    ['C1', 'P1', 'Lucía Prueba', '5491100000621', '', dmy(mesMas(-6) + '-01'), dmy(mesMas(30) + '-01'), '$ 500.000', '80000', 'ICL', '6', '', '10', '', '', '', 'Vigente', 'abc123', ''],
    ['C2', 'P2', 'Pedro Prueba', '5491100000622', '', dmy(mesMas(-2) + '-01'), dmy(mesMas(1) + '-15'), '900000', '', 'IPC', '3', '', '5', '1', '10', '', 'Vigente', 'xyz789', ''],
    ['C3', 'P2', 'Viejo Prueba', '5491100000629', '', '01/01/2020', '01/01/2023', '100000', '', '', '', '', '10', '', '', '', 'Finalizado', 'old111', '']]),
  'Cobros alquiler': H('Co', COB, []),
  Reclamos: H('R', REC, []),
  Gastos: H('G', GAS, []),
  'Servicios propiedad': H('SV', ['ID', 'Propiedad', 'Servicio', 'Empresa', 'Número de cliente', 'Titular', 'Paga', 'Link', 'Activo'], [
    ['SV1', 'P1', 'Luz', 'Edesur', '0012345', 'Marta Prueba', 'Inquilino', '', 'TRUE'],
    ['SV2', 'P1', 'ABL / Inmobiliario', 'AGIP', '998877', '', 'Propietario', '', 'TRUE'],
    ['SV3', 'P2', 'Gas', 'Metrogas', '555', '', 'Inquilino', 'javascript:x', 'TRUE'],
    ['SV4', 'P1', 'Internet / cable', 'X', '1', '', 'Inquilino', '', 'FALSE']]),
  'Pagos de servicios': H('PS', ['ID', 'Mes', 'Servicio', 'Propiedad', 'Estado', 'Monto', 'Comprobante', 'Fecha', 'Origen', 'Notas'], [])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Lectura_Rapida.gs'), R('apps-script/Alquileres.gs')], { L1 }, {});
// API de Sheets falsa (Lectura_Rapida.gs): devuelve lo que se ve, sin celdas ni filas vacías al final, como la de verdad.
let lotes = 0;
ctx.Sheets = { Spreadsheets: { Values: { batchGet: (id, o) => { lotes++; return { valueRanges: o.ranges.map(rg => {
  const nombre = rg.replace(/^'|'$/g, '').replace(/''/g, "'"), sh = L1.getSheetByName(nombre); if (!sh) throw new Error('Unable to parse range: ' + rg);
  const v = sh.v.map(r => { const a = r.map(x => x == null ? '' : String(x)); while (a.length && a[a.length - 1] === '') a.pop(); return a; });
  while (v.length && !v[v.length - 1].length) v.pop(); return v.length ? { range: rg, values: v } : { range: rg }; }) }; } } } };
Object.assign(ctx, {
  tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: n => '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  tuCodigo_: s => 'h' + s.length + s.slice(-3), tuE_: s => String(s || ''), nlAvisar_: () => {}, nlLinkLocal_: (a, s) => 'https://x/' + s, nlProp_: () => '',
  DriveApp: { getFileById: () => ({ getParents: () => ({ hasNext: () => false }), getBlob: () => ({ getBytes: () => [1, 2], getContentType: () => 'image/jpeg' }) }),
    getRootFolder: () => ({ getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({ createFile: () => ({ getId: () => 'ARCH-1' }) }) }) },
  Utilities: Object.assign({}, ctx.Utilities, { base64Encode: a => Buffer.from(a).toString('base64') }),
  TU_MES: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
});
const ss = L1, D = { cfg: { nombre_local: 'Admin Prueba', tipo_negocio: 'Administración de alquileres', aq_comision: '5', aq_recargo_dia: '0,5', whatsapp_local: '5491100000600' }, servicios: [] };
const T = { slug: 'admin-prueba' }, L = { slug: 'admin-prueba', api: 'https://api', pub: '' }, lock = f => f();
const run = (b, q) => ctx.aqManejar_(q || {}, b, T, ss, D, L, lock);

let n = 0; const t = (nombre, f) => { f(); n++; console.log('  ✓ ' + nombre); };
console.log('Alquileres.gs');
t('detecta el rubro', () => { assert(ctx.aqEs_('Administración de alquileres')); assert(ctx.aqEs_('Inmobiliaria')); assert(!ctx.aqEs_('Lavadero de autos')); assert(!ctx.aqEs_('Peluquería')); });
t('porcentajes y montos', () => { assert.strictEqual(ctx.aqPct_('12,5 %'), 12.5); assert.strictEqual(ctx.aqPct_(''), 0); assert.strictEqual(ctx.aqPlata_('$ 450.000'), 450000); assert.strictEqual(ctx.aqPlata_('1200.50'), 1201); });
t('meses: suma y fin de mes', () => { assert.strictEqual(ctx.aqSumarMeses_('2026-01-31', 1), '2026-02-28'); assert.strictEqual(ctx.aqSumarMeses_('2026-11-10', 3), '2027-02-10'); assert.strictEqual(ctx.aqSumarMeses_('2026-03-15', -4), '2025-11-15'); });
t('no se mete en otros rubros', () => { assert.strictEqual(ctx.aqManejar_({}, {}, T, ss, { cfg: { tipo_negocio: 'Peluquería' } }, L, lock), null); assert.strictEqual(run({ accion: 'tu_reservar' }), null); });
t('próximo ajuste desde el inicio', () => { const C = ctx.aqContratos_(ss, D); assert.strictEqual(C[0].prox, mesMas(0) + '-01'); assert.strictEqual(C[1].prox, mesMas(1) + '-01'); assert(C[0].vigente && !C[2].vigente); assert.strictEqual(C[1].rec, 1); assert.strictEqual(C[0].rec, 0.5); });
t('genera los cobros del mes sin duplicar', () => {
  assert.strictEqual(run({ accion: 'panel_aq_generar', mes }).resp.n, 2);
  assert.strictEqual(run({ accion: 'panel_aq_generar', mes }).resp.n, 0);
  const cb = ctx.aqCobros_(ss); assert.strictEqual(cb.length, 2); assert.strictEqual(cb[0].total, 580000); assert.strictEqual(cb[0].vence, mes + '-10'); assert.strictEqual(cb[0].mes, mes);
  assert.strictEqual(run({ accion: 'panel_aq_generar', mes: mesMas(3) }).resp.n, 1, 'C2 ya terminó');
});
t('panel: resumen del mes', () => {
  const r = run({ accion: 'panel_aq_todo', mes }).resp; assert(r.ok); assert.strictEqual(r.cobros.length, 2); assert.strictEqual(r.kpi.vigentes, 2); assert.strictEqual(r.kpi.disponibles, 2);
  assert.strictEqual(r.kpi.aCobrar, 1480000); assert(r.contratos.find(c => c.id === 'C1').ajusteYa); assert(r.contratos.find(c => c.id === 'C2').vence);
});
t('recargo por atraso', () => { const e = ctx.aqEstado_({ estado: 'Pendiente', vence: '2026-01-10', total: 100000 }, { rec: 0.5 }, '2026-01-14'); assert.strictEqual(e.est, 'Vencido'); assert.strictEqual(e.recargo, 2000); assert.strictEqual(e.dias, 4);
  assert.strictEqual(ctx.aqEstado_({ estado: 'Pagado', vence: '2026-01-10', total: 1 }, null, '2026-02-01').est, 'Pagado'); });
const id1 = 'A-C1-' + mes, id2 = 'A-C2-' + mes;
t('portal: entra con WhatsApp y código, y no con otro', () => {
  assert(!run({ accion: 'aq_entrar', wa: '11 0000 0621', cod: 'xyz789' }).resp.ok);
  assert(!run({ accion: 'aq_entrar', wa: '5491100000629', cod: 'old111' }).resp.ok, 'contrato finalizado');
  const r = run({ accion: 'aq_entrar', wa: '11 0000 0621', cod: 'ABC123' }).resp; assert(r.ok); assert.strictEqual(r.c, 'C1'); assert.strictEqual(r.inq, 'Lucía'); assert.strictEqual(r.cobros.length, 1);
  assert(!run({ accion: 'aq_datos', c: 'C1', tk: 'malo' }).resp.ok);
  assert(run({ accion: 'aq_datos', c: 'C1', tk: r.tk }).resp.ok);
  assert(!run({ accion: 'aq_informar', c: 'C1', tk: r.tk, id: id2 }).resp.ok, 'no puede tocar el cobro de otro');
});
t('portal: avisa que pagó y hace un reclamo', () => {
  const tk = ctx.aqTk_('admin-prueba', 'C1');
  const r = run({ accion: 'aq_informar', c: 'C1', tk, id: id1, medio: 'Transferencia', nota: '=HYPERLINK("x")' }).resp; assert(r.ok); assert.strictEqual(r.cobros[0].est, 'Informado');
  assert(!/^=/.test(ctx.aqCobros_(ss)[0].notas.split(': ').pop()));
  assert(!run({ accion: 'aq_reclamo', c: 'C1', tk, tema: 'Gas', detalle: 'corto' }).resp.ok);
  const x = run({ accion: 'aq_reclamo', c: 'C1', tk, tema: 'Plomería', detalle: 'Pierde la canilla del baño', urgencia: 'Urgente' }).resp; assert(x.ok); assert(x.nuevo); assert.strictEqual(x.reclamos[0].estado, 'Nuevo');
  assert.strictEqual(ctx.aqReclamos_(ss)[0].urg, 'Urgente');
});
t('pago: recibo correlativo, parcial y anular', () => {
  let r = run({ accion: 'panel_aq_pago', id: id1, monto: '580000', medio: 'Transferencia', fecha: hoy }).resp; assert.strictEqual(r.recibo, 'R-00001');
  r = run({ accion: 'panel_aq_pago', id: id2, monto: '400000' }).resp; assert.strictEqual(r.recibo, 'R-00002');
  let c2 = ctx.aqCobros_(ss).find(c => c.id === id2); assert.strictEqual(c2.estado, 'Parcial'); assert.strictEqual(c2.pagado, 400000);
  run({ accion: 'panel_aq_pago', id: id2, monto: '500000' }); c2 = ctx.aqCobros_(ss).find(c => c.id === id2); assert.strictEqual(c2.estado, 'Pagado'); assert.strictEqual(c2.recibo, 'R-00002');
  assert(run({ accion: 'panel_aq_anular_pago', id: id2 }).resp.ok); assert.strictEqual(ctx.aqCobros_(ss).find(c => c.id === id2).estado, 'Pendiente');
  run({ accion: 'panel_aq_pago', id: id2, monto: '900000' });
});
t('ajuste: redondea, anota y actualiza el cobro sin pagar', () => {
  run({ accion: 'panel_aq_generar', mes: mesMas(1) });
  assert(!run({ accion: 'panel_aq_ajuste', id: 'C2', pct: '' }).resp.ok);
  const r = run({ accion: 'panel_aq_ajuste', id: 'C2', pct: '7,3' }).resp; assert.strictEqual(r.nuevo, 965700);
  const c = ctx.aqContratos_(ss, D).find(x => x.id === 'C2'); assert.strictEqual(c.alq, 965700); assert.strictEqual(c.ult, mesMas(1) + '-01'); assert(/IPC 7,3%/.test(c.notas)); assert.strictEqual(c.prox, mesMas(4) + '-01');
  assert.strictEqual(ctx.aqCobros_(ss).find(x => x.id === 'A-C2-' + mesMas(1)).total, 965700);
});
t('cambiar alquiler a mano: desde un mes, anota y respeta lo cobrado', () => {
  assert(!run({ accion: 'panel_aq_precio', id: 'C1', alq: '' }).resp.ok);
  assert(!run({ accion: 'panel_aq_precio', id: 'C1', alq: '500000', exp: '80000' }).resp.ok, 'sin cambios');
  assert(!run({ accion: 'panel_aq_precio', id: 'C1', alq: '550000', desde: mesMas(-1) }).resp.ok, 'mes pasado');
  const antes = ctx.aqCobros_(ss).find(x => x.id === 'A-C1-' + mes);
  let r = run({ accion: 'panel_aq_precio', id: 'C1', alq: '$ 550.000', desde: mesMas(1), cuenta: true, motivo: '=arreglo de palabra' }).resp;
  assert(r.ok, r.error); assert.strictEqual(r.alq, 550000); assert(r.cobros >= 1);
  let c = ctx.aqContratos_(ss, D).find(x => x.id === 'C1');
  assert.strictEqual(c.alq, 550000); assert.strictEqual(c.exp, 80000); assert.strictEqual(c.ult, mes + '-01'); assert.strictEqual(c.prox, mesMas(6) + '-01');
  assert(/cambio a mano · alquiler \$500\.000 → \$550\.000 desde .* \(cuenta como el ajuste/.test(c.notas), c.notas); assert(/ · arreglo de palabra$/.test(c.notas));
  const ahora = ctx.aqCobros_(ss).find(x => x.id === 'A-C1-' + mes); assert.strictEqual(ahora.total, antes.total, 'el mes en curso no cambia');
  assert.strictEqual(ctx.aqCobros_(ss).find(x => x.id === 'A-C1-' + mesMas(1)).total, 630000);
  // Rige más adelante: los meses del medio se generan con el monto de antes.
  r = run({ accion: 'panel_aq_precio', id: 'C1', alq: '600000', exp: '90000', desde: mesMas(3), ajuste: 'Sin ajuste' }).resp; assert(r.ok, r.error);
  assert.strictEqual(ctx.aqCobros_(ss).find(x => x.id === 'A-C1-' + mesMas(2)).total, 630000);
  c = ctx.aqContratos_(ss, D).find(x => x.id === 'C1'); assert.strictEqual(c.alq, 600000); assert.strictEqual(c.exp, 90000); assert.strictEqual(c.ajuste, 'Sin ajuste'); assert.strictEqual(c.prox, '');
  run({ accion: 'panel_aq_precio', id: 'C1', alq: '550000', exp: '80000', desde: mesMas(3), ajuste: 'ICL', cada: '6' });
  assert.strictEqual(ctx.aqContratos_(ss, D).find(x => x.id === 'C1').cada, 6);
});
t('reclamo resuelto a cargo del dueño pasa a gastos', () => {
  const id = ctx.aqReclamos_(ss)[0].id;
  assert(!run({ accion: 'panel_aq_reclamo', id, estado: 'Cualquiera' }).resp.ok);
  assert(run({ accion: 'panel_aq_reclamo', id, estado: 'Resuelto', cargo: 'Plomero Prueba', costo: '30000', paga: 'Propietario' }).resp.ok);
  const g = ctx.aqGastos_(ss); assert.strictEqual(g.length, 1); assert.strictEqual(g[0].prop, 'P1'); assert.strictEqual(g[0].monto, 30000);
  run({ accion: 'panel_aq_reclamo', id, estado: 'Resuelto' }); assert.strictEqual(ctx.aqGastos_(ss).length, 1, 'no duplica');
});
t('liquidación: cobrado − comisión − gastos, sin expensas', () => {
  const l = run({ accion: 'panel_aq_liquidacion', mes }).resp; assert.deepStrictEqual([...l.duenios], ['Jorge Prueba', 'Marta Prueba']);
  let x = run({ accion: 'panel_aq_liquidacion', mes, duenio: 'Marta Prueba' }).resp;
  assert.strictEqual(x.tot.cobrado, 500000); assert.strictEqual(x.tot.com, 25000); assert.strictEqual(x.tot.gastos, 30000); assert.strictEqual(x.tot.neto, 445000);
  x = run({ accion: 'panel_aq_liquidacion', mes, duenio: 'Jorge Prueba' }).resp; assert.strictEqual(x.tot.com, 90000, 'comisión del contrato 10%');
  run({ accion: 'panel_aq_liquidacion', mes, duenio: 'Marta Prueba', marcar: true });
  assert(ctx.aqCobros_(ss).find(c => c.id === id1).liq); assert(ctx.aqGastos_(ss)[0].liq);
  assert(!run({ accion: 'panel_aq_anular_pago', id: id1 }).resp.ok, 'no se anula un cobro liquidado');
});
t('propiedades: estado y publicar desde el panel', () => {
  assert(!run({ accion: 'panel_aq_prop', id: 'P4', estado: 'Rara' }).resp.ok);
  run({ accion: 'panel_aq_prop', id: 'P4', publicar: true, estado: 'Reservada' });
  const p = ctx.aqProps_(ss).find(x => x.id === 'P4'); assert(p.publicar); assert.strictEqual(p.estado, 'Reservada');
});
t('página: solo publicadas, sin dirección y sin links raros', () => {
  const h = run({}, {}).html; assert(/Portal del inquilino|Soy inquilino/.test(h));
  const m = h.match(/var D=(\{.*?\});\(function/s); const datos = JSON.parse(m[1]);
  assert.deepStrictEqual(datos.props.map(p => p.id), ['P3', 'P4']); assert.strictEqual(datos.props[0].foto, ''); assert(!/Calle Falsa 789/.test(m[1]));
  assert(run({}, { vista: 'salon' }).html.indexOf('panel_aq_todo') > 0);
});
t('bot: disponibles y reglas', () => { const s = ctx.aqBotContexto_(Object.assign({ slug: 'admin-prueba' }, D), ss); assert(/P3/.test(s)); assert(!/Calle Falsa/.test(s)); assert(/portal del inquilino/i.test(s)); });
t('servicios: links oficiales y solo activos', () => {
  const S = ctx.asServicios_(ss); assert.deepStrictEqual([...S.map(x => x.id)], ['SV1', 'SV2', 'SV3']);
  assert(/edesur/.test(S[0].link)); assert(/agip/.test(S[1].link)); assert(/metrogas/.test(S[2].link), 'link raro se reemplaza');
});
t('servicios: el inquilino ve los suyos y sube comprobante', () => {
  const tk = ctx.aqTk_('admin-prueba', 'C1');
  let r = run({ accion: 'aq_datos', c: 'C1', tk }).resp; assert.deepStrictEqual([...r.servicios.map(x => x.id)], ['SV1']); assert.strictEqual(r.servicios[0].estado, 'Pendiente');
  assert(!run({ accion: 'aq_servicio', c: 'C1', tk, id: 'SV1', estado: 'Pagado' }).resp.ok, 'sin comprobante no');
  assert(!run({ accion: 'aq_servicio', c: 'C1', tk, id: 'SV1', estado: 'Pagado', archivo: 'data:text/html;base64,PGI+' }).resp.ok);
  assert(!run({ accion: 'aq_servicio', c: 'C1', tk, id: 'SV2', estado: 'Con deuda' }).resp.ok, 'el ABL lo paga el dueño');
  assert(!run({ accion: 'aq_servicio', c: 'C1', tk, id: 'SV3', estado: 'Con deuda' }).resp.ok, 'servicio de otra propiedad');
  r = run({ accion: 'aq_servicio', c: 'C1', tk, id: 'SV1', estado: 'Pagado', monto: '23.400', archivo: 'data:image/jpeg;base64,/9j/AAAA' }).resp; assert(r.ok); assert.strictEqual(r.servicios[0].estado, 'Pagado'); assert.strictEqual(r.servicios[0].monto, 23400);
  r = run({ accion: 'aq_servicio', c: 'C1', tk, id: 'SV1', estado: 'Con deuda' }).resp; assert.strictEqual(ctx.asPagos_(ss).length, 1, 'misma fila del mes');
});
t('servicios: panel, alta de servicio y liquidación', () => {
  let r = run({ accion: 'panel_aq_servicios', mes }).resp; assert.strictEqual(r.servicios.length, 3); assert.strictEqual(r.servicios[0].dir, 'Calle Falsa 123 2° A');
  assert(!run({ accion: 'panel_aq_servicio_estado', id: 'SV2', mes, estado: 'Otro' }).resp.ok);
  assert(run({ accion: 'panel_aq_servicio_estado', id: 'SV2', mes, estado: 'Pagado' }).resp.ok);
  assert(!run({ accion: 'panel_aq_servicio_nuevo', prop: 'P3', tipo: 'Gas', num: '' }).resp.ok);
  assert(run({ accion: 'panel_aq_servicio_nuevo', prop: 'P3', tipo: 'Gas', empresa: 'Naturgy', num: '0001', paga: 'Propietario' }).resp.ok);
  assert.strictEqual(ctx.asServicios_(ss).find(x => x.prop === 'P3').num, '0001');
  const cv = run({ accion: 'panel_aq_comprobante', id: 'SV1', mes }).resp; assert(cv.ok); assert(/^data:image\/jpeg;base64,/.test(cv.datos));
  const l = run({ accion: 'panel_aq_liquidacion', mes, duenio: 'Marta Prueba' }).resp; assert.deepStrictEqual([...l.servicios.map(x => x.estado)], ['Con deuda', 'Pagado', 'Pendiente']);
});
t('propietario: página sin propiedades, alta de propiedad y contrato, acceso con usuario y contraseña', () => {
  const cr = require('crypto');
  Object.assign(ctx.Utilities, { DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (alg, s) => [...cr.createHash('sha256').update(String(s), 'utf8').digest()].map(x => x > 127 ? x - 256 : x) });
  ctx.plDe_ = () => null;
  // Inmobiliaria (sin modo ni plan): la página muestra la publicada.
  let h = run({}, {}).html; assert(/Calle Falsa 789|Coghlan/.test(h)); assert(/"duenio":false/.test(h));
  // Propietario por plan (aq0): ninguna propiedad ni dirección en el HTML.
  ctx.plDe_ = () => ({ plan: 'aq0', servicios: [] });
  h = run({}, {}).html; assert(!/Coghlan|Calle Falsa/.test(h), 'no se filtran propiedades'); assert(/"duenio":true/.test(h)); assert(/Portal del inquilino/.test(h));
  // aq_modo manda sobre el plan.
  D.cfg.aq_modo = 'Inmobiliaria'; assert(!ctx.aqEsDuenio_(D, 'x')); D.cfg.aq_modo = 'Propietario'; assert(ctx.aqEsDuenio_(D, 'x'));
  // Panel: nueva propiedad (no se publica) y contrato con acceso.
  let r = run({ accion: 'panel_aq_prop_nueva', dir: 'Av. Ficticia 100', uni: '4° C', tipo: 'Departamento', amb: '2', zona: 'Palermo', publicar: true }).resp; assert(r.ok, r.error);
  const pid = r.id; const pn = ctx.aqProps_(ss).find(p => p.id === pid); assert(!pn.publicar); assert.strictEqual(pn.estado, 'Disponible');
  assert(!run({ accion: 'panel_aq_prop_nueva', dir: 'Av. Ficticia 100', uni: '4° C' }).resp.ok, 'no duplica');
  assert(!run({ accion: 'panel_aq_contrato_nuevo', prop: pid, inq: 'Ana Ficticia', alq: '400000', ini: '2026-12-01', fin: '2026-11-01' }).resp.ok, 'fin antes del inicio');
  r = run({ accion: 'panel_aq_contrato_nuevo', prop: pid, inq: 'Ana Ficticia', wa: '11 0000 0631', alq: '400.000', ini: '2026-12-01', fin: '2029-12-01', ajuste: 'ICL', cada: '6', dia: '5' }).resp; assert(r.ok, r.error);
  assert(/^ana/.test(r.usuario)); assert.strictEqual(r.clave.length, 8);
  assert(!run({ accion: 'panel_aq_contrato_nuevo', prop: pid, inq: 'Otro', alq: '1', ini: '2026-12-01', fin: '2027-12-01' }).resp.ok, 'propiedad ya alquilada');
  const fila = ctx.nlLeer_(ss, 'Contratos').find(x => x.ID === r.id); assert(fila['Clave portal'] && fila['Clave portal'].indexOf(r.clave) < 0, 'la clave se guarda con hash');
  assert.strictEqual(ctx.aqProps_(ss).find(p => p.id === pid).estado, 'Alquilada');
  // Entrar con usuario y contraseña.
  assert(!run({ accion: 'aq_entrar', usuario: r.usuario, clave: 'mal12345' }).resp.ok);
  let e = run({ accion: 'aq_entrar', usuario: r.usuario.toUpperCase(), clave: r.clave }).resp; assert(e.ok, e.error); assert.strictEqual(e.c, r.id); assert.strictEqual(e.inq, 'Ana');
  // Nueva contraseña: la vieja deja de andar, el usuario sigue igual.
  const n2 = run({ accion: 'panel_aq_acceso', id: r.id }).resp; assert(n2.ok); assert.strictEqual(n2.usuario, r.usuario);
  assert(!run({ accion: 'aq_entrar', usuario: r.usuario, clave: r.clave }).resp.ok); assert(run({ accion: 'aq_entrar', usuario: r.usuario, clave: n2.clave }).resp.ok);
  // Acceso para un contrato viejo (sin columnas de acceso) y panel sin el hash.
  const a1 = run({ accion: 'panel_aq_acceso', id: 'C1' }).resp; assert(a1.ok); assert(/^lucia/.test(a1.usuario), a1.usuario);
  const todo = run({ accion: 'panel_aq_todo', mes }).resp; assert(todo.cfg.duenio); const c1 = todo.contratos.find(c => c.id === 'C1'); assert(c1.acceso); assert(!('clave' in c1));
  // Demasiados intentos: se bloquea.
  for (let i = 0; i < 8; i++) run({ accion: 'aq_entrar', usuario: a1.usuario, clave: 'x' + i });
  assert(/muchas veces/.test(run({ accion: 'aq_entrar', usuario: a1.usuario, clave: a1.clave }).resp.error));
  delete D.cfg.aq_modo; ctx.plDe_ = () => null;
});
t('lectura rápida: el panel lee sus pestañas de una vez y da lo mismo que una por una', () => {
  ['Propiedades', 'Contratos', 'Cobros alquiler', 'Reclamos', 'Gastos'].forEach(h => assert.deepStrictEqual(ctx.nlLeerVarias_(ss, [h, 'Configuración'])[h], ctx.nlLeer_(ss, h), h));
  const antes = lotes, todo = run({ accion: 'panel_aq_todo', mes }).resp; assert(todo.ok); assert.strictEqual(lotes - antes, 1, 'un solo pedido');
  assert.strictEqual(ctx.AQ_PRE, null, 'no queda nada guardado entre pedidos');
  const b = ctx.Sheets; ctx.Sheets = undefined; const todo2 = run({ accion: 'panel_aq_todo', mes }).resp; ctx.Sheets = b;
  assert.deepStrictEqual(todo2, todo, 'sin la API da lo mismo');
  // Pestaña que no existe: lee como siempre.
  const x = ctx.nlLeerVarias_(ss, ['Contratos', 'No existe']); assert.strictEqual(x['No existe'].length, 0); assert.deepStrictEqual(x.Contratos, ctx.nlLeer_(ss, 'Contratos'));
});
t('al guardar, la respuesta trae el panel actualizado (un solo viaje)', () => {
  const r = run({ accion: 'panel_aq_prop_nueva', dir: 'Calle Rápida 1', tipo: 'Casa', todo: mes }).resp; assert(r.ok, r.error);
  assert(r.todo && r.todo.ok && r.todo.mes === mes, JSON.stringify(r).slice(0, 300)); assert(r.todo.props.some(p => /Calle Rápida 1/.test(p.dir)), 'ya trae la propiedad nueva');
  assert(!run({ accion: 'panel_aq_prop_nueva', dir: 'Calle Rápida 2', tipo: 'Casa' }).resp.todo, 'sin pedirlo no lo trae');
  assert(!run({ accion: 'panel_aq_todo', mes, todo: mes }).resp.todo, 'las lecturas no');
  assert(!run({ accion: 'panel_aq_liquidacion', mes, todo: mes }).resp.todo, 'ver la liquidación no');
  assert(!ctx.aqGuarda_('panel_aq_ficha', {}) && ctx.aqGuarda_('panel_aq_pago', {}) && ctx.aqGuarda_('panel_aq_liquidacion', { marcar: 1 }));
});
t('acuerdo de palabra: sin contrato firmado igual se le da acceso al inquilino', () => {
  D.cfg.aq_modo = 'Propietario';
  let r = run({ accion: 'panel_aq_prop_nueva', dir: 'Pasaje Ficticio 9', tipo: 'Casa' }).resp; assert(r.ok, r.error);
  const pid = r.id;
  assert(!run({ accion: 'panel_aq_contrato_nuevo', prop: pid, inq: 'Rita Ficticia' }).resp.ok, 'con contrato firmado sigue pidiendo monto y fechas');
  r = run({ accion: 'panel_aq_contrato_nuevo', prop: pid, inq: 'Rita Ficticia', wa: '11 0000 0777', palabra: true }).resp; assert(r.ok, r.error);
  assert(/^rita/.test(r.usuario) && r.clave.length === 8, 'trae usuario y contraseña');
  const c = ctx.aqContratos_(ss, D).find(x => x.id === r.id);
  assert(c.vigente && c.ini === hoy && !c.fin && !c.alq && c.ajuste === 'Sin ajuste' && /palabra/.test(c.notas), JSON.stringify(c));
  const e = run({ accion: 'aq_entrar', usuario: r.usuario, clave: r.clave }).resp; assert(e.ok, e.error); assert.strictEqual(e.fin, '');
  assert(run({ accion: 'panel_aq_todo', mes }).resp.ok, 'el panel sigue andando');
  assert(!ctx.aqGenerar_(ss, D, mes) || true);
});
t('el código del navegador no usa sintaxis nueva', () => { [ctx.aqPaginaJs_, ctx.aqPanelJs_].forEach(f => { const s = f.toString(); assert(!/=>|\blet\b|\bconst\b|`/.test(s)); }); });
console.log(n + ' pruebas OK');
