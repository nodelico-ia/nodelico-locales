// Nodelico · Facturación electrónica con ARCA (ex AFIP) (3/12/2026)
// Opcional por local. Cada local factura con SU CUIT, SU punto de venta y SU certificado: Nodelico nunca factura por él.
// Conexión directa a los web services oficiales de ARCA (WSAA + WSFEv1) desde Apps Script: sin intermediarios ni costo.
//
// Qué hace
//   · Factura C (monotributo y exentos), B (responsable inscripto a consumidor final, monotributista sin CUIT, exento) y
//     A (responsable inscripto a responsable inscripto o monotributista con CUIT). Nota de crédito para anular.
//   · Desde el panel: pestaña "Facturas" en turnos, canchas y clases, y "Facturación" en el panel de restaurantes.
//     Lista los cobros (o pedidos) sin factura con un botón Facturar, factura manual, facturas emitidas, comprobante
//     con el QR de ARCA para imprimir o mandar por WhatsApp.
//   · Automático (opcional): cada 10 minutos factura a consumidor final los cobros nuevos (todos o solo Mercado Pago).
//   · Entorno de prueba (homologación de ARCA, sin validez fiscal) o real, por local.
//
// Certificado
//   · El panel genera la clave y el pedido de certificado (CSR) en el navegador del dueño. La clave privada queda en
//     Propiedades del script (FE_KEY_<slug>_<entorno>), nunca en la planilla. El dueño sube el CSR en ARCA, baja el
//     certificado y lo carga en el panel (FE_CRT_<slug>_<entorno>). El panel le explica cada paso.
//   · Opción delegada (cuando Nodelico tenga CUIT): el local le delega el servicio "Facturación electrónica" al CUIT de
//     Nodelico y se usa un solo certificado: FE_NODELICO_KEY_<entorno>, FE_NODELICO_CRT_<entorno>.
//   · Editor: feCargarCertificado('slug', 'prueba'|'real', keyPem, crtPem) para cargarlo a mano.
//
// Firma (WSAA): CMS SignedData con SHA-256 y sin atributos firmados (la firma va sobre el XML del pedido, que es ASCII),
// porque Utilities.computeRsaSha256Signature solo firma texto. El ticket de acceso dura 12 h y se guarda en Propiedades.
//
// Ganchos (ver Facturacion_ganchos.json): mlInterceptar_ (API fe_* y página del comprobante ?fe=ver),
// Turnos_Local.gs (panel: fePanelUi_) y Pagina_Local.gs (panel de restaurantes: fePanelResto_).

const FE_URL = {
  prueba: { wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms', wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx' },
  real: { wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms', wsfe: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx' }
};
const FE_COLS = ['ID', 'Fecha', 'Hora', 'Comprobante', 'Punto de venta', 'Número', 'CAE', 'Vto CAE', 'Cliente', 'Documento', 'Condición IVA', 'Neto', 'IVA',
  'Total', 'Detalle', 'Origen', 'Referencia', 'Estado', 'Asociada', 'Entorno', 'Notas'];
const FE_ANCHOS = [150, 95, 60, 130, 90, 90, 140, 95, 170, 130, 150, 100, 90, 100, 240, 90, 150, 100, 150, 80, 260];
const FE_TIPOS = { 1: 'Factura A', 6: 'Factura B', 11: 'Factura C', 3: 'Nota de crédito A', 8: 'Nota de crédito B', 13: 'Nota de crédito C' };
const FE_NC = { 1: 3, 6: 8, 11: 13 };
const FE_COND_IVA = { 1: 'IVA Responsable Inscripto', 4: 'IVA Sujeto Exento', 5: 'Consumidor Final', 6: 'Responsable Monotributo', 7: 'Sujeto No Categorizado', 13: 'Monotributista Social', 15: 'IVA No Alcanzado', 16: 'Monotributo Trabajador Independiente Promovido' };
const FE_DOC = { 80: 'CUIT', 86: 'CUIL', 96: 'DNI', 99: 'Consumidor final' };
const FE_TOPE_CF = 10000000; // RG 5700/2025: desde este monto hay que identificar al consumidor final
const FE_EMISOR = ['Monotributo', 'Responsable inscripto', 'Exento'];

