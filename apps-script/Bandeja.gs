// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Bandeja de mensajes (4/12/2026)
// Todas las charlas de WhatsApp e Instagram del local en el panel, y el dueño contesta a mano desde ahí.
// - Guarda cada mensaje en la pestaña Bot_Mensajes de la planilla del local: lo que escribe el cliente
//   (llega en bot_local), lo que contesta el bot (n8n llama a bot_bandeja después de mandar) y lo que
//   contesta el local desde el panel. Se borran solos a los 35 días (Ley 25.326: datos mínimos).
// - Contestar desde el panel pausa el bot para esa charla 12 h (la misma pausa bp_ de Bot.gs), así no se pisan.
//   "Devolver al bot" la saca.
// - El envío lo hace n8n (workflow Nodelico_Bandeja_Enviar, webhook bandeja-enviar), que tiene las credenciales
//   de Meta. Apps Script deja el mensaje en una cola de 10 min (CacheService) y n8n lo busca con bot_bandeja_tomar
//   usando la clave del bot: por el webhook solo viaja un id al azar.
// - WhatsApp e Instagram solo dejan escribir libre dentro de las 24 h del último mensaje del cliente.
// - Locales de prueba (WhatsApp_ID que empieza con PRUEBA o sin número): no manda nada, lo anota como prueba.
// Ganchos (todos con typeof) en Controles_Bot.gs: cbTrasBot_ (bjTrasBot_), cbSalon_ y cbManejarTurnos_ (bjApi_),
// cbPanelResto_ y cbPanelTurnos_ (bjPanel_). Una vez: correr bjInstalar (limpieza diaria).
// ════════════════════════════════════════════════════════════════════════════

var BJ_HOJA = 'Bot_Mensajes';
var BJ_COLS = ['Fecha', 'Clave', 'Canal', 'De', 'Texto', 'Estado', 'ms'];
var BJ_DIAS = 7;          // la bandeja muestra la última semana
var BJ_GUARDAR_DIAS = 35; // después se borran
var BJ_VENTANA_HS = 24;   // ventana de Meta para escribir sin plantilla
var BJ_PAUSA_HS = 12;
var BJ_WEBHOOK = '/webhook/bandeja-enviar';

function bjHoja_(ss) { return ppHoja_(ss, BJ_HOJA, BJ_COLS, 'Mensajes de WhatsApp e Instagram (bandeja del panel). Se borran solos a los ' + BJ_GUARDAR_DIAS + ' días.'); }
function bjMarcar_(slug) { try { CacheService.getScriptCache().put('bjv_' + slug, String(Date.now()), 21600); } catch (e) {} }
function bjVersion_(slug) { try { return CacheService.getScriptCache().get('bjv_' + slug) || '0'; } catch (e) { return '0'; } }

// Anota un mensaje. de: 'Cliente' | 'Bot' | 'Local'. appendRow es atómico: no hace falta lock.
function bjAnotar_(R, clave, canal, de, texto, estado) {
  texto = String(texto == null ? '' : texto).replace(/\r/g, '').trim().slice(0, 1500);
  if (!R || !clave || !texto) return;
  var sh = bjHoja_(SpreadsheetApp.openById(R.sheet));
  if (sh.getLastRow() < 3) return;
  sh.appendRow([cbAhora_(), "'" + clave, canal === 'instagram' ? 'Instagram' : 'WhatsApp', de, nlSinFormula_(texto), estado || '', Date.now()]);
  bjMarcar_(R.slug);
}

// ── Gancho en cbTrasBot_ (Controles_Bot.gs). Devuelve una respuesta solo para las acciones nuevas. ──
function bjTrasBot_(acc, b, r) {
  if (acc === 'bot_bandeja_tomar') return bjTomar_(b);
  if (acc === 'bot_bandeja') { // n8n: lo que contestó el bot
    var R = botRegistro_(b), pk = botPk_(b);
    if (R && pk && String(b.texto || '').trim()) try { bjAnotar_(R, pk, b.canal, 'Bot', b.texto, b.prueba ? 'Prueba' : ''); } catch (e) { console.log('bjAnotar_ bot: ' + e); }
    return { ok: true };
  }
  if (acc === 'bot_local' && r && r.ok && r.existe) {
    var R2 = botRegistro_(b), pk2 = botPk_(b), t = String(b.texto || '').trim();
    if (R2 && pk2) try { bjAnotar_(R2, pk2, b.canal, 'Cliente', t || '(audio o foto)', ''); } catch (e) { console.log('bjAnotar_ cliente: ' + e); }
  }
  return null;
}

