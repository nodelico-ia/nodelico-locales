// Kit con link corto (kit.html?l=…&k=…) y con el link viejo (#base64). Uso: node pruebas/velocidad/kit.js
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage();
  pg.on('pageerror', e => { console.error('ERROR JS', e); process.exitCode = 1; });
  await pg.route('https://fonts.**', r => r.abort()); await pg.route('https://cdnjs.**', r => r.fulfill({ body: '' }));
  const base = 'file://' + path.resolve(__dirname, '../../kit.html');
  await pg.goto(base + '?l=estudio-ficticio&k=abc123&n=Estudio%20Ficticio&r=turnos&t=Clases%20%2F%20estudio&a=xyz&s=1AbCdEfGhIjKlMnOpQrStUvWx');
  assert.equal(await pg.textContent('#kNombre'), 'Estudio Ficticio');
  assert.equal(await pg.getAttribute('#kPanelAbrir', 'href'), 'https://local.nodelico.com/panel.html?l=estudio-ficticio&k=abc123');
  assert.equal(await pg.getAttribute('#kPaginaAbrir', 'href'), 'https://estudio-ficticio.nodelico.com/?a=xyz');
  assert.equal(await pg.getAttribute('#kDatos', 'href'), 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWx/edit');
  assert(/clases\.html$/.test(await pg.getAttribute('#kGuia', 'href')));
  assert(await pg.isHidden('#tMesas'));
  const viejo = Buffer.from(JSON.stringify({ n: 'Viejo Ficticio', r: 'restaurante', t: 'Restaurante', p: 'https://viejo.nodelico.com/', c: 'https://local.nodelico.com/panel.html?l=viejo&k=K' })).toString('base64');
  await pg.goto(base + '#' + viejo); await pg.reload();
  assert.equal(await pg.textContent('#kNombre'), 'Viejo Ficticio');
  await pg.goto(base + '?l=x&k=<script>'); assert(await pg.isVisible('#vacio'), 'código raro: link incompleto');
  console.log('OK kit corto y viejo'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
