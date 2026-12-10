// ─────────────────────────────────────────────────────────────
// Nodelico · Seña en el bot, fila virtual, abonos y clientes repetidos (2/12/2026)
// 1. Bot de WhatsApp (turnos): el contexto le dice qué servicios piden seña o consentimiento, los packs/abonos
//    y las gift cards. bot_turno acepta el consentimiento (campo consentimiento o notas "Consentimiento aceptado")
//    y devuelve el texto si falta, más los datos para pagar la seña. bot_disponible avisa seña y consentimiento.
// 2. Seña automática solo para servicios largos: Configuración › sena_desde_min (minutos) + sena_auto
//    (monto fijo o "20%"). La columna Servicios › "Seña ($)" sigue mandando.
// 3. Restaurantes: el bot conoce las promos (pestaña Promociones del Panel Pro) y la regla de seña de reservas.
// 4. Fila virtual sin turno (barberías, o cualquier local con fila_activa = Sí):
//    cliente ?fila=1 · local ?fila=panel&k=codigo_panel. Pestaña Fila.
// 5. Clientes repetidos: ?dup=1&k=codigo_panel junta fichas con el mismo número (o mismo nombre y apellido).
// Ganchos: Bot.gs (botContextoTurnos_, botContextoResto_, botDisponible_, botTurno_), Belleza.gs (beSenaServ_,
// beManejar_, BE_CFG_FILAS, beHtmlRegalos_), Turnos_Local.gs (panel: botones Fila y Repetidos).
// Solo editor: xtDemos() carga datos ficticios en las demos (Bruma, Fierro, Complejo, La Esquina).
// ─────────────────────────────────────────────────────────────

// ── Seña automática por duración ──
function xtSenaAuto_(r, cfg) {
  if (!cfg) return 0;
  const desde = tuNum_(cfg.sena_desde_min), auto = String(cfg.sena_auto || '').trim();
  if (!desde || !auto) return 0;
  const dur = tuNum_(r['Duración (min)']) || 30; if (dur < desde) return 0;
  if (/%/.test(auto)) { const pct = Math.min(100, tuNum_(auto)); return Math.round(tuNum_(r.Precio) * pct / 100 / 100) * 100; }
  return tuNum_(auto);
}

// ── Bot: turnos ──
function xtConsBot_(b) {
  return b.consentimiento === true || tuSi_(b.consentimiento) || /consentimiento aceptado|acept[oó] (el )?consentimiento/i.test(String(b.notas || ''));
}
function xtBotContexto_(ss, D, lineas) {
  const cfg = D.cfg, on = D.servicios.filter(s => s.online), sena = on.filter(s => s.sena), cons = on.filter(s => s.cons);
  const out = [];
  if (sena.length) {
    const alias = String(cfg.sena_alias || '').trim(), link = /^https:\/\//i.test(String(cfg.sena_link || '').trim()) ? String(cfg.sena_link).trim() : '';
    out.push('SEÑA PARA RESERVAR\n' + sena.map(s => '- ' + s.nombre + ': seña ' + tuPlata_(s.sena)).join('\n') +
      '\nAl sacar uno de estos turnos, avisá ANTES de confirmar que lleva seña. Cuando sacar_turno responde ok, pasale en el mismo mensaje el monto, ' +
      (alias ? 'el alias ' + alias + ', ' : '') + (link ? 'el link de pago ' + link + ', ' : '') + 'que tiene ' + beMinutosSena_(cfg) +
      ' minutos para mandarla y que mande el comprobante por este chat. Si no llega, el horario se libera solo. Si tiene un pack o abono vigente de ese servicio, no paga seña (sacar_turno ya lo tiene en cuenta: usá el campo sena de la respuesta).');
  }
  if (cons.length) out.push('CONSENTIMIENTO\nEstos servicios piden aceptar un consentimiento: ' + cons.map(s => s.nombre).join(', ') +
    '.\nAntes de sacar uno, pasale este texto tal cual y preguntale si lo acepta: "' + beConsTexto_(cfg) + '"\nSolo si responde que sí, llamá a sacar_turno con consentimiento = sí y en notas "Consentimiento aceptado por WhatsApp". Si no acepta, no saques el turno y ofrecé que lo hable con una persona.');
  try {
    const packs = ss.getSheetByName('Packs') ? bePacksVenta_(ss) : [], montos = beGiftMontos_(cfg);
    if (packs.length) out.push((D.barber ? 'ABONOS Y PACKS' : 'PACKS') + ' (se compran hablando con el local; ofrecelos si alguien viene seguido o pregunta precios)\n' +
      packs.map(p => '- ' + p.pack + ': ' + (p.sesiones ? p.sesiones + ' x ' : '') + (p.servicio || '') + (p.precio ? ' — ' + tuPlata_(p.precio) : '') + (p.vence ? ' — vale ' + p.vence + ' días' : '') + (p.desc ? ' — ' + p.desc : '')).join('\n'));
    if (montos.length && ss.getSheetByName('Gift_Cards')) out.push('GIFT CARDS\nMontos: ' + montos.map(tuPlata_).join(', ') + '. Valen ' + (tuNum_(cfg.gift_vence_dias) || 90) +
      ' días. Si alguien quiere regalar, pedile para quién es y avisá a una persona para cobrarla.');
    if (packs.length || montos.length) out.push('Página de packs y regalos: ' + nlLinkLocal_(nlProp_('PUB_URL'), D.cfg.__slug || '', 'be=regalos'));
  } catch (e) { console.log('xt packs: ' + e); }
  if (xtFilaActiva_(D)) out.push('FILA SIN TURNO\nTambién se puede venir sin turno: se anotan en la fila virtual desde ' + nlLinkLocal_(nlProp_('PUB_URL'), D.cfg.__slug || '', 'fila=1') +
    ' y ven cuántos tienen adelante. Ofrecelo si quiere venir ya y no hay turnos.');
  if (typeof svPromos_ === 'function' && ss.getSheetByName('Promos')) try { const ps = svPromos_(ss).filter(p => p.activa); // panel › Servicios › Promos de la semana
    if (ps.length) out.push('PROMOS DE LA SEMANA (nombrá la que corresponda si preguntan precios o qué hay; una sola vez y sin insistir)\n' + ps.map(p => '- ' + p.promo + ' — ' + (p.dias === 'Todos' ? 'todos los días' : p.dias) + (p.det ? ' — ' + p.det : '')).join('\n')); } catch (e) { console.log('xt promos: ' + e); }
  if (out.length) lineas.push('\n' + out.join('\n\n'));
}
function xtBotTurno_(r, D, serv) {
  const S = D.servicios.find(s => s.nombre === serv) || {};
  if (!r.ok && /consentimiento/i.test(String(r.error || ''))) return Object.assign({}, r, { falta_consentimiento: true, consentimiento_texto: beConsTexto_(D.cfg),
    error: 'Este servicio pide aceptar el consentimiento. Pasale el texto, y si acepta, volvé a llamar con consentimiento = sí.' });
  if (r.ok && r.sena) {
    const link = /^https:\/\//i.test(String(D.cfg.sena_link || '').trim()) ? String(D.cfg.sena_link).trim() : '';
    return Object.assign({}, r, { estado: 'Seña pendiente', sena_monto: tuPlata_(r.sena), sena_alias: String(D.cfg.sena_alias || '').trim(), sena_link: r.pago || link, sena_auto: !!(r.pago && r.pago !== link),
      sena_minutos: beMinutosSena_(D.cfg), aviso_sena: (r.pago && r.pago !== link ? 'Mandale el link de pago de la seña: si paga con ese link, el turno se confirma solo y no hace falta comprobante. ' : '') + 'El turno queda reservado ' + beMinutosSena_(D.cfg) + ' minutos hasta que llegue la seña.' + (r.pago && r.pago !== link ? ' Si prefiere transferir, pedile el comprobante por este chat.' : ' Pedile el comprobante por este chat.') });
  }
  if (r.ok) r.sena = 0;
  if (r.ok && S.cons) r.consentimiento = 'aceptado';
  return r;
}

