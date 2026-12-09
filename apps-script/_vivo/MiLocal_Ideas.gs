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
  if (typeof feInterceptar_ === 'function') { const fec = feInterceptar_(e, b || {}); if (fec) return fec; } // Facturacion.gs
  if (typeof mpInterceptar_ === 'function') { const mpc = mpInterceptar_(e, b || {}); if (mpc) return mpc; } // Cobros_MP.gs
  if (q.ml === 'mp') return mlWebhookMp_(e, b || {});
  if (q.ml === 'carta_pdf' && q.l) {
    let r;
    try { r = mlCartaPdf_(String(q.l).toLowerCase().trim()); } catch (err) { console.error(err && err.stack || err); r = { ok: false, error: 'No pudimos armar la carta.' }; }
    if (q.f === 'json') return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
    if (!r.ok) return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">' + mlEsc_(r.error) + '</p>');
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">Abriendo… <a href="' + mlEsc_(r.ver) + '" target="_top">tocá acá si no se abre</a>.</p>' +
      '<script>window.top.location.href=' + JSON.stringify(r.ver) + ';</script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return null;
}

// ═══ Bot ═════════════════════════════════════════════════════════════════
function mlBot_(acc, R, b) {
  if (R.rubro === 'turnos' && acc !== 'bot_carta_pdf') return { ok: false, error: 'Esa acción no existe para este rubro.' };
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
  const TU = tuLocales_()[slug]; if (TU) return lpListaPdf_(slug, TU); // turnos: lista de precios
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

// ═══ 4. Lista de precios en PDF (rubros con turnos) ══════════════════════
// Peluquería, estética, barbería, canchas y clases. Se arma sola desde la planilla del local (Servicios y, si hay, Clases)
// cada vez que alguien la pide; si nada cambió, reusa el PDF anterior. La usan el link ?ml=carta_pdf (mlInterceptar_),
// el bot (bot_carta_pdf, vía mlBot_) y el botón de la página (lpBoton_, desde nlSalida_).
function lpListaPdf_(slug, T) {
  const ss = SpreadsheetApp.openById(T.sheet), D = tuDatos_(ss), cfg = D.cfg;
  const clases = typeof clClases_ === 'function' && ss.getSheetByName('Clases') ? clClases_(ss) : [];
  if (!D.servicios.length && !clases.length) return { ok: false, error: 'La lista de precios todavía no tiene servicios.' };
  const html = lpHtml_(D, clases, slug);
  const firma = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, html)).slice(0, 16);
  const props = PropertiesService.getScriptProperties(), clave = 'lppdf_' + slug, prev = JSON.parse(props.getProperty(clave) || '{}');
  const nombre = (D.cancha ? 'Precios ' : 'Lista de precios ') + (cfg.nombre_local || slug) + '.pdf';
  if (prev.firma === firma && prev.id) {
    try { DriveApp.getFileById(prev.id).getName(); return mlPdfResp_(prev.id, nombre, prev.fecha); } catch (e) { /* lo borraron: se vuelve a hacer */ }
  }
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    const blob = Utilities.newBlob(html, 'text/html', 'lista.html').getAs('application/pdf').setName(nombre);
    const f = mlCarpetaPdf_().createFile(blob);
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    if (prev.id) { try { DriveApp.getFileById(prev.id).setTrashed(true); } catch (e) {} }
    const fecha = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm');
    props.setProperty(clave, JSON.stringify({ id: f.getId(), firma, fecha }));
    return mlPdfResp_(f.getId(), nombre, fecha);
  } finally { lk.releaseLock(); }
}
function lpHtml_(D, clases, slug) {
  const cfg = D.cfg, esc = mlEsc_;
  let color = '#2B2B2B'; try { color = (tuTema_(D) || {}).color || color; } catch (e) {}
  const nombre = cfg.nombre_local || 'Lista de precios';
  const datos = [cfg.direccion, cfg.whatsapp_local ? 'WhatsApp ' + cfg.whatsapp_local : '', cfg.instagram].filter(Boolean).map(esc).join(' · ');
  const sub = D.cancha ? 'Canchas y precios' : (clases.length && !D.servicios.length ? 'Clases y precios' : 'Lista de precios');
  const dur = m => !m ? '' : m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min';
  const precio = (p, desde) => p ? (desde ? '<span class="desde">desde</span> ' : '') + tuPlata_(p) : 'Consultar';
  const cats = [], por = {};
  D.servicios.forEach(s => { const c = String(s.cat || 'Otros').trim() || 'Otros'; if (!por[c]) { por[c] = []; cats.push(c); } por[c].push(s); });
  const fila = (titulo, desc, d, p) => '<tr><td class="srv"><b>' + esc(titulo) + '</b>' + (desc ? '<br><span class="desc">' + esc(desc) + '</span>' : '') +
    '</td><td class="dur">' + d + '</td><td class="precio">' + p + '</td></tr>';
  let cuerpo = cats.map(c => '<h2>' + esc(c) + '</h2><table>' + por[c].map(s => fila(s.nombre, s.desc, dur(s.dur), precio(s.precio, s.desde))).join('') + '</table>').join('');
  if (clases.length) {
    cuerpo += '<h2>Clases grupales</h2><table>' + clases.map(c => fila(c.clase,
      [c.dias.map(d => TU_DIAS[d]).join(', ') + (c.hora ? ' · ' + c.hora + ' h' : ''), c.profe ? 'con ' + c.profe : '', c.nivel, c.desc].filter(Boolean).join(' · '),
      dur(c.dur), precio(c.precio))).join('') + '</table>' + (clases.some(c => c.precio) ? '<p class="nota">Precio por clase suelta. Consultá por packs y abonos.</p>' : '');
  }
  let link = ''; try { link = nlLinkLocal_(nlProp_('PUB_URL'), slug, ''); } catch (e) {}
  const css = '@page{margin:18mm 16mm}body{font-family:Georgia,"Times New Roman",serif;color:#222;font-size:10.5pt}' +
    '.top{border-bottom:2px solid ' + color + ';padding-bottom:10px;margin-bottom:4px}h1{font-size:24pt;margin:0;color:' + color + ';font-weight:normal}' +
    '.sub,.datos,h2,.dur,.nota,.pie,.desde{font-family:Helvetica,Arial,sans-serif}.sub{font-size:8.5pt;letter-spacing:2px;text-transform:uppercase;color:#777;margin:5px 0 0}' +
    '.datos{font-size:9pt;color:#555;margin:6px 0 0}h2{font-size:9.5pt;letter-spacing:1.5px;text-transform:uppercase;color:' + color + ';margin:20px 0 2px;padding-bottom:5px;border-bottom:1px solid #ddd}' +
    'table{width:100%;border-collapse:collapse}td{padding:7px 0;border-bottom:1px solid #eee;vertical-align:top}.desc{font-size:9pt;color:#666}' +
    '.dur{width:80px;text-align:right;color:#888;font-size:9pt;padding-right:14px;white-space:nowrap}.precio{width:100px;text-align:right;font-weight:bold;white-space:nowrap}' +
    '.desde{font-weight:normal;font-size:8.5pt;color:#888}.nota{font-size:8.5pt;color:#888;margin:6px 0 0}.pie{font-size:8.5pt;color:#888;margin-top:22px}';
  return '<html><head><meta charset="utf-8"><style>' + css + '</style></head><body>' +
    '<div class="top"><h1>' + esc(nombre) + '</h1><p class="sub">' + sub + '</p>' + (datos ? '<p class="datos">' + datos + '</p>' : '') + '</div>' + cuerpo +
    '<p class="pie">Precios en pesos, actualizados al ' + Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy') + '.' + (link ? ' Reservá online en ' + esc(link) : '') + '</p></body></html>';
}
// Botón en la página pública del local: "Lista de precios en PDF" (turnos) o "Carta en PDF" (restaurantes y pedidos).
function lpBoton_(html, q) { html = typeof wfBoton_ === 'function' ? wfBoton_(html, q) : html; return typeof dgPagina_ === 'function' ? dgPagina_(html, q) : html; } // + logo del local y marca de demo (Demos.gs) // 1/12: el PDF ya no va en la página (lo manda el bot); en su lugar, WiFi (código abajo, igual que apps-script/Wifi.gs del repo)


