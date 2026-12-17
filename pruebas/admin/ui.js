// Prueba visual de admin.html con la API simulada. Correr: node pruebas/admin/ui.js (capturas en /tmp/admin)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.env.OUT || '/tmp/admin'; fs.mkdirSync(out, { recursive: true });
const CAT = { planes: [['pagina', 'Plan Página', 45000, ['facturacion']], ['n1', 'Nivel 1 · Recepcionista IA', 125000, ['bot', 'facturacion']], ['n2', 'Nivel 2 · Agendador y CRM', 160000, ['bot', 'asistente', 'facturacion']], ['n3', 'Nivel 3 · Reactivador', 220000, ['bot', 'asistente', 'reactivador', 'facturacion']]].map(p => ({ k: p[0], n: p[1], precio: p[2], salon: { pagina: 75000, n1: 150000, n2: 185000, n3: 245000 }[p[0]], servicios: p[3] })),
  servicios: [{ k: 'bot', n: 'Bot de WhatsApp e Instagram', d: 'Mensajes y Bot WhatsApp en el panel' }, { k: 'asistente', n: 'Asistente del panel', d: 'Cargar cambios rápido escribiendo' }, { k: 'reactivador', n: 'Reactivador de clientes', d: 'Seguimiento a 48 h y clientes que no vuelven' }, { k: 'facturacion', n: 'Facturación electrónica ARCA', d: 'Pestaña Facturas y botón Facturar' }, { k: 'salon', n: 'Gestión del salón', d: 'Mesas, mozos y propinas, pedir y llamar al mozo por QR', agregado: true, precio: 0, lista: true, solo: 'resto' }, { k: 'web', n: 'Web a medida', d: 'Diseño propio y dominio (pago único)', agregado: true, precio: 600000, unico: true }] };
