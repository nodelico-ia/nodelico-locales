// Capturas de la bandeja contra el servidor simulado de bandeja.test.js. Correr: node pruebas/bandeja/ui.js [carpeta]
const fs = require('fs');
const { chromium } = require('playwright');
const T = require('./bandeja.test.js');
const OUT = process.argv[2] || '/tmp/bjui'; fs.mkdirSync(OUT, { recursive: true });
const { ctx, bot, RES } = T;
// Charlas lindas para las capturas (datos ficticios)
RES.getSheetByName('Bot_Mensajes').v.splice(3); // limpia lo de las pruebas
const W = '1458827587314205', di = (num, txt, nombre) => bot({ accion: 'bot_local', wa_id: W, whatsapp: num, texto: txt, nombre }), bo = (num, txt) => bot({ accion: 'bot_bandeja', wa_id: W, whatsapp: num, texto: txt });
['5491199990061', '5491199990064', '5491199990065', '5491199990066', '998765000000000071'].forEach(k => ctx.botPausa_('la-esquina', k, 0));
di('5491199990065', 'hola! hacen delivery a Villa Crespo?', 'Nico Prueba'); bo('5491199990065', 'Hola Nico! Sí, llegamos a Villa Crespo. Pasame la dirección y te digo el costo de envío');
di('5491199990061', 'hola, tienen mesa para hoy a las 21 para 4?', 'Martina Prueba'); bo('5491199990061', 'Hola Martina! Sí, tengo mesa a las 21 para 4. A nombre de quién la dejo?');
di('5491199990061', 'Martina. Una de las personas es celíaca, tienen opciones sin TACC?');
bot({ accion: 'bot_derivar', wa_id: W, whatsapp: '5491199990061', nombre: 'Martina Prueba', motivo: 'consulta sin TACC' });
bo('5491199990061', 'Eso prefiero que te lo confirme alguien de cocina, ya le aviso y te escriben en un ratito');
di('5491199990061', 'dale, gracias!');
bot({ accion: 'bot_local', wa_id: 'ig:17840000000000001', whatsapp: 'ig98765000000000071', texto: 'cuánto sale el menú ejecutivo?', nombre: 'Sofi Prueba' });
bot({ accion: 'bot_bandeja', wa_id: 'ig:17840000000000001', whatsapp: 'ig98765000000000071', texto: 'Hola Sofi! El ejecutivo está $9.500 con bebida y postre, de lunes a viernes al mediodía' });
di('5491199990064', 'quiero hacer un pedido para retirar', 'Tomás Prueba'); bo('5491199990064', 'Dale Tomás! Qué te preparo?');
ctx.UrlFetchApp.fetch = (u, o) => { bot({ accion: 'bot_bandeja_tomar', id: JSON.parse(o.payload).id }); return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' }; };
const api = s => JSON.stringify(ctx.cbSalon_(Object.assign(JSON.parse(s), { slug: 'la-esquina', k: 'SALON123' })));
const restoBase = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{--bg:#FBF7F1;--card:#fff;--ink:#2B2622;--mut:#8A7F75;--line:#E6DCCF;--acc:#8E5A6B}body{margin:0;font:15px Manrope,system-ui;background:var(--bg);color:var(--ink)}
.app{display:flex}aside{width:230px;background:#fff;border-right:1px solid var(--line);min-height:100vh;padding:14px}nav button{display:flex;gap:10px;align-items:center;width:100%;border:0;background:none;padding:9px 10px;border-radius:10px;font:600 14px Manrope,system-ui;color:var(--ink);cursor:pointer}nav svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8}.grupo{font-size:11px;text-transform:uppercase;color:var(--mut);margin:12px 10px 4px}
main{flex:1;padding:18px}@media(max-width:700px){aside{display:none}}</style></head><body><div class="app"><aside id="side"><b>La Esquina</b><nav><div class="grupo">Operación</div><button data-t="ahora">Pedidos</button><button data-t="reservas">Reservas</button><div class="grupo">Local</div><button data-t="horarios">Horarios</button><button data-t="ajustes">Ajustes</button></nav></aside>
<main><h2>Pedidos abiertos de hoy</h2><p>…</p></main></div>
<script>var PP_ROL={rol:'Dueño'};function api(o){return window.nodeApi(JSON.stringify(o)).then(JSON.parse)}</script></body></html>`;
const resto = ctx.cbPanelResto_(restoBase, { ok: true, vista: 'salon' }, {});
(async () => {
  const b = await chromium.launch(), errores = [];
  let p = await b.newPage({ viewport: { width: 1360, height: 820 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errores.push(String(e)));
  await p.exposeFunction('nodeApi', api);
  await p.route('https://panel.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: resto }));
  await p.goto('https://panel.test/'); await p.waitForTimeout(2200);
  await p.screenshot({ path: OUT + '/1-menu-con-aviso.png' });
  await p.click('[data-bj-abrir]'); await p.waitForSelector('.bj-it');
  await p.click('.bj-it:has-text("Martina")'); await p.waitForSelector('.bj-m');
  await p.screenshot({ path: OUT + '/2-bandeja-charla.png' });
  await p.fill('.bj-escribir textarea', 'Hola Martina! Soy Carlos de cocina. Sí, tenemos pastas y milanesas sin TACC, cocinadas aparte. Te esperamos a las 21!');
  await p.click('.bj-env'); await p.waitForFunction(() => document.querySelectorAll('.bj-m.loc').length === 1);
  await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + '/3-respondido.png' });
  // Celular
  p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errores.push(String(e)));
  await p.exposeFunction('nodeApi', api);
  await p.route('https://panel.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: resto }));
  await p.goto('https://panel.test/'); await p.waitForTimeout(500);
  await p.evaluate(() => window.bjAbrir()); await p.waitForSelector('.bj-it');
  await p.screenshot({ path: OUT + '/4-celular-lista.png' });
  await p.click('.bj-it:has-text("Sofi")'); await p.waitForSelector('.bj-m');
  await p.screenshot({ path: OUT + '/5-celular-charla.png' });
  await p.click('[data-o="bandeja_tomar"]'); await p.waitForSelector('[data-o="bandeja_soltar"]');
  await p.screenshot({ path: OUT + '/6-celular-atendes-vos.png' });
  console.log(errores.length ? errores : 'sin errores de JS', OUT);
  await b.close();
})();
