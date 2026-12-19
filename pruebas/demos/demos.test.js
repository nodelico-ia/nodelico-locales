// Pruebas del generador de demos (apps-script/Demos.gs) con mocks mínimos de Apps Script.
// Uso: node pruebas/demos/demos.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../../apps-script/Demos.gs'), 'utf8');
let html = '', imgs = {};
const PROPS = {}, DG_COLS_MOCK = ['Slug', 'Vence'];
const ctx = {
  EX_ACCIONES: {}, console, AL_DIAS: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
  UrlFetchApp: { fetch: (u) => imgs[u] ? { getResponseCode: () => 200, getBlob: () => ({ getContentType: () => 'image/png', getBytes: () => new Array(2000).fill(1) }) }
    : { getResponseCode: () => 200, getContentText: () => html, getBlob: () => ({ getContentType: () => 'text/html', getBytes: () => [] }) } },
  Utilities: { base64Encode: () => 'AAAA' },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
  alAdmin_: (k) => { if (k !== 'ok') throw new Error('Código de administrador incorrecto'); },
  tuLocales_: () => ({ 'burger-ficticia': { sheet: 'S1' } }), nlLocales_: () => ({}),
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => PROPS[k] || null, setProperty: (k, v) => { PROPS[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
  nlProp_: (k) => PROPS[k] || '', nlLeer_: () => [{ Slug: 'casa-vieja', Nombre: 'Casa <Vieja>' }], nlEncabezados_: () => DG_COLS_MOCK,
  ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  HtmlService: { createHtmlOutput: (h) => ({ h, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }), XFrameOptionsMode: { ALLOWALL: 1 } },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => ({}) }) }, botCfg_: () => ({ logo_url: 'https://lh3.googleusercontent.com/d/abc=w400', demo: 'Sí', tema: '', tema_color: '#D9480F' })
};
const fn = new Function(...Object.keys(ctx), src + '\nreturn { dgManejar_, dgWeb_, dgPagina_, DG_RUBROS, DG_TEMA_RUBRO, dgPuerta_, dgInfo_, dgGuardarVence_, dgFecha_, dgVencida_, reset: function () { DG_VENCEN_MEMO = null; } };');
const M = fn(...Object.values(ctx));
let ok = 0; const t = (n, f) => { f(); ok++; console.log('ok  ' + n); };

t('registra las 6 acciones en EX_ACCIONES', () => assert.deepStrictEqual(Object.keys(ctx.EX_ACCIONES).sort(), ['demo_borrar', 'demo_crear', 'demo_info', 'demo_lista', 'demo_renovar', 'demo_web']));
t('sin código de admin no deja', () => assert.strictEqual(M.dgManejar_('demo_lista', { k: 'mal' }).error, 'Código de administrador incorrecto'));
t('todos los rubros tienen lista y tipo válido', () => Object.keys(M.DG_RUBROS).forEach(k => { const r = M.DG_RUBROS[k]; assert(r.lista && r.tipo && /^(turnos|restaurante)$/.test(r.rubro), k); if (r.rubro === 'turnos') assert(r.profes && r.profes.length, k); }));

t('web: nombre, color, logo (apple-touch-icon) y dirección', () => {
  html = '<html><head><title>Burger Ficticia | Smash burgers en Núñez</title><meta name="theme-color" content="#d9480f"><meta property="og:description" content="Hamburguesas smash">' +
    '<link rel="icon" href="/fav.ico" sizes="16x16"><link rel="apple-touch-icon" href="/img/apple.png"></head><body><a href="https://www.instagram.com/burger.ficticia/">IG</a>' +
    '<script type="application/ld+json">{"address":{"streetAddress":"Calle Falsa 123","addressLocality":"Núñez"}}</script></body></html>';
  imgs = { 'https://burger.example/img/apple.png': 1 };
  const r = M.dgWeb_({ url: 'burger.example' });
  assert.strictEqual(r.nombre, 'Burger Ficticia'); assert.strictEqual(r.color, '#D9480F'); assert.strictEqual(r.instagram, 'burger.ficticia');
  assert.strictEqual(r.direccion, 'Calle Falsa 123, Núñez'); assert(/^data:image\/png;base64,/.test(r.logo));
});
t('instagram: @usuario → perfil, nombre sin "(@...)", foto de og:image', () => {
  html = '<meta property="og:title" content="Burger Ficticia (&#064;burger.ficticia) &#x2022; Instagram photos and videos"><meta property="og:image" content="https://cdn.example/p.jpg">';
  imgs = { 'https://cdn.example/p.jpg': 1 };
  const r = M.dgWeb_({ url: '@burger.ficticia' });
  assert.strictEqual(r.url, 'https://www.instagram.com/burger.ficticia/'); assert.strictEqual(r.nombre, 'Burger Ficticia'); assert(r.logo);
});
t('instagram con muro de login: avisa que suba el logo a mano', () => {
  html = '<title>Instagram</title>'; imgs = {};
  const r = M.dgWeb_({ url: 'https://instagram.com/otra.cuenta' });
  assert.strictEqual(r.nombre, ''); assert(/logo a mano/.test(r.aviso));
});
t('no deja pedir direcciones internas', () => assert.strictEqual(M.dgWeb_({ url: 'http://192.168.0.1' }).ok, false));

