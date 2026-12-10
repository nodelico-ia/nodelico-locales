// Nodelico · Cobros automáticos con Mercado Pago (2/12/2026) 
// Cuando el cliente paga con QR, link de pago o el posnet Point de Mercado Pago (tarjeta, débito, dinero en cuenta o cuotas),
// el cobro se carga solo en la caja del panel, baja el stock y, si era un turno, queda cobrado. La plata va directo a la cuenta
// del local: Nodelico nunca la toca.
//
// Cómo se conecta cada local
//   · Con la app de Nodelico en Mercado Pago (OAuth): el dueño toca "Conectar Mercado Pago" en Caja y acepta en Mercado Pago.
//     Requiere en Propiedades del script: MP_CLIENT_ID y MP_CLIENT_SECRET (de la app creada en mercadopago.com.ar/developers).
//     Opcional MP_REDIRECT (si no, se usa la URL /exec del script; tiene que ser la misma que está cargada en la app).
//   · A mano (pruebas): correr mpCargarToken('slug', 'TEST-...') desde el editor con un Access Token de prueba.
//   Los tokens quedan en Propiedades del script (MP_TOKEN_<slug>, MP_REFRESH_<slug>, MP_EXP_<slug>), nunca en la planilla.
//   MP_TOKEN_<slug> es el mismo que usa el link de pago de pedidos de MiLocal_Ideas.gs.
//
// Qué se puede cobrar
//   · Caja: turno (lo que falta o el monto que se escriba) y productos del buffet o de Productos, en un solo ticket.
//   · Seña online: si el local tiene Mercado Pago conectado, el botón "Pagar la seña" de la página y del bot es un link propio
//     de ese turno. Cuando se paga, el turno pasa a Confirmado y la seña queda en la caja.
//   · Point: el cobro aparece en la pantalla del Point elegido (modo integrado).
//
// Confirmación: Mercado Pago avisa a ?ml=mpc&l=<slug> y, además, el panel pregunta cada pocos segundos mientras espera.
// Nunca se confía en el aviso: siempre se consulta el pago a Mercado Pago con el token del local.
//
// Ganchos (ver Cobros_MP_ganchos.json): mlInterceptar_ (aviso y vuelta de OAuth), tuManejar_ (acciones panel_mp_*),
// tu_reservar (link de seña), panel (mpPanelUi_), Extras_Turnos.gs (link de seña en el bot) y Caja_Turnos.gs (window.CJX).

const MP_API = 'https://api.mercadopago.com';
const MP_COLS = ['ID', 'Fecha', 'Hora', 'Origen', 'Turno', 'Detalle', 'Items', 'Total', 'Estado', 'Pago MP', 'Medio MP', 'Link', 'Point', 'Cargado', 'Notas'];
const MP_ANCHOS = [150, 95, 60, 80, 150, 260, 160, 100, 90, 120, 130, 220, 150, 80, 240];

// ── Tokens ──
function mpProps_() { return PropertiesService.getScriptProperties(); }
function mpConectado_(slug) { return !!nlProp_('MP_TOKEN_' + slug); }
function mpPrueba_(tok) { return /^TEST-/.test(String(tok || '')); }
function mpToken_(slug) {
  const tok = nlProp_('MP_TOKEN_' + slug); if (!tok) return '';
  const exp = +nlProp_('MP_EXP_' + slug) || 0, ref = nlProp_('MP_REFRESH_' + slug);
  if (ref && exp && exp - Date.now() < 20 * 864e5) {
    try { const r = mpOauth_({ grant_type: 'refresh_token', refresh_token: ref }); if (r && r.access_token) { mpGuardarTokens_(slug, r); return r.access_token; } }
    catch (e) { console.log('MP refresh: ' + e); }
  }
  return tok;
}
function mpGuardarTokens_(slug, r) {
  const o = {}; o['MP_TOKEN_' + slug] = String(r.access_token);
  if (r.refresh_token) o['MP_REFRESH_' + slug] = String(r.refresh_token);
  if (r.expires_in) o['MP_EXP_' + slug] = String(Date.now() + r.expires_in * 1000);
  if (r.user_id) o['MP_USER_' + slug] = String(r.user_id);
  mpProps_().setProperties(o, false);
}
function mpOauth_(extra) {
  const id = nlProp_('MP_CLIENT_ID'), sec = nlProp_('MP_CLIENT_SECRET'); if (!id || !sec) return null;
  const r = UrlFetchApp.fetch(MP_API + '/oauth/token', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify(Object.assign({ client_id: id, client_secret: sec }, extra)) });
  if (r.getResponseCode() >= 300) { console.log('MP oauth ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300)); return null; }
  return JSON.parse(r.getContentText());
}
function mpFetch_(tok, metodo, ruta, body, idem) {
  const o = { method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok } };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  if (idem) o.headers['X-Idempotency-Key'] = idem;
  const r = UrlFetchApp.fetch(MP_API + ruta, o), c = r.getResponseCode();
  let j = {}; try { j = JSON.parse(r.getContentText() || '{}'); } catch (e) {}
  if (c >= 300) console.log('MP ' + metodo + ' ' + ruta + ' ' + c + ': ' + r.getContentText().slice(0, 300));
  return { c, j };
}
// Solo editor: cargar a mano el Access Token de un local (por ejemplo uno de prueba, que empieza con TEST-).
function mpCargarToken(slug, token) {
  slug = String(slug || '').toLowerCase().trim(); token = String(token || '').trim();
  if (!slug || !/^(TEST|APP_USR)-/.test(token)) throw new Error('Pasá el slug y un Access Token que empiece con TEST- o APP_USR-.');
  mpProps_().setProperty('MP_TOKEN_' + slug, token);
  ['MP_REFRESH_', 'MP_EXP_'].forEach(k => mpProps_().deleteProperty(k + slug));
  Logger.log('Listo: ' + slug + (mpPrueba_(token) ? ' (modo prueba)' : ''));
}

