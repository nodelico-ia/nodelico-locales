// Motor de lectura: corre el código de Apps Script (gas.js) en Cloudflare sobre una copia de las planillas leída con la API de Sheets.
// Solo para pedidos que LEEN. Si el código intenta escribir, mandar un mail, leer un secreto o cualquier cosa que acá no hay,
// el motor lo marca y el Worker manda el pedido a Apps Script como siempre: nunca contesta algo a medias.
// Las pestañas que necesita cada pedido se aprenden: la primera vez corre, ve qué le falta, lo trae y vuelve a correr.
import { crearGas, GAS_HUELLA } from './gas.js';

export const MOTOR_TZ = 'America/Argentina/Buenos_Aires';
// Claves de Script Properties que nunca salen de Google: si el código las lee, el pedido va a Apps Script.
// Excepción: las que el Worker tiene como secreto propio (props.secretos, p. ej. TURNOS_SECRETO para los links de "mi turno").
export const MOTOR_SECRETO = /TOKEN|SECRET|CLAVE|KEY|REFRESH|CRT|ADMIN|STATE|VAPID|PASS|^FE_|^BOT_/i;

let R = null; // pedido en curso (el motor es sincrónico: no se mezclan pedidos)
class MotorParar extends Error {}
function fallo(m) { if (R && !R.fallo) { R.fallo = m; if (globalThis.MOTOR_DEBUG) R.pila = new Error().stack; } throw new MotorParar('motor: ' + m); }
function falta(id, hoja, crudas) {
  if (R) { const f = R.falta[id] = R.falta[id] || { hojas: new Set(), crudas: new Set(), meta: false }; if (hoja === null) f.meta = true; else { f.hojas.add(hoja); if (crudas) f.crudas.add(hoja); } }
  throw new MotorParar('motor: falta ' + id + ' ' + hoja);
}
// Cualquier servicio que acá no existe: se puede nombrar, pero usarlo frena el pedido.
function noHay(nombre) {
  return new Proxy(function () {}, {
    get: (t, k) => k === Symbol.toPrimitive ? () => '' : (typeof k === 'symbol' ? undefined : noHay(nombre + '.' + String(k))),
    apply: () => fallo(nombre), construct: () => fallo(nombre)
  });
}
// Objeto con métodos conocidos; un método desconocido frena el pedido (no adivina).
function conocido(nombre, o) {
  return new Proxy(o, { get: (t, k) => (k in t || typeof k === 'symbol') ? t[k] : (k === 'then' ? undefined : () => fallo(nombre + '.' + String(k))) });
}

// ── Fechas (zona fija: Argentina no tiene horario de verano) ──
function offsetMin(tz) {
  if (!tz || /^(UTC|GMT|Etc\/UTC)$/i.test(tz)) return 0;
  if (tz === MOTOR_TZ || /Argentina/.test(tz)) return -180;
  const m = String(tz).match(/^GMT([+-])(\d{1,2}):?(\d{2})?$/); if (m) return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0));
  try { // otra zona: la de ahora
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find(x => x.type === 'timeZoneName').value;
    const q = p.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/); return q ? (q[1] === '-' ? -1 : 1) * (+q[2] * 60 + +(q[3] || 0)) : 0;
  } catch (e) { return fallo('zona ' + tz); }
}
const DIAS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DIAS_LARGO = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function motorFormatDate(d, tz, f) {
  if (!(d instanceof Date) || isNaN(d)) return fallo('formatDate sin fecha');
  const off = offsetMin(tz), x = new Date(d.getTime() + off * 6e4), p = (n, k) => String(n).padStart(k, '0');
  const Y = x.getUTCFullYear(), M = x.getUTCMonth() + 1, D = x.getUTCDate(), h = x.getUTCHours(), mi = x.getUTCMinutes(), s = x.getUTCSeconds(), w = x.getUTCDay();
  let out = '', i = 0; f = String(f);
  while (i < f.length) {
    const c = f[i];
    if (c === "'") { const j = f.indexOf("'", i + 1); if (j < 0) return fallo('formato ' + f); out += j === i + 1 ? "'" : f.slice(i + 1, j); i = j + 1; continue; }
    if (!/[A-Za-z]/.test(c)) { out += c; i++; continue; }
    let n = 1; while (f[i + n] === c) n++;
    const t = c.repeat(n); i += n;
    if (c === 'y') out += n === 2 ? p(Y % 100, 2) : p(Y, n);
    else if (c === 'M') out += n >= 4 ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][M - 1] : n === 3 ? MESES_EN[M - 1] : p(M, n);
    else if (c === 'd') out += p(D, n);
    else if (c === 'H') out += p(h, n);
    else if (c === 'h') out += p(h % 12 || 12, n);
    else if (c === 'm') out += p(mi, n);
    else if (c === 's') out += p(s, n);
    else if (c === 'S') out += p(x.getUTCMilliseconds(), 3).slice(0, n);
    else if (c === 'u') out += String(w || 7);
    else if (c === 'E') out += n >= 4 ? DIAS_LARGO[w] : DIAS_EN[w];
    else if (c === 'a') out += h < 12 ? 'AM' : 'PM';
    else if (c === 'X' || c === 'Z') { const o = Math.abs(off), sg = off < 0 ? '-' : '+'; out += c === 'X' && off === 0 ? 'Z' : sg + p(Math.floor(o / 60), 2) + (n >= 3 || c === 'X' && n === 3 ? ':' : '') + p(o % 60, 2); }
    else if (c === 'D') { const ini = Date.UTC(Y, 0, 1); out += p(Math.floor((Date.UTC(Y, M - 1, D) - ini) / 864e5) + 1, n); }
    else return fallo('formato ' + t);
  }
  return out;
}
// Número de serie de Sheets (días desde 30/12/1899, hora local de la planilla) → Date
function serialAFecha(v, tz) { return new Date(Math.round((v - 25569) * 864e5) - offsetMin(tz) * 6e4); }
const PARECE_FECHA = /\d{1,4}[\/.-]\d{1,2}|\d{1,2}:\d{2}/;

