// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Controles del bot y reportes (3/12/2026)
// 1. Pausar y retomar el bot desde el panel: todo el local o una conversación.
// 2. Velocidad de respuesta desde el panel (Pausa humana / Inmediata; misma fila bot_respuesta de Bot.gs).
// 3. Registro de conversaciones (pestaña Bot_Actividad de cada local): de acá salen las conversaciones
//    recientes del panel y los números del reporte. Solo datos reales; los contactos se borran a los 35 días.
// 4. Reporte del mes para el dueño: en el panel y por mail el día 1 (respeta RESUMEN_MODO).
// 5. Vigilancia: si el bot (n8n) deja de responder, mail a la cuenta Nodelico. Las alertas por Telegram
//    salen de n8n (workflow Nodelico_Alertas_Bot, que llama a bot_salud).
// 6. Botón Cancelar pedido en el panel de restaurantes (usa salon_estado → Cancelado, que ya existía).
// Ganchos (todos con typeof): Bot.gs botInterceptar_ (cbTrasBot_), Turnos_Local tuManejar_ (cbManejarTurnos_)
// y panel (cbPanelTurnos_), Pagina_Local panel de restaurantes (cbPanelResto_). Acción salon_bot en EX_ACCIONES.
// ════════════════════════════════════════════════════════════════════════════

var CB_COLS = ['Inicio', 'Último mensaje', 'Cliente', 'Contacto', 'Canal', 'Mensajes', 'Atendió', 'Clave'];
var CB_HOJA = 'Bot_Actividad';
var CB_CHARLA_HS = 4;          // más de 4 h sin mensajes = conversación nueva (igual que el saludo del bot)
var CB_GUARDAR_DIAS = 35;      // después se borran nombre y contacto (Ley 25.326: datos mínimos)
var CB_SIEMPRE = 8.64e15;      // pausa del local "hasta que la vuelvas a prender"
var CB_N8N = 'https://cinnamon-mastodon.pikapod.net';
var CB_ATENDIO = { bot: 'El bot', pausa: 'En pausa', apagado: 'Bot apagado', persona: 'Pasó a una persona' };

// ── Utilidades ──
function cbAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function cbMs_(v) { // 'dd/MM/yyyy HH:mm' (o Date) → ms
  if (v instanceof Date) return v.getTime();
  var m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/); if (!m) return 0;
  return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0) + 3, +(m[5] || 0)); // Argentina = UTC-3 todo el año
}
function cbMes_(v) { // → 'yyyy-MM'
  if (v instanceof Date) return Utilities.formatDate(v, NL_TZ, 'yyyy-MM');
  var s = String(v || ''), m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + '-' + ('0' + m[2]).slice(-2);
  m = s.match(/^(\d{4})-(\d{2})/); return m ? m[1] + '-' + m[2] : '';
}
function cbHoraTxt_(ms) {
  if (!ms) return '';
  if (ms >= CB_SIEMPRE) return 'hasta que lo vuelvas a prender';
  var hoy = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM'), d = Utilities.formatDate(new Date(ms), NL_TZ, 'dd/MM');
  return 'hasta ' + (d === hoy ? 'hoy' : 'el ' + d) + ' a las ' + Utilities.formatDate(new Date(ms), NL_TZ, 'HH:mm');
}
function cbCuando_(txt) { // '03/12/2026 15:08' → 'hoy 15:08' / 'ayer 21:40' / '01/12 10:05'
  var ms = cbMs_(txt); if (!ms) return String(txt || '');
  var d = Utilities.formatDate(new Date(ms), NL_TZ, 'dd/MM'), h = Utilities.formatDate(new Date(ms), NL_TZ, 'HH:mm');
  if (d === Utilities.formatDate(new Date(), NL_TZ, 'dd/MM')) return 'hoy ' + h;
  if (d === Utilities.formatDate(new Date(Date.now() - 864e5), NL_TZ, 'dd/MM')) return 'ayer ' + h;
  return d + ' ' + h;
}
function cbEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function cbNum_(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : 0; }
function cbMesNombre_(mes) {
  var M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var p = String(mes).split('-'); return M[(+p[1] || 1) - 1] + ' ' + p[0];
}
function cbMesAntes_(mes) { var p = mes.split('-'), y = +p[0], m = +p[1] - 1; if (!m) { m = 12; y--; } return y + '-' + ('0' + m).slice(-2); }

// ── 1. Pausa de todo el local (Script Property bpl_<slug>; la de cada chat es bp_<slug>_<número> de Bot.gs) ──
function cbPausaLocal_(slug, hasta) {
  var p = PropertiesService.getScriptProperties(), k = 'bpl_' + slug;
  if (hasta === undefined) { var v = +p.getProperty(k) || 0; if (v && v <= Date.now()) { p.deleteProperty(k); return 0; } return v; }
  if (!hasta) { p.deleteProperty(k); return 0; }
  p.setProperty(k, String(hasta)); return hasta;
}

// ── Gancho en botInterceptar_ (Bot.gs): después de cada acción del bot ──
function cbTrasBot_(acc, b, r) {
  if (acc === 'bot_salud') return cbSalud_();
  if (typeof bjTrasBot_ === 'function') { var rb = null; try { rb = bjTrasBot_(acc, b, r); } catch (x) { console.log('bjTrasBot_: ' + x); } if (rb) return rb; } // Bandeja.gs
  if (!r || !r.ok) return r;
  if (acc === 'bot_local' && r.existe) {
    var pl = cbPausaLocal_(r.slug);
    if (pl && !r.pausado && !r.aviso) r = { ok: true, existe: true, slug: r.slug, rubro: r.rubro, activo: r.activo, pausado: true, pausa_local: true,
      pausado_hasta: pl >= CB_SIEMPRE ? 'que el local lo vuelva a prender' : Utilities.formatDate(new Date(pl), NL_TZ, 'dd/MM HH:mm'), canal: r.canal, aviso: '', respuesta: r.respuesta };
    try { cbAnotar_(b, r, !r.activo ? 'apagado' : r.pausado ? 'pausa' : 'bot'); } catch (e) { console.log('cbAnotar_: ' + e); }
    return r;
  }
  if (acc === 'bot_derivar') { try { cbAnotar_(b, { slug: (botRegistro_(b) || {}).slug }, 'persona', true); } catch (e) { console.log('cbAnotar_ derivar: ' + e); } }
  if (acc === 'bot_pedido' && r.id) { // marca de dónde vino el pedido (para el reporte)
    try { var R = botRegistro_(b), ss = SpreadsheetApp.openById(R.sheet); ppCols_(ss.getSheetByName('Pedidos'), ['Origen']); nlActualizar_(ss, 'Pedidos', 'ID', { ID: r.id, Origen: botOrigen_(b) }, false); } catch (e) { console.log('Origen pedido: ' + e); }
  }
  return r;
}

