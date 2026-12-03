// Prueba la pestaña Facturas en un navegador (Playwright) contra el servidor simulado de fe.test.js.
// Genera de verdad el pedido de certificado (CSR) y lo verifica con openssl. Correr: node pruebas/facturacion/ui.test.js [carpeta-capturas]
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const { chromium } = require('playwright');
const T = require('./fe.test.js');
const { c, props, TMP, execFileSync } = T;
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'feui-'));
const dueno = { slug: 'estudio', k: 'DUENO1' };
const api = b => JSON.parse(c.feInterceptar_({ parameter: {} }, Object.assign(b, dueno)).t);
api({ accion: 'fe_guardar', datos: { activa: true, auto: 'No' } });
const page0 = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font:15px system-ui;background:#F6F2EC;color:#18211D}.tabs{display:flex;gap:6px;padding:12px;overflow:auto}.tabs button{border:0;background:#fff;border-radius:20px;padding:8px 14px}.tabs button.on{background:#18211D;color:#fff}main{padding:0 14px 40px}</style>
</head><body><div class="tabs"><button data-tab="agenda" class="on">Agenda</button><button data-tab="caja">Caja</button><button data-tab="trabajos">Trabajos</button></div><main><div id="agenda">Agenda del día</div></main>
<script>function api(b){return window.nodeApi(JSON.stringify(b)).then(JSON.parse)}</script>${c.fePanelUi_({ cfg: { codigo_panel: 'DUENO1' } }, {}, 'DUENO1')}</body></html>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errores = []; p.on('pageerror', e => errores.push(String(e)));
  await p.exposeFunction('nodeApi', s => JSON.stringify(api(JSON.parse(s))));
  await p.route('https://panel.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: page0 }));
  await p.goto('https://panel.test/'); // contexto seguro: WebCrypto
  await p.click('.tabs button[data-tab="fe"]');
  await p.waitForSelector('#fe-root .fe-card h3');
  assert.ok(await p.isHidden('#agenda'), 'oculta la agenda');
  await p.screenshot({ path: OUT + '/1-facturas.png', fullPage: true });
  // Facturar un cobro pendiente
  await p.click('[data-p="0"]'); await p.waitForSelector('.fe-m.on #fe-ok');
  await p.click('#fe-doc [data-d="dni"]'); await p.fill('#fe-dn', '30123456');
  await p.screenshot({ path: OUT + '/2-facturar.png' });
  await p.click('#fe-ok'); await p.waitForSelector('.fe-big');
  await p.click('#fe-tk'); await p.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => /FACTURA C/.test(f.srcdoc || '')));
  const txt = await p.textContent('.fe-m.on');
  assert.ok(/emitida/.test(txt) && /CAE \d{14}/.test(txt), 'listo: ' + txt);
  await p.screenshot({ path: OUT + '/3-emitida.png' });
  await p.click('.fe-m.on [data-x]');
  // Anular con doble toque
  await p.waitForSelector('[data-a="0"]'); await p.click('[data-a="0"]'); await p.click('[data-a="0"]');
  await p.waitForSelector('.fe-m.on .fe-big'); assert.ok(/nota de crédito/.test(await p.textContent('.fe-m.on')));
  await p.click('.fe-m.on [data-x]');
  // Ajustes: generar pedido de certificado
  await p.click('#fe-aj'); await p.waitForSelector('#fe-gen');
  await p.screenshot({ path: OUT + '/4-ajustes.png', fullPage: true });
  await p.click('#fe-gen'); await p.waitForSelector('#fe-csr-t', { timeout: 20000 }).catch(async e => { throw new Error('CSR: ' + await p.textContent('#fe-csr')); });
  const csr = await p.inputValue('#fe-csr-t');
  fs.writeFileSync(TMP + '/p.csr', csr);
  const v = execFileSync('openssl', ['req', '-in', TMP + '/p.csr', '-verify', '-noout', '-subject'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  assert.ok(/CUIT 20416732176/.test(v) && /nodelicoestudio/.test(v) && /O ?= ?Estudio Ficticio SRL/.test(v), 'CSR ' + v);
  const pubCsr = crypto.createPublicKey(execFileSync('openssl', ['req', '-in', TMP + '/p.csr', '-pubkey', '-noout']).toString()).export({ type: 'spki', format: 'der' });
  const pubKey = crypto.createPublicKey(crypto.createPrivateKey(props.FE_KEYN_estudio_prueba)).export({ type: 'spki', format: 'der' });
  assert.ok(pubCsr.equals(pubKey), 'la clave guardada corresponde al CSR');
  await p.screenshot({ path: OUT + '/5-pedido.png', fullPage: true });
  // Volver a la agenda
  await p.click('.fe-m.on [data-x]'); await p.click('.tabs button[data-tab="agenda"]');
  assert.ok(await p.isVisible('#agenda') && await p.isHidden('#fe-root'), 'vuelve a la agenda');
  assert.deepStrictEqual(errores, []);
  // Restaurante: botones en la mesa (mozo imprime la cuenta; encargado factura la mesa)
  const resto = k => `<!doctype html><html><head><meta charset="utf-8"></head><body><nav><button data-t="mesas">Mesas</button></nav><main><section class="tab" id="t-mesas">
<div class="card"><b>Mesa 9</b><div class="pie"><span></span><button class="btn" data-cobrar="9" data-op="cerrar">Cerrar mesa</button></div></div>
<div class="card"><b>Mesa 8</b><div class="pie"><span></span><button class="btn" data-cobrar="8" data-op="abrir">Abrir mesa</button></div></div></section></main>
<script>var PP_ROL=${JSON.stringify(k === 'MOZO1' ? { rol: 'Mozo', perms: [] } : { rol: 'Encargado', perms: ['caja'] })};function api(b){b.slug='esquina';b.k='${k}';return window.nodeApi2(JSON.stringify(b)).then(JSON.parse)}</script></body></html>`;
  const c2 = T.c2, RE = T.RE;
  RE.getSheetByName('Pedidos').v.push(['M-9', T.hoyDmy + ' 23:00', 'Mesa 9 · Ana', '', '1 x Milanesa', '12000', '', 'Entregado', 'Mesa', 'Mesa 9']);
  RE.getSheetByName('Códigos de mesa').v.push(['9', '555', T.hoyDmy + ' 22:50']);
  await p.exposeFunction('nodeApi2', s => JSON.stringify(JSON.parse(c2.feInterceptar_({ parameter: {} }, JSON.parse(s)).t)));
  for (const k of ['MOZO1', 'ENC1']) {
    await p.route('https://resto.test/' + k, r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: c2.fePanelResto_(resto(k), { ok: true }, {}) }));
    await p.goto('https://resto.test/' + k); await p.waitForSelector('.fe-mb');
    const bs = await p.$$eval('.fe-mb', x => x.map(b => b.textContent));
    assert.deepStrictEqual(bs, k === 'MOZO1' ? ['Imprimir cuenta'] : ['Imprimir cuenta', 'Facturar'], k + ' ' + bs);
    assert.ok(await p.isHidden('nav button[data-fe]') === (k === 'MOZO1'), 'facturación oculta al mozo');
  }
  await p.click('text=Imprimir cuenta'); await p.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => /NO VÁLIDO COMO FACTURA/.test(f.srcdoc || '')));
  await p.click('text=Facturar'); await p.waitForSelector('.fe-m.on #fe-ok');
  assert.ok(/Facturar mesa 9/.test(await p.textContent('.fe-m.on')) && await p.inputValue('#fe-mo') === '12000', 'modal de la mesa');
  await p.screenshot({ path: OUT + '/7-facturar-mesa.png' });
  await p.click('#fe-ok'); await p.waitForSelector('.fe-big');
  assert.ok(c2.feFacturas_(RE).some(f => f.Referencia === 'M-9' && f.Origen === 'Mesa 9'), 'mesa facturada');
  assert.deepStrictEqual(errores, []);
  // Comprobante
  const f = c.feFacturas_(T.BE).find(x => x.Comprobante === 'Factura C' && x.Estado === 'Anulada');
  const w = c.feInterceptar_({ parameter: Object.fromEntries(new URL(c.feLink_('estudio', f.ID)).searchParams) }, {});
  await p.setContent(w.h, { waitUntil: 'networkidle' }).catch(() => {});
  await p.screenshot({ path: OUT + '/6-comprobante.png', fullPage: true });
  await b.close();
  console.log('UI OK · capturas en ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