// ── SHA-256 y HMAC sincrónicos (Utilities.computeDigest / computeHmacSha256Signature) ──
const K256 = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
function sha256(bytes) {
  const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8 >>> 0); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
  const rr = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer); H.forEach((x, i) => ov.setUint32(i * 4, x)); return out;
}
function hmac256(key, msg) {
  let k = key.length > 64 ? sha256(key) : key; const kk = new Uint8Array(64); kk.set(k);
  const ip = new Uint8Array(64 + msg.length), op = new Uint8Array(96);
  for (let i = 0; i < 64; i++) { ip[i] = kk[i] ^ 0x36; op[i] = kk[i] ^ 0x5c; }
  ip.set(msg, 64); op.set(sha256(ip), 64); return sha256(op);
}
const utf8 = s => typeof s === 'string' ? new TextEncoder().encode(s) : Uint8Array.from((s || []).map(x => x & 255));
const conSigno = u => Array.from(u, x => (x << 24) >> 24); // Apps Script devuelve bytes con signo
function b64(bytes, seguro) { let s = ''; bytes.forEach(x => { s += String.fromCharCode(x & 255); }); s = btoa(s); return seguro ? s.replace(/\+/g, '-').replace(/\//g, '_') : s; }

// ── Planillas (copia leída de la API) ──
// datos[id] = { meta: { titulo, tz, hojas: { nombre: { filas, cols } } }, fmt: { hoja: [[]] }, raw: { hoja: [[]] } }
function libro(id, L) {
  const hojas = {};
  const ss = conocido('Spreadsheet', {
    getId: () => id, getName: () => L.meta.titulo, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id + '/edit',
    getSpreadsheetTimeZone: () => L.meta.tz, getSpreadsheetLocale: () => L.meta.locale || 'es_AR',
    getNumSheets: () => Object.keys(L.meta.hojas).length,
    getSheetByName: n => { n = String(n); if (!L.meta.hojas[n]) return null; return hojas[n] = hojas[n] || hoja(id, L, n, ss); },
    getSheets: () => Object.keys(L.meta.hojas).map(n => hojas[n] = hojas[n] || hoja(id, L, n, ss)),
    getSheetId: () => fallo('getSheetId'),
    flush: () => {}, toast: () => {}
  });
  return ss;
}
function hoja(id, L, nombre, ss) {
  const g = L.meta.hojas[nombre];
  const marcar = crudo => { if (!R) return; const u = R.usadas[id] = R.usadas[id] || { hojas: new Set(), crudas: new Set() }; u.hojas.add(nombre); if (crudo) u.crudas.add(nombre); };
  const fmt = () => { const t = L.fmt[nombre]; if (!t) return falta(id, nombre, false); marcar(false); return t; };
  const raw = () => { const t = L.raw[nombre]; if (!t) return falta(id, nombre, true); marcar(true); return t; };
  const ultFila = () => fmt().length, ultCol = () => fmt().reduce((m, r) => Math.max(m, r.length), 0);
  const sh = conocido('Sheet', {
    getName: () => nombre, getParent: () => ss, getSheetId: () => g.id,
    getLastRow: () => ultFila(), getLastColumn: () => ultCol(), getMaxRows: () => Math.max(g.filas, ultFila()), getMaxColumns: () => Math.max(g.cols, ultCol()),
    getFrozenRows: () => g.congeladas || 0,
    getDataRange: () => rango(1, 1, Math.max(ultFila(), 1), Math.max(ultCol(), 1)),
    getRange: (a, b, c, d) => {
      if (typeof a === 'string') { const r = a1(a); return rango(r[0], r[1], r[2], r[3]); }
      return rango(+a, +b, c == null ? 1 : +c, d == null ? 1 : +d);
    }
  });
  function a1(s) {
    s = String(s).replace(/^.*!/, '').toUpperCase(); const p = s.split(':');
    const uno = x => { const m = x.match(/^([A-Z]*)(\d*)$/); if (!m) return fallo('rango ' + s); let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return [m[2] ? +m[2] : 0, c]; };
    const [r1, c1] = uno(p[0]), [r2, c2] = p[1] ? uno(p[1]) : [r1, c1];
    const fr = r1 || 1, fc = c1 || 1, lr = r2 || Math.max(g.filas, ultFila()), lc = c2 || Math.max(g.cols, ultCol());
    return [fr, fc, lr - fr + 1, lc - fc + 1];
  }
  function rango(r, c, nr, nc) {
    if (!(r >= 1 && c >= 1 && nr >= 1 && nc >= 1)) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
    const tomar = (t, crudo) => { const o = []; for (let i = 0; i < nr; i++) { const fila = t[r - 1 + i] || [], a = []; for (let j = 0; j < nc; j++) { const v = fila[c - 1 + j]; a.push(v === undefined || v === null ? '' : crudo ? v : String(v)); } o.push(a); } return o; };
    const crudos = () => {
      const f = tomar(fmt(), false), x = tomar(raw(), true);
      return x.map((fila, i) => fila.map((v, j) => typeof v === 'number' && PARECE_FECHA.test(f[i][j]) && f[i][j] !== String(v) ? serialAFecha(v, L.meta.tz) : v));
    };
    const R0 = conocido('Range', {
      getDisplayValues: () => tomar(fmt(), false), getDisplayValue: () => tomar(fmt(), false)[0][0],
      getValues: () => crudos(), getValue: () => crudos()[0][0],
      getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc, getLastRow: () => r + nr - 1, getLastColumn: () => c + nc - 1,
      getSheet: () => sh, getCell: (i, j) => rango(r + i - 1, c + j - 1, 1, 1),
      getA1Notation: () => { const col = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }; return col(c) + r + (nr > 1 || nc > 1 ? ':' + col(c + nc - 1) + (r + nr - 1) : ''); },
      isBlank: () => tomar(fmt(), false).every(f => f.every(v => v === ''))
    });
    return R0;
  }
  return sh;
}

// ── Servicios ──
function crearServicios() {
  const S = {};
  S.SpreadsheetApp = conocido('SpreadsheetApp', {
    openById: id => { id = String(id || ''); const L = R.datos[id]; if (!L || !L.meta) return falta(id, null); return R.libros[id] = R.libros[id] || libro(id, L); },
    flush: () => {}
  });
  S.PropertiesService = conocido('PropertiesService', {
    getScriptProperties: () => conocido('Properties', {
      getProperty: k => { k = String(k); if (MOTOR_SECRETO.test(k)) { if (R.props.secretos && R.props.secretos[k] != null) return R.props.secretos[k]; if (R.props.secretas.indexOf(k) < 0) return null; return fallo('secreto ' + k); } const v = R.props.valores[k]; return v === undefined ? null : v; },
      getProperties: () => fallo('getProperties')
    })
  });
  S.CacheService = conocido('CacheService', {
    getScriptCache: () => conocido('Cache', {
      get: k => R.cache.has(k) ? R.cache.get(k) : null, getAll: ks => { const o = {}; ks.forEach(k => { if (R.cache.has(k)) o[k] = R.cache.get(k); }); return o; },
      put: (k, v) => { R.cache.set(k, String(v)); }, putAll: o => { Object.keys(o).forEach(k => R.cache.set(k, String(o[k]))); }, remove: k => { R.cache.delete(k); }, removeAll: ks => ks.forEach(k => R.cache.delete(k))
    })
  });
  const lk = conocido('Lock', { waitLock: () => {}, tryLock: () => true, releaseLock: () => {}, hasLock: () => true });
  S.LockService = conocido('LockService', { getScriptLock: () => lk, getDocumentLock: () => lk, getUserLock: () => lk });
  S.Utilities = conocido('Utilities', {
    formatDate: motorFormatDate, getUuid: () => crypto.randomUUID(), sleep: () => {},
    DigestAlgorithm: { SHA_256: 'SHA_256', MD5: 'MD5', SHA_1: 'SHA_1', SHA_512: 'SHA_512', SHA_384: 'SHA_384', MD2: 'MD2' }, Charset: { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' },
    computeDigest: (alg, v) => alg === 'SHA_256' ? conSigno(sha256(utf8(v))) : fallo('digest ' + alg),
    computeHmacSha256Signature: (v, k) => conSigno(hmac256(utf8(k), utf8(v))),
    base64Encode: v => b64(utf8(v), false), base64EncodeWebSafe: v => b64(utf8(v), true),
    base64Decode: s => conSigno(Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0))),
    base64DecodeWebSafe: s => conSigno(Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0))),
    newBlob: () => fallo('newBlob'), parseDate: () => fallo('parseDate')
  });
  S.Session = conocido('Session', { getScriptTimeZone: () => MOTOR_TZ });
  S.ScriptApp = conocido('ScriptApp', { getService: () => conocido('Service', { getUrl: () => R.props.valores.API_URL || '' }) });
  S.ContentService = conocido('ContentService', {
    MimeType: { JSON: 'JSON', TEXT: 'TEXT', JAVASCRIPT: 'JAVASCRIPT', CSV: 'CSV' },
    createTextOutput: t => { const o = conocido('TextOutput', { _nl: 'texto', t: String(t == null ? '' : t), mime: 'TEXT', setMimeType(m) { o.mime = m; return o; }, getContent: () => o.t }); return o; }
  });
  S.HtmlService = conocido('HtmlService', {
    XFrameOptionsMode: { ALLOWALL: 'ALLOWALL', DEFAULT: 'DEFAULT' },
    createHtmlOutput: h => { const o = conocido('HtmlOutput', { _nl: 'html', t: String(h == null ? '' : h), setTitle() { return o; }, addMetaTag() { return o; }, setXFrameOptionsMode() { return o; }, setFaviconUrl() { return o; }, getContent: () => o.t }); return o; }
  });
  S.Logger = { log: () => {} };
  S.console = { log: () => {}, error: () => {}, warn: () => {}, info: () => {} };
  // Lectura_Rapida.gs pregunta por Sheets.Spreadsheets: acá no está, así que lee con nlLeer_ (la copia ya está en memoria).
  S.Sheets = {};
  ['UrlFetchApp', 'DriveApp', 'MailApp', 'GmailApp', 'Calendar', 'CalendarApp', 'DocumentApp', 'Maps', 'MimeType', 'LanguageApp'].forEach(n => { S[n] = noHay(n); });
  return S;
}