// ── ASN.1 / DER (lo usan el servidor y el navegador: se inyecta con toString) ──
function feDerLib_() {
  function len(n) { if (n < 128) return [n]; var b = []; while (n > 0) { b.unshift(n & 255); n = Math.floor(n / 256); } return [0x80 | b.length].concat(b); }
  function tlv(tag, c) { return [tag].concat(len(c.length), c); }
  function cat(a) { var o = []; a.forEach(function (x) { for (var i = 0; i < x.length; i++) o.push(x[i]); }); return o; }
  function seq() { return tlv(0x30, cat([].slice.call(arguments))); }
  function set() { return tlv(0x31, cat([].slice.call(arguments))); }
  function oid(s) {
    var p = s.split('.').map(Number), o = [40 * p[0] + p[1]];
    for (var i = 2; i < p.length; i++) { var v = p[i], b = [v & 127]; v = Math.floor(v / 128); while (v > 0) { b.unshift((v & 127) | 128); v = Math.floor(v / 128); } o = o.concat(b); }
    return tlv(6, o);
  }
  function ascii(s) { var o = []; for (var i = 0; i < s.length; i++) o.push(s.charCodeAt(i) & 255); return o; }
  function utf8(s) { var u = unescape(encodeURIComponent(s)); return ascii(u); }
  function int(n) { var b = []; do { b.unshift(n & 255); n = Math.floor(n / 256); } while (n > 0); if (b[0] & 128) b.unshift(0); return tlv(2, b); }
  function u8(b) { var o = []; for (var i = 0; i < b.length; i++) o.push(b[i] & 255); return o; }
  // Lee un TLV en la posición p: { tag, ini (contenido), fin, todo: [desde, hasta] }
  function leer(b, p) {
    var tag = b[p], l = b[p + 1], ini = p + 2;
    if (l & 128) { var n = l & 127; l = 0; for (var i = 0; i < n; i++) l = l * 256 + b[p + 2 + i]; ini = p + 2 + n; }
    return { tag: tag, ini: ini, fin: ini + l, desde: p };
  }
  function hijos(b, t) { var o = [], p = t.ini; while (p < t.fin) { var h = leer(b, p); o.push(h); p = h.fin; } return o; }
  function crudo(b, t) { return b.slice(t.desde, t.fin); }
  return { len: len, tlv: tlv, cat: cat, seq: seq, set: set, oid: oid, ascii: ascii, utf8: utf8, int: int, u8: u8, leer: leer, hijos: hijos, crudo: crudo };
}
const FE_DER = feDerLib_();