// ── Bot: restaurantes (promos y seña de reservas del Panel Pro) ──
function xtBotResto_(ss, cfg, lineas) {
  const out = [];
  try {
    if (typeof ppPromosTodas_ === 'function' && ss.getSheetByName('Promociones')) {
      const ps = ppPromosTodas_(ss).filter(p => p.activa);
      if (ps.length) out.push('PROMOS (ofrecé la que corresponda cuando pidan o pregunten qué hay; nombrala una sola vez y sin insistir; el descuento se aplica solo al cargar el pedido)\n' +
        ps.map(p => '- ' + p.nombre + ' (' + p.tipo + (p.platos.length ? ': ' + p.platos.join(' + ') : '') + (p.tipo === 'Combo' && p.precio ? ' a ' + tuPlata_(p.precio) : '') +
          ((p.tipo === 'Descuento' || p.tipo === 'Segunda unidad') && p.pct ? ' ' + p.pct + '%' : '') + ') — ' + (p.dias === 'Todos' ? 'todos los días' : p.dias) + (ppPromoHoy_(p) ? ' — HOY VALE' : ' — hoy no')).join('\n'));
    }
    if (typeof ppSenaCfg_ === 'function') {
      const s = ppSenaCfg_(cfg);
      if (s.activa) out.push('SEÑA DE RESERVAS\nDesde ' + s.desde + ' personas se pide una seña de ' + tuPlata_(s.monto) + ' por persona. Avisalo antes de confirmar. ' +
        'Cuando reservar responde con sena, pasale en el mismo mensaje el total' + (s.link ? ', el link ' + s.link : '') + (s.alias ? ', el alias ' + s.alias : '') +
        ' y que mande el comprobante por este chat. La reserva queda tomada y el local la confirma al ver la seña.');
    }
  } catch (e) { console.log('xtBotResto_: ' + e); }
  if (out.length) lineas.push('\n' + out.join('\n\n'));
}

// ── Fila virtual ──
const XT_FILA_COLS = ['ID', 'Número', 'Fecha', 'Hora', 'Nombre', 'WhatsApp', 'Servicio', 'Estado', 'Llamado', 'Notas'];
function xtFilaActiva_(D) { const v = String(D.cfg.fila_activa || '').trim(); return v ? tuSi_(v) : false; }
function xtFilaHoja_(ss) {
  let sh = ss.getSheetByName('Fila'); if (sh) return sh;
  const ref = ss.getSheetByName('Servicios');
  sh = ss.insertSheet('Fila');
  if (sh.getMaxColumns() > XT_FILA_COLS.length) sh.deleteColumns(XT_FILA_COLS.length + 1, sh.getMaxColumns() - XT_FILA_COLS.length);
  if (ref) { ref.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, XT_FILA_COLS.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false); }
  sh.getRange(1, 1).setValue('Fila sin turno');
  sh.getRange(2, 1).setValue('Quién se anotó para venir sin turno. Se maneja desde el panel (botón Fila). Estado: Esperando, Llamado, Atendido o Se fue.');
  sh.getRange(3, 1, 1, XT_FILA_COLS.length).setValues([XT_FILA_COLS]);
  [150, 80, 100, 70, 160, 140, 160, 110, 80, 220].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setFrozenRows(3); sh.setHiddenGridlines(true);
  return sh;
}
function xtFilaHoy_(ss) {
  if (!ss.getSheetByName('Fila')) return [];
  const hoy = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy');
  return nlLeer_(ss, 'Fila').filter(r => r.ID && String(r.Fecha) === hoy).map(r => ({ id: r.ID, n: tuNum_(r['Número']), hora: r.Hora, nombre: String(r.Nombre || ''),
    wa: tuWa_(r.WhatsApp), serv: String(r.Servicio || ''), estado: String(r.Estado || 'Esperando'), llamado: String(r.Llamado || ''), fila: r.row_number })).sort((a, b) => a.n - b.n);
}
function xtFilaMinutos_(D) {
  const n = tuNum_(D.cfg.fila_min_persona); if (n) return n;
  const corte = D.servicios.find(s => /corte/i.test(s.nombre)) || D.servicios[0];
  return (corte && corte.dur) || 30;
}
function xtFilaProfesAhora_(D) {
  const u = tuDiaSemana_(tuHoy_()), t = tuAhoraMin_();
  return Math.max(1, D.profes.filter(p => (p.dias[u] || []).some(r => t >= r[0] && t < r[1])).length);
}
function xtFilaEstado_(D, ss, id) {
  const l = xtFilaHoy_(ss), yo = l.find(x => x.id === id);
  const espera = l.filter(x => x.estado === 'Esperando');
  const delante = yo ? espera.filter(x => x.n < yo.n).length : espera.length;
  const min = Math.round(delante * xtFilaMinutos_(D) / xtFilaProfesAhora_(D));
  return { ok: true, abierta: xtFilaActiva_(D), yo: yo ? { n: yo.n, estado: yo.estado, nombre: yo.nombre.split(' ')[0] } : null, delante, esperando: espera.length, minutos: min };
}
function xtFilaCod_(id) { return tuCodigo_('fila:' + id); }

