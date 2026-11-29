// Nodelico · Ideas tomadas de MiLocal (29/11/2026)
// 1. Carta en PDF: se arma sola desde la pestaña Menú. La abre el panel, la página y el bot la manda por WhatsApp.
// 2. Envío por distancia: costo fijo + costo por km, con distancia máxima (Maps de Apps Script, sin API key ni costo).
// 3. Precio de delivery: columna "Precio delivery" en Menú. Si está vacía, vale el Precio de siempre.
// 4. Cobro con Mercado Pago: el bot arma un link de pago por pedido y, cuando Mercado Pago avisa que se pagó,
//    el pedido queda con Pagado = Sí. Nodelico no toca la plata: va directo a la cuenta del local.
//    El token de cada local va en Propiedades del script como MP_TOKEN_<slug> (nunca en la planilla).
// 5. Meta Pixel y Google Analytics del local en su página (IDs en Configuración).
//
// Ganchos (una línea cada uno):
//   Pagina_Local.gs › doGet y doPost: primero "var ml = mlInterceptar_(e, b); if (ml) return ml;" (en doGet b = {}).
//   Pagina_Local.gs › página del local: el html pasa por mlPagina_(html, ss, slug).
//   Bot.gs › botManejar_: "if (acc === 'bot_carta_pdf' || acc === 'bot_envio') return mlBot_(acc, R, b);"
//   Bot.gs › botPedido_: precio con mlPrecio_, envío con mlEnvio_, link de pago con mlLinkPago_.
//   Bot.gs › botContextoResto_: suma mlContexto_(cfg) a la sección de pedidos.
// Para preparar las planillas: correr mlPrepararTodo() una vez desde el editor.

const ML_CLAVES_NUEVAS = [
  ['envio_base', 'Envío: costo fijo', '', 'Con envío por km: se suma a lo que sale por distancia. Vacío = 0.'],
  ['envio_por_km', 'Envío: costo por km', '', 'Si lo completás, el envío se calcula por distancia desde la Dirección del local. Vacío = usa el Costo de envío fijo.'],
  ['envio_km_max', 'Envío: distancia máxima (km)', '', 'Más lejos que esto no se toma el pedido. Vacío = sin límite.'],
  ['mp_cobro', 'Cobrar con link de Mercado Pago', 'No', 'Sí = el bot manda un link de pago y el pedido se marca pagado solo. Nodelico tiene que cargar el acceso de tu cuenta de Mercado Pago.'],
  ['meta_pixel_id', 'Meta Pixel (ID)', '', 'Para medir tus anuncios de Instagram y Facebook. Solo números.'],
  ['google_analytics_id', 'Google Analytics (ID)', '', 'Empieza con G-. Para ver cuánta gente entra a tu página.']
];
const ML_DIAS_CACHE = 6 * 3600;

