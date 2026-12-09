// Prueba del link de alta por rubro con la API simulada. Correr: node pruebas/alta-rubro/ui.js (capturas en /tmp/alta-rubro)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert');
const out = process.env.OUT || '/tmp/alta-rubro'; fs.mkdirSync(out, { recursive: true });
const raiz = 'file://' + path.resolve(__dirname, '../..') + '/';
let INV = { ok: true, para: 'Lavadero Norte Ficticio', rubro: 'Restaurante', plan: 'n2' }, pedidos = [];
(async () => {
  const b = await chromium.launch();
  const nueva = async (oscuro) => {
    const pg = await b.newPage({ viewport: { width: 420, height: 900 }, colorScheme: oscuro ? 'dark' : 'light' });
    pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
    await pg.route('https://fonts.**', r => r.abort());
    await pg.route('https://cdnjs.**', r => r.fulfill({ body: '' }));
    await pg.route('https://script.google.com/**', async r => {
      const q = r.request().method() === 'POST' ? JSON.parse(r.request().postData() || '{}') : Object.fromEntries(new URL(r.request().url()).searchParams);
      pedidos.push(q);
      let o = { ok: true };
      if (q.alta === 'alta_invitacion') o = INV;
      else if (q.accion === 'pl_lista') o = { ok: true, locales: [], invitaciones: [], catalogo: { planes: [{ k: 'n2', n: 'Nivel 2', precio: 160000, servicios: ['bot'] }], servicios: [{ k: 'bot', n: 'Bot', d: 'WhatsApp' }] } };
      else if (q.accion === 'alta_lista') o = { ok: true, invitaciones: [], locales: [], pub: 'https://local.nodelico.com/' };
      else if (q.accion === 'pl_invitar') o = { ok: true, codigo: 'abc123abc123', link: 'https://local.nodelico.com/alta.html?inv=abc123abc123' };
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
    });
    return pg;
  };
  const txt = (pg, s) => pg.$eval(s, e => e.textContent.trim());

  // 1) Link de lavadero: aunque la invitación vieja diga "Restaurante", manda el ?r=.
  let pg = await nueva();
  await pg.goto(raiz + 'alta.html?r=lavadero&inv=abc123abc123');
  await pg.waitForSelector('#empezar:not([disabled])');
  assert.match(await txt(pg, '#inicioTitulo'), /tu lavadero/);
  assert.match(await txt(pg, '#estadoInv'), /Nivel 2/);
  assert.strictEqual(await pg.$eval('html', e => getComputedStyle(e).getPropertyValue('--acento').trim()), '#1F6FA8');
  await pg.screenshot({ path: out + '/1-lavadero-inicio.png' });
  await pg.click('#empezar');
  assert.strictEqual(await pg.isVisible('[data-paso="negocio"]'), true, 'saltea el paso de rubro');
  assert.match(await txt(pg, '[data-paso="negocio"] .eyebrow'), /Paso 1 de 5 · Lavadero/);
  assert.strictEqual(await pg.getAttribute('#nombre', 'placeholder'), 'Ej.: Lavadero Norte');
  await pg.fill('#whatsapp_local', '11 2345 6789');
  await pg.click('[data-paso="negocio"] [data-sig]'); await pg.click('[data-paso="horario"] [data-sig]');
  assert.match(await txt(pg, '#profesTitulo'), /boxes/);
  await pg.screenshot({ path: out + '/2-lavadero-servicios.png', fullPage: true });
  await pg.click('[data-paso="lista"] [data-atras]'); await pg.click('[data-paso="horario"] [data-atras]'); await pg.click('[data-paso="negocio"] [data-atras]');
  assert.strictEqual(await pg.isVisible('[data-paso="inicio"]'), true, 'atrás desde negocio vuelve al inicio');
  await pg.close();

  // 2) Alquileres sin ?r=, con el rubro guardado en la invitación: igual queda armado. Sin tarjeta de visitas.
  INV = { ok: true, para: 'Adm. Ficticia', rubro: 'Administración de alquileres', plan: 'aq1' };
  pg = await nueva(true);
  await pg.goto(raiz + 'alta.html?inv=abc123abc124');
  await pg.waitForSelector('#empezar:not([disabled])');
  assert.match(await txt(pg, '#inicioTitulo'), /tu administración/);
  assert.match(await txt(pg, '#estadoInv'), /Administración\./);
  await pg.screenshot({ path: out + '/3-alquileres-inicio-oscuro.png' });
  await pg.click('#empezar'); await pg.fill('#whatsapp_local', '11 2345 6789');
  await pg.click('[data-paso="negocio"] [data-sig]'); await pg.click('[data-paso="horario"] [data-sig]');
  await pg.fill('#lista', 'Visita a propiedad - 30 min - $0'); await pg.fill('#profes input[data-k="nombre"]', 'Ana');
  await pg.click('[data-paso="lista"] [data-sig]');
  assert.strictEqual(await pg.isVisible('#fidelizacion'), false, 'alquileres sin tarjeta de visitas');
  await pg.close();

  // 3) Restaurante elegido por la invitación + "elegir otro rubro" vuelve al paso 1.
  INV = { ok: true, para: 'Cantina Ficticia', rubro: 'Restaurante' };
  pg = await nueva();
  await pg.goto(raiz + 'alta.html?inv=abc123abc125');
  await pg.waitForSelector('#empezar:not([disabled])');
  assert.match(await txt(pg, '#inicioTitulo'), /tu restaurante/);
  await pg.click('#otroRubro');
  assert.strictEqual(await pg.isVisible('[data-paso="rubro"]'), true);
  assert.match(await txt(pg, '[data-paso="rubro"] .eyebrow'), /Paso 1 de 6/);
  await pg.close();

  // 4) Otros rubros por link: título y color propios.
  for (const [r, t] of [['barberia', 'tu barbería'], ['canchas', 'tu complejo'], ['clases', 'tu estudio'], ['vinoteca', 'tu vinoteca'], ['opiniones', 'tu comercio'], ['heladeria', 'tu heladería'], ['estetica', 'tu centro de estética']]) {
    INV = { ok: true, para: '', rubro: '' };
    pg = await nueva();
    await pg.goto(raiz + 'alta.html?r=' + r + '&inv=abc123abc126');
    await pg.waitForSelector('#empezar:not([disabled])');
    assert.match(await txt(pg, '#inicioTitulo'), new RegExp(t));
    if (r === 'clases' || r === 'opiniones') {
      await pg.click('#empezar'); await pg.fill('#whatsapp_local', '11 2345 6789'); await pg.fill('#nombre', 'X Ficticio');
      await pg.click('[data-paso="negocio"] [data-sig]'); await pg.click('[data-paso="horario"] [data-sig]');
      const vis = await pg.evaluate(() => [...document.querySelectorAll('.paso')].find(p => !p.hidden).dataset.paso);
      assert.strictEqual(vis, r === 'opiniones' ? 'funciones' : 'lista', r);
      if (r === 'opiniones') assert.match(await txt(pg, '[data-paso="funciones"] .eyebrow'), /Paso 3 de 4/);
    }
    await pg.screenshot({ path: out + '/4-' + r + '.png' });
    await pg.close();
  }

  // 5) invitar.html: el link lleva el rubro y el WhatsApp habla del rubro.
  pg = await nueva();
  await pg.goto(raiz + 'invitar.html?k=ADMIN');
  await pg.waitForSelector('#planNuevo [data-p]');
  await pg.fill('#para', 'Lavadero Norte Ficticio');
  await pg.selectOption('#rubro', 'Lavadero de autos');
  await pg.click('#planNuevo [data-p="n2"]');
  await pg.click('#crear');
  await pg.waitForSelector('#resultado:not([hidden])');
  assert.strictEqual(await txt(pg, '#link'), 'https://local.nodelico.com/alta.html?r=lavadero&inv=abc123abc123');
  assert.match(decodeURIComponent(await pg.getAttribute('#wa', 'href')), /los turnos online de Lavadero Norte Ficticio/);
  assert.match(await pg.getAttribute('#probar', 'href'), /alta\.html\?r=lavadero&k=ADMIN/);
  assert.strictEqual(pedidos.filter(p => p.accion === 'pl_invitar')[0].rubro, 'Lavadero de autos');
  await pg.screenshot({ path: out + '/5-invitar.png', fullPage: true });
  await b.close();
  console.log(process.exitCode ? 'CON ERRORES' : 'OK: link por rubro');
})().catch(e => { console.error(e); process.exit(1); });