// ── Clientes repetidos ──
function xtClaveWa_(v) {
  let w = tuWa_(v); if (!w) return '';
  w = w.replace(/^0+/, ''); if (/^54/.test(w)) w = w.slice(2); if (/^9/.test(w) && w.length === 11) w = w.slice(1);
  w = w.replace(/^(11|2\d{2}|3\d{2})15(\d{6,8})$/, '$1$2'); // 11 15 xxxx xxxx → 11 xxxx xxxx
  return w.slice(-10);
}
function xtClaveNombre_(v) { const n = beNorm_(v).replace(/[^a-z ]/g, '').trim(); return n.split(' ').length >= 2 ? n : ''; }
function xtRepetidos_(ss) {
  const cl = nlLeer_(ss, 'Clientes').filter(r => String(r.WhatsApp || '').trim() || String(r.Nombre || '').trim());
  const g = {}, usados = {};
  cl.forEach(r => { const k = xtClaveWa_(r.WhatsApp); if (k) (g['w' + k] = g['w' + k] || []).push(r); });
  const grupos = [];
  Object.keys(g).forEach(k => { if (g[k].length > 1) { grupos.push({ por: 'Mismo número', filas: g[k] }); g[k].forEach(r => { usados[r.row_number] = 1; }); } });
  const n = {};
  cl.forEach(r => { const k = xtClaveNombre_(r.Nombre); if (k) (n[k] = n[k] || []).push(r); });
  Object.keys(n).forEach(k => { const f = n[k]; if (f.length > 1 && f.some(r => !usados[r.row_number])) grupos.push({ por: 'Mismo nombre, distinto número', filas: f }); });
  return grupos.map(x => ({ por: x.por, filas: x.filas.map(r => ({ fila: r.row_number, nombre: String(r.Nombre || ''), wa: tuWa_(r.WhatsApp), visitas: tuNum_(r.Visitas),
    ultimo: String(r['Último turno'] || ''), notas: String(r.Notas || '').slice(0, 80) })) }));
}
const XT_SUMAR = ['Visitas', 'Faltas'];
const XT_JUNTAR = ['Notas', 'Alergias o cuidados', 'Preferencias', 'Fórmula / color'];
function xtUnir_(ss, filas, queda) {
  filas = (filas || []).map(Number).filter((x, i, a) => x >= 4 && a.indexOf(x) === i);
  queda = Number(queda);
  if (filas.length < 2 || filas.indexOf(queda) < 0) return { ok: false, error: 'Elegí al menos dos fichas y cuál queda.' };
  const sh = ss.getSheetByName('Clientes'), h = nlEncabezados_(sh);
  const todas = nlLeer_(ss, 'Clientes'), rows = filas.map(f => todas.find(r => r.row_number === f));
  if (rows.some(r => !r)) return { ok: false, error: 'La planilla cambió. Recargá la página.' };
  // Solo se unen fichas que de verdad se parecen (mismo número o mismo nombre y apellido).
  const kw = rows.map(r => xtClaveWa_(r.WhatsApp)), kn = rows.map(r => xtClaveNombre_(r.Nombre));
  const parecidas = (kw[0] && kw.every(k => k === kw[0])) || (kn[0] && kn.every(k => k === kn[0]));
  if (!parecidas) return { ok: false, error: 'Esas fichas no tienen el mismo número ni el mismo nombre.' };
  const base = rows.find(r => r.row_number === queda), otras = rows.filter(r => r.row_number !== queda), nuevo = {};
  h.forEach(col => {
    if (!col || col === 'WhatsApp') return;
    const vals = [base].concat(otras).map(r => String(r[col] == null ? '' : r[col]).trim()).filter(v => v && v !== 'FALSE');
    if (XT_SUMAR.indexOf(col) > -1) { nuevo[col] = vals.reduce((a, v) => a + tuNum_(v), 0); return; }
    if (col === 'Último turno') { const iso = vals.map(tuIsoDe_).filter(String).sort().pop(); if (iso) nuevo[col] = tuDdmm_(iso); return; }
    if (col === 'Baja') { if (vals.some(v => tuSi_(v))) nuevo[col] = 'Sí'; return; }
    if (XT_JUNTAR.indexOf(col) > -1) { const u = vals.filter((v, i, a) => a.indexOf(v) === i); if (u.length) nuevo[col] = u.join(' · ').slice(0, 500); return; }
    if (!String(base[col] || '').trim() && vals.length) nuevo[col] = vals[0];
  });
  nlEscribirFila_(sh, h, queda, nuevo);
  // Los turnos, packs y demás pestañas pasan al número que queda.
  const waQ = tuWa_(base.WhatsApp), viejos = otras.map(r => tuWa_(r.WhatsApp)).filter(w => w && w !== waQ);
  let movidos = 0;
  if (waQ && viejos.length) ss.getSheets().forEach(s => {
    const n = s.getName(); if (n === 'Clientes' || s.getLastRow() < 4) return;
    const hh = s.getRange(3, 1, 1, s.getLastColumn()).getDisplayValues()[0], c = hh.indexOf('WhatsApp') + 1; if (!c) return;
    const v = s.getRange(4, c, s.getLastRow() - 3, 1).getDisplayValues();
    v.forEach((x, i) => { if (viejos.indexOf(tuWa_(x[0])) > -1) { s.getRange(i + 4, c).setValue(waQ); movidos++; } });
  });
  otras.map(r => r.row_number).sort((a, b) => b - a).forEach(f => sh.deleteRow(f));
  return { ok: true, unidas: otras.length, movidos };
}

