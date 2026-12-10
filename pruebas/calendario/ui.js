// Capturas de "cada persona con sus turnos en su Google Calendar" (datos ficticios): node pruebas/calendario/ui.js /carpeta
const { chromium } = require('playwright');
const { crear, libro } = require('../caja/mock');
const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/tmp/gc'; fs.mkdirSync(OUT, { recursive: true });
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['codigo_panel', '', 'DUENO12345'], ['nombre_local', '', 'Salvia Prueba']]),
  Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Mail']), [
    ['Carla', 'Uñas', '', '10-19', '10-19', '10-19', '10-20', '10-15', '', 'TRUE', 'carla.prueba@gmail.com'],
    ['Nico', 'Cejas y pestañas', '', '12-20', '12-20', '12-20', '12-21', '10-16', '', 'TRUE', 'nico.prueba@gmail.com'],
    ['Vale', 'Masajes', '', '10-14, 16-19', '', '10-14, 16-19', '10-19', '10-15', '', 'TRUE', '']]),
  Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], []),
  Turnos: H('T', ['ID', 'Fecha', 'Hora', 'Profesional', 'Estado'], [])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Horarios.gs'), R('apps-script/Calendario.gs')], { S1: S }, {});
const equipo = [{ nombre: 'Carla', mail: 'carla.prueba@gmail.com', listo: true, n: 14, error: '' }, { nombre: 'Nico', mail: 'nico.prueba@gmail.com', listo: false, n: 0, error: '' }, { nombre: 'Vale', mail: '', listo: false, n: 0, error: '' }];
ctx.gcPanelTurnos_ = b => {
  if (b.op === 'profe') { const p = equipo.find(x => x.nombre === b.nombre); p.mail = b.email; p.listo = !!b.email; p.n = b.email ? 6 : 0; }
  return { ok: true, mails: ['duena.prueba@gmail.com'], n: 31, cuando: Date.now() - 3 * 60000, link: '#', equipo };
};
const L = { slug: 'prueba', api: 'https://api.prueba/exec' };
const D = () => { const cfg = {}; ctx.nlLeer_(S, 'Configuración').forEach(r => cfg[r.Clave] = r.Valor); return { cfg, cancha: false, profes: ctx.nlLeer_(S, 'Profesionales').map(p => ({ nombre: p.Profesional })) }; };
const css = ':root{--ink:#2B2622;--line:#E6DCCF;--mut:#6F655C;--card:#fff;--bg:#FBF7F1}body{margin:0;font-family:system-ui,sans-serif;background:var(--bg);color:var(--ink)}.bar{background:var(--ink);color:#fff;padding:10px 16px}.tabs{display:flex;gap:6px;overflow-x:auto;margin-top:8px}.tabs button{background:none;border:0;color:#cbbfb3;font-weight:600;padding:8px 10px;white-space:nowrap}.tabs button.on{color:#fff;border-bottom:2px solid #fff}main{padding:16px;max-width:1100px;margin:0 auto}';
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div class="bar"><b>Salvia Prueba</b><div class="tabs"><button class="on" data-tab="agenda">Agenda</button></div></div>
<main><div id="agenda">Agenda del día</div></main><script>var BASE=['agenda'];function alertar(t){console.log('ALERTA '+t)}</script>
${ctx.hoPanelUi_(D(), L, 'DUENO12345')}</body></html>`;
(async () => {
  const br = await chromium.launch(), errores = [];
  const pagina = async vp => {
    const p = await br.newPage({ viewport: vp, deviceScaleFactor: 2 });
    p.on('pageerror', e => errores.push(String(e)));
    await p.route('https://api.prueba/**', async rt => {
      const b = JSON.parse(rt.request().postData()); const r = ctx.hoManejar_({}, b, {}, S, D(), L, f => f(), { rol: 'Dueño', nombre: 'Dueño' });
      await rt.fulfill({ contentType: 'application/json', body: JSON.stringify(r ? r.resp : { ok: false }) });
    });
    await p.route('https://local.prueba/', rt => rt.fulfill({ contentType: 'text/html', body: html }));
    await p.goto('https://local.prueba/'); return p;
  };
  let p = await pagina({ width: 1100, height: 900 });
  await p.click('[data-tab="calendario"]'); await p.waitForSelector('#gc-eq');
  await p.screenshot({ path: OUT + '/1_calendario_equipo.png', fullPage: true });
  await p.fill('#gc-eq .gc-p[data-i="2"] input', 'vale.prueba@gmail.com'); await p.click('#gc-eq .gc-p[data-i="2"] button'); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/2_vale_conectada.png', fullPage: true });
  await p.click('[data-tab="horarios"]'); await p.waitForSelector('.ho-card'); await p.click('.ho-card[data-i="0"] .ho-cab');
  await p.screenshot({ path: OUT + '/3_horarios_mail.png', fullPage: false });
  p = await pagina({ width: 390, height: 844 });
  await p.click('[data-tab="calendario"]'); await p.waitForSelector('#gc-eq');
  await p.screenshot({ path: OUT + '/4_celular.png', fullPage: true });
  await br.close();
  if (errores.length) { console.log('ERRORES', errores); process.exit(1); }
  console.log('capturas en ' + OUT);
})();
