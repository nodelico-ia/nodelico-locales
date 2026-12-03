// Capturas de la UI nueva contra el servidor simulado de cb.test.js. Correr: node pruebas/controles_bot/ui.js [carpeta]
const fs = require('fs'), assert = require('assert');
const { chromium } = require('playwright');
const T = require('./cb.test.js');
const OUT = process.argv[2] || '/tmp/cbui'; fs.mkdirSync(OUT, { recursive: true });
const { ctx } = T;
// Reponer estado lindo: local sin pausa, una conversación en pausa
T.panel({ op: 'retomar_local' }); T.tur({ accion: 'panel_bot', op: 'retomar_local' });
T.bot({ accion: 'bot_local', wa_id: 'WA-EST', whatsapp: '5491199990071', texto: 'hola', nombre: 'Romina Prueba' });
T.bot({ accion: 'bot_local', wa_id: 'WA-EST', whatsapp: '5491199990072', texto: 'precio?', nombre: 'Tomás Prueba' });
T.bot({ accion: 'bot_derivar', wa_id: 'WA-EST', whatsapp: '5491199990072', nombre: 'Tomás Prueba', motivo: 'reclamo' });
T.tur({ accion: 'panel_bot', op: 'pausar_chat', clave: '5491199990071' });
const tq = ctx.tuDespachar_({ parameter: { l: 'estudio', vista: 'salon', k: 'DUENO12345' } }, {});
const turHtml = tq.html;
const turApi = b => { const r = ctx.tuDespachar_({ parameter: { l: 'estudio' } }, b); return r.resp || r; };
// Panel de restaurante simplificado (misma estructura del panel Pro: nav, #pd con tarjetas, api, dibujarAhora)
const pedidos = [{ id: 'P-10', tipo: 'Delivery', nombre: 'Ana Prueba', hora: '20:41', pedido: '2 x Milanesa napolitana, 1 x Flan', total: 31500, estado: 'En preparación', dir: 'Av. Ficticia 123' },
  { id: 'P-11', tipo: 'Retiro', nombre: 'Beto Prueba', hora: '20:52', pedido: '1 x Pizza muzzarella', total: 14000, estado: 'Nuevo', pagado: 'Sí · MP' }];
