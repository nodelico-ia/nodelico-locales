// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Clases y bienestar (yoga, pilates, gimnasio, danza, idiomas, cerámica, masajes)
// Va sobre la planilla de turnos: suma las pestañas Clases, Inscripciones y Alumnos.
// · Página del alumno: cuenta simple (WhatsApp + PIN de 4 números), grilla de la semana con cupos,
//   reservar, lista de espera, mis clases (próximas e historial) y clases del pack (créditos).
// · Panel de empleados (vista=salon): clases del día con la lista de anotados, presente/faltó,
//   anotar a alguien, suspender una clase, alumnos y carga de packs.
// · Sesiones individuales (masajes, clases particulares): usan la agenda de turnos de siempre (?vista=turnos).
// Lo llama tuManejar_ (Turnos_Local.gs) antes que nada. Datos personales: mínimos, con consentimiento y baja (Ley 25.326).
// ════════════════════════════════════════════════════════════════════════════
const CL_TIPO_RE = /clase|yoga|pilates|gimnasio|\bgym\b|crossfit|funcional|danza|baile|idioma|ingl[eé]s|cer[aá]mica|\btaller|m[uú]sica|nataci[oó]n|entrenamiento|meditaci|masaj|terap|kinesio|reflexolog|reiki|bienestar|hol[ií]stic/i;
const CL_INS_COLS = ['ID', 'Fecha', 'Hora', 'Clase', 'Profesor/a', 'Nombre', 'WhatsApp', 'Estado', 'Usó crédito', 'Creada', 'Origen', 'Notas'];
const CL_ALU_COLS = ['WhatsApp', 'Nombre', 'Email', 'Alta', 'Plan', 'Clases del pack', 'Clases restantes', 'Vence', 'Estado', 'Consentimiento', 'PIN', 'Notas'];
const CL_CFG = [
  ['', 'Clases', '', ''],
  ['clases_acceso', 'Quién puede anotarse', 'Abierta', 'Abierta: cualquiera con el link. Con código: solo quien tenga el link con código o lo escriba.', ['Abierta', 'Con código']],
  ['clases_codigo', 'Código para alumnos', '', 'Va en el link que mandás a tus alumnos. Si lo cambiás, el link viejo deja de servir para cuentas nuevas.'],
  ['clases_dias_adelante', 'Se ve hasta cuántos días adelante', 14, 'Entre 7 y 28.'],
  ['clases_cancelar_horas', 'Cancelar sin perder la clase hasta (horas antes)', 6, 'Después de eso se puede liberar el lugar, pero la clase del pack no vuelve.'],
  ['clases_requiere_pack', 'Hace falta tener clases del pack para anotarse', 'No', 'Sí: sin clases disponibles no se puede reservar. No: se abona en el estudio.', ['Sí', 'No']],
  ['clases_max_proximas', 'Máximo de clases reservadas a la vez por alumno', 8, ''],
  ['clases_mensaje', 'Mensaje al reservar', 'Te esperamos. Llegá 10 minutos antes.', 'Lo ve el alumno al confirmar.']
];

// ── ¿Este local tiene clases? ──
function clClases_(ss) {
  return nlLeer_(ss, 'Clases').filter(r => r.Clase && (r.Activa === '' || r.Activa === undefined || tuSi_(r.Activa))).map(r => {
    const min = tuMin_(r.Hora);
    return { clase: String(r.Clase).trim(), dias: clDias_(r['Día']), min, hora: min >= 0 ? tuHora_(min) : '', dur: tuNum_(r['Duración (min)']) || 60,
      profe: String(r['Profesor/a'] || '').trim(), cupo: Math.max(tuNum_(r.Cupo) || 1, 1), sala: String(r.Sala || '').trim(), nivel: String(r.Nivel || '').trim(),
      precio: tuNum_(r.Precio), desc: String(r['Descripción'] || '').trim() };
  }).filter(c => c.dias.length && c.min >= 0);
}
// "Lunes y miércoles", "lun, mié, vie", "Lunes a viernes" → [1,3,5]
function clDias_(txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const mapa = { lu: 1, ma: 2, mi: 3, ju: 4, vi: 5, sa: 6, do: 7 }, out = [];
  const m = t.match(/\b(lu|ma|mi|ju|vi|sa|do)[a-z]*/g) || [];
  const ns = m.map(x => mapa[x.slice(0, 2)]).filter(Boolean);
  if (ns.length === 2 && /\b(lu|ma|mi|ju|vi|sa|do)[a-z]*\s+(a|al|hasta)\s+(lu|ma|mi|ju|vi|sa|do)/.test(t)) { for (let d = ns[0]; d <= ns[1]; d++) out.push(d); return out; }
  ns.forEach(n => { if (out.indexOf(n) < 0) out.push(n); });
  if (/todos los dias|todos/.test(t) && !out.length) return [1, 2, 3, 4, 5, 6, 7];
  return out.sort();
}
function clCfg_(D, k, def) { const v = D.cfg[k]; return v === undefined || v === '' ? def : v; }
function clDiasAdelante_(D) { return Math.min(Math.max(tuNum_(clCfg_(D, 'clases_dias_adelante', 14)) || 14, 7), 28); }
function clKey_(iso, hora, clase) { return iso + '|' + hora + '|' + clase; }

// Cada clase de la semana en fechas concretas, con suspensiones (Fechas_Especiales: Profesional = Todos, la clase o el/la profe).
function clOcurrencias_(ss, CL, desde, dias) {
  const fin = tuSumarDias_(desde, dias - 1), O = tuOcupado_(ss, desde, fin), out = [];
  for (let i = 0; i < dias; i++) {
    const iso = tuSumarDias_(desde, i), u = tuDiaSemana_(iso);
    CL.forEach(c => {
      if (c.dias.indexOf(u) < 0) return;
      const b = O.bloq.find(x => x.iso === iso && (x.p === 'Todos' || x.p === c.clase || (c.profe && x.p === c.profe)) && c.min < x.b && c.min + c.dur > x.a);
      out.push(Object.assign({}, c, { iso, k: clKey_(iso, c.hora, c.clase), fin: tuHora_(c.min + c.dur), susp: b ? (String(b.motivo || '').replace(/^Clase suspendida:?\s*/i, '') || 'Suspendida') : '' }));
    });
  }
  return out.sort((a, b) => a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : a.min - b.min);
}
function clInscripciones_(ss) {
  return nlLeer_(ss, 'Inscripciones').filter(r => r.ID).map(r => {
    const iso = tuIsoDe_(r.Fecha), hora = tuHora_(Math.max(tuMin_(r.Hora), 0));
    return { id: r.ID, iso, hora, clase: String(r.Clase || '').trim(), profe: r['Profesor/a'] || '', nombre: r.Nombre || '', wa: tuWa_(r.WhatsApp), estado: r.Estado || 'Anotado',
      credito: tuSi_(r['Usó crédito']), creada: r.Creada || '', origen: r.Origen || '', notas: r.Notas || '', k: clKey_(iso, hora, String(r.Clase || '').trim()) };
  });
}
const clOcupa_ = i => /^(anotad|presente|falt)/i.test(i.estado);
const clEspera_ = i => /espera/i.test(i.estado);

// ── Alumnos ──
function clAlumnos_(ss) {
  return nlLeer_(ss, 'Alumnos').filter(r => tuWa_(r.WhatsApp)).map(r => ({ wa: tuWa_(r.WhatsApp), nombre: r.Nombre || '', email: r.Email || '', alta: r.Alta || '', plan: r.Plan || '',
    pack: r['Clases del pack'] === '' ? null : tuNum_(r['Clases del pack']), resto: String(r['Clases restantes']).trim() === '' ? null : tuNum_(r['Clases restantes']),
    vence: tuIsoDe_(r.Vence), estado: r.Estado || 'Activo', pin: r.PIN || '', baja: /baja/i.test(r.Estado || ''), notas: r.Notas || '' }));
}
function clAlumno_(ss, wa) { return clAlumnos_(ss).find(a => a.wa === wa) || null; }
function clTk_(slug, wa) { return tuCodigo_('cl|' + slug + '|' + wa); }
function clPinHash_(slug, wa, pin) { return 'h' + tuCodigo_('pin|' + slug + '|' + wa + '|' + pin); }
// Normaliza a 549 + área + número (igual que el alta): 11 2345 6789, 011 15 2345 6789, +54 9 11… → 5491123456789
function clTel_(v) { let d = String(v || '').replace(/\D/g, ''); if (!d) return ''; d = d.replace(/^0+/, ''); if (/^15/.test(d) && d.length === 10) d = '11' + d.slice(2); if (d.length === 10) d = '549' + d; else if (/^54(?!9)/.test(d) && d.length === 12) d = '549' + d.slice(2); return d.slice(0, 15); }
function clSesion_(T, b) { const wa = tuWa_(b.wa); return wa && String(b.tk || '') === clTk_(T.slug, wa) ? wa : ''; }
function clCreditos_(a) {
  if (!a || a.resto === null) return null;
  const vencido = a.vence && a.vence < tuHoy_();
  return { resto: vencido ? 0 : a.resto, pack: a.pack, vence: a.vence ? tuDdmm_(a.vence) : '', vencido: !!vencido, plan: a.plan };
}
function clGuardarAlumno_(ss, obj) { return nlActualizar_(ss, 'Alumnos', 'WhatsApp', obj, true); }

// ── Router ──
// Devuelve la respuesta si la consulta es de clases; si no, null (sigue la agenda de turnos).
function clManejar_(q, b, T, ss, D, L, lock) {
  const accion = String(b.accion || '');
  const esCl = /^(cl_|panel_cl_)/.test(accion);
  if (!esCl && accion) return null;
  if (!ss.getSheetByName('Clases')) return esCl ? { resp: { ok: false, error: 'Este local todavía no tiene clases.' } } : null;
  const CL = clClases_(ss);
  if (!accion) {
    if (q.vista === 'salon' && CL.length) return { html: clHtmlPanel_(D, L, CL), titulo: (D.cfg.nombre_local || '') + ' · Clases' };
    if (!q.vista && !q.t && CL.length) return { html: clHtmlPagina_(D, L, CL, String(q.a || '')), titulo: D.cfg.nombre_local || '' };
    return null;
  }
  if (typeof cxManejar_ === 'function') { const rx = cxManejar_(accion, b, T, ss, D, L, CL, lock); if (rx) return { resp: rx }; } // ClasesCobros.gs
  const r = /^panel_cl_/.test(accion) ? clPanel_(accion, b, T, ss, D, L, CL, lock) : clPublico_(accion, b, T, ss, D, L, CL, lock);
  return { resp: r };
}

