// Panel simple del propietario (AlquileresDuenio.gs) con la API simulada: node pruebas/alquileres/duenio.e2e.js
// Pestañas Propiedades/Cobros/Contratos/Reclamos, ficha por propiedad, fotos y videos de la entrega (video por partes),
// y la inmobiliaria sigue con el panel completo. Capturas en /tmp/alq-duenio.
const { crear, libro, fmt } = require('../caja/mock');
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), cr = require('crypto');
const out = process.env.OUT || '/tmp/alq-duenio'; fs.mkdirSync(out, { recursive: true });
const R = f => path.join(__dirname, '../..', f), H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), mes = hoy.slice(0, 7), dmy = i => i.split('-').reverse().join('/');
const mesMas = n => { const p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const PROP = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
const CON = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste', 'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas', 'Usuario portal', 'Clave portal'];
const COB = ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'];
function planilla(id) {
  return libro(id, {
    'Configuración': H('C', ['Clave', 'Opción', 'Valor'], []),
    Propiedades: H('P', PROP, [
      ['P01', 'Balcarce 234', '3° B', 'Balvanera', 'Departamento', '3', 'Susana Ficticia', '', 'Alquilada', '', '45000', 'Luminoso, al frente.', '', 'FALSE'],
      ['P02', 'Gorriti 1500', '', 'Palermo', 'PH', '2', 'Susana Ficticia', '', 'Disponible', '520000', '', '', '', 'FALSE']]),
    Contratos: H('K', CON, [['C01', 'P01', 'Lucía Ficticia', '5491100000621', 'lucia@ejemplo.test', '01/03/2026', '28/02/2029', '480000', '45000', 'ICL', '6', '', '10', '', '0', '480000', 'Vigente', 'abc123', '', 'lucia21', 'x:y']]),
    'Cobros alquiler': H('Co', COB, [
      ['A-C01-' + mesMas(-1), mesMas(-1), 'C01', 'Balcarce 234 3° B', 'Lucía Ficticia', '480000', '45000', '0', '525000', '10/' + mesMas(-1).slice(5) + '/' + mesMas(-1).slice(0, 4), 'Pagado', '525000', '08/' + mesMas(-1).slice(5) + '/' + mesMas(-1).slice(0, 4), 'Transferencia', 'R-00001', '', ''],
      ['A-C01-' + mes, mes, 'C01', 'Balcarce 234 3° B', 'Lucía Ficticia', '480000', '45000', '0', '525000', dmy(mes + '-28'), 'Pendiente', '', '', '', '', '', '']]),
    Reclamos: H('R', ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas'], [
      ['R-1', dmy(hoy) + ' 10:00', 'C01', 'Balcarce 234 3° B', 'Lucía Ficticia', '5491100000621', 'Plomería', 'Normal', 'Gotea la canilla de la cocina.', 'Nuevo', '', '', '', '']]),
    Gastos: H('G', ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado'], [['G-1', dmy(hoy), 'P01', 'Cambio de cuerito', '12000', 'Propietario', '']]),
    'Servicios propiedad': H('SV', ['ID', 'Propiedad', 'Servicio', 'Empresa', 'Número de cliente', 'Titular', 'Paga', 'Link', 'Activo'], [['SV1', 'P01', 'Luz', 'Edesur', '00123456', '', 'Inquilino', '', 'TRUE']]),
    'Pagos de servicios': H('PS', ['ID', 'Mes', 'Servicio', 'Propiedad', 'Estado', 'Monto', 'Comprobante', 'Fecha', 'Origen', 'Notas', 'Factura', 'Vence', 'Verificación'], []),
    Actas: H('A', ['ID', 'Fecha', 'Tipo', 'Contrato', 'Propiedad', 'Inquilino', 'Ambientes', 'Medidores', 'Llaves', 'Observaciones', 'Estado', 'Conformidad', 'Notas'], [])
  });
}
const ss = planilla('L1'), ssI = planilla('L2');
// Drive y la subida reanudable, simulados.
const archivos = {}, sesiones = {}; let nId = 0;
const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
function carpeta(nombre) {
  const hijas = {};
  const f = { nombre, getId: () => 'DIR-' + nombre, getFoldersByName: n => iter(hijas[n] ? [hijas[n]] : []), createFolder: n => (hijas[n] = carpeta(n)),
    createFile: bl => { const id = 'F' + (++nId); archivos[id] = { bytes: bl.bytes, mime: bl.mime, name: bl.name, dir: nombre, trashed: false }; return { getId: () => id, getName: () => bl.name }; } };
  return f;
}
const raiz = carpeta('Local Susana');
const Drive = { getFileById: id => ({ getParents: () => iter([raiz]), getBlob: () => ({ getBytes: () => archivos[id].bytes, getContentType: () => archivos[id].mime }), setTrashed: v => { archivos[id].trashed = v; }, setSharing: () => { archivos[id].publico = true; } }), getRootFolder: () => raiz, Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 } };
const fetchs = [];
function urlFetch(url, o) {
  o = o || {}; fetchs.push([(o.method || 'get').toUpperCase(), url.split('?')[0]]);
  const resp = (code, body, headers) => ({ getResponseCode: () => code, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body || {}), getAllHeaders: () => headers || {}, getContent: () => body });
  if (/upload\/drive\/v3\/files\?uploadType=resumable/.test(url)) {
    const m = JSON.parse(o.payload), s = 'https://up.test/s' + (++nId); sesiones[s] = { meta: m, size: +o.headers['X-Upload-Content-Length'], buf: [] };
    assert.strictEqual(o.headers['X-Upload-Content-Type'], m.mimeType); return resp(200, '', { Location: s });
  }
  if (sesiones[url]) {
    const S = sesiones[url], m = o.headers['Content-Range'].match(/bytes (\d+)-(\d+)\/(\d+)/);
    assert.strictEqual(+m[1], S.buf.length, 'las partes llegan en orden'); assert.strictEqual(+m[3], S.size);
    for (let i = 0; i < o.payload.length; i++) S.buf.push(o.payload[i]);
    if (S.buf.length < S.size) return resp(308, '', { Range: 'bytes=0-' + (S.buf.length - 1) });
    const id = 'F' + (++nId); archivos[id] = { bytes: S.buf, mime: S.meta.mimeType, name: S.meta.name, dir: S.meta.parents[0], trashed: false }; return resp(200, { id });
  }
  const g = url.match(/drive\/v3\/files\/([^?]+)\?alt=media/);
  if (g) { const a = archivos[decodeURIComponent(g[1])], r = o.headers.Range.match(/bytes=(\d+)-(\d+)/), d = +r[1], h = Math.min(+r[2], a.bytes.length - 1);
    return resp(206, a.bytes.slice(d, h + 1), { 'Content-Range': 'bytes ' + d + '-' + h + '/' + a.bytes.length, 'Content-Type': a.mime }); }
  return resp(200, { results: [] });
}
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Alquileres.gs'), R('apps-script/AlquileresPlus.gs'), R('apps-script/AlquileresDuenio.gs')], { L1: ss, L2: ssI }, {});
Object.assign(ctx, {
  tuWa_: v => String(v || '').replace(/\D/g, ''), tuPlata_: n => '$' + n, tuCodigo_: s => 'h' + cr.createHash('md5').update(s).digest('hex').slice(0, 10),
  tuE_: s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), tuJ_: o => JSON.stringify(o).replace(/</g, '\\u003c'),
  nlAvisar_: () => {}, nlLinkLocal_: (a, s) => 'https://' + s + '.nodelico.com/', nlProp_: () => '', plDe_: s => ({ plan: s === 'susana-ficticia' ? 'aq0' : 'aq1', servicios: [] }),
  TU_MES: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  DriveApp: Drive, UrlFetchApp: { fetch: urlFetch }, mpConectado_: () => false
});
Object.assign(ctx.ScriptApp, { getOAuthToken: () => 'TOKEN' });
Object.assign(ctx.Utilities, { DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, computeDigest: (a, s) => [...cr.createHash('sha256').update(String(s)).digest()],
  base64Decode: s => Array.from(Buffer.from(s, 'base64')), base64Encode: a => Buffer.from(a).toString('base64'), newBlob: (bytes, mime, name) => ({ bytes, mime, name }) });
