// Prueba de Facturacion.gs con ARCA simulado (no llama a ARCA). Firma de verdad (CMS) y la verifica con openssl.
// Correr: node pruebas/facturacion/fe.test.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { libro, fmt } = require('../caja/mock');
const GS = path.join(__dirname, '../../apps-script/');
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/'), hoy8 = hoy.replace(/-/g, '');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const firmado = b => [...b].map(x => x > 127 ? x - 256 : x);

// ── Certificado de prueba (autofirmado, como el que da ARCA: CN = alias, serialNumber = CUIT) ──
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-'));
const CUIT = '20416732176';
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', TMP + '/k.pem', '-out', TMP + '/c.pem', '-days', '30', '-sha256',
  '-subj', '/CN=nodelicoestudio/serialNumber=CUIT ' + CUIT], { stdio: 'ignore' });
const KEY = fs.readFileSync(TMP + '/k.pem', 'utf8'), CRT = fs.readFileSync(TMP + '/c.pem', 'utf8');
execFileSync('openssl', ['genrsa', '-traditional', '-out', TMP + '/k1.pem', '2048'], { stdio: 'ignore' });
const KEY_PKCS1 = fs.readFileSync(TMP + '/k1.pem', 'utf8');

// ── ARCA simulado ──
const A = { ultimo: {}, comp: {}, logins: 0, cortar: 0, caido: 0, falla600: 0, saltar: 0, cms: [] };
function tag(x, t) { const m = String(x).match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')); return m ? m[1] : ''; }
function wsaa(body) {
  const cms = tag(body, 'wsaa:in0'); A.cms.push(cms); A.logins++;
  fs.writeFileSync(TMP + '/cms.der', Buffer.from(cms, 'base64'));
  let tra = '';
  try { tra = execFileSync('openssl', ['cms', '-verify', '-inform', 'DER', '-in', TMP + '/cms.der', '-noverify', '-binary'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); }
  catch (e) { return [500, '<soapenv:Fault><faultstring>cms.bad</faultstring></soapenv:Fault>']; }
  if (!/<service>wsfe<\/service>/.test(tra)) return [500, '<faultstring>servicio</faultstring>'];
  const exp = new Date(Date.now() + 12 * 36e5).toISOString();
  const ret = '<loginTicketResponse><header><expirationTime>' + exp + '</expirationTime></header><credentials><token>TOK' + A.logins + '</token><sign>SIG</sign></credentials></loginTicketResponse>';
  return [200, '<soapenv:Envelope><soapenv:Body><loginCmsResponse><loginCmsReturn>' + ret.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</loginCmsReturn></loginCmsResponse></soapenv:Body></soapenv:Envelope>'];
}
function wsfe(body, accion) {
  const m = accion.split('/').pop(), R = x => [200, '<soap:Envelope><soap:Body><' + m + 'Response><' + m + 'Result>' + x + '</' + m + 'Result></' + m + 'Response></soap:Body></soap:Envelope>'];
  if (A.caido) { A.caido--; return [503, 'Service Unavailable']; }
  if (!/<Token>TOK\d+<\/Token>/.test(body) || tag(body, 'Cuit') !== CUIT) return R('<Errors><Err><Code>600</Code><Msg>ValidacionDeToken: No validaron las firmas</Msg></Err></Errors>');
  if (A.falla600) { A.falla600--; return R('<Errors><Err><Code>600</Code><Msg>token vencido</Msg></Err></Errors>'); }
  if (m === 'FECompUltimoAutorizado') { const k = tag(body, 'PtoVta') + '-' + tag(body, 'CbteTipo'); return R('<PtoVta>' + tag(body, 'PtoVta') + '</PtoVta><CbteTipo>' + tag(body, 'CbteTipo') + '</CbteTipo><CbteNro>' + (A.ultimo[k] || 0) + '</CbteNro>'); }
  if (m === 'FEParamGetPtosVenta') return R('<ResultGet><PtoVenta><Nro>3</Nro><EmisionTipo>CAE</EmisionTipo><Bloqueado>N</Bloqueado><FchBaja>NULL</FchBaja></PtoVenta></ResultGet>');
  if (m === 'FECompConsultar') { const c = A.comp[tag(body, 'PtoVta') + '-' + tag(body, 'CbteTipo') + '-' + tag(body, 'CbteNro')]; return R(c ? '<ResultGet><CodAutorizacion>' + c.cae + '</CodAutorizacion><FchVto>' + hoy8 + '</FchVto><ImpTotal>' + c.total + '</ImpTotal><DocNro>' + c.doc + '</DocNro><Resultado>A</Resultado></ResultGet>' : '<Errors><Err><Code>602</Code><Msg>No existen datos</Msg></Err></Errors>'); }
  if (m === 'FECAESolicitar') {
    const pv = tag(body, 'PtoVta'), tipo = tag(body, 'CbteTipo'), nro = +tag(body, 'CbteDesde'), k = pv + '-' + tipo;
    A.ult = body;
    if (A.saltar) { A.saltar--; A.ultimo[k] = (A.ultimo[k] || 0) + 1; }
    if (nro !== (A.ultimo[k] || 0) + 1) return R('<FeCabResp><Resultado>R</Resultado></FeCabResp><FeDetResp><FECAEDetResponse><Resultado>R</Resultado></FECAEDetResponse></FeDetResp><Errors><Err><Code>10016</Code><Msg>El numero no es el proximo</Msg></Err></Errors>');
    if (!/<CondicionIVAReceptorId>\d+<\/CondicionIVAReceptorId>/.test(body)) return R('<Errors><Err><Code>10246</Code><Msg>falta</Msg></Err></Errors>');
    const tot = +tag(body, 'ImpTotal'), neto = +tag(body, 'ImpNeto'), iva = +tag(body, 'ImpIVA');
    if (Math.abs(neto + iva - tot) > 0.01) return R('<FeDetResp><FECAEDetResponse><Resultado>R</Resultado><Observaciones><Obs><Code>10048</Code><Msg>Total mal</Msg></Obs></Observaciones></FECAEDetResponse></FeDetResp>');
    if (['3', '8', '13'].indexOf(tipo) >= 0 && !/<CbtesAsoc>/.test(body)) return R('<Errors><Err><Code>10197</Code><Msg>falta asociado</Msg></Err></Errors>');
    A.ultimo[k] = nro; const cae = String(86000000000000 + Object.keys(A.comp).length + 1);
    A.comp[k + '-' + nro] = { cae, total: tot, doc: tag(body, 'DocNro') };
    if (A.cortar) { A.cortar--; throw new Error('Timeout'); }
    return R('<FeCabResp><Resultado>A</Resultado></FeCabResp><FeDetResp><FECAEDetResponse><Resultado>A</Resultado><CAE>' + cae + '</CAE><CAEFchVto>' + hoy8 + '</CAEFchVto></FECAEDetResponse></FeDetResp>');
  }
  return [500, ''];
}
const URLS = [];
function fetch(u, o) {
  URLS.push(u); const r = /LoginCms/.test(u) ? wsaa(o.payload) : wsfe(o.payload, o.headers.SOAPAction);
  return { getResponseCode: () => r[0], getContentText: () => r[1] };
}

// ── Contexto Apps Script ──
function base(props, libros, extra) {
  const enc = sh => (sh.v[2] || []).map(String);
  const ctx = {
    console: { log() {}, error: (...a) => console.error(...a) }, NL_TZ: 'America/Argentina/Buenos_Aires', Logger: { log() {} },
    SpreadsheetApp: { openById: id => libros[id], CopyPasteType: {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = String(v); }, setProperties: o => Object.assign(props, o), deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate: (d, tz, f) => fmt(d, tz, f.replace(/'T'/, 'T')),
      getUuid: () => crypto.randomUUID(),
      computeHmacSha256Signature: (a, b) => firmado(crypto.createHmac('sha256', b).update(a).digest()),
      base64EncodeWebSafe: b => Buffer.from(b.map(x => x & 255)).toString('base64url'),
      base64Encode: b => (typeof b === 'string' ? Buffer.from(b, 'utf8') : Buffer.from(b.map(x => x & 255))).toString('base64'),
      base64Decode: s => firmado(Buffer.from(s, 'base64')),
      computeRsaSha256Signature: (s, k) => { assert.strictEqual(typeof s, 'string'); return firmado(crypto.sign('sha256', Buffer.from(s, 'utf8'), k)); }
    },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }), getProjectTriggers: () => ctx.TRIG.map(h => ({ getHandlerFunction: () => h })),
      newTrigger: h => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => ctx.TRIG.push(h) }) }) }) }, TRIG: [],
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: {} },
    HtmlService: { createHtmlOutput: h => ({ h, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }), XFrameOptionsMode: {} },
    UrlFetchApp: { fetch },
    nlProp_: k => props[k] || '',
    nlEncabezados_: enc,
    nlLeer_: (ss, h) => { const sh = ss.getSheetByName(h); if (!sh) return []; const c = enc(sh); return sh.v.slice(3).filter(r => r.some(x => x !== '' && x != null)).map(r => { const o = {}; c.forEach((k, i) => o[k] = r[i] == null ? '' : String(r[i])); return o; }); },
    nlAgregar_: (ss, h, o) => { const sh = ss.getSheetByName(h), c = enc(sh); sh.v.push(c.map(k => o[k] == null ? '' : String(o[k]))); },
    nlActualizar_: (ss, h, key, o, crear) => { const sh = ss.getSheetByName(h), c = enc(sh), i = c.indexOf(key); const row = sh.v.slice(3).find(r => String(r[i]) === String(o[key]));
      if (!row) { if (crear) ctx.nlAgregar_(ss, h, o); return; } Object.keys(o).forEach(k => { const j = c.indexOf(k); if (j >= 0) row[j] = String(o[k]); }); }
  };
  Object.assign(ctx, extra || {});
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(GS + 'Facturacion.gs', 'utf8'), ctx, { filename: 'Facturacion.gs' });
  return ctx;
}
function reforzar(ss) { const o = ss.insertSheet; ss.insertSheet = nm => Object.assign(o(nm), { getMaxColumns: () => 26, deleteColumns() {}, setHiddenGridlines() {}, getMaxRows: () => 300 }); return ss; }
const api = (c, b) => JSON.parse(c.feInterceptar_({ parameter: {} }, b).t);

