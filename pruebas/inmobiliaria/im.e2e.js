// Inmobiliaria comercial (Inmobiliaria.gs) con la API simulada: node pruebas/inmobiliaria/im.e2e.js
// Arma la demo con crearDemoInmobiliaria() sobre una planilla falsa y prueba: catálogo y ficha en la página, consulta,
// opinión post visita, panel (Interesados, Cartera, editar, fotos, cruce, informe) y lo que anota el bot. Capturas en /tmp/inmo.
const { crear, libro, fmt } = require('../caja/mock');
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), cr = require('crypto');
const out = process.env.OUT || '/tmp/inmo'; fs.mkdirSync(out, { recursive: true });
const R = f => path.join(__dirname, '../..', f), H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows || []);
const PROP = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
const CON = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste', 'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas', 'Usuario portal', 'Clave portal', 'Aviso fin'];
const COB = ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'];
const TUR = ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'];
const ss = libro('L1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor', 'Nota'], [['tipo_negocio', '', 'Administración de alquileres', '']]),
  Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Profesionales', 'Online', 'Disponible']),
  Profesionales: H('Pf', ['Profesional', 'Especialidad', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo', 'Activo']),
  Turnos: H('T', TUR), Propiedades: H('P', PROP), Contratos: H('K', CON), 'Cobros alquiler': H('Co', COB),
  Reclamos: H('R', ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas']),
  Gastos: H('G', ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado']),
  'Servicios propiedad': H('SV', ['ID', 'Propiedad', 'Servicio', 'Empresa', 'Número de cliente', 'Titular', 'Paga', 'Link', 'Activo']),
  'Pagos de servicios': H('PS', ['ID', 'Mes', 'Servicio', 'Propiedad', 'Estado', 'Monto', 'Comprobante', 'Fecha', 'Origen', 'Notas', 'Factura', 'Vence', 'Verificación']),
  Actas: H('A', ['ID', 'Fecha', 'Tipo', 'Contrato', 'Propiedad', 'Inquilino', 'Ambientes', 'Medidores', 'Llaves', 'Observaciones', 'Estado', 'Conformidad', 'Notas']),
  Interesados: H('I', ['ID', 'Fecha', 'Nombre', 'WhatsApp', 'Origen', 'Operación', 'Propiedad', 'Zona', 'Ambientes', 'Presupuesto', 'Garantía', 'Ingresos', 'Mascotas', 'Mudanza', 'Forma de pago', 'Estado', 'Próximo seguimiento', 'Opinión', 'Puntaje', 'Interés', 'Conversación', 'Notas'])
});
ss.rename = () => {};
ss.getSheets().forEach(sh => { sh.getMaxColumns = () => 60; });
{ const cf = ss.getSheetByName('Configuración'); cf.getDataRange = () => cf.getRange(1, 1, cf.getLastRow(), Math.max(cf.getLastColumn(), 1)); }
const loc = libro('LOC', { Locales: H('L', ['Slug', 'Nombre', 'Planilla', 'Comercio_ID', 'Activo', 'Alta', 'Rubro', 'Tipo', 'WhatsApp_ID', 'Bot_activo']) });
const props = { INMOBILIARIA_DEMO_ID: 'L1', LOCALES_ID: 'LOC', PUB_URL: 'https://local.nodelico.com/', PANEL_URL: 'https://local.nodelico.com/panel.html', INMOBILIARIA_DEMO_PANEL: 'k1' };
const archivos = {}; let nId = 0;
const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
function carpeta(nombre) { const hijas = {}; return { getId: () => 'DIR-' + nombre, getFoldersByName: n => iter(hijas[n] ? [hijas[n]] : []), createFolder: n => (hijas[n] = carpeta(n)),
  createFile: bl => { const id = 'FOTO' + (++nId) + 'xxxxxxxxxxxxxxxxxxxx'; archivos[id] = { bytes: bl.bytes, dir: nombre, trashed: false }; return { getId: () => id, setSharing() {} }; } }; }
const raiz = carpeta('Inmobiliaria');
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Alquileres.gs'), R('apps-script/AlquileresPlus.gs'), R('apps-script/AlquileresDuenio.gs'), R('apps-script/Inmobiliaria.gs')], { L1: ss, LOC: loc }, props);
Object.assign(ctx, {
  FOLDER_ID: 'F', C: { accent: '#000', green: [], yellow: [], red: [], blue: [], grey: [], orange: [] }, tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: n => '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  tuCodigo_: s => cr.createHash('md5').update(s).digest('hex').slice(0, 12), tuIsoDe_: v => { const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : ''; },
  tuE_: s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), tuJ_: o => JSON.stringify(o).replace(/</g, '\\u003c'),
  nlAvisar_: (L, tipo, d) => avisos.push([tipo, d]), nlLinkLocal_: (a, s) => 'https://' + s + '.nodelico.com/', nlProp_: k => props[k] || '', plDe_: () => ({ plan: 'aq3', servicios: [] }),
  TU_MES: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  UrlFetchApp: { fetch: () => ({ getBlob: () => ({ bytes: [1, 2, 3], setName() { return this; } }) }) },
  DriveApp: { getFileById: () => ({ getParents: () => iter([raiz]), setTrashed() {} }), getRootFolder: () => raiz, Access: {}, Permission: {} }, mpConectado_: () => false,
  tuMigrarFicha_() {}, tuMigrarExtras_() {}, tuMigrarFicha2_() {}, tuAmpliarLista_() {},
  tuDatos_: s => { const cfg = {}; ctx.nlLeer_(s, 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; }); return { cfg, servicios: [{ nombre: 'Visita a una propiedad', online: true }], profes: [] }; },
  botNorm_: s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(),
  botCfg_: s => ctx.tuDatos_(s).cfg, botOrigen_: b => b && b.canal === 'instagram' ? 'Instagram' : 'WhatsApp'
});
const avisos = [];
Object.assign(ctx.Utilities, { DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, computeDigest: (a, s) => [...cr.createHash('sha256').update(String(s)).digest()],
  base64Decode: s => Array.from(Buffer.from(s, 'base64')), base64Encode: a => Buffer.from(a).toString('base64'), newBlob: (bytes, mime, name) => ({ bytes, mime, name }) });