// ── Conectar la cuenta del local (OAuth) ──
function mpClave_() { let k = nlProp_('MP_STATE_KEY'); if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); mpProps_().setProperty('MP_STATE_KEY', k); } return k; }
function mpFirma_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, mpClave_())).replace(/=+$/, '').slice(0, 22); }
function mpRedirect_() { return nlProp_('MP_REDIRECT') || ScriptApp.getService().getUrl(); }
function mpUrlConectar_(slug) {
  const id = nlProp_('MP_CLIENT_ID'); if (!id || !nlProp_('MP_CLIENT_SECRET')) return '';
  const s = 'mpc.' + slug + '.' + Date.now(), st = s + '.' + mpFirma_(s);
  return 'https://auth.mercadopago.com/authorization?client_id=' + encodeURIComponent(id) + '&response_type=code&platform_id=mp&state=' + encodeURIComponent(st) + '&redirect_uri=' + encodeURIComponent(mpRedirect_());
}
function mpPaginaSimple_(tit, txt, ok) {
  return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui,-apple-system,sans-serif;background:#F4EFE9;color:#18211D;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px">' +
    '<div style="max-width:420px;background:#fff;border:1px solid #E3DCD3;border-radius:18px;padding:26px 22px;text-align:center"><div style="font-size:34px;margin-bottom:6px">' + (ok ? '✓' : '·') + '</div><h1 style="font-size:20px;margin:0 0 8px">' +
    tit + '</h1><p style="font-size:15px;line-height:1.45;color:#5B635E;margin:0">' + txt + '</p></div></body>';
}
function mpCallback_(q) {
  const html = (t, x, ok) => HtmlService.createHtmlOutput(mpPaginaSimple_(t, x, ok)).setTitle('Mercado Pago').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  const p = String(q.state || '').split('.');
  if (p.length !== 4 || p[0] !== 'mpc' || mpFirma_(p.slice(0, 3).join('.')) !== p[3] || Date.now() - +p[2] > 36e5) return html('El link venció', 'Volvé al panel y tocá Conectar Mercado Pago otra vez.');
  const slug = p[1]; if (!tuLocales_()[slug]) return html('No encontramos el local', 'Escribinos y lo vemos.');
  if (q.error || !q.code) return html('No se conectó', 'Mercado Pago no dio el permiso. Podés probar de nuevo desde el panel.');
  const r = mpOauth_({ grant_type: 'authorization_code', code: String(q.code), redirect_uri: mpRedirect_() });
  if (!r || !r.access_token) return html('No se pudo conectar', 'Probá de nuevo en un rato desde el panel.');
  mpGuardarTokens_(slug, r);
  return html('Mercado Pago quedó conectado', 'Ya podés cerrar esta pestaña y volver al panel. Los cobros con QR, link y Point se cargan solos en la caja.', true);
}

// ── Entrada web (desde mlInterceptar_, en doGet y doPost) ──
function mpInterceptar_(e, b) {
  const q = (e && e.parameter) || {};
  if (q.ml === 'mpc') return mpWebhook_(q, b || {});
  if ((q.code || q.error) && /^mpc\./.test(String(q.state || ''))) return mpCallback_(q);
  return null;
}
function mpWebhook_(q, b) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const slug = String(q.l || '').toLowerCase().trim(), T = slug ? tuLocales_()[slug] : null;
  if (!T || !mpConectado_(slug)) return out({ ok: true, ignorado: true });
  const tipo = String(q.type || q.topic || b.type || b.topic || b.action || '');
  const id = String(q['data.id'] || q.id || (b.data && b.data.id) || b.id || '').trim();
  try {
    const ss = SpreadsheetApp.openById(T.sheet);
    if (/point/i.test(tipo) && id) mpRevisar_(ss, slug, '', { intent: id });
    else if (/payment/.test(tipo) && /^\d+$/.test(id)) mpRevisar_(ss, slug, '', { pago: id });
  } catch (err) { console.log('MP aviso: ' + (err && err.stack || err)); }
  return out({ ok: true });
}

