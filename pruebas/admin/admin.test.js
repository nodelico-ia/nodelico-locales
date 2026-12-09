// Pruebas de Admin.gs (con Planes.gs) usando planillas falsas en memoria. Correr: node pruebas/admin/admin.test.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
function hoja(filas) {
  return {
    v: filas,
    getLastRow() { return this.v.length; }, getLastColumn() { return Math.max(...this.v.map(r => r.length)); },
    getMaxRows() { return this.v.length; },
    getRange(r, c, nr, nc) { const s = this; nr = nr || 1; nc = nc || 1;
      return { getDisplayValues() { const o = []; for (let i = 0; i < nr; i++) { const f = []; for (let j = 0; j < nc; j++) f.push(String((s.v[r - 1 + i] || [])[c - 1 + j] ?? '')); o.push(f); } return o; },
        getValues() { return this.getDisplayValues(); },
        setValue(x) { while (s.v.length < r) s.v.push([]); s.v[r - 1][c - 1] = x; return this; }, setFontWeight() { return this; } }; },
    getDataRange() { return this.getRange(1, 1, this.getLastRow(), this.getLastColumn()); },
    appendRow(f) { this.v.push(f); }
  };
}
const H = ['Slug', 'Nombre', 'Planilla', 'Comercio_ID', 'Activo', 'Alta', 'Rubro', 'Tipo', 'Responsable', 'Email', 'WhatsApp encargado', 'Origen', 'WhatsApp_ID', 'Bot_activo', 'Plan', 'Servicios'];
const LOC = { Locales: hoja([['Locales'], [''], H.slice(),
    ['la-esquina', 'Cantina La Esquina (demo)', 'SSR', 'R1', 'Sí', '27/11/2026', 'Restaurante', 'Restaurante', '', '', '', '', 'PRUEBA-1', 'Sí', '', ''],
    ['pizzeria-real', 'Pizzería Real', 'SSP', 'R2', 'Sí', '01/12/2026', 'Restaurante', 'Pizzería', 'Ana', 'ana@ejemplo.com', '1100000000', 'Formulario', '123456', 'Sí', 'n2', 'bot,asistente,facturacion,salon'],
    ['pelu-norte', 'Pelu Norte', 'SST', 'T1', 'Sí', '02/12/2026', 'Turnos', 'Peluquería', '', '', '', 'Formulario', '', 'No', '', ''],
    ['cerrado', 'Cerrado SA', 'SSC', 'T2', 'No', '02/12/2026', 'Turnos', 'Estética', '', '', '', 'Formulario', '', 'No', 'n1', 'bot,facturacion']]),
  Invitaciones: hoja([['Inv'], [''], ['Código', 'Para', 'Rubro', 'Creada', 'Usada', 'Slug', 'Notas'], ['aaa', 'X', '', 'hoy', '', '', ''], ['bbb', 'Y', '', 'hoy', 'hoy', 'pizzeria-real', '']]) };
const cfg = rows => ({ 'Configuración': hoja([['Configuración'], [''], ['Clave', 'Opción', 'Valor']].concat(rows)) });
const libros = { LOC, SSP: cfg([['codigo_salon', '', 'KSALON'], ['mod_mesa', '', 'Sí'], ['codigo_nfc', '', 'NFC1']]), SST: cfg([['codigo_panel', '', 'KPANEL']]), SSR: cfg([]), SSC: cfg([]),
  CRM: { Clientes_Activos: hoja([['Cliente', 'Paquete', 'Abono_Mensual', 'Estado_Bot', 'Link_Sheet_Cliente'], ['Pelu Norte', '', '', 'Pausado', 'https://docs.google.com/spreadsheets/d/SST/edit']]) } };
