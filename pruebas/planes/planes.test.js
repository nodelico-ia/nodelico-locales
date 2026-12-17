// Pruebas de Planes.gs con planillas falsas en memoria. Correr: node pruebas/planes/planes.test.js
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
const LOC = { Locales: hoja([['Locales'], [''], ['Slug', 'Nombre', 'Planilla', 'Rubro'], ['la-esquina', 'La Esquina', 'SSR', 'Restaurante'], ['bruma', 'Bruma', 'SST', 'Turnos'], ['nuevo', 'Nuevo', 'SSN', 'Turnos']]),
  Invitaciones: hoja([['Inv'], [''], ['Código', 'Para', 'Rubro', 'Creada', 'Usada', 'Slug', 'Notas']]) };
const CFG_R = { 'Configuración': hoja([['Configuración'], [''], ['Clave', 'Opción', 'Valor'], ['mod_mesa', '', 'Sí']]) };
const CFG_T = { 'Configuración': hoja([['Configuración'], [''], ['Clave', 'Opción', 'Valor'], ['reactivador', '', 'Sí']]) };
const CFG_N = { 'Configuración': hoja([['Configuración'], [''], ['Clave', 'Opción', 'Valor']]) };
const CRM = { Clientes_Activos: hoja([['Cliente', 'Paquete', 'Abono_Mensual', 'Link_Sheet_Cliente'], ['La Esquina', '', '', 'https://docs.google.com/spreadsheets/d/SSR/edit']]) };
const libros = { LOC, SSR: CFG_R, SST: CFG_T, SSN: CFG_N, CRM };
const cache = {};
const ctx = {
  console, JSON, Array, Object, String, Number,
  SpreadsheetApp: { openById(id) { const l = libros[id]; return { getSheetByName: n => l[n] || null }; } },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  AL_CRM_ID: 'CRM', EX_ACCIONES: {},
  nlProp_: k => ({ LOCALES_ID: 'LOC' })[k],
  alAdmin_: k => { if (k !== 'ADMIN') throw new Error('admin'); },
  alInvitar_: b => { LOC.Invitaciones.v.push(['abc123abc123', b.para, '', 'hoy', '', '', '']); return { ok: true, codigo: 'abc123abc123', link: 'x' }; }
};
ctx.nlLeer_ = function (ss, n) { const sh = ss.getSheetByName(n); const v = sh.v, h = v[2]; return v.slice(3).map((f, i) => { const o = { row_number: i + 4 }; h.forEach((c, j) => { o[c] = f[j] == null ? '' : String(f[j]); }); return o; }); };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../apps-script/Planes.gs'), 'utf8'), ctx);
const X = (a, b) => JSON.parse(JSON.stringify(ctx.EX_ACCIONES[a](b)));
const J = x => JSON.parse(JSON.stringify(x));
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK', n); };