// ═══ Entrada web ═════════════════════════════════════════════════════════
function mlInterceptar_(e, b) {
  const q = (e && e.parameter) || {};
  if (q.ml === 'mp') return mlWebhookMp_(e, b || {});
  if (q.ml === 'carta_pdf' && q.l) {
    let r;
    try { r = mlCartaPdf_(String(q.l).toLowerCase().trim()); } catch (err) { console.error(err && err.stack || err); r = { ok: false, error: 'No pudimos armar la carta.' }; }
    if (q.f === 'json') return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
    if (!r.ok) return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">' + mlEsc_(r.error) + '</p>');
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">Abriendo la carta… <a href="' + mlEsc_(r.ver) + '" target="_top">tocá acá si no se abre</a>.</p>' +
      '<script>window.top.location.href=' + JSON.stringify(r.ver) + ';</script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return null;
}

// ═══ Bot ═════════════════════════════════════════════════════════════════
function mlBot_(acc, R, b) {
  if (R.rubro === 'turnos') return { ok: false, error: 'Esa acción no existe para este rubro.' };
  if (acc === 'bot_carta_pdf') {
    const r = mlCartaPdf_(R.slug);
    return r.ok ? { ok: true, url: r.descarga, ver: r.ver, nombre_archivo: r.nombre, actualizada: r.fecha } : r;
  }
  if (acc === 'bot_envio') {
    const ss = SpreadsheetApp.openById(R.sheet), cfg = botCfg_(ss), ev = mlEnvio_(cfg, b.direccion);
    return ev.error ? { ok: false, error: ev.error } : { ok: true, envio: ev.costo, km: ev.km, texto: ev.texto };
  }
  return { ok: false, error: 'Esa acción no existe.' };
}

// Línea extra para la sección PEDIDOS del contexto del bot.
function mlContexto_(cfg) {
  const out = [];
  if (tuNum_(cfg.envio_por_km)) out.push('El envío se calcula por distancia (usá la herramienta de envío con la dirección antes de confirmar)' +
    (tuNum_(cfg.envio_km_max) ? ', hasta ' + tuNum_(cfg.envio_km_max) + ' km' : '') + '.');
  out.push('Si piden la carta o el menú, mandá la carta en PDF con la herramienta de carta.');
  if (tuSi_(cfg.mp_cobro)) out.push('Si pagan con Mercado Pago, el pedido trae un link de pago: mandalo tal cual.');
  return out.join(' ');
}

// ═══ 1. Carta en PDF ═════════════════════════════════════════════════════
function mlLocal_(slug) {
  const L = botLocales_().filter(x => x.slug === slug)[0];
  return L && L.rubro !== 'turnos' ? L : null;
}
function mlCartaPdf_(slug) {
  const L = mlLocal_(slug);
  if (!L) return { ok: false, error: 'No encontramos este local.' };
  const ss = SpreadsheetApp.openById(L.sheet), cfg = botCfg_(ss);
  const menu = nlLeer_(ss, 'Menú').filter(r => String(r.Plato || '').trim() && tuSi_(r.Disponible ?? 'Sí'));
  if (!menu.length) return { ok: false, error: 'La carta todavía no tiene platos.' };
  const html = mlCartaHtml_(cfg, menu);
  const firma = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, html)).slice(0, 16);
  const props = PropertiesService.getScriptProperties(), clave = 'mlpdf_' + slug, prev = JSON.parse(props.getProperty(clave) || '{}');
  const nombre = 'Carta ' + (cfg.nombre_local || slug) + '.pdf';
  if (prev.firma === firma && prev.id) {
    try { DriveApp.getFileById(prev.id).getName(); return mlPdfResp_(prev.id, nombre, prev.fecha); } catch (e) { /* lo borraron: se vuelve a hacer */ }
  }
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    const blob = Utilities.newBlob(html, 'text/html', 'carta.html').getAs('application/pdf').setName(nombre);
    const f = mlCarpetaPdf_().createFile(blob);
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    if (prev.id) { try { DriveApp.getFileById(prev.id).setTrashed(true); } catch (e) {} }
    const fecha = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm');
    props.setProperty(clave, JSON.stringify({ id: f.getId(), firma, fecha }));
    return mlPdfResp_(f.getId(), nombre, fecha);
  } finally { lk.releaseLock(); }
}
function mlPdfResp_(id, nombre, fecha) {
  return { ok: true, id, nombre, fecha, ver: 'https://drive.google.com/file/d/' + id + '/view', descarga: 'https://drive.google.com/uc?export=download&id=' + id };
}
function mlCarpetaPdf_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('ML_PDF_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName('NODELICO_OPERACIONES'), padre = it.hasNext() ? it.next() : DriveApp.getRootFolder();
  const c = padre.createFolder('Cartas en PDF (públicas)');
  props.setProperty('ML_PDF_FOLDER_ID', c.getId());
  return c;
}
function mlCartaHtml_(cfg, menu) {
  const cats = [], porCat = {};
  menu.forEach(r => { const c = String(r['Categoría'] || 'Otros').trim() || 'Otros'; if (!porCat[c]) { porCat[c] = []; cats.push(c); } porCat[c].push(r); });
  const nombre = cfg.nombre_local || 'Nuestra carta';
  const datos = [cfg.direccion, cfg.whatsapp_local ? 'WhatsApp ' + cfg.whatsapp_local : '', cfg.instagram].filter(Boolean).map(mlEsc_).join(' · ');
  const hayDeli = menu.some(r => tuNum_(r['Precio delivery']) && tuNum_(r['Precio delivery']) !== tuNum_(r.Precio));
  const fila = r => {
    const p = tuNum_(r.Precio), d = tuNum_(r['Precio delivery']);
    const precio = tuPlata_(p) + (hayDeli && d && d !== p ? '<br><span class="deli">Delivery ' + tuPlata_(d) + '</span>' : '');
    return '<tr><td class="plato"><b>' + mlEsc_(r.Plato) + '</b>' + (r['Etiqueta'] ? ' <span class="tag">' + mlEsc_(r['Etiqueta']) + '</span>' : '') +
      (r['Descripción'] ? '<br><span class="desc">' + mlEsc_(r['Descripción']) + '</span>' : '') + '</td><td class="precio">' + precio + '</td></tr>';
  };
  return '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Helvetica,Arial,sans-serif;color:#2B2622;margin:28px 34px;font-size:11pt}' +
    'h1{font-size:24pt;margin:0 0 4px}.datos{color:#6F645B;font-size:9.5pt;margin:0 0 18px}' +
    'h2{font-size:13pt;color:#B54A33;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #E6DCCF;padding-bottom:4px;margin:18px 0 6px}' +
    'table{width:100%;border-collapse:collapse}td{padding:6px 0;vertical-align:top;border-bottom:1px solid #F1EAE0}' +
    '.precio{text-align:right;white-space:nowrap;font-weight:bold;width:110px}.desc{color:#6F645B;font-size:9.5pt}' +
    '.tag{font-size:8pt;color:#2F6B4F;border:1px solid #2F6B4F;border-radius:6px;padding:0 4px}.deli{font-weight:normal;font-size:9pt;color:#6F645B}' +
    '.pie{margin-top:22px;color:#6F645B;font-size:8.5pt}</style></head><body>' +
    '<h1>' + mlEsc_(nombre) + '</h1>' + (datos ? '<p class="datos">' + datos + '</p>' : '') +
    cats.map(c => '<h2>' + mlEsc_(c) + '</h2><table>' + porCat[c].map(fila).join('') + '</table>').join('') +
    '<p class="pie">Precios en pesos, actualizados al ' + Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy') + '. Sujetos a disponibilidad.</p></body></html>';
}