const cache = { tu_locales: 'x', bot_locales: 'x' };
const ctx = {
  console, JSON, Array, Object, String, Number, Promise,
  SpreadsheetApp: { openById(id) { const l = libros[id]; return { getId: () => id, getSheetByName: n => l[n] || null }; } },
  DriveApp: { getFileById: id => ({ getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return { getUrl: () => 'https://drive.google.com/drive/folders/C_' + id }; } }; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => delete cache[k]) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  AL_CRM_ID: 'CRM', EX_ACCIONES: {},
  nlProp_: k => ({ LOCALES_ID: 'LOC', PUB_URL: 'https://local.nodelico.com/', PANEL_URL: 'https://local.nodelico.com/panel.html', API_URL: 'https://api' })[k],
  nlLinkLocal_: (pub, slug, extra) => 'https://' + slug + '.nodelico.com/' + (extra ? '?' + extra : ''),
  alAdmin_: k => { if (k !== 'ADMIN') throw new Error('Código de administrador incorrecto'); },
  alFirma_: s => 'FIRMA',
  alInvitar_: () => ({ ok: true })
};
ctx.nlLeer_ = function (ss, n) { const sh = ss.getSheetByName(n); if (!sh) return []; const v = sh.v, h = v[2]; return v.slice(3).map((f, i) => { const o = { row_number: i + 4 }; h.forEach((c, j) => { o[c] = f[j] == null ? '' : String(f[j]); }); return o; }); };
vm.createContext(ctx);
['Planes.gs', 'Panel_Admin.gs'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../apps-script', f), 'utf8'), ctx));
const X = (a, b) => JSON.parse(JSON.stringify(ctx.EX_ACCIONES[a](b)));
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK', n); };

t('acciones registradas', () => ['ad_lista', 'ad_detalle', 'ad_guardar'].forEach(a => assert.ok(ctx.EX_ACCIONES[a])));
t('admin requerido', () => assert.throws(() => X('ad_lista', { k: 'no' }), /administrador/));
t('lista y resumen', () => {
  const o = X('ad_lista', { k: 'ADMIN' });
  assert.strictEqual(o.locales.length, 4);
  assert.strictEqual(o.locales[0].slug, 'cerrado'); // más nuevo primero
  const p = o.locales.find(l => l.slug === 'pizzeria-real');
  assert.strictEqual(p.abono, 205000); assert.strictEqual(p.bot_numero, 'real'); assert.strictEqual(p.bot, true);
  assert.strictEqual(p.pagina, 'https://pizzeria-real.nodelico.com/'); assert.strictEqual(p.planilla, 'https://docs.google.com/spreadsheets/d/SSP/edit');
  assert.strictEqual(o.locales.find(l => l.slug === 'la-esquina').demo, true);
  assert.strictEqual(o.locales.find(l => l.slug === 'la-esquina').bot_numero, 'prueba');
  assert.deepStrictEqual(o.resumen, { clientes: 3, activos: 2, pausados: 1, demos: 1, archivados: 0, sin_plan: 1, abono: 205000, bot_real: 1, invitaciones_sin_usar: 1, por_plan: { n2: 1 } });
  assert.ok(o.catalogo.planes.length >= 4);
});
t('detalle resto', () => {
  const d = X('ad_detalle', { k: 'ADMIN', slug: 'pizzeria-real' });
  assert.strictEqual(d.panel, 'https://local.nodelico.com/panel.html?l=pizzeria-real&k=KSALON');
  assert.strictEqual(d.qr_mesas, d.panel + '&vista=qr'); assert.strictEqual(d.nfc, 'https://pizzeria-real.nodelico.com/?t=NFC1');
  assert.strictEqual(d.carpeta, 'https://drive.google.com/drive/folders/C_SSP');
  assert.strictEqual(d.compartir, 'https://api?alta=alta_compartir&s=pizzeria-real&f=FIRMA');
});
t('detalle turnos sin mail', () => {
  const d = X('ad_detalle', { k: 'ADMIN', slug: 'pelu-norte' });
  assert.strictEqual(d.panel, 'https://local.nodelico.com/panel.html?l=pelu-norte&k=KPANEL');
  assert.strictEqual(d.qr_mesas, undefined); assert.strictEqual(d.compartir, undefined);
});
t('slug raro o inexistente', () => {
  assert.strictEqual(X('ad_detalle', { k: 'ADMIN', slug: '../x' }).ok, false);
  assert.strictEqual(X('ad_guardar', { k: 'ADMIN', slug: 'no-existe', activo: false }).ok, false);
});
t('pausar y prender bot', () => {
  const o = X('ad_guardar', { k: 'ADMIN', slug: 'pelu-norte', activo: false, bot: true });
  assert.strictEqual(o.ok, true); assert.strictEqual(o.local.activo, false); assert.strictEqual(o.local.bot, true);
  const fila = LOC.Locales.v[5]; assert.strictEqual(fila[4], 'No'); assert.strictEqual(fila[13], 'Sí');
  assert.strictEqual(cache.tu_locales, undefined); assert.strictEqual(cache.bot_locales, undefined);
  assert.strictEqual(libros.CRM.Clientes_Activos.v[1][3], 'Activo');
  X('ad_guardar', { k: 'ADMIN', slug: 'pelu-norte', activo: true });
  assert.strictEqual(LOC.Locales.v[5][4], 'Sí');
});
t('notas y cobro (crea columnas)', () => {
  const o = X('ad_guardar', { k: 'ADMIN', slug: 'pizzeria-real', notas: 'Le prometí la carta con fotos\u0007', cobro: '10/01/2027' });
  assert.strictEqual(o.local.notas, 'Le prometí la carta con fotos'); assert.strictEqual(o.local.cobro, '10/01/2027');
  assert.ok(LOC.Locales.v[2].indexOf('Notas Nodelico') > 0 && LOC.Locales.v[2].indexOf('Próximo cobro') > 0);
  assert.strictEqual(X('ad_guardar', { k: 'ADMIN', slug: 'pizzeria-real', cobro: 'mañana' }).ok, false);
  assert.strictEqual(X('ad_guardar', { k: 'ADMIN', slug: 'pizzeria-real' }).ok, false);
  assert.strictEqual(X('ad_lista', { k: 'ADMIN' }).locales.find(l => l.slug === 'pizzeria-real').notas, 'Le prometí la carta con fotos');
});
t('eliminar = archivar y recuperar', () => {
  const o = X('ad_guardar', { k: 'ADMIN', slug: 'pizzeria-real', archivado: true });
  assert.strictEqual(o.local.archivado, true); assert.strictEqual(o.local.activo, false); assert.strictEqual(o.local.bot, false);
  const L = X('ad_lista', { k: 'ADMIN' });
  assert.strictEqual(L.resumen.archivados, 1); assert.strictEqual(L.resumen.clientes, 2); assert.strictEqual(L.resumen.abono, 0);
  assert.strictEqual(L.locales.length, 4); // sigue en la planilla
  const r = X('ad_guardar', { k: 'ADMIN', slug: 'pizzeria-real', archivado: false });
  assert.strictEqual(r.local.archivado, false); assert.strictEqual(r.local.activo, false); // vuelve pausado
});
console.log(ok + ' pruebas OK');
