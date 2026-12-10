// Prueba de Cobros_MP.gs con Mercado Pago simulado (no llama a Mercado Pago). Correr: node pruebas/cobros_mp/mp.test.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const { libro, fmt } = require('../caja/mock');
const GS = path.join(__dirname, '../../apps-script/');
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

function base(props, libros, MP) {
  const ctx = {
    console: { log() {}, error: (...a) => console.error(...a) }, NL_TZ: 'America/Argentina/Buenos_Aires',
    SpreadsheetApp: { flush() {}, openById: id => libros[id], CopyPasteType: {}, newDataValidation: () => ({}) },
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => Object.assign({}, props), getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, setProperties: o => Object.assign(props, o), deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => ctx.CACHE[k] || null, put: (k, v) => { ctx.CACHE[k] = v; } }) }, CACHE: {},
    Utilities: { formatDate: (d, tz, f) => f.indexOf("'T'") >= 0 ? d.toISOString() : fmt(d, tz, f), getUuid: () => 'u' + Math.random(), computeHmacSha256Signature: (a, b) => [...require('crypto').createHmac('sha256', b).update(a).digest()],
      base64EncodeWebSafe: b => Buffer.from(b).toString('base64url') },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }) },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: {} },
    HtmlService: { createHtmlOutput: h => ({ h, setTitle() { return this; }, addMetaTag() { return this; } }) },
    UrlFetchApp: { fetch: (u, o) => { const r = MP(u, o || {}); return { getResponseCode: () => r[0], getContentText: () => JSON.stringify(r[1]) }; } }
  };
  // Lo mínimo de Pagina_Local.gs / Turnos_Local.gs que usa el módulo.
  const enc = sh => (sh.v[2] || []).map(String);
  Object.assign(ctx, {
    nlProp_: k => props[k] || '',
    nlEncabezados_: enc,
    nlLeer_: (ss, h) => { const sh = ss.getSheetByName(h); if (!sh) return []; const c = enc(sh); return sh.v.slice(3).filter(r => r.some(x => x !== '' && x != null)).map(r => { const o = {}; c.forEach((k, i) => o[k] = r[i] == null ? '' : String(r[i])); return o; }); },
    nlAgregar_: (ss, h, o) => { const sh = ss.getSheetByName(h), c = enc(sh); sh.v.push(c.map(k => o[k] == null ? '' : String(o[k]))); },
    nlActualizar_: (ss, h, key, o, crear) => { const sh = ss.getSheetByName(h), c = enc(sh), i = c.indexOf(key); const row = sh.v.slice(3).find(r => String(r[i]) === String(o[key]));
      if (!row) { if (crear) ctx.nlAgregar_(ss, h, o); return; } Object.keys(o).forEach(k => { const j = c.indexOf(k); if (j >= 0) row[j] = String(o[k]); }); },
    nlAvisar_: (L, t, d) => { ctx.AVISOS.push([t, d]); }, AVISOS: [],
    tuNum_: v => +String(v == null ? '' : v).replace(/[^\d]/g, '') || 0,
    tuSi_: v => /^s[ií]/i.test(String(v || '').trim()),
    tuHoy_: () => hoy, tuIsoDe_: v => { const m = String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; },
    tuDdmm_: iso => dmy(iso), tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: v => '$' + v, tuEtiqueta_: i => i, tuHora_: m => m, tuMin_: h => h,
    tuJ_: o => JSON.stringify(o), TU_DIAS: []
  });
  vm.createContext(ctx);
  return ctx;
}
function reforzar(ss) { const o = ss.insertSheet; ss.insertSheet = nm => Object.assign(o(nm), { getMaxColumns: () => 26, deleteColumns() {}, deleteRows() {}, setHiddenGridlines() {} }); return ss; }
function correr(ctx, files) { files.forEach(f => vm.runInContext(fs.readFileSync(GS + f, 'utf8'), ctx, { filename: f })); }

