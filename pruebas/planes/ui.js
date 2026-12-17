// Prueba visual de invitar.html con la API simulada. Correr: node pruebas/planes/ui.js (deja capturas en /tmp/planes)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.env.OUT || '/tmp/planes'; fs.mkdirSync(out, { recursive: true });
const CAT = { planes: [['pagina', 'Plan Página', 45000, ['facturacion']], ['n1', 'Nivel 1 · Recepcionista IA', 125000, ['bot', 'facturacion']], ['n2', 'Nivel 2 · Agendador y CRM', 160000, ['bot', 'asistente', 'facturacion']], ['n3', 'Nivel 3 · Reactivador', 220000, ['bot', 'asistente', 'reactivador', 'facturacion']],
    ['aq0', 'Alquileres · Propietario (hasta 5 contratos)', 15000, ['facturacion'], 'alq'], ['aq1', 'Alquileres · Administración (hasta 40 contratos)', 45000, ['facturacion'], 'alq'], ['aq2', 'Alquileres · Administración + IA (hasta 100 contratos)', 120000, ['bot', 'asistente', 'facturacion'], 'alq'], ['aq3', 'Alquileres · Inmobiliaria completa (hasta 250 contratos)', 180000, ['bot', 'asistente', 'reactivador', 'facturacion'], 'alq']].map(p => ({ k: p[0], n: p[1], precio: p[2], salon: { pagina: 75000, n1: 150000, n2: 185000, n3: 245000 }[p[0]] || 0, servicios: p[3], solo: p[4] || '' })),
  servicios: [{ k: 'bot', n: 'Bot de WhatsApp e Instagram', d: 'Mensajes y Bot WhatsApp en el panel' }, { k: 'asistente', n: 'Asistente del panel', d: 'Cargar cambios rápido escribiendo' }, { k: 'reactivador', n: 'Reactivador de clientes', d: 'Seguimiento a 48 h y clientes que no vuelven' }, { k: 'facturacion', n: 'Facturación electrónica ARCA', d: 'Pestaña Facturas y botón Facturar' }, { k: 'salon', n: 'Gestión del salón', d: 'Mesas, mozos y propinas, pedir y llamar al mozo por QR', agregado: true, precio: 0, lista: true, solo: 'resto' }, { k: 'contratos50', n: '50 contratos más', d: 'Por encima del límite del plan de alquileres', agregado: true, precio: 15000, solo: 'alq' }, { k: 'web', n: 'Web a medida', d: 'Diseño propio y dominio (pago único)', agregado: true, precio: 600000, unico: true }] };