for (const f of ['imPaginaJs_', 'imPanelJs_']) assert(!/=>|\blet\b|\bconst\b|`/.test(ctx[f].toString()), f + ': el código del navegador va en ES5');

// 1. La demo se arma sola.
ctx.crearDemoInmobiliaria();
const D = ctx.tuDatos_(ss); D.slug = 'inmobiliaria-ficticia';
assert.strictEqual(D.cfg.nombre_local, 'Inmobiliaria Ficticia');
const cart = ctx.imCartera_(ss); assert.strictEqual(cart.length, 11); assert.strictEqual(ctx.imVisibles_(cart).length, 7);
const p8 = cart.find(p => p.id === 'P08'); assert.strictEqual(p8.op, 'Venta'); assert.strictEqual(p8.venta, 289000); assert.strictEqual(p8.fotos.length, 6); assert(p8.credito && p8.m2t === 118);
assert.strictEqual(ctx.imInteresados_(ss).length, 11); assert.strictEqual(loc.getSheetByName('Locales').v[3][0], 'inmobiliaria-ficticia');
console.log('  ✓ demo armada: 11 propiedades (7 publicadas), 11 interesados');
{ // Parte de alquileres de la demo: contratos, cobros de 3 meses, ajustes, fin de contrato, reclamos, servicios y actas con fotos.
  const K = ctx.aqContratos_(ss, D), hoyIso = ctx.tuHoy_(), mesH = hoyIso.slice(0, 7);
  assert.strictEqual(K.length, 4); assert(K.filter(c => c.prox && c.prox.slice(0, 7) <= mesH).length >= 2, 'ajustes que tocan este mes');
  assert.strictEqual(ctx.apVencimientos_(ss, D, hoyIso).length, 1);
  const cob = ctx.aqCobros_(ss); assert.strictEqual(cob.length, 12); assert(cob.some(c => c.estado === 'Parcial') && cob.some(c => c.estado === 'Informado') && cob.some(c => c.liq));
  assert.strictEqual(ctx.nlLeer_(ss, 'Reclamos').filter(r => r.ID).length, 4); assert.strictEqual(ctx.nlLeer_(ss, 'Gastos').filter(r => r.ID).length, 2);
  assert.strictEqual(ctx.asServicios_(ss).length, 11); assert(ctx.asPagos_(ss).some(x => /factura por mail/i.test(x.notas)));
  const ac = ctx.apActas_(ss); assert.strictEqual(ac.length, 2); assert(ac[0].estado === 'Conforme' && ac[0].amb.every(a => a.f.length === 1)); assert.strictEqual(ac[1].estado, 'Enviada');
  console.log('  ✓ alquileres: 4 contratos, 12 cobros, 2 ajustes este mes, 1 fin de contrato, 4 reclamos, 11 servicios, 2 actas con fotos');
}
const T = { slug: 'inmobiliaria-ficticia' }, L = { slug: 'inmobiliaria-ficticia', api: 'https://api.test/i', pub: 'https://local.nodelico.com/', panel: 'https://local.nodelico.com/panel.html' };
const run = b => { const r = ctx.aqManejar_({}, b, T, ss, D, L, f => f()); return r && r.resp; };
// 2. Cruce y lectura de mensajes.
const I = ctx.imInteresados_(ss), sofia = I.find(i => i.id === 'I-DEMO-07');
assert(ctx.imCoincide_(sofia, cart.find(p => p.id === 'P06')), 'PH Saavedra U$S 135k le sirve a quien busca hasta 150k en Saavedra');
assert(!ctx.imCoincide_(sofia, cart.find(p => p.id === 'P07')), 'la casa de 395k no');
assert(!ctx.imCoincide_(sofia, cart.find(p => p.id === 'P04')), 'un alquiler no le sirve a quien compra');
const o = ctx.imLeerTexto_(ctx.botNorm_('Hola! vi en Zonaprop el P09 de Palermo, tengo seguro de caución, trabajo en blanco, tengo un perro y me quiero mudar en marzo. Presupuesto hasta 600 mil'), cart, null);
assert.deepStrictEqual([o.Propiedad, o.Origen, o['Garantía'], o.Ingresos, o.Mascotas, o.Mudanza, o['Operación']], ['P09', 'Zonaprop', 'Seguro de caución', 'Relación de dependencia', 'Sí', 'marzo', 'Alquiler']);
assert.strictEqual(o.Presupuesto, '600 mil');
const o2 = ctx.imLeerTexto_(ctx.botNorm_('Busco comprar un 3 ambientes en Villa Urquiza con crédito hipotecario, hasta 180 mil dólares'), cart, null);
assert.deepStrictEqual([o2['Operación'], o2.Ambientes, o2['Forma de pago'], o2.Zona], ['Venta', 3, 'Crédito hipotecario', 'Villa Urquiza']);
console.log('  ✓ cruce y lectura de mensajes (código, portal, garantía, ingresos, mascotas, mudanza, presupuesto, zona)');
// 3. El bot anota a un interesado nuevo, completa a uno existente y no anota a inquilinos.
const Rb = { slug: 'inmobiliaria-ficticia', sheet: 'L1' };
ctx.imAnotar_(Rb, ss, '5491100000899', { texto: 'Hola, vi en Argenprop el P05 de Coghlan, sigue?', nombre: 'Rocío Prueba' });
let nuevo = ctx.imInteresados_(ss).find(i => i.wa === '5491100000899'); assert(nuevo && nuevo.origen === 'Argenprop' && nuevo.prop === 'P05' && nuevo.estado === 'Nuevo');
ctx.imAnotar_(Rb, ss, '5491100000899', { texto: 'Tengo garantía propietaria y me mudaría en febrero' });
nuevo = ctx.imInteresados_(ss).find(i => i.wa === '5491100000899'); assert.strictEqual(nuevo.gar, 'Propietaria'); assert.strictEqual(nuevo.estado, 'Calificado'); assert(/garantía propietaria/i.test(nuevo.conv));
const antes = ctx.imInteresados_(ss).length; ctx.imAnotar_(Rb, ss, '5491100000721', { texto: 'Hola, quiero alquilar otro depto' }); assert.strictEqual(ctx.imInteresados_(ss).length, antes, 'inquilino: no se anota');
ctx.imAnotar_(Rb, ss, '5491100000898', { texto: 'Hola buen día' }); assert.strictEqual(ctx.imInteresados_(ss).length, antes, 'saludo sin consulta: no se anota');
const ctxBot = ctx.aqBotContexto_(Object.assign({}, D), ss);
assert(/CARTERA DE PROPIEDADES/.test(ctxBot) && /P08 \[Venta\]/.test(ctxBot) && /U\$S 289\.000/.test(ctxBot) && !/Av\. Ficticia 3300/.test(ctxBot), 'el bot conoce la cartera sin direcciones');
console.log('  ✓ bot: anota, califica solo, ignora inquilinos y saludos; contexto con la cartera');
// 4. Panel: datos.
const todo = run({ accion: 'panel_im_todo' }); assert(todo.ok);
const val = todo.interesados.find(i => i.id === 'I-DEMO-01'); assert.strictEqual(val.estado, 'Visita agendada'); assert(val.visita);
const p6 = todo.props.find(p => p.id === 'P06'); assert(p6.interesados.indexOf('I-DEMO-07') >= 0, 'P06 le sirve a Sofía');
const inf = run({ accion: 'panel_im_informe', id: 'P07' }); assert(inf.ok && inf.consultas === 2 && inf.visitas === 2 && inf.ofertas === 1 && inf.prom === 4.5, JSON.stringify(inf));
console.log('  ✓ panel: visitas cruzadas con la agenda, coincidencias e informe al dueño');

const SVG = c => '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1066"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c + '"/><stop offset="1" stop-color="#2b3a3f"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>';
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
  await pg.route('https://fonts.**', r => r.abort()); await pg.route('https://cdn.sheetjs.com/**', r => r.abort()); await pg.route('https://maps.google.com/**', r => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#dfe6e3"></body>' }));
  let ci = 0; const col = ['#a3b8b0', '#c9b79c', '#9fb3c8', '#b7a7c2', '#c4a89a', '#a9c2a0'];
  await pg.route('https://images.unsplash.com/**', r => r.fulfill({ contentType: 'image/svg+xml', body: SVG(col[ci++ % col.length]) }));
  await pg.route('https://lh3.googleusercontent.com/**', r => r.fulfill({ contentType: 'image/svg+xml', body: SVG('#d0c0a0') }));
  await pg.route('https://api.test/**', async r => { const b = JSON.parse(r.request().postData() || '{}'); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(run(b)) }); });
  const servir = async (html, hash) => { await pg.unroute('https://*.nodelico.com/**').catch(() => {}); await pg.route('https://*.nodelico.com/**', r => /_n\/refrescar/.test(r.request().url()) ? r.fulfill({ body: '{}' }) : r.fulfill({ contentType: 'text/html', body: html })); await pg.goto('https://inmobiliaria-ficticia.nodelico.com/' + (hash || '')); };
  const foto = async n => { await pg.screenshot({ path: out + '/' + n + '.png' }); };
  // Página: catálogo con filtros.
  const pag = ctx.aqManejar_({}, {}, T, ss, D, L, f => f()).html;
  await servir(pag); await pg.waitForSelector('#v-props .pr[data-p]');
  assert.strictEqual(await pg.$$eval('#v-props .pr[data-p]', x => x.length), 7);
  assert.match(await pg.$eval('header .tipo', e => e.textContent), /venta y alquiler/);
  assert(!(await pg.content()).includes('Av. Ficticia 3300'), 'la página no muestra direcciones');
  await foto('01-catalogo');
  await pg.click('.im-seg [data-op="Venta"]'); assert.strictEqual(await pg.$$eval('#v-props .pr[data-p]', x => x.length), 5); await foto('02-catalogo-venta');
  // Ficha.
  await pg.click('#v-props .pr[data-p="P08"]'); await pg.waitForSelector('#im-ficha.on');
  assert.match(await pg.$eval('#im-ficha', e => e.innerText), /U\$S 289\.000[\s\S]*118 m²[\s\S]*Apto crédito/i); assert.match(pg.url(), /#p=P08$/);
  await foto('03-ficha'); await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(150); await foto('04-ficha-celular');
  await pg.click('.im-barra [data-vis]'); await pg.fill('#im-n', 'Ana Prueba'); await pg.fill('#im-w', '11 0000 0877');
  await pg.click('#im-ok'); await pg.waitForFunction(() => /aceptar/.test(document.querySelector('#im-e').textContent));
  await pg.check('#im-a'); await pg.click('#im-ok'); await pg.waitForSelector('.im-ok'); await foto('05-consulta-enviada');
  const ana = ctx.imInteresados_(ss).find(i => i.nombre === 'Ana Prueba'); assert(ana && ana.origen === 'Página' && ana.prop === 'P08' && ana.op === 'Venta'); assert(avisos.some(a => a[0] === 'consulta'));
  // Link directo a la ficha.
  await servir(pag, '#p=P04'); await pg.waitForSelector('#im-ficha.on'); assert.match(await pg.$eval('#im-ficha', e => e.innerText), /Requisitos para alquilar/i);
  // Opinión post visita.
  const dg = ctx.imInteresados_(ss).find(i => i.id === 'I-DEMO-02');
  await servir(pag, '#opinion=' + dg.id + '.' + ctx.imTk_(T.slug, dg.id)); await pg.waitForSelector('.im-est');
  await pg.click('[data-pt="4"]'); await pg.click('[data-it="Quiero ofertar"]'); await pg.fill('#im-com', 'Nos gustó mucho la vista.'); await foto('06-opinion');
  await pg.click('#im-env'); await pg.waitForSelector('text=Te escribimos enseguida');
  const dg2 = ctx.imInteresados_(ss).find(i => i.id === 'I-DEMO-02'); assert.strictEqual(dg2.puntaje, 4); assert.strictEqual(dg2.estado, 'Oferta');
  await servir(pag, '#opinion=' + dg.id + '.malo'); await pg.waitForSelector('.err'); assert.match(await pg.$eval('.err', e => e.textContent), /no es válido/);
  // Panel.
  await pg.setViewportSize({ width: 1280, height: 860 });
  await servir(ctx.aqHtmlPanel_(D, L)); await pg.waitForSelector('#v-interesados .im-i');
  assert.deepStrictEqual((await pg.$$eval('#tabs button', b => b.map(x => x.textContent.replace(/\d+$/, '')))).slice(0, 3), ['Interesados', 'Cartera', 'Cobros']);
  assert.match(await pg.$eval('#kpis', e => e.innerText), /Consultas nuevas/); await foto('07-interesados');
  await pg.click('.im-emb [data-e="Oferta"]'); assert.strictEqual(await pg.$$eval('#v-interesados .im-i', x => x.length), 2);
  await pg.click('.im-emb [data-e="activos"]');
  await pg.click('#v-interesados .im-i[data-i="I-DEMO-07"]'); await pg.waitForSelector('#ie-ok'); assert.match(await pg.$eval('#hoja-c', e => e.innerText), /Le pueden servir[\s\S]*P06/i); await foto('08-interesado');
  await pg.selectOption('#ie-e', 'Visita agendada'); await pg.fill('#ie-n', 'Quiere ver el PH el sábado'); await pg.click('#ie-ok'); await pg.waitForSelector('#hoja:not(.on)', { state: 'hidden' }); await pg.waitForTimeout(400);
  assert.strictEqual(ctx.imInteresados_(ss).find(i => i.id === 'I-DEMO-07').estado, 'Visita agendada');
  // Cartera.
  await pg.click('#tabs [data-t="cartera"]'); await pg.waitForSelector('.im-c'); await foto('09-cartera');
  await pg.click('.im-c [data-cr="P06"]'); await pg.waitForSelector('#hoja-c [data-of]'); await foto('10-cruce'); await pg.click('#hoja [data-cerrar]');
  await pg.click('.im-c [data-in="P07"]'); await pg.waitForSelector('#inf-imp'); assert.match(await pg.$eval('#hoja-c', e => e.innerText), /Informe de tu propiedad[\s\S]*Quieren ofertar/); await foto('11-informe'); await pg.click('#hoja [data-cerrar]');
  await pg.click('#im-np'); await pg.waitForSelector('#ep-ok');
  await pg.selectOption('#ep-op', 'Venta'); await pg.fill('#ep-dir', 'Calle Nueva 100'); await pg.fill('#ep-zo', 'Saavedra'); await pg.selectOption('#ep-ti', 'Casa'); await pg.fill('#ep-am', '4'); await pg.fill('#ep-ve', '149000');
  await pg.fill('#ep-mt', '180'); await pg.fill('#ep-de', 'Casa con patio y terraza.'); await foto('12-nueva-propiedad');
  await pg.click('#ep-ok'); await pg.waitForSelector('#fp-l');
  const png = await pg.screenshot({ clip: { x: 0, y: 0, width: 800, height: 533 } });
  await pg.setInputFiles('#fp-f', [{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.png', mimeType: 'image/png', buffer: png }]);
  await pg.waitForFunction(() => document.querySelectorAll('#fp-l .f1').length === 2, null, { timeout: 15000 }); await foto('13-fotos');
  const p11 = ctx.imCartera_(ss).find(p => p.id === 'P12'); assert(p11 && p11.op === 'Venta' && p11.venta === 149000 && p11.fotos.length === 2 && p11.publicar && p11.desde);
  assert(ctx.imCoincide_(ctx.imInteresados_(ss).find(i => i.id === 'I-DEMO-07'), p11), 'la casa nueva le sirve a Sofía');
  await pg.click('#hoja [data-cerrar]'); await pg.waitForTimeout(400);
  // Ficha completa de cada propiedad (como la del propietario) y alquiler / venta separados.
  await pg.click('#v-cartera [data-fop="venta"]'); await pg.waitForTimeout(100);
  const nV = await pg.$$eval('.im-c', x => x.length); assert.strictEqual(nV, ctx.imCartera_(ss).filter(p => /venta/i.test(p.op)).length);
  assert(await pg.$$eval('.im-c .op', x => x.every(e => /venta/i.test(e.textContent))), 'filtro venta'); await foto('14-cartera-venta');
  await pg.click('.im-c button[data-fi="P08"]'); await pg.waitForSelector('#v-props .fi-tabs');
  assert.deepStrictEqual(await pg.$$eval('#fi-tabs button', b => b.map(x => x.textContent.replace(/\s*\d+$/, ''))), ['Resumen', 'Publicación', 'Interesados', 'Fotos y videos']);
  assert.match(await pg.$eval('#v-props', e => e.innerText), /Precio de venta[\s\S]*U\$S 289\.000[\s\S]*Propietario/); await foto('15-ficha-venta');
  await pg.click('#fi-tabs [data-ft="publicacion"]'); assert.match(await pg.$eval('#fi-c', e => e.innerText), /Operación[\s\S]*Venta[\s\S]*Dirección \(no se publica\)/); await foto('16-ficha-publicacion');
  await pg.click('#fi-tabs [data-ft="interesados"]'); assert.match(await pg.$eval('#fi-c', e => e.innerText), /Ana Prueba/); await foto('17-ficha-interesados');
  await pg.click('#fi-c [data-per]'); await pg.waitForSelector('#ie-ok'); await pg.click('#hoja [data-cerrar]');
  await pg.click('#fi-tabs [data-ft="resumen"]'); await pg.selectOption('#fi-est', 'Vendida'); await pg.waitForTimeout(500);
  assert.strictEqual(ctx.imCartera_(ss).find(p => p.id === 'P08').estado, 'Vendida');
  await pg.click('[data-volver]'); await pg.waitForSelector('#v-cartera:not([hidden]) .im-c');
  // Propiedades (alquileres): filtro y ficha con contrato, pagos y además Publicación e Interesados.
  await pg.click('#tabs [data-t="props"]'); await pg.waitForSelector('#v-props [data-fop]');
  await pg.click('#v-props [data-fop="alquiler"]'); assert(await pg.$$eval('#v-props .op-tag', x => x.length && x.every(e => /alquiler/i.test(e.textContent))), 'filtro alquiler'); await foto('18-propiedades-alquiler');
  const conC = ctx.aqContratos_(ss, D).find(c => c.vigente); assert(conC, 'la demo tiene un contrato vigente');
  await pg.click('#v-props [data-fb="' + conC.prop + '"]'); await pg.waitForSelector('#fi-tabs');
  assert.deepStrictEqual(await pg.$$eval('#fi-tabs button', b => b.map(x => x.textContent.replace(/\s*\d+$/, ''))), ['Resumen', 'Publicación', 'Interesados', 'Contrato', 'Pagos', 'Servicios', 'Reclamos', 'Gastos', 'Fotos y videos']);
  await pg.waitForFunction(() => /Inquilino[\s\S]*Propietario[\s\S]*Consultas y visitas/.test(document.querySelector('#fi-c').innerText)); await foto('19-ficha-alquiler');
  await pg.click('#fi-tabs [data-ft="pagos"]'); await pg.waitForSelector('#fi-c .f.cob'); await foto('20-ficha-pagos');
  await pg.click('[data-volver]'); await pg.waitForSelector('#v-props [data-fop]');
  console.log('  ✓ ficha completa por propiedad (venta y alquiler), filtros alquiler / venta en Cartera y Propiedades');
  // Video subido desde la ficha («Videos de la propiedad»): queda con link y, si no tenía otro, se ve en la ficha de la página.
  ctx.dnPublicar_(ss, D, T, 'P12', 'VIDEOabcdefghijklmnopqrstuv', 'Video');
  assert.strictEqual(ctx.imCartera_(ss).find(p => p.id === 'P12').video, 'https://drive.google.com/file/d/VIDEOabcdefghijklmnopqrstuv/view');
  const ev2 = ctx.dnRegistrar_(ss, { con: '', prop: 'P12', tipo: 'Video', nombre: 'otro.mp4', archivo: 'VIDEO2bcdefghijklmnopqrstuv', tam: 1000, uso: 'Publicación' });
  assert(run({ accion: 'panel_im_ev_pagina', id: ev2 }).ok); assert(/VIDEO2/.test(ctx.imCartera_(ss).find(p => p.id === 'P12').video), 'elegir qué video se ve en la página');
  const fic = run({ accion: 'panel_im_ficha', prop: 'P12' }); assert(fic.ok && fic.ev.some(e => e.enPagina && e.link), JSON.stringify(fic.ev));
  await pg.click('#tabs [data-t="cartera"]'); await pg.waitForSelector('.im-c'); await pg.click('#v-cartera [data-fop="todas"]');
  await pg.click('.im-c button[data-fi="P12"]'); await pg.waitForSelector('#fi-tabs'); await pg.click('#fi-tabs [data-ft="fotos"]'); await pg.waitForSelector('#ev-pv', { state: 'attached' });
  assert.match(await pg.$eval('#fi-c', e => e.innerText), /Videos de la propiedad[\s\S]*En la página/); await foto('21-ficha-videos');
  await pg.goto('about:blank'); await servir(ctx.aqManejar_({}, {}, T, ss, D, L, f => f()).html, '#p=P12'); await pg.waitForSelector('#im-ficha.on');
  assert.match(await pg.$eval('#im-ficha iframe.im-vid', e => e.src), /drive\.google\.com\/file\/d\/VIDEO2bcdefghijklmnopqrstuv\/preview/); await foto('22-pagina-video');
  await pg.goto('about:blank'); await servir(ctx.aqHtmlPanel_(D, L)); await pg.waitForSelector('#v-interesados .im-i');
  // La pestaña de cobros sigue andando.
  await pg.click('#tabs [data-t="cobros"]'); await pg.waitForSelector('#v-cobros .f.cob'); assert.match(await pg.$eval('#kpis', e => e.innerText), /Cobrado en/);
  assert.notStrictEqual(await pg.$eval('.mes', e => getComputedStyle(e).display), 'none');
  await br.close();
  console.log('  ✓ página (catálogo, filtros, ficha, consulta, link directo, opinión) y panel (interesados, cartera, nueva propiedad con fotos, cruce, informe)');
  console.log('OK · capturas en ' + out);
})().catch(e => { console.error(e); process.exit(1); });