// ── Enrutador (desde beManejar_) ──
function xtManejar_(q, b, T, ss, D, L, lock) {
  const acc = String(b.accion || ''), k = String(b.k || q.k || ''), esDueno = k && k === String(D.cfg.codigo_panel || '-');
  D.cfg.__slug = L.slug;
  try {
    if (!acc && q.fila === 'panel') return esDueno ? { html: xtHtmlFilaPanel_(D, L, k), titulo: 'Fila' } : { html: NL_NOEXISTE };
    if (!acc && q.fila) return { html: xtHtmlFila_(D, L), titulo: 'Fila · ' + (D.cfg.nombre_local || '') };
    if (!acc && q.dup) return esDueno ? { html: xtHtmlDup_(ss, D, L, k), titulo: 'Clientes repetidos' } : { html: NL_NOEXISTE };
    if (acc === 'xt_fila_estado') return { resp: xtFilaEstado_(D, ss, String(b.id || '') && xtFilaCod_(b.id) === String(b.c || '') ? String(b.id) : '') };
    if (acc === 'xt_fila_anotar') {
      if (!xtFilaActiva_(D)) return { resp: { ok: false, error: 'La fila está cerrada por ahora. Podés sacar turno.' } };
      if (!tuAbiertoAhora_(D).on) return { resp: { ok: false, error: 'Ahora estamos cerrados. Anotate cuando abramos o sacá turno.' } };
      const nombre = String(b.nombre || '').replace(/[<>]/g, '').trim().slice(0, 60), wa = tuWa_(b.whatsapp).slice(0, 15);
      if (nombre.length < 2) return { resp: { ok: false, error: 'Poné tu nombre.' } };
      if (wa.length < 8) return { resp: { ok: false, error: 'Poné tu WhatsApp para avisarte cuando te toque.' } };
      if (b.acepta !== true) return { resp: { ok: false, error: 'Tenés que aceptar que te avisemos por WhatsApp.' } };
      return { resp: lock(() => {
        xtFilaHoja_(ss);
        const l = xtFilaHoy_(ss), ya = l.find(x => x.wa === wa && /esper|llam/i.test(x.estado));
        if (ya) return Object.assign(xtFilaEstado_(D, ss, ya.id), { id: ya.id, c: xtFilaCod_(ya.id), ya: true });
        const max = tuNum_(D.cfg.fila_max) || 25;
        if (l.filter(x => x.estado === 'Esperando').length >= max) return { ok: false, error: 'La fila está llena por hoy. Probá sacar turno.' };
        const n = l.reduce((a, x) => Math.max(a, x.n), 0) + 1, id = 'F-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd') + '-' + ('0' + n).slice(-2);
        nlAgregar_(ss, 'Fila', { ID: id, 'Número': n, Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Hora: Utilities.formatDate(new Date(), NL_TZ, 'HH:mm'),
          Nombre: nombre, WhatsApp: wa, Servicio: String(b.servicio || '').slice(0, 60), Estado: 'Esperando', Notas: 'Aceptó avisos por WhatsApp' }, 'ID');
        return Object.assign(xtFilaEstado_(D, ss, id), { id, c: xtFilaCod_(id) });
      }) };
    }
    if (acc === 'xt_fila_salir') {
      const id = String(b.id || ''); if (!id || xtFilaCod_(id) !== String(b.c || '')) return { resp: { ok: false, error: 'No encontramos tu lugar.' } };
      lock(() => nlActualizar_(ss, 'Fila', 'ID', { ID: id, Estado: 'Se fue' }, false));
      return { resp: { ok: true } };
    }
    if (/^xt_(fila_panel|fila_cambiar|fila_abrir|dup_unir)$/.test(acc)) {
      if (!esDueno) return { resp: { ok: false, error: 'El código del panel no es válido.' } };
      if (acc === 'xt_dup_unir') return { resp: lock(() => xtUnir_(ss, b.filas, b.queda)) };
      if (acc === 'xt_fila_abrir') { lock(() => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'fila_activa', Valor: b.abierta ? 'Sí' : 'No' }, true)); D.cfg.fila_activa = b.abierta ? 'Sí' : 'No'; }
      if (acc === 'xt_fila_cambiar') {
        const est = { llamar: 'Llamado', atendido: 'Atendido', fue: 'Se fue', volver: 'Esperando' }[String(b.op || '')];
        if (!est) return { resp: { ok: false, error: 'Acción no válida.' } };
        if (b.op === 'nuevo') return { resp: { ok: false } };
        lock(() => nlActualizar_(ss, 'Fila', 'ID', { ID: String(b.id || ''), Estado: est, Llamado: est === 'Llamado' ? Utilities.formatDate(new Date(), NL_TZ, 'HH:mm') : undefined }, false));
      }
      if (acc === 'xt_fila_panel' && b.nombre) {
        lock(() => { xtFilaHoja_(ss); const l = xtFilaHoy_(ss), n = l.reduce((a, x) => Math.max(a, x.n), 0) + 1, id = 'F-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd') + '-' + ('0' + n).slice(-2);
          nlAgregar_(ss, 'Fila', { ID: id, 'Número': n, Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Hora: Utilities.formatDate(new Date(), NL_TZ, 'HH:mm'),
            Nombre: String(b.nombre).replace(/[<>]/g, '').slice(0, 60), WhatsApp: tuWa_(b.whatsapp).slice(0, 15), Estado: 'Esperando', Notas: 'Anotado en el local' }, 'ID'); });
      }
      return { resp: { ok: true, abierta: xtFilaActiva_(D), lista: xtFilaHoy_(ss), minutos: xtFilaMinutos_(D), profes: xtFilaProfesAhora_(D), local: D.cfg.nombre_local || '' } };
    }
  } catch (e) { console.log('xtManejar_: ' + (e && e.stack || e)); if (acc) return { resp: { ok: false, error: 'Algo falló. Probá de nuevo.' } }; }
  return null;
}

