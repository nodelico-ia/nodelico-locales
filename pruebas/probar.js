// Pruebas automáticas del frontend (alta, cartel y demos), con el backend simulado.
// Uso: node pruebas/probar.js   (necesita Playwright instalado)
// No toca Apps Script ni Google: todas las llamadas a script.google.com se responden acá con datos ficticios.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), BASE = 'http://nodelico.test/';
const TIPOS = { html: 'text/html', js: 'application/javascript', css: 'text/css', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
const QR_FALSO = 'window.QRCode=function(el,o){var c=document.createElement("canvas");c.width=c.height=64;el.appendChild(c)};window.QRCode.CorrectLevel={M:0};';

let fallas = 0, total = 0;
function ok(cond, nombre) { total++; if (cond) console.log('  ✓ ' + nombre); else { fallas++; console.log('  ✗ ' + nombre); } }

async function pagina(navegador, api) {
  const p = await navegador.newPage({ viewport: { width: 390, height: 844 } });
  const errores = []; p.on('pageerror', e => errores.push(e.message));
  await p.route(/^http:\/\/nodelico\.test\//, r => {
    const f = path.join(RAIZ, decodeURIComponent(new URL(r.request().url()).pathname).replace(/\/$/, '/index.html')), ext = f.split('.').pop();
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'no' });
    r.fulfill({ status: 200, contentType: TIPOS[ext] || 'text/plain', body: fs.readFileSync(f) });
  });
  await p.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: QR_FALSO }));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await p.route(/script\.google\.com/, r => api(r));
  return { p, errores };
}
const json = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });

