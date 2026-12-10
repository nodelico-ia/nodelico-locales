const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
function fmt(d, tz, f) {
  const off = tz === 'UTC' ? 0 : -3; const x = new Date(d.getTime() + off * 3600e3);
  const p = n => ('0' + n).slice(-2), Y = x.getUTCFullYear();
  const map = { yyyy: Y, yy: String(Y).slice(2), MM: p(x.getUTCMonth() + 1), dd: p(x.getUTCDate()), HH: p(x.getUTCHours()), mm: p(x.getUTCMinutes()), ss: p(x.getUTCSeconds()), u: (x.getUTCDay() || 7) };
  return f.replace(/yyyy|yy|MM|dd|HH|mm|ss|u/g, t => map[t]);
}
function chain(extra) { return new Proxy(extra || {}, { get: (o, k) => k in o ? o[k] : (() => chain()) }); }
function libro(id, hojas) {
  const ss = { _h: {}, getId: () => id, getName: () => 'Libro ' + id };
  function hoja(nombre, filas) {
    const sh = { v: filas || [], name: nombre };
    const w = () => Math.max(1, ...sh.v.map(r => r.length));
    Object.assign(sh, {
      getName: () => nombre, getParent: () => ss, getSheetId: () => nombre,
      getLastRow: () => { for (let i = sh.v.length - 1; i >= 0; i--) if (sh.v[i].some(c => c !== '' && c != null)) return i + 1; return 0; },
      getLastColumn: () => { let m = 0; sh.v.forEach(r => { for (let j = r.length - 1; j >= 0; j--) if (r[j] !== '' && r[j] != null) { m = Math.max(m, j + 1); break; } }); return m; },
      getMaxRows: () => Math.max(sh.v.length, 300), insertRowsAfter() {}, insertColumnAfter() {}, setFrozenRows() {}, setColumnWidth() {}, setTabColor() {}, getTabColor: () => null,
      deleteRow(n) { sh.v.splice(n - 1, 1); },
      appendRow(r) { sh.v.splice(sh.getLastRow(), 0, r.slice()); },
      getRange(r, c, nr, nc) {
        if (typeof r === 'string') return chain();
        nr = nr || 1; nc = nc || 1;
        const get = (disp) => { const o = []; for (let i = 0; i < nr; i++) { const row = sh.v[r - 1 + i] || []; const a = []; for (let j = 0; j < nc; j++) { let x = row[c - 1 + j]; x = x == null ? '' : x; a.push(disp ? String(x) : x); } o.push(a); } return o; };
        const set = (i, j, x) => { while (sh.v.length < r + i) sh.v.push([]); const row = sh.v[r - 1 + i]; while (row.length < c + j) row.push(''); row[c - 1 + j] = x; };
        const R = chain({
          getDisplayValues: () => get(true), getValues: () => get(false), getDisplayValue: () => get(true)[0][0], getValue: () => get(false)[0][0],
          setValue(x) { set(0, 0, typeof x === 'string' && x[0] === "'" ? x.slice(1) : x); return R; },
          setValues(vals) { vals.forEach((row, i) => row.forEach((x, j) => set(i, j, x))); return R; },
          getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc
        });
        return R;
      }
    });
    return sh;
  }
  Object.keys(hojas).forEach(n => ss._h[n] = hoja(n, hojas[n]));
  ss.getSheetByName = n => ss._h[n] || null;
  ss.insertSheet = n => (ss._h[n] = hoja(n, []));
  ss.getSheets = () => Object.values(ss._h);
  return ss;
}
function crear(archivos, libros, props) {
  const cache = {};
  const ctx = {
    console: { log() {}, error: (...a) => console.error(...a) },
    SpreadsheetApp: { openById: id => { if (!libros[id]) throw new Error('no libro ' + id); return libros[id]; }, newDataValidation: () => chain({ build: () => ({}) }), CopyPasteType: {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, getAll: ks => { const o = {}; ks.forEach(k => { if (k in cache) o[k] = cache[k]; }); return o; }, removeAll: ks => ks.forEach(k => { delete cache[k]; }) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: fmt, getUuid: () => crypto.randomUUID(), computeHmacSha256Signature: (a, b) => [...crypto.createHmac('sha256', String(b)).update(String(a)).digest()], sleep() {},
      newBlob: () => ({}), base64Decode: () => [] },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }), getProjectTriggers: () => [] },
    ContentService: chain(), HtmlService: chain(), UrlFetchApp: { fetch: () => chain({ getResponseCode: () => 200, getContentText: () => '{}' }) },
    DriveApp: chain(), MailApp: { sendEmail() {} }, Session: chain(), Logger: { log() {} }
  };
  vm.createContext(ctx);
  archivos.forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }));
  return ctx;
}
module.exports = { crear, libro, fmt };
