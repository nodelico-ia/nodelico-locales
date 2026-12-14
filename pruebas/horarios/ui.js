// Capturas de la pestaña Horarios en una copia simple del panel (datos ficticios): node pruebas/horarios/ui.js /carpeta
const { chromium } = require('playwright');
const { crear, libro } = require('../caja/mock');
const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/tmp/ho'; fs.mkdirSync(OUT, { recursive: true });
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor', 'Para qué sirve'], [['codigo_panel', '', 'DUENO12345', ''], ['nombre_local', '', 'Estudio Prueba', '']]),
  Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Comisión %']), [
    ['Carla', 'Corte y color', '', '10-19', '10-19', '10-19', '10-20', '10-15', '', 'TRUE', '40'],
    ['Nico', 'Barbería', '', '12-20', '12-20', '12-20', '12-21', '10-16', '', 'TRUE', '45'],
    ['Vale', 'Uñas, cejas y pestañas', '', '10-14, 16-19', '', '10-14, 16-19', '10-19', '10-15', '', 'TRUE', '40']]),
  Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], [['25/12/2026', 'Todos', '', '', 'Navidad: cerrado'], ['15/12/2026', 'Vale', '14:00', '19:00', 'Curso de capacitación']]),
  Turnos: H('T', ['ID', 'Fecha', 'Hora', 'Profesional', 'Estado'], []),
  Clases: H('Cl', ['Clase', 'Día', 'Hora', 'Duración (min)', 'Profesor/a', 'Cupo', 'Sala', 'Nivel', 'Precio', 'Descripción', 'Activa'], [
    ['Yoga suave', 'Lunes y miércoles', '18:00', '60', 'Inés', '12', '', 'Inicial', '8000', '', 'TRUE'], ['Pilates', 'Martes y jueves', '09:00', '50', 'Paz', '8', '', '', '9000', '', 'TRUE'], ['Cerámica', 'Sábado', '10:30', '120', 'Lola', '6', '', '', '', '', 'FALSE']]),
  Inscripciones: H('I', ['ID', 'Fecha', 'Hora', 'Clase', 'Estado'], []),
  Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Profesionales', 'Online', 'Disponible', 'Volver cada (días)', 'Ficha', 'Antes de venir', 'Cuidados después', 'Seña ($)', 'Consentimiento'], [
    ['Corte', 'Corte y peinado', 'Lavado, corte y brushing', '60', '18000', 'FALSE', 'Carla, Nico', 'TRUE', 'TRUE', '35', 'Corte', '', '', '', ''],
    ['Color', 'Color raíz', 'Retoque de raíz', '90', '32000', 'TRUE', 'Carla', 'TRUE', 'TRUE', '42', 'Color', '', '', '8000', 'Sí'],
    ['Uñas', 'Semipermanente', 'Manos', '60', '15000', 'FALSE', 'Vale', 'FALSE', 'TRUE', '21', 'Uñas', '', '', '', '']]),
  Packs: H('Pk', ['Pack', 'Servicio', 'Sesiones', 'Precio', 'Vence (días)', 'Descripción', 'Activo'], [['4 semis', 'Semipermanente', '4', '50000', '90', '', 'TRUE']]),
  Packs_Clientes: H('PC', ['Fecha', 'Pack', 'Nombre'], [])
});
const ctx = crear([R('pruebas/horarios/stubs.js'), R('apps-script/Clases.gs'), R('apps-script/Horarios.gs'), R('apps-script/Servicios_Panel.gs')], { S1: S }, {});
const L = { slug: 'prueba', api: 'https://api.prueba/exec' };
const D = () => { const cfg = {}; ctx.nlLeer_(S, 'Configuración').forEach(r => cfg[r.Clave] = r.Valor); return { cfg, cancha: false, profes: ctx.nlLeer_(S, 'Profesionales').map(p => ({ nombre: p.Profesional })) }; };
const css = ':root{--ink:#2B2622;--line:#E6DCCF;--mut:#8A7F75;--card:#fff;--bg:#FBF7F1}body{margin:0;font-family:system-ui,sans-serif;background:var(--bg);color:var(--ink)}.bar{background:var(--ink);color:#fff;padding:10px 16px}.tabs{display:flex;gap:6px;overflow-x:auto;margin-top:8px}.tabs button{background:none;border:0;color:#cbbfb3;font-weight:600;padding:8px 10px;white-space:nowrap}.tabs button.on{color:#fff;border-bottom:2px solid #fff}main{padding:16px;max-width:1100px;margin:0 auto}';
const turnos = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div class="bar"><b>Estudio Prueba</b><div class="tabs"><button class="on" data-tab="agenda">Agenda</button><button data-tab="numeros">Números</button><button data-tab="cj-equipo">Equipo</button><button data-tab="trabajos">Fotos</button></div></div>
<main><div id="agenda">Agenda del día</div><div id="numeros" style="display:none">Números</div><div id="mp-bar-cj">Barra MP</div><div id="cj-equipo" style="display:none">Equipo</div><div id="trabajos" style="display:none">Fotos</div></main>
<script>var BASE=['agenda','numeros','trabajos'];document.querySelectorAll('.tabs button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.tabs button').forEach(function(x){x.classList.toggle('on',x===b)});BASE.concat(['cj-equipo']).forEach(function(id){document.getElementById(id).style.display=id===b.dataset.tab?'':'none'})}});function alertar(t){console.log('ALERTA '+t)}</script>
${ctx.hoPanelUi_(D(), L, 'DUENO12345')}</body></html>`;
const clases = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}.wrap{padding:16px;max-width:1100px;margin:0 auto}.tabs{background:#fff;border-radius:12px;padding:4px;width:max-content}.tabs button{color:#8A7F75}.tabs button.on{background:var(--ink);color:#fff;border:0;border-radius:9px}</style></head><body><div class="bar"><b>Estudio Prueba · Clases</b></div>
<div class="wrap"><div class="tabs"><button class="on" data-t="clases">Clases</button><button data-t="alumnos">Alumnos</button></div><section id="v-clases">Clases de hoy</section><section id="v-alumnos" hidden>Alumnos</section></div>
<script>document.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){document.querySelectorAll('[data-t]').forEach(function(x){x.classList.toggle('on',x===b)});document.getElementById('v-clases').hidden=b.dataset.t!=='clases';document.getElementById('v-alumnos').hidden=b.dataset.t!=='alumnos'}})</script>
${ctx.hoPanelClases_(D(), L)}</body></html>`;
(async () => {
  const br = await chromium.launch();
  const errores = [];
  const pagina = async (html, vp) => {
    const p = await br.newPage({ viewport: vp, deviceScaleFactor: 1 });
    p.on('pageerror', e => errores.push(String(e)));
    await p.route('https://api.prueba/**', async rt => {
      const b = JSON.parse(rt.request().postData()); const r = ctx.hoManejar_({}, b, {}, S, D(), L, f => f(), { rol: 'Dueño', nombre: 'Dueño' });
      await rt.fulfill({ contentType: 'application/json', body: JSON.stringify(r ? r.resp : { ok: false }) });
    });
    await p.route('https://local.prueba/', rt => rt.fulfill({ contentType: 'text/html', body: html }));
    await p.goto('https://local.prueba/'); return p;
  };
  // Turnos, compu
  let p = await pagina(turnos, { width: 1280, height: 900 });
  await p.click('[data-tab="horarios"]'); await p.waitForSelector('.ho-card');
  await p.click('.ho-card[data-i="2"] .ho-cab');
  await p.screenshot({ path: OUT + '/1_horarios_compu.png', fullPage: true });
  // intervalo: 2 horas y valor a mano
  await p.selectOption('#ho-r-int-sel', '120'); await p.click('#ho-r-ok'); await p.waitForTimeout(400);
  if (String(D().cfg.turno_intervalo_min) !== '120') errores.push('intervalo 2 h no se guardó: ' + D().cfg.turno_intervalo_min);
  await p.selectOption('#ho-r-int-sel', 'otro'); await p.fill('#ho-r-turno_intervalo_min', '100');
  await p.locator('#ho-r-ok').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/7_intervalo_otro.png' });
  await p.click('#ho-r-ok'); await p.waitForTimeout(400);
  if (String(D().cfg.turno_intervalo_min) !== '100') errores.push('intervalo a mano no se guardó: ' + D().cfg.turno_intervalo_min);
  // editar Vale: sábado sin atender, sumar corte al viernes y guardar
  const vale = '.ho-card[data-i="2"]';
  await p.uncheck(vale + ' .ho-dia[data-d="5"] label input');
  await p.click(vale + ' .ho-dia[data-d="4"] [data-mas]');
  const t = await p.$$(vale + ' .ho-dia[data-d="4"] input[type=time]');
  await t[1].fill('13:00'); await t[2].fill('15:00'); await t[3].fill('20:00');
  await p.click(vale + ' [data-ok]'); await p.waitForTimeout(400);
  const vv = ctx.nlLeer_(S, 'Profesionales').find(r => r.Profesional === 'Vale');
  if (vv.Viernes !== '10-13, 15-20' || vv['Sábado'] !== '') throw new Error('no guardó ' + JSON.stringify(vv));
  // otra pestaña vuelve a la agenda
  await p.click('[data-tab="agenda"]');
  if (!(await p.isVisible('#agenda')) || await p.isVisible('#horarios-sec') || !(await p.isVisible('#mp-bar-cj'))) throw new Error('no vuelve a la agenda');
  await p.click('[data-tab="horarios"]'); await p.waitForSelector('.ho-card');
  await p.click('#ho-esp-n'); await p.uncheck('#ho-e-todo'); await p.selectOption('#ho-e-p', 'Nico');
  await p.fill('#ho-e-f', '2026-12-24'); await p.fill('#ho-e-m', 'Turno corto por Nochebuena');
  await p.screenshot({ path: OUT + '/2_dia_especial.png', fullPage: true });
  await p.click('#ho-e-ok'); await p.waitForTimeout(400);
  if (!ctx.nlLeer_(S, 'Fechas_Especiales').some(r => r.Motivo === 'Turno corto por Nochebuena' && r.Desde === '13:00')) throw new Error('no guardó especial');
  await p.click('#ho-nuevo'); await p.fill('.ho-nuevo input[data-k="nombre"]', 'Sofi Prueba'); await p.check('.ho-nuevo .ho-dia[data-d="0"] label input');
  await p.click('.ho-nuevo [data-ok]'); await p.waitForTimeout(400);
  if (!ctx.nlLeer_(S, 'Profesionales').some(r => r.Profesional === 'Sofi Prueba' && r.Lunes === '10-19')) throw new Error('no sumó');
  // Servicios
  await p.click('[data-tab="servicios"]'); await p.waitForSelector('.ho-card[data-s]');
  if (await p.isVisible('#horarios-sec')) throw new Error('horarios sigue visible');
  await p.click('.ho-card[data-s="1"] .ho-cab');
  await p.screenshot({ path: OUT + '/5_servicios.png', fullPage: true });
  await p.fill('.ho-card[data-s="1"] [data-k="precio"]', '34000');
  await p.click('.ho-card[data-s="1"] [data-pr] [data-v="Vale"]');
  await p.click('.ho-card[data-s="1"] [data-ok]'); await p.waitForTimeout(400);
  const cr = ctx.nlLeer_(S, 'Servicios').find(r => r.Servicio === 'Color raíz');
  if (cr.Precio !== '34000' || cr.Profesionales !== 'Carla, Vale' || cr.Consentimiento !== 'Sí') throw new Error('servicio ' + JSON.stringify(cr));
  await p.click('#sv-nuevo'); await p.fill('.ho-nuevo [data-k="nombre"]', 'Lifting de pestañas'); await p.fill('.ho-nuevo [data-k="precio"]', '22000');
  await p.click('.ho-nuevo [data-ok]'); await p.waitForTimeout(400);
  if (!ctx.nlLeer_(S, 'Servicios').some(r => r.Servicio === 'Lifting de pestañas' && r.Profesionales === 'Todos')) throw new Error('no sumó servicio');
  await p.click('#sv-pk-n'); await p.fill('#sv-pks .ho-nuevo [data-k="pack"]', '3 cortes'); await p.selectOption('#sv-pks .ho-nuevo [data-k="servicio"]', 'Corte y peinado'); await p.fill('#sv-pks .ho-nuevo [data-k="precio"]', '48000');
  await p.click('#sv-pks .ho-nuevo [data-ok]'); await p.waitForTimeout(400);
  if (!ctx.nlLeer_(S, 'Packs').some(r => r.Pack === '3 cortes')) throw new Error('no sumó pack');
  await p.click('[data-tab="agenda"]'); if (await p.isVisible('#servicios-sec') || !(await p.isVisible('#agenda'))) throw new Error('servicios no se oculta');
  await p.close();
  // Turnos, celular
  p = await pagina(turnos, { width: 390, height: 844 });
  await p.click('[data-tab="horarios"]'); await p.waitForSelector('.ho-card'); await p.click('.ho-card[data-i="0"] .ho-cab');
  await p.screenshot({ path: OUT + '/3_celular.png', fullPage: true });
  await p.click('[data-tab="servicios"]'); await p.waitForSelector('.ho-card[data-s]'); await p.click('.ho-card[data-s="0"] .ho-cab');
  await p.screenshot({ path: OUT + '/6_servicios_celular.png', fullPage: true });
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth); if (ancho > 392) throw new Error('scroll horizontal ' + ancho);
  await p.close();
  // Clases
  p = await pagina(clases, { width: 1280, height: 900 });
  await p.click('[data-t="horarios"]'); await p.waitForSelector('.ho-card[data-c]'); await p.click('.ho-card[data-c="0"] .ho-cab');
  await p.screenshot({ path: OUT + '/4_clases.png', fullPage: true });
  await p.click('.ho-card[data-c="0"] [data-dd="5"]'); await p.fill('.ho-card[data-c="0"] [data-k="cupo"]', '15'); await p.click('.ho-card[data-c="0"] [data-ok]'); await p.waitForTimeout(400);
  const y = ctx.nlLeer_(S, 'Clases').find(r => r.Clase === 'Yoga suave'); if (y['Día'] !== 'Lunes, miércoles y viernes' || y.Cupo !== '15') throw new Error('clase ' + JSON.stringify(y));
  await p.click('[data-t="alumnos"]'); if (!(await p.isVisible('#v-alumnos')) || await p.isVisible('#horarios-sec') || !(await p.isVisible('.tabs'))) throw new Error('tabs clases');
  await p.close();
  await br.close();
  if (errores.length) throw new Error(errores.join('\n'));
  console.log('UI OK →', OUT);
})().catch(e => { console.error(e); process.exit(1); });
