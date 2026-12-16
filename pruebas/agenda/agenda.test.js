// Agenda por día / semana / mes (Agenda_Vistas.gs) con datos ficticios: backend + capturas en compu y celular.
// Uso: GS=/carpeta/con/los/.gs (con ganchos aplicados) node pruebas/agenda/agenda.test.js /carpeta/capturas
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '/tmp/agenda'; fs.mkdirSync(OUT, { recursive: true });
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const mov = (iso, n) => { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); };
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const nombres = ['Lucía Demo', 'Ana Prueba', 'Sofía Ficticia', 'Carla Test', 'Mora Ejemplo', 'Juli Demo', 'Paula Prueba', 'Vicky Test'];
const servs = [['Láser definitiva · Pierna entera', 45, 34000], ['Cera sistema español · Rostro completo', 20, 9000], ['Láser · Axilas', 15, 12000], ['Cera · Piernas completas', 40, 16000]];
const filas = []; let id = 0;
for (let d = -20; d <= 40; d++) {
  const iso = mov(hoy, d), u = new Date(iso + 'T12:00:00Z').getUTCDay(); if (u === 0) continue;
  const n = (Math.abs(d * 7 + 3) % 5) + (u === 5 || u === 6 ? 2 : 0);
  for (let i = 0; i < n; i++) {
    const s = servs[(d + i * 3 + 40) % 4], prof = i % 2 ? 'Romina' : 'Patricia', h = 10 * 60 + ((i * 97 + d * 31 + 600) % 540);
    const hora = ('0' + Math.floor(h / 60)).slice(-2) + ':' + (h % 60 < 30 ? '00' : '30');
    const est = d < 0 ? (i % 6 === 5 ? 'No vino' : 'Llegó') : (i % 7 === 6 ? 'Cancelado' : i % 9 === 4 ? 'Seña pendiente' : 'Confirmado');
    filas.push(['TURN-T', 'T-' + (++id), dmy(iso), hora, String(s[1]), s[0], prof, nombres[(id * 5) % 8], '54911000000' + ('0' + (id % 90)).slice(-2), String(s[2]), est, 'Página', '']);
  }
}
const S = libro('S1', {
  'Configuración': H('Config', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['comercio_id', '', 'TURN-T', ''], ['nombre_local', '', 'Depilación Prueba', ''], ['tipo_negocio', '', 'Depilación', ''], ['codigo_panel', '', 'DUENO12345', ''], ['mod_turnos', '', 'Sí', ''], ['tema', '', process.env.TEMA || 'lavanda', ''], ['tema_color', '', process.env.TEMA ? '' : '#8A3FB8', '']]),
  Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Comisión %', 'Código acceso']), [['Patricia', 'Depilación'].concat(['10-20', '10-20', '10-20', '10-20', '10-20', '10-14', ''], ['Sí', '', '']), ['Romina', 'Láser'].concat(['14-20', '14-20', '', '14-20', '14-20', '10-14', ''], ['Sí', '', ''])]),
  Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Disponible', 'Online', 'Profesionales'], servs.map(s => ['Depilación', s[0], '', String(s[1]), String(s[2]), 'No', 'Sí', 'Sí', 'Todos'])),
  Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'], filas),
  Clientes: H('C', ['Comercio_ID', 'WhatsApp', 'Nombre', 'Visitas', 'Último turno', 'Profesional habitual', 'Alergias o cuidados', 'Preferencias', 'Baja'], []),
  Opiniones: H('O', ['ID', 'Fecha y hora', 'Estrellas', 'Comentario', 'Profesional', 'Estado'], []),
  Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], [[dmy(mov(hoy, 2)), 'Romina', '14:00', '16:00', 'Médico'], [dmy(mov(hoy, 9)), 'Todos', '', '', 'Feriado']]),
  Lista_Espera: H('E', ['ID', 'Fecha alta', 'Nombre', 'WhatsApp', 'Servicio', 'Profesional', 'Cuándo le sirve', 'Estado', 'Notas'], [])
});
const LOC = libro('LOC', { Locales: H('L', ['Slug', 'Planilla', 'Rubro', 'Activo', 'Comercio_ID'], [['prueba', 'S1', 'Turnos', 'Sí', 'TURN-T']]) });
const G = (process.env.GS || path.join(__dirname, '../../apps-script/_vivo')) + '/';
const ctx = crear(['Pagina_Local.gs', 'Alta.gs', 'Code.gs', 'Extras.gs', 'Panel_Pro.gs', 'Turnos_Local.gs', 'Temas.gs', 'Categorias.gs', 'Belleza.gs', 'Resumen_Diario.gs', 'Resumen_Turnos.gs', 'Caja_Turnos.gs', 'Horarios.gs', 'Agenda_Vistas.gs'].map(f => G + f), { S1: S, LOC }, { LOCALES_ID: 'LOC', PANEL_URL: 'https://local.nodelico.com/panel.html', PUB_URL: 'https://local.nodelico.com/' });
ctx.nlSalida_ = r => r; ctx.nlAvisar_ = () => {};
const call = (b, k, q) => ctx.tuDespachar_({ parameter: Object.assign({ l: 'prueba' }, q || {}) }, Object.assign({ slug: 'prueba', k: k || 'DUENO12345' }, b));
const R = (b, k) => call(b, k).resp;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// Backend
const lun = mov(hoy, 1 - (new Date(hoy + 'T12:00:00Z').getUTCDay() || 7)), dom = mov(lun, 6);
let r = R({ accion: 'panel_ag_rango', desde: lun, hasta: dom });
const esperados = filas.filter(f => { const i = f[2].split('/').reverse().join('-'); return i >= lun && i <= dom; }).length;
ok(r.ok && r.turnos.length === esperados && r.turnos.every(t => t.f >= lun && t.f <= dom), 'semana: ' + r.turnos.length + ' de ' + esperados);
ok(r.profes.length === 2 && r.profes[0].dias[1][0][0] === 600, 'horarios de profesionales');
ok(r.bloqueos.length === (mov(hoy, 2) <= dom ? 1 : 0) + (mov(hoy, 9) <= dom ? 1 : 0), 'bloqueos de la semana');
r = R({ accion: 'panel_ag_rango', desde: mov(hoy, -10), hasta: mov(hoy, 200) }); ok(r.ok && r.hasta === mov(hoy, 31), 'tope 42 días: ' + r.hasta);
r = R({ accion: 'panel_ag_rango', desde: 'x' }); ok(r.ok && r.desde === hoy, 'fecha inválida = hoy');
ok(R({ accion: 'panel_ag_rango', desde: lun, hasta: dom }, 'MAL').ok === false, 'código inválido');
ok(!ctx.nlLeer_(S, 'Historial').some(h => /ag_rango|rango/i.test(JSON.stringify(h))), 'no va al historial');
// Profesional: solo lo suyo
const link = R({ accion: 'panel_cj_acceso', profesional: 'Romina' }).link, kR = link.split('k=')[1];
r = R({ accion: 'panel_ag_rango', desde: lun, hasta: dom }, kR);
ok(r.ok && r.turnos.length && r.turnos.every(t => t.profesional === 'Romina') && r.profes.length === 1 && r.bloqueos.every(b => b.p !== 'Patricia'), 'profesional filtrado');
const html = call({}, 'DUENO12345', { vista: 'salon' }).html; ok(/av-seg/.test(html) && /AVD=/.test(html), 'panel con selector');
console.log('backend OK (' + n + ')');

