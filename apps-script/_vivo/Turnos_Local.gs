// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Página y panel para negocios con turnos (peluquería, barbería, estética)
// Comparte la web app con Pagina_Local.gs: doGet/doPost le pasan acá los locales con Rubro = Turnos.
// ════════════════════════════════════════════════════════════════════════════
const TU_DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const TU_DCORTO = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const TU_MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ── Registro: los locales con Rubro "Turnos" en Nodelico_Locales ──
function tuLocales_() {
  const cache = CacheService.getScriptCache(), c = cache.get('tu_locales');
  if (c) return JSON.parse(c);
  const id = nlProp_('LOCALES_ID'), m = {};
  if (id) nlLeer_(SpreadsheetApp.openById(id), 'Locales').forEach(r => {
    const slug = String(r.Slug || '').toLowerCase().trim();
    if (slug && r.Planilla && /^turnos$/i.test(String(r.Rubro || '').trim()) && !/^no$/i.test(String(r.Activo || ''))) m[slug] = { sheet: String(r.Planilla).trim(), cid: String(r.Comercio_ID || '').trim() };
  });
  cache.put('tu_locales', JSON.stringify(m), 600);
  return m;
}

// Devuelve la respuesta si el local es de turnos; si no, null (sigue el flujo de restaurantes).
function tuDespachar_(e, body) {
  const q = (e && e.parameter) || {};
  const slug = String(body.slug || q.l || '').toLowerCase().trim();
  if (!slug) return null;
  const T = tuLocales_()[slug];
  if (!T) return null;
  let r;
  try { r = body.accion === 'tu_galeria' ? { resp: exGaleriaTu_(body, Object.assign({ slug }, T)) } : tuManejar_(q, body, Object.assign({ slug }, T)); }
  catch (err) { console.error(err && err.stack || err); r = { resp: { ok: false, error: /lock|bloqueo|espera/i.test(String(err && err.message || err)) ? 'Hay mucha gente reservando a la vez. Probá de nuevo en unos segundos.' : 'Algo falló. Probá de nuevo en un momento.' } }; }
  if (typeof cjAnotar_ === 'function') cjAnotar_(body, Object.assign({ slug }, T), r); // Caja_Turnos.gs: historial
  return nlSalida_(r, e);
}

// ── Fechas (Argentina, UTC-3 fijo) ──
function tuHoy_() { return Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd'); }
function tuAhoraMin_() { const p = Utilities.formatDate(new Date(), NL_TZ, 'HH:mm').split(':'); return +p[0] * 60 + +p[1]; }
function tuSumarDias_(iso, n) { const p = iso.split('-'); return Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n, 15)), 'UTC', 'yyyy-MM-dd'); }
function tuDiaSemana_(iso) { const p = iso.split('-'); return +Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 15)), 'UTC', 'u'); }
function tuIsoDe_(v) { const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : ''; }
function tuEtiqueta_(iso) { const p = iso.split('-'); return TU_DCORTO[tuDiaSemana_(iso)] + ' ' + (+p[2]) + ' ' + TU_MES[+p[1] - 1]; }
function tuMin_(h) { const m = String(h || '').match(/(\d{1,2})(?::(\d{2}))?/); return m ? +m[1] * 60 + (+m[2] || 0) : -1; }
function tuHora_(n) { return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2); }
function tuRangos_(txt) {
  const out = [];
  String(txt || '').split(/[,;y]+/).forEach(p => {
    const m = p.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|a|–)\s*(\d{1,2})(?:[:.](\d{2}))?/);
    if (m) { const a = +m[1] * 60 + (+m[2] || 0), b = +m[3] * 60 + (+m[4] || 0); if (b > a) out.push([a, b]); }
  });
  return out;
}
function tuNum_(v) { return Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0; }
function tuSi_(v) { return v === true || /^(true|s[ií])$/i.test(String(v == null ? '' : v).trim()); }
function tuPlata_(n) { return '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

// ── Lectura de la planilla ──
function tuDatos_(ss) {
  const cfg = {}, F = typeof nlLeerVarias_ === 'function' ? nlLeerVarias_(ss, ['Configuración', 'Profesionales', 'Servicios']) : null; // Lectura_Rapida.gs: las tres en un pedido
  (F ? F['Configuración'] : nlLeer_(ss, 'Configuración')).forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  const profes = (F ? F.Profesionales : nlLeer_(ss, 'Profesionales')).filter(r => r.Profesional && tuSi_(r.Activo)).map(r => ({
    nombre: String(r.Profesional).trim(), esp: r.Especialidad || '', dias: TU_DIAS.map(d => d ? tuRangos_(r[d]) : [])
  }));
  const todos = profes.map(p => p.nombre);
  const sinDeducir = /barber|cancha|complejo|p[aá]del|f[uú]tbol/i.test(String(cfg.tipo_negocio || '')); // en barberías y canchas "Todos" es todos
  const servicios = (F ? F.Servicios : nlLeer_(ss, 'Servicios')).filter(r => r.Servicio && tuSi_(r.Disponible)).map(r => {
    const lista = String(r.Profesionales || '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
    let quienes = !lista.length || lista.some(s => /^todos$/i.test(s)) ? (sinDeducir ? todos : tuQuienesPorEspecialidad_({ nombre: String(r.Servicio), cat: r['Categoría'] || '', desc: r['Descripción'] || '' }, profes)) : lista.filter(n => todos.indexOf(n) >= 0);
    if (!quienes.length) quienes = todos;
    return { cat: r['Categoría'] || 'Otros', nombre: String(r.Servicio).trim(), desc: r['Descripción'] || '', dur: tuNum_(r['Duración (min)']) || 30,
      precio: tuNum_(r.Precio), desde: tuSi_(r['Precio desde']), online: tuSi_(r.Online), profes: quienes, volver: tuNum_(r['Volver cada (días)']), antes: String(r['Antes de venir'] || '').trim(), cuidados: String(r['Cuidados después'] || '').trim(), sena: beSenaServ_(r, cfg), cons: tuSi_(r['Consentimiento']), tipo: tuTipoFicha_({ cat: r['Categoría'] || '', nombre: String(r.Servicio), ficha: r.Ficha }) };
  });
  const OUT = { cfg, profes, servicios, barber: /barber/i.test(String(cfg.tipo_negocio || '')), cancha: /cancha|complejo|p[aá]del|f[uú]tbol|tenis/i.test(String(cfg.tipo_negocio || '')), estetica: !/barber|cancha|complejo|p[aá]del|f[uú]tbol/i.test(String(cfg.tipo_negocio || '')) && /est[eé]tic|u[ñn]as|nail|pesta[ñn]|lash|ceja|depila|cosm[eé]t|\bspa\b|facial|belleza/i.test(String(cfg.tipo_negocio || '')) };
  if (OUT.cancha && typeof caDatos_ === 'function') caDatos_(OUT, ss); // Canchas.gs
  OUT.lavadero = typeof lvEs_ === 'function' && lvEs_(cfg.tipo_negocio); if (OUT.lavadero) lvDatos_(OUT, ss); // Lavadero.gs
  // Feriados nacionales (19/12): cerrados salvo que Configuración › abre_feriados diga Sí. Canchas y lavaderos abren por defecto.
  TU_ABRE_FERIADOS = String(cfg.abre_feriados || '').trim() ? tuSi_(cfg.abre_feriados) : !!(OUT.cancha || OUT.lavadero);
  return OUT;
}
// Feriados nacionales de Argentina (inamovibles y trasladables ya movidos al lunes según la Ley 27.399).
// Revisar cada año con el decreto de feriados. Un día puntual se abre con una fila en Fechas_Especiales cuyo Motivo diga "Abierto".
var TU_ABRE_FERIADOS = false, TU_SS = null, TU_FILA = null;
const TU_FERIADOS = {
  '2026-12-08': 'Inmaculada Concepción', '2026-12-25': 'Navidad',
  '2027-01-01': 'Año Nuevo', '2027-02-08': 'Carnaval', '2027-02-09': 'Carnaval', '2027-03-24': 'Día de la Memoria', '2027-03-26': 'Viernes Santo',
  '2027-04-02': 'Malvinas', '2027-05-01': 'Día del Trabajador', '2027-05-25': 'Revolución de Mayo', '2027-06-20': 'Día de la Bandera', '2027-06-21': 'Paso a la Inmortalidad de Güemes',
  '2027-07-09': 'Día de la Independencia', '2027-08-16': 'Paso a la Inmortalidad de San Martín', '2027-10-11': 'Día del Respeto a la Diversidad Cultural',
  '2027-11-20': 'Día de la Soberanía Nacional', '2027-12-08': 'Inmaculada Concepción', '2027-12-25': 'Navidad'
};
// Ocupado por profesional y día: turnos no cancelados + bloqueos de Fechas_Especiales.
function tuOcupado_(ss, desde, hasta) {
  const occ = {}, add = (iso, p, a, b) => { const k = iso + '|' + p; (occ[k] = occ[k] || []).push([a, b]); };
  nlLeer_(ss, 'Turnos').forEach(r => {
    if (!r.ID || /cancel/i.test(r.Estado || '') || beSenaVencida_(r, ss)) return;
    const iso = tuIsoDe_(r.Fecha); if (!iso || iso < desde || iso > hasta) return;
    const a = tuMin_(r.Hora); if (a < 0) return;
    add(iso, String(r.Profesional || '').trim(), a, a + (tuNum_(r['Duración (min)']) || 30));
  });
  if (typeof caFijosOcupado_ === 'function') caFijosOcupado_(ss, desde, hasta, add); // Canchas.gs: turnos fijos
  const bloq = [], abiertos = {};
  nlLeer_(ss, 'Fechas_Especiales').forEach(r => {
    const iso = tuIsoDe_(r.Fecha); if (!iso || iso < desde || iso > hasta) return;
    const a = tuMin_(r.Desde), b = tuMin_(r.Hasta), p = String(r.Profesional || 'Todos').trim() || 'Todos';
    if (/abiert|abre/i.test(String(r.Motivo || ''))) { abiertos[iso] = 1; return; } // feriado que este local abre
    bloq.push({ iso, p, a: a < 0 ? 0 : a, b: b < 0 ? 1440 : b, motivo: r.Motivo || '' });
  });
  if (!TU_ABRE_FERIADOS) Object.keys(TU_FERIADOS).forEach(iso => { if (iso >= desde && iso <= hasta && !abiertos[iso]) bloq.push({ iso, p: 'Todos', a: 0, b: 1440, motivo: 'Feriado: ' + TU_FERIADOS[iso] }); });
  return { occ, bloq };
}
function tuLibre_(O, iso, prof, a, b) {
  if ((O.occ[iso + '|' + prof] || []).some(x => a < x[1] && b > x[0])) return false;
  return !O.bloq.some(x => x.iso === iso && (x.p === 'Todos' || x.p === prof) && a < x.b && b > x.a);
}
// Cada cuántos minutos se ofrecen horarios (Configuración › turno_intervalo_min). 5 a 480 min, de a 5; si no hay valor, 30.
function tuPaso_(cfg) { const n = Math.round(tuNum_(cfg && cfg.turno_intervalo_min) / 5) * 5; return n >= 5 && n <= 480 ? n : 30; }
// Primer horario de un tramo: si el intervalo entra justo en la hora (15, 20, 30, 60) se alinea al reloj (9:30, 10:00…);
// si no (45, 90, 2 h, 3 h…) arranca a la hora en que abre: 9:00, 11:00, 13:00.
function tuPrimerSlot_(ini, paso) { return 60 % paso === 0 ? Math.ceil(ini / paso) * paso : Math.ceil(ini / 5) * 5; }
// Horarios libres para un servicio. prof = nombre o '' (primer disponible).
function tuDisponible_(D, O, servicio, prof, dias) {
  const S = D.servicios.find(s => s.nombre === servicio); if (!S) return [];
  const quienes = prof ? S.profes.filter(n => n === prof) : S.profes;
  const paso = tuPaso_(D.cfg);
  const minimo = tuAhoraMin_() + (tuNum_(D.cfg.turno_anticipacion_horas) || 0) * 60;
  const hoy = tuHoy_(), out = [];
  for (let i = 0; i < dias.length; i++) {
    const iso = dias[i], u = tuDiaSemana_(iso), dIdx = Math.round((Date.parse(iso) - Date.parse(hoy)) / 864e5), slots = {};
    quienes.forEach(n => {
      const P = D.profes.find(p => p.nombre === n); if (!P) return;
      P.dias[u].forEach(rg => {
        for (let t = tuPrimerSlot_(rg[0], paso); t + S.dur <= rg[1]; t += paso) {
          if (dIdx * 1440 + t < minimo) continue;
          if (!slots[t] && tuLibre_(O, iso, n, t, t + S.dur)) slots[t] = n;
        }
      });
    });
    const hs = Object.keys(slots).map(Number).sort((a, b) => a - b).map(t => ({ h: tuHora_(t), p: slots[t] }));
    out.push({ iso, label: tuEtiqueta_(iso), slots: hs });
  }
  return out;
}
function tuVentana_(D) { const n = Math.min(Math.max(tuNum_(D.cfg.turno_dias_adelante) || 21, 1), 60), h = tuHoy_(), d = []; for (let i = 0; i < n; i++) d.push(tuSumarDias_(h, i)); return d; }
function tuAbiertoAhora_(D) {
  const u = tuDiaSemana_(tuHoy_()), t = tuAhoraMin_(); let hasta = -1, desde = -1;
  D.profes.forEach(p => p.dias[u].forEach(r => { if (t >= r[0] && t < r[1]) hasta = Math.max(hasta, r[1]); else if (r[0] > t && (desde < 0 || r[0] < desde)) desde = r[0]; }));
  return hasta > 0 ? { on: true, txt: 'Abierto · hasta las ' + tuHora_(hasta) } : { on: false, txt: desde > 0 ? 'Cerrado · hoy abre a las ' + tuHora_(desde) : 'Cerrado por hoy' };
}

// ── Router ──
function tuManejar_(q, b, T) {
  const ss = SpreadsheetApp.openById(T.sheet), D = tuDatos_(ss), cfg = D.cfg;
  TU_SS = ss; TU_FILA = null; // 19/12: el historial (Caja_Turnos.gs) reusa la planilla y el turno ya leídos en vez de abrirlos de nuevo
  const L = { slug: T.slug, cid: cfg.comercio_id || T.cid, api: nlProp_('API_URL') || ScriptApp.getService().getUrl(), pub: nlProp_('PUB_URL') || '', panel: nlProp_('PANEL_URL') || '' };
  const accion = String(b.accion || ''), esPanel = q.vista === 'salon' || q.vista === 'panel' || /^panel_/.test(accion);
  const cjR = esPanel && typeof cjRol_ === 'function' ? cjRol_(ss, cfg, b.k || q.k) : null; // Caja_Turnos.gs: dueño o profesional
  if (esPanel && !cjR && String(b.k || q.k || '') !== String(cfg.codigo_panel || '-')) return accion ? { resp: { ok: false, error: 'El código del panel no es válido.' } } : { html: NL_NOEXISTE };
  const lock = f => { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } };
  if (typeof avManejar_ === 'function') { const rv = avManejar_(q, b, T, ss, D, L, cjR); if (rv) return rv; } // Agenda_Vistas.gs: semana y mes (solo lectura)
  if (typeof cjManejar_ === 'function') { const rj = cjManejar_(q, b, T, ss, D, L, lock, cjR); if (rj) return rj; } // Caja_Turnos.gs
  if (typeof cbManejarTurnos_ === 'function') { const rcb = cbManejarTurnos_(q, b, T, ss, D, L, lock, cjR); if (rcb) return rcb; } // Controles_Bot.gs
  if (typeof clManejar_ === 'function') { const rc = clManejar_(q, b, T, ss, D, L, lock); if (rc) return rc; } // Clases.gs
  if (typeof tmManejar_ === 'function') { const rt = tmManejar_(q, b, T, ss, D, L, lock); if (rt) return rt; } // Temas.gs
  if (typeof beManejar_ === 'function') { const rb = beManejar_(q, b, T, ss, D, L, lock); if (rb) return rb; } // Belleza.gs
  if (typeof mpManejar_ === 'function') { const rm = mpManejar_(q, b, T, ss, D, L, lock); if (rm) return rm; } // Cobros_MP.gs
  if (typeof caManejar_ === 'function') { const ra = caManejar_(q, b, T, ss, D, L, lock); if (ra) return ra; } // Canchas.gs
  if (typeof lvManejar_ === 'function') { const rl = lvManejar_(q, b, T, ss, D, L, lock); if (rl) return rl; } // Lavadero.gs
  if (typeof aqManejar_ === 'function') { const rq = aqManejar_(q, b, T, ss, D, L, lock); if (rq) return rq; } // Alquileres.gs
  if (typeof hoManejar_ === 'function') { const rh = hoManejar_(q, b, T, ss, D, L, lock, cjR); if (rh) return rh; } // Horarios.gs

  if (!accion) {
    if (q.vista === 'manifest') return { raw: JSON.stringify({ name: cfg.nombre_local || 'Panel', short_name: 'Panel', start_url: (L.panel || '') + '?l=' + T.slug + '&k=' + cfg.codigo_panel, display: 'standalone', background_color: '#FBF7F1', theme_color: '#FBF7F1' }) };
    if (esPanel) return { html: tuHtmlPanel_(D, L, cfg.codigo_panel), titulo: (cfg.nombre_local || '') + ' · Panel' };
    return { html: tuHtmlPagina_(D, L, q.t ? tuMiTurno_(ss, D, { t: q.t, c: q.cod || q.c }) : null), titulo: cfg.nombre_local || '' };
  }

  if (accion === 'tu_disponible') {
    if (!tuSi_(cfg.mod_turnos ?? 'Sí')) return { resp: { ok: false, error: 'Por ahora los turnos se sacan por WhatsApp.' } };
    const dias = tuVentana_(D), O = tuOcupado_(ss, dias[0], dias[dias.length - 1]);
    const out = tuDisponible_(D, O, String(b.servicio || ''), String(b.profesional || ''), dias);
    if (D.cancha && typeof caSlots_ === 'function') caSlots_(D, String(b.servicio || ''), out); // Canchas.gs
    return { resp: { ok: true, dias: out } };
  }

  if (accion === 'tu_reservar' || accion === 'panel_nuevo') {
    const panel = accion === 'panel_nuevo';
    let nombre = String(b.nombre || '').trim().slice(0, 60), wa = String(b.whatsapp || '').replace(/\D/g, '').slice(0, 15);
    const cambio = !panel && b.cambiar ? tuBuscarTurno_(ss, b.cambiar.t, b.cambiar.c) : null;
    if (!panel && b.cambiar) {
      if (!cambio) return { resp: { ok: false, error: 'No encontramos el turno que querés cambiar.' } };
      if (!tuMiTurno_(ss, D, b.cambiar).puede) return { resp: { ok: false, error: 'Este turno ya no se puede cambiar online. Escribinos por WhatsApp.' } };
      nombre = String(cambio.Nombre || nombre).slice(0, 60); wa = tuWa_(cambio.WhatsApp) || wa;
    }
    let S = D.servicios.find(s => s.nombre === String(b.servicio || ''));
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? String(b.fecha) : '', hora = tuMin_(b.hora);
    if (!S || (!panel && !S.online)) return { resp: { ok: false, error: 'Elegí un servicio de la lista.' } };
    if (!iso || hora < 0) return { resp: { ok: false, error: 'Elegí día y horario.' } };
    if (D.cancha && typeof caPrecio_ === 'function') S = caPrecio_(D, S, iso, hora); // Canchas.gs: precio por horario
    if (D.lavadero && typeof lvReservar_ === 'function') { b.accion = accion; S = lvReservar_(D, S, b); if (!S) return { resp: { ok: false, error: 'Ese servicio no se hace para ese vehículo. Elegí otro.' } }; } // Lavadero.gs: precio por vehículo
    if (nombre.length < 2) return { resp: { ok: false, error: 'Escribí tu nombre.' } };
    if (!panel && wa.length < 10) return { resp: { ok: false, error: 'Revisá el WhatsApp: con código de área, sin 0 ni 15.' } };
    if (!panel && !cambio && S.cons && b.consentimiento !== true) return { resp: { ok: false, error: 'Para este tratamiento tenés que aceptar el consentimiento.' } };
    if (!panel && !cambio && S.sena && typeof beSinSenaPorPack_ === 'function') S = beSinSenaPorPack_(ss, wa, S); // Belleza.gs
    return lock(() => {
      let prof = String(b.profesional || '').trim();
      if (!panel) {
        if (!cambio && nlLeer_(ss, 'Turnos').filter(r => String(r.WhatsApp).replace(/\D/g, '') === wa && /confirm/i.test(r.Estado || '') && tuIsoDe_(r.Fecha) >= tuHoy_()).length >= 3)
          return { resp: { ok: false, error: 'Ya tenés 3 turnos por venir. Para sacar otro, escribinos por WhatsApp.' } };
        const O = tuOcupado_(ss, iso, iso), dia = tuDisponible_(D, O, S.nombre, prof, [iso])[0], slot = dia && dia.slots.find(s => s.h === tuHora_(hora));
        if (!slot) return { resp: { ok: false, ocupado: true, error: 'Ese horario se acaba de ocupar. Elegí otro.' } };
        prof = slot.p;
      } else {
        if (!prof) prof = S.profes[0] || '';
        if (typeof pdChoquePanel_ === 'function') { const ch = pdChoquePanel_(ss, L, iso, hora, S.dur, prof, b); if (ch) return { resp: ch }; } // Proteger_Datos.gs
      }
      const p = iso.split('-'), id = 'T-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
      nlAgregar_(ss, 'Turnos', { Comercio_ID: L.cid, ID: id, Fecha: (p[2] + '/' + p[1] + '/' + p[0]), Hora: tuHora_(hora), 'Duración (min)': S.dur, Servicio: S.nombre, Profesional: prof,
        Nombre: nombre, WhatsApp: wa, Precio: S.precio, Estado: cambio && /seña/i.test(String(cambio.Estado || '')) ? 'Seña pendiente' : beEstadoNuevo_(S, !!(panel || cambio)), Origen: panel ? 'Panel' : 'Página', Notas: cambio ? 'Cambiado desde el ' + cambio.Fecha + ' ' + cambio.Hora : beNotas_(b, S, panel) }, 'ID');
      if (cambio) nlActualizar_(ss, 'Turnos', 'ID', { ID: cambio.ID, Estado: 'Cancelado', Notas: ((cambio.Notas ? cambio.Notas + ' · ' : '') + 'El cliente lo cambió al ' + (p[2] + '/' + p[1]) + ' ' + tuHora_(hora)).slice(0, 300) }, false);
      if (wa && (panel || b.guardar === true)) {
        const cum = panel ? '' : tuCumple_(b.cumple), con = !panel && TU_CONOCIO.indexOf(String(b.conocio || '')) >= 0 ? String(b.conocio) : '';
        nlActualizar_(ss, 'Clientes', 'WhatsApp', { Comercio_ID: L.cid, WhatsApp: wa, Nombre: nombre, Consentimiento: panel ? undefined : 'Sí', Baja: 'No', 'Cumpleaños': cum || undefined, 'Cómo nos conoció': con || undefined }, true);
      }
      if (D.lavadero && typeof lvGuardar_ === 'function') lvGuardar_(ss, id, b); // Lavadero.gs: vehículo y patente
      nlAvisar_(L, 'turno_nuevo', { id, fecha: tuEtiqueta_(iso), hora: tuHora_(hora), servicio: S.nombre, profesional: prof, nombre, origen: panel ? 'Panel' : 'Página' });
      return { resp: { ok: true, id, fecha: tuEtiqueta_(iso), iso, hora: tuHora_(hora), dur: S.dur, servicio: S.nombre, profesional: prof, precio: S.precio, desde: S.desde,
        mensaje: beMensaje_(catMensaje_(cfg.turno_mensaje, S), cfg, S, !!(panel || cambio), ss, wa), pago: (typeof mpSenaLink_ === 'function' && mpSenaLink_(ss, D, L, S, id, nombre, !!(panel || cambio))) || beLinkPago_(cfg, S, !!(panel || cambio)), waComp: beWaComp_(cfg, S, !!(panel || cambio), tuEtiqueta_(iso) + ' ' + tuHora_(hora), nombre), sena: !panel && !cambio && S.sena ? S.sena : 0, cancelar: tuNum_(cfg.turno_cancelar_horas), link: tuLinkTurno_(L, id), cambio: !!cambio } };
    });
  }

  if (accion === 'tu_mi_cancelar') {
    return lock(() => {
      const mt = tuMiTurno_(ss, D, b); if (mt.error) return { resp: { ok: false, error: mt.error } };
      if (!mt.puede) return { resp: { ok: false, error: 'Este turno ya no se puede cancelar online. Escribinos por WhatsApp.' } };
      const r = tuBuscarTurno_(ss, b.t, b.c);
      nlActualizar_(ss, 'Turnos', 'ID', { ID: r.ID, Estado: 'Cancelado', Notas: ((r.Notas ? r.Notas + ' · ' : '') + 'Cancelado por el cliente').slice(0, 300) }, false);
      nlAvisar_(L, 'turno_cancelado', { id: r.ID, nombre: r.Nombre, fecha: r.Fecha, hora: r.Hora, por: 'cliente' });
      return { resp: { ok: true } };
    });
  }

  if (accion === 'tu_espera') {
    const nombre = String(b.nombre || '').trim().slice(0, 60), wa = tuWa_(b.whatsapp).slice(0, 15), serv = String(b.servicio || '').slice(0, 80);
    if (nombre.length < 2) return { resp: { ok: false, error: 'Escribí tu nombre.' } };
    if (wa.length < 12) return { resp: { ok: false, error: 'Revisá el WhatsApp: con código de área, sin 0 ni 15.' } };
    return lock(() => {
      if (!ss.getSheetByName('Lista_Espera')) tuMigrarExtras_(T.sheet);
      if (tuEspera_(ss).some(x => x.wa === wa && x.servicio === serv)) return { resp: { ok: true, ya: true } };
      nlAgregar_(ss, 'Lista_Espera', { ID: 'E-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss'), 'Fecha alta': tuDdmm_(tuHoy_()), Nombre: nombre, WhatsApp: wa, Servicio: serv,
        Profesional: String(b.profesional || '').slice(0, 40), 'Cuándo le sirve': String(b.cuando || '').slice(0, 160), Estado: 'Esperando' }, 'ID');
      nlAvisar_(L, 'lista_espera', { nombre, servicio: serv });
      return { resp: { ok: true } };
    });
  }

  if (accion === 'tu_opinion') {
    const e = Math.min(5, Math.max(1, parseInt(b.estrellas, 10) || 0));
    nlAgregar_(ss, 'Opiniones', { ID: 'O-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss'), 'Fecha y hora': new Date(), Estrellas: e, Comentario: String(b.comentario || '').slice(0, 500), Profesional: String(b.profesional || '').slice(0, 40), Estado: 'Nueva' }, 'ID');
    if (e <= 3) nlAvisar_(L, 'opinion_baja', { estrellas: e, comentario: String(b.comentario || '').slice(0, 300) });
    return { resp: { ok: true, resena: tuSi_(cfg.mod_resena) ? String(cfg.link_resena || '') : '', alta: e >= 4 } };
  }

  if (accion === 'panel_agenda') {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? String(b.fecha) : tuHoy_();
    const todosT = nlLeer_(ss, 'Turnos'), turnos = todosT.filter(r => r.ID && tuIsoDe_(r.Fecha) === iso).map(r => ({ id: r.ID, hora: tuHora_(tuMin_(r.Hora)), dur: tuNum_(r['Duración (min)']) || 30, servicio: r.Servicio, profesional: r.Profesional,
      nombre: r.Nombre, wa: String(r.WhatsApp || '').replace(/\D/g, ''), precio: tuNum_(r.Precio), estado: r.Estado || 'Confirmado', origen: r.Origen || '', notas: r.Notas || '', tecnica: !!r['Ficha técnica'], fotos: String(r.Fotos || '').split(',').filter(Boolean).length, cobrado: String(r.Cobrado == null ? '' : r.Cobrado).trim() === '' ? null : tuNum_(r.Cobrado), medio: r['Medio de pago'] || '' })).sort((a, b) => a.hora < b.hora ? -1 : 1);
    const cls = {}; nlLeer_(ss, 'Clientes').forEach(c => { const w = tuWa_(c.WhatsApp); if (w) cls[w] = c; });
    const faltas = {}; todosT.forEach(r => { const w = tuWa_(r.WhatsApp); if (w && /no vino/i.test(r.Estado || '')) faltas[w] = (faltas[w] || 0) + 1; });
    turnos.forEach(t => { const c = t.wa ? cls[t.wa] : null; t.tipo = tuTipoDe_(D, t.servicio);
      if (c && c['Alergias o cuidados']) t.alergia = c['Alergias o cuidados'];
      if (c && c.Preferencias) t.pref = c.Preferencias;
      if (t.tipo === 'Color') t.test = tuTestEstado_(c);
      if (t.wa && faltas[t.wa] >= 2) t.faltas = faltas[t.wa];
      t.link = tuLinkTurno_(L, t.id); });
    const O = tuOcupado_(ss, iso, iso), u = tuDiaSemana_(iso);
    const opiniones = nlLeer_(ss, 'Opiniones').filter(r => r.ID && /nueva/i.test(r.Estado || '')).map(r => ({ id: r.ID, cuando: r['Fecha y hora'], estrellas: tuNum_(r.Estrellas), comentario: r.Comentario || '', profesional: r.Profesional || '' })).reverse().slice(0, 30);
    return { resp: { ok: true, iso, label: tuEtiqueta_(iso), hoy: tuHoy_(), ahora: tuHora_(tuAhoraMin_()), turnos, opiniones, espera: tuEspera_(ss).length,
      profes: D.profes.map(p => ({ nombre: p.nombre, horario: p.dias[u].map(r => tuHora_(r[0]) + '–' + tuHora_(r[1])).join(', ') })),
      bloqueos: O.bloq.map(x => ({ p: x.p, desde: x.a ? tuHora_(x.a) : '', hasta: x.b < 1440 ? tuHora_(x.b) : '', motivo: x.motivo })),
      servicios: D.servicios.map(s => ({ nombre: s.nombre, dur: s.dur, profes: s.profes })) } };
  }

  if (accion === 'panel_estado') {
    const est = String(b.estado || ''), id = String(b.id || '');
    if (['Confirmado', 'Llegó', 'No vino', 'Cancelado'].indexOf(est) < 0 || !id) return { resp: { ok: false, error: 'Estado no válido.' } };
    return lock(() => {
      const fila = nlLeer_(ss, 'Turnos').find(r => r.ID === id); if (!fila) return { resp: { ok: false, error: 'No encontré ese turno.' } }; TU_FILA = fila;
      nlActualizar_(ss, 'Turnos', 'ID', { ID: id, Estado: est }, false); beTrasEstado_(ss, fila, est);
      if (est === 'Llegó' && fila.Estado !== 'Llegó' && fila.WhatsApp) {
        const cl = nlLeer_(ss, 'Clientes').find(r => String(r.WhatsApp).replace(/\D/g, '') === String(fila.WhatsApp).replace(/\D/g, ''));
        if (cl) { const p = tuIsoDe_(fila.Fecha).split('-'); nlActualizar_(ss, 'Clientes', 'WhatsApp', { WhatsApp: cl.WhatsApp, Visitas: (tuNum_(cl.Visitas) || 0) + 1, 'Último turno': (p[2] + '/' + p[1] + '/' + p[0]), 'Profesional habitual': fila.Profesional }, false); }
      }
      if (est === 'Cancelado') nlAvisar_(L, 'turno_cancelado', { id, nombre: fila.Nombre, fecha: fila.Fecha, hora: fila.Hora });
      return { resp: { ok: true } };
    });
  }

  if (accion === 'panel_bloquear') return { resp: tuBloquear_(ss, b) };
  if (accion === 'panel_bot') return { resp: tuBot_(ss, D, b) };
  if (accion === 'panel_bot_hacer') return { resp: lock(() => tuBotHacer_(ss, D, b.plan)) };

  if (accion === 'panel_ficha') return { resp: tuFicha_(ss, b) };
  if (accion === 'panel_ficha_guardar') { if (nlEncabezados_(ss.getSheetByName('Clientes')).indexOf('Preferencias') < 0) tuMigrarFicha2_(T.sheet); return { resp: lock(() => tuFichaGuardar_(ss, b, L)) }; }
  if (accion === 'panel_clientes') return { resp: Object.assign(tuVolver_(ss, D), { espera: tuEspera_(ss) }) };
  if (accion === 'panel_espera') { nlActualizar_(ss, 'Lista_Espera', 'ID', { ID: String(b.id || ''), Estado: b.estado === 'Listo' ? 'Listo' : 'Avisado' }, false); return { resp: { ok: true } }; }
  if (accion === 'panel_numeros') return { resp: Object.assign(tuNumeros_(ss, D, String(b.periodo || 'mes')), { conocio: tuConocio_(ss) }) };
  if (accion === 'panel_tecnica') return { resp: tuTecnica_(ss, D, b) };
  if (accion === 'panel_tecnica_guardar' || accion === 'panel_foto') {
    if (nlEncabezados_(ss.getSheetByName('Turnos')).indexOf('Ficha técnica') < 0) tuMigrarFicha2_(T.sheet);
    return { resp: lock(() => accion === 'panel_foto' ? tuFotoGuardar_(ss, b, L) : tuTecnicaGuardar_(ss, D, b)) };
  }
  if (accion === 'panel_avisado' || accion === 'panel_baja') {
    const wa = tuWa_(b.wa); if (!wa) return { resp: { ok: false, error: 'Falta el WhatsApp.' } };
    nlActualizar_(ss, 'Clientes', 'WhatsApp', accion === 'panel_baja' ? { WhatsApp: wa, Baja: b.baja === false ? 'No' : 'Sí' } : { WhatsApp: wa, 'Último aviso': tuDdmm_(tuHoy_()) }, false);
    return { resp: { ok: true } };
  }

  if (accion === 'panel_opinion') {
    nlActualizar_(ss, 'Opiniones', 'ID', { ID: String(b.id || ''), Estado: b.estado === 'Resuelta' ? 'Resuelta' : 'Vista' }, false);
    return { resp: { ok: true } };
  }
  return { resp: { ok: false, error: 'Acción desconocida.' } };
}