// ── Mercado Pago simulado (API de Orders + lo viejo para cobros armados antes del cambio) ──
const MPdb = { orders: {}, n: 0, pagos: {}, intents: {} };
const REF_OK = /^[A-Za-z0-9_-]{1,64}$/;
function MP(u, o) {
  const body = o.payload ? JSON.parse(o.payload) : null, m = (o.method || 'get').toLowerCase(), h = o.headers || {};
  if (!/Bearer (TEST|APP_USR)-/.test(h.Authorization || '') && !/oauth/.test(u)) return [401, { message: 'unauthorized' }];
  if (/\/v1\/orders$/.test(u) && m === 'post') {
    if (!h['X-Idempotency-Key']) return [400, { message: 'idempotency' }];
    if (!REF_OK.test(body.external_reference || '')) return [400, { message: 'external_reference inválida' }];
    const id = 'ORDTST' + (++MPdb.n);
    if (body.type === 'online') {
      const suma = body.items.reduce((t, x) => t + (+x.unit_price) * x.quantity, 0);
      if (typeof body.total_amount !== 'string' || Math.abs(suma - +body.total_amount) > 0.001 || body.processing_mode !== 'manual') return [400, { message: 'total_amount' }];
      MPdb.orders[id] = Object.assign({ id, status: 'created', status_detail: 'created', total_paid_amount: '0.00', currency: 'ARS', checkout_url: 'https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=' + id }, body);
    } else if (body.type === 'point') {
      if (!body.config.point.terminal_id || typeof body.transactions.payments[0].amount !== 'string') return [400, { message: 'point' }];
      MPdb.orders[id] = Object.assign({ id, status: 'at_terminal', status_detail: 'at_terminal', currency: 'ARS' }, body);
    } else return [400, {}];
    return [201, MPdb.orders[id]];
  }
  let k = u.match(/\/v1\/orders\/([A-Z0-9]+)\/cancel$/); if (k && m === 'post') { const x = MPdb.orders[k[1]]; if (!x) return [404, {}]; if (x.status === 'at_terminal' && !h['x-allow-cancelable-status']) return [409, {}]; x.status = 'canceled'; return [200, x]; }
  k = u.match(/\/v1\/orders\/([A-Z0-9]+)$/); if (k && m === 'get') return MPdb.orders[k[1]] ? [200, MPdb.orders[k[1]]] : [404, {}];
  if (/\/v1\/orders\?/.test(u) && m === 'get') {
    if (!/begin_date=/.test(u) || !/end_date=/.test(u)) return [400, { message: 'missing_required_params' }];
    const ref = decodeURIComponent(u.match(/external_reference=([^&]+)/)[1]); return [200, { data: Object.values(MPdb.orders).filter(x => x.external_reference === ref) }];
  }
  if (/\/terminals\/v1\/list/.test(u)) return [200, { data: { terminals: [{ id: 'PAX_A910__SMARTPOS1', operating_mode: 'STANDALONE' }] } }];
  if (/\/terminals\/v1\/setup$/.test(u) && m === 'patch') return [200, { terminals: [{ id: body.terminals[0].id, operating_mode: body.terminals[0].operating_mode }] }];
  if (/\/users\/me$/.test(u)) return [200, { id: 555 }];
  // Lo viejo
  k = u.match(/\/v1\/payments\/(\d+)$/); if (k) return MPdb.pagos[k[1]] ? [200, MPdb.pagos[k[1]]] : [404, {}];
  if (/\/v1\/payments\/search/.test(u)) { const ref = decodeURIComponent(u.match(/external_reference=([^&]+)/)[1]); return [200, { results: Object.values(MPdb.pagos).filter(p => p.external_reference === ref) }]; }
  k = u.match(/payment-intents\/([^/?]+)$/); if (k && m === 'get') return MPdb.intents[k[1]] ? [200, MPdb.intents[k[1]]] : [404, {}];
  if (/oauth\/token/.test(u)) return body.code === 'BUEN' ? [200, { access_token: 'APP_USR-nuevo', refresh_token: 'TG-1', expires_in: 15552000, user_id: 99 }] : [400, {}];
  if (/\/checkout\/preferences$/.test(u) || /payment-intents$/.test(u)) return [410, { message: 'ya no se usa' }];
  return [404, {}];
}
let PID = 1000;
// Paga una order (como si el cliente pagara con el link, el QR o el Point).
function pagarOrden(id, monto, tipo) {
  const x = MPdb.orders[id]; x.status = 'processed'; x.status_detail = 'accredited'; x.total_paid_amount = (+monto).toFixed(2); x.last_updated_date = new Date().toISOString();
  x.transactions = { payments: [{ id: 'PAY' + (++PID), reference_id: String(PID), amount: (+monto).toFixed(2), status: 'processed', status_detail: 'accredited', payment_method: { id: 'visa', type: tipo || 'credit_card', installments: 1 } }] };
  return x;
}
const ordDe = (ss, cid) => JSON.parse(c.mpFila_(ss, cid).Items).ord;
// Lo viejo: pago de una preferencia armada antes del cambio
function pagar(ref, monto, tipo) { const id = String(++PID); MPdb.pagos[id] = { id: +id, status: 'approved', external_reference: ref, transaction_amount: monto, currency_id: 'ARS', payment_type_id: tipo || 'credit_card', payment_method_id: 'visa', installments: 1 }; return id; }

