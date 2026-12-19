// ═══════════════════════════════════════════════════════════════════════════
// Nodelico · Página del local y panel (backend en Apps Script)
// Lee y escribe la planilla de cada local directo, sin pasar por n8n.
// n8n queda solo para avisos (Telegram/WhatsApp) e IA.
// Ajustes en Propiedades del script: LOCALES_ID, PUB_URL, PANEL_URL, ICONOS_URL, AVISOS_URL, AVISOS_TOKEN.
// ═══════════════════════════════════════════════════════════════════════════
var NL_TZ = 'America/Argentina/Buenos_Aires';
var NL_DEMO = { 'la-esquina': { sheet: '1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA', cid: 'REST-DEMO-001' } };
var NL_NOEXISTE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#FBF7F1;color:#2B2622;display:grid;place-items:center;height:100vh;margin:0"><p>No encontramos este local.</p></body>';

function nlProp_(k) { try { return PropertiesService.getScriptProperties().getProperty(k) || ''; } catch (e) { return ''; } }

// Fechas: lo mínimo de Luxon que usa el código de las páginas (Argentina no tiene horario de verano: UTC-3 fijo).
var DateTime = (function () {
  function dur(o) { o = o || {}; return ((o.years || 0) * 365 * 864e5) + ((o.days || 0) * 864e5) + ((o.hours || 0) * 36e5) + ((o.minutes || 0) * 6e4); }
  function mk(ms, tz) {
    tz = tz || NL_TZ;
    var p = Utilities.formatDate(new Date(ms), tz, 'yyyy-MM-dd-HH-mm-ss-u').split('-').map(Number);
    return {
      ms: ms, year: p[0], month: p[1], day: p[2], hour: p[3], minute: p[4], second: p[5], weekday: p[6],
      toFormat: function (f) { return Utilities.formatDate(new Date(ms), tz, f); },
      plus: function (o) { return mk(ms + dur(o), tz); }, minus: function (o) { return mk(ms - dur(o), tz); },
      diff: function (o) { var h = (ms - o.ms) / 36e5; return { hours: h, days: h / 24, minutes: h * 60 }; },
      setZone: function (z) { return mk(ms, z); }, valueOf: function () { return ms; },
    };
  }
  return {
    now: function () { return mk(Date.now()); },
    fromMillis: function (ms, o) { return mk(ms, o && o.zone === 'UTC' ? 'UTC' : NL_TZ); },
    fromObject: function (o) { return mk(Date.UTC(o.year, (o.month || 1) - 1, o.day || 1, (o.hour || 0) + 3, o.minute || 0)); },
  };
})();

// ── Planillas ──────────────────────────────────────────────────────────────
// Encabezados en la fila 3, datos desde la fila 4 (igual que en n8n). Devuelve los valores como se ven.
function nlLeer_(ss, hoja) {
  var sh = ss.getSheetByName(hoja); if (!sh) return [];
  var n = sh.getLastRow(), c = sh.getLastColumn(); if (n < 4 || c < 1) return [];
  var h = sh.getRange(3, 1, 1, c).getDisplayValues()[0], v = sh.getRange(4, 1, n - 3, c).getDisplayValues(), out = [];
  for (var i = 0; i < v.length; i++) {
    var vacia = true, o = { row_number: i + 4 };
    for (var j = 0; j < c; j++) { if (!h[j]) continue; o[h[j]] = v[i][j]; if (j > 0 && v[i][j] !== '' && v[i][j] !== 'FALSE') vacia = false; }
    if (!vacia) out.push(o);
  }
  return out;
}
function nlEncabezados_(sh) { return sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; }
function nlCol_(h, nombre) { return h.indexOf(nombre) + 1; }
function nlEscribirFila_(sh, h, fila, obj) {
  for (var k in obj) { var c = nlCol_(h, k); if (c && obj[k] !== undefined && obj[k] !== null) sh.getRange(fila, c).setValue(nlSinFormula_(obj[k])); }
}
// Seguridad: un texto que llega de un cliente nunca se guarda como fórmula (=IMPORTXML, =HYPERLINK, +A1...).
function nlSinFormula_(x) {
return typeof x === 'string' && /^\s*([=@]|[+\-]\s*[A-Za-z(])/.test(x) ? "'" + x : x;
}
// Agrega una fila después de la última que tiene algo en la columna clave (las filas vacías con formato no cuentan).
function nlAgregar_(ss, hoja, obj, clave) {
  var sh = ss.getSheetByName(hoja); if (!sh) throw new Error('Falta la pestaña ' + hoja);
  var h = nlEncabezados_(sh), c = nlCol_(h, clave || 'ID') || 2, n = Math.max(sh.getMaxRows(), 4);
  var v = sh.getRange(4, c, n - 3, 1).getDisplayValues(), ult = 3;
  for (var i = v.length - 1; i >= 0; i--) if (v[i][0] !== '') { ult = i + 4; break; }
  if (ult + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 20);
  nlEscribirFila_(sh, h, ult + 1, obj);
  if (typeof rpTrasAgregar_ === 'function') try { rpTrasAgregar_(ss, hoja, obj); } catch (x) { console.log('rpTrasAgregar_: ' + x); }
  return ult + 1;
}
// Actualiza la fila donde la columna clave vale lo mismo que obj[clave]. Si no está y crear=true, la agrega.
function nlActualizar_(ss, hoja, clave, obj, crear) {
  var sh = ss.getSheetByName(hoja); if (!sh) throw new Error('Falta la pestaña ' + hoja);
  var h = nlEncabezados_(sh), c = nlCol_(h, clave); if (!c) throw new Error('Falta la columna ' + clave);
  var n = sh.getLastRow(), buscado = String(obj[clave]).replace(clave === 'WhatsApp' ? /\D/g : /^$/, '').trim();
  if (n >= 4) {
    var v = sh.getRange(4, c, n - 3, 1).getDisplayValues();
    for (var i = 0; i < v.length; i++) {
      var x = String(v[i][0]).replace(clave === 'WhatsApp' ? /\D/g : /^$/, '').trim();
      if (x !== '' && x.toLowerCase() === buscado.toLowerCase()) { nlEscribirFila_(sh, h, i + 4, obj); return i + 4; }
    }
  }
  return crear ? nlAgregar_(ss, hoja, obj, clave) : 0;
}

// ── Registro de locales ────────────────────────────────────────────────────
function nlLocales_() {
  var cache = CacheService.getScriptCache(), c = cache.get('nl_locales');
  if (c) return JSON.parse(c);
  var id = nlProp_('LOCALES_ID'), m = {};
  if (id) {
    nlLeer_(SpreadsheetApp.openById(id), 'Locales').forEach(function (r) {
      var slug = String(r.Slug || '').toLowerCase().trim();
      if (slug && r.Planilla && !/^no$/i.test(String(r.Activo || ''))) m[slug] = { sheet: String(r.Planilla).trim(), cid: String(r.Comercio_ID || '').trim() };
    });
  } else m = NL_DEMO;
  cache.put('nl_locales', JSON.stringify(m), 600);
  return m;
}

// ── Avisos (Telegram/WhatsApp) por n8n: una ejecución por aviso, no por consulta ──
function nlAvisar_(L, tipo, datos) {
  var url = nlProp_('AVISOS_URL'); if (!url) { console.log('Aviso sin enviar (falta AVISOS_URL): ' + JSON.stringify(datos)); return; }
  try {
    UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'X-Nodelico': nlProp_('AVISOS_TOKEN') }, payload: JSON.stringify({ tipo: tipo, slug: L.slug, cid: L.cid, datos: datos }) });
  } catch (e) { console.log('Aviso falló: ' + e); }
}

// ── Contexto estilo n8n para reutilizar el mismo código de las páginas ─────
function nlCtx_(m) {
  return function (n) { var a = m[n] || []; return { first: function () { return { json: a[0] || {} }; }, all: function () { return a.map(function (j) { return { json: j }; }); } }; };
}
function nlCorrer_(fn, m) { var r = fn(nlCtx_(m), { first: function () { return { json: m.$input }; } }, DateTime); return r && r.length ? r[0].json : null; }

// ── Código de cada paso (el mismo que corría en n8n) ───────────────────────
function N_elegir($, $input, DateTime) {
// Qué local es (por el link) y qué se pidió: la página, la tarjeta, la mesa o la pantalla del salón.
// Los locales salen de la planilla Nodelico_Locales (slug, planilla y Comercio_ID).
const LOCALES = $('Locales').first().json;
const j = $input.first().json;
const q = j.query || {};
const body = (j.body && typeof j.body === 'object') ? j.body : {};
const accion = String(body.accion || '');
let tipo = 'pagina';
if (['ver', 'sumar'].includes(accion)) tipo = 'tarjeta';
else if (['pedido', 'mozo', 'cuenta', 'mesa_unirse', 'mesa_detalle'].includes(accion)) tipo = 'mesa';
else if (['salon_datos', 'salon_estado', 'salon_stock', 'salon_mesa', 'salon_reserva', 'salon_pedido'].includes(accion)) tipo = 'salon_api';
else if (accion === 'opinion') tipo = 'opinion';
else if (accion === 'pedido_web') tipo = 'web';
else if (['salon', 'manifest', 'icono', 'qr', 'cocina'].includes(q.vista)) tipo = 'salon';
const esPost = tipo !== 'pagina' && tipo !== 'salon';
const slug = String((esPost ? body.slug : q.l) || (j.params || {}).slug || '').toLowerCase().trim();
const L = LOCALES[slug];
let wa = String(body.wa || '').replace(/\D/g, '').replace(/^0+/, '');
if (wa.length === 10) wa = '549' + wa;
else if (wa.length === 12 && wa.startsWith('54') && !wa.startsWith('549')) wa = '549' + wa.slice(2);
else if (wa.length === 11 && wa.startsWith('9')) wa = '54' + wa;
const mesa = Math.max(0, Math.min(500, parseInt(esPost ? body.mesa : q.m, 10) || 0));
return [{ json: {
  existe: !!L, tipo, slug, sheet: L ? L.sheet : '', cid: L ? L.cid : '',
  t: String((esPost ? body.t : q.t) || '').trim(),
  k: String((esPost ? body.k : q.k) || '').trim(),
  mesa, accion, wa, acepta: body.acepta === true,
  items: Array.isArray(body.items) ? body.items.slice(0, 40) : [],
  pago: String(body.pago || '').slice(0, 30), estrellas: parseInt(body.estrellas, 10) || 0, plato: String(body.plato || '').slice(0, 120), disp: body.disp === true, parte: String(body.parte || ''), vista: String(q.vista || ''), tam: String(q.s || ''), nota: String(body.nota || '').slice(0, 500),
  codigo: String(body.codigo || '').replace(/\D/g, '').slice(0, 6), comensal: String(body.comensal || '').replace(/[<>]/g, '').trim().slice(0, 30), form: (body.form && typeof body.form === 'object') ? body.form : {},
  entrega: String(body.entrega || '').slice(0, 10), dir: String(body.dir || '').replace(/[<>]/g, '').trim().slice(0, 120),
  id: String(body.id || '').slice(0, 40), estado: String(body.estado || '').slice(0, 30), hoja: String(body.hoja || ''),
} }];

}
// ── Diseño por tipo de negocio (página del local de restaurantes/pedidos). Restaurante usa el diseño base. ──
function nlTemaResto_(tipo) {
  const t = String(tipo || '').toLowerCase(), f = q => '<link href="https://fonts.googleapis.com/css2?' + q + '&display=swap" rel="stylesheet">';
  const base = f('family=Montserrat:wght@400;500;600;700');
  if (/vinoteca|vinos|bodega|licorer|bebidas/.test(t)) return { link: f('family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600;700'), css: `
:root{--bg:#F7F3EE;--ink:#2A1A1F;--mut:#857773;--line:#E6DAD3;--acc:#7A1F33;--acc2:#F3E4E6}
body{font-family:Inter,system-ui,sans-serif;font-size:15px}
header{background:linear-gradient(180deg,#2A1A1F 0%,#3B1F29 100%);padding:40px 16px 62px}
header h1,.top h2,.tj h3,.ok-big h3,.edad h3{font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;letter-spacing:0}
header h1{font-size:40px;line-height:1.02}header .tipo{color:#D9B7A0;letter-spacing:.24em}
.top h2{font-size:24px}.cat h3{letter-spacing:.18em;color:var(--acc)}
.pdd{background:var(--acc)}.pdd .eyebrow{color:#F1C9C0}.chip-a{color:var(--acc)}
.panel{border-radius:14px}.ic{border-radius:50%;background:var(--acc2)}.cats a{border-radius:8px}
.pie18{display:block;font-weight:600;color:var(--acc);margin-bottom:6px}
.edad{position:fixed;inset:0;z-index:80;background:rgba(42,26,31,.94);display:flex;align-items:center;justify-content:center;padding:16px}.edad[hidden]{display:none}
.edad-c{background:var(--card);border-radius:18px;padding:26px 20px;max-width:360px;width:100%;text-align:center}.edad-c .eyebrow{color:var(--acc)}.edad-c h3{font-size:28px;margin:4px 0 8px}.edad-c p{color:var(--mut);font-size:13.5px}`,
    txt: { carta: 'Ver el catálogo', unidad: 'productos', titulo: 'Catálogo', pdd: 'Recomendado de hoy', wa: 'Pedir por WhatsApp', pie: '<span class="pie18">Prohibida la venta de bebidas alcohólicas a menores de 18 años.</span>', mayor: true } };
  if (/cafe|café/.test(t)) return { link: f('family=DM+Sans:wght@400;500;600;700&family=Instrument+Serif'), css: `
:root{--bg:#F7F1E8;--ink:#3B2A20;--mut:#86776B;--line:#E7DBCB;--acc:#9A6A3A;--acc2:#F1E3D0}
body{font-family:'DM Sans',system-ui,sans-serif}
header{background:#3B2A20}header h1,.top h2,.ok-big h3{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:0}
header h1{font-size:38px;line-height:1.05}header .tipo{color:#D9C2A5;letter-spacing:.22em}
.panel{border-radius:20px}.ic{border-radius:50%;background:var(--acc2)}.cats a{border-radius:10px}.cat h3{letter-spacing:.16em}` };
  if (/helad/.test(t)) return { link: f('family=Nunito:wght@400;600;700;800'), css: `
:root{--bg:#FFF8F4;--ink:#3A2E39;--mut:#8C7F8A;--line:#F0E2DC;--acc:#D2557A;--acc2:#FBE3EA}
body{font-family:Nunito,system-ui,sans-serif}
header{background:linear-gradient(180deg,#FBE3EA 0%,#FFF8F4 100%);color:var(--ink)}header .tipo{color:var(--acc);letter-spacing:.2em;font-weight:800}
header h1{font-size:34px;font-weight:800;letter-spacing:-.5px}header .estado{background:rgba(58,46,57,.06);color:var(--ink)}header .nota{color:var(--mut)}
.panel{border-radius:24px;box-shadow:0 10px 30px rgba(210,85,122,.10)}.ic{border-radius:50%;background:#E3F2EA}.ic svg{stroke:#3E8E68}
.cats a{border-radius:99px}.cat h3{color:#3E8E68}`, txt: { unidad: 'productos', pdd: 'Sabor del día' } };
  if (/pizz|delivery|rotis|empan|hamburg/.test(t)) return { link: f('family=Archivo:wght@400;500;600;700;800'), css: `
:root{--bg:#FAF6F0;--ink:#231A16;--mut:#7E7268;--line:#E8DED2;--acc:#C33A22;--acc2:#FBE2DA}
body{font-family:Archivo,system-ui,sans-serif}
header{background:#A42B1C;padding-bottom:62px}header .tipo{color:#FFD9B8;letter-spacing:.2em;font-weight:700}
header h1{font-size:36px;font-weight:800;text-transform:uppercase;letter-spacing:.01em;line-height:1}
.panel{border-radius:14px}.ic{border-radius:10px;background:var(--acc2)}.cat h3{font-weight:800;letter-spacing:.14em}.top h2{text-transform:uppercase;letter-spacing:.02em}` };
  if (/\bbar\b|cervec|vermu|vino/.test(t)) return { link: f('family=Space+Grotesk:wght@400;500;600;700'), css: `
:root{--bg:#F3F1EC;--ink:#17191D;--mut:#75736D;--line:#DEDAD1;--acc:#B9771E;--acc2:#F3E4C9}
body{font-family:'Space Grotesk',system-ui,sans-serif}
header{background:#17191D;padding-top:40px}header .tipo{color:#E3B062;letter-spacing:.24em}header h1{font-size:34px;letter-spacing:-.6px}
.panel{border-radius:12px}.ic{border-radius:8px;background:#EFEBE2}.cats a{border-radius:8px}` };
  return { link: base, css: '' };
}