// ═══ 2. Envío por distancia ══════════════════════════════════════════════
// Devuelve { costo, km, texto } o { error }. Sin envio_por_km usa el costo_envio fijo de siempre.
function mlEnvio_(cfg, direccion) {
  const fijo = tuNum_(cfg.costo_envio), porKm = tuNum_(cfg.envio_por_km);
  if (!porKm) return { costo: fijo, km: 0, texto: fijo ? 'Envío ' + tuPlata_(fijo) : 'Envío sin cargo' };
  const dir = String(direccion || '').trim();
  if (dir.length < 5) return { error: 'Falta la dirección de entrega.' };
  if (!cfg.direccion) return { costo: fijo, km: 0, texto: fijo ? 'Envío ' + tuPlata_(fijo) : 'Envío sin cargo' };
  const km = mlKm_(cfg.direccion, dir);
  if (km === null) return { error: 'No encontramos esa dirección. Pedí calle, número y barrio o localidad.' };
  const max = tuNum_(cfg.envio_km_max);
  if (max && km > max) return { error: 'Esa dirección está a ' + km.toFixed(1).replace('.', ',') + ' km y el local envía hasta ' + max + ' km.' };
  const costo = Math.ceil((tuNum_(cfg.envio_base) + porKm * km) / 100) * 100;
  return { costo, km: Math.round(km * 10) / 10, texto: 'Envío ' + tuPlata_(costo) + ' (' + km.toFixed(1).replace('.', ',') + ' km)' };
}
function mlKm_(origen, destino) {
  const cache = CacheService.getScriptCache(), k = 'mlkm_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, origen + '|' + destino));
  const c = cache.get(k); if (c) return c === 'x' ? null : +c;
  let km = null;
  try {
    const d = Maps.newDirectionFinder().setRegion('ar').setOrigin(String(origen) + ', Argentina').setDestination(String(destino) + ', Argentina')
      .setMode(Maps.DirectionFinder.Mode.DRIVING).getDirections();
    const leg = d && d.routes && d.routes[0] && d.routes[0].legs && d.routes[0].legs[0];
    if (leg && leg.distance) km = leg.distance.value / 1000;
  } catch (e) { console.log('Maps: ' + e); }
  cache.put(k, km === null ? 'x' : String(km), ML_DIAS_CACHE);
  return km;
}