// ── Acciones de la página ──
function clPublico_(accion, b, T, ss, D, L, CL, lock) {
  const conCodigo = /c[oó]digo/i.test(String(clCfg_(D, 'clases_acceso', 'Abierta')));
  const codigoOk = !conCodigo || (String(D.cfg.clases_codigo || '').trim() && String(b.a || '').trim().toLowerCase() === String(D.cfg.clases_codigo).trim().toLowerCase());
  const wa = clSesion_(T, b);

  if (accion === 'cl_horario') {
    if (!codigoOk && !wa) return { ok: false, codigo: true, error: 'Para ver los horarios necesitás el link o el código del estudio.' };
    const dias = clDiasAdelante_(D), occ = clOcurrencias_(ss, CL, tuHoy_(), dias), ins = clInscripciones_(ss), ahora = tuAhoraMin_(), hoy = tuHoy_();
    const por = {}; ins.forEach(i => { (por[i.k] = por[i.k] || []).push(i); });
    const lista = occ.filter(o => o.iso > hoy || o.min > ahora).map(o => {
      const xs = por[o.k] || [], ocup = xs.filter(clOcupa_).length, mia = wa ? xs.find(i => i.wa === wa && (clOcupa_(i) || clEspera_(i))) : null;
      return { k: o.k, iso: o.iso, hora: o.hora, fin: o.fin, dur: o.dur, clase: o.clase, profe: o.profe, sala: o.sala, nivel: o.nivel, precio: o.precio, desc: o.desc,
        cupo: o.cupo, libres: Math.max(o.cupo - ocup, 0), espera: xs.filter(clEspera_).length, susp: o.susp, mia: mia ? { id: mia.id, estado: mia.estado } : null };
    });
    const out = { ok: true, hoy, dias: [], clases: lista };
    for (let i = 0; i < dias; i++) { const iso = tuSumarDias_(hoy, i); out.dias.push({ iso, d: TU_DCORTO[tuDiaSemana_(iso)], n: +iso.slice(8), m: TU_MES[+iso.slice(5, 7) - 1] }); }
    if (wa) { const a = clAlumno_(ss, wa); out.yo = a ? { nombre: a.nombre, creditos: clCreditos_(a) } : null; }
    return out;
  }

  if (accion === 'cl_entrar') {
    const tel = clTel_(b.whatsapp), pin = String(b.pin || '').replace(/\D/g, ''), nombre = String(b.nombre || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60);
    if (tel.length < 12) return { ok: false, error: 'Revisá el WhatsApp: con código de área, sin 0 ni 15.' };
    if (pin.length !== 4) return { ok: false, error: 'El PIN tiene que tener 4 números.' };
    const cache = CacheService.getScriptCache(), ck = 'clpin_' + T.slug + '_' + tel, fallas = +cache.get(ck) || 0;
    if (fallas >= 6) return { ok: false, error: 'Probaste muchas veces. Esperá 15 minutos o pedile al estudio que te reinicie el PIN.' };
    return lock(() => {
      const a = clAlumno_(ss, tel);
      if (a && a.baja) return { ok: false, error: 'Tu cuenta está dada de baja. Si querés volver, escribile al estudio.' };
      if (a && a.pin) {
        if (a.pin !== clPinHash_(T.slug, tel, pin)) { cache.put(ck, String(fallas + 1), 900); return { ok: false, error: 'El PIN no coincide. Si no te acordás, pedile al estudio que lo reinicie.' }; }
      } else {
        if (!a && !codigoOk) return { ok: false, codigo: true, error: 'Para crear tu cuenta necesitás el link o el código del estudio.' };
        if (!b.acepta) return { ok: false, error: 'Falta que aceptes el uso de tus datos para gestionar tus clases.' };
        if (!a && nombre.length < 2) return { ok: false, error: 'Escribí tu nombre y apellido.' };
        clGuardarAlumno_(ss, { WhatsApp: tel, Nombre: (a && a.nombre) || nombre, Alta: a ? undefined : tuDdmm_(tuHoy_()), Estado: 'Activo', Consentimiento: 'Sí · ' + tuDdmm_(tuHoy_()), PIN: clPinHash_(T.slug, tel, pin) });
        if (!a) nlAvisar_(L, 'alumno_nuevo', { nombre, whatsapp: tel });
      }
      cache.remove(ck);
      const yo = clAlumno_(ss, tel);
      return { ok: true, wa: tel, tk: clTk_(T.slug, tel), nombre: yo.nombre, creditos: clCreditos_(yo) };
    });
  }

  if (!wa) return { ok: false, sesion: true, error: 'Entrá con tu WhatsApp y tu PIN para seguir.' };

  if (accion === 'cl_anotar') {
    const k = String(b.k || '');
    return lock(() => {
      const a = clAlumno_(ss, wa); if (!a || a.baja) return { ok: false, sesion: true, error: 'No encontramos tu cuenta. Entrá de nuevo.' };
      const occ = clOcurrencias_(ss, CL, tuHoy_(), clDiasAdelante_(D)).find(o => o.k === k);
      if (!occ) return { ok: false, error: 'Esa clase ya no está en el horario. Actualizá la página.' };
      if (occ.susp) return { ok: false, error: 'Esa clase está suspendida.' };
      if (tuMinutosHasta_(occ.iso, occ.hora) <= 0) return { ok: false, error: 'Esa clase ya empezó.' };
      const ins = clInscripciones_(ss), xs = ins.filter(i => i.k === k);
      if (xs.some(i => i.wa === wa && (clOcupa_(i) || clEspera_(i)))) return { ok: false, error: 'Ya estás anotado/a en esa clase.' };
      const max = tuNum_(clCfg_(D, 'clases_max_proximas', 8)) || 8;
      if (ins.filter(i => i.wa === wa && clOcupa_(i) && i.iso >= tuHoy_()).length >= max) return { ok: false, error: 'Ya tenés ' + max + ' clases reservadas. Cuando pase alguna vas a poder reservar más.' };
      const lleno = xs.filter(clOcupa_).length >= occ.cupo;
      if (lleno && !b.espera) return { ok: false, lleno: true, error: 'Se completó el cupo. Podés sumarte a la lista de espera.' };
      const cr = clCreditos_(a), pide = /^s[ií]/i.test(String(clCfg_(D, 'clases_requiere_pack', 'No')));
      if (!lleno) {
        if (cr && cr.vencido) return { ok: false, sinClases: true, error: 'Tus clases vencieron el ' + cr.vence + '. Pedí un pack nuevo al estudio.' };
        if ((cr && cr.resto <= 0) || (!cr && pide)) return { ok: false, sinClases: true, error: 'No te quedan clases disponibles. Pedile al estudio un pack nuevo.' };
      }
      const usa = !lleno && !!cr;
      const id = 'I-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
      nlAgregar_(ss, 'Inscripciones', { ID: id, Fecha: tuDdmm_(occ.iso), Hora: occ.hora, Clase: occ.clase, 'Profesor/a': occ.profe, Nombre: a.nombre, WhatsApp: wa,
        Estado: lleno ? 'En espera' : 'Anotado', 'Usó crédito': usa ? 'Sí' : 'No', Creada: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Origen: 'Página' }, 'ID');
      if (usa) clGuardarAlumno_(ss, { WhatsApp: wa, 'Clases restantes': cr.resto - 1 });
      nlAvisar_(L, lleno ? 'clase_espera' : 'clase_anotado', { id, clase: occ.clase, fecha: tuEtiqueta_(occ.iso), hora: occ.hora, nombre: a.nombre });
      return { ok: true, id, espera: lleno, clase: occ.clase, fecha: tuEtiqueta_(occ.iso), iso: occ.iso, hora: occ.hora, fin: occ.fin, profe: occ.profe, sala: occ.sala,
        mensaje: String(clCfg_(D, 'clases_mensaje', '')), cancelar: tuNum_(clCfg_(D, 'clases_cancelar_horas', 6)), creditos: clCreditos_(clAlumno_(ss, wa)) };
    });
  }

  if (accion === 'cl_cancelar') {
    return lock(() => {
      const i = clInscripciones_(ss).find(x => x.id === String(b.id || '') && x.wa === wa);
      if (!i || !(clOcupa_(i) || clEspera_(i))) return { ok: false, error: 'No encontramos esa reserva.' };
      const falta = tuMinutosHasta_(i.iso, i.hora); if (falta <= 0) return { ok: false, error: 'Esa clase ya empezó.' };
      const lim = tuNum_(clCfg_(D, 'clases_cancelar_horas', 6)) * 60, aTiempo = falta >= lim;
      if (clOcupa_(i) && !aTiempo && !b.igual) return { ok: false, tarde: true, error: 'Faltan menos de ' + (lim / 60) + ' h: si cancelás, liberás el lugar pero la clase del pack no vuelve.' };
      const devuelve = clCancelarInscripcion_(ss, i, aTiempo, 'Cancelada por el alumno' + (aTiempo ? '' : ' (tarde)'));
      clPromover_(ss, L, CL, i.k);
      nlAvisar_(L, 'clase_cancelada', { clase: i.clase, fecha: tuEtiqueta_(i.iso), hora: i.hora, nombre: i.nombre });
      return { ok: true, devuelta: devuelve, creditos: clCreditos_(clAlumno_(ss, wa)) };
    });
  }

  if (accion === 'cl_mias') {
    const a = clAlumno_(ss, wa), hoy = tuHoy_(), ahora = tuAhoraMin_();
    const xs = clInscripciones_(ss).filter(i => i.wa === wa).sort((x, y) => x.iso < y.iso ? -1 : x.iso > y.iso ? 1 : (x.hora < y.hora ? -1 : 1));
    const futura = i => i.iso > hoy || (i.iso === hoy && tuMin_(i.hora) > ahora);
    const fmt = i => ({ id: i.id, fecha: tuEtiqueta_(i.iso), iso: i.iso, hora: i.hora, clase: i.clase, profe: i.profe, estado: i.estado });
    return { ok: true, nombre: a ? a.nombre : '', creditos: clCreditos_(a), proximas: xs.filter(i => futura(i) && (clOcupa_(i) || clEspera_(i))).map(fmt),
      historial: xs.filter(i => !futura(i) || /cancel/i.test(i.estado)).reverse().slice(0, 40).map(fmt), wa: String(D.cfg.whatsapp_local || '').replace(/\D/g, '') };
  }

  if (accion === 'cl_baja') {
    return lock(() => { clGuardarAlumno_(ss, { WhatsApp: wa, Estado: 'Baja', PIN: '', Notas: 'Pidió la baja desde la página el ' + tuDdmm_(tuHoy_()) }); return { ok: true }; });
  }
  return { ok: false, error: 'Acción desconocida.' };
}
// Cancela y, si corresponde, devuelve la clase del pack. Devuelve true si la devolvió.
function clCancelarInscripcion_(ss, i, devolver, nota) {
  nlActualizar_(ss, 'Inscripciones', 'ID', { ID: i.id, Estado: 'Cancelado', Notas: ((i.notas ? i.notas + ' · ' : '') + nota).slice(0, 300) }, false);
  if (devolver && i.credito && clOcupa_(i)) {
    const a = clAlumno_(ss, i.wa);
    if (a && a.resto !== null) { clGuardarAlumno_(ss, { WhatsApp: i.wa, 'Clases restantes': a.resto + 1 }); return true; }
  }
  return false;
}
// Si se liberó un lugar, pasa al primero de la lista de espera (que tenga clases disponibles o no use pack).
function clPromover_(ss, L, CL, k) {
  const xs = clInscripciones_(ss).filter(i => i.k === k), c = CL.find(x => k.split('|')[2] === x.clase && k.split('|')[1] === x.hora);
  if (!c) return null;
  let libres = c.cupo - xs.filter(clOcupa_).length;
  const pasados = [];
  xs.filter(clEspera_).forEach(i => {
    if (libres <= 0) return;
    const cr = clCreditos_(clAlumno_(ss, i.wa));
    if (cr && cr.resto <= 0) return;
    nlActualizar_(ss, 'Inscripciones', 'ID', { ID: i.id, Estado: 'Anotado', 'Usó crédito': cr ? 'Sí' : 'No', Notas: ((i.notas ? i.notas + ' · ' : '') + 'Pasó de la lista de espera').slice(0, 300) }, false);
    if (cr) clGuardarAlumno_(ss, { WhatsApp: i.wa, 'Clases restantes': cr.resto - 1 });
    nlAvisar_(L, 'clase_lugar_libre', { clase: i.clase, fecha: tuEtiqueta_(i.iso), hora: i.hora, nombre: i.nombre, whatsapp: i.wa });
    pasados.push({ nombre: i.nombre, wa: i.wa }); libres--;
  });
  return pasados;
}

// ── Acciones del panel (el código del panel ya lo validó tuManejar_) ──
function clPanel_(accion, b, T, ss, D, L, CL, lock) {
  const hoy = tuHoy_();
  if (accion === 'panel_cl_semana') {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? String(b.fecha) : hoy;
    const lunes = tuSumarDias_(iso, 1 - tuDiaSemana_(iso)), occ = clOcurrencias_(ss, CL, lunes, 7), ins = clInscripciones_(ss);
    const alu = {}; clAlumnos_(ss).forEach(a => alu[a.wa] = a);
    const por = {}; ins.forEach(i => { (por[i.k] = por[i.k] || []).push(i); });
    const dias = [];
    for (let i = 0; i < 7; i++) { const d = tuSumarDias_(lunes, i), oc = occ.filter(o => o.iso === d);
      dias.push({ iso: d, d: TU_DCORTO[i + 1], n: +d.slice(8), m: TU_MES[+d.slice(5, 7) - 1], clases: oc.length, anotados: oc.reduce((s, o) => s + (por[o.k] || []).filter(clOcupa_).length, 0) }); }
    const delDia = occ.filter(o => o.iso === iso).map(o => {
      const xs = (por[o.k] || []).filter(i => !/cancel/i.test(i.estado));
      return { k: o.k, iso: o.iso, hora: o.hora, fin: o.fin, clase: o.clase, profe: o.profe, sala: o.sala, nivel: o.nivel, cupo: o.cupo, susp: o.susp,
        lista: xs.map(i => { const a = alu[i.wa]; return { id: i.id, nombre: i.nombre, wa: i.wa, estado: i.estado, credito: i.credito, origen: i.origen,
          resto: a && a.resto !== null ? clCreditos_(a).resto : null, nuevo: !!(a && tuIsoDe_(a.alta) && tuDiasEntre_(tuIsoDe_(a.alta), hoy) <= 14) }; })
          .sort((x, y) => (clEspera_(x) ? 1 : 0) - (clEspera_(y) ? 1 : 0)) };
    });
    return { ok: true, iso, hoy, ahora: tuHora_(tuAhoraMin_()), label: tuEtiqueta_(iso), lunes, dias, clases: delDia };
  }
  if (accion === 'panel_cl_estado') {
    const est = String(b.estado || ''); if (['Anotado', 'Presente', 'Faltó', 'Cancelado'].indexOf(est) < 0) return { ok: false, error: 'Estado no válido.' };
    return lock(() => {
      const i = clInscripciones_(ss).find(x => x.id === String(b.id || '')); if (!i) return { ok: false, error: 'No encontré esa inscripción.' };
      if (est === 'Cancelado') { const dev = clCancelarInscripcion_(ss, i, b.devolver !== false, 'Cancelada desde el panel'); const p = clPromover_(ss, L, CL, i.k); return { ok: true, devuelta: dev, pasaron: p || [] }; }
      if (clEspera_(i) && est === 'Anotado') {
        const cr = clCreditos_(clAlumno_(ss, i.wa));
        nlActualizar_(ss, 'Inscripciones', 'ID', { ID: i.id, Estado: 'Anotado', 'Usó crédito': cr && cr.resto > 0 ? 'Sí' : 'No' }, false);
        if (cr && cr.resto > 0) clGuardarAlumno_(ss, { WhatsApp: i.wa, 'Clases restantes': cr.resto - 1 });
        return { ok: true };
      }
      nlActualizar_(ss, 'Inscripciones', 'ID', { ID: i.id, Estado: est }, false);
      return { ok: true };
    });
  }
  if (accion === 'panel_cl_anotar') {
    const tel = clTel_(b.whatsapp), nombre = String(b.nombre || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60), k = String(b.k || '');
    if (nombre.length < 2) return { ok: false, error: 'Escribí el nombre.' };
    if (b.whatsapp && tel.length < 12) return { ok: false, error: 'Revisá el WhatsApp: con código de área, sin 0 ni 15.' };
    return lock(() => {
      const p = k.split('|'), occ = clOcurrencias_(ss, CL, p[0], 1).find(o => o.k === k); if (!occ) return { ok: false, error: 'No encontré esa clase.' };
      const xs = clInscripciones_(ss).filter(i => i.k === k);
      if (tel && xs.some(i => i.wa === tel && (clOcupa_(i) || clEspera_(i)))) return { ok: false, error: 'Ya está anotado/a.' };
      const lleno = xs.filter(clOcupa_).length >= occ.cupo;
      if (lleno && !b.igual) return { ok: false, lleno: true, error: 'La clase está completa (' + occ.cupo + '). ¿Lo/la sumás igual?' };
      let usa = false;
      if (tel) {
        const a = clAlumno_(ss, tel);
        if (!a) clGuardarAlumno_(ss, { WhatsApp: tel, Nombre: nombre, Alta: tuDdmm_(hoy), Estado: 'Activo', Consentimiento: 'Lo cargó el estudio', Notas: 'Cargado desde el panel' });
        const cr = clCreditos_(clAlumno_(ss, tel));
        if (b.credito !== false && cr && cr.resto > 0) { usa = true; clGuardarAlumno_(ss, { WhatsApp: tel, 'Clases restantes': cr.resto - 1 }); }
      }
      const id = 'I-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
      nlAgregar_(ss, 'Inscripciones', { ID: id, Fecha: tuDdmm_(occ.iso), Hora: occ.hora, Clase: occ.clase, 'Profesor/a': occ.profe, Nombre: nombre, WhatsApp: tel,
        Estado: 'Anotado', 'Usó crédito': usa ? 'Sí' : 'No', Creada: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Origen: 'Panel' }, 'ID');
      return { ok: true, id, usa };
    });
  }
  if (accion === 'panel_cl_suspender') {
    const k = String(b.k || ''), p = k.split('|'), motivo = String(b.motivo || '').replace(/^[=+\-@]+/, '').trim().slice(0, 80);
    return lock(() => {
      const occ = clOcurrencias_(ss, CL, p[0], 1).find(o => o.k === k); if (!occ) return { ok: false, error: 'No encontré esa clase.' };
      if (b.volver) {
        const sh = ss.getSheetByName('Fechas_Especiales'), rows = nlLeer_(ss, 'Fechas_Especiales').filter(r => tuIsoDe_(r.Fecha) === occ.iso && String(r.Profesional).trim() === occ.clase && tuMin_(r.Desde) === occ.min).map(r => r.row_number);
        rows.reverse().forEach(n => sh.deleteRow(n));
        return { ok: true };
      }
      if (!occ.susp) nlAgregar_(ss, 'Fechas_Especiales', { Fecha: tuDdmm_(occ.iso), Profesional: occ.clase, Desde: occ.hora, Hasta: occ.fin, Motivo: 'Clase suspendida' + (motivo ? ': ' + motivo : '') }, 'Fecha');
      const avisar = [];
      clInscripciones_(ss).filter(i => i.k === k && (clOcupa_(i) || clEspera_(i))).forEach(i => { clCancelarInscripcion_(ss, i, true, 'Clase suspendida'); if (i.wa) avisar.push({ nombre: i.nombre, wa: i.wa }); });
      return { ok: true, avisar, texto: 'Hola! Te escribimos de ' + (D.cfg.nombre_local || 'el estudio') + ': la clase de ' + occ.clase + ' del ' + tuEtiqueta_(occ.iso) + ' a las ' + occ.hora + ' se suspende' + (motivo ? ' (' + motivo + ')' : '') + '. Ya te devolvimos la clase para que reserves otra.' };
    });
  }
  if (accion === 'panel_cl_alumnos') {
    const ins = clInscripciones_(ss), ahora = tuAhoraMin_();
    const lista = clAlumnos_(ss).map(a => {
      const xs = ins.filter(i => i.wa === a.wa), prox = xs.filter(i => clOcupa_(i) && (i.iso > hoy || (i.iso === hoy && tuMin_(i.hora) > ahora))).length;
      const fue = xs.filter(i => /presente/i.test(i.estado)).sort((x, y) => x.iso < y.iso ? 1 : -1)[0];
      return { wa: a.wa, nombre: a.nombre, plan: a.plan, creditos: clCreditos_(a), estado: a.estado, baja: a.baja, pin: !!a.pin, prox, ultima: fue ? tuEtiqueta_(fue.iso) : '', notas: a.notas,
        faltas: xs.filter(i => /falt/i.test(i.estado)).length, presentes: xs.filter(i => /presente/i.test(i.estado)).length };
    }).sort((x, y) => String(x.nombre).localeCompare(String(y.nombre)));
    return { ok: true, alumnos: lista };
  }
  if (accion === 'panel_cl_pack') {
    const tel = tuWa_(b.wa), n = Math.max(0, Math.min(200, parseInt(b.clases, 10) || 0)), vence = /^\d{4}-\d{2}-\d{2}$/.test(String(b.vence || '')) ? String(b.vence) : '';
    if (!tel) return { ok: false, error: 'Falta el alumno.' };
    if (!n && !b.sinPack) return { ok: false, error: 'Poné cuántas clases trae el pack.' };
    return lock(() => {
      const a = clAlumno_(ss, tel); if (!a) return { ok: false, error: 'No encontré ese alumno.' };
      if (b.sinPack) { clGuardarAlumno_(ss, { WhatsApp: tel, 'Clases del pack': '', 'Clases restantes': '', Vence: '', Plan: String(b.plan || 'Paga por clase').slice(0, 40) }); return { ok: true }; }
      const prev = a.resto !== null && !(a.vence && a.vence < hoy) ? a.resto : 0;
      clGuardarAlumno_(ss, { WhatsApp: tel, 'Clases del pack': prev + n, 'Clases restantes': prev + n, Vence: vence ? tuDdmm_(vence) : '', Plan: String(b.plan || ('Pack ' + n + ' clases')).replace(/^[=+\-@]+/, '').slice(0, 40) });
      return { ok: true, creditos: clCreditos_(clAlumno_(ss, tel)) };
    });
  }
  if (accion === 'panel_cl_alumno') {
    const tel = clTel_(b.whatsapp), nombre = String(b.nombre || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60);
    if (nombre.length < 2) return { ok: false, error: 'Escribí el nombre.' };
    if (tel.length < 12) return { ok: false, error: 'Revisá el WhatsApp: con código de área, sin 0 ni 15.' };
    return lock(() => {
      if (clAlumno_(ss, tel)) return { ok: false, error: 'Ya hay un alumno con ese WhatsApp.' };
      clGuardarAlumno_(ss, { WhatsApp: tel, Nombre: nombre, Alta: tuDdmm_(hoy), Estado: 'Activo', Consentimiento: 'Lo cargó el estudio', Notas: String(b.notas || '').replace(/^[=+\-@]+/, '').slice(0, 200) });
      return { ok: true, wa: tel };
    });
  }
  if (accion === 'panel_cl_pin' || accion === 'panel_cl_baja') {
    const tel = tuWa_(b.wa); if (!tel) return { ok: false, error: 'Falta el alumno.' };
    return lock(() => {
      if (!clAlumno_(ss, tel)) return { ok: false, error: 'No encontré ese alumno.' };
      if (accion === 'panel_cl_pin') clGuardarAlumno_(ss, { WhatsApp: tel, PIN: '' });
      else clGuardarAlumno_(ss, b.volver ? { WhatsApp: tel, Estado: 'Activo' } : { WhatsApp: tel, Estado: 'Baja', PIN: '' });
      return { ok: true };
    });
  }
  return { ok: false, error: 'Acción desconocida.' };
}