const pedidos = [];
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 430, height: 1500 }, deviceScaleFactor: 2 });
  await pg.route('https://script.google.com/**', async r => {
    const q = JSON.parse(r.request().postData() || '{}'); pedidos.push(q);
    let o = { ok: true };
    if (q.accion === 'pl_lista') o = { ok: true, catalogo: CAT, locales: [{ slug: 'la-esquina', plan: '', servicios: null }, { slug: 'estudio-bruma', plan: 'n2', servicios: ['bot', 'asistente', 'facturacion'] }], invitaciones: [] };
    if (q.accion === 'alta_lista') o = { ok: true, pub: 'https://local.nodelico.com/', invitaciones: [], locales: [{ slug: 'la-esquina', nombre: 'Cantina La Esquina', rubro: 'Restaurante', tipo: 'Restaurante', alta: '27/11/2026', activo: 'Sí' }, { slug: 'estudio-bruma', nombre: 'Estudio Bruma', rubro: 'Turnos', tipo: 'Peluquería', alta: '27/11/2026', activo: 'Sí' }] };
    if (q.accion === 'pl_invitar') o = { ok: true, codigo: 'abc', link: 'https://local.nodelico.com/alta.html?inv=abc' };
    if (q.accion === 'pl_guardar') o = { ok: true, plan: q.plan, servicios: q.servicios };
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
  });
  await pg.route('https://fonts.**', r => r.abort());
  await pg.goto('file://' + path.resolve(__dirname, '../../invitar.html') + '?k=ADMIN');
  await pg.waitForSelector('.planes button');
  await pg.fill('#para', 'Pizzería Don Ficticio'); await pg.selectOption('#rubro', 'Restaurante');
  await pg.click('#crear'); const e1 = await pg.textContent('#error'); if (!/plan/.test(e1)) throw new Error('falta aviso de plan');
  await pg.click('#planNuevo [data-p="n2"]'); await pg.check('#planNuevo [data-s="salon"]');
  const tot = await pg.textContent('#planNuevo .total'); if (!/185\.000/.test(tot)) throw new Error('total ' + tot);
  await pg.screenshot({ path: out + '/1-invitar-plan.png', fullPage: true });
  await pg.click('#crear'); await pg.waitForSelector('#resultado:not([hidden])');
  const inv = pedidos.find(p => p.accion === 'pl_invitar'); if (inv.plan !== 'n2' || inv.servicios.join() !== 'bot,asistente,facturacion,salon') throw new Error(JSON.stringify(inv));
  // Peluquería: Gestión del salón no aparece ni se manda.
  await pg.selectOption('#rubro', 'Peluquería'); if (await pg.$('#planNuevo [data-s="salon"]')) throw new Error('salón en peluquería');
  // Generales: no aparecen planes de alquileres ni contratos extra.
  if (await pg.$('#planNuevo [data-p="aq1"]') || await pg.$('#planNuevo [data-s="contratos50"]')) throw new Error('alquileres en peluquería');
  // Alquileres: solo sus 4 planes, con contratos extra.
  await pg.selectOption('#rubro', 'Administración de alquileres');
  // Primero ¿Quién contrata?: Propietario elige solo el plan Propietario; Inmobiliaria muestra los otros 3.
  if (await pg.$('#planNuevo [data-p]')) throw new Error('planes antes de elegir quién contrata');
  await pg.click('#planNuevo [data-q="prop"]');
  if (await pg.$$eval('#planNuevo [data-p]', bs => bs.map(x => x.dataset.p + (x.classList.contains('on') ? '*' : '')).join()) !== 'aq0*') throw new Error('propietario');
  await pg.screenshot({ path: out + '/3a-invitar-propietario.png', fullPage: true });
  await pg.click('#planNuevo [data-q="inmo"]');
  const ks = await pg.$$eval('#planNuevo [data-p]', bs => bs.map(x => x.dataset.p).join()); if (ks !== 'aq1,aq2,aq3') throw new Error('planes alq ' + ks);
  await pg.click('#planNuevo [data-p="aq2"]'); await pg.check('#planNuevo [data-s="contratos50"]');
  const tq = await pg.textContent('#planNuevo .total'); if (!/135\.000/.test(tq)) throw new Error('total alq ' + tq);
  await pg.screenshot({ path: out + '/3-invitar-alquileres.png', fullPage: true });
  await pg.selectOption('#rubro', 'Peluquería');
  await pg.waitForSelector('.btn-plan');
  await pg.click('.btn-plan.sin'); await pg.waitForSelector('.editor');
  await pg.click('.editor [data-p="pagina"]');
  // Restaurante: al elegir plan, la Gestión del salón viene marcada y el precio pasa a la lista con salón
  const t2 = await pg.textContent('.editor .total'); if (!/75\.000/.test(t2)) throw new Error('total con salón ' + t2);
  await pg.screenshot({ path: out + '/2-editar-local.png', fullPage: true });
  await pg.click('.editor .acciones .btn:not(.sec)');
  await pg.waitForFunction(() => !document.querySelector('.editor'));
  const g = pedidos.find(p => p.accion === 'pl_guardar'); if (g.slug !== 'la-esquina' || g.plan !== 'pagina' || g.servicios.join() !== 'facturacion,salon') throw new Error(JSON.stringify(g));
  console.log('UI OK', await pg.textContent('.btn-plan'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