function tuJ_(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ''); }
function tuE_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const TU_CSS = `:root{--bg:#FBF7F1;--card:#fff;--ink:#2B2622;--mut:#8A7F75;--line:#E6DCCF;--acc:#8E5A6B;--acc2:#F3E6EA;--ok:#2F6B3A;--okb:#DDEFD8;--bad:#9B2C1F;--badb:#F8D9D4}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--ink);font:15px/1.45 Montserrat,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
input,textarea,select{font:inherit;color:var(--ink);width:100%;border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff}
input:focus,textarea:focus,select:focus{outline:2px solid var(--acc);outline-offset:-1px;border-color:transparent}
.btn{display:block;width:100%;text-align:center;font-weight:600;padding:14px;border-radius:12px;background:var(--acc);color:#fff}
.btn[disabled]{opacity:.5}.btn.sec{background:var(--card);color:var(--ink);border:1px solid var(--line)}
.err{color:var(--bad);font-size:13px;margin-top:10px;min-height:1px}`;

function tuHtmlPagina_(D, L, mi) {
  const TM = tuTema_(D), cfg = D.cfg, est = tuAbiertoAhora_(D), hoyDM = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy');
  const aviso = String(cfg.novedades_fecha || '').trim() === hoyDM ? String(cfg.aviso_del_dia || '').trim() : '';
  const online = tuSi_(cfg.mod_turnos ?? 'Sí') && D.servicios.some(s => s.online);
  const datos = { slug: L.slug, api: L.api, nombre: cfg.nombre_local || '', wa: String(cfg.whatsapp_local || '').replace(/\D/g, ''), cancelar: tuNum_(cfg.turno_cancelar_horas),
    servicios: D.servicios.filter(s => s.online).map(s => ({ cat: s.cat, nombre: s.nombre, desc: s.desc, dur: s.dur, precio: s.precio, desde: s.desde, profes: s.profes, sena: s.sena || 0, cons: !!s.cons })),
    profes: D.profes.map(p => ({ nombre: p.nombre, esp: p.esp })), opinion: tuSi_(cfg.mod_resena), mi: mi || null, txt: TM.txt, conocio: TU_CONOCIO, consTxt: beConsTexto_(cfg) };
  const ic = { cal: '<path d="M4 7h16v13H4zM4 11h16M8 3v4M16 3v4"/>', lista: '<path d="M5 6h14M5 12h14M5 18h9"/>', wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>', ig: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.5"/>', map: '<path d="M12 21s-6-5.4-6-11a6 6 0 0 1 12 0c0 5.6-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>', star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>' };
  const fila = (href, i, t, s, attr) => `<a class="row" href="${href}" ${attr || ''}><span class="ic"><svg viewBox="0 0 24 24">${ic[i]}</svg></span><span class="rt"><b>${tuE_(t)}</b>${s ? '<small>' + tuE_(s) + '</small>' : ''}</span><span class="go">›</span></a>`;
  const gal = exGaleria_(L.slug); datos.galeria = gal; ic.foto = '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/>';
let filas = '';
  if (online) filas += fila('#turno', 'cal', TM.txt.reservar, TM.txt.sub);
  filas += fila('#servicios', 'lista', 'Servicios y precios', D.servicios.length + (D.servicios.length === 1 ? ' servicio' : ' servicios'));
  filas += beFilas_(D, L, fila);
  if (gal.length) filas += fila('#trabajos', 'foto', cfg.galeria_titulo || 'Nuestros trabajos', gal.length + (gal.length === 1 ? ' foto' : ' fotos'));
if (datos.wa) filas += fila('https://wa.me/' + datos.wa, 'wa', 'WhatsApp', 'Consultas, cambios o cancelaciones', 'target="_blank" rel="noopener"');
  if (cfg.instagram) filas += fila('https://instagram.com/' + String(cfg.instagram).replace(/^@/, ''), 'ig', 'Instagram', cfg.instagram, 'target="_blank" rel="noopener"');
  if (cfg.link_maps || cfg.direccion) filas += fila(cfg.link_maps || 'https://maps.google.com/?q=' + encodeURIComponent(cfg.direccion), 'map', 'Cómo llegar', cfg.direccion || '', 'target="_blank" rel="noopener"');
  if (datos.opinion) filas += /^https:\/\//.test(String(cfg.link_resena || '').trim()) && !/DEMO/i.test(String(cfg.link_resena || '').trim()) // 1/12: con link real de Google va directo a la reseña
    ? fila(tuE_(String(cfg.link_resena || '').trim()), 'star', '¿Cómo te fue?', 'Dejanos tu reseña en Google', 'target="_blank" rel="noopener"')
    : fila('#opinar', 'star', '¿Cómo te fue?', 'Contanos en un minuto');

  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="${TM.color}">
<title>${tuE_(cfg.nombre_local)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${TM.fuente}&display=swap" rel="stylesheet">
<style>${TU_CSS}
.wrap{max-width:460px;margin:0 auto;padding:0 16px 40px}
header{background:var(--ink);color:#fff;padding:34px 16px 58px;text-align:center}
header .tipo{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#D8CCBF}
header h1{font-size:28px;font-weight:700;letter-spacing:-.4px;margin:6px 0 12px}
.estado{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:500;background:rgba(255,255,255,.08);border-radius:99px;padding:6px 12px}
.estado i{width:8px;height:8px;border-radius:50%;background:#B9AEA3}.estado.on i{background:#7BC67E;box-shadow:0 0 0 3px rgba(123,198,126,.25)}
.panel{background:var(--card);border:1px solid var(--line);border-radius:16px;margin-top:-34px;overflow:hidden;box-shadow:0 6px 24px rgba(43,38,34,.06)}
.aviso{background:var(--acc2);color:#5E3442;font-size:13px;font-weight:500;padding:12px 16px;border-bottom:1px solid var(--line)}
.row{display:flex;align-items:center;gap:14px;padding:16px;border-bottom:1px solid var(--line)}.row:last-child{border-bottom:0}.row:active{background:#FAF5EE}
.ic{flex:none;width:40px;height:40px;border-radius:12px;background:var(--bg);display:grid;place-items:center}
.ic svg{width:21px;height:21px;fill:none;stroke:var(--acc);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.rt{flex:1;min-width:0}.rt b{display:block;font-weight:600}.rt small{display:block;color:var(--mut);font-size:12.5px;margin-top:1px}.go{color:#C9BDB0;font-size:22px}
footer{text-align:center;font-size:11px;color:#B3A89C;margin-top:28px}
.vista{display:none}.vista.on{display:block}
.top{position:sticky;top:0;z-index:5;background:var(--bg);display:flex;align-items:center;gap:10px;padding:14px 0 10px;border-bottom:1px solid var(--line)}
.top a{font-size:22px;width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:var(--card);border:1px solid var(--line)}.top h2{font-size:18px;font-weight:700}
.paso{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--acc);font-weight:700;margin:22px 0 10px}
.cat{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin:18px 0 6px;font-weight:600}
.op{display:flex;justify-content:space-between;gap:12px;width:100%;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:8px}
.op b{font-weight:600}.op small{display:block;color:var(--mut);font-size:12.5px;margin-top:2px}.op .pr{font-weight:600;white-space:nowrap}
.op.sel{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset;background:#FDF8F9}
.elegido{display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:8px;font-size:14px}
.elegido button{font-size:13px;font-weight:600;color:var(--acc)}
.dias{display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}.dias::-webkit-scrollbar{display:none}
.dia{flex:none;width:64px;padding:10px 0;border-radius:14px;background:var(--card);border:1px solid var(--line);text-align:center}
.dia b{display:block;font-size:18px}.dia small{font-size:11.5px;color:var(--mut);text-transform:capitalize}
.dia.sel{background:var(--ink);color:#fff;border-color:var(--ink)}.dia.sel small{color:#D8CCBF}.dia[disabled]{opacity:.35}
.horas{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.hora{padding:11px 0;border-radius:12px;background:var(--card);border:1px solid var(--line);font-weight:600;font-size:14px}
.hora.sel{background:var(--acc);border-color:var(--acc);color:#fff}
.vacio{color:var(--mut);font-size:14px;padding:14px 0}
label.ck{display:flex;gap:10px;align-items:flex-start;font-size:13px;color:var(--mut);margin:12px 0}label.ck input{width:18px;height:18px;flex:none;margin-top:1px;accent-color:var(--acc)}
.campo{margin-bottom:10px}.campo span{display:block;font-size:13px;font-weight:600;margin-bottom:6px}
.ok{text-align:center;padding:36px 0 10px}.ok .tick{width:60px;height:60px;border-radius:50%;background:var(--okb);display:grid;place-items:center;margin:0 auto 14px}
.ok .tick svg{width:28px;height:28px;stroke:var(--ok);stroke-width:2.4;fill:none}.ok h2{font-size:22px;margin-bottom:6px}
.resumen{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 16px;margin:16px 0;text-align:left}
.resumen div{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px}.resumen div:last-child{border:0}.resumen span{color:var(--mut)}
.nota{font-size:13px;color:var(--mut);text-align:center;margin:10px 0 16px}
.estrellas{display:flex;justify-content:center;gap:6px;margin:16px 0}.estrellas button{font-size:38px;color:#DDD3C8;line-height:1}.estrellas button.on{color:#E0A030}
.cargando{opacity:.5;pointer-events:none}
.cambio{background:var(--acc2);border-radius:12px;padding:10px 12px;font-size:13.5px;margin-bottom:12px}
.esperar{display:block;width:100%;text-align:center;font-size:13.5px;color:var(--acc);font-weight:600;padding:14px 0 4px;text-decoration:underline;text-underline-offset:3px}
.caja-esp{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin-top:12px}
.linkbox{display:flex;gap:8px;margin:6px 0 14px}.linkbox input{font-size:12.5px;padding:10px}.linkbox button{flex:none;font-weight:600;font-size:13px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:#fff}
.fila2{display:grid;grid-template-columns:1fr 1.6fr;gap:8px}
.gal{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.gal button{padding:0;border:0;background:var(--line);border-radius:14px;overflow:hidden;aspect-ratio:1;cursor:pointer}.gal img{width:100%;height:100%;object-fit:cover;display:block}
.visor{position:fixed;inset:0;background:rgba(15,12,10,.92);display:none;flex-direction:column;align-items:center;justify-content:center;padding:20px;z-index:50}.visor.on{display:flex}.visor img{max-width:100%;max-height:78vh;border-radius:12px}.visor p{color:#fff;font-size:14px;margin-top:12px;text-align:center}.visor button{position:absolute;top:12px;right:16px;font-size:32px;color:#fff;background:none;border:0;line-height:1;cursor:pointer}
${TM.css}</style></head><body>
<div id="inicio" class="vista on">
<header><div class="tipo">${tuE_(cfg.tipo_negocio || '')}</div><h1>${tuE_(cfg.nombre_local)}</h1><div class="estado ${est.on ? 'on' : ''}"><i></i>${tuE_(est.txt)}</div></header>
<div class="wrap"><div class="panel">${aviso ? '<div class="aviso">' + tuE_(aviso) + '</div>' : ''}${filas}</div><footer>Hecho con Nodelico</footer></div></div>

<div id="servicios" class="vista"><div class="wrap"><div class="top"><a href="#">‹</a><h2>Servicios</h2></div><div id="lista-serv"></div>
${online ? '<div style="margin-top:18px"><a class="btn" href="#turno">' + tuE_(TM.txt.reservar) + '</a></div>' : ''}</div></div>

<div id="trabajos" class="vista"><div class="wrap"><div class="top"><a href="#">‹</a><h2>${tuE_(cfg.galeria_titulo || 'Nuestros trabajos')}</h2></div><div class="gal" id="gal"></div>${online ? '<div style="margin-top:18px"><a class="btn" href="#turno">' + tuE_(TM.txt.reservar) + '</a></div>' : ''}</div></div>
<div class="visor" id="visor"><img id="visor-img" alt=""><p id="visor-d"></p><button aria-label="Cerrar">×</button></div>

<div id="turno" class="vista"><div class="wrap"><div class="top"><a href="#">‹</a><h2>${TM.txt.reservar}</h2></div><div id="flujo"></div></div></div>

<div id="listo" class="vista"><div class="wrap"><div class="ok"><div class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h2>¡Turno confirmado!</h2><div id="ok-msg" class="nota"></div></div>
<div id="ok-res" class="resumen"></div><a id="ok-cal" class="btn sec" target="_blank" rel="noopener">Agregar a mi calendario</a><div id="ok-cancel" class="nota"></div><div id="ok-link"></div><a class="btn" href="#">Volver al inicio</a></div></div>

<div id="mi" class="vista"><div class="wrap"><div class="top"><a href="#">‹</a><h2>Tu turno</h2></div><div id="mi-c"></div></div></div>

<div id="opinar" class="vista"><div class="wrap"><div class="top"><a href="#">‹</a><h2>¿Cómo te fue?</h2></div><div id="op-form">
<div class="estrellas" id="stars">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" aria-label="${n} estrellas">★</button>`).join('')}</div>
<div class="campo"><span>¿Con quién te atendiste? (opcional)</span><select id="op-prof"><option value="">Prefiero no decir</option>${D.profes.map(p => '<option>' + tuE_(p.nombre) + '</option>').join('')}</select></div>
<div class="campo"><span>Contanos algo más (opcional)</span><textarea id="op-com" rows="3" maxlength="500"></textarea></div>
<button class="btn" id="op-env" disabled>Enviar</button><div class="err" id="op-err"></div></div><div id="op-ok" class="ok" style="display:none"></div></div></div>

<script>
var D=${tuJ_(datos)};
var $=function(s){return document.querySelector(s)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function plata(n){return '$'+String(Math.round(n||0)).replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')}
function dura(m){return m>=60?(Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')):m+' min'}
function api(b){b.slug=D.slug;return fetch(D.api,{method:'POST',body:JSON.stringify(b)}).then(function(r){return r.json()})}
function vista(){var h=(location.hash||'#').slice(1)||'inicio';if(!document.getElementById(h))h='inicio';document.querySelectorAll('.vista').forEach(function(v){v.classList.toggle('on',v.id===h)});if(h==='turno'&&!E.inicio)pintar();scrollTo(0,0)}
addEventListener('hashchange',vista);
// Servicios
(function(){var c={},h='';D.servicios.forEach(function(s){(c[s.cat]=c[s.cat]||[]).push(s)});Object.keys(c).forEach(function(k){h+='<div class="cat">'+esc(k)+'</div>'+c[k].map(function(s){return '<div class="op"><span><b>'+esc(s.nombre)+'</b><small>'+dura(s.dur)+(s.desc?' · '+esc(s.desc):'')+'</small></span><span class="pr">'+(s.precio?(s.desde?'desde ':'')+plata(s.precio):'')+'</span></div>'}).join('')});$('#lista-serv').innerHTML=h||'<div class="vacio">Todavía no hay servicios cargados.</div>'})();
// Trabajos
(function(){var g=D.galeria||[],c=$('#gal');if(!c)return;c.innerHTML=g.map(function(f,i){return '<button data-g="'+i+'" aria-label="Ver foto"><img loading="lazy" src="'+esc(f.url)+'" alt="'+esc(f.d||'Trabajo')+'"></button>'}).join('');c.querySelectorAll('[data-g]').forEach(function(b){b.onclick=function(){var f=g[+b.dataset.g];$('#visor-img').src=f.url.replace('=w900','=w1600');$('#visor-d').textContent=f.d||'';$('#visor').classList.add('on')}});$('#visor').onclick=function(){$('#visor').classList.remove('on')}})();
// Flujo de turno
var E={inicio:false,serv:null,prof:null,dias:null,dia:null,hora:null};
function pintar(){E.inicio=true;var f=$('#flujo'),h=E.cambio?'<div class="cambio">Estás cambiando tu turno del <b>'+esc(E.cambio.fecha)+' · '+E.cambio.hora+'</b>. El anterior se cancela cuando confirmes el nuevo.</div>':'';
 if(E.espera){f.innerHTML=h+formEspera();bindEspera();return}
 if(!E.serv){h+='<div class="paso">1 · Servicio</div>';var c={};D.servicios.forEach(function(s,i){(c[s.cat]=c[s.cat]||[]).push(i)});
  Object.keys(c).forEach(function(k){h+='<div class="cat">'+esc(k)+'</div>'+c[k].map(function(i){var s=D.servicios[i];return '<button class="op" data-s="'+i+'"><span><b>'+esc(s.nombre)+'</b><small>'+dura(s.dur)+'</small></span><span class="pr">'+(s.precio?(s.desde?'desde ':'')+plata(s.precio):'')+'</span></button>'}).join('')});
  f.innerHTML=h;f.querySelectorAll('[data-s]').forEach(function(b){b.onclick=function(){E.serv=D.servicios[+b.dataset.s];E.prof=E.serv.profes.length===1?E.serv.profes[0]:null;E.dias=null;pintar();if(E.prof!==null)cargar()}});return}
 h+='<div class="elegido"><span><b>'+esc(E.serv.nombre)+'</b> · '+dura(E.serv.dur)+'</span><button data-x="serv">Cambiar</button></div>';
 if(E.prof===null){h+='<div class="paso">2 · '+D.txt.quien+'</div><button class="op" data-p=""><span><b>'+D.txt.primero+'</b><small>'+D.txt.primeroSub+'</small></span></button>'+E.serv.profes.map(function(p){var x=D.profes.filter(function(q){return q.nombre===p})[0];return '<button class="op" data-p="'+esc(p)+'"><span><b>'+esc(p)+'</b><small>'+esc(x?x.esp:'')+'</small></span></button>'}).join('');
  f.innerHTML=h;bind(f);f.querySelectorAll('[data-p]').forEach(function(b){b.onclick=function(){E.prof=b.dataset.p;pintar();cargar()}});return}
 if(E.serv.profes.length>1)h+='<div class="elegido"><span>'+(E.prof?'Con <b>'+esc(E.prof)+'</b>':'<b>'+D.txt.primero+'</b>')+'</span><button data-x="prof">Cambiar</button></div>';
 h+='<div class="paso">'+(E.serv.profes.length>1?3:2)+' · Día y horario</div>';
 if(!E.dias){h+='<div class="vacio">Buscando horarios…</div>';f.innerHTML=h;bind(f);return}
 if(!E.dias.some(function(d){return d.slots.length})){h+='<div class="vacio">No quedan horarios libres en los próximos días. Anotate en la lista de espera y te avisamos si se libera uno.</div><button class="btn" data-esp>Anotarme en la lista de espera</button>';f.innerHTML=h;bind(f);return}
 if(!E.dia)E.dia=E.dias.filter(function(d){return d.slots.length})[0];
 h+='<div class="dias">'+E.dias.map(function(d,i){var p=d.label.split(' ');return '<button class="dia'+(d===E.dia?' sel':'')+'" data-d="'+i+'"'+(d.slots.length?'':' disabled')+'><small>'+p[0]+'</small><b>'+p[1]+'</b><small>'+p[2]+'</small></button>'}).join('')+'</div>';
 h+='<div class="horas" style="margin-top:12px">'+E.dia.slots.map(function(s,i){return '<button class="hora'+(E.hora===s?' sel':'')+'" data-h="'+i+'">'+s.h+'</button>'}).join('')+'</div>';
 if(E.hora){h+='<div class="paso">'+(E.serv.profes.length>1?4:3)+' · Tus datos</div><div class="campo"><span>Nombre</span><input id="t-nom" autocomplete="name" maxlength="60" value="'+esc(G.nom||'')+'"></div>'+
  '<div class="campo"><span>WhatsApp</span><input id="t-wa" inputmode="tel" autocomplete="tel" placeholder="11 2345 6789" value="'+esc(G.wa||'')+'"></div>'+(G.wa||E.cambio?'':extras())+
  '<label class="ck"><input type="checkbox" id="t-guardar"'+(G.wa?' checked':'')+'>Guardar mis datos para la próxima vez. Los usamos solo para tus turnos y podés pedir que los borremos cuando quieras.</label>'+
  '<div class="resumen"><div><span>Cuándo</span><b>'+esc(E.dia.label)+' · '+E.hora.h+'</b></div><div><span>Con</span><b>'+esc(E.hora.p)+'</b></div>'+(E.serv.precio?'<div><span>Precio</span><b>'+(E.serv.desde?'desde ':'')+plata(E.serv.precio)+'</b></div>':'')+(E.serv.sena&&!E.cambio?'<div><span>Seña para reservar</span><b>'+plata(E.serv.sena)+'</b></div>':'')+'</div>'+(E.serv.cons&&!E.cambio?'<div style="max-height:150px;overflow:auto;font-size:13px;line-height:1.45;border:1px solid rgba(0,0,0,.12);border-radius:12px;padding:10px 12px;margin:12px 0 6px">'+esc(D.consTxt||'')+'</div><label class="ck"><input type="checkbox" id="t-cons">Leí y acepto el consentimiento de este tratamiento.</label>':'')+
  '<button class="btn" id="t-ok">Confirmar turno</button><div class="err" id="t-err"></div>'}
 if(!E.hora&&!E.cambio)h+='<button class="esperar" data-esp>¿No te sirve ningún horario? Anotate en la lista de espera</button>';
 f.innerHTML=h;bind(f);
 if(E.cambio&&E.hora){['t-nom','t-wa','t-guardar'].forEach(function(id){var x=$('#'+id);x.closest('.campo,.ck').style.display='none'});$('#t-ok').textContent='Confirmar cambio'}
 f.querySelectorAll('[data-d]').forEach(function(b){b.onclick=function(){E.dia=E.dias[+b.dataset.d];E.hora=null;pintar()}});
 f.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){E.hora=E.dia.slots[+b.dataset.h];pintar();setTimeout(function(){$('#t-nom').scrollIntoView({behavior:'smooth',block:'center'})},50)}});
 if(E.hora)$('#t-ok').onclick=reservar}
function extras(){var d='<option value="">Día</option>',m='<option value="">Mes</option>';for(var i=1;i<=31;i++)d+='<option>'+i+'</option>';
 ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'].forEach(function(x,i){m+='<option value="'+(i+1)+'">'+x+'</option>'});
 return '<div class="campo"><span>Cumpleaños (opcional)</span><div class="fila2"><select id="t-cd">'+d+'</select><select id="t-cm">'+m+'</select></div></div><div class="campo"><span>¿Cómo nos conociste? (opcional)</span><select id="t-con"><option value="">Elegí una opción</option>'+D.conocio.map(function(x){return '<option>'+esc(x)+'</option>'}).join('')+'</select></div>'}
function bind(f){f.querySelectorAll('[data-esp]').forEach(function(b){b.onclick=function(){E.espera=true;pintar();scrollTo(0,0)}});f.querySelectorAll('[data-x]').forEach(function(b){b.onclick=function(){if(b.dataset.x==='serv'){E.serv=null}E.prof=null;E.dias=null;E.dia=null;E.hora=null;pintar()}})}
function cargar(){E.dias=null;E.dia=null;E.hora=null;api({accion:'tu_disponible',servicio:E.serv.nombre,profesional:E.prof||''}).then(function(r){if(!r.ok){$('#flujo').innerHTML+='<div class="err">'+esc(r.error)+'</div>';return}E.dias=r.dias;pintar()}).catch(function(){$('#flujo').innerHTML+='<div class="err">No pudimos cargar los horarios. Revisá la conexión.</div>'})}
var G={};try{G=JSON.parse(localStorage.getItem('nl_t_'+D.slug)||'{}')}catch(e){}
function reservar(){var nom=$('#t-nom').value.trim(),wa=$('#t-wa').value.replace(/\\D/g,''),err=$('#t-err'),b=$('#t-ok');err.textContent='';
 if(E.cambio){nom='cambio';wa='549000000000'}
 if(nom.length<2){err.textContent='Escribí tu nombre.';return}
 if(wa.length===10)wa='549'+wa; if(wa.length<12){err.textContent='Revisá el WhatsApp: con código de área, sin 0 ni 15.';return}
 if($('#t-cons')&&!$('#t-cons').checked){err.textContent='Para este tratamiento tenés que aceptar el consentimiento.';return}b.disabled=true;b.textContent='Confirmando…';var guardar=$('#t-guardar').checked;
 api({accion:'tu_reservar',consentimiento:!!($('#t-cons')&&$('#t-cons').checked),servicio:E.serv.nombre,profesional:E.prof||'',fecha:E.dia.iso,hora:E.hora.h,nombre:E.cambio?'':nom,whatsapp:E.cambio?'':wa,guardar:E.cambio?false:guardar,cumple:($('#t-cd')&&$('#t-cd').value&&$('#t-cm').value)?$('#t-cd').value+'/'+$('#t-cm').value:'',conocio:$('#t-con')?$('#t-con').value:'',cambiar:E.cambio?{t:E.cambio.t,c:E.cambio.c}:null}).then(function(r){
  if(!r.ok){b.disabled=false;b.textContent='Confirmar turno';err.textContent=r.error||'No se pudo confirmar.';if(r.ocupado)cargar();return}
  if(!E.cambio)try{if(guardar)localStorage.setItem('nl_t_'+D.slug,JSON.stringify({nom:nom,wa:wa}));else localStorage.removeItem('nl_t_'+D.slug)}catch(e){}
  $('#ok-msg').textContent=r.mensaje||'Te esperamos.';$('#ok-msg').style.whiteSpace='pre-line';(function(){var o=$('#ok-msg'),x=document.getElementById('be-btns');if(x)x.remove();if(!r.pago&&!r.waComp)return;var d=document.createElement('div');d.id='be-btns';d.style.margin='16px 0 4px';if(r.pago)d.innerHTML+='<a class="btn" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px" target="_blank" rel="noopener" href="'+esc(r.pago)+'">Pagar la seña</a>';if(r.waComp)d.innerHTML+='<a class="btn" style="display:block;text-align:center;text-decoration:none;background:transparent;color:inherit;border:1.5px solid currentColor" target="_blank" rel="noopener" href="'+esc(r.waComp)+'">Mandar el comprobante por WhatsApp</a>';o.parentNode.insertBefore(d,o.nextSibling)})();
  $('#ok-res').innerHTML='<div><span>Servicio</span><b>'+esc(r.servicio)+'</b></div><div><span>Cuándo</span><b>'+esc(r.fecha)+' · '+r.hora+'</b></div><div><span>Con</span><b>'+esc(r.profesional)+'</b></div>'+(r.precio?'<div><span>Precio</span><b>'+(r.desde?'desde ':'')+plata(r.precio)+'</b></div>':'');
  var ini=r.iso.replace(/-/g,'')+'T'+r.hora.replace(':','')+'00',m=+r.hora.slice(0,2)*60+ +r.hora.slice(3)+r.dur,fin=r.iso.replace(/-/g,'')+'T'+('0'+Math.floor(m/60)).slice(-2)+('0'+m%60).slice(-2)+'00';
  $('#ok-cal').href='https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(r.servicio+' · '+D.nombre)+'&dates='+ini+'/'+fin+'&ctz=America/Argentina/Buenos_Aires';
  $('#ok-cancel').innerHTML=(r.cancelar?'Si no podés venir, avisanos con '+r.cancelar+' h de anticipación':'Si no podés venir, avisanos')+(D.wa?' por <a href="https://wa.me/'+D.wa+'" style="color:var(--acc);font-weight:600">WhatsApp</a>.':'.');
  $('#listo h2').textContent=r.cambio?'¡Turno cambiado!':/seña/i.test(r.estado||'')?'¡Turno reservado!':'¡Turno confirmado!';
  $('#ok-link').innerHTML=r.link?'<div class="nota" style="margin:0 0 4px">Guardá este link para cancelar o cambiar tu turno:</div><div class="linkbox"><input readonly value="'+esc(r.link)+'" id="ok-l"><button id="ok-copiar">Copiar</button></div>':'';
  if(r.link){$('#ok-copiar').onclick=function(){var i=$('#ok-l');i.select();try{navigator.clipboard.writeText(i.value)}catch(e){document.execCommand('copy')}this.textContent='Copiado'};
   $('#ok-cal').href+='&details='+encodeURIComponent('Para cancelar o cambiar: '+r.link);
   if(r.cancelar)$('#ok-cancel').innerHTML='Podés cancelarlo o cambiarlo hasta '+r.cancelar+' h antes.'}
  E={inicio:false,serv:null,prof:null,dias:null,dia:null,hora:null};location.hash='#listo'}).catch(function(){b.disabled=false;b.textContent='Confirmar turno';err.textContent='No pudimos confirmar. Revisá la conexión y probá de nuevo.'})}
// Opinión
var est=0;document.querySelectorAll('#stars button').forEach(function(b){b.onclick=function(){est=+b.dataset.n;document.querySelectorAll('#stars button').forEach(function(x){x.classList.toggle('on',+x.dataset.n<=est)});$('#op-env').disabled=false}});
$('#op-env').onclick=function(){var b=this;b.disabled=true;api({accion:'tu_opinion',estrellas:est,comentario:$('#op-com').value,profesional:$('#op-prof').value}).then(function(r){
 if(!r.ok){b.disabled=false;$('#op-err').textContent=r.error;return}$('#op-form').style.display='none';var o=$('#op-ok');o.style.display='block';
 o.innerHTML='<div class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h2>¡Gracias!</h2><div class="nota">'+(r.alta?'Nos alegra mucho que te haya gustado.':'Lo vamos a leer con atención para mejorar.')+'</div>'+
 (r.resena?(r.alta?'<a class="btn" target="_blank" rel="noopener" href="'+esc(r.resena)+'">Dejar una reseña en Google</a>':'<a class="nota" style="display:block" target="_blank" rel="noopener" href="'+esc(r.resena)+'">También podés dejar una reseña en Google</a>'):'')+
 '<div style="margin-top:12px"><a class="btn sec" href="#">Volver al inicio</a></div>'}).catch(function(){b.disabled=false;$('#op-err').textContent='No se pudo enviar. Probá de nuevo.'})};
// Lista de espera
function formEspera(){var s=E.serv;return '<div class="paso">Lista de espera</div><div class="nota" style="text-align:left;margin:0 0 12px">Dejanos tus datos y te escribimos por WhatsApp si se libera un horario'+(s?' para <b>'+esc(s.nombre)+'</b>':'')+'.</div>'+
 (s?'':'<div class="campo"><span>Servicio</span><select id="e-serv">'+D.servicios.map(function(x){return '<option>'+esc(x.nombre)+'</option>'}).join('')+'</select></div>')+
 '<div class="campo"><span>Nombre</span><input id="e-nom" maxlength="60" autocomplete="name" value="'+esc(G.nom||'')+'"></div><div class="campo"><span>WhatsApp</span><input id="e-wa" inputmode="tel" autocomplete="tel" placeholder="11 2345 6789" value="'+esc(G.wa||'')+'"></div>'+
 '<div class="campo"><span>¿Qué días u horarios te sirven? (opcional)</span><input id="e-cuando" maxlength="160" placeholder="Ej.: sábados a la mañana"></div>'+
 '<div class="nota" style="text-align:left;font-size:12px">Usamos tus datos solo para avisarte de este turno. Después de 30 días se borran de la lista.</div>'+
 '<button class="btn" id="e-ok">Anotarme</button><div class="err" id="e-err"></div><button class="esperar" id="e-volver">Volver a los horarios</button>'}
function bindEspera(){$('#e-volver').onclick=function(){E.espera=false;pintar()};
 $('#e-ok').onclick=function(){var b=this,nom=$('#e-nom').value.trim(),wa=$('#e-wa').value.replace(/\\D/g,''),err=$('#e-err');err.textContent='';if(wa.length===10)wa='549'+wa;
  if(nom.length<2){err.textContent='Escribí tu nombre.';return}if(wa.length<12){err.textContent='Revisá el WhatsApp: con código de área, sin 0 ni 15.';return}
  b.disabled=true;b.textContent='Anotando…';
  api({accion:'tu_espera',servicio:E.serv?E.serv.nombre:$('#e-serv').value,profesional:E.prof||'',nombre:nom,whatsapp:wa,cuando:$('#e-cuando').value}).then(function(r){
   if(!r.ok){b.disabled=false;b.textContent='Anotarme';err.textContent=r.error;return}
   $('#flujo').innerHTML='<div class="ok"><div class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h2>'+(r.ya?'Ya estabas anotado':'¡Listo, te anotamos!')+'</h2><div class="nota">Si se libera un horario te escribimos por WhatsApp.</div></div><a class="btn sec" href="#">Volver al inicio</a>';
   E={inicio:false,serv:null,prof:null,dias:null,dia:null,hora:null}}).catch(function(){b.disabled=false;b.textContent='Anotarme';err.textContent='No se pudo enviar. Probá de nuevo.'})}}
// Mi turno (link para cancelar o cambiar)
function pintarMi(){var m=D.mi,c=$('#mi-c'),h;if(!m)return;
 if(m.error){c.innerHTML='<div class="vacio">'+esc(m.error)+'</div>'+(D.wa?'<a class="btn" href="https://wa.me/'+D.wa+'" target="_blank" rel="noopener">Escribir por WhatsApp</a>':'');return}
 h='<div class="resumen"><div><span>Servicio</span><b>'+esc(m.servicio)+'</b></div><div><span>Cuándo</span><b>'+esc(m.fecha)+' · '+m.hora+'</b></div><div><span>Con</span><b>'+esc(m.prof)+'</b></div><div><span>A nombre de</span><b>'+esc(m.nombre)+'</b></div></div>';
 if(/cancel/i.test(m.estado))h+='<div class="nota">Este turno está cancelado.</div><a class="btn" href="#turno">'+D.txt.otro+'</a>';
 else if(m.pasado||/lleg|no vino/i.test(m.estado))h+='<div class="nota">Este turno ya pasó.</div><a class="btn" href="#turno">'+D.txt.otro+'</a>';
 else if(!/^(confirmado|seña pendiente)$/i.test(m.estado))h+='<div class="nota">Para cambios en este turno escribinos por WhatsApp.</div>'+(D.wa?'<a class="btn" href="https://wa.me/'+D.wa+'" target="_blank" rel="noopener">Escribir por WhatsApp</a>':'');
 else if(!m.puede)h+='<div class="nota">Faltan menos de '+m.limite+' h para tu turno, así que los cambios se hacen por WhatsApp.</div>'+(D.wa?'<a class="btn" href="https://wa.me/'+D.wa+'?text='+encodeURIComponent('Hola, necesito cambiar mi turno del '+m.fecha+' a las '+m.hora+'.')+'" target="_blank" rel="noopener">Escribir por WhatsApp</a>':'');
 else h+=(/seña/i.test(m.estado)?'<div class="nota">Tu turno está reservado hasta que el local reciba la seña.</div>':'')+'<button class="btn" id="mi-cambiar">Cambiar día u horario</button><div style="height:10px"></div><button class="btn sec" id="mi-cancelar">Cancelar turno</button><div class="err" id="mi-err"></div>';
 c.innerHTML=h;
 var bc=$('#mi-cambiar');if(bc)bc.onclick=function(){var s=D.servicios.filter(function(x){return x.nombre===m.servicio})[0];E={inicio:false,serv:s||null,prof:s?(s.profes.indexOf(m.prof)>=0?m.prof:''):null,dias:null,dia:null,hora:null,cambio:m};location.hash='#turno';if(s)cargar()};
 var bx=$('#mi-cancelar');if(bx)bx.onclick=function(){var b=this;if(!b.dataset.seguro){b.dataset.seguro=1;b.textContent='Sí, cancelar el turno';b.style.borderColor='var(--bad)';b.style.color='var(--bad)';return}
  b.disabled=true;b.textContent='Cancelando…';api({accion:'tu_mi_cancelar',t:m.t,c:m.c}).then(function(r){if(!r.ok){b.disabled=false;b.textContent='Cancelar turno';$('#mi-err').textContent=r.error;return}
   m.estado='Cancelado';c.innerHTML='<div class="ok"><div class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h2>Turno cancelado</h2><div class="nota">Gracias por avisar. Así el horario le queda a otra persona.</div></div><a class="btn" href="#turno">'+D.txt.otro+'</a><div style="height:10px"></div><a class="btn sec" href="#">Volver al inicio</a>'})
  .catch(function(){b.disabled=false;b.textContent='Cancelar turno';$('#mi-err').textContent='Sin conexión. Probá de nuevo.'})}}
if(D.mi){pintarMi();if(!location.hash)location.hash='#mi'}
${D.cancha && typeof caPaginaJs_ === 'function' ? caPaginaJs_(D) : ''}
${D.lavadero && typeof lvPaginaJs_ === 'function' ? lvPaginaJs_(D) : ''}
vista();
</script></body></html>`;
}

function tuHtmlPanel_(D, L, k) {
  const TM = tuTema_(D), datos = { slug: L.slug, k, api: L.api, pub: L.pub, nombre: D.cfg.nombre_local || '', profes: D.profes.map(p => p.nombre), txt: TM.txt, conocio: TU_CONOCIO, color: D.servicios.some(s => s.tipo === 'Color'), avisoTxt: String(D.cfg.aviso_service || '').trim() };
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="${TM.color}">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${tuE_(datos.nombre)}">
<title>${tuE_(datos.nombre)} · Panel</title><link href="https://fonts.googleapis.com/css2?${TM.fuente}&display=swap" rel="stylesheet"><link rel="manifest" href="manifest.webmanifest">
<style>${TU_CSS}
body{background:#F4EEE7}
.bar{background:var(--ink);color:#fff;padding:12px 16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;position:sticky;top:0;z-index:5}
.bar h1{font-size:16px;font-weight:700}.bar small{display:block;font-size:11px;color:#D8CCBF;font-weight:500}
.nav{display:flex;align-items:center;gap:6px;margin-left:auto}.nav button{background:rgba(255,255,255,.1);border-radius:10px;padding:8px 12px;font-weight:600;font-size:13px;color:#fff}
.nav .fecha{min-width:120px;text-align:center;font-weight:700;font-size:14px;text-transform:capitalize}
.tabs{display:flex;gap:4px;padding:0 16px;background:var(--ink)}.tabs button{color:#D8CCBF;font-size:13px;font-weight:600;padding:10px 12px;border-bottom:2px solid transparent}
.tabs button.on{color:#fff;border-color:var(--acc)}.tabs i{font-style:normal;background:var(--acc);color:#fff;border-radius:99px;padding:1px 7px;font-size:11px;margin-left:4px}
main{padding:16px}.acciones{display:flex;gap:8px;justify-content:flex-end;margin-bottom:12px}.acciones .btn{width:auto;padding:10px 16px;font-size:14px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;align-items:start}
.col h2{font-size:14px;font-weight:700;display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}.col h2 small{font-weight:500;color:var(--mut);font-size:12px}
.t{background:var(--card);border:1px solid var(--line);border-left:4px solid #6C8FB8;border-radius:12px;padding:12px;margin-bottom:8px}
.t.Llegó{border-left-color:#4E9A5B}.t.No.vino,.t.Cancelado{opacity:.55}.t.No.vino{border-left-color:#C25B4C}.t.Cancelado{border-left-color:#B8AFA6}
.t .h{display:flex;justify-content:space-between;font-weight:700}.t .h span{font-size:12px;font-weight:600;color:var(--mut)}
.t .s{font-size:14px;margin-top:2px}.t .c{font-size:13px;color:var(--mut);margin-top:2px}.t .n{font-size:12.5px;background:var(--bg);border-radius:8px;padding:6px 8px;margin-top:8px}
.t .b{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}.t .b button,.t .b a{font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:#fff}
.t .b .si{background:var(--ink);color:#fff;border-color:var(--ink)}
.chip{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#DCE8F7;color:#24538F}
.chip.Llegó{background:#DDEFD8;color:#2F6B3A}.chip.No{background:#F8D9D4;color:#9B2C1F}.chip.Cancelado{background:#ECE8E3;color:#5F5852}
.libre{font-size:13px;color:var(--mut);padding:10px 2px}.bloq{font-size:12.5px;background:#ECE8E3;color:#5F5852;border-radius:10px;padding:8px 10px;margin-bottom:8px}
.op{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:8px;max-width:640px}.op .e{color:#E0A030;letter-spacing:2px}
.modal{position:fixed;inset:0;background:rgba(43,38,34,.45);display:none;align-items:flex-end;justify-content:center;z-index:20}.modal.on{display:flex}
.caja{background:var(--bg);width:100%;max-width:480px;border-radius:18px 18px 0 0;padding:18px 16px 24px;max-height:92vh;overflow:auto}
@media(min-width:700px){.modal{align-items:center}.caja{border-radius:18px}}
.caja h3{font-size:18px;margin-bottom:12px}.campo{margin-bottom:10px}.campo span{display:block;font-size:13px;font-weight:600;margin-bottom:5px}.dos{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pie{display:flex;gap:8px;margin-top:14px}.pie .btn{flex:1}
.upd{font-size:11px;color:#D8CCBF}
.cli{font:inherit;color:inherit;text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
.ale{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#FBEBC8;color:#7A4E00;margin-left:6px}
.sec2{max-width:760px}.sec2 h2{font-size:15px;margin:4px 0 4px}.sec2 p.ay{font-size:13px;color:var(--mut);margin-bottom:10px}
.vl{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.vl .q{flex:1;min-width:200px}.vl .q b{display:block}.vl .q small{color:var(--mut);font-size:12.5px}
.vl a,.vl button{font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:#fff}.vl a.wa{background:var(--ink);color:#fff;border-color:var(--ink)}
.cl{display:flex;justify-content:space-between;gap:10px;width:100%;text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--card);font-size:14px}.cl small{color:var(--mut);font-size:12px}
.lista{border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-top:8px}
.stats{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 12px}.stats span{font-size:12px;background:var(--card);border:1px solid var(--line);border-radius:99px;padding:3px 10px}
.hist{font-size:13px;border-top:1px solid var(--line);padding:7px 0}.hist small{color:var(--mut)}
textarea{min-height:64px;resize:vertical}
.per{display:flex;gap:6px;margin-bottom:12px}.per button{font-size:13px;font-weight:600;padding:8px 12px;border-radius:99px;border:1px solid var(--line);background:#fff}.per button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.tabla{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:14px}.tabla th,.tabla td{padding:10px 12px;text-align:right;border-bottom:1px solid var(--line)}.tabla th:first-child,.tabla td:first-child{text-align:left}
.tabla th{font-size:12px;color:var(--mut);font-weight:600;background:#FBF8F4}.tabla tr.tot td{font-weight:700;border-bottom:0}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px}.kpis div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px}.kpis small{display:block;font-size:12px;color:var(--mut)}.kpis b{font-size:20px}
.link{font-size:12.5px;color:var(--mut);text-decoration:underline;margin-top:12px;display:inline-block}
.ale.gris{background:#ECE8E3;color:#5F5852}.ale.mal{background:#F8D9D4;color:#9B2C1F}.pref{font-size:12px;color:var(--mut);margin-top:3px}
.fotos{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px}.fotos:empty{display:none}.fotos img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;border:1px solid var(--line)}
.mini{font-size:12.5px;font-weight:600;color:var(--acc);text-decoration:underline;text-underline-offset:3px;margin-top:3px}
.tres{display:grid;grid-template-columns:1.25fr 1fr 1.3fr;gap:6px}.ay2{display:block;font-size:12px;color:var(--mut);margin-top:5px;font-weight:500}
label.ck2{display:flex;gap:8px;font-size:12.5px;color:var(--mut);margin:4px 0 8px;align-items:flex-start}label.ck2 input{width:16px;height:16px;flex:none;margin-top:2px;accent-color:var(--acc)}
.galp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}.galp>div{position:relative}.galp img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block;border:1px solid var(--line)}.galp small{display:block;font-size:11.5px;color:var(--mut);margin-top:3px}.galp button{position:absolute;top:6px;right:6px;background:rgba(0,0,0,.62);color:#fff;border:0;border-radius:99px;font-size:12px;padding:4px 9px;cursor:pointer}
${TM.css}${D.estetica ? 'body{background:#F1EEE8}.bar{border-bottom:3px solid var(--acc)}.bar h1{font-family:Fraunces,Georgia,serif;font-weight:500}' : ''}${D.barber ? 'body{background:#ECE9E3}.bar{border-bottom:3px solid var(--acc)}.tabs button{font-family:Barlow,sans-serif;letter-spacing:.02em}' : ''}${TM.panelCss || ''}</style></head><body>
<div class="bar"><div><h1>${tuE_(datos.nombre)}</h1><small>Agenda de turnos <span class="upd" id="upd"></span></small></div>
<div class="nav"><button id="prev" aria-label="Día anterior">‹</button><span class="fecha" id="fecha">…</span><button id="next" aria-label="Día siguiente">›</button><button id="hoy">Hoy</button></div></div>
<div class="tabs"><button class="on" data-tab="agenda">Agenda</button><button data-tab="clientes">Clientes<i id="n-vl" style="display:none"></i></button><button data-tab="opiniones">Opiniones<i id="n-op" style="display:none"></i></button><button data-tab="numeros">Números</button><button data-tab="trabajos">Fotos</button></div>
<main><div id="agenda"><div class="acciones"><button class="btn sec" id="b-bloq">Bloquear horario</button><button class="btn" id="b-nuevo">+ Nuevo turno</button></div><div id="aviso-esp"></div><div class="cols" id="cols"></div></div>
<div id="opiniones" style="display:none"></div>
<div id="clientes" style="display:none" class="sec2"><h2>Para volver a llamar</h2><p class="ay">Clientes que ya deberían haber vuelto según cada cuánto se hace su último servicio, y que no tienen turno. Al tocar WhatsApp se abre el mensaje listo y sale de la lista por 3 semanas.</p><div id="vl"></div>
<div id="cu-sec" style="display:none"><h2 style="margin-top:22px">Cumpleaños de esta semana</h2><p class="ay">Un saludo el día del cumpleaños, sin ofrecer nada. Solo aparecen los que lo dejaron al reservar o en su ficha.</p><div id="cu"></div></div>
<h2 style="margin-top:22px" id="esp">Lista de espera</h2><p class="ay">Personas que pidieron que les avisen si se libera un horario. Se borran solas a los 30 días.</p><div id="es"></div>
<h2 style="margin-top:22px">Todos los clientes</h2><input id="buscar" placeholder="Buscar por nombre o WhatsApp"><div class="lista" id="cl"></div></div>
<div id="numeros" style="display:none" class="sec2"><div class="per" id="per"><button data-per="semana">Esta semana</button><button data-per="mes" class="on">Este mes</button><button data-per="mes_pasado">Mes pasado</button></div><div id="nu"></div></div>
<div id="trabajos" style="display:none" class="sec2"><h2>Fotos de trabajos</h2><p class="ay">Aparecen en tu página, en “Nuestros trabajos”. Subí solo fotos de personas que estén de acuerdo en aparecer.</p><div class="campo"><span>Descripción (opcional)</span><input id="g-desc" maxlength="80" placeholder="Ej.: Balayage miel"></div><label class="ck2"><input type="checkbox" id="g-ok"> La persona de la foto está de acuerdo en que se publique.</label><input type="file" id="g-file" accept="image/*" style="display:none"><button class="btn" id="g-subir">+ Subir foto</button><div id="g-err" class="err" style="display:none;margin-top:10px"></div><div class="galp" id="g-lista"></div></div></main>

<div class="modal" id="m-ficha"><div class="caja"><h3 id="f-nom"></h3><div id="f-cuerpo"></div></div></div>
<div class="modal" id="m-tec"><div class="caja"><h3 id="tc-tit"></h3><div id="tc-cuerpo"></div></div></div>

<div class="modal" id="m-nuevo"><div class="caja"><h3>Nuevo turno</h3>
<div class="campo"><span>Servicio</span><select id="n-serv"></select></div>
<div class="campo"><span>${TM.txt.prof}</span><select id="n-prof"></select></div>
<div class="dos"><div class="campo"><span>Día</span><input type="date" id="n-fecha"></div><div class="campo"><span>Hora</span><input type="time" id="n-hora" step="300"></div></div>
<div class="campo"><span>Nombre</span><input id="n-nom" maxlength="60"></div>
<div class="campo"><span>WhatsApp (opcional)</span><input id="n-wa" inputmode="tel"></div>
<div class="campo"><span>Notas (opcional)</span><input id="n-notas" maxlength="300"></div>
<div class="err" id="n-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="n-ok">Guardar turno</button></div></div></div>

<div class="modal" id="m-bloq"><div class="caja"><h3>Bloquear horario</h3>
<div class="campo"><span>Quién</span><select id="k-prof"><option>Todos</option>${datos.profes.map(p => '<option>' + tuE_(p) + '</option>').join('')}</select></div>
<div class="campo"><span>Día</span><input type="date" id="k-fecha"></div>
<div class="dos"><div class="campo"><span>Desde (vacío = todo el día)</span><input type="time" id="k-desde" step="900"></div><div class="campo"><span>Hasta</span><input type="time" id="k-hasta" step="900"></div></div>
<div class="campo"><span>Motivo</span><input id="k-mot" maxlength="120" placeholder="Ej.: médico, vacaciones"></div>
<div class="err" id="k-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="k-ok">Bloquear</button></div></div></div>

<script>
var D=${tuJ_(datos)},A=null,dia=null,cargando=0;
var $=function(s){return document.querySelector(s)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function plata(n){return '$'+String(Math.round(n||0)).replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')}
function api(b){b.slug=D.slug;b.k=D.k;return fetch(D.api,{method:'POST',body:JSON.stringify(b)}).then(function(r){return r.json()})}
function mover(iso,n){var p=iso.split('-'),d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]+n));return d.toISOString().slice(0,10)}
function cargar(){var n=++cargando;$('#upd').textContent='· actualizando…';api({accion:'panel_agenda',fecha:dia||''}).then(function(r){if(n!==cargando)return;if(!r.ok){$('#cols').innerHTML='<div class="err">'+esc(r.error)+'</div>';return}A=r;dia=r.iso;pintar()}).catch(function(){if(n===cargando)$('#upd').textContent='· sin conexión'})}
function ir(n){if(!A)return;dia=mover(dia,n);var p=dia.split('-');$('#fecha').textContent=p[2]+'/'+p[1]+' …';$('#cols').style.opacity=.45;cargar()}
function pintar(){$('#cols').style.opacity=1;$('#fecha').textContent=(A.iso===A.hoy?'Hoy · ':'')+A.label;$('#upd').textContent='· '+A.ahora;
 var h='';A.profes.forEach(function(p){var ts=A.turnos.filter(function(t){return t.profesional===p.nombre}),bl=A.bloqueos.filter(function(b){return b.p==='Todos'||b.p===p.nombre}),act=ts.filter(function(t){return t.estado!=='Cancelado'});
  h+='<div class="col"><h2>'+esc(p.nombre)+'<small>'+(p.horario||'No atiende')+' · '+act.length+' turno'+(act.length===1?'':'s')+'</small></h2>';
  h+=bl.map(function(b){return '<div class="bloq">Bloqueado '+(b.desde?b.desde+'–'+b.hasta:'todo el día')+(b.motivo?' · '+esc(b.motivo):'')+'</div>'}).join('');
  h+=ts.map(tarjeta).join('')||(bl.length?'':'<div class="libre">Sin turnos.</div>');h+='</div>'});
 var otros=A.turnos.filter(function(t){return A.profes.every(function(p){return p.nombre!==t.profesional})});
 if(otros.length)h+='<div class="col"><h2>Sin profesional asignado</h2>'+otros.map(tarjeta).join('')+'</div>';
 var canc=A.turnos.filter(function(t){return t.estado==='Cancelado'}).length;
 $('#aviso-esp').innerHTML=A.espera&&canc?'<div class="bloq" style="background:#F3E6EA;color:var(--ink);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>'+(canc===1?'Se liberó un horario':'Se liberaron '+canc+' horarios')+' y hay <b>'+A.espera+'</b> en lista de espera.</span><button class="btn" style="width:auto;padding:7px 12px;font-size:13px" id="ir-esp">Avisarles</button></div>':'';
 if($('#ir-esp'))$('#ir-esp').onclick=function(){document.querySelector('.tabs [data-tab="clientes"]').click();setTimeout(function(){$('#esp').scrollIntoView({behavior:'smooth'})},400)};
 $('#cols').innerHTML=h;
 document.querySelectorAll('[data-fn]').forEach(function(b){b.onclick=function(){ficha(b.dataset.fw,b.dataset.fn)}});
 document.querySelectorAll('[data-tec]').forEach(function(b){b.onclick=function(){tecnica(b.dataset.tec)}});
 document.querySelectorAll('[data-est]').forEach(function(b){b.onclick=function(){b.disabled=true;var t=(A.turnos||[]).filter(function(x){return x.id===b.dataset.id})[0],antes=t&&t.estado;if(t){t.estado=b.dataset.est;pintar()}api({accion:'panel_estado',id:b.dataset.id,estado:b.dataset.est}).then(function(r){if(!r.ok){if(t)t.estado=antes;alertar(r.error)}cargar()}).catch(function(){if(t){t.estado=antes;pintar()}alertar('No se pudo guardar. Probá de nuevo.')})}});
 var n=A.opiniones.length;$('#n-op').style.display=n?'inline':'none';$('#n-op').textContent=n;
 $('#opiniones').innerHTML=n?A.opiniones.map(function(o){return '<div class="op"><div class="e">'+'★★★★★'.slice(0,o.estrellas)+'<span style="color:#DDD3C8">'+'★★★★★'.slice(o.estrellas)+'</span></div><div style="margin:4px 0">'+esc(o.comentario||'Sin comentario')+'</div><div style="font-size:12px;color:var(--mut)">'+esc(o.cuando)+(o.profesional?' · '+esc(o.profesional):'')+'</div><div class="pie" style="margin-top:8px"><button class="btn sec" data-op="'+esc(o.id)+'" data-e="Vista">Vista</button><button class="btn sec" data-op="'+esc(o.id)+'" data-e="Resuelta">Resuelta</button></div></div>'}).join(''):'<div class="libre">No hay opiniones nuevas.</div>';
 document.querySelectorAll('[data-op]').forEach(function(b){b.onclick=function(){b.disabled=true;api({accion:'panel_opinion',id:b.dataset.op,estado:b.dataset.e}).then(cargar)}})}
function tarjeta(t){var est=t.estado||'Confirmado',fin=+t.hora.slice(0,2)*60+ +t.hora.slice(3)+t.dur,f=('0'+Math.floor(fin/60)).slice(-2)+':'+('0'+fin%60).slice(-2);
 var b=est==='Seña pendiente'?'<button class="si" data-id="'+esc(t.id)+'" data-est="Confirmado">Seña recibida</button><button data-id="'+esc(t.id)+'" data-est="Cancelado">Cancelar</button>':est==='Confirmado'?'<button class="si" data-id="'+esc(t.id)+'" data-est="Llegó">Llegó</button><button data-id="'+esc(t.id)+'" data-est="No vino">No vino</button><button data-id="'+esc(t.id)+'" data-est="Cancelado">Cancelar</button>':'<button data-id="'+esc(t.id)+'" data-est="Confirmado">Deshacer</button>';
 if(t.wa)b+='<a href="https://wa.me/'+t.wa+(est==='Confirmado'?'?text='+encodeURIComponent('Hola '+String(t.nombre||'').split(' ')[0]+', te escribo de '+D.nombre+' por tu turno del '+A.label+' a las '+t.hora+' ('+t.servicio+' con '+t.profesional+').'+(t.link?' Si necesitás cancelarlo o cambiarlo, podés hacerlo acá: '+t.link:'')):'')+'" target="_blank" rel="noopener">WhatsApp</a>';
 if(est!=='Cancelado')b+='<button data-tec="'+esc(t.id)+'">'+(t.tecnica||t.fotos?'Ficha técnica'+(t.fotos?' · '+t.fotos+' foto'+(t.fotos>1?'s':''):''):'+ Ficha técnica')+'</button>';
 return '<div class="t '+esc(est)+'"><div class="h">'+t.hora+'–'+f+'<span class="chip '+esc(est.split(' ')[0])+'">'+esc(est)+'</span></div><div class="s">'+esc(t.servicio)+(t.alergia?'<span class="ale" title="'+esc(t.alergia)+'">Cuidado: '+esc(t.alergia.slice(0,24))+'</span>':'')+avisos(t,est)+'</div><div class="c"><button class="cli" data-fw="'+esc(t.wa)+'" data-fn="'+esc(t.nombre)+'">'+esc(t.nombre)+'</button>'+(t.precio?' · '+plata(t.precio):'')+(t.origen?' · '+esc(t.origen):'')+'</div>'+(t.pref?'<div class="pref">'+esc(t.pref)+'</div>':'')+(t.notas?'<div class="n">'+esc(t.notas)+'</div>':'')+'<div class="b">'+b+'</div></div>'}
function avisos(t,est){var h='';if(est!=='Confirmado')return h;
 if(t.test==='sin')h+='<span class="ale">Sin test de alergia</span>';else if(t.test==='vencido')h+='<span class="ale">Test de alergia vencido</span>';else if(t.test==='positivo')h+='<span class="ale mal">Test de alergia positivo</span>';
 if(t.faltas)h+='<span class="ale gris">Faltó '+t.faltas+' veces</span>';return h}
function alertar(m){$('#upd').textContent='· '+m}
$('#prev').onclick=function(){ir(-1)};$('#next').onclick=function(){ir(1)};$('#hoy').onclick=function(){dia=null;$('#cols').style.opacity=.45;cargar()};
document.querySelectorAll('.tabs button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.tabs button').forEach(function(x){x.classList.toggle('on',x===b)});$('#agenda').style.display=b.dataset.tab==='agenda'?'':'none';$('#opiniones').style.display=b.dataset.tab==='opiniones'?'':'none';$('#clientes').style.display=b.dataset.tab==='clientes'?'':'none';$('#numeros').style.display=b.dataset.tab==='numeros'?'':'none';if(b.dataset.tab==='clientes')clientes();$('#trabajos').style.display=b.dataset.tab==='trabajos'?'':'none';if(b.dataset.tab==='numeros')numeros();if(b.dataset.tab==='trabajos')galeria()}});
function abrir(id){$(id).classList.add('on')}document.querySelectorAll('[data-cerrar]').forEach(function(b){b.onclick=function(){b.closest('.modal').classList.remove('on')}});
document.querySelectorAll('.modal').forEach(function(m){m.onclick=function(e){if(e.target===m)m.classList.remove('on')}});
function profesDe(){var s=A.servicios.filter(function(x){return x.nombre===$('#n-serv').value})[0];$('#n-prof').innerHTML=(s?s.profes:D.profes).map(function(p){return '<option>'+esc(p)+'</option>'}).join('')}
$('#b-nuevo').onclick=function(){if(!A)return;$('#n-serv').innerHTML=A.servicios.map(function(s){return '<option>'+esc(s.nombre)+'</option>'}).join('');profesDe();$('#n-fecha').value=dia;$('#n-hora').value='';$('#n-nom').value='';$('#n-wa').value='';$('#n-notas').value='';$('#n-err').textContent='';abrir('#m-nuevo')};
$('#n-serv').onchange=profesDe;
$('#n-ok').onclick=function(){var b=this,wa=$('#n-wa').value.replace(/\\D/g,'');if(wa.length===10)wa='549'+wa;b.disabled=true;
 api({accion:'panel_nuevo',servicio:$('#n-serv').value,profesional:$('#n-prof').value,fecha:$('#n-fecha').value,hora:$('#n-hora').value,nombre:$('#n-nom').value,whatsapp:wa,notas:$('#n-notas').value}).then(function(r){b.disabled=false;if(!r.ok){$('#n-err').textContent=r.error;return}$('#m-nuevo').classList.remove('on');dia=$('#n-fecha').value;cargar()}).catch(function(){b.disabled=false;$('#n-err').textContent='Sin conexión.'})};
$('#b-bloq').onclick=function(){$('#k-fecha').value=dia;$('#k-desde').value='';$('#k-hasta').value='';$('#k-mot').value='';$('#k-err').textContent='';abrir('#m-bloq')};
$('#k-ok').onclick=function(){var b=this;b.disabled=true;api({accion:'panel_bloquear',profesional:$('#k-prof').value,fecha:$('#k-fecha').value,desde:$('#k-desde').value,hasta:$('#k-hasta').value,motivo:$('#k-mot').value}).then(function(r){b.disabled=false;if(!r.ok){$('#k-err').textContent=r.error;return}$('#m-bloq').classList.remove('on');cargar()})};
var C=null;
function semanas(d){return d<14?d+' días':Math.round(d/7)+' semanas'}
function linkWa(v){var n=String(v.nombre||'').split(' ')[0],l=D.pub?(D.pub.indexOf('local.nodelico.com')>-1?'https://'+D.slug+'.nodelico.com/':D.pub+'?l='+D.slug):'';
 var m=D.avisoTxt?D.avisoTxt.split('{nombre}').join(n).split('{servicio}').join(String(v.servicio||'').toLowerCase()).split('{semanas}').join(semanas(v.hace)).split('{link}').join(l):'Hola '+n+', ¿cómo estás? Te escribo de '+D.nombre+'. Ya van '+semanas(v.hace)+' de tu último '+v.servicio.toLowerCase()+(v.prof?' con '+v.prof:'')+'. ¿Querés que te guardemos un turno?'+(l?' Si preferís elegir vos el horario: '+l:'');
 return 'https://wa.me/'+v.wa+'?text='+encodeURIComponent(m)}
function clientes(){api({accion:'panel_clientes'}).then(function(r){if(!r.ok)return;C=r;pintarCl()})}
function pintarCl(){var n=C.volver.length;$('#n-vl').style.display=n?'inline':'none';$('#n-vl').textContent=n;
 $('#vl').innerHTML=n?C.volver.map(function(v,i){return '<div class="vl"><div class="q"><b>'+esc(v.nombre)+'</b><small>'+esc(v.servicio)+(v.prof?' con '+esc(v.prof):'')+' · hace '+semanas(v.hace)+' (suele volver cada '+semanas(v.cada)+')</small></div><a class="wa" href="'+linkWa(v)+'" target="_blank" rel="noopener" data-av="'+i+'">WhatsApp</a><button data-fv="'+i+'">Ficha</button></div>'}).join(''):'<div class="libre">Nadie pendiente por ahora.</div>';
 document.querySelectorAll('[data-av]').forEach(function(a){a.addEventListener('click',function(){var v=C.volver[+a.dataset.av];api({accion:'panel_avisado',wa:v.wa});C.volver.splice(+a.dataset.av,1);setTimeout(pintarCl,300)})});
 document.querySelectorAll('[data-fv]').forEach(function(b){b.onclick=function(){var v=C.volver[+b.dataset.fv];ficha(v.wa,v.nombre)}});
 var cu=C.cumples||[];$('#cu-sec').style.display=cu.length?'':'none';
 $('#cu').innerHTML=cu.map(function(v){var n=String(v.nombre||'').split(' ')[0];return '<div class="vl"><div class="q"><b>'+esc(v.nombre)+'</b><small>'+(v.en===0?'Cumple hoy':v.en===1?'Cumple mañana':'Cumple el '+esc(v.fecha))+'</small></div>'+(v.en===0?'<a class="wa" href="https://wa.me/'+v.wa+'?text='+encodeURIComponent('¡Feliz cumpleaños, '+n+'! Te saludamos de '+D.nombre+'. Que tengas un lindo día.')+'" target="_blank" rel="noopener">Saludar</a>':'')+'</div>'}).join('');
 var es=C.espera||[];
 $('#es').innerHTML=es.length?es.map(function(v,i){return '<div class="vl"><div class="q"><b>'+esc(v.nombre)+'</b><small>'+esc(v.servicio)+(v.prof?' con '+esc(v.prof):'')+(v.cuando?' · '+esc(v.cuando):'')+' · se anotó el '+esc(v.alta)+'</small></div><a class="wa" href="'+linkEsp(v)+'" target="_blank" rel="noopener" data-ea="'+i+'">WhatsApp</a><button data-el="'+i+'">Ya tiene turno</button></div>'}).join(''):'<div class="libre">Nadie en lista de espera.</div>';
 document.querySelectorAll('[data-ea]').forEach(function(a){a.addEventListener('click',function(){var v=es[+a.dataset.ea];api({accion:'panel_espera',id:v.id,estado:'Avisado'});es.splice(+a.dataset.ea,1);setTimeout(pintarCl,300)})});
 document.querySelectorAll('[data-el]').forEach(function(b){b.onclick=function(){var v=es[+b.dataset.el];api({accion:'panel_espera',id:v.id,estado:'Listo'});es.splice(+b.dataset.el,1);pintarCl()}});
 var tot=n+es.length;$('#n-vl').style.display=tot?'inline':'none';$('#n-vl').textContent=tot;
 filtrar()}
function linkEsp(v){var n=String(v.nombre||'').split(' ')[0],l=D.pub?(D.pub.indexOf('local.nodelico.com')>-1?'https://'+D.slug+'.nodelico.com/':D.pub+'?l='+D.slug):'';
 return 'https://wa.me/'+v.wa+'?text='+encodeURIComponent('Hola '+n+', te escribo de '+D.nombre+'. Se liberó un lugar para '+v.servicio.toLowerCase()+(v.prof?' con '+v.prof:'')+'. Si te sirve, respondeme y te lo guardo'+(l?', o reservalo vos acá: '+l:'.'))}
var PER='mes';
document.querySelectorAll('[data-per]').forEach(function(b){b.onclick=function(){PER=b.dataset.per;document.querySelectorAll('[data-per]').forEach(function(x){x.classList.toggle('on',x===b)});numeros()}});
function numeros(){$('#nu').style.opacity=.5;api({accion:'panel_numeros',periodo:PER}).then(function(r){$('#nu').style.opacity=1;if(!r.ok){$('#nu').innerHTML='<div class="err">'+esc(r.error)+'</div>';return}
 var T=r.total,conCom=r.filas.some(function(f){return f.comisionPct});
 var h='<div class="kpis"><div><small>Facturado</small><b>'+plata(T.plata)+'</b></div><div><small>Atendidos</small><b>'+T.atendidos+'</b></div><div><small>Ticket promedio</small><b>'+(T.atendidos?plata(T.plata/T.atendidos):'–')+'</b></div><div><small>No vinieron</small><b>'+T.novino+'</b></div></div>';
 h+='<div style="font-size:12px;color:var(--mut);margin-bottom:6px">'+esc(r.titulo)+' · del '+esc(r.desde)+' al '+esc(r.hasta)+' · solo turnos marcados como Llegó</div>';
 h+='<table class="tabla"><tr><th>'+esc(D.txt.prof)+'</th><th>Atendidos</th><th>No vino</th><th>Facturado</th>'+(conCom?'<th>Comisión</th>':'')+'</tr>'+r.filas.map(function(f){return '<tr><td>'+esc(f.nombre)+'</td><td>'+f.atendidos+'</td><td>'+f.novino+'</td><td>'+plata(f.plata)+'</td>'+(conCom?'<td>'+(f.comisionPct?plata(f.comision)+' <small style="color:var(--mut)">('+f.comisionPct+'%)</small>':'–')+'</td>':'')+'</tr>'}).join('')+
  '<tr class="tot"><td>Total</td><td>'+T.atendidos+'</td><td>'+T.novino+'</td><td>'+plata(T.plata)+'</td>'+(conCom?'<td>'+plata(T.comision)+'</td>':'')+'</tr></table>';
 if(!conCom)h+='<div style="font-size:12px;color:var(--mut);margin-top:6px">Para ver comisiones, cargá el porcentaje de cada uno en la columna "Comisión %" de la pestaña Profesionales.</div>';
 if(r.servicios.length)h+='<h2 style="margin-top:20px">Lo que más facturó</h2><table class="tabla"><tr><th>Servicio</th><th>Veces</th><th>Facturado</th></tr>'+r.servicios.map(function(x){return '<tr><td>'+esc(x.nombre)+'</td><td>'+x.n+'</td><td>'+plata(x.plata)+'</td></tr>'}).join('')+'</table>';
 if(r.conocio&&r.conocio.length)h+='<h2 style="margin-top:20px">Cómo los conocieron</h2><table class="tabla"><tr><th>Medio</th><th>Clientes</th></tr>'+r.conocio.map(function(x){return '<tr><td>'+esc(x.medio)+'</td><td>'+x.n+'</td></tr>'}).join('')+'</table><div style="font-size:12px;color:var(--mut);margin-top:6px">De todos los clientes que lo contaron al reservar o en su ficha.</div>';
 $('#nu').innerHTML=h}).catch(function(){$('#nu').style.opacity=1})}
function filtrar(){if(!C)return;var q=$('#buscar').value.trim().toLowerCase(),qd=q.replace(/\\D/g,'');
 var l=C.clientes.filter(function(c){return !q||c.nombre.toLowerCase().indexOf(q)>=0||(qd.length>2&&c.wa.indexOf(qd)>=0)}).slice(0,60);
 $('#cl').innerHTML=l.length?l.map(function(c){var i=C.clientes.indexOf(c);return '<button class="cl" data-ci="'+i+'"><span>'+esc(c.nombre||c.wa)+(c.baja?' <small>· no escribir</small>':'')+'</span><small>'+c.visitas+' visita'+(c.visitas===1?'':'s')+(c.ultimo?' · '+esc(c.ultimo):'')+'</small></button>'}).join(''):'<div class="libre" style="padding:12px">No hay clientes con ese nombre.</div>';
 document.querySelectorAll('[data-ci]').forEach(function(b){b.onclick=function(){var c=C.clientes[+b.dataset.ci];ficha(c.wa,c.nombre)}})}
$('#buscar').oninput=filtrar;
var FA=null;
function ficha(wa,nombre){FA=[wa,nombre];$('#f-nom').textContent=nombre||'Cliente';$('#f-cuerpo').innerHTML='<div class="libre">Cargando…</div>';abrir('#m-ficha');
 api({accion:'panel_ficha',wa:wa||'',nombre:nombre||''}).then(function(f){if(!f.ok){$('#f-cuerpo').innerHTML='<div class="err">'+esc(f.error)+'</div>';return}
  var h='<div class="stats">'+(f.wa?'<span><a href="https://wa.me/'+f.wa+'" target="_blank" rel="noopener">+'+f.wa+'</a></span>':'<span>Sin WhatsApp</span>')+'<span>'+f.visitas+' visita'+(f.visitas===1?'':'s')+'</span>'+(f.noVino?'<span>No vino '+f.noVino+'</span>':'')+(f.cancelo?'<span>Canceló '+f.cancelo+'</span>':'')+(f.gastado?'<span>'+plata(f.gastado)+' en total</span>':'')+(f.habitual?'<span>Se atiende con '+esc(f.habitual)+'</span>':'')+'</div>';
  if(f.proximos.length)h+='<div class="campo"><span>Próximos turnos</span>'+f.proximos.map(function(t){return '<div class="hist">'+esc(t.fecha)+' · '+t.hora+' · '+esc(t.servicio)+' <small>con '+esc(t.prof)+'</small></div>'}).join('')+'</div>';
  h+='<div class="campo"><span>Fórmula / color</span><textarea id="f-for" maxlength="300" placeholder="Ej.: 6.1 + 20 vol, 35 min">'+esc(f.formula)+'</textarea></div>';
  h+='<div class="campo"><span>Alergias o cuidados</span><input id="f-ale" maxlength="200" value="'+esc(f.alergias)+'" placeholder="Ej.: cuero cabelludo sensible"></div>';
  h+='<div class="campo"><span>Notas</span><textarea id="f-not" maxlength="500" placeholder="Lo que haga falta recordar">'+esc(f.notas)+'</textarea></div>';
  h+='<div class="campo"><span>Preferencias</span><input id="f-pre" maxlength="200" value="'+esc(f.preferencias)+'" placeholder="Ej.: café sin azúcar, prefiere no charlar"></div>';
  h+='<div class="dos"><div class="campo"><span>Cumpleaños</span><input id="f-cum" maxlength="5" placeholder="dd/mm" value="'+esc(f.cumple)+'"></div><div class="campo"><span>Cómo nos conoció</span><select id="f-con"><option value=""></option>'+D.conocio.map(function(x){return '<option'+(x===f.conocio?' selected':'')+'>'+esc(x)+'</option>'}).join('')+'</select></div></div>';
  if(D.color){var te=f.test,tx=te.estado==='positivo'?'Dio positivo: no usar ese producto.':te.estado==='vencido'?'Tiene más de 6 meses: conviene repetirlo al menos 48 h antes del próximo color.':te.estado==='sin'?'Sin test cargado. Hacelo al menos 48 h antes del color.':'Vigente: se hizo hace '+te.hace+' días.';
   h+='<div class="campo"><span>Test de alergia al color</span><div class="tres"><input type="date" id="f-tf" value="'+esc(te.fecha||'')+'"><select id="f-tr"><option value="">Resultado</option><option'+(te.resultado==='Negativo'?' selected':'')+'>Negativo</option><option'+(te.resultado==='Positivo'?' selected':'')+'>Positivo</option></select><input id="f-tp" maxlength="80" placeholder="Producto" value="'+esc(te.producto||'')+'"></div><small class="ay2">'+tx+'</small></div>'}
  h+='<div class="campo"><span>Fotos</span><select id="f-pf">'+[['No','No guardar fotos'],['Solo ficha','Puede guardarse en su ficha'],['Ficha y redes','Ficha y también redes']].map(function(o){return '<option value="'+o[0]+'"'+((f.permisoFotos||'No')===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select><small class="ay2">Solo con su permiso. Para publicar en redes hace falta un permiso aparte.</small></div>';
  h+='<div class="err" id="f-err">'+(f.wa?'':'Para guardar la ficha cargá el WhatsApp del cliente en un turno.')+'</div><div class="pie"><button class="btn sec" data-cerrar2>Cerrar</button><button class="btn" id="f-ok"'+(f.wa?'':' disabled')+'>Guardar ficha</button></div>';
  if(f.historial.length)h+='<div class="campo" style="margin-top:16px"><span>Historial</span>'+f.historial.map(function(t){return '<div class="hist">'+esc(t.fecha)+' · '+esc(t.servicio)+' <small>con '+esc(t.prof)+' · '+esc(t.estado)+'</small>'+(t.tecnica?'<br><small>'+esc(t.tecnica)+'</small>':'')+(t.notas?'<br><small>'+esc(t.notas)+'</small>':'')+(/cancel/i.test(t.estado)||!t.id?'':'<br><button class="mini" data-ht="'+esc(t.id)+'">'+(t.tecnica||t.fotos?'Ver ficha técnica'+(t.fotos?' · '+t.fotos+' foto'+(t.fotos>1?'s':''):''):'Anotar ficha técnica')+'</button>')+'</div>'}).join('')+'</div>';
  if(f.guardado)h+='<button class="link" id="f-baja">'+(f.baja?'Volver a permitir mensajes':'No volver a escribirle')+'</button>';
  $('#f-cuerpo').innerHTML=h;
  $('#f-cuerpo').querySelectorAll('[data-ht]').forEach(function(b){b.onclick=function(){tecnica(b.dataset.ht)}});
  $('#f-cuerpo').querySelector('[data-cerrar2]').onclick=function(){$('#m-ficha').classList.remove('on')};
  if(f.wa)$('#f-ok').onclick=function(){var b=this;b.disabled=true;b.textContent='Guardando…';api({accion:'panel_ficha_guardar',wa:f.wa,nombre:f.nombre,formula:$('#f-for').value,alergias:$('#f-ale').value,notas:$('#f-not').value,preferencias:$('#f-pre').value,cumple:$('#f-cum').value,conocio:$('#f-con').value,testFecha:$('#f-tf')?$('#f-tf').value:undefined,testResultado:$('#f-tr')?$('#f-tr').value:undefined,testProducto:$('#f-tp')?$('#f-tp').value:undefined,permisoFotos:$('#f-pf').value}).then(function(r){b.disabled=false;b.textContent='Guardar ficha';if(!r.ok){$('#f-err').textContent=r.error;return}$('#m-ficha').classList.remove('on');cargar()}).catch(function(){b.disabled=false;b.textContent='Guardar ficha';$('#f-err').textContent='Sin conexión.'})};
  var bj=$('#f-baja');if(bj)bj.onclick=function(){api({accion:'panel_baja',wa:f.wa,baja:!f.baja}).then(function(){$('#m-ficha').classList.remove('on');if(C)clientes()})};
 }).catch(function(){$('#f-cuerpo').innerHTML='<div class="err">Sin conexión.</div>'})}
function tecnica(id){$('#tc-tit').textContent='Ficha técnica';$('#tc-cuerpo').innerHTML='<div class="libre">Cargando…</div>';abrir('#m-tec');
 api({accion:'panel_tecnica',id:id}).then(function(f){if(!f.ok){$('#tc-cuerpo').innerHTML='<div class="err">'+esc(f.error)+'</div>';return}
  $('#tc-tit').textContent=f.servicio+' · '+f.nombre;
  var h='<div class="stats"><span>'+esc(f.fecha)+'</span>'+(f.prof?'<span>Con '+esc(f.prof)+'</span>':'')+'<span>Ficha de '+esc(f.tipo.toLowerCase())+'</span></div>';
  if(f.anterior)h+='<button class="mini" id="tc-copiar" style="margin:0 0 12px">Traer lo de la última vez ('+esc(f.anterior.fecha)+')</button>';
  h+=f.campos.map(function(c,i){return '<div class="campo"><span>'+esc(c)+'</span><input data-tc="'+i+'" maxlength="120" value="'+esc(f.valores[c]||'')+'" placeholder="'+esc(f.ejemplos[c]||'')+'"></div>'}).join('');
  h+='<div class="campo"><span>Fotos de cómo quedó</span><div class="fotos" id="tc-fotos">'+f.fotos.map(function(u){return '<img src="'+u+'" alt="Foto del turno">'}).join('')+'</div>'+
   (f.permiso?'':'<label class="ck2"><input type="checkbox" id="tc-perm">El cliente aceptó que guardemos la foto en su ficha. No se publica.</label>')+
   '<label class="btn sec" style="cursor:pointer">Agregar foto<input type="file" accept="image/*" id="tc-file" style="display:none"></label><div class="err" id="tc-ferr"></div></div>';
  h+='<div class="err" id="tc-err"></div><div class="pie"><button class="btn sec" id="tc-cerrar">Cerrar</button><button class="btn" id="tc-ok">Guardar</button></div>';
  $('#tc-cuerpo').innerHTML=h;
  $('#tc-cerrar').onclick=function(){$('#m-tec').classList.remove('on')};
  if(f.anterior)$('#tc-copiar').onclick=function(){f.campos.forEach(function(c,i){var x=document.querySelector('[data-tc="'+i+'"]');if(!x.value)x.value=f.anterior.valores[c]||''})};
  $('#tc-file').onchange=function(){var inp=this,fl=inp.files&&inp.files[0],pm=$('#tc-perm');if(!fl)return;
   if(pm&&!pm.checked){$('#tc-ferr').textContent='Primero marcá que el cliente está de acuerdo.';inp.value='';return}
   $('#tc-ferr').textContent='Subiendo la foto…';
   achicar(fl,function(data){api({accion:'panel_foto',id:f.id,data:data,permiso:pm?pm.checked:false}).then(function(r){inp.value='';if(!r.ok){$('#tc-ferr').textContent=r.error;return}$('#tc-ferr').textContent='';
    $('#tc-fotos').insertAdjacentHTML('beforeend','<img src="'+data+'" alt="Foto del turno">');if(pm){f.permiso=true;pm.closest('label').remove()}}).catch(function(){inp.value='';$('#tc-ferr').textContent='No se pudo subir. Probá de nuevo.'})})};
  $('#tc-ok').onclick=function(){var b=this,c={};f.campos.forEach(function(k,i){c[k]=document.querySelector('[data-tc="'+i+'"]').value});b.disabled=true;b.textContent='Guardando…';
   api({accion:'panel_tecnica_guardar',id:f.id,campos:c}).then(function(r){b.disabled=false;b.textContent='Guardar';if(!r.ok){$('#tc-err').textContent=r.error;return}$('#m-tec').classList.remove('on');cargar();if(FA&&$('#m-ficha').classList.contains('on'))ficha(FA[0],FA[1])}).catch(function(){b.disabled=false;b.textContent='Guardar';$('#tc-err').textContent='Sin conexión.'})};
 }).catch(function(){$('#tc-cuerpo').innerHTML='<div class="err">Sin conexión.</div>'})}
function achicar(fl,cb){var rd=new FileReader();rd.onload=function(){var im=new Image();im.onload=function(){var k=Math.min(1,1280/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);cb(cv.toDataURL('image/jpeg',.82))};im.src=rd.result};rd.readAsDataURL(fl)}
function gErr(t){var e=$('#g-err');e.textContent=t||'';e.style.display=t?'':'none'}
function galeria(r){var L=$('#g-lista');if(!r)L.innerHTML='<div class="vacio">Cargando…</div>';(r?Promise.resolve(r):api({accion:'tu_galeria',op:'ver'})).then(function(r){if(!r.ok){gErr(r.error);return}var g=r.fotos||[];L.innerHTML=g.length?g.map(function(f){return '<div><img loading="lazy" src="'+esc(f.url)+'" alt=""><button data-gb="'+esc(f.id)+'">Borrar</button>'+(f.d?'<small>'+esc(f.d)+'</small>':'')+'</div>'}).join(''):'<div class="vacio">Todavía no subiste fotos.</div>';L.querySelectorAll('[data-gb]').forEach(function(b){b.onclick=function(){if(b.dataset.seg!=='1'){b.dataset.seg='1';b.textContent='¿Seguro?';return}b.disabled=true;api({accion:'tu_galeria',op:'borrar',id:b.dataset.gb}).then(galeria).catch(function(){gErr('Sin conexión.')})}})}).catch(function(){gErr('Sin conexión.')})}
$('#g-subir').onclick=function(){gErr('');if(!$('#g-ok').checked){gErr('Antes de subir, confirmá que la persona está de acuerdo.');return}$('#g-file').click()};
$('#g-file').onchange=function(){var fl=this.files[0];if(!fl)return;var b=$('#g-subir');b.disabled=true;b.textContent='Subiendo…';var fin=function(){b.disabled=false;b.textContent='+ Subir foto';$('#g-file').value=''};achicar(fl,function(u){api({accion:'tu_galeria',op:'subir',foto:u,desc:$('#g-desc').value,permiso:true}).then(function(r){fin();if(!r.ok){gErr(r.error);return}$('#g-desc').value='';$('#g-ok').checked=false;galeria(r)}).catch(function(){fin();gErr('Sin conexión.')})})};
cargar();clientes();setInterval(function(){if(!document.hidden&&!document.querySelector('.modal.on'))cargar()},30000);
</script>${TU_BOT_UI}${TM.panelUi || ''}${typeof cjPanelUi_ === 'function' ? cjPanelUi_(D, L) : ''}${D.cancha && typeof caPanelUi_ === 'function' ? caPanelUi_(D, L, k) : ''}${D.lavadero && typeof lvPanelUi_ === 'function' ? lvPanelUi_(D, L, k) : ''}${typeof xtPanelUi_ === 'function' ? xtPanelUi_(D, L, k) : ''}${typeof mpPanelUi_ === 'function' ? mpPanelUi_(D, L, k) : ''}${typeof fePanelUi_ === 'function' ? fePanelUi_(D, L, k) : ''}${typeof cbPanelTurnos_ === 'function' ? cbPanelTurnos_(D, L, k) : ''}${typeof hoPanelUi_ === 'function' ? hoPanelUi_(D, L, k) : ''}${typeof avPanelUi_ === 'function' ? avPanelUi_(D, L, k) : ''}</body></html>`;
}

// Registra la demo de turnos en Nodelico_Locales (agrega la columna Rubro si falta).
function registrarDemoTurnos() {
  const id = nlProp_('TURNOS_DEMO_ID'); if (!id) throw new Error('Primero corré crearDemoTurnos');
  const sh = SpreadsheetApp.openById(nlProp_('LOCALES_ID')).getSheetByName('Locales');
  let h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  if (h.indexOf('Rubro') < 0) {
    const c = sh.getLastColumn() + 1; sh.getRange(3, c).setValue('Rubro').setBackground('#C8553D').setFontColor('#FFFFFF').setFontWeight('bold');
    sh.setColumnWidth(c, 110); if (sh.getLastRow() >= 4) sh.getRange(4, c, sh.getLastRow() - 3, 1).setValue('Restaurante');
    h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  }
  const ss = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(ss, 'Locales', 'Slug', { Slug: 'estudio-bruma', Nombre: 'Estudio Bruma (demo)', Planilla: id, Comercio_ID: 'TURN-DEMO-001', Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales']);
  const cfg = {}; nlLeer_(SpreadsheetApp.openById(id), 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  Logger.log('ok · página: ' + nlProp_('PUB_URL') + '?l=estudio-bruma · panel: ' + nlProp_('PANEL_URL') + '?l=estudio-bruma&k=' + cfg.codigo_panel);
}
function probarTurnosDemo() {
  const T = Object.assign({ slug: 'estudio-bruma' }, tuLocales_()['estudio-bruma']);
  const r = tuManejar_({}, { accion: 'tu_disponible', servicio: 'Corte y peinado', profesional: '' }, T);
  Logger.log(JSON.stringify(r.resp).slice(0, 1500));
}

// ── Clientes: ficha, "para volver a llamar" ──
const TU_FICHA_COLS = ['Fórmula / color', 'Alergias o cuidados', 'Último aviso'];
function tuWa_(v) { return String(v || '').replace(/\D/g, ''); }
function tuDiasEntre_(a, b) { const f = s => { const p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }; return Math.round((f(b) - f(a)) / 864e5); }
function tuDdmm_(iso) { const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
// Historial de un cliente: por WhatsApp, o por nombre si el turno no tiene WhatsApp.
function tuHistorial_(turnos, wa, nombre) {
  const n = String(nombre || '').trim().toLowerCase();
  return turnos.filter(r => r.ID && (wa ? tuWa_(r.WhatsApp) === wa : String(r.Nombre || '').trim().toLowerCase() === n))
    .map(r => ({ id: r.ID, tecnica: r['Ficha técnica'] || '', fotos: String(r.Fotos || '').split(',').filter(Boolean).length, iso: tuIsoDe_(r.Fecha), hora: tuHora_(Math.max(tuMin_(r.Hora), 0)), servicio: r.Servicio || '', prof: r.Profesional || '', estado: r.Estado || 'Confirmado', precio: tuNum_(r.Precio), notas: r.Notas || '' }))
    .filter(t => t.iso).sort((a, b) => (a.iso + a.hora) < (b.iso + b.hora) ? 1 : -1);
}
function tuFicha_(ss, b) {
  const wa = tuWa_(b.wa), nombre = String(b.nombre || '').trim();
  const cl = wa ? nlLeer_(ss, 'Clientes').find(r => tuWa_(r.WhatsApp) === wa) : null;
  const h = tuHistorial_(nlLeer_(ss, 'Turnos'), wa, nombre), hoy = tuHoy_();
  const fueron = h.filter(t => /lleg/i.test(t.estado)), cuenta = {};
  fueron.forEach(t => { cuenta[t.prof] = (cuenta[t.prof] || 0) + 1; });
  const g = k => cl ? String(cl[k] || '') : '', tf = tuIsoDe_(g('Test alergia (fecha)'));
  return { ok: true, wa, nombre: (cl && cl.Nombre) || nombre, guardado: !!cl, baja: !!cl && tuSi_(cl.Baja),
    formula: g('Fórmula / color'), alergias: g('Alergias o cuidados'), notas: g('Notas'), preferencias: g('Preferencias'), cumple: g('Cumpleaños'), conocio: g('Cómo nos conoció'), permisoFotos: g('Permiso fotos'),
    test: { fecha: tf, resultado: g('Test alergia (resultado)'), producto: g('Test alergia (producto)'), estado: tuTestEstado_(cl), hace: tf ? tuDiasEntre_(tf, hoy) : null },
    visitas: fueron.length, noVino: h.filter(t => /no vino/i.test(t.estado)).length, cancelo: h.filter(t => /cancel/i.test(t.estado) && !/lo cambi/i.test(t.notas)).length, gastado: fueron.reduce((s, t) => s + t.precio, 0),
    habitual: Object.keys(cuenta).sort((x, y) => cuenta[y] - cuenta[x])[0] || '',
    proximos: h.filter(t => t.iso >= hoy && /confirm/i.test(t.estado)).reverse().map(t => ({ fecha: tuEtiqueta_(t.iso), hora: t.hora, servicio: t.servicio, prof: t.prof })),
    historial: h.filter(t => t.iso < hoy || !/confirm/i.test(t.estado)).slice(0, 15).map(t => ({ fecha: tuEtiqueta_(t.iso) + (t.iso.slice(0, 4) !== hoy.slice(0, 4) ? ' ' + t.iso.slice(0, 4) : ''), servicio: t.servicio, prof: t.prof, estado: t.estado, notas: t.notas, id: t.id, tecnica: t.tecnica, fotos: t.fotos })) };
}
function tuFichaGuardar_(ss, b, L) {
  const wa = tuWa_(b.wa); if (wa.length < 10) return { ok: false, error: 'Para guardar la ficha hace falta el WhatsApp del cliente.' };
  const corto = (v, n) => { const x = String(v || '').trim().slice(0, n); return /^[=+\-@]/.test(x) ? "'" + x : x; };
  const cum = tuCumple_(b.cumple), tf = /^\d{4}-\d{2}-\d{2}$/.test(String(b.testFecha || '')) ? tuDdmm_(String(b.testFecha)) : '';
  if (String(b.cumple || '').trim() && !cum) return { ok: false, error: 'Revisá el cumpleaños: día y mes, por ejemplo 15/03.' };
  const nuevo = !nlLeer_(ss, 'Clientes').some(r => tuWa_(r.WhatsApp) === wa);
  nlActualizar_(ss, 'Clientes', 'WhatsApp', { Comercio_ID: L.cid, WhatsApp: wa, Nombre: corto(b.nombre, 60) || undefined, 'Fórmula / color': corto(b.formula, 300), 'Alergias o cuidados': corto(b.alergias, 200), Notas: corto(b.notas, 500),
    Preferencias: b.preferencias === undefined ? undefined : corto(b.preferencias, 200), 'Cumpleaños': b.cumple === undefined ? undefined : cum,
    'Cómo nos conoció': b.conocio === undefined ? undefined : (TU_CONOCIO.indexOf(String(b.conocio)) >= 0 ? String(b.conocio) : ''),
    'Test alergia (fecha)': b.testFecha === undefined ? undefined : tf, 'Test alergia (resultado)': b.testResultado === undefined ? undefined : (/^(Negativo|Positivo)$/.test(String(b.testResultado)) ? String(b.testResultado) : ''),
    'Test alergia (producto)': b.testProducto === undefined ? undefined : corto(b.testProducto, 80),
    'Permiso fotos': /^(No|Solo ficha|Ficha y redes)$/.test(String(b.permisoFotos || '')) ? String(b.permisoFotos) : undefined,
    Consentimiento: nuevo ? 'Cargado por el local' : undefined, Baja: nuevo ? 'No' : undefined }, true);
  return { ok: true };
}
// Clientes que ya deberían haber vuelto según "Volver cada (días)" del último servicio.
function tuVolver_(ss, D) {
  const hoy = tuHoy_(), turnos = nlLeer_(ss, 'Turnos'), cada = {}, porWa = {};
  D.servicios.forEach(s => { if (s.volver) cada[s.nombre] = s.volver; });
  turnos.forEach(r => { const wa = tuWa_(r.WhatsApp); if (wa) (porWa[wa] = porWa[wa] || []).push(r); });
  const lista = [], todos = [], cumples = [];
  nlLeer_(ss, 'Clientes').forEach(c => {
    const wa = tuWa_(c.WhatsApp); if (!wa) return;
    const h = tuHistorial_(porWa[wa] || [], wa, ''), ult = h.find(t => /lleg/i.test(t.estado) && t.iso <= hoy);
    const baja = tuSi_(c.Baja) || /^no$/i.test(String(c.Consentimiento || '').trim());
    todos.push({ nombre: c.Nombre || '', wa, visitas: h.filter(t => /lleg/i.test(t.estado)).length, ultimo: ult ? tuEtiqueta_(ult.iso) : '', baja });
    const cu = String(c['Cumpleaños'] || '').match(/^'?(\d{1,2})\/(\d{1,2})/);
    if (cu && !baja) { const en = tuDiasCumple_(+cu[1], +cu[2], hoy); if (en <= 7) cumples.push({ nombre: c.Nombre || '', wa, en, fecha: tuEtiqueta_(tuSumarDias_(hoy, en)) }); }
    if (baja || !ult || !cada[ult.servicio]) return;
    if (h.some(t => t.iso >= hoy && /confirm/i.test(t.estado))) return; // ya tiene turno
    const hace = tuDiasEntre_(ult.iso, hoy), aviso = tuIsoDe_(c['Último aviso']);
    if (hace < cada[ult.servicio] || (aviso && aviso >= ult.iso && tuDiasEntre_(aviso, hoy) < 21)) return;
    lista.push({ nombre: c.Nombre || '', wa, servicio: ult.servicio, prof: ult.prof, hace, cada: cada[ult.servicio], avisado: aviso && aviso >= ult.iso ? tuEtiqueta_(aviso) : '' });
  });
  lista.sort((a, b) => (b.hace - b.cada) - (a.hace - a.cada));
  todos.sort((a, b) => a.nombre.localeCompare(b.nombre));
  return { ok: true, volver: lista, clientes: todos.slice(0, 500), cumples: cumples.sort((a, b) => a.en - b.en), local: D.cfg.nombre_local || '' };
}

// Agrega las columnas nuevas (ficha y "Volver cada") a una planilla de turnos. Se puede correr varias veces.
function tuMigrarFicha_(id) {
  const ss = SpreadsheetApp.openById(id), hecho = [];
  const agregar = (hoja, cols) => {
    const sh = ss.getSheetByName(hoja); if (!sh) return;
    cols.forEach(n => {
      const h = nlEncabezados_(sh); if (h.indexOf(n) >= 0) return;
      const c = h.length + 1; sh.insertColumnAfter(h.length);
      sh.getRange(3, c - 1).copyTo(sh.getRange(3, c), { formatOnly: true }); sh.getRange(3, c).setValue(n);
      if (sh.getMaxRows() > 3) sh.getRange(4, c - 1, sh.getMaxRows() - 3, 1).copyTo(sh.getRange(4, c, sh.getMaxRows() - 3, 1), { formatOnly: true }); if (sh.getMaxRows() > 3) sh.getRange(4, c, sh.getMaxRows() - 3, 1).clearDataValidations();
      sh.setColumnWidth(c, n === 'Último aviso' ? 110 : 200); hecho.push(hoja + ': ' + n);
    });
  };
  agregar('Clientes', TU_FICHA_COLS);
  agregar('Servicios', ['Volver cada (días)']);
  // Valores sugeridos si la columna está vacía.
  const sh = ss.getSheetByName('Servicios'), h = nlEncabezados_(sh), cv = h.indexOf('Volver cada (días)') + 1, cc = h.indexOf('Categoría') + 1, cs = h.indexOf('Servicio') + 1;
  if (cv && sh.getLastRow() >= 4) {
    const n = sh.getLastRow() - 3, v = sh.getRange(4, 1, n, h.length).getDisplayValues();
    v.forEach((r, i) => {
      if (!r[cs - 1] || r[cv - 1] !== '') return;
      const t = (r[cc - 1] + ' ' + r[cs - 1]).toLowerCase();
      const d = /color|raíz|mechas|balayage|reflejos/.test(t) ? 42 : /barba|barber/.test(t) ? 21 : /uña|esmalt|manic|pedic/.test(t) ? 21 : /ceja|pesta/.test(t) ? 28 : /corte/.test(t) ? 35 : /tratam|alisado|keratina|botox/.test(t) ? 60 : /depil/.test(t) ? 30 : '';
      if (d) sh.getRange(i + 4, cv).setValue(d);
    });
  }
  return hecho;
}
function migrarFichaTurnos() {
  const ids = [nlProp_('TURNOS_DEMO_ID'), nlProp_('TURNOS_PLANTILLA_ID')].concat(Object.keys(tuLocales_()).map(s => tuLocales_()[s].sheet));
  const vistos = {};
  ids.filter(Boolean).forEach(id => { if (vistos[id]) return; vistos[id] = 1; Logger.log(id + ' → ' + (tuMigrarFicha_(id).join(', ') || 'ya estaba')); });
}

// ── Ficha técnica por visita, test de alergia, fotos, cumpleaños ──
const TU_FICHA_TIPOS = {
  'Color': ['Base natural', '% de canas', 'Marca y tono', 'Oxidante', 'Tiempo de pose', 'Matizador', 'Cómo quedó'],
  'Corte': ['Largo', 'Técnica', 'Productos', 'Cómo quedó'],
  'Barbería': ['Máquina (número)', 'Degradé', 'Arriba', 'Barba', 'Productos'],
  'Uñas': ['Sistema', 'Marca y color', 'Forma y largo', 'Estado de la uña'],
  'Pestañas': ['Tipo', 'Material', 'Curvatura', 'Largo', 'Adhesivo'],
  'Cejas': ['Técnica', 'Tinte', 'Forma'],
  'Tratamiento': ['Producto', 'Zona', 'Indicaciones para casa'],
  'General': ['Detalle']
};
const TU_FICHA_EJ = {
  'Base natural': 'Ej.: 6', '% de canas': 'Ej.: 30%', 'Marca y tono': 'Ej.: 7.1', 'Oxidante': 'Ej.: 20 vol, 1 a 1,5', 'Tiempo de pose': 'Ej.: 35 min', 'Matizador': 'Ej.: perla, 10 min',
  'Cómo quedó': 'Ej.: parejo; la próxima un poco más frío', 'Largo': 'Ej.: a los hombros', 'Técnica': 'Ej.: capas largas', 'Productos': 'Ej.: cera mate',
  'Máquina (número)': 'Ej.: 1 a los costados', 'Degradé': 'Ej.: bajo, en 0', 'Arriba': 'Ej.: tijera, 4 cm', 'Barba': 'Ej.: perfilada en 3',
  'Sistema': 'Ej.: semipermanente', 'Marca y color': 'Ej.: nude 12', 'Forma y largo': 'Ej.: almendra corta', 'Estado de la uña': 'Ej.: frágil en el pulgar',
  'Tipo': 'Ej.: volumen', 'Material': 'Ej.: seda', 'Curvatura': 'Ej.: C', 'Adhesivo': 'Ej.: para ojos sensibles', 'Tinte': 'Ej.: castaño claro', 'Forma': 'Ej.: natural',
  'Producto': 'Ej.: keratina', 'Zona': 'Ej.: medios y puntas', 'Indicaciones para casa': 'Ej.: no lavar por 48 h', 'Detalle': 'Qué se hizo'
};
const TU_CONOCIO = ['Instagram', 'Recomendación', 'Google o Maps', 'Pasó por la puerta', 'TikTok', 'Otro'];
const TU_CLI_COLS2 = ['Preferencias', 'Cumpleaños', 'Cómo nos conoció', 'Test alergia (fecha)', 'Test alergia (resultado)', 'Test alergia (producto)', 'Permiso fotos'];

// Tipo de ficha de un servicio: la columna "Ficha" de Servicios, o se adivina por el nombre.
function tuTipoFicha_(s) {
  const f = String(s.ficha || '').trim(); if (TU_FICHA_TIPOS[f]) return f;
  const t = (String(s.cat || '') + ' ' + String(s.nombre || '')).toLowerCase();
  return /color|raíz|raiz|mechas|balayage|reflejos|tintura|platinado/.test(t) ? 'Color' : /barba|barber|fade|degrad/.test(t) ? 'Barbería'
    : /uña|esmalt|manic|pedic|kapping/.test(t) ? 'Uñas' : /pesta/.test(t) ? 'Pestañas' : /ceja/.test(t) ? 'Cejas'
    : /tratam|alisado|keratina|botox|facial|masaje|depil|limpieza/.test(t) ? 'Tratamiento' : /corte|peinado|brushing/.test(t) ? 'Corte' : 'General';
}
function tuTipoDe_(D, nombre) { const s = D.servicios.find(x => x.nombre === nombre); return s ? s.tipo : tuTipoFicha_({ nombre }); }
function tuTecnicaLeer_(txt) { const o = {}; String(txt || '').split(' · ').forEach(p => { const i = p.indexOf(': '); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 2).trim(); }); return o; }
function tuTecnicaTexto_(tipo, campos) {
  return (TU_FICHA_TIPOS[tipo] || TU_FICHA_TIPOS.General).map(k => [k, String((campos || {})[k] || '').replace(/·/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120)])
    .filter(x => x[1]).map(x => x[0] + ': ' + x[1]).join(' · ').slice(0, 1000);
}
// Test de alergia para color: '' vigente, 'sin', 'vencido' (más de 6 meses) o 'positivo'.
function tuTestEstado_(cl) {
  if (!cl) return 'sin';
  if (/positiv/i.test(String(cl['Test alergia (resultado)'] || ''))) return 'positivo';
  const f = tuIsoDe_(cl['Test alergia (fecha)']); if (!f) return 'sin';
  return tuDiasEntre_(f, tuHoy_()) > 180 ? 'vencido' : '';
}
function tuCumple_(v) {
  const m = String(v || '').trim().replace(/^'/, '').match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12) return '';
  return ('0' + m[1]).slice(-2) + '/' + ('0' + m[2]).slice(-2);
}
function tuDiasCumple_(d, m, hoy) {
  const y = +hoy.slice(0, 4);
  for (const yy of [y, y + 1]) { const n = tuDiasEntre_(hoy, yy + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2)); if (n >= 0) return n; }
  return 999;
}
function tuConocio_(ss) {
  const n = {}; nlLeer_(ss, 'Clientes').forEach(c => { const v = String(c['Cómo nos conoció'] || '').trim(); if (v) n[v] = (n[v] || 0) + 1; });
  return Object.keys(n).map(k => ({ medio: k, n: n[k] })).sort((a, b) => b.n - a.n);
}

function tuTecnica_(ss, D, b) {
  const id = String(b.id || ''), turnos = nlLeer_(ss, 'Turnos'), t = turnos.find(r => r.ID === id);
  if (!t) return { ok: false, error: 'No encontré ese turno.' };
  const tipo = tuTipoDe_(D, t.Servicio), wa = tuWa_(t.WhatsApp), iso = tuIsoDe_(t.Fecha);
  const ant = tuHistorial_(turnos, wa, t.Nombre).find(x => x.id !== id && x.tecnica && x.iso <= iso && tuTipoDe_(D, x.servicio) === tipo);
  const cl = wa ? nlLeer_(ss, 'Clientes').find(r => tuWa_(r.WhatsApp) === wa) : null;
  const campos = TU_FICHA_TIPOS[tipo] || TU_FICHA_TIPOS.General;
  return { ok: true, id, tipo, campos, ejemplos: campos.reduce((o, k) => (o[k] = TU_FICHA_EJ[k] || '', o), {}), valores: tuTecnicaLeer_(t['Ficha técnica']),
    anterior: ant ? { fecha: tuEtiqueta_(ant.iso), valores: tuTecnicaLeer_(ant.tecnica) } : null,
    fotos: tuFotos_(t, 6), permiso: /ficha/i.test(String((cl && cl['Permiso fotos']) || '')),
    servicio: t.Servicio || '', nombre: t.Nombre || '', prof: t.Profesional || '', fecha: iso ? tuEtiqueta_(iso) : '' };
}
function tuTecnicaGuardar_(ss, D, b) {
  const id = String(b.id || ''), t = nlLeer_(ss, 'Turnos').find(r => r.ID === id); if (!t) return { ok: false, error: 'No encontré ese turno.' };
  const tipo = tuTipoDe_(D, t.Servicio), txt = tuTecnicaTexto_(tipo, b.campos || {}), wa = tuWa_(t.WhatsApp);
  nlActualizar_(ss, 'Turnos', 'ID', { ID: id, 'Ficha técnica': txt }, false);
  // En color, la fórmula de la última visita pasa a ser la fórmula actual de la ficha.
  if (tipo === 'Color' && txt && wa) {
    const ultimo = tuHistorial_(nlLeer_(ss, 'Turnos'), wa, '').find(x => /lleg|confirm/i.test(x.estado) && tuTipoDe_(D, x.servicio) === 'Color' && x.tecnica);
    if (ultimo && ultimo.id === id) nlActualizar_(ss, 'Clientes', 'WhatsApp', { WhatsApp: wa, 'Fórmula / color': txt.slice(0, 300) }, false);
  }
  return { ok: true };
}

// Fotos: van a una carpeta privada del Drive de Nodelico, una subcarpeta por local. No se comparten.
function tuCarpetaFotos_(slug) {
  let raizId = nlProp_('FOTOS_FOLDER_ID');
  if (!raizId) { raizId = DriveApp.getFolderById(FOLDER_ID).createFolder('Fotos de clientes (privado)').getId(); PropertiesService.getScriptProperties().setProperty('FOTOS_FOLDER_ID', raizId); }
  const raiz = DriveApp.getFolderById(raizId), it = raiz.getFoldersByName(slug);
  return it.hasNext() ? it.next() : raiz.createFolder(slug);
}
function tuFotoGuardar_(ss, b, L) {
  const id = String(b.id || ''), data = String(b.data || '').replace(/^data:image\/\w+;base64,/, '');
  if (!id || !data) return { ok: false, error: 'Falta la foto.' };
  if (data.length > 4e6) return { ok: false, error: 'La foto es muy pesada. Probá con otra.' };
  const t = nlLeer_(ss, 'Turnos').find(r => r.ID === id); if (!t) return { ok: false, error: 'No encontré ese turno.' };
  const previas = String(t.Fotos || '').split(',').map(x => x.trim()).filter(Boolean);
  if (previas.length >= 6) return { ok: false, error: 'Ya hay 6 fotos en este turno.' };
  const wa = tuWa_(t.WhatsApp), cl = wa ? nlLeer_(ss, 'Clientes').find(r => tuWa_(r.WhatsApp) === wa) : null, permiso = String((cl && cl['Permiso fotos']) || '');
  if (!/ficha/i.test(permiso) && b.permiso !== true) return { ok: false, error: 'Antes de guardar la foto, confirmá que el cliente está de acuerdo.' };
  if (cl && !/ficha/i.test(permiso)) nlActualizar_(ss, 'Clientes', 'WhatsApp', { WhatsApp: wa, 'Permiso fotos': 'Solo ficha' }, false);
  const blob = Utilities.newBlob(Utilities.base64Decode(data), 'image/jpeg', id + '-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + '.jpg');
  const f = tuCarpetaFotos_(L.slug).createFile(blob);
  nlActualizar_(ss, 'Turnos', 'ID', { ID: id, Fotos: previas.concat(f.getId()).join(',') }, false);
  return { ok: true, n: previas.length + 1 };
}
function tuFotos_(t, max) {
  return String(t.Fotos || '').split(',').map(x => x.trim()).filter(Boolean).slice(-(max || 6)).map(fid => {
    try { return 'data:image/jpeg;base64,' + Utilities.base64Encode(DriveApp.getFileById(fid).getBlob().getBytes()); } catch (e) { return ''; }
  }).filter(Boolean);
}

// ── Diseño por rubro: peluquería (ciruela) o barbería (carbón y bronce) ──
const TU_CSS_BARBER = `:root{--bg:#F2F0EC;--card:#fff;--ink:#141619;--mut:#6B675F;--line:#DDD8CF;--acc:#A3712C;--acc2:#F1E6D2}
body{font-family:Barlow,system-ui,sans-serif;font-size:15.5px}
h1,h2,h3,.paso,.cat,.tipo,.fecha{font-family:'Barlow Condensed',Barlow,sans-serif;letter-spacing:.03em}
.btn{border-radius:8px;text-transform:uppercase;letter-spacing:.08em;font-size:15px;font-family:'Barlow Condensed',Barlow,sans-serif;font-weight:700}
input,textarea,select{border-radius:8px}
header{position:relative;padding-bottom:66px}header h1{font-size:40px;text-transform:uppercase;letter-spacing:.05em;line-height:1.02;margin:8px 0 14px}
header .tipo{color:#C9A46A;letter-spacing:.22em}
header::after{content:'';position:absolute;left:0;right:0;top:0;height:6px;background:repeating-linear-gradient(135deg,#A3712C 0 7px,#141619 7px 14px,#E8E2D6 14px 21px,#141619 21px 28px)}
.panel,.op,.elegido,.resumen,.caja-esp{border-radius:10px}.ic,.dia,.hora,.top a{border-radius:8px}
.panel{position:relative;z-index:1}.op.sel{background:#FBF6EC}.ic{background:#F3EEE5}.paso{color:var(--acc)}`;
const TU_CSS_ESTETICA = `:root{--bg:#F6F3EE;--card:#FFFDFA;--ink:#2F3A33;--mut:#7A7F76;--line:#E4DED4;--acc:#6E8B74;--acc2:#E8EFE6}
body{font-family:'DM Sans',system-ui,sans-serif;font-size:15.5px;color:var(--ink)}
h1,h2,.top h2,.ok h2{font-family:Fraunces,Georgia,serif;font-weight:500;letter-spacing:-.01em}
header{background:linear-gradient(180deg,#E6ECE3 0%,#F6F3EE 100%);color:var(--ink);padding:40px 16px 62px}
header .tipo{color:var(--acc);letter-spacing:.2em;font-weight:600}
header h1{font-size:34px;line-height:1.05;margin:10px 0 14px}
header .estado{background:rgba(47,58,51,.06);color:var(--ink)}
.panel{border-radius:22px;box-shadow:0 10px 30px rgba(47,58,51,.07)}
.ic{border-radius:50%;background:var(--acc2)}.ic svg{stroke:#56705C}
.op,.elegido,.resumen,.caja-esp{border-radius:18px}.op.sel{background:#F1F5EF}
.dia,.hora{border-radius:99px}.dia{width:62px;border-radius:20px}.dia.sel{background:var(--acc);border-color:var(--acc)}.dia.sel small{color:#E8EFE6}
.btn{border-radius:99px;letter-spacing:.02em}
input,textarea,select{border-radius:14px}
.aviso{color:#3F5546}.paso{color:var(--acc);letter-spacing:.14em}.cat{letter-spacing:.14em}
.estrellas button.on{color:#C9A35C}`;

const TU_CSS_CANCHA = `:root{--bg:#F1F3EE;--card:#fff;--ink:#14201A;--mut:#66715F;--line:#DCE2D5;--acc:#2F7A45;--acc2:#E2EFE2}
body{font-family:Sora,system-ui,sans-serif;font-size:15px}
h1,h2,.paso,.cat{font-family:Sora,system-ui,sans-serif}
header{background:repeating-linear-gradient(90deg,rgba(255,255,255,.035) 0 38px,transparent 38px 76px),#14201A}
.panel{position:relative;z-index:1}header .tipo{color:#9FD3A9;letter-spacing:.2em}header h1{font-size:32px;font-weight:700;letter-spacing:-.6px}
.panel,.op,.elegido,.resumen,.caja-esp{border-radius:12px}.ic,.dia,.hora{border-radius:10px}
.ic{background:var(--acc2)}.op.sel{background:#F2F8F2}.dia.sel{background:var(--acc);border-color:var(--acc)}.dia.sel small{color:#DDEFE0}`;

function tuTema_(D) { const b = tuTemaBase_(D); return typeof tmAplicar_ === 'function' ? tmAplicar_(D, b) : b; } // Temas.gs: estilo elegido por el local
function tuTemaBase_(D) {
  if (typeof clTemaTurnos_ === 'function') { const ct = clTemaTurnos_(D); if (ct) return ct; } // Clases.gs: clases, masajes y terapias
  if (D.lavadero && typeof lvTema_ === 'function') return lvTema_(D); // Lavadero.gs
  if (D.cancha) return { color: '#14201A', fuente: 'family=Sora:wght@400;500;600;700', css: TU_CSS_CANCHA,
    txt: { reservar: 'Reservar cancha', sub: 'Elegí deporte, cancha y horario', quien: '¿Qué cancha?', primero: 'La primera cancha libre', primeroSub: 'Te damos la que esté disponible', prof: 'Cancha', otro: 'Reservar otra cancha' } };
  if (D.estetica) return { color: '#6E8B74', fuente: 'family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,400;9..144,500', css: TU_CSS_ESTETICA,
    txt: { reservar: 'Reservar turno', sub: 'Elegí el tratamiento, con quién y el horario', quien: '¿Con quién te atendés?', primero: 'El primer horario libre', primeroSub: 'Con la profesional que tenga lugar', prof: 'Profesional', otro: 'Reservar otro turno' } };
  if (D.barber) return { color: '#141619', fuente: 'family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700', css: TU_CSS_BARBER,
    txt: { reservar: 'Reservar turno', sub: 'Elegí servicio, barbero y horario', quien: '¿Con qué barbero?', primero: 'El primero que esté libre', primeroSub: 'Con el barbero que tenga lugar', prof: 'Barbero', otro: 'Reservar otro turno' } };
  return { color: '#2B2622', fuente: 'family=Montserrat:wght@400;500;600;700', css: '',
    txt: { reservar: 'Sacar turno', sub: 'Elegí servicio, profesional y horario', quien: '¿Con quién?', primero: 'Primer horario libre', primeroSub: 'Con quien esté disponible', prof: 'Profesional', otro: 'Sacar otro turno' } };
}

// ── Migración: columnas de ficha técnica, fotos, test de alergia, cumpleaños ──
function tuAgregarCols_(ss, hoja, cols, anchos) {
  const sh = ss.getSheetByName(hoja), hecho = []; if (!sh) return hecho;
  cols.forEach(n => {
    const h = nlEncabezados_(sh); if (h.indexOf(n) >= 0) return;
    const c = h.length + 1; sh.insertColumnAfter(h.length);
    sh.getRange(3, c - 1).copyTo(sh.getRange(3, c), { formatOnly: true }); sh.getRange(3, c).setValue(n);
    if (sh.getMaxRows() > 3) { const r = sh.getRange(4, c, sh.getMaxRows() - 3, 1); sh.getRange(4, c - 1, sh.getMaxRows() - 3, 1).copyTo(r, { formatOnly: true }); r.clearDataValidations(); r.setNumberFormat('@'); }
    sh.setColumnWidth(c, (anchos && anchos[n]) || 150); hecho.push(hoja + ': ' + n);
  });
  return hecho;
}
function tuMigrarFicha2_(id) {
  const ss = SpreadsheetApp.openById(id);
  const hecho = tuAgregarCols_(ss, 'Turnos', ['Ficha técnica', 'Fotos'], { 'Ficha técnica': 320, 'Fotos': 110 })
    .concat(tuAgregarCols_(ss, 'Clientes', TU_CLI_COLS2, { 'Preferencias': 240, 'Cumpleaños': 100, 'Cómo nos conoció': 150, 'Test alergia (fecha)': 140, 'Test alergia (resultado)': 150, 'Test alergia (producto)': 170, 'Permiso fotos': 120 }))
    .concat(tuAgregarCols_(ss, 'Servicios', ['Ficha'], { 'Ficha': 120 }));
  const lista = (hoja, col, vals) => {
    const sh = ss.getSheetByName(hoja); if (!sh) return; const c = nlEncabezados_(sh).indexOf(col) + 1;
    if (c && sh.getMaxRows() > 3) sh.getRange(4, c, sh.getMaxRows() - 3, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(true).build());
  };
  lista('Clientes', 'Cómo nos conoció', TU_CONOCIO); lista('Clientes', 'Test alergia (resultado)', ['Negativo', 'Positivo']);
  lista('Clientes', 'Permiso fotos', ['No', 'Solo ficha', 'Ficha y redes']); lista('Servicios', 'Ficha', Object.keys(TU_FICHA_TIPOS));
  const sh = ss.getSheetByName('Servicios');
  if (sh && sh.getLastRow() >= 4) {
    const h = nlEncabezados_(sh), cf = h.indexOf('Ficha'), cc = h.indexOf('Categoría'), cs = h.indexOf('Servicio');
    sh.getRange(4, 1, sh.getLastRow() - 3, h.length).getDisplayValues().forEach((r, i) => { if (r[cs] && !r[cf]) sh.getRange(i + 4, cf + 1).setValue(tuTipoFicha_({ cat: r[cc], nombre: r[cs] })); });
  }
  return hecho;
}

// Datos ficticios para mostrar ficha técnica, test de alergia, cumpleaños y "cómo nos conoció" en Estudio Bruma.
function sembrarDemoFichaNueva() {
  const id = nlProp_('TURNOS_DEMO_ID'); Logger.log(tuMigrarFicha2_(id).join(', ') || 'columnas ya estaban');
  const ss = SpreadsheetApp.openById(id), hoy = tuHoy_(), dm = n => { const p = tuSumarDias_(hoy, n).split('-'); return p[2] + '/' + p[1]; };
  [['T-DEMO-H1', 'Base natural: 6 · % de canas: 30% · Marca y tono: 7.1 · Oxidante: 20 vol, 1 a 1,5 · Tiempo de pose: 35 min · Matizador: perla, 10 min · Cómo quedó: parejo; la próxima un poco más frío'],
   ['T-DEMO-H2', 'Base natural: 6 · % de canas: 25% · Marca y tono: 7.1 · Oxidante: 20 vol · Tiempo de pose: 35 min'],
   ['T-DEMO-H3', 'Máquina (número): 1 a los costados · Degradé: bajo, en 0 · Arriba: tijera, 4 cm · Barba: perfilada en 3 · Productos: cera mate'],
   ['T-DEMO-H4', 'Sistema: semipermanente · Marca y color: nude 12 · Forma y largo: almendra corta · Estado de la uña: frágil en el pulgar']]
    .forEach(x => nlActualizar_(ss, 'Turnos', 'ID', { ID: x[0], 'Ficha técnica': x[1] }, false));
  [['5491100000301', { Preferencias: 'Café con leche. Prefiere temprano', 'Cómo nos conoció': 'Instagram', 'Test alergia (fecha)': tuDdmm_(tuSumarDias_(hoy, -200)), 'Test alergia (resultado)': 'Negativo', 'Test alergia (producto)': 'Tintura 7.1', 'Permiso fotos': 'Solo ficha' }],
   ['5491100000302', { Preferencias: 'No le gusta charlar mucho', 'Cómo nos conoció': 'Pasó por la puerta', 'Cumpleaños': dm(0) }],
   ['5491100000303', { 'Cómo nos conoció': 'Recomendación', 'Cumpleaños': dm(4) }],
   ['5491100000304', { Preferencias: 'Agua sin gas', 'Cómo nos conoció': 'Instagram' }],
   ['5491100000204', { 'Cómo nos conoció': 'Google o Maps' }]]
    .forEach(c => nlActualizar_(ss, 'Clientes', 'WhatsApp', Object.assign({ WhatsApp: c[0] }, c[1]), false));
  Logger.log('ok ficha nueva');
}

// Demo de barbería "Barbería Fierro" (datos ficticios), a partir de la plantilla vacía de turnos.
function crearDemoBarberia() {
  const pr = PropertiesService.getScriptProperties();
  let id = nlProp_('BARBER_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Turnos_DEMO_Barberia_Fierro', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('BARBER_DEMO_ID', id); }
  tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id);
  const ss = SpreadsheetApp.openById(id), cid = 'TURN-DEMO-002', hoy = tuHoy_(), f = n => tuDdmm_(tuSumarDias_(hoy, n)), dm = n => { const p = tuSumarDias_(hoy, n).split('-'); return p[2] + '/' + p[1]; };
  let cod = nlProp_('BARBER_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('BARBER_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Barbería Fierro', tipo_negocio: 'Barbería', direccion: 'Av. Corrientes 4200, Almagro (dato ficticio)', instagram: '@fierro.barber.demo',
    whatsapp_local: '5491100000500', telefono_encargado: '5491100000599', mod_turnos: 'Sí', turno_anticipacion_horas: 1, turno_dias_adelante: 14, turno_intervalo_min: 15, turno_cancelar_horas: 2,
    turno_mensaje: 'Listo, te esperamos. Si no llegás, avisanos y le damos el lugar a otro.', medios_pago: 'Efectivo, transferencia y Mercado Pago', codigo_panel: cod, mod_resena: 'Sí',
    mod_fidelizacion: 'Sí', fidelizacion_meta: 8, fidelizacion_premio: 'Un corte sin cargo', nombre_asistente: 'Fierro', tono: 'Canchero', email_resumen: '' };
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, false));
  [['Barbería', 'Corte', 'Máquina y tijera, con lavado', 40, 15000, false, 'Todos', 28, 'Barbería'],
   ['Barbería', 'Corte y barba', 'Corte completo y barba con toalla caliente', 60, 21000, false, 'Todos', 28, 'Barbería'],
   ['Barbería', 'Fade / degradé', 'Degradé a navaja, con diseño simple si querés', 45, 17000, false, 'Leo, Mati', 21, 'Barbería'],
   ['Barbería', 'Barba', 'Perfilado y afeitado con navaja', 30, 9000, false, 'Todos', 14, 'Barbería'],
   ['Barbería', 'Corte para chicos', 'Hasta 12 años', 30, 11000, false, 'Todos', 35, 'Barbería'],
   ['Color', 'Color o platinado', 'Cubrir canas, reflejos o platinado. El precio final se confirma en el local', 90, 30000, true, 'Mati', 42, 'Color'],
   ['Tratamientos', 'Limpieza facial express', 'Limpieza, exfoliación y máscara', 30, 12000, false, 'Leo', 30, 'Tratamiento']]
    .forEach(r => nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': r[0], Servicio: r[1], 'Descripción': r[2], 'Duración (min)': r[3], Precio: r[4], 'Precio desde': r[5], Profesionales: r[6], Online: true, Disponible: true, 'Volver cada (días)': r[7], Ficha: r[8] }, true));
  const hs = v => v || '';
  [['Leo', 'Fade y navaja', '', '11-20', '11-20', '11-20', '10-21', '10-18', '', 45],
   ['Mati', 'Color y diseños', '', '13-21', '', '13-21', '13-21', '10-18', '', 45],
   ['Tincho', 'Clásico y barba', '', '10-19', '10-19', '10-19', '10-20', '10-16', '', 40]]
    .forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: hs(p[2]), Martes: hs(p[3]), 'Miércoles': hs(p[4]), Jueves: hs(p[5]), Viernes: hs(p[6]), 'Sábado': hs(p[7]), Domingo: hs(p[8]), Activo: true, 'Comisión %': p[9] }, true));
  const tecB = 'Máquina (número): 1 a los costados · Degradé: medio, en 0 · Arriba: tijera, 5 cm · Barba: perfilada en 3 · Productos: pomada brillo';
  [['T-BF-01', 0, '10:00', 60, 'Corte y barba', 'Tincho', 'Franco Ficticio', '5491100000601', 21000, 'Llegó', 'Página', '', tecB],
   ['T-BF-02', 0, '12:30', 45, 'Fade / degradé', 'Leo', 'Ramiro Demo', '5491100000602', 17000, 'Confirmado', 'Página', '', ''],
   ['T-BF-03', 0, '15:00', 40, 'Corte', 'Mati', 'Diego Ejemplo', '5491100000603', 15000, 'Confirmado', 'WhatsApp', '', ''],
   ['T-BF-04', 0, '18:00', 90, 'Color o platinado', 'Mati', 'Nahuel Prueba', '5491100000604', 30000, 'Confirmado', 'Página', 'Quiere platinado', ''],
   ['T-BF-05', 1, '11:00', 30, 'Barba', 'Tincho', 'Sergio Demo', '5491100000605', 9000, 'Confirmado', 'Página', '', ''],
   ['T-BF-06', 1, '12:00', 30, 'Corte para chicos', 'Tincho', 'Benja (hijo de Sergio)', '5491100000605', 11000, 'Confirmado', 'Página', '', ''],
   ['T-BF-07', 1, '16:00', 45, 'Fade / degradé', 'Leo', 'Gonzalo Demo', '5491100000608', 17000, 'Confirmado', 'Página', '', ''],
   ['T-BF-H1', -24, '18:00', 45, 'Fade / degradé', 'Leo', 'Ramiro Demo', '5491100000602', 17000, 'Llegó', 'Página', '', 'Máquina (número): 0,5 a los costados · Degradé: alto, a navaja · Arriba: máquina 3 · Productos: cera mate'],
   ['T-BF-H2', -35, '11:00', 40, 'Corte', 'Tincho', 'Pablo Ejemplo', '5491100000607', 15000, 'Llegó', 'Página', '', 'Máquina (número): 2 · Degradé: bajo · Arriba: tijera, 6 cm'],
   ['T-BF-H3', -30, '10:00', 60, 'Corte y barba', 'Tincho', 'Franco Ficticio', '5491100000601', 21000, 'Llegó', 'WhatsApp', '', tecB],
   ['T-BF-H4', -17, '17:00', 45, 'Fade / degradé', 'Leo', 'Gonzalo Demo', '5491100000608', 17000, 'No vino', 'Página', '', ''],
   ['T-BF-H5', -4, '19:00', 45, 'Fade / degradé', 'Leo', 'Gonzalo Demo', '5491100000608', 17000, 'No vino', 'Página', '', ''],
   ['T-BF-H6', -8, '12:00', 30, 'Barba', 'Tincho', 'Sergio Demo', '5491100000605', 9000, 'Llegó', 'Página', '', 'Barba: perfilada, a navaja · Productos: aceite'],
   ['T-BF-H7', -12, '16:00', 30, 'Limpieza facial express', 'Leo', 'Diego Ejemplo', '5491100000603', 12000, 'Llegó', 'Página', '', '']]
    .forEach(t => nlActualizar_(ss, 'Turnos', 'ID', { Comercio_ID: cid, ID: t[0], Fecha: f(t[1]), Hora: t[2], 'Duración (min)': t[3], Servicio: t[4], Profesional: t[5], Nombre: t[6], WhatsApp: t[7], Precio: t[8], Estado: t[9], Origen: t[10], Notas: t[11], 'Ficha técnica': t[12] }, true));
  [['5491100000601', 'Franco Ficticio', { Preferencias: 'Mate amargo. Prefiere no hablar de fútbol', 'Cómo nos conoció': 'Instagram', 'Cumpleaños': dm(1) }],
   ['5491100000602', 'Ramiro Demo', { 'Cómo nos conoció': 'Recomendación', Preferencias: 'Siempre con Leo' }],
   ['5491100000603', 'Diego Ejemplo', { 'Cómo nos conoció': 'Pasó por la puerta' }],
   ['5491100000604', 'Nahuel Prueba', { 'Cómo nos conoció': 'TikTok' }],
   ['5491100000605', 'Sergio Demo', { 'Cómo nos conoció': 'Google o Maps', Preferencias: 'Viene con su hijo los sábados' }],
   ['5491100000607', 'Pablo Ejemplo', { 'Cómo nos conoció': 'Instagram', 'Cumpleaños': dm(0) }],
   ['5491100000608', 'Gonzalo Demo', { 'Cómo nos conoció': 'Instagram' }]]
    .forEach(c => nlActualizar_(ss, 'Clientes', 'WhatsApp', Object.assign({ Comercio_ID: cid, WhatsApp: c[0], Nombre: c[1], Consentimiento: 'Sí', Baja: 'No' }, c[2]), true));
  nlActualizar_(ss, 'Opiniones', 'ID', { ID: 'O-BF-1', 'Fecha y hora': new Date(Date.now() - 864e5), Estrellas: 5, Comentario: 'Leo un crack con el degradé. Puntuales.', Profesional: 'Leo', Estado: 'Vista' }, true);
  nlActualizar_(ss, 'Lista_Espera', 'ID', { ID: 'E-BF-1', 'Fecha alta': f(-1), Nombre: 'Fernando Ficticio', WhatsApp: '5491100000609', Servicio: 'Fade / degradé', Profesional: 'Leo', 'Cuándo le sirve': 'Sábados a la mañana', Estado: 'Esperando' }, true);
  ss.rename('Nodelico_Turnos_DEMO_Barberia_Fierro');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'barberia-fierro', Nombre: 'Barbería Fierro (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales']);
  Logger.log('ok ' + id + ' · página: ' + nlProp_('PUB_URL') + '?l=barberia-fierro · panel: ' + nlProp_('PANEL_URL') + '?l=barberia-fierro&k=' + cod);
}

// Demo de estética (solo editor). Datos ficticios.
function crearDemoEstetica() {
  const pr = PropertiesService.getScriptProperties();
  let id = nlProp_('ESTETICA_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Turnos_DEMO_Estetica_Salvia', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('ESTETICA_DEMO_ID', id); }
  tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id);
  const ss = SpreadsheetApp.openById(id), cid = 'TURN-DEMO-003', hoy = tuHoy_(), f = n => tuDdmm_(tuSumarDias_(hoy, n)), dm = n => { const p = tuSumarDias_(hoy, n).split('-'); return p[2] + '/' + p[1]; };
  let cod = nlProp_('ESTETICA_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('ESTETICA_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Salvia Estética', tipo_negocio: 'Estética', direccion: 'Gorriti 5100, Palermo (dato ficticio)', instagram: '@salvia.estetica.demo',
    whatsapp_local: '5491100000800', telefono_encargado: '5491100000899', mod_turnos: 'Sí', turno_anticipacion_horas: 3, turno_dias_adelante: 21, turno_intervalo_min: 15, turno_cancelar_horas: 24,
    turno_mensaje: 'Te esperamos. Si es tu primera vez con pestañas, vení sin máscara. Para cancelar, avisanos con 24 h.', medios_pago: 'Efectivo, transferencia y Mercado Pago', codigo_panel: cod, mod_resena: 'Sí',
    mod_fidelizacion: 'Sí', fidelizacion_meta: 6, fidelizacion_premio: 'Un service de manos sin cargo', nombre_asistente: 'Salvia', tono: 'Cercano', email_resumen: '' };
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, false));
  [['Uñas', 'Esmaltado semipermanente', 'Manos, con limado y cutículas', 60, 14000, false, 'Sofi, Lu', 21, 'Uñas'],
   ['Uñas', 'Kapping o soft gel', 'Refuerzo sobre la uña natural', 90, 19000, false, 'Sofi', 21, 'Uñas'],
   ['Uñas', 'Esculpidas', 'Gel o acrílico, largo a elección. Diseño aparte', 120, 26000, true, 'Sofi', 21, 'Uñas'],
   ['Uñas', 'Pedicuría', 'Pies completos con esmaltado', 60, 15000, false, 'Lu', 30, 'Uñas'],
   ['Cejas y pestañas', 'Lifting de pestañas', 'Con tinte y nutrición', 60, 18000, false, 'Caro', 42, 'Pestañas'],
   ['Cejas y pestañas', 'Extensiones pelo a pelo', 'Primera colocación', 120, 28000, false, 'Caro', 21, 'Pestañas'],
   ['Cejas y pestañas', 'Service de extensiones', 'Hasta 3 semanas de la colocación', 75, 17000, false, 'Caro', 21, 'Pestañas'],
   ['Cejas y pestañas', 'Perfilado y laminado de cejas', 'Diseño, laminado y tinte', 45, 13000, false, 'Caro', 35, 'Cejas'],
   ['Faciales', 'Limpieza facial profunda', 'Extracción, exfoliación y máscara según tu piel', 75, 22000, false, 'Vale', 30, 'Tratamiento'],
   ['Faciales', 'Dermaplaning', 'Exfoliación con bisturí y LED', 60, 24000, false, 'Vale', 30, 'Tratamiento'],
   ['Depilación', 'Depilación con cera: piernas', 'Piernas enteras', 45, 13000, false, 'Vale, Lu', 28, 'Tratamiento'],
   ['Depilación', 'Depilación con cera: rostro', 'Bozo, mentón o patillas', 15, 5000, false, 'Vale, Lu', 21, 'Tratamiento']]
    .forEach(r => nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': r[0], Servicio: r[1], 'Descripción': r[2], 'Duración (min)': r[3], Precio: r[4], 'Precio desde': r[5], Profesionales: r[6], Online: true, Disponible: true, 'Volver cada (días)': r[7], Ficha: r[8] }, true));
  const hs = v => v || '';
  [['Sofi', 'Uñas esculpidas y diseño', '', '10-19', '10-19', '12-20', '12-20', '10-16', '', 40],
   ['Caro', 'Pestañas y cejas', '', '11-20', '', '11-20', '11-20', '10-17', '', 40],
   ['Vale', 'Cosmetóloga', '9-18', '9-18', '9-18', '9-18', '9-15', '', '', 40],
   ['Lu', 'Pedicuría y depilación', '', '14-20', '14-20', '14-20', '14-20', '10-16', '', 35]]
    .forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: hs(p[2]), Martes: hs(p[3]), 'Miércoles': hs(p[4]), Jueves: hs(p[5]), Viernes: hs(p[6]), 'Sábado': hs(p[7]), Domingo: hs(p[8]), Activo: true, 'Comisión %': p[9] }, true));
  const fU = 'Sistema: semipermanente · Marca y color: nude 12 · Forma y largo: almendra corta · Estado de la uña: bien';
  const fP = 'Tipo: pelo a pelo · Material: seda · Curvatura: C · Largo: 10 a 12 mm · Adhesivo: para ojos sensibles';
  [['T-ES-01', 0, '10:30', 60, 'Esmaltado semipermanente', 'Sofi', 'Camila Ficticia', '5491100000801', 14000, 'Llegó', 'Página', '', fU],
   ['T-ES-02', 0, '12:00', 75, 'Limpieza facial profunda', 'Vale', 'Martina Demo', '5491100000802', 22000, 'Confirmado', 'WhatsApp', 'Piel sensible', ''],
   ['T-ES-03', 0, '15:00', 75, 'Service de extensiones', 'Caro', 'Florencia Ejemplo', '5491100000803', 17000, 'Confirmado', 'Página', '', ''],
   ['T-ES-04', 0, '17:00', 45, 'Perfilado y laminado de cejas', 'Caro', 'Agustina Prueba', '5491100000804', 13000, 'Confirmado', 'Página', 'Primera vez', ''],
   ['T-ES-05', 1, '11:00', 90, 'Kapping o soft gel', 'Sofi', 'Lucía Demo', '5491100000805', 19000, 'Confirmado', 'Página', '', ''],
   ['T-ES-06', 1, '15:30', 60, 'Pedicuría', 'Lu', 'Camila Ficticia', '5491100000801', 15000, 'Confirmado', 'Página', '', ''],
   ['T-ES-07', 2, '10:00', 60, 'Dermaplaning', 'Vale', 'Paula Ejemplo', '5491100000806', 24000, 'Confirmado', 'WhatsApp', '', ''],
   ['T-ES-H1', -21, '10:30', 60, 'Esmaltado semipermanente', 'Sofi', 'Camila Ficticia', '5491100000801', 14000, 'Llegó', 'Página', '', 'Sistema: semipermanente · Marca y color: rojo cereza 31 · Forma y largo: cuadrada corta · Estado de la uña: bien'],
   ['T-ES-H2', -20, '15:00', 120, 'Extensiones pelo a pelo', 'Caro', 'Florencia Ejemplo', '5491100000803', 28000, 'Llegó', 'Página', '', fP],
   ['T-ES-H3', -33, '12:00', 75, 'Limpieza facial profunda', 'Vale', 'Martina Demo', '5491100000802', 22000, 'Llegó', 'Página', '', 'Producto: gel de ácido salicílico · Zona: zona T · Indicaciones para casa: protector solar, sin exfoliar por 72 h'],
   ['T-ES-H4', -14, '18:00', 45, 'Perfilado y laminado de cejas', 'Caro', 'Lucía Demo', '5491100000805', 13000, 'No vino', 'Página', '', ''],
   ['T-ES-H5', -40, '16:00', 45, 'Depilación con cera: piernas', 'Lu', 'Paula Ejemplo', '5491100000806', 13000, 'Llegó', 'Página', '', ''],
   ['T-ES-H6', -45, '11:00', 60, 'Lifting de pestañas', 'Caro', 'Martina Demo', '5491100000802', 18000, 'Llegó', 'WhatsApp', '', 'Tipo: lifting · Curvatura: L · Adhesivo: para ojos sensibles']]
    .forEach(t => nlActualizar_(ss, 'Turnos', 'ID', { Comercio_ID: cid, ID: t[0], Fecha: f(t[1]), Hora: t[2], 'Duración (min)': t[3], Servicio: t[4], Profesional: t[5], Nombre: t[6], WhatsApp: t[7], Precio: t[8], Estado: t[9], Origen: t[10], Notas: t[11], 'Ficha técnica': t[12] }, true));
  [['5491100000801', 'Camila Ficticia', { Preferencias: 'Le gustan los tonos nude. Café sin azúcar', 'Cómo nos conoció': 'Instagram', 'Cumpleaños': dm(2), 'Permiso fotos': 'Sí' }],
   ['5491100000802', 'Martina Demo', { 'Cómo nos conoció': 'Recomendación', Preferencias: 'Piel sensible, sin perfumes' }],
   ['5491100000803', 'Florencia Ejemplo', { 'Cómo nos conoció': 'Instagram', 'Test alergia (fecha)': f(-22), 'Test alergia (resultado)': 'Sin reacción', 'Test alergia (producto)': 'Adhesivo para ojos sensibles', 'Permiso fotos': 'Sí' }],
   ['5491100000804', 'Agustina Prueba', { 'Cómo nos conoció': 'TikTok' }],
   ['5491100000805', 'Lucía Demo', { 'Cómo nos conoció': 'Google o Maps' }],
   ['5491100000806', 'Paula Ejemplo', { 'Cómo nos conoció': 'Pasó por la puerta', 'Cumpleaños': dm(0) }]]
    .forEach(c => nlActualizar_(ss, 'Clientes', 'WhatsApp', Object.assign({ Comercio_ID: cid, WhatsApp: c[0], Nombre: c[1], Consentimiento: 'Sí', Baja: 'No' }, c[2]), true));
  nlActualizar_(ss, 'Opiniones', 'ID', { ID: 'O-ES-1', 'Fecha y hora': new Date(Date.now() - 2 * 864e5), Estrellas: 5, Comentario: 'Caro es súper prolija y el lugar es muy tranquilo.', Profesional: 'Caro', Estado: 'Vista' }, true);
  nlActualizar_(ss, 'Lista_Espera', 'ID', { ID: 'E-ES-1', 'Fecha alta': f(-1), Nombre: 'Julieta Ficticia', WhatsApp: '5491100000807', Servicio: 'Extensiones pelo a pelo', Profesional: 'Caro', 'Cuándo le sirve': 'Viernes a la tarde', Estado: 'Esperando' }, true);
  ss.rename('Nodelico_Turnos_DEMO_Estetica_Salvia');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'salvia-estetica', Nombre: 'Salvia Estética (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos', WhatsApp_ID: 'PRUEBA-SALVIA', Bot_activo: 'Sí' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales']);
  Logger.log('ok ' + id + ' · página: ' + nlProp_('PUB_URL') + '?l=salvia-estetica · panel: ' + nlProp_('PANEL_URL') + '?l=salvia-estetica&k=' + cod);
}

// Amplía listas desplegables de la planilla de turnos para canchas (tipo de negocio y categorías).
function tuAmpliarLista_(rango, extras, base) {
  const dv = rango.getCell(1, 1).getDataValidation();
  let prev = base || [];
  if (dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) prev = dv.getCriteriaValues()[0];
  else if (dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) prev = dv.getCriteriaValues()[0].getValues().map(r => r[0]).filter(String);
  if (!prev.length) return 0;
  const l = prev.concat(extras.filter(x => prev.indexOf(x) < 0));
  rango.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(l, true).setAllowInvalid(false).build());
  return l.length;
}
function tuPrepararCanchas_(id) {
  const ss = SpreadsheetApp.openById(id), out = [];
  const cf = ss.getSheetByName('Configuración'), v = cf.getDataRange().getValues();
  v.forEach((r, i) => { const j = r.indexOf('tipo_negocio'); if (j >= 0) { cf.getRange(i + 1, j + 2).clearDataValidations(); out.push('tipo ' + tuAmpliarLista_(cf.getRange(i + 1, j + 3), ['Cancha / complejo'])); } });
  const sv = ss.getSheetByName('Servicios'), top = sv.getRange(1, 1, 12, Math.min(15, sv.getMaxColumns())).getValues();
  top.forEach((r, i) => { const j = r.indexOf('Categoría'); if (j >= 0 && !out.some(x => x.startsWith('cat'))) out.push('cat ' + tuAmpliarLista_(sv.getRange(i + 2, j + 1, sv.getMaxRows() - i - 1, 1), ['Fútbol', 'Pádel', 'Tenis', 'Básquet'])); });
  return out.join(' ');
}
// Demo de complejo de canchas (solo editor). Datos ficticios. Las "profesionales" son las canchas.
function crearDemoCancha() {
  const pr = PropertiesService.getScriptProperties();
  Logger.log('plantilla: ' + tuPrepararCanchas_(nlProp_('TURNOS_PLANTILLA_ID')));
  let id = nlProp_('CANCHA_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Turnos_DEMO_Complejo_Ficticio', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('CANCHA_DEMO_ID', id); }
  tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id);
  Logger.log('demo: ' + tuPrepararCanchas_(id));
  const ss = SpreadsheetApp.openById(id), cid = 'TURN-DEMO-004', hoy = tuHoy_(), f = n => tuDdmm_(tuSumarDias_(hoy, n));
  let cod = nlProp_('CANCHA_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('CANCHA_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Complejo Ficticio', tipo_negocio: 'Cancha / complejo', direccion: 'Av. Directorio 3900, Parque Avellaneda (dato ficticio)', instagram: '@complejo.ficticio.demo',
    whatsapp_local: '5491100000900', telefono_encargado: '5491100000999', mod_turnos: 'Sí', turno_anticipacion_horas: 1, turno_dias_adelante: 10, turno_intervalo_min: 30, turno_cancelar_horas: 6,
    turno_mensaje: 'Te esperamos 10 minutos antes. Si se suspende por lluvia, te avisamos por WhatsApp.', medios_pago: 'Efectivo, transferencia y Mercado Pago', codigo_panel: cod, mod_resena: 'Sí',
    mod_fidelizacion: 'Sí', fidelizacion_meta: 10, fidelizacion_premio: 'Una hora de fútbol 5 sin cargo', nombre_asistente: 'Complejo', tono: 'Canchero', email_resumen: '' };
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, false));
  [['Fútbol', 'Fútbol 5 (1 hora)', 'Césped sintético, con luz y pecheras', 60, 42000, false, 'Cancha 1, Cancha 2', 7, 'General'],
   ['Fútbol', 'Fútbol 5 (1 h 30)', 'Césped sintético, con luz y pecheras', 90, 60000, false, 'Cancha 1, Cancha 2', 7, 'General'],
   ['Fútbol', 'Fútbol 7 (1 hora)', 'Cancha grande, con luz', 60, 65000, false, 'Cancha 3', 7, 'General'],
   ['Pádel', 'Pádel (1 hora)', 'Cancha techada. Paletas en alquiler', 60, 24000, false, 'Pádel 1, Pádel 2', 7, 'General'],
   ['Pádel', 'Pádel (1 h 30)', 'Cancha techada. Paletas en alquiler', 90, 34000, false, 'Pádel 1, Pádel 2', 7, 'General']]
    .forEach(r => nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': r[0], Servicio: r[1], 'Descripción': r[2], 'Duración (min)': r[3], Precio: r[4], 'Precio desde': r[5], Profesionales: r[6], Online: true, Disponible: true, 'Volver cada (días)': r[7], Ficha: r[8] }, true));
  const sem = '10-23', fin = '9-23';
  [['Cancha 1', 'Fútbol 5, césped sintético'], ['Cancha 2', 'Fútbol 5, césped sintético'], ['Cancha 3', 'Fútbol 7, descubierta'], ['Pádel 1', 'Pádel, techada'], ['Pádel 2', 'Pádel, techada']]
    .forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: sem, Martes: sem, 'Miércoles': sem, Jueves: sem, Viernes: sem, 'Sábado': fin, Domingo: fin, Activo: true, 'Comisión %': 0 }, true));
  [['T-CF-01', 0, '20:00', 60, 'Fútbol 5 (1 hora)', 'Cancha 1', 'Matías Ficticio', '5491100000901', 42000, 'Confirmado', 'WhatsApp', 'Equipo de la oficina'],
   ['T-CF-02', 0, '21:00', 60, 'Fútbol 5 (1 hora)', 'Cancha 1', 'Lucas Demo', '5491100000902', 42000, 'Confirmado', 'Página', ''],
   ['T-CF-03', 0, '21:00', 60, 'Fútbol 7 (1 hora)', 'Cancha 3', 'Nicolás Ejemplo', '5491100000903', 65000, 'Confirmado', 'Página', ''],
   ['T-CF-04', 0, '19:00', 90, 'Pádel (1 h 30)', 'Pádel 1', 'Julieta Prueba', '5491100000904', 34000, 'Confirmado', 'Página', 'Alquilan 2 paletas'],
   ['T-CF-05', 1, '11:00', 60, 'Pádel (1 hora)', 'Pádel 2', 'Sofía Demo', '5491100000905', 24000, 'Confirmado', 'WhatsApp', ''],
   ['T-CF-06', 1, '18:00', 90, 'Fútbol 5 (1 h 30)', 'Cancha 2', 'Matías Ficticio', '5491100000901', 60000, 'Confirmado', 'Página', ''],
   ['T-CF-H1', -7, '20:00', 60, 'Fútbol 5 (1 hora)', 'Cancha 1', 'Matías Ficticio', '5491100000901', 42000, 'Llegó', 'WhatsApp', ''],
   ['T-CF-H2', -14, '20:00', 60, 'Fútbol 5 (1 hora)', 'Cancha 1', 'Matías Ficticio', '5491100000901', 42000, 'Llegó', 'WhatsApp', ''],
   ['T-CF-H3', -3, '22:00', 60, 'Fútbol 5 (1 hora)', 'Cancha 2', 'Lucas Demo', '5491100000902', 42000, 'No vino', 'Página', '']]
    .forEach(t => nlActualizar_(ss, 'Turnos', 'ID', { Comercio_ID: cid, ID: t[0], Fecha: f(t[1]), Hora: t[2], 'Duración (min)': t[3], Servicio: t[4], Profesional: t[5], Nombre: t[6], WhatsApp: t[7], Precio: t[8], Estado: t[9], Origen: t[10], Notas: t[11] }, true));
  [['5491100000901', 'Matías Ficticio', { Preferencias: 'Juega todos los sábados a las 20 en la Cancha 1', 'Cómo nos conoció': 'Recomendación' }],
   ['5491100000902', 'Lucas Demo', { 'Cómo nos conoció': 'Instagram' }], ['5491100000903', 'Nicolás Ejemplo', { 'Cómo nos conoció': 'Google o Maps' }],
   ['5491100000904', 'Julieta Prueba', { 'Cómo nos conoció': 'Instagram' }], ['5491100000905', 'Sofía Demo', { 'Cómo nos conoció': 'Pasó por la puerta' }]]
    .forEach(c => nlActualizar_(ss, 'Clientes', 'WhatsApp', Object.assign({ Comercio_ID: cid, WhatsApp: c[0], Nombre: c[1], Consentimiento: 'Sí', Baja: 'No' }, c[2]), true));
  ss.rename('Nodelico_Turnos_DEMO_Complejo_Ficticio');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'complejo-ficticio', Nombre: 'Complejo Ficticio (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos', WhatsApp_ID: 'PRUEBA-CANCHA', Bot_activo: 'Sí' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales']);
  Logger.log('ok ' + id + ' · página: ' + nlProp_('PUB_URL') + '?l=complejo-ficticio · panel: ' + nlProp_('PANEL_URL') + '?l=complejo-ficticio&k=' + cod);
}

// ── Asistente del panel (sin IA): entiende pedidos cortos, propone el cambio y lo hace solo si el dueño confirma ──
const TU_BOT_DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const TU_BOT_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function tuBotN_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim(); }
function tuBotRe_(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function tuBotPlata_(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function tuBotDur_(m) { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); }

// Servicios tal como están en la planilla (también los pausados, para poder volver a activarlos).
function tuBotServicios_(ss) {
  const vistos = {};
  return nlLeer_(ss, 'Servicios').filter(r => { const n = tuBotN_(r.Servicio); if (!n || vistos[n]) return false; vistos[n] = 1; return true; }).map(r => ({ nombre: String(r.Servicio).trim(), cat: r['Categoría'] || '', precio: tuNum_(r.Precio), dur: tuNum_(r['Duración (min)']) || 30, on: tuSi_(r.Disponible) }));
}
// Busca el servicio nombrado en el texto. Devuelve {s} si hay uno claro, {opciones} si hay varios parecidos.
function tuBotServicio_(S, t) {
  const exactos = S.filter(s => new RegExp('(^|\\W)' + tuBotRe_(tuBotN_(s.nombre)) + '(\\W|$)').test(t)).sort((a, b) => b.nombre.length - a.nombre.length);
  if (exactos.length) return { s: exactos[0] };
  const pal = t.split(/[^a-z0-9ñ]+/).filter(w => w.length >= 4).map(w => w.replace(/s$/, ''));
  const pts = S.map(s => ({ s, n: tuBotN_(s.nombre).split(/[^a-z0-9ñ]+/).filter(w => w.length >= 4 && pal.indexOf(w.replace(/s$/, '')) >= 0).length })).filter(x => x.n);
  if (!pts.length) return {};
  const max = Math.max.apply(null, pts.map(x => x.n)), top = pts.filter(x => x.n === max).map(x => x.s);
  return top.length === 1 ? { s: top[0] } : { opciones: top.map(s => s.nombre).slice(0, 6) };
}
function tuBotProfe_(D, t) { const p = D.profes.find(p => new RegExp('(^|\\W)' + tuBotRe_(tuBotN_(p.nombre)) + '(\\W|$)').test(t)); return p ? p.nombre : ''; }

// Fecha dicha en palabras: hoy, mañana, pasado mañana, el sábado, 8/12, 8 de diciembre.
function tuBotFecha_(t) {
  const hoy = tuHoy_();
  if (/pasado manana/.test(t)) return tuSumarDias_(hoy, 2);
  if (/(^|\W)(manana)(\W|$)/.test(t.replace(/\b(a|por|de|esta) la manana\b/g, ' ')) ) return tuSumarDias_(hoy, 1);
  if (/(^|\W)hoy(\W|$)/.test(t)) return hoy;
  let m = t.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) { const k = t.match(/(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)/); if (k) m = [0, k[1], String(TU_BOT_MESES.indexOf(k[2] === 'setiembre' ? 'septiembre' : k[2]) + 1)]; }
  if (m) {
    const d = +m[1], mes = +m[2]; if (d < 1 || d > 31 || mes < 1 || mes > 12) return '';
    let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +hoy.slice(0, 4);
    let iso = y + '-' + ('0' + mes).slice(-2) + '-' + ('0' + d).slice(-2);
    if (!m[3] && iso < hoy) iso = (y + 1) + iso.slice(4);
    return iso;
  }
  const dia = TU_BOT_DIAS.findIndex(d => new RegExp('(^|\\W)' + d + '(\\W|$)').test(t));
  if (dia >= 0) { const u = tuDiaSemana_(hoy) % 7; return tuSumarDias_(hoy, (dia - u + 7) % 7); }
  return '';
}
// Franja horaria: "de 14 a 16", "desde las 15", "hasta las 12", "a la mañana", "a la tarde". Sin franja = todo el día.
function tuBotFranja_(t) {
  const h = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:hs|h)?', f = (a, b) => ('0' + a).slice(-2) + ':' + (b || '00');
  let m = t.match(new RegExp('(?:de|desde)(?: las?)? ' + h + ' (?:a|hasta)(?: las?)? ' + h));
  if (m) return { desde: f(m[1], m[2]), hasta: f(m[3], m[4]) };
  m = t.match(new RegExp('desde(?: las?)? ' + h)); if (m) return { desde: f(m[1], m[2]), hasta: '23:59' };
  m = t.match(new RegExp('hasta(?: las?)? ' + h)); if (m) return { desde: '00:00', hasta: f(m[1], m[2]) };
  if (/(a|por) la manana/.test(t)) return { desde: '00:00', hasta: '13:00' };
  if (/(a|por) la tarde/.test(t)) return { desde: '13:00', hasta: '23:59' };
  return { desde: '', hasta: '' };
}
function tuBotDuracion_(t) {
  if (/hora y media/.test(t)) return 90; if (/media hora/.test(t)) return 30;
  let m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hs|hora|horas)(?:\s*(?:y)?\s*(\d+)\s*(?:min|minutos)?)?(\W|$)/);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 60) + (+m[2] || 0);
  m = t.match(/(\d+)\s*(?:min|minutos|')/); return m ? +m[1] : 0;
}
// Precio: "16000", "16.000", "$16.000", "16 mil", "16k". Ignora porcentajes, horas y minutos.
function tuBotPrecio_(t) {
  const lim = t.replace(/\d+\s*%/g, ' ').replace(/(\d+(?:[.,]\d+)?)\s*(?:h|hs|hora|horas|min|minutos)(\W|$)/g, ' ').replace(/\d{1,2}\/\d{1,2}(\/\d{2,4})?/g, ' ');
  const m = lim.match(/\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)(?:\s*(mil|k)(\W|$))?/g); if (!m) return 0;
  const vals = m.map(x => { const k = x.match(/\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)(?:\s*(mil|k))?/); let n = +k[1].replace(/[.,]/g, ''); if (k[2]) n *= 1000; return n; }).filter(n => n >= 100);
  return vals.length ? vals[vals.length - 1] : 0;
}

