// Nodelico · Turnos en Google Calendar (7/12/2026). Prefijo gc. Para todos los planes y todos los rubros.
//
// Qué hace
//   Cada local tiene su propio calendario "Turnos · <local>" en la cuenta de Nodelico. Cada 10 minutos
//   gcSincronizar lee la planilla de cada local y deja el calendario igual a la planilla:
//     · Turnos (peluquería, estética, barbería, canchas, sesiones): un evento por turno.
//     · Reservas (restaurantes, bares, cafés): un evento por reserva, con la duración de reserva_duracion_min.
//     · Inscripciones (clases): un evento por clase con al menos un anotado, con la lista de anotados.
//   Turno nuevo → evento nuevo. Cambio de día, hora, servicio, profesional o estado → se actualiza el evento.
//   Cancelado (o seña vencida) → se borra el evento. No importa por dónde entró: página, bot, panel o planilla.
//   Solo toca eventos que creó él (llevan la etiqueta nid). Lo que el dueño agregue a mano no se toca.
//
// El dueño lo ve en SU Google Calendar
//   Desde el panel (pestaña Calendario en turnos/canchas/clases; arriba de Reservas en restaurantes) escribe su
//   mail de Google y toca Conectar: el calendario se comparte con ese mail (solo lectura) y Google le manda el
//   aviso. También lo puede compartir Facu con el botón del mail de alta o con gcCompartir('slug', 'mail').
//   Compartir usa el servicio avanzado "Google Calendar API" (Calendar), que hay que tener agregado en Servicios.
//
// Cada profesional ve SUS turnos en su Google Calendar (10/12/2026)
//   Si en Profesionales la persona tiene Mail (se carga en el alta, en Horarios o en la pestaña Calendario del panel),
//   se le arma un calendario propio "Turnos · <persona> · <local>" con solo sus turnos (o sus clases) y se le comparte
//   solo lectura: Google le manda un mail y desde ahí lo ve en su celular. Si se borra o cambia el mail, se le saca
//   el acceso (y al nuevo mail se le comparte). Si la persona deja de tener mail, su calendario se borra.
//
// Instalar: correr gcInstalar() una vez (pide el permiso de Calendar la primera vez).
// Probar a mano: gcSincronizarLocal('estudio-bruma') · Estado: gcEstado()
//
// Datos personales (Ley 25.326): el calendario es privado de Nodelico y se comparte solo con el dueño del local.
// Lleva lo mínimo para atender: nombre, servicio, profesional, WhatsApp y notas del turno.

var GC_ATRAS = 7, GC_ADELANTE = 120, GC_MAX_CAMBIOS = 250, GC_MIN = 10, GC_COMPLETA = 60;
// Lecturas: no avisan al Calendar (lo mismo que contesta el motor rápido, más páginas y estado).
var GC_LECTURAS = {};
['panel_agenda', 'panel_clientes', 'panel_numeros', 'panel_ficha', 'panel_tecnica', 'panel_bot', 'panel_cj_dia', 'panel_cj_productos', 'panel_cj_equipo', 'panel_cj_historial',
  'panel_cl_semana', 'panel_cl_alumnos', 'panel_cl_alumno', 'panel_cl_cobros', 'panel_cl_numeros', 'panel_aq_todo', 'panel_aq_ficha', 'panel_aq_ev_ver', 'panel_aq_servicios',
  'panel_ap_actas', 'panel_ap_acta', 'panel_ap_duenios', 'panel_ap_facturas', 'panel_ap_vencimientos', 'panel_ca_caja', 'panel_ca_fijos', 'panel_gc_ver', 'panel_ho_ver',
  'panel_ho_clases', 'panel_lv_tablero', 'panel_sv_ver', 'panel_espera', 'salon_datos', 'salon_resumen', 'salon_reservas', 'salon_caja', 'salon_promos', 'salon_costos',
  'salon_clientes', 'salon_ajustes', 'salon_horario', 'salon_numeros', 'salon_equipo', 'salon_historial', 'ac_estado', 'tu_galeria', 'plan_ver'
].forEach(function (a) { GC_LECTURAS[a] = 1; });

// Lo llama doPost/doGet (Pagina_Local.gs) con cada pedido: si puede escribir en un local, lo marca para la próxima vuelta
// del Calendar (caché 6 h). No toca planillas ni Drive: cuesta ~5 ms. Nunca corta el pedido.
function gcAnotar_(b, q) {
  try {
    b = b || {}; q = q || {};
    var acc = String(b.accion || q.accion || ''), slug = String(b.slug || (b.params || {}).slug || q.slug || b.l || q.l || '').toLowerCase().trim().slice(0, 60);
    if (!acc || !slug || GC_LECTURAS[acc] || /^(ad_|alta_)/.test(acc)) return false;
    CacheService.getScriptCache().put('gcs_' + slug, String(Date.now()), 21600);
    return true;
  } catch (x) { return false; }
}
function gcHoyDistinto_(ms) { return !ms || Utilities.formatDate(new Date(ms), NL_TZ, 'yyyy-MM-dd') !== tuHoy_(); }
var GC_COLOR = { normal: '7', pendiente: '5', llego: '10', falto: '8' }; // azul, amarillo, verde, gris (EventColor de CalendarApp)

// ═══ Instalación y corrida ═══
function gcInstalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'gcSincronizar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('gcSincronizar').timeBased().everyMinutes(GC_MIN).create();
  var r = gcSincronizar();
  Logger.log('Listo: los turnos se pasan a Google Calendar cada ' + GC_MIN + ' minutos. ' + JSON.stringify(r));
  return r;
}