// ═══ 1. Firma y certificados ═══
const props = { API_URL: 'https://script.google.com/macros/s/X/exec' };
const cfgFilas = [['nombre_local', '', 'Estudio Ficticio', ''], ['codigo_panel', '', 'DUENO1', '']];
const BE = reforzar(libro('BE', {
  'Configuración': H('C', ['Clave', 'Qué es', 'Valor', 'Ayuda'], cfgFilas),
  Turnos: H('T', ['ID', 'Fecha'], []),
  Cobros: H('Cobros', ['ID', 'Fecha', 'Hora', 'Turno', 'Cliente', 'WhatsApp', 'Detalle', 'Cantidad', 'Tipo', 'Profesional', 'Monto', 'Medio', 'Propina', 'Quién cobró', 'Estado', 'Notas'], [
    ['C-1', dmy(hoy), '10:30', 'T-1', 'Laura Ficticia', '5491100000001', 'Color', '1', 'Servicio', 'Ana', '30000', 'Efectivo', '', 'Ana', 'Cobrado', ''],
    ['C-2', dmy(hoy), '11:00', '', 'Sofía Ficticia', '', 'Shampoo', '1', 'Producto', '', '9.000', 'Mercado Pago', '', '', 'Cobrado', ''],
    ['C-3', dmy(hoy), '11:30', '', 'Anulado', '', 'x', '1', 'Producto', '', '5000', 'Efectivo', '', '', 'Anulado', ''],
    ['C-4', '01/01/2020', '11:30', '', 'Viejo', '', 'x', '1', 'Producto', '', '5000', 'Efectivo', '', '', 'Cobrado', '']])
}));
const c = base(props, { BE }, { tuLocales_: () => ({ estudio: { sheet: 'BE' } }) });
const info = c.feCertInfo_(CRT);
ok(info.cuit === CUIT && info.alias === 'nodelicoestudio' && /^\d{4}-\d{2}-\d{2}$/.test(info.vence), 'datos del certificado ' + JSON.stringify({ cuit: info.cuit, alias: info.alias, vence: info.vence }));
ok(info.modulo === c.feClaveModulo_(KEY), 'módulo clave = certificado');
const pk8 = c.feClavePkcs8_(KEY_PKCS1);
ok(/BEGIN PRIVATE KEY/.test(pk8) && crypto.createPrivateKey(pk8).asymmetricKeyType === 'rsa' && c.feClaveModulo_(pk8) === c.feClaveModulo_(KEY_PKCS1), 'PKCS#1 → PKCS#8');
const tra = c.feTra_('wsfe', Date.now());
fs.writeFileSync(TMP + '/t.der', Buffer.from(c.feCms_(tra, CRT, KEY), 'base64'));
const sal = execFileSync('openssl', ['cms', '-verify', '-inform', 'DER', '-in', TMP + '/t.der', '-CAfile', TMP + '/c.pem', '-purpose', 'any', '-binary'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
ok(sal === tra, 'CMS verifica con openssl (cadena incluida)');
ok(/-03:00<\/generationTime>/.test(tra), 'TRA con hora argentina');
assert.throws(() => c.feCms_(tra + 'ñ', CRT, KEY)); n++;

// ═══ 2. Configuración y certificado por el panel ═══
const dueno = { slug: 'estudio', k: 'DUENO1' };
ok(api(c, { accion: 'fe_estado', slug: 'estudio', k: 'otro' }).sinPermiso, 'sin código no entra');
ok(c.feInterceptar_({ parameter: {} }, { accion: 'panel_x' }) === null, 'otras acciones siguen de largo');
let r = api(c, Object.assign({ accion: 'fe_estado' }, dueno));
ok(r.ok && !r.listo && r.faltan.length === 5 && !r.cert && r.alias === 'nodelicoestudio' && r.tipoFactura === 'Factura C', 'estado inicial');
ok(!api(c, Object.assign({ accion: 'fe_guardar', datos: { cuit: '20-41673217-0' } }, dueno)).ok, 'CUIT inválido');
r = api(c, Object.assign({ accion: 'fe_guardar', datos: { activa: true, cuit: '20-41673217-6', razon: 'Estudio Ficticio SRL', cond: 'Monotributo', pv: '3', domicilio: 'Calle Falsa 123, CABA', inicio: '01/2024', entorno: 'prueba' } }, dueno));
ok(r.ok && r.faltan.length === 0 && r.cfg.cuit === CUIT && r.cfg.pv === 3, 'guardar datos ' + JSON.stringify(r));
ok(c.feLeerCfg_(BE).fe_activa === 'Sí' && c.feLeerCfg_(BE).fe_pv === '3', 'quedan en Configuración');
ok(!api(c, Object.assign({ accion: 'fe_emitir', monto: 100 }, dueno)).ok, 'sin certificado no emite');
// Clave generada "en el navegador" y certificado de otra clave
ok(!api(c, Object.assign({ accion: 'fe_clave', key: 'basura' }, dueno)).ok, 'clave mala');
ok(api(c, Object.assign({ accion: 'fe_clave', key: KEY }, dueno)).ok && props.FE_KEYN_estudio_prueba, 'clave pendiente');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', TMP + '/k2.pem', '-out', TMP + '/c2.pem', '-days', '3', '-subj', '/CN=otro/serialNumber=CUIT 20111111112'], { stdio: 'ignore' });
r = api(c, Object.assign({ accion: 'fe_cert', crt: fs.readFileSync(TMP + '/c2.pem', 'utf8') }, dueno));
ok(!r.ok && /no corresponde/.test(r.error), 'certificado de otra clave');
ok(!api(c, Object.assign({ accion: 'fe_cert', crt: 'hola' }, dueno)).ok, 'certificado basura');
r = api(c, Object.assign({ accion: 'fe_cert', crt: CRT }, dueno));
ok(r.ok && r.cuit === CUIT && !r.aviso && props.FE_CRT_estudio_prueba && props.FE_KEY_estudio_prueba && !props.FE_KEYN_estudio_prueba, 'certificado cargado');
r = api(c, Object.assign({ accion: 'fe_estado', lista: true }, dueno));
ok(r.listo && r.cert.cuit === CUIT && !r.cert.vencido, 'listo para facturar');
ok(r.pendientes.length === 2 && r.pendientes[0].ref === 'C-2' && r.pendientes[0].monto === 9000 && r.pendientes[1].cliente === 'Laura Ficticia', 'pendientes ' + JSON.stringify(r.pendientes));
r = api(c, Object.assign({ accion: 'fe_probar' }, dueno));
ok(r.ok && r.tipo === 'Factura C' && r.proximo === '00003-00000001' && A.logins === 1, 'probar conexión ' + JSON.stringify(r));

// ═══ 3. Emitir ═══
r = api(c, Object.assign({ accion: 'fe_emitir', ref: 'C-1', monto: '30000', detalle: 'Color', cliente: { docTipo: 99 } }, dueno));
ok(r.ok && r.tipo === 'Factura C' && r.numero === '00003-00000001' && r.cae && r.prueba && A.logins === 1, 'factura C ' + JSON.stringify(r));
ok(/<CondicionIVAReceptorId>5<\/CondicionIVAReceptorId>/.test(A.ult) && /<Concepto>2<\/Concepto>/.test(A.ult) && /<FchServDesde>/.test(A.ult) && !/<Iva>/.test(A.ult) && /<ImpNeto>30000.00<\/ImpNeto>/.test(A.ult), 'XML factura C');
let F = c.feFacturas_(BE);
ok(F.length === 1 && F[0].Estado === 'Emitida' && F[0].Referencia === 'C-1' && F[0].Entorno === 'Prueba' && F[0].Cliente === 'Consumidor final', 'fila Facturas');
ok(!api(c, Object.assign({ accion: 'fe_emitir', ref: 'C-1', monto: '30000' }, dueno)).ok, 'no factura dos veces el mismo cobro');
ok(api(c, Object.assign({ accion: 'fe_estado', lista: true }, dueno)).pendientes.map(p => p.ref).join() === 'C-2', 'C-1 ya no está pendiente');
// Con DNI
r = api(c, Object.assign({ accion: 'fe_emitir', monto: '1234,50', detalle: 'Manual', cliente: { docTipo: 96, docNro: '30.123.456', nombre: 'Juan Ficticio' } }, dueno));
ok(r.ok && r.numero === '00003-00000002' && /<DocTipo>96<\/DocTipo><DocNro>30123456<\/DocNro>/.test(A.ult) && /<ImpTotal>1234.50<\/ImpTotal>/.test(A.ult), 'con DNI y decimales');
ok(!api(c, Object.assign({ accion: 'fe_emitir', monto: '100', cliente: { docTipo: 96, docNro: '12' } }, dueno)).ok, 'DNI corto');
ok(/identificar/.test(api(c, Object.assign({ accion: 'fe_emitir', monto: '10000000' }, dueno)).error), 'tope consumidor final');
ok(!api(c, Object.assign({ accion: 'fe_emitir', monto: '0' }, dueno)).ok, 'sin monto');
// Número que se adelantó (otra caja facturó en el medio): reintenta
A.saltar = 1; r = api(c, Object.assign({ accion: 'fe_emitir', monto: '500' }, dueno));
ok(r.ok && r.numero === '00003-00000004', 'reintento por 10016 ' + JSON.stringify(r));
// Se corta la conexión después de autorizar: no duplica
A.cortar = 1; r = api(c, Object.assign({ accion: 'fe_emitir', monto: '700' }, dueno));
ok(r.ok && r.numero === '00003-00000005' && A.ultimo['3-11'] === 5, 'corte recuperado con FECompConsultar ' + JSON.stringify(r));
// ARCA caído
A.caido = 1; r = api(c, Object.assign({ accion: 'fe_emitir', monto: '700' }, dueno));
ok(!r.ok && /no responde/.test(r.error), 'ARCA caído');
// Token vencido (600): borra el ticket, el siguiente pide otro
A.falla600 = 1; r = api(c, Object.assign({ accion: 'fe_emitir', monto: '800' }, dueno));
ok(!r.ok && !props.FE_TA_estudio_prueba, '600 borra el ticket');
r = api(c, Object.assign({ accion: 'fe_emitir', monto: '800' }, dueno));
ok(r.ok && A.logins === 2, 'pide ticket nuevo');
// Rechazo: queda registrado con el motivo
const sol = c.feSolicitar_; c.feSolicitar_ = () => ({ ok: false, errs: [{ code: '10015', msg: 'x' }], error: c.feErrorTxt_([{ code: '10015', msg: 'x' }]) });
r = api(c, Object.assign({ accion: 'fe_emitir', ref: 'C-2', monto: '9000' }, dueno));
c.feSolicitar_ = sol;
ok(!r.ok && /punto de venta/.test(r.error), 'rechazo');
r = api(c, Object.assign({ accion: 'fe_estado', lista: true }, dueno));
ok(r.pendientes[0].ref === 'C-2' && /punto de venta/.test(r.pendientes[0].rechazo) && r.facturas[0].estado === 'Rechazada' && !r.facturas[0].link, 'rechazo se ve en el panel');

// ═══ 4. Anular (nota de crédito) ═══
F = c.feFacturas_(BE); const f1 = F.find(x => x.Referencia === 'C-1');
r = api(c, Object.assign({ accion: 'fe_anular', id: f1.ID }, dueno));
ok(r.ok && r.numero === '00003-00000001', 'nota de crédito ' + JSON.stringify(r));
ok(/<CbteTipo>13<\/CbteTipo>/.test(A.ult) && /<CbtesAsoc><CbteAsoc><Tipo>11<\/Tipo><PtoVta>3<\/PtoVta><Nro>1<\/Nro><Cuit>20416732176<\/Cuit><CbteFch>\d{8}<\/CbteFch>/.test(A.ult), 'XML NC con asociado');
F = c.feFacturas_(BE);
ok(F.find(x => x.ID === f1.ID).Estado === 'Anulada' && F.find(x => x.ID === r.id).Comprobante === 'Nota de crédito C', 'estados después de anular');
ok(!api(c, Object.assign({ accion: 'fe_anular', id: f1.ID }, dueno)).ok, 'no anula dos veces');
ok(!api(c, Object.assign({ accion: 'fe_anular', id: r.id }, dueno)).ok, 'no anula una NC');
ok(api(c, Object.assign({ accion: 'fe_estado', lista: true }, dueno)).pendientes.some(p => p.ref === 'C-1'), 'el cobro anulado vuelve a pendientes');

// ═══ 5. Comprobante ═══
const fe = c.feFacturas_(BE).find(x => x.Estado === 'Emitida' && /^Factura/.test(x.Comprobante));
const link = c.feLink_('estudio', fe.ID), qs = Object.fromEntries(new URL(link).searchParams);
let w = c.feInterceptar_({ parameter: qs }, {});
ok(/CAE/.test(w.h) && w.h.indexOf(fe.CAE) >= 0 && /PRUEBA/.test(w.h) && /Estudio Ficticio SRL/.test(w.h), 'comprobante');
const qr = decodeURIComponent((w.h.match(/afip\.gob\.ar\/fe\/qr\/\?p=([A-Za-z0-9+/=%]+)/) || [])[1] || '');
const qj = JSON.parse(Buffer.from(qr, 'base64').toString());
ok(qj.ver === 1 && qj.cuit === +CUIT && qj.ptoVta === 3 && qj.tipoCmp === 11 && qj.codAut === +fe.CAE && qj.tipoCodAut === 'E', 'QR de ARCA ' + JSON.stringify(qj));
ok(/no es válido/.test(c.feInterceptar_({ parameter: Object.assign({}, qs, { s: 'x' }) }, {}).h), 'link adulterado');
ok(/no es válido/.test(c.feInterceptar_({ parameter: Object.assign({}, qs, { id: 'F-otro' }) }, {}).h), 'otro id');
fs.writeFileSync(path.join(os.tmpdir(), 'fe_comprobante.html'), w.h);

// ═══ 6. Responsable inscripto: A y B ═══
api(c, Object.assign({ accion: 'fe_guardar', datos: { cond: 'Responsable inscripto', iva: '21' } }, dueno));
r = api(c, Object.assign({ accion: 'fe_emitir', monto: '12100' }, dueno));
ok(r.ok && r.tipo === 'Factura B' && /<ImpNeto>10000.00<\/ImpNeto>/.test(A.ult) && /<ImpIVA>2100.00<\/ImpIVA>/.test(A.ult) && /<Iva><AlicIva><Id>5<\/Id><BaseImp>10000.00/.test(A.ult), 'factura B con IVA');
r = api(c, Object.assign({ accion: 'fe_emitir', monto: '1000', cliente: { docTipo: 80, docNro: '30-71234567-1', nombre: 'Empresa Ficticia SA', cond: 1 } }, dueno));
ok(c.feCuitOk_('30712345671') ? (r.ok && r.tipo === 'Factura A' && /<CondicionIVAReceptorId>1</.test(A.ult)) : !r.ok, 'factura A ' + JSON.stringify(r));
r = api(c, Object.assign({ accion: 'fe_emitir', monto: '1000', cliente: { docTipo: 80, docNro: '20416732176', cond: 6 } }, dueno));
ok(r.ok && r.tipo === 'Factura A' && /<CondicionIVAReceptorId>6</.test(A.ult), 'monotributista con CUIT → A');
const fb = c.feFacturas_(BE).find(x => x.Comprobante === 'Factura B');
r = api(c, Object.assign({ accion: 'fe_anular', id: fb.ID }, dueno));
ok(r.ok && /<CbteTipo>8<\/CbteTipo>/.test(A.ult) && /<ImpIVA>2100.00/.test(A.ult), 'NC B');
w = c.feInterceptar_({ parameter: Object.fromEntries(new URL(c.feLink_('estudio', fb.ID)).searchParams) }, {});
ok(/IVA contenido/i.test(w.h), 'B muestra IVA contenido (Ley 27.743)');

// ═══ 7. Automático ═══
api(c, Object.assign({ accion: 'fe_guardar', datos: { cond: 'Monotributo', auto: 'Mercado Pago' } }, dueno));
ok(JSON.parse(props.FE_AUTO).indexOf('estudio') >= 0 && c.TRIG.join() === 'feAutomatico', 'automático instalado');
BE.getSheetByName('Cobros').v.push(['C-9', dmy(hoy), '12:00', '', 'Ana', '', 'Corte', '1', 'Servicio', '', '15000', 'Mercado Pago', '', '', 'Cobrado', '']);
BE.getSheetByName('Cobros').v.push(['C-10', dmy(hoy), '12:10', '', 'Ana', '', 'Corte', '1', 'Servicio', '', '15000', 'Efectivo', '', '', 'Cobrado', '']);
c.feAutomatico();
F = c.feFacturas_(BE);
ok(F.some(x => x.Referencia === 'C-9' && x.Estado === 'Emitida' && x.Origen === 'Automática') && !F.some(x => x.Referencia === 'C-10'), 'automático solo MP');
ok(!F.some(x => x.Referencia === 'C-2' && x.Estado === 'Emitida'), 'no reintenta los rechazados');
const antes = F.length; c.feAutomatico(); ok(c.feFacturas_(BE).length === antes, 'automático no duplica');
api(c, Object.assign({ accion: 'fe_guardar', datos: { activa: false } }, dueno));
ok(JSON.parse(props.FE_AUTO).length === 0, 'apagar saca del automático');

// ═══ 8. Restaurante (Pedidos) y equipo ═══
const RE = reforzar(libro('RE', {
  'Configuración': H('C', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['nombre_local', '', 'La Esquina Ficticia', ''], ['codigo_salon', '', 'SALON1', ''],
    ['fe_activa', '', 'Sí', ''], ['fe_cuit', '', CUIT, ''], ['fe_razon', '', 'Esquina SRL', ''], ['fe_pv', '', '3', ''], ['fe_domicilio', '', 'Av. Falsa 1', ''], ['fe_inicio', '', '2024', '']]),
  Pedidos: H('P', ['ID', 'Fecha y hora', 'Nombre', 'WhatsApp', 'Pedido', 'Total', 'Pago', 'Estado', 'Entrega'], [
    ['P-1', dmy(hoy) + ' 21:10', 'Mesa 4', '', '2x Milanesa', '$ 24.500', 'Efectivo', 'Entregado', 'Mesa'],
    ['P-2', dmy(hoy) + ' 21:20', 'Juan', '', 'Pizza', '12000', 'MP', 'Cancelado', 'Delivery']])
}));
const p2 = { FE_CRT_esquina_prueba: CRT, FE_KEY_esquina_prueba: KEY };
const c2 = base(p2, { RE }, { nlLocales_: () => ({ esquina: { sheet: 'RE' } }),
  ppEquipoDatos_: () => ({ eq: [{ k: 'ENC1', rol: 'Encargado', activo: true, perms: ['caja'] }, { k: 'MOZO1', rol: 'Mozo', activo: true, perms: [] }, { k: 'ENC2', rol: 'Encargado', activo: true, perms: [] }] }) });
r = api(c2, { accion: 'fe_estado', lista: true, slug: 'esquina', k: 'ENC1' });
ok(r.ok && r.rol === 'Encargado' && r.cfg.concepto === 1 && r.pendientes.length === 1 && r.pendientes[0].monto === 24500 && r.pendientes[0].hora === '21:10', 'resto pendientes ' + JSON.stringify(r.pendientes));
ok(api(c2, { accion: 'fe_estado', slug: 'esquina', k: 'MOZO1' }).sinPermiso && api(c2, { accion: 'fe_estado', slug: 'esquina', k: 'ENC2' }).sinPermiso, 'mozo y encargado sin caja no entran');
ok(/solo el dueño/i.test(api(c2, { accion: 'fe_guardar', slug: 'esquina', k: 'ENC1', datos: { pv: 9 } }).error), 'encargado no cambia ajustes');
r = api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'ENC1', ref: 'P-1', monto: 24500, detalle: '2x Milanesa' });
ok(r.ok && /<Concepto>1<\/Concepto>/.test(A.ult) && !/<FchServDesde>/.test(A.ult) && /Emitió: Encargado/.test(c2.feFacturas_(RE)[0].Notas), 'resto emite (productos, sin fechas de servicio)');