function tuBotAyuda_(D) {
  const ej = D.barber ? ['Subí el corte a 16000', 'La barba dura 30 min', 'Sacá limpieza facial', 'Bloqueá mañana de 14 a 16 para Leo', 'Turnos de mañana', 'Buscá a Franco'] :
    ['Subí el corte y peinado a 20000', 'Aumentá todo 10%', 'Pausá el esmaltado', 'Bloqueá el sábado a la tarde', 'Turnos de hoy', 'Buscá a Marta'];
  return { ok: true, txt: 'Puedo cambiar precios y duraciones, pausar o sumar servicios, bloquear horarios, mostrarte los turnos de un día y buscar clientes. Antes de tocar la planilla te pido que confirmes.', sug: ej };
}

// Lee el pedido y devuelve qué haría (plan) o una respuesta directa.
function tuBot_(ss, D, b) {
  const crudo = String(b.texto || '').slice(0, 300), t = tuBotN_(crudo); if (!t) return tuBotAyuda_(D);
  const S = tuBotServicios_(ss), cual = b.servicio ? { s: S.find(s => s.nombre === b.servicio) } : tuBotServicio_(S, t);
  const elegir = op => ({ ok: true, txt: '¿Cuál de estos?', elegir: op, texto: crudo });

  if (/^(hola|ayuda|que (podes|puedo|sabes) hacer|como funciona|menu)\b/.test(t)) return tuBotAyuda_(D);

  // Ver turnos de un día
  if (/\b(turnos|agenda)\b/.test(t) && !/bloque/.test(t)) {
    const iso = tuBotFecha_(t) || tuHoy_(), prof = tuBotProfe_(D, t);
    const tt = nlLeer_(ss, 'Turnos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso && !/cancel/i.test(r.Estado || '') && (!prof || String(r.Profesional).trim() === prof)).sort((a, z) => tuMin_(a.Hora) - tuMin_(z.Hora));
    const et = tuEtiqueta_(iso), tit = (iso === tuHoy_() ? 'Hoy' : et.charAt(0).toUpperCase() + et.slice(1)) + (prof ? ' con ' + prof : '');
    if (!tt.length) return { ok: true, txt: tit + ' no hay turnos.' };
    return { ok: true, txt: tit + ' hay ' + tt.length + (tt.length === 1 ? ' turno:' : ' turnos:'), lista: tt.slice(0, 25).map(r => r.Hora + ' · ' + r.Servicio + ' · ' + r.Nombre + (prof ? '' : ' (' + r.Profesional + ')') + (/lleg/i.test(r.Estado) ? ' · llegó' : /no vino/i.test(r.Estado) ? ' · no vino' : '')), ir: iso };
  }

  // Buscar cliente
  if (/^(busca|buscar|buscame|encontra|cliente|ficha de|datos de)\b/.test(t)) {
    const q = t.replace(/^(busca(me|r)?|encontra(me)?|cliente|ficha de|datos de)\s+/, '').replace(/^(a|al|la|el|de)\s+/, '').trim();
    if (q.length < 2) return { ok: true, txt: 'Decime el nombre o el WhatsApp. Por ejemplo: buscá a Marta.' };
    const qd = q.replace(/\D/g, ''), cl = nlLeer_(ss, 'Clientes').filter(r => r.Nombre && (tuBotN_(r.Nombre).indexOf(q) >= 0 || (qd.length >= 4 && String(r.WhatsApp).replace(/\D/g, '').indexOf(qd) >= 0))).slice(0, 6);
    if (!cl.length) return { ok: true, txt: 'No encontré a nadie con "' + q + '".' };
    return { ok: true, txt: cl.length === 1 ? 'Encontré esta ficha:' : 'Encontré ' + cl.length + ':', clientes: cl.map(r => ({ nombre: r.Nombre, wa: String(r.WhatsApp).replace(/\D/g, ''), info: (tuNum_(r.Visitas) || 0) + ((tuNum_(r.Visitas) || 0) === 1 ? ' visita' : ' visitas') + (r['Último turno'] ? ' · última ' + r['Último turno'] : '') })) };
  }

  // Bloquear horario o día
  if (/bloque|cerramos|cerrado|no (viene|trabaja|atiende|abrimos)|de vacaciones|se toma el dia|tiene el dia libre/.test(t)) {
    const iso = tuBotFecha_(t); if (!iso) return { ok: true, txt: '¿Qué día? Por ejemplo: bloqueá mañana de 14 a 16, o cerramos el 8/12.' };
    if (iso < tuHoy_()) return { ok: true, txt: 'Esa fecha ya pasó.' };
    const prof = tuBotProfe_(D, t) || 'Todos', fr = tuBotFranja_(t);
    const motivo = /vacacion/.test(t) ? 'Vacaciones' : /feriado/.test(t) ? 'Feriado' : 'Bloqueado desde el asistente';
    const quien = prof === 'Todos' ? 'todo el local' : prof, cuando = !fr.desde ? 'todo el día' : fr.hasta === '23:59' ? 'desde las ' + fr.desde : fr.desde === '00:00' ? 'hasta las ' + fr.hasta : 'de ' + fr.desde + ' a ' + fr.hasta;
    const choca = nlLeer_(ss, 'Turnos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso && !/cancel/i.test(r.Estado || '') && (prof === 'Todos' || String(r.Profesional).trim() === prof) && (!fr.desde || (tuMin_(r.Hora) < tuMin_(fr.hasta) && tuMin_(r.Hora) + (tuNum_(r['Duración (min)']) || 30) > tuMin_(fr.desde)))).length;
    return { ok: true, txt: 'Bloqueo ' + tuEtiqueta_(iso) + ', ' + cuando + ', para ' + quien + '. Nadie va a poder sacar turno en ese horario.' + (choca ? ' Ojo: ya hay ' + choca + (choca === 1 ? ' turno tomado' : ' turnos tomados') + ' ahí, esos no se cancelan solos.' : ''),
      plan: { tipo: 'bloqueo', fecha: iso, desde: fr.desde, hasta: fr.hasta, profesional: prof, motivo } };
  }

  // Aumento o rebaja en porcentaje
  const pc = t.match(/(\d{1,2})\s*%/);
  if (pc && /aument|subi|subir|sube|baj|rebaj|descont/.test(t)) {
    const k = (/baj|rebaj|descont/.test(t) ? -1 : 1) * +pc[1] / 100, todos = /\b(todo|todos|toda|todas|general)\b/.test(t) || !cual.s;
    if (!todos && cual.opciones) return elegir(cual.opciones);
    const lista = (todos ? S.filter(s => s.on && s.precio > 0) : [cual.s]).map(s => ({ s: s.nombre, antes: s.precio, p: Math.round(s.precio * (1 + k) / 100) * 100 }));
    if (!lista.length) return { ok: true, txt: 'No encontré servicios con precio para cambiar.' };
    return { ok: true, txt: (k > 0 ? 'Subo ' : 'Bajo ') + pc[1] + '% ' + (todos ? 'todos los servicios activos' : cual.s.nombre) + ', redondeado a los $100:', lista: lista.map(x => x.s + ': ' + tuBotPlata_(x.antes) + ' → ' + tuBotPlata_(x.p)), plan: { tipo: 'precios', items: lista.map(x => ({ s: x.s, p: x.p })) } };
  }

  // Pausar o volver a activar
  const pausar = /\b(saca|sacar|saque|pausa|pausar|apaga|desactiva|oculta|esconde|ya no (hacemos|hago)|no hacemos mas|deja de (mostrar|ofrecer))\b/.test(t);
  const activar = /\b(activa|activar|reactiva|prende|habilita|volve a (poner|mostrar|ofrecer)|mostra de nuevo)\b/.test(t);
  if ((pausar || activar) && !/(agrega|suma|nuevo)/.test(t)) {
    if (cual.opciones) return elegir(cual.opciones);
    if (!cual.s) return { ok: true, txt: 'No encontré ese servicio. Tus servicios son: ' + S.map(s => s.nombre).join(', ') + '.' };
    if (cual.s.on === activar) return { ok: true, txt: cual.s.nombre + (activar ? ' ya está activo.' : ' ya está pausado.') };
    return { ok: true, txt: activar ? 'Vuelvo a mostrar ' + cual.s.nombre + ' en la página para reservar.' : 'Pauso ' + cual.s.nombre + ': deja de aparecer en la página, pero no se borra y los turnos ya tomados siguen igual.', plan: { tipo: 'estado', s: cual.s.nombre, on: activar } };
  }

  // Servicio nuevo
  if (/\b(agrega|agregar|suma|sumar|nuevo servicio|crea|crear|carga|cargar)\b/.test(t) && (!cual.s || /nuevo/.test(t))) {
    const p = tuBotPrecio_(t), d = tuBotDuracion_(t) || 30;
    let nom = crudo.replace(/^\s*(agreg[aá]|agregar|sum[aá]|sumar|cre[aá]|crear|carg[aá]|cargar)\s+/i, '').replace(/^(un |una |el |la )?(nuevo |nueva )?(servicio )?(nuevo |de )?/i, '')
      .replace(/\s*(a|de|por|en|,|:|-)?\s*\$?\s*\d[\d.,]*\s*(mil|k|pesos)?.*$/i, '').replace(/\s*(que dura|de|,)\s*(media hora|hora y media).*$/i, '').trim();
    nom = nom.charAt(0).toUpperCase() + nom.slice(1);
    if (nom.length < 3) return { ok: true, txt: 'Decime el nombre, el precio y cuánto dura. Por ejemplo: agregá Perfilado de cejas a 8000, 20 min.' };
    if (S.some(s => tuBotN_(s.nombre) === tuBotN_(nom))) return { ok: true, txt: nom + ' ya existe. Si querés cambiarle el precio, decime: ' + nom.toLowerCase() + ' a 10000.' };
    if (!p) return { ok: true, txt: '¿Qué precio le pongo a ' + nom + '? Por ejemplo: agregá ' + nom + ' a 8000, 20 min.' };
    const cat = (S.find(s => s.cat && t.indexOf(tuBotN_(s.cat)) >= 0) || {}).cat || (D.barber ? 'Barbería' : 'Otros');
    return { ok: true, txt: 'Sumo el servicio ' + nom + ': ' + tuBotPlata_(p) + ', ' + tuBotDur_(d) + ', lo pueden hacer todos y aparece en la página para reservar. Categoría: ' + cat + '. Después podés ajustar el resto en la planilla.', plan: { tipo: 'nuevo', s: nom, p, d, cat } };
  }

  // Duración
  const dur = tuBotDuracion_(t);
  if (dur && (/\bdur|tarda|lleva\b/.test(t) || !tuBotPrecio_(t))) {
    if (cual.opciones) return elegir(cual.opciones);
    if (!cual.s) return { ok: true, txt: '¿De qué servicio? Tus servicios son: ' + S.map(s => s.nombre).join(', ') + '.' };
    if (dur < 5 || dur > 600) return { ok: true, txt: 'Revisá la duración: tiene que ser entre 5 minutos y 10 horas.' };
    if (dur === cual.s.dur) return { ok: true, txt: cual.s.nombre + ' ya dura ' + tuBotDur_(dur) + '.' };
    return { ok: true, txt: 'Cambio la duración de ' + cual.s.nombre + ' de ' + tuBotDur_(cual.s.dur) + ' a ' + tuBotDur_(dur) + '. Vale para los turnos nuevos.', plan: { tipo: 'dur', s: cual.s.nombre, d: dur } };
  }

  // Precio
  const p = tuBotPrecio_(t);
  if (p) {
    if (cual.opciones) return elegir(cual.opciones);
    if (!cual.s) return { ok: true, txt: '¿De qué servicio es ese precio? Tus servicios son: ' + S.map(s => s.nombre).join(', ') + '.' };
    if (p > 10000000) return { ok: true, txt: 'Ese precio parece muy alto, revisalo.' };
    if (p === cual.s.precio) return { ok: true, txt: cual.s.nombre + ' ya está a ' + tuBotPlata_(p) + '.' };
    return { ok: true, txt: 'Cambio el precio de ' + cual.s.nombre + ' de ' + tuBotPlata_(cual.s.precio) + ' a ' + tuBotPlata_(p) + '. Los turnos ya tomados quedan con el precio de antes.', plan: { tipo: 'precios', items: [{ s: cual.s.nombre, p }] } };
  }

  if (cual.opciones) return elegir(cual.opciones);
  if (cual.s) return { ok: true, txt: cual.s.nombre + ': ' + tuBotPlata_(cual.s.precio) + ', ' + tuBotDur_(cual.s.dur) + (cual.s.on ? '.' : ' (pausado).') + ' ¿Qué querés cambiarle?', sug: ['Subí ' + cual.s.nombre.toLowerCase() + ' a ' + (Math.round(cual.s.precio * 1.1 / 100) * 100 || 10000), (cual.s.on ? 'Pausá ' : 'Activá ') + cual.s.nombre.toLowerCase()] };
  return Object.assign(tuBotAyuda_(D), { txt: 'No te entendí. ' + tuBotAyuda_(D).txt });
}

// Hace el cambio confirmado. Vuelve a validar todo con la planilla actual.
function tuBotHacer_(ss, D, plan) {
  plan = plan || {}; const S = tuBotServicios_(ss), ex = n => S.find(s => s.nombre === n);
  if (plan.tipo === 'precios') {
    const items = (plan.items || []).filter(x => ex(x.s) && tuNum_(x.p) >= 0 && tuNum_(x.p) <= 10000000).slice(0, 60); if (!items.length) return { ok: false, error: 'No encontré el servicio en la planilla.' };
    const antes = items.map(x => ({ s: x.s, p: ex(x.s).precio }));
    items.forEach(x => nlActualizar_(ss, 'Servicios', 'Servicio', { Servicio: x.s, Precio: Math.round(tuNum_(x.p)) }, false));
    return { ok: true, txt: items.length === 1 ? 'Listo, ' + items[0].s + ' quedó a ' + tuBotPlata_(items[0].p) + '.' : 'Listo, actualicé ' + items.length + ' precios.', deshacer: { tipo: 'precios', items: antes } };
  }
  if (plan.tipo === 'dur') {
    const s = ex(plan.s), d = Math.round(tuNum_(plan.d)); if (!s || d < 5 || d > 600) return { ok: false, error: 'No pude cambiar la duración.' };
    nlActualizar_(ss, 'Servicios', 'Servicio', { Servicio: s.nombre, 'Duración (min)': d }, false);
    return { ok: true, txt: 'Listo, ' + s.nombre + ' ahora dura ' + tuBotDur_(d) + '.', deshacer: { tipo: 'dur', s: s.nombre, d: s.dur } };
  }
  if (plan.tipo === 'estado') {
    const s = ex(plan.s); if (!s) return { ok: false, error: 'No encontré el servicio en la planilla.' };
    nlActualizar_(ss, 'Servicios', 'Servicio', { Servicio: s.nombre, Disponible: plan.on ? 'Sí' : 'No' }, false);
    return { ok: true, txt: 'Listo, ' + s.nombre + (plan.on ? ' vuelve a aparecer en la página.' : ' quedó pausado.'), deshacer: { tipo: 'estado', s: s.nombre, on: !plan.on } };
  }
  if (plan.tipo === 'nuevo') {
    const nom = String(plan.s || '').replace(/^[=+\-@]+/, '').slice(0, 80).trim(), p = Math.round(tuNum_(plan.p)), d = Math.round(tuNum_(plan.d)) || 30;
    if (nom.length < 3 || ex(nom) || p <= 0 || d < 5 || d > 600) return { ok: false, error: 'No pude sumar el servicio. Revisá nombre, precio y duración.' };
    nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': String(plan.cat || 'Otros').slice(0, 40), Servicio: nom, 'Duración (min)': d, Precio: p, Profesionales: 'Todos', Online: 'Sí', Disponible: 'Sí', Ficha: tuTipoFicha_({ cat: plan.cat || '', nombre: nom }) }, true);
    return { ok: true, txt: 'Listo, ' + nom + ' ya aparece en la página para reservar.', deshacer: { tipo: 'estado', s: nom, on: false } };
  }
  if (plan.tipo === 'bloqueo') { const r = tuBloquear_(ss, plan); return r.ok ? { ok: true, txt: 'Listo, quedó bloqueado. Si te equivocaste, borrá la fila en la pestaña Fechas_Especiales.' } : r; }
  return { ok: false, error: 'No entendí qué cambio hacer.' };
}
// Bloqueo en Fechas_Especiales (lo usan el botón "Bloquear horario" y el asistente).
function tuBloquear_(ss, b) {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? String(b.fecha) : ''; if (!iso) return { ok: false, error: 'Elegí la fecha.' };
  const p = iso.split('-'), a = tuMin_(b.desde), z = tuMin_(b.hasta);
  if ((a >= 0) !== (z >= 0) || (a >= 0 && z <= a)) return { ok: false, error: 'Revisá el horario: "hasta" tiene que ser después de "desde".' };
  nlAgregar_(ss, 'Fechas_Especiales', { Fecha: (p[2] + '/' + p[1] + '/' + p[0]), Profesional: String(b.profesional || 'Todos'), Desde: a >= 0 ? tuHora_(a) : '', Hasta: z >= 0 ? tuHora_(z) : '', Motivo: String(b.motivo || 'Bloqueado desde el panel').replace(/^[=+\-@]+/, '').slice(0, 120) }, 'Fecha');
  return { ok: true };
}
const TU_BOT_UI = "<style>\n.bt-fab{position:fixed;right:18px;bottom:18px;z-index:30;display:flex;align-items:center;gap:8px;background:var(--ink);color:#fff;border-radius:999px;padding:12px 18px 12px 14px;font-weight:600;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.18)}\n.bt-fab svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}\n.bt{position:fixed;right:18px;bottom:18px;z-index:31;width:380px;max-width:calc(100vw - 24px);height:min(600px,calc(100vh - 36px));background:var(--bg);border:1px solid var(--line);border-radius:18px;box-shadow:0 16px 48px rgba(0,0,0,.22);display:none;flex-direction:column;overflow:hidden}\n.bt.on{display:flex}.bt-fab.off{display:none}\n.bt-h{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:var(--ink);color:#fff}\n.bt-h b{font-size:15px}.bt-h small{display:block;font-size:12px;opacity:.7;font-weight:400}.bt-h button{color:#fff;font-size:22px;line-height:1;padding:2px 6px}\n.bt-m{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}\n.bt-q,.bt-a{max-width:88%;padding:10px 13px;border-radius:14px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}\n.bt-q{align-self:flex-end;background:var(--acc);color:#fff;border-bottom-right-radius:4px}\n.bt-a{align-self:flex-start;background:var(--card);border:1px solid var(--line);border-bottom-left-radius:4px}\n.bt-a ul{list-style:none;margin-top:6px}.bt-a li{padding:4px 0;border-top:1px solid var(--line);font-size:13px}.bt-a li:first-child{border-top:0}\n.bt-a .bt-err{color:var(--bad)}\n.bt-acc{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}\n.bt-acc button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 12px;font-size:13px;font-weight:600}\n.bt-acc button.si{background:var(--ink);color:#fff;border-color:var(--ink)}\n.bt-acc button[disabled]{opacity:.45}\n.bt-s{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;padding:0 14px 10px;scrollbar-width:none}.bt-s::-webkit-scrollbar{display:none}.bt-s:empty{display:none}\n.bt-s button{flex:none;white-space:nowrap;border:1px dashed var(--line);border-radius:999px;padding:6px 11px;font-size:12.5px;color:var(--mut);background:transparent}\n.bt-f{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line);background:var(--card)}\n.bt-f input{flex:1;border-radius:999px;padding:11px 15px}\n.bt-f button{background:var(--acc);color:#fff;border-radius:999px;padding:0 16px;font-weight:600}\n.bt-esc{align-self:flex-start;color:var(--mut);font-size:13px}\n@media (max-width:600px){.bt{right:0;bottom:0;width:100vw;max-width:100vw;height:100%;border-radius:0}.bt-fab{right:14px;bottom:14px}}\n</style>\n<button class=\"bt-fab\" id=\"bt-fab\" aria-label=\"Abrir asistente\"><svg viewBox=\"0 0 24 24\"><path d=\"M4 5h16v11H9l-5 4z\"/><path d=\"M8 10h.01M12 10h.01M16 10h.01\"/></svg>Asistente</button>\n<section class=\"bt\" id=\"bt\" aria-label=\"Asistente\">\n  <div class=\"bt-h\"><div><b>Asistente</b><small>Cambios rápidos en tu planilla</small></div><button id=\"bt-x\" aria-label=\"Cerrar\">×</button></div>\n  <div class=\"bt-m\" id=\"bt-m\"></div>\n  <div class=\"bt-s\" id=\"bt-s\"></div>\n  <form class=\"bt-f\" id=\"bt-f\"><input id=\"bt-i\" autocomplete=\"off\" placeholder=\"Escribí qué querés cambiar\"><button>Enviar</button></form>\n</section>\n<script>\n(function(){\nvar M=document.getElementById('bt-m'),I=document.getElementById('bt-i'),SG=document.getElementById('bt-s'),ini=false;\nfunction el(c,h){var d=document.createElement('div');d.className=c;d.innerHTML=h;M.appendChild(d);M.scrollTop=M.scrollHeight;return d}\nfunction sug(l){SG.innerHTML=(l||[]).map(function(s){return '<button type=\"button\">'+esc(s)+'</button>'}).join('');SG.querySelectorAll('button').forEach(function(b){b.onclick=function(){enviar(b.textContent)}})}\nfunction abrirBot(){document.getElementById('bt').classList.add('on');document.getElementById('bt-fab').classList.add('off');if(!ini){ini=true;pedir({accion:'panel_bot',texto:'ayuda'},true)}setTimeout(function(){I.focus()},50)}\nfunction cerrarBot(){document.getElementById('bt').classList.remove('on');document.getElementById('bt-fab').classList.remove('off')}\ndocument.getElementById('bt-fab').onclick=abrirBot;document.getElementById('bt-x').onclick=cerrarBot;\ndocument.getElementById('bt-f').onsubmit=function(e){e.preventDefault();var t=I.value.trim();if(t)enviar(t)};\nfunction enviar(t,extra){sug([]);el('bt-q',esc(t));I.value='';var b={accion:'panel_bot',texto:t};if(extra)for(var k in extra)b[k]=extra[k];pedir(b)}\nfunction pedir(b,callado){var w=el('bt-a','…');api(b).then(function(r){w.remove();mostrar(r)}).catch(function(){w.innerHTML='<span class=\"bt-err\">Sin conexión. Probá de nuevo.</span>'})}\nfunction mostrar(r){\n if(!r.ok){el('bt-a','<span class=\"bt-err\">'+esc(r.error||'Algo falló.')+'</span>');return}\n var h=esc(r.txt||'');\n if(r.lista)h+='<ul>'+r.lista.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>';\n var d=el('bt-a',h),acc=document.createElement('div');acc.className='bt-acc';\n if(r.plan){acc.innerHTML='<button class=\"si\">Sí, hacelo</button><button>No</button>';var bs=acc.querySelectorAll('button');\n  bs[0].onclick=function(){bs[0].disabled=bs[1].disabled=true;bs[0].textContent='Guardando…';api({accion:'panel_bot_hacer',plan:r.plan}).then(function(x){acc.remove();hecho(x)}).catch(function(){bs[0].disabled=bs[1].disabled=false;bs[0].textContent='Sí, hacelo';el('bt-a','<span class=\"bt-err\">Sin conexión. No se guardó nada.</span>')})};\n  bs[1].onclick=function(){acc.remove();el('bt-a','Listo, no cambié nada.')}}\n if(r.elegir)r.elegir.forEach(function(s){var b=document.createElement('button');b.textContent=s;b.onclick=function(){acc.remove();enviar(s,{servicio:s,texto:r.texto})};acc.appendChild(b)});\n if(r.clientes)r.clientes.forEach(function(c){var b=document.createElement('button');b.textContent=c.nombre+' · '+c.info;b.onclick=function(){ficha(c.wa,c.nombre)};acc.appendChild(b)});\n if(r.ir){var b=document.createElement('button');b.textContent='Ver en la agenda';b.onclick=function(){dia=r.ir;cargar();cerrarBot()};acc.appendChild(b)}\n if(acc.childNodes.length)d.appendChild(acc);M.scrollTop=M.scrollHeight;\n if(r.sug)sug(r.sug)}\nfunction hecho(x){if(!x.ok){el('bt-a','<span class=\"bt-err\">'+esc(x.error||'No se pudo guardar.')+'</span>');return}\n var d=el('bt-a',esc(x.txt));if(typeof cargar==='function')cargar();\n if(x.deshacer){var acc=document.createElement('div');acc.className='bt-acc';acc.innerHTML='<button>Deshacer</button>';acc.firstChild.onclick=function(){acc.remove();api({accion:'panel_bot_hacer',plan:x.deshacer}).then(function(y){el('bt-a',y.ok?'Volví a dejarlo como estaba.':'<span class=\"bt-err\">'+esc(y.error)+'</span>');if(y.ok&&typeof cargar==='function')cargar()})};d.appendChild(acc);M.scrollTop=M.scrollHeight}}\n})();\n</script>\n";

// ── Mi turno: link para cancelar o cambiar ──
function tuSecreto_() {
  const pr = PropertiesService.getScriptProperties(); let s = pr.getProperty('TURNOS_SECRETO');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); pr.setProperty('TURNOS_SECRETO', s); }
  return s;
}
function tuCodigo_(id) { return Utilities.computeHmacSha256Signature(String(id), tuSecreto_()).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('').slice(0, 12); }
function tuLinkTurno_(L, id) { return L.pub ? nlLinkLocal_(L.pub, L.slug, 't=' + encodeURIComponent(id) + '&c=' + tuCodigo_(id)) : ''; }
function tuMinutosHasta_(iso, hora) { return tuDiasEntre_(tuHoy_(), iso) * 1440 + tuMin_(hora) - tuAhoraMin_(); }
function tuBuscarTurno_(ss, t, c) {
  const id = String(t || ''); if (!id || String(c || '') !== tuCodigo_(id)) return null;
  return nlLeer_(ss, 'Turnos').find(r => r.ID === id) || null;
}
function tuMiTurno_(ss, D, q) {
  const r = tuBuscarTurno_(ss, q.t, q.c); if (!r) return { error: 'No encontramos ese turno. Revisá el link o escribinos.' };
  const iso = tuIsoDe_(r.Fecha), hora = tuHora_(Math.max(tuMin_(r.Hora), 0)), lim = (tuNum_(D.cfg.turno_cancelar_horas) || 0) * 60, falta = tuMinutosHasta_(iso, hora);
  const estado = String(r.Estado || 'Confirmado');
  return { t: r.ID, c: tuCodigo_(r.ID), fecha: tuEtiqueta_(iso), iso, hora, servicio: r.Servicio || '', prof: r.Profesional || '', nombre: r.Nombre || '', estado,
    pasado: falta <= 0, puede: /^(confirmado|seña pendiente)$/i.test(estado) && falta > lim, limite: lim / 60 }; // con seña pendiente también puede cancelar o cambiar (17/12)
}