const restoBase = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{--bg:#FBF7F1;--card:#fff;--ink:#2B2622;--mut:#8A7F75;--line:#E6DCCF;--acc:#8E5A6B}body{margin:0;font:15px Manrope,system-ui;background:var(--bg);color:var(--ink)}
.app{display:flex}aside{width:220px;background:#fff;border-right:1px solid var(--line);min-height:100vh;padding:14px}nav button{display:flex;gap:10px;align-items:center;width:100%;border:0;background:none;padding:9px 10px;border-radius:10px;font:600 14px Manrope,system-ui;color:var(--ink)}nav svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8}.grupo{font-size:11px;text-transform:uppercase;color:var(--mut);margin:12px 10px 4px}
main{flex:1;padding:18px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px}.top{display:flex;justify-content:space-between}.big{font-weight:800;font-size:17px}.tipo{font-size:12px;color:var(--mut)}.pie{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}.btn{background:var(--ink);color:#fff;border:0;border-radius:10px;padding:9px 12px;font-weight:700}.chip{font-size:12px;background:#F3E6EA;border-radius:99px;padding:3px 8px}ul{margin:8px 0;padding-left:18px}
@media(max-width:700px){aside{display:none}}</style></head><body><div class="app"><aside id="side"><b>La Esquina</b><nav><div class="grupo">Operación</div><button data-t="ahora">Pedidos</button><div class="grupo">Local</div><button data-t="horarios">Horarios</button><button data-t="ajustes">Ajustes</button></nav></aside>
<main><h2>Pedidos abiertos de hoy</h2><div class="grid" id="pd"></div></main></div>
<script>var PP_ROL={rol:'Dueño'};function api(o){o.slug='la-esquina';o.k='SALON123';if(o.accion==='salon_estado'){window.cancelados=(window.cancelados||[]).concat(o.id);return Promise.resolve({ok:true})}return window.nodeApi(JSON.stringify(o)).then(JSON.parse)}
var PED=${JSON.stringify(pedidos)};function dibujarAhora(r){document.getElementById('pd').innerHTML=r.pedidos.map(function(x){return '<div class="card"><div class="top"><span><span class="tipo">'+x.tipo+'</span><br><span class="big">'+x.nombre+'</span></span><span>'+x.hora+'</span></div><ul><li>'+x.pedido.split(', ').join('</li><li>')+'</li></ul><div class="pie"><span><span class="chip">'+x.estado+'</span> <b>$'+x.total.toLocaleString('es-AR')+'</b></span><button class="btn">'+(x.estado==='Nuevo'?'En preparación':'Listo')+'</button></div></div>'}).join('')}
function cargarAhora(){dibujarAhora({pedidos:PED.filter(function(p){return (window.cancelados||[]).indexOf(p.id)<0})})}</script></body></html>`;
const resto = ctx.cbPanelResto_(restoBase, { ok: true, vista: 'salon' }, {}).replace('</body>', '<script>cargarAhora()</script></body>');
(async () => {
  const b = await chromium.launch(), errores = [];
  // Turnos en el celular
  let p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errores.push(String(e)));
  await p.exposeFunction('nodeApi', s => JSON.stringify(turApi(JSON.parse(s))));
  await p.route('https://script.google.com/**', async r => { const req = r.request(); if (req.method() === 'POST') return r.fulfill({ contentType: 'application/json', body: JSON.stringify(turApi(JSON.parse(req.postData()))) }); r.fulfill({ status: 404, body: '' }); });
  await p.route('https://panel.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: turHtml }));
  await p.goto('https://panel.test/'); await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + '/1-panel-turnos-boton.png' });
  await p.click('.cb-abrir'); await p.waitForSelector('.cb-velo.on .cb-seg');
  await p.screenshot({ path: OUT + '/2-estado-velocidad.png' });
  await p.click('[data-cb="pausar_local"][data-h="4"]'); await p.waitForSelector('[data-cb="retomar_local"]');
  await p.screenshot({ path: OUT + '/3-pausado.png' });
  await p.click('[data-cb="retomar_local"]'); await p.waitForSelector('[data-cb="pausar_local"]');
  await p.click('[data-cbt="chats"]'); await p.waitForSelector('.cb-chat');
  await p.screenshot({ path: OUT + '/4-conversaciones.png' });
  await p.click('[data-cbt="reporte"]'); await p.waitForSelector('.cb-kpis');
  await p.screenshot({ path: OUT + '/5-reporte.png', fullPage: false });
  // Restaurante en compu
  p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errores.push(String(e)));
  await p.exposeFunction('nodeApi', s => JSON.stringify(ctx.EX_ACCIONES.salon_bot(JSON.parse(s))));
  await p.route('https://panel.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: resto }));
  await p.goto('https://panel.test/'); await p.waitForTimeout(800); if (errores.length) console.log(errores); await p.waitForSelector('.cb-cancel');
  await p.screenshot({ path: OUT + '/6-resto-pedidos-cancelar.png' });
  await p.click('.cb-cancel >> nth=1'); await p.waitForSelector('#cb-si');
  await p.screenshot({ path: OUT + '/7-confirmar-cancelacion.png' });
  await p.click('#cb-si'); await p.waitForFunction(() => document.querySelectorAll('#pd .card').length === 1);
  await p.click('[data-cb-abrir]'); await p.waitForSelector('.cb-velo.on .cb-seg');
  await p.screenshot({ path: OUT + '/8-resto-asistente.png' });
  await p.click('[data-cbt="reporte"]'); await p.waitForSelector('.cb-kpis');
  await p.screenshot({ path: OUT + '/9-resto-reporte.png' });
  await b.close();
  assert.deepStrictEqual(errores, []);
  fs.writeFileSync(OUT + '/reporte-mail.html', ctx.cbReporteHtml_(T.panel({ op: 'ver', parte: 'reporte' }), true));
  console.log('UI OK → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