// ── 3. Registro de conversaciones ──
function cbHoja_(ss) { return ppHoja_(ss, CB_HOJA, CB_COLS, 'Conversaciones con el bot (WhatsApp e Instagram). La completa el bot; nombre y contacto se borran a los ' + CB_GUARDAR_DIAS + ' días.'); }
function cbAnotar_(b, r, estado, soloMarcar) {
  var R = botRegistro_(b) || (r.slug && botRegistro_({ slug: r.slug })); if (!R) return;
  var pk = botPk_(b); if (!pk) return;
  var ig = b.canal === 'instagram', ahora = Date.now(), txt = cbAhora_();
  var nombre = String(b.nombre || '').replace(/[<>=]/g, '').trim().slice(0, 40);
  botLock_(function () {
    var ss = SpreadsheetApp.openById(R.sheet), sh = cbHoja_(ss), n = sh.getLastRow(), desde = Math.max(4, n - 199), filas = n >= 4 ? sh.getRange(desde, 1, n - desde + 1, CB_COLS.length).getDisplayValues() : [];
    for (var i = filas.length - 1; i >= 0; i--) {
      if (String(filas[i][7]).replace(/^'/, '') !== pk) continue;
      if (ahora - cbMs_(filas[i][1]) > CB_CHARLA_HS * 3600e3 && !soloMarcar) break;
      var fila = desde + i;
      if (soloMarcar) { sh.getRange(fila, 7).setValue(CB_ATENDIO[estado]); return; }
      sh.getRange(fila, 2, 1, 1).setValue(txt);
      if (nombre && !filas[i][2]) sh.getRange(fila, 3).setValue(nombre);
      sh.getRange(fila, 6).setValue((+filas[i][5] || 0) + 1);
      if (filas[i][6] !== CB_ATENDIO.persona || estado !== 'bot') sh.getRange(fila, 7).setValue(CB_ATENDIO[estado]);
      return;
    }
    if (soloMarcar) return;
    var contacto = ig ? 'Instagram' + (b.whatsapp ? ' · +' + botTel_(b.whatsapp) : '') : '+' + botTel_(b.whatsapp);
    sh.getRange(n + 1 < 4 ? 4 : n + 1, 1, 1, CB_COLS.length).setValues([[txt, txt, nlSinFormula_(nombre), contacto, ig ? 'Instagram' : 'WhatsApp', 1, CB_ATENDIO[estado], "'" + pk]]);
  });
}
// Borra nombre y contacto de las conversaciones viejas (los números del reporte quedan).
function cbOlvidar_(ss) {
  var sh = ss.getSheetByName(CB_HOJA); if (!sh || sh.getLastRow() < 4) return 0;
  var n = sh.getLastRow(), v = sh.getRange(4, 1, n - 3, CB_COLS.length).getDisplayValues(), lim = Date.now() - CB_GUARDAR_DIAS * 864e5, k = 0;
  v.forEach(function (f, i) { if (f[7] && cbMs_(f[1]) < lim) { sh.getRange(i + 4, 3, 1, 2).setValues([['', '']]); sh.getRange(i + 4, 8).setValue(''); k++; } });
  return k;
}
function cbConversaciones_(ss, slug, max) {
  var sh = ss.getSheetByName(CB_HOJA); if (!sh || sh.getLastRow() < 4) return [];
  var n = sh.getLastRow(), desde = Math.max(4, n - 299), v = sh.getRange(desde, 1, n - desde + 1, CB_COLS.length).getDisplayValues(), vistos = {}, out = [];
  for (var i = v.length - 1; i >= 0 && out.length < (max || 25); i--) {
    var f = v[i]; f[7] = String(f[7]).replace(/^'/, ''); if (!f[7] || vistos[f[7]]) continue; vistos[f[7]] = 1;
    if (Date.now() - cbMs_(f[1]) > 7 * 864e5) continue; // solo la última semana
    var pausa = botPausa_(slug, f[7]);
    out.push({ clave: f[7], nombre: f[2], contacto: f[3], canal: f[4], ultimo: cbCuando_(f[1]), mensajes: +f[5] || 0, atendio: f[6], pausado: !!pausa,
      baja: pausa > Date.now() + 30 * 864e5, hasta: pausa ? cbHoraTxt_(pausa) : '', wa: /^\d{10,15}$/.test(f[7]) ? f[7] : '' });
  }
  return out;
}

// ── 2 y 1. Lo que ve y cambia el panel (mismo código para restaurantes y turnos) ──
function cbApi_(ss, slug, b) {
  var op = String(b.op || 'ver');
  if (op === 'ver' && b.parte === 'reporte') return cbReporte_(ss, slug, String(b.mes || ''));
  if (op === 'ver') {
    var reg = (botLocales_() || []).filter(function (x) { return x.slug === slug; })[0], pl = cbPausaLocal_(slug);
    return { ok: true, tiene_bot: !!(reg && (reg.wa_id || reg.ig_id)), activo: !!(reg && reg.bot), pausa_local: !!pl, pausa_local_hasta: cbHoraTxt_(pl),
      velocidad: typeof brModo_ === 'function' ? brModo_(ss) : 'humana', conversaciones: cbConversaciones_(ss, slug, 25) };
  }
  if (op === 'pausar_local') {
    var h = String(b.horas || ''), hasta;
    if (h === 'siempre') hasta = CB_SIEMPRE;
    else if (h === 'manana') { var d = new Date(Date.now() + 864e5), iso = Utilities.formatDate(d, NL_TZ, 'dd/MM/yyyy'); hasta = cbMs_(iso + ' 08:00'); }
    else { var n = Math.max(1, Math.min(72, parseInt(h, 10) || 1)); hasta = Date.now() + n * 3600e3; }
    cbPausaLocal_(slug, hasta); return { ok: true, pausa_local: true, pausa_local_hasta: cbHoraTxt_(hasta) };
  }
  if (op === 'retomar_local') { cbPausaLocal_(slug, 0); return { ok: true, pausa_local: false }; }
  if (op === 'velocidad') {
    var modo = b.modo === 'inmediata' ? 'Inmediata' : 'Pausa humana';
    if (typeof brMigrar_ === 'function') brMigrar_(ss);
    nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'bot_respuesta', Valor: modo }, false);
    return { ok: true, velocidad: modo === 'Inmediata' ? 'inmediata' : 'humana' };
  }
  if (op === 'pausar_chat' || op === 'retomar_chat') {
    var k = String(b.clave || '').replace(/\D/g, '');
    if (k.length === 10) k = '549' + k; // número argentino escrito sin 549
    if (k.length < 8 || k.length > 25) return { ok: false, error: 'Revisá el número (con código de área, sin 0 ni 15).' };
    if (op === 'retomar_chat') { botPausa_(slug, k, 0); return { ok: true }; }
    var hs = Math.max(1, Math.min(24 * 7, parseInt(b.horas, 10) || BOT_PAUSA_HORAS));
    var hasta2 = botPausa_(slug, k, hs); return { ok: true, hasta: cbHoraTxt_(hasta2) };
  }
  if (op === 'reporte_mail') {
    var R = cbReporte_(ss, slug, String(b.mes || '')), cfg = botCfg_(ss), real = nlProp_('RESUMEN_MODO') === 'real';
    var para = real ? String(cfg.email_resumen || '').trim() : Session.getEffectiveUser().getEmail();
    if (!para) return { ok: false, error: 'Falta el mail del dueño (Configuración › email_resumen).' };
    var IM = typeof imInforme_ === 'function' ? imInforme_(ss, slug, R.mes) : null;
    if (IM) imMandar_(IM, para, !real); else cbMandarReporte_(R, para, !real); return { ok: true, enviado: real ? para : 'la cuenta de Nodelico (modo prueba)' };
  }
  return { ok: false, error: 'Acción no válida.' };
}

// Restaurantes (panel Pro): acción salon_bot. Permisos: dueño y encargado (rpPuede_), mozo y cocina no.
if (typeof RP_ACC !== 'undefined') RP_ACC.salon_bot = function (b) { return cbSalon_(b); };
if (typeof EX_ACCIONES !== 'undefined') EX_ACCIONES.salon_bot = function (b) { return cbSalon_(b); };
function cbSalon_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  if (typeof PP_ROL !== 'undefined' && PP_ROL && (PP_ROL.rol === 'Mozo' || PP_ROL.rol === 'Cocina')) return { ok: false, error: 'Esto lo maneja el dueño o el encargado.' };
  var op = String(b.op || 'ver');
  if (/^bandeja_/.test(op) && typeof bjApi_ === 'function') return bjApi_(c.ss, c.slug, b); // Bandeja.gs (sin lock)
  return op === 'ver' ? cbApi_(c.ss, c.slug, b) : botLock_(function () { return cbApi_(c.ss, c.slug, b); });
}
// Turnos: acción panel_bot (desde tuManejar_). Los profesionales no la ven.
function cbManejarTurnos_(q, b, T, ss, D, L, lock, cjR) {
  if (String(b.accion || '') !== 'panel_bot' || !b.op) return null; // sin op es el asistente del panel (tuBot_)
  if (cjR && cjR.rol === 'Profesional') return { resp: { ok: false, error: 'Esto lo maneja el dueño del local.' } };
  var op = String(b.op || 'ver');
  if (/^bandeja_/.test(op) && typeof bjApi_ === 'function') return { resp: bjApi_(ss, T.slug, b) }; // Bandeja.gs (sin lock)
  return { resp: op === 'ver' ? cbApi_(ss, T.slug, b) : lock(function () { return cbApi_(ss, T.slug, b); }) };
}