// Una copia nueva del código por pedido: en Apps Script cada ejecución arranca de cero (variables globales como AQ_PRE o CJ_SES).
let SERV = null;
function gas() { SERV = SERV || crearServicios(); return crearGas(SERV); }
export const MOTOR_HUELLA = GAS_HUELLA;

// Corre un pedido POST (cuerpo JSON en texto). leer(pedidos) trae lo que falta: pedidos = { id: { meta, todas, hojas:[...], crudas:[...] } }
// (todas: además de las pedidas, todas las pestañas de la planilla como se ven)
// y completa datos. Devuelve { ok:true, texto } o { ok:false, motivo }.
export async function motorCorrer(cuerpo, datos, props, leer, aprendido) {
  let pedir = aprendido ? JSON.parse(JSON.stringify(aprendido)) : {};
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    if (Object.keys(pedir).length) { await leer(pedir, datos); pedir = {}; }
    R = { datos, props, libros: {}, cache: new Map(), falta: {}, fallo: null, usadas: {} };
    let salida = null, error = null;
    const M = gas(); // copia nueva en cada vuelta
    try { salida = M.doPost({ parameter: {}, postData: { contents: cuerpo, type: 'application/json' }, contentLength: cuerpo.length }); }
    catch (e) { if (!(e instanceof MotorParar)) error = e; }
    const r = R; R = null;
    const faltan = Object.keys(r.falta);
    if (globalThis.MOTOR_DEBUG) globalThis.MOTOR_DEBUG(vuelta, r.falta, r.fallo, error, r.pila);
    if (faltan.length) {
      faltan.forEach(id => { const f = r.falta[id], meta = f.meta || !datos[id] || !datos[id].meta; pedir[id] = { meta, todas: meta, hojas: [...f.hojas], crudas: [...f.crudas] }; }); // planilla nueva: se traen todas sus pestañas de una
      continue;
    }
    if (r.fallo) return { ok: false, motivo: r.fallo };
    if (error) return { ok: false, motivo: 'error ' + String(error && error.message || error).slice(0, 120) };
    if (!salida || salida._nl !== 'texto') return { ok: false, motivo: 'salida' };
    const u = {}; Object.keys(r.usadas).forEach(id => { u[id] = { hojas: [...r.usadas[id].hojas], crudas: [...r.usadas[id].crudas] }; });
    return { ok: true, texto: salida.t, usado: u };
  }
  return { ok: false, motivo: 'vueltas' };
}
