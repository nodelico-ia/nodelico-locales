// ─────────────────────────────────────────────────────────────
// Nodelico · Horarios desde el panel (4/12/2026, etapa 1 de "todo desde el panel")
// El dueño ya no abre la planilla para:
// 1. Horario de cada profesional o cancha por día (Profesionales › Lunes…Domingo), si está activo,
//    su comisión (turnos) o su deporte (canchas). También puede sumar una persona o cancha nueva.
// 2. Días especiales: feriados, vacaciones o un rato bloqueado (pestaña Fechas_Especiales).
// 3. Reglas de los turnos (Configuración): anticipación, días adelante, cada cuántos minutos, cancelar y hora de noche (canchas).
// 4. Clases: la grilla fija de la semana (pestaña Clases) y sus reglas, en el panel de clases.
// La planilla sigue siendo la base de datos y el respaldo: el panel escribe en las mismas celdas.
// Ganchos: Turnos_Local.gs › tuManejar_ (hoManejar_) y tuHtmlPanel_ (hoPanelUi_); Clases.gs › clHtmlPanel_ (hoPanelClases_).
// Solo el dueño (código del panel). Los links de profesionales no ven ni pueden usar esto.
// ─────────────────────────────────────────────────────────────

const HO_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HO_NO = { ok: false, error: 'Solo quien administra el local puede cambiar los horarios.' };
const HO_REGLAS = [
  // clave, texto en la planilla, mínimo, máximo, valor por defecto
  ['turno_anticipacion_horas', 'Anticipación mínima (horas)', 0, 168, 2],
  ['turno_dias_adelante', 'Hasta cuántos días adelante', 1, 60, 21],
  ['turno_intervalo_min', 'Cada cuántos minutos se ofrecen horarios', 5, 480, 30],
  ['turno_cancelar_horas', 'Cancelar sin costo hasta (horas antes)', 0, 168, 4]
];
const HO_REGLAS_CL = [
  ['clases_dias_adelante', 'Se ve hasta cuántos días adelante', 7, 28, 14],
  ['clases_cancelar_horas', 'Cancelar sin perder la clase hasta (horas antes)', 0, 72, 6],
  ['clases_max_proximas', 'Máximo de clases reservadas a la vez por alumno', 1, 60, 8]
];
const HO_QUE = { panel_ho_profe: 'Horario de profesional', panel_ho_especial: 'Día especial', panel_ho_especial_borrar: 'Borró un día especial',
  panel_ho_reglas: 'Reglas de turnos', panel_ho_clase: 'Clase de la grilla', panel_ho_clase_borrar: 'Borró una clase', panel_ho_reglas_cl: 'Reglas de clases' };

// ── Utilidades ──
function hoTxt_(v, n) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim().slice(0, n || 80); }
function hoIso_(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : ''; }
function hoDmy_(iso) { const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function hoHm_(v) { const m = String(v == null ? '' : v).match(/^(\d{1,2}):(\d{2})$/); if (!m) return -1; const x = +m[1] * 60 + +m[2]; return +m[1] < 24 && +m[2] < 60 ? x : -1; }
// 600 → "10", 630 → "10:30" (igual que se escribe a mano en la planilla)
function hoFmt_(min) { const h = Math.floor(min / 60), m = min % 60; return m ? h + ':' + ('0' + m).slice(-2) : String(h); }
function hoRangosTxt_(rs) { return rs.map(r => hoFmt_(r[0]) + '-' + hoFmt_(r[1])).join(', '); }
function hoRangosDe_(txt) { return tuRangos_(txt).map(r => [tuHora_(r[0]), tuHora_(r[1] >= 1440 ? 0 : r[1])]); }
// Checkbox (TRUE/FALSE) o texto (Sí/No): respeta lo que ya usa esa columna.
function hoBool_(filas, col, v) {
  const usaCheck = filas.some(r => /^(TRUE|FALSE)$/.test(String(r[col] || '')));
  const usaTexto = filas.some(r => /^(s[ií]|no)$/i.test(String(r[col] || '')));
  return usaTexto && !usaCheck ? (v ? 'Sí' : 'No') : !!v;
}
function hoReglaVal_(cfg, R) { const v = cfg[R[0]]; return v === undefined || v === '' ? R[4] : tuNum_(v); }
function hoGuardarReglas_(ss, b, lista) {
  const cambios = [];
  lista.forEach(R => {
    if (b[R[0]] === undefined || b[R[0]] === '') return;
    let n = Math.round(Number(b[R[0]]));
    if (!isFinite(n)) return;
    if (R[0] === 'turno_intervalo_min') n = Math.round(n / 5) * 5; // de a 5 minutos, entre 5 min y 8 h
    n = Math.min(Math.max(n, R[2]), R[3]);
    cambios.push([R, n]);
  });
  const ya = {}; nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) ya[r.Clave] = 1; });
  cambios.forEach(c => nlActualizar_(ss, 'Configuración', 'Clave', ya[c[0][0]] ? { Clave: c[0][0], Valor: c[1] } : { Clave: c[0][0], 'Opción': c[0][1], Valor: c[1] }, true));
  return cambios.length;
}

// ── Enrutador (desde tuManejar_, después de Caja_Turnos.gs, que ya frena a los profesionales) ──
function hoManejar_(q, b, T, ss, D, L, lock, R) {
  const accion = String(b.accion || '');
  if (/^panel_gc(_ver)?$/.test(accion) && typeof gcPanelTurnos_ === 'function') { // Calendario.gs
    if (R && R.rol !== 'Dueño') return { resp: HO_NO };
    try { if (typeof CJ_LEE === 'object') CJ_LEE.panel_gc_ver = 1; if (typeof CJ_QUE === 'object') CJ_QUE.panel_gc = 'Google Calendar'; } catch (e) {}
    return { resp: gcPanelTurnos_(b, L) };
  }
  if (!/^panel_(ho|sv)_/.test(accion)) return null;
  if (/^panel_sv_/.test(accion) && typeof svAccion_ !== 'function') return null;
  if (R && R.rol !== 'Dueño') return { resp: HO_NO };
  hoRegistrar_();
  if (/^panel_sv_/.test(accion)) return { resp: svAccion_(accion, b, ss, D, lock) };
  return { resp: hoAccion_(accion, b, ss, D, lock) };
}
// Para el historial de Caja_Turnos.gs: las lecturas no se anotan y los cambios llevan nombre claro.
function hoRegistrar_() {
  try { if (typeof CJ_LEE === 'object') { CJ_LEE.panel_ho_ver = 1; CJ_LEE.panel_ho_clases = 1; CJ_LEE.panel_ho_mes = 1; } } catch (e) {}
  try { if (typeof CJ_QUE === 'object') Object.keys(HO_QUE).forEach(k => { CJ_QUE[k] = HO_QUE[k]; }); } catch (e) {}
}
function hoAccion_(accion, b, ss, D, lock) {
  switch (accion) {
    case 'panel_ho_ver': return hoVer_(ss, D);
    case 'panel_ho_mes': return hoMes_(ss, D, b);
    case 'panel_ho_profe': return lock(() => hoProfe_(ss, D, b));
    case 'panel_ho_especial': return lock(() => hoEspecial_(ss, D, b));
    case 'panel_ho_especial_borrar': return lock(() => hoEspecialBorrar_(ss, b));
    case 'panel_ho_reglas': return lock(() => { const extra = D.cancha ? [['hora_noche', 'Desde qué hora es precio de noche']] : [];
      const n = hoGuardarReglas_(ss, b, HO_REGLAS);
      if (extra.length && b.hora_noche !== undefined) { const m = hoHm_(b.hora_noche); if (m < 0) return { ok: false, error: 'Revisá la hora de noche.' };
        const o = { Clave: 'hora_noche', Valor: "'" + tuHora_(m) }; if (D.cfg.hora_noche === undefined) o['Opción'] = extra[0][1];
        nlActualizar_(ss, 'Configuración', 'Clave', o, true); }
      return { ok: true, n }; });
    case 'panel_ho_clases': return hoClases_(ss, D);
    case 'panel_ho_clase': return lock(() => hoClase_(ss, D, b));
    case 'panel_ho_clase_borrar': return lock(() => hoClaseBorrar_(ss, b));
    case 'panel_ho_reglas_cl': return lock(() => ({ ok: true, n: hoGuardarReglas_(ss, b, HO_REGLAS_CL) }));
  }
  return { ok: false, error: 'Acción desconocida.' };
}