function gcSincronizar() {
  // No usa el candado de la página/panel (los dejaría esperando): una marca en caché evita dos corridas juntas.
  var cache = CacheService.getScriptCache(); if (cache.get('gc_corriendo')) return { ocupado: true };
  cache.put('gc_corriendo', '1', 330);
  var t0 = Date.now(), out = { locales: 0, cambios: 0, errores: [] }, lista = gcLocales_();
  var pr = PropertiesService.getScriptProperties(), desde = +(pr.getProperty('GC_SIGUE') || 0);
  // Por aviso (10/12, pensado para cientos de locales): cada 10 min solo se miran los locales que recibieron un pedido que
  // escribe (turno, reserva, cambio desde el panel o el bot: gcAnotar_). La vuelta completa, que también agarra lo que el
  // dueño cambia a mano en la planilla y el cambio de día, va cada GC_COMPLETA minutos.
  var ultima = +(pr.getProperty('GC_ULTIMA_COMPLETA') || 0), completa = desde > 0 || t0 - ultima >= GC_COMPLETA * 60000 || gcHoyDistinto_(ultima);
  var marcas = {};
  if (!completa) {
    marcas = cache.getAll(lista.map(function (L) { return 'gcs_' + L.slug; })) || {};
    lista = lista.filter(function (L) { return marcas['gcs_' + L.slug]; });
    out.porAviso = true;
  }
  for (var i = 0; i < lista.length; i++) {
    var j = (i + desde) % lista.length;
    if (Date.now() - t0 > 4 * 60 * 1000) { pr.setProperty('GC_SIGUE', String(j)); out.corto = true; break; }
    try {
      var r = gcSincLocal_(lista[j]); out.locales++; out.cambios += r.cambios || 0;
      // La marca se borra solo si es de antes de esta vuelta (un pedido que está escribiendo ahora se mira en la próxima).
      var m = +(marcas['gcs_' + lista[j].slug] || 0); if (m && m < t0 - 60000) cache.remove('gcs_' + lista[j].slug);
    }
    catch (e) { out.errores.push(lista[j].slug + ': ' + (e && e.message || e)); gcGuardarEstado_(lista[j].slug, { error: String(e && e.message || e).slice(0, 200) }); }
  }
  if (!out.corto) { pr.deleteProperty('GC_SIGUE'); if (completa) pr.setProperty('GC_ULTIMA_COMPLETA', String(t0)); }
  cache.remove('gc_corriendo');
  if (out.errores.length) console.log('gcSincronizar: ' + out.errores.join(' | '));
  return out;
}

// Para probar a mano un solo local: gcSincronizarLocal('estudio-bruma')
function gcSincronizarLocal(slug) {
  var L = gcLocales_().filter(function (x) { return x.slug === String(slug).toLowerCase(); })[0];
  if (!L) throw new Error('No encontré ' + slug + ' en Nodelico_Locales.');
  var r = gcSincLocal_(L, true); Logger.log(JSON.stringify(r)); return r;
}

function gcEstado() {
  var p = PropertiesService.getScriptProperties().getProperties(), out = {};
  Object.keys(p).forEach(function (k) { if (k.indexOf('GC_E_') === 0) out[k.slice(5)] = JSON.parse(p[k]); });
  Logger.log(JSON.stringify(out, null, 1)); return out;
}

// Locales activos del registro.
function gcLocales_() {
  var id = nlProp_('LOCALES_ID'), out = [];
  if (!id) return out;
  nlLeer_(SpreadsheetApp.openById(id), 'Locales').forEach(function (r) {
    var slug = String(r.Slug || '').toLowerCase().trim(), sheet = gcIdDe_(r.Planilla);
    if (!slug || !sheet || /^no$/i.test(String(r.Activo || '').trim())) return;
    out.push({ slug: slug, sheet: sheet, nombre: String(r.Nombre || r.Local || slug).trim(), email: String(r.Email || '').trim().toLowerCase() });
  });
  return out;
}
function gcIdDe_(v) { var s = String(v || '').trim(), m = s.match(/\/d\/([\w-]{20,})/); return m ? m[1] : (/^[\w-]+$/.test(s) ? s : ''); }