// ── Lista de espera ──
const TU_ESPERA_COLS = ['ID', 'Fecha alta', 'Nombre', 'WhatsApp', 'Servicio', 'Profesional', 'Cuándo le sirve', 'Estado', 'Notas'];
function tuEspera_(ss) {
  const hoy = tuHoy_();
  return nlLeer_(ss, 'Lista_Espera').filter(r => r.ID && /esperando/i.test(r.Estado || '') && tuDiasEntre_(tuIsoDe_(r['Fecha alta']) || hoy, hoy) <= 30)
    .map(r => ({ id: r.ID, nombre: r.Nombre || '', wa: tuWa_(r.WhatsApp), servicio: r.Servicio || '', prof: r.Profesional || '', cuando: r['Cuándo le sirve'] || '', alta: tuEtiqueta_(tuIsoDe_(r['Fecha alta']) || hoy) }));
}

// ── Números por profesional ──
function tuNumeros_(ss, D, periodo) {
  const hoy = tuHoy_(), p = hoy.split('-'), u = tuDiaSemana_(hoy);
  let desde, hasta, titulo;
  if (periodo === 'mes_pasado') { const d = new Date(Date.UTC(+p[0], +p[1] - 2, 1, 15)); desde = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd'); hasta = tuSumarDias_(p[0] + '-' + p[1] + '-01', -1); titulo = 'Mes pasado'; }
  else if (periodo === 'semana') { desde = tuSumarDias_(hoy, 1 - u); hasta = hoy; titulo = 'Esta semana'; }
  else { desde = p[0] + '-' + p[1] + '-01'; hasta = hoy; titulo = 'Este mes'; }
  const com = {}; nlLeer_(ss, 'Profesionales').forEach(r => { if (r.Profesional) com[String(r.Profesional).trim()] = tuNum_(r['Comisión %']); });
  const filas = {}, serv = {}, tot = { atendidos: 0, novino: 0, cancel: 0, plata: 0, comision: 0 };
  const fila = n => filas[n] = filas[n] || { nombre: n, atendidos: 0, novino: 0, cancel: 0, plata: 0, comisionPct: com[n] || 0, comision: 0 };
  D.profes.forEach(x => fila(x.nombre));
  nlLeer_(ss, 'Turnos').forEach(r => {
    if (!r.ID) return; const iso = tuIsoDe_(r.Fecha); if (!iso || iso < desde || iso > hasta) return;
    const f = fila(String(r.Profesional || 'Sin asignar').trim() || 'Sin asignar'), e = String(r.Estado || '');
    if (/lleg/i.test(e)) { const pr = typeof cjMonto_ === 'function' ? cjMonto_(r, tot, f) : tuNum_(r.Precio); f.atendidos++; f.plata += pr; tot.atendidos++; tot.plata += pr; const s = r.Servicio || 'Otro'; serv[s] = serv[s] || { nombre: s, n: 0, plata: 0 }; serv[s].n++; serv[s].plata += pr; }
    else if (/no vino/i.test(e)) { f.novino++; tot.novino++; }
    else if (/cancel/i.test(e)) { f.cancel++; tot.cancel++; }
  });
  Object.keys(filas).forEach(k => { const f = filas[k]; f.comision = Math.round(f.plata * f.comisionPct / 100); tot.comision += f.comision; });
  return { ok: true, caja: typeof cjNumeros_ === 'function' ? cjNumeros_(ss, desde, hasta) : null, titulo, desde: tuEtiqueta_(desde), hasta: tuEtiqueta_(hasta), filas: Object.keys(filas).map(k => filas[k]), total: tot,
    servicios: Object.keys(serv).map(k => serv[k]).sort((a, b) => b.plata - a.plata).slice(0, 8) };
}

// Crea la pestaña Lista_Espera y la columna "Comisión %" si faltan.
function tuMigrarExtras_(id) {
  const ss = SpreadsheetApp.openById(id), hecho = [];
  if (!ss.getSheetByName('Lista_Espera')) {
    const base = ss.getSheetByName('Opiniones'), sh = ss.insertSheet('Lista_Espera', base ? base.getIndex() : ss.getNumSheets());
    const n = TU_ESPERA_COLS.length;
    if (base) { base.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, n), { formatOnly: true }); base.getRange(4, 1, 1, 1).copyTo(sh.getRange(4, 1, 200, n), { formatOnly: true }); sh.getRange(4, 1, 200, n).clearDataValidations(); sh.setTabColor(base.getTabColor()); }
    sh.getRange(1, 1).setValue('Lista de espera');
    sh.getRange(2, 1).setValue('Quién pidió que le avisen si se libera un horario. Se cargan desde la página; el panel los muestra en Clientes.');
    sh.getRange(3, 1, 1, n).setValues([TU_ESPERA_COLS]); sh.setFrozenRows(3);
    [90, 110, 160, 130, 170, 120, 200, 100, 200].forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.getRange(4, 8, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Esperando', 'Avisado', 'Listo'], true).build());
    hecho.push('Lista_Espera');
  }
  const pr = ss.getSheetByName('Profesionales');
  if (pr && nlEncabezados_(pr).indexOf('Comisión %') < 0) {
    const h = nlEncabezados_(pr), c = h.length + 1; pr.insertColumnAfter(h.length);
    pr.getRange(3, c - 1).copyTo(pr.getRange(3, c), { formatOnly: true }); pr.getRange(3, c).setValue('Comisión %');
    if (pr.getMaxRows() > 3) pr.getRange(4, c - 1, pr.getMaxRows() - 3, 1).copyTo(pr.getRange(4, c, pr.getMaxRows() - 3, 1), { formatOnly: true }); if (pr.getMaxRows() > 3) pr.getRange(4, c, pr.getMaxRows() - 3, 1).clearDataValidations();
    pr.setColumnWidth(c, 110); hecho.push('Profesionales: Comisión %');
  }
  return hecho;
}
function migrarTodoTurnos() {
  const L = tuLocales_(), ids = [nlProp_('TURNOS_DEMO_ID'), nlProp_('TURNOS_PLANTILLA_ID')].concat(Object.keys(L).map(s => L[s].sheet)), vistos = {};
  ids.filter(Boolean).forEach(id => { if (vistos[id]) return; vistos[id] = 1; Logger.log(id + ' → ' + (tuMigrarFicha_(id).concat(tuMigrarExtras_(id), tuMigrarFicha2_(id)).join(', ') || 'ya estaba')); });
}