// ── Hoja Cobros_MP ──
function mpHoja_(ss) {
  if (ss.getSheetByName('Cobros_MP')) return;
  const sh = ss.insertSheet('Cobros_MP'), n = MP_COLS.length, ref = ss.getSheetByName('Servicios') || ss.getSheetByName('Turnos');
  if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
  if (sh.getMaxRows() > 404) sh.deleteRows(405, sh.getMaxRows() - 404);
  if (ref) {
    ref.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, n), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    ref.getRange(4, 2, 1, 1).copyTo(sh.getRange(4, 1, 400, n), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  }
  sh.getRange(1, 1).setValue('Cobros con Mercado Pago');
  sh.getRange(2, 1).setValue('Cada cobro pedido por QR, link o Point. Pasa a Pagado solo cuando Mercado Pago lo confirma y se carga en la caja. No hace falta tocarla.');
  sh.getRange(3, 1, 1, n).setValues([MP_COLS]);
  sh.getRange(4, 1, 400, n).setNumberFormat('@');
  MP_ANCHOS.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(3); sh.setHiddenGridlines(true);
}
function mpFila_(ss, id) { return ss.getSheetByName('Cobros_MP') ? nlLeer_(ss, 'Cobros_MP').find(r => String(r.ID) === String(id)) || null : null; }
function mpIdNuevo_() { return 'MP-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 9000 + 1000); }
function mpFechaIso_(ms) { return Utilities.formatDate(new Date(ms), NL_TZ, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX"); }

// ── Armar un cobro ──
// b: { turno, monto, items: [{ p, n }], via: 'qr' | 'link' | 'point', minutos }. origen: 'Caja' | 'Seña'.
function mpCatalogo_(ss, D) {
  const out = {};
  if (D.cancha) {
    if (ss.getSheetByName('Buffet')) nlLeer_(ss, 'Buffet').forEach(r => { if (r.Producto && !/^no$/i.test(String(r.Activo || '').trim())) out[String(r.Producto).trim()] = { precio: tuNum_(r.Precio), stock: String(r.Stock).trim() === '' ? null : tuNum_(r.Stock) }; });
  } else if (ss.getSheetByName('Productos')) nlLeer_(ss, 'Productos').forEach(r => {
    if (!r.Producto || /^no$/i.test(String(r.Activo || '').trim()) || /^insumo$/i.test(String(r.Tipo || '').trim())) return;
    out[String(r.Producto).trim()] = { precio: tuNum_(r['Precio venta']), stock: String(r.Stock || '').trim() === '' ? null : tuNum_(r.Stock) };
  });
  return out;
}
function mpCobradoTurno_(ss, D, id) {
  if (D.cancha) return ss.getSheetByName('Caja') ? nlLeer_(ss, 'Caja').filter(r => r.Tipo === 'Cancha' && String(r.Turno_ID || '') === id && !/anul/i.test(r.Estado || '')).reduce((s, r) => s + tuNum_(r.Monto), 0) : 0;
  return typeof cjCobradoTurno_ === 'function' && ss.getSheetByName('Cobros') ? cjCobradoTurno_(ss, id) : 0;
}
function mpNuevo_(ss, D, L, b, origen) {
  const slug = L.slug, tok = mpToken_(slug);
  if (!tok) return { ok: false, error: 'Primero conectá Mercado Pago (Caja › Mercado Pago).' };
  const prefItems = [], it = [], det = [];
  let total = 0, tm = 0, tid = '';
  if (b.turno) {
    const t = nlLeer_(ss, 'Turnos').find(r => r.ID === String(b.turno));
    if (!t) return { ok: false, error: 'No encontré ese turno.' };
    if (/cancel/i.test(t.Estado || '')) return { ok: false, error: 'Ese turno está cancelado.' };
    tid = t.ID;
    tm = origen === 'Seña' ? tuNum_(b.monto) : (tuNum_(b.monto) || Math.max(0, tuNum_(t.Precio) - mpCobradoTurno_(ss, D, tid)));
    if (!tm && !(b.items || []).length) return { ok: false, error: 'Ese turno ya está cobrado. Si falta algo, escribí el monto.' };
    if (tm) {
      const tit = (origen === 'Seña' ? 'Seña · ' : '') + (t.Servicio || 'Turno') + (t.Nombre ? ' · ' + t.Nombre : '');
      det.push(tit); prefItems.push({ id: tid, title: tit, quantity: 1, unit_price: tm }); total += tm;
    }
  }
  const cat = (b.items || []).length ? mpCatalogo_(ss, D) : {};
  for (const x of (Array.isArray(b.items) ? b.items : []).slice(0, 30)) {
    const nom = String(x.p || x.producto || '').trim(), P = cat[nom], n = Math.min(99, Math.max(1, parseInt(x.n || x.cant, 10) || 1));
    if (!P) return { ok: false, error: 'No encontré ' + nom + ' entre los productos.' };
    if (P.stock !== null && P.stock < n) return { ok: false, error: 'De ' + nom + ' quedan ' + P.stock + '.' };
    if (!P.precio) return { ok: false, error: nom + ' no tiene precio.' };
    it.push({ p: nom, n }); det.push(n + ' × ' + nom); prefItems.push({ title: nom, quantity: n, unit_price: P.precio }); total += P.precio * n;
  }
  if (!total) return { ok: false, error: 'Elegí qué cobrar.' };
  if (total > 20000000) return { ok: false, error: 'Revisá el monto.' };
  const id = mpIdNuevo_(), ref = slug + '|' + id, cfg = D.cfg;
  let api = String(L.api || nlProp_('API_URL') || ScriptApp.getService().getUrl());
  let link = '', point = '';
  if (b.via === 'point') {
    const dev = String(cfg.mp_point || '').trim();
    if (!dev) return { ok: false, error: 'Elegí el Point en Caja › Mercado Pago.' };
    const r = mpFetch_(tok, 'post', '/point/integration-api/devices/' + encodeURIComponent(dev) + '/payment-intents',
      { amount: Math.round(total * 100), additional_info: { external_reference: ref, print_on_terminal: true } }, id);
    if (r.c >= 300 || !r.j.id) return { ok: false, error: 'El Point no tomó el cobro' + (r.j.message ? ' (' + r.j.message + ')' : '') + '. Fijate que esté prendido y en modo integrado.' };
    point = String(r.j.id);
  } else {
    const pref = {
      items: prefItems.map(x => Object.assign({ currency_id: 'ARS' }, x, { title: String(x.title).slice(0, 120) })),
      external_reference: ref,
      notification_url: api + (api.indexOf('?') < 0 ? '?' : '&') + 'ml=mpc&l=' + encodeURIComponent(slug),
      binary_mode: true,
      statement_descriptor: String(cfg.nombre_local || '').normalize('NFD').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 22) || undefined,
      metadata: { nodelico: slug, cobro: id }
    };
    const min = origen === 'Seña' ? Math.max(15, tuNum_(b.minutos) || 60) : 24 * 60;
    pref.expires = true; pref.expiration_date_from = mpFechaIso_(Date.now() - 6e4); pref.expiration_date_to = mpFechaIso_(Date.now() + min * 6e4);
    const r = mpFetch_(tok, 'post', '/checkout/preferences', pref, id);
    if (r.c >= 300) return { ok: false, error: 'Mercado Pago no armó el cobro. Probá de nuevo en un momento.' };
    link = String((mpPrueba_(tok) && r.j.sandbox_init_point) || r.j.init_point || '');
    if (!link) return { ok: false, error: 'Mercado Pago no devolvió el link.' };
  }
  mpHoja_(ss);
  nlAgregar_(ss, 'Cobros_MP', { ID: id, Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Hora: Utilities.formatDate(new Date(), NL_TZ, 'HH:mm'), Origen: origen,
    Turno: tid, Detalle: det.join(', ').slice(0, 300), Items: JSON.stringify({ tm, it }), Total: total, Estado: 'Pendiente', Link: link, Point: point, Cargado: '', Notas: '' }, 'ID');
  return { ok: true, id, total, link, point: !!point, detalle: det.join(', '), prueba: mpPrueba_(tok) };
}

// ── Seña online: link propio del turno (desde tu_reservar) ──
function mpSenaLink_(ss, D, L, S, id, nombre, interno) {
  try {
    if (interno || !S || !S.sena || !L || !mpConectado_(L.slug) || /^no$/i.test(String(D.cfg.mp_sena || '').trim())) return '';
    const min = typeof beMinutosSena_ === 'function' ? beMinutosSena_(D.cfg) : 60;
    const r = mpNuevo_(ss, D, L, { turno: id, monto: S.sena, minutos: min, via: 'link' }, 'Seña');
    return r.ok ? r.link : '';
  } catch (e) { console.log('MP seña: ' + (e && e.stack || e)); return ''; }
}

// ── Confirmar: busca el pago aprobado y lo carga ──
function mpRevisar_(ss, slug, cid, hint) {
  const tok = mpToken_(slug); if (!tok) return { ok: false, error: 'Mercado Pago no está conectado.' };
  let pago = null;
  if (hint && hint.pago) { const r = mpFetch_(tok, 'get', '/v1/payments/' + hint.pago); if (r.c < 300) pago = r.j; }
  if (hint && hint.intent) {
    const r = mpFetch_(tok, 'get', '/point/integration-api/payment-intents/' + encodeURIComponent(hint.intent));
    const ref = r.j && r.j.additional_info && r.j.additional_info.external_reference;
    if (ref && !cid) { const k = String(ref).split('|'); if (k[0] === slug) cid = k[1]; }
    if (r.c < 300 && r.j.payment && r.j.payment.id) { const p = mpFetch_(tok, 'get', '/v1/payments/' + r.j.payment.id); if (p.c < 300) pago = p.j; }
  }
  if (pago) {
    const k = String(pago.external_reference || '').split('|');
    if (k[0] === slug && k[1] === 'aq' && typeof apMpPago_ === 'function') return apMpPago_(ss, slug, k.slice(2).join('|'), pago);
    if (k[0] === slug && k[1]) cid = k[1];
    else if (!cid) return { ok: true, ignorado: true };
  }
  if (!cid) return { ok: true, ignorado: true };
  const fila = mpFila_(ss, cid); if (!fila) return { ok: false, error: 'No encontré ese cobro.' };
  if (/^pagado/i.test(fila.Estado || '')) return mpEstado_(fila);
  if (/cancel|venc/i.test(fila.Estado || '')) return mpEstado_(fila);
  if (!pago || pago.status !== 'approved') {
    pago = null;
    const r = mpFetch_(tok, 'get', '/v1/payments/search?sort=date_created&criteria=desc&limit=10&external_reference=' + encodeURIComponent(slug + '|' + cid));
    pago = ((r.j && r.j.results) || []).filter(p => p.status === 'approved')[0] || null;
    if (!pago && fila.Point) {
      const pi = mpFetch_(tok, 'get', '/point/integration-api/payment-intents/' + encodeURIComponent(fila.Point));
      const st = String((pi.j && pi.j.state) || '');
      if (pi.j && pi.j.payment && pi.j.payment.id) { const p = mpFetch_(tok, 'get', '/v1/payments/' + pi.j.payment.id); if (p.c < 300 && p.j.status === 'approved') pago = p.j; }
      if (!pago && /CANCELED|ERROR|ABANDONED/.test(st)) { nlActualizar_(ss, 'Cobros_MP', 'ID', { ID: cid, Estado: 'Cancelado', Notas: 'El Point lo canceló (' + st + ')' }, false); return { ok: true, estado: 'Cancelado' }; }
    }
  }
  if (!pago || pago.status !== 'approved') return mpEstado_(fila);
  return mpAplicar_(ss, slug, cid, pago);
}
function mpEstado_(f) { return { ok: true, estado: f.Estado || 'Pendiente', medio: f['Medio MP'] || '', error: /^no$/i.test(f.Cargado || '') ? String(f.Notas || '') : '' }; }
function mpMedioTxt_(p) {
  const t = String(p.payment_type_id || ''), m = String(p.payment_method_id || '');
  const marca = m ? m.charAt(0).toUpperCase() + m.slice(1) : '';
  if (t === 'credit_card') return 'Crédito ' + marca + (p.installments > 1 ? ' en ' + p.installments + ' cuotas' : '');
  if (t === 'debit_card' || t === 'prepaid_card') return 'Débito ' + marca;
  if (t === 'account_money') return 'Dinero en Mercado Pago';
  return 'Mercado Pago';
}
function mpMedio_(D, p) {
  const t = String(p.payment_type_id || '');
  if (D.cancha) return /card/.test(t) ? 'Tarjeta' : 'Mercado Pago';
  return t === 'credit_card' ? 'Crédito' : /debit|prepaid/.test(t) ? 'Débito' : 'Mercado Pago';
}
function mpAplicar_(ss, slug, cid, p) {
  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try {
    // MP manda varios avisos casi juntos: la marca en caché corta los repetidos aunque la planilla todavía no muestre "Pagado".
    const cache = CacheService.getScriptCache(), marca = 'mpok_' + slug + '_' + cid;
    const f = mpFila_(ss, cid); if (!f) return { ok: false, error: 'No encontré ese cobro.' };
    if (/^pagado/i.test(f.Estado || '') || cache.get(marca)) return /^pagado/i.test(f.Estado || '') ? mpEstado_(f) : { ok: true, estado: 'Pagado', medio: mpMedioTxt_(p), error: '' };
    const monto = +p.transaction_amount || 0, total = tuNum_(f.Total);
    if ((p.currency_id && p.currency_id !== 'ARS') || monto + 1 < total) {
      nlActualizar_(ss, 'Cobros_MP', 'ID', { ID: cid, Notas: ('Llegó el pago ' + p.id + ' por ' + monto + ' y no coincide con el total. Revisalo en Mercado Pago.').slice(0, 240) }, false);
      return { ok: true, estado: f.Estado || 'Pendiente' };
    }
    const D = tuDatos_(ss), T = tuLocales_()[slug] || {}, L = { slug, cid: D.cfg.comercio_id || T.cid };
    let err = '';
    try { err = mpCargar_(ss, D, L, f, mpMedio_(D, p)) || ''; } catch (e) { console.log('MP cargar: ' + (e && e.stack || e)); err = 'Error al cargar en la caja.'; }
    const medio = mpMedioTxt_(p);
    cache.put(marca, '1', 21600);
    nlActualizar_(ss, 'Cobros_MP', 'ID', { ID: cid, Estado: 'Pagado', 'Pago MP': String(p.id), 'Medio MP': medio, Cargado: err ? 'No' : 'Sí',
      Notas: err ? ('No se cargó solo: ' + err + '. Cargalo a mano en la caja.').slice(0, 240) : '' }, false);
    if (f.Origen !== 'Caja') nlAvisar_(L, 'pago_mp', { id: cid, origen: f.Origen, detalle: f.Detalle, total: monto, medio, error: err });
    return { ok: true, estado: 'Pagado', medio, error: err };
  } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); }
}
// Carga el cobro pagado en la caja que use el local (Canchas.gs o Caja_Turnos.gs). Devuelve '' o el problema.
function mpCargar_(ss, D, L, f, medio) {
  let X = {}; try { X = JSON.parse(f.Items || '{}'); } catch (e) {}
  const it = Array.isArray(X.it) ? X.it : [], tm = tuNum_(X.tm), tid = String(f.Turno || ''), sena = f.Origen === 'Seña', errs = [];
  if (tid && tm) {
    if (sena) { const e = mpConfirmarSena_(ss, tid); if (e) errs.push(e); }
    if (D.cancha && typeof caCobrar_ === 'function') { const r = caCobrar_(ss, D, L, { id: tid, monto: tm, medio }); if (!r.ok) errs.push(r.error); }
    else if (typeof cjHoja_ === 'function') { const r = mpCobroCj_(ss, tid, tm, medio, sena); if (!r.ok) errs.push(r.error); }
  }
  if (it.length) {
    if (D.cancha && typeof caVenta_ === 'function') { const r = caVenta_(ss, D, L, { items: it, medio }); if (!r.ok) errs.push(r.error); }
    else if (typeof cjVenta_ === 'function') {
      const r = cjVenta_(ss, D, { items: it.map(x => ({ producto: x.p, cant: x.n })), medio, cliente: '' }, { rol: 'Dueño', nombre: 'Mercado Pago' });
      if (!r.ok) errs.push(r.error);
    }
  }
  return errs.join(' · ');
}
function mpCobroCj_(ss, id, monto, medio, sena) {
  const t = nlLeer_(ss, 'Turnos').find(r => r.ID === id); if (!t) return { ok: false, error: 'No encontré el turno ' + id };
  cjColsTurnos_(ss); cjHoja_(ss, 'Cobros');
  const hoy = tuHoy_(), isoT = tuIsoDe_(t.Fecha), iso = isoT && isoT <= hoy ? isoT : hoy;
  nlAgregar_(ss, 'Cobros', { ID: cjId_('C'), Fecha: tuDdmm_(iso), Hora: cjAhoraHm_(), Turno: id, Cliente: t.Nombre || '', WhatsApp: tuWa_(t.WhatsApp), Detalle: (sena ? 'Seña · ' : '') + (t.Servicio || ''),
    Cantidad: 1, Tipo: sena ? 'Seña' : 'Servicio', Profesional: t.Profesional || '', Monto: monto, Medio: medio, Propina: 0, 'Quién cobró': 'Mercado Pago', Estado: 'OK', Notas: 'Pagado con Mercado Pago' }, 'ID');
  cjMarcarTurno_(ss, id, medio);
  return { ok: true };
}
function mpConfirmarSena_(ss, id) {
  const t = nlLeer_(ss, 'Turnos').find(r => r.ID === id); if (!t) return 'No encontré el turno.';
  if (/se[ñn]a pendiente/i.test(t.Estado || '')) { nlActualizar_(ss, 'Turnos', 'ID', { ID: id, Estado: 'Confirmado' }, false); return ''; }
  if (/cancel/i.test(t.Estado || '')) return 'La seña llegó después de que el turno se canceló: avisale al cliente o devolvé la plata';
  return '';
}

