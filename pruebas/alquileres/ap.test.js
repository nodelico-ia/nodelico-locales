// Pruebas de AlquileresPlus.gs (extras de alquileres) con planillas ficticias: node pruebas/alquileres/ap.test.js
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), path = require('path');
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), mes = hoy.slice(0, 7);
const dmy = i => i.split('-').reverse().join('/');
const mesMas = n => { const p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const diasMas = n => new Date(Date.parse(hoy) + n * 864e5).toISOString().slice(0, 10);
const PROP = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
const CON = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste', 'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas'];
const COB = ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'];
const L1 = libro('L1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], []),
  Propiedades: H('P', PROP, [
    ['P01', 'Calle Falsa 123', '2° A', 'Belgrano', 'Departamento', '3', 'Marta Prueba', '5491100000611', 'Alquilada', '', '', '', '', 'FALSE'],
    ['P02', 'Calle Falsa 456', '', 'Núñez', 'Casa', '4', 'Jorge Prueba', '5491100000612', 'Alquilada', '', '', '', '', 'FALSE']]),
  Contratos: H('K', CON.concat(['Aviso fin']), [
    ['C01', 'P01', 'Lucía Prueba', '5491100000621', 'lucia@ejemplo.test', '01/06/2026', dmy(diasMas(80)), '500000', '', 'ICL', '6', '', '10', '', '', '', 'Vigente', 'abc123', '', ''],
    ['C02', 'P02', 'Pedro Prueba', '5491100000622', '', '01/02/2026', '01/02/2029', '900000', '', 'IPC', '3', '01/11/2026', '5', '', '', '', 'Vigente', 'xyz789', '', '']]),
  'Cobros alquiler': H('Co', COB, []),
  Reclamos: H('R', ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas'], []),
  Gastos: H('G', ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado'], []),
  'Servicios propiedad': H('SV', ['ID', 'Propiedad', 'Servicio', 'Empresa', 'Número de cliente', 'Titular', 'Paga', 'Link', 'Activo'], [
    ['SV1', 'P01', 'Luz', 'Edesur', '00123456', '', 'Inquilino', '', 'TRUE'], ['SV2', 'P02', 'Gas', 'Metrogas', '7700-112233', '', 'Inquilino', '', 'TRUE']]),
  'Pagos de servicios': H('PS', ['ID', 'Mes', 'Servicio', 'Propiedad', 'Estado', 'Monto', 'Comprobante', 'Fecha', 'Origen', 'Notas', 'Factura', 'Vence', 'Verificación'], []),
  Actas: H('A', ['ID', 'Fecha', 'Tipo', 'Contrato', 'Propiedad', 'Inquilino', 'Ambientes', 'Medidores', 'Llaves', 'Observaciones', 'Estado', 'Conformidad', 'Notas'], [])
});
const ICL = [['2026-06-01', 33.27], ['2026-11-30', 37.5], ['2026-12-01', 37.6], [diasMas(-1), 38.07]];
const IPC = [['2026-08-31', 1.7], ['2026-09-30', 1.9], ['2026-10-31', 2.2]];
const props = {}, fetches = [];
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Alquileres.gs'), R('apps-script/AlquileresPlus.gs'), R('apps-script/AlquileresMail.gs'), R('apps-script/Cobros_MP.gs')], { L1 }, props);
const mpLlamadas = [];
let pagoAprobado = null, ordenPagada = null;
Object.assign(ctx, {
  tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: n => '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  tuCodigo_: s => 'h' + require('crypto').createHash('md5').update(s).digest('hex').slice(0, 10), tuE_: s => String(s || ''), nlAvisar_: () => {},
  nlLinkLocal_: (a, s) => 'https://local.nodelico.com/?l=' + s, nlProp_: k => props[k] || '',
  TU_MES: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  UrlFetchApp: { fetch: (url) => { fetches.push(url); const id = +url.match(/monetarias\/(\d+)/)[1], S = id === 40 ? ICL : IPC;
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ results: [{ idVariable: id, detalle: S.map(x => ({ fecha: x[0], valor: x[1] })).reverse() }] }) }; } },
  mpConectado_: s => s === 'admin-prueba', mpToken_: () => 'TEST-123', mpPrueba_: () => true, mpFechaIso_: ms => new Date(ms).toISOString(),
  mpFetch_: (tok, met, ruta, body) => { mpLlamadas.push([met, ruta, body]); if (/\/v1\/orders$/.test(ruta)) return { c: 201, j: { id: 'ORD01TEST', checkout_url: 'https://mp/orden' } };
    if (/\/v1\/orders\?/.test(ruta)) return { c: 200, j: { data: ordenPagada ? [ordenPagada] : [] } };
    return { c: 200, j: { results: pagoAprobado ? [pagoAprobado] : [] } }; },
  DriveApp: { getFileById: () => ({ getParents: () => ({ hasNext: () => false }), getBlob: () => ({ getBytes: () => [1, 2], getContentType: () => 'image/jpeg' }), setTrashed() {} }),
    getRootFolder: () => ({ getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({ createFile: () => { const id = 'FOTO-' + (++nf); return { getId: () => id }; } }) }) },
  Utilities: Object.assign({}, ctx.Utilities, { base64Encode: a => Buffer.from(a).toString('base64') })
});
let nf = 0;
const ss = L1, D = { cfg: { nombre_local: 'Admin Prueba', tipo_negocio: 'Administración de alquileres', aq_comision: '5', whatsapp_local: '5491100000600' }, servicios: [] };
const T = { slug: 'admin-prueba' }, L = { slug: 'admin-prueba', api: 'https://api', pub: 'https://local.nodelico.com' }, lock = f => f();
const run = (b, q) => ctx.aqManejar_(q || {}, b, T, ss, D, L, lock);

