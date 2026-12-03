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
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, setProperties: o => Object.assign(props, o), deleteProperty: k => { delete props[k]; } }) },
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

// ── Mercado Pago simulado ──
const MPdb = { prefs: [], pagos: {}, intents: {} };
function MP(u, o) {
  const body = o.payload ? JSON.parse(o.payload) : null, m = (o.method || 'get').toLowerCase();
  if (!/Bearer (TEST|APP_USR)-/.test((o.headers || {}).Authorization || '') && !/oauth/.test(u)) return [401, { message: 'unauthorized' }];
  if (/\/checkout\/preferences$/.test(u)) { MPdb.prefs.push(body); return [201, { id: 'PREF' + MPdb.prefs.length, init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=PREF' + MPdb.prefs.length, sandbox_init_point: 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=PREF' + MPdb.prefs.length }]; }
  let k = u.match(/\/v1\/payments\/(\d+)$/); if (k) return MPdb.pagos[k[1]] ? [200, MPdb.pagos[k[1]]] : [404, {}];
  if (/\/v1\/payments\/search/.test(u)) { const ref = decodeURIComponent(u.match(/external_reference=([^&]+)/)[1]); return [200, { results: Object.values(MPdb.pagos).filter(p => p.external_reference === ref) }]; }
  if (/payment-intents$/.test(u) && m === 'post') { const id = 'PI-' + Object.keys(MPdb.intents).length; MPdb.intents[id] = { id, state: 'OPEN', amount: body.amount, additional_info: body.additional_info }; return [201, MPdb.intents[id]]; }
  k = u.match(/payment-intents\/([^/?]+)$/); if (k && m === 'get') return MPdb.intents[k[1]] ? [200, MPdb.intents[k[1]]] : [404, {}];
  if (k && m === 'delete') { MPdb.intents[k[1]].state = 'CANCELED'; return [200, {}]; }
  if (/\/devices\?/.test(u)) return [200, { devices: [{ id: 'PAX_A910__SMARTPOS1', operating_mode: 'STANDALONE' }] }];
  if (/\/devices\/[^/]+$/.test(u) && m === 'patch') return [200, { operating_mode: body.operating_mode }];
  if (/oauth\/token/.test(u)) return body.code === 'BUEN' ? [200, { access_token: 'APP_USR-nuevo', refresh_token: 'TG-1', expires_in: 15552000, user_id: 99 }] : [400, {}];
  return [404, {}];
}
let PID = 1000;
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
ok(/sandbox/.test(r.link) && r.prueba, 'link de prueba');
const pref = MPdb.prefs[0];
ok(pref.external_reference === 'complejo|' + r.id && /\?ml=mpc&l=complejo$/.test(pref.notification_url) && pref.items.length === 3, 'preferencia');
ok(c.mpManejar_({}, { accion: 'panel_mp_ver', id: r.id }, {}, CA, D, L, f => f()).resp.estado === 'Pendiente', 'pendiente');
// Pago de menos: no se carga
pagar('complejo|' + r.id, 1000);
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Pendiente', 'pago de menos no carga');
// Aviso de Mercado Pago (webhook) con el pago bueno
let pid = pagar('complejo|' + r.id, r.total, 'debit_card');
MPdb.pagos[String(pid - 1)].status = 'rejected';
let w = c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo', type: 'payment', 'data.id': pid } }, {});
ok(JSON.parse(w.t).ok, 'webhook responde');
let caja = c.nlLeer_(CA, 'Caja');
ok(caja.length === 2 && caja.find(x => x.Tipo === 'Cancha' && x.Turno_ID === 'T-1' && x.Monto === '28000' && x.Medio === 'Tarjeta'), 'turno cobrado en caja ' + JSON.stringify(caja));
ok(caja.find(x => x.Tipo === 'Buffet' && x.Monto === '8100'), 'buffet en caja');
ok(c.nlLeer_(CA, 'Buffet').find(x => x.Producto === 'Gatorade').Stock === '22', 'baja stock');
let f = c.mpFila_(CA, r.id); ok(f.Estado === 'Pagado' && f.Cargado === 'Sí' && /Débito/.test(f['Medio MP']), 'fila pagada');
// Aviso repetido: no duplica
c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo', type: 'payment', 'data.id': pid } }, {});
ok(c.nlLeer_(CA, 'Caja').length === 2, 'no duplica');
c.nlActualizar_(CA, 'Cobros_MP', 'ID', { ID: r.id, Estado: 'Pendiente' }, false); // como si la planilla no estuviera al día
c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo', type: 'payment', 'data.id': pid } }, {});
ok(c.nlLeer_(CA, 'Caja').length === 2, 'aviso doble con planilla atrasada no duplica');
c.nlActualizar_(CA, 'Cobros_MP', 'ID', { ID: r.id, Estado: 'Pagado' }, false);
ok(c.mpManejar_({}, { accion: 'panel_mp_ver', id: r.id }, {}, CA, D, L, f => f()).resp.estado === 'Pagado', 'panel ve pagado');
// Webhook falso de otro local / pago inexistente
ok(JSON.parse(c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'otro', type: 'payment', 'data.id': pid } }, {}).t).ignorado, 'otro local ignorado');
c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo', type: 'payment', 'data.id': '999999' } }, {});
ok(c.nlLeer_(CA, 'Caja').length === 2, 'pago inexistente no carga');
// Sin webhook: el panel lo encuentra buscando por referencia
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 2 }], via: 'link' }, 'Caja'); pagar('complejo|' + r.id, 5000, 'account_money');
let v = c.mpManejar_({}, { accion: 'panel_mp_ver', id: r.id }, {}, CA, D, L, f => f()).resp;
ok(v.estado === 'Pagado' && v.medio === 'Dinero en Mercado Pago' && c.nlLeer_(CA, 'Caja').some(x => x.Monto === '5000' && x.Medio === 'Mercado Pago'), 'panel encuentra el pago');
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
const pi = MPdb.intents[c.mpFila_(CA, r.id).Point];
ok(r.ok && r.point && pi.amount === 280000 && pi.additional_info.external_reference === 'complejo|' + r.id, 'intent en centavos');
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Pendiente', 'point pendiente');
pid = pagar('x', 2800); MPdb.pagos[pid].external_reference = ''; pi.state = 'FINISHED'; pi.payment = { id: pid };
c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo' } }, { type: 'point_integration_wh', data: { id: pi.id } });
ok(c.mpFila_(CA, r.id).Estado === 'Pagado' && c.nlLeer_(CA, 'Buffet').find(x => x.Producto === 'Gatorade').Stock === '21', 'point pagado por aviso');
// Cancelar
r = c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho', n: 1 }], via: 'point' }, 'Caja');
ok(c.mpManejar_({}, { accion: 'panel_mp_cancelar', id: r.id }, {}, CA, D, L, f => f()).resp.ok && c.mpFila_(CA, r.id).Estado === 'Cancelado', 'cancelar');
ok(c.mpRevisar_(CA, 'complejo', r.id, null).estado === 'Cancelado', 'sigue cancelado');
// Seña online
const S = { nombre: 'Pádel (1 hora)', sena: 10000 };
let link = c.mpSenaLink_(CA, D, L, S, 'T-2', 'Ana', false);
ok(/sandbox/.test(link), 'link de seña');
ok(c.mpSenaLink_(CA, D, L, S, 'T-2', 'Ana', true) === '', 'panel no pide seña por MP');
const fs2 = c.nlLeer_(CA, 'Cobros_MP').filter(x => x.Origen === 'Seña')[0];
ok(fs2 && fs2.Total === '10000' && MPdb.prefs[MPdb.prefs.length - 1].expiration_date_to, 'seña con vencimiento');
pid = pagar('complejo|' + fs2.ID, 10000, 'account_money');
c.mpInterceptar_({ parameter: { ml: 'mpc', l: 'complejo', topic: 'payment', id: pid } }, {});
ok(c.nlLeer_(CA, 'Turnos').find(x => x.ID === 'T-2').Estado === 'Confirmado', 'seña confirma el turno');
ok(c.nlLeer_(CA, 'Caja').some(x => x.Turno_ID === 'T-2' && x.Monto === '10000'), 'seña en caja');
ok(c.AVISOS.some(a => a[0] === 'pago_mp' && a[1].origen === 'Seña'), 'aviso al dueño por la seña');
// Sin conexión
props.MP_TOKEN_complejo = '';
ok(c.mpSenaLink_(CA, D, L, S, 'T-2', 'Ana', false) === '', 'sin MP usa el link fijo');
ok(c.mpNuevo_(CA, D, L, { items: [{ p: 'Pancho' }] }, 'Caja').error.indexOf('conectá') > 0, 'sin conexión');
ok(cuenta().conectado === false && cuenta().url === '', 'sin app no hay url');
// OAuth
props.MP_CLIENT_ID = '123'; props.MP_CLIENT_SECRET = 's';
const url = cuenta().url; ok(/auth\.mercadopago\.com\/authorization\?client_id=123/.test(url), 'url conectar');
const st = decodeURIComponent(url.match(/state=([^&]+)/)[1]);
ok(/^Mercado Pago quedó conectado/.test(c.mpInterceptar_({ parameter: { code: 'BUEN', state: st } }, {}).h.match(/<h1[^>]*>([^<]+)/)[1]) && props.MP_TOKEN_complejo === 'APP_USR-nuevo' && props.MP_REFRESH_complejo === 'TG-1', 'oauth ok');
ok(/venció/.test(c.mpInterceptar_({ parameter: { code: 'BUEN', state: st.replace(/.$/, 'x') } }, {}).h), 'firma falsa');
ok(c.mpManejar_({}, { accion: 'panel_mp_desconectar' }, {}, CA, D, L, f => f()).resp.ok && !props.MP_TOKEN_complejo, 'desconectar');
// Panel UI
ok(/NLMP/.test(c.mpPanelUi_(D, L, 'k')) && /qrcodejs\/1\.0\.0/.test(c.mpPanelUi_(D, L, 'k')), 'ui');
fs.writeFileSync('/tmp/claude-0/mp_ui.html', c.mpPanelUi_(D, L, 'k'));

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
pagar('estudio|' + r.id, 48000, 'credit_card');
v = c.mpRevisar_(BE, 'estudio', r.id, null);
const cob = c.nlLeer_(BE, 'Cobros');
ok(v.estado === 'Pagado' && !v.error, 'pagado estudio ' + JSON.stringify(v));
ok(cob.some(x => x.Turno === 'T-9' && x.Tipo === 'Servicio' && x.Monto === '30000' && x.Medio === 'Crédito'), 'servicio en Cobros ' + JSON.stringify(cob));
ok(cob.some(x => x.Tipo === 'Producto' && x.Detalle === 'Shampoo' && x.Monto === '18000'), 'producto en Cobros');
ok(c.nlLeer_(BE, 'Productos')[0].Stock === '3' && c.nlLeer_(BE, 'Turnos').find(x => x.ID === 'T-9').Cobrado === '30000', 'stock y turno cobrado');
link = c.mpSenaLink_(BE, D, L2, { sena: 5000 }, 'T-8', 'Sofía', false);
const s8 = c.nlLeer_(BE, 'Cobros_MP').find(x => x.Origen === 'Seña');
pagar('estudio|' + s8.ID, 5000, 'account_money');
c.mpRevisar_(BE, 'estudio', s8.ID, null);
ok(c.nlLeer_(BE, 'Turnos').find(x => x.ID === 'T-8').Estado === 'Confirmado' && c.nlLeer_(BE, 'Cobros').some(x => x.Turno === 'T-8' && x.Tipo === 'Seña' && x.Medio === 'Mercado Pago'), 'seña estudio');
console.log('OK ' + n + ' pruebas');