// ── Cuenta y Point (panel) ──
function mpCuenta_(ss, D, L) {
  const slug = L.slug, tok = mpToken_(slug), out = { ok: true, conectado: !!tok, prueba: mpPrueba_(tok), puede: !!nlProp_('MP_CLIENT_ID'), point: String(D.cfg.mp_point || ''), devices: [], cobros: [] };
  if (tok) {
    try {
      const r = mpFetch_(tok, 'get', '/point/integration-api/devices?limit=50');
      out.devices = ((r.j && r.j.devices) || []).map(d => ({ id: d.id, modo: d.operating_mode || '', pos: d.pos_id || '' }));
    } catch (e) { console.log('MP devices: ' + e); }
    const hoy = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy');
    out.cobros = ss.getSheetByName('Cobros_MP') ? nlLeer_(ss, 'Cobros_MP').filter(r => r.ID && (r.Fecha === hoy || /pendiente/i.test(r.Estado || ''))).slice(-25).reverse().map(r => ({
      id: r.ID, hora: r.Hora, origen: r.Origen, detalle: r.Detalle, total: tuNum_(r.Total), estado: r.Estado, medio: r['Medio MP'] || '', link: r.Link || '', cargado: r.Cargado || '', notas: r.Notas || '' })) : [];
  } else out.url = mpUrlConectar_(slug);
  return out;
}
function mpElegirPoint_(ss, D, L, b) {
  const tok = mpToken_(L.slug); if (!tok) return { ok: false, error: 'Primero conectá Mercado Pago.' };
  const dev = String(b.device || '').trim();
  if (dev) {
    const r = mpFetch_(tok, 'patch', '/point/integration-api/devices/' + encodeURIComponent(dev), { operating_mode: 'PDV' });
    if (r.c >= 300) return { ok: false, error: 'No pude pasar el Point a modo integrado. Probá de nuevo.' };
  }
  nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'mp_point', Valor: dev }, true);
  return { ok: true, reiniciar: !!dev };
}
function mpCancelar_(ss, D, L, b) {
  const f = mpFila_(ss, b.id); if (!f) return { ok: false, error: 'No encontré ese cobro.' };
  if (/^pagado/i.test(f.Estado || '')) return { ok: false, error: 'Ese cobro ya se pagó. Si hace falta, anulalo en la caja y devolvé desde Mercado Pago.' };
  const tok = mpToken_(L.slug), dev = String(D.cfg.mp_point || '').trim();
  if (tok && f.Point && dev) { try { mpFetch_(tok, 'delete', '/point/integration-api/devices/' + encodeURIComponent(dev) + '/payment-intents/' + encodeURIComponent(f.Point)); } catch (e) {} }
  nlActualizar_(ss, 'Cobros_MP', 'ID', { ID: f.ID, Estado: 'Cancelado' }, false);
  return { ok: true };
}
function mpDesconectar_(L) {
  ['MP_TOKEN_', 'MP_REFRESH_', 'MP_EXP_', 'MP_USER_'].forEach(k => mpProps_().deleteProperty(k + L.slug));
  return { ok: true };
}