// ── Páginas ──
function xtHtmlBase_(D, titulo, cuerpo, js) {
  return beHtmlBase_(D, titulo, cuerpo + `<style>.in{width:100%;font:inherit;font-size:16px;padding:13px 14px;border:1px solid #E2D8CF;border-radius:12px;background:#fff;margin:6px 0 10px}
.ck{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;color:#6F655E;line-height:1.45;margin:4px 0 14px}.ck input{margin-top:3px;width:18px;height:18px;accent-color:var(--c)}
.er{color:#9B2C1F;font-size:14px;min-height:20px}.big{font-family:'Fraunces',Georgia,serif;font-size:76px;line-height:1;font-weight:500;color:var(--c)}
.box{background:#fff;border:1px solid #EEE6DF;border-radius:20px;padding:22px;text-align:center;margin:8px 0 14px}.box p{margin:8px 0 0;color:#6F655E}
.ya{background:var(--c);color:#fff}.ya .big,.ya p{color:#fff}.bt{cursor:pointer}.bt[disabled]{opacity:.5}.row{display:flex;gap:8px;align-items:center;justify-content:space-between}
.chip{display:inline-block;font-size:12px;font-weight:600;border-radius:99px;padding:3px 9px;background:#F1ECE7;color:#6F655E}.chip.e{background:#FCEBC7;color:#8A5A00}.chip.l{background:#DDEFD8;color:#2F6B3A}
.sm{font-size:13px;padding:8px 12px}.vacio{color:#8A7F77;text-align:center;padding:26px 0}</style><script>var API=${JSON.stringify(D.__api || '')};
function api(b){return fetch(API,{method:'POST',body:JSON.stringify(b)}).then(function(r){return r.json()})}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
${js}</script>`);
}
function xtHtmlFila_(D, L) {
  D.__api = L.api;
  const nom = D.cfg.nombre_local || '', abierta = xtFilaActiva_(D), est = tuAbiertoAhora_(D);
  const servs = D.servicios.filter(s => s.online).slice(0, 12).map(s => s.nombre);
  const h = `<div class="top">${tuE_(nom)}</div><h1>Fila sin turno</h1><p class="s">Anotate y esperá donde quieras. Te mostramos cuántos tenés adelante y te avisamos por WhatsApp cuando te toque.</p>
<div id="z"></div><a class="vol" href="${tuE_(beLinkPagina_(L))}">← Volver a ${tuE_(nom)}</a>`;
  const js = `var SL=${JSON.stringify(L.slug)},K='nl_fila_'+SL,ABIERTA=${abierta && est.on},EST=${JSON.stringify(est.txt)},SV=${JSON.stringify(servs)};
function yo(){try{var x=JSON.parse(localStorage.getItem(K)||'null');if(x&&x.d===new Date().toDateString())return x}catch(e){}return null}
function form(){var z=document.getElementById('z');if(!ABIERTA){z.innerHTML='<div class="box"><b>La fila está cerrada ahora</b><p>'+esc(EST)+'. Podés sacar turno desde la página.</p></div>';return}
z.innerHTML='<div class="box" id="cola"><span class="chip">Cargando…</span></div><label>Tu nombre<input class="in" id="n" autocomplete="name"></label><label>Tu WhatsApp<input class="in" id="w" inputmode="tel" placeholder="11 2345 6789"></label>'+(SV.length?'<label>¿Qué te vas a hacer? (opcional)<select class="in" id="s"><option value=""></option>'+SV.map(function(s){return '<option>'+esc(s)+'</option>'}).join('')+'</select></label>':'')+'<label class="ck"><input type="checkbox" id="a">Acepto que me escriban por WhatsApp solo para avisarme cuando me toca.</label><div class="er" id="er"></div><button class="bt" id="b">Anotarme en la fila</button>';
api({accion:'xt_fila_estado',slug:SL}).then(function(r){document.getElementById('cola').innerHTML='<div class="big">'+r.esperando+'</div><p>'+(r.esperando===1?'persona esperando':'personas esperando')+(r.esperando?' · unos '+r.minutos+' min':'')+'</p>'});
document.getElementById('b').onclick=function(){var b=this,er=document.getElementById('er');er.textContent='';b.disabled=true;b.textContent='Anotando…';
api({accion:'xt_fila_anotar',slug:SL,nombre:document.getElementById('n').value,whatsapp:document.getElementById('w').value,servicio:document.getElementById('s')?document.getElementById('s').value:'',acepta:document.getElementById('a').checked}).then(function(r){
if(!r.ok){er.textContent=r.error||'No se pudo.';b.disabled=false;b.textContent='Anotarme en la fila';return}try{localStorage.setItem(K,JSON.stringify({id:r.id,c:r.c,d:new Date().toDateString()}))}catch(e){}ver(r)}).catch(function(){er.textContent='Sin conexión. Probá de nuevo.';b.disabled=false;b.textContent='Anotarme en la fila'})}}
function ver(r){var z=document.getElementById('z');if(!r.yo){try{localStorage.removeItem(K)}catch(e){}form();return}
var e=r.yo.estado;if(/llam/i.test(e)){z.innerHTML='<div class="box ya"><div class="big">¡Te toca!</div><p>Acercate al local, '+esc(r.yo.nombre)+'. Tu número es el '+r.yo.n+'.</p></div>';return}
if(!/esper/i.test(e)){z.innerHTML='<div class="box"><b>'+(/atend/i.test(e)?'¡Gracias por venir!':'Saliste de la fila')+'</b><p>Tu número era el '+r.yo.n+'.</p></div><button class="bt l" id="nv">Anotarme de nuevo</button>';document.getElementById('nv').onclick=function(){try{localStorage.removeItem(K)}catch(x){}form()};return}
z.innerHTML='<div class="box"><span class="chip e">Tu número: '+r.yo.n+'</span><div class="big" style="margin-top:14px">'+r.delante+'</div><p>'+(r.delante===0?'¡Sos el próximo!':(r.delante===1?'persona antes que vos':'personas antes que vos'))+(r.delante?' · unos '+r.minutos+' min':'')+'</p></div><p class="s" style="font-size:13.5px">Dejá esta página abierta: se actualiza sola. También te avisamos por WhatsApp.</p><button class="bt l" id="sal">Me voy de la fila</button>';
document.getElementById('sal').onclick=function(){if(!confirm('¿Salir de la fila?'))return;var x=yo();api({accion:'xt_fila_salir',slug:SL,id:x.id,c:x.c}).then(function(){try{localStorage.removeItem(K)}catch(e){}form()})}}
function tick(){var x=yo();if(!x)return;api({accion:'xt_fila_estado',slug:SL,id:x.id,c:x.c}).then(ver).catch(function(){})}
if(yo()){document.getElementById('z').innerHTML='<div class="box"><span class="chip">Buscando tu lugar…</span></div>';tick()}else form();setInterval(tick,30000);`;
  return xtHtmlBase_(D, 'Fila · ' + nom, h, js);
}
function xtHtmlFilaPanel_(D, L, k) {
  D.__api = L.api;
  const nom = D.cfg.nombre_local || '', link = nlLinkLocal_(L.pub || nlProp_('PUB_URL'), L.slug, 'fila=1');
  const h = `<div class="top">${tuE_(nom)} · Panel</div><h1>Fila sin turno</h1><p class="s">Llamá al que sigue con un toque: se abre WhatsApp con el mensaje listo. La lista se actualiza sola.</p>
<div class="row" style="margin-bottom:14px"><span id="st" class="chip">…</span><button class="bt l sm" id="tg">…</button></div>
<div id="ls"></div><h2>Anotar a alguien que llegó</h2><div class="row"><input class="in" id="nn" placeholder="Nombre" style="margin:0"><input class="in" id="nw" placeholder="WhatsApp (opcional)" inputmode="tel" style="margin:0"><button class="bt sm" id="na">Anotar</button></div>
<h2>Link para tus clientes</h2><div class="it"><div class="t"><small style="word-break:break-all">${tuE_(link)}</small></div><button class="bt l sm" id="cp">Copiar</button></div><p class="s" style="font-size:13px">Pegalo en tu Instagram o imprimilo con un QR en la puerta.</p>`;
  const js = `var SL=${JSON.stringify(L.slug)},K=${JSON.stringify(k)},LINK=${JSON.stringify(link)},NOM=${JSON.stringify(nom)},R=null;
function q(b){b.slug=SL;b.k=K;return api(b).then(function(r){if(!r.ok){alert(r.error||'No se pudo.');return}R=r;pintar()})}
function pintar(){var l=R.lista,esp=l.filter(function(x){return x.estado==='Esperando'}),otros=l.filter(function(x){return x.estado!=='Esperando'});
document.getElementById('st').className='chip '+(R.abierta?'l':'');document.getElementById('st').textContent=R.abierta?'Fila abierta · '+esp.length+' esperando':'Fila cerrada';document.getElementById('tg').textContent=R.abierta?'Cerrar fila':'Abrir fila';
var f=function(x,i){var msj='Hola '+x.nombre.split(' ')[0]+'! Ya te toca en '+NOM+'. Te esperamos.';return '<div class="it"><div class="t"><b>'+x.n+' · '+esc(x.nombre)+'</b><small>'+esc(x.hora)+(x.serv?' · '+esc(x.serv):'')+(x.estado==='Esperando'?' · espera aprox. '+Math.round(i*R.minutos/R.profes)+' min':' · <span class="chip '+(x.estado==='Llamado'?'l':'')+'">'+esc(x.estado)+(x.llamado?' '+esc(x.llamado):'')+'</span>')+'</small></div><div class="mt" style="justify-content:flex-end">'+
(x.estado==='Esperando'?(x.wa?'<a class="bt sm" target="_blank" rel="noopener" data-op="llamar" data-id="'+esc(x.id)+'" href="https://wa.me/'+esc(x.wa)+'?text='+encodeURIComponent(msj)+'">Llamar</a>':'<button class="bt sm" data-op="llamar" data-id="'+esc(x.id)+'">Llamar</button>')+'<button class="bt l sm" data-op="fue" data-id="'+esc(x.id)+'">Se fue</button>':
x.estado==='Llamado'?'<button class="bt sm" data-op="atendido" data-id="'+esc(x.id)+'">Atendido</button><button class="bt l sm" data-op="volver" data-id="'+esc(x.id)+'">Volver a la fila</button>':'')+'</div></div>'};
document.getElementById('ls').innerHTML=(esp.length?esp.map(f).join(''):'<div class="vacio">No hay nadie esperando.</div>')+(otros.length?'<h2>Hoy</h2>'+otros.slice().reverse().map(f).join(''):'');
document.querySelectorAll('[data-op]').forEach(function(b){b.onclick=function(){q({accion:'xt_fila_cambiar',id:b.getAttribute('data-id'),op:b.getAttribute('data-op')});return true}})}
document.getElementById('tg').onclick=function(){q({accion:'xt_fila_abrir',abierta:!R.abierta})};
document.getElementById('na').onclick=function(){var n=document.getElementById('nn').value.trim();if(n.length<2)return;q({accion:'xt_fila_panel',nombre:n,whatsapp:document.getElementById('nw').value}).then(function(){document.getElementById('nn').value='';document.getElementById('nw').value=''})};
document.getElementById('cp').onclick=function(){try{navigator.clipboard.writeText(LINK);this.textContent='Copiado'}catch(e){}};
q({accion:'xt_fila_panel'});setInterval(function(){q({accion:'xt_fila_panel'})},20000);`;
  return xtHtmlBase_(D, 'Fila · ' + nom, h, js);
}
function xtHtmlDup_(ss, D, L, k) {
  D.__api = L.api;
  const g = xtRepetidos_(ss), nom = D.cfg.nombre_local || '';
  const h = `<div class="top">${tuE_(nom)} · Panel</div><h1>Clientes repetidos</h1><p class="s">A veces la misma persona queda anotada dos veces (por ejemplo con 11 15 y con 549 11). Elegí qué ficha queda: se juntan las visitas, las notas y el historial de turnos.</p><div id="ls"></div>`;
  const js = `var SL=${JSON.stringify(L.slug)},K=${JSON.stringify(k)},G=${JSON.stringify(g)};
function pintar(){document.getElementById('ls').innerHTML=G.length?G.map(function(x,i){return '<h2>'+esc(x.por)+'</h2>'+x.filas.map(function(f,j){return '<label class="it" style="cursor:pointer"><input type="radio" name="g'+i+'" value="'+f.fila+'"'+(j===0?' checked':'')+' style="width:18px;height:18px;accent-color:var(--c)"><div class="t"><b>'+esc(f.nombre||'Sin nombre')+'</b><small>'+esc(f.wa||'sin número')+' · '+f.visitas+' visitas'+(f.ultimo?' · último '+esc(f.ultimo):'')+(f.notas?'<br>'+esc(f.notas):'')+'</small></div></label>'}).join('')+'<button class="bt" data-g="'+i+'">Unir estas '+x.filas.length+' fichas</button>'}).join(''):'<div class="vacio">No hay clientes repetidos. ¡Todo en orden!</div>';
document.querySelectorAll('[data-g]').forEach(function(b){b.onclick=function(){var i=+b.getAttribute('data-g'),x=G[i],queda=+document.querySelector('input[name=g'+i+']:checked').value;
if(!confirm('¿Unir '+x.filas.length+' fichas en una? Esto no se puede deshacer.'))return;b.disabled=true;b.textContent='Uniendo…';
api({accion:'xt_dup_unir',slug:SL,k:K,filas:x.filas.map(function(f){return f.fila}),queda:queda}).then(function(r){if(!r.ok){alert(r.error||'No se pudo.');b.disabled=false;b.textContent='Unir';return}location.reload()})}})}
pintar();`;
  return xtHtmlBase_(D, 'Clientes repetidos · ' + nom, h, js);
}