const PAG = '<html><body><header><div class="tipo">Restaurante</div><h1>Burger</h1></header></body></html>';
t('página: pone logo y marca de vista previa', () => {
  const h = M.dgPagina_(PAG, { l: 'burger-ficticia', f: 'json' });
  assert(h.indexOf('<header><img class="dg-logo" src="https://lh3.googleusercontent.com/d/abc=w400"') >= 0); assert(h.indexOf('Demo · datos de ejemplo') > 0);
  assert(h.indexOf('header{background:linear-gradient(180deg,#D9480F') > 0, 'cabecera con el color de la marca');
});
t('página: no toca el panel ni subpáginas', () => {
  assert.strictEqual(M.dgPagina_(PAG, { l: 'burger-ficticia', vista: 'qr' }), PAG);
  const panel = '<header><div class="bar"><h1>x</h1></div></header></body>'; assert.strictEqual(M.dgPagina_(panel, { l: 'burger-ficticia' }), panel);
});
// ── Vencimiento ──
t('fechas: vencida solo después del día de vencimiento', () => {
  assert.strictEqual(M.dgVencida_(M.dgFecha_(0)), false); assert.strictEqual(M.dgVencida_(M.dgFecha_(-1)), true);
  assert.strictEqual(M.dgVencida_(''), false); assert.strictEqual(M.dgFecha_(14).length, 10);
});
t('puerta: demo vigente, local real y sin local pasan', () => {
  PROPS.DG_VENCEN = JSON.stringify({ 'casa-nueva': M.dgFecha_(5), 'casa-vieja': M.dgFecha_(-2) }); M.reset();
  assert.strictEqual(M.dgPuerta_({ parameter: { l: 'casa-nueva' } }, {}), null);
  assert.strictEqual(M.dgPuerta_({ parameter: { l: 'cliente-real' } }, {}), null);
  assert.strictEqual(M.dgPuerta_({ parameter: {} }, {}), null);
  assert.strictEqual(M.dgPuerta_({ parameter: {} }, { accion: 'salon_datos', slug: 'cliente-real' }), null);
});
t('puerta: demo vencida corta página, panel y datos', () => {
  const g = M.dgPuerta_({ parameter: { l: 'casa-vieja', f: 'json' } }, {});
  const h = JSON.parse(g.t).html; assert(h.indexOf('Esta demo venció') > 0 && h.indexOf('data-demo-vencida') > 0 && h.length > 1500);
  assert(h.indexOf('wa.me/5491132991636') > 0); assert(h.indexOf('Casa &lt;Vieja&gt;') > 0, 'nombre escapado');
  const pn = M.dgPuerta_({ parameter: { l: 'casa-vieja', k: 'abc', vista: 'salon' } }, {}); assert(pn.h.indexOf('Esta demo venció') > 0);
  const d = JSON.parse(M.dgPuerta_({ parameter: {} }, { accion: 'panel_agenda', slug: 'casa-vieja' }).t); assert.strictEqual(d.demo_vencida, true);
});
t('puerta: deja pasar admin y demo_info', () => {
  ['demo_info', 'demo_renovar', 'ad_detalle', 'alta_crear'].forEach(a => assert.strictEqual(M.dgPuerta_({ parameter: {} }, { accion: a, slug: 'casa-vieja' }), null, a));
});
t('demo_info: público, dice hasta cuándo', () => {
  const a = M.dgManejar_('demo_info', { slug: 'casa-nueva' }); assert(a.ok && a.demo && !a.vencida && /^\d+\/\d+$/.test(a.hasta));
  const b = M.dgManejar_('demo_info', { slug: 'casa-vieja' }); assert(b.demo && b.vencida);
  const c = M.dgManejar_('demo_info', { slug: 'cliente-real' }); assert(c.ok && !c.demo);
});
t('renovar pide código de admin', () => assert.strictEqual(M.dgManejar_('demo_renovar', { k: 'mal', slug: 'casa-vieja', dias: 14 }).error, 'Código de administrador incorrecto'));
t('guardar/quitar vencimiento en DG_VENCEN', () => {
  M.dgGuardarVence_('otra', '2030-01-01'); assert.strictEqual(JSON.parse(PROPS.DG_VENCEN).otra, '2030-01-01');
  M.dgGuardarVence_('otra', ''); assert(!('otra' in JSON.parse(PROPS.DG_VENCEN)));
});
console.log('\n' + ok + ' pruebas OK');