const L = (o) => Object.assign({ rubro: 'Turnos', tipo: 'Peluquería', alta: '02/12/2026', origen: 'Formulario', demo: false, activo: true, responsable: '', email: '', wa: '', bot: false, bot_numero: '', instagram: false, plan: '', servicios: null, abono: 0, notas: '', cobro: '' }, o, { pagina: 'https://' + o.slug + '.nodelico.com/', planilla: 'https://docs.google.com/spreadsheets/d/X' + o.slug + '/edit' });
let LOCS = [
  L({ slug: 'pizzeria-ficticia-real', nombre: 'Pizzería Don Ficticio', rubro: 'Restaurante', tipo: 'Pizzería', responsable: 'Ana Prueba', email: 'ana@ejemplo.com', wa: '1100000000', bot: true, bot_numero: 'real', plan: 'n2', servicios: ['bot', 'asistente', 'facturacion', 'salon'], abono: 205000, cobro: '10/01/2027', notas: 'Quiere fotos en la carta' }),
  L({ slug: 'pelu-norte', nombre: 'Pelu Norte Ficticia', responsable: 'Leo Prueba', wa: '1100000001' }),
  L({ slug: 'estetica-luz', nombre: 'Estética Luz Ficticia', tipo: 'Estética', activo: false, plan: 'n1', servicios: ['bot', 'facturacion'], abono: 125000 }),
  L({ slug: 'la-esquina', nombre: 'Cantina La Esquina (demo)', rubro: 'Restaurante', tipo: 'Restaurante', demo: true, bot: true, bot_numero: 'prueba' })
];
const pedidos = [];
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1100, height: 1300 }, deviceScaleFactor: 1 });
  pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
  pg.on('dialog', d => d.accept());
  await pg.route('https://script.google.com/**', async r => {
    const q = JSON.parse(r.request().postData() || '{}'); pedidos.push(q);
    let o = { ok: true };
    if (q.k !== 'ADMIN') o = { ok: false, error: 'Código de administrador incorrecto' };
    else if (q.accion === 'ad_lista') o = { ok: true, catalogo: CAT, pub: 'https://local.nodelico.com/', locales: LOCS, resumen: { clientes: 3, activos: 2, pausados: 1, demos: 1, sin_plan: 1, abono: 205000, bot_real: 1, invitaciones_sin_usar: 2, por_plan: { n2: 1 } } };
    else if (q.accion === 'ad_detalle') o = { ok: true, pagina: 'https://' + q.slug + '.nodelico.com/', panel: 'https://local.nodelico.com/panel.html?l=' + q.slug + '&k=K1', qr_mesas: q.slug.indexOf('pizz') >= 0 ? 'https://local.nodelico.com/panel.html?l=' + q.slug + '&k=K1&vista=qr' : undefined, carpeta: 'https://drive.google.com/drive/folders/C', compartir: q.slug.indexOf('pizz') >= 0 ? 'https://script.google.com/x?alta=alta_compartir' : undefined };
    else if (q.accion === 'ad_guardar') { const l = LOCS.find(x => x.slug === q.slug); if (q.archivado) { l.activo = false; l.bot = false; } ['activo', 'bot', 'notas', 'cobro', 'archivado'].forEach(k => { if (q[k] !== undefined) l[k] = q[k]; }); o = { ok: true, local: l }; }
    else if (q.accion === 'pl_guardar') { const l = LOCS.find(x => x.slug === q.slug); l.plan = q.plan; l.servicios = q.servicios; l.abono = 45000; o = { ok: true, plan: q.plan, servicios: q.servicios }; }
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
  });
  await pg.route('https://fonts.**', r => r.abort());
  const url = 'file://' + path.resolve(__dirname, '../../admin.html');
  await pg.goto(url + '?k=ADMIN');
  await pg.waitForSelector('.loc');
  const n = await pg.$$eval('.loc', x => x.length); if (n !== 3) throw new Error('clientes ' + n); // la demo no aparece en Clientes
  await pg.screenshot({ path: out + '/1-lista.png', fullPage: true });
  await pg.click('[data-slug="pizzeria-ficticia-real"] .gestionar');
  await pg.waitForSelector('[data-links] .lk b');
  const links = await pg.$$eval('[data-links] .lk b', x => x.map(e => e.textContent));
  for (const t of ['Página', 'Panel del dueño', 'QR de mesas', 'Planilla', 'Carpeta en Drive', 'Kit del local', 'Planilla al dueño']) if (links.indexOf(t) < 0) throw new Error('falta link ' + t + ': ' + links);
  const kit = await pg.getAttribute('[data-links] .lk:has(b:text("Kit del local")) a', 'href');
  const dk = Object.fromEntries(new URL(kit).searchParams); // link corto y legible (sin base64)
  if (kit.includes('#') || dk.r !== 'restaurante' || dk.k !== 'K1' || dk.l !== 'pizzeria-ficticia-real' || dk.n !== 'Pizzería Don Ficticio' || dk.m !== '1') throw new Error('kit ' + kit);
  await pg.screenshot({ path: out + '/2-gestionar.png', fullPage: true });
  // Notas
  await pg.fill('[data-notas]', 'Llamar el lunes'); await pg.click('[data-gnotas]');
  await pg.waitForFunction(() => document.querySelector('[data-slug="pizzeria-ficticia-real"] .etq[title="Llamar el lunes"]'));
  // Pausar
  await pg.click('[data-slug="pizzeria-ficticia-real"] .switch:has([data-activo])');
  await pg.waitForSelector('[data-slug="pizzeria-ficticia-real"].pausado');
  const g = pedidos.filter(p => p.accion === 'ad_guardar'); if (g[1].activo !== false) throw new Error(JSON.stringify(g));
  // Sin plan → guardar Página
  await pg.click('#filtros [data-f="sinplan"]');
  const sp = await pg.$$eval('.loc h3', x => x.map(e => e.textContent)); if (sp.join() !== 'Pelu Norte Ficticia') throw new Error('sin plan ' + sp);
  await pg.click('[data-slug="pelu-norte"] .gestionar'); await pg.click('[data-slug="pelu-norte"] [data-p="pagina"]');
  if (await pg.$('[data-slug="pelu-norte"] [data-s="salon"]')) throw new Error('salón en peluquería');
  await pg.click('[data-slug="pelu-norte"] [data-gplan]');
  await pg.waitForFunction(() => !document.querySelector('[data-slug="pelu-norte"]') || document.querySelector('[data-slug="pelu-norte"] .etq.plan'));
  const pl = pedidos.find(p => p.accion === 'pl_guardar'); if (pl.plan !== 'pagina' || pl.servicios.join() !== 'facturacion') throw new Error(JSON.stringify(pl));
  // Buscar y demos
  await pg.click('#filtros [data-f="todos"]'); await pg.fill('#buscar', 'esquina');
  const bq = await pg.$$eval('.loc h3', x => x.map(e => e.textContent)); if (bq.join() !== 'Cantina La Esquina (demo)') throw new Error('buscar ' + bq);
  // Pausar/activar desde la tarjeta
  await pg.fill('#buscar', ''); await pg.click('#filtros [data-f="clientes"]');
  await pg.click('[data-slug="estetica-luz"] [data-pausa]');
  await pg.waitForFunction(() => document.querySelector('[data-slug="estetica-luz"] [data-pausa]').textContent === 'Pausar');
  // Eliminar (archivar) y recuperar
  await pg.click('[data-slug="pelu-norte"] .gestionar').catch(() => {});
  if (!await pg.$('[data-slug="pelu-norte"] .detalle')) await pg.click('[data-slug="pelu-norte"] .gestionar');
  await pg.click('[data-slug="pelu-norte"] [data-archivar="1"]');
  await pg.waitForFunction(() => !document.querySelector('[data-slug="pelu-norte"]'));
  await pg.click('#filtros [data-f="archivados"]'); await pg.waitForSelector('[data-slug="pelu-norte"] [data-recuperar]');
  await pg.screenshot({ path: out + '/4-eliminados.png', fullPage: true });
  await pg.click('[data-slug="pelu-norte"] [data-recuperar]');
  await pg.waitForFunction(() => !document.querySelector('[data-slug="pelu-norte"]'));
  await pg.click('#filtros [data-f="clientes"]');
  // Modo oscuro
  await pg.emulateMedia({ colorScheme: 'dark' });
  await pg.click('[data-slug="pizzeria-ficticia-real"] .gestionar').catch(() => {});
  await pg.screenshot({ path: out + '/5-oscuro.png', fullPage: true });
  await pg.emulateMedia({ colorScheme: 'light' });
  // Celular
  await pg.setViewportSize({ width: 390, height: 900 }); await pg.fill('#buscar', ''); await pg.click('#filtros [data-f="clientes"]');
  await pg.screenshot({ path: out + '/3-celular.png', fullPage: true });
  // Sin clave: pide código
  const p2 = await b.newPage(); await p2.route('https://fonts.**', r => r.abort()); await p2.goto(url);
  if (await p2.isHidden('#entrar')) throw new Error('debería pedir código');
  console.log('UI OK');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
