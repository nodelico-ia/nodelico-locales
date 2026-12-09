// Prueba del botón Sucursal del panel (Nivel 2 y 3) con la API simulada.
// Correr: node pruebas/planes/sucursales.js (deja capturas en /tmp/planes)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), http = require('http');
const out = process.env.OUT || '/tmp/planes'; fs.mkdirSync(out, { recursive: true });
const raiz = path.resolve(__dirname, '../..');
const srv = http.createServer((q, r) => {
  const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': /\.html$/.test(f) ? 'text/html; charset=utf-8' : /\.js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
function falla(m) { throw new Error(m); }
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srv.address().port + '/panel.html';
  const b = await chromium.launch();
  async function probar(plan, nombre) {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 } }), pg = await ctx.newPage();
    await pg.route('https://script.google.com/**', async r => {
      const req = r.request();
      let o;
      if (req.method() === 'POST') o = { ok: true, plan, servicios: ['bot', 'asistente', 'facturacion'] };
      else { const l = new URL(req.url()).searchParams.get('l'); o = { html: '<!doctype html><html><body><h1 id="local">Panel ' + l + '</h1></body></html>' }; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
    });
    await pg.route('https://fonts.**', r => r.abort());
    await pg.goto(base + '?l=estudio-bruma&k=AAA');
    await pg.waitForSelector('#local');
    await pg.waitForTimeout(400);
    const visible = await pg.isVisible('#nl-suc');
    return { ctx, pg, visible };
  }
  // Nivel 1: sin botón.
  let t = await probar('n1');
  if (t.visible) falla('N1 no debería ver Sucursal');
  await t.ctx.close();
  // Nivel 2: botón, sumar otra sucursal y cambiar.
  t = await probar('n2'); const pg = t.pg;
  if (!t.visible) falla('N2 debería ver Sucursal');
  await pg.click('#nl-suc');
  await pg.fill('#nl-suc-link', 'https://ejemplo.com/panel.html?l=x');
  await pg.click('#nl-suc-sumar');
  if (!/no parece/.test(await pg.textContent('#nl-suc-err'))) falla('acepta link ajeno');
  await pg.fill('#nl-suc-link', 'https://bruma-palermo.nodelico.com/panel.html?k=BBB');
  await pg.fill('#nl-suc-nom', 'Palermo');
  await pg.click('#nl-suc-sumar');
  await pg.waitForSelector('text=Palermo');
  await pg.screenshot({ path: out + '/sucursales.png' });
  await pg.click('text=Palermo');
  await pg.waitForFunction(() => document.getElementById('local') && /bruma-palermo/.test(document.getElementById('local').textContent));
  const u = new URL(pg.url()); if (u.searchParams.get('l') !== 'bruma-palermo' || u.searchParams.get('k') !== 'BBB') falla('URL ' + pg.url());
  // Desde la otra sucursal se vuelve a la primera.
  await pg.waitForSelector('#nl-suc', { state: 'visible' });
  await pg.click('#nl-suc');
  await pg.click('.nl-suc-ir:not(.es)');
  await pg.waitForFunction(() => /estudio-bruma/.test((document.getElementById('local') || {}).textContent || ''));
  if (new URL(pg.url()).searchParams.get('k') !== 'AAA') falla('perdió el código de la primera');
  console.log('SUCURSALES OK');
  await t.ctx.close(); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