// ── Calendario del mes para historias de Instagram ──
// Por día: los horarios que ofrece el local según el intervalo (como en la página) y si quedan libres.
// Un horario está ocupado si nadie del equipo que trabaja a esa hora puede tomarlo (turnos o bloqueos de esa persona).
// Los bloqueos de todo el local (feriados, vacaciones) no se muestran: ese horario no se ofrece. Lo que ya pasó sale tachado.
function hoMes_(ss, D, b) {
  const hoy = tuHoy_(), mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : hoy.slice(0, 7);
  const y = +mes.slice(0, 4), m = +mes.slice(5, 7), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), dd = i => mes + '-' + ('0' + i).slice(-2);
  const O = tuOcupado_(ss, dd(1), dd(n)), paso = tuPaso_(D.cfg), ahora = tuAhoraMin_(), dias = [];
  for (let i = 1; i <= n; i++) {
    const iso = dd(i), u = tuDiaSemana_(iso), cand = {};
    D.profes.forEach(P => (P.dias[u] || []).forEach(rg => { for (let t = tuPrimerSlot_(rg[0], paso); t + paso <= rg[1]; t += paso) (cand[t] = cand[t] || []).push(P.nombre); }));
    const s = Object.keys(cand).map(Number).sort((a, c) => a - c).filter(t => !O.bloq.some(x => x.iso === iso && x.p === 'Todos' && t < x.b && t + paso > x.a))
      .map(t => [tuHora_(t), iso > hoy || (iso === hoy && t >= ahora) ? (cand[t].some(p => tuLibre_(O, iso, p, t, t + paso)) ? 1 : 0) : 0]);
    dias.push({ d: i, u: u - 1, s });
  }
  return { ok: true, mes, paso, nombre: String(D.cfg.nombre_local || ''), ig: String(D.cfg.instagram || '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?].*$/, '').replace(/^@/, ''), dias };
}

// ── 1 y 2. Equipo / canchas y días especiales ──
function hoVer_(ss, D) {
  const filas = nlLeer_(ss, 'Profesionales').filter(r => String(r.Profesional || '').trim());
  const h = ss.getSheetByName('Profesionales') ? nlEncabezados_(ss.getSheetByName('Profesionales')) : [];
  const profes = filas.map(r => ({
    fila: r.row_number, nombre: String(r.Profesional).trim(), esp: String(r.Especialidad || ''), activo: tuSi_(r.Activo),
    com: r['Comisión %'] === undefined ? null : tuNum_(r['Comisión %']), dep: String(r.Deporte || ''), mail: String(r.Mail || '').trim(),
    dias: HO_DIAS.map(d => hoRangosDe_(r[d])), raro: HO_DIAS.filter(d => String(r[d] || '').trim() && !tuRangos_(r[d]).length)
  }));
  const hoy = tuHoy_();
  const especiales = nlLeer_(ss, 'Fechas_Especiales').map(r => ({ fila: r.row_number, iso: tuIsoDe_(r.Fecha), p: String(r.Profesional || '').trim() || 'Todos',
    desde: tuMin_(r.Desde) >= 0 ? tuHora_(tuMin_(r.Desde)) : '', hasta: tuMin_(r.Hasta) >= 0 ? tuHora_(tuMin_(r.Hasta)) : '', motivo: String(r.Motivo || '') }))
    .filter(x => x.iso && x.iso >= hoy).sort((a, b) => a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0);
  especiales.forEach(x => { x.etiqueta = tuEtiqueta_(x.iso); });
  const reglas = {}; HO_REGLAS.forEach(R => { reglas[R[0]] = hoReglaVal_(D.cfg, R); });
  if (D.cancha) { const m = tuMin_(D.cfg.hora_noche); reglas.hora_noche = tuHora_(m > 0 ? m : 18 * 60); }
  return { ok: true, cancha: !!D.cancha, profes, especiales, reglas, conCom: h.indexOf('Comisión %') >= 0, conDep: h.indexOf('Deporte') >= 0, hoy };
}
// dias: 7 listas de [desde, hasta] en "HH:MM". Vacía = ese día no atiende.
function hoProfe_(ss, D, b) {
  const sh = ss.getSheetByName('Profesionales'); if (!sh) return { ok: false, error: 'Falta la pestaña Profesionales.' };
  const que = D.cancha ? 'la cancha' : 'la persona', filas = nlLeer_(ss, 'Profesionales'), h = nlEncabezados_(sh);
  const nombre = hoTxt_(b.nombre, 40);
  if (!nombre) return { ok: false, error: 'Poné el nombre de ' + que + '.' };
  let actual = null;
  if (b.fila) {
    actual = filas.find(r => r.row_number === +b.fila);
    if (!actual || String(actual.Profesional || '').trim() !== hoTxt_(b.original || nombre, 40)) return { ok: false, error: 'La lista cambió mientras editabas. Actualizá y probá de nuevo.' };
  } else if (filas.some(r => String(r.Profesional || '').trim().toLowerCase() === nombre.toLowerCase())) return { ok: false, error: 'Ya hay ' + (D.cancha ? 'una cancha' : 'alguien') + ' con ese nombre.' };
  if (actual && nombre !== String(actual.Profesional).trim()) {
    const hoy = tuHoy_(), viejo = String(actual.Profesional).trim();
    const n = nlLeer_(ss, 'Turnos').filter(r => String(r.Profesional || '').trim() === viejo && !/cancel/i.test(r.Estado || '') && (tuIsoDe_(r.Fecha) || '') >= hoy).length;
    if (n) return { ok: false, error: 'No se puede cambiar el nombre: tiene ' + n + ' turno(s) próximos con el nombre actual.' };
  }
  const dias = Array.isArray(b.dias) ? b.dias : [];
  const obj = { Profesional: nombre };
  for (let i = 0; i < 7; i++) {
    const rs = (Array.isArray(dias[i]) ? dias[i] : []).map(x => [hoHm_(x && x[0]), hoHm_(x && x[1])]).filter(x => x[0] >= 0 || x[1] >= 0);
    for (const r of rs) {
      if (r[0] < 0 || r[1] < 0) return { ok: false, error: HO_DIAS[i] + ': completá desde y hasta.' };
      if (r[1] === 0) r[1] = 1440; // hasta las 00:00 = hasta la medianoche
      if (r[1] <= r[0]) return { ok: false, error: HO_DIAS[i] + ': la hora de cierre tiene que ser después de la de apertura.' };
    }
    rs.sort((a, c) => a[0] - c[0]);
    for (let j = 1; j < rs.length; j++) if (rs[j][0] < rs[j - 1][1]) return { ok: false, error: HO_DIAS[i] + ': los horarios se pisan.' };
    obj[HO_DIAS[i]] = hoRangosTxt_(rs);
  }
  if (b.esp !== undefined) obj.Especialidad = hoTxt_(b.esp, 60);
  if (b.activo !== undefined) obj.Activo = hoBool_(filas, 'Activo', !!b.activo);
  if (b.com !== undefined && b.com !== '' && h.indexOf('Comisión %') >= 0) { const c = Number(b.com); if (!(c >= 0 && c <= 100)) return { ok: false, error: 'La comisión va de 0 a 100.' }; obj['Comisión %'] = Math.round(c * 10) / 10; }
  if (b.dep !== undefined && h.indexOf('Deporte') >= 0) obj.Deporte = hoTxt_(b.dep, 30);
  if (b.mail !== undefined && !D.cancha) { // Calendario.gs: con mail, sus turnos le llegan a su Google Calendar
    const m = String(b.mail || '').trim().toLowerCase();
    if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) return { ok: false, error: 'Revisá el mail.' };
    if (m || h.indexOf('Mail') >= 0) { if (h.indexOf('Mail') < 0 && typeof gcColMail_ === 'function') { gcColMail_(ss); h.length = 0; Array.prototype.push.apply(h, nlEncabezados_(sh)); } obj.Mail = m; }
  }
  if (actual) nlEscribirFila_(sh, h, actual.row_number, obj);
  else { if (obj.Activo === undefined) obj.Activo = hoBool_(filas, 'Activo', true); nlAgregar_(ss, 'Profesionales', obj, 'Profesional'); }
  hoLimpiarCache_();
  return { ok: true };
}
function hoEspecial_(ss, D, b) {
  const iso = hoIso_(b.fecha); if (!iso) return { ok: false, error: 'Elegí la fecha.' };
  if (iso < tuHoy_()) return { ok: false, error: 'Esa fecha ya pasó.' };
  const hasta = hoIso_(b.hasta_fecha) || iso; if (hasta < iso) return { ok: false, error: 'La fecha "hasta" es antes que la de inicio.' };
  const p = hoTxt_(b.p, 40) || 'Todos';
  if (p !== 'Todos' && !D.profes.some(x => x.nombre === p) && !nlLeer_(ss, 'Profesionales').some(r => String(r.Profesional || '').trim() === p)) return { ok: false, error: 'No encontré a ' + p + '.' };
  let a = '', z = '';
  if (!b.todo) {
    const ma = hoHm_(b.desde), mz = hoHm_(b.hasta); if (ma < 0 || mz < 0) return { ok: false, error: 'Completá desde y hasta, o marcá "Todo el día".' };
    if ((mz || 1440) <= ma) return { ok: false, error: 'La hora "hasta" tiene que ser después de "desde".' };
    a = "'" + tuHora_(ma); z = "'" + (mz ? tuHora_(mz) : '23:59');
  }
  const motivo = hoTxt_(b.motivo, 80) || (b.todo ? 'Cerrado' : 'Bloqueado');
  let d = iso, n = 0;
  while (d <= hasta && n < 62) { nlAgregar_(ss, 'Fechas_Especiales', { Fecha: hoDmy_(d), Profesional: p, Desde: a, Hasta: z, Motivo: motivo }, 'Fecha'); d = tuSumarDias_(d, 1); n++; }
  // Turnos que ya estaban en ese rango (no se cancelan solos: el dueño decide)
  const ma = b.todo ? 0 : hoHm_(b.desde), mz = b.todo ? 1440 : (hoHm_(b.hasta) || 1440);
  const choques = nlLeer_(ss, 'Turnos').filter(r => { const i = tuIsoDe_(r.Fecha), m = tuMin_(r.Hora); return i && i >= iso && i <= hasta && !/cancel/i.test(r.Estado || '') &&
    (p === 'Todos' || String(r.Profesional || '').trim() === p) && m >= 0 && m < mz && m + (tuNum_(r['Duración (min)']) || 30) > ma; }).length;
  return { ok: true, dias: n, choques };
}
function hoEspecialBorrar_(ss, b) {
  const sh = ss.getSheetByName('Fechas_Especiales'); if (!sh) return { ok: false, error: 'No hay días especiales.' };
  const r = nlLeer_(ss, 'Fechas_Especiales').find(x => x.row_number === +b.fila);
  if (!r || tuIsoDe_(r.Fecha) !== hoIso_(b.iso) || String(r.Motivo || '') !== String(b.motivo || '')) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' };
  sh.deleteRow(r.row_number);
  return { ok: true };
}
function hoLimpiarCache_() { try { CacheService.getScriptCache().removeAll(['tu_locales', 'bot_locales']); } catch (e) {} }

