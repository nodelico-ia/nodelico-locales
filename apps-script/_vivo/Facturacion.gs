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
  'Total', 'Detalle', 'Origen', 'Referencia', 'Estado', 'Asociada', 'Entorno', 'Notas', 'Ítems'];
const FE_ANCHOS = [150, 95, 60, 130, 90, 90, 140, 95, 170, 130, 150, 100, 90, 100, 240, 90, 150, 100, 150, 80, 260, 300];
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
  if (errs.some(e => e.code === '600')) feProps_().deleteProperty('FE_TA_' + cred.quien + '_' + cred.ent); // token vencido o firma inválida: pedir otro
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
    '601': 'El CUIT no tiene permiso para facturar con este certificado. Revisá la relación en ARCA (Administrador de Relaciones).',
    '10246': 'Falta la condición frente al IVA del cliente.',
    '10243': 'La condición frente al IVA del cliente no corresponde a este tipo de factura.',
    '10013': 'Con ese monto hay que identificar al cliente (DNI o CUIT).'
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

// ══════════════════════════════════════════════════════════════════════════
// Locales, acceso y configuración
// ══════════════════════════════════════════════════════════════════════════
function feLocal_(slug) {
  slug = String(slug || '').toLowerCase().trim(); if (!slug) return null;
  const T = typeof tuLocales_ === 'function' ? tuLocales_()[slug] : null; if (T) return { slug, tipo: 'turnos', sheet: T.sheet };
  const R = typeof nlLocales_ === 'function' ? nlLocales_()[slug] : null; if (R) return { slug, tipo: 'resto', sheet: R.sheet };
  return null;
}
function feLeerCfg_(ss) { const c = {}; nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) c[String(r.Clave).trim()] = r.Valor; }); return c; }
// Quién entra: dueño del panel de turnos (codigo_panel) o del de restaurantes (codigo_salon), o del equipo de Panel Pro
// un Dueño o un Encargado con permiso de caja. Los demás no ven facturación.
function feAcceso_(b, equipo) {
  const L = feLocal_(b.slug); if (!L) return { error: 'No encontré el local.' };
  const ss = SpreadsheetApp.openById(L.sheet), cfg = feLeerCfg_(ss), k = String(b.k || '').trim();
  let rol = '';
  if (L.tipo === 'turnos') { if (k && k === String(cfg.codigo_panel || '').trim()) rol = 'Dueño'; }
  else if (k && k === String(cfg.codigo_salon || '').trim()) rol = 'Dueño';
  else if (k && typeof ppEquipoDatos_ === 'function') {
    try {
      const d = ppEquipoDatos_(L.slug), p = d && d.eq.filter(x => x.k === k && x.activo)[0];
      if (p && (p.rol === 'Dueño' || (p.rol === 'Encargado' && (p.perms || []).indexOf('caja') >= 0) || (equipo && p.rol !== 'Cocina'))) rol = p.rol;
    } catch (e) { console.log('fe equipo: ' + e); }
  }
  if (!rol) return { error: 'Tu acceso no incluye facturación. Pedíselo al dueño del local.', sinPermiso: true };
  return { L, ss, cfg, rol };
}
function feConf_(cfg, L) {
  const cond = FE_EMISOR.indexOf(String(cfg.fe_condicion || '')) >= 0 ? String(cfg.fe_condicion) : 'Monotributo';
  const conc = +cfg.fe_concepto || (L && L.tipo === 'resto' ? 1 : 2);
  return { activa: tuSiFe_(cfg.fe_activa), cuit: String(cfg.fe_cuit || '').replace(/\D/g, ''), razon: String(cfg.fe_razon || '').trim(), cond, pv: +String(cfg.fe_pv || '').replace(/\D/g, '') || 0,
    domicilio: String(cfg.fe_domicilio || '').trim(), iibb: String(cfg.fe_iibb || '').trim(), inicio: String(cfg.fe_inicio || '').trim(), entorno: feEntorno_(cfg),
    modo: /^deleg/i.test(String(cfg.fe_modo || '')) ? 'delegado' : 'propio', auto: ['No', 'Mercado Pago', 'Todos'].indexOf(String(cfg.fe_auto || '')) >= 0 ? String(cfg.fe_auto) : 'No',
    concepto: [1, 2, 3].indexOf(conc) >= 0 ? conc : 2, ticket: String(cfg.fe_ticket || '') === '58' ? '58' : '80', imprimir: tuSiFe_(cfg.fe_imprimir), iva: String(cfg.fe_iva || '') === '10.5' ? '10.5' : '21', nombre: String(cfg.nombre_local || cfg.nombre || '').trim() };
}
function tuSiFe_(v) { return v === true || /^(true|s[ií])$/i.test(String(v == null ? '' : v).trim()); }
function feCuitOk_(c) {
  c = String(c || '').replace(/\D/g, ''); if (c.length !== 11) return false;
  const m = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < 10; i++) s += +c[i] * m[i];
  let v = 11 - (s % 11); if (v === 11) v = 0; if (v === 10) v = 9;
  return v === +c[10];
}
function feTipoFactura_(C, rec) {
  if (C.cond !== 'Responsable inscripto') return 11;
  return rec.docTipo === 80 && [1, 6, 13, 16].indexOf(rec.cond) >= 0 ? 1 : 6;
}
function feAlic_(C) { return C.iva === '10.5' ? { id: 4, tasa: 0.105 } : { id: 5, tasa: 0.21 }; }
function feImportes_(tipo, total, C) {
  if ([11, 13].indexOf(tipo) >= 0) return { neto: total, iva: 0, alic: 0 };
  const a = feAlic_(C), neto = Math.round(total / (1 + a.tasa) * 100) / 100;
  return { neto, iva: Math.round((total - neto) * 100) / 100, alic: a.id };
}
function feFaltan_(C) {
  const f = [];
  if (!feCuitOk_(C.cuit)) f.push('CUIT'); if (!C.razon) f.push('razón social'); if (!C.pv) f.push('punto de venta');
  if (!C.domicilio) f.push('domicilio comercial'); if (!C.inicio) f.push('inicio de actividades');
  return f;
}

// ── Hoja Facturas ──
function feHoja_(ss) {
  const vieja = ss.getSheetByName('Facturas');
  if (vieja) { // hojas creadas antes de sumar columnas: se agregan al final
    const enc = nlEncabezados_(vieja), falta = FE_COLS.filter(c => enc.indexOf(c) < 0);
    if (falta.length) vieja.getRange(3, enc.filter(String).length + 1, 1, falta.length).setValues([falta]);
    return;
  }
  const sh = ss.insertSheet('Facturas'), n = FE_COLS.length, ref = ss.getSheetByName('Servicios') || ss.getSheetByName('Turnos') || ss.getSheetByName('Pedidos');
  if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
  if (ref) {
    try {
      ref.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, n), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      ref.getRange(4, 2, 1, 1).copyTo(sh.getRange(4, 1, 400, n), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    } catch (e) { console.log('fe formato: ' + e); }
  }
  sh.getRange(1, 1).setValue('Facturas electrónicas');
  sh.getRange(2, 1).setValue('Cada factura y nota de crédito autorizada por ARCA (con CAE). La llena el panel; no la edites a mano.');
  sh.getRange(3, 1, 1, n).setValues([FE_COLS]);
  sh.getRange(4, 1, Math.max(1, sh.getMaxRows() - 3), n).setNumberFormat('@');
  FE_ANCHOS.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(3); sh.setHiddenGridlines(true);
}
function feFacturas_(ss) { return ss.getSheetByName('Facturas') ? nlLeer_(ss, 'Facturas').filter(r => r.ID) : []; }
function feIdNuevo_() { return 'F-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100); }
function feNumTxt_(pv, n) { return ('0000' + pv).slice(-5) + '-' + ('0000000' + n).slice(-8); }

// ── Link firmado al comprobante ──
function feClaveLink_() { let k = nlProp_('FE_LINK_KEY'); if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); feProps_().setProperty('FE_LINK_KEY', k); } return k; }
function feFirma_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, feClaveLink_())).replace(/=+$/, '').slice(0, 16); }
function feLink_(slug, id) {
  const base = nlProp_('API_URL') || ScriptApp.getService().getUrl();
  return base + '?fe=ver&l=' + encodeURIComponent(slug) + '&id=' + encodeURIComponent(id) + '&s=' + feFirma_(slug + '.' + id);
}