// ═══ Qué tiene que haber en el calendario ═══
// Devuelve [{ id, titulo, desc, iso, min, dur, color }] dentro de la ventana (7 días atrás, 120 adelante).
function gcDeseados_(ss) {
  var hoy = tuHoy_(), d0 = tuSumarDias_(hoy, -GC_ATRAS), d1 = tuSumarDias_(hoy, GC_ADELANTE), out = [];
  var dentro = function (iso) { return iso && iso >= d0 && iso <= d1; };
  var txt = function (v) { return String(v == null ? '' : v).trim(); };
  var wa = function (v) { var n = String(v || '').replace(/\D/g, ''); return n.length >= 8 ? '+' + n + ' · https://wa.me/' + n : ''; };
  var lineas = function (xs) { return xs.filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ': ' + x[1]; }).join('\n'); };
  var pie = '\n\nLo cargó Nodelico desde tu panel. Si lo cambiás acá, se vuelve a poner como en el panel.';
  var cfg = {}; nlLeer_(ss, 'Configuración').forEach(function (r) { if (r.Clave) cfg[String(r.Clave).trim()] = r.Valor; });

  // Turnos (peluquería, estética, barbería, canchas, sesiones)
  nlLeer_(ss, 'Turnos').forEach(function (r) {
    var id = txt(r.ID), iso = tuIsoDe_(r.Fecha), min = tuMin_(r.Hora), est = txt(r.Estado);
    if (!id || !dentro(iso) || min < 0 || /cancel|reprogram/i.test(est)) return;
    if (typeof beSenaVencida_ === 'function') { try { if (beSenaVencida_(r, ss)) return; } catch (e) {} }
    var serv = txt(r.Servicio), prof = txt(r.Profesional), nom = txt(r.Nombre) || 'Sin nombre';
    var marca = /se[ñn]a pendiente|pendiente/i.test(est) ? '⏳ ' : /^lleg|atendid|termin/i.test(est) ? '✓ ' : /no vino|falt/i.test(est) ? '✗ ' : '';
    out.push({ id: 't:' + id, iso: iso, min: min, dur: tuNum_(r['Duración (min)']) || 30, prof: prof, pt: marca + nom + (serv ? ' · ' + serv : ''),
      titulo: marca + nom + (serv ? ' · ' + serv : '') + (prof ? ' (' + prof + ')' : ''),
      desc: lineas([['Cliente', nom], ['WhatsApp', wa(r.WhatsApp)], ['Servicio', serv], ['Con', prof], ['Precio', txt(r.Precio)], ['Estado', est], ['Entró por', txt(r.Origen)], ['Notas', txt(r.Notas)], ['Turno', id]]) + pie,
      color: marca === '⏳ ' ? GC_COLOR.pendiente : marca === '✓ ' ? GC_COLOR.llego : marca === '✗ ' ? GC_COLOR.falto : GC_COLOR.normal });
  });

  // Reservas (restaurantes y lugares de gastronomía)
  var durRes = tuNum_(cfg.reserva_duracion_min) || 90;
  nlLeer_(ss, 'Reservas').forEach(function (r) {
    var id = txt(r.ID), iso = tuIsoDe_(r.Fecha), min = tuMin_(r.Hora), est = txt(r.Estado);
    if (!id || !dentro(iso) || min < 0 || /cancel|rechaz/i.test(est)) return;
    var nom = txt(r.Nombre) || 'Sin nombre', pers = txt(r.Personas), sector = txt(r.Sector), mesa = txt(r.Mesa);
    var marca = /pendiente|a confirmar/i.test(est) ? '⏳ ' : /lleg|sentad|vino$/i.test(est) && !/no vino/i.test(est) ? '✓ ' : /no vino/i.test(est) ? '✗ ' : '';
    out.push({ id: 'r:' + id, iso: iso, min: min, dur: durRes,
      titulo: marca + 'Reserva ' + (pers ? pers + ' pers. · ' : '') + nom + (sector ? ' (' + sector + ')' : ''),
      desc: lineas([['Nombre', nom], ['Personas', pers], ['WhatsApp', wa(r.WhatsApp)], ['Sector', sector], ['Mesa', mesa], ['Ocasión', txt(r['Ocasión'])], ['Estado', est], ['Entró por', txt(r.Origen)], ['Notas', txt(r.Notas)], ['Reserva', id]]) + pie,
      color: marca === '⏳ ' ? GC_COLOR.pendiente : marca === '✓ ' ? GC_COLOR.llego : marca === '✗ ' ? GC_COLOR.falto : GC_COLOR.normal });
  });

  // Clases: un evento por clase con anotados
  var ins = nlLeer_(ss, 'Inscripciones');
  if (ins.length) {
    var clases = {};
    if (typeof clClases_ === 'function') { try { clClases_(ss).forEach(function (c) { clases[c.clase + '|' + c.hora] = c; }); } catch (e) {} }
    var grupos = {};
    ins.forEach(function (r) {
      var iso = tuIsoDe_(r.Fecha), min = tuMin_(r.Hora), est = txt(r.Estado) || 'Anotado', clase = txt(r.Clase);
      if (!txt(r.ID) || !dentro(iso) || min < 0 || !clase || !/^(anotad|presente|falt)/i.test(est)) return;
      var k = iso + '|' + tuHora_(min) + '|' + clase;
      (grupos[k] = grupos[k] || { iso: iso, min: min, clase: clase, profe: txt(r['Profesor/a']), gente: [] }).gente.push(txt(r.Nombre) || 'Sin nombre');
    });
    Object.keys(grupos).sort().forEach(function (k) {
      var g = grupos[k], c = clases[g.clase + '|' + tuHora_(g.min)] || {};
      var cuantos = g.clase + ' · ' + g.gente.length + (c.cupo ? '/' + c.cupo : '') + (g.gente.length === 1 ? ' anotado' : ' anotados');
      out.push({ id: 'c:' + k, iso: g.iso, min: g.min, dur: c.dur || 60, prof: g.profe, pt: cuantos,
        titulo: cuantos + (g.profe ? ' (' + g.profe + ')' : ''),
        desc: lineas([['Profe', g.profe], ['Sala', c.sala || '']]) + '\nAnotados:\n' + g.gente.map(function (n) { return '· ' + n; }).join('\n') + pie, color: GC_COLOR.normal });
    });
  }
  out.forEach(function (x) {
    x.h = gcHash_([x.titulo, x.desc, x.iso, x.min, x.dur, x.color].join('|'));
    if (x.pt) x.ph = gcHash_([x.pt, x.desc, x.iso, x.min, x.dur, x.color].join('|'));
  });
  return out;
}

function gcHash_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(s), Utilities.Charset.UTF_8)).slice(0, 16);
}
function gcFecha_(iso, min, tz) { return Utilities.parseDate(iso + ' ' + tuHora_(min), tz, 'yyyy-MM-dd HH:mm'); }