(async () => {
  const nav = await chromium.launch();

  console.log('Alta sin invitación');
  {
    const { p, errores } = await pagina(nav, r => json(r, { ok: false }));
    await p.goto(BASE + 'alta.html');
    ok(/necesitás el link/.test(await p.textContent('#estadoInv')), 'pide el link de invitación');
    ok(await p.isDisabled('#empezar'), 'no deja empezar');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Alta completa de una peluquería ficticia');
  {
    let enviado = null;
    const { p, errores } = await pagina(nav, r => {
      const u = r.request().url();
      if (/alta=alta_invitacion/.test(u)) return json(r, { ok: true, para: 'Peluquería Ficticia', rubro: 'Peluquería' });
      const b = JSON.parse(r.request().postData() || '{}');
      if (b.accion === 'alta_crear') { enviado = b; return json(r, { ok: true, nombre: b.datos.nombre, slug: 'peluqueria-ficticia', rubro: 'turnos', pagina: 'https://nodelico.test/?l=peluqueria-ficticia', panel: 'https://nodelico.test/panel.html?l=peluqueria-ficticia&k=abc123' }); }
      return json(r, { ok: false, error: 'acción no simulada' });
    });
    await p.goto(BASE + 'alta.html?inv=INV-PRUEBA');
    await p.waitForFunction(() => !document.getElementById('empezar').disabled);
    ok(/Peluquería Ficticia/.test(await p.textContent('#estadoInv')), 'muestra para quién es la invitación');
    await p.click('#empezar');
    if (await p.isVisible('[data-paso="rubro"]')) await p.click('[data-paso="rubro"] [data-sig]'); // con rubro en la invitación se saltea
    ok(await p.isVisible('[data-paso="negocio"]'), 'el rubro vino elegido desde la invitación');
    ok(await p.inputValue('#nombre') === 'Peluquería Ficticia', 'el nombre vino de la invitación');
    await p.click('[data-paso="negocio"] [data-sig]');
    ok(/WhatsApp/.test(await p.textContent('[data-paso="negocio"] .aviso-paso')), 'sin WhatsApp no avanza y lo avisa');
    await p.fill('#whatsapp_local', '11 5555 0000');
    await p.click('[data-paso="negocio"] [data-sig]');
    ok(await p.isVisible('[data-paso="horario"]'), 'con WhatsApp avanza al horario');
    await p.click('[data-paso="horario"] [data-sig]');
    await p.fill('#lista', 'Cortes\nCorte 30 min $10.000\nColor completo 90 min $30.000');
    await p.click('[data-paso="lista"] [data-sig]');
    ok(/persona/.test(await p.textContent('[data-paso="lista"] .aviso-paso')), 'sin equipo no avanza y lo avisa');
    await p.fill('#profes .profe input >> nth=0', 'Ana Prueba');
    await p.click('[data-paso="lista"] [data-sig]');
    await p.click('[data-paso="funciones"] [data-sig]');
    ok(await p.isVisible('[data-paso="revisar"]'), 'llega a revisar');
    await p.fill('#acc_usuario', 'prueba'); await p.fill('#acc_clave', 'Clave-de-prueba-1'); await p.fill('#acc_clave2', 'Clave-de-prueba-1');
    await p.check('#acepta');
    await p.click('#crear');
    await p.waitForSelector('[data-paso="listo"]:not([hidden])');
    ok(enviado && enviado.inv === 'INV-PRUEBA', 'manda la invitación al crear');
    ok(enviado && enviado.datos.rubro === 'turnos' && enviado.datos.tipo === 'Peluquería', 'manda rubro y tipo');
    ok(enviado && enviado.datos.profesionales.length === 1 && enviado.datos.profesionales[0].nombre === 'Ana Prueba', 'manda el equipo');
    ok(enviado && enviado.datos.acepta === true, 'manda la aceptación de la Ley 25.326');
    ok(/ya tiene su página/.test(await p.textContent('#listoTitulo')), 'muestra la pantalla final');
    ok(await p.isVisible('#bajarCartel'), 'ofrece el cartel para imprimir');
    const [bajada] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.click('#bajarCartel')]);
    ok(!!bajada && /\.png$/i.test(bajada.suggestedFilename()), 'el cartel se descarga como imagen (' + (bajada ? bajada.suggestedFilename() : 'nada') + ')');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Alta de una cancha ficticia');
  {
    let enviado = null;
    const { p, errores } = await pagina(nav, r => {
      const u = r.request().url();
      if (/alta=alta_invitacion/.test(u)) return json(r, { ok: true, para: 'Complejo Prueba', rubro: 'Cancha / complejo' });
      const b = JSON.parse(r.request().postData() || '{}');
      if (b.accion === 'alta_crear') { enviado = b; return json(r, { ok: true, nombre: b.datos.nombre, slug: 'complejo-prueba', rubro: 'turnos', pagina: 'https://nodelico.test/?l=complejo-prueba', panel: 'https://nodelico.test/panel.html?l=complejo-prueba&k=abc123' }); }
      return json(r, { ok: false, error: 'acción no simulada' });
    });
    await p.goto(BASE + 'alta.html?inv=INV-CANCHA');
    await p.waitForFunction(() => !document.getElementById('empezar').disabled);
    await p.click('#empezar');
    ok(await p.evaluate(() => document.querySelector('[data-tipo="Cancha / complejo"]').classList.contains('on')), 'la invitación marca Cancha o complejo');
    ok(await p.evaluate(() => !document.querySelector('[data-tipo="Peluquería"]').classList.contains('on')), 'no marca peluquería');
    if (await p.isVisible('[data-paso="rubro"]')) await p.click('[data-paso="rubro"] [data-sig]'); // con rubro en la invitación se saltea
    await p.fill('#whatsapp_local', '11 5555 0001');
    await p.click('[data-paso="negocio"] [data-sig]');
    await p.click('[data-paso="horario"] [data-sig]');
    ok(/canchas/.test(await p.textContent('#profesTitulo')), 'pide canchas en lugar de personas');
    ok(/Fútbol 5/.test(await p.getAttribute('#lista', 'placeholder')), 'el ejemplo de servicios es de fútbol y pádel');
    await p.fill('#lista', 'Fútbol\nFútbol 5 - 60 min - $42.000');
    await p.click('[data-paso="lista"] [data-sig]');
    ok(/cancha/.test(await p.textContent('[data-paso="lista"] .aviso-paso')), 'sin canchas no avanza y lo avisa');
    await p.fill('#profes .profe input >> nth=0', 'Cancha 1');
    await p.click('#masProfe');
    await p.fill('#profes .profe >> nth=1 >> input >> nth=0', 'Pádel 1');
    await p.click('[data-paso="lista"] [data-sig]');
    await p.click('[data-paso="funciones"] [data-sig]');
    await p.fill('#acc_usuario', 'prueba'); await p.fill('#acc_clave', 'Clave-de-prueba-1'); await p.fill('#acc_clave2', 'Clave-de-prueba-1');
    await p.check('#acepta');
    await p.click('#crear');
    await p.waitForSelector('[data-paso="listo"]:not([hidden])');
    ok(enviado && enviado.datos.rubro === 'turnos' && enviado.datos.tipo === 'Cancha / complejo', 'manda turnos con tipo Cancha / complejo');
    ok(enviado && enviado.datos.profesionales.map(x => x.nombre).join(',') === 'Cancha 1,Pádel 1', 'manda las canchas');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Alta de un estudio de clases ficticio');
  {
    let enviado = null;
    const { p, errores } = await pagina(nav, r => {
      const u = r.request().url();
      if (/alta=alta_invitacion/.test(u)) return json(r, { ok: true, para: 'Estudio Prueba', rubro: 'Yoga' });
      const b = JSON.parse(r.request().postData() || '{}');
      if (b.accion === 'alta_crear') { enviado = b; return json(r, { ok: true, nombre: b.datos.nombre, slug: 'estudio-prueba', rubro: 'turnos', pagina: 'https://nodelico.test/?l=estudio-prueba&a=abc123', panel: 'https://nodelico.test/panel.html?l=estudio-prueba&k=abc123' }); }
      return json(r, { ok: false, error: 'acción no simulada' });
    });
    await p.goto(BASE + 'alta.html?inv=INV-CLASES');
    await p.waitForFunction(() => !document.getElementById('empezar').disabled);
    await p.click('#empezar');
    ok(await p.evaluate(() => document.querySelector('[data-tipo="Clases / estudio"]').classList.contains('on')), 'la invitación de yoga marca Clases, estudio o masajes');
    ok(await p.evaluate(() => [].map.call(document.querySelectorAll('#tipo option'), o => o.value).join(',')) === 'Clases / estudio,Masajes / terapias', 'ofrece clases o masajes');
    if (await p.isVisible('[data-paso="rubro"]')) await p.click('[data-paso="rubro"] [data-sig]'); // con rubro en la invitación se saltea
    await p.fill('#whatsapp_local', '11 5555 0002');
    await p.click('[data-paso="negocio"] [data-sig]');
    await p.click('[data-paso="horario"] [data-sig]');
    ok(await p.isVisible('#bloqueClases'), 'muestra el bloque de clases');
    await p.fill('#lista', '');
    await p.click('[data-paso="lista"] [data-sig]');
    ok(/clase/.test(await p.textContent('[data-paso="lista"] .aviso-paso')), 'sin clases ni servicios no avanza');
    await p.fill('#clases .clase >> nth=0 >> [data-k=clase]', 'Yoga');
    await p.click('[data-paso="lista"] [data-sig]');
    ok(/días/.test(await p.textContent('[data-paso="lista"] .aviso-paso')), 'pide los días de la clase');
    await p.fill('#clases .clase >> nth=0 >> [data-k=dias]', 'Lunes y miércoles');
    await p.fill('#clases .clase >> nth=0 >> [data-k=hora]', '19:00');
    await p.click('#masClase');
    await p.fill('#clases .clase >> nth=1 >> [data-k=clase]', 'Pilates');
    await p.fill('#clases .clase >> nth=1 >> [data-k=dias]', 'Martes a jueves');
    await p.fill('#clases .clase >> nth=1 >> [data-k=hora]', '18:30');
    await p.fill('#clases .clase >> nth=1 >> [data-k=cupo]', '6');
    await p.check('#clases_codigo_si');
    await p.click('[data-paso="lista"] [data-sig]');
    await p.click('[data-paso="funciones"] [data-sig]');
    ok(/2 clases por semana · solo con código/.test(await p.textContent('[data-paso="revisar"]')), 'el resumen cuenta las clases');
    await p.fill('#acc_usuario', 'prueba'); await p.fill('#acc_clave', 'Clave-de-prueba-1'); await p.fill('#acc_clave2', 'Clave-de-prueba-1');
    await p.check('#acepta');
    await p.click('#crear');
    await p.waitForFunction(() => !document.querySelector('[data-paso="listo"]').hidden, null, { timeout: 5000 }).catch(() => {});
    ok(enviado && enviado.datos.tipo === 'Clases / estudio' && enviado.datos.clases.length === 2 && enviado.datos.clases[1].cupo === '6' && enviado.datos.clases_codigo_si === true, 'manda las clases con cupo y el código');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Alta de solo opiniones y tarjeta');
  {
    let enviado = null;
    const { p, errores } = await pagina(nav, r => {
      const u = r.request().url();
      if (/alta=alta_invitacion/.test(u)) return json(r, { ok: true, para: 'Óptica Ficticia' });
      const b = JSON.parse(r.request().postData() || '{}');
      if (b.accion === 'alta_crear') { enviado = b; return json(r, { ok: true, nombre: b.datos.nombre, slug: 'optica-ficticia', rubro: 'restaurante', tipo: 'Opiniones y tarjeta', pagina: 'https://nodelico.test/?l=optica-ficticia', panel: 'https://nodelico.test/panel.html?l=optica-ficticia&k=abc123', nfc: 'https://nodelico.test/?l=optica-ficticia&t=x' }); }
      return json(r, { ok: false, error: 'acción no simulada' });
    });
    await p.goto(BASE + 'alta.html?inv=INV-SOLO');
    await p.waitForFunction(() => !document.getElementById('empezar').disabled);
    await p.click('#empezar');
    await p.click('[data-tipo="Opiniones y tarjeta"]');
    ok(await p.isHidden('#campoTipo'), 'no pide elegir otro tipo');
    if (await p.isVisible('[data-paso="rubro"]')) await p.click('[data-paso="rubro"] [data-sig]'); // con rubro en la invitación se saltea
    await p.fill('#whatsapp_local', '11 5555 0002');
    await p.click('[data-paso="negocio"] [data-sig]');
    await p.click('[data-paso="horario"] [data-sig]');
    ok(await p.isVisible('[data-paso="funciones"]'), 'saltea la carta y va directo a funciones');
    ok(await p.isHidden('#funRest'), 'no ofrece reservas, delivery ni mesas');
    ok(await p.isChecked('#fidelizacion'), 'la tarjeta viene prendida');
    await p.uncheck('#fidelizacion');
    await p.click('[data-paso="funciones"] [data-sig]');
    ok(/tarjeta/.test(await p.textContent('[data-paso="funciones"] .aviso-paso')), 'sin tarjeta ni reseñas no avanza');
    await p.check('#fidelizacion');
    await p.fill('#fidelizacion_premio', 'Limpieza de anteojos gratis');
    await p.fill('#link_resena', 'https://g.page/r/ficticio/review');
    await p.click('[data-paso="funciones"] [data-sig]');
    ok(!/Carta/.test(await p.textContent('#resumen')) && /opiniones y tarjeta/.test(await p.textContent('#resumen')), 'el resumen no muestra carta');
    await p.click('[data-paso="revisar"] [data-atras]');
    await p.click('[data-paso="funciones"] [data-atras]');
    ok(await p.isVisible('[data-paso="horario"]'), 'al volver también saltea la carta');
    await p.click('[data-paso="horario"] [data-sig]');
    await p.click('[data-paso="funciones"] [data-sig]');
    await p.fill('#acc_usuario', 'prueba'); await p.fill('#acc_clave', 'Clave-de-prueba-1'); await p.fill('#acc_clave2', 'Clave-de-prueba-1');
    await p.check('#acepta');
    await p.click('#crear');
    await p.waitForSelector('[data-paso="listo"]:not([hidden])');
    const d = enviado && enviado.datos;
    ok(d && d.rubro === 'restaurante' && d.tipo === 'Opiniones y tarjeta' && d.lista === '' && !d.reservas && !d.delivery && !d.retiro && !d.pedido_mesa && d.fidelizacion, 'manda solo opiniones y tarjeta, sin carta');
    ok(/NFC/.test(await p.textContent('#sigue')), 'los pasos siguientes hablan del NFC');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Carta desde fotos o PDF y medios de pago');
  {
    let pedido = null;
    const { p, errores } = await pagina(nav, r => {
      const u = r.request().url();
      if (/alta=alta_invitacion/.test(u)) return json(r, { ok: true, para: 'Bodegón Ficticio' });
      return json(r, { ok: false, error: 'acción no simulada' });
    });
    await p.route(/pikapod\.net\/webhook\/carta-ia/, r => {
      pedido = JSON.parse(r.request().postData() || '{}');
      return json(r, { ok: true, texto: 'ENTRADAS\nProvoleta a la parrilla - $ 9.800\nPRINCIPALES\nMilanesa napolitana con fritas - $ 17.500  ' });
    });
    await p.goto(BASE + 'alta.html?inv=INV-CARTA');
    await p.waitForFunction(() => !document.getElementById('empezar').disabled);
    await p.click('#empezar');
    await p.click('.opcion[data-rubro="restaurante"]:not([data-tipo])');
    if (await p.isVisible('[data-paso="rubro"]')) await p.click('[data-paso="rubro"] [data-sig]'); // con rubro en la invitación se saltea
    await p.fill('#whatsapp_local', '11 5555 0003');
    await p.click('[data-paso="negocio"] [data-sig]');
    await p.click('[data-paso="horario"] [data-sig]');
    ok(await p.isVisible('#cartaBoton'), 'ofrece subir fotos o PDF de la carta');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await p.setInputFiles('#cartaArchivos', [{ name: 'carta.png', mimeType: 'image/png', buffer: png }, { name: 'carta.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prueba') }]);
    await p.waitForFunction(() => /Listo/.test(document.getElementById('cartaEstado').textContent), null, { timeout: 5000 });
    ok(pedido && pedido.inv === 'INV-CARTA' && pedido.archivos.length === 2 && /^data:image\/jpeg/.test(pedido.archivos[0].data) && /^data:application\/pdf/.test(pedido.archivos[1].data), 'manda la foto achicada y el PDF con la invitación');
    ok(/Provoleta/.test(await p.inputValue('#lista')) && /2 platos/.test(await p.textContent('#cartaEstado')), 'completa la carta y cuenta 2 platos');
    ok(/2 platos/.test(await p.textContent('#vistaLista')), 'la vista previa muestra los platos leídos');
    await p.click('[data-paso="lista"] [data-sig]');
    ok(await p.isVisible('#pagos'), 'medios de pago con casilleros');
    await p.click('#pagos .pago:has(input[value="Débito"])');
    await p.click('#pagos .pago:has(input[value="Mercado Pago"])');
    await p.fill('#medios_otro', 'Cuenta DNI');
    ok((await p.inputValue('#medios_pago')) === 'Efectivo, Débito, Transferencia y Cuenta DNI', 'arma el texto de medios de pago');
    for (const v of ['Efectivo', 'Débito', 'Transferencia']) await p.click('#pagos .pago:has(input[value="' + v + '"])');
    await p.fill('#medios_otro', '');
    await p.click('[data-paso="funciones"] [data-sig]');
    ok(/medio de pago/.test(await p.textContent('[data-paso="funciones"] .aviso-paso')), 'sin medios de pago no avanza');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Elegir vinoteca');
  {
    const { p, errores } = await pagina(nav, r => json(r, { ok: true }));
    await p.goto(BASE + 'alta.html?k=PRUEBA');
    await p.click('#empezar');
    await p.click('[data-tipo="Vinoteca"]');
    ok(await p.evaluate(() => document.querySelector('[data-tipo="Vinoteca"]').classList.contains('on') && !document.querySelector('.opcion[data-rubro="restaurante"]:not([data-tipo])').classList.contains('on')), 'marca solo Vinoteca');
    ok(await p.isHidden('#campoTipo'), 'no pide elegir otro tipo');
    await p.click('.opcion[data-rubro="restaurante"]:not([data-tipo])');
    ok(!(await p.$$eval('#tipo option', o => o.map(x => x.textContent))).includes('Vinoteca'), 'Restaurante no ofrece Vinoteca en la lista');
    await p.click('[data-tipo="Vinoteca"]');
    ok(/catálogo/.test(await p.textContent('#listaTitulo')) && /Tintos/.test(await p.getAttribute('#lista', 'placeholder')), 'pide el catálogo con ejemplo de vinos');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Demos por plan');
  {
    const { p, errores } = await pagina(nav, r => json(r, { html: '<body>Demo</body>' }));
    await p.goto(BASE + 'demo.html');
    ok(await p.$$eval('.tabs button', b => b.length) === 6, 'muestra los 6 planes y agregados');
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=estudio-bruma', 'arranca en el Plan Página con Estudio Bruma');
    await p.click('[data-d="n1"]');
    await p.waitForSelector('.wa .msg');
    ok(/Pizzería Ficticia/.test(await p.textContent('.ficha-local')), 'Nivel 1 es la pizzería con charla de WhatsApp');
    await p.click('[data-d="n3"]');
    await p.click('[data-v="lista"]');
    ok(await p.$$eval('.lista .fila', f => f.length) === 7, 'Nivel 3 muestra la lista del reactivador');
    ok(/#n3\/lista$/.test(p.url()), 'la vista queda en el link');
    await p.click('[data-d="salon"]');
    await p.click('.guia [data-ir="panel"][data-foto="3"]');
    ok(/Costos/.test(await p.textContent('.carrusel-pie')), 'la guía lleva a la captura de costos');
    await p.click('[data-d="web"]');
    ok((await p.getAttribute('#vista', 'src')) === 'muestras/casa-ombu/', 'web a medida abre Casa Ombú');
    await p.click('#modo');
    ok(await p.isHidden('.guia'), 'modo presentación oculta la guía de venta');
    await p.click('#modo');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin scroll horizontal en el celular');
    await p.goto(BASE + 'demo.html#barber');
    await p.waitForURL(/rubros\.html#barber/);
    ok(true, 'los links viejos por rubro van a rubros.html');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Planes para clientes');
  {
    const { p, errores } = await pagina(nav, r => json(r, { html: '<body>Demo</body>' }));
    await p.goto(BASE + 'planes.html#n2');
    ok(/Barbería Fierro/.test(await p.textContent('.ficha-local')), 'abre el plan del link (#n2)');
    ok(!(await p.$('.guia')) && !(await p.$('#modo')), 'no tiene guía de venta ni botón para mostrarla');
    ok(/Ideal para/.test(await p.textContent('.ideal')), 'muestra para quién es el plan');
    ok(!(await p.$('a[href="rubros.html"]')), 'no enlaza a las demos internas');
    await p.click('[data-d="n3"]');
    await p.click('[data-v="lista"]');
    ok(await p.$$eval('.lista .fila', f => f.length) === 7, 'Nivel 3 muestra la lista');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin scroll horizontal en el celular');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Demos por rubro');
  {
    const pedidas = [];
    const { p, errores } = await pagina(nav, r => { pedidas.push(new URL(r.request().url()).searchParams.get('l')); return json(r, { html: '<body>Demo</body>' }); });
    await p.goto(BASE + 'rubros.html#barber');
    await p.waitForTimeout(800);
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=barberia-fierro', 'abre la barbería desde el link');
    await p.click('[data-r="resto"]');
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=la-esquina', 'cambia al restaurante');
    await p.click('[data-r="cancha"]');
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=complejo-ficticio', 'muestra la demo de canchas');
    await p.click('[data-r="estetica"]');
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=salvia-estetica', 'muestra la demo de estética');
    await p.click('[data-r="clases"]');
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=estudio-lumbre&a=lumbre', 'muestra la demo de clases con su código');
    await p.click('[data-r="vino"]');
    ok((await p.getAttribute('#vista', 'src')) === 'index.html?l=vinoteca-ficticia', 'muestra la demo de vinoteca');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin scroll horizontal en el celular');
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
    await p.close();
  }

  console.log('Local por subdominio');
  {
    const pedidos = [];
    const p = await nav.newPage({ viewport: { width: 390, height: 844 } });
    await p.route(/^https:\/\/[a-z0-9-]+\.nodelico\.com\//, r => {
      const f = path.join(RAIZ, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')), ext = f.split('.').pop();
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'no' });
      r.fulfill({ status: 200, contentType: TIPOS[ext] || 'text/plain', body: fs.readFileSync(f) });
    });
    await p.route(/script\.google\.com/, r => { pedidos.push(new URL(r.request().url()).searchParams); json(r, { html: '<p>ok</p>' }); });
    await p.goto('https://la-esquina.nodelico.com/');
    await p.waitForFunction(() => document.body.textContent === 'ok');
    ok(pedidos[0].get('l') === 'la-esquina', 'la-esquina.nodelico.com abre La Esquina');
    await p.goto('https://el-fortin.nodelico.com/?t=abc');
    await p.waitForFunction(() => document.body.textContent === 'ok');
    ok(pedidos[1].get('l') === 'el-fortin' && pedidos[1].get('t') === 'abc', 'el NFC con subdominio manda el código');
    await p.goto('https://local.nodelico.com/?l=barberia-fierro');
    await p.waitForFunction(() => document.body.textContent === 'ok');
    ok(pedidos[2].get('l') === 'barberia-fierro', 'los links viejos con ?l= siguen andando');
    await p.goto('https://la-esquina.nodelico.com/panel.html?k=abc123');
    // El panel le suma el botón de Guía y el filtro de plan: alcanza con que esté el contenido.
    await p.waitForFunction(() => /(^|\s)ok/.test(document.body.textContent));
    ok(pedidos.slice(3).some(q => q.get('l') === 'la-esquina' && q.get('k') === 'abc123'), 'el panel también toma el subdominio');
    await p.goto('https://local.nodelico.com/');
    ok(/Falta el local/.test(await p.textContent('#nl-cargando')), 'local.nodelico.com sin local avisa');
    ok(await p.$('meta[name="robots"][content="noindex"]') !== null, 'local.nodelico.com sin local no se indexa en Google');
    await p.route(/script\.google\.com/, r => json(r, { html: '<html><head><title>Café Ficticio</title></head><body>ok</body></html>' }));
    await p.goto('https://cafe-ficticio.nodelico.com/');
    await p.waitForFunction(() => /ok/.test(document.body.textContent));
    ok(await p.$('meta[name="robots"][content="noindex"]') !== null, 'las demos ficticias no se indexan en Google');
    await p.close();
  }

  await nav.close();
  console.log('\n' + (total - fallas) + ' de ' + total + ' pruebas pasaron.');
  process.exit(fallas ? 1 : 0);
})();
