// Alta de alquileres: propietario (plan aq0) sin dirección, Maps, Instagram, horarios ni servicios; administración con textos propios.
// Correr: node pruebas/alta-propietario/ui.js (capturas en /tmp/alta-propietario)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert');
const out = process.env.OUT || '/tmp/alta-propietario'; fs.mkdirSync(out, { recursive: true });
const raiz = 'file://' + path.resolve(__dirname, '../..') + '/';
let INV, pedidos = [];
(async () => {
  const b = await chromium.launch();
  const nueva = async () => {
    const pg = await b.newPage({ viewport: { width: 420, height: 900 } });
    pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
    await pg.route('https://fonts.**', r => r.abort());
    await pg.route('https://cdnjs.**', r => r.fulfill({ body: '' }));
    await pg.route('https://script.google.com/**', async r => {
      const q = r.request().method() === 'POST' ? JSON.parse(r.request().postData() || '{}') : Object.fromEntries(new URL(r.request().url()).searchParams);
      pedidos.push(q);
      let o = { ok: true };
      if (q.alta === 'alta_invitacion') o = INV;
      else if (q.accion === 'alta_crear') o = { ok: true, nombre: q.datos.nombre, rubro: 'turnos', tipo: q.datos.tipo, slug: 'alquileres-perez', pagina: 'https://alquileres-perez.nodelico.com/', panel: 'https://local.nodelico.com/panel.html?l=alquileres-perez&k=x' };
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
    });
    return pg;
  };
  const txt = (pg, s) => pg.$eval(s, e => e.textContent.trim());
  const vis = (pg, s) => pg.isVisible(s);

  // 1) Propietario: plan aq0 en la invitación.
  INV = { ok: true, para: 'Juan Ficticio', rubro: 'Administración de alquileres', plan: 'aq0' };
  let pg = await nueva();
  await pg.goto(raiz + 'alta.html?r=alquileres&inv=prop00000001');
  await pg.waitForSelector('#empezar:not([disabled])');
  assert.match(await txt(pg, '#estadoInv'), /Propietario/);
  await pg.click('#empezar');
  assert.strictEqual(await txt(pg, '#negocioTitulo'), 'Tus datos');
  for (const s of ['#direccion', '#link_maps', '#instagram', '#telefono_encargado', '#campoQuien']) assert.strictEqual(await vis(pg, s), false, s + ' oculto');
  assert.match(await txt(pg, '[data-paso="negocio"] .eyebrow'), /Paso 1 de 3/);
  await pg.fill('#nombre', 'Alquileres Pérez Ficticio'); await pg.fill('#whatsapp_local', '11 0000 0001'); await pg.fill('#responsable', 'Juan Ficticio');
  await pg.screenshot({ path: out + '/1-propietario-datos.png', fullPage: true });
  await pg.click('[data-paso="negocio"] [data-sig]');
  assert.strictEqual(await vis(pg, '[data-paso="funciones"]'), true, 'saltea horario y servicios');
  assert.strictEqual(await txt(pg, '#mediosTxt'), '¿Cómo te pagan el alquiler?');
  assert.strictEqual(await vis(pg, '#link_resena'), false); assert.strictEqual(await vis(pg, '#fidelizacion'), false);
  await pg.screenshot({ path: out + '/2-propietario-funciones.png', fullPage: true });
  await pg.click('[data-paso="funciones"] [data-sig]');
  const res = await txt(pg, '#resumen');
  assert.doesNotMatch(res, /Dirección|Abre|Servicios/);
  await pg.screenshot({ path: out + '/3-propietario-revisar.png', fullPage: true });
  await pg.fill('#acc_usuario', 'perez'); await pg.fill('#acc_clave', 'Clave-de-prueba-1'); await pg.fill('#acc_clave2', 'Clave-de-prueba-1'); await pg.check('#acepta'); await pg.click('#crear');
  await pg.waitForSelector('[data-paso="listo"]:not([hidden])');
  const d = pedidos.find(x => x.accion === 'alta_crear').datos;
  assert.strictEqual(d.propietario, true); assert.strictEqual(d.direccion, ''); assert.strictEqual(d.instagram, ''); assert.strictEqual(d.link_maps, '');
  assert.match(d.lista, /Visita/); assert.strictEqual(d.profesionales[0].nombre, 'Juan');
  assert.ok(Object.values(d.horario).some(h => h.abre), 'manda un horario de visitas por defecto');
  assert.match(await txt(pg, '#sigue'), /propiedades, contratos/);
  await pg.screenshot({ path: out + '/4-propietario-listo.png', fullPage: true });
  await pg.close();

  // 2) Sin plan (modo prueba): pregunta quién contrata. Administración: textos de alquileres, nada de uñas.
  pedidos = [];
  pg = await nueva();
  await pg.goto(raiz + 'alta.html?r=alquileres&k=ADMIN');
  await pg.waitForSelector('#empezar:not([disabled])');
  await pg.click('#empezar');
  assert.strictEqual(await vis(pg, '#campoQuien'), true);
  await pg.fill('#nombre', 'Adm. Ficticia'); await pg.fill('#whatsapp_local', '11 0000 0002');
  await pg.click('[data-paso="negocio"] [data-sig]');
  assert.strictEqual(await vis(pg, '[data-paso="negocio"]'), true, 'sin elegir no avanza');
  await pg.click('#quien label:nth-child(2)');
  assert.strictEqual(await vis(pg, '#direccion'), true);
  await pg.screenshot({ path: out + '/5-admin-datos.png', fullPage: true });
  await pg.click('[data-paso="negocio"] [data-sig]');
  assert.strictEqual(await txt(pg, '#horarioTitulo'), '¿En qué horario atendés?');
  await pg.click('[data-paso="horario"] [data-sig]');
  const lista = await pg.$eval('[data-paso="lista"]', e => e.innerText + ' ' + [].map.call(e.querySelectorAll('[placeholder]'), i => i.placeholder).join(' '));
  assert.doesNotMatch(lista, /uñas|pies|pestañas/i);
  assert.match(await txt(pg, '#listaTitulo'), /Visitas/);
  assert.strictEqual(await vis(pg, '#bloqueSubir'), false);
  await pg.fill('#profes input[data-k="nombre"]', 'Ana');
  await pg.screenshot({ path: out + '/6-admin-visitas.png', fullPage: true });
  await pg.click('[data-paso="lista"] [data-sig]'); await pg.click('[data-paso="funciones"] [data-sig]');
  assert.match(await txt(pg, '#resumen'), /Atiende/);
  await pg.close();

  // 3) Volver a elegir propietario desde el paso de datos en otra sesión y cambiar a Peluquería: vuelven los campos.
  pg = await nueva();
  await pg.goto(raiz + 'alta.html?k=ADMIN2');
  await pg.waitForSelector('#empezar:not([disabled])');
  await pg.click('#empezar'); await pg.click('[data-tipo="Administración de alquileres"]'); await pg.click('#sigRubro');
  await pg.click('#quien label:nth-child(1)');
  assert.strictEqual(await vis(pg, '#direccion'), false);
  await pg.click('[data-paso="negocio"] [data-atras]'); await pg.click('[data-tipo="Peluquería"]'); await pg.click('#sigRubro');
  assert.strictEqual(await vis(pg, '#direccion'), true); assert.strictEqual(await vis(pg, '#campoQuien'), false);
  await pg.close();
  await b.close();
  console.log('OK: alta de propietario');
})().catch(e => { console.error(e); process.exit(1); });