// ── Diseño ──
// Arcilla: arena cálida, tinta marrón, acento terracota. Títulos Young Serif, texto Figtree.
const CL_FUENTES = 'family=Figtree:wght@400;500;600;700&family=Young+Serif';
function clTemaTurnos_(D) {
  if (!CL_TIPO_RE.test(String(D.cfg.tipo_negocio || '')) || D.cancha) return null;
  const css = `:root{--bg:#F4EFE7;--card:#FFFDF9;--ink:#2A231E;--mut:#857A6E;--line:#E5DBCD;--acc:#9A5B3F;--acc2:#F2E5DA}
body{font-family:Figtree,system-ui,sans-serif}h1,h2{font-family:'Young Serif',Georgia,serif;font-weight:400;letter-spacing:-.2px}
header{background:var(--bg);color:var(--ink);padding-top:40px}header .tipo{color:var(--acc);letter-spacing:.18em}header h1{font-size:34px}
.estado{background:rgba(42,35,30,.06)}.panel{box-shadow:0 10px 30px rgba(60,40,25,.07)}.ic{background:var(--acc2)}
.op.sel{background:#FBF4EE}.dia.sel{background:var(--acc);border-color:var(--acc)}.dia.sel small{color:#F6E3D6}`;
  return { color: '#F4EFE7', fuente: CL_FUENTES, css,
    txt: { reservar: 'Reservar sesión', sub: 'Elegí la sesión, con quién y el horario', quien: '¿Con quién?', primero: 'El primer horario libre', primeroSub: 'Con quien tenga lugar', prof: 'Profesional', otro: 'Reservar otra sesión' } };
}
const CL_CSS_BASE = `:root{--bg:#F4EFE7;--paper:#FFFDF9;--ink:#2A231E;--ink2:#4A3F36;--mut:#857A6E;--line:#E5DBCD;--line2:#EFE7DC;--acc:#9A5B3F;--acc-d:#7E4630;--acc2:#F2E5DA;--sage:#5F7462;--sage2:#E4EBE2;--warn:#9A6A12;--warn2:#F7EBCF;--bad:#A13A2A;--bad2:#F6DDD6}
*{box-sizing:border-box;margin:0;padding:0}html{-webkit-text-size-adjust:100%}
body{background:var(--bg);color:var(--ink);font:15px/1.45 Figtree,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}button[disabled]{opacity:.5;cursor:default}
input,select,textarea{font:inherit;color:var(--ink);width:100%;border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff}
input:focus,select:focus,textarea:focus{outline:2px solid var(--acc);outline-offset:-1px;border-color:transparent}
.serif{font-family:'Young Serif',Georgia,serif;font-weight:400}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;font-weight:600;padding:13px 18px;border-radius:12px;background:var(--ink);color:#fff;font-size:14.5px}
.btn.acc{background:var(--acc)}.btn.sec{background:var(--paper);color:var(--ink);border:1px solid var(--line)}.btn.full{display:flex;width:100%}
.err{color:var(--bad);font-size:13px;margin-top:10px}.err:empty{display:none}
.tag{display:inline-block;font-size:11.5px;font-weight:600;padding:3px 8px;border-radius:99px;background:var(--line2);color:var(--ink2)}
.tag.ok{background:var(--sage2);color:var(--sage)}.tag.warn{background:var(--warn2);color:var(--warn)}.tag.bad{background:var(--bad2);color:var(--bad)}.tag.acc{background:var(--acc2);color:var(--acc-d)}
.vacio{color:var(--mut);font-size:14px;padding:18px 0;text-align:center}
.hoja{position:fixed;inset:0;z-index:40;display:none;align-items:flex-end;justify-content:center;background:rgba(32,24,18,.42)}
.hoja.on{display:flex}.hoja .in{background:var(--paper);width:100%;max-width:440px;border-radius:22px 22px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));max-height:92vh;overflow:auto;animation:sube .22s ease-out}
@media(min-width:760px){.hoja{align-items:center}.hoja .in{border-radius:22px}}
@keyframes sube{from{transform:translateY(24px);opacity:.4}to{transform:none;opacity:1}}
.hoja h3{font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:22px;margin-bottom:4px}.hoja .sub{color:var(--mut);font-size:13.5px;margin-bottom:16px}
.campo{margin-bottom:12px}.campo>span{display:block;font-size:13px;font-weight:600;margin-bottom:6px}.campo small{display:block;color:var(--mut);font-size:12px;margin-top:5px}
label.ck{display:flex;gap:10px;align-items:flex-start;font-size:12.5px;color:var(--mut);margin:12px 0 14px;line-height:1.4}label.ck input{width:18px;height:18px;flex:none;margin-top:1px;accent-color:var(--acc)}
.cerrar{position:absolute;right:14px;top:12px;font-size:26px;line-height:1;color:var(--mut)}
.res{border:1px solid var(--line);border-radius:14px;padding:4px 14px;margin:14px 0}.res div{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line2);font-size:14px}.res div:last-child{border:0}.res span{color:var(--mut)}`;