// Datos ficticios para mostrar ficha, "volver a llamar" y números en la demo.
function sembrarDemoClientes() {
  const id = nlProp_('TURNOS_DEMO_ID'), ss = SpreadsheetApp.openById(id), hoy = tuHoy_(), cid = 'TURN-DEMO-001';
  const f = n => tuDdmm_(tuSumarDias_(hoy, -n));
  const filas = [
    ['T-DEMO-H1', f(48), '10:30', 90, 'Color raíz', 'Carla', 'Julieta Ficticia', '5491100000301', 32000, 'Tono 7.1'],
    ['T-DEMO-H2', f(96), '11:00', 90, 'Color raíz', 'Carla', 'Julieta Ficticia', '5491100000301', 30000, ''],
    ['T-DEMO-H3', f(30), '13:00', 45, 'Corte de barbería', 'Nico', 'Bruno Ejemplo', '5491100000302', 14000, ''],
    ['T-DEMO-H4', f(12), '16:00', 60, 'Esmaltado semipermanente', 'Vale', 'Ana Prueba', '5491100000303', 15000, ''],
    ['T-DEMO-H5', f(3), '12:00', 60, 'Corte y peinado', 'Carla', 'Lucía Demo', '5491100000304', 18000, '']];
  filas.forEach(r => nlActualizar_(ss, 'Turnos', 'ID', { Comercio_ID: cid, ID: r[0], Fecha: r[1], Hora: r[2], 'Duración (min)': r[3], Servicio: r[4], Profesional: r[5], Nombre: r[6], WhatsApp: r[7], Precio: r[8], Estado: 'Llegó', Origen: 'Página', Notas: r[9] }, true));
  [['5491100000301', 'Julieta Ficticia', '7.1 + 20 vol, 35 min. Matizador perla.', '', 'Le gusta temprano'], ['5491100000302', 'Bruno Ejemplo', '', '', 'Degradé bajo, tijera arriba'],
   ['5491100000303', 'Ana Prueba', '', 'Piel sensible en cutículas', ''], ['5491100000304', 'Lucía Demo', '', '', '']].forEach(c =>
    nlActualizar_(ss, 'Clientes', 'WhatsApp', { Comercio_ID: cid, WhatsApp: c[0], Nombre: c[1], Consentimiento: 'Sí', Baja: 'No', 'Fórmula / color': c[2], 'Alergias o cuidados': c[3], Notas: c[4] }, true));
  [['Carla', 40], ['Nico', 45], ['Vale', 40]].forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], 'Comisión %': p[1] }, false));
  Logger.log('ok demo clientes');
}