// ── 4. Reporte del mes (solo datos reales de la planilla y de Bot_Actividad) ──
function cbReporte_(ss, slug, mes, tipo) { // tipo opcional: 'turnos' | 'restaurante' (si no, por la lista de locales)
  var hoy = Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM');
  if (!/^\d{4}-\d{2}$/.test(mes)) mes = hoy;
  var turnos = tipo ? tipo === 'turnos' : !!(typeof tuLocales_ === 'function' && tuLocales_()[slug]), cfg = botCfg_(ss);
  var R = { ok: true, slug: slug, local: String(cfg.nombre_local || ss.getName()), mes: mes, mes_txt: cbMesNombre_(mes), en_curso: mes === hoy, rubro: turnos ? 'turnos' : 'restaurante',
    meses: [hoy, cbMesAntes_(hoy), cbMesAntes_(cbMesAntes_(hoy))] };
  // Asistente
  var act = []; var sh = ss.getSheetByName(CB_HOJA);
  if (sh && sh.getLastRow() >= 4) act = sh.getRange(4, 1, sh.getLastRow() - 3, CB_COLS.length).getDisplayValues().filter(function (f) { return f[0]; });
  var delMes = act.filter(function (f) { return cbMes_(f[0]) === mes; });
  var desde = act.length ? act[0][0].slice(0, 10) : '';
  R.bot = { conversaciones: delMes.length, mensajes: delMes.reduce(function (s, f) { return s + (+f[5] || 0); }, 0),
    atendidas: delMes.filter(function (f) { return f[6] === CB_ATENDIO.bot; }).length,
    a_persona: delMes.filter(function (f) { return f[6] === CB_ATENDIO.persona; }).length,
    en_pausa: delMes.filter(function (f) { return f[6] === CB_ATENDIO.pausa || f[6] === CB_ATENDIO.apagado; }).length,
    whatsapp: delMes.filter(function (f) { return f[4] === 'WhatsApp'; }).length, instagram: delMes.filter(function (f) { return f[4] === 'Instagram'; }).length,
    registro_desde: desde, sin_registro: !desde || cbMes_(desde) > mes, parcial: !!desde && cbMes_(desde) === mes && desde.slice(0, 2) !== '01' };
  var porBot = function (r) { return /whatsapp|instagram/i.test(String(r.Origen || '')); };
  if (turnos) {
    var t = nlLeer_(ss, 'Turnos').filter(function (r) { return r.ID && cbMes_(r.Fecha) === mes; });
    var e = function (re) { return t.filter(function (r) { return re.test(String(r.Estado || '')); }).length; };
    var vivos = t.filter(function (r) { return !/cancel/i.test(String(r.Estado || '')); });
    R.turnos = { total: vivos.length, vinieron: e(/lleg|atendid/i), ausencias: e(/no vino/i), cancelados: e(/cancel/i), por_asistente: vivos.filter(porBot).length,
      facturado: t.filter(function (r) { return /lleg|atendid/i.test(String(r.Estado || '')); }).reduce(function (s, r) { return s + cbNum_(r.Cobrado || r.Precio); }, 0) };
  } else {
    var p = nlLeer_(ss, 'Pedidos').filter(function (r) { return r.ID && cbMes_(r['Fecha y hora']) === mes; }), ok = p.filter(function (r) { return r.Estado !== 'Cancelado'; });
    var tipos = {}; ok.forEach(function (r) { var k = r.Entrega || 'Otro'; tipos[k] = (tipos[k] || 0) + 1; });
    R.pedidos = { total: ok.length, cancelados: p.length - ok.length, vendido: ok.reduce(function (s, r) { return s + cbNum_(r.Total); }, 0), por_tipo: tipos, por_asistente: ok.filter(porBot).length };
    var rs = nlLeer_(ss, 'Reservas').filter(function (r) { return r.ID && cbMes_(r.Fecha) === mes; }), rv = rs.filter(function (r) { return r.Estado !== 'Cancelada'; });
    R.reservas = { total: rv.length, personas: rv.reduce(function (s, r) { return s + (cbNum_(r.Personas) || 0); }, 0),
      vinieron: rs.filter(function (r) { return r.Estado === 'Llegó'; }).length, ausencias: rs.filter(function (r) { return r.Estado === 'No vino'; }).length,
      canceladas: rs.length - rv.length, por_asistente: rv.filter(porBot).length };
  }
  return R;
}
function cbReporteHtml_(R, prueba) {
  var c = { ink: '#2B2622', mut: '#6B625B', acc: '#C8553D', line: '#EEE6DC' };
  var fila = function (a, b) { return '<tr><td style="padding:6px 0;color:' + c.mut + '">' + a + '</td><td style="padding:6px 0;text-align:right;font-weight:600">' + b + '</td></tr>'; };
  var bloque = function (t, h) { return '<div style="margin:18px 0 0"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:' + c.acc + ';font-weight:700;margin-bottom:6px">' + t + '</div><table style="width:100%;border-collapse:collapse;font-size:14px">' + h + '</table></div>'; };
  var nota = function (t) { return '<div style="font-size:12px;color:' + c.mut + ';margin-top:6px">' + t + '</div>'; };
  var plata = function (n) { return '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var B = R.bot, h = '<div style="font-family:Helvetica,Arial,sans-serif;background:#FBF7F1;padding:24px"><div style="max-width:520px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid ' + c.line + '">';
  h += '<div style="background:' + c.ink + ';color:#fff;padding:20px 22px"><div style="font-size:12px;opacity:.7">' + (prueba ? '[PRUEBA] ' : '') + 'Reporte de ' + R.mes_txt + (R.en_curso ? ' (hasta hoy)' : '') + '</div><div style="font-size:20px;font-weight:700;margin-top:4px">' + cbEsc_(R.local) + '</div></div><div style="padding:6px 22px 22px">';
  if (B.sin_registro) h += bloque('Bot de WhatsApp', fila('Conversaciones', '—')) + nota('El registro de conversaciones empezó ' + (B.registro_desde ? 'el ' + B.registro_desde : 'con el primer mensaje que reciba el bot') + '.');
  else h += bloque('Bot de WhatsApp', fila('Conversaciones', B.conversaciones) + fila('Mensajes recibidos', B.mensajes) + fila('Resueltas por el bot', B.atendidas) + fila('Pasadas a una persona', B.a_persona) + (B.en_pausa ? fila('Con el bot en pausa', B.en_pausa) : '') +
    (B.instagram ? fila('Por WhatsApp / Instagram', B.whatsapp + ' / ' + B.instagram) : '')) + (B.parcial ? nota('Cuenta desde el ' + B.registro_desde + ', cuando empezó el registro.') : '');
  if (R.turnos) { var T = R.turnos; h += bloque('Turnos', fila('Turnos del mes', T.total) + fila('Sacados por el bot', T.por_asistente) + fila('Vinieron', T.vinieron) + fila('Ausencias (no vinieron)', T.ausencias) + fila('Cancelados', T.cancelados) + (T.facturado ? fila('Facturado (turnos atendidos)', plata(T.facturado)) : '')); }
  if (R.pedidos) { var P = R.pedidos; h += bloque('Pedidos', fila('Pedidos', P.total) + fila('Tomados por el bot', P.por_asistente) + fila('Vendido', plata(P.vendido)) + Object.keys(P.por_tipo).map(function (k) { return fila('&nbsp;&nbsp;' + cbEsc_(k), P.por_tipo[k]); }).join('') + (P.cancelados ? fila('Cancelados', P.cancelados) : '')); }
  if (R.reservas) { var S = R.reservas; h += bloque('Reservas', fila('Reservas', S.total + ' (' + S.personas + ' personas)') + fila('Tomadas por el bot', S.por_asistente) + fila('Vinieron', S.vinieron) + fila('Ausencias (no vinieron)', S.ausencias) + (S.canceladas ? fila('Canceladas', S.canceladas) : '')); }
  h += nota('Todos los números salen de tu planilla y del registro del bot. Lo que se cargó a mano en otro lado no aparece.');
  h += '</div></div><div style="max-width:520px;margin:10px auto 0;font-size:11px;color:#9A9089;text-align:center">Hecho con Nodelico</div></div>';
  return h;
}
function cbReporteTexto_(R) {
  var B = R.bot, t = R.local + ' · ' + R.mes_txt + ': ' + (B.sin_registro ? 'sin registro del bot' : B.conversaciones + ' conversaciones, ' + B.atendidas + ' resueltas por el bot');
  if (R.turnos) t += ', ' + R.turnos.total + ' turnos, ' + R.turnos.ausencias + ' ausencias';
  if (R.pedidos) t += ', ' + R.pedidos.total + ' pedidos, ' + R.reservas.total + ' reservas, ' + R.reservas.ausencias + ' ausencias';
  return t + '.';
}
function cbMandarReporte_(R, para, prueba) {
  MailApp.sendEmail({ to: para, name: 'Nodelico', subject: (prueba ? '[PRUEBA] ' : '') + 'Reporte de ' + R.mes_txt + ' · ' + R.local, htmlBody: cbReporteHtml_(R, prueba), body: cbReporteTexto_(R) });
}
// Activador mensual (día 1, 9 h): reporte del mes anterior a cada local con email_resumen.
// En modo prueba manda UN solo mail a la cuenta Nodelico con todos los locales.
function cbReportesDelMes() {
  if (typeof imReportesDelMes_ === 'function') return imReportesDelMes_(); // informe mensual nuevo (Informe_Mensual.gs)
  var mes = cbMesAntes_(Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM')), real = nlProp_('RESUMEN_MODO') === 'real', L = nlLocales_(), junt = [], log = [];
  Object.keys(L).forEach(function (slug) {
    try {
      var ss = SpreadsheetApp.openById(L[slug].sheet); cbOlvidar_(ss);
      var R = cbReporte_(ss, slug, mes);
      if (!real) { junt.push(R); return; }
      var para = String(botCfg_(ss).email_resumen || '').trim();
      if (!para) { log.push(slug + ': sin email_resumen'); return; }
      cbMandarReporte_(R, para, false); log.push(slug + ' → ' + para);
    } catch (e) { log.push(slug + ': error ' + e); }
  });
  if (!real && junt.length) MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: 'Nodelico', subject: '[PRUEBA] Reportes de ' + cbMesNombre_(mes) + ' (' + junt.length + ' locales)',
    htmlBody: junt.map(function (R) { return cbReporteHtml_(R, true); }).join(''), body: junt.map(cbReporteTexto_).join('\n') });
  console.log(log.join('\n') || (junt.length + ' reportes juntos (modo prueba)'));
}