// ── Panel de turnos: botones Fila y Repetidos ──
function xtPanelUi_(D, L, k) {
  try {
    const T = tuLocales_()[L.slug]; if (!T) return '';
    const ss = SpreadsheetApp.openById(T.sheet), base = L.pub || nlProp_('PUB_URL');
    const fila = D.barber || xtFilaActiva_(D) || !!ss.getSheetByName('Fila'), rep = xtRepetidos_(ss).length;
    const b = [];
    if (fila) b.push(['Fila', nlLinkLocal_(base, L.slug, 'fila=panel&k=' + encodeURIComponent(k))]);
    if (rep) b.push(['Repetidos (' + rep + ')', nlLinkLocal_(base, L.slug, 'dup=1&k=' + encodeURIComponent(k))]);
    if (!b.length) return '';
    return '<script>(function(){var nav=document.querySelector(".nav");if(!nav)return;' + JSON.stringify(b) +
      '.forEach(function(x){var a=document.createElement("a");a.className="tm-btn";a.textContent=x[0];a.href=x[1];a.target="_blank";a.rel="noopener";a.style.cssText="text-decoration:none;color:inherit;font-weight:600;font-size:13px;padding:6px 10px;border:1px solid var(--line);border-radius:99px;margin-left:6px";nav.appendChild(a)})})();</script>';
  } catch (e) { console.log('xtPanelUi_: ' + e); return ''; }
}