// Nodelico · WiFi del local en la página pública (1/12/2026)
// La carta o lista de precios en PDF ya no va como botón en la página: la página ya muestra la carta,
// y el PDF queda para que el bot lo mande por WhatsApp (?ml=carta_pdf sigue andando).
// En su lugar, si el local cargó su WiFi en Configuración (wifi_red y wifi_clave), aparece
// "Conectarse al WiFi": un toque copia la clave y muestra la red. Ningún navegador deja que una
// página conecte el celular a una red sola; para eso está el QR de WiFi impreso (wfQrTexto_).
// Lo llama lpBoton_ (MiLocal_Ideas.gs) desde doGet.

const WF_CACHE_SEG = 600;

function wfDatos_(slug) {
  const cache = CacheService.getScriptCache(), k = 'wifi_' + slug, c = cache.get(k);
  if (c) return JSON.parse(c);
  let d = {};
  try {
    const TU = tuLocales_()[slug], L = TU ? null : mlLocal_(slug), id = TU ? TU.sheet : (L && L.sheet);
    if (id) {
      const cfg = botCfg_(SpreadsheetApp.openById(id));
      const red = String(cfg.wifi_red || '').trim(), clave = String(cfg.wifi_clave || '').trim();
      if (red) d = { red: red, clave: clave };
    }
  } catch (e) { console.log(e); }
  cache.put(k, JSON.stringify(d), WF_CACHE_SEG);
  return d;
}