// ── 5. Vigilancia ──
// bot_salud: n8n la llama cada 15 minutos (workflow Nodelico_Alertas_Bot). Si no contesta, n8n avisa por Telegram.
function cbSalud_() {
  var L = botLocales_(), p = PropertiesService.getScriptProperties().getProperties(), pausados = [];
  Object.keys(p).forEach(function (k) { if (/^bpl_/.test(k) && +p[k] > Date.now()) pausados.push(k.slice(4)); });
  return { ok: true, locales: L.length, con_bot: L.filter(function (x) { return x.bot; }).length, pausados: pausados, hora: cbAhora_() };
}
// Activador cada 30 minutos: si n8n (el bot) no contesta 2 veces seguidas, manda un mail. Avisa también cuando vuelve.
function cbVigilar() {
  var p = PropertiesService.getScriptProperties(), fallas = +p.getProperty('CB_FALLAS') || 0, ok = false, det = '';
  try {
    var r = UrlFetchApp.fetch(CB_N8N + '/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=vigilancia&hub.challenge=7171', { muteHttpExceptions: true, followRedirects: true });
    ok = r.getResponseCode() === 200 && String(r.getContentText()).trim() === '7171';
    det = 'respondió ' + r.getResponseCode() + (r.getResponseCode() === 404 ? ' (el workflow del bot está apagado)' : '');
  } catch (e) { det = 'no se pudo conectar: ' + String(e).slice(0, 120); }
  var yo = Session.getEffectiveUser().getEmail();
  if (ok) {
    if (fallas >= 2) MailApp.sendEmail(yo, '[Nodelico] El bot volvió a responder', 'El servidor del bot (n8n) volvió a contestar a las ' + cbAhora_() + '.');
    p.setProperty('CB_FALLAS', '0'); return 'ok';
  }
  fallas++; p.setProperty('CB_FALLAS', String(fallas));
  if (fallas === 2) MailApp.sendEmail(yo, '[Nodelico] El bot de WhatsApp no responde', 'Desde hace unos 30 minutos el servidor del bot no contesta (' + det + ').\n\n' +
    'Revisá: 1) que el pod de PikaPods esté prendido, 2) que el workflow Nodelico_Bot_WhatsApp esté activo: ' + CB_N8N + '/workflow/xvGtAQdUADcLJQgL\n\nTe vuelvo a avisar cuando vuelva a andar.');
  return 'falla ' + fallas + ': ' + det;
}
// Correr una vez desde el editor: crea los activadores (reporte mensual y vigilancia) y la pestaña Bot_Actividad en todos los locales.
function cbInstalar() {
  var ya = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (ya.indexOf('cbReportesDelMes') < 0) ScriptApp.newTrigger('cbReportesDelMes').timeBased().onMonthDay(1).atHour(9).inTimezone(NL_TZ).create();
  if (ya.indexOf('cbVigilar') < 0) ScriptApp.newTrigger('cbVigilar').timeBased().everyMinutes(30).create();
  var L = nlLocales_(), n = 0;
  Object.keys(L).forEach(function (s) { try { cbHoja_(SpreadsheetApp.openById(L[s].sheet)); n++; } catch (e) { console.log(s + ': ' + e); } });
  console.log('Activadores listos. Pestaña Bot_Actividad en ' + n + ' locales. Vigilancia ahora: ' + cbVigilar());
}

