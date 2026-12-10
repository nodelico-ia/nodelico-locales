// Prueba de velocidad de panel, Mis clientes e Invitar con Google simulado lento (1,5 s por pedido).
// Uso: node pruebas/velocidad/ui.js  (sirve el repo en localhost porque Cache Storage no anda en file://)
const { chromium } = require('playwright'), path = require('path'), http = require('http'), fs = require('fs'), assert = require('assert');
const raiz = path.resolve(__dirname, '../..');
const srv = http.createServer((q, r) => {
  const f = path.join(raiz, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.css') ? 'text/css' : 'application/javascript' }); fs.createReadStream(f).pipe(r);
});
const LENTO = 1500, espera = ms => new Promise(r => setTimeout(r, ms));
let VERSION_DATOS = 1, pedidosGoogle = [];
// Pantalla de un panel de turnos (como la de Apps Script): cargar() global que pide panel_agenda.
const panelTurnos = k => '<!doctype html><html><head><title>Panel</title></head><body><h1 id="ok">Panel Bruma</h1><div id="agenda">…</div>' +
  '<script>var D={slug:"bruma",k:"' + k + '",api:"https://script.google.com/macros/s/X/exec"};window.CARGAS=0;' +
  'function api(b){b.slug=D.slug;b.k=D.k;return fetch(D.api,{method:"POST",body:JSON.stringify(b)}).then(function(r){return r.json()})}' +
  'function cargar(){CARGAS++;api({accion:"panel_agenda",fecha:""}).then(function(r){document.getElementById("agenda").textContent="turnos v"+r.v})}cargar();</script>' + 'x'.repeat(6000) + '</body></html>';
const panelAlq = k => '<!doctype html><html><head><title>Panel</title></head><body><h1 id="ok">Panel Alquileres</h1><div id="agenda">…</div>' +
  '<script>(function(){var D={slug:"alq",k:"' + k + '",api:"https://script.google.com/macros/s/X/exec"};' +
  'function api(b){b.slug=D.slug;b.k=D.k;return fetch(D.api,{method:"POST",body:JSON.stringify(b)}).then(function(r){return r.json()})}' +
  'api({accion:"panel_aq_todo",mes:"2026-12"}).then(function(r){document.getElementById("agenda").textContent="alq v"+r.v})})();</script>' + 'x'.repeat(6000) + '</body></html>';
const pedidosBorde = [];
const CAT = { planes: [{ k: 'n2', n: 'Nivel 2', precio: 160000, servicios: ['bot'] }], servicios: [{ k: 'bot', n: 'Bot', d: 'WhatsApp' }] };

(async () => {
  await new Promise(r => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 1000, height: 900 } });
  cx.on('page', p => p.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; }));
  await cx.route('https://fonts.**', r => r.abort());
  await cx.route('https://rapido.nodelico.com/**', async r => {
    const u = new URL(r.request().url()), q = u.searchParams;
    if (u.pathname === '/_n/panel') return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ html: q.get('l') === 'alq' ? panelAlq(q.get('k')) : panelTurnos(q.get('k')) }) });
    if (u.pathname === '/_n/api' && r.request().method() === 'POST') { // lecturas por el motor de Cloudflare (rápidas)
      const q2 = JSON.parse(r.request().postData() || '{}'); pedidosBorde.push(q2.accion); await espera(300);
      if (q2.accion === 'panel_agenda' || q2.accion === 'panel_aq_todo') return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, v: VERSION_DATOS }) });
    }
    r.fulfill({ status: 404, body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await cx.route('https://script.google.com/**', async r => {
    const req = r.request(), u = new URL(req.url()), q = req.method() === 'POST' ? JSON.parse(req.postData() || '{}') : Object.fromEntries(u.searchParams);
    pedidosGoogle.push(q.accion || q.vista || q.alta); await espera(LENTO);
    let o = { ok: true };
    if (q.vista) o = { html: q.l === 'alq' ? panelAlq(q.k) : panelTurnos(q.k) };
    else if (q.accion === 'panel_agenda' || q.accion === 'panel_aq_todo') o = { ok: true, v: VERSION_DATOS };
    else if (q.accion === 'plan_ver') o = { ok: true, plan: '', servicios: null };
    else if (q.accion === 'ad_lista') o = { ok: true, catalogo: CAT, pub: 'https://local.nodelico.com/', locales: [{ slug: 'bruma', nombre: 'Estudio Bruma Ficticio', rubro: 'Turnos', tipo: 'Peluquería', activo: true, demo: false, plan: 'n2', servicios: ['bot'], abono: 160000, pagina: 'https://bruma.nodelico.com/', planilla: '' }], resumen: { clientes: 1, activos: 1, pausados: 0, demos: 0, sin_plan: 0, abono: 160000, bot_real: 0, invitaciones_sin_usar: 0, por_plan: { n2: 1 } } };
    else if (q.accion === 'ad_detalle') o = { ok: true, panel: base + 'panel.html?l=' + q.slug + '&k=K1' };
    else if (q.accion === 'pl_lista') o = { ok: true, catalogo: CAT, locales: [], invitaciones: [] };
    else if (q.accion === 'alta_lista') o = { ok: true, invitaciones: [{ codigo: 'c1', para: 'Pelu Ficticia', creada: '09/12/2026', usada: '', slug: '' }], locales: [{ slug: 'bruma', nombre: 'Estudio Bruma Ficticio', rubro: 'Turnos', alta: '01/12/2026', activo: 'Sí' }], pub: 'https://local.nodelico.com/' };
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  });
  const medir = async (pg, url, sel, txt) => {
    const t0 = Date.now(); await pg.goto(url);
    await pg.waitForFunction(([s, t]) => { const e = document.querySelector(s); return e && (!t || e.textContent.includes(t)); }, [sel, txt], { timeout: 10000 });
    return Date.now() - t0;
  };
  const res = {};
  // ── Panel de turnos ──
  let pg = await cx.newPage();
  res.panel1 = await medir(pg, base + 'panel.html?l=bruma&k=K1', '#ok');
  res.panel1Datos = res.panel1 + await (async () => { const t = Date.now(); await pg.waitForFunction(() => /turnos v1/.test(document.getElementById('agenda').textContent)); return Date.now() - t; })();
  assert(res.panel1 < 800, 'equipo nuevo: el panel sale de Cloudflare sin esperar a Google (' + res.panel1 + ' ms)');
  assert(res.panel1Datos < 800 && pedidosBorde.includes('panel_agenda'), 'equipo nuevo: los datos salen de Cloudflare (' + res.panel1Datos + ' ms)');
  await espera(LENTO + 500); // llega la pantalla de Google (igual) y se guarda
  pg = await cx.newPage();
  res.panel2 = await medir(pg, base + 'panel.html?l=bruma&k=K1', '#agenda', 'turnos v1');
  assert(res.panel2 < 600, 'segunda vez: pantalla y datos al instante (' + res.panel2 + ' ms)');
  await espera(LENTO + 800); VERSION_DATOS = 2;
  pg = await cx.newPage();
  res.panel3 = await medir(pg, base + 'panel.html?l=bruma&k=K1', '#agenda', 'turnos v');
  const txt3 = await pg.textContent('#agenda');
  await pg.waitForFunction(() => /turnos v2/.test(document.getElementById('agenda').textContent), null, { timeout: 6000 });
  res.panel3Cargas = await pg.evaluate(() => window.CARGAS);
  assert(/v1/.test(txt3), 'muestra lo guardado al instante');
  console.log('OK panel de turnos: al instante y se redibuja solo con lo nuevo (cargas: ' + res.panel3Cargas + ')');
  // ── Panel sin redibujo (alquileres): recarga una vez si no se tocó nada ──
  VERSION_DATOS = 1; pg = await cx.newPage();
  await medir(pg, base + 'panel.html?l=alq&k=K2', '#agenda', 'alq v1'); await espera(LENTO + 500);
  VERSION_DATOS = 5; pg = await cx.newPage(); await espera(100);
  res.alq2 = await medir(pg, base + 'panel.html?l=alq&k=K2', '#agenda', 'alq v1');
  await pg.waitForFunction(() => /alq v5/.test(document.getElementById('agenda').textContent), null, { timeout: 8000 });
  console.log('OK panel de alquileres: abre al instante (' + res.alq2 + ' ms) y se pone al día solo');
  // ── Mis clientes ──
  pg = await cx.newPage();
  res.admin1 = await medir(pg, base + 'admin.html?k=ADMIN', '#lista', 'Bruma');
  await espera(LENTO * 2 + 800); // precarga los links del local y calienta su panel
  pg = await cx.newPage();
  res.admin2 = await medir(pg, base + 'admin.html', '#lista', 'Bruma');
  assert(res.admin2 < 600, 'Mis clientes la segunda vez al instante (' + res.admin2 + ' ms)');
  const det = await pg.evaluate(() => JSON.parse(localStorage.getItem('nl_admin_det') || '{}'));
  assert(det.bruma && det.bruma.panel, 'los links del panel quedan guardados para abrirlo sin esperar');
  console.log('OK Mis clientes');
  // ── Invitar ──
  pg = await cx.newPage();
  res.inv1 = await medir(pg, base + 'invitar.html?k=ADMIN', '#invs', 'Pelu Ficticia');
  pg = await cx.newPage();
  res.inv2 = await medir(pg, base + 'invitar.html?k=ADMIN', '#invs', 'Pelu Ficticia');
  assert(res.inv2 < 600, 'Invitar la segunda vez al instante (' + res.inv2 + ' ms)');
  assert(await pg.$('#planNuevo [data-p]'), 'el selector de plan aparece sin esperar');
  console.log('OK Invitar');
  console.log(JSON.stringify(res));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