function N_pagina($, $input, DateTime) {
// Arma la página del local (la que abre el QR o el NFC) con los datos de la planilla.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const L = $('Elegir local').first().json;
const cfg = leerCfg('Leer Configuración');
const RT = nlTemaResto_(cfg.tipo_negocio);
const RX = Object.assign({ carta: 'Ver la carta', unidad: 'platos', titulo: 'La carta', pdd: 'Plato del día', wa: 'Reservar o pedir por WhatsApp', pie: '', mayor: false }, RT.txt || {});
const EDAD18 = "<div class=\"edad\" id=\"edad\" hidden><div class=\"edad-c\"><span class=\"eyebrow\">Antes de entrar</span><h3>¿Sos mayor de 18 años?</h3><p>Vendemos bebidas alcohólicas. La venta a menores de 18 años está prohibida (Ley 24.788).</p><button class=\"btn\" id=\"edad-si\">Sí, soy mayor de 18</button><button class=\"link\" id=\"edad-no\">No</button></div></div><script>(function(){var g=document.getElementById(\"edad\"),k=\"nl_18_\"+D.slug;try{if(localStorage.getItem(k)===\"1\")return}catch(e){}g.hidden=false;document.getElementById(\"edad-si\").onclick=function(){try{localStorage.setItem(k,\"1\")}catch(e){}g.hidden=true};document.getElementById(\"edad-no\").onclick=function(){g.querySelector(\".edad-c\").innerHTML=\"<h3>Gracias por avisarnos</h3><p>Este catálogo es solo para mayores de 18 años.</p>\"}})();</script>";
const enLocal = !!String(cfg.codigo_nfc || '').trim() && L.t === String(cfg.codigo_nfc).trim();
const mesaOn = si(cfg.mod_mesa) && L.mesa > 0;
// 19/12: sin mesa, si el local toma pedidos, se puede pedir para retirar o con envío desde la carta.
const webOn = !mesaOn && si(cfg.mod_pedidos) && String(cfg.pedidos_pagina || 'Sí').trim().toLowerCase() !== 'no';
const filas = n => $(n).all().map(i => i.json);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plata = n => '$' + plataTxt(n);
const hora = v => {
  if (typeof v === 'number') { const m = Math.round(v * 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  const m = String(v ?? '').match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
};
const aMin = h => { if (!h) return null; const [a, b] = h.split(':').map(Number); return a * 60 + b; };

// Horario de hoy
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const hor = {}; for (const r of filas('Leer Horarios')) if (r['Día']) hor[r['Día']] = r;
const turnos = dia => {
  const r = hor[dia]; if (!r || !si(r.Abre)) return [];
  const t = [];
  for (const [d, h] of [['Mediodía desde', 'Mediodía hasta'], ['Noche desde', 'Noche hasta']]) {
    const a = hora(r[d]), b = hora(r[h]);
    if (a && b) { const x = aMin(a), y = aMin(b); t.push({ desde: a, hasta: b, a: x, b: y <= x ? y + 1440 : y }); }
  }
  return t;
};
const i = ahora.weekday - 1, diaHoy = DIAS[i], diaAyer = DIAS[(i + 6) % 7];
const m = ahora.hour * 60 + ahora.minute;
const especial = filas('Leer Fechas').find(r => fechaDe(r.Fecha) === hoy);
let estado, abierto = false;
if (especial && /cerrado/i.test(especial['Qué pasa'] || '')) estado = 'Hoy cerrado' + (especial.Detalle ? ' · ' + especial.Detalle : '');
else {
  const t = turnos(diaHoy).find(t => m >= t.a && m < t.b) || turnos(diaAyer).find(t => t.b > 1440 && m + 1440 < t.b);
  if (t) { abierto = true; estado = 'Abierto ahora · hasta las ' + t.hasta; }
  else { const p = turnos(diaHoy).find(t => t.a > m); estado = p ? 'Cerrado · hoy abre a las ' + p.desde : 'Cerrado por hoy'; }
}
const nota = especial && !/cerrado/i.test(especial['Qué pasa'] || '') ? (especial.Detalle || especial['Qué pasa']) : '';
const semana = DIAS.map(d => { const t = turnos(d); return { d, txt: t.length ? t.map(x => x.desde + ' a ' + x.hasta).join(' y ') : 'Cerrado', hoy: d === diaHoy }; });

// Menú
const menu = filas('Leer Menú').filter(r => String(r.Plato || '').trim());
const cats = [], porCat = {};
for (const r of menu) { const c = String(r['Categoría'] || 'Otros'); if (!porCat[c]) { porCat[c] = []; cats.push(c); } porCat[c].push(r); }
const novedades = fechaDe(cfg.novedades_fecha) === hoy;
const pdd0 = novedades && String(cfg.plato_del_dia || '').trim();
const pdd = pdd0 ? pdd0.charAt(0).toUpperCase() + pdd0.slice(1) : '';
const aviso = novedades && String(cfg.aviso_del_dia || '').trim();
const fotoUrl = u => { u = String(u || '').trim(); if (!/^https:\/\//.test(u)) return ''; const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/); return m ? 'https://lh3.googleusercontent.com/d/' + m[1] + '=w900' : u; };
const plato = r => {
  const agotado = !si(r.Disponible), p = num(r.Precio);
  const chips = [r.Etiqueta ? '<span class="chip">' + esc(r.Etiqueta) + '</span>' : '', si(r.Destacado) ? '<span class="chip chip-a">Recomendado</span>' : '', agotado ? '<span class="chip chip-x">Sin stock hoy</span>' : ''].join('');
  const add = (mesaOn || webOn) && !agotado && p ? '<div class="step" data-p="' + esc(String(r.Plato).trim()) + '" data-precio="' + p + '"><button class="menos" aria-label="Sacar uno">−</button><span class="q">0</span><button class="mas" aria-label="Agregar uno">+</button></div>' : '';
  const foto = fotoUrl(r['Foto (link)']);
return '<li class="plato' + (agotado ? ' agotado' : '') + (foto ? ' con-foto' : '') + '"' + (r.Etiqueta ? ' data-etq="' + esc(r.Etiqueta) + '"' : '') + '>' + (foto ? '<button class="pl-f" data-foto="' + esc(foto) + '" aria-label="Ver foto de ' + esc(r.Plato) + '"><img src="' + esc(foto.replace(/=w\d+$/, '=w240')) + '" alt="" loading="lazy"></button>' : '') + '<div class="pl-c"><div class="pl-top"><span class="pl-n">' + esc(r.Plato) + '</span><span class="pl-p">' + (p ? plata(p) : '') + '</span></div>' +
    (r['Descripción'] ? '<p class="pl-d">' + esc(r['Descripción']) + '</p>' : '') + (chips || add ? '<div class="pl-bot"><div class="chips">' + chips + '</div>' + add + '</div>' : '') + '</div></li>';
};
const etqs = menu.map(r => String(r.Etiqueta || '').trim()).filter((t, i, a) => t && a.indexOf(t) === i);
const menuHtml = (pdd ? '<div class="pdd"><span class="eyebrow">' + RX.pdd + '</span><div class="pl-top"><span class="pl-n">' + esc(pdd) + '</span><span class="pl-p">' + (num(cfg.plato_del_dia_precio) ? plata(num(cfg.plato_del_dia_precio)) : '') + '</span></div></div>' : '') +
  '<nav class="cats">' + cats.map((c, k) => '<a href="#cat-' + k + '">' + esc(c) + '</a>').join('') + '</nav>' +
(etqs.length ? '<div class="filtros">' + ['Todos'].concat(etqs).map((t, k) => '<button data-f="' + (k ? esc(t) : '') + '"' + (k ? '' : ' class="on"') + '>' + esc(t) + '</button>').join('') + '</div>' : '') +
  cats.map((c, k) => '<section class="cat" id="cat-' + k + '"><h3>' + esc(c) + '</h3><ul>' + porCat[c].map(plato).join('') + '</ul></section>').join('');

// Links
const nombre = String(cfg.nombre_local || 'Nuestro local');
const waLocal = String(cfg.whatsapp_local || '').replace(/\D/g, '');
const ig = String(cfg.instagram || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '');
const maps = String(cfg.link_maps || '').trim() || (cfg.direccion ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(String(cfg.direccion).replace(/\(.*?\)/g, '')) : '');
const tarjetaOn = si(cfg.mod_fidelizacion);
const envioOn = webOn && String(cfg.delivery || 'Sí').trim().toLowerCase() !== 'no';
const pagosWeb = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'].filter(p => new RegExp(p.split(' ')[0], 'i').test(String(cfg.medios_pago || 'Efectivo, transferencia, Mercado Pago')));
const ICON = {
  menu: '<path d="M5 4h14M5 9h14M5 14h9M5 19h6"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="12" r="1.6"/><circle cx="13" cy="12" r="1.6"/><circle cx="17.5" cy="12" r="1.6"/>',
  wa: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.7L4 20z"/>',
  ig: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/>',
  map: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  star: '<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/>',
};
const ico = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';
const fila = (href, k, t, s, attrs) => '<a class="row" href="' + esc(href) + '"' + (attrs || '') + '><span class="ic">' + ico(k) + '</span><span class="rt"><b>' + t + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</span><span class="go">›</span></a>';
const ext = ' target="_blank" rel="noopener"';
const opinOn = si(cfg.mod_resena);
const opinPremio = opinOn && tarjetaOn && si(cfg.opinion_estampita);
const links = [
  menu.length ? fila('#menu', 'menu', RX.carta, menu.length + ' ' + RX.unidad + (pdd ? ' · hoy hay plato del día' : '')) : '',
  webOn && menu.length ? fila('#menu', 'bag', 'Pedir para retirar' + (envioOn ? ' o con envío' : ''), 'Elegís de la carta y lo mandás' + (num(cfg.tiempo_estimado_min) ? ' · listo en ~' + num(cfg.tiempo_estimado_min) + ' min' : '')) : '',
  tarjetaOn ? fila('#tarjeta', 'card', 'Mi tarjeta de visitas', cfg.fidelizacion_premio ? 'Con ' + num(cfg.fidelizacion_meta || 6) + ' visitas: ' + esc(cfg.fidelizacion_premio) : '') : '',
  !mesaOn && waLocal ? fila('https://wa.me/' + waLocal + '?text=' + encodeURIComponent('Hola! Quiero hacer una consulta'), 'wa', (si(cfg.mod_reservas) || si(cfg.mod_pedidos) || si(cfg.mod_mesa) ? RX.wa : 'Escribinos por WhatsApp'), 'Te responde ' + esc(cfg.nombre_asistente || 'el asistente') + ' al toque', ext) : '',
  ig ? fila('https://instagram.com/' + ig, 'ig', 'Instagram', '@' + esc(ig), ext) : '',
  !mesaOn && maps ? fila(maps, 'map', 'Cómo llegar', esc(String(cfg.direccion || '').replace(/\s*\(.*?\)/g, '')), ext) : '',
  opinOn && /^https:\/\//.test(String(cfg.link_resena || '').trim()) && !/DEMO/i.test(cfg.link_resena) ? fila(String(cfg.link_resena).trim(), 'star', '¿Cómo estuvo?', 'Dejanos tu reseña en Google', ext) : // 1/12: con link real de Google va directo a la reseña
  opinOn ? fila('#opinar', 'star', '¿Cómo estuvo?', opinPremio ? 'Contanos y sumás una visita extra en tu tarjeta' : 'Tu opinión nos ayuda a mejorar') : '',
].join('');

const acciones = mesaOn ? '<div class="acc"><a href="#menu" class="ac">' + ico('menu') + '<b>Pedir</b></a><a href="#mozo" class="ac">' + ico('bell') + '<b>Llamar al mozo</b></a><a href="#cuenta" class="ac">' + ico('bill') + '<b>Pedir la cuenta</b></a></div><div class="aviso" id="mesa-cerrada" style="display:none;margin-bottom:12px">La mesa todavía no está abierta. Cuando el mozo la abra vas a poder pedir desde acá.</div>' : '';
const TR = typeof exCartaEn_ === 'function' ? exCartaEn_(menu, cfg) : null;
const datos = { google: String(cfg.link_resena || '').trim(), opinPremio, mesa: mesaOn ? L.mesa : 0, slug: L.slug, en: enLocal, t: enLocal ? L.t : '', meta: num(cfg.fidelizacion_meta) || 6, premio: String(cfg.fidelizacion_premio || ''), condiciones: String(cfg.fidelizacion_condiciones || ''), nombre, tr: TR,
  web: webOn ? { envio: envioOn, costo: num(cfg.costo_envio), minimo: num(cfg.pedido_minimo), zona: String(cfg.zona_envio || ''), demora: num(cfg.tiempo_estimado_min), pagos: pagosWeb.length ? pagosWeb : ['Efectivo'], abierto } : null };
const JSONSAFE = o => JSON.stringify(o).replace(/</g, '\\x3c');

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(nombre)}</title><meta name="theme-color" content="#2B2622">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${RT.link}
<style>
:root{--bg:#FBF7F1;--card:#FFFFFF;--ink:#2B2622;--mut:#8A7F75;--line:#E6DCCF;--acc:#C8553D;--acc2:#F6E3DC;--ok:#2F6B3A;--okb:#DDEFD8}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--ink);font:15px/1.45 Montserrat,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
.wrap{max-width:460px;margin:0 auto;padding:0 16px 40px}
header{background:var(--ink);color:#fff;padding:34px 16px 58px;text-align:center}
header .tipo{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#D8CCBF}
header h1{font-size:28px;font-weight:700;letter-spacing:-.4px;margin:6px 0 12px}
.estado{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:500;background:rgba(255,255,255,.08);border-radius:99px;padding:6px 12px}
.estado i{width:8px;height:8px;border-radius:50%;background:#B9AEA3}
.estado.on i{background:#7BC67E;box-shadow:0 0 0 3px rgba(123,198,126,.25)}
.nota{font-size:12px;color:#D8CCBF;margin-top:10px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:16px;margin-top:-34px;overflow:hidden;box-shadow:0 6px 24px rgba(43,38,34,.06)}
.aviso{background:var(--acc2);color:#7A2E1F;font-size:13px;font-weight:500;padding:12px 16px;border-bottom:1px solid var(--line)}
.row{display:flex;align-items:center;gap:14px;padding:16px;border-bottom:1px solid var(--line)}
.row:last-child{border-bottom:0}
.row:active{background:#FAF5EE}
.ic{flex:none;width:40px;height:40px;border-radius:12px;background:var(--bg);display:grid;place-items:center}
.ic svg{width:21px;height:21px;fill:none;stroke:var(--acc);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.rt{flex:1;min-width:0}.rt b{display:block;font-weight:600;font-size:15px}.rt small{display:block;color:var(--mut);font-size:12.5px;margin-top:1px}
.go{color:#C9BDB0;font-size:22px;line-height:1}
.hor{margin-top:22px}
.hor summary{cursor:pointer;list-style:none;font-weight:600;font-size:13px;color:var(--mut);text-align:center}
.hor summary::-webkit-details-marker{display:none}
.hor ul{list-style:none;margin-top:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 16px}
.hor li{display:flex;justify-content:space-between;font-size:13.5px;padding:8px 0;border-bottom:1px solid var(--line)}
.hor li:last-child{border-bottom:0}.hor li.hoy{font-weight:700}
footer{text-align:center;font-size:11px;color:#B3A89C;margin-top:28px}
.vista{display:none}.vista.on{display:block}
.top{position:sticky;top:0;z-index:5;background:var(--bg);display:flex;align-items:center;gap:10px;padding:14px 0 10px;border-bottom:1px solid var(--line)}
.top a{font-size:22px;width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:var(--card);border:1px solid var(--line)}
.top h2{font-size:18px;font-weight:700}
.cats{display:flex;gap:8px;overflow-x:auto;padding:14px 0 4px;scrollbar-width:none}
.cats::-webkit-scrollbar{display:none}
.cats a{flex:none;font-size:13px;font-weight:600;padding:7px 13px;border-radius:99px;background:var(--card);border:1px solid var(--line)}
.cat{scroll-margin-top:70px}
.cat h3{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin:22px 0 4px}
.cat ul{list-style:none}
.plato{padding:13px 0;border-bottom:1px solid var(--line)}
.pl-top{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.pl-n{font-weight:600}.pl-p{font-weight:600;white-space:nowrap}
.pl-d{color:var(--mut);font-size:13px;margin-top:3px}
.plato.con-foto{display:flex;gap:12px;align-items:flex-start}.pl-c{flex:1;min-width:0}.pl-f{flex:none;width:72px;height:72px;padding:0;border:0;border-radius:10px;overflow:hidden;background:var(--line);cursor:zoom-in}.pl-f img{width:100%;height:100%;object-fit:cover;display:block}.agotado .pl-f{opacity:.5}
.visor{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:16px;cursor:zoom-out}.visor img{max-width:100%;max-height:100%;border-radius:12px}
.filtros{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 0}.filtros button{font:inherit;font-size:12px;font-weight:600;padding:6px 11px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--mut);cursor:pointer}.filtros button.on{background:var(--ink);border-color:var(--ink);color:#fff}.plato.oculto,.cat.vacia{display:none}.idioma{margin-left:auto;font:inherit;font-size:12px;font-weight:700;padding:7px 12px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}
.chip{font-size:11px;font-weight:600;padding:3px 8px;border-radius:99px;background:var(--bg);border:1px solid var(--line);color:var(--mut)}
.chip-a{background:var(--acc2);border-color:var(--acc2);color:#7A2E1F}
.chip-x{background:#EEE9E3;border-color:#EEE9E3;color:#6B625A}
.agotado .pl-n,.agotado .pl-p{color:#B3A89C}
.pdd{margin-top:16px;background:var(--ink);color:#fff;border-radius:14px;padding:14px 16px}
.eyebrow{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#E9A48F;margin-bottom:4px}
.tj{margin-top:18px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px 18px;text-align:center}
.tj .eyebrow{color:var(--acc)}
.tj h3{font-size:20px;font-weight:700;margin-bottom:4px}
.tj p{color:var(--mut);font-size:13.5px}
.sellos{display:grid;grid-template-columns:repeat(auto-fit,minmax(44px,1fr));gap:10px;margin:20px 0 16px;justify-items:center}
.sello{width:46px;height:46px;border-radius:50%;border:1.5px dashed #D9CCBD;display:grid;place-items:center;font-size:12px;color:#C9BDB0;font-weight:600}
.sello.lleno{border:0;background:var(--acc);color:#fff}
.sello.lleno svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.sello.premio{border-style:solid;border-color:var(--acc);color:var(--acc)}
.premio-ok{background:var(--okb);color:var(--ok);border-radius:12px;padding:12px;font-weight:600;font-size:14px;margin-bottom:14px}
.msg{font-size:13px;margin-top:12px;color:var(--mut)}.msg.err{color:#A03B2A}
label.campo{display:block;text-align:left;font-size:13px;font-weight:600;margin:16px 0 6px}
input[type=tel]{width:100%;font:inherit;font-size:16px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}
input[type=tel]:focus{outline:2px solid var(--acc);outline-offset:-1px;border-color:transparent}
.ok-check{display:flex;gap:10px;text-align:left;font-size:12.5px;color:var(--mut);margin-top:12px;align-items:flex-start}
.ok-check input{margin-top:2px;accent-color:var(--acc);width:16px;height:16px;flex:none}
.btn{display:block;width:100%;margin-top:16px;font:inherit;font-weight:700;font-size:15px;padding:14px;border:0;border-radius:12px;background:var(--acc);color:#fff;cursor:pointer}
.btn[disabled]{opacity:.55}
.link{background:none;border:0;font:inherit;font-size:12.5px;color:var(--mut);text-decoration:underline;margin-top:14px;cursor:pointer}
.mesa{display:inline-block;margin-top:10px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;background:var(--acc);color:#fff;border-radius:99px;padding:5px 12px}
.acc{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:-34px;margin-bottom:14px;position:relative}
.ac{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 6px 12px;text-align:center;box-shadow:0 6px 24px rgba(43,38,34,.06)}
.ac svg{width:24px;height:24px;fill:none;stroke:var(--acc);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ac b{display:block;font-size:12.5px;font-weight:600;margin-top:6px;line-height:1.25}
.acc+.panel{margin-top:0}
.pl-bot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:7px}.pl-bot .chips{margin-top:0}
.step{display:flex;align-items:center;gap:2px;flex:none;margin-left:auto}
.step button{width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--card);font:inherit;font-size:18px;font-weight:600;color:var(--acc);cursor:pointer}
.step .mas{background:var(--acc);border-color:var(--acc);color:#fff}
.step .q{min-width:22px;text-align:center;font-weight:700}
.step:not(.on) .menos,.step:not(.on) .q{display:none}
.barra{position:fixed;left:0;right:0;bottom:0;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(rgba(251,247,241,0),var(--bg) 30%);display:none;z-index:9}
.barra.on{display:block}
.barra a{display:flex;justify-content:space-between;max-width:428px;margin:0 auto;background:var(--ink);color:#fff;border-radius:14px;padding:15px 18px;font-weight:700}
.res li{display:flex;justify-content:space-between;gap:10px;padding:12px 0;border-bottom:1px solid var(--line);list-style:none;align-items:center}
.res .tot{font-weight:700;font-size:16px;border-bottom:0}
.stars{display:flex;justify-content:center;gap:6px;margin:18px 0 4px}
.stars button{background:none;border:0;padding:4px;cursor:pointer}
.stars svg{width:38px;height:38px;fill:none;stroke:#D9CCBD;stroke-width:1.5;stroke-linejoin:round}
.stars button.on svg{fill:var(--acc);stroke:var(--acc)}
.btn-g{background:var(--ink)}
.mini{display:block;text-align:center;font-size:13px;color:var(--mut);text-decoration:underline;margin-top:16px}
.bonus{background:var(--okb);color:var(--ok);border-radius:12px;padding:12px;font-weight:600;font-size:14px;margin-top:14px}
input.nom{width:100%;font:inherit;font-size:16px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);margin-top:6px;box-sizing:border-box}input.nom.mal{border-color:#A03B2A}
input.cod{width:100%;font:inherit;font-size:22px;font-weight:700;letter-spacing:.3em;text-align:center;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);margin-top:6px}input.cod::placeholder{font-size:15px;font-weight:500;letter-spacing:0;color:#B3A89C}input.cod.mal{border-color:#A03B2A}
textarea{width:100%;font:inherit;font-size:15px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);min-height:70px;margin-top:6px}
.pagos{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}
.pagos button{font:inherit;font-weight:600;padding:16px 8px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
.pagos button.on{border-color:var(--acc);background:var(--acc);color:#fff}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(120px);background:var(--ink);color:#fff;padding:13px 18px;border-radius:12px;font-weight:600;font-size:14px;transition:transform .25s;z-index:20;max-width:90vw;text-align:center}
.toast.on{transform:translateX(-50%) translateY(0)}
.ok-big{text-align:center;padding:40px 10px}.ok-big .ic2{width:64px;height:64px;border-radius:50%;background:var(--okb);display:grid;place-items:center;margin:0 auto 14px}.ok-big svg{width:30px;height:30px;fill:none;stroke:var(--ok);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}.ok-big h3{font-size:20px;margin-bottom:6px}.ok-big p{color:var(--mut);font-size:14px}
.cond{font-size:12px;color:var(--mut);margin-top:16px;line-height:1.5}
${RT.css}</style></head><body>
<div id="v-inicio" class="vista on">
<header><div class="tipo">${esc(cfg.tipo_negocio || '')}</div><h1>${esc(nombre)}</h1><div class="estado${abierto ? ' on' : ''}"><i></i>${esc(estado)}</div>${nota ? '<div class="nota">' + esc(nota) + '</div>' : ''}${mesaOn ? '<div><span class="mesa">Mesa ' + L.mesa + '</span></div>' : ''}</header>
<div class="wrap">${acciones}<div class="panel">${aviso ? '<div class="aviso">' + esc(aviso) + '</div>' : ''}${links}</div>
<details class="hor"><summary>Ver horarios de la semana</summary><ul>${semana.map(s => '<li' + (s.hoy ? ' class="hoy"' : '') + '><span>' + s.d + '</span><span>' + esc(s.txt) + '</span></li>').join('')}</ul></details>
<footer>Hecho con Nodelico</footer></div></div>
<div id="v-menu" class="vista"><div class="wrap"><div class="top"><a href="#" aria-label="Volver">‹</a><h2>${RX.titulo}</h2>${TR ? '<button class="idioma" id="idioma">English</button>' : ''}</div>${menuHtml}<footer>${RX.pie}Precios en pesos. Pueden cambiar sin aviso.</footer></div></div>
<div id="v-tarjeta" class="vista"><div class="wrap"><div class="top"><a href="#" aria-label="Volver">‹</a><h2>Mi tarjeta</h2></div><div class="tj" id="tj"></div></div></div>
<div id="v-pedido" class="vista"><div class="wrap"><div class="top"><a href="#menu" aria-label="Volver">‹</a><h2>Tu pedido</h2></div><div id="pd"></div></div></div>
<div id="v-cuenta" class="vista"><div class="wrap"><div class="top"><a href="#" aria-label="Volver">‹</a><h2>Pedir la cuenta</h2></div><div class="tj"><span class="eyebrow">Mesa ${L.mesa || ''}</span><h3>¿Cómo vas a pagar?</h3><p>Le avisamos al mozo para que te traiga la cuenta.</p><div class="pagos"><button data-pago="Efectivo">Efectivo</button><button data-pago="Tarjeta">Tarjeta</button><button data-pago="Mercado Pago">Mercado Pago</button><button data-pago="Transferencia">Transferencia</button></div></div></div></div>
<div id="v-opinar" class="vista"><div class="wrap"><div class="top"><a href="#" aria-label="Volver">‹</a><h2>Tu opinión</h2></div><div class="tj" id="op"></div></div></div>
<div id="v-listo" class="vista"><div class="wrap"><div class="ok-big"><div class="ic2"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h3 id="lt">¡Listo!</h3><p id="lp"></p><a class="btn" href="#">Volver al inicio</a></div></div></div>
<div class="barra" id="barra"><a href="#pedido"><span id="bc">Ver pedido</span><span id="bt"></span></a></div><div class="toast" id="toast"></div>
<script>
var D=${JSONSAFE(datos)};var API=${JSONSAFE(L.api || "/webhook/local-api")};
var KEY='nodelico_wa_'+D.slug;
function guardado(){try{return localStorage.getItem(KEY)||''}catch(e){return ''}}
function guardar(v){try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch(e){}}
function vista(){var h=(location.hash||'').replace('#','');if(h==='mozo'){history.replaceState(null,'',location.pathname+location.search);llamarMozo();h='';}
var v=h==='menu'||h.indexOf('cat-')===0?'menu':['tarjeta','pedido','cuenta','listo','opinar'].indexOf(h)>=0?h:'inicio';if((v==='cuenta'&&!D.mesa)||(v==='pedido'&&!D.mesa&&!D.web))v='inicio';
document.querySelectorAll('.vista').forEach(function(x){x.classList.toggle('on',x.id==='v-'+v)});if(h.indexOf('cat-')!==0)window.scrollTo(0,0);if(v==='tarjeta')abrirTarjeta();if(v==='pedido')dibujarPedido();if(v==='opinar')opinar();if(typeof barra==='function')barra(v);}
window.addEventListener('hashchange',vista);
var TJ=document.getElementById('tj');
var CHECK='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
function min1(s){s=String(s||'');return s.charAt(0).toLowerCase()+s.slice(1)}
function esc(s){return String(s||'').replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function llamar(accion,wa,acepta){return fetch('/webhook/local-tarjeta',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:D.slug,accion:accion,wa:wa,acepta:!!acepta,t:D.t})}).then(function(r){return r.json()})}
function formulario(error){
TJ.innerHTML='<span class="eyebrow">Tarjeta de visitas</span><h3>Cada visita suma</h3><p>Con '+D.meta+' visitas te ganás '+esc(min1(D.premio)||'un premio')+'.</p>'+
'<label class="campo" for="wa">Tu WhatsApp</label><input id="wa" type="tel" inputmode="numeric" autocomplete="tel" placeholder="11 2345 6789">'+
'<label class="ok-check"><input type="checkbox" id="acepta"><span>Acepto que '+esc(D.nombre)+' guarde mi número solo para la tarjeta de visitas. Puedo pedir la baja cuando quiera.</span></label>'+
'<button class="btn" id="b">'+(D.en?'Sumar mi visita de hoy':'Ver mi tarjeta')+'</button><p class="msg'+(error?' err':'')+'" id="m">'+esc(error||(D.en?'':'Para sumar la visita, apoyá el celular en el NFC de la caja.'))+'</p>';
document.getElementById('b').onclick=function(){var wa=document.getElementById('wa').value,ac=document.getElementById('acepta').checked;
if(D.en&&!ac){document.getElementById('m').className='msg err';document.getElementById('m').textContent='Tildá el permiso para crear tu tarjeta.';return}
this.disabled=true;llamar(D.en?'sumar':'ver',wa,ac).then(function(r){if(!r.ok)return formulario(r.error);guardar(wa);dibujar(r)}).catch(function(){formulario('No pudimos conectarnos. Probá de nuevo en un ratito.')})}}
function dibujar(r){
var meta=r.meta||D.meta,v=r.visitas||0,enCiclo=v%meta,completa=v>0&&enCiclo===0,llenos=completa?meta:enCiclo,falta=meta-llenos,h='';
for(var i=1;i<=meta;i++){h+='<div class="sello'+(i<=llenos?' lleno':'')+(i===meta&&i>llenos?' premio':'')+'">'+(i<=llenos?CHECK:(i===meta?'★':i))+'</div>'}
var titulo=completa?'¡Completaste la tarjeta!':(r.sumada?'¡Sumaste una visita!':(v?'Llevás '+v+(v===1?' visita':' visitas'):'Tu tarjeta está lista'));
var sub=completa?'':'Te '+(falta===1?'falta 1 visita':'faltan '+falta+' visitas')+' para '+esc(min1(r.premio||D.premio)||'el premio')+'.';
TJ.innerHTML='<span class="eyebrow">'+esc(D.nombre)+'</span><h3>'+titulo+'</h3><p>'+sub+'</p><div class="sellos">'+h+'</div>'+
(completa?'<div class="premio-ok">Tenés '+esc(r.premio||D.premio||'tu premio')+'. Mostrale esta pantalla a quien te atienda.</div>':'')+
(D.en&&!r.yaHoy?'<button class="btn" id="s">Sumar mi visita de hoy</button>':'')+
'<p class="msg">'+(r.yaHoy?'La visita de hoy ya está sumada.':(D.en?'':'Para sumar la visita, apoyá el celular en el NFC de la caja.'))+'</p>'+
(r.condiciones||D.condiciones?'<p class="cond">'+esc(r.condiciones||D.condiciones)+'</p>':'')+
'<button class="link" id="x">No es mi número</button>';
var s=document.getElementById('s');if(s)s.onclick=function(){s.disabled=true;llamar('sumar',guardado(),false).then(function(x){x.ok?dibujar(x):formulario(x.error)})};
document.getElementById('x').onclick=function(){guardar('');formulario()};}
function abrirTarjeta(){var wa=guardado();if(!wa)return formulario();TJ.innerHTML='<p class="msg">Cargando tu tarjeta…</p>';
llamar(D.en?'sumar':'ver',wa,false).then(function(r){r.ok?dibujar(r):formulario(r.error)}).catch(function(){formulario('No pudimos conectarnos. Probá de nuevo en un ratito.')})}
var CARRO={};try{CARRO=JSON.parse(sessionStorage.getItem('carro_'+D.slug+'_'+D.mesa)||'{}')}catch(e){}
function guardarCarro(){try{sessionStorage.setItem('carro_'+D.slug+'_'+D.mesa,JSON.stringify(CARRO))}catch(e){}}
function plata(n){return '$'+Number(n).toLocaleString('es-AR')}
function cuentaCarro(){var c=0,t=0;for(var k in CARRO){c+=CARRO[k].c;t+=CARRO[k].c*CARRO[k].p}return{c:c,t:t}}
document.addEventListener('click',function(e){var b=e.target.closest('.pl-f');if(!b)return;e.preventDefault();var v=document.createElement('div');v.className='visor';v.innerHTML='<img alt="">';v.firstChild.src=b.getAttribute('data-foto');v.onclick=function(){v.remove()};document.body.appendChild(v)});
document.addEventListener('click',function(e){var b=e.target.closest('.filtros button');if(!b)return;var f=b.getAttribute('data-f');document.querySelectorAll('.filtros button').forEach(function(x){x.classList.toggle('on',x===b)});document.querySelectorAll('#v-menu .plato').forEach(function(p){p.classList.toggle('oculto',!!f&&p.getAttribute('data-etq')!==f)});document.querySelectorAll('#v-menu .cat').forEach(function(s){s.classList.toggle('vacia',!s.querySelector('.plato:not(.oculto)'))})});
var EN=false;function idioma(){EN=!EN;var tr=D.tr||{};document.querySelectorAll('#v-menu .cat h3,#v-menu .pl-n,#v-menu .pl-d,#v-menu .cats a,#v-menu .chip,#v-menu .filtros button,#v-menu .top h2,#v-menu footer,#v-menu .pdd .eyebrow').forEach(function(x){if(x.getAttribute('data-es')===null)x.setAttribute('data-es',x.textContent);var es=x.getAttribute('data-es');x.textContent=EN?(tr[es.trim()]||es):es});var b=document.getElementById('idioma');if(b)b.textContent=EN?'Español':'English';document.documentElement.lang=EN?'en':'es';try{sessionStorage.setItem('nl_en',EN?'1':'0')}catch(e){}}
(function(){var b=document.getElementById('idioma');if(!b)return;b.onclick=idioma;var g=null;try{g=sessionStorage.getItem('nl_en')}catch(e){}if(g==='1'||(g===null&&!/^es/i.test(navigator.language||'es')))idioma()})();
function toast(m){var x=document.getElementById('toast');x.textContent=m;x.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(function(){x.classList.remove('on')},3200)}
function api(o){o.slug=D.slug;o.mesa=D.mesa;o.t=D.t;return fetch(API,{method:'POST',body:JSON.stringify(o)}).then(function(r){return r.json()})}
var CODK='cod_'+D.slug+'_'+D.mesa,SES='',MESA_ON=false,NOMK='nl_nombre';function miNombre(){try{return localStorage.getItem(NOMK)||''}catch(e){return ''}}
function unirse(cb){if(!D.mesa)return;api({accion:'mesa_unirse'}).then(function(r){MESA_ON=!!(r.ok&&r.abierta);SES=MESA_ON?String(r.sesion||''):'';var a=document.getElementById('mesa-cerrada');if(a)a.style.display=MESA_ON?'none':'';if(cb)cb()}).catch(function(){})}
unirse();function codGuardado(){try{return sessionStorage.getItem(CODK)||''}catch(e){return ''}}
function pintarSteps(){document.querySelectorAll('.step').forEach(function(s){var p=s.getAttribute('data-p'),c=CARRO[p]?CARRO[p].c:0;s.classList.toggle('on',c>0);s.querySelector('.q').textContent=c})}
function barra(v){var b=document.getElementById('barra'),x=cuentaCarro();b.classList.toggle('on',!!(D.mesa||D.web)&&v==='menu'&&x.c>0);document.getElementById('bc').textContent='Ver pedido · '+x.c;document.getElementById('bt').textContent=plata(x.t)}
document.querySelectorAll('.step').forEach(function(s){var p=s.getAttribute('data-p'),pr=+s.getAttribute('data-precio');
s.querySelector('.mas').onclick=function(){CARRO[p]=CARRO[p]||{c:0,p:pr};if(CARRO[p].c<20)CARRO[p].c++;guardarCarro();pintarSteps();barra('menu')};
s.querySelector('.menos').onclick=function(){if(CARRO[p]){CARRO[p].c--;if(CARRO[p].c<=0)delete CARRO[p]}guardarCarro();pintarSteps();barra('menu')}});
function dibujarPedido(){if(D.web)return dibujarWeb();var PD=document.getElementById('pd'),x=cuentaCarro(),h='';
if(!x.c){PD.innerHTML='<div class="tj"><h3>Todavía no elegiste nada</h3><p>Sumá platos desde la carta con el botón +.</p><a class="btn" href="#menu">Ver la carta</a></div>';return}
for(var k in CARRO)h+='<li><span>'+CARRO[k].c+' x '+esc(k)+'</span><span>'+plata(CARRO[k].c*CARRO[k].p)+'</span></li>';
PD.innerHTML='<ul class="res">'+h+'<li class="tot"><span>Total</span><span>'+plata(x.t)+'</span></li></ul>'+(MESA_ON?'':'<p class="msg err">La mesa todavía no está abierta. Pedile al mozo que la abra.</p>')+'<label class="campo" for="cod">Tu nombre</label><input id="cod" class="nom" autocomplete="given-name" maxlength="30" placeholder="Así el mozo sabe qué es de cada uno" value="'+esc(miNombre())+'"><label class="campo" for="nota">¿Algo para la cocina?</label><textarea id="nota" maxlength="300" placeholder="Ej: la milanesa sin sal, la carne jugosa"></textarea><button class="btn" id="env">Enviar a la cocina</button><a class="link" href="#menu" style="display:block;text-align:center">Seguir agregando</a><p class="msg" id="em"></p>';
document.getElementById('env').onclick=function(){var b=this;b.disabled=true;b.textContent='Enviando…';var items=[];for(var k in CARRO)items.push({plato:k,cant:CARRO[k].c});
var nom=document.getElementById('cod').value.trim();if(!nom){b.disabled=false;b.textContent='Enviar a la cocina';var m0=document.getElementById('em');m0.className='msg err';m0.textContent='Escribí tu nombre.';var c0=document.getElementById('cod');c0.classList.add('mal');c0.focus();return}try{localStorage.setItem(NOMK,nom)}catch(e){}api({accion:'pedido',items:items,codigo:SES,comensal:nom,nota:document.getElementById('nota').value}).then(function(r){if(!r.ok){b.disabled=false;b.textContent='Enviar a la cocina';var m=document.getElementById('em');m.className='msg err';m.textContent=r.error;if(r.codigo)unirse();return}
CARRO={};guardarCarro();pintarSteps();document.getElementById('lt').textContent='¡Pedido enviado!';document.getElementById('lp').textContent=r.mensaje+' Total: '+plata(r.total)+'.';location.hash='listo'}).catch(function(){b.disabled=false;b.textContent='Enviar a la cocina';toast('No pudimos enviarlo. Probá de nuevo.')})}}
var WEBK='nl_web_'+D.slug,WE={entrega:'Retiro',pago:''};try{var w0=JSON.parse(localStorage.getItem(WEBK)||'{}');if(w0.entrega)WE.entrega=w0.entrega;if(w0.dir)WE.dir=w0.dir;if(w0.pago)WE.pago=w0.pago}catch(e){}
function dibujarWeb(){var W=D.web,PD=document.getElementById('pd'),x=cuentaCarro(),h='';
if(!x.c){PD.innerHTML='<div class="tj"><h3>Todavía no elegiste nada</h3><p>Sumá productos desde la carta con el botón +.</p><a class="btn" href="#menu">Ver la carta</a></div>';return}
if(!W.envio)WE.entrega='Retiro';var del=WE.entrega==='Delivery',env=del?W.costo:0;
for(var k in CARRO)h+='<li><span>'+CARRO[k].c+' x '+esc(k)+'</span><span>'+plata(CARRO[k].c*CARRO[k].p)+'</span></li>';
if(env)h+='<li><span>Envío</span><span>'+plata(env)+'</span></li>';
var falta=del&&W.minimo&&x.t<W.minimo?W.minimo-x.t:0;
PD.innerHTML='<ul class="res">'+h+'<li class="tot"><span>Total</span><span>'+plata(x.t+env)+'</span></li></ul>'+
(W.abierto?'':'<p class="msg err">Ahora está cerrado. Te confirman el pedido cuando abra.</p>')+
(W.envio?'<label class="campo">¿Cómo lo recibís?</label><div class="pagos" id="we-ent"><button data-v="Retiro"'+(del?'':' class="on"')+'>Lo retiro</button><button data-v="Delivery"'+(del?' class="on"':'')+'>Con envío'+(W.costo?' ('+plata(W.costo)+')':'')+'</button></div>':'')+
(del?'<label class="campo" for="we-dir">Dirección de entrega</label><input id="we-dir" class="nom" autocomplete="street-address" maxlength="120" placeholder="Calle, número, piso y depto" value="'+esc(WE.dir||'')+'">'+(W.zona?'<p class="msg">Llegamos a: '+esc(W.zona)+'.</p>':''):'')+
(falta?'<p class="msg err">El pedido mínimo con envío es '+plata(W.minimo)+'. Te faltan '+plata(falta)+'.</p>':'')+
'<label class="campo" for="we-nom">Tu nombre</label><input id="we-nom" class="nom" autocomplete="name" maxlength="30" value="'+esc(miNombre())+'">'+
'<label class="campo" for="we-wa">Tu WhatsApp</label><input id="we-wa" class="nom" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="11 2345-6789" value="'+esc(guardado())+'">'+
'<label class="campo">¿Cómo pagás?</label><div class="pagos" id="we-pago">'+W.pagos.map(function(p){return '<button data-v="'+esc(p)+'"'+(WE.pago===p?' class="on"':'')+'>'+esc(p)+'</button>'}).join('')+'</div>'+
'<label class="campo" for="we-nota">Aclaraciones (opcional)</label><textarea id="we-nota" maxlength="300" placeholder="Sin cebolla, timbre que no anda, etc."></textarea>'+
'<p class="msg" id="we-m"></p><button class="btn" id="we-env"'+(falta?' disabled':'')+'>Enviar pedido · '+plata(x.t+env)+'</button>'+(W.demora?'<p class="msg">Demora estimada: '+W.demora+' minutos.</p>':'');
var guardaDir=function(){var d=document.getElementById('we-dir');if(d)WE.dir=d.value.trim()};
document.querySelectorAll('#we-ent button').forEach(function(b){b.onclick=function(){guardaDir();WE.entrega=b.getAttribute('data-v');dibujarWeb()}});
document.querySelectorAll('#we-pago button').forEach(function(b){b.onclick=function(){WE.pago=b.getAttribute('data-v');document.getElementById('we-m').textContent='';document.querySelectorAll('#we-pago button').forEach(function(y){y.classList.toggle('on',y===b)})}});
document.getElementById('we-env').onclick=function(){var b=this,m=document.getElementById('we-m'),mal=function(t,id){m.className='msg err';m.textContent=t;if(id){var c=document.getElementById(id);c.classList.add('mal');c.focus()}};
guardaDir();var nom=document.getElementById('we-nom').value.trim(),wa=document.getElementById('we-wa').value.replace(/[^0-9]/g,'');
if(!nom)return mal('Escribí tu nombre.','we-nom');if(wa.length<10)return mal('Escribí tu WhatsApp con código de área, así te avisan cuando esté listo.','we-wa');
if(del&&!WE.dir)return mal('Escribí la dirección de entrega.','we-dir');if(!WE.pago)return mal('Elegí cómo pagás.');
try{localStorage.setItem(NOMK,nom);localStorage.setItem(KEY,wa);localStorage.setItem(WEBK,JSON.stringify(WE))}catch(e){}
var items=[];for(var k in CARRO)items.push({plato:k,cant:CARRO[k].c});b.disabled=true;b.textContent='Enviando…';
api({accion:'pedido_web',items:items,comensal:nom,wa:wa,entrega:WE.entrega,dir:del?WE.dir:'',pago:WE.pago,nota:document.getElementById('we-nota').value.trim()}).then(function(r){
if(!r.ok){b.disabled=false;b.textContent='Enviar pedido';return mal(r.error)}
CARRO={};guardarCarro();pintarSteps();document.getElementById('lt').textContent='¡Pedido enviado!';document.getElementById('lp').textContent=r.mensaje;location.hash='listo'}).catch(function(){b.disabled=false;b.textContent='Enviar pedido';toast('No pudimos enviarlo. Probá de nuevo.')})}}
var ultMozo=0;function llamarMozo(){if(!D.mesa)return;if(Date.now()-ultMozo<60000){toast('Ya le avisamos al mozo, ya viene.');return}ultMozo=Date.now();toast('Avisando al mozo…');api({accion:'mozo'}).then(function(r){toast(r.ok?r.mensaje:r.error)}).catch(function(){ultMozo=0;toast('No pudimos avisar. Probá de nuevo.')})}
document.querySelectorAll('.pagos button').forEach(function(b){b.onclick=function(){var p=b.getAttribute('data-pago');b.disabled=true;api({accion:'cuenta',pago:p,codigo:SES}).then(function(r){b.disabled=false;if(!r.ok)return toast(r.error);document.getElementById('lt').textContent='¡Listo!';var h=esc(r.mensaje+' Pagás con '+p.toLowerCase()+'.');if(r.detalle&&r.detalle.personas.length)h+='<ul class="res" style="margin-top:14px;text-align:left">'+r.detalle.personas.map(function(x){return '<li><span>'+esc(x.nombre)+'</span><span>'+plata(x.total)+'</span></li>'}).join('')+'<li class="tot"><span>Total de la mesa</span><span>'+plata(r.detalle.total)+'</span></li></ul>';document.getElementById('lp').innerHTML=h;location.hash='listo'}).catch(function(){b.disabled=false;toast('No pudimos avisar. Probá de nuevo.')})}});
var OP=document.getElementById('op'),EST=0;
var STAR='<svg viewBox="0 0 24 24"><path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/></svg>';
var TXT=['','Muy mal','Mal','Más o menos','Bien','¡Excelente!'];
function estrellas(){var h='';for(var i=1;i<=5;i++)h+='<button data-e="'+i+'" aria-label="'+i+' estrellas"'+(i<=EST?' class="on"':'')+'>'+STAR+'</button>';return '<div class="stars">'+h+'</div>'}
function opinar(){EST=0;OP.innerHTML='<span class="eyebrow">'+esc(D.nombre)+'</span><h3>¿Cómo estuvo hoy?</h3><p>Tocá las estrellas.</p>'+estrellas()+'<div id="op2"></div>';ligar()}
function ligar(){OP.querySelectorAll('.stars button').forEach(function(b){b.onclick=function(){EST=+b.getAttribute('data-e');OP.querySelectorAll('.stars button').forEach(function(x){x.classList.toggle('on',+x.getAttribute('data-e')<=EST)});paso2()}})}
function paso2(){var bien=EST>=4,wa=guardado(),O=document.getElementById('op2');
var h='<p class="msg">'+TXT[EST]+'</p><label class="campo" for="com">'+(bien?'¿Algo que quieras contarnos? (opcional)':'¿Qué podemos mejorar?')+'</label><textarea id="com" maxlength="500" placeholder="'+(bien?'Lo que más te gustó, o algo para mejorar':'Contanos qué pasó. Lo lee el encargado.')+'"></textarea>';
if(D.opinPremio&&!wa)h+='<label class="campo" for="owa">Tu WhatsApp para sumar la visita extra (opcional)</label><input id="owa" type="tel" inputmode="numeric" placeholder="11 2345 6789"><label class="ok-check"><input type="checkbox" id="oac"><span>Acepto que '+esc(D.nombre)+' guarde mi número solo para la tarjeta de visitas. Puedo pedir la baja cuando quiera.</span></label>';
h+='<button class="btn" id="oen">'+(bien?'Enviar':'Enviar al encargado')+'</button><p class="msg" id="om"></p>';
if(!bien&&D.google)h+='<a class="mini" href="'+esc(D.google)+'" target="_blank" rel="noopener">También podés dejar tu reseña en Google</a>';
O.innerHTML=h;document.getElementById('oen').onclick=enviarOpinion}
function enviarOpinion(){var b=this,f=document.getElementById('owa'),wa=f?f.value:guardado(),ac=document.getElementById('oac');
if(f&&f.value&&!ac.checked){var m=document.getElementById('om');m.className='msg err';m.textContent='Tildá el permiso o dejá el número vacío.';return}
b.disabled=true;b.textContent='Enviando…';
api({accion:'opinion',estrellas:EST,nota:document.getElementById('com').value,wa:wa,acepta:!!(ac&&ac.checked)}).then(function(r){
if(!r.ok){b.disabled=false;b.textContent='Enviar';var m=document.getElementById('om');m.className='msg err';m.textContent=r.error;return}
if(f&&f.value&&r.bonus)guardar(f.value);
var bien=r.estrellas>=4,g=r.google||D.google;
OP.innerHTML='<span class="eyebrow">'+esc(D.nombre)+'</span><h3>'+(bien?'¡Gracias!':'Gracias por contarnos')+'</h3><p>'+esc(r.mensaje)+'</p>'+
(r.bonus?'<div class="bonus">Sumaste una visita extra en tu tarjeta'+(r.visitas?': ya tenés '+r.visitas+' de '+r.meta:'')+'.</div>':'')+
(bien&&g?'<p style="margin-top:16px">¿Nos dejás tu reseña en Google? Nos ayuda a que más gente nos conozca.</p><a class="btn btn-g" href="'+esc(g)+'" target="_blank" rel="noopener">Dejar mi reseña en Google</a>':'')+
(!bien&&g?'<a class="mini" href="'+esc(g)+'" target="_blank" rel="noopener">También podés dejar tu reseña en Google</a>':'')+
'<a class="mini" href="#">Volver al inicio</a>'}).catch(function(){b.disabled=false;b.textContent='Enviar';toast('No pudimos enviarlo. Probá de nuevo.')})}
pintarSteps();vista();
</script>${RX.mayor ? EDAD18 : ''}</body></html>`;
return [{ json: { html } }];

}
function N_tarjeta($, $input, DateTime) {
// Tarjeta de visitas: busca al cliente por WhatsApp y, si corresponde, suma la visita de hoy.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const L = $('Elegir local').first().json;
const cfg = leerCfg('Leer Configuración (tarjeta)');
const meta = Math.max(1, num(cfg.fidelizacion_meta) || 6);
const base = { meta, premio: String(cfg.fidelizacion_premio || ''), condiciones: String(cfg.fidelizacion_condiciones || '') };
const salir = (resp, fila) => [{ json: { resp, guardar: !!fila, fila: fila || {} } }];
if (!si(cfg.mod_fidelizacion)) return salir({ ok: false, error: 'La tarjeta de visitas no está activa en este local.' });
if (!/^549\d{10}$/.test(L.wa)) return salir({ ok: false, error: 'Revisá el número: código de área sin 0 y sin 15. Ej: 11 2345 6789.' });
const r = $('Leer Clientes').all().map(i => i.json).find(x => String(x.WhatsApp ?? '').replace(/\D/g, '') === L.wa);
if (r && si(r.Baja)) return salir({ ok: false, error: 'Este número pidió la baja. Si querés volver, escribile al local por WhatsApp.' });
let visitas = r ? num(r.Visitas) : 0;
let yaHoy = !!r && fechaDe(r['Última visita']) === hoy;
let sumada = false;
if (L.accion === 'sumar') {
  if (!r && !L.acepta) return salir({ ok: false, error: 'Para crear tu tarjeta necesitamos tu permiso para guardar el número.' });
  if (!(String(cfg.codigo_nfc || '').trim() && L.t === String(cfg.codigo_nfc).trim())) return salir({ ok: false, error: 'Las visitas se suman apoyando el celular en el NFC del local.' });
  if (!yaHoy) { visitas += 1; sumada = true; yaHoy = true; }
}
const resp = Object.assign({ ok: true, visitas, sumada, yaHoy, nuevo: !r }, base);
if (!sumada) return salir(resp);
const fila = { WhatsApp: L.wa, Comercio_ID: L.cid, Visitas: visitas, 'Última visita': hoy };
if (!r) Object.assign(fila, { 'Primer contacto': hoy, 'Acepta novedades': 'Sin responder', 'Asistente pausado': 'No', 'Baja': 'No' });
return salir(resp, fila);

}
function N_mesa($, $input, DateTime) {
// Pedido, mozo o cuenta desde la mesa. Llamar al mozo y pedir la cuenta no piden código; el pedido sí. Arma el pedido con los precios de la planilla.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const L = $('Elegir local').first().json;
const cfg = leerCfg('Leer Configuración (mesa)');
const err = e => [{ json: { destino: 'error', resp: { ok: false, error: e } } }];
if (!si(cfg.mod_mesa)) return err('Los pedidos desde la mesa no están activos en este local.');
if (!L.mesa) return err('No sabemos de qué mesa es este link. Pedile ayuda al mozo.');
// Cada mesa tiene una fila en la pestaña Códigos de mesa. El mozo la abre y la cierra desde el panel.
const codigos = $('Leer Códigos (mesa)').all().map(i => i.json).filter(r => num(r.Mesa));
const cm = codigos.find(r => num(r.Mesa) === L.mesa);
if (codigos.length && !cm) return err('Esta mesa no está en la lista del local. Pedile ayuda al mozo.');
const cuando = ahora.toFormat('dd/MM/yyyy HH:mm');
const sello = ahora.toFormat('yyMMdd-HHmmss');
// La mesa está abierta cuando tiene código: lo pone el mozo desde el panel al abrirla y se borra al cerrarla.
const actual = cm ? String(cm['Código'] ?? '').replace(/\D/g, '') : '';
const minDe = v => { const x = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\D+(\d{1,2}):(\d{2})/); return x ? ((+x[3] * 12 + +x[2]) * 31 + +x[1]) * 1440 + +x[4] * 60 + +x[5] : 0; };
// Lo que pidió cada persona desde que se abrió la mesa.
const detalle = () => {
if (!actual || L.codigo !== actual) return null;
const desde = minDe(cm.Desde), per = {}; let tot = 0;
for (const i of $('Leer Pedidos (mesa)').all()) {
const r = i.json;
if (String(r['Dirección'] || '') !== 'Mesa ' + L.mesa || /cancel/i.test(String(r.Estado || '')) || minDe(r['Fecha y hora']) < desde) continue;
const n = String(r.Nombre || '').split(' · ')[1] || 'Sin nombre', t = num(r.Total);
per[n] = per[n] || { nombre: n, total: 0, lineas: [] }; per[n].total += t; per[n].lineas.push(String(r.Pedido || '')); tot += t;
}
return { personas: Object.keys(per).map(k => per[k]), total: tot };
};
if (L.accion === 'mesa_unirse') return [{ json: { destino: 'nada', resp: { ok: true, mesa: L.mesa, abierta: !!actual, sesion: actual } } }];
if (L.accion === 'mesa_detalle') { const d = detalle(); return d ? [{ json: { destino: 'nada', resp: Object.assign({ ok: true }, d) } }] : err('La mesa no está abierta.'); }
if (L.accion === 'mozo' || L.accion === 'cuenta') {
  const pide = L.accion === 'mozo' ? 'Mozo' : 'Cuenta';
  const pagos = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'];
  const pago = pide === 'Cuenta' && pagos.includes(L.pago) ? L.pago : '';
  const fila = { Comercio_ID: L.cid, ID: 'L-' + sello + '-' + L.mesa, 'Fecha y hora': cuando, Mesa: L.mesa, Pide: pide, Pago: pago, Estado: 'Pendiente', Notas: L.nota };
  const aviso = 'Mesa ' + L.mesa + (pide === 'Mozo' ? ' llama al mozo' : ' pide la cuenta' + (pago ? ' (' + pago + ')' : ''));
  return [{ json: { destino: 'llamado', fila, aviso, resp: { ok: true, pide, detalle: pide === 'Cuenta' ? detalle() : null, mensaje: pide === 'Mozo' ? 'Listo, ya le avisamos al mozo.' : 'Listo, ya te traen la cuenta.' } } }];
}
if (!actual) return [{ json: { destino: 'error', resp: { ok: false, codigo: true, error: 'La mesa no está abierta. Pedile al mozo que la abra.' } } }];
if (L.codigo !== actual) return [{ json: { destino: 'error', resp: { ok: false, codigo: true, error: 'La mesa se cerró o se volvió a abrir. Tocá Enviar de nuevo.' } } }];
if (!L.comensal) return err('Escribí tu nombre, así el mozo sabe qué es de cada uno.');
// Pedido: cada plato tiene que existir en el Menú y estar disponible. El precio sale siempre de la planilla.
const menu = {};
for (const i of $('Leer Menú (mesa)').all()) { const r = i.json; if (String(r.Plato || '').trim()) menu[String(r.Plato).trim().toLowerCase()] = r; }
const lineas = [], faltan = [];
let total = 0;
for (const it of L.items) {
  const r = menu[String(it.plato || '').trim().toLowerCase()];
  const cant = Math.max(0, Math.min(20, parseInt(it.cant, 10) || 0));
  if (!cant) continue;
  if (!r || !si(r.Disponible)) { faltan.push(String(it.plato || '')); continue; }
  const p = num(r.Precio);
  total += p * cant;
  lineas.push(cant + ' x ' + String(r.Plato).trim());
}
if (faltan.length) return err('Se terminó: ' + faltan.join(', ') + '. Sacalo del pedido y volvé a enviarlo.');
if (!lineas.length) return err('El pedido está vacío.');
const id = 'M-' + sello + '-' + L.mesa;
const fila = { Comercio_ID: L.cid, ID: id, 'Fecha y hora': cuando, Nombre: 'Mesa ' + L.mesa + ' · ' + L.comensal, Pedido: lineas.join(', '), Total: total, Entrega: 'Mesa', 'Dirección': 'Mesa ' + L.mesa, Estado: 'Nuevo', Notas: L.nota };
return [{ json: { destino: 'pedido', fila, aviso: 'Mesa ' + L.mesa + ' (' + L.comensal + ') pidió: ' + lineas.join(', ') + ' · $' + plataTxt(total) + (L.nota ? ' · Nota: ' + L.nota : ''), resp: { ok: true, id, total, lineas, mensaje: 'Tu pedido ya está en la cocina.' } } }];

}
function N_opinion($, $input, DateTime) {
// Opinión del cliente: la guarda para el encargado y, si corresponde, suma una visita extra (una sola vez por cliente).
// La visita extra es por opinar, sin importar las estrellas ni si después reseña en Google.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const L = $('Elegir local').first().json;
const cfg = leerCfg('Leer Configuración (opinión)');
const err = e => [{ json: { ok: false, resp: { ok: false, error: e } } }];
if (!si(cfg.mod_resena)) return err('Las opiniones no están activas en este local.');
const estrellas = Math.max(0, Math.min(5, parseInt(L.estrellas, 10) || 0));
if (!estrellas) return err('Elegí de 1 a 5 estrellas.');
const enLocal = !!String(cfg.codigo_nfc || '').trim() && L.t === String(cfg.codigo_nfc).trim();
const comentario = String(L.nota || '').trim();
const google = String(cfg.link_resena || '').trim();
const premioOn = si(cfg.mod_fidelizacion) && si(cfg.opinion_estampita);
let cliente = null, bonus = false, aviso = '';
let waOk = /^549\d{10}$/.test(L.wa) ? L.wa : '';
if (waOk) {
  const r = $('Leer Clientes (opinión)').all().map(i => i.json).find(x => String(x.WhatsApp ?? '').replace(/\D/g, '') === waOk);
  if (r && si(r.Baja)) waOk = '';
  else if (!r && !L.acepta) waOk = '';
  else if (premioOn && !(r && si(r['Opinión premiada']))) {
    bonus = true;
    cliente = { WhatsApp: waOk, Comercio_ID: L.cid, Visitas: (r ? num(r.Visitas) : 0) + 1, 'Opinión premiada': 'Sí' };
    if (!r) Object.assign(cliente, { 'Primer contacto': hoy, 'Acepta novedades': 'Sin responder', 'Asistente pausado': 'No', 'Baja': 'No' });
  }
}
const fila = { Comercio_ID: L.cid, ID: 'O-' + ahora.toFormat('yyMMdd-HHmmss'), 'Fecha y hora': ahora.toFormat('dd/MM/yyyy HH:mm'), Estrellas: estrellas, Comentario: comentario, Mesa: enLocal && L.mesa ? L.mesa : '', WhatsApp: waOk, Estado: 'Nueva' };
if (estrellas <= 3) aviso = 'Opinión de ' + estrellas + (estrellas === 1 ? ' estrella' : ' estrellas') + (fila.Mesa ? ' (mesa ' + fila.Mesa + ')' : '') + ': ' + (comentario || 'sin comentario');
const meta = Math.max(1, num(cfg.fidelizacion_meta) || 6);
return [{ json: { ok: true, fila, cliente, bonus, aviso, resp: { ok: true, estrellas, bonus, visitas: cliente ? cliente.Visitas : null, meta, google, mensaje: estrellas >= 4 ? 'Nos alegra que lo hayas disfrutado.' : 'Gracias por contarnos. El encargado lo va a leer.' } } }];

}
function N_validar($, $input, DateTime) {
// Panel del local: revisa el código y decide qué hacer (mostrar el panel, mandar datos o cambiar algo).
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const L = $('Elegir local').first().json;
const cfg = leerCfg('Leer Configuración (salón)');
const ok = (!!String(cfg.codigo_salon || '').trim() && L.k === String(cfg.codigo_salon).trim()) || (typeof PP_ROL !== 'undefined' && !!PP_ROL && PP_ROL.k === L.k && PP_ROL.slug === L.slug);
const nombre = String(cfg.nombre_local || 'Tu local');
const error = e => [{ json: { destino: 'error', resp: { ok: false, error: e } } }];
if (L.tipo === 'salon') return [{ json: { destino: 'pagina', ok, nombre, vista: L.vista, nfc: ok ? String(cfg.codigo_nfc || '') : '' } }];
if (!ok) return error('Código del salón incorrecto.');
if (L.accion === 'salon_estado') {
  const VALIDOS = {
    Pedidos: ['Nuevo', 'En preparación', 'Listo', 'En camino', 'Entregado', 'Cancelado'],
    Mesas: ['Pendiente', 'Atendido'],
    Reservas: ['Pendiente', 'Confirmada', 'Llegó', 'No vino', 'Cancelada'],
    Opiniones: ['Nueva', 'Vista', 'Resuelta'],
  };
  const v = VALIDOS[L.hoja];
  if (!v || !L.id || !v.includes(L.estado)) return error('Estado no válido.');
  // Aviso por WhatsApp al cliente: retiro listo o delivery en camino (lo decide 'Armar aviso al cliente').
  const aviso = L.hoja === 'Pedidos' && ['Listo', 'En camino'].includes(L.estado) && si(cfg.aviso_pedido ?? 'Sí');
  return [{ json: { destino: 'estado', hoja: L.hoja, fila: { ID: L.id, Estado: L.estado }, aviso, resp: { ok: true } } }];
}
if (L.accion === 'salon_stock') {
  if (!L.plato) return error('Falta el plato.');
  return [{ json: { destino: 'stock', fila: { Plato: L.plato, Disponible: L.disp }, resp: { ok: true, plato: L.plato, disponible: L.disp } } }];
}
if (L.accion === 'salon_mesa') {
  // Abrir mesa: código nuevo. Cerrar (cuenta cobrada): se borra el código y desde ese QR ya no se puede pedir.
  if (!L.mesa) return error('Falta la mesa.');
  if (L.estado !== 'abrir') return [{ json: { destino: 'codigo', llamado: L.id, fila: { Mesa: L.mesa, 'Código': '', Desde: '' }, resp: { ok: true, mesa: L.mesa, abierta: false } } }];
  const codigo = String(1000 + Math.floor(Math.random() * 9000));
  return [{ json: { destino: 'codigo', llamado: L.id, fila: { Mesa: L.mesa, 'Código': codigo, Desde: ahora.toFormat('dd/MM/yyyy HH:mm') }, resp: { ok: true, mesa: L.mesa, abierta: true, codigo } } }];
}
if (L.accion === 'salon_reserva') {
  const f = L.form, t = v => String(v ?? '').trim();
  const nombre = t(f.nombre).slice(0, 60), hora = (t(f.hora).match(/^(\d{1,2}):(\d{2})$/) || []);
  const personas = Math.max(0, Math.min(60, parseInt(f.personas, 10) || 0));
  if (!nombre) return error('Falta el nombre.');
  if (!hora.length || +hora[1] > 23 || +hora[2] > 59) return error('Revisá la hora.');
  if (!personas) return error('¿Para cuántas personas?');
  const dia = /^\d{2}\/\d{2}\/\d{4}$/.test(t(f.fecha)) ? t(f.fecha) : hoy;
  let wa = t(f.wa).replace(/\D/g, '').replace(/^0+/, ''); if (wa.length === 10) wa = '549' + wa;
  const fila = { Comercio_ID: L.cid, ID: 'R-' + ahora.toFormat('yyMMdd-HHmmss'), Fecha: dia, Hora: hora[1].padStart(2, '0') + ':' + hora[2], Nombre: nombre, Personas: personas, Sector: t(f.sector).slice(0, 40), Estado: 'Confirmada', Notas: t(f.notas).slice(0, 200) || 'Cargada desde el panel', WhatsApp: wa };
  return [{ json: { destino: 'reserva', fila, resp: { ok: true, id: fila.ID } } }];
}
if (L.accion === 'salon_pedido') return [{ json: { destino: 'pedido_manual' } }];
const parte = ['reservas', 'opiniones', 'carta', 'mesas'].includes(L.parte) ? L.parte : 'datos';
return [{ json: { destino: parte, nfc: parte === 'mesas' ? String(cfg.codigo_nfc || '') : '' } }];

}
function N_datos_salon($, $input, DateTime) {
// Junta los pedidos abiertos de hoy y los llamados pendientes para la pantalla del salón.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const hoyDM = ahora.toFormat('dd/MM');
const cuando = v => {
  if (typeof v === 'number') { const d = DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }); return { dm: d.toFormat('dd/MM'), hm: d.toFormat('HH:mm') }; }
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\s+(\d{1,2}):(\d{2})/);
  return m ? { dm: m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0'), hm: m[3].padStart(2, '0') + ':' + m[4] } : { dm: '', hm: '' };
};
const pedidos = $('Leer Pedidos (salón)').all().map(i => i.json)
  .filter(r => r.ID && !['Entregado', 'Cancelado'].includes(String(r.Estado || '')) && cuando(r['Fecha y hora']).dm === hoyDM)
  .map(r => ({ hoja: 'Pedidos', id: String(r.ID), hora: cuando(r['Fecha y hora']).hm, tipo: String(r.Entrega || ''), nombre: String(r.Nombre || ''), pedido: String(r.Pedido || ''), total: num(r.Total), estado: String(r.Estado || 'Nuevo'), notas: String(r.Notas || ''), dir: String(r['Dirección'] || ''), pago: String(r.Pago || ''), pagado: String(r.Pagado || '') }));
const llamados = $('Leer Mesas (salón)').all().map(i => i.json)
  .filter(r => r.ID && String(r.Estado || '') === 'Pendiente' && cuando(r['Fecha y hora']).dm === hoyDM)
  .map(r => ({ hoja: 'Mesas', id: String(r.ID), hora: cuando(r['Fecha y hora']).hm, mesa: num(r.Mesa), pide: String(r.Pide || ''), pago: String(r.Pago || ''), notas: String(r.Notas || '') }));
return [{ json: { resp: { ok: true, ahora: ahora.toFormat('HH:mm'), pedidos, llamados } } }];

}
function N_datos_extra($, $input, DateTime) {
// Datos para las pestañas del panel: reservas de hoy, opiniones sin resolver y la carta con su stock.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const parte = $('Validar salón').first().json.destino;
const hora = v => {
  if (typeof v === 'number') { const m = Math.round((v % 1) * 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  const m = String(v ?? '').match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
};
const filas = n => $(n).all().map(i => i.json);
let resp = { ok: true, ahora: ahora.toFormat('HH:mm') };
if (parte === 'reservas') {
  resp.reservas = filas('Leer Reservas (salón)')
    .filter(r => r.ID && fechaDe(r.Fecha) === hoy && String(r.Estado || '') !== 'Cancelada')
    .map(r => ({ id: String(r.ID), hora: hora(r.Hora), nombre: String(r.Nombre || ''), personas: num(r.Personas), sector: String(r.Sector || ''), ocasion: String(r['Ocasión'] || ''), estado: String(r.Estado || 'Pendiente'), notas: String(r.Notas || ''), wa: String(r.WhatsApp || '').replace(/\D/g, '') }))
    .sort((a, b) => a.hora.localeCompare(b.hora));
} else if (parte === 'opiniones') {
  resp.opiniones = filas('Leer Opiniones (salón)')
    .filter(r => r.ID && String(r.Estado || 'Nueva') !== 'Resuelta')
    .map(r => ({ id: String(r.ID), cuando: String(r['Fecha y hora'] || '').replace(/^\D+/, ''), estrellas: num(r.Estrellas), comentario: String(r.Comentario || ''), mesa: num(r.Mesa), estado: String(r.Estado || 'Nueva') }))
    .reverse().slice(0, 40);
} else if (parte === 'mesas') {
  resp.mesas = filas('Leer Códigos (salón)').filter(r => num(r.Mesa))
    .map(r => ({ mesa: num(r.Mesa), codigo: String(r['Código'] ?? '').replace(/\D/g, ''), desde: String(r.Desde || '').replace(/^\D+/, '') }))
    .sort((a, b) => a.mesa - b.mesa);
  resp.nfc = $('Validar salón').first().json.nfc || '';
} else {
  resp.carta = filas('Leer Menú (salón)')
    .filter(r => String(r.Plato || '').trim())
    .map(r => ({ cat: String(r['Categoría'] || 'Otros'), plato: String(r.Plato).trim(), precio: num(r.Precio), hay: si(r.Disponible), foto: String(r['Foto (link)'] || '').trim(), desc: String(r['Descripción'] || ''), etq: String(r.Etiqueta || ''), dest: si(r.Destacado) }));
}
return [{ json: { resp } }];

}
function N_salon($, $input, DateTime) {
// Panel del local (se instala en la tablet o el celular como una app): pedidos y llamados, reservas de hoy, opiniones y stock de la carta.
const V = $('Validar salón').first().json;
const L = $('Elegir local').first().json;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const q = '?l=' + encodeURIComponent(L.slug) + '&k=' + encodeURIComponent(L.k);
const api0 = L.api || 'local';
const base = api0 + q;              // manifest e ícono los sirve el backend
const panelUrl = (L.panel || 'local') + q; // dónde vive el panel
const pub = L.pub || 'local';        // página pública del local (la que abren los QR)
const ICONO = { 192: '', 512: '' };

// Ícono (para la pantalla de inicio)
if (V.vista === 'icono') {
  const s = String(L.tam || '') === '192' ? 192 : 512;
  return [{ json: { icono: true }, binary: { data: { data: ICONO[s], mimeType: 'image/png', fileName: 'icono-' + s + '.png' } } }];
}
// Manifest: nombre e ícono cuando lo instalan
if (V.vista === 'manifest') {
  const m = {
    name: V.nombre + ' · Panel', short_name: V.nombre,
    start_url: panelUrl + (L.panel ? '' : '&vista=salon'), scope: L.panel ? L.panel.replace(/[^/]*$/, '') : './', display: 'standalone', orientation: 'any',
    background_color: '#2B2622', theme_color: '#2B2622', lang: 'es',
    icons: [192, 512].map(s => ({ src: L.iconos ? L.iconos + 'icono-' + s + '.png' : base + '&vista=icono&s=' + s, sizes: s + 'x' + s, type: 'image/png', purpose: 'any maskable' })),
  };
  return [{ json: { ct: 'application/manifest+json; charset=utf-8', body: JSON.stringify(m) } }];
}

const D = JSON.stringify({ slug: L.slug, k: L.k, nombre: V.nombre, api: L.api || '/webhook/local-api', pub, nfc: V.nfc || '', panel: panelUrl }).replace(/</g, '\\x3c');

// Hoja para imprimir los QR: uno general y uno por mesa (las mesas salen de la pestaña Códigos de mesa).
if (V.vista === 'qr') {
  const qr = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>QR · ${esc(V.nombre)}</title><link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;700&display=swap" rel="stylesheet">
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Montserrat,system-ui,sans-serif;color:#2B2622;background:#F4EEE6;padding:24px 16px}
.top{max-width:900px;margin:0 auto 18px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}h1{font-size:20px}
.top p{font-size:13px;color:#8A7F75;margin-top:4px}button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:10px 14px;background:#2B2622;color:#fff;cursor:pointer}
.hoja{max-width:900px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px}
.qr{background:#fff;border:1px solid #E6DCCF;border-radius:16px;padding:18px 14px 14px;text-align:center;break-inside:avoid}
.qr .c{width:150px;height:150px;margin:0 auto 12px}.qr .c img,.qr .c canvas{width:150px!important;height:150px!important}
.qr b{display:block;font-size:18px}.qr small{display:block;color:#8A7F75;font-size:12px;margin-top:4px}
.nfc{max-width:900px;margin:18px auto 0;font-size:13px;color:#8A7F75;background:#fff;border:1px dashed #D9CCBD;border-radius:12px;padding:12px 14px;word-break:break-all}
@media print{body{background:#fff;padding:0}.top button,.nfc{display:none}.qr{border-color:#ccc}}</style></head><body>
<div class="top"><div><h1>${esc(V.nombre)} · QR para imprimir</h1><p>Recortalos y pegalos en cada mesa. El de la mesa abre la carta; se puede pedir cuando el mozo abre la mesa desde el panel.</p></div><button onclick="print()">Imprimir</button></div>
<div class="hoja" id="h"><div class="qr"><small>Cargando…</small></div></div><div class="nfc" id="nfc"></div>
<script>var D=${D};
function link(m){if(D.pub.indexOf('local.nodelico.com')>-1)return 'https://'+D.slug+'.nodelico.com/'+(m?'?m='+m:'');return D.pub+(D.pub.indexOf('?')<0?'?':'&')+'l='+encodeURIComponent(D.slug)+(m?'&m='+m:'')}
function tarjeta(t,s,u){var d=document.createElement('div');d.className='qr';d.innerHTML='<div class="c"></div><b></b><small></small>';d.querySelector('b').textContent=t;d.querySelector('small').textContent=s;document.getElementById('h').appendChild(d);new QRCode(d.querySelector('.c'),{text:u,width:300,height:300,colorDark:'#2B2622',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M})}
fetch(D.api,{method:'POST',body:JSON.stringify({accion:'salon_datos',parte:'mesas',slug:D.slug,k:D.k})}).then(function(r){return r.json()}).then(function(r){document.getElementById('h').innerHTML='';
tarjeta(D.nombre,'Carta, horarios y más',link(0));(r.mesas||[]).forEach(function(m){tarjeta('Mesa '+m.mesa,'Escaneá para pedir',link(m.mesa))});
if(r.nfc)document.getElementById('nfc').textContent='Para grabar el NFC de la caja (suma visitas a la tarjeta): '+link(0)+'&t='+r.nfc})
.catch(function(){document.getElementById('h').innerHTML='<div class="qr"><small>No se pudieron cargar las mesas.</small></div>'});
</script></body></html>`;
  return [{ json: { ct: 'text/html; charset=utf-8', body: qr } }];
}
const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(V.nombre)} · Panel</title><meta name="theme-color" content="#2B2622">
<link rel="manifest" href="${esc(base)}&vista=manifest">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="${esc(V.nombre)}"><link rel="apple-touch-icon" href="${esc(L.iconos ? L.iconos + 'icono-192.png' : base + '&vista=icono&s=192')}">
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#F4EEE6;--card:#FFFFFF;--ink:#2B2622;--mut:#8A7F75;--line:#E6DCCF;--acc:#C8553D;--yel:#FFF1C9;--yelt:#7A5B06;--ora:#FDE3CF;--orat:#9A4A12;--blu:#DCE8F7;--blut:#24538A;--grn:#DDEFD8;--grnt:#2F6B3A;--red:#F6DCD6;--redt:#8A2E1F}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font:15px/1.4 Montserrat,system-ui,sans-serif;-webkit-font-smoothing:antialiased;padding-bottom:env(safe-area-inset-bottom)}
header{background:var(--ink);color:#fff;position:sticky;top:0;z-index:5;padding-top:env(safe-area-inset-top)}
.bar{padding:12px 18px;display:flex;align-items:center;gap:12px}
.bar h1{font-size:17px;font-weight:700}.bar small{color:#D8CCBF;font-size:12px;display:block;font-weight:500}
.sp{flex:1}.reloj{font-size:21px;font-weight:700;font-variant-numeric:tabular-nums}
.son{font:inherit;font-size:12px;font-weight:600;background:rgba(255,255,255,.1);color:#fff;border:0;border-radius:99px;padding:8px 12px;cursor:pointer}
.son.on{background:var(--acc)}
.estado{font-size:12px;color:#D8CCBF}
nav{display:flex;gap:4px;padding:0 12px;overflow-x:auto;scrollbar-width:none}nav::-webkit-scrollbar{display:none}
nav button{font:inherit;font-size:14px;font-weight:600;color:#D8CCBF;background:none;border:0;padding:10px 12px 12px;border-bottom:3px solid transparent;cursor:pointer;white-space:nowrap;display:flex;gap:6px;align-items:center}
nav button.on{color:#fff;border-color:var(--acc)}
nav i{font-style:normal;background:var(--acc);color:#fff;border-radius:99px;font-size:11px;padding:1px 7px;min-width:20px;text-align:center}
nav i:empty{display:none}
main{padding:18px 18px 40px}
.tab{display:none}.tab.on{display:block}
h2{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin:6px 0 10px;display:flex;gap:8px;align-items:center}
h2 b{background:var(--ink);color:#fff;border-radius:99px;padding:1px 8px;font-size:11px;letter-spacing:0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px;margin-bottom:24px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px}
.card.nuevo{animation:pop 1.2s ease 2}
@keyframes pop{50%{box-shadow:0 0 0 4px rgba(200,85,61,.35)}}
.ll{background:var(--yel);border-color:#F2DD9C}.ll.cuenta{background:var(--blu);border-color:#BFD3EE}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.big{font-size:20px;font-weight:700}.hora{color:var(--mut);font-size:13px;font-weight:600}
.tipo{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mut)}
.items{list-style:none;font-size:15px}.items li{padding:3px 0;border-bottom:1px dashed var(--line)}.items li:last-child{border-bottom:0}
.nota{font-size:13px;background:#FBF7F1;border-radius:8px;padding:8px 10px}
.meta{font-size:13px;color:var(--mut)}
.pie{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:4px;flex-wrap:wrap}
.chip{font-size:12px;font-weight:700;border-radius:99px;padding:4px 10px;background:#EEE9E3;color:#6B625A}
.e-Nuevo,.e-Pendiente,.e-Nueva{background:var(--yel);color:var(--yelt)}.e-En-preparación{background:var(--ora);color:var(--orat)}
.e-Listo,.e-En-camino,.e-Confirmada,.e-Vista{background:var(--blu);color:var(--blut)}.e-Llegó{background:var(--grn);color:var(--grnt)}.e-No-vino{background:var(--red);color:var(--redt)}
.btns{display:flex;gap:6px;flex-wrap:wrap}
.btn{font:inherit;font-weight:700;font-size:14px;border:0;border-radius:10px;padding:10px 13px;background:var(--ink);color:#fff;cursor:pointer}
.btn.sec{background:#EEE9E3;color:var(--ink)}
.btn[disabled]{opacity:.5}
.est{color:var(--acc);font-size:17px;letter-spacing:1px}
.vacio{color:var(--mut);font-size:14px;padding:18px;border:1px dashed #D9CCBD;border-radius:14px;text-align:center}
.cat{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);font-weight:700;margin:18px 0 6px}
.lista{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;max-width:720px}
.pl{display:flex;align-items:center;gap:12px;padding:12px 14px;border-bottom:1px solid var(--line)}.pl:last-child{border-bottom:0}
.pl .n{flex:1;font-weight:600}.pl .p{color:var(--mut);font-size:13px;margin-right:6px}
.pl.sin .n{color:#B3A89C;text-decoration:line-through}
.sw{position:relative;width:118px;flex:none;font:inherit;font-size:12px;font-weight:700;border:0;border-radius:99px;padding:8px 0;cursor:pointer;background:var(--grn);color:var(--grnt)}
.pl.sin .sw{background:var(--red);color:var(--redt)}
.ft{flex:none;width:44px;height:44px;border-radius:8px;overflow:hidden;background:var(--line);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:10px;font-weight:700;color:var(--mut);text-align:center;line-height:1.1}.ft img{width:100%;height:100%;object-fit:cover}.ft.subiendo{opacity:.4;pointer-events:none}
.n.ed{font:inherit;font-weight:600;background:none;border:0;padding:0;text-align:left;color:inherit;cursor:pointer;text-decoration:underline dotted #C9BDB0;text-underline-offset:3px}.etq{font-size:11px;font-weight:600;color:var(--mut)}
.chk{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;padding:8px 0;cursor:pointer}.chk input{width:18px;height:18px;accent-color:var(--acc)}
.link-x{font:inherit;font-size:13px;color:var(--redt);background:none;border:0;text-decoration:underline;margin-top:14px;cursor:pointer}
.hz{display:grid;gap:4px}.hz-d{display:grid;grid-template-columns:140px 1fr 1fr;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)}.hz-d:last-child{border-bottom:0}.hz-d.off .hz-t{opacity:.3;pointer-events:none}.hz-t{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--mut)}.hz-t .in{padding:8px 6px;margin:0;min-width:0}
@media (max-width:640px){.hz-d{grid-template-columns:1fr 1fr}.hz-d .chk{grid-column:1/-1;padding:2px 0}}
.kpis{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}.kpi .big{font-size:24px}
.br{display:grid;grid-template-columns:minmax(70px,42%) 1fr 34px;gap:8px;align-items:center;font-size:13px;padding:3px 0}.br span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.br i{height:10px;background:#F0E9E0;border-radius:99px;overflow:hidden}.br b{display:block;height:100%;background:var(--acc);border-radius:99px}.br em{font-style:normal;font-weight:700;text-align:right}
.ayuda{font-size:13px;color:var(--mut);margin-bottom:6px;max-width:720px}
.err{max-width:420px;margin:80px auto;text-align:center;color:var(--mut);padding:0 16px}
.acc{display:flex;gap:8px;justify-content:flex-end;margin:-4px 0 6px}a.btn{text-decoration:none;display:inline-block}
.mesa .cod{font-size:34px;font-weight:700;letter-spacing:.18em;font-variant-numeric:tabular-nums}.mesa .cod.sin{font-size:15px;letter-spacing:0;color:var(--mut);font-weight:600}
.modal{display:none;position:fixed;inset:0;background:rgba(43,38,34,.55);z-index:20;align-items:flex-end;justify-content:center}.modal.on{display:flex}
.caja{background:var(--bg);width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom))}
@media(min-width:700px){.modal{align-items:center}.caja{border-radius:18px}}
.mtop{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.mtop h3{font-size:18px}.x{font-size:26px;line-height:1;background:none;border:0;cursor:pointer;color:var(--mut);padding:4px 8px}
.f{display:block;font-size:13px;font-weight:600;margin:12px 0 5px}.in{width:100%;font:inherit;font-size:15px;padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}
.fila2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.seg{display:flex;gap:6px}.seg button{flex:1;font:inherit;font-weight:600;font-size:14px;padding:10px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;color:var(--ink)}.seg button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.picker{background:#fff;border:1px solid var(--line);border-radius:12px;max-height:280px;overflow:auto;margin-top:6px}.pk{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--line)}.pk:last-child{border-bottom:0}.pk .n{flex:1;font-size:14px;font-weight:600}.pk .p{font-size:12px;color:var(--mut)}
.st{display:flex;align-items:center;gap:6px}.st button{width:32px;height:32px;border-radius:99px;border:1px solid var(--line);background:#fff;font-size:18px;cursor:pointer;color:var(--ink)}.st span{min-width:18px;text-align:center;font-weight:700}
.tot{display:flex;justify-content:space-between;font-weight:700;margin-top:12px;font-size:16px}.merr{color:#A03B2A;font-size:13px;margin-top:10px;min-height:1em}.ancho{width:100%;margin-top:8px;padding:13px}
.inst{display:none;margin:0 18px 0;background:#3A332E;color:#EDE4DA;font-size:12.5px;border-radius:10px;padding:10px 12px}
.inst.on{display:block}.inst button{font:inherit;font-weight:700;color:#fff;background:var(--acc);border:0;border-radius:8px;padding:6px 10px;margin-left:8px;cursor:pointer}
</style></head><body>
${V.ok ? `<header><div class="bar"><div><h1>${esc(V.nombre)}</h1><small>Panel del local</small></div><div class="sp"></div><span class="estado" id="est">Conectando…</span><button class="son" id="son">Activar sonido</button><span class="reloj" id="reloj"></span></div>
<nav><button data-t="ahora" class="on">Ahora <i id="b-ahora"></i></button><button data-t="reservas">Reservas de hoy <i id="b-reservas"></i></button><button data-t="opiniones">Opiniones <i id="b-opiniones"></i></button><button data-t="mesas">Mesas</button><button data-t="carta">Carta y stock</button><button data-t="horarios">Horarios</button><button data-t="numeros">Números</button></nav></header>
<div class="inst" id="inst"><span id="inst-t"></span></div>
<main>
<section class="tab on" id="t-ahora"><div class="acc"><button class="btn" id="nuevo-pd">+ Cargar pedido</button></div><h2>Llamados de mesas <b id="nl">0</b></h2><div class="grid" id="ll"></div><h2>Pedidos abiertos de hoy <b id="np">0</b></h2><div class="grid" id="pd"></div></section>
<section class="tab" id="t-reservas"><div class="acc"><button class="btn" id="nueva-rs">+ Cargar reserva</button></div><h2>Reservas de hoy <b id="nr">0</b></h2><div class="grid" id="rs"><div class="vacio">Cargando…</div></div></section>
<section class="tab" id="t-opiniones"><h2>Opiniones sin resolver <b id="no">0</b></h2><div class="grid" id="op"><div class="vacio">Cargando…</div></div></section>
<section class="tab" id="t-mesas"><p class="ayuda">Decile el código a la mesa cuando se sienta: lo necesitan para pedir desde el QR. Cuando cobran, tocá "Cobrada" y la mesa recibe un código nuevo.</p><div class="acc"><a class="btn sec" id="imp-qr" target="_blank" rel="noopener">Imprimir QR de mesas</a></div><div class="grid" id="ms"><div class="vacio">Cargando…</div></div></section>
<section class="tab" id="t-carta"><p class="ayuda">Tocá el nombre de un plato para cambiarlo. El botón de la derecha lo marca sin stock: en la carta aparece como "Sin stock hoy" y no se puede pedir.</p><div class="acc"><button class="btn" id="nuevo-pl">+ Agregar plato</button></div><div id="ct"><div class="vacio">Cargando…</div></div></section>
<section class="tab" id="t-horarios"><p class="ayuda">Son los horarios que ven tus clientes en la página. Si un día cerrás o abrís distinto, cargalo en Fechas especiales.</p><div id="hz"><div class="vacio">Cargando…</div></div></section>
<section class="tab" id="t-numeros"><div class="acc" id="nm-per"></div><div id="nm"><div class="vacio">Cargando…</div></div></section>
</main>
<div class="modal" id="modal"><div class="caja" role="dialog" aria-modal="true"><div class="mtop"><h3 id="m-t"></h3><button class="x" id="m-x" aria-label="Cerrar">×</button></div><div id="m-c"></div><p class="merr" id="m-e"></p><button class="btn ancho" id="m-ok">Guardar</button></div></div>` : '<div class="err"><h1 style="font-size:20px;color:#2B2622;margin-bottom:8px">Link incompleto</h1><p>Falta el código del panel o no es correcto. Lo encontrás en la planilla, en Configuración (código del salón).</p></div>'}
<script>
var D=${D};
var FLUJO={Mesa:['Nuevo','En preparación','Listo','Entregado'],Retiro:['Nuevo','En preparación','Listo','Entregado'],Delivery:['Nuevo','En preparación','Listo','En camino','Entregado']};
var VISTOS=null,SONIDO=false,ctx=null,TAB='ahora',ULT={};
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function plata(n){return '$'+Number(n).toLocaleString('es-AR')}
function cls(e){return 'chip e-'+esc(e).replace(/ /g,'-')}
function api(o){o.slug=D.slug;o.k=D.k;return fetch(D.api,{method:'POST',body:JSON.stringify(o)}).then(function(r){return r.json()})}
function beep(){if(!SONIDO||!ctx)return;[0,0.18].forEach(function(t){var o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=880;o.connect(g);g.connect(ctx.destination);g.gain.setValueAtTime(0.0001,ctx.currentTime+t);g.gain.exponentialRampToValueAtTime(0.3,ctx.currentTime+t+0.02);g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+t+0.15);o.start(ctx.currentTime+t);o.stop(ctx.currentTime+t+0.16)})}
function siguiente(p){var f=FLUJO[p.tipo]||FLUJO.Retiro,i=f.indexOf(p.estado);return i>=0&&i<f.length-1?f[i+1]:''}
function boton(h,id,e,txt,sec){return '<button class="btn'+(sec?' sec':'')+'" data-h="'+h+'" data-id="'+esc(id)+'" data-e="'+esc(e)+'">'+esc(txt||e)+'</button>'}
function ligar(cont,despues){cont.querySelectorAll('[data-id]').forEach(function(b){b.onclick=function(){b.disabled=true;var c=b.closest('.com,.card,tr'),tx=b.textContent,vuelve=function(){b.disabled=false;b.textContent=tx;if(c)c.style.opacity=''};b.textContent='✓ '+tx;if(c){c.style.transition='opacity .15s';c.style.opacity='.5'}api({accion:'salon_estado',hoja:b.getAttribute('data-h'),id:b.getAttribute('data-id'),estado:b.getAttribute('data-e')}).then(function(r){if(!r.ok){vuelve();return}despues()}).catch(vuelve)}})}
function badge(t,n){document.getElementById('b-'+t).textContent=n?n:''}
// Ahora
function dibujarAhora(r){var nuevos=false,ids={};
var ll=r.llamados.map(function(x){ids[x.id]=1;var n=VISTOS&&!VISTOS[x.id];if(n)nuevos=true;
return '<div class="card ll'+(x.pide==='Cuenta'?' cuenta':'')+(n?' nuevo':'')+'"><div class="top"><span class="big">Mesa '+x.mesa+'</span><span class="hora">'+esc(x.hora)+'</span></div><div style="font-weight:700;font-size:16px">'+(x.pide==='Cuenta'?'Pide la cuenta'+(x.pago?' · '+esc(x.pago):''):'Llama al mozo')+'</div>'+(x.notas?'<div class="nota">'+esc(x.notas)+'</div>':'')+'<div class="pie"><span></span>'+(x.pide==='Cuenta'?'<button class="btn" data-cobrar="'+x.mesa+'" data-ll="'+esc(x.id)+'">Cobrada · cerrar mesa</button>':boton('Mesas',x.id,'Atendido'))+'</div></div>'}).join('');
var pd=r.pedidos.map(function(x){ids[x.id]=1;var n=VISTOS&&!VISTOS[x.id];if(n)nuevos=true;var s=siguiente(x);
var titulo=x.tipo==='Mesa'?esc(x.dir||x.nombre):esc(x.nombre||'Sin nombre');
return '<div class="card'+(n?' nuevo':'')+'"><div class="top"><span><span class="tipo">'+esc(x.tipo||'Pedido')+'</span><br><span class="big">'+titulo+'</span></span><span class="hora">'+esc(x.hora)+'</span></div><ul class="items">'+x.pedido.split(/,\s*/).map(function(i){return '<li>'+esc(i)+'</li>'}).join('')+'</ul>'+
(x.notas?'<div class="nota">'+esc(x.notas)+'</div>':'')+(x.tipo==='Delivery'&&x.dir?'<div class="nota">'+esc(x.dir)+'</div>':'')+
'<div class="pie"><span><span class="'+cls(x.estado)+'">'+esc(x.estado)+'</span> <b style="margin-left:6px">'+plata(x.total)+'</b></span>'+(s?boton('Pedidos',x.id,s):'')+'</div></div>'}).join('');
var a=document.getElementById('ll'),b=document.getElementById('pd');
a.innerHTML=ll||'<div class="vacio">Ninguna mesa está llamando.</div>';b.innerHTML=pd||'<div class="vacio">No hay pedidos abiertos.</div>';
document.getElementById('nl').textContent=r.llamados.length;document.getElementById('np').textContent=r.pedidos.length;
badge('ahora',r.llamados.length+r.pedidos.filter(function(p){return p.estado==='Nuevo'}).length);
if(nuevos)beep();VISTOS=ids;ligar(a,cargarAhora);ligar(b,cargarAhora);ligarCobrar(a,cargarAhora)}
// Reservas
function dibujarReservas(r){var c=document.getElementById('rs');
c.innerHTML=r.reservas.map(function(x){var b='';
if(x.estado==='Pendiente')b+=boton('Reservas',x.id,'Confirmada','Confirmar',true);
if(x.estado==='Pendiente'||x.estado==='Confirmada')b+=boton('Reservas',x.id,'Llegó')+boton('Reservas',x.id,'No vino','No vino',true);
return '<div class="card"><div class="top"><span class="big">'+esc(x.hora||'--:--')+'</span><span class="'+cls(x.estado)+'">'+esc(x.estado)+'</span></div><div style="font-weight:700;font-size:16px">'+esc(x.nombre||'Sin nombre')+'</div>'+
'<div class="meta">'+[x.personas?x.personas+(x.personas===1?' persona':' personas'):'',x.sector,x.ocasion].filter(Boolean).map(esc).join(' · ')+'</div>'+
(x.notas?'<div class="nota">'+esc(x.notas)+'</div>':'')+'<div class="pie">'+(x.wa?'<a class="meta" href="https://wa.me/'+esc(x.wa)+'" target="_blank" rel="noopener">WhatsApp</a>':'<span></span>')+'<div class="btns">'+b+'</div></div></div>'}).join('')||'<div class="vacio">No hay reservas para hoy.</div>';
document.getElementById('nr').textContent=r.reservas.length;
badge('reservas',r.reservas.filter(function(x){return x.estado==='Pendiente'||x.estado==='Confirmada'}).length);ligar(c,function(){cargarParte('reservas')})}
// Opiniones
function dibujarOpiniones(r){var c=document.getElementById('op');
c.innerHTML=r.opiniones.map(function(x){var s='';for(var i=1;i<=5;i++)s+=i<=x.estrellas?'★':'☆';
return '<div class="card"><div class="top"><span class="est">'+s+'</span><span class="hora">'+esc(x.cuando)+(x.mesa?' · Mesa '+x.mesa:'')+'</span></div>'+
(x.comentario?'<div style="font-size:15px">'+esc(x.comentario)+'</div>':'<div class="meta">Sin comentario</div>')+
'<div class="pie"><span class="'+cls(x.estado)+'">'+esc(x.estado)+'</span><div class="btns">'+(x.estado==='Nueva'?boton('Opiniones',x.id,'Vista','Vista',true):'')+boton('Opiniones',x.id,'Resuelta')+'</div></div></div>'}).join('')||'<div class="vacio">No hay opiniones pendientes.</div>';
document.getElementById('no').textContent=r.opiniones.length;
badge('opiniones',r.opiniones.filter(function(x){return x.estado==='Nueva'}).length);ligar(c,function(){cargarParte('opiniones')})}
// Carta
function fu(u,w){u=String(u||'');var id='',i=u.indexOf('/file/d/');if(u.indexOf('drive.google.com')>=0){if(i>=0)id=u.slice(i+8).split('/')[0].split('?')[0];else{var j=u.indexOf('id=');if(j>=0)id=u.slice(j+3).split('&')[0]}}if(id)return 'https://lh3.googleusercontent.com/d/'+id+'=w'+w;var k=u.lastIndexOf('=w');return k>0&&u.indexOf('googleusercontent')>=0?u.slice(0,k)+'=w'+w:u}
function achicar(f,cb){var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/jpeg',0.8))};im.onerror=function(){cb('')};im.src=r.result};r.onerror=function(){cb('')};r.readAsDataURL(f)}
function subirFoto(i){var f=i.files&&i.files[0];if(!f)return;var l=i.parentNode;l.classList.add('subiendo');estado('Subiendo foto…');achicar(f,function(d){if(!d){l.classList.remove('subiendo');estado('No se pudo leer la foto');return}api({accion:'salon_foto',plato:i.getAttribute('data-p'),foto:d}).then(function(r){l.classList.remove('subiendo');if(!r.ok){estado(r.error||'No se pudo subir la foto');return}estado('Foto guardada');CARTA=null;cargarParte('carta')}).catch(function(){l.classList.remove('subiendo');estado('No se pudo subir, probá de nuevo')})})}
var LISTAS=null,HZ=null,NMD=30;
function listas(){return LISTAS?Promise.resolve(LISTAS):api({accion:'salon_plato',op:'listas'}).then(function(r){if(r.ok)LISTAS=r;return r})}
function opciones(ops,v,vacio){return (vacio?'<option value="">'+vacio+'</option>':'')+(ops||[]).map(function(o){return '<option'+(o===v?' selected':'')+'>'+esc(o)+'</option>'}).join('')}
function editarPlato(nombre){var p=null;(CARTA||[]).forEach(function(x){if(x.plato===nombre)p=x});p=p||{plato:'',cat:'',precio:'',desc:'',etq:'',dest:false};
listas().then(function(L){var cats=L.categorias||[],etqs=L.etiquetas||[];
abrir(nombre?'Editar plato':'Agregar plato','<label class="f" for="e-n">Nombre</label><input class="in" id="e-n" maxlength="80" value="'+esc(p.plato)+'">'+
'<div class="fila2"><div><label class="f" for="e-c">Categoría</label>'+(cats.length?'<select class="in" id="e-c">'+opciones(cats,p.cat)+'</select>':'<input class="in" id="e-c" maxlength="40" value="'+esc(p.cat)+'">')+'</div><div><label class="f" for="e-p">Precio</label><input class="in" id="e-p" inputmode="numeric" value="'+(p.precio||'')+'"></div></div>'+
'<label class="f" for="e-d">Descripción (opcional)</label><input class="in" id="e-d" maxlength="200" value="'+esc(p.desc)+'">'+
'<div class="fila2"><div><label class="f" for="e-t">Etiqueta (opcional)</label><select class="in" id="e-t">'+opciones(etqs,p.etq,'Sin etiqueta')+'</select></div><div><label class="chk" style="margin-top:22px"><input type="checkbox" id="e-r"'+(p.dest?' checked':'')+'> Recomendado</label></div></div>'+
(nombre?'<button type="button" class="link-x" id="e-x">Quitar de la carta</button>':''),
function(){return api({accion:'salon_plato',op:'guardar',original:nombre,plato:val('e-n'),cat:val('e-c'),precio:val('e-p'),desc:val('e-d'),etiqueta:val('e-t'),destacado:document.getElementById('e-r').checked}).then(function(r){if(r.ok){CARTA=null;cargarParte('carta')}return r})});
var x=document.getElementById('e-x');if(x)x.onclick=function(){if(x.getAttribute('data-ok')!=='1'){x.setAttribute('data-ok','1');x.textContent='Tocá de nuevo para quitar '+nombre;return}x.disabled=true;
api({accion:'salon_plato',op:'borrar',original:nombre}).then(function(r){if(!r.ok){document.getElementById('m-e').textContent=r.error||'No se pudo quitar';x.disabled=false;return}cerrar();estado('Plato quitado');CARTA=null;cargarParte('carta')}).catch(function(){x.disabled=false;document.getElementById('m-e').textContent='Sin conexión. Probá de nuevo.'})}})}
function hInput(id,v){return '<input class="in" type="time" id="'+id+'" value="'+(v||'')+'">'}
function dibujarHorarios(r){var c=document.getElementById('hz');if(!r.ok){c.innerHTML='<div class="vacio">'+esc(r.error||'No se pudo cargar')+'</div>';return}HZ=r;
var h='<div class="card"><div class="hz">'+r.dias.map(function(d,i){return '<div class="hz-d'+(d.abre?'':' off')+'" data-i="'+i+'"><label class="chk"><input type="checkbox" class="hz-a"'+(d.abre?' checked':'')+'> '+esc(d.dia)+'</label><span class="hz-t">'+hInput('d1'+i,d.d1)+'<span>a</span>'+hInput('h1'+i,d.h1)+'</span><span class="hz-t">'+hInput('d2'+i,d.d2)+'<span>a</span>'+hInput('h2'+i,d.h2)+'</span></div>'}).join('')+'</div><div class="pie"><span class="meta">Dejá vacío el turno que no usás.</span><button class="btn" id="hz-g">Guardar horarios</button></div></div>';
h+='<h2 style="margin-top:22px">Fechas especiales</h2><div class="card"><div class="fila2"><div><label class="f" for="fe-f">Fecha</label><input class="in" type="date" id="fe-f"></div><div><label class="f" for="fe-q">Qué pasa</label><select class="in" id="fe-q">'+opciones(r.tipos,'Cerrado')+'</select></div></div><label class="f" for="fe-d">Detalle (opcional)</label><input class="in" id="fe-d" maxlength="120" placeholder="Feriado, vacaciones, abrimos de 20 a 2…"><div class="pie"><span class="meta">La página avisa ese día que está cerrado o con otro horario.</span><button class="btn" id="fe-a">Agregar fecha</button></div></div>';
h+=r.fechas.length?'<div class="grid" style="margin-top:12px">'+r.fechas.map(function(f){return '<div class="card"><div class="top"><span class="big">'+esc(f.txt)+'</span><span class="chip">'+esc(f.que)+'</span></div>'+(f.detalle?'<div class="meta">'+esc(f.detalle)+'</div>':'')+'<div class="pie"><span></span><button class="btn sec" data-fb="'+f.fecha+'">Quitar</button></div></div>'}).join('')+'</div>':'<div class="vacio" style="margin-top:12px">No hay fechas especiales cargadas.</div>';
c.innerHTML=(r.aviso?'<p class="merr" style="margin-bottom:10px">'+esc(r.aviso)+'</p>':'')+h;
c.querySelectorAll('.hz-a').forEach(function(x){x.onchange=function(){x.closest('.hz-d').classList.toggle('off',!x.checked)}});
document.getElementById('hz-g').onclick=function(){var b=this;b.disabled=true;b.textContent='Guardando…';var dias=HZ.dias.map(function(d,i){return{dia:d.dia,abre:c.querySelector('.hz-d[data-i="'+i+'"] .hz-a').checked,d1:val('d1'+i),h1:val('h1'+i),d2:val('d2'+i),h2:val('h2'+i),delivery:d.delivery}});
api({accion:'salon_horario',op:'guardar',dias:dias}).then(function(x){if(!x.ok){b.disabled=false;b.textContent='Guardar horarios';estado(x.error||'No se pudo guardar');return}estado(x.aviso?'Guardado: revisá el aviso':'Horarios guardados');dibujarHorarios(x)}).catch(function(){b.disabled=false;b.textContent='Guardar horarios';estado('Sin conexión. Probá de nuevo.')})};
document.getElementById('fe-a').onclick=function(){var b=this;if(!val('fe-f')){estado('Elegí la fecha');return}b.disabled=true;api({accion:'salon_horario',op:'fecha_agregar',fecha:val('fe-f'),que:val('fe-q'),detalle:val('fe-d')}).then(function(x){if(!x.ok){b.disabled=false;estado(x.error||'No se pudo');return}estado('Fecha agregada');dibujarHorarios(x)}).catch(function(){b.disabled=false;estado('Sin conexión. Probá de nuevo.')})};
c.querySelectorAll('[data-fb]').forEach(function(b){b.onclick=function(){b.disabled=true;api({accion:'salon_horario',op:'fecha_borrar',fecha:b.getAttribute('data-fb')}).then(function(x){if(!x.ok){b.disabled=false;estado(x.error||'No se pudo');return}estado('Fecha quitada');dibujarHorarios(x)}).catch(function(){b.disabled=false})}})}
function kpi(t,v,s){return '<div class="card kpi"><span class="tipo">'+t+'</span><span class="big">'+v+'</span>'+(s?'<span class="meta">'+s+'</span>':'')+'</div>'}
function cmp(a,b){if(!b)return a?'Sin datos del período anterior':'';var d=Math.round((a-b)/b*100);return (d>=0?'+':'')+d+'% contra los '+NMD+' días anteriores'}
function barras(items,lab){var max=Math.max.apply(null,items.map(function(x){return x.n}).concat([1]));return items.map(function(x){return '<div class="br"><span>'+esc(lab(x))+'</span><i><b style="width:'+Math.round(x.n/max*100)+'%"></b></i><em>'+x.n+'</em></div>'}).join('')}
function dibujarNumeros(r){var c=document.getElementById('nm');if(!r.ok){c.innerHTML='<div class="vacio">'+esc(r.error||'No se pudo cargar')+'</div>';return}
var p=r.pedidos,h='<div class="grid kpis">'+kpi('Pedidos',p.n,cmp(p.n,p.antes))+kpi('Vendido en pedidos',plata(p.total),cmp(p.total,p.totalAntes))+kpi('Ticket promedio',p.ticket?plata(p.ticket):'—','')+kpi('Reservas',r.reservas.n,r.reservas.personas+' personas'+(r.reservas.noVino?' · '+r.reservas.noVino+' no vinieron':''))+kpi('Opiniones',r.opiniones.n?r.opiniones.promedio+' ★':'—',r.opiniones.n+' en el período')+kpi('Clientes',r.clientes.total,r.clientes.nuevos+' nuevos · '+r.clientes.vuelven+' volvieron')+'</div>';
h+='<div class="grid"><div class="card"><h2>Lo más pedido</h2>'+(r.top.length?barras(r.top,function(x){return x.plato}):'<div class="meta">Todavía no hay pedidos en el período.</div>')+'</div>';
h+='<div class="card"><h2>Pedidos por día</h2>'+barras(r.semana,function(x){return x.dia})+'</div>';
h+='<div class="card"><h2>Pedidos por hora</h2>'+(r.horas.length?barras(r.horas,function(x){return String(x.hora).padStart(2,'0')+' h'}):'<div class="meta">Sin datos todavía.</div>')+'</div></div>';
h+='<p class="meta">Cuenta los pedidos de la planilla (QR de mesa, mostrador y WhatsApp), sin los cancelados.</p>';c.innerHTML=h}
function cargarNumeros(){document.getElementById('nm-per').innerHTML=[7,30,90].map(function(d){return '<button class="btn'+(d===NMD?'':' sec')+'" data-nd="'+d+'">'+d+' días</button>'}).join('');
document.querySelectorAll('[data-nd]').forEach(function(b){b.onclick=function(){NMD=+b.getAttribute('data-nd');cargarNumeros()}});
return api({accion:'salon_numeros',dias:NMD}).then(dibujarNumeros).catch(function(){})}
function dibujarCarta(r){var c=document.getElementById('ct'),cats=[],por={};
r.carta.forEach(function(p){if(!por[p.cat]){por[p.cat]=[];cats.push(p.cat)}por[p.cat].push(p)});
c.innerHTML=cats.map(function(k){return '<div class="cat">'+esc(k)+'</div><div class="lista">'+por[k].map(function(p){
return '<div class="pl'+(p.hay?'':' sin')+'"><label class="ft" title="Cambiar la foto">'+(p.foto?'<img src="'+esc(fu(p.foto,160))+'" alt="">':'<span>+ Foto</span>')+'<input type="file" accept="image/*" data-p="'+esc(p.plato)+'" hidden></label><button class="n ed" data-ed="'+esc(p.plato)+'">'+esc(p.plato)+(p.etq?' <span class="etq">· '+esc(p.etq)+'</span>':'')+'</button><span class="p">'+(p.precio?plata(p.precio):'')+'</span><button class="sw" data-p="'+esc(p.plato)+'" data-hay="'+(p.hay?1:0)+'">'+(p.hay?'Hay':'Sin stock')+'</button></div>'}).join('')+'</div>'}).join('')||'<div class="vacio">La carta está vacía.</div>';
c.querySelectorAll('.ft input').forEach(function(i){i.onchange=function(){subirFoto(i)}});
c.querySelectorAll('[data-ed]').forEach(function(b){b.onclick=function(){editarPlato(b.getAttribute('data-ed'))}});
c.querySelectorAll('.sw').forEach(function(b){b.onclick=function(){var hay=b.getAttribute('data-hay')==='1',fila=b.parentNode;b.disabled=true;
fila.classList.toggle('sin',hay);b.textContent=hay?'Sin stock':'Hay';b.setAttribute('data-hay',hay?'0':'1');
api({accion:'salon_stock',plato:b.getAttribute('data-p'),disp:!hay}).then(function(r){b.disabled=false;if(!r.ok)throw 0}).catch(function(){b.disabled=false;fila.classList.toggle('sin',!hay);b.textContent=hay?'Hay':'Sin stock';b.setAttribute('data-hay',hay?'1':'0');estado('No se pudo guardar, probá de nuevo')})}})}
function estado(t){var e=document.getElementById('est');if(e)e.textContent=t}
function cargarAhora(){return api({accion:'salon_datos'}).then(function(r){if(!r.ok){estado(r.error);return}estado('Actualizado '+r.ahora);dibujarAhora(r)}).catch(function(){estado('Sin conexión, reintentando…')})}
// Mesas y códigos
function ligarCobrar(cont,despues){cont.querySelectorAll('[data-cobrar]').forEach(function(b){b.onclick=function(){b.disabled=true;b.textContent='Cambiando…';
api({accion:'salon_mesa',mesa:+b.getAttribute('data-cobrar'),id:b.getAttribute('data-ll')||'',estado:b.getAttribute('data-op')||'cerrar'}).then(function(r){if(!r.ok){b.disabled=false;b.textContent='Cobrada';estado(r.error||'No se pudo');return}estado('Mesa '+r.mesa+(r.abierta?' abierta':' cerrada'));despues();if(TAB==='mesas'||ULT.mesas)cargarParte('mesas')}).catch(function(){b.disabled=false;b.textContent='Cobrada'})}})}
function dibujarMesas(r){var c=document.getElementById('ms');
c.innerHTML=r.mesas.map(function(x){return '<div class="card mesa"><div class="top"><span class="big">Mesa '+x.mesa+'</span><span class="hora">'+(x.desde?'desde '+esc(x.desde):'')+'</span></div>'+
(x.codigo?'<div class="cod">Abierta</div>':'<div class="cod sin">Libre</div>')+'<div class="pie"><span></span><button class="btn" data-cobrar="'+x.mesa+'" data-op="'+(x.codigo?'cerrar':'abrir')+'">'+(x.codigo?'Cerrar mesa':'Abrir mesa')+'</button></div></div>'}).join('')||'<div class="vacio">No hay mesas cargadas. Agregalas en la planilla, pestaña Códigos de mesa.</div>';
ligarCobrar(c,function(){})}
// Cargar a mano (pedidos por teléfono o mostrador, reservas)
var MOD=null,CARTA=null;
function abrir(t,html,ok){MOD=ok;document.getElementById('m-t').textContent=t;document.getElementById('m-c').innerHTML=html;document.getElementById('m-e').textContent='';var b=document.getElementById('m-ok');b.disabled=false;b.textContent='Guardar';document.getElementById('modal').classList.add('on')}
function cerrar(){document.getElementById('modal').classList.remove('on');MOD=null}
function val(id){var e=document.getElementById(id);return e?e.value:''}
function seg(id,ops,v){return '<div class="seg" id="'+id+'">'+ops.map(function(o){return '<button type="button" data-v="'+o+'"'+(o===v?' class="on"':'')+'>'+o+'</button>'}).join('')+'</div>'}
function segVal(id){var b=document.querySelector('#'+id+' button.on');return b?b.getAttribute('data-v'):''}
function ligarSeg(id,cb){document.querySelectorAll('#'+id+' button').forEach(function(b){b.onclick=function(){document.querySelectorAll('#'+id+' button').forEach(function(x){x.classList.toggle('on',x===b)});if(cb)cb(b.getAttribute('data-v'))}})}
function nuevaReserva(){var d=new Date(),h=String(d.getHours()+1).padStart(2,'0')+':00';
abrir('Cargar reserva','<label class="f" for="r-n">Nombre</label><input class="in" id="r-n" maxlength="60" autocomplete="off"><div class="fila2"><div><label class="f" for="r-h">Hora</label><input class="in" id="r-h" type="time" value="'+h+'"></div><div><label class="f" for="r-p">Personas</label><input class="in" id="r-p" type="number" min="1" max="60" value="2"></div></div><label class="f" for="r-s">Sector (opcional)</label><input class="in" id="r-s" maxlength="40" placeholder="Salón, terraza…"><label class="f" for="r-w">WhatsApp (opcional)</label><input class="in" id="r-w" inputmode="tel" placeholder="11 2345 6789"><label class="f" for="r-o">Notas (opcional)</label><input class="in" id="r-o" maxlength="200">',
function(){return api({accion:'salon_reserva',form:{nombre:val('r-n'),hora:val('r-h'),personas:val('r-p'),sector:val('r-s'),wa:val('r-w'),notas:val('r-o')}}).then(function(r){if(r.ok)cargarParte('reservas');return r})})}
function nuevoPedido(){var CANT={};
var dibujar=function(){var t=0,h='';(CARTA||[]).forEach(function(p,i){if(!p.hay&&!CANT[i])return;var c=CANT[i]||0;t+=c*p.precio;h+='<div class="pk"><span class="n">'+esc(p.plato)+'</span><span class="p">'+plata(p.precio)+'</span><span class="st"><button type="button" data-i="'+i+'" data-d="-1">−</button><span>'+c+'</span><button type="button" data-i="'+i+'" data-d="1">+</button></span></div>'});
var pk=document.getElementById('p-pk');if(!pk)return;pk.innerHTML=CARTA?h||'<div class="pk"><span class="n">No hay platos con stock.</span></div>':'<div class="pk"><span class="n">Cargando la carta…</span></div>';document.getElementById('p-t').textContent=plata(t);
pk.querySelectorAll('button').forEach(function(b){b.onclick=function(){var i=+b.getAttribute('data-i');CANT[i]=Math.max(0,Math.min(50,(CANT[i]||0)+(+b.getAttribute('data-d'))));dibujar()}})};
abrir('Cargar pedido',seg('p-tipo',['Retiro','Delivery','Mesa'],'Retiro')+'<div id="p-extra"></div><label class="f" for="p-w">WhatsApp (opcional)</label><input class="in" id="p-w" inputmode="tel" placeholder="11 2345 6789"><label class="f">Platos</label><div class="picker" id="p-pk"></div><div class="tot"><span>Total</span><span id="p-t">$0</span></div><label class="f" for="p-pg">Pago</label><select class="in" id="p-pg"><option value="">Sin definir</option><option>Efectivo</option><option>Transferencia</option><option>Mercado Pago</option><option>Tarjeta</option></select><label class="f" for="p-o">Nota para la cocina (opcional)</label><input class="in" id="p-o" maxlength="300">',
function(){var items=[];for(var i in CANT)if(CANT[i])items.push({plato:CARTA[i].plato,cant:CANT[i]});
return api({accion:'salon_pedido',form:{tipo:segVal('p-tipo'),nombre:val('p-n'),mesa:val('p-m'),dir:val('p-d'),wa:val('p-w'),pago:val('p-pg'),nota:val('p-o'),items:items}}).then(function(r){if(!r.ok)return r;cargarAhora();if(!r.promo)return r;var e=document.getElementById('m-e');e.style.color='var(--ok,#2F6B3A)';e.textContent='Guardado con '+r.promo+'. Total real: '+plata(r.total)+'.';document.getElementById('p-t').textContent=plata(r.total);return new Promise(function(ok){setTimeout(function(){e.style.color='';ok(r)},2600)})})});
var extra=function(t){document.getElementById('p-extra').innerHTML=t==='Mesa'?'<label class="f" for="p-m">Mesa</label><input class="in" id="p-m" type="number" min="1" max="500">':'<label class="f" for="p-n">Nombre</label><input class="in" id="p-n" maxlength="60" autocomplete="off">'+(t==='Delivery'?'<label class="f" for="p-d">Dirección</label><input class="in" id="p-d" maxlength="120">':'')};
extra('Retiro');ligarSeg('p-tipo',extra);dibujar();
if(!CARTA)api({accion:'salon_datos',parte:'carta'}).then(function(r){if(r.ok){CARTA=r.carta;dibujar()}})}
var DIB={reservas:dibujarReservas,opiniones:dibujarOpiniones,carta:function(r){CARTA=r.carta;dibujarCarta(r)},mesas:dibujarMesas};
function cargarParte(p){if(p==='horarios')return api({accion:'salon_horario',op:'ver'}).then(dibujarHorarios).catch(function(){});if(p==='numeros')return cargarNumeros();ULT[p]=Date.now();return api({accion:'salon_datos',parte:p}).then(function(r){if(r.ok)DIB[p](r)}).catch(function(){})}
function tab(t){TAB=t;document.querySelectorAll('nav button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-t')===t)});document.querySelectorAll('.tab').forEach(function(s){s.classList.toggle('on',s.id==='t-'+t)});if(t!=='ahora')cargarParte(t);window.scrollTo(0,0);try{sessionStorage.setItem('tab',t)}catch(e){}}
function reloj(){var d=new Date();document.getElementById('reloj').textContent=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
function ayudaInstalar(){var st=window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches||navigator.standalone;if(st)return;
var ios=/iphone|ipad|ipod/i.test(navigator.userAgent),x=document.getElementById('inst'),t=document.getElementById('inst-t');try{if(localStorage.getItem('inst_no'))return}catch(e){}
t.innerHTML=ios?'Para tenerlo como app: tocá Compartir y después "Agregar a inicio".':'Para tenerlo como app: abrí el menú de Chrome (⋮) y tocá "Agregar a la pantalla principal".';
var c=document.createElement('button');c.textContent='Entendido';c.onclick=function(){x.classList.remove('on');try{localStorage.setItem('inst_no','1')}catch(e){}};t.appendChild(c);x.classList.add('on');
window.addEventListener('beforeinstallprompt',function(ev){ev.preventDefault();t.innerHTML='Podés instalar este panel como una app.';var b=document.createElement('button');b.textContent='Instalar';b.onclick=function(){ev.prompt();x.classList.remove('on')};t.appendChild(b)})}
if(document.getElementById('son')){
document.getElementById('son').onclick=function(){SONIDO=!SONIDO;if(SONIDO&&!ctx){try{ctx=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}this.classList.toggle('on',SONIDO);this.textContent=SONIDO?'Sonido activado':'Activar sonido';beep()};
document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){tab(b.getAttribute('data-t'))}});
document.getElementById('nuevo-pd').onclick=nuevoPedido;document.getElementById('nuevo-pl').onclick=function(){editarPlato('')};document.getElementById('nueva-rs').onclick=nuevaReserva;document.getElementById('m-x').onclick=cerrar;
document.getElementById('modal').onclick=function(e){if(e.target===this)cerrar()};
document.getElementById('m-ok').onclick=function(){if(!MOD)return;var b=this;b.disabled=true;b.textContent='Guardando…';MOD().then(function(r){if(r.ok){cerrar();estado('Guardado')}else{b.disabled=false;b.textContent='Guardar';document.getElementById('m-e').textContent=r.error||'No se pudo guardar'}}).catch(function(){b.disabled=false;b.textContent='Guardar';document.getElementById('m-e').textContent='Sin conexión. Probá de nuevo.'})};
document.getElementById('imp-qr').href=D.panel+'&vista=qr';
reloj();setInterval(reloj,15000);cargarAhora();setInterval(cargarAhora,10000);
cargarParte('reservas');cargarParte('opiniones');
setInterval(function(){['reservas','opiniones'].forEach(function(p){if(TAB===p||Date.now()-(ULT[p]||0)>120000)cargarParte(p)})},30000);
try{var t0=sessionStorage.getItem('tab');if(t0&&t0!=='ahora')tab(t0)}catch(e){}
ayudaInstalar();}
</script></body></html>`;
return [{ json: { ct: 'text/html; charset=utf-8', body: (typeof mpPanelResto_ === 'function' ? mpPanelResto_ : function (h) { return h; })((typeof cbPanelResto_ === 'function' ? cbPanelResto_ : function (h) { return h; })((typeof fePanelResto_ === 'function' ? fePanelResto_ : function (h) { return h; })(typeof PP_panel_ === 'function' ? (typeof rpPanel_ === 'function' ? rpPanel_(PP_panel_(html, V, L), V, L) : PP_panel_(html, V, L)) : html, V, L), V, L), V, L) } }];

}
function N_aviso_cliente($, $input, DateTime) {
// Arma el WhatsApp para el cliente cuando su pedido está listo para retirar o salió el delivery.
// WhatsApp deja escribirle gratis solo dentro de las 24 h desde su último mensaje: si pasó más, avisa al encargado.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const V = $('Validar salón').first().json;
const cfg = leerCfg('Leer Configuración (salón)');
const p = $('Leer pedido (aviso)').all().map(i => i.json).find(r => String(r.ID) === V.fila.ID);
if (!p) return [];
const entrega = String(p.Entrega || '').toLowerCase();
const estado = V.fila.Estado;
let plantilla = '';
if (estado === 'Listo' && entrega.startsWith('retiro')) plantilla = cfg.aviso_listo_texto || 'Hola {nombre}, tu pedido ya está listo. Te esperamos en {local}.';
if (estado === 'En camino' && entrega.startsWith('delivery')) plantilla = cfg.aviso_camino_texto || 'Hola {nombre}, tu pedido ya salió de {local} y va para {direccion}.';
if (!plantilla) return [];
const nombre = String(p.Nombre || '').trim().split(/\s+/)[0] || '';
const texto = plantilla
  .split('{nombre}').join(nombre)
  .split('{local}').join(String(cfg.nombre_local || 'el local'))
  .split('{direccion}').join(String(p['Dirección'] || 'tu dirección'))
  .replace(/Hola ,/, 'Hola,').replace(/\s+/g, ' ').trim();
const wa = String(p.WhatsApp || '').replace(/\D/g, '');
// "Fecha y hora" viene como "27/11 01:18" (sin año) o con año.
const m = String(p['Fecha y hora'] || '').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+(\d{1,2}):(\d{2})/);
let horas = 0;
if (m) {
  let anio = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : ahora.year;
  let f = DateTime.fromObject({ year: anio, month: +m[2], day: +m[1], hour: +m[4], minute: +m[5] }, { zone: 'America/Argentina/Buenos_Aires' });
  if (!m[3] && f > ahora.plus({ days: 1 })) f = f.minus({ years: 1 });
  horas = ahora.diff(f, 'hours').hours;
}
const enVentana = wa.length >= 10 && horas < 23.5;
const quien = `${p.Nombre || 'cliente'} (${p.ID})`;
return [{ json: {
  enviar: enVentana, wa, texto,
  telegram: enVentana
    ? `[PRUEBA] WhatsApp que le llegaría a ${quien} al ${wa}:\n\n${texto}`
    : `[PRUEBA] No le pude avisar a ${quien}: ${wa.length < 10 ? 'no tiene WhatsApp cargado' : 'pasaron más de 24 horas desde su pedido y WhatsApp no deja escribirle sin una plantilla aprobada'}. Avisale por otro medio.`,
} }];

}
function N_pedido_manual($, $input, DateTime) {
// Pedido cargado a mano desde el panel (teléfono o mostrador). El precio sale siempre del Menú.
const si = v => v === true || /^(true|s[ií])$/i.test(String(v ?? ''));
const num = v => Number(String(v ?? '').replace(/[^0-9]/g, '')) || 0;
const ahora = DateTime.now().setZone('America/Argentina/Buenos_Aires');
const hoy = ahora.toFormat('dd/MM/yyyy');
const fechaDe = v => {
  if (typeof v === 'number') return DateTime.fromMillis(Date.UTC(1899, 11, 30) + Math.round(v * 864e5), { zone: 'UTC' }).toFormat('dd/MM/yyyy');
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3] : '';
};
const leerCfg = n => { const c = {}; for (const i of $(n).all()) if (i.json.Clave) c[i.json.Clave] = i.json.Valor ?? ''; return c; };
const plataTxt = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const L = $('Elegir local').first().json;
const f = L.form, t = v => String(v ?? '').trim();
const err = e => [{ json: { destino: 'error', resp: { ok: false, error: e } } }];
const tipo = ['Mesa', 'Retiro', 'Delivery'].includes(t(f.tipo)) ? t(f.tipo) : 'Retiro';
const mesa = Math.max(0, Math.min(500, parseInt(f.mesa, 10) || 0));
const nombre = t(f.nombre).slice(0, 60) || (tipo === 'Mesa' && mesa ? 'Mesa ' + mesa : '');
const dir = tipo === 'Delivery' ? t(f.dir).slice(0, 120) : (tipo === 'Mesa' && mesa ? 'Mesa ' + mesa : '');
if (tipo === 'Mesa' && !mesa) return err('¿Qué mesa es?');
if (!nombre) return err('Falta el nombre.');
if (tipo === 'Delivery' && !dir) return err('Falta la dirección.');
let wa = t(f.wa).replace(/\D/g, '').replace(/^0+/, ''); if (wa.length === 10) wa = '549' + wa;
const menu = {};
for (const i of $('Leer Menú (manual)').all()) { const r = i.json; if (t(r.Plato)) menu[t(r.Plato).toLowerCase()] = r; }
const lineas = [], faltan = [];
let total = 0;
for (const it of (Array.isArray(f.items) ? f.items.slice(0, 40) : [])) {
  const r = menu[t(it.plato).toLowerCase()];
  const cant = Math.max(0, Math.min(50, parseInt(it.cant, 10) || 0));
  if (!cant) continue;
  if (!r) { faltan.push(t(it.plato)); continue; }
  total += num(r.Precio) * cant;
  lineas.push(cant + ' x ' + t(r.Plato));
}
if (faltan.length) return err('No está en la carta: ' + faltan.join(', ') + '.');
if (!lineas.length) return err('Agregá al menos un plato.');
const pagos = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'];
const id = 'P-' + ahora.toFormat('yyMMdd-HHmmss');
const fila = { Comercio_ID: L.cid, ID: id, 'Fecha y hora': ahora.toFormat('dd/MM/yyyy HH:mm'), Nombre: nombre, WhatsApp: wa, Pedido: lineas.join(', '), Total: total, Entrega: tipo, 'Dirección': dir, Pago: pagos.includes(t(f.pago)) ? t(f.pago) : '', Estado: 'Nuevo', Notas: t(f.nota).slice(0, 300) };
return [{ json: { destino: 'pedido', fila, resp: { ok: true, id, total } } }];

}

// ── Entrada ────────────────────────────────────────────────────────────────
function doGet(e) { var dg = typeof dgPuerta_ === 'function' ? dgPuerta_(e, {}) : null; if (dg) return dg; if (typeof gcAnotar_ === 'function') gcAnotar_({}, e && e.parameter); var acg = typeof acPuerta_ === 'function' ? acPuerta_(e, {}) : null; if (acg) return acg; var plg = typeof plPuerta_ === 'function' ? plPuerta_(e, {}) : null; if (plg) return plg; var rpg = typeof rpInterceptar_ === 'function' ? rpInterceptar_(e) : null; if (rpg) return rpg; var ml = typeof mlInterceptar_ === 'function' ? mlInterceptar_(e, {}) : null; if (ml) return ml; var pa = typeof ppAccesos_ === 'function' ? ppAccesos_(e, {}) : null; if (pa) return pa; var a = altaInterceptar_(e, {}); if (a) return a; var t = tuDespachar_(e, {}); if (t) return t; return nlSalida_(nlManejar_({ query: (e && e.parameter) || {}, body: {} }), e); }
function doPost(e) {
  var b = {}; try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) {}
  var dg = typeof dgPuerta_ === 'function' ? dgPuerta_(e, b) : null; if (dg) return dg; // Demos.gs: demo vencida
  if (typeof gcAnotar_ === 'function') gcAnotar_(b, e && e.parameter); // Calendario.gs: avisa que este local cambió
  var ac = typeof acPuerta_ === 'function' ? acPuerta_(e, b) : null; if (ac) return ac; // Acceso.gs: usuario y contraseña
  var pl = typeof plPuerta_ === 'function' ? plPuerta_(e, b) : null; if (pl) return pl; // Planes.gs: lo no contratado
  var ml = typeof mlInterceptar_ === 'function' ? mlInterceptar_(e, b) : null; if (ml) return ml;
  var pa = typeof ppAccesos_ === 'function' ? ppAccesos_(e, b) : null; if (pa) return pa;
  var bt = botInterceptar_(e, b); if (bt) return bt;
var f = nlFreno_(b); if (f) return f;
var a = altaInterceptar_(e, b); if (a) return a; var t = tuDespachar_(e, b); if (t) return t;
  return nlSalida_(nlManejar_({ query: (e && e.parameter) || {}, body: b }), e);
}
// Seguridad: tope de pedidos públicos por local (300 cada 10 minutos) para que nadie llene la planilla a propósito.
function nlFreno_(b) {
var acc = String(b.accion || ''), slug = String(b.slug || '').toLowerCase().trim().slice(0, 60);
if (!slug || /^(panel_|salon_|alta_)/.test(acc) || acc === 'tu_galeria') return null;
var c = CacheService.getScriptCache(), key = 'fr_' + slug + '_' + Math.floor(Date.now() / 600000), n = (+c.get(key) || 0) + 1;
c.put(key, String(n), 700);
if (n <= 300) return null;
return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Hay mucho movimiento en este momento. Probá de nuevo en unos minutos.' })).setMimeType(ContentService.MimeType.JSON);
}
function nlSalida_(r, e) {
  var q = (e && e.parameter) || {};
  if (r && typeof r.html === 'string' && typeof lpBoton_ === 'function') r.html = lpBoton_(r.html, q); // botón Carta / Lista de precios en PDF
  if (r.html !== undefined && q.f !== 'json') {
    return HtmlService.createHtmlOutput(r.html).setTitle(r.titulo || 'Nodelico').addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  var o = r.html !== undefined ? { html: r.html } : (r.raw !== undefined ? r.raw : r.resp);
  return ContentService.createTextOutput(typeof o === 'string' ? o : JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function nlManejar_(req) {
  try { return nlManejarSinError_(req); }
  catch (err) { console.error(err && err.stack || err); return { resp: { ok: false, error: 'Algo falló. Probá de nuevo en un momento.' } }; }
}

function nlManejarSinError_(req) {
  var L = nlCorrer_(N_elegir, { $input: req, Locales: [nlLocales_()] });
  L.api = nlProp_('API_URL') || ScriptApp.getService().getUrl();
  L.pub = nlProp_('PUB_URL') || L.api; L.panel = nlProp_('PANEL_URL') || ''; L.iconos = nlProp_('ICONOS_URL') || '';
  if (!L.existe) return L.tipo === 'pagina' || L.tipo === 'salon' ? { html: NL_NOEXISTE } : { resp: { ok: false, error: 'No encontramos este local.' } };
  var ss = SpreadsheetApp.openById(L.sheet), memo = {};
  var leer = function (h) { if (!memo[h]) memo[h] = nlLeer_(ss, h); return memo[h]; };
  var m = { 'Elegir local': [L] }, r, lock;
  var conLock = function (f) { var lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } };

  if (L.tipo === 'pagina') {
    m['Leer Configuración'] = leer('Configuración'); m['Leer Menú'] = leer('Menú'); m['Leer Horarios'] = leer('Horarios'); m['Leer Fechas'] = leer('Fechas_Especiales');
    r = nlCorrer_(N_pagina, m);
    var html = typeof ppPaginaPromos_ === 'function' ? ppPaginaPromos_(r.html, ss) : r.html;
    if (typeof rpPagina_ === 'function') html = rpPagina_(html, ss, L);
    return { html: typeof mlPagina_ === 'function' ? mlPagina_(html, ss) : html, titulo: L.slug };
  }
  if (L.tipo === 'tarjeta') {
    m['Leer Configuración (tarjeta)'] = leer('Configuración'); m['Leer Clientes'] = leer('Clientes');
    r = nlCorrer_(N_tarjeta, m);
    if (r.guardar) conLock(function () { nlActualizar_(ss, 'Clientes', 'WhatsApp', r.fila, true); });
    return { resp: r.resp };
  }
  if (L.tipo === 'mesa') {
    m['Leer Configuración (mesa)'] = leer('Configuración'); m['Leer Menú (mesa)'] = leer('Menú'); m['Leer Códigos (mesa)'] = leer('Códigos de mesa'); m['Leer Pedidos (mesa)'] = (L.accion === 'cuenta' || L.accion === 'mesa_detalle') ? leer('Pedidos') : [];
    r = nlCorrer_(N_mesa, m); if (r.destino === 'nada') return { resp: r.resp };
    if (r.destino === 'error') return { resp: r.resp };
    if (r.destino === 'pedido' && typeof ppPromoFila_ === 'function') ppPromoFila_(ss, r);
    conLock(function () { nlAgregar_(ss, r.destino === 'pedido' ? 'Pedidos' : 'Mesas', r.fila, 'ID'); });
    nlAvisar_(L, r.destino === 'pedido' ? 'pedido_mesa' : 'llamado', { texto: r.aviso });
    return { resp: r.resp };
  }
  if (L.tipo === 'web') return { resp: nlPedidoWeb_(ss, L, leer, conLock) };
  if (L.tipo === 'opinion') {
    m['Leer Configuración (opinión)'] = leer('Configuración'); m['Leer Clientes (opinión)'] = leer('Clientes');
    r = nlCorrer_(N_opinion, m);
    if (!r.ok) return { resp: r.resp };
    conLock(function () { nlAgregar_(ss, 'Opiniones', r.fila, 'ID'); if (r.bonus && r.cliente) nlActualizar_(ss, 'Clientes', 'WhatsApp', r.cliente, true); });
    if (r.aviso) nlAvisar_(L, 'opinion', { texto: r.aviso });
    return { resp: r.resp };
  }
  // Panel del local
  m['Leer Configuración (salón)'] = leer('Configuración');
  var V = nlCorrer_(N_validar, m); m['Validar salón'] = [V];
  switch (V.destino) {
    case 'pagina':
      if (V.vista === 'icono') return { resp: { ok: false, error: 'Los íconos se sirven desde la página.' } };
      r = nlCorrer_(N_salon, m);
      if (V.vista === 'manifest') return { raw: r.body };
      return { html: r.body, titulo: V.nombre + ' · Panel' };
    case 'datos':
      m['Leer Pedidos (salón)'] = leer('Pedidos'); m['Leer Mesas (salón)'] = leer('Mesas');
      return { resp: nlCorrer_(N_datos_salon, m).resp };
    case 'reservas': case 'opiniones': case 'carta': case 'mesas':
      m['Leer Reservas (salón)'] = V.destino === 'reservas' ? leer('Reservas') : [];
      m['Leer Opiniones (salón)'] = V.destino === 'opiniones' ? leer('Opiniones') : [];
      m['Leer Menú (salón)'] = V.destino === 'carta' ? leer('Menú') : [];
      m['Leer Códigos (salón)'] = V.destino === 'mesas' ? leer('Códigos de mesa') : [];
      return { resp: nlCorrer_(N_datos_extra, m).resp };
    case 'estado':
      var ok = conLock(function () { return nlActualizar_(ss, V.hoja, 'ID', V.fila, false); });
      if (!ok) return { resp: { ok: false, error: 'No encontré ese registro.' } };
      if (V.aviso) {
        m['Leer pedido (aviso)'] = leer('Pedidos');
        var a = nlCorrer_(N_aviso_cliente, m);
        if (a) nlAvisar_(L, 'estado_pedido', a);
      }
      return { resp: V.resp };
    case 'stock':
      conLock(function () { nlActualizar_(ss, 'Menú', 'Plato', V.fila, false); });
      return { resp: V.resp };
    case 'codigo':
      conLock(function () {
        nlActualizar_(ss, 'Códigos de mesa', 'Mesa', V.fila, true);
        if (V.llamado) nlActualizar_(ss, 'Mesas', 'ID', { ID: V.llamado, Estado: 'Atendido' }, false);
      });
      return { resp: V.resp };
    case 'reserva':
      if (typeof pdReservaPanel_ === 'function') return { resp: pdReservaPanel_(ss, L, V, conLock) }; // Proteger_Datos.gs
      conLock(function () { nlAgregar_(ss, 'Reservas', V.fila, 'ID'); });
      return { resp: V.resp };
    case 'pedido_manual':
      m['Leer Menú (manual)'] = leer('Menú');
      r = nlCorrer_(N_pedido_manual, m);
      if (r.destino === 'error') return { resp: r.resp };
      if (typeof ppPromoFila_ === 'function') ppPromoFila_(ss, r);
      conLock(function () { nlAgregar_(ss, 'Pedidos', r.fila, 'ID'); });
      return { resp: r.resp };
    default:
      return { resp: V.resp || { ok: false, error: 'No entendí el pedido.' } };
  }
}

// ── 19/12: pedido para retirar o con envío desde la carta (sin mesa). El precio sale siempre del Menú. ──
function nlPedidoWeb_(ss, L, leer, conLock) {
  var cfg = {}; leer('Configuración').forEach(function (r) { if (r.Clave) cfg[r.Clave] = r.Valor; });
  var si = function (v) { return v === true || /^(true|s[ií])$/i.test(String(v == null ? '' : v)); };
  var num = function (v) { return Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0; };
  var plataTxt = function (n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var err = function (e) { return { ok: false, error: e }; };
  if (!si(cfg.mod_pedidos) || String(cfg.pedidos_pagina || '').trim().toLowerCase() === 'no') return err('Este local no toma pedidos desde la página. Escribile por WhatsApp.');
  var del = L.entrega === 'Delivery';
  if (del && String(cfg.delivery || '').trim().toLowerCase() === 'no') return err('Este local no hace envíos. Podés pedir para retirar.');
  if (!L.comensal) return err('Escribí tu nombre.');
  if (!/^549\d{10}$/.test(L.wa) && !/^\d{10,15}$/.test(L.wa)) return err('Revisá tu WhatsApp: escribilo con código de área.');
  if (del && L.dir.length < 5) return err('Escribí la dirección de entrega.');
  // Freno: hasta 3 pedidos cada 15 minutos por número, para que nadie llene la planilla.
  var c = CacheService.getScriptCache(), ck = 'pw_' + L.slug + '_' + L.wa, n = (+c.get(ck) || 0);
  if (n >= 3) return err('Ya mandaste varios pedidos seguidos. Si necesitás cambiar algo, escribile al local por WhatsApp.');
  var menu = {};
  leer('Menú').forEach(function (r) { var k = String(r.Plato || '').trim().toLowerCase(); if (k) menu[k] = r; });
  var lineas = [], faltan = [], sub = 0;
  (L.items || []).forEach(function (it) {
    var r = menu[String(it.plato || '').trim().toLowerCase()], cant = Math.max(0, Math.min(20, parseInt(it.cant, 10) || 0));
    if (!cant) return;
    if (!r || !si(r.Disponible) || !num(r.Precio)) { faltan.push(String(it.plato || '')); return; }
    sub += num(r.Precio) * cant; lineas.push(cant + ' x ' + String(r.Plato).trim());
  });
  if (faltan.length) return err('Se terminó: ' + faltan.join(', ') + '. Sacalo del pedido y volvé a enviarlo.');
  if (!lineas.length) return err('El pedido está vacío.');
  var minimo = num(cfg.pedido_minimo), envio = del ? num(cfg.costo_envio) : 0;
  if (del && minimo && sub < minimo) return err('El pedido mínimo con envío es $' + plataTxt(minimo) + '.');
  var pagos = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'], pago = pagos.indexOf(L.pago) >= 0 ? L.pago : '';
  var ahora = new Date(), tz = 'America/Argentina/Buenos_Aires';
  var id = 'W-' + Utilities.formatDate(ahora, tz, 'yyMMdd-HHmmss') + '-' + Utilities.getUuid().slice(0, 4);
  var notas = ['Pedido desde la página', envio ? 'Envío $' + plataTxt(envio) : '', L.nota].filter(String).join(' · ').slice(0, 300);
  var r = { destino: 'pedido', fila: { Comercio_ID: L.cid, ID: id, 'Fecha y hora': Utilities.formatDate(ahora, tz, 'dd/MM/yyyy HH:mm'), Nombre: L.comensal, WhatsApp: L.wa, Pedido: lineas.join(', '), Total: sub, Entrega: del ? 'Delivery' : 'Retiro', 'Dirección': del ? L.dir : '', Pago: pago, Estado: 'Nuevo', Notas: notas }, resp: { ok: true, id: id } };
  if (typeof ppPromoFila_ === 'function') ppPromoFila_(ss, r);
  r.fila.Total = num(r.fila.Total) + envio;
  conLock(function () { nlAgregar_(ss, 'Pedidos', r.fila, 'ID'); });
  c.put(ck, String(n + 1), 900);
  var demora = num(cfg.tiempo_estimado_min);
  nlAvisar_(L, 'pedido_mesa', { texto: 'Pedido web (' + (del ? 'envío a ' + L.dir : 'retira') + ') de ' + L.comensal + ': ' + lineas.join(', ') + ' · $' + plataTxt(r.fila.Total) + (pago ? ' · ' + pago : '') + (L.nota ? ' · Nota: ' + L.nota : '') });
  r.resp.total = r.fila.Total;
  r.resp.mensaje = 'Total $' + plataTxt(r.fila.Total) + (pago ? ', pagás con ' + pago.toLowerCase() : '') + '. ' + (del ? 'Te lo llevamos' : 'Te avisamos por WhatsApp cuando esté listo para retirar') + (demora ? ' (unos ' + demora + ' minutos)' : '') + '.' + (pago === 'Transferencia' && cfg.alias_pago ? ' Alias: ' + String(cfg.alias_pago) + '.' : '');
  return r.resp;
}

// Prueba rápida contra la demo (no escribe nada)
function probarPaginaLocal() {
  var r = doPost({ postData: { contents: JSON.stringify({ slug: 'la-esquina', k: '41528f1e70', accion: 'salon_datos', parte: 'mesas' }) }, parameter: {} });
  Logger.log(r.getContent().slice(0, 1500));
  var p = doGet({ parameter: { l: 'la-esquina', f: 'json' } });
  Logger.log('pagina: ' + p.getContent().length + ' caracteres');
}

// Direcciones de la página y el panel (GitHub Pages) y del backend
function configurarUrls() {
  var base = 'https://nodelico-ia.github.io/nodelico-locales/';
  PropertiesService.getScriptProperties().setProperties({ API_URL: 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec', PUB_URL: base, PANEL_URL: base + 'panel.html', ICONOS_URL: base });
  Logger.log(JSON.stringify(PropertiesService.getScriptProperties().getProperties()));
}