// ── 4. Clases (grilla fija de la semana) ──
const HO_DCORTO = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
function hoDiasTxt_(ns) {
  const nom = ns.slice().sort().map((n, i) => i ? HO_DIAS[n - 1].toLowerCase() : HO_DIAS[n - 1]);
  if (nom.length === 7) return 'Todos los días';
  if (nom.length > 2 && ns.length === ns[ns.length - 1] - ns[0] + 1) return nom[0] + ' a ' + nom[nom.length - 1].toLowerCase();
  return nom.length > 1 ? nom.slice(0, -1).join(', ') + ' y ' + nom[nom.length - 1].toLowerCase() : (nom[0] || '');
}
function hoClases_(ss, D) {
  if (!ss.getSheetByName('Clases')) return { ok: false, error: 'Este local no tiene clases.' };
  const clases = nlLeer_(ss, 'Clases').filter(r => String(r.Clase || '').trim()).map(r => ({
    fila: r.row_number, clase: String(r.Clase).trim(), dias: clDias_(r['Día']), diaTxt: String(r['Día'] || ''), hora: tuMin_(r.Hora) >= 0 ? tuHora_(tuMin_(r.Hora)) : '',
    dur: tuNum_(r['Duración (min)']) || 60, profe: String(r['Profesor/a'] || ''), cupo: tuNum_(r.Cupo) || 1, sala: String(r.Sala || ''), nivel: String(r.Nivel || ''),
    precio: tuNum_(r.Precio), desc: String(r['Descripción'] || ''), activa: r.Activa === '' || r.Activa === undefined || tuSi_(r.Activa)
  })).sort((a, b) => (a.dias[0] || 9) - (b.dias[0] || 9) || (a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0));
  const profes = clases.map(c => c.profe).filter((x, i, a) => x && a.indexOf(x) === i);
  const reglas = {}; HO_REGLAS_CL.forEach(R => { reglas[R[0]] = hoReglaVal_(D.cfg, R); });
  return { ok: true, clases, profes, reglas };
}
// Inscripciones futuras de una clase en ese horario (para no dejar alumnos colgados).
function hoAnotados_(ss, clase, hora) {
  const hoy = tuHoy_();
  return nlLeer_(ss, 'Inscripciones').filter(r => String(r.Clase || '').trim() === clase && (!hora || tuHora_(Math.max(tuMin_(r.Hora), 0)) === hora) &&
    (tuIsoDe_(r.Fecha) || '') >= hoy && !/cancel|espera/i.test(r.Estado || '')).length;
}
function hoClase_(ss, D, b) {
  const sh = ss.getSheetByName('Clases'); if (!sh) return { ok: false, error: 'Este local no tiene clases.' };
  const filas = nlLeer_(ss, 'Clases'), h = nlEncabezados_(sh);
  const clase = hoTxt_(b.clase, 60); if (!clase) return { ok: false, error: 'Poné el nombre de la clase.' };
  const dias = (Array.isArray(b.dias) ? b.dias : []).map(Number).filter(n => n >= 1 && n <= 7).filter((x, i, a) => a.indexOf(x) === i).sort();
  if (!dias.length) return { ok: false, error: 'Elegí al menos un día.' };
  const m = hoHm_(b.hora); if (m < 0) return { ok: false, error: 'Elegí la hora.' };
  const dur = Math.round(Number(b.dur)); if (!(dur >= 10 && dur <= 600)) return { ok: false, error: 'La duración va de 10 a 600 minutos.' };
  const cupo = Math.round(Number(b.cupo)); if (!(cupo >= 1 && cupo <= 500)) return { ok: false, error: 'El cupo va de 1 a 500.' };
  const obj = { Clase: clase, 'Día': hoDiasTxt_(dias), Hora: "'" + tuHora_(m), 'Duración (min)': dur, 'Profesor/a': hoTxt_(b.profe, 40), Cupo: cupo };
  if (h.indexOf('Sala') >= 0) obj.Sala = hoTxt_(b.sala, 40);
  if (h.indexOf('Nivel') >= 0) obj.Nivel = hoTxt_(b.nivel, 40);
  if (h.indexOf('Precio') >= 0) obj.Precio = b.precio === '' || b.precio == null ? '' : Math.max(0, Math.round(tuNum_(b.precio)));
  if (h.indexOf('Descripción') >= 0) obj['Descripción'] = hoTxt_(b.desc, 300);
  if (h.indexOf('Activa') >= 0) obj.Activa = hoBool_(filas, 'Activa', b.activa !== false);
  if (b.fila) {
    const r = filas.find(x => x.row_number === +b.fila);
    if (!r || String(r.Clase || '').trim() !== hoTxt_(b.original, 60)) return { ok: false, error: 'La grilla cambió mientras editabas. Actualizá y probá de nuevo.' };
    const horaVieja = tuMin_(r.Hora) >= 0 ? tuHora_(tuMin_(r.Hora)) : '', diasViejos = clDias_(r['Día']);
    const mueve = String(r.Clase).trim() !== clase || horaVieja !== tuHora_(m) || diasViejos.some(d => dias.indexOf(d) < 0) || (b.activa === false);
    if (mueve && !b.igual) { const n = hoAnotados_(ss, String(r.Clase).trim(), horaVieja);
      if (n) return { ok: false, confirmar: true, error: 'Hay ' + n + ' anotado(s) en las próximas clases de este horario. Si guardás, esas reservas quedan en la planilla pero no en la grilla: avisales antes. ¿Guardar igual?' }; }
    nlEscribirFila_(sh, h, r.row_number, obj);
  } else nlAgregar_(ss, 'Clases', obj, 'Clase');
  return { ok: true };
}
function hoClaseBorrar_(ss, b) {
  const sh = ss.getSheetByName('Clases'); if (!sh) return { ok: false, error: 'Este local no tiene clases.' };
  const r = nlLeer_(ss, 'Clases').find(x => x.row_number === +b.fila);
  if (!r || String(r.Clase || '').trim() !== hoTxt_(b.original, 60)) return { ok: false, error: 'La grilla cambió. Actualizá y probá de nuevo.' };
  const n = hoAnotados_(ss, String(r.Clase).trim(), tuMin_(r.Hora) >= 0 ? tuHora_(tuMin_(r.Hora)) : '');
  if (n) return { ok: false, error: 'Tiene ' + n + ' anotado(s) en próximas clases. Mejor pausala (destildá "Activa") y avisales.' };
  sh.deleteRow(r.row_number);
  return { ok: true };
}