// n8n busca el mensaje en la cola (se usa una sola vez).
function bjTomar_(b) {
  var id = String(b.id || '').replace(/[^\w-]/g, ''); if (!id) return { ok: false, error: 'Falta el id.' };
  var c = CacheService.getScriptCache(), v = c.get('bjq_' + id);
  if (!v) return { ok: false, error: 'Ese mensaje ya salió o venció.' };
  c.remove('bjq_' + id);
  return Object.assign({ ok: true }, JSON.parse(v));
}

// ── Lectura ──
function bjFilas_(ss) {
  var sh = ss.getSheetByName(BJ_HOJA); if (!sh || sh.getLastRow() < 4) return [];
  var n = sh.getLastRow(), desde = Math.max(4, n - 1499), lim = Date.now() - BJ_DIAS * 864e5;
  return sh.getRange(desde, 1, n - desde + 1, BJ_COLS.length).getValues().map(function (f, i) {
    return { i: i, fecha: String(f[0]), clave: String(f[1]).replace(/^'/, ''), canal: String(f[2]), de: String(f[3]), texto: String(f[4]), estado: String(f[5]), ms: +f[6] || cbMs_(f[0]) };
  }).filter(function (m) { return m.clave && m.ms >= lim; });
}
function bjHora_(ms) {
  var d = new Date(ms), dia = Utilities.formatDate(d, NL_TZ, 'dd/MM'), h = Utilities.formatDate(d, NL_TZ, 'HH:mm');
  if (dia === Utilities.formatDate(new Date(), NL_TZ, 'dd/MM')) return h;
  if (dia === Utilities.formatDate(new Date(Date.now() - 864e5), NL_TZ, 'dd/MM')) return 'ayer ' + h;
  return dia + ' ' + h;
}
function bjChats_(ss, slug) {
  var M = bjFilas_(ss), por = {}, orden = [];
  M.forEach(function (m) { if (!por[m.clave]) { por[m.clave] = []; orden.push(m.clave); } por[m.clave].push(m); });
  var act = {}; cbConversaciones_(ss, slug, 200).forEach(function (c) { if (!act[c.clave]) act[c.clave] = c; });
  var ahora = Date.now();
  return orden.map(function (k) {
    var ms = por[k], u = ms[ms.length - 1], a = act[k] || {}, ultCli = 0;
    ms.forEach(function (m) { if (m.de === 'Cliente') ultCli = m.ms; });
    var pausa = botPausa_(slug, k), ig = u.canal === 'Instagram';
    return { clave: k, nombre: a.nombre || '', contacto: a.contacto || (ig ? 'Instagram' : '+' + k), canal: u.canal, ultimo: u.texto.slice(0, 90), de: u.de, ms: u.ms, hora: bjHora_(u.ms),
      pausado: !!pausa, baja: pausa > ahora + 30 * 864e5, hasta: pausa ? cbHoraTxt_(pausa) : '', paso_a_persona: a.atendio === 'Pasó a una persona',
      ventana: !!ultCli && ahora - ultCli < BJ_VENTANA_HS * 3600e3, espera: u.de === 'Cliente' && (!!pausa || a.atendio === 'Pasó a una persona'), _i: u.i };
  }).sort(function (x, y) { return y.ms - x.ms || y._i - x._i; });
}

// ── API del panel (ops bandeja_*). Sin lock de script: no traba al bot mientras sale un mensaje. ──
function bjApi_(ss, slug, b) {
  var op = String(b.op || '');
  if (op === 'bandeja_lista') {
    var v = bjVersion_(slug);
    if (b.version && String(b.version) === v && v !== '0') return { ok: true, igual: true, version: v };
    var reg = (botLocales_() || []).filter(function (x) { return x.slug === slug; })[0] || {};
    var chats = bjChats_(ss, slug);
    return { ok: true, version: v, chats: chats, esperan: chats.filter(function (c) { return c.espera; }).length,
      prueba: !reg.wa_id || /^prueba/i.test(reg.wa_id), tiene_ig: !!reg.ig_id };
  }
  if (op === 'bandeja_chat') {
    var k = String(b.clave || '').replace(/\D/g, ''); if (!k) return { ok: false, error: 'Falta la charla.' };
    var msgs = bjFilas_(ss).filter(function (m) { return m.clave === k; }).slice(-150).map(function (m) { return { de: m.de, texto: m.texto, hora: bjHora_(m.ms), ms: m.ms, estado: m.estado }; });
    var c = bjChats_(ss, slug).filter(function (x) { return x.clave === k; })[0] || null;
    return { ok: true, chat: c, mensajes: msgs };
  }
  if (op === 'bandeja_enviar') return bjEnviar_(ss, slug, b);
  if (op === 'bandeja_tomar' || op === 'bandeja_soltar') {
    var k2 = String(b.clave || '').replace(/\D/g, ''); if (!k2) return { ok: false, error: 'Falta la charla.' };
    if (op === 'bandeja_soltar') { if (botPausa_(slug, k2) > Date.now() + 30 * 864e5) return { ok: false, error: 'Esta persona pidió la baja: el bot no le escribe.' }; botPausa_(slug, k2, 0); }
    else botPausa_(slug, k2, BJ_PAUSA_HS);
    bjMarcar_(slug); return { ok: true };
  }
  return { ok: false, error: 'Acción no válida.' };
}

function bjEnviar_(ss, slug, b) {
  var k = String(b.clave || '').replace(/\D/g, ''), texto = String(b.texto || '').replace(/\r/g, '').trim();
  if (!k) return { ok: false, error: 'Falta la charla.' };
  if (!texto) return { ok: false, error: 'Escribí algo.' };
  if (texto.length > 1500) return { ok: false, error: 'Es muy largo (máximo 1500 letras).' };
  var R = botRegistro_({ slug: slug }); if (!R) return { ok: false, error: 'No encontramos este local.' };
  var msgs = bjFilas_(ss).filter(function (m) { return m.clave === k; });
  if (!msgs.length) return { ok: false, error: 'No encontramos esa charla de esta semana.' };
  var ig = msgs[msgs.length - 1].canal === 'Instagram', ultCli = 0;
  msgs.forEach(function (m) { if (m.de === 'Cliente') ultCli = m.ms; });
  if (!ultCli || Date.now() - ultCli >= BJ_VENTANA_HS * 3600e3)
    return { ok: false, ventana: true, error: (ig ? 'Instagram' : 'WhatsApp') + ' solo deja contestar dentro de las 24 h del último mensaje del cliente. Cuando te vuelva a escribir, le podés contestar desde acá.' };
  if (botPausa_(slug, k) > Date.now() + 30 * 864e5) return { ok: false, error: 'Esta persona pidió la baja: no se le puede escribir.' };
  // El bot se calla con esta charla mientras contesta una persona (sin acortar una pausa más larga).
  if (botPausa_(slug, k) < Date.now() + BJ_PAUSA_HS * 3600e3) botPausa_(slug, k, BJ_PAUSA_HS);
  try { cbAnotar_({ slug: slug, canal: ig ? 'instagram' : 'whatsapp', ig_usuario: ig ? k.slice(1) : '', whatsapp: ig ? '' : k }, { slug: slug }, 'persona', true); } catch (e) { console.log('bj persona: ' + e); }
  var canal = ig ? 'instagram' : 'whatsapp', destino = ig ? R.ig_id : R.wa_id;
  if (!destino || /^prueba/i.test(destino)) {
    bjAnotar_(R, k, canal, 'Local', texto, 'Prueba (no se envió)');
    return { ok: true, prueba: true };
  }
  var id = Utilities.getUuid();
  CacheService.getScriptCache().put('bjq_' + id, JSON.stringify({ canal: canal, wa_id: ig ? 'ig:' + R.ig_id : R.wa_id, from: ig ? 'ig' + k.slice(1) : k, texto: texto, slug: slug }), 600);
  var res = { ok: false, error: '' };
  try {
    var x = UrlFetchApp.fetch(CB_N8N + BJ_WEBHOOK, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ id: id }), muteHttpExceptions: true });
    try { res = JSON.parse(x.getContentText()); } catch (e) { res = { ok: false, error: 'El servidor respondió ' + x.getResponseCode() }; }
  } catch (e) { res = { ok: false, error: 'No se pudo conectar con el servidor de mensajes.' }; }
  CacheService.getScriptCache().remove('bjq_' + id);
  if (!res.ok) {
    bjAnotar_(R, k, canal, 'Local', texto, 'No salió');
    return { ok: false, error: 'No salió: ' + String(res.error || 'error desconocido').slice(0, 160) };
  }
  bjAnotar_(R, k, canal, 'Local', texto, 'Enviado');
  return { ok: true };
}