// ═══ Sincronizar un local ═══
function gcSincLocal_(L, forzar) {
  // Velocidad: abrir y leer cada planilla tarda 1-3 s y esto corre cada 10 minutos para todos los locales (40-70 s por vuelta,
  // le sacaba tiempo a páginas y paneles). Si la planilla no cambió desde la última vez, en el mismo día, no se abre.
  // También los locales sin turnos ni calendario (vacio): antes se abrían en cada vuelta (10/12: 50-100 s por vuelta, más de
  // los 90 min por día de activadores que da Google a una cuenta gratis).
  var est = gcLeerEstado_(L.slug), mod = gcModificada_(L.sheet), dia = tuHoy_();
  if (!forzar && mod && est.mod === mod && est.dia === dia && est.huella && (est.cal || est.vacio) && !est.error) return { cambios: 0, igual: true, sinAbrir: true };
  var ss = SpreadsheetApp.openById(L.sheet), tz = ss.getSpreadsheetTimeZone() || NL_TZ;
  var des = gcDeseados_(ss), profes = gcProfes_(ss), conProfes = profes.length || Object.keys(est.p || {}).length;
  var huella = gcHash_(tuHoy_() + '|' + des.map(function (x) { return x.id + x.h; }).join(',') + '|' + profes.map(function (p) { return p.nombre + '=' + p.mail; }).join(','));
  if (!forzar && est.huella === huella && est.cal && !est.error) { gcGuardarEstado_(L.slug, { mod: mod, dia: dia }); return { cambios: 0, igual: true }; }
  if (!des.length && !est.cal && !conProfes) { gcGuardarEstado_(L.slug, { huella: huella, n: 0, cuando: Date.now(), mod: mod, dia: dia, vacio: true }); return { cambios: 0, vacio: true }; }

  var cal = gcCalendario_(L, ss, tz), hoy = tuHoy_();
  var ini = gcFecha_(tuSumarDias_(hoy, -GC_ATRAS), 0, tz), fin = gcFecha_(tuSumarDias_(hoy, GC_ADELANTE + 1), 0, tz);
  var r = { creados: 0, cambiados: 0, borrados: 0, cambios: 0 };
  gcAplicar_(cal, des, tz, r, ini, fin);
  var P = conProfes ? gcSincProfes_(L, ss, tz, des, profes, r, ini, fin) : { p: {}, error: '' };
  var tope = r.creados + r.cambiados + r.borrados >= GC_MAX_CAMBIOS;
  r.cambios = r.creados + r.cambiados + r.borrados;
  // Si se llegó al tope (o falló el calendario de alguien), no se guarda la huella: sigue en la próxima vuelta.
  gcGuardarEstado_(L.slug, { vacio: false, cal: cal.getId(), huella: tope || P.error ? '' : huella, n: des.length, cuando: Date.now(), error: '', mod: mod, dia: dia, p: P.p, perr: P.error });
  return r;
}

// Deja el calendario igual a la lista de eventos (solo toca los que llevan la etiqueta nid). Suma en r.
function gcAplicar_(cal, des, tz, r, ini, fin) {
  var hay = {}, sobran = [], quiere = {};
  cal.getEvents(ini, fin).forEach(function (ev) {
    var nid = ev.getTag('nid'); if (!nid) return; // los que agregó el dueño a mano no se tocan
    if (hay[nid]) sobran.push(ev); else hay[nid] = ev;
  });
  var tope = function () { return r.creados + r.cambiados + r.borrados >= GC_MAX_CAMBIOS; };
  des.forEach(function (x) {
    quiere[x.id] = 1; if (tope()) return;
    var a = gcFecha_(x.iso, x.min, tz), b = new Date(a.getTime() + x.dur * 60000), ev = hay[x.id];
    if (ev && ev.getTag('h') === x.h) return;
    if (!ev) {
      ev = cal.createEvent(x.titulo, a, b, { description: x.desc });
      ev.setTag('nid', x.id); r.creados++;
      try { ev.removeAllReminders(); } catch (e) {}
    } else {
      if (ev.getTitle() !== x.titulo) ev.setTitle(x.titulo);
      if (ev.getDescription() !== x.desc) ev.setDescription(x.desc);
      if (ev.getStartTime().getTime() !== a.getTime() || ev.getEndTime().getTime() !== b.getTime()) ev.setTime(a, b);
      r.cambiados++;
    }
    if (ev.getColor() !== x.color) ev.setColor(x.color);
    ev.setTag('h', x.h);
  });
  Object.keys(hay).forEach(function (nid) { if (!quiere[nid] && !tope()) { hay[nid].deleteEvent(); r.borrados++; } });
  sobran.forEach(function (ev) { if (!tope()) { ev.deleteEvent(); r.borrados++; } });
  return r;
}