// ── Solo editor: datos ficticios en las demos ──
function xtConfig_(ss, o) { Object.keys(o).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: o[k] }, true)); }
function xtServicios_(ss, f) {
  const sh = ss.getSheetByName('Servicios'), h = nlEncabezados_(sh);
  nlLeer_(ss, 'Servicios').forEach(r => { const o = f(r); if (o) nlEscribirFila_(sh, h, r.row_number, o); });
}
function xtSiVacia_(ss, hoja, filas, clave) {
  const ya = nlLeer_(ss, hoja).map(r => String(r[clave] || '').trim()).filter(String);
  filas.forEach(o => { if (ya.indexOf(String(o[clave])) < 0) nlAgregar_(ss, hoja, o, clave); });
}
function xtServ_(ss, re) { const r = nlLeer_(ss, 'Servicios').find(x => re.test(String(x.Servicio || ''))); return r ? String(r.Servicio).trim() : ''; }
function xtDemos() {
  const L = tuLocales_(), hoy = beDmy_(Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd')), en30 = beDmy_(beIsoMasDias_(30)), log = [];
  // Peluquería: Estudio Bruma
  if (L['estudio-bruma']) { const ss = SpreadsheetApp.openById(L['estudio-bruma'].sheet); beMigrar_(ss.getId());
    xtConfig_(ss, { sena_alias: 'estudio.bruma.demo', sena_minutos: 60, sena_desde_min: 90, sena_auto: '20%', gift_montos: '15000, 25000, 40000', gift_vence_dias: 90 });
    xtServicios_(ss, r => /color|mecha|balay|decolor|alisad|keratin|(^|[^i])permanente/i.test(r.Servicio) ? { Consentimiento: 'Sí' } : null);
    const brush = xtServ_(ss, /brushing|peinado/i) || xtServ_(ss, /corte/i), trat = xtServ_(ss, /tratamiento|hidrat|nutric/i) || brush;
    xtSiVacia_(ss, 'Packs', [{ Pack: 'Pack 4 brushing', Servicio: brush, Sesiones: 4, Precio: 32000, 'Vence (días)': 60, 'Descripción': 'Ideal para eventos o la semana.', Activo: 'Sí' },
      { Pack: 'Pack 3 tratamientos', Servicio: trat, Sesiones: 3, Precio: 45000, 'Vence (días)': 90, 'Descripción': 'Uno por mes para el pelo dañado.', Activo: 'Sí' }], 'Pack');
    xtSiVacia_(ss, 'Packs_Clientes', [{ WhatsApp: '5491100000101', Nombre: 'Lucía Prueba', Pack: 'Pack 4 brushing', Servicio: brush, Sesiones: 4, Desde: hoy, Vence: beDmy_(beIsoMasDias_(60)), Pagado: 'Sí', Notas: 'Dato ficticio' }], 'WhatsApp');
    xtSiVacia_(ss, 'Gift_Cards', [{ Para: 'Ana Prueba', De: 'Martín Prueba', Monto: 25000, Mensaje: '¡Feliz cumple! Date un mimo.', Notas: 'Dato ficticio' }], 'Para');
    beGiftCompletar_(ss, { slug: 'estudio-bruma', pub: nlProp_('PUB_URL') }); log.push('bruma ok'); }
  // Barbería: Fierro (abono mensual + fila)
  if (L['barberia-fierro']) { const ss = SpreadsheetApp.openById(L['barberia-fierro'].sheet); beMigrar_(ss.getId()); xtFilaHoja_(ss);
    xtConfig_(ss, { sena_alias: 'barberia.fierro.demo', sena_minutos: 45, sena_desde_min: 60, sena_auto: 3000, gift_montos: '12000, 20000', fila_activa: 'Sí', fila_min_persona: 30, fila_max: 20 });
    const corte = xtServ_(ss, /^corte/i) || xtServ_(ss, /corte/i), combo = xtServ_(ss, /barba/i) || corte;
    xtSiVacia_(ss, 'Packs', [{ Pack: 'Abono mensual · 4 cortes', Servicio: corte, Sesiones: 4, Precio: 36000, 'Vence (días)': 30, 'Descripción': 'Pagás una vez por mes y venís cada semana. Sin seña.', Activo: 'Sí' },
      { Pack: 'Abono corte + barba · 4', Servicio: combo, Sesiones: 4, Precio: 52000, 'Vence (días)': 30, 'Descripción': 'Corte y barba todas las semanas.', Activo: 'Sí' }], 'Pack');
    xtSiVacia_(ss, 'Packs_Clientes', [{ WhatsApp: '5491100000301', Nombre: 'Mateo Prueba', Pack: 'Abono mensual · 4 cortes', Servicio: corte, Sesiones: 4, Desde: hoy, Vence: en30, Pagado: 'Sí', Notas: 'Dato ficticio' }], 'WhatsApp');
    xtSiVacia_(ss, 'Gift_Cards', [{ Para: 'Nico Prueba', De: 'Sofi Prueba', Monto: 20000, Mensaje: 'Para que vayas facha.', Notas: 'Dato ficticio' }], 'Para');
    beGiftCompletar_(ss, { slug: 'barberia-fierro', pub: nlProp_('PUB_URL') });
    if (!xtFilaHoy_(ss).length) [['Juan Prueba', '5491199990201'], ['Leo Prueba', '5491199990202'], ['Tomi Prueba', '']].forEach((p, i) =>
      nlAgregar_(ss, 'Fila', { ID: 'F-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd') + '-0' + (i + 1), 'Número': i + 1, Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'),
        Hora: Utilities.formatDate(new Date(), NL_TZ, 'HH:mm'), Nombre: p[0], WhatsApp: p[1], Servicio: corte, Estado: 'Esperando', Notas: 'Dato ficticio' }, 'ID'));
    log.push('fierro ok'); }
  // Canchas: Complejo Ficticio
  if (L['complejo-ficticio']) { const ss = SpreadsheetApp.openById(L['complejo-ficticio'].sheet); beMigrar_(ss.getId());
    xtConfig_(ss, { sena_alias: 'complejo.ficticio.demo', sena_minutos: 30, gift_montos: '20000, 40000', gift_vence_dias: 120 });
    xtServicios_(ss, r => ({ 'Seña ($)': /p[aá]del|tenis/i.test(r.Servicio + ' ' + r['Categoría']) ? 6000 : 10000 }));
    const padel = xtServ_(ss, /p[aá]del/i) || xtServ_(ss, /./), futbol = xtServ_(ss, /f[uú]tbol|f5|f7/i) || padel;
    xtSiVacia_(ss, 'Packs', [{ Pack: 'Abono pádel · 4 turnos', Servicio: padel, Sesiones: 4, Precio: 64000, 'Vence (días)': 30, 'Descripción': 'Tu turno fijo del mes, sin seña.', Activo: 'Sí' },
      { Pack: 'Abono fútbol · 4 turnos', Servicio: futbol, Sesiones: 4, Precio: 120000, 'Vence (días)': 30, 'Descripción': 'Para el grupo de los jueves.', Activo: 'Sí' }], 'Pack');
    xtSiVacia_(ss, 'Gift_Cards', [{ Para: 'Fede Prueba', De: 'Los pibes del jueves', Monto: 40000, Mensaje: 'Feliz cumple, crack.', Notas: 'Dato ficticio' }], 'Para');
    beGiftCompletar_(ss, { slug: 'complejo-ficticio', pub: nlProp_('PUB_URL') }); log.push('complejo ok'); }
  // Restaurante: La Esquina (seña de reservas grandes y promos)
  const R = typeof nlLocales_ === 'function' ? nlLocales_()['la-esquina'] : null;
  if (R) { const ss = SpreadsheetApp.openById(R.sheet);
    xtConfig_(ss, { sena_activa: 'Sí', sena_por_persona: 2000, sena_desde_personas: 6, alias_pago: 'la.esquina.demo' });
    if (typeof ppHoja_ === 'function') ppHoja_(ss, 'Promociones', PP_PROMO_COLS, 'Promos de la carta. Tipo: 2x1, Segunda unidad, Descuento o Combo. Días: Todos o Lun, Mar…');
    const platos = nlLeer_(ss, 'Menú').filter(r => String(r.Plato || '').trim() && tuSi_(r.Disponible)).map(r => String(r.Plato).trim());
    if (platos.length >= 2 && !nlLeer_(ss, 'Promociones').length) {
      nlAgregar_(ss, 'Promociones', { Nombre: 'Martes 2x1', Tipo: '2x1', Platos: platos[0], 'Días': 'Mar', Activa: 'Sí' }, 'Nombre');
      nlAgregar_(ss, 'Promociones', { Nombre: 'Segunda al 50%', Tipo: 'Segunda unidad', Platos: platos[1], Porcentaje: 50, 'Días': 'Todos', Activa: 'Sí' }, 'Nombre');
    }
    log.push('esquina ok'); }
  CacheService.getScriptCache().remove('tu_locales');
  Logger.log(log.join(' · '));
}

