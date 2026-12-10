// Pantallas de usuario y contraseña con el panel real (panel.html + cargar.js + acceso.js) y el código de Apps Script
// corriendo con planillas falsas (mismo armado que acceso.test.js). node pruebas/acceso/ui.js [carpeta de capturas]
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { crear, libro, fmt } = require('../caja/mock');
const RAIZ = path.join(__dirname, '../..'), VIVO = path.join(RAIZ, 'apps-script/_vivo'), SHOTS = process.argv[2] || '';
const orden = JSON.parse(fs.readFileSync(path.join(VIVO, 'orden.json'), 'utf8'));
const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows), dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const B = {
  S1: libro('S1', {
    'Configuración': H('Config', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['comercio_id', '', 'TURN-T', ''], ['nombre_local', '', 'Estudio Prueba', ''], ['tipo_negocio', '', 'Peluquería', ''], ['codigo_panel', '', 'DUENO12345', ''], ['mod_turnos', '', 'Sí', '']]),
    Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Comisión %', 'Código acceso']), [['Ana', 'Color'].concat(dias.map(_ => '10-19'), ['Sí', '40', '']), ['Beto', 'Corte'].concat(dias.map(_ => '10-19'), ['Sí', '30', ''])]),
    Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Disponible', 'Online', 'Profesionales', 'Seña ($)'], [['Corte', 'Corte', '', '30', '12000', 'No', 'Sí', 'Sí', 'Todos', '']]),
    Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'], [
      ['TURN-T', 'T-1', dmy(hoy), '10:00', '30', 'Corte', 'Ana', 'Laura Prueba', '5491100000001', '12000', 'Confirmado', 'Panel', ''],
      ['TURN-T', 'T-2', dmy(hoy), '11:00', '30', 'Corte', 'Beto', 'Juan Prueba', '5491100000002', '12000', 'Confirmado', 'Panel', '']]),
    Clientes: H('C', ['Comercio_ID', 'WhatsApp', 'Nombre', 'Visitas', 'Último turno', 'Profesional habitual', 'Alergias o cuidados', 'Preferencias', 'Baja'], []),
    Opiniones: H('O', ['ID', 'Fecha y hora', 'Estrellas', 'Comentario', 'Profesional', 'Estado'], []),
    Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], []),
    Lista_Espera: H('E', ['ID', 'Fecha alta', 'Nombre', 'WhatsApp', 'Servicio', 'Profesional', 'Cuándo le sirve', 'Estado', 'Notas'], [])
  }),
  LOC: libro('LOC', { Locales: H('L', ['Slug', 'Nombre', 'Planilla', 'Rubro', 'Tipo', 'Activo', 'Comercio_ID', 'Responsable', 'Email', 'Origen'], [['prueba', 'Estudio Prueba', 'S1', 'Turnos', 'Peluquería', 'Sí', 'TURN-T', 'Marta Prueba', 'marta@prueba.test', 'Formulario']]) })
};
const PROPS = { LOCALES_ID: 'LOC', API_URL: 'https://script.google.com/macros/s/x/exec', PUB_URL: 'https://local.nodelico.com/', PANEL_URL: 'https://local.nodelico.com/panel.html', TURNOS_SECRETO: 'secreto-de-prueba-123' };
const ctx = crear(orden.map(f => path.join(VIVO, f)), B, PROPS);
const salida = t => { const o = { t, getContent: () => o.t, setContent(x) { o.t = x; return o; }, setMimeType() { return o; }, setTitle() { return o; }, addMetaTag() { return o; }, setXFrameOptionsMode() { return o; } }; return o; };
ctx.ContentService = { MimeType: { JSON: 'J' }, createTextOutput: salida }; ctx.HtmlService = { XFrameOptionsMode: {}, createHtmlOutput: salida };
ctx.Sheets = {}; ctx.Session = { getScriptTimeZone: () => 'America/Argentina/Buenos_Aires' }; ctx.MailApp = { sendEmail() {} };
const TIPOS = { html: 'text/html', js: 'application/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const errores = [];
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓ ' + m); };
(async () => {
  const nav = await chromium.launch();
  async function equipo(vp, nombre, scheme) {
    const c = await nav.newContext({ viewport: vp, deviceScaleFactor: SHOTS ? 2 : 1, colorScheme: scheme || 'light' });
    await c.route('**/*', rt => {
      const r = rt.request(), u = new URL(r.url());
      if (u.hostname === 'local.nodelico.com') {
        const f = path.join(RAIZ, u.pathname === '/' ? 'index.html' : u.pathname);
        if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'no' });
        return rt.fulfill({ status: 200, contentType: TIPOS[f.split('.').pop()] || 'text/plain', body: fs.readFileSync(f) });
      }
      if (u.hostname === 'script.google.com') {
        const q = Object.fromEntries(u.searchParams);
        const t = r.method() === 'POST' ? ctx.doPost({ parameter: {}, postData: { contents: r.postData() } }).t : ctx.doGet({ parameter: q }).t;
        return rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: t });
      }
      return rt.abort();
    });
    const p = await c.newPage(); p.on('pageerror', e => errores.push(nombre + ': ' + e.message));
    return p;
  }
  const foto = (p, x) => SHOTS && p.screenshot({ path: path.join(SHOTS, x + '.png') });
  console.log('Pantallas de acceso al panel');

  // 1. El dueño abre su link de siempre: crea su usuario y entra.
  const pc = await equipo({ width: 1280, height: 800 }, 'dueño');
  await pc.goto('https://local.nodelico.com/panel.html?l=prueba&k=DUENO12345');
  await pc.waitForSelector('text=Protegé tu panel');
  ok(await pc.inputValue('#nla-u') === 'marta' && await pc.inputValue('#nla-m') === 'marta@prueba.test', 'primer ingreso: pide crear usuario (sugiere usuario y mail)');
  await foto(pc, '01_crear_pc');
  await pc.fill('#nla-c', 'Peluqueria-2026'); await pc.fill('#nla-c2', 'Peluqueria-2027'); await pc.click('#nla-b');
  ok(/no coinciden/.test(await pc.textContent('#nla-e')), 'avisa si las contraseñas no coinciden');
  await pc.fill('#nla-c2', 'Peluqueria-2026'); await pc.click('#nla-b');
  await pc.waitForSelector('#nla-cuenta', { timeout: 15000 });
  ok(!/k=/.test(pc.url()), 'entra al panel y el link ya no muestra el código');
  await pc.waitForTimeout(800); await foto(pc, '02_panel_con_cuenta_pc');

  // 2. Usuarios y accesos: suma a Beto (profesional).
  await pc.click('#nla-cuenta'); await pc.waitForSelector('#nla-nuevo');
  await foto(pc, '03_cuenta_pc');
  await pc.click('#nla-nuevo'); await pc.selectOption('#nla-nr', 'Profesional'); await pc.selectOption('#nla-np', 'Beto');
  ok(await pc.inputValue('#nla-nn') === 'Beto' && await pc.inputValue('#nla-nu') === 'beto.prueba', 'sumar persona: completa nombre y usuario solos');
  await pc.fill('#nla-nc', 'Tijera-2026'); await foto(pc, '04_sumar_pc');
  await pc.click('#nla-nb'); await pc.waitForSelector('text=Pasale estos datos');
  ok((await pc.textContent('.nla-datos')).includes('Tijera-2026'), 'muestra los datos para pasarle (una sola vez)');
  await foto(pc, '05_datos_pc');
  await pc.click('#nla-dl');
  ok((await pc.textContent('.nla-lista')).includes('beto.prueba'), 'Beto aparece en la lista');

  // 3. Otro equipo con el link viejo: pide entrar. Beto entra y ve su agenda.
  const cel = await equipo({ width: 390, height: 844 }, 'beto');
  await cel.goto('https://local.nodelico.com/panel.html?l=prueba&k=DUENO12345');
  await cel.waitForSelector('#nla-f');
  ok((await cel.textContent('#nla-local')) === 'Estudio Prueba', 'link viejo en otro equipo: pide usuario y contraseña');
  await foto(cel, '06_entrar_cel');
  await cel.fill('#nla-u', 'beto.prueba'); await cel.fill('#nla-c', 'mal-mal-mal'); await cel.click('#nla-b');
  await cel.waitForSelector('text=no coinciden'); await foto(cel, '07_error_cel');
  ok(true, 'contraseña equivocada: avisa');
  await cel.fill('#nla-c', 'Tijera-2026'); await cel.click('#nla-b');
  await cel.waitForSelector('#nla-cuenta', { timeout: 15000 }); await cel.waitForTimeout(800);
  await foto(cel, '08_panel_beto_cel');
  await cel.click('#nla-cuenta'); await cel.waitForTimeout(300);
  ok(!(await cel.$('#nla-eq')) && !!(await cel.$('#nla-mc-ab')), 'Beto no ve Usuarios y accesos; sí puede cambiar su contraseña');
  await foto(cel, '09_cuenta_beto_cel');
  await cel.keyboard.press('Escape');

  // 4. El dueño apaga a Beto: en su celular aparece "Tu sesión se cerró" al próximo pedido.
  await pc.click('[data-act="beto.prueba"]'); await pc.waitForTimeout(400);
  await cel.evaluate(() => fetch('https://script.google.com/macros/s/x/exec', { method: 'POST', body: JSON.stringify({ accion: 'panel_agenda', slug: 'prueba', k: nlAcceso.ses.t }) }));
  await cel.waitForSelector('text=Tu sesión se cerró'); await foto(cel, '10_sesion_cerrada_cel');
  ok(true, 'acceso apagado: el celular de Beto avisa y vuelve a pedir entrar');

  // 5. Pantalla de entrar en modo oscuro (celular).
  const os = await equipo({ width: 390, height: 844 }, 'oscuro', 'dark');
  await os.goto('https://local.nodelico.com/panel.html?l=prueba'); await os.waitForSelector('#nla-f'); await os.waitForTimeout(300);
  await os.click('#nla-olv'); await os.fill('#nla-u', 'marta'); await os.click('#nla-b'); await os.waitForSelector('#nla-ok:not([hidden])');
  ok(/m•+@prueba\.test/.test(await os.textContent('#nla-ok')), 'olvidé mi contraseña: avisa a qué mail se mandó');
  await foto(os, '11_olvide_oscuro_cel');

  const reales = errores.filter(e => !/Failed to fetch/.test(e)); // lo de afuera (Cloudflare, fuentes) está cortado a propósito
  ok(!reales.length, 'sin errores de JavaScript ' + reales.join(' | '));
  await nav.close();
  console.log(n + ' pruebas OK');
})().catch(e => { console.error(e); process.exit(1); });