// ═══ 3. Precio de delivery ═══════════════════════════════════════════════
function mlPrecio_(fila, entrega) {
  const d = tuNum_(fila && fila['Precio delivery']);
  return entrega === 'Delivery' && d ? d : tuNum_(fila && fila.Precio);
}

// ═══ 4. Mercado Pago ═════════════════════════════════════════════════════
function mlTokenMp_(slug) { return nlProp_('MP_TOKEN_' + slug); }
// Devuelve el link de pago o '' si el local no cobra con Mercado Pago.
function mlLinkPago_(R, cfg, id, total, detalle) {
  if (!tuSi_(cfg.mp_cobro) || !(total > 0)) return '';
  const token = mlTokenMp_(R.slug); if (!token) { console.log('MP sin token para ' + R.slug); return ''; }
  const api = nlProp_('API_URL') || ScriptApp.getService().getUrl();
  const body = {
    items: [{ id, title: String((cfg.nombre_local || 'Pedido') + ' · ' + id).slice(0, 120), description: String(detalle || '').slice(0, 250), quantity: 1, currency_id: 'ARS', unit_price: Math.round(total) }],
    external_reference: R.slug + '|' + id,
    notification_url: api + '?ml=mp&l=' + encodeURIComponent(R.slug),
    statement_descriptor: String(cfg.nombre_local || '').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 22) || undefined
  };
  try {
    const r = UrlFetchApp.fetch('https://api.mercadopago.com/checkout/preferences', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify(body) });
    if (r.getResponseCode() >= 300) { console.log('MP preferencia ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300)); return ''; }
    return JSON.parse(r.getContentText()).init_point || '';
  } catch (e) { console.log('MP falló: ' + e); return ''; }
}
// Mercado Pago avisa acá. No confiamos en el aviso: consultamos el pago con el token del local.
function mlWebhookMp_(e, b) {
  const q = (e && e.parameter) || {}, slug = String(q.l || '').toLowerCase().trim();
  const tipo = String(q.type || q.topic || b.type || b.topic || ''), pid = String(q['data.id'] || q.id || (b.data && b.data.id) || '').replace(/\D/g, '');
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  if (!/payment/.test(tipo) || !pid || !slug) return out({ ok: true, ignorado: true });
  const L = mlLocal_(slug), token = mlTokenMp_(slug);
  if (!L || !token) return out({ ok: true, ignorado: true });
  let p;
  try {
    const r = UrlFetchApp.fetch('https://api.mercadopago.com/v1/payments/' + pid, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token } });
    if (r.getResponseCode() >= 300) return out({ ok: false });
    p = JSON.parse(r.getContentText());
  } catch (err) { console.log('MP consulta falló: ' + err); return out({ ok: false }); }
  const ref = String(p.external_reference || '').split('|');
  if (ref[0] !== slug || !ref[1] || p.status !== 'approved') return out({ ok: true, estado: p.status || '' });
  const ss = SpreadsheetApp.openById(L.sheet), sh = ss.getSheetByName('Pedidos');
  mlColumnas_(sh, ['Pagado']);
  const fila = nlLeer_(ss, 'Pedidos').filter(r => String(r.ID) === ref[1])[0];
  if (!fila || /^sí/i.test(String(fila.Pagado || ''))) return out({ ok: true });
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { nlActualizar_(ss, 'Pedidos', 'ID', { ID: ref[1], Pago: 'Mercado Pago', Pagado: 'Sí · MP ' + pid }, false); } finally { lk.releaseLock(); }
  nlAvisar_({ slug, cid: L.cid }, 'pago_mp', { id: ref[1], texto: 'Pagado con Mercado Pago: ' + tuPlata_(p.transaction_amount) + ' · pedido ' + ref[1] });
  return out({ ok: true, pagado: ref[1] });
}

