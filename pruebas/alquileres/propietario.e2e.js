// Página y panel de un propietario con la API simulada (Alquileres.gs en un mock): node pruebas/alquileres/propietario.e2e.js
// Capturas en /tmp/alq-propietario.
const { crear, libro } = require('../caja/mock');
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), cr = require('crypto');
const out = process.env.OUT || '/tmp/alq-propietario'; fs.mkdirSync(out, { recursive: true });
const R = f => path.join(__dirname, '../..', f), H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const PROP = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
const CON = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste', 'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas'];
const ss = libro('L1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], []), Propiedades: H('P', PROP, []), Contratos: H('K', CON, []),
  'Cobros alquiler': H('Co', ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'], []),
  Reclamos: H('R', ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas'], []),
  Gastos: H('G', ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado'], []),
  'Servicios propiedad': H('SV', ['ID', 'Propiedad', 'Servicio', 'Empresa', 'Número de cliente', 'Titular', 'Paga', 'Link', 'Activo'], []),
  'Pagos de servicios': H('PS', ['ID', 'Mes', 'Servicio', 'Propiedad', 'Estado', 'Monto', 'Comprobante', 'Fecha', 'Origen', 'Notas'], [])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Alquileres.gs')], { L1: ss }, {});
Object.assign(ctx, {
  tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: n => '$' + n, tuCodigo_: s => 'h' + cr.createHash('md5').update(s).digest('hex').slice(0, 10),
  tuE_: s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), tuJ_: o => JSON.stringify(o).replace(/</g, '\\u003c'),
  nlAvisar_: () => {}, nlLinkLocal_: (a, s) => 'https://' + s + '.nodelico.com/', nlProp_: () => '', plDe_: () => ({ plan: 'aq0', servicios: [] }),
  TU_MES: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
});
Object.assign(ctx.Utilities, { DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, computeDigest: (a, s) => [...cr.createHash('sha256').update(String(s)).digest()] });
const D = { cfg: { nombre_local: 'Susana Ficticia', tipo_negocio: 'Administración de alquileres', whatsapp_local: '5491100000700', aq_comision: '0', codigo_panel: 'k1', responsable: 'Susana Ficticia' }, servicios: [] };
const T = { slug: 'susana-ficticia' }, L = { slug: 'susana-ficticia', api: 'https://api.test/exec', pub: 'https://local.nodelico.com/', panel: 'https://local.nodelico.com/panel.html' };
const run = b => ctx.aqManejar_({}, b, T, ss, D, L, f => f());
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 860 } });
  pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
  await pg.route('https://fonts.**', r => r.abort());
  let todos = 0;
  await pg.route('https://api.test/**', async r => { const b = JSON.parse(r.request().postData() || '{}'); if (b.accion === 'panel_aq_todo') todos++; await r.fulfill({ contentType: 'application/json', body: JSON.stringify(run(b).resp) }); });
  const servir = async (html) => { await pg.route('https://susana-ficticia.nodelico.com/**', r => r.fulfill({ contentType: 'text/html', body: html })); await pg.goto('https://susana-ficticia.nodelico.com/'); };
  // Panel: sin propiedades → + Propiedad → contrato → acceso.
  await servir(ctx.aqHtmlPanel_(D, L));
  await pg.waitForSelector('#kpis .kp');
  await pg.click('#tabs [data-t="props"]'); await pg.waitForSelector('#b-prop');
  await pg.screenshot({ path: out + '/1-panel-propiedades-vacio.png' });
  await pg.click('#b-prop');
  assert.strictEqual(await pg.isVisible('#q-o'), false, 'propietario: no pide dueño');
  await pg.fill('#q-d', 'Av. Ficticia 100'); await pg.fill('#q-u', '4° C'); await pg.fill('#q-a', '2'); await pg.fill('#q-z', 'Palermo');
  await pg.screenshot({ path: out + '/2-nueva-propiedad.png' });
  const antes = todos;
  await pg.click('#q-ok'); await pg.waitForSelector('#q-con');
  await pg.waitForTimeout(300);
  assert.match(await pg.$eval('#v-props', e => e.innerText), /Av\. Ficticia 100/, 'la propiedad nueva se ve enseguida');
  assert.strictEqual(todos, antes, 'sin un segundo pedido del panel');
  await pg.click('#q-con'); await pg.waitForSelector('#n-i');
  await pg.fill('#n-i', 'Ana Ficticia'); await pg.fill('#n-w', '11 0000 0631'); await pg.fill('#n-ini', '2026-12-01'); await pg.fill('#n-fin', '2029-12-01'); await pg.fill('#n-a', '400000');
  await pg.screenshot({ path: out + '/3-nuevo-contrato.png' });
  await pg.click('#n-ok'); await pg.waitForSelector('#x-cop');
  const datos = await pg.$eval('#hoja-c .res', e => e.innerText);
  const usuario = datos.match(/Usuario\s+(\S+)/)[1], clave = datos.match(/Contraseña\s+(\S+)/)[1];
  await pg.screenshot({ path: out + '/4-acceso-inquilino.png' });
  await pg.click('[data-cerrar]'); await pg.waitForTimeout(300);
  assert.match(await pg.$eval('#v-contratos', e => e.innerText), /usuario ana/);
  await pg.screenshot({ path: out + '/5-contratos.png' });
  // Página: sin listado, entra con usuario y contraseña.
  await pg.unroute('https://susana-ficticia.nodelico.com/**');
  await servir(ctx.aqHtmlPagina_(D, L, ctx.aqProps_(ss)));
  await pg.waitForSelector('#i-u');
  assert.strictEqual(await pg.isVisible('.sw'), false); assert.doesNotMatch(await pg.content(), /Av\. Ficticia|Palermo/);
  await pg.screenshot({ path: out + '/6-pagina-login.png' });
  await pg.fill('#i-u', usuario); await pg.fill('#i-p', 'mal'); await pg.click('#i-ok'); await pg.waitForFunction(() => document.querySelector('#i-err').textContent);
  await pg.fill('#i-p', clave); await pg.click('#i-ok'); await pg.waitForSelector('#i-salir');
  assert.match(await pg.$eval('#v-inq', e => e.innerText), /Hola, Ana/);
  await pg.screenshot({ path: out + '/7-pagina-inquilino.png' });
  await br.close();
  console.log('OK: propietario (panel y página)');
})().catch(e => { console.error(e); process.exit(1); });