// Qué profesionales hacen cada servicio cuando la columna Profesionales dice "Todos" o está vacía:
// se deduce de la Especialidad (ej. "Manos y pies" no hace "Lifting de pestañas"). Si no se puede deducir, quedan todos.
const TU_FAMILIAS = {
  unas: /u[nñ]a|manicur|pedicur|podolog|\bmanos?\b|\bpies?\b|esmalt|semiperman|kapping|acr[ií]lic|esculpid|\bgel\b|gelific|nail|soft ?gel|poly ?gel|retirado/,
  pestanas: /pesta[nñ]|lifting|\blash|extensiones? de pesta/,
  cejas: /ceja|perfilad|microblad|henna|brow/,
  faciales: /facial|cosmet|limpieza|peeling|dermapl|hidrataci|\bpiel\b|acn[eé]|antiage|anti ?age|rostro|radiofrec|microderm|microneedl|dermapen|hydra|col[aá]geno|plasma ?pen|facelift|labial|ros[aá]cea|manchas/,
  depilacion: /depil|\bcera\b|l[aá]ser|descartable/,
  masajes: /masaj|drenaj|reflexolog|descontractur|relajante|piedras calientes/,
  corporal: /corporal|reductor|celulitis|modelador|maderoterap|cavitaci|presoterap/,
  maquillaje: /maquill|make ?up/,
  corte: /\bcorte|peinad|brushing|alisad|keratin|bot[oó]x capilar|ondas|recogid|tijera|\bpelo\b|cabello|peluquer/,
  color: /color|tintur|mechas|balayage|reflejos|decolor|platinad|matiz|iluminaci/,
  yoga: /yoga/, pilates: /pilates/
};
function tuFamilias_(txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ñ/g, 'n');
  const s = String(txt || '').toLowerCase();
  return Object.keys(TU_FAMILIAS).filter(k => TU_FAMILIAS[k].test(s) || TU_FAMILIAS[k].test(t));
}
function tuQuienesPorEspecialidad_(serv, profes) {
  let fs = tuFamilias_(serv.nombre);
  if (/laminad/i.test(serv.nombre)) { // "laminado" puede ser de cejas o de pestañas; el "color" ahí es tinte
    fs = fs.filter(f => f !== 'color');
    if (fs.indexOf('pestanas') < 0 && fs.indexOf('cejas') < 0) {
      const c = tuFamilias_(serv.cat).filter(f => f === 'pestanas' || f === 'cejas');
      fs = fs.concat(c.length ? c : ['pestanas', 'cejas']);
    }
  }
  if (!fs.length) fs = tuFamilias_(serv.cat + ' ' + serv.desc);
  if (!fs.length) return profes.map(p => p.nombre);
  const hacen = profes.filter(p => {
    if (/\btod[oa]s?\b|todo tipo|generalista/i.test(p.esp)) return true;
    const pf = tuFamilias_(p.esp);
    return !pf.length || pf.some(f => fs.indexOf(f) >= 0);
  }).map(p => p.nombre);
  return hacen.length ? hacen : profes.map(p => p.nombre);
}
