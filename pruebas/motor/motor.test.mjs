// El motor de Cloudflare tiene que dar EXACTAMENTE lo mismo que Apps Script en las lecturas del panel,
// y mandar a Apps Script (no contestar) todo lo que escribe o usa algo que no tiene.
// node pruebas/motor/motor.test.mjs   (antes: node cloudflare/motor/construir.js)
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, '../..');
const { crear, libro, fmt } = require('../caja/mock');
const { motorCorrer } = await import(path.join(RAIZ, 'cloudflare/motor/motor.js'));

const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/'), mes = hoy.slice(0, 7);
const mesMas = n => { const p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
function libros() {
  const S1 = libro('S1', {
    'Configuración': H('Config', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['comercio_id', '', 'TURN-T', ''], ['nombre_local', '', 'Estudio Prueba', ''], ['tipo_negocio', '', 'Peluquería', ''], ['codigo_panel', '', 'DUENO12345', ''], ['mod_turnos', '', 'Sí', '']]),
    Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Comisión %', 'Código acceso']), [['Ana', 'Color'].concat(dias.map(_ => '10-19'), ['Sí', '40', '']), ['Beto', 'Corte'].concat(dias.map(_ => '10-19'), ['Sí', '30', 'BETO-CODIGO-123'])]),
    Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Disponible', 'Online', 'Profesionales', 'Seña ($)'], [['Color', 'Color completo', '', '90', '30000', 'No', 'Sí', 'Sí', 'Ana', '5000'], ['Corte', 'Corte', '', '30', '12000', 'No', 'Sí', 'Sí', 'Todos', '']]),
    Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'], [
      ['TURN-T', 'T-1', dmy(hoy), '10:00', '90', 'Color completo', 'Ana', 'Laura Prueba', '5491100000001', '30000', 'Llegó', 'Panel', ''],
      ['TURN-T', 'T-2', dmy(hoy), '11:00', '30', 'Corte', 'Beto', 'Juan Prueba', '5491100000002', '12000', 'Confirmado', 'Panel', ''],
      ['TURN-T', 'T-3', dmy(hoy), '12:00', '90', 'Color completo', 'Ana', 'Sofía Prueba', '5491100000003', '30000', 'Seña pendiente', 'Página', '']]),
    Clientes: H('C', ['Comercio_ID', 'WhatsApp', 'Nombre', 'Visitas', 'Último turno', 'Profesional habitual', 'Alergias o cuidados', 'Preferencias', 'Baja'], [['TURN-T', '5491100000001', 'Laura Prueba', '3', dmy(hoy), 'Ana', '', '', '']]),
    Opiniones: H('O', ['ID', 'Fecha y hora', 'Estrellas', 'Comentario', 'Profesional', 'Estado'], []),
    Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], []),
    Lista_Espera: H('E', ['ID', 'Fecha alta', 'Nombre', 'WhatsApp', 'Servicio', 'Profesional', 'Cuándo le sirve', 'Estado', 'Notas'], [])
  });
  const PROP = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
  const CON = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste', 'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas', 'Usuario portal', 'Clave portal', 'Aviso fin'];
  const COB = ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'];
  const L1 = libro('L1', {
    'Configuración': H('C', ['Clave', 'Opción', 'Valor'], [['nombre_local', '', 'Admin Prueba'], ['tipo_negocio', '', 'Administración de alquileres'], ['codigo_panel', '', 'ALQ1234567'], ['aq_comision', '', '5'], ['aq_recargo_dia', '', '0,5']]),
    Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo']), []),
    Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Disponible', 'Online', 'Profesionales'], []),
    Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'], []),
    Propiedades: H('P', PROP, [['P1', 'Calle Falsa 123', '2° A', 'Belgrano', 'Departamento', '2', 'Marta Prueba', '5491100000611', 'Alquilada', '', '80000', '', '', 'FALSE'],
      ['P3', 'Calle Falsa 789', '1° B', 'Coghlan', 'Departamento', '3', 'Marta Prueba', '', 'Disponible', '$ 700.000', '100000', 'Lindo', '', 'TRUE']]),
    Contratos: H('K', CON, [['C1', 'P1', 'Lucía Prueba', '5491100000621', '', dmy(mesMas(-6) + '-01'), dmy(mesMas(30) + '-01'), '$ 500.000', '80000', 'ICL', '6', '', '10', '', '', '', 'Vigente', 'abc123', '', '', '', '']]),
    'Cobros alquiler': H('Co', COB, [['A-C1-' + mes, "'" + mes, 'C1', 'Calle Falsa 123 2° A', 'Lucía Prueba', '500000', '80000', '0', '580000', dmy(mes + '-10'), 'Pendiente', '', '', '', '', '', '']]),
    Reclamos: H('R', ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas'], []),
    Gastos: H('G', ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado'], []),
    // Planilla ya preparada (apPreparar_ no tiene nada que agregar), como las reales.
    Actas: H('A', ['ID', 'Fecha', 'Tipo', 'Contrato', 'Propiedad', 'Inquilino', 'Ambientes', 'Medidores', 'Llaves', 'Observaciones', 'Estado', 'Conformidad', 'Notas'], []),
    'Pagos de servicios': H('PS', ['ID', 'Contrato', 'Servicio', 'Monto', 'Estado', 'Factura', 'Vence', 'Verificación'], [])
  });
  const LOC = libro('LOC', { Locales: H('L', ['Slug', 'Nombre', 'Planilla', 'Rubro', 'Tipo', 'Activo', 'Comercio_ID'], [
    ['prueba', 'Estudio Prueba', 'S1', 'Turnos', 'Peluquería', 'Sí', 'TURN-T'], ['admin-prueba', 'Admin Prueba', 'L1', 'Turnos', 'Administración de alquileres', 'Sí', 'TURN-A']]) });
  return { S1, L1, LOC };
}
const PROPS = { LOCALES_ID: 'LOC', API_URL: 'https://api.test/exec', PUB_URL: 'https://local.test/', PANEL_URL: 'https://local.test/panel.html' };
const SECRETO = 'secreto-de-prueba-123';

// Referencia: el código de Apps Script corriendo con las planillas falsas (como en las otras pruebas).
const orden = JSON.parse(fs.readFileSync(path.join(RAIZ, 'apps-script/_vivo/orden.json'), 'utf8'));
let PROPS_REF = null;
function referencia(B) {
  const ctx = crear(orden.map(f => path.join(RAIZ, 'apps-script/_vivo', f)), B, PROPS_REF = Object.assign({ TURNOS_SECRETO: SECRETO }, PROPS));
  ctx.ContentService = { MimeType: { JSON: 'J' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) };
  ctx.HtmlService = { XFrameOptionsMode: {}, createHtmlOutput: h => ({ t: h, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) };
  ctx.Sheets = {}; ctx.Session = { getScriptTimeZone: () => 'America/Argentina/Buenos_Aires' };
  return cuerpo => ctx.doPost({ parameter: {}, postData: { contents: cuerpo } }).t;
}
// Lo que devolvería la API de Sheets para esas planillas falsas.
function serial(d) { return (d.getTime() + 3 * 36e5) / 864e5 + 25569; }
function leerDe(B, cuenta) {
  return async (pedidos, datos) => {
    cuenta.n++;
    for (const id of Object.keys(pedidos)) {
      const ss = B[id]; if (!ss) throw new Error('no hay ' + id);
      const p = pedidos[id], D = datos[id] = datos[id] || { fmt: {}, raw: {} };
      if (p.meta || !D.meta) { const hojas = {}; ss.getSheets().forEach((sh, i) => { hojas[sh.getName()] = { id: i, filas: sh.getMaxRows(), cols: Math.max(26, sh.getLastColumn()) }; }); D.meta = { titulo: 'Libro ' + id, tz: 'America/Argentina/Buenos_Aires', hojas }; }
      const recortar = t => { t = t.map(r => { r = r.slice(); while (r.length && (r[r.length - 1] === '' || r[r.length - 1] == null)) r.pop(); return r; }); while (t.length && !t[t.length - 1].length) t.pop(); return t; };
      (p.todas ? Object.keys(D.meta.hojas) : p.hojas || []).forEach(h => { const sh = ss.getSheetByName(h); if (sh) D.fmt[h] = recortar(sh.v.map(r => r.map(x => x == null ? '' : x instanceof Date ? fmt(x, 'X', 'dd/MM/yyyy HH:mm:ss') : String(x)))); });
      (p.crudas || []).forEach(h => { const sh = ss.getSheetByName(h); if (sh) D.raw[h] = recortar(sh.v.map(r => r.map(x => x instanceof Date ? serial(x) : x == null ? '' : x))); });
    }
  };
}
const props = { valores: Object.assign({}, PROPS), secretas: ['TURNOS_SECRETO'], secretos: { TURNOS_SECRETO: SECRETO } };
let n = 0; const t = async (nombre, f) => { await f(); n++; console.log('  ✓ ' + nombre); };
console.log('Motor de lectura (Cloudflare) = Apps Script');

const B = libros(), ref = referencia(B);
const pedidos = [
  ['turnos: agenda de hoy', { slug: 'prueba', k: 'DUENO12345', accion: 'panel_agenda' }],
  ['turnos: agenda de otro día', { slug: 'prueba', k: 'DUENO12345', accion: 'panel_agenda', fecha: hoy }],
  ['turnos: clientes', { slug: 'prueba', k: 'DUENO12345', accion: 'panel_clientes' }],
  ['turnos: números', { slug: 'prueba', k: 'DUENO12345', accion: 'panel_numeros' }],
  ['turnos: agenda de un profesional (su código)', { slug: 'prueba', k: 'BETO-CODIGO-123', accion: 'panel_agenda' }],
  ['turnos: código equivocado', { slug: 'prueba', k: 'MAL', accion: 'panel_agenda' }],
  ['alquileres: panel completo', { slug: 'admin-prueba', k: 'ALQ1234567', accion: 'panel_aq_todo', mes }],
  ['alquileres: otro mes', { slug: 'admin-prueba', k: 'ALQ1234567', accion: 'panel_aq_todo', mes: mesMas(1) }]
];
// Primero Apps Script (prepara pestañas que falten, como pasa en la planilla real) y después se compara.
pedidos.forEach(([, b]) => ref(JSON.stringify(b)));
const aprendido = {};
for (const [nombre, b] of pedidos) {
  await t(nombre, async () => {
    const cuerpo = JSON.stringify(b), esperado = ref(cuerpo), cuenta = { n: 0 }, datos = {};
    const r = await motorCorrer(cuerpo, datos, props, leerDe(B, cuenta), aprendido[b.accion]);
    assert.ok(r.ok, 'el motor no contestó: ' + r.motivo);
    assert.strictEqual(r.texto, esperado);
    aprendido[b.accion] = r.usado;
    // La segunda vez ya sabe qué traer: un solo viaje.
    const c2 = { n: 0 }, r2 = await motorCorrer(cuerpo, {}, props, leerDe(B, c2), aprendido[b.accion]);
    assert.ok(r2.ok && r2.texto === esperado && c2.n === 1, 'aprendido: ' + c2.n + ' viajes');
  });
}
await t('lo que escribe va a Apps Script', async () => {
  const r = await motorCorrer(JSON.stringify({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_estado', id: 'T-2', estado: 'Llegó' }), {}, props, leerDe(B, { n: 0 }));
  assert.ok(!r.ok, 'no tenía que contestar'); assert.ok(/estado|setValue|Range|Sheet|insert|append/i.test(r.motivo), r.motivo);
  assert.strictEqual(B.S1.getSheetByName('Turnos').v[4][10], 'Confirmado', 'no tocó la planilla');
});
await t('un secreto (token de Mercado Pago) va a Apps Script', async () => {
  const p2 = { valores: props.valores, secretas: ['MP_TOKEN_admin-prueba'], secretos: props.secretos };
  const r = await motorCorrer(JSON.stringify({ slug: 'admin-prueba', k: 'ALQ1234567', accion: 'panel_aq_todo', mes }), {}, p2, leerDe(B, { n: 0 }));
  assert.ok(!r.ok && /secreto/.test(r.motivo), r.motivo);
});
await t('usuario y contraseña: con el pase lee igual que Apps Script; el link viejo pide entrar', async () => {
  const B3 = libros(), ref3 = referencia(B3);
  const cr = JSON.parse(ref3(JSON.stringify({ accion: 'ac_crear', slug: 'prueba', k: 'DUENO12345', usuario: 'marta', clave: 'Clave-segura-1' })));
  assert.ok(cr.ok && cr.t, JSON.stringify(cr));
  for (const b of [{ slug: 'prueba', k: cr.t, accion: 'panel_agenda' }, { slug: 'prueba', k: 'DUENO12345', accion: 'panel_agenda' }]) {
    const cuerpo = JSON.stringify(b), esperado = ref3(cuerpo);
    const r = await motorCorrer(cuerpo, {}, props, leerDe(B3, { n: 0 }));
    assert.ok(r.ok, 'el motor no contestó: ' + r.motivo);
    assert.strictEqual(r.texto, esperado);
  }
  assert.ok(/"acceso":"entrar"/.test(ref3(JSON.stringify({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_agenda' }))));
  assert.ok(/"ok":true/.test(ref3(JSON.stringify({ slug: 'prueba', k: cr.t, accion: 'panel_agenda' }))));
});
await t('fechas y firmas como Apps Script', async () => {
  const { motorFormatDate } = await import(path.join(RAIZ, 'cloudflare/motor/motor.js'));
  const d = new Date(Date.UTC(2026, 11, 9, 23, 30, 5));
  assert.strictEqual(motorFormatDate(d, 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm:ss'), '09/12/2026 20:30:05');
  assert.strictEqual(motorFormatDate(d, 'America/Argentina/Buenos_Aires', 'yyMMdd-HHmmss'), '261209-203005');
  assert.strictEqual(motorFormatDate(d, 'UTC', "yyyy-MM-dd'T'HH:mm"), '2026-12-09T23:30');
  assert.strictEqual(motorFormatDate(d, 'America/Argentina/Buenos_Aires', 'u'), '3');
});

// ── El Worker entero (worker.bundle.js) con Google y Apps Script falsos ──
console.log('Worker /_n/api');
const { generateKeyPairSync } = await import('crypto');
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: 'lector@nodelico-motor.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const W = { sheets: 0, apps: 0, token: 0, cupo: false }, B2 = libros(), ref2 = referencia(B2);
B2.S1.getSheetByName('Turnos'); // mismas planillas que la referencia
const tabla = (ss, h, crudo) => { const sh = ss.getSheetByName(h); if (!sh) return [];
  let t = sh.v.map(r => r.map(x => x == null ? '' : crudo ? (x instanceof Date ? serial(x) : x) : x instanceof Date ? fmt(x, 'X', 'dd/MM/yyyy HH:mm:ss') : String(x)));
  t = t.map(r => { r = r.slice(); while (r.length && r[r.length - 1] === '') r.pop(); return r; }); while (t.length && !t[t.length - 1].length) t.pop(); return t; };
globalThis.fetch = async (url, o) => {
  url = String(url);
  const res = (x, st) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { status: st || 200 });
  if (url.startsWith('https://oauth2.googleapis.com/token')) { W.token++; return res({ access_token: 'tok', expires_in: 3600 }); }
  if (url.startsWith('https://sheets.googleapis.com/')) {
    W.sheets++; if (W.cupo) return res({ error: 'cupo' }, 429);
    assert.strictEqual(o.headers.authorization, 'Bearer tok');
    const u = new URL(url), id = decodeURIComponent(u.pathname.split('/')[3].split(':')[0]), ss = B2[id]; if (!ss) { console.log('403', url); return res({}, 403); }
    if (!u.pathname.endsWith('values:batchGet')) return res({ properties: { title: 'Libro ' + id, timeZone: 'America/Argentina/Buenos_Aires', locale: 'es_AR' },
      sheets: ss.getSheets().map((sh, i) => ({ properties: { title: sh.getName(), sheetId: i, gridProperties: { rowCount: sh.getMaxRows(), columnCount: Math.max(26, sh.getLastColumn()) } } })) });
    const crudo = u.searchParams.get('valueRenderOption') === 'UNFORMATTED_VALUE';
    return res({ valueRanges: u.searchParams.getAll('ranges').map(r => ({ values: tabla(ss, r.slice(1, -1).replace(/''/g, "'"), crudo) })) });
  }
  if (url.startsWith('https://script.google.com/')) { W.apps++; return res(ref2(o.body)); }
  throw new Error('fetch inesperado ' + url);
};
const kv = new Map(), cache = new Map();
globalThis.caches = { default: { match: async k => cache.has(String(k)) ? new Response(cache.get(String(k))) : undefined, put: async (k, r) => { cache.set(String(k.url || k), await r.text()); } } };
const env = { GOOGLE_SA: SA, TURNOS_SECRETO: SECRETO, PAGINAS: {
  get: async (k, o) => { const v = kv.has(k) ? kv.get(k) : null; return v && o && (o === 'json' || o.type === 'json') ? JSON.parse(v) : v; },
  put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, getWithMetadata: async () => ({ value: null }), list: async () => ({ keys: [], list_complete: true }) } };
const { default: worker } = await import(path.join(RAIZ, 'cloudflare/worker.bundle.js'));
const espera = []; const ctxW = { waitUntil: p => espera.push(p) };
const api = async b => { const r = await worker.fetch(new Request('https://rapido.nodelico.com/_n/api', { method: 'POST', body: JSON.stringify(b) }), env, ctxW); await Promise.all(espera.splice(0)); return { via: r.headers.get('x-nodelico-via'), t: await r.text(), st: r.status }; };
await t('sin las propiedades todavía: contesta Apps Script', async () => {
  const b = pedidos[0][1], r = await api(b); assert.ok(/^apps; sin props/.test(r.via), r.via); assert.strictEqual(r.t, ref2(JSON.stringify(b)));
});
await t('el cron trae las propiedades (firmado) y no guarda secretos', async () => {
  PROPS_REF.ALTA_ADMIN = 'no-tiene-que-salir';
  await worker.scheduled({}, env, ctxW); await Promise.all(espera.splice(0));
  const p = JSON.parse(kv.get('mt:props'));
  assert.strictEqual(p.valores.LOCALES_ID, 'LOC'); assert.ok(p.secretas.includes('TURNOS_SECRETO') && p.secretas.includes('ALTA_ADMIN'));
  assert.ok(!JSON.stringify(p).includes(SECRETO) && !JSON.stringify(p).includes('no-tiene-que-salir'));
  assert.strictEqual(PROPS_REF.MT_CUENTA, 'lector@nodelico-motor.iam.gserviceaccount.com');
});
await t('firma equivocada: Apps Script no da nada', async () => {
  const r = JSON.parse(ref2(JSON.stringify({ accion: 'mt_props', ts: Date.now(), firma: 'x' }))); assert.ok(!r.ok && !r.valores);
});
for (const [nombre, b] of pedidos.slice(0, 1).concat(pedidos.slice(6, 7))) {
  await t('motor en el Worker: ' + nombre, async () => {
    W.apps = 0; W.sheets = 0;
    const r = await api(b); assert.ok(/^motor/.test(r.via), r.via); assert.strictEqual(r.t, ref2(JSON.stringify(b)));
    W.sheets = 0; const r2 = await api(b);
    assert.ok(/^motor/.test(r2.via) && r2.t === r.t, r2.via); assert.ok(W.sheets <= 4, 'pedidos a Sheets la 2ª vez: ' + W.sheets);
  });
}
await t('escritura por el Worker: la hace Apps Script', async () => {
  W.apps = 0; const r = await api({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_estado', id: 'T-2', estado: 'Llegó' });
  assert.ok(/^apps; accion/.test(r.via), r.via); assert.ok(W.apps >= 1);
});
await t('cupo de Google agotado: Apps Script y pausa', async () => {
  W.cupo = true;
  const r = await api({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_clientes' }); assert.ok(/^apps; error/.test(r.via), r.via);
  W.cupo = false; W.sheets = 0; const r2 = await api({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_clientes' });
  assert.ok(/^apps/.test(r2.via) && W.sheets === 0, 'en pausa: ' + r2.via);
});
await t('cargar.js manda al Worker las mismas lecturas que el motor conoce', async () => {
  const src = fs.readFileSync(path.join(RAIZ, 'cargar.js'), 'utf8'), m = src.match(/\('(panel_agenda[^)]*)'\)\.split/);
  const lista = m[1].replace(/' \+\s*'/g, '').split(' ').sort();
  const api = fs.readFileSync(path.join(RAIZ, 'cloudflare/motor/api.js'), 'utf8').match(/\[('panel_agenda'[\s\S]*?)\]\.forEach/)[1].match(/'([a-z_]+)'/g).map(x => x.slice(1, -1)).sort();
  assert.deepStrictEqual(lista, api);
});
console.log(n + ' pruebas OK');