function clHtmlPagina_(D, L, CL, a) {
  const cfg = D.cfg, wa = String(cfg.whatsapp_local || '').replace(/\D/g, '');
  const datos = { slug: L.slug, api: L.api, nombre: cfg.nombre_local || '', tipo: cfg.tipo_negocio || '', wa, a: a || '', codigo: /c[oó]digo/i.test(String(clCfg_(D, 'clases_acceso', 'Abierta'))),
    cancelar: tuNum_(clCfg_(D, 'clases_cancelar_horas', 6)), sesiones: D.servicios.some(s => s.online) && tuSi_(cfg.mod_turnos ?? 'Sí'),
    sesionesLink: '?vista=turnos' + (L.pub && L.pub.indexOf('local.nodelico.com') < 0 ? '&l=' + L.slug : ''),
    ig: String(cfg.instagram || '').replace(/^@/, ''), dir: cfg.direccion || '', maps: cfg.link_maps || (cfg.direccion ? 'https://maps.google.com/?q=' + encodeURIComponent(cfg.direccion) : '') };
  const CXP = typeof cxPagina_ === 'function' ? cxPagina_(D, L) : {}; // ClasesCobros.gs: cuota y presente con QR
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#F4EFE7">
<title>${tuE_(cfg.nombre_local)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${CL_FUENTES}&display=swap" rel="stylesheet">
<style>${CL_CSS_BASE}${CXP.css || ''}
.top{max-width:1120px;margin:0 auto;padding:30px 18px 6px;display:flex;align-items:flex-end;justify-content:space-between;gap:16px;position:relative}
.top .tipo{font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;color:var(--acc);font-weight:600}
.top h1{font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:clamp(30px,6vw,44px);line-height:1.05;letter-spacing:-.4px;margin-top:6px}
.top .dir{color:var(--mut);font-size:13.5px;margin-top:6px}
.anillos{position:absolute;right:140px;top:-50px;width:200px;height:200px;opacity:.45;pointer-events:none}
@media(max-width:759px){.anillos{width:150px;height:150px;right:-50px;top:-40px;opacity:.35}.top{flex-wrap:wrap;align-items:flex-start}}
html{overflow-x:hidden}
.quien{display:flex;align-items:center;gap:10px;flex:none;position:relative;z-index:1}
.av{width:38px;height:38px;border-radius:50%;background:var(--acc2);color:var(--acc-d);display:grid;place-items:center;font-weight:700;font-size:14px}
.quien b{display:block;font-size:14px}.quien small{color:var(--mut);font-size:12px}.quien button{color:var(--mut);font-size:12.5px;text-decoration:underline;text-underline-offset:3px}
main{max-width:1120px;margin:0 auto;padding:14px 18px 56px}
.cred{display:flex;align-items:center;gap:16px;flex-wrap:wrap;background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:16px 18px;margin:12px 0 4px}
.cred .n{font-family:'Young Serif',Georgia,serif;font-size:30px;line-height:1}.cred .t{flex:1;min-width:180px}.cred .t b{display:block;font-size:14.5px}.cred .t small{color:var(--mut);font-size:12.5px}
.barra{height:6px;border-radius:9px;background:var(--line2);overflow:hidden;margin-top:8px}.barra i{display:block;height:100%;background:var(--acc);border-radius:9px}
.cred.cero .n{color:var(--bad)}.cred.cero .barra i{background:var(--bad)}
.entrar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:var(--ink);color:#fff;border-radius:18px;padding:18px;margin:12px 0 4px}
.entrar div{flex:1;min-width:200px}.entrar b{font-size:15.5px}.entrar small{display:block;color:#CDBFB1;font-size:13px;margin-top:2px}.entrar .btn{background:#fff;color:var(--ink)}
.tabs{display:flex;gap:22px;border-bottom:1px solid var(--line);margin:22px 0 14px}
.tabs button{padding:10px 0;font-weight:600;color:var(--mut);border-bottom:2px solid transparent;margin-bottom:-1px}.tabs button.on{color:var(--ink);border-color:var(--ink)}
.semana{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.semana b{font-size:15px}
.semana button{width:38px;height:38px;border-radius:11px;border:1px solid var(--line);background:var(--paper);font-size:18px}
.tablero{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid var(--line);border-radius:18px;overflow:hidden;background:var(--paper)}
.col{border-right:1px solid var(--line2);min-height:220px}.col:last-child{border-right:0}
.col h4{font-size:12px;font-weight:600;text-transform:capitalize;text-align:center;padding:11px 4px;border-bottom:1px solid var(--line2);color:var(--ink2);background:#FBF7F1}
.col h4 span{display:block;font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:20px;color:var(--ink);margin-top:1px}
.col.hoy h4{background:var(--acc2)}.col .sin{color:#C9BDB0;text-align:center;font-size:13px;padding:22px 0}
.cl{margin:8px;border:1px solid var(--line);border-radius:14px;padding:11px 11px 10px;background:#fff;transition:border-color .15s}
.cl .h{font-size:12.5px;font-weight:700;color:var(--ink2)}.cl .h small{font-weight:500;color:var(--mut)}
.cl .nm{font-weight:700;font-size:14.5px;margin:3px 0 2px;line-height:1.25}.cl .m{color:var(--mut);font-size:12px;line-height:1.35}
.cl .pie{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;flex-wrap:wrap}
.cl .lug{font-size:12px;font-weight:600;color:var(--sage)}.cl .lug.poco{color:var(--warn)}.cl .lug.no{color:var(--bad)}
.cl .res-b{border:1px solid var(--ink);border-radius:10px;padding:6px 12px;font-size:13px;font-weight:600}.cl .res-b:hover{background:var(--ink);color:#fff}
.cl.mia{border-color:var(--acc);background:#FDF8F4;box-shadow:0 0 0 1px var(--acc) inset}.cl.mia .ok{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:var(--acc-d)}
.cl.mia .ok i{width:18px;height:18px;border-radius:50%;background:var(--acc);display:grid;place-items:center}.cl.mia .ok svg{width:11px;height:11px;stroke:#fff;stroke-width:3;fill:none}
.cl .x{font-size:12.5px;color:var(--mut);text-decoration:underline;text-underline-offset:3px}
.cl.susp{opacity:.62;background:#FAF6F1}.cl.susp .nm{text-decoration:line-through}
.chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none;margin:0 -18px;padding-left:18px;padding-right:18px}.chips::-webkit-scrollbar{display:none}
.chip{flex:none;width:58px;padding:9px 0;border-radius:14px;background:var(--paper);border:1px solid var(--line);text-align:center;position:relative}
.chip small{display:block;font-size:11.5px;color:var(--mut);text-transform:capitalize}.chip b{display:block;font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:20px;line-height:1.2}
.chip i{position:absolute;bottom:6px;left:50%;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--acc)}
.chip.sel{background:var(--ink);border-color:var(--ink);color:#fff}.chip.sel small{color:#CDBFB1}.chip.sel i{background:#fff}.chip.vac{opacity:.45}
.lista .cl{margin:0 0 10px;padding:14px;display:grid;grid-template-columns:62px 1fr;gap:4px 12px}
.lista .cl .h{grid-row:span 2;font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:19px;color:var(--ink)}.lista .cl .h small{display:block;font-family:Figtree,sans-serif;font-size:11.5px}
.lista .cl .pie{grid-column:2}
.mis h5{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:18px 0 8px;font-weight:600}
.it{display:flex;align-items:center;gap:14px;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:8px}
.it .f{width:54px;text-align:center;flex:none}.it .f small{display:block;font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.08em}.it .f b{font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:21px}
.it .d{flex:1;min-width:0}.it .d b{display:block}.it .d small{color:var(--mut);font-size:12.5px}
.mas{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:28px}
.mas a{display:flex;align-items:center;gap:12px;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:14px}
.mas svg{width:20px;height:20px;flex:none;fill:none;stroke:var(--acc);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.mas b{display:block;font-size:14px}.mas small{color:var(--mut);font-size:12.5px}
footer{text-align:center;font-size:11px;color:#B3A698;margin-top:30px}
.carg{opacity:.5;pointer-events:none}
.ok-g{text-align:center;padding:6px 0 4px}.ok-g .tk{width:58px;height:58px;border-radius:50%;background:var(--sage2);display:grid;place-items:center;margin:0 auto 12px}.ok-g .tk svg{width:26px;height:26px;stroke:var(--sage);stroke-width:2.4;fill:none}
</style></head><body>
<div class="top"><svg class="anillos" viewBox="0 0 200 200" fill="none" stroke="#C9A88F" stroke-width="1.2"><circle cx="100" cy="100" r="30"/><circle cx="100" cy="100" r="48"/><circle cx="100" cy="100" r="66"/><circle cx="100" cy="100" r="84" stroke-dasharray="2 5"/></svg>
<div><div class="tipo">${tuE_(cfg.tipo_negocio || 'Clases')}</div><h1>${tuE_(cfg.nombre_local)}</h1>${cfg.direccion ? '<div class="dir">' + tuE_(cfg.direccion) + '</div>' : ''}</div>
<div class="quien" id="quien"></div></div>
<main><div id="estado"></div>${CXP.html || ''}
<div class="tabs"><button class="on" data-tab="horarios">Horarios</button><button data-tab="mis">Mis clases</button></div>
<section id="t-horarios"><div class="semana"><button id="ant" aria-label="Semana anterior">‹</button><b id="rango"></b><button id="sig" aria-label="Semana siguiente">›</button></div><div id="grilla"><div class="vacio">Cargando horarios…</div></div></section>
<section id="t-mis" class="mis" hidden></section>
<div class="mas" id="mas"></div><footer>Hecho con Nodelico</footer></main>
<div class="hoja" id="hoja"><div class="in" style="position:relative"><button class="cerrar" aria-label="Cerrar" data-cerrar>×</button><div id="hoja-c"></div></div></div>
<script>var D=${tuJ_(datos)};(${clPaginaJs_.toString()})();</script>${CXP.js || ''}</body></html>`;
}

// Código del navegador de la página del alumno (se inserta tal cual en el HTML).
function clPaginaJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plata(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  var KEY = 'nl_cl_' + D.slug, S = {};
  try { S = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  if (D.a) S.a = D.a;
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  guardar();
  if (D.a && history.replaceState) { var u = new URL(location.href); u.searchParams.delete('a'); history.replaceState(null, '', u.toString()); }
  function api(b) { b.slug = D.slug; b.a = S.a || ''; if (S.wa) { b.wa = S.wa; b.tk = S.tk; } return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  var H = null, semana = 0, diaSel = null, tab = 'horarios', pendiente = null;
  var ICK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';

  function cuenta() {
    var q = $('#quien');
    if (S.wa) {
      var n = String(S.nombre || '').trim(), ini = n.split(/\s+/).map(function (x) { return x.charAt(0); }).join('').slice(0, 2).toUpperCase() || '·';
      q.innerHTML = '<div class="av">' + esc(ini) + '</div><div><b>' + esc(n.split(' ')[0] || 'Hola') + '</b><button id="salir">Salir</button></div>';
      $('#salir').onclick = function () { S = { a: S.a }; guardar(); cuenta(); cargar(); };
    } else q.innerHTML = '';
    var e = $('#estado'), yo = H && H.yo;
    if (!S.wa) { e.innerHTML = '<div class="entrar"><div><b>Reservá tu lugar en segundos</b><small>Entrás una vez con tu WhatsApp y un PIN. Después reservás y cancelás desde acá.</small></div><button class="btn" id="b-entrar">Entrar o crear cuenta</button></div>'; $('#b-entrar').onclick = function () { login(); }; return; }
    var c = yo && yo.creditos;
    if (!c) { e.innerHTML = ''; return; }
    var cero = c.resto <= 0, pct = c.pack ? Math.max(0, Math.min(100, Math.round(c.resto / c.pack * 100))) : (cero ? 0 : 100);
    var pedir = D.wa ? '<a class="btn sec" target="_blank" rel="noopener" href="https://wa.me/' + D.wa + '?text=' + encodeURIComponent('Hola! Soy ' + (S.nombre || '') + ', quiero cargar más clases.') + '">Pedir más clases por WhatsApp</a>' : '';
    e.innerHTML = '<div class="cred' + (cero ? ' cero' : '') + '"><div class="n">' + c.resto + (c.pack ? '<small style="font-size:16px;color:var(--mut)">/' + c.pack + '</small>' : '') + '</div><div class="t"><b>' +
      (cero ? (c.vencido ? 'Tus clases vencieron' : 'No te quedan clases') : (c.resto === 1 ? 'Te queda 1 clase' : 'Te quedan ' + c.resto + ' clases')) + '</b><small>' + esc(c.plan || 'Tu pack') + (c.vence ? ' · vence el ' + esc(c.vence) : '') +
      '</small><div class="barra"><i style="width:' + pct + '%"></i></div></div>' + (cero || c.resto <= 1 ? pedir : '') + '</div>';
  }

  function cargar() {
    $('#grilla').classList.add('carg');
    api({ accion: 'cl_horario' }).then(function (r) {
      $('#grilla').classList.remove('carg');
      if (r.sesion) { S = { a: S.a }; guardar(); return cargar(); }
      if (!r.ok) { $('#grilla').innerHTML = '<div class="vacio">' + esc(r.error) + '</div>' + (r.codigo ? '<div style="max-width:320px;margin:0 auto"><div class="campo"><input id="cod" placeholder="Código del estudio" autocomplete="off"></div><button class="btn full" id="cod-ok">Ver horarios</button></div>' : ''); if (r.codigo) $('#cod-ok').onclick = function () { S.a = $('#cod').value.trim(); guardar(); cargar(); }; cuenta(); return; }
      H = r; if (r.yo) { S.nombre = r.yo.nombre || S.nombre; guardar(); } cuenta(); pintar();
      if (pendiente) { var k = pendiente; pendiente = null; var c = H.clases.filter(function (x) { return x.k === k; })[0]; if (c && !c.mia) reservar(c); }
    }).catch(function () { $('#grilla').classList.remove('carg'); $('#grilla').innerHTML = '<div class="vacio">No pudimos cargar los horarios. Revisá la conexión.</div>'; });
  }

  function lugares(c) {
    if (c.susp) return '<span class="tag">' + esc(c.susp) + '</span>';
    if (c.libres <= 0) return '<span class="lug no">Completa' + (c.espera ? ' · ' + c.espera + ' en espera' : '') + '</span>';
    return '<span class="lug' + (c.libres <= 2 ? ' poco' : '') + '">' + (c.libres === 1 ? 'Último lugar' : c.libres <= 2 ? 'Quedan ' + c.libres : c.libres + ' lugares') + '</span>';
  }
  function tarjeta(c) {
    var meta = [c.profe, c.sala, c.nivel].filter(Boolean).map(esc).join(' · '), pie;
    if (c.susp) pie = lugares(c);
    else if (c.mia) pie = /espera/i.test(c.mia.estado) ? '<span class="tag warn">En lista de espera</span><button class="x" data-cancel="' + esc(c.mia.id) + '">Salir</button>'
      : '<span class="ok"><i>' + ICK + '</i>Reservada</span><button class="x" data-cancel="' + esc(c.mia.id) + '">Cancelar</button>';
    else pie = lugares(c) + '<button class="res-b" data-k="' + esc(c.k) + '">' + (c.libres <= 0 ? 'Lista de espera' : 'Reservar') + '</button>';
    return '<div class="cl' + (c.mia && !/espera/i.test(c.mia.estado) ? ' mia' : '') + (c.susp ? ' susp' : '') + '"><div class="h">' + esc(c.hora) + ' <small>' + c.dur + ' min</small></div><div class="nm">' + esc(c.clase) + '</div>' +
      (meta ? '<div class="m">' + meta + '</div>' : '') + '<div class="pie">' + pie + '</div></div>';
  }
  function pintar() {
    var ds = H.dias.slice(semana * 7, semana * 7 + 7);
    if (!ds.length) { semana = 0; ds = H.dias.slice(0, 7); }
    $('#rango').textContent = ds[0].n + ' ' + ds[0].m + ' – ' + ds[ds.length - 1].n + ' ' + ds[ds.length - 1].m;
    $('#ant').disabled = semana === 0; $('#sig').disabled = (semana + 1) * 7 >= H.dias.length;
    var porDia = {}; H.clases.forEach(function (c) { (porDia[c.iso] = porDia[c.iso] || []).push(c); });
    var g = $('#grilla');
    if (!H.clases.length) { g.innerHTML = '<div class="vacio">Todavía no hay clases cargadas para estos días.</div>'; return; }
    if (matchMedia('(min-width:760px)').matches) {
      g.innerHTML = '<div class="tablero">' + ds.map(function (d) { var xs = porDia[d.iso] || [];
        return '<div class="col' + (d.iso === H.hoy ? ' hoy' : '') + '"><h4>' + esc(d.d) + '<span>' + d.n + '</span></h4>' + (xs.length ? xs.map(tarjeta).join('') : '<div class="sin">—</div>') + '</div>'; }).join('') + '</div>';
    } else {
      if (!diaSel || !ds.some(function (d) { return d.iso === diaSel; })) { var con = ds.filter(function (d) { return porDia[d.iso]; })[0]; diaSel = (con || ds[0]).iso; }
      var xs = porDia[diaSel] || [];
      g.innerHTML = '<div class="chips">' + ds.map(function (d) { return '<button class="chip' + (d.iso === diaSel ? ' sel' : '') + (porDia[d.iso] ? '' : ' vac') + '" data-d="' + d.iso + '"><small>' + esc(d.iso === H.hoy ? 'hoy' : d.d) + '</small><b>' + d.n + '</b>' + (porDia[d.iso] ? '<i></i>' : '') + '</button>'; }).join('') + '</div>' +
        '<div class="lista">' + (xs.length ? xs.map(tarjeta).join('') : '<div class="vacio">Este día no hay clases.</div>') + '</div>';
      g.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { diaSel = b.dataset.d; pintar(); }; });
    }
    g.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { var c = H.clases.filter(function (x) { return x.k === b.dataset.k; })[0]; if (c) reservar(c); }; });
    g.querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { cancelar(b.dataset.cancel); }; });
  }

  function hoja(html) { $('#hoja-c').innerHTML = html; $('#hoja').classList.add('on'); }
  function cerrar() { $('#hoja').classList.remove('on'); }
  $('#hoja').onclick = function (e) { if (e.target.id === 'hoja' || e.target.hasAttribute('data-cerrar')) cerrar(); };

  function login(k) {
    if (k) pendiente = k;
    hoja('<h3>Entrá para reservar</h3><div class="sub">Si es tu primera vez, se crea tu cuenta. Si ya tenés, poné tu WhatsApp y tu PIN.</div>' +
      (D.codigo && !S.a ? '<div class="campo"><span>Código del estudio</span><input id="l-cod" autocomplete="off" placeholder="Te lo pasa el estudio"></div>' : '') +
      '<div class="campo"><span>Nombre y apellido</span><input id="l-nom" autocomplete="name" maxlength="60" value="' + esc(S.nombre || '') + '"><small>Solo si es tu primera vez.</small></div>' +
      '<div class="campo"><span>WhatsApp</span><input id="l-wa" inputmode="tel" autocomplete="tel" placeholder="11 2345 6789"><small>Con código de área, sin 0 ni 15.</small></div>' +
      '<div class="campo"><span>PIN de 4 números</span><input id="l-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" style="letter-spacing:.4em"><small>La primera vez lo elegís vos. Sirve para entrar desde otro celular.</small></div>' +
      '<label class="ck"><input type="checkbox" id="l-ok"><span>Acepto que ' + esc(D.nombre) + ' guarde mi nombre y WhatsApp solo para gestionar mis clases y avisarme cambios. Puedo pedir la baja cuando quiera (Ley 25.326).</span></label>' +
      '<button class="btn acc full" id="l-env">Entrar</button><div class="err" id="l-err"></div>');
    $('#l-env').onclick = function () {
      var b = $('#l-env'); if ($('#l-cod')) { S.a = $('#l-cod').value.trim(); guardar(); }
      b.disabled = true; b.textContent = 'Entrando…'; $('#l-err').textContent = '';
      api({ accion: 'cl_entrar', nombre: $('#l-nom').value, whatsapp: $('#l-wa').value, pin: $('#l-pin').value, acepta: $('#l-ok').checked }).then(function (r) {
        b.disabled = false; b.textContent = 'Entrar';
        if (!r.ok) { $('#l-err').textContent = r.error; return; }
        S.wa = r.wa; S.tk = r.tk; S.nombre = r.nombre; guardar(); cerrar(); cargar(); if (tab === 'mis') mis();
      }).catch(function () { b.disabled = false; b.textContent = 'Entrar'; $('#l-err').textContent = 'Sin conexión. Probá de nuevo.'; });
    };
  }

  function reservar(c) {
    if (!S.wa) return login(c.k);
    var lleno = c.libres <= 0, cr = H.yo && H.yo.creditos;
    var costo = lleno ? 'Si se libera un lugar, te pasamos a la clase' + (cr ? ' y se usa 1 clase de tu pack' : '') + '.' : cr ? 'Usa 1 de tus ' + cr.resto + ' clases.' : (c.precio ? 'Se abona en el estudio: ' + plata(c.precio) + '.' : '');
    hoja('<h3>' + esc(c.clase) + '</h3><div class="sub">' + esc(lleno ? 'La clase está completa. Te anotamos en la lista de espera.' : (c.desc || 'Confirmá tu lugar.')) + '</div><div class="res">' +
      '<div><span>Día</span><b>' + esc(fecha(c.iso)) + '</b></div><div><span>Horario</span><b>' + esc(c.hora + ' a ' + c.fin) + '</b></div>' + (c.profe ? '<div><span>Con</span><b>' + esc(c.profe) + '</b></div>' : '') +
      (c.sala ? '<div><span>Sala</span><b>' + esc(c.sala) + '</b></div>' : '') + '</div>' + (costo ? '<div class="sub" style="margin:0 0 12px">' + esc(costo) + (D.cancelar && !lleno ? ' Podés cancelar sin perderla hasta ' + D.cancelar + ' h antes.' : '') + '</div>' : '') +
      '<button class="btn acc full" id="r-ok">' + (lleno ? 'Anotarme en la espera' : 'Confirmar reserva') + '</button><div class="err" id="r-err"></div>');
    $('#r-ok').onclick = function () {
      var b = $('#r-ok'); b.disabled = true; b.textContent = 'Reservando…';
      api({ accion: 'cl_anotar', k: c.k, espera: lleno }).then(function (r) {
        if (r.sesion) { S = { a: S.a }; guardar(); cuenta(); return login(c.k); }
        if (!r.ok) { b.disabled = false; b.textContent = r.lleno ? 'Anotarme en la espera' : 'Probar de nuevo'; $('#r-err').innerHTML = esc(r.error) + (r.sinClases && D.wa ? ' <a style="text-decoration:underline" target="_blank" rel="noopener" href="https://wa.me/' + D.wa + '?text=' + encodeURIComponent('Hola! Soy ' + (S.nombre || '') + ', quiero cargar más clases.') + '">Escribir al estudio</a>' : ''); if (r.lleno) { c.libres = 0; b.onclick = null; reservar(c); } return; }
        hoja('<div class="ok-g"><div class="tk">' + ICK + '</div><h3>' + (r.espera ? 'Estás en la lista de espera' : '¡Tenés tu lugar!') + '</h3><div class="sub">' + esc(r.espera ? 'Si alguien cancela, pasás a la clase y lo vas a ver en Mis clases.' : (r.mensaje || 'Te esperamos.')) + '</div></div>' +
          '<div class="res"><div><span>Clase</span><b>' + esc(r.clase) + '</b></div><div><span>Cuándo</span><b>' + esc(r.fecha + ' · ' + r.hora) + '</b></div>' + (r.profe ? '<div><span>Con</span><b>' + esc(r.profe) + '</b></div>' : '') +
          (r.creditos ? '<div><span>Te quedan</span><b>' + r.creditos.resto + (r.creditos.resto === 1 ? ' clase' : ' clases') + '</b></div>' : '') + '</div>' +
          (r.espera ? '' : '<a class="btn sec full" target="_blank" rel="noopener" href="' + cal(r) + '">Agregar a mi calendario</a><div style="height:8px"></div>') + '<button class="btn full" data-cerrar>Listo</button>');
        cargar();
      }).catch(function () { b.disabled = false; b.textContent = 'Probar de nuevo'; $('#r-err').textContent = 'Sin conexión. No se reservó nada.'; });
    };
  }
  function cal(r) { var p = r.iso.replace(/-/g, ''), a = r.hora.replace(':', '') + '00', z = r.fin.replace(':', '') + '00';
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(r.clase + ' · ' + D.nombre) + '&dates=' + p + 'T' + a + '/' + p + 'T' + z + '&ctz=America/Argentina/Buenos_Aires&location=' + encodeURIComponent(D.dir); }
  function fecha(iso) { var d = H.dias.filter(function (x) { return x.iso === iso; })[0]; return d ? (iso === H.hoy ? 'Hoy' : d.d) + ' ' + d.n + ' ' + d.m : iso; }

  function cancelar(id, igual) {
    hoja('<h3>¿Cancelar la reserva?</h3><div class="sub" id="c-sub">Liberás el lugar para otra persona.</div><button class="btn full" id="c-ok">Sí, cancelar</button><div style="height:8px"></div><button class="btn sec full" data-cerrar>No, dejarla</button><div class="err" id="c-err"></div>');
    $('#c-ok').onclick = function () {
      var b = $('#c-ok'); b.disabled = true; b.textContent = 'Cancelando…';
      api({ accion: 'cl_cancelar', id: id, igual: !!igual }).then(function (r) {
        if (!r.ok && r.tarde) { $('#c-sub').textContent = r.error; b.disabled = false; b.textContent = 'Cancelar igual'; b.onclick = function () { cancelar(id, true); $('#c-ok').click(); }; return; }
        if (!r.ok) { b.disabled = false; b.textContent = 'Sí, cancelar'; $('#c-err').textContent = r.error; return; }
        hoja('<div class="ok-g"><div class="tk">' + ICK + '</div><h3>Listo, cancelada</h3><div class="sub">' + (r.devuelta ? 'Te devolvimos la clase a tu pack.' : 'Gracias por avisar con tiempo.') + '</div></div><button class="btn full" data-cerrar>Cerrar</button>');
        cargar(); if (tab === 'mis') mis();
      }).catch(function () { b.disabled = false; b.textContent = 'Sí, cancelar'; $('#c-err').textContent = 'Sin conexión.'; });
    };
  }

  function mis() {
    var m = $('#t-mis');
    if (!S.wa) { m.innerHTML = '<div class="vacio">Entrá con tu WhatsApp para ver tus clases.</div><div style="text-align:center"><button class="btn acc" id="m-entrar">Entrar</button></div>'; $('#m-entrar').onclick = function () { login(); }; return; }
    m.innerHTML = '<div class="vacio">Cargando…</div>';
    api({ accion: 'cl_mias' }).then(function (r) {
      if (r.sesion) { S = { a: S.a }; guardar(); cuenta(); return mis(); }
      if (!r.ok) { m.innerHTML = '<div class="vacio">' + esc(r.error) + '</div>'; return; }
      var it = function (x, fut) { var p = x.iso.split('-'), dd = x.fecha.split(' ');
        var est = /espera/i.test(x.estado) ? '<span class="tag warn">En espera</span>' : /presente/i.test(x.estado) ? '<span class="tag ok">Fuiste</span>' : /falt/i.test(x.estado) ? '<span class="tag bad">Faltaste</span>' : /cancel/i.test(x.estado) ? '<span class="tag">Cancelada</span>' : fut ? '<span class="tag acc">Reservada</span>' : '<span class="tag">Pasada</span>';
        return '<div class="it"><div class="f"><small>' + esc(dd[0]) + '</small><b>' + (+p[2]) + '</b></div><div class="d"><b>' + esc(x.clase) + '</b><small>' + esc(x.hora + (x.profe ? ' · ' + x.profe : '')) + '</small></div>' + est +
          (fut ? '<button class="x" style="margin-left:4px;font-size:12.5px;color:var(--mut);text-decoration:underline" data-cancel="' + esc(x.id) + '">Cancelar</button>' : '') + '</div>'; };
      m.innerHTML = '<h5>Próximas</h5>' + (r.proximas.length ? r.proximas.map(function (x) { return it(x, true); }).join('') : '<div class="vacio">No tenés clases reservadas.</div>') +
        '<h5>Historial</h5>' + (r.historial.length ? r.historial.map(function (x) { return it(x, false); }).join('') : '<div class="vacio">Acá vas a ver las clases a las que fuiste.</div>') +
        '<div style="text-align:center;margin-top:22px"><button class="x" id="baja" style="font-size:12.5px;color:var(--mut);text-decoration:underline">Dar de baja mi cuenta y mis datos</button></div>';
      m.querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { cancelar(b.dataset.cancel); }; });
      $('#baja').onclick = function () { hoja('<h3>¿Dar de baja tu cuenta?</h3><div class="sub">Dejás de poder reservar desde acá y el estudio deja de usar tus datos para avisos. Tus reservas próximas siguen hasta que las canceles.</div><button class="btn full" id="b-ok">Sí, dar de baja</button><div class="err" id="b-err"></div>');
        $('#b-ok').onclick = function () { api({ accion: 'cl_baja' }).then(function (x) { if (!x.ok) { $('#b-err').textContent = x.error; return; } S = { a: S.a }; guardar(); cerrar(); cuenta(); cargar(); mis(); }); }; };
    }).catch(function () { m.innerHTML = '<div class="vacio">Sin conexión.</div>'; });
  }

  document.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { tab = b.dataset.tab; document.querySelectorAll('[data-tab]').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#t-horarios').hidden = tab !== 'horarios'; $('#t-mis').hidden = tab !== 'mis'; if (tab === 'mis') mis(); }; });
  $('#ant').onclick = function () { if (semana > 0) { semana--; diaSel = null; pintar(); } };
  $('#sig').onclick = function () { semana++; diaSel = null; pintar(); };
  var ancho = innerWidth; addEventListener('resize', function () { if (H && (ancho < 760) !== (innerWidth < 760)) { ancho = innerWidth; pintar(); } });

  var ic = { ses: '<path d="M12 3c-2 3-6 5-6 10a6 6 0 0 0 12 0c0-5-4-7-6-10z"/>', wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>', ig: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.5"/>', map: '<path d="M12 21s-6-5.4-6-11a6 6 0 0 1 12 0c0 5.6-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>' };
  var mas = '';
  var fila = function (href, i, t, s, ext) { return '<a href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '><svg viewBox="0 0 24 24">' + ic[i] + '</svg><span><b>' + esc(t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</span></a>'; };
  if (D.sesiones) mas += fila(D.sesionesLink, 'ses', 'Sesiones individuales', 'Masajes y turnos particulares');
  if (D.wa) mas += fila('https://wa.me/' + D.wa, 'wa', 'WhatsApp', 'Consultas y packs de clases', true);
  if (D.ig) mas += fila('https://instagram.com/' + D.ig, 'ig', 'Instagram', '@' + D.ig, true);
  if (D.maps) mas += fila(D.maps, 'map', 'Cómo llegar', D.dir, true);
  $('#mas').innerHTML = mas;
  cuenta(); cargar();
}

function clHtmlPanel_(D, L, CL) {
  const cfg = D.cfg, k = String(cfg.codigo_panel || '');
  const base = L.pub ? nlLinkLocal_(L.pub, L.slug, '') : '';
  const linkAlumnos = base ? nlLinkLocal_(L.pub, L.slug, /c[oó]digo/i.test(String(clCfg_(D, 'clases_acceso', 'Abierta'))) && cfg.clases_codigo ? 'a=' + encodeURIComponent(String(cfg.clases_codigo).trim()) : '') : '';
  const datos = { slug: L.slug, api: L.api, k, nombre: cfg.nombre_local || '', link: linkAlumnos, pagina: base, sesiones: D.servicios.length > 0,
    agenda: (L.panel || '') + '?l=' + L.slug + '&k=' + k + '&vista=panel' };
  const CX = typeof cxPanel_ === 'function' ? cxPanel_(D, L) : {}; // ClasesCobros.gs: Cobros, Números y QR de presente
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#2A231E">
<title>${tuE_(cfg.nombre_local)} · Clases</title><link rel="manifest" href="?l=${L.slug}&k=${k}&vista=manifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${CL_FUENTES}&display=swap" rel="stylesheet">
<style>${CL_CSS_BASE}
body{background:#F1ECE4}
.bar{background:var(--ink);color:#fff;position:sticky;top:0;z-index:20}
.bar .in{max-width:1180px;margin:0 auto;padding:12px 18px;display:flex;align-items:center;gap:14px}
.bar b.serif{font-size:19px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bar b.serif small{font-family:Figtree,sans-serif;font-size:12px;color:#CDBFB1;margin-left:8px;font-weight:500}
.bar a,.bar button{font-size:13px;font-weight:600;color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:7px 11px;white-space:nowrap}
@media(max-width:700px){.bar .opc{display:none}}
.wrap{max-width:1180px;margin:0 auto;padding:16px 18px 60px}
.tabs{display:flex;gap:6px;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:4px;width:max-content;margin-bottom:16px}
.tabs button{padding:8px 16px;border-radius:10px;font-weight:600;font-size:14px;color:var(--mut)}.tabs button.on{background:var(--ink);color:#fff}
.sem{display:grid;grid-template-columns:40px repeat(7,minmax(0,1fr)) 40px;gap:6px;align-items:stretch;margin-bottom:16px}
.sem>button{border:1px solid var(--line);background:var(--paper);border-radius:12px;font-size:18px}
.sd{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:9px 4px;text-align:center}.sd small{display:block;font-size:11.5px;color:var(--mut);text-transform:capitalize}
.sd b{display:block;font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:21px;line-height:1.15}.sd em{display:block;font-style:normal;font-size:11px;color:var(--mut)}
.sd.sel{background:var(--ink);color:#fff;border-color:var(--ink)}.sd.sel small,.sd.sel em{color:#CDBFB1}.sd.hoy:not(.sel){border-color:var(--acc)}
@media(max-width:640px){.sem{grid-template-columns:32px repeat(7,minmax(0,1fr)) 32px;gap:4px}.sd b{font-size:17px}.sd em{display:none}}
.dia-t{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:4px 0 12px}.dia-t h2{font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:26px}.dia-t small{color:var(--mut);font-size:12.5px}
.cls{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:12px;align-items:start}
@media(max-width:400px){.cls{grid-template-columns:1fr}}
.cc{background:var(--paper);border:1px solid var(--line);border-radius:18px;overflow:hidden}
.cc .cab{display:flex;gap:14px;padding:14px 16px;align-items:flex-start;cursor:pointer}
.cc .hr{font-family:'Young Serif',Georgia,serif;font-size:21px;line-height:1;min-width:58px}.cc .hr small{display:block;font-family:Figtree,sans-serif;font-size:11.5px;color:var(--mut);margin-top:4px}
.cc .tx{flex:1;min-width:0}.cc .tx b{display:block;font-size:15.5px}.cc .tx small{color:var(--mut);font-size:12.5px}
.oc{min-width:74px;text-align:right}.oc b{font-size:17px}.oc b small{color:var(--mut);font-weight:500;font-size:13px}.oc .br{height:5px;border-radius:9px;background:var(--line2);margin-top:6px;overflow:hidden}.oc .br i{display:block;height:100%;background:var(--sage)}
.oc.full .br i{background:var(--acc)}.oc .tag{margin-top:6px}
.cc.susp{opacity:.7}.cc.susp .tx b{text-decoration:line-through}
.ros{border-top:1px solid var(--line2);display:none}.cc.ab .ros{display:block}
.al{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line2)}
.al .nm{flex:1;min-width:0}.al .nm b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.al .nm small{color:var(--mut);font-size:12px}
.al .nm small a{text-decoration:underline;text-underline-offset:2px}
.est{display:flex;gap:4px}.est button{font-size:12px;font-weight:600;border:1px solid var(--line);border-radius:9px;padding:6px 9px;background:#fff}
.est button.on.p{background:var(--sage);border-color:var(--sage);color:#fff}.est button.on.f{background:var(--bad);border-color:var(--bad);color:#fff}
.est .q{color:var(--mut);border-color:transparent;background:none;padding:6px 4px;font-size:16px;line-height:1}
.ros .acc{display:flex;gap:8px;flex-wrap:wrap;padding:12px 16px;background:#FBF7F1}
.ros .acc button{font-size:13px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:10px;padding:8px 12px}
.mini{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;padding:12px 16px;background:#FBF7F1;border-top:1px solid var(--line2)}.mini input{padding:9px 11px;font-size:14px}.mini button{background:var(--ink);color:#fff;border-radius:10px;padding:0 14px;font-weight:600;font-size:13px}
.mini label{grid-column:1/-1;display:flex;gap:8px;align-items:center;font-size:12.5px;color:var(--mut)}.mini label input{width:16px;height:16px;accent-color:var(--acc)}
@media(max-width:520px){.mini{grid-template-columns:1fr}}
.vac{color:var(--mut);font-size:13.5px;padding:14px 16px}
.al-top{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.al-top input{max-width:360px;flex:1}
.tabla{background:var(--paper);border:1px solid var(--line);border-radius:18px;overflow:hidden}
.fila{display:grid;grid-template-columns:1.6fr 1.3fr .6fr 1fr 150px;gap:12px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--line2);font-size:14px}.fila:last-child{border:0}
.fila.h{background:#FBF7F1;font-size:12px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.06em}
.fila b{display:block}.fila small{color:var(--mut);font-size:12px}.fila .ac{display:flex;gap:6px;justify-content:flex-end}.fila .ac button{font-size:12.5px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:9px;padding:6px 10px}
@media(max-width:760px){.fila{grid-template-columns:1fr auto}.fila .c3,.fila .c4,.fila.h{display:none}.fila .c2{grid-column:1}.fila .ac{grid-column:2;grid-row:1/3;flex-direction:column}}
.aviso{background:var(--warn2);color:#6B4A0C;border-radius:14px;padding:12px 14px;font-size:13.5px;margin-bottom:12px}
.aviso a{display:inline-block;margin:6px 8px 0 0;font-weight:600;text-decoration:underline}
.upd{color:#CDBFB1;font-size:12px}
${CX.css || ''}</style></head><body>
<div class="bar"><div class="in"><b class="serif">${tuE_(cfg.nombre_local)}<small id="upd"></small></b>
${CX.barra || ''}<button id="b-link">Link para alumnos</button>${D.servicios.length ? '<a href="' + tuE_(datos.agenda) + '">Sesiones</a>' : ''}${base ? '<a class="opc" target="_blank" rel="noopener" href="' + tuE_(base) + '">Ver página</a>' : ''}</div></div>
<div class="wrap"><div class="tabs"><button class="on" data-t="clases">Clases</button><button data-t="alumnos">Alumnos</button>${CX.tabs || ''}</div>
<section id="v-clases"><div class="sem" id="sem"></div><div id="avisos"></div><div class="dia-t"><h2 id="dia-t"></h2><small id="dia-s"></small></div><div class="cls" id="cls"><div class="vacio">Cargando…</div></div></section>
<section id="v-alumnos" hidden><div class="al-top"><input id="buscar" placeholder="Buscar por nombre o WhatsApp"><button class="btn" id="b-nuevo">+ Nuevo alumno</button></div><div id="alus"><div class="vacio">Cargando…</div></div></section>${CX.secciones || ''}</div>
<div class="hoja" id="hoja"><div class="in" style="position:relative"><button class="cerrar" aria-label="Cerrar" data-cerrar>×</button><div id="hoja-c"></div></div></div>
<script>var D=${tuJ_(datos)};(${clPanelJs_.toString()})();</script>${CX.js || ''}${typeof hoPanelClases_ === 'function' ? hoPanelClases_(D, L) : ''}</body></html>`;
}

function clPanelJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(b) { b.slug = D.slug; b.k = D.k; return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function mover(iso, n) { var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
  function wa(n, txt) { return 'https://wa.me/' + n + (txt ? '?text=' + encodeURIComponent(txt) : ''); }
  var W = null, dia = null, abiertas = {}, carga = 0, A = null;
  function hoja(h) { $('#hoja-c').innerHTML = h; $('#hoja').classList.add('on'); }
  function cerrar() { $('#hoja').classList.remove('on'); }
  $('#hoja').onclick = function (e) { if (e.target.id === 'hoja' || e.target.hasAttribute('data-cerrar')) cerrar(); };

  function cargar() {
    var n = ++carga; $('#upd').textContent = '· actualizando…';
    api({ accion: 'panel_cl_semana', fecha: dia || '' }).then(function (r) {
      if (n !== carga) return;
      if (!r.ok) { $('#cls').innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; }
      W = r; dia = r.iso; $('#upd').textContent = '· ' + r.ahora; pintar();
    }).catch(function () { if (n === carga) $('#upd').textContent = '· sin conexión'; });
  }
  function pintar() {
    $('#sem').innerHTML = '<button data-m="-7" aria-label="Semana anterior">‹</button>' + W.dias.map(function (d) {
      return '<button class="sd' + (d.iso === dia ? ' sel' : '') + (d.iso === W.hoy ? ' hoy' : '') + '" data-d="' + d.iso + '"><small>' + esc(d.d) + '</small><b>' + d.n + '</b><em>' + (d.clases ? d.anotados + ' anot.' : '—') + '</em></button>'; }).join('') +
      '<button data-m="7" aria-label="Semana siguiente">›</button>';
    $('#sem').querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { dia = b.dataset.d; cargar(); }; });
    $('#sem').querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { dia = mover(dia, +b.dataset.m); cargar(); }; });
    var lb = W.label.charAt(0).toUpperCase() + W.label.slice(1); $('#dia-t').textContent = W.iso === W.hoy ? 'Hoy, ' + W.label : lb;
    var tot = W.clases.reduce(function (s, c) { return s + c.lista.filter(function (x) { return !/espera/i.test(x.estado); }).length; }, 0);
    $('#dia-s').textContent = W.clases.length ? W.clases.length + (W.clases.length === 1 ? ' clase' : ' clases') + ' · ' + tot + ' anotados' : '';
    if (!W.clases.length) { $('#cls').innerHTML = '<div class="vacio" style="grid-column:1/-1">Este día no hay clases. Se cargan en la pestaña Clases de la planilla.</div>'; return; }
    $('#cls').innerHTML = W.clases.map(caja).join('');
    $('#cls').querySelectorAll('[data-ab]').forEach(function (b) { b.onclick = function () { var k = b.dataset.ab; abiertas[k] = abiertas[k] === false; b.closest('.cc').classList.toggle('ab', abiertas[k] !== false); }; });
    $('#cls').querySelectorAll('[data-est]').forEach(function (b) { b.onclick = function () { estado(b.dataset.id, b.dataset.est, b); }; });
    $('#cls').querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { anotar(b.dataset.add, b.closest('.cc')); }; });
    $('#cls').querySelectorAll('[data-susp]').forEach(function (b) { b.onclick = function () { suspender(b.dataset.susp, b.dataset.vol === '1'); }; });
    $('#cls').querySelectorAll('[data-quitar]').forEach(function (b) { b.onclick = function () { if (b.dataset.seg !== '1') { b.dataset.seg = '1'; b.textContent = '¿Quitar?'; b.style.color = 'var(--bad)'; return; } estado(b.dataset.quitar, 'Cancelado', b); }; });
  }
  function caja(c) {
    var anot = c.lista.filter(function (x) { return !/espera/i.test(x.estado); }), esp = c.lista.length - anot.length, pct = Math.min(100, Math.round(anot.length / c.cupo * 100));
    var meta = [c.profe, c.sala, c.nivel].filter(Boolean).map(esc).join(' · ');
    var pasada = W.iso < W.hoy || (W.iso === W.hoy && c.hora <= W.ahora);
    var filas = c.lista.length ? c.lista.map(function (x) {
      var e = /espera/i.test(x.estado);
      return '<div class="al"><div class="nm"><b>' + esc(x.nombre) + (x.nuevo ? ' <span class="tag acc">Nuevo</span>' : '') + '</b><small>' + (x.wa ? '<a target="_blank" rel="noopener" href="' + wa(x.wa) + '">WhatsApp</a>' : 'Sin WhatsApp') +
        (x.resto !== null ? ' · le quedan ' + x.resto : '') + (x.origen === 'Panel' ? ' · cargado acá' : '') + '</small></div><div class="est">' +
        (e ? '<span class="tag warn">En espera</span><button data-est="Anotado" data-id="' + esc(x.id) + '">Pasar</button>'
          : '<button class="p' + (/presente/i.test(x.estado) ? ' on' : '') + '" data-est="' + (/presente/i.test(x.estado) ? 'Anotado' : 'Presente') + '" data-id="' + esc(x.id) + '">Vino</button><button class="f' + (/falt/i.test(x.estado) ? ' on' : '') + '" data-est="' + (/falt/i.test(x.estado) ? 'Anotado' : 'Faltó') + '" data-id="' + esc(x.id) + '">Faltó</button>') +
        '<button class="q" data-quitar="' + esc(x.id) + '" title="Quitar de la clase">×</button></div></div>'; }).join('') : '<div class="vac">Todavía no se anotó nadie.</div>';
    return '<div class="cc' + (abiertas[c.k] !== false ? ' ab' : '') + (c.susp ? ' susp' : '') + '"><div class="cab" data-ab="' + esc(c.k) + '"><div class="hr">' + esc(c.hora) + '<small>a ' + esc(c.fin) + '</small></div><div class="tx"><b>' + esc(c.clase) + '</b><small>' + meta + '</small></div>' +
      '<div class="oc' + (anot.length >= c.cupo ? ' full' : '') + '">' + (c.susp ? '<span class="tag">Suspendida</span>' : '<b>' + anot.length + '<small>/' + c.cupo + '</small></b><div class="br"><i style="width:' + pct + '%"></i></div>' + (esp ? '<span class="tag warn">' + esp + ' en espera</span>' : '')) + '</div></div>' +
      '<div class="ros">' + filas + (c.susp ? '<div class="acc"><button data-susp="' + esc(c.k) + '" data-vol="1">Volver a abrir la clase</button></div>' :
        '<div class="acc"><button data-add="' + esc(c.k) + '">+ Anotar a alguien</button>' + (pasada ? '' : '<button data-susp="' + esc(c.k) + '">Suspender esta clase</button>') + '</div>') + '</div></div>';
  }
  function estado(id, est, b) {
    b.disabled = true;
    api({ accion: 'panel_cl_estado', id: id, estado: est }).then(function (r) {
      if (!r.ok) { b.disabled = false; alerta(r.error); return; }
      if (r.pasaron && r.pasaron.length) avisoPasaron(r.pasaron);
      cargar();
    }).catch(function () { b.disabled = false; alerta('Sin conexión.'); });
  }
  function alerta(t) { $('#upd').textContent = '· ' + t; }
  function avisoPasaron(xs) {
    $('#avisos').innerHTML = '<div class="aviso">Se liberó un lugar y pasó de la lista de espera: ' + xs.map(function (x) { return '<b>' + esc(x.nombre) + '</b>'; }).join(', ') + '. Avisale:<br>' +
      xs.map(function (x) { return '<a target="_blank" rel="noopener" href="' + wa(x.wa, 'Hola ' + String(x.nombre).split(' ')[0] + '! Se liberó un lugar y ya estás anotado/a en la clase. Te esperamos en ' + D.nombre + '.') + '">WhatsApp a ' + esc(String(x.nombre).split(' ')[0]) + '</a>'; }).join('') + '</div>';
  }
  function anotar(k, cc) {
    var prev = cc.querySelector('.mini'); if (prev) { prev.remove(); return; }
    var f = document.createElement('div'); f.className = 'mini';
    f.innerHTML = '<input placeholder="Nombre" maxlength="60"><input placeholder="WhatsApp (opcional)" inputmode="tel"><button>Anotar</button><label><input type="checkbox" checked> Descontar del pack si tiene</label><div class="err" style="grid-column:1/-1"></div>';
    cc.querySelector('.ros').appendChild(f); f.querySelector('input').focus();
    var igual = false;
    f.querySelector('button').onclick = function () {
      var b = this, ins = f.querySelectorAll('input'); b.disabled = true;
      api({ accion: 'panel_cl_anotar', k: k, nombre: ins[0].value, whatsapp: ins[1].value, credito: ins[2].checked, igual: igual }).then(function (r) {
        b.disabled = false;
        if (!r.ok) { f.querySelector('.err').textContent = r.error; if (r.lleno) { igual = true; b.textContent = 'Sumar igual'; } return; }
        abiertas[k] = true; cargar();
      }).catch(function () { b.disabled = false; f.querySelector('.err').textContent = 'Sin conexión.'; });
    };
  }
  function suspender(k, volver) {
    var c = W.clases.filter(function (x) { return x.k === k; })[0]; if (!c) return;
    if (volver) { api({ accion: 'panel_cl_suspender', k: k, volver: true }).then(function () { cargar(); }); return; }
    var n = c.lista.length;
    hoja('<h3>Suspender ' + esc(c.clase) + '</h3><div class="sub">' + esc(W.label + ' · ' + c.hora) + '. ' + (n ? 'Se cancelan las ' + n + ' reservas y se devuelven las clases del pack. Después te damos los links para avisarles.' : 'No hay nadie anotado.') + '</div>' +
      '<div class="campo"><span>Motivo (opcional)</span><input id="s-mot" maxlength="80" placeholder="Feriado, la profe está enferma…"></div><button class="btn full" id="s-ok" style="background:var(--bad)">Suspender la clase</button><div class="err" id="s-err"></div>');
    $('#s-ok').onclick = function () {
      var b = $('#s-ok'); b.disabled = true; b.textContent = 'Suspendiendo…';
      api({ accion: 'panel_cl_suspender', k: k, motivo: $('#s-mot').value }).then(function (r) {
        if (!r.ok) { b.disabled = false; b.textContent = 'Suspender la clase'; $('#s-err').textContent = r.error; return; }
        hoja('<h3>Clase suspendida</h3><div class="sub">' + (r.avisar.length ? 'Avisales por WhatsApp (el mensaje ya va escrito):' : 'No había nadie para avisar.') + '</div>' +
          r.avisar.map(function (x) { return '<a class="btn sec full" style="margin-bottom:8px" target="_blank" rel="noopener" href="' + wa(x.wa, r.texto) + '">Avisar a ' + esc(x.nombre) + '</a>'; }).join('') + '<button class="btn full" data-cerrar>Listo</button>');
        cargar();
      }).catch(function () { b.disabled = false; b.textContent = 'Suspender la clase'; $('#s-err').textContent = 'Sin conexión.'; });
    };
  }

  // Alumnos
  function alumnos() { api({ accion: 'panel_cl_alumnos' }).then(function (r) { if (!r.ok) { $('#alus').innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; } A = r.alumnos; filtrar(); }); }
  function filtrar() {
    var q = $('#buscar').value.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    var xs = A.filter(function (a) { return !q || String(a.nombre).toLowerCase().indexOf(q) >= 0 || (qd && a.wa.indexOf(qd) >= 0); });
    $('#alus').innerHTML = '<div class="tabla"><div class="fila h"><span>Alumno</span><span>Pack</span><span>Próximas</span><span>Asistencia</span><span></span></div>' + (xs.length ? xs.map(function (a) {
      var c = a.creditos, pk = c ? '<b>' + c.resto + (c.pack ? '/' + c.pack : '') + ' clases</b><small>' + esc(c.plan || '') + (c.vence ? ' · vence ' + esc(c.vence) : '') + (c.vencido ? ' · vencido' : '') + '</small>' : '<small>' + esc(a.plan || 'Sin pack') + '</small>';
      return '<div class="fila"' + (a.baja ? ' style="opacity:.55"' : '') + '><div><b>' + esc(a.nombre) + (a.baja ? ' <span class="tag">Baja</span>' : '') + '</b><small><a target="_blank" rel="noopener" href="' + wa(a.wa) + '">' + esc(a.wa) + '</a>' + (a.pin ? '' : ' · sin PIN') + '</small></div>' +
        '<div class="c2">' + pk + '</div><div class="c3">' + (a.prox || '—') + '</div><div class="c4"><small>' + a.presentes + ' vino · ' + a.faltas + ' faltó' + (a.ultima ? '<br>Última: ' + esc(a.ultima) : '') + '</small></div>' +
        '<div class="ac"><button data-pack="' + esc(a.wa) + '">+ Pack</button><button data-mas="' + esc(a.wa) + '">Más</button></div></div>'; }).join('') : '<div class="vac">' + (A.length ? 'No hay alumnos con esa búsqueda.' : 'Todavía no hay alumnos. Se crean solos cuando alguien se anota.') + '</div>') + '</div>';
    $('#alus').querySelectorAll('[data-pack]').forEach(function (b) { b.onclick = function () { pack(b.dataset.pack); }; });
    $('#alus').querySelectorAll('[data-mas]').forEach(function (b) { b.onclick = function () { mas(b.dataset.mas); }; });
  }
  function porWa(w) { return A.filter(function (a) { return a.wa === w; })[0]; }
  function pack(w) {
    var a = porWa(w), c = a.creditos, hoy = new Date(), v = new Date(hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate()).toISOString().slice(0, 10);
    hoja('<h3>Cargar pack</h3><div class="sub">' + esc(a.nombre) + (c && c.resto > 0 && !c.vencido ? ' · hoy le quedan ' + c.resto + '. Se suman.' : '') + '</div>' +
      '<div class="campo"><span>Cuántas clases</span><div style="display:flex;gap:6px;margin-bottom:8px">' + [4, 8, 12].map(function (n) { return '<button class="btn sec" data-n="' + n + '" style="flex:1;padding:10px">' + n + '</button>'; }).join('') + '</div><input id="p-n" inputmode="numeric" placeholder="Otra cantidad"></div>' +
      '<div class="campo"><span>Nombre del plan (opcional)</span><input id="p-plan" maxlength="40" placeholder="Pack 8 clases"></div><div class="campo"><span>Vencen el</span><input id="p-v" type="date" value="' + v + '"><small>Vacío = no vencen.</small></div>' +
      '<button class="btn acc full" id="p-ok">Cargar</button><div style="height:8px"></div><button class="btn sec full" id="p-sin">Sin pack (paga cada clase)</button><div class="err" id="p-err"></div>');
    document.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { $('#p-n').value = b.dataset.n; }; });
    var env = function (sin) { var b = $('#p-ok'); b.disabled = true;
      api({ accion: 'panel_cl_pack', wa: w, clases: $('#p-n').value, vence: $('#p-v').value, plan: $('#p-plan').value, sinPack: !!sin }).then(function (r) { b.disabled = false; if (!r.ok) { $('#p-err').textContent = r.error; return; } cerrar(); alumnos(); }).catch(function () { b.disabled = false; $('#p-err').textContent = 'Sin conexión.'; }); };
    $('#p-ok').onclick = function () { env(false); }; $('#p-sin').onclick = function () { env(true); };
  }
  function mas(w) {
    var a = porWa(w);
    hoja('<h3>' + esc(a.nombre) + '</h3><div class="sub">' + esc(a.wa) + (a.notas ? ' · ' + esc(a.notas) : '') + '</div>' +
      '<a class="btn sec full" target="_blank" rel="noopener" href="' + wa(a.wa) + '">Escribirle por WhatsApp</a><div style="height:8px"></div>' +
      (D.link ? '<a class="btn sec full" target="_blank" rel="noopener" href="' + wa(a.wa, 'Hola ' + String(a.nombre).split(' ')[0] + '! Desde acá reservás tus clases en ' + D.nombre + ': ' + D.link) + '">Mandarle el link para reservar</a><div style="height:8px"></div>' : '') +
      '<button class="btn sec full" id="x-pin">Reiniciar PIN</button><div class="sub" style="margin:6px 0 10px;font-size:12px">La próxima vez que entre, elige uno nuevo.</div>' +
      '<button class="btn sec full" id="x-baja">' + (a.baja ? 'Volver a activar' : 'Dar de baja') + '</button><div class="err" id="x-err"></div>');
    $('#x-pin').onclick = function () { api({ accion: 'panel_cl_pin', wa: w }).then(function (r) { if (!r.ok) { $('#x-err').textContent = r.error; return; } $('#x-pin').textContent = 'PIN reiniciado'; $('#x-pin').disabled = true; alumnos(); }); };
    $('#x-baja').onclick = function () { var b = this; if (!a.baja && b.dataset.seg !== '1') { b.dataset.seg = '1'; b.textContent = '¿Seguro? Tocá de nuevo'; return; }
      api({ accion: 'panel_cl_baja', wa: w, volver: a.baja }).then(function (r) { if (!r.ok) { $('#x-err').textContent = r.error; return; } cerrar(); alumnos(); }); };
  }
  $('#b-nuevo').onclick = function () {
    hoja('<h3>Nuevo alumno</h3><div class="sub">Después le cargás el pack y le mandás el link para reservar.</div><div class="campo"><span>Nombre y apellido</span><input id="n-nom" maxlength="60"></div><div class="campo"><span>WhatsApp</span><input id="n-wa" inputmode="tel" placeholder="11 2345 6789"></div>' +
      '<div class="campo"><span>Notas (opcional)</span><input id="n-not" maxlength="200" placeholder="Lesión de rodilla, viene los martes…"></div><button class="btn acc full" id="n-ok">Guardar</button><div class="err" id="n-err"></div>');
    $('#n-ok').onclick = function () { var b = $('#n-ok'); b.disabled = true;
      api({ accion: 'panel_cl_alumno', nombre: $('#n-nom').value, whatsapp: $('#n-wa').value, notas: $('#n-not').value }).then(function (r) { b.disabled = false; if (!r.ok) { $('#n-err').textContent = r.error; return; } A = null; api({ accion: 'panel_cl_alumnos' }).then(function (x) { A = x.alumnos; filtrar(); pack(r.wa); }); }).catch(function () { b.disabled = false; $('#n-err').textContent = 'Sin conexión.'; }); };
  };
  $('#buscar').oninput = function () { if (A) filtrar(); };
  $('#b-link').onclick = function () {
    if (!D.link) { hoja('<h3>Link para alumnos</h3><div class="sub">Todavía no hay página publicada para este local.</div>'); return; }
    hoja('<h3>Link para alumnos</h3><div class="sub">Mandalo por WhatsApp o ponelo en tu Instagram. Con este link se crean la cuenta y reservan.</div><div class="campo"><input id="lk" readonly value="' + esc(D.link) + '"></div>' +
      '<button class="btn full" id="lk-c">Copiar link</button><div style="height:8px"></div><a class="btn sec full" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent('Ya podés reservar tus clases en ' + D.nombre + ' desde acá: ' + D.link) + '">Compartir por WhatsApp</a>');
    $('#lk-c').onclick = function () { var i = $('#lk'); i.select(); try { navigator.clipboard.writeText(i.value); } catch (e) { document.execCommand('copy'); } this.textContent = 'Copiado'; };
  };
  document.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { document.querySelectorAll('[data-t]').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#v-clases').hidden = b.dataset.t !== 'clases'; $('#v-alumnos').hidden = b.dataset.t !== 'alumnos'; if (b.dataset.t === 'alumnos') alumnos(); }; });
  cargar(); setInterval(function () { if (!document.hidden && !$('#v-clases').hidden) cargar(); }, 90000);
}

// ── Planilla: pestañas nuevas y claves de configuración ──
const CL_ACCENT = '#9A5B3F';
function clPreparar_(ssId) {
  const ss = SpreadsheetApp.openById(ssId), hecho = [], prev = C.accent; C.accent = CL_ACCENT;
  try {
    if (!ss.getSheetByName('Clases')) { tabla(ss, 'Clases', 'Clases', 'Una fila por clase de la semana. Día puede ser "Lunes y miércoles" o "Lunes a viernes". Cupo = lugares por clase.', [
      { n: 'Clase', w: 200, bold: true }, { n: 'Día', w: 190 }, { n: 'Hora', w: 80, textoPlano: true }, { n: 'Duración (min)', w: 110, num: true }, { n: 'Profesor/a', w: 140 },
      { n: 'Cupo', w: 70, num: true }, { n: 'Sala', w: 110 }, { n: 'Nivel', w: 140 }, { n: 'Precio', w: 100, precio: true }, { n: 'Descripción', w: 280, wrap: true }, { n: 'Activa', w: 80, check: true }], [], {}); hecho.push('Clases'); }
    if (!ss.getSheetByName('Inscripciones')) { tabla(ss, 'Inscripciones', 'Inscripciones', 'Quién se anotó a cada clase. Lo llenan la página, el bot y el panel.', [
      { n: 'ID', w: 150, muted: true }, { n: 'Fecha', w: 100, textoPlano: true }, { n: 'Hora', w: 70, textoPlano: true }, { n: 'Clase', w: 180, bold: true }, { n: 'Profesor/a', w: 120 }, { n: 'Nombre', w: 170 },
      { n: 'WhatsApp', w: 140, textoPlano: true }, { n: 'Estado', w: 110, estados: { 'Anotado': C.blue, 'Presente': C.green, 'Faltó': C.red, 'En espera': C.yellow, 'Cancelado': C.grey } },
      { n: 'Usó crédito', w: 100 }, { n: 'Creada', w: 130, textoPlano: true }, { n: 'Origen', w: 90 }, { n: 'Notas', w: 260, wrap: true }], [], {}); hecho.push('Inscripciones'); }
    if (!ss.getSheetByName('Alumnos')) { tabla(ss, 'Alumnos', 'Alumnos', 'Cuentas de tus alumnos. Clases restantes vacío = sin pack (paga cada clase). Datos solo para gestionar clases (Ley 25.326).', [
      { n: 'WhatsApp', w: 140, textoPlano: true }, { n: 'Nombre', w: 180, bold: true }, { n: 'Email', w: 180 }, { n: 'Alta', w: 100, textoPlano: true }, { n: 'Plan', w: 150 },
      { n: 'Clases del pack', w: 110, num: true }, { n: 'Clases restantes', w: 120, num: true }, { n: 'Vence', w: 100, textoPlano: true }, { n: 'Estado', w: 90, estados: { 'Activo': C.green, 'Baja': C.grey } },
      { n: 'Consentimiento', w: 150, muted: true }, { n: 'PIN', w: 90, muted: true }, { n: 'Notas', w: 260, wrap: true }], [], {}); hecho.push('Alumnos'); }
  } finally { C.accent = prev; }
  // Claves de configuración que faltan (debajo de todo, con su encabezado)
  const cf = ss.getSheetByName('Configuración'), claves = cf.getRange(1, 1, cf.getLastRow(), 1).getValues().map(r => String(r[0]));
  const faltan = CL_CFG.filter(f => f[0] && claves.indexOf(f[0]) < 0);
  if (faltan.length) {
    let row = cf.getLastRow() + 1;
    if (cf.getMaxRows() < row + faltan.length + 2) cf.insertRowsAfter(cf.getMaxRows(), faltan.length + 4);
    cf.getRange(row, 2, 1, 3).setValues([['Clases', '', '']]).setBackground('#FBF7F1').setFontColor(CL_ACCENT).setFontWeight('bold').setFontSize(11); cf.setRowHeight(row, 38); row++;
    faltan.forEach(f => {
      cf.getRange(row, 1, 1, 4).setValues([[f[0], f[1], f[2], f[3]]]); cf.setRowHeight(row, 32);
      const c = cf.getRange(row, 3); c.setBackground('#FFFDF9').setFontWeight('bold').setHorizontalAlignment('left');
      if (f[4]) c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(f[4], true).setAllowInvalid(false).build()); else c.clearDataValidations();
      cf.getRange(row, 4).setFontColor('#8A7F75').setFontSize(9).setWrap(true); row++;
    });
    hecho.push('config ' + faltan.length);
  }
  // Tipos de negocio y categorías nuevas en las listas desplegables
  const v = cf.getDataRange().getValues();
  v.forEach((r, i) => { if (r[0] === 'tipo_negocio') tuAmpliarLista_(cf.getRange(i + 1, 3), ['Clases / estudio', 'Masajes / terapias']); });
  const sv = ss.getSheetByName('Servicios');
  if (sv) { const top = sv.getRange(3, 1, 1, sv.getLastColumn()).getDisplayValues()[0], j = top.indexOf('Categoría'); if (j >= 0) tuAmpliarLista_(sv.getRange(4, j + 1, sv.getMaxRows() - 3, 1), ['Masajes', 'Terapias', 'Clases particulares', 'Evaluación']); }
  return hecho.join(', ');
}

// Para el alta automática: arma las pestañas y carga las clases que mandó el formulario.
// d.clases = [{ clase, dias, hora, dur, profe, cupo }]
function clAlta_(ss, tipo, d) {
  if (!/clase|masaj|terap/i.test(tipo)) return 0;
  clPreparar_(ss.getId());
  const filas = (Array.isArray(d.clases) ? d.clases : []).slice(0, 60).map(c => {
    const t = s => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@]+/, '').trim();
    const h = tuMin_(c && c.hora);
    return [t(c && c.clase).slice(0, 60), t(c && c.dias).slice(0, 60), h >= 0 ? tuHora_(h) : '', Math.min(Math.max(+(c && c.dur) || 60, 15), 300), t(c && c.profe).slice(0, 40), Math.min(Math.max(+(c && c.cupo) || 10, 1), 200), '', '', '', '', true];
  }).filter(f => f[0] && f[2] && clDias_(f[1]).length);
  if (filas.length) alFilas_(ss, 'Clases', ['Clase', 'Día', 'Hora', 'Duración (min)', 'Profesor/a', 'Cupo', 'Sala', 'Nivel', 'Precio', 'Descripción', 'Activa'], filas);
  return filas.length;
}
// Ajustes extra del alta para clases (se suman a la Configuración).
function clAltaConfig_(tipo, d) {
  if (!/clase/i.test(tipo)) return {};
  const cod = d.clases_codigo_si ? Utilities.getUuid().replace(/-/g, '').slice(0, 6) : '';
  return { clases_acceso: cod ? 'Con código' : 'Abierta', clases_codigo: cod, clases_requiere_pack: d.clases_pack ? 'Sí' : 'No', clases_dias_adelante: 14, clases_cancelar_horas: 6, clases_max_proximas: 8, clases_mensaje: 'Te esperamos. Llegá 10 minutos antes.' };
}

// Prepara la plantilla vacía de turnos con las pestañas de clases (correr una vez desde el editor).
function prepararPlantillaClases() { Logger.log(clPreparar_(nlProp_('TURNOS_PLANTILLA_ID'))); }

// ── Demo (solo editor). Datos ficticios. ──
function crearDemoClases() {
  const pr = PropertiesService.getScriptProperties();
  let id = nlProp_('CLASES_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Clases_DEMO_Estudio_Lumbre', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('CLASES_DEMO_ID', id); }
  tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id);
  Logger.log('pestañas: ' + clPreparar_(id));
  const ss = SpreadsheetApp.openById(id), cid = 'TURN-DEMO-005', hoy = tuHoy_();
  let cod = nlProp_('CLASES_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('CLASES_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Estudio Lumbre', tipo_negocio: 'Clases / estudio', direccion: 'Humboldt 1900, Palermo (dato ficticio)', instagram: '@estudiolumbre.demo',
    whatsapp_local: '5491100000700', telefono_encargado: '5491100000799', mod_turnos: 'Sí', turno_anticipacion_horas: 3, turno_dias_adelante: 21, turno_intervalo_min: 30, turno_cancelar_horas: 12,
    turno_mensaje: 'Te esperamos. Vení con ropa cómoda.', medios_pago: 'Efectivo, transferencia y Mercado Pago', codigo_panel: cod, mod_resena: 'Sí', mod_fidelizacion: 'No', nombre_asistente: 'Lumbre', tono: 'Cercano', email_resumen: '',
    clases_acceso: 'Con código', clases_codigo: 'lumbre', clases_dias_adelante: 14, clases_cancelar_horas: 6, clases_requiere_pack: 'No', clases_max_proximas: 8, clases_mensaje: 'Te esperamos. Llegá 10 minutos antes y traé tu botella de agua.' };
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, false));
  [['Vinyasa yoga', 'Lunes y miércoles', '08:00', 60, 'Inés', 12, 'Sala grande', 'Todos los niveles', 9000, 'Secuencias fluidas con respiración.'],
   ['Vinyasa yoga', 'Lunes y miércoles', '19:00', 60, 'Inés', 12, 'Sala grande', 'Todos los niveles', 9000, 'Secuencias fluidas con respiración.'],
   ['Hatha suave', 'Martes y jueves', '10:00', 60, 'Inés', 10, 'Sala grande', 'Principiantes', 9000, 'Posturas sostenidas, ideal para empezar.'],
   ['Pilates mat', 'Lunes, miércoles y viernes', '18:00', 50, 'Lola', 8, 'Sala chica', 'Todos los niveles', 10000, 'Fuerza de centro y postura.'],
   ['Pilates reformer', 'Martes y jueves', '18:30', 50, 'Lola', 4, 'Sala reformer', 'Intermedio', 14000, 'Con máquina. Cupo reducido.'],
   ['Torno de cerámica', 'Miércoles', '16:00', 120, 'Paz', 6, 'Taller', 'Todos los niveles', 18000, 'Centrado, torneado y terminación. Incluye arcilla.'],
   ['Modelado en cerámica', 'Sábado', '10:30', 120, 'Paz', 8, 'Taller', 'Todos los niveles', 16000, 'Pellizco, placas y lulos. Incluye arcilla.'],
   ['Meditación guiada', 'Viernes', '19:30', 45, 'Tomás', 15, 'Sala grande', 'Abierta', 6000, 'Para bajar un cambio antes del finde.']]
    .forEach((r, i) => nlAgregarOActualizarClase_(ss, i, { Clase: r[0], 'Día': r[1], Hora: r[2], 'Duración (min)': r[3], 'Profesor/a': r[4], Cupo: r[5], Sala: r[6], Nivel: r[7], Precio: r[8], 'Descripción': r[9], Activa: true }));
  [['Masajes', 'Masaje descontracturante', 'Espalda, cuello y hombros', 60, 28000, 'Bruno'], ['Masajes', 'Masaje relajante', 'Cuerpo completo con aceites', 60, 26000, 'Bruno'],
   ['Terapias', 'Reflexología', 'Pies', 45, 22000, 'Bruno'], ['Clases particulares', 'Clase particular de yoga', 'Uno a uno, adaptada a vos', 60, 25000, 'Inés']]
    .forEach(r => nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': r[0], Servicio: r[1], 'Descripción': r[2], 'Duración (min)': r[3], Precio: r[4], 'Precio desde': false, Profesionales: r[5], Online: true, Disponible: true }, true));
  [['Bruno', 'Masajista', '10-19', '10-19', '', '10-19', '10-19', '10-14', ''], ['Inés', 'Profesora de yoga', '', '12-16', '', '12-16', '', '', '']]
    .forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: p[2], Martes: p[3], 'Miércoles': p[4], Jueves: p[5], Viernes: p[6], 'Sábado': p[7], Domingo: p[8], Activo: true }, true));
  const vence = tuDdmm_(tuSumarDias_(hoy, 26));
  const alu = [['5491100000701', 'Camila Ficticia', 'Pack 8 clases', 8, 5], ['5491100000702', 'Martín Demo', 'Pack 4 clases', 4, 1], ['5491100000703', 'Sofía Ejemplo', 'Pase libre', 30, 22],
    ['5491100000704', 'Lucas Prueba', '', '', ''], ['5491100000705', 'Valentina Ficticia', 'Pack 8 clases', 8, 0], ['5491100000706', 'Julián Demo', 'Pack 12 clases', 12, 9], ['5491100000707', 'Agustina Ejemplo', 'Pack 4 clases', 4, 3]];
  alu.forEach(a => nlActualizar_(ss, 'Alumnos', 'WhatsApp', { WhatsApp: a[0], Nombre: a[1], Alta: tuDdmm_(tuSumarDias_(hoy, -40)), Plan: a[2] || 'Paga por clase', 'Clases del pack': a[3], 'Clases restantes': a[4], Vence: a[3] ? vence : '', Estado: 'Activo', Consentimiento: 'Sí (demo)', PIN: clPinHash_('estudio-lumbre', a[0], '1234') }, true));
  // Inscripciones de ejemplo en las próximas clases y en las pasadas
  const CL = clClases_(ss), occ = clOcurrencias_(ss, CL, tuSumarDias_(hoy, -6), 13), ahora = tuAhoraMin_();
  const sh = ss.getSheetByName('Inscripciones'); if (sh.getLastRow() > 3) sh.getRange(4, 1, sh.getLastRow() - 3, sh.getLastColumn()).clearContent();
  let n = 0;
  occ.forEach((o, j) => {
    const pasada = o.iso < hoy || (o.iso === hoy && o.min <= ahora), cuantos = Math.min(o.cupo, [3, 5, 2, 4, 1, 6, 3][j % 7] + (o.cupo <= 4 ? 2 : 0));
    for (let x = 0; x < cuantos; x++) {
      const a = alu[(j + x) % alu.length], lleno = x >= o.cupo;
      nlAgregar_(ss, 'Inscripciones', { ID: 'I-DEMO-' + (++n), Fecha: tuDdmm_(o.iso), Hora: o.hora, Clase: o.clase, 'Profesor/a': o.profe, Nombre: a[1], WhatsApp: a[0],
        Estado: pasada ? (x === 1 && j % 3 === 0 ? 'Faltó' : 'Presente') : lleno ? 'En espera' : 'Anotado', 'Usó crédito': a[3] ? 'Sí' : 'No', Creada: tuDdmm_(o.iso) + ' 09:00', Origen: x % 3 === 0 ? 'Panel' : 'Página' }, 'ID');
    }
  });
  ss.rename('Nodelico_Clases_DEMO_Estudio_Lumbre');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'estudio-lumbre', Nombre: 'Estudio Lumbre (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos', Tipo: 'Clases / estudio', WhatsApp_ID: 'PRUEBA-LUMBRE', Bot_activo: 'Sí' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales']);
  Logger.log('ok ' + id + ' · inscripciones: ' + n + ' · página: ' + nlLinkLocal_(nlProp_('PUB_URL'), 'estudio-lumbre', 'a=lumbre') + ' · panel: ' + nlProp_('PANEL_URL') + '?l=estudio-lumbre&k=' + cod);
}
// En la demo las clases se repiten de nombre (mismo nombre, otro horario): se ubica por número de fila.
function nlAgregarOActualizarClase_(ss, i, obj) {
  const sh = ss.getSheetByName('Clases'), h = nlEncabezados_(sh);
  Object.keys(obj).forEach(k => { const c = h.indexOf(k) + 1; if (c) sh.getRange(4 + i, c).setValue(obj[k]); });
}