// ── Interfaz ──
// Panel de turnos y canchas: pestaña "Horarios" (solo el dueño).
function hoPanelUi_(D, L, k) {
  if (typeof CJ_SES !== 'undefined' && CJ_SES && CJ_SES.rol === 'Profesional') return '';
  if (String(k || '') !== String(D.cfg.codigo_panel || '')) return '';
  return hoUi_({ modo: 'turnos', api: L.api, slug: L.slug, k: String(k), cancha: !!D.cancha });
}
// Panel de clases (vista=salon): pestaña "Horarios" con la grilla de la semana.
function hoPanelClases_(D, L) {
  return hoUi_({ modo: 'clases', api: L.api, slug: L.slug, k: String(D.cfg.codigo_panel || ''), cancha: false });
}
function hoUi_(cfg) {
  const sv = cfg.modo === 'turnos' && typeof svJs_ === 'function' ? '(' + svJs_.toString() + ')();' : '';
  return '<style>' + HO_CSS + '</style><script>var HOC=' + tuJ_(cfg) + ';(' + hoJs_.toString() + ')();' + sv + '</script>' + (typeof gcUi_ === 'function' ? gcUi_(cfg.modo) : ''); // Calendario.gs
}

const HO_CSS = `.ho-sec{max-width:880px;--hc:var(--card,var(--paper,#fff));--hl:var(--line,#E6DCCF);--hm:var(--mut,#8A7F75);--hi:var(--ink,#2B2622)}
.ho-sec h2{font-size:16px;margin:22px 0 4px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.ho-sec h2:first-child{margin-top:4px}
.ho-sec p.ho-ay{font-size:13px;color:var(--hm);margin:0 0 12px;line-height:1.45}
.ho-card{background:var(--hc);border:1px solid var(--hl);border-radius:14px;margin-bottom:10px;overflow:hidden}
.ho-cab{display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer}.ho-cab .q{flex:1;min-width:0}.ho-cab b{font-size:15px}.ho-cab small{display:block;color:var(--hm);font-size:12.5px;margin-top:2px;line-height:1.4}
.ho-cab .fl{color:var(--hm);font-size:18px;transition:transform .15s}.ho-card.ab .ho-cab .fl{transform:rotate(90deg)}
.ho-tag{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#EFE8DE;color:var(--hm);margin-left:6px;vertical-align:2px}
.ho-body{display:none;border-top:1px solid var(--hl);padding:12px 14px 14px;background:rgba(0,0,0,.012)}.ho-card.ab .ho-body{display:block}
.ho-dia{display:grid;grid-template-columns:118px 1fr;gap:10px;align-items:start;padding:7px 0;border-bottom:1px dashed var(--hl)}.ho-dia:last-of-type{border-bottom:0}
.ho-dia>label{display:flex;gap:7px;align-items:center;font-size:14px;font-weight:600;padding-top:7px;cursor:pointer}.ho-dia>label input{width:17px;height:17px;accent-color:var(--hi)}
.ho-rgs{display:flex;flex-direction:column;gap:6px}.ho-rg{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:13px;color:var(--hm)}
.ho-sec input,.ho-sec select,.ho-sec textarea{font:inherit;font-size:14px;padding:8px 10px;border:1px solid var(--hl);border-radius:10px;background:#fff;color:var(--hi);min-width:0}
.ho-sec input[type=time]{width:156px;padding:8px 8px 8px 10px}.ho-sec input[type=checkbox]{padding:0;width:17px!important;height:17px;min-width:0;flex:none;margin:0;accent-color:var(--hi)}
.ho-sec .ho-ck{align-self:end;padding-bottom:10px}
.sv-cat{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--hm);margin:16px 0 6px}.sv-cat:first-child{margin-top:6px}
.ho-sec textarea{width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:9px 10px;border:1px solid var(--hl);border-radius:10px;background:var(--hc);color:var(--hi);resize:vertical}
.ho-lk{background:none;border:0;padding:4px 2px;font-size:12.5px;font-weight:600;color:var(--hi);text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.ho-x{background:none;border:1px solid var(--hl);border-radius:9px;width:30px;height:30px;font-size:15px;line-height:1;color:var(--hm);cursor:pointer}
.ho-cerrado{font-size:13px;color:var(--hm);padding-top:8px}
.ho-g{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 10px}.ho-g label,.ho-f label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--hm);font-weight:600}
.ho-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;margin-bottom:10px}
.ho-ck{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:13.5px!important;color:var(--hi)!important}
.ho-pie{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
.ho-btn{font:inherit;font-size:14px;font-weight:600;padding:10px 16px;border-radius:11px;border:1px solid var(--hi);background:var(--hi);color:#fff;cursor:pointer}
.ho-btn.sec{background:#fff;color:var(--hi);border-color:var(--hl)}.ho-btn:disabled{opacity:.55}
.ho-err{color:#9B2C1F;font-size:13px;min-height:0}.ho-err:empty{display:none}.ho-okm{color:#2F6B3A;font-size:13px;font-weight:600}
.ho-row{display:flex;gap:10px;align-items:center;background:var(--hc);border:1px solid var(--hl);border-radius:12px;padding:10px 12px;margin-bottom:6px}.ho-row .q{flex:1;min-width:0;font-size:14px}.ho-row .q small{display:block;color:var(--hm);font-size:12.5px}
.ho-row button{font:inherit;font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:9px;border:1px solid var(--hl);background:#fff;color:var(--hi);cursor:pointer}
.ho-vac{font-size:13px;color:var(--hm);padding:6px 2px 10px}
.ho-chips{display:flex;gap:6px;flex-wrap:wrap}.ho-chips button{font:inherit;font-size:13px;font-weight:600;padding:7px 11px;border-radius:99px;border:1px solid var(--hl);background:#fff;color:var(--hi);cursor:pointer}.ho-chips button.on{background:var(--hi);color:#fff;border-color:var(--hi)}
.ho-nuevo{border-style:dashed}
.ho-hm-vista{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-top:12px}.ho-hm-vista img{width:220px;border-radius:14px;border:1px solid var(--line,#ddd);box-shadow:0 6px 22px rgba(0,0,0,.08)}.ho-hm-vista>div{flex:1;min-width:200px}.ho-hm-vista a.ho-btn{display:inline-block;text-decoration:none}
.ho-aviso{background:#FBEBC8;color:#6B4A0C;border-radius:12px;padding:10px 12px;font-size:13px;margin:0 0 12px;line-height:1.45}
@media(max-width:600px){.ho-dia{grid-template-columns:1fr;gap:4px}.ho-dia>label{padding-top:2px}.ho-g{grid-template-columns:1fr}.ho-sec input[type=time]{width:136px}}`;