function fePemBytes_(pem) { return FE_DER.u8(Utilities.base64Decode(String(pem || '').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, ''))); }
// Datos del certificado: emisor y serie (para el CMS), CUIT, alias, vencimiento y módulo de la clave pública.
function feCertInfo_(pem) {
  const D = FE_DER, b = fePemBytes_(pem), cert = D.leer(b, 0), tbs = D.hijos(b, cert)[0];
  let h = D.hijos(b, tbs); if (h[0].tag === 0xA0) h = h.slice(1);
  const serie = h[0], emisor = h[2], validez = D.hijos(b, h[3]), sujeto = h[4], spki = h[5];
  const txt = t => String.fromCharCode.apply(null, b.slice(t.ini, t.fin));
  const atributos = {};
  D.hijos(b, sujeto).forEach(rdn => D.hijos(b, rdn).forEach(av => { const x = D.hijos(b, av); atributos[b.slice(x[0].ini, x[0].fin).join('.')] = txt(x[1]); }));
  const fin = txt(validez[1]); // UTCTime AAMMDDhhmmssZ
  const vence = fin.length === 13 ? '20' + fin.slice(0, 2) + '-' + fin.slice(2, 4) + '-' + fin.slice(4, 6) : fin.slice(0, 4) + '-' + fin.slice(4, 6) + '-' + fin.slice(6, 8);
  const bits = D.hijos(b, spki)[1], rsa = D.leer(b, bits.ini + 1), mod = D.hijos(b, rsa)[0];
  return { der: b, serie: D.crudo(b, serie), emisor: D.crudo(b, emisor), cuit: String(atributos['85.4.5'] || '').replace(/\D/g, ''), alias: atributos['85.4.3'] || '',
    vence, modulo: feHex_(b.slice(mod.ini, mod.fin)) };
}
function feClaveModulo_(pem) {
  const D = FE_DER, b = fePemBytes_(pem), h = D.hijos(b, D.leer(b, 0));
  const priv = h.length === 3 ? D.leer(b, h[2].ini) : D.leer(b, 0); // PKCS#8 o PKCS#1
  const mod = D.hijos(b, priv)[1];
  return feHex_(b.slice(mod.ini, mod.fin));
}
function feHex_(a) { let i = 0; while (i < a.length - 1 && a[i] === 0) i++; return a.slice(i).map(x => ('0' + x.toString(16)).slice(-2)).join(''); }
function feClavePkcs8_(pem) {
  pem = String(pem || '').trim();
  if (/BEGIN PRIVATE KEY/.test(pem)) return pem;
  if (!/BEGIN RSA PRIVATE KEY/.test(pem)) throw new Error('La clave no tiene el formato esperado.');
  const D = FE_DER, raw = fePemBytes_(pem);
  const der = D.seq(D.int(0), D.seq(D.oid('1.2.840.113549.1.1.1'), [5, 0]), D.tlv(4, raw));
  return '-----BEGIN PRIVATE KEY-----\n' + Utilities.base64Encode(der).replace(/(.{64})/g, '$1\n').trim() + '\n-----END PRIVATE KEY-----\n';
}

// CMS SignedData (sin atributos firmados) con el TRA adentro. Devuelve base64.
function feCms_(tra, crtPem, keyPem) {
  if (/[^\x20-\x7e]/.test(tra)) throw new Error('El pedido a ARCA tiene caracteres no permitidos.');
  const D = FE_DER, c = feCertInfo_(crtPem);
  const firma = FE_DER.u8(Utilities.computeRsaSha256Signature(tra, feClavePkcs8_(keyPem)));
  const sha256 = D.seq(D.oid('2.16.840.1.101.3.4.2.1'), [5, 0]);
  const firmante = D.seq(D.int(1), D.seq(c.emisor, c.serie), sha256, D.seq(D.oid('1.2.840.113549.1.1.1'), [5, 0]), D.tlv(4, firma));
  const sd = D.seq(D.int(1), D.set(sha256), D.seq(D.oid('1.2.840.113549.1.7.1'), D.tlv(0xA0, D.tlv(4, D.ascii(tra)))), D.tlv(0xA0, c.der), D.set(firmante));
  return Utilities.base64Encode(D.seq(D.oid('1.2.840.113549.1.7.2'), D.tlv(0xA0, sd)));
}
function feIsoAr_(ms) { return Utilities.formatDate(new Date(ms), NL_TZ, "yyyy-MM-dd'T'HH:mm:ss") + '-03:00'; }
function feTra_(servicio, ahora) {
  return '<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>' + Math.floor(ahora / 1000) + '</uniqueId><generationTime>' +
    feIsoAr_(ahora - 6e5) + '</generationTime><expirationTime>' + feIsoAr_(ahora + 6e5) + '</expirationTime></header><service>' + servicio + '</service></loginTicketRequest>';
}