// ── Bot de WhatsApp: acciones de clases (las llama botManejar_ en Bot.gs) ──
// bot_clases {slug, wa_id, fecha?, clase?} · bot_clase_anotar {k|fecha+hora+clase, nombre, whatsapp} · bot_clase_mias {whatsapp} · bot_clase_cancelar {id, whatsapp}
function clBot_(R, acc, b) {
  const ss = SpreadsheetApp.openById(R.sheet); if (!ss.getSheetByName('Clases')) return { ok: false, error: 'Este local no tiene clases.' };
  const D = tuDatos_(ss), CL = clClases_(ss), L = { slug: R.slug, cid: D.cfg.comercio_id || R.cid };
  const lock = f => { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } };
  const tel = clTel_(b.whatsapp || b.from || ''), hoy = tuHoy_(), ahora = tuAhoraMin_();
  const occ = () => clOcurrencias_(ss, CL, hoy, clDiasAdelante_(D)).filter(o => o.iso > hoy || o.min > ahora);
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (acc === 'bot_clases') {
    const ins = clInscripciones_(ss), f = typeof botIso_ === 'function' && b.fecha ? botIso_(b.fecha) : '', q = norm(b.clase);
    const dia = occ().filter(o => !f || o.iso === f), pega = o => !q || norm([o.clase, o.profe, o.desc, o.nivel, o.sala].join(' ')).indexOf(q) >= 0;
    const otras = q && !dia.some(pega) && dia.length > 0;
    const xs = (otras ? dia : dia.filter(pega)).slice(0, 12).map(o => {
      const oc = ins.filter(i => i.k === o.k && clOcupa_(i)).length;
      return { k: o.k, dia: tuEtiqueta_(o.iso), fecha: o.iso, hora: o.hora, clase: o.clase, profe: o.profe, nivel: o.nivel, de_que_se_trata: o.desc.slice(0, 120), libres: o.susp ? 0 : Math.max(o.cupo - oc, 0), suspendida: o.susp || '' };
    });
    const a = tel ? clAlumno_(ss, tel) : null;
    return { ok: true, clases: xs, nota: otras ? 'No hay una clase con ese nombre ese día; estas son todas las de ese día. Fijate si alguna es lo que busca (Hatha o Vinyasa son yoga, por ejemplo).' : '', alumno: a ? { nombre: a.nombre, creditos: clCreditos_(a) } : null, link: nlLinkLocal_(nlProp_('PUB_URL'), R.slug, D.cfg.clases_codigo && /c[oó]digo/i.test(String(D.cfg.clases_acceso)) ? 'a=' + D.cfg.clases_codigo : ''),
      regla: 'Ofrecé como mucho 4 clases. Para anotar, usá k. Si no tiene cuenta, se le crea con su WhatsApp; para entrar a la página va a elegir un PIN.' };
  }
  if (acc === 'bot_clase_anotar') {
    if (tel.length < 12) return { ok: false, error: 'Falta el WhatsApp del alumno.' };
    let k = String(b.k || '');
    if (!k && b.fecha && b.hora) { const f = typeof botIso_ === 'function' ? botIso_(b.fecha) : String(b.fecha), h = tuHora_(Math.max(tuMin_(b.hora), 0)), q = norm(b.clase); const o = occ().find(x => x.iso === f && x.hora === h && (!q || norm(x.clase).indexOf(q) >= 0)); if (o) k = o.k; }
    return lock(() => {
      const o = occ().find(x => x.k === k); if (!o) return { ok: false, error: 'No encontré esa clase. Pedí de nuevo los horarios con bot_clases.' };
      if (o.susp) return { ok: false, error: 'Esa clase está suspendida.' };
      let a = clAlumno_(ss, tel);
      if (a && a.baja) return { ok: false, error: 'La cuenta está dada de baja; que hable con el estudio.' };
      const nombre = String(b.nombre || '').trim().slice(0, 60);
      if (!a) { if (nombre.length < 2) return { ok: false, error: 'Pedile nombre y apellido.' }; clGuardarAlumno_(ss, { WhatsApp: tel, Nombre: nombre, Alta: tuDdmm_(hoy), Estado: 'Activo', Consentimiento: 'Sí · por WhatsApp ' + tuDdmm_(hoy) }); a = clAlumno_(ss, tel); }
      const xs = clInscripciones_(ss).filter(i => i.k === k);
      if (xs.some(i => i.wa === tel && (clOcupa_(i) || clEspera_(i)))) return { ok: false, error: 'Ya está anotado/a en esa clase.' };
      const lleno = xs.filter(clOcupa_).length >= o.cupo; if (lleno && !b.espera) return { ok: false, lleno: true, error: 'La clase está completa. Ofrecé la lista de espera (espera: true) u otro horario.' };
      const cr = clCreditos_(a), pide = /^s[ií]/i.test(String(clCfg_(D, 'clases_requiere_pack', 'No')));
      if (!lleno && ((cr && cr.resto <= 0) || (!cr && pide))) return { ok: false, sinClases: true, error: 'No le quedan clases del pack. Derivá al estudio para cargar un pack nuevo.' };
      const usa = !lleno && !!cr, id = 'I-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
      nlAgregar_(ss, 'Inscripciones', { ID: id, Fecha: tuDdmm_(o.iso), Hora: o.hora, Clase: o.clase, 'Profesor/a': o.profe, Nombre: a.nombre, WhatsApp: tel, Estado: lleno ? 'En espera' : 'Anotado', 'Usó crédito': usa ? 'Sí' : 'No', Creada: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Origen: 'WhatsApp' }, 'ID');
      if (usa) clGuardarAlumno_(ss, { WhatsApp: tel, 'Clases restantes': cr.resto - 1 });
      nlAvisar_(L, lleno ? 'clase_espera' : 'clase_anotado', { id, clase: o.clase, fecha: tuEtiqueta_(o.iso), hora: o.hora, nombre: a.nombre, origen: 'WhatsApp' });
      return { ok: true, id, espera: lleno, clase: o.clase, dia: tuEtiqueta_(o.iso), hora: o.hora, profe: o.profe, quedan: usa ? cr.resto - 1 : null, mensaje: String(clCfg_(D, 'clases_mensaje', '')) };
    });
  }
  if (acc === 'bot_clase_mias') {
    if (!tel) return { ok: false, error: 'Falta el WhatsApp.' };
    const a = clAlumno_(ss, tel);
    const xs = clInscripciones_(ss).filter(i => i.wa === tel && (clOcupa_(i) || clEspera_(i)) && (i.iso > hoy || (i.iso === hoy && tuMin_(i.hora) > ahora)))
      .map(i => ({ id: i.id, dia: tuEtiqueta_(i.iso), hora: i.hora, clase: i.clase, estado: i.estado }));
    return { ok: true, proximas: xs, alumno: a ? { nombre: a.nombre, creditos: clCreditos_(a) } : null };
  }
  if (acc === 'bot_clase_cancelar') {
    return lock(() => {
      const i = clInscripciones_(ss).find(x => x.id === String(b.id || '') && x.wa === tel);
      if (!i || !(clOcupa_(i) || clEspera_(i))) return { ok: false, error: 'No encontré esa reserva para este WhatsApp.' };
      const falta = tuMinutosHasta_(i.iso, i.hora); if (falta <= 0) return { ok: false, error: 'La clase ya empezó.' };
      const lim = tuNum_(clCfg_(D, 'clases_cancelar_horas', 6)) * 60, aTiempo = falta >= lim;
      if (clOcupa_(i) && !aTiempo && !b.igual) return { ok: false, tarde: true, error: 'Faltan menos de ' + (lim / 60) + ' h: si cancela, la clase del pack no vuelve. Preguntale si igual quiere (igual: true).' };
      const dev = clCancelarInscripcion_(ss, i, aTiempo, 'Cancelada por WhatsApp' + (aTiempo ? '' : ' (tarde)'));
      clPromover_(ss, L, CL, i.k);
      nlAvisar_(L, 'clase_cancelada', { clase: i.clase, fecha: tuEtiqueta_(i.iso), hora: i.hora, nombre: i.nombre, por: 'WhatsApp' });
      return { ok: true, devuelta: dev };
    });
  }
  return { ok: false, error: 'Acción desconocida.' };
}
// Suma las clases al contexto del bot (lo llama botLocal_ en Bot.gs para locales de turnos).
function clBotContexto_(ss, x, slug) {
  if (!ss.getSheetByName('Clases')) return;
  const CL = clClases_(ss); if (!CL.length) return;
  const D = tuDatos_(ss), cfg = D.cfg, pide = /^s[ií]/i.test(String(clCfg_(D, 'clases_requiere_pack', 'No')));
  const sem = CL.map(c => '- ' + c.clase + ': ' + c.dias.map(d => TU_DIAS[d].toLowerCase()).join(', ') + ' a las ' + c.hora + ' (' + c.dur + ' min' + (c.profe ? ', con ' + c.profe : '') +
    (c.nivel ? ', ' + c.nivel : '') + ', cupo ' + c.cupo + (c.precio ? ', ' + tuPlata_(c.precio) + ' la clase suelta' : '') + ')' + (c.desc ? ' — ' + c.desc : ''));
  const link = nlLinkLocal_(nlProp_('PUB_URL'), slug || '', cfg.clases_codigo && /c[oó]digo/i.test(String(cfg.clases_acceso)) ? 'a=' + cfg.clases_codigo : '');
  x.contexto = (x.contexto || '') + '\n\nCLASES GRUPALES (horario fijo de cada semana; los lugares libres se ven con ver_clases)\n' + sem.join('\n') +
    '\n\nREGLAS DE CLASES\n' + ['Para lugares libres usá ver_clases; para anotar, anotar_en_clase con la k que devuelve ver_clases, después de que confirme clase, día y hora.',
      'Si la clase está completa, ofrecé la lista de espera u otro horario.', 'Se cancela sin perder la clase del pack hasta ' + (tuNum_(clCfg_(D, 'clases_cancelar_horas', 6)) || 0) + ' h antes.',
      pide ? 'Para anotarse hace falta tener clases disponibles en el pack.' : 'Si no tiene pack, la clase se abona en el estudio.',
      'Los packs y pagos los maneja el estudio: si quiere comprar o cargar un pack, avisá a una persona.', 'También puede reservar solo desde la página: ' + link].join(' ');
  x.modulos = Object.assign(x.modulos || {}, { clases: true });
  x.clases = CL.map(c => c.clase).filter((v, i, a) => a.indexOf(v) === i);
}