// ═══ Calendario de cada profesional ═══
var GC_MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function gcNorm_(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
// Profesionales con mail válido: [{ nombre, mail }]
function gcProfes_(ss) {
  var out = [], vistos = {};
  try {
    nlLeer_(ss, 'Profesionales').forEach(function (r) {
      var n = String(r.Profesional || '').trim(), m = gcNorm_(r.Mail);
      if (n && GC_MAIL_RE.test(m) && !vistos[gcNorm_(n)]) { vistos[gcNorm_(n)] = 1; out.push({ nombre: n, mail: m }); }
    });
  } catch (e) {}
  return out;
}
function gcNombreLocal_(L, ss) {
  var nombre = L.nombre;
  try { nlLeer_(ss, 'Configuración').forEach(function (r) { if (String(r.Clave).trim() === 'nombre_local' && String(r.Valor || '').trim()) nombre = String(r.Valor).trim(); }); } catch (e) {}
  return nombre;
}
function gcAclDar_(calId, mail) {
  if (typeof Calendar === 'undefined' || !Calendar.Acl) throw new Error('Falta activar Google Calendar API en Servicios de Apps Script.');
  Calendar.Acl.insert({ role: 'reader', scope: { type: 'user', value: mail } }, calId, { sendNotifications: true });
}
function gcAclQuitar_(calId, mail) {
  try { if (typeof Calendar !== 'undefined' && Calendar.Acl) Calendar.Acl.remove(calId, 'user:' + mail); } catch (e) { console.log('gc quitar ' + mail + ': ' + e); }
}

// Estado por persona en est.p: { '<nombre en minúscula>': { cal, mail, nombre, n } }
function gcSincProfes_(L, ss, tz, des, profes, r, ini, fin) {
  var viejo = gcLeerEstado_(L.slug).p || {}, nuevo = {}, usado = {}, errores = [], local = gcNombreLocal_(L, ss);
  var claves = {}; profes.forEach(function (p) { claves[gcNorm_(p.nombre)] = 1; });
  profes.forEach(function (p) {
    var k = gcNorm_(p.nombre), e = viejo[k] && !usado[k] ? viejo[k] : null, ek = e ? k : '';
    if (!e) Object.keys(viejo).forEach(function (o) { // le cambiaron el nombre: se reusa su calendario (mismo mail)
      if (!e && !usado[o] && !claves[o] && viejo[o].mail === p.mail) { e = viejo[o]; ek = o; }
    });
    if (ek) usado[ek] = 1;
    e = e ? JSON.parse(JSON.stringify(e)) : {};
    try {
      var cal = null;
      if (e.cal) { try { cal = CalendarApp.getCalendarById(e.cal); } catch (x) { cal = null; } }
      var titulo = 'Turnos · ' + p.nombre + ' · ' + local;
      if (!cal) {
        cal = CalendarApp.createCalendar(titulo, { timeZone: tz, summary: 'Turnos de ' + p.nombre + ' en ' + local + ' (los carga Nodelico solo, desde el panel).', color: CalendarApp.Color.TURQOISE });
        try { cal.setSelected(false); } catch (x) {}
        e = { cal: cal.getId() };
      } else if (e.nombre && e.nombre !== p.nombre) { try { cal.setName(titulo); } catch (x) {} }
      e.nombre = p.nombre;
      if (e.mail !== p.mail) { if (e.mail) gcAclQuitar_(e.cal, e.mail); gcAclDar_(e.cal, p.mail); e.mail = p.mail; }
      var mios = des.filter(function (x) { return x.pt && gcNorm_(x.prof) === k; })
        .map(function (x) { return { id: x.id, iso: x.iso, min: x.min, dur: x.dur, titulo: x.pt, desc: x.desc, color: x.color, h: x.ph }; });
      gcAplicar_(cal, mios, tz, r, ini, fin);
      e.n = mios.length; e.error = '';
    } catch (ex) {
      e.error = String(ex && ex.message || ex).slice(0, 160); errores.push(p.nombre + ': ' + e.error);
    }
    if (e.cal) nuevo[k] = e;
  });
  // Quien ya no tiene mail (o ya no está): se le saca el acceso y se borra su calendario.
  Object.keys(viejo).forEach(function (o) {
    if (usado[o]) return; var e = viejo[o];
    if (e.mail) gcAclQuitar_(e.cal, e.mail);
    try { var c = CalendarApp.getCalendarById(e.cal); if (c) c.deleteCalendar(); } catch (x) { console.log('gc borrar cal ' + o + ': ' + x); }
  });
  return { p: nuevo, error: errores.join(' | ').slice(0, 300) };
}

// Guarda el mail de una persona en Profesionales (vacío = quitar). Suma la columna Mail si la planilla no la tiene.
function gcPonerMail_(ss, nombre, mail) {
  nombre = String(nombre || '').trim(); mail = gcNorm_(mail);
  if (mail && !GC_MAIL_RE.test(mail)) return { ok: false, error: 'Revisá el mail.' };
  var sh = ss.getSheetByName('Profesionales'); if (!sh) return { ok: false, error: 'Falta la pestaña Profesionales.' };
  var fila = nlLeer_(ss, 'Profesionales').filter(function (r) { return String(r.Profesional || '').trim() === nombre; })[0];
  if (!fila) return { ok: false, error: 'No encontré a ' + nombre + '.' };
  gcColMail_(ss);
  nlEscribirFila_(sh, nlEncabezados_(sh), fila.row_number, { Mail: mail });
  return { ok: true };
}
function gcColMail_(ss) {
  var sh = ss.getSheetByName('Profesionales'); if (!sh || nlEncabezados_(sh).indexOf('Mail') >= 0) return;
  if (typeof tuAgregarCols_ === 'function') tuAgregarCols_(ss, 'Profesionales', ['Mail'], { Mail: 210 });
  else sh.getRange(3, nlEncabezados_(sh).length + 1).setValue('Mail');
}
// Alta.gs: después de cargar el equipo, guarda los mails que puso el dueño. profes: [{ n, m }]
function gcAltaMails_(ss, profes) {
  var con = (profes || []).filter(function (p) { return p && p.n && GC_MAIL_RE.test(gcNorm_(p.m)); });
  if (!con.length) return 0;
  try { con.forEach(function (p) { gcPonerMail_(ss, p.n, p.m); }); } catch (e) { console.log('gcAltaMails_: ' + e); }
  return con.length;
}

// Calendario propio del local (se crea la primera vez). Queda oculto en la vista de Nodelico para no llenarla.
function gcCalendario_(L, ss, tz) {
  var est = gcLeerEstado_(L.slug), cal = null;
  if (est.cal) { try { cal = CalendarApp.getCalendarById(est.cal); } catch (e) { cal = null; } }
  if (cal) return cal;
  var nombre = gcNombreLocal_(L, ss);
  cal = CalendarApp.createCalendar('Turnos · ' + nombre, { timeZone: tz, summary: 'Turnos y reservas de ' + nombre + ' (los carga Nodelico solo, desde el panel).', color: CalendarApp.Color.TURQOISE });
  try { cal.setSelected(false); } catch (e) {}
  gcGuardarEstado_(L.slug, { cal: cal.getId() });
  return cal;
}

// Última modificación de la planilla (ms) o 0 si no se puede saber (entonces se abre como antes).
function gcModificada_(id) { try { var t = DriveApp.getFileById(id).getLastUpdated().getTime(); return typeof t === 'number' && t > 0 ? t : 0; } catch (e) { return 0; } }
function gcLeerEstado_(slug) { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('GC_E_' + slug) || '{}'); } catch (e) { return {}; } }
function gcGuardarEstado_(slug, cambios) {
  var e = gcLeerEstado_(slug); Object.keys(cambios).forEach(function (k) { e[k] = cambios[k]; });
  PropertiesService.getScriptProperties().setProperty('GC_E_' + slug, JSON.stringify(e)); return e;
}