// Solo editor: prueba con datos ficticios (no manda mensajes). Deja las pruebas canceladas.
function probarExtrasTurnos() {
  const W = '5491199990211', log = (t, o) => console.log(t + ': ' + JSON.stringify(o).slice(0, 1200));
  const b = botManejar_('bot_local', { slug: 'estudio-bruma', whatsapp: W }); console.log(String(b.contexto || '').split('SEÑA PARA RESERVAR')[1] || 'sin bloque seña');
  const ss = SpreadsheetApp.openById(tuLocales_()['estudio-bruma'].sheet), D = tuDatos_(ss);
  const largo = D.servicios.find(s => s.online && s.sena), cons = D.servicios.find(s => s.online && s.cons);
  [largo, cons].filter(Boolean).forEach(S => {
    const d = botManejar_('bot_disponible', { slug: 'estudio-bruma', servicio: S.nombre }); log('disponible ' + S.nombre, { sena: d.sena, cons: d.requiere_consentimiento, dia: d.dias && d.dias[0] });
    if (!d.dias || !d.dias[0]) return;
    const h = d.dias[0].horarios[0].split(' ')[0], base = { slug: 'estudio-bruma', servicio: S.nombre, fecha: d.dias[0].iso, hora: h, nombre: 'Prueba Seña', whatsapp: W };
    const t1 = botManejar_('bot_turno', base); log('turno sin consentimiento', t1);
    const t2 = t1.ok ? t1 : botManejar_('bot_turno', Object.assign({}, base, { consentimiento: 'sí', notas: 'Consentimiento aceptado por WhatsApp' })); log('turno', t2);
    if (t2.ok) nlActualizar_(ss, 'Turnos', 'ID', { ID: t2.id, Estado: 'Cancelado', Notas: 'Prueba del bot (cancelada)' }, false);
  });
  const e = botManejar_('bot_local', { slug: 'la-esquina', whatsapp: W }); console.log((String(e.contexto || '').match(/PROMOS[\s\S]*/) || ['sin promos'])[0].slice(0, 900));
  const f = botManejar_('bot_local', { slug: 'barberia-fierro', whatsapp: W }); console.log((String(f.contexto || '').match(/ABONOS[\s\S]*/) || ['sin abonos'])[0].slice(0, 900));
  const F = tuLocales_()['barberia-fierro'], sf = SpreadsheetApp.openById(F.sheet), DF = tuDatos_(sf);
  log('fila estado', xtFilaEstado_(DF, sf, ''));
  log('repetidos bruma', xtRepetidos_(ss).map(g => g.por + ': ' + g.filas.map(x => x.nombre + ' ' + x.wa).join(' / ')));
}
