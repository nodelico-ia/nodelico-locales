// Calendario del mes para historias (Horarios.gs › hoMes_ + imagen en el panel), con datos ficticios.
// Uso: node pruebas/horarios/historia.js /carpeta   → guarda historia_*.png y falla si algo no cuadra.
const { chromium } = require('playwright');
const { crear, libro, fmt } = require('../caja/mock');
const fs = require('fs'), path = require('path'), assert = require('assert');
const OUT = process.argv[2] || '/tmp/hm'; fs.mkdirSync(OUT, { recursive: true });
const R = f => path.join(__dirname, '../..', f);
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), sig = (() => { const d = new Date(Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7), 1)); return d.toISOString().slice(0, 7); })();
const dmy = iso => iso.split('-').reverse().join('/');
const S = libro('S1', {
  'Configuración': H('C', ['Clave', 'Opción', 'Valor', 'Para qué sirve'], [['codigo_panel', '', 'DUENO12345', ''], ['nombre_local', '', 'Estudio Prueba', ''], ['instagram', '', '@estudio.prueba', ''], ['turno_intervalo_min', '', '120', '']]),
  Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo']), [['Eli', 'Cosmetología', '9-19', '9-19', '9-19', '9-19', '9-19', '9-19', '', 'TRUE']]),
  Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], [[dmy(sig + '-24'), 'Todos', '13:00', '', 'Nochebuena'], [dmy(sig + '-25'), 'Todos', '', '', 'Cerrado']]),
  Turnos: H('T', ['ID', 'Fecha', 'Hora', 'Duración (min)', 'Profesional', 'Estado'], [
    ['T1', dmy(sig + '-03'), '09:00', '120', 'Eli', 'Confirmado'], ['T2', dmy(sig + '-03'), '11:00', '120', 'Eli', 'Confirmado'], ['T3', dmy(sig + '-03'), '13:30', '60', 'Eli', 'Confirmado'],
    ['T4', dmy(sig + '-04'), '15:00', '90', 'Eli', 'Cancelado'], ['T5', dmy(sig + '-10'), '17:00', '120', 'Eli', 'Confirmado']].concat([9, 11, 13, 15, 17].map(h => ['F' + h, dmy(sig + '-08'), h + ':00', '120', 'Eli', 'Confirmado'])))
});
// Funciones de Turnos_Local.gs que usa hoMes_
const src = fs.readFileSync(R('apps-script/_vivo/Turnos_Local.gs'), 'utf8');
const fn = n => { const i = src.indexOf('function ' + n + '('); assert.ok(i >= 0, n); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const tmp = path.join(OUT, '_tl.js'); fs.writeFileSync(tmp, ['tuOcupado_', 'tuLibre_', 'tuPaso_', 'tuPrimerSlot_'].map(fn).join('\n') + '\nfunction beSenaVencida_() { return false; }\nfunction tuAhoraMin_() { return 0; }\nvar TU_DIAS = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];');
const ctx = crear([R('pruebas/horarios/stubs.js'), tmp, R('apps-script/Horarios.gs')], { S1: S }, {});
const D = () => { const cfg = {}; ctx.nlLeer_(S, 'Configuración').forEach(r => cfg[r.Clave] = r.Valor); return { cfg, cancha: false, profes: ctx.nlLeer_(S, 'Profesionales').map(p => ({ nombre: p.Profesional, dias: ctx.TU_DIAS.map(d => d ? ctx.tuRangos_(p[d]) : []) })) }; };
const L = { slug: 'prueba', api: 'https://api.prueba/exec' };
const r = ctx.hoMes_(S, D(), { mes: sig });
const dia = n => r.dias[n - 1].s.map(x => x[0] + (x[1] ? '' : 'x')).join(' ');
const lun = r.dias.find(d => d.u === 0);
assert.strictEqual(r.paso, 120); assert.strictEqual(r.ig, 'estudio.prueba');
assert.strictEqual(dia(lun.d), '09:00 11:00 13:00 15:00 17:00', 'lunes completo');
assert.ok(r.dias.filter(d => d.u === 6).every(d => !d.s.length), 'domingo cerrado');
if (r.dias[2].u !== 6) assert.ok(/09:00x 11:00x 13:00x 15:00 17:00/.test(dia(3)), 'día 3: ' + dia(3));
if (r.dias[23].u !== 6) assert.strictEqual(dia(24), '09:00 11:00', 'nochebuena medio día');
assert.strictEqual(dia(25), '', 'feriado sin horarios');
console.log('hoMes_ OK');
(async () => {
  const br = await chromium.launch(), errores = [];
  for (const [nombre, tema] of [['claro', ':root{--bg:#EFE9E1;--card:#FBF8F4;--ink:#3A3330;--mut:#9A8F86;--line:#D9CFC4;--acc:#B59F7C;--onacc:#fff;--tf:"Cormorant Garamond",Georgia,serif;--bf:"Jost",system-ui,sans-serif}'],
    ['oscuro', ':root{--bg:#141619;--card:#1E2125;--ink:#F1ECE4;--mut:#8D8A85;--line:#34383D;--acc:#B8874B;--onacc:#141619;--tf:Georgia,serif;--bf:system-ui,sans-serif}']]) {
    const p = await br.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1 });
    p.on('pageerror', e => errores.push(String(e)));
    await p.route('https://api.prueba/**', async rt => { const b = JSON.parse(rt.request().postData()); const x = ctx.hoManejar_({}, b, {}, S, D(), L, f => f(), { rol: 'Dueño', nombre: 'Dueño' }); await rt.fulfill({ contentType: 'application/json', body: JSON.stringify(x ? x.resp : { ok: false }) }); });
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${tema}body{background:var(--bg);color:var(--ink);font-family:var(--bf)}</style></head><body><div class="tabs"><button>Agenda</button></div><main><div>Agenda</div></main>${ctx.hoPanelUi_(D(), L, 'DUENO12345')}</body></html>`;
    await p.route('https://local.prueba/', rt => rt.fulfill({ contentType: 'text/html', body: html }));
    await p.goto('https://local.prueba/');
    await p.click('[data-tab="horarios"]'); await p.waitForSelector('#ho-hm-ok');
    await p.selectOption('#ho-hm-mes', sig); await p.click('#ho-hm-ok'); await p.waitForSelector('.ho-hm-vista img');
    const png = await p.evaluate(async () => { const b = await (await fetch(document.querySelector('.ho-hm-vista img').src)).blob(); const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); });
    fs.writeFileSync(path.join(OUT, 'historia_' + nombre + '.png'), Buffer.from(png, 'base64'));
    await p.locator('#ho-hm-out').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, 'panel_' + nombre + '.png') });
  }
  await br.close(); fs.unlinkSync(tmp);
  if (errores.length) throw new Error(errores.join('\n'));
  console.log('Imagen OK → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