// Texto del QR de WiFi estándar (lo leen la cámara de iPhone y Android y conectan con un toque).
function wfQrTexto_(red, clave) {
  const e = s => String(s).replace(/([\\;,:"])/g, '\\$1');
  return 'WIFI:T:' + (clave ? 'WPA' : 'nopass') + ';S:' + e(red) + ';' + (clave ? 'P:' + e(clave) + ';' : '') + ';';
}

function wfBoton_(html, q) {
  try {
    const slug = String(q.l || '').toLowerCase().trim();
    if (!slug || typeof html !== 'string' || html.indexOf('</body>') < 0 || html.indexOf('id="nl-wifi-row"') >= 0) return html;
    if (Object.keys(q).some(k => ['l', 'f', 'a'].indexOf(k) < 0)) return html; // solo la página principal
    const w = wfDatos_(slug);
    if (!w.red) return html;
    const icono = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14 0"/><path d="M1.5 9a16 16 0 0 1 21 0"/><path d="M8.5 16.1a6 6 0 0 1 7 0"/><path d="M12 20h.01"/></svg>';
    const css = '<style>#nl-wifi{position:fixed;inset:0;z-index:99;display:none;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.45)}' +
      '#nl-wifi.on{display:flex}#nl-wifi .h{background:#fff;color:#1d1d1f;width:100%;max-width:480px;border-radius:20px 20px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));font:15px/1.45 system-ui,-apple-system,sans-serif}' +
      '#nl-wifi h3{margin:0 0 14px;font-size:18px}#nl-wifi .d{background:#f4f4f2;border-radius:12px;padding:12px 14px;margin-bottom:10px}#nl-wifi .d small{display:block;color:#777;font-size:12px}' +
      '#nl-wifi .d b{font-size:17px;word-break:break-all}#nl-wifi p{margin:12px 0;color:#555;font-size:14px}#nl-wifi button{width:100%;border:0;border-radius:12px;padding:13px;font:600 15px system-ui,sans-serif;cursor:pointer}' +
      '#nl-wifi .ok{background:#1d1d1f;color:#fff;margin-bottom:8px}#nl-wifi .x{background:#f4f4f2;color:#1d1d1f}</style>';
    const js = '<script>(function(){var W=' + JSON.stringify(w) + ',I=' + JSON.stringify(icono) + ';' +
      'function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
      'function copiar(t){try{if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t)}catch(e){}var x=document.createElement("textarea");x.value=t;x.setAttribute("readonly","");x.style.position="fixed";x.style.opacity="0";document.body.appendChild(x);x.select();try{document.execCommand("copy")}catch(e){}x.remove();return Promise.resolve()}' +
      'function abrir(ev){ev.preventDefault();var m=document.getElementById("nl-wifi");' +
      'if(!m){m=document.createElement("div");m.id="nl-wifi";m.setAttribute("role","dialog");m.setAttribute("aria-label","WiFi");' +
      'm.innerHTML=\'<div class="h"><h3>WiFi del local</h3><div class="d"><small>Red</small><b>\'+esc(W.red)+\'</b></div>\'+(W.clave?\'<div class="d"><small>Clave</small><b>\'+esc(W.clave)+\'</b></div><p id="nl-wifi-p">Copiamos la clave. Abrí Ajustes › WiFi, elegí <b>\'+esc(W.red)+\'</b> y pegala.</p><button class="ok" id="nl-wifi-c">Copiar la clave otra vez</button>\':\'<p>Es una red abierta: abrí Ajustes › WiFi y elegí <b>\'+esc(W.red)+\'</b>.</p>\')+\'<button class="x" id="nl-wifi-x">Listo</button></div>\';' +
      'document.body.appendChild(m);m.onclick=function(e){if(e.target===m)m.classList.remove("on")};document.getElementById("nl-wifi-x").onclick=function(){m.classList.remove("on")};' +
      'var c=document.getElementById("nl-wifi-c");if(c)c.onclick=function(){copiar(W.clave);c.textContent="Copiada"}}' +
      'if(W.clave)copiar(W.clave);m.classList.add("on")}' +
      'function poner(){if(document.getElementById("nl-wifi-row"))return;var r=[].slice.call(document.querySelectorAll(".panel > .row"));if(!r.length)return;' +
      'var ref=r.filter(function(x){return /carta|men[uú]|servicios|precios|canchas/i.test(x.textContent)})[0]||r[0];' +
      'var a=document.createElement("a");a.id="nl-wifi-row";a.className="row";a.href="#";a.onclick=abrir;' +
      'a.innerHTML=\'<span class="ic">\'+I+\'</span><span class="rt"><b>Conectarse al WiFi</b><small>\'+(W.clave?"Tocá y copiamos la clave":"Red abierta")+\'</small></span><span class="go">›</span>\';' +
      'ref.parentNode.insertBefore(a,ref.nextSibling)}' +
      'poner();new MutationObserver(poner).observe(document.body,{childList:true,subtree:true})})();<\/script>';
    return html.replace(/<\/body>(?![\s\S]*<\/body>)/, css + js + '</body>');
  } catch (e) { return html; }
}

// Datos de prueba: WiFi ficticio en los locales de demo con página de carta o servicios.
function wifiDemos() {
  [['pizzeria-ficticia', 'Pizzeria_Ficticia', 'muzza2026'], ['la-esquina', 'LaEsquina_Clientes', 'esquina1234'],
   ['estudio-bruma', 'Bruma_Invitados', 'bruma2026'], ['salvia-estetica', 'Salvia_Clientas', 'salvia2026']].forEach(x => {
    const TU = tuLocales_()[x[0]], L = TU ? null : botLocales_().find(l => l.slug === x[0]), id = TU ? TU.sheet : (L && L.sheet);
    if (!id) return console.log('sin planilla: ' + x[0]);
    const ss = SpreadsheetApp.openById(id);
    nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'wifi_red', Valor: x[1] }, true);
    nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'wifi_clave', Valor: x[2] }, true);
    CacheService.getScriptCache().remove('wifi_' + x[0]);
    console.log('WiFi cargado: ' + x[0]);
  });
}