// ── Paneles ──
var CB_CSS = '.cb-velo{position:fixed;inset:0;background:rgba(20,18,16,.45);z-index:60;display:none;align-items:flex-end;justify-content:center}.cb-velo.on{display:flex}' +
  '@media(min-width:720px){.cb-velo{align-items:center}}' +
  '.cb-caja{background:var(--card,#fff);color:var(--ink,#2B2622);width:100%;max-width:640px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom));box-shadow:0 24px 60px -20px rgba(0,0,0,.4);font-family:inherit}' +
  '@media(min-width:720px){.cb-caja{border-radius:18px}}' +
  '.cb-top{display:flex;align-items:center;gap:10px;margin-bottom:6px}.cb-top h3{font-size:18px;margin:0;flex:1}.cb-x{background:none;border:0;font-size:24px;line-height:1;color:var(--mut,#8A7F75);cursor:pointer;padding:4px 8px}' +
  '.cb-tabs{display:flex;gap:6px;margin:6px 0 14px;flex-wrap:wrap}.cb-tabs button{border:1px solid var(--line,#E6DCCF);background:transparent;color:inherit;border-radius:99px;padding:7px 13px;font:600 13px/1 inherit;cursor:pointer}.cb-tabs button.on{background:var(--ink,#2B2622);color:#fff;border-color:var(--ink,#2B2622)}' +
  '.cb-bloque{border:1px solid var(--line,#E6DCCF);border-radius:14px;padding:14px;margin-bottom:12px}.cb-bloque h4{margin:0 0 4px;font-size:15px}.cb-meta{color:var(--mut,#8A7F75);font-size:13px;line-height:1.45}' +
  '.cb-est{display:flex;align-items:center;gap:10px;margin:2px 0 10px}.cb-dot{width:10px;height:10px;border-radius:50%;background:#2F8F4E;box-shadow:0 0 0 4px rgba(47,143,78,.15);flex:none}.cb-dot.off{background:#C2410C;box-shadow:0 0 0 4px rgba(194,65,12,.15)}' +
  '.cb-btns{display:flex;gap:8px;flex-wrap:wrap}.cb-b{border:1px solid var(--line,#E6DCCF);background:var(--card,#fff);color:inherit;border-radius:10px;padding:9px 13px;font:600 13px/1.1 inherit;cursor:pointer}.cb-b.p{background:var(--ink,#2B2622);color:#fff;border-color:var(--ink,#2B2622)}.cb-b.r{color:#B42318;border-color:#F1C4BE}.cb-b:disabled{opacity:.5;cursor:default}' +
  '.cb-seg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.cb-seg button{text-align:left;border:1.5px solid var(--line,#E6DCCF);background:var(--card,#fff);color:inherit;border-radius:12px;padding:11px 12px;cursor:pointer;font:inherit}.cb-seg button b{display:block;font-size:14px;margin-bottom:2px}.cb-seg button.on{border-color:var(--ink,#2B2622);box-shadow:inset 0 0 0 1px var(--ink,#2B2622)}' +
  '.cb-chat{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line,#E6DCCF)}.cb-chat:first-of-type{border-top:0}.cb-chat .n{flex:1;min-width:0}.cb-chat .n b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  '.cb-tag{display:inline-block;font-size:11px;font-weight:700;border-radius:99px;padding:3px 8px;background:#E8F3EC;color:#1E6B3A}.cb-tag.pa{background:#FDEBD8;color:#9A3412}.cb-tag.pe{background:#EAE6F7;color:#4B3B8F}' +
  '.cb-in{display:flex;gap:8px;margin-top:10px}.cb-in input{flex:1;min-width:0;border:1px solid var(--line,#E6DCCF);border-radius:10px;padding:9px 11px;font:inherit;background:var(--card,#fff);color:inherit}' +
  '.cb-kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}@media(min-width:560px){.cb-kpis{grid-template-columns:repeat(4,1fr)}}.cb-kpi{border:1px solid var(--line,#E6DCCF);border-radius:12px;padding:10px 12px}.cb-kpi span{display:block;font-size:12px;color:var(--mut,#8A7F75)}.cb-kpi b{font-size:22px}' +
  '.cb-fila{display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--line,#E6DCCF);font-size:14px}.cb-fila:first-child{border-top:0}.cb-fila span{color:var(--mut,#8A7F75)}' +
  '.cb-ok{font-size:13px;color:#1E6B3A;margin-top:8px;min-height:1em}.cb-err{color:#B42318}' +
  '.cb-cancel{background:none;border:0;color:#B42318;font:600 13px/1 inherit;padding:8px 4px;cursor:pointer;margin-right:auto}.cb-cancel:hover{text-decoration:underline}' +
  '.cb-dlg p{margin:6px 0 14px;font-size:14px;line-height:1.5}';

// El modal con 3 pestañas: Estado, Conversaciones y Reporte. API = función api del panel; ACC = nombre de la acción.
function cbCliente_() {
  var ACC = window.CB_ACC, V = document.createElement('div'), TAB = 'estado', DAT = null, MES = '';
  V.className = 'cb-velo'; V.innerHTML = '<div class="cb-caja" role="dialog" aria-modal="true" aria-labelledby="cb-t"><div class="cb-top"><h3 id="cb-t">Bot de WhatsApp</h3><button class="cb-x" aria-label="Cerrar">×</button></div>' +
    '<div class="cb-tabs"><button data-cbt="estado" class="on">Estado y velocidad</button><button data-cbt="chats">Conversaciones</button><button data-cbt="reporte">Reporte del mes</button></div><div id="cb-c"></div></div>';
  document.body.appendChild(V);
  var $c = V.querySelector('#cb-c');
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pl(n) { return '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function llamar(o) { o.accion = ACC; return window.api(o); }
  function cerrar() { V.classList.remove('on'); }
  V.addEventListener('click', function (ev) { if (ev.target === V) cerrar(); });
  V.querySelector('.cb-x').onclick = cerrar;
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrar(); });
  V.querySelectorAll('[data-cbt]').forEach(function (b) { b.onclick = function () { TAB = b.getAttribute('data-cbt'); V.querySelectorAll('[data-cbt]').forEach(function (x) { x.classList.toggle('on', x === b); }); dibujar(); }; });
  window.cbAbrir = function (t) { if (t) TAB = t; V.querySelectorAll('[data-cbt]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cbt') === TAB); }); V.classList.add('on'); cargar(); };
  function cargar() { $c.innerHTML = '<p class="cb-meta">Cargando…</p>'; return llamar({ op: 'ver' }).then(function (r) { DAT = r; dibujar(); }).catch(function () { $c.innerHTML = '<p class="cb-meta cb-err">Sin conexión. Probá de nuevo.</p>'; }); }
  function hacer(o, btn, msj) {
    if (btn) btn.disabled = true;
    return llamar(o).then(function (r) { if (!r.ok) { if (btn) btn.disabled = false; aviso(r.error || 'No se pudo.', true); return; } return cargar().then(function () { if (msj) aviso(msj); }); }).catch(function () { if (btn) btn.disabled = false; aviso('Sin conexión.', true); });
  }
  function aviso(t, mal) { var a = V.querySelector('.cb-ok'); if (a) { a.textContent = t; a.classList.toggle('cb-err', !!mal); } }
  function dibujar() {
    if (!DAT) return; if (!DAT.ok) { $c.innerHTML = '<p class="cb-meta cb-err">' + e(DAT.error) + '</p>'; return; }
    if (TAB === 'reporte') return reporte();
    var h = '';
    if (TAB === 'estado') {
      var on = DAT.activo && !DAT.pausa_local;
      h += '<div class="cb-bloque"><h4>¿Está contestando?</h4><div class="cb-est"><span class="cb-dot' + (on ? '' : ' off') + '"></span><b>' + (!DAT.activo ? 'Apagado por Nodelico' : DAT.pausa_local ? 'En pausa ' + e(DAT.pausa_local_hasta) : 'Contestando solo') + '</b></div>' +
        '<p class="cb-meta">' + (!DAT.tiene_bot ? 'Este local todavía no tiene un número de WhatsApp conectado. Igual podés dejar todo listo.' : DAT.pausa_local ? 'Mientras está en pausa no contesta a nadie: los mensajes te llegan como siempre y los respondés vos.' : 'Si preferís contestar vos un rato (por ejemplo en un evento), pausalo. Los mensajes te siguen llegando.') + '</p>' +
        '<div class="cb-btns" style="margin-top:10px">' + (DAT.pausa_local ? '<button class="cb-b p" data-cb="retomar_local">Volver a prender</button>' :
          '<button class="cb-b" data-cb="pausar_local" data-h="1">Pausar 1 hora</button><button class="cb-b" data-cb="pausar_local" data-h="4">Pausar 4 horas</button><button class="cb-b" data-cb="pausar_local" data-h="manana">Hasta mañana 8 h</button><button class="cb-b r" data-cb="pausar_local" data-h="siempre">Hasta que lo prenda</button>') + '</div></div>';
      h += '<div class="cb-bloque"><h4>Velocidad de respuesta</h4><p class="cb-meta">Cuánto tarda en contestar cada mensaje.</p><div class="cb-seg">' +
        '<button data-vel="humana"' + (DAT.velocidad !== 'inmediata' ? ' class="on"' : '') + '><b>Pausa humana</b><span class="cb-meta">Entre 15 y 40 segundos, como alguien que escribe desde el celular.</span></button>' +
        '<button data-vel="inmediata"' + (DAT.velocidad === 'inmediata' ? ' class="on"' : '') + '><b>Inmediata</b><span class="cb-meta">Contesta en unos segundos.</span></button></div></div>';
    } else {
      var cs = DAT.conversaciones || [];
      h += '<div class="cb-bloque"><h4>Conversaciones de esta semana</h4><p class="cb-meta">Pausá una conversación para contestarle vos: el bot no le escribe durante 12 horas (o hasta que la retomes).</p>' +
        (cs.length ? cs.map(function (c) {
          var tag = c.baja ? '<span class="cb-tag pa">Pidió la baja</span>' : c.pausado ? '<span class="cb-tag pa">En pausa ' + e(c.hasta) + '</span>' : c.atendio === 'Pasó a una persona' ? '<span class="cb-tag pe">Pasó a una persona</span>' : '<span class="cb-tag">Contesta el bot</span>';
          return '<div class="cb-chat"><div class="n"><b>' + e(c.nombre || c.contacto || 'Sin nombre') + '</b><span class="cb-meta">' + e(c.canal) + ' · ' + e(c.ultimo) + ' · ' + c.mensajes + (c.mensajes === 1 ? ' mensaje' : ' mensajes') + (window.bjAbrir ? ' · <a href="#" data-bjk="' + e(c.clave) + '">Ver la charla</a>' : c.wa ? ' · <a href="https://wa.me/' + e(c.wa) + '" target="_blank" rel="noopener">Abrir chat</a>' : '') + '</span><div style="margin-top:4px">' + tag + '</div></div>' +
            (c.baja ? '' : c.pausado ? '<button class="cb-b p" data-cb="retomar_chat" data-k="' + e(c.clave) + '">Retomar</button>' : '<button class="cb-b" data-cb="pausar_chat" data-k="' + e(c.clave) + '">Pausar</button>') + '</div>';
        }).join('') : '<p class="cb-meta" style="margin-top:10px">Todavía no hay conversaciones esta semana.</p>') + '</div>';
      h += '<div class="cb-bloque"><h4>Pausar un número</h4><p class="cb-meta">Si un cliente te escribió y querés atenderlo vos desde el principio.</p><div class="cb-in"><input id="cb-num" inputmode="tel" placeholder="Ej. 11 2345 6789" autocomplete="off"><button class="cb-b p" id="cb-num-b">Pausar 12 h</button></div></div>';
    }
    $c.innerHTML = h + '<div class="cb-ok" role="status"></div>';
    $c.querySelectorAll('[data-cb]').forEach(function (b) {
      b.onclick = function () {
        var op = b.getAttribute('data-cb'), o = { op: op };
        if (op === 'pausar_local') o.horas = b.getAttribute('data-h');
        if (/_chat$/.test(op)) o.clave = b.getAttribute('data-k');
        hacer(o, b, { pausar_local: 'Listo, el bot quedó en pausa.', retomar_local: 'Listo, el bot volvió a contestar.', pausar_chat: 'Listo, esa conversación es tuya por 12 horas.', retomar_chat: 'Listo, el bot retomó la conversación.' }[op]);
      };
    });
    $c.querySelectorAll('[data-vel]').forEach(function (b) { b.onclick = function () { var m = b.getAttribute('data-vel'); if (m === DAT.velocidad) return; hacer({ op: 'velocidad', modo: m }, b, m === 'inmediata' ? 'Listo: ahora contesta al instante.' : 'Listo: ahora contesta con pausa humana.'); }; });
    $c.querySelectorAll('[data-bjk]').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); cerrar(); window.bjAbrir(a.getAttribute('data-bjk')); }; });
    var nb = $c.querySelector('#cb-num-b'); if (nb) nb.onclick = function () { hacer({ op: 'pausar_chat', clave: $c.querySelector('#cb-num').value }, nb, 'Listo, ese número quedó en pausa por 12 horas.'); };
  }
  function reporte() {
    $c.innerHTML = '<p class="cb-meta">Armando el reporte…</p>';
    llamar({ op: 'ver', parte: 'reporte', mes: MES }).then(function (R) {
      if (!R.ok) { $c.innerHTML = '<p class="cb-meta cb-err">' + e(R.error) + '</p>'; return; }
      MES = R.mes; var B = R.bot, k = function (t, v) { return '<div class="cb-kpi"><span>' + t + '</span><b>' + v + '</b></div>'; }, f = function (a, b) { return '<div class="cb-fila"><span>' + a + '</span><b>' + b + '</b></div>'; };
      var NM = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      var h = '<div class="cb-tabs" style="margin-top:0">' + R.meses.map(function (m) { var p = m.split('-'); return '<button data-mes="' + m + '"' + (m === R.mes ? ' class="on"' : '') + '>' + NM[+p[1] - 1].replace(/^./, function (x) { return x.toUpperCase(); }) + '</button>'; }).join('') + '</div>';
      var cuenta = R.turnos ? R.turnos : R.pedidos;
      h += '<div class="cb-kpis">' + k('Conversaciones', B.sin_registro ? '—' : B.conversaciones) + k('Resueltas por el bot', B.sin_registro ? '—' : B.atendidas) +
        (R.turnos ? k('Turnos', R.turnos.total) + k('Ausencias', R.turnos.ausencias) : k('Pedidos', R.pedidos.total) + k('Ausencias en reservas', R.reservas.ausencias)) + '</div>';
      h += '<div class="cb-bloque" style="margin-top:12px"><h4>Bot de WhatsApp</h4>' + (B.sin_registro ? '<p class="cb-meta">Sin datos para este mes: el registro de conversaciones empezó ' + (B.registro_desde ? 'el ' + e(B.registro_desde) : 'hoy') + '.</p>' :
        f('Mensajes recibidos', B.mensajes) + f('Pasadas a una persona', B.a_persona) + (B.en_pausa ? f('Con el bot en pausa', B.en_pausa) : '') + (B.instagram ? f('WhatsApp / Instagram', B.whatsapp + ' / ' + B.instagram) : '') + (B.parcial ? '<p class="cb-meta">Cuenta desde el ' + e(B.registro_desde) + '.</p>' : '')) + '</div>';
      if (R.turnos) h += '<div class="cb-bloque"><h4>Turnos</h4>' + f('Sacados por el bot', R.turnos.por_asistente) + f('Vinieron', R.turnos.vinieron) + f('No vinieron', R.turnos.ausencias) + f('Cancelados', R.turnos.cancelados) + (R.turnos.facturado ? f('Facturado', pl(R.turnos.facturado)) : '') + '</div>';
      if (R.pedidos) h += '<div class="cb-bloque"><h4>Pedidos</h4>' + f('Tomados por el bot', R.pedidos.por_asistente) + f('Vendido', pl(R.pedidos.vendido)) + Object.keys(R.pedidos.por_tipo).map(function (t) { return f(e(t), R.pedidos.por_tipo[t]); }).join('') + f('Cancelados', R.pedidos.cancelados) + '</div>' +
        '<div class="cb-bloque"><h4>Reservas</h4>' + f('Reservas', R.reservas.total + ' · ' + R.reservas.personas + ' personas') + f('Tomadas por el bot', R.reservas.por_asistente) + f('Vinieron', R.reservas.vinieron) + f('No vinieron', R.reservas.ausencias) + f('Canceladas', R.reservas.canceladas) + '</div>';
      h += '<p class="cb-meta">' + (R.en_curso ? 'Mes en curso, hasta hoy. ' : '') + 'El día 1 de cada mes te llega este reporte por mail.</p><div class="cb-btns" style="margin-top:10px"><button class="cb-b" id="cb-mail">Mandármelo por mail</button></div><div class="cb-ok" role="status"></div>';
      $c.innerHTML = h;
      $c.querySelectorAll('[data-mes]').forEach(function (b) { b.onclick = function () { MES = b.getAttribute('data-mes'); reporte(); }; });
      var mb = $c.querySelector('#cb-mail'); mb.onclick = function () { mb.disabled = true; llamar({ op: 'reporte_mail', mes: MES }).then(function (r) { aviso(r.ok ? 'Enviado a ' + r.enviado + '.' : r.error, !r.ok); if (!r.ok) mb.disabled = false; }); };
    }).catch(function () { $c.innerHTML = '<p class="cb-meta cb-err">Sin conexión.</p>'; });
  }
}