// ═══ 10. Ticket, cuenta de la mesa y una factura por mesa ═══
RE.getSheetByName('Pedidos').v.push(['M-1', dmy(hoy) + ' 22:00', 'Mesa 7 · Ana', '', '2 x Milanesa, 1 x Agua', '26000', '', 'Entregado', 'Mesa']);
RE.getSheetByName('Pedidos').v.push(['M-2', dmy(hoy) + ' 22:20', 'Mesa 7 · Juan', '', '1 x Milanesa', '12000', '', 'Entregado', 'Mesa']);
RE.getSheetByName('Pedidos').v.push(['M-0', dmy(hoy) + ' 19:00', 'Mesa 7 · Otro', '', '1 x Agua', '2000', '', 'Entregado', 'Mesa']);
RE.getSheetByName('Pedidos').v[2].push('Dirección'); RE.getSheetByName('Pedidos').v.slice(3).forEach(r => r[9] = /^Mesa \d/.test(r[2]) ? r[2].split(' · ')[0] : '');
RE.insertSheet('Menú').v = H('M', ['Plato', 'Precio', 'Disponible'], [['Milanesa', '12000', 'Sí'], ['Agua', '2000', 'Sí']]);
RE.insertSheet('Códigos de mesa').v = H('CM', ['Mesa', 'Código', 'Desde'], [['7', '1234', dmy(hoy) + ' 21:30'], ['8', '', '']]);
ok(api(c2, { accion: 'fe_cuenta', slug: 'esquina', k: 'MOZO1', mesa: 8 }).error.indexOf('no está abierta') > 0, 'mesa cerrada');
ok(api(c2, { accion: 'fe_cuenta', slug: 'esquina', k: 'X', mesa: 7 }).sinPermiso, 'sin código no imprime');
r = api(c2, { accion: 'fe_cuenta', slug: 'esquina', k: 'MOZO1', mesa: 7 });
ok(r.ok && r.total === 38000 && r.refs.join() === 'M-1,M-2' && r.items.length === 2 && r.items[0].c === 3 && r.items[0].i === 36000 && r.personas.length === 2 && r.fe, 'cuenta de la mesa ' + JSON.stringify(r.items));
ok(/NO VÁLIDO COMO FACTURA/.test(r.html) && /MESA 7/.test(r.html) && /36\.000,00/.test(r.html) && /window\.print/.test(r.html), 'precuenta');
fs.writeFileSync(path.join(os.tmpdir(), 'fe_cuenta.html'), r.html);
ok(api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'MOZO1', monto: 1 }).sinPermiso, 'el mozo no factura');
let fm = api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'ENC1', monto: r.total, detalle: r.detalle, ref: r.refs.join(','), mesa: 7, items: r.items });
ok(fm.ok, 'factura de la mesa ' + JSON.stringify(fm));
let ff = c2.feFacturas_(RE).find(x => x.ID === fm.id);
ok(ff.Referencia === 'M-1,M-2' && ff.Origen === 'Mesa 7' && JSON.parse(ff['Ítems']).length === 2, 'fila con ítems y pedidos');
ok(api(c2, { accion: 'fe_cuenta', slug: 'esquina', k: 'ENC1', mesa: 7 }).facturada === fm.id, 'la mesa queda facturada');
ok(/ya tiene factura/.test(api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'ENC1', monto: 12000, ref: 'M-2' }).error), 'no factura un pedido de la mesa otra vez');
ok(!api(c2, { accion: 'fe_estado', lista: true, slug: 'esquina', k: 'ENC1' }).pendientes.some(p => /^M-[12]$/.test(p.ref)), 'pedidos de la mesa fuera de pendientes');
let tk = api(c2, { accion: 'fe_ticket', slug: 'esquina', k: 'ENC1', id: fm.id });
ok(tk.ok && /FACTURA C/.test(tk.html) && /Cód\. 011/.test(tk.html) && /3 x Milanesa/.test(tk.html) && /36\.000,00/.test(tk.html) && /CAE 86/.test(tk.html) && /size:80mm/.test(tk.html) && /afip\.gob\.ar\/fe\/qr/.test(tk.html), 'ticket 80 mm');
ok(/PRUEBA · SIN VALIDEZ FISCAL/.test(tk.html) && /A CONSUMIDOR FINAL/.test(tk.html), 'ticket de prueba a consumidor final');
fs.writeFileSync(path.join(os.tmpdir(), 'fe_ticket_c.html'), tk.html);
// Pedido suelto: ítems con precios de la carta
fm = api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'ENC1', monto: 14000, detalle: '1 x Milanesa, 1 x Agua' });
ok(JSON.parse(c2.feFacturas_(RE).find(x => x.ID === fm.id)['Ítems'])[1].p === 2000, 'precios de la carta');
fm = api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'ENC1', monto: 999, detalle: '1 x Milanesa' });
ok(!JSON.parse(c2.feFacturas_(RE).find(x => x.ID === fm.id)['Ítems'])[0].p, 'si no cierra, sin precio por renglón');
// Responsable inscripto: B con IVA contenido, 58 mm, imprimir solo
r = api(c2, { accion: 'fe_guardar', slug: 'esquina', k: 'SALON1', datos: { cond: 'Responsable inscripto', ticket: '58', imprimir: true } });
ok(r.ok && r.cfg.ticket === '58' && r.cfg.imprimir, 'ajustes de ticket');
fm = api(c2, { accion: 'fe_emitir', slug: 'esquina', k: 'SALON1', monto: 24200, detalle: '2 x Milanesa', cliente: { docTipo: 96, docNro: '30123456', nombre: 'Juan Ficticio' } });
ok(fm.ok && fm.imprimir && fm.tipo === 'Factura B', 'B imprime sola');
tk = api(c2, { accion: 'fe_ticket', slug: 'esquina', k: 'SALON1', id: fm.id });
ok(/size:58mm/.test(tk.html) && /Transparencia Fiscal/.test(tk.html) && /IVA contenido/.test(tk.html) && /DNI: 30123456/.test(tk.html) && /IVA RESPONSABLE INSCRIPTO/.test(tk.html), 'ticket B 58 mm');
fs.writeFileSync(path.join(os.tmpdir(), 'fe_ticket_b.html'), tk.html);
w = c2.feInterceptar_({ parameter: Object.assign(Object.fromEntries(new URL(c2.feLink_('esquina', fm.id)).searchParams), { f: 'ticket', w: '80' }) }, {});
ok(/size:80mm/.test(w.h) && /Imprimir ticket/.test(w.h), 'ticket por link');
// Hoja vieja sin la columna Ítems: se agrega
const vieja = RE.getSheetByName('Facturas'); vieja.v[2] = vieja.v[2].slice(0, 21); c2.feHoja_(RE);
ok(vieja.v[2][21] === 'Ítems', 'migra la hoja');