// ── XML mínimo ──
function feEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])); }
function feDesesc_(s) { return String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#xD;|&#13;/g, '').replace(/&amp;/g, '&'); }
function feTag_(xml, tag) { const m = String(xml || '').match(new RegExp('<(?:\\w+:)?' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?' + tag + '>')); return m ? m[1] : ''; }
function feTodos_(xml, tag) { const o = [], re = new RegExp('<(?:\\w+:)?' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?' + tag + '>', 'g'); let m; while ((m = re.exec(String(xml || '')))) o.push(m[1]); return o; }
function feMsgs_(xml, grupo, item) { return feTodos_(feTag_(xml, grupo), item).map(x => ({ code: feTag_(x, 'Code'), msg: feDesesc_(feTag_(x, 'Msg')) })); }

// ── Credenciales del local ──
function feProps_() { return PropertiesService.getScriptProperties(); }
function feEntorno_(cfg) { return /^real|produ/i.test(String(cfg.fe_entorno || '')) ? 'real' : 'prueba'; }
function feCredenciales_(slug, cfg) {
  const ent = feEntorno_(cfg), p = feProps_();
  if (/^deleg/i.test(String(cfg.fe_modo || ''))) {
    const crt = p.getProperty('FE_NODELICO_CRT_' + ent), key = p.getProperty('FE_NODELICO_KEY_' + ent);
    return crt && key ? { crt, key, ent, quien: 'nodelico' } : null;
  }
  const crt = p.getProperty('FE_CRT_' + slug + '_' + ent), key = p.getProperty('FE_KEY_' + slug + '_' + ent);
  return crt && key ? { crt, key, ent, quien: slug } : null;
}
// Solo editor: cargar a mano clave y certificado de un local.
function feCargarCertificado(slug, entorno, keyPem, crtPem) {
  slug = String(slug || '').toLowerCase().trim(); entorno = entorno === 'real' ? 'real' : 'prueba';
  if (!slug) throw new Error('Falta el slug.');
  const r = feGuardarCert_(slug, entorno, crtPem, keyPem);
  if (!r.ok) throw new Error(r.error);
  Logger.log('Listo: ' + slug + ' (' + entorno + ') · CUIT ' + r.cuit + ' · vence ' + r.vence);
}
function feGuardarCert_(slug, ent, crtPem, keyPem) {
  let info; try { info = feCertInfo_(crtPem); } catch (e) { return { ok: false, error: 'Ese archivo no parece un certificado. Bajalo de nuevo de ARCA (.crt) y probá otra vez.' }; }
  const p = feProps_(), key = keyPem || p.getProperty('FE_KEY_' + slug + '_' + ent);
  if (!key) return { ok: false, error: 'Primero generá el pedido de certificado desde este panel.' };
  let mod; try { mod = feClaveModulo_(key); } catch (e) { return { ok: false, error: 'La clave guardada está dañada. Generá un pedido nuevo.' }; }
  if (mod !== info.modulo) return { ok: false, error: 'Ese certificado no corresponde al último pedido que generaste en este panel. Fijate de subir el pedido (CSR) que bajaste acá.' };
  const o = {}; o['FE_CRT_' + slug + '_' + ent] = String(crtPem).trim(); o['FE_KEY_' + slug + '_' + ent] = String(key).trim();
  p.setProperties(o, false);
  p.deleteProperty('FE_TA_' + slug + '_' + ent);
  return { ok: true, cuit: info.cuit, alias: info.alias, vence: info.vence };
}

// ── WSAA: ticket de acceso (12 h) ──
function feTicket_(cred, forzar) {
  const p = feProps_(), clave = 'FE_TA_' + cred.quien + '_' + cred.ent;
  if (!forzar) { try { const t = JSON.parse(p.getProperty(clave) || 'null'); if (t && t.exp - Date.now() > 10 * 6e4) return t; } catch (e) {} }
  const cms = feCms_(feTra_('wsfe', Date.now()), cred.crt, cred.key);
  const env = '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov"><soapenv:Header/><soapenv:Body><wsaa:loginCms><wsaa:in0>' +
    cms + '</wsaa:in0></wsaa:loginCms></soapenv:Body></soapenv:Envelope>';
  const r = UrlFetchApp.fetch(FE_URL[cred.ent].wsaa, { method: 'post', contentType: 'text/xml; charset=utf-8', headers: { SOAPAction: '""' }, payload: env, muteHttpExceptions: true });
  const x = r.getContentText();
  const ret = feDesesc_(feTag_(x, 'loginCmsReturn'));
  if (!ret) {
    const f = feDesesc_(feTag_(x, 'faultstring')) || ('HTTP ' + r.getResponseCode());
    console.log('WSAA ' + cred.quien + ' ' + cred.ent + ': ' + f);
    if (/alreadyAuthenticated/i.test(x)) throw new Error('ARCA ya entregó un permiso para este certificado y todavía no venció. Probá de nuevo en un rato.');
    if (/cms\.cert\.untrusted|cert.*(expired|vencid)/i.test(x)) throw new Error('ARCA no reconoce el certificado o está vencido. Generá uno nuevo desde Ajustes.');
    if (/notAuthorized|no autorizado|computador/i.test(x)) throw new Error('El certificado no tiene permiso para facturar. En ARCA, Administrador de Relaciones, falta asociarlo al servicio Facturación electrónica.');
    throw new Error('ARCA no aceptó el certificado: ' + f);
  }
  const exp = Date.parse(feTag_(ret, 'expirationTime')) || (Date.now() + 11 * 36e5);
  const t = { token: feTag_(ret, 'token'), sign: feTag_(ret, 'sign'), exp };
  p.setProperty(clave, JSON.stringify(t));
  return t;
}

// ── WSFEv1 ──
function feSoap_(cred, cuit, metodo, cuerpo) {
  const t = feTicket_(cred);
  const env = '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><' + metodo + ' xmlns="http://ar.gov.afip.dif.FEV1/">' +
    '<Auth><Token>' + t.token + '</Token><Sign>' + t.sign + '</Sign><Cuit>' + cuit + '</Cuit></Auth>' + (cuerpo || '') + '</' + metodo + '></soap:Body></soap:Envelope>';
  const r = UrlFetchApp.fetch(FE_URL[cred.ent].wsfe, { method: 'post', contentType: 'text/xml; charset=utf-8', headers: { SOAPAction: 'http://ar.gov.afip.dif.FEV1/' + metodo }, payload: env, muteHttpExceptions: true });
  const x = r.getContentText();
  if (r.getResponseCode() >= 500 && !feTag_(x, metodo + 'Result')) throw new Error('ARCA no responde (' + r.getResponseCode() + '). Probá de nuevo en unos minutos.');
  const errs = feMsgs_(feTag_(x, metodo + 'Result'), 'Errors', 'Err');
  if (errs.some(e => /^(600|601|602)$/.test(e.code))) feProps_().deleteProperty('FE_TA_' + cred.quien + '_' + cred.ent); // token o firma inválidos
  return x;
}
function feUltimo_(cred, cuit, pv, tipo) {
  const x = feSoap_(cred, cuit, 'FECompUltimoAutorizado', '<PtoVta>' + pv + '</PtoVta><CbteTipo>' + tipo + '</CbteTipo>');
  const errs = feMsgs_(x, 'Errors', 'Err');
  if (errs.length) throw new Error(feErrorTxt_(errs));
  return +feTag_(x, 'CbteNro') || 0;
}
function fePuntosVenta_(cred, cuit) {
  const x = feSoap_(cred, cuit, 'FEParamGetPtosVenta', '');
  return { lista: feTodos_(x, 'PtoVenta').map(p => ({ nro: +feTag_(p, 'Nro'), tipo: feTag_(p, 'EmisionTipo'), baja: feTag_(p, 'Bloqueado') === 'S' || (feTag_(p, 'FchBaja') && feTag_(p, 'FchBaja') !== 'NULL') })),
    errs: feMsgs_(x, 'Errors', 'Err') };
}
function feConsultar_(cred, cuit, pv, tipo, nro) {
  const x = feSoap_(cred, cuit, 'FECompConsultar', '<FeCompConsReq><CbteTipo>' + tipo + '</CbteTipo><CbteNro>' + nro + '</CbteNro><PtoVta>' + pv + '</PtoVta></FeCompConsReq>');
  const g = feTag_(x, 'ResultGet'); if (!g) return null;
  return { cae: feTag_(g, 'CodAutorizacion'), vto: feTag_(g, 'FchVto'), total: +feTag_(g, 'ImpTotal') || 0, doc: feTag_(g, 'DocNro'), fecha: feTag_(g, 'CbteFch'), resultado: feTag_(g, 'Resultado') };
}
function feErrorTxt_(errs) {
  const amable = {
    '10016': 'El número de comprobante no es el siguiente. Probá de nuevo.',
    '10015': 'Ese punto de venta no está habilitado para web services en ARCA.',
    '600': 'El permiso de ARCA venció. Probá de nuevo.',
    '602': 'El CUIT no tiene permiso para facturar con este certificado. Revisá la relación en ARCA (Administrador de Relaciones).',
    '10246': 'Falta la condición frente al IVA del cliente.',
    '10243': 'La condición frente al IVA del cliente no corresponde a este tipo de factura.',
    '10013': 'Con ese monto hay que identificar al cliente (DNI o CUIT).',
    '10015b': ''
  };
  return errs.map(e => amable[e.code] || (e.code + ': ' + e.msg)).join(' · ');
}
function feMonto_(n) { return (Math.round(n * 100) / 100).toFixed(2); }
// d: { tipo, pv, nro, concepto, docTipo, docNro, fecha (yyyyMMdd), total, neto, iva, alic, condRec, asoc: {tipo, pv, nro, cuit, fecha} }
function feCaeXml_(d) {
  const serv = d.concepto !== 1 ? '<FchServDesde>' + d.fecha + '</FchServDesde><FchServHasta>' + d.fecha + '</FchServHasta><FchVtoPago>' + d.fecha + '</FchVtoPago>' : '';
  const asoc = d.asoc ? '<CbtesAsoc><CbteAsoc><Tipo>' + d.asoc.tipo + '</Tipo><PtoVta>' + d.asoc.pv + '</PtoVta><Nro>' + d.asoc.nro + '</Nro><Cuit>' + d.asoc.cuit + '</Cuit><CbteFch>' + d.asoc.fecha + '</CbteFch></CbteAsoc></CbtesAsoc>' : '';
  const iva = d.iva > 0 || d.alic ? '<Iva><AlicIva><Id>' + d.alic + '</Id><BaseImp>' + feMonto_(d.neto) + '</BaseImp><Importe>' + feMonto_(d.iva) + '</Importe></AlicIva></Iva>' : '';
  return '<FeCAEReq><FeCabReq><CantReg>1</CantReg><PtoVta>' + d.pv + '</PtoVta><CbteTipo>' + d.tipo + '</CbteTipo></FeCabReq><FeDetReq><FECAEDetRequest>' +
    '<Concepto>' + d.concepto + '</Concepto><DocTipo>' + d.docTipo + '</DocTipo><DocNro>' + d.docNro + '</DocNro><CbteDesde>' + d.nro + '</CbteDesde><CbteHasta>' + d.nro + '</CbteHasta>' +
    '<CbteFch>' + d.fecha + '</CbteFch><ImpTotal>' + feMonto_(d.total) + '</ImpTotal><ImpTotConc>0.00</ImpTotConc><ImpNeto>' + feMonto_(d.neto) + '</ImpNeto><ImpOpEx>0.00</ImpOpEx>' +
    '<ImpTrib>0.00</ImpTrib><ImpIVA>' + feMonto_(d.iva) + '</ImpIVA>' + serv + '<MonId>PES</MonId><MonCotiz>1</MonCotiz><CondicionIVAReceptorId>' + d.condRec + '</CondicionIVAReceptorId>' +
    asoc + iva + '</FECAEDetRequest></FeDetReq></FeCAEReq>';
}
function feSolicitar_(cred, cuit, d) {
  const x = feSoap_(cred, cuit, 'FECAESolicitar', feCaeXml_(d));
  const det = feTag_(x, 'FECAEDetResponse'), res = feTag_(det, 'Resultado') || feTag_(x, 'Resultado');
  const errs = feMsgs_(x, 'Errors', 'Err'), obs = feMsgs_(det, 'Observaciones', 'Obs');
  if (res === 'A') return { ok: true, cae: feTag_(det, 'CAE'), vto: feTag_(det, 'CAEFchVto'), obs };
  return { ok: false, errs: errs.concat(obs), error: feErrorTxt_(errs.concat(obs)) || 'ARCA rechazó la factura.' };
}