// Restaurantes: botón "Bot de WhatsApp" en el menú (sección Local) + Cancelar pedido en Pedidos.
function cbPanelResto_(html, V, L) {
  try {
    if (!V || !V.ok || V.vista === 'cocina' || html.lastIndexOf('</body>') < 0) return html;
    var js = 'var CB_ACC="salon_bot";(function(){var R=window.PP_ROL||{rol:"Dueño"};' +
      'if(R.rol==="Dueño"||R.rol==="Encargado"){(' + cbCliente_.toString() + ')();var nav=document.querySelector("#side nav")||document.querySelector("nav");if(nav){var b=document.createElement("button");b.setAttribute("data-cb-abrir","1");' +
      'b.innerHTML=\'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/></svg><span>Bot de WhatsApp</span>\';b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();var s=document.getElementById("side"),v=document.getElementById("velo");if(s)s.classList.remove("abierta");if(v)v.classList.remove("on");window.cbAbrir("estado")};' +
      'var aj=nav.querySelector(\'[data-t="ajustes"]\');aj?nav.insertBefore(b,aj):nav.appendChild(b)}}' +
      'if(R.rol==="Cocina")return;' + cbCancelar_.toString() + ';cbCancelar_()})();';
    var i = html.lastIndexOf('</body>'); // sin String.replace: el código tiene '$' y lo rompería
    return html.slice(0, i) + '<style>' + CB_CSS + '</style><script>' + js + '</script>' + (typeof bjPanel_ === 'function' ? bjPanel_('resto') : '') + html.slice(i);
  } catch (e) { console.log('cbPanelResto_: ' + e); return html; }
}
// Botón "Cancelar pedido" en cada pedido abierto (pestaña Pedidos). Pide confirmación; devuelve el stock (Resto_Plus) y queda en Caja › Cancelados.
function cbCancelar_() {
  var ULT = null, D = document.createElement('div');
  D.className = 'cb-velo'; D.innerHTML = '<div class="cb-caja cb-dlg" role="alertdialog" aria-modal="true" style="max-width:420px"><div class="cb-top"><h3>¿Cancelar el pedido?</h3></div><p id="cb-dt"></p><div class="cb-btns"><button class="cb-b r" id="cb-si">Sí, cancelar pedido</button><button class="cb-b" id="cb-no">No, dejarlo</button></div><div class="cb-ok" role="status"></div></div>';
  document.body.appendChild(D);
  var PID = null;
  D.querySelector('#cb-no').onclick = function () { D.classList.remove('on'); };
  D.addEventListener('click', function (ev) { if (ev.target === D) D.classList.remove('on'); });
  D.querySelector('#cb-si').onclick = function () {
    var b = this; b.disabled = true;
    window.api({ accion: 'salon_estado', hoja: 'Pedidos', id: PID, estado: 'Cancelado' }).then(function (r) {
      b.disabled = false; if (!r.ok) { D.querySelector('.cb-ok').textContent = r.error || 'No se pudo cancelar.'; return; }
      D.classList.remove('on'); if (typeof window.tostada === 'function') window.tostada('Pedido cancelado'); if (typeof window.cargarAhora === 'function') window.cargarAhora();
    }).catch(function () { b.disabled = false; D.querySelector('.cb-ok').textContent = 'Sin conexión.'; });
  };
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function poner(r) {
    var pd = document.getElementById('pd'); if (!pd || !r || !r.pedidos) return;
    var cards = pd.children;
    r.pedidos.forEach(function (x, i) {
      var c = cards[i]; if (!c || ['Entregado', 'Cancelado'].indexOf(x.estado) >= 0 || c.querySelector('.cb-cancel')) return;
      var pie = c.querySelector('.pie'); if (!pie) return;
      var b = document.createElement('button'); b.className = 'cb-cancel'; b.type = 'button'; b.textContent = 'Cancelar';
      b.onclick = function () {
        PID = x.id; var pag = /^s[ií]/i.test(String(x.pagado || ''));
        D.querySelector('#cb-dt').innerHTML = 'Pedido de <b>' + e(x.tipo === 'Mesa' ? (x.dir || x.nombre) : (x.nombre || 'sin nombre')) + '</b> por <b>$' + String(Math.round(+x.total || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '</b>. ' +
          'Sale de la cocina, no se cobra y vuelve el stock.' + (pag ? '<br><b>Ojo: figura pagado por Mercado Pago.</b> La devolución la hacés desde Mercado Pago.' : '') + (x.tipo !== 'Mesa' ? '<br>Avisale al cliente que se canceló.' : '');
        D.querySelector('.cb-ok').textContent = ''; D.classList.add('on');
      };
      pie.insertBefore(b, pie.firstChild && pie.firstChild.tagName === 'SPAN' ? pie.firstChild.nextSibling : pie.firstChild);
    });
  }
  var viejo = window.dibujarAhora;
  if (typeof viejo === 'function') window.dibujarAhora = function (r) { ULT = r; viejo(r); try { poner(r); } catch (x) {} };
}

// Turnos: botón "Bot WhatsApp" en la barra de arriba (no para profesionales).
function cbPanelTurnos_(D, L, k) {
  try {
    var s = (typeof CJ_SES !== 'undefined' && CJ_SES) || { rol: 'Dueño' };
    if (s.rol === 'Profesional') return '';
    return '<style>' + CB_CSS + '</style><script>var CB_ACC="panel_bot";(' + cbCliente_.toString() + ')();(function(){var nav=document.querySelector(".nav");if(!nav)return;var a=document.createElement("button");a.type="button";a.className="tm-btn cb-abrir";a.textContent="Bot WhatsApp";a.onclick=function(){window.cbAbrir("estado")};nav.appendChild(a)})();</script>' + (typeof bjPanel_ === 'function' ? bjPanel_('turnos') : '');
  } catch (e) { console.log('cbPanelTurnos_: ' + e); return ''; }
}

// ── Solo editor: prueba rápida con datos ficticios (no manda nada) ──
function probarControlesBot() {
  ['la-esquina', 'estudio-bruma'].forEach(function (s) {
    var R = botRegistro_({ slug: s }); if (!R) return console.log(s + ': no está');
    var ss = SpreadsheetApp.openById(R.sheet);
    console.log(s + ' → ' + JSON.stringify(cbApi_(ss, s, { op: 'ver' })).slice(0, 400));
    console.log(s + ' reporte → ' + cbReporteTexto_(cbReporte_(ss, s, '')));
  });
}