// ── Limpieza diaria (borra mensajes de más de 35 días) ──
function bjLimpiar_(ss) {
  var sh = ss.getSheetByName(BJ_HOJA); if (!sh || sh.getLastRow() < 4) return 0;
  var n = sh.getLastRow(), v = sh.getRange(4, 7, n - 3, 1).getValues(), lim = Date.now() - BJ_GUARDAR_DIAS * 864e5, k = 0;
  while (k < v.length && (+v[k][0] || 0) < lim) k++;
  if (k) sh.deleteRows(4, k);
  return k;
}
function bjLimpiarTodo() {
  var L = nlLocales_(), log = [];
  Object.keys(L).forEach(function (s) { try { var k = bjLimpiar_(SpreadsheetApp.openById(L[s].sheet)); if (k) log.push(s + ': ' + k); } catch (e) { log.push(s + ': ' + e); } });
  console.log(log.join('\n') || 'nada para borrar');
}
function bjInstalar() {
  if (ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }).indexOf('bjLimpiarTodo') < 0)
    ScriptApp.newTrigger('bjLimpiarTodo').timeBased().everyDays(1).atHour(5).inTimezone(NL_TZ).create();
  console.log('Limpieza diaria lista.');
}

// ── Panel ──
var BJ_CSS = '.bj-velo{position:fixed;inset:0;background:rgba(20,18,16,.45);z-index:70;display:none;align-items:stretch;justify-content:center}.bj-velo.on{display:flex}' +
  '@media(min-width:900px){.bj-velo{padding:28px}}' +
  '.bj-app{background:var(--card,#fff);color:var(--ink,#2B2622);width:100%;max-width:1080px;display:grid;grid-template-columns:minmax(0,1fr);overflow:hidden;font-family:inherit;box-shadow:0 30px 80px -30px rgba(0,0,0,.45)}' +
  '@media(min-width:900px){.bj-app{grid-template-columns:340px minmax(0,1fr);border-radius:20px}}' +
  '.bj-lista{display:flex;flex-direction:column;min-height:0;min-width:0;border-right:1px solid var(--line,#E6DCCF)}' +
  '.bj-cab{display:flex;align-items:center;gap:10px;padding:16px 16px 10px}.bj-cab h3{margin:0;font-size:19px;flex:1;letter-spacing:-.01em}.bj-x{background:none;border:0;font-size:26px;line-height:1;color:var(--mut,#8A7F75);cursor:pointer;padding:2px 8px}' +
  '.bj-filtros{display:flex;gap:6px;padding:0 16px 10px}.bj-filtros button{border:1px solid var(--line,#E6DCCF);background:transparent;color:inherit;border-radius:99px;padding:6px 12px;font-weight:600;font-size:12.5px;line-height:1;font-family:inherit;cursor:pointer}.bj-filtros button.on{background:var(--ink,#2B2622);color:#fff;border-color:var(--ink,#2B2622)}' +
  '.bj-items{overflow:auto;flex:1;min-height:0}.bj-it{display:flex;gap:11px;align-items:flex-start;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;font-family:inherit;padding:12px 16px;cursor:pointer;border-top:1px solid var(--line,#E6DCCF)}.bj-it:hover{background:rgba(0,0,0,.025)}.bj-it.on{background:rgba(0,0,0,.045)}' +
  '.bj-av{width:40px;height:40px;border-radius:50%;flex:none;display:grid;place-items:center;font-weight:700;font-size:15px;line-height:1;font-family:inherit;color:#fff;background:#6E7F73;position:relative}.bj-av.ig{background:linear-gradient(135deg,#B4527A,#D9864E)}.bj-av i{position:absolute;right:-2px;bottom:-2px;width:16px;height:16px;border-radius:50%;background:var(--card,#fff);display:grid;place-items:center}.bj-av i svg{width:11px;height:11px}' +
  '.bj-it .bj-t{flex:1;min-width:0}.bj-it .l1{display:flex;gap:8px;align-items:baseline}.bj-it .l1 b{flex:1;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bj-it .l1 span{font-size:12px;color:var(--mut,#8A7F75);flex:none}' +
  '.bj-it .l2{display:block;font-size:13px;color:var(--mut,#8A7F75);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}.bj-it.nuevo .l2{color:var(--ink,#2B2622);font-weight:600}' +
  '.bj-chip{display:inline-block;font-size:10.5px;font-weight:700;border-radius:99px;padding:2px 7px;margin-top:5px;background:#E8F3EC;color:#1E6B3A}.bj-chip.yo{background:#EAE6F7;color:#4B3B8F}.bj-chip.es{background:#FDEBD8;color:#9A3412}' +
  '.bj-pun{width:9px;height:9px;border-radius:50%;background:#C2410C;flex:none;margin-top:6px}' +
  '.bj-charla{display:none;flex-direction:column;min-height:0;background:var(--bg,#FBF7F1)}.bj-app.ver .bj-charla{display:flex}.bj-app.ver .bj-lista{display:none}' +
  '@media(min-width:900px){.bj-charla{display:flex}.bj-app.ver .bj-lista{display:flex}}' +
  '.bj-ch-cab{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--card,#fff);border-bottom:1px solid var(--line,#E6DCCF)}.bj-ch-cab .bj-t{flex:1;min-width:0}.bj-ch-cab b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bj-ch-cab small{color:var(--mut,#8A7F75);font-size:12.5px}' +
  '.bj-atras{background:none;border:0;font-size:22px;padding:2px 6px;cursor:pointer;color:inherit}@media(min-width:900px){.bj-atras{display:none}}' +
  '.bj-estado{display:flex;align-items:center;gap:10px;padding:9px 14px;font-size:13px;background:#F1F7F3;color:#1E4D30;border-bottom:1px solid var(--line,#E6DCCF)}.bj-estado.yo{background:#F2EFFA;color:#3D3175}.bj-estado span{flex:1}' +
  '.bj-b{border:1px solid var(--line,#E6DCCF);background:var(--card,#fff);color:inherit;border-radius:10px;padding:8px 12px;font-weight:600;font-size:13px;line-height:1.1;font-family:inherit;cursor:pointer;white-space:nowrap}.bj-b.p{background:var(--ink,#2B2622);color:#fff;border-color:var(--ink,#2B2622)}.bj-b:disabled{opacity:.5;cursor:default}' +
  '.bj-msgs{flex:1;overflow:auto;padding:16px 14px;display:flex;flex-direction:column;gap:6px;min-height:0}' +
  '.bj-dia{align-self:center;font-size:11.5px;color:var(--mut,#8A7F75);background:var(--card,#fff);border:1px solid var(--line,#E6DCCF);border-radius:99px;padding:3px 10px;margin:8px 0 4px}' +
  '.bj-m{max-width:78%;padding:8px 11px 6px;border-radius:14px;font-size:14px;line-height:1.42;white-space:pre-wrap;word-wrap:break-word;box-shadow:0 1px 0 rgba(0,0,0,.05)}' +
  '.bj-m.cli{align-self:flex-start;background:var(--card,#fff);border:1px solid var(--line,#E6DCCF);border-top-left-radius:5px}' +
  '.bj-m.bot{align-self:flex-end;background:#E9F2EC;border-top-right-radius:5px}.bj-m.loc{align-self:flex-end;background:var(--ink,#2B2622);color:#fff;border-top-right-radius:5px}' +
  '.bj-m .pie{display:block;text-align:right;font-size:10.5px;opacity:.62;margin-top:3px}.bj-m.err{outline:2px solid #E7A39A}' +
  '.bj-escribir{display:flex;gap:8px;align-items:flex-end;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--card,#fff);border-top:1px solid var(--line,#E6DCCF)}' +
  '.bj-escribir textarea{flex:1;min-width:0;resize:none;border:1px solid var(--line,#E6DCCF);border-radius:14px;padding:10px 12px;font-size:15px;line-height:1.35;font-family:inherit;max-height:140px;background:var(--bg,#FBF7F1);color:inherit}' +
  '.bj-env{width:44px;height:44px;border-radius:50%;border:0;background:var(--ink,#2B2622);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none}.bj-env:disabled{opacity:.4}.bj-env svg{width:19px;height:19px}' +
  '.bj-nota{padding:10px 14px;font-size:12.5px;color:var(--mut,#8A7F75);background:var(--card,#fff);border-top:1px solid var(--line,#E6DCCF)}.bj-nota.err{color:#B42318}' +
  '.bj-vacio{flex:1;display:grid;place-items:center;text-align:center;color:var(--mut,#8A7F75);padding:30px;font-size:14px;line-height:1.5}' +
  '.bj-badge{display:inline-grid;place-items:center;min-width:18px;height:18px;border-radius:99px;background:#C2410C;color:#fff;font-weight:700;font-size:11px;line-height:1;font-family:inherit;padding:0 5px;margin-left:6px}.bj-badge:empty{display:none}';