// ═══ 9. Paneles ═══
const D = { cfg: { codigo_panel: 'DUENO1' } };
ok(c.fePanelUi_(D, {}, 'DUENO1').indexOf('feCliente_') > 0 && c.fePanelUi_(D, {}, 'PROF') === '', 'pestaña solo para el dueño');
const html = '<html><body><nav><button data-t="ahora">Ahora</button><div class="grupo">Clientes</div></nav><main><section class="tab" id="t-ahora"></section></main></body></html>';
const h2 = c.fePanelResto_(html, { ok: true }, {});
ok(/data-t="fe" data-fe="1"[\s\S]*<div class="grupo">Clientes/.test(h2) && /id="t-fe"/.test(h2) && h2.indexOf('feCliente_') > h2.indexOf('</main>'), 'panel restaurante');
ok(c.fePanelResto_('<html>', { ok: true }, {}) === '<html>', 'sin nav no toca nada');
new vm.Script(c.fePanelUi_(D, {}, 'DUENO1').replace(/^[\s\S]*<script>/, '').replace(/<\/script>$/, '')); n++;
fs.writeFileSync(path.join(os.tmpdir(), 'fe_panel_ui.html'), c.fePanelUi_(D, {}, 'DUENO1'));

// Ganchos: cada texto viejo aparece una vez en el código vivo de referencia (si está disponible)
const G = JSON.parse(fs.readFileSync(GS + 'Facturacion_ganchos.json', 'utf8'));
ok(G.length === 3 && G.every(g => g[2].indexOf(g[1].trim().slice(0, 20)) >= 0 || g[2].indexOf('fePanelResto_') >= 0), 'ganchos');
console.log('OK ' + n + ' pruebas');
module.exports = { hoyDmy: dmy(hoy), c, c2, BE, RE, props, TMP, CUIT, A, execFileSync };