// ═══ 1. Canchas (Canchas.gs) ═══
const CA = reforzar(libro('CA', {
  'Configuración': H('C', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['nombre_local', '', 'Complejo Ficticio', ''], ['comercio_id', '', 'CAN-1', '']]),
  Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'], [
    ['CAN-1', 'T-1', dmy(hoy), '19:00', '60', 'Pádel (1 hora)', 'Pádel 1', 'Juan Ficticio', '5491100000001', '28000', 'Confirmado', 'Página', ''],
    ['CAN-1', 'T-2', dmy(hoy), '20:00', '60', 'Pádel (1 hora)', 'Pádel 2', 'Ana Ficticia', '5491100000002', '28000', 'Seña pendiente', 'Página', '']]),
  Caja: H('Caja', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Tipo', 'Concepto', 'Cancha', 'Turno_ID', 'Cantidad', 'Monto', 'Medio', 'Estado', 'Notas'], []),
  Buffet: H('B', ['Producto', 'Categoría', 'Precio', 'Costo', 'Stock', 'Activo'], [['Gatorade', 'Bebidas', '2800', '1500', '24', 'Sí'], ['Pancho', 'Comida', '2500', '', '', 'Sí']])
}));
const props = { MP_TOKEN_complejo: 'TEST-123', API_URL: 'https://script.google.com/macros/s/X/exec' };
let c = base(props, { CA }, MP);
c.tuLocales_ = () => ({ complejo: { sheet: 'CA', cid: 'CAN-1' } });
c.tuDatos_ = () => ({ cancha: true, cfg: Object.fromEntries(c.nlLeer_(CA, 'Configuración').map(r => [r.Clave, r.Valor])) });
correr(c, ['Canchas.gs', 'Cobros_MP.gs']);
const L = { slug: 'complejo', cid: 'CAN-1', api: props.API_URL };
let D = c.tuDatos_();
const cuenta = () => c.mpManejar_({}, { accion: 'panel_mp_cuenta' }, {}, CA, c.tuDatos_(), L, f => f()).resp;