// ── Router (desde tuManejar_, antes de Canchas) ──
function mpManejar_(q, b, T, ss, D, L, lock) {
  const acc = String(b.accion || '');
  if (!/^panel_mp_/.test(acc)) return null;
  const r = f => ({ resp: f() });
  if (acc === 'panel_mp_cuenta') return r(() => mpCuenta_(ss, D, L));
  if (acc === 'panel_mp_cobro') return r(() => mpNuevo_(ss, D, L, b, 'Caja'));
  if (acc === 'panel_mp_ver') return r(() => mpRevisar_(ss, L.slug, String(b.id || ''), null));
  if (acc === 'panel_mp_cancelar') return r(() => lock(() => mpCancelar_(ss, D, L, b)));
  if (acc === 'panel_mp_point') return r(() => lock(() => mpElegirPoint_(ss, D, L, b)));
  if (acc === 'panel_mp_desconectar') return r(() => mpDesconectar_(L));
  return { resp: { ok: false, error: 'Acción desconocida.' } };
}

// ── Panel: ventana de cobro y estado de la cuenta ──
function mpPanelUi_(D, L, k) {
  const datos = { on: mpConectado_(L.slug), point: !!String(D.cfg.mp_point || '').trim(), cancha: !!D.cancha };
  const css = `<style>
.mp-m{position:fixed;inset:0;background:rgba(20,32,26,.5);display:none;align-items:flex-end;justify-content:center;z-index:60}.mp-m.on{display:flex}@media(min-width:700px){.mp-m{align-items:center}}
.mp-c{background:var(--bg,#F4EFE9);width:100%;max-width:440px;border-radius:20px 20px 0 0;padding:20px 18px 24px;max-height:94vh;overflow:auto;text-align:center}@media(min-width:700px){.mp-c{border-radius:20px}}
.mp-c h3{font-size:22px;margin:2px 0 4px}.mp-s{font-size:13.5px;color:var(--mut,#5B635E);margin:4px 0 12px;line-height:1.4}.mp-err{color:#A1281A;font-size:13.5px;margin:6px 0 12px}
.mp-op{display:grid;gap:8px;margin:10px 0 6px}.mp-op button{display:flex;align-items:center;gap:12px;text-align:left;background:var(--card,#fff);border:1px solid var(--line,#E3DCD3);border-radius:14px;padding:13px 14px;font-size:15px;font-weight:600;color:inherit}
.mp-op button small{display:block;font-weight:500;font-size:12.5px;color:var(--mut,#5B635E)}.mp-op i{flex:none;width:34px;height:34px;border-radius:10px;background:#E8F3FC;color:#0A5FA8;display:grid;place-items:center;font-style:normal;font-size:16px}
.mp-b{display:block;width:100%;border-radius:12px;padding:13px;font-size:15px;font-weight:700;background:var(--ink,#18211D);color:#fff;border:0;margin-top:8px;text-decoration:none;text-align:center}.mp-b.sec{background:transparent;color:inherit;border:1px solid var(--line,#E3DCD3)}
.mp-qr{display:inline-block;background:#fff;padding:14px;border-radius:16px;border:1px solid var(--line,#E3DCD3);margin:6px 0 4px;min-width:220px;min-height:220px}.mp-qr img,.mp-qr canvas{display:block}
.mp-est{display:flex;align-items:center;justify-content:center;gap:8px;font-size:14px;font-weight:600;margin:12px 0 2px}.mp-est i{width:10px;height:10px;border-radius:50%;background:#0A8FE0;animation:mpP 1.2s infinite}@keyframes mpP{50%{opacity:.25}}
.mp-ok{width:64px;height:64px;border-radius:50%;background:#DDEFD8;color:#245A2E;display:grid;place-items:center;font-size:32px;margin:6px auto 8px}
.mp-in{width:100%;padding:12px;border:1px solid var(--line,#E3DCD3);border-radius:12px;font-size:15px;margin-top:6px;background:#fff}
.mp-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--card,#fff);border:1px solid var(--line,#E3DCD3);border-radius:12px;padding:10px 12px;margin:0 0 12px;font-size:13.5px}
.mp-bar b{flex:1;min-width:170px}.mp-bar b small{display:block;font-weight:500;color:var(--mut,#5B635E);font-size:12px}.mp-bar button{font-size:12.5px;font-weight:700;padding:8px 12px;border-radius:10px;border:1px solid var(--line,#E3DCD3);background:#fff}
.mp-dot{width:9px;height:9px;border-radius:50%;background:#C9C2B8;flex:none}.mp-dot.on{background:#2E8B4A}
.mp-btn{display:block;width:100%;margin-top:8px;border-radius:12px;padding:12px;font-size:14.5px;font-weight:700;background:#0A5FA8;color:#fff;border:0}
.mp-l{text-align:left;margin-top:12px}.mp-l div{display:flex;gap:8px;justify-content:space-between;align-items:center;border-top:1px solid var(--line,#E3DCD3);padding:9px 0;font-size:13px}.mp-l small{display:block;color:var(--mut,#5B635E)}
.mp-chip{font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:99px;background:#EEE9E2;white-space:nowrap}.mp-chip.Pagado{background:#DDEFD8;color:#245A2E}.mp-chip.Pendiente{background:#E8F3FC;color:#0A5FA8}
.mp-c select{width:100%;padding:11px;border-radius:12px;border:1px solid var(--line,#E3DCD3);font-size:14.5px;background:#fff;margin-top:6px}
</style>`;
  return css + '<script>var MPC=' + tuJ_(datos) + ';(' + mpClientePanel_.toString() + ')();</script>';
}
// Corre en el navegador del panel (no en Apps Script). Usa api() del panel.
function mpClientePanel_() {
  var NL = window.NLMP = { on: MPC.on, cobrar: cobrar, barra: barra };
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pl(n) { return '$' + Math.round(+n || 0).toLocaleString('es-AR'); }
  function num(v) { return +(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0; }
  var M = document.createElement('div'); M.className = 'mp-m'; M.innerHTML = '<div class="mp-c"></div>'; document.body.appendChild(M);
  var C = M.firstChild, timer = null, act = null, QRL = null;
  M.addEventListener('click', function (ev) { if (ev.target === M) cerrar(); });
  function cerrar() { M.classList.remove('on'); clearTimeout(timer); timer = null; act = null; }
  function pintar(h) {
    C.innerHTML = h; M.classList.add('on');
    C.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = cerrar; });
  }
  function qr(link, el) {
    function dib() { el.innerHTML = ''; new window.QRCode(el, { text: link, width: 220, height: 220, correctLevel: window.QRCode.CorrectLevel.M }); }
    if (window.QRCode) return dib();
    if (!QRL) { QRL = document.createElement('script'); QRL.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; document.head.appendChild(QRL); }
    QRL.addEventListener('load', dib);
    QRL.addEventListener('error', function () { el.innerHTML = '<p class="mp-s">No se pudo dibujar el QR. Usá Mandar link.</p>'; });
  }
  // o: { titulo, datos: { turno, monto, items }, wa }
  function cobrar(o, alPagar) {
    if (!MPC.on) { cuenta(); return; }
    act = { o: o, fin: alPagar };
    pintar('<h3>Cobrar con Mercado Pago</h3><p class="mp-s">' + e(o.titulo || '') + '</p><div class="mp-op">' +
      '<button data-v="qr"><i>▦</i><span>Mostrar QR<small>Lo escanea con el celular y paga ahí</small></span></button>' +
      '<button data-v="link"><i>↗</i><span>Mandar link de pago<small>Por WhatsApp, para pagar desde donde esté</small></span></button>' +
      (MPC.point ? '<button data-v="point"><i>▭</i><span>Cobrar en el Point<small>El monto aparece solo en el posnet</small></span></button>' : '') +
      '</div><p class="mp-s">Puede pagar con crédito, débito, dinero en Mercado Pago o en cuotas. Cuando se aprueba, se carga solo en la caja.</p><button class="mp-b sec" data-x>Cancelar</button>');
    C.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { pedir(b.getAttribute('data-v')); }; });
  }
  function pedir(via) {
    var a = act; if (!a) return;
    pintar('<div class="mp-est"><i></i>Armando el cobro…</div>');
    var body = { accion: 'panel_mp_cobro', via: via }; for (var k in a.o.datos) body[k] = a.o.datos[k];
    api(body).then(function (r) {
      if (act !== a) return;
      if (!r.ok) { pintar('<h3>No se pudo</h3><p class="mp-err">' + e(r.error) + '</p><button class="mp-b sec" data-x>Cerrar</button>'); return; }
      a.r = r; mostrar(via, r); esperar(a, r.id, 0);
    }).catch(function () { pintar('<h3>Sin conexión</h3><p class="mp-s">Probá de nuevo.</p><button class="mp-b sec" data-x>Cerrar</button>'); });
  }
  function mostrar(via, r) {
    var h = '<h3>' + pl(r.total) + '</h3><p class="mp-s">' + e(r.detalle) + '</p>';
    if (via === 'qr') h += '<div class="mp-qr" id="mp-qr"></div><p class="mp-s">Que lo escanee con la cámara o con la app de Mercado Pago.</p>';
    if (via === 'link') h += '<input class="mp-in" id="mp-tel" inputmode="tel" placeholder="WhatsApp del cliente (opcional)" value="' + e((act && act.o.wa) || '') + '"><a class="mp-b" id="mp-wa" target="_blank" rel="noopener" href="#">Mandar por WhatsApp</a><button class="mp-b sec" id="mp-cp">Copiar link</button>';
    if (via === 'point') h += '<p style="font-size:17px;font-weight:700;margin:14px 0 2px">Pasale el Point al cliente</p><p class="mp-s">El cobro ya está en la pantalla del posnet.</p>';
    h += '<div class="mp-est" id="mp-est"><i></i>Esperando el pago…</div>' + (r.prueba ? '<p class="mp-s">Modo prueba: no se mueve plata real.</p>' : '') + '<button class="mp-b sec" id="mp-can">Cancelar cobro</button>';
    pintar(h);
    if (via === 'qr') qr(r.link, C.querySelector('#mp-qr'));
    if (via === 'link') {
      var wa = C.querySelector('#mp-wa'), tel = C.querySelector('#mp-tel');
      var txt = function () { return 'Hola! Te paso el link para pagar ' + pl(r.total) + ' (' + r.detalle + '): ' + r.link; };
      var upd = function () { var t = String(tel.value || '').replace(/\D/g, ''); wa.href = (t.length >= 10 ? 'https://wa.me/' + (t.length <= 11 && t.indexOf('54') !== 0 ? '549' + t.replace(/^0/, '') : t) : 'https://wa.me/') + '?text=' + encodeURIComponent(txt()); };
      tel.oninput = upd; upd();
      C.querySelector('#mp-cp').onclick = function () { var b = this; try { navigator.clipboard.writeText(r.link).then(function () { b.textContent = 'Link copiado'; }); } catch (x) { window.prompt('Copiá el link', r.link); } };
    }
    var a = act;
    C.querySelector('#mp-can').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_mp_cancelar', id: r.id }).then(function (x) { if (!x.ok && act === a) { b.disabled = false; C.querySelector('#mp-est').textContent = x.error; return; } cerrar(); }); };
  }
  function esperar(a, id, n) {
    if (n > 150) { var es = C.querySelector('#mp-est'); if (es) es.innerHTML = 'Sigue pendiente. Si paga más tarde, igual se carga solo.'; return; }
    timer = setTimeout(function () {
      if (act !== a) return;
      api({ accion: 'panel_mp_ver', id: id }).then(function (r) {
        if (act !== a) return;
        if (r.ok && r.estado === 'Pagado') { listo(a, r); return; }
        if (r.ok && /cancel/i.test(r.estado || '')) { pintar('<h3>Cobro cancelado</h3><p class="mp-s">No se cobró nada.</p><button class="mp-b sec" data-x>Cerrar</button>'); return; }
        esperar(a, id, n + 1);
      }).catch(function () { esperar(a, id, n + 1); });
    }, n < 40 ? 3000 : 7000);
  }
  function listo(a, r) {
    pintar('<div class="mp-ok">✓</div><h3>Pagado</h3><p class="mp-s">' + e(r.medio || 'Mercado Pago') + (r.error ? '' : ' · ya está en la caja') + '</p>' +
      (r.error ? '<p class="mp-err">' + e(r.error) + '</p>' : '') + '<button class="mp-b" data-x>Listo</button>');
    act = null; if (a.fin) { try { a.fin(r); } catch (x) {} }
  }

  // Estado de la cuenta, Point y cobros del día
  function cuenta() {
    pintar('<div class="mp-est"><i></i>Cargando…</div>');
    api({ accion: 'panel_mp_cuenta' }).then(function (r) {
      if (!r.ok) { pintar('<p class="mp-err">' + e(r.error) + '</p><button class="mp-b sec" data-x>Cerrar</button>'); return; }
      MPC.on = NL.on = r.conectado; MPC.point = !!r.point;
      if (!r.conectado) {
        pintar('<h3>Conectar Mercado Pago</h3><p class="mp-s">Cobrá con QR, link de pago o el Point, y cada pago aprobado se carga solo en la caja. La plata va directo a tu cuenta.</p>' +
          (r.url ? '<a class="mp-b" href="' + e(r.url) + '" target="_blank" rel="noopener" id="mp-con">Conectar mi cuenta</a><p class="mp-s">Se abre Mercado Pago para que des el permiso. Después volvé a esta pestaña.</p>'
            : '<p class="mp-err">Falta que Nodelico active la conexión con Mercado Pago. Escribinos y lo dejamos listo.</p>') + '<button class="mp-b sec" data-x>Cerrar</button>');
        var con = C.querySelector('#mp-con'); if (con) con.addEventListener('click', function () { setTimeout(function () { window.addEventListener('focus', function f() { window.removeEventListener('focus', f); cuenta(); }); }, 500); });
        return;
      }
      var h = '<h3>Mercado Pago</h3><p class="mp-s"><span class="mp-dot on" style="display:inline-block;vertical-align:0"></span> Conectado' + (r.prueba ? ' en modo prueba' : '') + '</p>';
      h += '<div style="text-align:left"><b style="font-size:14px">Point (posnet)</b><select id="mp-pt"><option value="">Sin Point</option>' + r.devices.map(function (d) { return '<option value="' + e(d.id) + '"' + (d.id === r.point ? ' selected' : '') + '>' + e(d.id) + (d.modo ? ' · ' + e(d.modo === 'PDV' ? 'integrado' : 'independiente') : '') + '</option>'; }).join('') + '</select>' +
        '<p class="mp-s" id="mp-pt-s" style="margin-top:6px">' + (r.devices.length ? 'Al elegirlo pasa a modo integrado: el monto le aparece solo. Reinicialo una vez después de elegirlo.' : 'No hay ningún Point en tu cuenta. Si tenés uno, vinculalo desde la app de Mercado Pago.') + '</p></div>';
      h += '<div class="mp-l">' + (r.cobros.length ? r.cobros.map(function (c) {
        return '<div><span>' + e(c.hora) + ' · ' + pl(c.total) + '<small>' + e(c.detalle) + (c.medio ? ' · ' + e(c.medio) : '') + (c.notas ? ' · ' + e(c.notas) : '') + '</small></span><span class="mp-chip ' + e(c.estado) + '">' + e(c.estado) + '</span></div>';
      }).join('') : '<p class="mp-s">Todavía no hubo cobros con Mercado Pago hoy.</p>') + '</div>';
      h += '<button class="mp-b sec" data-x>Cerrar</button><button class="mp-b sec" id="mp-des" style="border:0;font-weight:600;color:#A1281A">Desconectar Mercado Pago</button>';
      pintar(h);
      C.querySelector('#mp-pt').onchange = function () {
        var s = C.querySelector('#mp-pt-s'), v = this.value; s.textContent = 'Guardando…';
        api({ accion: 'panel_mp_point', device: v }).then(function (x) { s.textContent = x.ok ? (v ? 'Listo. Reiniciá el Point una vez para que tome el modo integrado.' : 'Listo, sin Point.') : x.error; if (x.ok) MPC.point = !!v; });
      };
      C.querySelector('#mp-des').onclick = function () {
        var b = this; if (b.getAttribute('data-s') !== '1') { b.setAttribute('data-s', '1'); b.textContent = 'Tocá de nuevo para desconectar'; return; }
        b.disabled = true; api({ accion: 'panel_mp_desconectar' }).then(function () { MPC.on = NL.on = false; cerrar(); pintarBarras(); });
      };
    }).catch(function () { pintar('<p class="mp-err">Sin conexión.</p><button class="mp-b sec" data-x>Cerrar</button>'); });
  }
  var BARRAS = [];
  function barra(el) { if (!el) return; BARRAS.push(el); pintarBarra(el); }
  function pintarBarras() { BARRAS = BARRAS.filter(function (b) { return document.body.contains(b); }); BARRAS.forEach(pintarBarra); }
  function pintarBarra(el) {
    el.innerHTML = '<div class="mp-bar"><span class="mp-dot' + (MPC.on ? ' on' : '') + '"></span><b>Mercado Pago<small>' + (MPC.on ? 'Conectado: QR, link' + (MPC.point ? ' y Point' : '') + ' se cargan solos' : 'Conectalo y los cobros con QR, link o Point se cargan solos') + '</small></b><button type="button">' + (MPC.on ? 'Ver' : 'Conectar') + '</button></div>';
    el.querySelector('button').onclick = cuenta;
  }

  // Caja general (Caja_Turnos.gs): botón en Cobrar y en Venta de productos, y barra arriba de la caja.
  function cjBoton(modal, fn) {
    var pie = modal && modal.querySelector('.pie'); if (!pie || modal.querySelector('.mp-btn')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'mp-btn'; b.textContent = 'Cobrar con Mercado Pago';
    pie.parentNode.insertBefore(b, pie.nextSibling); b.onclick = fn;
  }
  function refrescar() { var t = document.querySelector('.tabs button.on'); if (t) t.click(); }
  function cjEnganchar() {
    if (typeof window.CJX !== 'function') return;
    cjBoton(document.getElementById('cj-m-cob'), function () {
      var CJ = window.CJX(), c = CJ && CJ.cob; if (!c || !c.t) return;
      var m = document.getElementById('cj-m-cob'), monto = num((document.getElementById('cj-cob-monto') || {}).value);
      m.classList.remove('on');
      cobrar({ titulo: (c.t.servicio || 'Turno') + (c.t.nombre ? ' · ' + c.t.nombre : ''), datos: { turno: c.t.id, monto: monto }, wa: c.t.wa || c.t.whatsapp || '' }, function () { if (c.fin) { try { c.fin(); } catch (x) {} } refrescar(); });
    });
    cjBoton(document.getElementById('cj-m-venta'), function () {
      var CJ = window.CJX(), cant = (CJ && CJ.cant) || {}, items = Object.keys(cant).filter(function (k) { return cant[k] > 0; }).map(function (k) { return { p: k, n: cant[k] }; });
      if (!items.length) { var er = document.getElementById('cj-v-err'); if (er) er.textContent = 'Elegí al menos un producto.'; return; }
      document.getElementById('cj-m-venta').classList.remove('on');
      cobrar({ titulo: items.map(function (x) { return x.n + ' × ' + x.p; }).join(', '), datos: { items: items } }, function () { Object.keys(cant).forEach(function (k) { cant[k] = 0; }); refrescar(); });
    });
    var cj = document.getElementById('cj-caja');
    if (cj && !document.getElementById('mp-bar-cj')) { var d = document.createElement('div'); d.id = 'mp-bar-cj'; cj.parentNode.insertBefore(d, cj); barra(d); }
  }
  if (!MPC.cancha) { cjEnganchar(); setTimeout(cjEnganchar, 0); setTimeout(cjEnganchar, 1500); }
}