function bjCliente_() {
  var ACC = window.CB_ACC, V = document.createElement('div'), CH = [], VER = '', SEL = '', FIL = 'todas', TIMER = null, MSGS = null, INFO = {}, ENV = false;
  var VISTO = {}; try { VISTO = JSON.parse(localStorage.getItem('bj_visto') || '{}'); } catch (x) {}
  var IC_WA = '<svg viewBox="0 0 24 24"><path fill="#25A55F" d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.8 4.9-1.3A10 10 0 1 0 12 2z"/></svg>';
  var IC_IG = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="#C0507A" stroke-width="2.6"/><circle cx="12" cy="12" r="4" fill="none" stroke="#C0507A" stroke-width="2.6"/></svg>';
  V.className = 'bj-velo';
  V.innerHTML = '<div class="bj-app" role="dialog" aria-modal="true" aria-label="Mensajes"><section class="bj-lista"><div class="bj-cab"><h3>Mensajes</h3><button class="bj-x" aria-label="Cerrar">×</button></div>' +
    '<div class="bj-filtros"><button data-f="todas" class="on">Todas</button><button data-f="espera">Te esperan</button><button data-f="yo">Atendés vos</button></div><div class="bj-items"></div></section>' +
    '<section class="bj-charla"><div class="bj-vacio">Elegí una charla para leerla y contestar.</div></section></div>';
  document.body.appendChild(V);
  var $it = V.querySelector('.bj-items'), $ch = V.querySelector('.bj-charla'), $app = V.querySelector('.bj-app');
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function llamar(o) { o.accion = ACC; return window.api(o); }
  function ini(c) { var n = String(c.nombre || '').trim(); if (n) return n.split(/\s+/).slice(0, 2).map(function (p) { return p[0]; }).join('').toUpperCase(); return c.canal === 'Instagram' ? 'IG' : '#'; }
  function nombre(c) { return c.nombre || c.contacto || 'Sin nombre'; }
  function cerrar() { V.classList.remove('on'); clearInterval(TIMER); TIMER = setInterval(badge, 45000); }
  V.querySelector('.bj-x').onclick = cerrar;
  V.addEventListener('click', function (ev) { if (ev.target === V) cerrar(); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && V.classList.contains('on')) cerrar(); });
  V.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { FIL = b.getAttribute('data-f'); V.querySelectorAll('[data-f]').forEach(function (x) { x.classList.toggle('on', x === b); }); lista(); }; });
  function nuevo(c) { return c.de === 'Cliente' && (VISTO[c.clave] || 0) < c.ms; }
  function contar() {
    var n = CH.filter(function (c) { return c.espera || (nuevo(c) && c.pausado); }).length;
    document.querySelectorAll('.bj-badge').forEach(function (b) { b.textContent = n ? String(n) : ''; });
  }
  function badge() { return llamar({ op: 'bandeja_lista', version: VER }).then(function (r) { if (r.ok && !r.igual) { CH = r.chats || []; VER = r.version; INFO = r; } contar(); return r; }).catch(function () {}); }
  function lista() {
    var l = CH.filter(function (c) { return FIL === 'todas' || (FIL === 'espera' ? (c.espera || (nuevo(c) && c.pausado)) : c.pausado && !c.baja); });
    $it.innerHTML = l.length ? l.map(function (c) {
      var chip = c.baja ? '<span class="bj-chip es">Pidió la baja</span>' : c.espera ? '<span class="bj-chip es">Te espera</span>' : c.pausado ? '<span class="bj-chip yo">Atendés vos</span>' : '<span class="bj-chip">Contesta el bot</span>';
      var quien = c.de === 'Bot' ? 'Bot: ' : c.de === 'Local' ? 'Vos: ' : '';
      return '<button class="bj-it' + (c.clave === SEL ? ' on' : '') + (nuevo(c) ? ' nuevo' : '') + '" data-k="' + e(c.clave) + '"><span class="bj-av' + (c.canal === 'Instagram' ? ' ig' : '') + '">' + e(ini(c)) + '<i>' + (c.canal === 'Instagram' ? IC_IG : IC_WA) + '</i></span>' +
        '<span class="bj-t"><span class="l1"><b>' + e(nombre(c)) + '</b><span>' + e(c.hora) + '</span></span><span class="l2">' + e(quien + c.ultimo) + '</span>' + chip + '</span>' + (nuevo(c) ? '<span class="bj-pun" aria-label="Sin leer"></span>' : '') + '</button>';
    }).join('') : '<div class="bj-vacio">' + (FIL === 'todas' ? 'Todavía no hay mensajes esta semana. Cuando alguien escriba por WhatsApp o Instagram, aparece acá.' : 'Nada por acá.') + '</div>';
    $it.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { abrir(b.getAttribute('data-k')); }; });
    contar();
  }
  function refrescar() {
    return llamar({ op: 'bandeja_lista', version: VER }).then(function (r) {
      if (!r.ok) { $it.innerHTML = '<div class="bj-vacio">' + e(r.error || 'No se pudo cargar.') + '</div>'; return; }
      if (r.igual) return; CH = r.chats || []; VER = r.version; INFO = r; lista(); if (SEL) charla(true);
    }).catch(function () {});
  }
  function abrir(k) { SEL = k; MSGS = null; $app.classList.add('ver'); lista(); charla(); }
  function dibujarCharla(r) {
    var c = r.chat || CH.filter(function (x) { return x.clave === SEL; })[0] || { clave: SEL };
    var ms = r.mensajes || [], h = '', dia = '';
    if (ms.length) { VISTO[SEL] = ms[ms.length - 1].ms; try { localStorage.setItem('bj_visto', JSON.stringify(VISTO)); } catch (x) {} }
    ms.forEach(function (m) {
      var d = /^\d{2}:\d{2}$/.test(m.hora) ? 'Hoy' : m.hora.replace(/\s?\d{2}:\d{2}$/, ''); d = d === 'ayer' ? 'Ayer' : d;
      if (d !== dia) { dia = d; h += '<div class="bj-dia">' + e(d) + '</div>'; }
      var cls = m.de === 'Cliente' ? 'cli' : m.de === 'Bot' ? 'bot' : 'loc', err = /no sali/i.test(m.estado);
      h += '<div class="bj-m ' + cls + (err ? ' err' : '') + '">' + e(m.texto) + '<span class="pie">' + (m.de === 'Bot' ? 'Bot · ' : m.de === 'Local' ? 'Vos · ' : '') + e(m.hora.slice(-5)) + (err ? ' · no salió' : /prueba/i.test(m.estado) && m.de === 'Local' ? ' · prueba' : m.de === 'Local' ? ' ✓' : '') + '</span></div>';
    });
    var est = c.baja ? '<div class="bj-estado yo"><span>Pidió la baja: el bot no le escribe más.</span></div>' :
      c.pausado ? '<div class="bj-estado yo"><span>Atendés vos: el bot no le contesta ' + e(c.hasta) + '.</span><button class="bj-b" data-o="bandeja_soltar">Devolver al bot</button></div>' :
      '<div class="bj-estado"><span>Contesta el bot. Si le escribís vos, el bot se calla 12 horas con esta charla.</span><button class="bj-b" data-o="bandeja_tomar">Atender yo</button></div>';
    var pie = c.baja ? '' : !c.ventana ? '<div class="bj-nota">' + (c.canal === 'Instagram' ? 'Instagram' : 'WhatsApp') + ' solo deja contestar dentro de las 24 h de su último mensaje. Cuando vuelva a escribir, le contestás desde acá.</div>' :
      '<div class="bj-escribir"><textarea rows="1" placeholder="Escribí tu respuesta…" aria-label="Respuesta"></textarea><button class="bj-env" aria-label="Enviar"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg></button></div>' +
        (INFO.prueba ? '<div class="bj-nota">Local de prueba: lo que escribas queda anotado pero no se manda a nadie.</div>' : '');
    var borrador = ''; var ta0 = $ch.querySelector('textarea'); if (ta0) borrador = ta0.value;
    $ch.innerHTML = '<div class="bj-ch-cab"><button class="bj-atras" aria-label="Volver">‹</button><span class="bj-av' + (c.canal === 'Instagram' ? ' ig' : '') + '">' + e(ini(c)) + '</span><div class="bj-t"><b>' + e(nombre(c)) + '</b><small>' + e(c.canal || '') + (c.contacto && c.nombre && c.contacto !== c.canal ? ' · ' + e(c.contacto) : '') + '</small></div></div>' +
      est + '<div class="bj-msgs">' + (h || '<div class="bj-vacio">Sin mensajes.</div>') + '</div>' + pie + '<div class="bj-nota err" role="status" hidden></div>';
    var $m = $ch.querySelector('.bj-msgs'); $m.scrollTop = $m.scrollHeight;
    $ch.querySelector('.bj-atras').onclick = function () { $app.classList.remove('ver'); SEL = ''; lista(); };
    $ch.querySelectorAll('[data-o]').forEach(function (b) { b.onclick = function () { b.disabled = true; llamar({ op: b.getAttribute('data-o'), clave: SEL }).then(function (x) { if (!x.ok) { nota(x.error); b.disabled = false; return; } VER = ''; refrescar().then(function () { charla(true); }); }); }; });
    var ta = $ch.querySelector('textarea'), env = $ch.querySelector('.bj-env');
    if (ta) {
      ta.value = borrador;
      var alto = function () { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }; alto();
      ta.oninput = alto;
      ta.onkeydown = function (ev) { if (ev.key === 'Enter' && !ev.shiftKey && window.matchMedia('(min-width:900px)').matches) { ev.preventDefault(); mandar(); } };
      env.onclick = mandar;
      if (borrador) ta.focus();
    }
    function mandar() {
      var t = ta.value.trim(); if (!t || ENV) return; ENV = true; env.disabled = true;
      var $m = $ch.querySelector('.bj-msgs'), yo = document.createElement('div'); // se ve al instante; después llega la confirmación
      yo.className = 'bj-m loc'; yo.innerHTML = e(t) + '<span class="pie">Vos · enviando…</span>'; $m.appendChild(yo); $m.scrollTop = $m.scrollHeight;
      ta.value = ''; ta.style.height = 'auto';
      llamar({ op: 'bandeja_enviar', clave: SEL, texto: t }).then(function (x) {
        ENV = false; env.disabled = false;
        if (!x.ok) { yo.remove(); ta.value = t; nota(x.error || 'No salió.'); VER = ''; refrescar(); return; }
        ta.value = ''; VER = ''; refrescar().then(function () { charla(true); });
      }).catch(function () { ENV = false; env.disabled = false; yo.remove(); ta.value = t; nota('Sin conexión. Probá de nuevo.'); });
    }
  }
  function nota(t) { var n = $ch.querySelector('.bj-nota.err'); if (n) { n.textContent = t; n.hidden = false; } }
  function charla(silencio) {
    var k = SEL; if (!k) return;
    if (!silencio) $ch.innerHTML = '<div class="bj-vacio">Cargando…</div>';
    return llamar({ op: 'bandeja_chat', clave: k }).then(function (r) {
      if (k !== SEL) return;
      if (!r.ok) { $ch.innerHTML = '<div class="bj-vacio">' + e(r.error) + '</div>'; return; }
      var firma = JSON.stringify([r.mensajes.length, r.mensajes.length && r.mensajes[r.mensajes.length - 1].ms, r.chat && [r.chat.pausado, r.chat.hasta, r.chat.ventana]]);
      if (silencio && firma === MSGS) return; MSGS = firma; dibujarCharla(r); lista();
    }).catch(function () { if (!silencio) $ch.innerHTML = '<div class="bj-vacio">Sin conexión. Probá de nuevo.</div>'; });
  }
  window.bjAbrir = function (k) {
    V.classList.add('on'); if (!k) { $app.classList.remove('ver'); }
    $it.innerHTML = CH.length ? $it.innerHTML : '<div class="bj-vacio">Cargando…</div>';
    VER = ''; refrescar().then(function () { if (k) abrir(String(k)); });
    clearInterval(TIMER); TIMER = setInterval(function () { if (!document.hidden) refrescar(); }, 10000);
  };
  setTimeout(badge, 1500); TIMER = setInterval(function () { if (!document.hidden) badge(); }, 45000);
}

