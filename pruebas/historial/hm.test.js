// Historial a mano sin activador del proyecto (10/12): node pruebas/historial/hm.test.js
// Prueba el onEdit de la plantilla de restaurantes y la marca historial_mano que lee instalarHistorialPlanillas.
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const R = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

function hoja(nombre, filas) {
  const sh = { nombre, v: filas.map(f => f.slice()), frozen: 0,
    getName: () => nombre, getParent: () => ss,
    getRange(r, c, nr, nc) { return rango(sh, r, c, nr || 1, nc || 1); },
    appendRow(f) { sh.v.push(f.slice()); }, setFrozenRows(x) { sh.frozen = x; },
    createTextFinder(t) { return { matchEntireCell: () => ({ findNext: () => { const i = sh.v.findIndex(f => String(f[0]) === t); return i < 0 ? null : { getRow: () => i + 1 }; } }) }; } };
  return sh;
}
function rango(sh, r, c, nr, nc) {
  const self = { getSheet: () => sh, getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc,
    getA1Notation: () => String.fromCharCode(64 + c) + r + (nr > 1 || nc > 1 ? ':' + String.fromCharCode(63 + c + nc) + (r + nr - 1) : ''),
    getDisplayValue: () => { const f = sh.v[r - 1] || []; return f[c - 1] == null ? '' : String(f[c - 1]); },
    setValue(v) { while (sh.v.length < r) sh.v.push([]); sh.v[r - 1][c - 1] = v; return self; },
    setValues(vs) { vs.forEach((f, i) => f.forEach((v, j) => { while (sh.v.length < r + i) sh.v.push([]); sh.v[r - 1 + i][c - 1 + j] = v; })); return self; },
    setBackground: () => self, setFontWeight: () => self, setFontSize: () => self, setFontColor: () => self };
  return self;
}
const hojas = {}, ss = { getSheetByName: x => hojas[x] || null, insertSheet: x => (hojas[x] = hoja(x, [])) };
hojas['Configuración'] = hoja('Configuración', [['C'], ['ayuda'], ['Clave', 'Opción', 'Valor'], ['nombre_local', '', 'La Esquina Prueba'], ['historial_mano', '', 'planilla']]);
hojas.Carta = hoja('Carta', [['Carta'], ['ayuda'], ['Plato', 'Precio'], ['Milanesa', '9000']]);

const ctx = { console, Session: { getActiveUser: () => ({ getEmail: () => '' }) },
  Utilities: { formatDate: () => '10/12/2026 12:00:00' } };
vm.createContext(ctx);
vm.runInContext(R('apps-script/plantilla_resto/Historial.gs'), ctx);

// 1. Cambio a mano de una celda: queda en Historial (la pestaña se crea sola).
ctx.onEdit({ source: ss, range: rango(hojas.Carta, 4, 2, 1, 1), oldValue: '9000', value: '9500' });
const H = hojas.Historial;
ok(H && H.v[2].join('|') === 'Fecha y hora|Quién|Rol|Qué|Detalle' && H.frozen === 3, 'crea la pestaña Historial con columnas');
ok(H.v[3][4] === 'Precio (Milanesa): 9000 → 9500' && H.v[3][3] === 'A mano · Carta' && H.v[3][1] === 'Alguien con acceso a la planilla', 'anota el cambio: ' + H.v[3].join(' | '));
// 2. Lo que no se anota: encabezados, la propia pestaña Historial.
ctx.onEdit({ source: ss, range: rango(hojas.Carta, 2, 1, 1, 1), value: 'x' });
ctx.onEdit({ source: ss, range: rango(H, 5, 1, 1, 1), value: 'x' });
ok(H.v.length === 4, 'no anota encabezados ni la pestaña Historial');
// 3. Pegar un rango y texto que parece fórmula.
ctx.onEdit({ source: ss, range: rango(hojas.Carta, 4, 1, 2, 2) });
ok(H.v[4][4] === 'Cambió el rango A4:B5', 'rango: ' + H.v[4][4]);
ctx.onEdit({ source: ss, range: rango(hojas.Carta, 4, 1, 1, 1), oldValue: '', value: 'x' });
ok(H.v[5][4] === "Plato (Milanesa): (vacío) → x", 'vacío: ' + H.v[5][4]);
hojas.Carta.v[3][0] = '=1+1'; ctx.onEdit({ source: ss, range: rango(hojas.Carta, 4, 9, 1, 1), value: 'y' });
ok(!/^=/.test(H.v[6][4]), 'nunca escribe una fórmula: ' + H.v[6][4]);
// 4. El código no usa servicios que pidan permiso (un activador simple no puede).
ok(!/(SpreadsheetApp|DriveApp|ScriptApp|UrlFetchApp|MailApp|GmailApp|PropertiesService|CacheService)\./.test(R('apps-script/plantilla_resto/Historial.gs').replace(/\/\/.*$/gm, '')), 'sin servicios con permisos');

// 5. ppHistPropio_ (Panel_Pro.gs) reconoce la marca.
const pp = R('apps-script/_vivo/Panel_Pro.gs'), i = pp.indexOf('function ppHistPropio_'), j = pp.indexOf('\n}\n', i) + 3;
const pv = pp.match(/var PP_HIST_DESDE = [^\n]+/)[0];
let creada = Date.UTC(2026, 0, 1); ss.getId = () => 'X';
const c2 = { DriveApp: { getFileById: () => ({ getDateCreated: () => new Date(creada) }) } }; vm.createContext(c2); vm.runInContext(pv + '\n' + pp.slice(i, j), c2);
ok(c2.ppHistPropio_(ss) === true, 'con historial_mano = planilla: no necesita activador');
hojas['Configuración'].v[4][2] = ''; ok(c2.ppHistPropio_(ss) === false, 'sin valor: sí necesita');
hojas['Configuración'].v.pop(); ok(c2.ppHistPropio_(ss) === false, 'sin la clave (planillas viejas): sí necesita');
ok(pp.includes('if (ppHistPropio_(ss)) return;'), 'instalarHistorialPlanillas la usa');
creada = Date.UTC(2026, 11, 11); ok(c2.ppHistPropio_(ss) === true, 'planilla creada después de guardar el script en la plantilla: no necesita activador');
console.log(n + ' pruebas OK');