let n = 0; const t = (nombre, f) => { f(); n++; console.log('  ✓ ' + nombre); };
console.log('AlquileresPlus.gs');
t('ICL: cociente entre fechas', () => {
  const c = ctx.aqContratos_(ss, D).find(x => x.id === 'C01'); assert.strictEqual(c.prox, '2026-12-01');
  const r = ctx.apIndice_(c, '2026-12-09'); assert(r.ok, r.error); assert.strictEqual(r.pct, Math.round((37.6 / 33.27 - 1) * 10000) / 100); assert(!r.provisorio); assert(/ICL del 01\/06\/2026/.test(r.detalle));
  assert(/monetarias\/40\?/.test(fetches[0]));
});
t('IPC: acumulado de los meses publicados', () => {
  const c = ctx.aqContratos_(ss, D).find(x => x.id === 'C02'); assert.strictEqual(c.prox, '2027-02-01');
  const r = ctx.apIndice_(c, '2027-01-20'); assert(r.ok, r.error); assert.strictEqual(r.pct, Math.round((1.017 * 1.019 * 1.022 - 1) * 10000) / 100); assert(r.provisorio, 'falta diciembre y enero');
  assert(run({ accion: 'panel_ap_indice', id: 'C01' }).resp.ok);
});
t('Mercado Pago: link del cobro y pago aprobado con recibo', () => {
  run({ accion: 'panel_aq_generar', mes });
  const tk = ctx.aqTk_('admin-prueba', 'C01'), id = 'A-C01-' + mes;
  let r = run({ accion: 'aq_datos', c: 'C01', tk }).resp; assert(r.extra.mp); assert(r.extra.fin && r.extra.fin.dias === 80);
  assert(!run({ accion: 'aq_mp', c: 'C01', tk, id: 'A-C02-' + mes }).resp.ok, 'no el cobro de otro');
  r = run({ accion: 'aq_mp', c: 'C01', tk, id }).resp; assert(r.ok); assert.strictEqual(r.link, 'https://mp/orden');
  const pref = mpLlamadas.find(x => /\/v1\/orders$/.test(x[1]))[2]; assert.strictEqual(pref.external_reference, 'admin-prueba__aq__' + id); assert.strictEqual(pref.items[0].unit_price, '500000.00');
  assert.strictEqual(pref.total_amount, '500000.00'); assert.strictEqual(pref.type, 'online'); assert.strictEqual(pref.expiration_time, 'P3D');
  assert(/#inquilino$/.test(pref.config.online.success_url));
  assert(JSON.parse(props.APMP_admin_prueba || props['APMP_admin-prueba'])[id]);
  ordenPagada = { id: 'ORD01TEST', status: 'processed', status_detail: 'accredited', total_paid_amount: '500000.00', currency: 'ARS', external_reference: 'admin-prueba__aq__' + id, last_updated_date: hoy + 'T10:00:00Z',
    transactions: { payments: [{ id: 'PAY01', reference_id: '999', status: 'processed', payment_method: { id: 'visa', type: 'credit_card', installments: 1 } }] } };
  pagoAprobado = ctx.mpPagoDeOrden_(ordenPagada);
  r = run({ accion: 'aq_datos', c: 'C01', tk }).resp; assert.strictEqual(r.cobros[0].est, 'Pagado'); assert.strictEqual(r.cobros[0].recibo, 'R-00001');
  const cb = ctx.aqCobros_(ss).find(x => x.id === id); assert.strictEqual(cb.medio, 'Mercado Pago'); assert(/MP #999/.test(cb.notas));
  assert.deepStrictEqual(JSON.parse(props['APMP_admin-prueba']), {});
  assert.strictEqual(ctx.apMpPago_(ss, 'admin-prueba', id, pagoAprobado).estado, 'Pagado'); assert.strictEqual(ctx.aqCobros_(ss).filter(x => x.recibo).length, 1, 'no duplica');
  assert(!run({ accion: 'aq_mp', c: 'C01', tk, id }).resp.ok, 'ya pagado');
});
t('fin de contrato: lista, aviso por WhatsApp y mail a 90 días', () => {
  const v = run({ accion: 'panel_ap_vencimientos' }).resp; assert.strictEqual(v.lista.length, 1); assert.strictEqual(v.lista[0].id, 'C01');
  run({ accion: 'panel_ap_avisado', id: 'C01', a: 'dueño' }); assert(/wa dueño/.test(ctx.apVencimientos_(ss, D)[0].avisos));
});
t('portal del propietario: token, datos y nada de otros dueños', () => {
  assert(!run({ accion: 'ap_duenio', tk: 'malo' }).resp.ok);
  const lista = run({ accion: 'panel_ap_duenios' }).resp.lista; assert.strictEqual(lista.length, 2);
  const marta = lista.find(x => x.duenio === 'Marta Prueba'); assert(/vista=propietario#p=h/.test(marta.link)); assert(/\?l=admin-prueba&vista/.test(marta.link));
  const tk = marta.link.split('#p=')[1], r = run({ accion: 'ap_duenio', tk, mes }).resp; assert(r.ok, r.error);
  assert.strictEqual(r.duenio, 'Marta Prueba'); assert.strictEqual(r.contratos.length, 1); assert.strictEqual(r.contratos[0].cobro.est, 'Pagado'); assert.strictEqual(r.liq.tot.neto, 475000);
  assert.strictEqual(r.hist.length, 6); assert.strictEqual(r.hist[5].neto, 475000); assert(!JSON.stringify(r).includes('Pedro'));
  const h = run({}, { vista: 'propietario' }).html; assert(/Portal del propietario/.test(h)); assert(/noindex/.test(h));
});
t('importar: arma propiedades y contratos, no duplica', () => {
  const F = [{ dir: 'Av. Nueva 10', uni: '1° A', duenio: 'Ana Dueña', waD: '11 2233 4455', inq: 'Juan Inquilino', wa: '11 6677 8899', ini: '01/03/2026', fin: '28/02/2029', alq: '$ 650.000', ajuste: 'icl', cada: '6', dia: '10' },
    { dir: 'Av. Nueva 10', uni: '2° B', duenio: 'Ana Dueña', alq: '700000' }, { dir: 'Calle Falsa 123', uni: '2° A', inq: 'Lucía Prueba', alq: '1' }, { dir: '', inq: 'Sin dirección' }, { dir: 'Av. Mala 1', inq: 'X', alq: '1', ini: '32/13/2026' }];
  let r = run({ accion: 'panel_ap_importar', filas: F, probar: true }).resp; assert(r.ok); assert.strictEqual(r.props, 3); assert.strictEqual(r.contratos, 1); assert.strictEqual(r.saltadas.length, 1); assert.strictEqual(r.errores.length, 2);
  assert.strictEqual(ctx.aqProps_(ss).length, 2, 'probar no escribe');
  r = run({ accion: 'panel_ap_importar', filas: F }).resp; assert.strictEqual(r.props, 3);
  const P = ctx.aqProps_(ss); assert.deepStrictEqual([...P.map(p => p.id)], ['P01', 'P02', 'P03', 'P04', 'P05']); assert.strictEqual(P[3].estado, 'Disponible'); assert.strictEqual(P[3].pedido, 700000);
  const c = ctx.aqContratos_(ss, D).find(x => x.inq === 'Juan Inquilino'); assert.strictEqual(c.id, 'C03'); assert.strictEqual(c.alq, 650000); assert.strictEqual(c.ajuste, 'ICL'); assert.strictEqual(c.ini, '2026-03-01'); assert(c.cod.length === 6); assert.strictEqual(c.wa, '1166778899');
  r = run({ accion: 'panel_ap_importar', filas: F.slice(0, 1), probar: true }).resp; assert.strictEqual(r.props + r.contratos, 0, 'segunda vez no carga nada');
});
t('actas: crear, fotos, enviar y conformidad del inquilino', () => {
  let r = run({ accion: 'panel_ap_acta_nueva', con: 'C01', tipo: 'Entrega' }).resp; assert(r.ok); const id = r.id;
  let a = run({ accion: 'panel_ap_acta', id }).resp.acta; assert.deepStrictEqual([...a.amb.map(x => x.n)], ['Entrada y living', 'Cocina', 'Baño', 'Dormitorio 1', 'Dormitorio 2']);
  assert(!run({ accion: 'panel_ap_acta_foto', id, i: 1, archivo: 'data:text/html;base64,AA' }).resp.ok);
  const f = run({ accion: 'panel_ap_acta_foto', id, i: 1, archivo: 'data:image/jpeg;base64,/9j/AA' }).resp; assert(f.ok);
  const amb = a.amb.map((x, i) => Object.assign({}, x, { f: i === 1 ? [f.fid, 'FOTO-INVENTADA'] : [], o: i === 1 ? 'Mesada sana' : '' }));
  assert(run({ accion: 'panel_ap_acta_guardar', id, amb, med: { luz: '123' }, llaves: '3 llaves', obs: 'ok' }).resp.ok);
  a = run({ accion: 'panel_ap_acta', id }).resp.acta; assert.deepStrictEqual([...a.amb[1].f], [f.fid], 'no acepta fotos inventadas'); assert.strictEqual(a.med.luz, '123');
  const tk = ctx.aqTk_('admin-prueba', 'C01');
  assert.strictEqual(run({ accion: 'aq_datos', c: 'C01', tk }).resp.extra.actas.length, 0, 'borrador no se ve');
  run({ accion: 'panel_ap_acta_enviar', id });
  let d = run({ accion: 'aq_datos', c: 'C01', tk }).resp; assert.strictEqual(d.extra.actas.length, 1);
  assert(run({ accion: 'aq_acta_foto', c: 'C01', tk, acta: id, fid: f.fid }).resp.ok); assert(!run({ accion: 'aq_acta_foto', c: 'C01', tk, acta: id, fid: 'OTRA' }).resp.ok);
  assert(!run({ accion: 'aq_acta_ok', c: 'C02', tk: ctx.aqTk_('admin-prueba', 'C02'), acta: id }).resp.ok, 'otro inquilino no');
  d = run({ accion: 'aq_acta_ok', c: 'C01', tk, acta: id }).resp; assert.strictEqual(d.extra.actas[0].estado, 'Conforme'); assert(/Lucía Prueba/.test(d.extra.actas[0].conf));
  assert(!run({ accion: 'panel_ap_acta_guardar', id, amb: [] }).resp.ok, 'conforme no se edita');
  const marta = run({ accion: 'panel_ap_duenios' }).resp.lista.find(x => x.duenio === 'Marta Prueba'), tkd = marta.link.split('#p=')[1];
  assert.strictEqual(run({ accion: 'ap_duenio', tk: tkd }).resp.actas.length, 1); assert(run({ accion: 'ap_foto', tk: tkd, fid: f.fid }).resp.ok);
  const jorge = run({ accion: 'panel_ap_duenios' }).resp.lista.find(x => x.duenio === 'Jorge Prueba'); assert(!run({ accion: 'ap_foto', tk: jorge.link.split('#p=')[1], fid: f.fid }).resp.ok);
});
t('facturas: datos del texto y deuda anterior', () => {
  const x = ctx.apFacturaTexto_('Edesur. Cliente 00123456. Vencimiento: 18/12/2026. Total a pagar $ 23.450,10. Deuda anterior $ 0,00');
  assert.strictEqual(x.vencimiento, '2026-12-18'); assert.strictEqual(x.total, 23450); assert.strictEqual(x.deuda_anterior, 0);
  const s = ctx.asServicios_(ss).find(y => y.id === 'SV2'), msg = { getDate: () => new Date() };
  ctx.apRegistrarFactura_(ss, s, { vencimiento: mesMas(1) + '-10', total: 18700, deuda_anterior: 0 }, null, msg);
  let P = ctx.asPagos_(ss); assert.strictEqual(P.find(p => p.mes === mesMas(1)).monto, 18700); assert.strictEqual(P.find(p => p.mes === mes).estado, 'Pagado', 'sin deuda anterior: el mes anterior quedó pago');
  ctx.apRegistrarFactura_(ss, s, { vencimiento: mesMas(2) + '-10', total: 20000, deuda_anterior: 18700 }, null, msg);
  P = ctx.asPagos_(ss); assert.strictEqual(P.find(p => p.mes === mesMas(1)).estado, 'Con deuda');
});
t('código del navegador en ES5', () => { [ctx.apPanelJs_, ctx.apPaginaJs_, ctx.apPropietarioJs_, ctx.aqPanelJs_, ctx.aqPaginaJs_].forEach(f => { const s = f.toString(); assert(!/=>|\blet\b|\bconst\b|`/.test(s), f.name); }); });
console.log(n + ' pruebas OK');