// Corre en el navegador (ES5). Se arma solo: agrega la pestaña y su sección.
function hoJs_() {
  var C = HOC, ES_CL = C.modo === 'clases', S = { v: null, cl: null, abiertos: {} };
  var DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], DC = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  var PER = C.cancha ? { uno: 'cancha', una: 'una cancha', tit: 'Canchas', nuevo: '+ Nueva cancha', el: 'la cancha' } : { uno: 'profesional', una: 'alguien', tit: 'Equipo', nuevo: '+ Sumar a alguien', el: 'la persona' };
  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(b) { b.slug = C.slug; b.k = C.k; return fetch(C.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function plata(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function aviso(t) { if (typeof alertar === 'function') try { alertar(t); return; } catch (e) {} }
  function rangosTxt(rs) { return rs.length ? rs.map(function (r) { return r[0] + ' a ' + (r[1] === '00:00' ? '24:00' : r[1]); }).join(' y ') : 'no atiende'; }

  // ── Pestañas propias (Horarios, y Servicios desde Servicios_Panel.gs) ──
  var tabs = q('.tabs'); if (!tabs) return;
  var cont = ES_CL ? q('.wrap') : q('main'); if (!cont) return;
  var T = window.HOT = window.HOT || { lista: [], ocultos: [], abierta: null };
  // Crea un botón y su sección. alAbrir corre cada vez que se toca.
  window.hoTab = function (nombre, id, alAbrir) {
    var bt = document.createElement('button'); bt.type = 'button'; bt.textContent = nombre;
    if (ES_CL) bt.dataset.t = id; else bt.dataset.tab = id;
    var ref = tabs.querySelector('[data-tab="trabajos"]'); if (ref) tabs.insertBefore(bt, ref); else tabs.appendChild(bt);
    var sec = document.createElement(ES_CL ? 'section' : 'div'); sec.id = id + '-sec'; sec.className = 'ho-sec'; sec.style.display = 'none'; cont.appendChild(sec);
    var t = { bt: bt, sec: sec }; T.lista.push(t);
    t.abrir = function () {
      if (T.abierta === t) { alAbrir(sec); return; }
      qa('button', tabs).forEach(function (x) { x.classList.toggle('on', x === bt); });
      if (T.abierta) { T.abierta.sec.style.display = 'none'; }
      else { T.ocultos = []; Array.prototype.slice.call(cont.children).forEach(function (el) { if (T.lista.some(function (o) { return o.sec === el; }) || el.contains(tabs) || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return; T.ocultos.push([el, el.style.display, el.hidden]); el.style.display = 'none'; }); }
      T.abierta = t; sec.style.display = ''; try { window.scrollTo(0, 0); } catch (e) {}
      alAbrir(sec);
    };
    bt.addEventListener('click', function (e) { e.stopImmediatePropagation(); t.abrir(); });
    if (new RegExp('[#&]' + id.replace(/^ho-?/, '') + '\\b').test(location.hash) || location.hash === '#' + id) setTimeout(t.abrir, 400);
    return t;
  };
  if (!T.escucha) { T.escucha = true;
    // Otra pestaña del panel: se vuelve a como estaba antes y después actúa el panel normal.
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b || !T.abierta || T.lista.some(function (o) { return o.bt === b; })) return;
      T.ocultos.forEach(function (o) { o[0].style.display = o[1]; o[0].hidden = o[2]; }); T.ocultos = []; T.abierta.sec.style.display = 'none'; T.abierta.bt.classList.remove('on'); T.abierta = null;
    }, true); }
  var sec = null;
  window.hoTab('Horarios', 'horarios', function (s) { sec = s; if (ES_CL) cargarClases(); else cargar(); });

  // ── Turnos y canchas ──
  function cargar() {
    if (!S.v) sec.innerHTML = '<div class="ho-vac">Cargando horarios…</div>'; else sec.style.opacity = .6;
    api({ accion: 'panel_ho_ver' }).then(function (r) { sec.style.opacity = 1; if (!r.ok) { sec.innerHTML = '<div class="ho-err">' + esc(r.error) + '</div>'; return; } S.v = r; pintar(); })
      .catch(function () { sec.style.opacity = 1; sec.innerHTML = '<div class="ho-err">No pudimos cargar los horarios. Revisá la conexión.</div>'; });
  }
  function resumen(p) {
    var g = {}; p.dias.forEach(function (rs, i) { var t = rangosTxt(rs); (g[t] = g[t] || []).push(i); });
    return Object.keys(g).filter(function (t) { return t !== 'no atiende'; }).map(function (t) { var ds = g[t];
      var corr = ds.length > 2 && ds[ds.length - 1] - ds[0] === ds.length - 1;
      return (corr ? DC[ds[0]] + ' a ' + DC[ds[ds.length - 1]] : ds.map(function (d) { return DC[d]; }).join(', ')) + ' ' + t; }).join(' · ') || 'Sin horarios cargados';
  }
  function pintar() {
    var V = S.v, h = '';
    h += '<h2>' + PER.tit + ' y horarios <button class="ho-btn sec" type="button" id="ho-nuevo">' + PER.nuevo + '</button></h2>';
    h += '<p class="ho-ay">' + (C.cancha ? 'Cuándo se puede reservar cada cancha.' : 'Qué días y en qué horario atiende cada uno.') + ' La página y el bot ofrecen turnos solo dentro de estos horarios. Si un día tiene corte (por ejemplo al mediodía), sumá un segundo horario.</p>';
    h += '<div id="ho-lista">' + (V.profes.length ? '' : '<div class="ho-vac">Todavía no hay ' + (C.cancha ? 'canchas' : 'nadie') + ' cargado.</div>') + V.profes.map(function (p, i) { return tarjeta(p, i); }).join('') + '</div>';
    h += '<h2>Días especiales <button class="ho-btn sec" type="button" id="ho-esp-n">+ Agregar</button></h2><p class="ho-ay">Feriados, vacaciones o un rato bloqueado. Esos días no se ofrecen turnos.</p>' + (S.nota ? '<div class="ho-aviso">' + esc(S.nota) + '</div>' : '') + '<div id="ho-esp-f"></div>'; S.nota = '';
    h += V.especiales.length ? V.especiales.map(function (x, i) { return '<div class="ho-row"><div class="q"><b>' + esc(x.etiqueta) + '</b> · ' + esc(x.p === 'Todos' ? (C.cancha ? 'Todo el complejo' : 'Todo el local') : x.p) +
      '<small>' + (x.desde || x.hasta ? esc((x.desde || '00:00') + ' a ' + (x.hasta || '24:00')) : 'Todo el día') + (x.motivo ? ' · ' + esc(x.motivo) : '') + '</small></div><button type="button" data-esp-b="' + i + '">Quitar</button></div>'; }).join('') : '<div class="ho-vac">No hay días especiales próximos.</div>';
    var R = V.reglas;
    function hoIntervaloUi_(v) {
      var ops = [[15, '15 min'], [20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '1 hora'], [90, '1 h 30 min'], [120, '2 horas'], [150, '2 h 30 min'], [180, '3 horas'], [240, '4 horas'], [300, '5 horas'], [360, '6 horas']];
      var esta = ops.some(function (o) { return o[0] === v; });
      return '<label>Cada cuánto se ofrecen turnos<select id="ho-r-int-sel">' + ops.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
        '<option value="otro"' + (esta ? '' : ' selected') + '>Otro (en minutos)…</option></select>' +
        '<input type="number" min="5" max="480" step="5" id="ho-r-turno_intervalo_min" value="' + v + '" placeholder="Minutos, ej. 100"' + (esta ? ' hidden' : '') + ' style="margin-top:6px"></label>';
    }
    h += '<h2>Reglas de los turnos</h2><p class="ho-ay">Cómo se ofrecen los horarios en la página y en el bot.</p><div class="ho-card"><div style="padding:14px"><div class="ho-f">' +
      num('turno_anticipacion_horas', 'Anticipación mínima (horas)', R.turno_anticipacion_horas) + num('turno_dias_adelante', 'Se puede reservar hasta (días)', R.turno_dias_adelante) +
      hoIntervaloUi_(+R.turno_intervalo_min || 30) +
      num('turno_cancelar_horas', 'Cancelar sin costo hasta (horas antes)', R.turno_cancelar_horas) +
      (C.cancha ? '<label>Precio de noche desde<input type="time" id="ho-r-hora_noche" value="' + esc(R.hora_noche || '18:00') + '"></label>' : '') +
      '</div><div class="ho-pie"><button class="ho-btn" type="button" id="ho-r-ok">Guardar reglas</button><span class="ho-err" id="ho-r-err"></span></div></div></div>';
    h += '<h2>Calendario para historias</h2><p class="ho-ay">Una imagen del mes con tus horarios y los ocupados tachados, lista para subir a tus historias de Instagram. Se arma con los turnos de ese momento: volvé a crearla cuando quieras actualizarla.</p>' +
      '<div class="ho-card"><div style="padding:14px"><div class="ho-f"><label>Mes<select id="ho-hm-mes">' + [0, 1, 2].map(function (i) { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + i);
        return '<option value="' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '">' + HM_MESES[d.getMonth()] + ' ' + d.getFullYear() + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="ho-pie"><button class="ho-btn" type="button" id="ho-hm-ok">Crear imagen</button><span class="ho-err" id="ho-hm-err"></span></div><div id="ho-hm-out"></div></div></div>';
    sec.innerHTML = h;
    (function () { var s = q('#ho-r-int-sel'), i = q('#ho-r-turno_intervalo_min'); if (!s || !i) return;
      s.onchange = function () { if (s.value === 'otro') { i.hidden = false; i.focus(); } else { i.hidden = true; i.value = s.value; } }; })();
    q('#ho-hm-ok').onclick = crearHistoria;
    q('#ho-nuevo').onclick = function () { var n = { nuevo: true, fila: 0, nombre: '', esp: '', activo: true, com: V.conCom ? '' : null, dep: '', dias: [[], [], [], [], [], [], []] };
      var d = document.createElement('div'); d.innerHTML = tarjeta(n, -1); var el = d.firstChild; q('#ho-lista').insertBefore(el, q('#ho-lista').firstChild); ligar(el, n); el.classList.add('ab'); var i = q('input[data-k="nombre"]', el); if (i) i.focus(); this.disabled = true; };
    qa('.ho-card[data-i]', sec).forEach(function (el) { ligar(el, V.profes[+el.dataset.i]); if (S.abiertos[V.profes[+el.dataset.i].nombre]) el.classList.add('ab'); });
    qa('[data-esp-b]', sec).forEach(function (b) { b.onclick = function () { borrarEsp(b, V.especiales[+b.dataset.espB]); }; });
    q('#ho-esp-n').onclick = formEsp;
    q('#ho-r-ok').onclick = guardarReglas;
  }
  function num(id, t, v) { return '<label>' + esc(t) + '<input type="number" inputmode="numeric" min="0" id="ho-r-' + id + '" value="' + esc(v) + '"></label>'; }
  function tarjeta(p, i) {
    var dias = DIAS.map(function (d, j) { var rs = p.dias[j] || [];
      return '<div class="ho-dia" data-d="' + j + '"><label><input type="checkbox"' + (rs.length ? ' checked' : '') + '> ' + d + '</label><div class="ho-rgs">' +
        (rs.length ? rs.map(rango).join('') + '<div><button type="button" class="ho-lk" data-mas>+ Sumar otro horario</button></div>' : '<div class="ho-cerrado">No atiende</div>') + '</div></div>'; }).join('');
    var extra = '<div class="ho-g">' + (p.nuevo ? '<label>Nombre<input data-k="nombre" maxlength="40" placeholder="' + (C.cancha ? 'Ej.: Cancha 4' : 'Ej.: Sofi') + '"></label>' : '') +
      (C.cancha ? (S.v.conDep || p.nuevo ? '<label>Deporte<input data-k="dep" maxlength="30" value="' + esc(p.dep) + '" placeholder="Ej.: Fútbol 5, Pádel"></label>' : '') :
        '<label>Especialidad<input data-k="esp" maxlength="60" value="' + esc(p.esp) + '" placeholder="Ej.: Corte y color"></label>') +
      (!C.cancha ? '<label>Mail de Google (opcional)<input data-k="mail" type="email" maxlength="80" autocomplete="off" value="' + esc(p.mail || '') + '" placeholder="Para ver sus turnos en su Google Calendar"></label>' : '') +
      (!C.cancha && p.com !== null ? '<label>Comisión %<input data-k="com" type="number" min="0" max="100" inputmode="decimal" value="' + esc(p.com === '' ? '' : p.com) + '" placeholder="Ej.: 40"></label>' : '') +
      '<label class="ho-ck"><input type="checkbox" data-k="activo"' + (p.activo ? ' checked' : '') + '> Activo (se pueden sacar turnos)</label></div>';
    return '<div class="ho-card' + (p.nuevo ? ' ho-nuevo' : '') + '"' + (i >= 0 ? ' data-i="' + i + '"' : '') + '><div class="ho-cab"><div class="q"><b>' + (p.nuevo ? (C.cancha ? 'Cancha nueva' : 'Persona nueva') : esc(p.nombre)) +
      '</b>' + (p.nuevo ? '' : (!p.activo ? '<span class="ho-tag">Inactivo</span>' : '') + '<small>' + esc(resumen(p)) + '</small>') + '</div><span class="fl">›</span></div>' +
      '<div class="ho-body">' + (p.raro && p.raro.length ? '<div class="ho-aviso">En la planilla, ' + esc(p.raro.join(', ')) + ' tiene un horario que no se entiende. Cargalo de nuevo acá.</div>' : '') + extra + dias +
      '<div class="ho-pie"><button class="ho-btn" type="button" data-ok>Guardar</button>' + (p.nuevo ? '<button class="ho-btn sec" type="button" data-cancel>Cancelar</button>' : '<button class="ho-btn sec" type="button" data-copiar>Copiar el lunes a todos los días con horario</button>') +
      '<span class="ho-err"></span></div></div></div>';
  }
  function rango(r) { return '<div class="ho-rg"><input type="time" step="900" value="' + esc(r[0]) + '"> a <input type="time" step="900" value="' + esc(r[1]) + '"><button type="button" class="ho-x" title="Quitar" data-quitar>×</button></div>'; }
  function ligar(el, p) {
    q('.ho-cab', el).onclick = function () { el.classList.toggle('ab'); if (!p.nuevo) S.abiertos[p.nombre] = el.classList.contains('ab'); };
    qa('.ho-dia', el).forEach(function (d) { ligarDia(d); });
    var cp = q('[data-copiar]', el); if (cp) cp.onclick = function () { var lun = leerDia(q('.ho-dia[data-d="0"]', el));
      if (!lun.length) { q('.ho-err', el).textContent = 'Primero cargá el lunes.'; return; }
      qa('.ho-dia', el).forEach(function (d) { if (d.dataset.d !== '0' && q('label input', d).checked) ponerDia(d, lun); }); q('.ho-err', el).textContent = ''; };
    var ca = q('[data-cancel]', el); if (ca) ca.onclick = function () { el.remove(); q('#ho-nuevo').disabled = false; };
    q('[data-ok]', el).onclick = function () { guardarProfe(el, p, this); };
  }
  function ligarDia(d) {
    var ck = q('label input', d), box = q('.ho-rgs', d);
    ck.onchange = function () { if (ck.checked) ponerDia(d, [['10:00', '19:00']]); else box.innerHTML = '<div class="ho-cerrado">No atiende</div>'; };
    qa('[data-quitar]', d).forEach(function (b) { b.onclick = function () { b.parentNode.remove(); if (!qa('.ho-rg', d).length) { ck.checked = false; box.innerHTML = '<div class="ho-cerrado">No atiende</div>'; } }; });
    var m = q('[data-mas]', d); if (m) m.onclick = function () { var rs = leerDia(d), ult = rs[rs.length - 1]; var a = ult ? ult[1] : '16:00', hh = Math.min(+a.split(':')[0] + 1, 23);
      rs.push([('0' + hh).slice(-2) + ':00', ('0' + Math.min(hh + 4, 23)).slice(-2) + ':00']); ponerDia(d, rs); };
  }
  function leerDia(d) { return qa('.ho-rg', d).map(function (r) { var t = qa('input', r); return [t[0].value, t[1].value]; }); }
  function ponerDia(d, rs) { q('label input', d).checked = true; q('.ho-rgs', d).innerHTML = rs.map(rango).join('') + '<div><button type="button" class="ho-lk" data-mas>+ Sumar otro horario</button></div>'; ligarDia(d); }
  function guardarProfe(el, p, b) {
    var err = q('.ho-err', el), v = function (k) { var i = q('[data-k="' + k + '"]', el); return i ? (i.type === 'checkbox' ? i.checked : i.value) : undefined; };
    var dias = qa('.ho-dia', el).map(function (d) { return q('label input', d).checked ? leerDia(d) : []; });
    var nombre = p.nuevo ? String(v('nombre') || '').trim() : p.nombre;
    if (!nombre) { err.textContent = 'Poné el nombre.'; return; }
    var mail = v('mail'); if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(mail).trim())) { err.textContent = 'Revisá el mail.'; return; }
    b.disabled = true; err.textContent = '';
    api({ accion: 'panel_ho_profe', fila: p.fila || '', original: p.nombre, nombre: nombre, esp: v('esp'), com: v('com'), dep: v('dep'), mail: mail, activo: v('activo'), dias: dias }).then(function (r) {
      b.disabled = false; if (!r.ok) { err.textContent = r.error; return; }
      S.abiertos[nombre] = false; aviso(mail && String(mail).trim().toLowerCase() !== String(p.mail || '').toLowerCase() ? 'Guardado. En unos minutos le llega el mail de Google con sus turnos' : 'Horario guardado'); cargar(); if (typeof cargar0 === 'function') cargar0();
    }).catch(function () { b.disabled = false; err.textContent = 'Sin conexión. Probá de nuevo.'; });
  }
  var cargar0 = typeof window.cargar === 'function' ? window.cargar : null;
  function formEsp() {
    var V = S.v, hoy = V.hoy, f = q('#ho-esp-f');
    f.innerHTML = '<div class="ho-card"><div style="padding:14px"><div class="ho-f"><label>Desde el día<input type="date" id="ho-e-f" min="' + hoy + '" value="' + hoy + '"></label><label>Hasta el día<input type="date" id="ho-e-h" min="' + hoy + '"></label>' +
      '<label>Quién<select id="ho-e-p"><option value="Todos">' + (C.cancha ? 'Todo el complejo' : 'Todo el local') + '</option>' + V.profes.map(function (p) { return '<option>' + esc(p.nombre) + '</option>'; }).join('') + '</select></label>' +
      '<label>Motivo<input id="ho-e-m" maxlength="80" placeholder="Ej.: Feriado, vacaciones, capacitación"></label></div>' +
      '<label class="ho-ck" style="margin-bottom:8px"><input type="checkbox" id="ho-e-todo" checked> Todo el día</label><div class="ho-f" id="ho-e-hs" style="display:none"><label>Desde la hora<input type="time" step="900" id="ho-e-a" value="13:00"></label><label>Hasta la hora<input type="time" step="900" id="ho-e-z" value="15:00"></label></div>' +
      '<div class="ho-pie"><button class="ho-btn" type="button" id="ho-e-ok">Guardar</button><button class="ho-btn sec" type="button" id="ho-e-no">Cancelar</button><span class="ho-err" id="ho-e-err"></span></div></div></div>';
    q('#ho-e-todo').onchange = function () { q('#ho-e-hs').style.display = this.checked ? 'none' : ''; };
    q('#ho-e-no').onclick = function () { f.innerHTML = ''; };
    q('#ho-e-ok').onclick = function () { var b = this, todo = q('#ho-e-todo').checked; b.disabled = true; q('#ho-e-err').textContent = '';
      api({ accion: 'panel_ho_especial', fecha: q('#ho-e-f').value, hasta_fecha: q('#ho-e-h').value, p: q('#ho-e-p').value, motivo: q('#ho-e-m').value, todo: todo, desde: q('#ho-e-a').value, hasta: q('#ho-e-z').value }).then(function (r) {
        b.disabled = false; if (!r.ok) { q('#ho-e-err').textContent = r.error; return; }
        S.nota = r.choques ? 'Ojo: ya había ' + r.choques + ' turno(s) en ese rango. No se cancelan solos: avisales o cancelalos desde la agenda.' : '';
        aviso('Día especial guardado');
        cargar(); if (cargar0) cargar0();
      }).catch(function () { b.disabled = false; q('#ho-e-err').textContent = 'Sin conexión.'; }); };
  }
  function borrarEsp(b, x) {
    if (b.dataset.seg !== '1') { b.dataset.seg = '1'; b.textContent = '¿Seguro?'; setTimeout(function () { if (b.dataset.seg === '1') { b.dataset.seg = ''; b.textContent = 'Quitar'; } }, 4000); return; }
    b.disabled = true; api({ accion: 'panel_ho_especial_borrar', fila: x.fila, iso: x.iso, motivo: x.motivo }).then(function (r) { if (!r.ok) { b.disabled = false; b.textContent = 'Quitar'; aviso(r.error); return; } cargar(); if (cargar0) cargar0(); })
      .catch(function () { b.disabled = false; });
  }
  // ── Calendario del mes para historias (imagen 1080×1920 con los colores y letras del local) ──
  var HM_MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  function crearHistoria() {
    var b = this, mes = q('#ho-hm-mes').value, out = q('#ho-hm-out'); b.disabled = true; q('#ho-hm-err').textContent = 'Armando…';
    api({ accion: 'panel_ho_mes', mes: mes }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'No se pudo');
      return dibujarHistoria(r).then(function (cv) {
        cv.toBlob(function (blob) {
          b.disabled = false; q('#ho-hm-err').textContent = '';
          var url = URL.createObjectURL(blob), nombre = 'calendario-' + HM_MESES[+mes.slice(5) - 1].toLowerCase() + '-' + mes.slice(0, 4) + '.png';
          var file = null; try { file = new File([blob], nombre, { type: 'image/png' }); } catch (e) {}
          var comp = file && navigator.canShare && navigator.canShare({ files: [file] });
          out.innerHTML = '<div class="ho-hm-vista"><img alt="Calendario del mes" src="' + url + '"><div><a class="ho-btn" href="' + url + '" download="' + nombre + '">Descargar imagen</a>' +
            (comp ? ' <button class="ho-btn sec" type="button" id="ho-hm-comp">Compartir / Guardar en fotos</button>' : '') +
            '<p class="ho-ay" style="margin-top:10px">En el celular: tocá Compartir y elegí Instagram o "Guardar imagen". Si tu horario cambia, creala de nuevo.</p></div></div>';
          if (comp) q('#ho-hm-comp').onclick = function () { navigator.share({ files: [file] }).catch(function () {}); };
        }, 'image/png');
      });
    }).catch(function (e) { b.disabled = false; q('#ho-hm-err').textContent = (e && e.message) || 'Sin conexión.'; });
  }
  function dibujarHistoria(r) {
    var cs = getComputedStyle(document.documentElement), cb = getComputedStyle(document.body);
    function v(n, d) { return (cs.getPropertyValue(n) || cb.getPropertyValue(n) || '').trim() || d; }
    var acc = v('--acc', v('--hi', '#9C7A55')), onacc = v('--onacc', '#fff'), bg = v('--bg', '#F3EEE8'), card = v('--card', '#fff'), ink = v('--ink', '#2B2522'), mut = v('--mut', '#8A817A'), line = v('--line', '#DDD5CC');
    var tf = v('--tf', 'Georgia, serif'), bf = v('--bf', 'system-ui, sans-serif');
    var listo = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('600 60px ' + tf), document.fonts.load('500 30px ' + bf)]).catch(function () {}) : Promise.resolve();
    return listo.then(function () {
      var W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var c = cv.getContext('2d');
      function rr(x, y, w, h, rad) { c.beginPath(); c.moveTo(x + rad, y); c.arcTo(x + w, y, x + w, y + h, rad); c.arcTo(x + w, y + h, x, y + h, rad); c.arcTo(x, y + h, x, y, rad); c.arcTo(x, y, x + w, y, rad); c.closePath(); }
      function esp(t, x, y, ls) { if ('letterSpacing' in c) { c.letterSpacing = ls + 'px'; c.fillText(t, x, y); c.letterSpacing = '0px'; } else c.fillText(t, x, y); }
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      c.fillStyle = card; rr(54, 120, W - 108, H - 240, 44); c.fill();
      c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.font = '600 92px ' + tf; esp((HM_MESES[+r.mes.slice(5) - 1] + ' ' + r.mes.slice(0, 4)).toUpperCase(), W / 2, 300, 2);
      c.fillStyle = mut; c.font = '500 30px ' + bf; esp('TURNOS DISPONIBLES', W / 2, 356, 6);
      var x0 = 96, gw = W - 192, cw = gw / 7, y0 = 410, hh = 84, pie = 1660;
      c.fillStyle = acc; c.fillRect(x0, y0, gw, hh);
      c.fillStyle = onacc; c.font = '600 34px ' + bf; c.textBaseline = 'middle';
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(function (l, i) { c.fillText(l, x0 + cw * i + cw / 2, y0 + hh / 2 + 2); });
      var off = r.dias.length ? r.dias[0].u : 0, semanas = Math.ceil((off + r.dias.length) / 7), ch = (pie - y0 - hh) / semanas;
      var max = r.dias.reduce(function (a, d) { return Math.max(a, d.s.length); }, 0), muchos = max > 10;
      var fs = Math.min(34, (ch - 62) / Math.max(max, 1) * 0.86, cw / 3.7), lh = Math.min(fs * 1.18, (ch - 62) / Math.max(max, 1));
      for (var k = 0; k < semanas * 7; k++) {
        var cx = x0 + (k % 7) * cw, cy = y0 + hh + Math.floor(k / 7) * ch, d = r.dias[k - off];
        c.strokeStyle = line; c.lineWidth = 2; c.strokeRect(cx, cy, cw, ch);
        if (!d) continue;
        c.fillStyle = mut; c.font = '500 40px ' + tf; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText(String(d.d), cx + cw - 12, cy + 10);
        if (!d.s.length) continue;
        var libres = d.s.filter(function (x) { return x[1]; }).length;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        if (muchos) {
          c.fillStyle = libres ? ink : mut; c.font = '600 34px ' + bf; c.fillText(libres ? String(libres) : '—', cx + cw / 2, cy + ch / 2 + 6);
          c.font = '500 20px ' + bf; c.fillText(libres === 1 ? 'libre' : 'libres', cx + cw / 2, cy + ch / 2 + 38);
        } else {
          var top = cy + 62 + Math.max(0, (ch - 62 - lh * d.s.length) / 2 - 6);
          d.s.forEach(function (x, j) {
            var ty = top + lh * j + lh / 2; c.font = '500 ' + fs + 'px ' + bf; c.fillStyle = x[1] ? ink : mut; c.fillText(x[0], cx + cw / 2, ty);
            if (!x[1]) { var tw = c.measureText(x[0]).width; c.strokeStyle = acc; c.lineWidth = Math.max(2, fs / 11); c.beginPath(); c.moveTo(cx + cw / 2 - tw / 2 - 4, ty); c.lineTo(cx + cw / 2 + tw / 2 + 4, ty); c.stroke(); }
          });
        }
        if (!libres) { c.strokeStyle = acc; c.lineWidth = 5; c.beginPath(); c.moveTo(cx + 16, cy + 16); c.lineTo(cx + cw - 16, cy + ch - 16); c.moveTo(cx + cw - 16, cy + 16); c.lineTo(cx + 16, cy + ch - 16); c.stroke(); }
      }
      c.fillStyle = mut; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '500 34px ' + bf;
      esp(r.ig ? '@' + r.ig : (r.nombre || '').toLowerCase(), W / 2, 1738, 6);
      return cv;
    });
  }
  function guardarReglas() {
    var b = this, o = { accion: 'panel_ho_reglas' }; ['turno_anticipacion_horas', 'turno_dias_adelante', 'turno_intervalo_min', 'turno_cancelar_horas', 'hora_noche'].forEach(function (k) { var i = q('#ho-r-' + k); if (i) o[k] = i.value; });
    b.disabled = true; q('#ho-r-err').textContent = '';
    api(o).then(function (r) { b.disabled = false; if (!r.ok) { q('#ho-r-err').textContent = r.error; return; } aviso('Reglas guardadas'); q('#ho-r-err').innerHTML = '<span class="ho-okm">Guardado</span>'; })
      .catch(function () { b.disabled = false; q('#ho-r-err').textContent = 'Sin conexión.'; });
  }

  // ── Clases ──
  function cargarClases() {
    if (!S.cl) sec.innerHTML = '<div class="ho-vac">Cargando la grilla…</div>'; else sec.style.opacity = .6;
    api({ accion: 'panel_ho_clases' }).then(function (r) { sec.style.opacity = 1; if (!r.ok) { sec.innerHTML = '<div class="ho-err">' + esc(r.error) + '</div>'; return; } S.cl = r; pintarClases(); })
      .catch(function () { sec.style.opacity = 1; sec.innerHTML = '<div class="ho-err">No pudimos cargar la grilla. Revisá la conexión.</div>'; });
  }
  function pintarClases() {
    var V = S.cl, R = V.reglas, h = '<h2>Grilla de la semana <button class="ho-btn sec" type="button" id="ho-c-n">+ Nueva clase</button></h2><p class="ho-ay">Las clases fijas de cada semana. Lo que cambies acá se ve enseguida en la página de reservas y en el bot.</p><div id="ho-c-l">';
    h += V.clases.length ? '' : '<div class="ho-vac">Todavía no hay clases.</div>';
    h += V.clases.map(function (c, i) { return '<div class="ho-card" data-c="' + i + '"><div class="ho-cab"><div class="q"><b>' + esc(c.hora) + ' · ' + esc(c.clase) + '</b>' + (!c.activa ? '<span class="ho-tag">Pausada</span>' : '') +
      '<small>' + esc(c.dias.map(function (d) { return DC[d - 1]; }).join(', ') || c.diaTxt) + ' · ' + c.dur + ' min · cupo ' + c.cupo + (c.profe ? ' · ' + esc(c.profe) : '') + (c.precio ? ' · ' + plata(c.precio) : '') + '</small></div><span class="fl">›</span></div><div class="ho-body"></div></div>'; }).join('');
    h += '</div><h2>Reglas de las clases</h2><div class="ho-card"><div style="padding:14px"><div class="ho-f">' +
      num('clases_dias_adelante', 'Se ve hasta (días adelante, 7 a 28)', R.clases_dias_adelante) + num('clases_cancelar_horas', 'Cancelar sin perder la clase hasta (horas antes)', R.clases_cancelar_horas) +
      num('clases_max_proximas', 'Máximo de clases reservadas a la vez', R.clases_max_proximas) + '</div><div class="ho-pie"><button class="ho-btn" type="button" id="ho-rc-ok">Guardar reglas</button><span class="ho-err" id="ho-rc-err"></span></div></div></div>';
    sec.innerHTML = h;
    qa('.ho-card[data-c]', sec).forEach(function (el) { var c = V.clases[+el.dataset.c]; q('.ho-cab', el).onclick = function () { if (!el.classList.contains('ab') && !q('.ho-body', el).innerHTML) formClase(el, c); el.classList.toggle('ab'); }; });
    q('#ho-c-n').onclick = function () { var d = document.createElement('div'); d.className = 'ho-card ho-nuevo ab'; d.innerHTML = '<div class="ho-cab"><div class="q"><b>Clase nueva</b></div></div><div class="ho-body"></div>';
      q('#ho-c-l').insertBefore(d, q('#ho-c-l').firstChild); formClase(d, { nuevo: true, clase: '', dias: [], hora: '18:00', dur: 60, profe: '', cupo: 10, sala: '', nivel: '', precio: '', desc: '', activa: true }); this.disabled = true; };
    q('#ho-rc-ok').onclick = function () { var b = this, o = { accion: 'panel_ho_reglas_cl' }; ['clases_dias_adelante', 'clases_cancelar_horas', 'clases_max_proximas'].forEach(function (k) { o[k] = q('#ho-r-' + k).value; });
      b.disabled = true; api(o).then(function (r) { b.disabled = false; q('#ho-rc-err').innerHTML = r.ok ? '<span class="ho-okm">Guardado</span>' : esc(r.error); }).catch(function () { b.disabled = false; q('#ho-rc-err').textContent = 'Sin conexión.'; }); };
  }
  function formClase(el, c) {
    var bd = q('.ho-body', el), sel = c.dias.slice();
    bd.innerHTML = '<div class="ho-f"><label>Clase<input data-k="clase" maxlength="60" value="' + esc(c.clase) + '" placeholder="Ej.: Yoga suave"></label><label>Hora<input type="time" step="300" data-k="hora" value="' + esc(c.hora) + '"></label>' +
      '<label>Duración (min)<input type="number" min="10" max="600" data-k="dur" value="' + esc(c.dur) + '"></label><label>Cupo<input type="number" min="1" max="500" data-k="cupo" value="' + esc(c.cupo) + '"></label>' +
      '<label>Profe<input data-k="profe" maxlength="40" list="ho-profes" value="' + esc(c.profe) + '"></label><label>Precio de la clase suelta<input type="number" min="0" data-k="precio" value="' + esc(c.precio || '') + '" placeholder="Opcional"></label>' +
      '<label>Sala<input data-k="sala" maxlength="40" value="' + esc(c.sala) + '" placeholder="Opcional"></label><label>Nivel<input data-k="nivel" maxlength="40" value="' + esc(c.nivel) + '" placeholder="Opcional"></label></div>' +
      '<datalist id="ho-profes">' + S.cl.profes.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') + '</datalist>' +
      '<div style="margin-bottom:10px"><div style="font-size:12.5px;color:var(--hm);font-weight:600;margin-bottom:6px">Días</div><div class="ho-chips">' + DC.map(function (d, i) { return '<button type="button" data-dd="' + (i + 1) + '"' + (sel.indexOf(i + 1) >= 0 ? ' class="on"' : '') + '>' + d + '</button>'; }).join('') + '</div></div>' +
      '<label style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--hm);font-weight:600;margin-bottom:10px">Descripción<textarea data-k="desc" rows="2" maxlength="300">' + esc(c.desc) + '</textarea></label>' +
      '<label class="ho-ck"><input type="checkbox" data-k="activa"' + (c.activa ? ' checked' : '') + '> Activa (se ve en la página)</label>' +
      '<div class="ho-pie"><button class="ho-btn" type="button" data-ok>Guardar</button>' + (c.nuevo ? '<button class="ho-btn sec" type="button" data-cancel>Cancelar</button>' : '<button class="ho-btn sec" type="button" data-borrar>Borrar clase</button>') + '<span class="ho-err"></span></div>';
    qa('[data-dd]', bd).forEach(function (b) { b.onclick = function () { var n = +b.dataset.dd, i = sel.indexOf(n); if (i >= 0) sel.splice(i, 1); else sel.push(n); b.classList.toggle('on', i < 0); }; });
    var err = q('.ho-err', bd), v = function (k) { var i = q('[data-k="' + k + '"]', bd); return i.type === 'checkbox' ? i.checked : i.value; };
    var guardar = function (b, igual) { b.disabled = true; err.textContent = '';
      api({ accion: 'panel_ho_clase', fila: c.fila || '', original: c.clase, igual: !!igual, clase: v('clase'), dias: sel, hora: v('hora'), dur: v('dur'), cupo: v('cupo'), profe: v('profe'), precio: v('precio'), sala: v('sala'), nivel: v('nivel'), desc: v('desc'), activa: v('activa') }).then(function (r) {
        b.disabled = false;
        if (!r.ok) { err.textContent = r.error; if (r.confirmar) { b.textContent = 'Guardar igual'; b.onclick = function () { guardar(b, true); }; } return; }
        aviso('Clase guardada'); cargarClases();
      }).catch(function () { b.disabled = false; err.textContent = 'Sin conexión.'; }); };
    q('[data-ok]', bd).onclick = function () { guardar(this, false); };
    var ca = q('[data-cancel]', bd); if (ca) ca.onclick = function () { el.remove(); q('#ho-c-n').disabled = false; };
    var bo = q('[data-borrar]', bd); if (bo) bo.onclick = function () { var b = this;
      if (b.dataset.seg !== '1') { b.dataset.seg = '1'; b.textContent = '¿Borrar seguro?'; setTimeout(function () { if (b.dataset.seg === '1') { b.dataset.seg = ''; b.textContent = 'Borrar clase'; } }, 4000); return; }
      b.disabled = true; api({ accion: 'panel_ho_clase_borrar', fila: c.fila, original: c.clase }).then(function (r) { b.disabled = false; b.dataset.seg = ''; b.textContent = 'Borrar clase'; if (!r.ok) { err.textContent = r.error; return; } cargarClases(); })
        .catch(function () { b.disabled = false; err.textContent = 'Sin conexión.'; }); };
  }
}