// ═══ Compartir con el dueño ═══
// gcCompartir('estudio-bruma', 'dueno@gmail.com') desde el editor. Google le manda un mail al dueño con el acceso.
function gcCompartir(slug, email) { var r = gcCompartirConDueno_(String(slug).toLowerCase(), email); Logger.log(JSON.stringify(r)); return r; }

function gcCompartirConDueno_(slug, email) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Revisá el mail.' };
  if (typeof Calendar === 'undefined' || !Calendar.Acl) return { ok: false, error: 'Falta activar Google Calendar API en Servicios de Apps Script.' };
  var L = gcLocales_().filter(function (x) { return x.slug === slug; })[0]; if (!L) return { ok: false, error: 'No encontré el local.' };
  var ss = SpreadsheetApp.openById(L.sheet), cal = gcCalendario_(L, ss, ss.getSpreadsheetTimeZone() || NL_TZ), est = gcLeerEstado_(slug);
  var ya = (est.mails || []).indexOf(email) >= 0;
  if (!ya) {
    Calendar.Acl.insert({ role: 'reader', scope: { type: 'user', value: email } }, cal.getId(), { sendNotifications: true });
    est = gcGuardarEstado_(slug, { mails: (est.mails || []).concat([email]).slice(-5) });
  }
  try { gcSincLocal_(L, true); } catch (e) { console.log('gc primer sync: ' + e); }
  return { ok: true, ya: ya, mails: est.mails, link: gcLink_(cal.getId()) };
}
function gcDejarDeCompartir_(slug, email) {
  var est = gcLeerEstado_(slug); email = String(email || '').trim().toLowerCase();
  if (!est.cal || (est.mails || []).indexOf(email) < 0) return { ok: false, error: 'Ese mail no estaba conectado.' };
  try { Calendar.Acl.remove(est.cal, 'user:' + email); } catch (e) { console.log('gc quitar: ' + e); }
  est = gcGuardarEstado_(slug, { mails: est.mails.filter(function (m) { return m !== email; }) });
  return { ok: true, mails: est.mails };
}
// Link que agrega el calendario a la lista del dueño (con su cuenta de Google ya compartida).
function gcLink_(calId) { return 'https://calendar.google.com/calendar/u/0/r?cid=' + encodeURIComponent(Utilities.base64Encode(calId).replace(/=+$/, '')); }

// ═══ Panel ═══
// Acciones (solo el dueño): op ver | conectar | quitar | ahora
function gcAccion_(slug, b) {
  var op = String(b.op || 'ver'), est = gcLeerEstado_(slug);
  if (op === 'conectar') return gcCompartirConDueno_(slug, b.email);
  if (op === 'quitar') return gcDejarDeCompartir_(slug, b.email);
  if (op === 'ahora' || op === 'profe') {
    var L = gcLocales_().filter(function (x) { return x.slug === slug; })[0]; if (!L) return { ok: false, error: 'No encontré el local.' };
    if (op === 'profe') { var w = gcPonerMail_(SpreadsheetApp.openById(L.sheet), b.nombre, b.email); if (!w.ok) return w; }
    var r = gcSincLocal_(L, true); est = gcLeerEstado_(slug);
    var o = { ok: true, r: r, mails: est.mails || [], n: est.n || 0, cuando: est.cuando || 0, link: est.cal ? gcLink_(est.cal) : '' };
    if (b.equipo) o.equipo = gcEquipo_(L, est);
    return o;
  }
  var v = { ok: true, mails: est.mails || [], n: est.n || 0, cuando: est.cuando || 0, error_sync: est.error || '', link: est.cal ? gcLink_(est.cal) : '', cada: GC_MIN };
  if (b.equipo) { var L2 = gcLocales_().filter(function (x) { return x.slug === slug; })[0]; if (L2) v.equipo = gcEquipo_(L2, est); }
  return v;
}
// Equipo para la pestaña Calendario: [{ nombre, mail, listo, n, error }]
function gcEquipo_(L, est) {
  var p = est.p || {};
  try {
    return nlLeer_(SpreadsheetApp.openById(L.sheet), 'Profesionales').filter(function (r) { return String(r.Profesional || '').trim() && tuSi_(r.Activo === undefined || r.Activo === '' ? true : r.Activo); })
      .map(function (r) { var n = String(r.Profesional).trim(), m = gcNorm_(r.Mail), e = p[gcNorm_(n)] || {};
        return { nombre: n, mail: m, listo: !!(m && e.mail === m && !e.error), n: e.mail === m ? e.n || 0 : 0, error: m ? e.error || '' : '' }; });
  } catch (e) { return []; }
}
// Turnos, canchas y clases: lo llama hoManejar_ (Horarios.gs) con accion panel_gc_ver / panel_gc, ya filtrado a Dueño.
function gcPanelTurnos_(b, L) { return gcAccion_(String(L.slug || b.slug || '').toLowerCase(), b); }
// Restaurantes: lo llama RP_ACC.salon_calendario (Resto_Plus.gs).
function gcResto_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  return gcAccion_(c.slug, b);
}