// ══════════════════════════════════════════════════════════════════════════
// Cobros que se pueden facturar (de cada tipo de panel)
// ══════════════════════════════════════════════════════════════════════════
function feIsoDdmm_(v) { const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : ''; }
function feHoraDe_(v) { const m = String(v || '').match(/(\d{1,2}):(\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; }
function feNumPlata_(v) { const s = String(v == null ? '' : v).replace(/[^\d,.-]/g, ''); if (!s) return 0; const n = Number(s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }
function feCobros_(ss, L, desdeIso) {
  const out = [], enc = h => ss.getSheetByName(h) ? nlEncabezados_(ss.getSheetByName(h)) : [];
  if (L.tipo === 'resto') {
    nlLeer_(ss, 'Pedidos').forEach(r => {
      if (!r.ID || /cancel/i.test(r.Estado || '')) return;
      const fh = String(r['Fecha y hora'] || ''), iso = feIsoDdmm_(fh) || (typeof ppCuando_ === 'function' && ppCuando_(fh) ? Utilities.formatDate(new Date(ppCuando_(fh)), NL_TZ, 'yyyy-MM-dd') : '');
      out.push({ ref: String(r.ID), iso, hora: feHoraDe_(fh), detalle: String(r.Pedido || '').replace(/\s+/g, ' ').slice(0, 120), cliente: String(r.Nombre || ''), wa: String(r.WhatsApp || '').replace(/\D/g, ''),
        monto: feNumPlata_(r.Total), medio: String(r.Pago || ''), tipo: String(r.Entrega || 'Pedido') });
    });
  } else if (enc('Caja').indexOf('Turno_ID') >= 0) { // canchas
    nlLeer_(ss, 'Caja').forEach(r => {
      if (!r.ID || ['Cancha', 'Buffet'].indexOf(String(r.Tipo || '')) < 0 || /anul/i.test(r.Estado || '')) return;
      out.push({ ref: String(r.ID), iso: feIsoDdmm_(r.Fecha), hora: feHoraDe_(r.Hora), detalle: String(r.Concepto || r.Tipo || ''), cliente: '', wa: '', monto: feNumPlata_(r.Monto), medio: String(r.Medio || ''), tipo: String(r.Tipo) });
    });
  } else if (ss.getSheetByName('Cobros')) {
    const h = enc('Cobros'), clases = h.indexOf('Mes') >= 0 && h.indexOf('Nombre') >= 0;
    nlLeer_(ss, 'Cobros').forEach(r => {
      if (!r.ID || /anul/i.test(r.Estado || '')) return;
      out.push({ ref: String(r.ID), iso: feIsoDdmm_(r.Fecha), hora: feHoraDe_(r.Hora), detalle: String(r.Detalle || r.Tipo || ''), cliente: String((clases ? r.Nombre : r.Cliente) || ''),
        wa: String(r.WhatsApp || '').replace(/\D/g, ''), monto: feNumPlata_(r.Monto), medio: String(r.Medio || ''), tipo: String(r.Tipo || '') });
    });
  }
  return out.filter(c => c.monto > 0 && (!desdeIso || c.iso >= desdeIso));
}
function fePendientes_(ss, L, dias) {
  const desde = Utilities.formatDate(new Date(Date.now() - (dias || 7) * 864e5), NL_TZ, 'yyyy-MM-dd');
  const hechas = {}, rechazos = {};
  feFacturas_(ss).forEach(f => feRefs_(f.Referencia).forEach(ref => { if (/emitida/i.test(f.Estado || '')) hechas[ref] = f.ID; else if (/rechaz/i.test(f.Estado || '')) rechazos[ref] = String(f.Notas || '').replace(/( · )?Emitió: .*$/, ''); }));
  return feCobros_(ss, L, desde).filter(c => !hechas[c.ref]).map(c => Object.assign(c, { rechazo: rechazos[c.ref] || '' }))
    .sort((a, b) => (b.iso + b.hora).localeCompare(a.iso + a.hora)).slice(0, 80);
}

// ══════════════════════════════════════════════════════════════════════════
// Emitir y anular
// ══════════════════════════════════════════════════════════════════════════
// o: { monto, detalle, origen, ref, cliente: { nombre, docTipo: 99|96|80|86, docNro, cond } }
function feReceptor_(C, c, total) {
  c = c || {};
  let docTipo = [80, 86, 96].indexOf(+c.docTipo) >= 0 ? +c.docTipo : 99, docNro = String(c.docNro || '').replace(/\D/g, '');
  if (docTipo === 99 || !docNro) { docTipo = 99; docNro = '0'; }
  if (docTipo === 80 && !feCuitOk_(docNro)) return { error: 'Revisá el CUIT del cliente: no es válido.' };
  if (docTipo === 96 && (docNro.length < 7 || docNro.length > 8)) return { error: 'Revisá el DNI del cliente.' };
  let cond = +c.cond || 5;
  if (docTipo !== 80 && [5, 6, 13, 16].indexOf(cond) < 0) cond = 5;
  if (docTipo === 99 && total >= FE_TOPE_CF) return { error: 'Desde ' + tuPlataFe_(FE_TOPE_CF) + ' hay que identificar al cliente con DNI o CUIT.' };
  const tipo = feTipoFactura_(C, { docTipo, cond });
  if (tipo === 6 && [1].indexOf(cond) >= 0) cond = 5;
  if (FE_COND_IVA[cond] === undefined) cond = 5;
  return { docTipo, docNro, cond, tipo, nombre: String(c.nombre || '').trim().slice(0, 80) };
}
function tuPlataFe_(n) { return '$' + Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function feEmitir_(ss, L, cfg, o, quien) {
  const C = feConf_(cfg, L), faltan = feFaltan_(C);
  if (!C.activa) return { ok: false, error: 'La facturación está apagada. Prendela en Ajustes de facturación.' };
  if (faltan.length) return { ok: false, error: 'Faltan datos fiscales: ' + faltan.join(', ') + '.' };
  const cred = feCredenciales_(L.slug, cfg); if (!cred) return { ok: false, error: 'Falta cargar el certificado de ARCA (Ajustes de facturación).' };
  const total = Math.round(feNumPlata_(o.monto) * 100) / 100;
  if (!(total > 0)) return { ok: false, error: 'Poné el monto.' };
  if (total > 999999999) return { ok: false, error: 'El monto es demasiado grande.' };
  const R = feReceptor_(C, o.cliente, total); if (R.error) return { ok: false, error: R.error };
  const refs = feRefs_(o.ref), ya = refs.length ? feFacturas_(ss).filter(f => /emitida/i.test(f.Estado || '') && feRefs_(f.Referencia).some(x => refs.indexOf(x) >= 0)) : [];
  if (ya.length) return { ok: false, error: refs.length > 1 ? 'Algún pedido de esta cuenta ya tiene factura.' : 'Ese cobro ya tiene factura.' };
  const imp = feImportes_(R.tipo, total, C), detalle = String(o.detalle || '').replace(/\s+/g, ' ').trim().slice(0, 200) || (C.concepto === 1 ? 'Venta' : 'Servicios');
  const lk = LockService.getScriptLock(); lk.waitLock(30000);
  try {
    feHoja_(ss);
    const r = feAutorizar_(cred, C, { tipo: R.tipo, concepto: C.concepto, docTipo: R.docTipo, docNro: R.docNro, total, neto: imp.neto, iva: imp.iva, alic: imp.alic, condRec: R.cond });
    const id = feIdNuevo_(), ahora = new Date();
    const fila = { ID: id, Fecha: Utilities.formatDate(ahora, NL_TZ, 'dd/MM/yyyy'), Hora: Utilities.formatDate(ahora, NL_TZ, 'HH:mm'), Comprobante: FE_TIPOS[R.tipo], 'Punto de venta': String(C.pv),
      'Número': r.ok ? String(r.nro) : '', CAE: r.ok ? r.cae : '', 'Vto CAE': r.ok ? feFechaTxt_(r.vto) : '', Cliente: R.nombre || (R.docTipo === 99 ? 'Consumidor final' : FE_DOC[R.docTipo] + ' ' + R.docNro),
      Documento: R.docTipo === 99 ? '' : FE_DOC[R.docTipo] + ' ' + R.docNro, 'Condición IVA': FE_COND_IVA[R.cond], Neto: feMonto_(imp.neto), IVA: feMonto_(imp.iva), Total: feMonto_(total),
      Detalle: detalle, Origen: String(o.origen || 'Manual'), Referencia: refs.join(','), Estado: r.ok ? 'Emitida' : 'Rechazada', Asociada: '', Entorno: C.entorno === 'real' ? 'Real' : 'Prueba',
      'Ítems': JSON.stringify(feItems_(ss, L, detalle, total, o.items)), Notas: [(r.ok ? (r.obs || []).map(x => x.msg).join(' · ') : String(r.error || '')).slice(0, 300), quien ? 'Emitió: ' + quien : ''].filter(String).join(' · ') };
    nlAgregar_(ss, 'Facturas', fila, 'ID');
    if (!r.ok) return { ok: false, error: r.error, id };
    return { ok: true, id, tipo: FE_TIPOS[R.tipo], numero: feNumTxt_(C.pv, r.nro), cae: r.cae, vto: feFechaTxt_(r.vto), total, link: feLink_(L.slug, id), prueba: C.entorno !== 'real', imprimir: C.imprimir };
  } catch (e) {
    console.log('fe emitir ' + L.slug + ': ' + (e && e.stack || e));
    return { ok: false, error: String(e && e.message || e).replace(/^Error:\s*/, '') };
  } finally { lk.releaseLock(); }
}
function feFechaTxt_(v) { const s = String(v || ''); return /^\d{8}$/.test(s) ? s.slice(6, 8) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4) : s; }
// Pide el número siguiente y el CAE. Si se corta la conexión, consulta si ARCA llegó a autorizarlo para no duplicar.
function feAutorizar_(cred, C, d, asoc) {
  const fecha = Utilities.formatDate(new Date(), NL_TZ, 'yyyyMMdd');
  for (let intento = 0; intento < 2; intento++) {
    const nro = feUltimo_(cred, C.cuit, C.pv, d.tipo) + 1;
    const req = Object.assign({}, d, { pv: C.pv, nro, fecha, asoc });
    let r;
    try { r = feSolicitar_(cred, C.cuit, req); }
    catch (e) {
      const q = (() => { try { return feConsultar_(cred, C.cuit, C.pv, d.tipo, nro); } catch (x) { return null; } })();
      if (q && q.cae && Math.abs(q.total - d.total) < 0.01 && String(+q.doc) === String(+d.docNro)) return { ok: true, nro, cae: q.cae, vto: q.vto, obs: [] };
      throw e;
    }
    if (r.ok) return Object.assign(r, { nro });
    if (!(r.errs || []).some(x => x.code === '10016')) return r; // 10016: el número ya se usó, se reintenta una vez
  }
  return { ok: false, error: 'ARCA no aceptó el número de comprobante. Probá de nuevo.' };
}
function feAnular_(ss, L, cfg, id, quien) {
  const C = feConf_(cfg, L), f = feFacturas_(ss).find(x => x.ID === String(id || ''));
  if (!f) return { ok: false, error: 'No encontré esa factura.' };
  if (!/emitida/i.test(f.Estado || '')) return { ok: false, error: 'Esa factura ya está anulada o no tiene CAE.' };
  const tipo = +Object.keys(FE_TIPOS).find(k => FE_TIPOS[k] === f.Comprobante), nc = FE_NC[tipo];
  if (!nc) return { ok: false, error: 'Las notas de crédito no se anulan desde acá.' };
  if (String(f.Entorno || '') !== (C.entorno === 'real' ? 'Real' : 'Prueba')) return { ok: false, error: 'Esa factura es de otro entorno (prueba o real).' };
  const cred = feCredenciales_(L.slug, cfg); if (!cred) return { ok: false, error: 'Falta el certificado de ARCA.' };
  const doc = String(f.Documento || '').match(/^(CUIT|CUIL|DNI)\s+(\d+)/), docTipo = doc ? +Object.keys(FE_DOC).find(k => FE_DOC[k] === doc[1]) : 99;
  const cond = +Object.keys(FE_COND_IVA).find(k => FE_COND_IVA[k] === f['Condición IVA']) || 5;
  const total = feNumPlata_(f.Total), neto = feNumPlata_(f.Neto), iva = feNumPlata_(f.IVA), fch = feIsoDdmm_(f.Fecha).replace(/-/g, '');
  const lk = LockService.getScriptLock(); lk.waitLock(30000);
  try {
    const r = feAutorizar_(cred, C, { tipo: nc, concepto: C.concepto, docTipo, docNro: doc ? doc[2] : '0', total, neto: [11, 13].indexOf(nc) >= 0 ? total : neto, iva: [11, 13].indexOf(nc) >= 0 ? 0 : iva,
      alic: [11, 13].indexOf(nc) >= 0 ? 0 : feAlic_(C).id, condRec: cond }, { tipo, pv: +f['Punto de venta'], nro: +f['Número'], cuit: C.cuit, fecha: fch });
    if (!r.ok) return { ok: false, error: r.error };
    const nid = feIdNuevo_(), ahora = new Date();
    nlAgregar_(ss, 'Facturas', { ID: nid, Fecha: Utilities.formatDate(ahora, NL_TZ, 'dd/MM/yyyy'), Hora: Utilities.formatDate(ahora, NL_TZ, 'HH:mm'), Comprobante: FE_TIPOS[nc], 'Punto de venta': String(C.pv),
      'Número': String(r.nro), CAE: r.cae, 'Vto CAE': feFechaTxt_(r.vto), Cliente: f.Cliente, Documento: f.Documento, 'Condición IVA': f['Condición IVA'], Neto: f.Neto, IVA: f.IVA, Total: f.Total,
      'Ítems': f['Ítems'] || '', Detalle: 'Anula ' + f.Comprobante + ' ' + feNumTxt_(f['Punto de venta'], f['Número']), Origen: 'Anulación', Referencia: '', Estado: 'Emitida', Asociada: f.ID, Entorno: f.Entorno,
      Notas: (f.Referencia ? 'Cobro ' + f.Referencia + ' · ' : '') + (quien ? 'Emitió: ' + quien : '') }, 'ID');
    nlActualizar_(ss, 'Facturas', 'ID', { ID: f.ID, Estado: 'Anulada', Asociada: nid }, false);
    return { ok: true, id: nid, numero: feNumTxt_(C.pv, r.nro), link: feLink_(L.slug, nid) };
  } catch (e) {
    console.log('fe anular ' + L.slug + ': ' + (e && e.stack || e));
    return { ok: false, error: String(e && e.message || e).replace(/^Error:\s*/, '') };
  } finally { lk.releaseLock(); }
}

// ══════════════════════════════════════════════════════════════════════════
// Entrada web (desde mlInterceptar_, en doGet y doPost)
// ══════════════════════════════════════════════════════════════════════════
function feInterceptar_(e, b) {
  const q = (e && e.parameter) || {};
  if (q.fe === 'ver') return feComprobanteWeb_(q);
  const acc = String((b && b.accion) || '');
  if (!/^fe_/.test(acc)) return null;
  let r;
  try { r = feApi_(acc, b); } catch (err) { console.error(err && err.stack || err); r = { ok: false, error: 'Algo falló. Probá de nuevo en un momento.' }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
function feApi_(acc, b) {
  const A = feAcceso_(b, acc === 'fe_cuenta'); if (A.error) return { ok: false, error: A.error, sinPermiso: !!A.sinPermiso };
  const { L, ss, cfg, rol } = A, dueno = rol === 'Dueño', quien = rol === 'Dueño' ? 'Dueño' : 'Encargado';
  if (acc === 'fe_cuenta') return feCuenta_(ss, L, cfg, b.mesa);
  if (acc === 'fe_ticket') { const f = feFacturas_(ss).find(x => x.ID === String(b.id || '')); return f && f.CAE ? { ok: true, html: feTicketHtml_(f, feConf_(cfg, L), false) } : { ok: false, error: 'No encontré esa factura.' }; }
  if (acc === 'fe_estado') return feEstado_(ss, L, cfg, rol, !!b.lista);
  if (acc === 'fe_emitir') return feEmitir_(ss, L, cfg, { monto: b.monto, detalle: b.detalle, origen: b.mesa ? 'Mesa ' + (+b.mesa || '') : b.ref ? 'Cobro' : 'Manual', ref: b.ref, cliente: b.cliente, items: b.items }, quien);
  if (acc === 'fe_anular') return feAnular_(ss, L, cfg, b.id, quien);
  if (!dueno) return { ok: false, error: 'Solo el dueño puede cambiar los ajustes de facturación.' };
  if (acc === 'fe_guardar') return feGuardar_(ss, L, cfg, b.datos || {});
  if (acc === 'fe_clave') return feNuevaClave_(L, cfg, b);
  if (acc === 'fe_cert') return feCargarCert_(L, cfg, b);
  if (acc === 'fe_probar') return feProbar_(L, cfg);
  return { ok: false, error: 'Acción desconocida.' };
}
function feEstado_(ss, L, cfg, rol, lista) {
  const C = feConf_(cfg, L), ent = C.entorno, p = feProps_();
  let cert = null; const crt = C.modo === 'delegado' ? p.getProperty('FE_NODELICO_CRT_' + ent) : p.getProperty('FE_CRT_' + L.slug + '_' + ent);
  if (crt) { try { const i = feCertInfo_(crt); cert = { cuit: i.cuit, alias: i.alias, vence: i.vence, vencido: i.vence < Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd') }; } catch (e) {} }
  const out = { ok: true, rol, tipoLocal: L.tipo, cfg: C, faltan: feFaltan_(C), cert, pedido: !!p.getProperty('FE_KEYN_' + L.slug + '_' + ent), alias: feAlias_(L.slug),
    delegadoDisponible: !!p.getProperty('FE_NODELICO_CRT_' + ent), cuitNodelico: nlProp_('FE_NODELICO_CUIT') || '', tipoFactura: FE_TIPOS[feTipoFactura_(C, { docTipo: 99, cond: 5 })],
    listo: C.activa && !feFaltan_(C).length && !!cert };
  if (lista) {
    out.pendientes = fePendientes_(ss, L, 7);
    out.facturas = feFacturas_(ss).slice(-60).reverse().map(f => ({ id: f.ID, fecha: f.Fecha, hora: f.Hora, tipo: f.Comprobante, numero: f['Número'] ? feNumTxt_(f['Punto de venta'], f['Número']) : '',
      cliente: f.Cliente, total: feNumPlata_(f.Total), estado: f.Estado, cae: !!f.CAE, entorno: f.Entorno, notas: /rechaz/i.test(f.Estado || '') ? String(f.Notas || '').replace(/( · )?Emitió: .*$/, '') : '', link: /emitida|anulada/i.test(f.Estado || '') ? feLink_(L.slug, f.ID) : '',
      ref: f.Referencia || '' }));
  }
  return out;
}
function feAlias_(slug) { return ('nodelico' + String(slug).replace(/[^a-z0-9]/gi, '')).slice(0, 30).toLowerCase(); }
const FE_CAMPOS = { fe_activa: 'activa', fe_cuit: 'cuit', fe_razon: 'razon', fe_condicion: 'cond', fe_pv: 'pv', fe_domicilio: 'domicilio', fe_iibb: 'iibb', fe_inicio: 'inicio', fe_entorno: 'entorno',
  fe_modo: 'modo', fe_auto: 'auto', fe_concepto: 'concepto', fe_iva: 'iva', fe_ticket: 'ticket', fe_imprimir: 'imprimir' };
function feGuardar_(ss, L, cfg, d) {
  const v = {};
  Object.keys(FE_CAMPOS).forEach(k => { const x = d[FE_CAMPOS[k]]; if (x !== undefined && x !== null) v[k] = String(x).trim().slice(0, 160); });
  if (v.fe_activa !== undefined) v.fe_activa = tuSiFe_(v.fe_activa) ? 'Sí' : 'No';
  if (v.fe_cuit !== undefined) { v.fe_cuit = v.fe_cuit.replace(/\D/g, ''); if (v.fe_cuit && !feCuitOk_(v.fe_cuit)) return { ok: false, error: 'El CUIT no es válido. Revisalo (son 11 números).' }; }
  if (v.fe_condicion !== undefined && FE_EMISOR.indexOf(v.fe_condicion) < 0) return { ok: false, error: 'Elegí la condición frente al IVA.' };
  if (v.fe_pv !== undefined) { const n = +v.fe_pv.replace(/\D/g, ''); if (v.fe_pv && !(n >= 1 && n <= 99998)) return { ok: false, error: 'El punto de venta es un número entre 1 y 99998.' }; v.fe_pv = n ? String(n) : ''; }
  if (v.fe_entorno !== undefined) v.fe_entorno = v.fe_entorno === 'real' ? 'real' : 'prueba';
  if (v.fe_modo !== undefined) v.fe_modo = v.fe_modo === 'delegado' ? 'delegado' : 'propio';
  if (v.fe_auto !== undefined && ['No', 'Mercado Pago', 'Todos'].indexOf(v.fe_auto) < 0) v.fe_auto = 'No';
  if (v.fe_concepto !== undefined) v.fe_concepto = ['1', '2', '3'].indexOf(v.fe_concepto) >= 0 ? v.fe_concepto : '2';
  if (v.fe_iva !== undefined) v.fe_iva = v.fe_iva === '10.5' ? '10.5' : '21';
  if (v.fe_ticket !== undefined) v.fe_ticket = v.fe_ticket === '58' ? '58' : '80';
  if (v.fe_imprimir !== undefined) v.fe_imprimir = tuSiFe_(v.fe_imprimir) ? 'Sí' : 'No';
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { Object.keys(v).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: v[k] }, true)); } finally { lk.releaseLock(); }
  const C = feConf_(Object.assign({}, cfg, v), L);
  feAutoLista_(L.slug, C.activa && C.auto !== 'No');
  return { ok: true, cfg: C, faltan: feFaltan_(C) };
}
// Clave nueva generada en el navegador del dueño. Queda "pendiente" hasta que cargue el certificado que le corresponde.
function feNuevaClave_(L, cfg, b) {
  const key = String(b.key || '');
  if (!/-----BEGIN PRIVATE KEY-----/.test(key) || key.length > 4000) return { ok: false, error: 'La clave no llegó bien. Probá de nuevo.' };
  try { feClaveModulo_(key); } catch (e) { return { ok: false, error: 'La clave no llegó bien. Probá de nuevo.' }; }
  feProps_().setProperty('FE_KEYN_' + L.slug + '_' + feEntorno_(cfg), key);
  return { ok: true };
}
function feCargarCert_(L, cfg, b) {
  const ent = feEntorno_(cfg), p = feProps_(), crt = String(b.crt || '').trim();
  if (!/-----BEGIN CERTIFICATE-----/.test(crt) || crt.length > 8000) return { ok: false, error: 'Pegá el certificado completo, desde -----BEGIN CERTIFICATE----- hasta -----END CERTIFICATE-----.' };
  const nueva = p.getProperty('FE_KEYN_' + L.slug + '_' + ent);
  let r = nueva ? feGuardarCert_(L.slug, ent, crt, nueva) : null;
  if (r && r.ok) p.deleteProperty('FE_KEYN_' + L.slug + '_' + ent);
  else { const r2 = feGuardarCert_(L.slug, ent, crt, null); if (r2.ok || !r) r = r2; }
  if (!r.ok) return r;
  const C = feConf_(cfg, L);
  if (C.cuit && r.cuit && C.cuit !== r.cuit) return Object.assign(r, { aviso: 'Ojo: el certificado es del CUIT ' + r.cuit + ' y en los datos fiscales pusiste ' + C.cuit + '.' });
  return r;
}
function feProbar_(L, cfg) {
  const C = feConf_(cfg, L), cred = feCredenciales_(L.slug, cfg);
  if (!cred) return { ok: false, error: 'Falta el certificado.' };
  if (!feCuitOk_(C.cuit) || !C.pv) return { ok: false, error: 'Completá CUIT y punto de venta.' };
  try {
    feTicket_(cred);
    const tipo = feTipoFactura_(C, { docTipo: 99, cond: 5 }), ult = feUltimo_(cred, C.cuit, C.pv, tipo);
    let pvs = [];
    if (cred.ent === 'real') { try { pvs = fePuntosVenta_(cred, C.cuit).lista.filter(x => !x.baja).map(x => x.nro); } catch (e) {} }
    const avisoPv = cred.ent === 'real' && pvs.length && pvs.indexOf(C.pv) < 0 ? 'El punto de venta ' + C.pv + ' no figura como web service en ARCA. Los habilitados son: ' + pvs.join(', ') + '.' : '';
    return { ok: true, tipo: FE_TIPOS[tipo], proximo: feNumTxt_(C.pv, ult + 1), aviso: avisoPv };
  } catch (e) { return { ok: false, error: String(e && e.message || e).replace(/^Error:\s*/, '') }; }
}

// ── Automático: cada 10 minutos factura a consumidor final los cobros nuevos ──
function feAutoLista_(slug, on) {
  const p = feProps_(); let l = []; try { l = JSON.parse(p.getProperty('FE_AUTO') || '[]'); } catch (e) {}
  const i = l.indexOf(slug); if (on && i < 0) l.push(slug); if (!on && i >= 0) l.splice(i, 1);
  p.setProperty('FE_AUTO', JSON.stringify(l));
  if (on) { try { feInstalarAutomatico(); } catch (e) { console.log('fe trigger: ' + e); } }
}
function feInstalarAutomatico() {
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'feAutomatico')) return;
  ScriptApp.newTrigger('feAutomatico').timeBased().everyMinutes(10).create();
}
function feAutomatico() {
  let l = []; try { l = JSON.parse(feProps_().getProperty('FE_AUTO') || '[]'); } catch (e) {}
  const fin = Date.now() + 4.5 * 6e4;
  l.forEach(slug => {
    if (Date.now() > fin) return;
    try {
      const L = feLocal_(slug); if (!L) return;
      const ss = SpreadsheetApp.openById(L.sheet), cfg = feLeerCfg_(ss), C = feConf_(cfg, L);
      if (!C.activa || C.auto === 'No') { feAutoLista_(slug, false); return; }
      if (feFaltan_(C).length || !feCredenciales_(slug, cfg)) return;
      const ayer = Utilities.formatDate(new Date(Date.now() - 864e5), NL_TZ, 'yyyy-MM-dd');
      const pend = fePendientes_(ss, L, 2).filter(c => c.iso >= ayer && !c.rechazo && (C.auto === 'Todos' || /mercado/i.test(c.medio))).slice(0, 15);
      for (const c of pend) {
        if (Date.now() > fin) break;
        const r = feEmitir_(ss, L, cfg, { monto: c.monto, detalle: c.detalle, origen: 'Automática', ref: c.ref, cliente: {} }, 'Automático');
        if (!r.ok && /no responde|ya entregó|permiso/i.test(r.error || '')) break; // ARCA caído o sin permiso: se reintenta en la próxima vuelta
      }
    } catch (e) { console.log('fe automatico ' + slug + ': ' + (e && e.stack || e)); }
  });
}

// ══════════════════════════════════════════════════════════════════════════
// Comprobante (página para ver, imprimir o mandar por WhatsApp)
// ══════════════════════════════════════════════════════════════════════════
function feComprobanteWeb_(q) {
  const html = h => HtmlService.createHtmlOutput(h).setTitle('Comprobante').addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  const slug = String(q.l || '').toLowerCase().trim(), id = String(q.id || '');
  const no = '<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#18211D">El link del comprobante no es válido.</body>';
  if (!slug || !id || String(q.s || '') !== feFirma_(slug + '.' + id)) return html(no);
  const L = feLocal_(slug); if (!L) return html(no);
  const ss = SpreadsheetApp.openById(L.sheet), f = feFacturas_(ss).find(x => x.ID === id);
  if (!f || !f.CAE) return html(no);
  const C = feConf_(feLeerCfg_(ss), L);
  if (q.f === 'ticket') return html(feTicketHtml_(f, C, q.p === '1', q.w));
  return html(feComprobanteHtml_(f, C, feLink_(slug, id)));
}
function feQrUrl_(f, C) {
  const tipo = +Object.keys(FE_TIPOS).find(k => FE_TIPOS[k] === f.Comprobante), doc = String(f.Documento || '').match(/^(CUIT|CUIL|DNI)\s+(\d+)/);
  const o = { ver: 1, fecha: feIsoDdmm_(f.Fecha), cuit: +C.cuit, ptoVta: +f['Punto de venta'], tipoCmp: tipo, nroCmp: +f['Número'], importe: feNumPlata_(f.Total), moneda: 'PES', ctz: 1,
    tipoDocRec: doc ? +Object.keys(FE_DOC).find(k => FE_DOC[k] === doc[1]) : 99, nroDocRec: doc ? +doc[2] : 0, tipoCodAut: 'E', codAut: +f.CAE };
  return 'https://www.afip.gob.ar/fe/qr/?p=' + Utilities.base64Encode(JSON.stringify(o));
}
function feComprobanteHtml_(f, C, link) {
  const e = feEsc_, tipo = +Object.keys(FE_TIPOS).find(k => FE_TIPOS[k] === f.Comprobante), letra = { 1: 'A', 3: 'A', 6: 'B', 8: 'B', 11: 'C', 13: 'C' }[tipo] || '';
  const prueba = /prueba/i.test(f.Entorno || ''), plata = n => '$ ' + Number(feNumPlata_(n)).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const condEmisor = C.cond === 'Responsable inscripto' ? 'IVA Responsable Inscripto' : C.cond === 'Exento' ? 'IVA Sujeto Exento' : 'Responsable Monotributo';
  const discrimina = tipo === 1 || tipo === 3, transparencia = tipo === 6 || tipo === 8;
  const fila = (a, b) => '<div class="fl"><span>' + a + '</span><b>' + b + '</b></div>';
  const qr = feQrUrl_(f, C);
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>' + e(f.Comprobante + ' ' + feNumTxt_(f['Punto de venta'], f['Número'])) + '</title><style>' +
    ':root{--ink:#18211D;--mut:#5B635E;--line:#E3DCD3}*{box-sizing:border-box}body{margin:0;background:#F4EFE9;color:var(--ink);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.hoja{max-width:760px;margin:16px auto;background:#fff;border:1px solid var(--line);border-radius:14px;padding:26px 26px 22px;position:relative;overflow:hidden}' +
    '.cab{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:start;border-bottom:1px solid var(--line);padding-bottom:16px}' +
    '.letra{width:62px;height:62px;border:2px solid var(--ink);border-radius:10px;display:grid;place-items:center;font-size:34px;font-weight:800;line-height:1;text-align:center}.letra small{display:block;font-size:9px;font-weight:600;margin-top:-6px}' +
    'h1{font-size:19px;margin:0 0 4px}h2{font-size:17px;margin:0 0 4px}.mut{color:var(--mut);font-size:12.5px}.der{text-align:right}' +
    '.blk{border-bottom:1px solid var(--line);padding:12px 0}.fl{display:flex;justify-content:space-between;gap:10px;padding:2px 0}.fl span{color:var(--mut)}' +
    'table{width:100%;border-collapse:collapse;margin:12px 0}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);font-size:13.5px}th{color:var(--mut);font-weight:600;font-size:12px}td.n,th.n{text-align:right}' +
    '.tot{margin-left:auto;max-width:300px}.tot .fl b{font-size:14px}.tot .grande b{font-size:20px}.pie{display:flex;gap:16px;align-items:center;margin-top:14px;border-top:1px solid var(--line);padding-top:14px}' +
    '#qr{width:112px;height:112px;flex:none}.agua{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;font-size:56px;font-weight:800;color:rgba(161,40,26,.10);transform:rotate(-24deg);text-align:center;line-height:1.1}' +
    '.bar{max-width:760px;margin:0 auto 24px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}.bar button,.bar a{border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:12px;padding:11px 16px;font:600 14px system-ui;text-decoration:none;cursor:pointer}' +
    '@media(max-width:560px){.hoja{margin:0;border-radius:0;border-left:0;border-right:0;padding:18px 16px}.cab{grid-template-columns:1fr auto}.cab .der{grid-column:1/-1;text-align:left}}' +
    '@media print{body{background:#fff}.hoja{border:0;margin:0;max-width:none}.bar{display:none}}</style></head><body>' +
    '<div class="hoja">' + (prueba ? '<div class="agua">PRUEBA<br>SIN VALIDEZ FISCAL</div>' : '') +
    '<div class="cab"><div><h1>' + e(C.razon) + '</h1>' + (C.nombre && C.nombre !== C.razon ? '<div class="mut">' + e(C.nombre) + '</div>' : '') + '<div class="mut">' + e(C.domicilio) + '</div><div class="mut">' + condEmisor + '</div></div>' +
    '<div class="letra">' + letra + '<small>COD. ' + ('00' + tipo).slice(-3) + '</small></div>' +
    '<div class="der"><h2>' + e(f.Comprobante.replace(/ [ABC]$/, '')) + '</h2><div><b>Nº ' + feNumTxt_(f['Punto de venta'], f['Número']) + '</b></div><div class="mut">Fecha ' + e(f.Fecha) + '</div>' +
    '<div class="mut">CUIT ' + e(C.cuit.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3')) + '</div>' + (C.iibb ? '<div class="mut">IIBB ' + e(C.iibb) + '</div>' : '') + '<div class="mut">Inicio de actividades ' + e(C.inicio) + '</div></div></div>' +
    '<div class="blk">' + fila('Cliente', e(f.Cliente || 'Consumidor final')) + (f.Documento ? fila(e(String(f.Documento).split(' ')[0]), e(String(f.Documento).split(' ')[1] || '')) : '') + fila('Condición frente al IVA', e(f['Condición IVA'] || 'Consumidor Final')) +
    fila('Condición de venta', 'Contado') + '</div>' +
    '<table><thead><tr><th>Detalle</th><th class="n">Cant.</th><th class="n">' + (discrimina ? 'Neto' : 'Importe') + '</th></tr></thead><tbody><tr><td>' + e(f.Detalle) + '</td><td class="n">1</td><td class="n">' +
    plata(discrimina ? f.Neto : f.Total) + '</td></tr></tbody></table>' +
    '<div class="tot">' + (discrimina ? fila('Importe neto gravado', plata(f.Neto)) + fila('IVA ' + (C.iva === '10.5' ? '10,5' : '21') + '%', plata(f.IVA)) : '') +
    '<div class="fl grande"><span>Total</span><b>' + plata(f.Total) + '</b></div>' + (transparencia ? fila('IVA contenido (Ley 27.743)', plata(f.IVA)) : '') + '</div>' +
    (f.Estado === 'Anulada' ? '<p style="color:#A1281A;font-weight:700">Este comprobante fue anulado con una nota de crédito.</p>' : '') +
    '<div class="pie"><div id="qr"></div><div><div><b>CAE</b> ' + e(f.CAE) + '</div><div class="mut">Vencimiento del CAE ' + e(f['Vto CAE']) + '</div><div class="mut" style="margin-top:6px">Comprobante autorizado por ARCA. ' +
    'Podés verificarlo escaneando el código.</div></div></div></div>' +
    '<div class="bar"><button onclick="window.print()">Imprimir o guardar PDF</button><a href="https://wa.me/?text=' + encodeURIComponent(f.Comprobante + ' ' + feNumTxt_(f['Punto de venta'], f['Número']) + ' de ' + C.razon + ': ' + (link || '')) + '" target="_blank" rel="noopener">Mandar por WhatsApp</a></div>' +
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script><script>try{new QRCode(document.getElementById("qr"),{text:' + JSON.stringify(qr) + ',width:112,height:112,correctLevel:QRCode.CorrectLevel.M})}catch(x){}' +
    '</script></body></html>';
}

// ══════════════════════════════════════════════════════════════════════════
// Ticket (impresora térmica de 80 o 58 mm) y cuenta de la mesa (precuenta)
// El ticket es la representación impresa de la factura electrónica: mismos datos que el comprobante (CAE, vencimiento,
// QR de ARCA, IVA contenido en la B), con el formato de ticket que imprimen los sistemas de caja. Se imprime desde el
// navegador del panel en cualquier impresora instalada (USB, WiFi, AirPrint o Bluetooth con RawBT en Android).
// ══════════════════════════════════════════════════════════════════════════
function feRefs_(v) { return String(v == null ? '' : v).split(',').map(x => x.trim()).filter(String).slice(0, 60); }
function feMenuPrecios_(ss) {
  const m = {}; if (!ss.getSheetByName('Menú')) return m;
  nlLeer_(ss, 'Menú').forEach(r => { const n = String(r.Plato || '').trim(); if (n) m[n.toLowerCase()] = { d: n, p: feNumPlata_(r.Precio) }; });
  return m;
}
// Renglones del ticket: [{ c: cantidad, d: descripción, p: precio unitario, i: importe }]. Si los precios no cierran con el total,
// van sin precio por renglón (el total es siempre el de la factura).
function feItems_(ss, L, detalle, total, itemsIn) {
  const cierra = a => a.length && a.every(x => x.p > 0) && Math.abs(a.reduce((t, x) => t + x.c * x.p, 0) - total) < 0.01;
  const limpio = a => a.map(x => ({ c: Math.max(1, Math.min(999, Math.round(+x.c || 1))), d: String(x.d || '').replace(/\s+/g, ' ').trim().slice(0, 80), p: Math.round(feNumPlata_(x.p) * 100) / 100 }))
    .filter(x => x.d).slice(0, 80);
  const conImporte = a => a.map(x => Object.assign(x, { i: Math.round(x.c * x.p * 100) / 100 }));
  if (Array.isArray(itemsIn)) { const a = limpio(itemsIn); if (cierra(a)) return conImporte(a); }
  const partes = String(detalle || '').split(/\s*,\s*/).filter(String), lineas = partes.map(t => t.match(/^(\d{1,3})\s*x\s+(.+)$/i));
  if (partes.length && lineas.every(Boolean)) {
    const menu = L && L.tipo === 'resto' ? feMenuPrecios_(ss) : {};
    const a = lineas.map(m => { const k = menu[m[2].trim().toLowerCase()]; return { c: +m[1], d: k ? k.d : m[2].trim(), p: k ? k.p : 0 }; });
    if (cierra(a)) return conImporte(a);
    return a.map(x => ({ c: x.c, d: x.d }));
  }
  return [{ c: 1, d: String(detalle || '').slice(0, 200) || 'Varios', p: total, i: total }];
}
function feMinDe_(v) { const x = String(v == null ? '' : v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\D+(\d{1,2}):(\d{2})/); return x ? ((+x[3] * 12 + +x[2]) * 31 + +x[1]) * 1440 + +x[4] * 60 + +x[5] : 0; }
// Cuenta de una mesa abierta: lo que se pidió desde que se abrió, agrupado, con precios de la carta.
function feCuenta_(ss, L, cfg, mesa) {
  mesa = parseInt(mesa, 10) || 0;
  if (L.tipo !== 'resto' || !mesa) return { ok: false, error: 'Elegí la mesa.' };
  const cm = ss.getSheetByName('Códigos de mesa') ? nlLeer_(ss, 'Códigos de mesa').find(r => (parseInt(String(r.Mesa).replace(/\D/g, ''), 10) || 0) === mesa) : null;
  if (!cm || !String(cm['Código'] || '').replace(/\D/g, '')) return { ok: false, error: 'La mesa ' + mesa + ' no está abierta.' };
  const desde = feMinDe_(cm.Desde), menu = feMenuPrecios_(ss), grupos = {}, refs = [], personas = {};
  let total = 0;
  nlLeer_(ss, 'Pedidos').forEach(r => {
    if (String(r['Dirección'] || '') !== 'Mesa ' + mesa || /cancel/i.test(String(r.Estado || '')) || feMinDe_(r['Fecha y hora']) < desde || !r.ID) return;
    const t = feNumPlata_(r.Total); total += t; refs.push(String(r.ID));
    const quien = String(r.Nombre || '').split(' · ')[1] || ''; if (quien) personas[quien] = (personas[quien] || 0) + t;
    String(r.Pedido || '').split(/\s*,\s*/).filter(String).forEach(txt => {
      const m = txt.match(/^(\d{1,3})\s*x\s+(.+)$/i), c = m ? +m[1] : 1, d = (m ? m[2] : txt).trim(), k = menu[d.toLowerCase()];
      const key = (k ? k.d : d).toLowerCase();
      grupos[key] = grupos[key] || { c: 0, d: k ? k.d : d, p: k ? k.p : 0 }; grupos[key].c += c;
    });
  });
  if (!refs.length) return { ok: false, error: 'La mesa ' + mesa + ' todavía no tiene pedidos.' };
  let items = Object.keys(grupos).map(k => Object.assign(grupos[k], { i: Math.round(grupos[k].c * grupos[k].p * 100) / 100 }));
  const cierra = items.every(x => x.p > 0) && Math.abs(items.reduce((t, x) => t + x.i, 0) - total) < 0.01;
  if (!cierra) items = items.map(x => ({ c: x.c, d: x.d }));
  const C = feConf_(cfg, L), hechas = feFacturas_(ss).filter(f => /emitida/i.test(f.Estado || '') && feRefs_(f.Referencia).some(x => refs.indexOf(x) >= 0));
  const listo = C.activa && !feFaltan_(C).length && !!feCredenciales_(L.slug, cfg);
  const d = { mesa, total, items, refs, personas: Object.keys(personas).map(n => ({ nombre: n, total: personas[n] })), facturada: hechas.length ? hechas[0].ID : '', fe: listo,
    detalle: items.map(x => x.c + ' x ' + x.d).join(', ').slice(0, 200) };
  d.html = feCuentaHtml_(d, C);
  return Object.assign({ ok: true }, d);
}
function feTicketCss_(ancho) {
  const w = ancho === '58' ? 58 : 80, papel = w === 58 ? 48 : 72;
  return '<style>@page{size:' + w + 'mm auto;margin:0}*{box-sizing:border-box}html{background:#fff}body{margin:0 auto;width:' + w + 'mm;padding:4mm ' + ((w - papel) / 2) + 'mm 6mm;color:#000;' +
    'font:' + (w === 58 ? 11 : 12) + 'px/1.35 "Courier New",Courier,ui-monospace,monospace;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.c{text-align:center}.b{font-weight:700}.g{font-size:1.35em;font-weight:700}.m{font-size:.92em}.l{border-top:1px dashed #000;margin:5px 0}' +
    '.f{display:flex;justify-content:space-between;gap:6px}.f>span:last-child{text-align:right;white-space:nowrap}.it{margin:2px 0}.it .d{word-break:break-word}' +
    '.qr{display:flex;justify-content:center;margin:8px 0 4px}.qr img,.qr canvas{width:' + (w === 58 ? 30 : 36) + 'mm!important;height:' + (w === 58 ? 30 : 36) + 'mm!important}' +
    '.agua{border:1px solid #000;text-align:center;font-weight:700;padding:3px;margin:4px 0}.bar{text-align:center;margin:14px 0}' +
    '.bar button{font:600 14px system-ui;padding:10px 16px;border:1px solid #999;border-radius:10px;background:#fff}@media print{.bar{display:none}}</style>';
}
function feTicketPlata_(n) { return Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function feTicketItems_(items, total) {
  const e = feEsc_, pl = feTicketPlata_;
  return (items || []).map(x => '<div class="it"><div class="f"><span class="d">' + (x.c > 1 || x.p ? x.c + ' x ' : '') + e(x.d) + '</span><span>' + (x.i != null && x.p ? pl(x.i) : '') + '</span></div>' +
    (x.p && x.c > 1 ? '<div class="m">&nbsp;&nbsp;' + x.c + ' x ' + pl(x.p) + '</div>' : '') + '</div>').join('') || '<div class="f"><span>Varios</span><span>' + pl(total) + '</span></div>';
}
function feTicketHtml_(f, C, auto, w) {
  const e = feEsc_, pl = feTicketPlata_, tipo = +Object.keys(FE_TIPOS).find(k => FE_TIPOS[k] === f.Comprobante), letra = { 1: 'A', 3: 'A', 6: 'B', 8: 'B', 11: 'C', 13: 'C' }[tipo] || '';
  const discrimina = tipo === 1 || tipo === 3, transparencia = tipo === 6 || tipo === 8, prueba = /prueba/i.test(f.Entorno || '');
  const condEmisor = C.cond === 'Responsable inscripto' ? 'IVA RESPONSABLE INSCRIPTO' : C.cond === 'Exento' ? 'IVA SUJETO EXENTO' : 'RESPONSABLE MONOTRIBUTO';
  let items = []; try { items = JSON.parse(f['Ítems'] || '[]'); } catch (x) {}
  if (!items.length) items = [{ c: 1, d: f.Detalle || 'Varios', p: feNumPlata_(f.Total), i: feNumPlata_(f.Total) }];
  const total = feNumPlata_(f.Total), doc = String(f.Documento || '').match(/^(CUIT|CUIL|DNI)\s+(\d+)/), cuit = C.cuit.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3');
  const ancho = w === '58' || w === '80' ? w : C.ticket;
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + e(f.Comprobante + ' ' + feNumTxt_(f['Punto de venta'], f['Número'])) + '</title>' + feTicketCss_(ancho) + '</head><body>' +
    '<div class="c b g">' + e(C.razon) + '</div>' + (C.nombre && C.nombre !== C.razon ? '<div class="c">' + e(C.nombre) + '</div>' : '') +
    '<div class="c m">' + e(C.domicilio) + '</div><div class="c m">CUIT ' + e(cuit) + '</div>' + (C.iibb ? '<div class="c m">IIBB ' + e(C.iibb) + '</div>' : '') +
    '<div class="c m">Inicio de actividades ' + e(C.inicio) + '</div><div class="c m">' + condEmisor + '</div>' +
    '<div class="l"></div><div class="f b"><span>' + e(f.Comprobante.toUpperCase()) + '</span><span>Cód. ' + ('00' + tipo).slice(-3) + '</span></div>' +
    '<div class="c b g" style="margin:2px 0">' + letra + '</div><div class="f"><span>P.V. ' + ('0000' + f['Punto de venta']).slice(-5) + '</span><span>Nro ' + ('0000000' + f['Número']).slice(-8) + '</span></div>' +
    '<div class="f"><span>Fecha ' + e(f.Fecha) + '</span><span>Hora ' + e(f.Hora) + '</span></div>' +
    (prueba ? '<div class="agua">PRUEBA · SIN VALIDEZ FISCAL</div>' : '') +
    '<div class="l"></div>' + (doc ? '<div>' + e(f.Cliente || '') + '</div><div>' + e(doc[1]) + ': ' + e(doc[2]) + '</div>' : '<div>A CONSUMIDOR FINAL</div>') +
    '<div>Cond. IVA: ' + e(f['Condición IVA'] || 'Consumidor Final') + '</div><div>Condición de venta: Contado</div>' +
    '<div class="l"></div>' + (/^Anula /.test(f.Detalle || '') ? '<div>' + e(f.Detalle) + '</div>' : '') + feTicketItems_(items, total) +
    '<div class="l"></div>' + (discrimina ? '<div class="f"><span>Neto gravado</span><span>' + pl(f.Neto) + '</span></div><div class="f"><span>IVA ' + (C.iva === '10.5' ? '10,5' : '21') + '%</span><span>' + pl(f.IVA) + '</span></div>' : '') +
    '<div class="f g"><span>TOTAL</span><span>$ ' + pl(total) + '</span></div>' +
    (transparencia ? '<div class="l"></div><div class="m">Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)</div><div class="f m"><span>IVA contenido</span><span>$ ' + pl(f.IVA) + '</span></div>' : '') +
    (f.Estado === 'Anulada' ? '<div class="agua">ANULADA CON NOTA DE CRÉDITO</div>' : '') +
    '<div class="qr" id="qr"></div><div class="c">CAE ' + e(f.CAE) + '</div><div class="c">Vto. CAE ' + e(f['Vto CAE']) + '</div><div class="c m" style="margin-top:3px">Comprobante autorizado por ARCA</div>' +
    '<div class="c m" style="margin-top:6px">¡Gracias por su visita!</div>' +
    (auto ? '' : '<div class="bar"><button onclick="window.print()">Imprimir ticket</button></div>') +
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script><script>(function(){try{new QRCode(document.getElementById("qr"),{text:' + JSON.stringify(feQrUrl_(f, C)) +
    ',width:160,height:160,correctLevel:QRCode.CorrectLevel.M})}catch(x){}' + (auto ? 'setTimeout(function(){window.print()},500);' : '') + '})()</script></body></html>';
}
function feCuentaHtml_(d, C) {
  const e = feEsc_, pl = feTicketPlata_, ahora = new Date();
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cuenta mesa ' + d.mesa + '</title>' + feTicketCss_(C.ticket) + '</head><body>' +
    '<div class="c b g">' + e(C.nombre || C.razon || 'Cuenta') + '</div>' + (C.domicilio ? '<div class="c m">' + e(C.domicilio) + '</div>' : '') +
    '<div class="l"></div><div class="c b">CUENTA · MESA ' + d.mesa + '</div><div class="f"><span>' + Utilities.formatDate(ahora, NL_TZ, 'dd/MM/yyyy') + '</span><span>' + Utilities.formatDate(ahora, NL_TZ, 'HH:mm') + '</span></div>' +
    '<div class="l"></div>' + feTicketItems_(d.items, d.total) + '<div class="l"></div><div class="f g"><span>TOTAL</span><span>$ ' + pl(d.total) + '</span></div>' +
    (d.personas.length > 1 ? '<div class="l"></div><div class="m b">Por persona</div>' + d.personas.map(p => '<div class="f m"><span>' + e(p.nombre) + '</span><span>' + pl(p.total) + '</span></div>').join('') : '') +
    '<div class="agua" style="margin-top:8px">NO VÁLIDO COMO FACTURA</div><div class="c m">Pedí tu factura al pagar</div>' +
    '<script>setTimeout(function(){window.print()},300)</script></body></html>';
}

// ══════════════════════════════════════════════════════════════════════════
// Panel: pestaña Facturas (turnos, canchas, clases) y Facturación (restaurantes)
// ══════════════════════════════════════════════════════════════════════════
const FE_CSS = `<style>
.fe-sec{padding:4px 0 40px}.fe-card{background:var(--card,#fff);border:1px solid var(--line,#E3DCD3);border-radius:16px;padding:16px;margin:0 0 12px}
.fe-card h3{font-size:17px;margin:0 0 6px}.fe-s{font-size:13.5px;color:var(--mut,#5B635E);margin:4px 0 10px;line-height:1.45}.fe-err{color:#A1281A;font-size:13.5px;margin:6px 0}
.fe-ok{color:#245A2E;font-size:13.5px;margin:6px 0}.fe-av{background:#FFF6DB;border:1px solid #EBD9A0;color:#6B5310;border-radius:12px;padding:10px 12px;font-size:13px;margin:0 0 12px}
.fe-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.fe-top b{flex:1;min-width:180px;font-size:15px}.fe-top b small{display:block;font-weight:500;font-size:12.5px;color:var(--mut,#5B635E)}
.fe-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:12px;padding:11px 14px;font:700 14px system-ui,-apple-system,sans-serif;background:var(--ink,#18211D);color:#fff;border:0;cursor:pointer;text-decoration:none}
.fe-b.sec{background:transparent;color:inherit;border:1px solid var(--line,#E3DCD3)}.fe-b.chico{padding:7px 11px;font-size:12.5px;border-radius:10px}.fe-b.full{display:flex;width:100%;margin-top:8px}.fe-b[disabled]{opacity:.55}
.fe-l>div{display:flex;gap:10px;justify-content:space-between;align-items:center;border-top:1px solid var(--line,#E3DCD3);padding:10px 0;font-size:13.5px}.fe-l>div:first-child{border-top:0}
.fe-l small{display:block;color:var(--mut,#5B635E);font-size:12px}.fe-l .fe-acc{display:flex;gap:6px;flex:none}.fe-l .fe-r{color:#A1281A}
.fe-chip{font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:99px;background:#EEE9E2;white-space:nowrap}.fe-chip.Emitida{background:#DDEFD8;color:#245A2E}.fe-chip.Rechazada{background:#F8DEDA;color:#A1281A}.fe-chip.Anulada{background:#EEE9E2;color:#6B635A}
.fe-pasos{margin:10px 0;padding:0;list-style:none}.fe-pasos li{display:flex;gap:10px;align-items:center;padding:7px 0;font-size:14px}.fe-pasos i{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:800;background:#EEE9E2;flex:none}.fe-pasos i.si{background:#DDEFD8;color:#245A2E}
.fe-m{position:fixed;inset:0;background:rgba(20,32,26,.5);display:none;align-items:flex-end;justify-content:center;z-index:70}.fe-m.on{display:flex}@media(min-width:700px){.fe-m{align-items:center}}
.fe-c{background:var(--bg,#F4EFE9);width:100%;max-width:520px;border-radius:20px 20px 0 0;padding:20px 18px 26px;max-height:94vh;overflow:auto}@media(min-width:700px){.fe-c{border-radius:20px}}
.fe-c h3{font-size:21px;margin:2px 0 6px}.fe-c h4{font-size:15px;margin:18px 0 6px}.fe-f{display:block;margin:10px 0 0;font-size:13px;font-weight:600}.fe-f span{display:block;margin-bottom:5px}
.fe-f input,.fe-f select,.fe-f textarea{width:100%;padding:11px 12px;border:1px solid var(--line,#E3DCD3);border-radius:12px;font:15px system-ui,-apple-system,sans-serif;background:#fff;color:inherit}
.fe-f textarea{min-height:110px;font:12px ui-monospace,Menlo,monospace}.fe-dos{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:420px){.fe-dos{grid-template-columns:1fr}}
.fe-seg{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.fe-seg button{flex:1;min-width:90px;border:1px solid var(--line,#E3DCD3);background:#fff;border-radius:11px;padding:10px;font:600 13.5px system-ui;color:inherit;cursor:pointer}.fe-seg button.on{background:var(--ink,#18211D);color:#fff;border-color:var(--ink,#18211D)}
.fe-ol{margin:6px 0 10px;padding-left:20px;font-size:13.5px;line-height:1.5}.fe-ol li{margin:4px 0}.fe-ol b{font-weight:700}.fe-big{width:64px;height:64px;border-radius:50%;background:#DDEFD8;color:#245A2E;display:grid;place-items:center;font-size:32px;margin:6px auto 8px}
.fe-mb{margin-right:6px}.fe-cen{text-align:center}.fe-tipo{font-size:12.5px;color:var(--mut,#5B635E);margin-top:8px}.fe-vacio{color:var(--mut,#5B635E);font-size:13.5px;padding:8px 0}
</style>`;

function fePanelUi_(D, L, k) {
  if (!D || !D.cfg || String(k || '') !== String(D.cfg.codigo_panel || '-')) return '';
  return FE_CSS + '<script>var FEC={modo:"turnos"};var FED=' + feDerLib_.toString() + ';(' + feCliente_.toString() + ')();</script>';
}
function fePanelResto_(html, V, L) {
  try {
    if (!V || !V.ok || html.indexOf('<nav>') < 0) return html;
    const ico = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l3 3v15l-2-1.3L14 21l-2-1.3L10 21l-2-1.3L6 21z"/><path d="M9 9h6M9 13h6M9 17h3"/></svg>';
    const btn = '<button data-t="fe" data-fe="1">' + ico + '<span>Facturación</span></button>';
    if (html.indexOf('<div class="grupo">Clientes</div>') >= 0) html = html.replace('<div class="grupo">Clientes</div>', btn + '<div class="grupo">Clientes</div>');
    else html = html.replace('</nav>', btn + '</nav>');
    html = html.replace('</main>', '<section class="tab" id="t-fe"><div id="fe-root" class="fe-sec"><div class="vacio">Cargando…</div></div></section></main>');
    const i = html.lastIndexOf('</body>');
    return html.slice(0, i) + FE_CSS + '<script>var FEC={modo:"resto"};var FED=' + feDerLib_.toString() + ';(' + feCliente_.toString() + ')();</script>' + html.slice(i);
  } catch (e) { console.log('fePanelResto_: ' + e); return html; }
}

// Corre en el navegador del panel (no en Apps Script). Usa api() del panel.
function feCliente_() {
  var DER = FED(), S = null, R = null, cargando = false;
  function q(s, el) { return (el || document).querySelector(s); }
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pl(n) { return '$' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 }); }
  function ddmm(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }
  function num(v) { var s = String(v == null ? '' : v).replace(/[^\d,]/g, '').replace(',', '.'); return +s || 0; }
  function llamar(o) { return api(o).catch(function () { return { ok: false, error: 'Sin conexión. Revisá internet y probá de nuevo.' }; }); }
  // Imprime un ticket (HTML que se imprime solo) en un marco oculto: sale por la impresora elegida en el navegador.
  function imprimir(html) {
    var f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    document.body.appendChild(f); f.srcdoc = html; setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 120000);
  }
  function ticket(id, b) {
    if (b) { b.disabled = true; b.dataset.t = b.textContent; b.textContent = 'Preparando…'; }
    return llamar({ accion: 'fe_ticket', id: id }).then(function (r) {
      if (b) { b.disabled = false; b.textContent = b.dataset.t; }
      if (!r.ok) { modal('<h3>No se pudo imprimir</h3><p class="fe-err">' + e(r.error) + '</p><button class="fe-b sec full" data-x>Cerrar</button>'); return; }
      imprimir(r.html);
    });
  }

  // ── Modal ──
  var M = document.createElement('div'); M.className = 'fe-m'; M.innerHTML = '<div class="fe-c"></div>'; document.body.appendChild(M);
  var C = M.firstChild;
  M.addEventListener('click', function (ev) { if (ev.target === M) cerrar(); });
  function cerrar() { M.classList.remove('on'); }
  function modal(h) { C.innerHTML = h; M.classList.add('on'); C.scrollTop = 0; C.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = cerrar; }); }

  // ── Dónde se dibuja ──
  if (FEC.modo === 'turnos') {
    var tabs = q('.tabs'), main = q('main'); if (!tabs || !main) return;
    var bt = document.createElement('button'); bt.dataset.tab = 'fe'; bt.textContent = 'Facturas';
    var ref = tabs.querySelector('[data-tab="trabajos"]'); tabs.insertBefore(bt, ref || null);
    R = document.createElement('div'); R.id = 'fe-root'; R.className = 'fe-sec'; R.style.display = 'none'; main.appendChild(R);
    var ocultos = [];
    bt.addEventListener('click', function () {
      tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === bt); });
      ocultos = [];
      Array.prototype.forEach.call(main.children, function (c) { if (c !== R && c.style.display !== 'none') { ocultos.push([c, c.style.display]); c.style.display = 'none'; } });
      R.style.display = ''; cargar();
    });
    tabs.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b || b === bt || R.style.display === 'none') return;
      R.style.display = 'none'; ocultos.forEach(function (o) { o[0].style.display = o[1]; }); ocultos = []; bt.classList.remove('on');
    }, true);
  } else {
    R = document.getElementById('fe-root'); var nb = q('nav button[data-fe]'); if (!R || !nb) return;
    var ROL = (window.PP_ROL && PP_ROL.rol) || 'Dueño', PERMS = (window.PP_ROL && PP_ROL.perms) || [];
    var FACTURA = ROL === 'Dueño' || (ROL === 'Encargado' && PERMS.indexOf('caja') >= 0);
    // En cada mesa abierta (llamado "pide la cuenta" y pestaña Mesas): Imprimir cuenta y, para quien cobra, Facturar.
    var marcar = function () {
      document.querySelectorAll('button[data-cobrar]').forEach(function (b) {
        if (b.dataset.fe || (b.getAttribute('data-op') && b.getAttribute('data-op') !== 'cerrar')) return;
        b.dataset.fe = '1'; var mesa = b.getAttribute('data-cobrar');
        var bc = document.createElement('button'); bc.className = 'btn sec fe-mb'; bc.textContent = 'Imprimir cuenta'; bc.type = 'button';
        bc.onclick = function (ev) { ev.stopPropagation(); cuentaMesa(mesa, bc, false); };
        b.parentNode.insertBefore(bc, b);
        if (FACTURA) { var bf = document.createElement('button'); bf.className = 'btn sec fe-mb'; bf.textContent = 'Facturar'; bf.type = 'button'; bf.onclick = function (ev) { ev.stopPropagation(); cuentaMesa(mesa, bf, true); }; b.parentNode.insertBefore(bf, b); }
      });
    };
    try { new MutationObserver(marcar).observe(document.body, { childList: true, subtree: true }); } catch (x) {} marcar();
    if (!FACTURA) { nb.style.display = 'none'; return; }
    nb.onclick = function () {
      try { window.TAB = 'fe'; } catch (x) {}
      document.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b === nb); });
      document.querySelectorAll('.tab').forEach(function (s) { s.classList.toggle('on', s.id === 't-fe'); });
      var tt = document.querySelector('header h1, .titulo, #titulo'); if (tt && tt.id === 'titulo') tt.textContent = 'Facturación';
      window.scrollTo(0, 0); cargar();
    };
  }

  function cuentaMesa(mesa, b, facturarla) {
    var txt = b.textContent; b.disabled = true; b.textContent = 'Un momento…';
    llamar({ accion: 'fe_cuenta', mesa: mesa }).then(function (r) {
      b.disabled = false; b.textContent = txt;
      if (!r.ok) { modal('<h3>Mesa ' + e(mesa) + '</h3><p class="fe-err">' + e(r.error) + '</p><button class="fe-b sec full" data-x>Cerrar</button>'); return; }
      if (!facturarla) { imprimir(r.html); return; }
      if (r.facturada) { modal('<h3>Mesa ' + r.mesa + '</h3><p class="fe-s">Esta cuenta ya tiene factura.</p><button class="fe-b full" id="fe-rt">Volver a imprimir el ticket</button><button class="fe-b sec full" data-x>Cerrar</button>'); q('#fe-rt', C).onclick = function () { ticket(r.facturada, this); }; return; }
      if (!r.fe) { modal('<h3>Facturación</h3><p class="fe-s">Para facturar desde la mesa, primero completá la configuración en la sección Facturación.</p><button class="fe-b sec full" data-x>Cerrar</button>'); return; }
      var seguir = function () { facturar({ monto: r.total, detalle: r.detalle, ref: r.refs.join(','), mesa: r.mesa, items: r.items, iso: '', titulo: 'Facturar mesa ' + r.mesa }); };
      if (S) seguir(); else llamar({ accion: 'fe_estado' }).then(function (x) { if (x.ok) { S = x; S.pendientes = S.pendientes || []; S.facturas = S.facturas || []; seguir(); } else modal('<p class="fe-err">' + e(x.error) + '</p><button class="fe-b sec full" data-x>Cerrar</button>'); });
    });
  }

  // ── Pantalla principal ──
  function cargar() {
    if (cargando) return; cargando = true;
    if (!S) R.innerHTML = '<div class="fe-vacio">Cargando facturación…</div>'; else R.style.opacity = .6;
    llamar({ accion: 'fe_estado', lista: true }).then(function (r) { cargando = false; R.style.opacity = 1; pintar(r); });
  }
  function pintar(r) {
    if (!r || !r.ok) { R.innerHTML = '<div class="fe-card"><p class="fe-err">' + e((r && r.error) || 'No se pudo cargar.') + '</p></div>'; return; }
    S = r; var c = r.cfg, dueno = r.rol === 'Dueño', h = '';
    if (!r.listo) {
      var pasos = [[!r.faltan.length, 'Datos fiscales (CUIT, punto de venta, domicilio)'], [!!r.cert, 'Certificado de ARCA para facturar desde acá'], [c.activa, 'Facturación prendida']];
      h += '<div class="fe-card"><h3>Facturación electrónica</h3><p class="fe-s">Emití facturas con CAE de ARCA desde el panel: cada cobro con un toque, o automático. Factura C si sos monotributista; A o B si sos responsable inscripto. ' +
        'Sale con tu CUIT y tu punto de venta, con el QR de ARCA, lista para imprimir o mandar por WhatsApp.</p><ul class="fe-pasos">' +
        pasos.map(function (p, i) { return '<li><i class="' + (p[0] ? 'si' : '') + '">' + (p[0] ? '✓' : i + 1) + '</i>' + p[1] + '</li>'; }).join('') + '</ul>' +
        (dueno ? '<button class="fe-b full" id="fe-conf">' + (r.faltan.length === 5 ? 'Empezar' : 'Seguir configurando') + '</button>' : '<p class="fe-s">Lo configura el dueño del local.</p>') + '</div>';
      R.innerHTML = h; var bc = q('#fe-conf', R); if (bc) bc.onclick = ajustes; return;
    }
    if (c.entorno !== 'real') h += '<div class="fe-av">Modo prueba: las facturas salen del entorno de prueba de ARCA y no tienen validez fiscal. Pasalo a Real en Ajustes cuando quieras empezar.</div>';
    if (r.cert && r.cert.vencido) h += '<div class="fe-av" style="background:#F8DEDA;border-color:#E7B7AF;color:#7A1F14">El certificado de ARCA venció el ' + e(r.cert.vence) + '. Generá uno nuevo en Ajustes.</div>';
    h += '<div class="fe-card"><div class="fe-top"><b>' + e(r.tipoFactura) + ' · Punto de venta ' + e(c.pv) + '<small>' + e(c.razon) + ' · CUIT ' + e(c.cuit) + (c.auto !== 'No' ? ' · Automática: ' + (c.auto === 'Todos' ? 'todos los cobros' : 'cobros con Mercado Pago') : '') + '</small></b>' +
      '<button class="fe-b chico" id="fe-nueva">Nueva factura</button>' + (dueno ? '<button class="fe-b sec chico" id="fe-aj">Ajustes</button>' : '') + '</div></div>';
    h += '<div class="fe-card"><h3>' + (FEC.modo === 'resto' ? 'Pedidos sin factura' : 'Cobros sin factura') + '</h3><p class="fe-s">Últimos 7 días.</p><div class="fe-l">' +
      (r.pendientes.length ? r.pendientes.map(function (p, i) {
        return '<div><span><b>' + pl(p.monto) + '</b> · ' + e(p.detalle || p.tipo) + (p.cliente ? ' · ' + e(p.cliente) : '') + '<small>' + ddmm(p.iso) + (p.hora ? ' ' + e(p.hora) : '') + (p.medio ? ' · ' + e(p.medio) : '') + '</small>' +
          (p.rechazo ? '<small class="fe-r">ARCA la rechazó: ' + e(p.rechazo) + '</small>' : '') + '</span><span class="fe-acc"><button class="fe-b chico" data-p="' + i + '">Facturar</button></span></div>';
      }).join('') : '<div class="fe-vacio">No hay ' + (FEC.modo === 'resto' ? 'pedidos' : 'cobros') + ' sin factura.</div>') + '</div></div>';
    h += '<div class="fe-card"><h3>Facturas</h3><div class="fe-l">' + (r.facturas.length ? r.facturas.map(function (f, i) {
      return '<div><span><b>' + e(f.tipo) + (f.numero ? ' ' + e(f.numero) : '') + '</b> · ' + pl(f.total) + '<small>' + e(f.fecha) + ' ' + e(f.hora) + ' · ' + e(f.cliente || 'Consumidor final') + (f.entorno === 'Prueba' ? ' · prueba' : '') + '</small>' +
        (f.notas ? '<small class="fe-r">' + e(f.notas) + '</small>' : '') + '</span><span class="fe-acc"><span class="fe-chip ' + e(f.estado) + '">' + e(f.estado) + '</span>' +
        (f.link ? '<a class="fe-b sec chico" href="' + e(f.link) + '" target="_blank" rel="noopener">Ver</a>' : '') + (f.cae ? '<button class="fe-b sec chico" data-tk="' + i + '">Ticket</button>' : '') +
        (f.estado === 'Emitida' && !/^Nota/.test(f.tipo) ? '<button class="fe-b sec chico" data-a="' + i + '">Anular</button>' : '') + '</span></div>';
    }).join('') : '<div class="fe-vacio">Todavía no emitiste facturas.</div>') + '</div></div>';
    R.innerHTML = h;
    q('#fe-nueva', R).onclick = function () { facturar(null); };
    var aj = q('#fe-aj', R); if (aj) aj.onclick = ajustes;
    R.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { facturar(S.pendientes[+b.getAttribute('data-p')]); }; });
    R.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { anular(S.facturas[+b.getAttribute('data-a')], b); }; });
    R.querySelectorAll('[data-tk]').forEach(function (b) { b.onclick = function () { ticket(S.facturas[+b.getAttribute('data-tk')].id, b); }; });
  }

  // ── Facturar ──
  function facturar(p) {
    var c = S.cfg, ri = c.cond === 'Responsable inscripto', doc = 'cf';
    modal('<h3>' + (p ? e(p.titulo || 'Facturar cobro') : 'Nueva factura') + '</h3>' + (p ? '<p class="fe-s">' + e(p.detalle) + (p.cliente ? ' · ' + e(p.cliente) : '') + (p.iso ? ' · ' + ddmm(p.iso) : '') + '</p>' : '') +
      '<div class="fe-dos"><label class="fe-f"><span>Monto</span><input id="fe-mo" inputmode="decimal" value="' + (p ? e(String(p.monto).replace('.', ',')) : '') + '"></label>' +
      '<label class="fe-f"><span>Detalle</span><input id="fe-de" maxlength="200" value="' + e(p ? p.detalle : '') + '" placeholder="' + (c.concepto === 1 ? 'Ej.: consumición' : 'Ej.: corte y color') + '"></label></div>' +
      '<div class="fe-f"><span>Cliente</span><div class="fe-seg" id="fe-doc"><button data-d="cf" class="on">Consumidor final</button><button data-d="dni">Con DNI</button><button data-d="cuit">Con CUIT</button></div></div>' +
      '<div id="fe-cli"></div><p class="fe-tipo" id="fe-ti"></p><p class="fe-err" id="fe-er"></p>' +
      '<button class="fe-b full" id="fe-ok">Emitir factura</button><button class="fe-b sec full" data-x>Cancelar</button>');
    function cli() {
      var x = q('#fe-cli', C);
      if (doc === 'cf') x.innerHTML = '';
      else if (doc === 'dni') x.innerHTML = '<div class="fe-dos"><label class="fe-f"><span>DNI</span><input id="fe-dn" inputmode="numeric" maxlength="8"></label><label class="fe-f"><span>Nombre</span><input id="fe-no" maxlength="80" value="' + e(p && p.cliente || '') + '"></label></div>';
      else x.innerHTML = '<div class="fe-dos"><label class="fe-f"><span>CUIT</span><input id="fe-dn" inputmode="numeric" maxlength="13" placeholder="20-12345678-3"></label><label class="fe-f"><span>Razón social</span><input id="fe-no" maxlength="80"></label></div>' +
        '<label class="fe-f"><span>Condición frente al IVA</span><select id="fe-co"><option value="1">Responsable inscripto</option><option value="6">Monotributo</option><option value="4">Exento</option><option value="5">Consumidor final</option></select></label>';
      var co = q('#fe-co', C); if (co) co.onchange = tipo; tipo();
    }
    function tipo() {
      var co = q('#fe-co', C), cond = co ? +co.value : 5, t = !ri ? 'Factura C' : (doc === 'cuit' && [1, 6].indexOf(cond) >= 0 ? 'Factura A' : 'Factura B');
      q('#fe-ti', C).textContent = 'Se emite ' + t + (c.entorno !== 'real' ? ' de prueba (sin validez fiscal)' : '') + '.';
    }
    C.querySelectorAll('#fe-doc button').forEach(function (b) { b.onclick = function () { doc = b.getAttribute('data-d'); C.querySelectorAll('#fe-doc button').forEach(function (x) { x.classList.toggle('on', x === b); }); cli(); }; });
    cli();
    q('#fe-ok', C).onclick = function () {
      var b = this, er = q('#fe-er', C), dn = q('#fe-dn', C), no = q('#fe-no', C), co = q('#fe-co', C);
      var cliente = doc === 'cf' ? {} : { docTipo: doc === 'dni' ? 96 : 80, docNro: dn ? dn.value : '', nombre: no ? no.value : '', cond: co ? +co.value : 5 };
      var monto = num(q('#fe-mo', C).value); if (!monto) { er.textContent = 'Poné el monto.'; return; }
      if (doc !== 'cf' && !(dn && dn.value.replace(/\D/g, ''))) { er.textContent = 'Poné el ' + (doc === 'dni' ? 'DNI' : 'CUIT') + ' del cliente.'; return; }
      b.disabled = true; b.textContent = 'Pidiendo el CAE a ARCA…'; er.textContent = '';
      llamar({ accion: 'fe_emitir', monto: monto, detalle: q('#fe-de', C).value, ref: p ? p.ref : '', cliente: cliente, mesa: p && p.mesa || '', items: p && p.items && monto === p.monto && q('#fe-de', C).value === p.detalle ? p.items : null }).then(function (r) {
        if (!r.ok) { b.disabled = false; b.textContent = 'Emitir factura'; er.textContent = r.error || 'No se pudo.'; if (r.id) cargar(); return; }
        listo(r, p);
      });
    };
  }
  function listo(r, p) {
    var wa = p && p.wa ? String(p.wa).replace(/\D/g, '') : '', txt = r.tipo + ' ' + r.numero + ' por ' + pl(r.total) + ': ' + r.link;
    modal('<div class="fe-cen"><div class="fe-big">✓</div><h3>' + e(r.tipo) + ' emitida</h3><p class="fe-s">Nº ' + e(r.numero) + ' · ' + pl(r.total) + '<br>CAE ' + e(r.cae) + ' · vence ' + e(r.vto) + (r.prueba ? '<br>De prueba, sin validez fiscal.' : '') + '</p></div>' +
      '<button class="fe-b full" id="fe-tk">Imprimir ticket</button><a class="fe-b sec full" href="' + e(r.link) + '" target="_blank" rel="noopener">Ver comprobante</a>' +
      '<a class="fe-b sec full" href="https://wa.me/' + (wa ? (wa.length <= 10 ? '549' + wa : wa) : '') + '?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">Mandar por WhatsApp</a>' +
      '<button class="fe-b sec full" data-x>Listo</button>');
    q('#fe-tk', C).onclick = function () { ticket(r.id, this); };
    if (r.imprimir) ticket(r.id, q('#fe-tk', C));
    cargar();
  }
  function anular(f, b) {
    if (b.getAttribute('data-s') !== '1') { b.setAttribute('data-s', '1'); b.textContent = '¿Seguro? Tocá de nuevo'; setTimeout(function () { if (document.body.contains(b)) { b.removeAttribute('data-s'); b.textContent = 'Anular'; } }, 5000); return; }
    b.disabled = true; b.textContent = 'Anulando…';
    llamar({ accion: 'fe_anular', id: f.id }).then(function (r) {
      if (!r.ok) { b.disabled = false; b.textContent = 'Anular'; modal('<h3>No se pudo anular</h3><p class="fe-err">' + e(r.error) + '</p><button class="fe-b sec full" data-x>Cerrar</button>'); return; }
      modal('<div class="fe-cen"><div class="fe-big">✓</div><h3>Factura anulada</h3><p class="fe-s">Se emitió la nota de crédito ' + e(r.numero) + '.</p></div><a class="fe-b full" href="' + e(r.link) + '" target="_blank" rel="noopener">Ver nota de crédito</a><button class="fe-b sec full" data-x>Listo</button>');
      cargar();
    });
  }

  // ── Ajustes ──
  function ajustes() {
    var c = S.cfg, real = c.entorno === 'real', al = S.alias;
    var sel = function (id, ops, v) { return '<select id="' + id + '">' + ops.map(function (o) { return '<option value="' + e(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + e(o[1]) + '</option>'; }).join('') + '</select>'; };
    var h = '<h3>Ajustes de facturación</h3><p class="fe-s">Con tu CUIT y tu punto de venta. Nodelico no factura por vos ni ve tu clave fiscal.</p>' +
      '<label class="fe-f"><span>Facturación electrónica</span>' + sel('fe-ac', [['Sí', 'Prendida'], ['No', 'Apagada']], c.activa ? 'Sí' : 'No') + '</label>' +
      '<div class="fe-f"><span>Entorno</span><div class="fe-seg" id="fe-en"><button data-v="prueba"' + (!real ? ' class="on"' : '') + '>Prueba</button><button data-v="real"' + (real ? ' class="on"' : '') + '>Real</button></div></div>' +
      '<p class="fe-s">Prueba usa el entorno de homologación de ARCA: sirve para practicar y no tiene validez fiscal. Cada entorno lleva su propio certificado.</p>' +
      '<h4>Datos fiscales</h4><div class="fe-dos"><label class="fe-f"><span>CUIT</span><input id="fe-cu" inputmode="numeric" maxlength="13" value="' + e(c.cuit) + '"></label>' +
      '<label class="fe-f"><span>Condición frente al IVA</span>' + sel('fe-cd', [['Monotributo', 'Monotributo'], ['Responsable inscripto', 'Responsable inscripto'], ['Exento', 'Exento']], c.cond) + '</label></div>' +
      '<label class="fe-f"><span>Razón social (como figura en ARCA)</span><input id="fe-rz" maxlength="120" value="' + e(c.razon) + '"></label>' +
      '<label class="fe-f"><span>Domicilio comercial</span><input id="fe-dm" maxlength="160" value="' + e(c.domicilio) + '"></label>' +
      '<div class="fe-dos"><label class="fe-f"><span>Punto de venta (web services)</span><input id="fe-pv" inputmode="numeric" maxlength="5" value="' + e(c.pv || '') + '" placeholder="Ej.: 2"></label>' +
      '<label class="fe-f"><span>Inicio de actividades</span><input id="fe-in" maxlength="10" value="' + e(c.inicio) + '" placeholder="dd/mm/aaaa"></label></div>' +
      '<div class="fe-dos"><label class="fe-f"><span>Ingresos brutos (opcional)</span><input id="fe-ib" maxlength="40" value="' + e(c.iibb) + '"></label>' +
      '<label class="fe-f"><span>Qué facturás</span>' + sel('fe-cp', [[2, 'Servicios'], [1, 'Productos'], [3, 'Productos y servicios']], c.concepto) + '</label></div>' +
      '<label class="fe-f" id="fe-iv-w"><span>Alícuota de IVA</span>' + sel('fe-iv', [['21', '21%'], ['10.5', '10,5%']], c.iva) + '</label>' +
      '<div class="fe-dos"><label class="fe-f"><span>Impresora de tickets</span>' + sel('fe-tk', [['80', '80 mm (la más común)'], ['58', '58 mm (chica o portátil)']], c.ticket) + '</label>' +
      '<label class="fe-f"><span>Imprimir al facturar</span>' + sel('fe-ip', [[false, 'No, toco Imprimir'], [true, 'Sí, sale solo el ticket']], c.imprimir) + '</label></div>' +
      '<label class="fe-f"><span>Facturación automática</span>' + sel('fe-au', [['No', 'No, facturo yo con un toque'], ['Mercado Pago', 'Sí, los cobros con Mercado Pago'], ['Todos', 'Sí, todos los cobros']], c.auto) + '</label>' +
      '<p class="fe-s">La automática hace factura a consumidor final cada 10 minutos para los cobros nuevos. Si el cliente pide factura con DNI o CUIT, hacela a mano antes.</p>' +
      '<p class="fe-err" id="fe-ge"></p><button class="fe-b full" id="fe-gu">Guardar datos</button>' +
      '<h4>Certificado de ARCA</h4><div id="fe-ce"></div>' +
      '<h4>Probar</h4><p class="fe-s">Se conecta con ARCA y trae el próximo número de factura, sin emitir nada.</p><p id="fe-pr-r" class="fe-s"></p><button class="fe-b sec full" id="fe-pr">Probar conexión con ARCA</button>' +
      '<button class="fe-b sec full" data-x>Cerrar</button>';
    modal(h);
    var ent = c.entorno;
    var ivw = function () { q('#fe-iv-w', C).style.display = q('#fe-cd', C).value === 'Responsable inscripto' ? '' : 'none'; };
    q('#fe-cd', C).onchange = ivw; ivw();
    C.querySelectorAll('#fe-en button').forEach(function (b) { b.onclick = function () { ent = b.getAttribute('data-v'); C.querySelectorAll('#fe-en button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    q('#fe-gu', C).onclick = function () {
      var b = this, er = q('#fe-ge', C); b.disabled = true; b.textContent = 'Guardando…'; er.textContent = '';
      var d = { activa: q('#fe-ac', C).value, entorno: ent, cuit: q('#fe-cu', C).value, cond: q('#fe-cd', C).value, razon: q('#fe-rz', C).value, domicilio: q('#fe-dm', C).value, pv: q('#fe-pv', C).value,
        inicio: q('#fe-in', C).value, iibb: q('#fe-ib', C).value, concepto: q('#fe-cp', C).value, iva: q('#fe-iv', C).value, auto: q('#fe-au', C).value, ticket: q('#fe-tk', C).value, imprimir: q('#fe-ip', C).value };
      var cambioEnt = ent !== S.cfg.entorno;
      llamar({ accion: 'fe_guardar', datos: d }).then(function (r) {
        b.disabled = false; b.textContent = 'Guardar datos';
        if (!r.ok) { er.textContent = r.error; return; }
        er.className = 'fe-ok'; er.textContent = r.faltan.length ? 'Guardado. Falta: ' + r.faltan.join(', ') + '.' : 'Guardado.';
        S.cfg = r.cfg; S.faltan = r.faltan;
        if (cambioEnt) llamar({ accion: 'fe_estado' }).then(function (x) { if (x.ok) { S.cert = x.cert; S.pedido = x.pedido; certificado(); } });
        cargar();
      });
    };
    q('#fe-pr', C).onclick = function () {
      var b = this, o = q('#fe-pr-r', C); b.disabled = true; o.className = 'fe-s'; o.textContent = 'Conectando con ARCA…';
      llamar({ accion: 'fe_probar' }).then(function (r) {
        b.disabled = false;
        if (!r.ok) { o.className = 'fe-err'; o.textContent = r.error; return; }
        o.className = 'fe-ok'; o.textContent = 'Conectado. La próxima ' + r.tipo + ' va a ser la ' + r.proximo + '.' + (r.aviso ? ' ' + r.aviso : '');
      });
    };
    certificado();
  }
  function certificado() {
    var W = q('#fe-ce', C); if (!W) return;
    var c = S.cfg, real = c.entorno === 'real', al = S.alias, cert = S.cert, h = '';
    if (cert) h += '<p class="fe-ok">Cargado: CUIT ' + e(cert.cuit) + ' · alias ' + e(cert.alias) + ' · vence ' + e(cert.vence) + '.</p>';
    else h += '<p class="fe-s">Para facturar desde el panel, ARCA te da un certificado. Son tres pasos y se hace una sola vez' + (real ? '' : ' (en prueba)') + '.</p>';
    h += '<ol class="fe-ol"><li>Generá el pedido de certificado acá: <button class="fe-b chico" id="fe-gen">' + (cert || S.pedido ? 'Generar otro pedido' : 'Generar pedido') + '</button><div id="fe-csr"></div></li>';
    if (real) h += '<li>En <a href="https://auth.afip.gob.ar/contribuyente_/login.xhtml" target="_blank" rel="noopener">ARCA</a> con tu clave fiscal: <b>Administrador de Relaciones</b> › Adherir servicio › ARCA › Servicios interactivos › <b>Administración de Certificados Digitales</b>. Abrilo, tocá <b>Agregar alias</b>, poné <b>' + e(al) + '</b>, subí el pedido (.csr) y bajá el certificado (.crt).</li>' +
      '<li>Pegá o subí el certificado acá abajo.</li><li>Dale permiso: <b>Administrador de Relaciones</b> › Nueva relación › Buscar › ARCA › WebServices › <b>Facturación electrónica</b>. En Representante, Buscar y elegí el computador fiscal <b>' + e(al) + '</b>. Confirmar.</li>' +
      '<li>Si no tenés punto de venta para web services: <b>Administración de puntos de venta y domicilios</b> › Agregar, con el sistema <b>' + (c.cond === 'Responsable inscripto' ? 'RECE para aplicativo y web services' : 'Factura electrónica - Monotributo - Web services') + '</b>. Ese número va en Punto de venta.</li>';
    else h += '<li>En <a href="https://auth.afip.gob.ar/contribuyente_/login.xhtml" target="_blank" rel="noopener">ARCA</a> con tu clave fiscal: <b>Administrador de Relaciones</b> › Adherir servicio › ARCA › <b>WSASS - Autogestión Certificados Homologación</b>. Abrí WSASS › <b>Nuevo certificado</b>: nombre <b>' + e(al) + '</b>, pegá el pedido y tocá Crear. Copiá el resultado.</li>' +
      '<li>Pegalo acá abajo. Después, en WSASS › <b>Crear autorización a servicio</b>, elegí ' + e(al) + ' y el servicio <b>wsfe - Facturación Electrónica</b>. En prueba el punto de venta puede ser 1.</li>';
    h += '</ol><label class="fe-f"><span>Certificado (.crt)</span><textarea id="fe-crt" placeholder="-----BEGIN CERTIFICATE-----"></textarea></label><input type="file" id="fe-fi" accept=".crt,.pem,.cer,text/plain" style="margin-top:8px;font-size:13px">' +
      '<p class="fe-err" id="fe-ce-e"></p><button class="fe-b full" id="fe-cc">Cargar certificado</button>';
    W.innerHTML = h;
    q('#fe-gen', W).onclick = generar;
    q('#fe-fi', W).onchange = function () { var f = this.files && this.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { q('#fe-crt', W).value = String(rd.result || ''); }; rd.readAsText(f); };
    q('#fe-cc', W).onclick = function () {
      var b = this, er = q('#fe-ce-e', W), v = q('#fe-crt', W).value.trim();
      if (!/BEGIN CERTIFICATE/.test(v)) { er.textContent = 'Pegá el certificado completo o subí el archivo .crt.'; return; }
      b.disabled = true; b.textContent = 'Cargando…'; er.className = 'fe-err'; er.textContent = '';
      llamar({ accion: 'fe_cert', crt: v }).then(function (r) {
        b.disabled = false; b.textContent = 'Cargar certificado';
        if (!r.ok) { er.textContent = r.error; return; }
        S.cert = { cuit: r.cuit, alias: r.alias, vence: r.vence }; S.pedido = false; certificado();
        var x = q('#fe-ce-e', C); if (x) { x.className = 'fe-ok'; x.textContent = 'Listo, certificado cargado.' + (r.aviso ? ' ' + r.aviso : '') + ' Tocá Probar conexión.'; }
        cargar();
      });
    };
  }
  function b64(a) { var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function pem(tit, a) { return '-----BEGIN ' + tit + '-----\n' + b64(a).replace(/(.{64})/g, '$1\n').replace(/\n$/, '') + '\n-----END ' + tit + '-----\n'; }
  function generar() {
    var W = q('#fe-csr', C), c = S.cfg;
    if (!/^\d{11}$/.test(String(c.cuit || '')) || !c.razon) { W.innerHTML = '<p class="fe-err">Primero completá y guardá CUIT y razón social.</p>'; return; }
    if (!(window.crypto && crypto.subtle)) { W.innerHTML = '<p class="fe-err">Este navegador no puede generar el pedido. Probá desde Chrome o Safari actualizados.</p>'; return; }
    W.innerHTML = '<p class="fe-s">Generando la clave (puede tardar unos segundos)…</p>';
    var alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, par, spki, pk8;
    crypto.subtle.generateKey(alg, true, ['sign', 'verify']).then(function (k) { par = k; return crypto.subtle.exportKey('spki', k.publicKey); })
      .then(function (x) { spki = DER.u8(new Uint8Array(x)); return crypto.subtle.exportKey('pkcs8', par.privateKey); })
      .then(function (x) {
        pk8 = DER.u8(new Uint8Array(x));
        var limpio = function (s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .,&-]/g, '').trim().slice(0, 60) || 'Comercio'; };
        var nombre = DER.seq(
          DER.set(DER.seq(DER.oid('2.5.4.6'), DER.tlv(0x13, DER.ascii('AR')))),
          DER.set(DER.seq(DER.oid('2.5.4.10'), DER.tlv(0x0C, DER.utf8(limpio(c.razon))))),
          DER.set(DER.seq(DER.oid('2.5.4.3'), DER.tlv(0x13, DER.ascii(S.alias)))),
          DER.set(DER.seq(DER.oid('2.5.4.5'), DER.tlv(0x13, DER.ascii('CUIT ' + c.cuit)))));
        var cri = DER.seq(DER.int(0), nombre, spki, DER.tlv(0xA0, []));
        return crypto.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey, new Uint8Array(cri)).then(function (sig) {
          var csr = DER.seq(cri, DER.seq(DER.oid('1.2.840.113549.1.1.11'), [5, 0]), DER.tlv(3, [0].concat(DER.u8(new Uint8Array(sig)))));
          return { csr: pem('CERTIFICATE REQUEST', csr), key: pem('PRIVATE KEY', pk8) };
        });
      })
      .then(function (o) {
        return llamar({ accion: 'fe_clave', key: o.key }).then(function (r) {
          if (!r.ok) { W.innerHTML = '<p class="fe-err">' + e(r.error) + '</p>'; return; }
          S.pedido = true;
          var url = URL.createObjectURL(new Blob([o.csr], { type: 'application/pkcs10' }));
          W.innerHTML = '<p class="fe-ok">Pedido listo.</p><a class="fe-b chico" href="' + url + '" download="' + e(S.alias) + '.csr">Bajar pedido (.csr)</a> <button class="fe-b sec chico" id="fe-copiar">Copiar</button>' +
            '<label class="fe-f"><span>O copialo de acá</span><textarea readonly id="fe-csr-t">' + e(o.csr) + '</textarea></label>';
          q('#fe-copiar', W).onclick = function () { var t = q('#fe-csr-t', W), bb = this; try { navigator.clipboard.writeText(o.csr).then(function () { bb.textContent = 'Copiado'; }); } catch (x) { t.select(); document.execCommand('copy'); bb.textContent = 'Copiado'; } };
        });
      })
      .catch(function (err) { W.innerHTML = '<p class="fe-err">No se pudo generar el pedido: ' + e(err && err.message || err) + '</p>'; });
  }
}