t('acciones registradas', () => assert.deepStrictEqual(Object.keys(ctx.EX_ACCIONES).sort(), ['pl_guardar', 'pl_invitar', 'pl_lista', 'plan_ver']));
t('por defecto', () => { assert.deepStrictEqual(J(ctx.plPorDefecto_('pagina')), ['facturacion']); assert.deepStrictEqual(J(ctx.plPorDefecto_('n3')), ['bot', 'crm', 'asistente', 'reactivador', 'facturacion']); });
t('local viejo: todo', () => assert.deepStrictEqual(X('plan_ver', { slug: 'la-esquina' }), { ok: true, plan: '', servicios: null }));
t('slug raro', () => assert.strictEqual(X('plan_ver', { slug: '../x' }).servicios, null));
t('admin requerido', () => assert.throws(() => X('pl_guardar', { k: 'no', slug: 'bruma', plan: 'n1' })));
t('plan inválido', () => assert.strictEqual(X('pl_guardar', { k: 'ADMIN', slug: 'bruma', plan: 'n9' }).ok, false));
t('guardar resto sin salón', () => {
  delete cache['pl_la-esquina'];
  const r = X('pl_guardar', { k: 'ADMIN', slug: 'la-esquina', plan: 'n2', servicios: ['bot', 'asistente', 'facturacion', 'inventado', 'bot'] });
  assert.deepStrictEqual(r.servicios, ['bot', 'asistente', 'facturacion']);
  assert.deepStrictEqual(X('plan_ver', { slug: 'la-esquina' }), { ok: true, plan: 'n2', servicios: ['bot', 'asistente', 'facturacion'] });
  assert.strictEqual(CFG_R['Configuración'].v[3][2], 'No'); // mod_mesa
  assert.deepStrictEqual(J(CFG_R['Configuración'].v[4]), ['reactivador', '', 'No']);
  assert.strictEqual(CRM.Clientes_Activos.v[1][1], 'Nivel 2 · Agendador y CRM'); assert.strictEqual(CRM.Clientes_Activos.v[1][2], 160000);
});
t('guardar con salón y web', () => {
  X('pl_guardar', { k: 'ADMIN', slug: 'la-esquina', plan: 'n3', servicios: 'bot,reactivador,salon,web' });
  assert.strictEqual(CFG_R['Configuración'].v[3][2], 'Sí'); assert.strictEqual(CFG_R['Configuración'].v[4][2], 'Sí');
  assert.strictEqual(CRM.Clientes_Activos.v[1][1], 'Nivel 3 · Reactivador + Gestión del salón + Web a medida');
  assert.strictEqual(CRM.Clientes_Activos.v[1][2], 245000); // lista gastronomía con salón (Nivel 3), la web es pago único
});
t('turnos no toca mod_mesa', () => { X('pl_guardar', { k: 'ADMIN', slug: 'bruma', plan: 'pagina', servicios: [] }); assert.deepStrictEqual(J(CFG_T['Configuración'].v.slice(3)), [['reactivador', '', 'No']]); });
t('invitación con plan pasa al local', () => {
  const o = X('pl_invitar', { k: 'ADMIN', para: 'Nuevo', plan: 'n1', servicios: ['bot'] });
  assert.ok(o.ok);
  const h = LOC.Invitaciones.v[2], f = LOC.Invitaciones.v[3];
  assert.strictEqual(f[h.indexOf('Plan')], 'n1');
  f[h.indexOf('Slug')] = 'nuevo'; f[h.indexOf('Usada')] = 'ya';
  assert.deepStrictEqual(X('plan_ver', { slug: 'nuevo' }), { ok: true, plan: 'n1', servicios: ['bot'] });
  const hl = LOC.Locales.v[2]; assert.strictEqual(LOC.Locales.v[5][hl.indexOf('Plan')], 'n1');
  assert.deepStrictEqual(J(CFG_N['Configuración'].v.slice(3)), [['reactivador', '', 'No']]);
});
t('invitación sin plan', () => assert.ok(X('pl_invitar', { k: 'ADMIN', para: 'Otro' }).ok));
t('lista', () => { const l = X('pl_lista', { k: 'ADMIN' }); assert.strictEqual(l.catalogo.planes.filter(x => !x.solo).length, 4); assert.strictEqual(l.catalogo.planes.filter(x => x.solo === 'alq').length, 4); assert.strictEqual(l.locales.find(x => x.slug === 'bruma').plan, 'pagina'); assert.strictEqual(l.locales.find(x => x.slug === 'nuevo').servicios.join(), 'bot'); });
t('alquileres: funciones por defecto', () => {
  assert.deepStrictEqual(J(ctx.plPorDefecto_('aq0')), ['facturacion']);
  assert.deepStrictEqual(J(ctx.plPorDefecto_('aq1')), ['facturacion']);
  assert.deepStrictEqual(J(ctx.plPorDefecto_('aq2')), ['bot', 'crm', 'asistente', 'facturacion']);
  assert.deepStrictEqual(J(ctx.plPorDefecto_('aq3')), ['bot', 'crm', 'asistente', 'reactivador', 'facturacion']);
});
t('alquileres: abono con contratos extra en el CRM', () => {
  LOC.Locales.v.push(['admin-x', 'Admin X', 'SSR', 'Turnos']);
  const o = X('pl_guardar', { k: 'ADMIN', slug: 'admin-x', plan: 'aq2', servicios: ['bot', 'contratos50'] });
  assert.ok(o.ok);
  const f = CRM.Clientes_Activos.v[1];
  assert.strictEqual(f[1], 'Alquileres · Administración + IA (hasta 100 contratos) + 50 contratos más');
  assert.strictEqual(f[2], 135000);
});
// Puerta del servidor
ctx.ContentService = { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } };
ctx.HtmlService = { createHtmlOutput: h => ({ h, setTitle() { return this; } }) };
const P = (b, q) => { const r = ctx.plPuerta_({ parameter: q || {} }, b); return r ? (r.t ? JSON.parse(r.t) : { html: r.h }) : null; };
t('puerta: local sin plan pasa todo', () => { delete cache['pl_otro']; LOC.Locales.v.push(['otro', 'Otro', 'SSN', 'Restaurante']); assert.strictEqual(P({ accion: 'salon_caja', slug: 'otro' }), null); });
t('puerta: plan página frena salón, ficha, bot y asistente', () => {
  X('pl_guardar', { k: 'ADMIN', slug: 'la-esquina', plan: 'pagina', servicios: ['facturacion'] });
  ['salon_caja', 'salon_costos', 'salon_compras', 'salon_mozos', 'salon_bot', 'mozo', 'cuenta'].forEach(a => { const r = P({ accion: a, slug: 'la-esquina' }); assert.ok(r && r.ok === false && r.plan, a); });
  assert.ok(P({ accion: 'pedido', slug: 'la-esquina', mesa: 3 }).plan);
  assert.strictEqual(P({ accion: 'pedido', slug: 'la-esquina', mesa: 0 }), null); // pedido de la página
  ['salon_datos', 'salon_estado', 'salon_promos', 'salon_clientes', 'fe_emitir', 'salon_reserva'].forEach(a => assert.strictEqual(P({ accion: a, slug: 'la-esquina' }), null, a));
  assert.ok(P({}, { l: 'la-esquina', vista: 'cocina' }).html);
  assert.strictEqual(P({}, { l: 'la-esquina', vista: 'salon' }), null);
  const cfg = {}; CFG_R['Configuración'].v.slice(3).forEach(f => { cfg[f[0]] = f[2]; });
  assert.strictEqual(cfg.mod_mesa, 'No'); assert.strictEqual(cfg.mod_recordatorio, 'No'); assert.strictEqual(cfg.aviso_pedido, 'No');
  const hl = LOC.Locales.v[2]; assert.strictEqual(LOC.Locales.v[3][hl.indexOf('Bot_activo')], 'No');
});
t('puerta: turnos página frena ficha y asistente; con op, controles del bot', () => {
  X('pl_guardar', { k: 'ADMIN', slug: 'bruma', plan: 'pagina', servicios: [] });
  ['panel_ficha', 'panel_tecnica_guardar', 'panel_bot_hacer', 'fe_emitir'].forEach(a => assert.ok(P({ accion: a, slug: 'bruma' }).plan, a));
  assert.ok(/Asistente/.test(P({ accion: 'panel_bot', slug: 'bruma', texto: 'hola' }).error));
  assert.ok(/Bot/.test(P({ accion: 'panel_bot', slug: 'bruma', op: 'ver' }).error));
  ['panel_agenda', 'panel_clientes', 'panel_numeros', 'panel_cj_dia'].forEach(a => assert.strictEqual(P({ accion: a, slug: 'bruma' }), null, a));
  X('pl_guardar', { k: 'ADMIN', slug: 'bruma', plan: 'n2', servicios: ['bot', 'crm', 'asistente'] });
  ['panel_ficha', 'panel_bot_hacer'].forEach(a => assert.strictEqual(P({ accion: a, slug: 'bruma' }), null, a));
  assert.strictEqual(P({ accion: 'panel_bot', slug: 'bruma', op: 'ver' }), null);
});
t('puerta: usuarios del panel por plan', () => {
  CFG_R.Equipo = hoja([['Equipo'], [''], ['Nombre', 'Rol', 'Código', 'Activo'], ['Ana', 'Mozo', 'a1', 'Sí'], ['Beto', 'Cocina', 'b2', 'Sí'], ['Caro', 'Mozo', 'c3', 'No']]);
  X('pl_guardar', { k: 'ADMIN', slug: 'la-esquina', plan: 'pagina', servicios: [] });
  assert.ok(/3 usuarios/.test(P({ accion: 'salon_equipo', op: 'agregar', slug: 'la-esquina' }).error));
  assert.ok(P({ accion: 'salon_equipo', op: 'activar', activo: true, slug: 'la-esquina' }).plan);
  assert.strictEqual(P({ accion: 'salon_equipo', op: 'ver', slug: 'la-esquina' }), null);
  X('pl_guardar', { k: 'ADMIN', slug: 'la-esquina', plan: 'n1', servicios: [] });
  assert.strictEqual(P({ accion: 'salon_equipo', op: 'agregar', slug: 'la-esquina' }), null); // N1: 6
  assert.strictEqual(ctx.PL_USUARIOS.n3, 15);
});
console.log(ok + ' pruebas OK');