const cfg = n => ({ nombre_local: n, tipo_negocio: 'Administración de alquileres', whatsapp_local: '5491100000700', aq_comision: '0', codigo_panel: 'k1', responsable: n });
const Dd = { cfg: cfg('Susana Ficticia'), servicios: [] }, Di = { cfg: Object.assign(cfg('Inmobiliaria Ficticia'), { aq_modo: 'Inmobiliaria' }), servicios: [] };
const Td = { slug: 'susana-ficticia' }, Ti = { slug: 'inmo-ficticia' };
const Ld = { slug: 'susana-ficticia', api: 'https://api.test/d', pub: 'https://local.nodelico.com/', panel: 'https://local.nodelico.com/panel.html' }, Li = Object.assign({}, Ld, { slug: 'inmo-ficticia', api: 'https://api.test/i' });
const run = (b, inmo) => inmo ? ctx.aqManejar_({}, b, Ti, ssI, Di, Li, f => f()) : ctx.aqManejar_({}, b, Td, ss, Dd, Ld, f => f());
const filas = () => ctx.dnEvidencias_(ss);
assert(!/=>|\blet\b|\bconst\b|`/.test(ctx.dnPanelJs_.toString()), 'el código del navegador va en ES5');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 900 } });
  pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
  await pg.route('https://fonts.**', r => r.abort()); await pg.route('https://cdn.sheetjs.com/**', r => r.abort());
  await pg.route('https://api.test/**', async r => { const b = JSON.parse(r.request().postData() || '{}'); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(run(b, /\/i$/.test(r.request().url())).resp) }); });
  const servir = async (html, host) => { await pg.unroute('https://*.nodelico.com/**').catch(() => {}); await pg.route('https://*.nodelico.com/**', r => r.fulfill({ contentType: 'text/html', body: html })); await pg.goto('https://' + host + '.nodelico.com/'); };
  const foto = async n => { await pg.screenshot({ path: out + '/' + n + '.png' }); };

  // 1. Propietario: 4 pestañas en orden, Propiedades primero.
  await servir(ctx.aqHtmlPanel_(Dd, Ld), 'susana-ficticia');
  await pg.waitForSelector('#v-props .f.prp.abre');
  assert.deepStrictEqual(await pg.$$eval('#tabs button', b => b.map(x => x.textContent.replace(/\d+$/, ''))), ['Propiedades', 'Cobros', 'Contratos', 'Reclamos']);
  assert.match(await pg.$eval('#kpis', e => e.innerText), /Cobrado en .*Falta cobrar.*Vencidos.*Reclamos abiertos/s);
  assert.match(await pg.$eval('#kpis', e => e.innerText), /1 propiedad disponible/);
  assert.strictEqual(await pg.$('#b-gasto'), null, 'el gasto va en la ficha'); assert.strictEqual(await pg.$('#ap-imp'), null);
  await foto('01-propiedades');
  // 2. Ficha: se abre tocando la fila.
  await pg.click('#v-props .f.prp.abre >> text=Balcarce 234'); await pg.waitForSelector('#fi-tabs');
  assert.deepStrictEqual(await pg.$$eval('#fi-tabs button', b => b.map(x => x.childNodes[0].textContent)), ['Resumen', 'Contrato', 'Pagos', 'Servicios', 'Reclamos', 'Gastos', 'Fotos y videos']);
  const res = await pg.$eval('#fi-c', e => e.innerText);
  assert.match(res, /Lucía Ficticia/); assert.match(res, /\$525\.000/, 'falta cobrar el mes'); assert.match(res, /1 sin pagar/);
  await foto('02-ficha-resumen');
  for (const [t, n, re] of [['contrato', '03-ficha-contrato', /lucia21/], ['pagos', '04-ficha-pagos', /R-00001|Recibo/], ['servicios', '05-ficha-servicios', /Edesur/], ['reclamos', '06-ficha-reclamos', /canilla/], ['gastos', '07-ficha-gastos', /cuerito/]]) {
    await pg.click('#fi-tabs [data-ft="' + t + '"]'); await pg.waitForTimeout(150);
    assert.match(await pg.$eval('#fi-c', e => e.innerText), re, t); await foto(n);
  }
  // Cambiar el alquiler a mano desde la ficha (arreglo de palabra).
  await pg.click('#fi-tabs [data-ft="contrato"]'); await pg.click('#fi-pr'); await pg.waitForSelector('#pr-a');
  await pg.fill('#pr-a', '640000'); await pg.fill('#pr-m', 'Arreglo de palabra'); await pg.click('#pr-aj >> xpath=ancestor::details >> summary');
  await foto('16-cambiar-alquiler');
  await pg.click('#pr-ok'); await pg.waitForSelector('#hoja-c >> text=Alquiler actualizado');
  assert.match(await pg.$eval('#hoja-c', e => e.innerText), /\$\s?640\.000/); await foto('17-alquiler-actualizado');
  await pg.click('#hoja [data-cerrar]'); await pg.waitForTimeout(600);
  assert.match(await pg.$eval('#fi-c', e => e.innerText), /640\.000[\s\S]*cambio a mano/i, 'la ficha muestra el monto nuevo y el historial');
  await foto('18-contrato-con-historial');
  await pg.click('#fi-tabs [data-ft="resumen"]'); await pg.waitForSelector('#fi-c [data-pr]');
  // Registrar pago desde la ficha → recibo.
  await pg.click('#fi-tabs [data-ft="pagos"]'); await pg.click('[data-pg="A-C01-' + mes + '"]'); await pg.waitForSelector('#p-ok');
  await pg.click('#p-ok'); await pg.waitForSelector('#r-imp'); assert.match(await pg.$eval('#hoja-c', e => e.innerText), /Recibo R-00002/);
  await pg.click('#hoja [data-cerrar]'); await pg.waitForTimeout(300);
  assert.match(await pg.$eval('#fi-c', e => e.innerText), /No hay deudas/);
  // 3. Fotos y videos: una foto y un video de 9 MB (2 partes).
  await pg.click('#fi-tabs [data-ft="fotos"]'); await pg.waitForSelector('#ev-f', { state: 'attached' });
  await foto('08-fotos-vacio');
  const png = await pg.screenshot({ clip: { x: 0, y: 0, width: 640, height: 480 } });
  await pg.setInputFiles('#ev-f', { name: 'living.png', mimeType: 'image/png', buffer: png });
  await pg.waitForFunction(() => /Listo/.test(document.querySelector('#ev-prog') ? document.querySelector('#ev-prog').textContent : '') || document.querySelectorAll('[data-ev]').length > 0, null, { timeout: 15000 });
  await pg.waitForSelector('[data-ev]');
  assert.strictEqual(filas().length, 1); assert.strictEqual(filas()[0].tipo, 'Foto'); assert.strictEqual(filas()[0].con, 'C01'); assert(filas()[0].mini, 'guarda miniatura');
  const video = Buffer.alloc(9 * 1024 * 1024 + 12345); cr.randomFillSync(video);
  await pg.setInputFiles('#ev-v', { name: 'cocina.mp4', mimeType: 'video/mp4', buffer: video });
  await pg.waitForFunction(() => document.querySelectorAll('[data-ev]').length === 2, null, { timeout: 30000 });
  const ev = filas().find(x => x.tipo === 'Video'); assert(ev, 'se registró el video');
  const guardado = archivos[ev.archivo]; assert.strictEqual(guardado.bytes.length, video.length); assert(Buffer.from(guardado.bytes).equals(video), 'el video llega entero');
  assert.strictEqual(fetchs.filter(f => f[0] === 'PUT').length, 2, 'dos partes'); assert(/Fotos y videos de entrega|P01/.test(guardado.dir));
  await foto('09-fotos-con-archivos');
  // Ver el video: se baja por partes y queda en un <video>.
  await pg.click('[data-ev="' + ev.id + '"]'); await pg.waitForSelector('#ev-ver video', { timeout: 20000 });
  assert.match(await pg.$eval('#ev-ver video', v => v.src), /^blob:/);
  assert.strictEqual(fetchs.filter(f => f[0] === 'GET' && /drive\/v3\/files\//.test(f[1])).length, 2, 'dos partes al ver');
  await foto('10-ver-video');
  await pg.click('#ev-q'); await pg.click('#ev-q'); await pg.waitForFunction(() => !document.querySelector('#hoja').classList.contains('on'));
  await pg.waitForFunction(() => document.querySelectorAll('[data-ev]').length === 1); assert(archivos[ev.archivo].trashed, 'va a la papelera');
  // Video para mostrar la propiedad: queda con link para compartir (la evidencia de la entrega sigue privada).
  const vid2 = Buffer.alloc(300 * 1024); cr.randomFillSync(vid2);
  await pg.setInputFiles('#ev-pv', { name: 'recorrido.mp4', mimeType: 'video/mp4', buffer: vid2 });
  await pg.waitForFunction(() => document.querySelectorAll('[data-ev]').length === 2, null, { timeout: 30000 });
  const pv = filas().find(x => x.uso === 'Publicación'); assert(pv && pv.tipo === 'Video', 'video de la propiedad'); assert(archivos[pv.archivo].publico, 'con link');
  assert(!archivos[filas().find(x => x.uso === 'Entrega').archivo].publico, 'la entrega sigue privada');
  await foto('09b-video-propiedad'); await pg.click('[data-ev="' + pv.id + '"]'); await pg.waitForSelector('#ev-lk');
  assert.match(await pg.$eval('#hoja-c', e => e.innerHTML), /drive\.google\.com%2Ffile%2Fd%2F/); await foto('09c-video-compartir'); await pg.click('#hoja [data-cerrar]');
  // 4. Contrato nuevo en la otra propiedad → botón de fotos y videos de la entrega.
  await pg.click('[data-volver]'); await pg.waitForSelector('#v-props .f.prp.abre');
  await pg.click('#v-props .f.prp.abre >> text=Gorriti 1500'); await pg.waitForSelector('#fi-nc');
  await pg.click('#fi-nc'); await pg.waitForSelector('#n-i');
  assert.strictEqual(await pg.$eval('#n-p', s => s.value), 'P02', 'viene elegida la propiedad');
  await pg.fill('#n-i', 'Pedro Ficticio'); await pg.fill('#n-w', '11 0000 0632'); await pg.fill('#n-ini', hoy); await pg.fill('#n-fin', (+hoy.slice(0, 4) + 3) + hoy.slice(4)); await pg.fill('#n-a', '520000');
  await pg.click('#n-ok'); await pg.waitForSelector('#x-ev');
  await foto('11-contrato-guardado-boton-fotos');
  await pg.click('#x-ev'); await pg.waitForSelector('#ev-f', { state: 'attached' });
  assert.match(await pg.$eval('.fi-cab h2', e => e.textContent), /Gorriti/); assert.strictEqual(await pg.$eval('#fi-tabs .on', e => e.dataset.ft), 'fotos');
  // Las otras pestañas del panel siguen andando.
  await pg.click('#tabs [data-t="cobros"]'); await pg.waitForSelector('#v-cobros .f.cob'); await foto('12-cobros');
  await pg.click('#tabs [data-t="props"]'); await pg.waitForSelector('#v-props .f.prp.abre');
  // El servidor no deja usar la ficha a una inmobiliaria.
  assert(!run({ accion: 'panel_aq_ficha', prop: 'P01' }, true).resp.ok);
  // En el celular.
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.click('#v-props .f.prp.abre >> text=Balcarce 234'); await pg.waitForSelector('#fi-tabs'); await pg.waitForTimeout(300);
  await foto('14-celular-ficha'); await pg.click('#fi-tabs [data-ft="fotos"]'); await pg.waitForTimeout(200); await foto('15-celular-fotos');
  await pg.setViewportSize({ width: 1280, height: 900 });
  // 5. Inmobiliaria: el panel completo de siempre.
  await servir(ctx.aqHtmlPanel_(Di, Li), 'inmo-ficticia');
  await pg.waitForSelector('#v-cobros .f, #v-cobros .vacio');
  assert.deepStrictEqual(await pg.$$eval('#tabs button', b => b.map(x => x.textContent.replace(/\d+$/, ''))), ['Cobros', 'Contratos', 'Propiedades', 'Reclamos', 'Servicios', 'Liquidaciones', 'Actas', 'Propietarios', 'Facturas']);
  await pg.click('#tabs [data-t="props"]'); await pg.waitForSelector('#b-gasto');
  assert.strictEqual(await pg.$('[data-fi]'), null, 'sin ficha'); await foto('13-inmobiliaria-igual');
  await br.close();
  if (process.exitCode) throw new Error('hubo errores de JS');
  console.log('OK: panel del propietario (ficha, fotos y videos) e inmobiliaria sin cambios');
})().catch(e => { console.error(e); process.exit(1); });