// Ticket: turno + buffet
let r = c.mpNuevo_(CA, D, L, { turno: 'T-1', items: [{ p: 'Gatorade', n: 2 }, { p: 'Pancho', n: 1 }], via: 'qr' }, 'Caja');
ok(r.ok && r.total === 28000 + 5600 + 2500, 'total del ticket ' + JSON.stringify(r));
ok(/checkout\/v1\/redirect\?order_id=ORDTST/.test(r.link) && r.prueba, 'link de la order');
let ord = MPdb.orders[ordDe(CA, r.id)];
ok(ord.type === 'online' && ord.external_reference === 'complejo__' + r.id && ord.items.length === 3 && ord.total_amount === '36100.00' && ord.expiration_time === 'P1D', 'order ' + JSON.stringify(ord));
ok(c.mpManejar_({}, { accion: 'panel_mp_ver', id: r.id }, {}, CA, D, L, f => f()).resp.estado === 'Pendiente', 'pendiente');
// Pago de menos: no se carga
pagarOrden(ord.id, 1000);
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Pendiente', 'pago de menos no carga');
// Aviso de Mercado Pago (Webhook de la app: tópico order, con user_id de la cuenta del local)
props.MP_USER_complejo = '555';
pagarOrden(ord.id, r.total, 'debit_card');
let w = c.mpInterceptar_({ parameter: { ml: 'mpc', 'data.id': ord.id, type: 'order' } }, { action: 'order.processed', type: 'order', user_id: 555, data: { id: ord.id } });
ok(JSON.parse(w.t).ok, 'webhook responde');
let caja = c.nlLeer_(CA, 'Caja');
ok(caja.length === 2 && caja.find(x => x.Tipo === 'Cancha' && x.Turno_ID === 'T-1' && x.Monto === '28000' && x.Medio === 'Tarjeta'), 'turno cobrado en caja ' + JSON.stringify(caja));
ok(caja.find(x => x.Tipo === 'Buffet' && x.Monto === '8100'), 'buffet en caja');
ok(c.nlLeer_(CA, 'Buffet').find(x => x.Producto === 'Gatorade').Stock === '22', 'baja stock');
let f = c.mpFila_(CA, r.id); ok(f.Estado === 'Pagado' && f.Cargado === 'Sí' && /Débito/.test(f['Medio MP']) && f['Pago MP'] === String(PID), 'fila pagada ' + JSON.stringify(f));
// Aviso repetido: no duplica
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 555, data: { id: ord.id } });
ok(c.nlLeer_(CA, 'Caja').length === 2, 'no duplica');
c.nlActualizar_(CA, 'Cobros_MP', 'ID', { ID: r.id, Estado: 'Pendiente' }, false); // como si la planilla no estuviera al día
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 555, data: { id: ord.id } });
ok(c.nlLeer_(CA, 'Caja').length === 2, 'aviso doble con planilla atrasada no duplica');
c.nlActualizar_(CA, 'Cobros_MP', 'ID', { ID: r.id, Estado: 'Pagado' }, false);
ok(c.mpManejar_({}, { accion: 'panel_mp_ver', id: r.id }, {}, CA, D, L, f => f()).resp.estado === 'Pagado', 'panel ve pagado');
// Webhook de otra cuenta / order inexistente
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 777, data: { id: 'ORDAJENA' } });
ok(c.nlLeer_(CA, 'Caja').length === 2, 'otra cuenta ignorada');
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 555, data: { id: 'ORDNOEXISTE' } });
ok(c.nlLeer_(CA, 'Caja').length === 2, 'order inexistente no carga');
// Sin webhook: el panel lo encuentra consultando la order
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 2 }], via: 'link' }, 'Caja'); pagarOrden(ordDe(CA, r.id), 5000, 'account_money');
let v = c.mpManejar_({}, { accion: 'panel_mp_ver', id: r.id }, {}, CA, D, L, f => f()).resp;
ok(v.estado === 'Pagado' && v.medio === 'Dinero en Mercado Pago' && c.nlLeer_(CA, 'Caja').some(x => x.Monto === '5000' && x.Medio === 'Mercado Pago'), 'panel encuentra el pago');
// Sin user_id guardado: lo encuentra por la marca en caché de la order
delete props.MP_USER_complejo;
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 1 }], via: 'qr' }, 'Caja'); ord = MPdb.orders[ordDe(CA, r.id)]; pagarOrden(ord.id, 2500);
c.mpInterceptar_({ parameter: { ml: 'mpc', 'data.id': ord.id, type: 'order' } }, { type: 'order', user_id: 555, data: { id: ord.id } });
ok(c.mpFila_(CA, r.id).Estado === 'Pagado', 'aviso por caché');
// Link vencido
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 1 }], via: 'link' }, 'Caja'); MPdb.orders[ordDe(CA, r.id)].status = 'expired';
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Vencido' && c.mpFila_(CA, r.id).Estado === 'Vencido', 'vencido');
// Cobro viejo (preferencia armada antes del cambio): se sigue encontrando
c.nlAgregar_(CA, 'Cobros_MP', { ID: 'MP-VIEJO-1', Origen: 'Caja', Items: JSON.stringify({ tm: 0, it: [{ p: 'Pancho', n: 1 }] }), Total: 2500, Estado: 'Pendiente', Link: 'https://mp/pref' });
pagar('complejo|MP-VIEJO-1', 2500);
ok(c.mpRevisar_(CA, 'complejo', 'MP-VIEJO-1', null).estado === 'Pagado', 'cobro viejo por preferencia');
pid = pagar('complejo|MP-VIEJO-2', 2500);
c.nlAgregar_(CA, 'Cobros_MP', { ID: 'MP-VIEJO-2', Origen: 'Caja', Items: JSON.stringify({ tm: 0, it: [{ p: 'Pancho', n: 1 }] }), Total: 2500, Estado: 'Pendiente' });
c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo', type: 'payment', 'data.id': pid } }, {});
ok(c.mpFila_(CA, 'MP-VIEJO-2').Estado === 'Pagado', 'aviso viejo (notification_url) sigue andando');
// Errores
ok(c.mpNuevo_(CA, D, L, { items: [{ p: 'Gatorade', n: 50 }] }, 'Caja').error === 'De Gatorade quedan 22.', 'stock');
ok(c.mpNuevo_(CA, D, L, { turno: 'T-1' }, 'Caja').error.indexOf('ya está cobrado') > 0, 'turno ya cobrado');
ok(c.mpNuevo_(CA, D, L, { items: [{ p: 'Cerveza', n: 1 }] }, 'Caja').ok === false, 'producto inexistente');
ok(c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho' }], via: 'point' }, 'Caja').error.indexOf('Elegí el Point') === 0, 'sin point');
// Point
let cu = cuenta(); ok(cu.conectado && cu.devices.length === 1 && cu.prueba, 'cuenta ' + JSON.stringify(cu));
ok(c.mpManejar_({}, { accion: 'panel_mp_point', device: 'PAX_A910__SMARTPOS1' }, {}, CA, c.tuDatos_(), L, f => f()).resp.ok, 'elegir point');
D = c.tuDatos_(); ok(D.cfg.mp_point === 'PAX_A910__SMARTPOS1', 'point guardado');
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Gatorade', n: 1 }], via: 'point' }, 'Caja');
ord = MPdb.orders[c.mpFila_(CA, r.id).Point];
ok(r.ok && r.point && ord.type === 'point' && ord.transactions.payments[0].amount === '2800.00' && ord.config.point.terminal_id === 'PAX_A910__SMARTPOS1' && ord.external_reference === 'complejo__' + r.id, 'order de Point');
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Pendiente', 'point pendiente');
props.MP_USER_complejo = '555';
pagarOrden(ord.id, 2800);
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', action: 'order.processed', user_id: 555, data: { id: ord.id } });
ok(c.mpFila_(CA, r.id).Estado === 'Pagado' && c.nlLeer_(CA, 'Buffet').find(x => x.Producto === 'Gatorade').Stock === '21', 'point pagado por aviso');
// Point que el cliente rechaza
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 1 }], via: 'point' }, 'Caja'); MPdb.orders[c.mpFila_(CA, r.id).Point].status = 'failed';
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Cancelado', 'point rechazado');
// Cancelar (Point en la pantalla del posnet)
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 1 }], via: 'point' }, 'Caja');
ok(c.mpManejar_({}, { accion: 'panel_mp_cancelar', id: r.id }, {}, CA, D, L, f => f()).resp.ok && c.mpFila_(CA, r.id).Estado === 'Cancelado' && MPdb.orders[c.mpFila_(CA, r.id).Point].status === 'canceled', 'cancelar');
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Cancelado', 'sigue cancelado');
// Cancelar algo que ya se pagó: no se cancela y queda cargado
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 1 }], via: 'link' }, 'Caja'); pagarOrden(ordDe(CA, r.id), 2500);
v = c.mpManejar_({}, { accion: 'panel_mp_cancelar', id: r.id }, {}, CA, D, L, f => f()).resp;
ok(!v.ok && /ya se pagó/.test(v.error) && c.mpFila_(CA, r.id).Estado === 'Pagado', 'no cancela lo pagado');
// Seña online
const S = { nombre: 'Pádel (1 hora)', sena: 10000 };
let link = c.mpSenaLink_(CA, D, L, S, 'T-2', 'Ana', false);
ok(/order_id=ORDTST/.test(link), 'link de seña');
ok(c.mpSenaLink_(CA, D, L, S, 'T-2', 'Ana', true) === '', 'panel no pide seña por MP');
const fs2 = c.nlLeer_(CA, 'Cobros_MP').filter(x => x.Origen === 'Seña')[0];
ok(fs2 && fs2.Total === '10000' && MPdb.orders[JSON.parse(fs2.Items).ord].expiration_time === 'PT60M', 'seña con vencimiento');
pagarOrden(JSON.parse(fs2.Items).ord, 10000, 'account_money');
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 555, data: { id: JSON.parse(fs2.Items).ord } });
ok(c.nlLeer_(CA, 'Turnos').find(x => x.ID === 'T-2').Estado === 'Confirmado', 'seña confirma el turno');
ok(c.nlLeer_(CA, 'Caja').some(x => x.Turno_ID === 'T-2' && x.Monto === '10000'), 'seña en caja');
ok(c.AVISOS.some(a => a[0] === 'pago_mp' && a[1].origen === 'Seña'), 'aviso al dueño por la seña');
// Sin conexión
props.MP_TOKEN_complejo = '';
ok(c.mpSenaLink_(CA, D, L, S, 'T-2', 'Ana', false) === '', 'sin MP usa el link fijo');
ok(c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho' }] }, 'Caja').error.indexOf('conectá') > 0, 'sin conexión');
ok(cuenta().conectado === false && cuenta().url === '', 'sin app no hay url');
// Token a mano: guarda la cuenta para reconocer los avisos
c.Logger = { log: () => {} }; c.mpCargarToken('complejo', 'TEST-123'); ok(props.MP_USER_complejo === '555', 'user_id al cargar token');
props.MP_TOKEN_complejo = '';
// OAuth
props.MP_CLIENT_ID = '123'; props.MP_CLIENT_SECRET = 's';
const url = cuenta().url; ok(/auth\.mercadopago\.com\/authorization\?client_id=123/.test(url), 'url conectar');
const st = decodeURIComponent(url.match(/state=([^&]+)/)[1]);
ok(/^Mercado Pago quedó conectado/.test(c.mpInterceptar_({ parameter: { code: 'BUEN', state: st } }, {}).h.match(/<h1[^>]*>([^<]+)/)[1]) && props.MP_TOKEN_complejo === 'APP_USR-nuevo' && props.MP_REFRESH_complejo === 'TG-1' && props.MP_USER_complejo === '99', 'oauth ok');
ok(/venció/.test(c.mpInterceptar_({ parameter: { code: 'BUEN', state: st.replace(/.$/, 'x') } }, {}).h), 'firma falsa');
ok(c.mpManejar_({}, { accion: 'panel_mp_desconectar' }, {}, CA, D, L, f => f()).resp.ok && !props.MP_TOKEN_complejo, 'desconectar');
// Panel UI
ok(/NLMP/.test(c.mpPanelUi_(D, L, 'k')) && /qrcodejs\/1\.0\.0/.test(c.mpPanelUi_(D, L, 'k')), 'ui');
try { fs.mkdirSync('/tmp/claude-0', { recursive: true }); fs.writeFileSync('/tmp/claude-0/mp_ui.html', c.mpPanelUi_(D, L, 'k')); } catch (e) {}

// ═══ 2. Peluquería / estética (Caja_Turnos.gs) ═══
const BE = reforzar(libro('BE', {
  'Configuración': H('C', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['nombre_local', '', 'Estudio Ficticio', '']]),
  Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas', 'Cobrado', 'Medio de pago'], [
    ['B', 'T-9', dmy(hoy), '10:00', '90', 'Color', 'Ana', 'Laura Ficticia', '5491100000009', '30000', 'Llegó', 'Panel', '', '', ''],
    ['B', 'T-8', dmy(hoy), '12:00', '90', 'Color', 'Ana', 'Sofía Ficticia', '5491100000008', '30000', 'Seña pendiente', 'Página', '', '', '']]),
  Cobros: H('Cobros', ['ID', 'Fecha', 'Hora', 'Turno', 'Cliente', 'WhatsApp', 'Detalle', 'Cantidad', 'Tipo', 'Profesional', 'Monto', 'Medio', 'Propina', 'Quién cobró', 'Estado', 'Notas'], []),
  Productos: H('P', ['Producto', 'Tipo', 'Precio venta', 'Costo', 'Stock', 'Stock mínimo', 'Unidad', 'Activo'], [['Shampoo', 'Venta', '9000', '4000', '5', '2', 'u', 'Sí']]),
  Movimientos_Stock: H('M', ['Fecha y hora', 'Producto', 'Cantidad', 'Motivo', 'Stock después', 'Quién', 'Detalle'], []),
  Cierres_Caja: H('Ci', ['Fecha', 'Hora'], [])
}));
const p2 = { MP_TOKEN_estudio: 'TEST-9' };
c = base(p2, { BE }, MP);
c.tuLocales_ = () => ({ estudio: { sheet: 'BE', cid: 'B' } });
c.tuDatos_ = () => ({ cancha: false, cfg: {} });
correr(c, ['Caja_Turnos.gs', 'Cobros_MP.gs']);
c.cjHoja_ = () => {}; c.cjColsTurnos_ = () => {};
const L2 = { slug: 'estudio', cid: 'B' }; D = c.tuDatos_();
r = c.mpNuevo_(BE, D, L2, { turno: 'T-9', items: [{ p: 'Shampoo', n: 2 }], via: 'qr' }, 'Caja');
ok(r.ok && r.total === 48000, 'ticket estudio ' + JSON.stringify(r));
pagarOrden(ordDe(BE, r.id), 48000, 'credit_card');
v = c.mpRevisar_(BE, 'estudio', r.id, null);
const cob = c.nlLeer_(BE, 'Cobros');
ok(v.estado === 'Pagado' && !v.error, 'pagado estudio ' + JSON.stringify(v));
ok(cob.some(x => x.Turno === 'T-9' && x.Tipo === 'Servicio' && x.Monto === '30000' && x.Medio === 'Crédito'), 'servicio en Cobros ' + JSON.stringify(cob));
ok(cob.some(x => x.Tipo === 'Producto' && x.Detalle === 'Shampoo' && x.Monto === '18000'), 'producto en Cobros');
ok(c.nlLeer_(BE, 'Productos')[0].Stock === '3' && c.nlLeer_(BE, 'Turnos').find(x => x.ID === 'T-9').Cobrado === '30000', 'stock y turno cobrado');
link = c.mpSenaLink_(BE, D, L2, { sena: 5000 }, 'T-8', 'Sofía', false);
const s8 = c.nlLeer_(BE, 'Cobros_MP').find(x => x.Origen === 'Seña');
pagarOrden(JSON.parse(s8.Items).ord, 5000, 'account_money');
c.mpRevisar_(BE, 'estudio', s8.ID, null);
ok(c.nlLeer_(BE, 'Turnos').find(x => x.ID === 'T-8').Estado === 'Confirmado' && c.nlLeer_(BE, 'Cobros').some(x => x.Turno === 'T-8' && x.Tipo === 'Seña' && x.Medio === 'Mercado Pago'), 'seña estudio');