// Navegador
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(), errores = [];
  async function abrir(k, vp, nombre, modo) {
    const html = call({}, k, { vista: 'salon', k }).html;
    const p = await br.newPage({ viewport: vp, deviceScaleFactor: 1 });
    p.on('pageerror', e => errores.push(nombre + ': ' + e.message + (process.env.STACK ? '\n' + e.stack : '')));
    await p.route('**/*', async rt => {
      const u = rt.request().url();
      if (u.startsWith('https://panel.test/')) return rt.fulfill({ contentType: 'text/html', body: html });
      if (u.indexOf('script.google.com') >= 0 && rt.request().method() === 'POST') { const body = JSON.parse(rt.request().postData()); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(call(body, body.k).resp) }); }
      if (/fonts\.(googleapis|gstatic)/.test(u)) return rt.continue().catch(() => rt.abort());
      return rt.abort();
    });
    if (modo) await p.addInitScript(m => { try { localStorage.setItem('nl_av_prueba', m); } catch (e) {} }, modo);
    await p.goto('https://panel.test/'); await p.waitForTimeout(900);
    return p;
  }
  const shot = (p, nom, full) => p.screenshot({ path: path.join(OUT, nom + '.png'), fullPage: !!full });
  for (const [vp, suf] of [[{ width: 1366, height: 860 }, 'pc'], [{ width: 390, height: 844 }, 'cel']]) {
    const p = await abrir('DUENO12345', vp, 'dueño ' + suf);
    await shot(p, '1_dia_' + suf);
    await p.click('[data-av-v="semana"]'); await p.waitForSelector('.av-ev'); await p.waitForTimeout(300); await shot(p, '2_semana_' + suf);
    assert.ok(await p.$$eval('.av-dh', x => x.length) === 7, 'siete días');
    assert.ok(!/Hoy ·/.test(await p.textContent('#fecha')), 'etiqueta de semana');
    await p.click('#next'); await p.waitForTimeout(400); await shot(p, '3_semana_sig_' + suf);
    await p.click('[data-av-pf="Romina"]'); await p.waitForTimeout(200); await shot(p, '4_semana_romina_' + suf);
    assert.ok(await p.$$eval('.av-ev', x => x.length) > 0, 'turnos de Romina');
    await p.click('[data-av-pf=""]');
    await p.click('[data-av-v="mes"]'); await p.waitForSelector('.av-md'); await p.waitForTimeout(300); await shot(p, '5_mes_' + suf, true);
    await p.click('.av-md.hoy'); await p.waitForTimeout(500); assert.ok(/Hoy/.test(await p.textContent('#fecha')), 'del mes al día');
    await p.click('[data-av-v="semana"]'); await p.waitForSelector('.av-ev'); await p.waitForTimeout(500);
    const ev = await p.$('.av-ev[data-av-ev^="T-"]'); const eid = await ev.getAttribute('data-av-ev'); await ev.click(); await p.waitForTimeout(900);
    assert.ok(await p.$('.t.av-flash'), 'turno resaltado ' + eid); await shot(p, '6_turno_desde_semana_' + suf);
    await p.click('[data-av-v="semana"]'); await p.waitForSelector('.av-dc'); await p.waitForTimeout(500);
    const hora = await p.evaluate(() => { const c = [...document.querySelectorAll('.av-dc')].sort((a, b) => a.querySelectorAll('.av-ev').length - b.querySelectorAll('.av-ev').length)[0], r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + 10, clientY: r.top + r.height - 20 })); return document.querySelector('#n-hora').value; }); await p.waitForTimeout(200);
    assert.ok(/^\d\d:\d\d$/.test(hora), 'hora del hueco ' + hora);
    assert.ok(await p.$('#m-nuevo.on'), 'nuevo turno desde hueco'); await shot(p, '7_nuevo_desde_hueco_' + suf);
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth); if (ancho > vp.width + 1) errores.push('scroll horizontal ' + suf + ' ' + ancho);
    await p.close();
  }
  const pr = await abrir(kR, { width: 390, height: 844 }, 'prof', 'semana'); await pr.waitForSelector('.av-ev');
  assert.ok(!(await pr.$('[data-av-pf]')), 'profesional sin filtro'); await shot(pr, '8_profesional_semana');
  await br.close();
  if (errores.length) throw new Error(errores.join('\n'));
  console.log('navegador OK → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