// Interfaz del navegador (ES5). modo 'turnos'/'clases': pestaña propia con window.hoTab. modo 'resto': tarjeta arriba de Reservas.
function gcUi_(modo) { return '<script>(' + gcJs_.toString() + ')(' + JSON.stringify(modo) + ');</script>'; }
function gcPanelResto_(html, V, L) {
  try { if (!V || !V.ok || (typeof PP_ROL !== 'undefined' && PP_ROL && PP_ROL.rol !== 'Dueño')) return html;
    var i = html.lastIndexOf('</body>'); return i < 0 ? html : html.slice(0, i) + gcUi_('resto') + html.slice(i);
  } catch (e) { console.log('gcPanelResto_: ' + e); return html; }
}

function gcJs_(modo) {
  var RESTO = modo === 'resto', EQUIPO = !RESTO && !(window.HOC && HOC.cancha);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function llamar(o) {
    if (RESTO) { o.accion = 'salon_calendario'; return api(o); }
    o.accion = o.op === 'ver' ? 'panel_gc_ver' : 'panel_gc'; o.slug = HOC.slug; o.k = HOC.k; if (EQUIPO) o.equipo = 1;
    return fetch(HOC.api, { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); });
  }
  var css = '.gc-box{background:var(--card,var(--paper,#fff));border:1px solid var(--line,#E6DCCF);border-radius:14px;padding:16px 18px;margin:0 0 16px;max-width:880px}' +
    '.gc-box h3{margin:0 0 4px;font-size:16px;display:flex;align-items:center;gap:8px}.gc-box p{margin:0 0 10px;font-size:13.5px;color:var(--mut,#8A7F75);line-height:1.5}' +
    '.gc-fila{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.gc-fila input{flex:1;min-width:200px;font:inherit;font-size:14px;padding:9px 11px;border:1px solid var(--line,#E6DCCF);border-radius:10px;background:#fff;color:var(--ink,#2B2622)}' +
    '.gc-b{font:inherit;font-size:14px;font-weight:600;padding:9px 15px;border-radius:10px;border:1px solid var(--ink,#2B2622);background:var(--ink,#2B2622);color:#fff;cursor:pointer;text-decoration:none;display:inline-block}' +
    '.gc-b.sec{background:#fff;color:var(--ink,#2B2622);border-color:var(--line,#E6DCCF)}.gc-b:disabled{opacity:.55}' +
    '.gc-m{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px dashed var(--line,#E6DCCF);font-size:14px}.gc-m:first-child{border-top:0}.gc-m span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}' +
    '.gc-m button{background:none;border:0;color:var(--mut,#8A7F75);font:inherit;font-size:12.5px;text-decoration:underline;cursor:pointer}' +
    '.gc-ok{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:99px;background:#E3F1E5;color:#2F6B3A}.gc-err{color:#9B2C1F;font-size:13px;margin-top:8px}.gc-err:empty{display:none}' +
    '.gc-pie{font-size:12.5px;color:var(--mut,#8A7F75);margin-top:10px}' +
    '.gc-p{display:grid;grid-template-columns:minmax(90px,160px) 1fr auto;gap:8px;align-items:center;padding:10px 0;border-top:1px dashed var(--line,#E6DCCF)}.gc-p:first-of-type{border-top:0}' +
    '.gc-p b{font-size:14px;color:var(--ink,#2B2622);overflow:hidden;text-overflow:ellipsis}.gc-p input{min-width:0;font:inherit;font-size:14px;padding:8px 10px;border:1px solid var(--line,#E6DCCF);border-radius:10px;background:#fff;color:#2B2622}' +
    '.gc-p .gc-est{grid-column:2/4;font-size:12.5px;color:var(--mut,#8A7F75);margin-top:-2px}.gc-p .gc-est .gc-ok{margin-right:6px}.gc-p .gc-est.err{color:#9B2C1F}' +
    '.gc-p .gc-b{padding:8px 13px}@media(max-width:560px){.gc-fila input{flex:1 1 100%}.gc-box h3 svg{flex:none}.gc-p{grid-template-columns:1fr auto}.gc-p b{grid-column:1/3}.gc-p .gc-est{grid-column:1/3}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var ICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var caja = null;

  function hace(ms) { if (!ms) return ''; var m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'recién' : m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h'; }
  function dibujar(r) {
    if (!r || !r.ok) { caja.innerHTML = '<div class="gc-err">' + esc((r && r.error) || 'No se pudo cargar.') + '</div>'; return; }
    var viejoEq = document.getElementById('gc-eq'); if (viejoEq) viejoEq.remove();
    var mails = r.mails || [], cosa = RESTO ? 'reservas' : 'turnos';
    caja.innerHTML = '<h3>' + ICO + 'Google Calendar ' + (mails.length ? '<span class="gc-ok">Conectado</span>' : '') + '</h3>' +
      '<p>Tus ' + cosa + ' aparecen solos en tu Google Calendar, en un calendario aparte. Si alguien saca, cambia o cancela, se actualiza en unos minutos.</p>' +
      (mails.length ? '<div>' + mails.map(function (m) { return '<div class="gc-m"><span>' + esc(m) + '</span><button data-q="' + esc(m) + '">Quitar</button></div>'; }).join('') + '</div>' : '') +
      '<div class="gc-fila" style="margin-top:8px"><input type="email" id="gc-mail" placeholder="' + (mails.length ? 'Sumar otro mail de Google' : 'Tu mail de Google (Gmail)') + '" autocomplete="email"><button class="gc-b" id="gc-con">' + (mails.length ? 'Sumar' : 'Conectar') + '</button>' +
      (r.link && mails.length ? '<a class="gc-b sec" href="' + esc(r.link) + '" target="_blank" rel="noopener">Abrir en Google Calendar</a>' : '') + '</div>' +
      '<div class="gc-err" id="gc-err"></div>' +
      '<div class="gc-pie">' + (r.n ? r.n + ' ' + cosa + ' en el calendario' : 'Todavía no hay ' + cosa + (RESTO ? ' próximas' : ' próximos')) + (r.cuando ? ' · actualizado ' + hace(r.cuando) : '') +
      ' · <button class="gc-m" style="display:inline;border:0;padding:0;background:none;text-decoration:underline;cursor:pointer;font:inherit;color:inherit" id="gc-ya">Actualizar ahora</button></div>' +
      (mails.length ? '' : '<div class="gc-pie">Google te va a mandar un mail para sumar el calendario. Solo vos lo ves.</div>');
    if (EQUIPO && r.equipo && r.equipo.length) dibujarEquipo(r.equipo);
    var err = function (t) { var x = document.getElementById('gc-err'); if (x) x.textContent = t || ''; };
    document.getElementById('gc-con').onclick = function () {
      var b = this, m = document.getElementById('gc-mail').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) { err('Escribí un mail válido.'); return; }
      b.disabled = true; b.textContent = 'Conectando…';
      llamar({ op: 'conectar', email: m }).then(function (x) { if (!x || !x.ok) { b.disabled = false; b.textContent = 'Conectar'; err((x && x.error) || 'No se pudo.'); return; } cargar(); })
        .catch(function () { b.disabled = false; b.textContent = 'Conectar'; err('Sin conexión. Probá de nuevo.'); });
    };
    Array.prototype.forEach.call(caja.querySelectorAll('[data-q]'), function (b) {
      b.onclick = function () { b.disabled = true; llamar({ op: 'quitar', email: b.getAttribute('data-q') }).then(cargar); };
    });
    document.getElementById('gc-ya').onclick = function () { this.textContent = 'Actualizando…'; llamar({ op: 'ahora' }).then(function (x) { if (x && x.ok) dibujar(x); else cargar(); }); };
  }
  function dibujarEquipo(eq) {
    var box = document.createElement('div'); box.className = 'gc-box'; box.id = 'gc-eq';
    box.innerHTML = '<h3>' + ICO + 'Cada persona, con sus turnos en su celular</h3>' +
      '<p>Poné el mail de Google (Gmail) de cada persona del equipo. Le armamos un calendario con solo sus turnos y Google le manda un mail para sumarlo. Lo ve en su celular, sin poder cambiar nada, y se actualiza solo. Si borrás el mail, deja de verlo.</p>' +
      eq.map(function (p, i) {
        var est = p.error ? '<div class="gc-est err">No se pudo compartir: ' + esc(p.error) + '</div>' :
          p.listo ? '<div class="gc-est"><span class="gc-ok">Conectado</span>' + (p.n ? p.n + (p.n === 1 ? ' turno próximo' : ' turnos próximos') : 'Sin turnos próximos') + '</div>' :
          p.mail ? '<div class="gc-est">Conectando… en unos minutos le llega el mail de Google.</div>' : '<div class="gc-est">Sin mail: no recibe sus turnos.</div>';
        return '<div class="gc-p" data-i="' + i + '"><b>' + esc(p.nombre) + '</b><input type="email" autocomplete="off" placeholder="mail@gmail.com" value="' + esc(p.mail) + '" aria-label="Mail de ' + esc(p.nombre) + '"><button class="gc-b sec" type="button">Guardar</button>' + est + '</div>';
      }).join('') + '<div class="gc-err" id="gc-eq-err"></div>';
    var viejo = document.getElementById('gc-eq'); if (viejo) viejo.remove();
    caja.parentNode.insertBefore(box, caja.nextSibling);
    Array.prototype.forEach.call(box.querySelectorAll('.gc-p'), function (f) {
      var p = eq[+f.getAttribute('data-i')], inp = f.querySelector('input'), b = f.querySelector('button'), er = document.getElementById('gc-eq-err');
      b.onclick = function () {
        var m = inp.value.trim();
        if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) { er.textContent = p.nombre + ': escribí un mail válido.'; return; }
        er.textContent = ''; b.disabled = true; b.textContent = m ? 'Compartiendo…' : 'Quitando…';
        llamar({ op: 'profe', nombre: p.nombre, email: m }).then(function (x) { if (!x || !x.ok) { b.disabled = false; b.textContent = 'Guardar'; er.textContent = (x && x.error) || 'No se pudo.'; return; } dibujar(x); })
          .catch(function () { b.disabled = false; b.textContent = 'Guardar'; er.textContent = 'Sin conexión. Probá de nuevo.'; });
      };
    });
  }
  function cargar() { if (!caja) return; return llamar({ op: 'ver' }).then(dibujar).catch(function () { caja.innerHTML = '<div class="gc-err">Sin conexión. Probá de nuevo.</div>'; }); }

  if (RESTO) {
    var res = document.getElementById('t-reservas'); if (!res) return;
    caja = document.createElement('div'); caja.className = 'gc-box'; caja.innerHTML = '<p>Cargando Google Calendar…</p>';
    var h = res.querySelector('h2'); if (h && h.nextSibling) res.insertBefore(caja, h.nextSibling); else res.insertBefore(caja, res.firstChild);
    var visto = false, chequear = function () { if (!visto && res.classList.contains('on')) { visto = true; cargar(); } };
    new MutationObserver(chequear).observe(res, { attributes: true, attributeFilter: ['class'] }); chequear();
    return;
  }
  if (typeof window.hoTab !== 'function') return;
  window.hoTab('Calendario', 'calendario', function (sec) {
    if (!caja) { caja = document.createElement('div'); caja.className = 'gc-box'; sec.appendChild(caja); }
    caja.innerHTML = '<p>Cargando…</p>'; cargar();
  });
}