// ── 3. Restaurantes: cobrar una mesa desde el panel y link de pago del bot ──
const RE = reforzar(libro('RE', {
  Configuración: H('C', ['Clave', 'Valor'], [['nombre_local', 'Resto Ficticio'], ['codigo_salon', 'SAL1']]),
  Pedidos: H('Pe', ['ID', 'Fecha', 'Hora', 'Origen', 'Mesa', 'Cliente', 'WhatsApp', 'Detalle', 'Total', 'Estado', 'Pago', 'Pagado'], [
    ['P-1', dmy(hoy), '20:00', 'Mesa', '4', '', '', 'Milanesa', '$ 12.000', 'Entregado', '', ''],
    ['P-2', dmy(hoy), '20:10', 'Mesa', '4', '', '', 'Flan', '3500', 'Entregado', '', ''],
    ['P-3', dmy(hoy), '20:15', 'Mesa', '4', '', '', 'Agua', '2000', 'Cancelado', '', ''],
    ['P-9', dmy(hoy), '21:00', 'Delivery', '', 'Juan Ficticio', '5491100000099', 'Pizza', '15000', 'Nuevo', 'Mercado Pago', '']])
}));
const p3 = { MP_TOKEN_resto: 'TEST-7', API_URL: 'https://script.google.com/macros/s/X/exec' };
c = base(p3, { RE }, MP);
c.tuLocales_ = () => ({});
c.nlLocales_ = () => ({ resto: { sheet: 'RE', cid: 'R-1' } });
c.feCuenta_ = (ss, L, cfg, mesa) => ({ ok: true, refs: c.nlLeer_(ss, 'Pedidos').filter(x => x.Mesa === String(mesa)).map(x => x.ID) });
c.ppEquipoDatos_ = () => ({ eq: [{ k: 'MOZO1', activo: true, rol: 'Mozo', perms: [] }, { k: 'ENC1', activo: true, rol: 'Encargado', perms: ['caja'] }] });
correr(c, ['Cobros_MP.gs']);
const resto = b => JSON.parse(c.mpInterceptar_({ parameter: {} }, Object.assign({ slug: 'resto' }, b)).t);
ok(/no incluye cobrar/.test(resto({ k: 'MOZO1', accion: 'panel_mp_cobro', mesa: 4, via: 'qr' }).error), 'mozo sin permiso de caja no cobra');
ok(/no incluye cobrar/.test(resto({ k: 'MALO', accion: 'panel_mp_cobro', mesa: 4, via: 'qr' }).error), 'código inválido');
ok(c.mpInterceptar_({ parameter: {} }, { slug: 'resto', accion: 'panel_mp_cobro' }) === null, 'sin k no lo toma');
r = resto({ k: 'ENC1', accion: 'panel_mp_cobro', mesa: 4, via: 'qr' });
ok(r.ok && r.total === 15500 && /2 pedidos/.test(r.detalle), 'cuenta de la mesa sin cancelados ' + JSON.stringify(r));
ok(/no puede cambiar|Solo el dueño/.test(resto({ k: 'ENC1', accion: 'panel_mp_desconectar' }).error), 'encargado no desconecta');
let fr = c.mpFila_(RE, r.id); ok(fr.Origen === 'Mesa' && JSON.parse(fr.Items).resto === 1, 'fila de la mesa');
ord = MPdb.orders[JSON.parse(fr.Items).ord];
ok(ord.external_reference === 'resto__' + r.id && ord.total_amount === '15500.00', 'order de la mesa ' + JSON.stringify(ord));
ok(resto({ k: 'SAL1', accion: 'panel_mp_ver', id: r.id }).estado === 'Pendiente', 'mesa pendiente');
p3.MP_USER_resto = '888';
pagarOrden(ord.id, 15500, 'debit_card');
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 888, data: { id: ord.id } });
let pe = c.nlLeer_(RE, 'Pedidos');
ok(['P-1', 'P-2'].every(id => /^Sí · MP/.test(pe.find(x => x.ID === id).Pagado) && pe.find(x => x.ID === id).Pago === 'Mercado Pago'), 'pedidos de la mesa pagados ' + JSON.stringify(pe));
ok(pe.find(x => x.ID === 'P-3').Pagado === '', 'cancelado no se toca');
ok(resto({ k: 'SAL1', accion: 'panel_mp_ver', id: r.id }).estado === 'Pagado', 'panel ve la mesa pagada');
ok(/Ya está todo pagado/.test(resto({ k: 'SAL1', accion: 'panel_mp_cobro', mesa: 4, via: 'qr' }).error), 'no cobra dos veces');
// Link del bot (pedido de delivery)
c.AVISOS.length = 0;
const lk = c.mpLinkPedido_('resto', { nombre_local: 'Resto Ficticio' }, 'P-9', 15000, 'Pizza');
ok(/order_id=ORDTST/.test(lk), 'link del bot');
const o9 = Object.values(MPdb.orders).find(x => x.external_reference === 'resto__pe__P-9');
ok(o9 && o9.expiration_time === 'P1D' && o9.total_amount === '15000.00', 'order del pedido ' + JSON.stringify(o9));
pagarOrden(o9.id, 15000, 'account_money');
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 888, data: { id: o9.id } });
ok(/^Sí · MP/.test(c.nlLeer_(RE, 'Pedidos').find(x => x.ID === 'P-9').Pagado), 'pedido del bot pagado');
ok(c.AVISOS.length === 1 && /P-9/.test(c.AVISOS[0][1].texto), 'aviso al local ' + JSON.stringify(c.AVISOS));
c.mpInterceptar_({ parameter: { ml: 'mpc' } }, { type: 'order', user_id: 888, data: { id: o9.id } });
ok(c.AVISOS.length === 1, 'aviso repetido no duplica');
ok(c.mpLinkPedido_('resto', {}, 'P-10', 0, '') === '', 'sin monto no hay link');
// Botón en el panel
const hp = c.mpPanelResto_('<html><body><main></main></body></html>', { ok: true }, { slug: 'resto', sheet: 'RE' });
ok(/NLMP/.test(hp) && /Cobrar con MP/.test(hp) && /"resto":true/.test(hp), 'panel resto con botón');
ok(c.mpPanelResto_('<body></body>', { ok: true, vista: 'cocina' }, { slug: 'resto', sheet: 'RE' }) === '<body></body>', 'cocina sin botón');
console.log('OK ' + n + ' pruebas');
