const { ctx, S, call, hoy } = require('./setup');
const { chromium } = require('playwright');
const R = (b, k) => call(b, k).resp;
// datos de ejemplo
R({ accion: 'panel_cj_cobrar', id: 'T-1', monto: 30000, medio: 'Efectivo', propina: 2000 });
R({ accion: 'panel_cj_producto', producto: 'Shampoo reparador 300 ml', tipo: 'Venta', precio: 14500, costo: 7800, stock: 12, min: 4 });
R({ accion: 'panel_cj_producto', producto: 'Oxidante 20 vol', tipo: 'Insumo', costo: 6200, stock: 3, min: 4 });
R({ accion: 'panel_cj_venta', items: [{ producto: 'Shampoo reparador 300 ml', cant: 1 }], medio: 'Mercado Pago', profesional: 'Ana', cliente: 'Laura Prueba' });
R({ accion: 'panel_cj_gasto', concepto: 'Algodón y guantes', monto: 4500, cat: 'Insumos y productos', medio: 'Efectivo' });
const link = R({ accion: 'panel_cj_acceso', profesional: 'Ana' }).link, kA = link.split('k=')[1];
const errores = [];
(async () => {
  const b = await chromium.launch();
  async function abrir(k, vp, nombre) {
    const html = call({}, k, { vista: 'salon', k }).html;
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
    p.on('pageerror', e => errores.push(nombre + ': ' + e.message));
    await p.route('**/*', async rt => {
      const u = rt.request().url();
      if (u.startsWith('https://panel.test/')) return rt.fulfill({ contentType: 'text/html', body: html });
      if (u.indexOf('script.google.com') >= 0 && rt.request().method() === 'POST') { const body = JSON.parse(rt.request().postData()); const r = call(body, body.k); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(r.resp) }); }
      return rt.abort();
    });
    await p.goto('https://panel.test/');
    await p.waitForTimeout(600);
    return p;
  }
  const shot = (p, n) => p.screenshot({ path: '/home/user/test/shots/' + n + '.png', fullPage: true });
  require('fs').mkdirSync('/home/user/test/shots', { recursive: true });
  for (const [vp, suf] of [[{ width: 1280, height: 800 }, 'pc'], [{ width: 390, height: 844 }, 'cel']]) {
    const p = await abrir('DUENO12345', vp, 'dueño ' + suf);
    await shot(p, '01_agenda_' + suf);
    await p.click('[data-cj-cob="T-2"]'); await p.waitForTimeout(200); await shot(p, '02_cobrar_' + suf);
    await p.fill('#cj-cob-prop', '1000'); await p.click('#cj-cob-medios button:nth-child(2)'); await p.click('#cj-cob-ok'); await p.waitForTimeout(500);
    await p.click('.tabs [data-tab="cj-caja"]'); await p.waitForTimeout(400); await shot(p, '03_caja_' + suf);
    await p.click('#cj-b-cierre'); await p.fill('#cj-c-cont', '36000'); await p.waitForTimeout(150); await shot(p, '04_cierre_' + suf);
    await p.click('#cj-m-cierre [data-cerrar]');
    await p.click('.tabs [data-tab="cj-productos"]'); await p.waitForTimeout(400); await shot(p, '05_productos_' + suf);
    await p.click('#cj-b-vp'); await p.waitForTimeout(300); await p.click('[data-vp="0"]'); await p.waitForTimeout(100); await shot(p, '06_venta_' + suf); await p.click('#cj-m-venta [data-cerrar]');
    await p.click('.tabs [data-tab="cj-equipo"]'); await p.waitForTimeout(500); await shot(p, '07_equipo_' + suf);
    await p.click('.tabs [data-tab="numeros"]'); await p.waitForTimeout(500); await shot(p, '08_numeros_' + suf);
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth); if (ancho > vp.width + 1) errores.push('scroll horizontal ' + suf + ' ' + ancho);
    await p.close();
    // anular el cobro de T-2 para dejar igual en la segunda vuelta
    const c = R({ accion: 'panel_cj_dia' }).cobros.find(x => x.detalle === 'Corte' && !x.anulado); if (c) R({ accion: 'panel_cj_anular', id: c.id });
  }
  const pp = await abrir(kA, { width: 390, height: 844 }, 'prof');
  await shot(pp, '09_prof_agenda');
  await pp.click('.tabs [data-tab="numeros"]'); await pp.waitForTimeout(500); await shot(pp, '10_prof_numeros');
  const vis = await pp.evaluate(() => [...document.querySelectorAll('.tabs button')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.textContent));
  console.log('pestañas prof:', vis.join(', '));
  await b.close();
  console.log('errores:', errores.length ? errores : 'ninguno');
})();