// Lo inyectan cbPanelResto_ y cbPanelTurnos_ (Controles_Bot.gs), después del código de los controles del bot.
// donde: 'resto' (botón en el menú lateral, dueño y encargado) o 'turnos' (barra de arriba, no profesionales).
function bjPanel_(donde) {
  var boton = donde === 'resto'
    ? 'var nav=document.querySelector("#side nav")||document.querySelector("nav");if(nav){var b=document.createElement("button");b.setAttribute("data-bj-abrir","1");' +
      'b.innerHTML=\'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/></svg><span>Mensajes</span><span class="bj-badge"></span>\';' +
      'b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();var s=document.getElementById("side"),v=document.getElementById("velo");if(s)s.classList.remove("abierta");if(v)v.classList.remove("on");window.bjAbrir()};' +
      'var cb=nav.querySelector("[data-cb-abrir]")||nav.querySelector(\'[data-t="ajustes"]\');cb?nav.insertBefore(b,cb):nav.appendChild(b)}'
    : 'var nav=document.querySelector(".nav");if(nav){var a=document.createElement("button");a.type="button";a.className="tm-btn bj-abrir";a.innerHTML=\'Mensajes<span class="bj-badge"></span>\';a.onclick=function(){window.bjAbrir()};var cb=nav.querySelector(".cb-abrir");cb?nav.insertBefore(a,cb):nav.appendChild(a)}';
  var rol = donde === 'resto' ? 'var R=window.PP_ROL||{rol:"Dueño"};if(R.rol!=="Dueño"&&R.rol!=="Encargado")return;' : '';
  return '<style>' + BJ_CSS + '</style><script>(function(){if(window.bjAbrir)return;' + rol + '(' + bjCliente_.toString() + ')();' + boton + '})();</script>';
}