// ═══ 5. Meta Pixel y Google Analytics en la página del local ═════════════
function mlPagina_(html, ss) {
  if (!html || html.indexOf('</head>') < 0) return html;
  const cfg = botCfg_(ss), px = String(cfg.meta_pixel_id || '').replace(/\D/g, ''), ga = String(cfg.google_analytics_id || '').trim().toUpperCase();
  let s = '';
  if (px.length >= 10 && px.length <= 20) s += "<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','" + px + "');fbq('track','PageView');</script>";
  if (/^G-[A-Z0-9]{4,15}$/.test(ga)) s += '<script async src="https://www.googletagmanager.com/gtag/js?id=' + ga + '"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config","' + ga + '");</script>';
  if (!s) return html;
  const i = html.indexOf('</head>');
  return html.slice(0, i) + s + html.slice(i);
}

// ═══ Preparar planillas (correr una vez desde el editor) ══════════════════
function mlPrepararTodo() {
  const hechos = [];
  const ids = { '1fXtJaiq0hsc6HmTH1d17uZoHYI6UhgE6mz-FxiYN-MA': 'demo la-esquina', '1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo': 'plantilla' };
  botLocales_().filter(L => L.rubro !== 'turnos').forEach(L => { if (!ids[L.sheet]) ids[L.sheet] = L.slug; });
  Object.keys(ids).forEach(id => {
    try { hechos.push(ids[id] + ': ' + mlPreparar_(SpreadsheetApp.openById(id))); }
    catch (e) { hechos.push(ids[id] + ': falló ' + e); }
  });
  Logger.log(hechos.join('\n'));
}
function mlPreparar_(ss) {
  const sh = ss.getSheetByName('Configuración'); if (!sh) return 'sin Configuración';
  const v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
  let ancla = v.indexOf('zona_envio') + 1, nuevas = 0;
  if (!ancla) ancla = sh.getLastRow();
  ML_CLAVES_NUEVAS.forEach(f => {
    if (v.indexOf(f[0]) >= 0) return;
    sh.insertRowAfter(ancla);
    sh.getRange(ancla, 1, 1, 4).copyTo(sh.getRange(ancla + 1, 1, 1, 4));
    sh.getRange(ancla + 1, 3).setNumberFormat(/envio_base|envio_por_km/.test(f[0]) ? '"$" #,##0' : '@');
    sh.getRange(ancla + 1, 1, 1, 4).setValues([f]);
    if (f[0] === 'mp_cobro') sh.getRange(ancla + 1, 3).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Sí', 'No'], true).build());
    else sh.getRange(ancla + 1, 3).clearDataValidations();
    ancla++; nuevas++;
  });
  const menu = ss.getSheetByName('Menú'); if (menu) mlColumnas_(menu, ['Precio delivery']);
  const ped = ss.getSheetByName('Pedidos'); if (ped) mlColumnas_(ped, ['Pagado']);
  return nuevas + ' claves nuevas';
}
function mlColumnas_(sh, cols) {
  const c = Math.max(sh.getLastColumn(), 1), h = sh.getRange(3, 1, 1, c).getDisplayValues()[0];
  let ult = 0; h.forEach((x, i) => { if (String(x).trim()) ult = i + 1; });
  const faltan = cols.filter(x => h.indexOf(x) < 0);
  if (!faltan.length) return;
  if (ult + faltan.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), ult + faltan.length - sh.getMaxColumns());
  sh.getRange(3, ult, 1, 1).copyTo(sh.getRange(3, ult + 1, 1, faltan.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(3, ult + 1, 1, faltan.length).setValues([faltan]);
  if (faltan.indexOf('Precio delivery') >= 0) sh.getRange(4, ult + 1 + faltan.indexOf('Precio delivery'), Math.max(sh.getMaxRows() - 3, 1), 1).setNumberFormat('"$" #,##0');
}

function mlEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// Prueba rápida contra la demo (arma el PDF y calcula un envío; no toma pedidos)
function probarMiLocal() {
  Logger.log(JSON.stringify(mlCartaPdf_('la-esquina')));
  Logger.log(JSON.stringify(mlEnvio_({ direccion: 'Av. Santa Fe 3200, Palermo, CABA', envio_por_km: '400', envio_base: '800', envio_km_max: '8' }, 'Av. Corrientes 5000, Almagro, CABA')));
}
