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
// Instalar: correr gcInstalar() una vez (pide el permiso de Calendar la primera vez).
// Probar a mano: gcSincronizarLocal('estudio-bruma') · Estado: gcEstado()
//
// Datos personales (Ley 25.326): el calendario es privado de Nodelico y se comparte solo con el dueño del local.
// Lleva lo mínimo para atender: nombre, servicio, profesional, WhatsApp y notas del turno.

var GC_ATRAS = 7, GC_ADELANTE = 120, GC_MAX_CAMBIOS = 250, GC_MIN = 10;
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
  for (var i = 0; i < lista.length; i++) {
    var j = (i + desde) % lista.length;
    if (Date.now() - t0 > 4 * 60 * 1000) { pr.setProperty('GC_SIGUE', String(j)); out.corto = true; break; }
    try { var r = gcSincLocal_(lista[j]); out.locales++; out.cambios += r.cambios || 0; }
    catch (e) { out.errores.push(lista[j].slug + ': ' + (e && e.message || e)); gcGuardarEstado_(lista[j].slug, { error: String(e && e.message || e).slice(0, 200) }); }
  }
  if (!out.corto) pr.deleteProperty('GC_SIGUE');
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
    out.push({ id: 't:' + id, iso: iso, min: min, dur: tuNum_(r['Duración (min)']) || 30,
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
      out.push({ id: 'c:' + k, iso: g.iso, min: g.min, dur: c.dur || 60,
        titulo: g.clase + ' · ' + g.gente.length + (c.cupo ? '/' + c.cupo : '') + (g.gente.length === 1 ? ' anotado' : ' anotados') + (g.profe ? ' (' + g.profe + ')' : ''),
        desc: lineas([['Profe', g.profe], ['Sala', c.sala || '']]) + '\nAnotados:\n' + g.gente.map(function (n) { return '· ' + n; }).join('\n') + pie, color: GC_COLOR.normal });
    });
  }
  out.forEach(function (x) { x.h = gcHash_([x.titulo, x.desc, x.iso, x.min, x.dur, x.color].join('|')); });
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
  var est = gcLeerEstado_(L.slug), mod = gcModificada_(L.sheet), dia = tuHoy_();
  if (!forzar && mod && est.mod === mod && est.dia === dia && est.huella && est.cal && !est.error) return { cambios: 0, igual: true, sinAbrir: true };
  var ss = SpreadsheetApp.openById(L.sheet), tz = ss.getSpreadsheetTimeZone() || NL_TZ;
  var des = gcDeseados_(ss);
  var huella = gcHash_(tuHoy_() + '|' + des.map(function (x) { return x.id + x.h; }).join(','));
  if (!forzar && est.huella === huella && est.cal && !est.error) { gcGuardarEstado_(L.slug, { mod: mod, dia: dia }); return { cambios: 0, igual: true }; }
  if (!des.length && !est.cal) { gcGuardarEstado_(L.slug, { huella: huella, n: 0, cuando: Date.now() }); return { cambios: 0, vacio: true }; }

  var cal = gcCalendario_(L, ss, tz), hoy = tuHoy_();
  var ini = gcFecha_(tuSumarDias_(hoy, -GC_ATRAS), 0, tz), fin = gcFecha_(tuSumarDias_(hoy, GC_ADELANTE + 1), 0, tz);
  var hay = {}, sobran = [];
  cal.getEvents(ini, fin).forEach(function (ev) {
    var nid = ev.getTag('nid'); if (!nid) return; // los que agregó el dueño a mano no se tocan
    if (hay[nid]) sobran.push(ev); else hay[nid] = ev;
  });
  var r = { creados: 0, cambiados: 0, borrados: 0, cambios: 0 }, quiere = {};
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
  r.cambios = r.creados + r.cambiados + r.borrados;
  // Si se llegó al tope, no se guarda la huella: sigue en la próxima vuelta.
  gcGuardarEstado_(L.slug, { cal: cal.getId(), huella: tope() ? '' : huella, n: des.length, cuando: Date.now(), error: '', mod: mod, dia: dia });
  return r;
}

// Calendario propio del local (se crea la primera vez). Queda oculto en la vista de Nodelico para no llenarla.
function gcCalendario_(L, ss, tz) {
  var est = gcLeerEstado_(L.slug), cal = null;
  if (est.cal) { try { cal = CalendarApp.getCalendarById(est.cal); } catch (e) { cal = null; } }
  if (cal) return cal;
  var nombre = L.nombre;
  try { nlLeer_(ss, 'Configuración').forEach(function (r) { if (String(r.Clave).trim() === 'nombre_local' && String(r.Valor || '').trim()) nombre = String(r.Valor).trim(); }); } catch (e) {}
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
  if (op === 'ahora') {
    var L = gcLocales_().filter(function (x) { return x.slug === slug; })[0]; if (!L) return { ok: false, error: 'No encontré el local.' };
    var r = gcSincLocal_(L, true); est = gcLeerEstado_(slug);
    return { ok: true, r: r, mails: est.mails || [], n: est.n || 0, cuando: est.cuando || 0, link: est.cal ? gcLink_(est.cal) : '' };
  }
  return { ok: true, mails: est.mails || [], n: est.n || 0, cuando: est.cuando || 0, error_sync: est.error || '', link: est.cal ? gcLink_(est.cal) : '', cada: GC_MIN };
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
  var RESTO = modo === 'resto';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function llamar(o) {
    if (RESTO) { o.accion = 'salon_calendario'; return api(o); }
    o.accion = o.op === 'ver' ? 'panel_gc_ver' : 'panel_gc'; o.slug = HOC.slug; o.k = HOC.k;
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
    '.gc-pie{font-size:12.5px;color:var(--mut,#8A7F75);margin-top:10px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var ICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var caja = null;

  function hace(ms) { if (!ms) return ''; var m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'recién' : m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h'; }
  function dibujar(r) {
    if (!r || !r.ok) { caja.innerHTML = '<div class="gc-err">' + esc((r && r.error) || 'No se pudo cargar.') + '</div>'; return; }
    var mails = r.mails || [], cosa = RESTO ? 'reservas' : 'turnos';
    caja.innerHTML = '<h3>' + ICO + 'Google Calendar ' + (mails.length ? '<span class="gc-ok">Conectado</span>' : '') + '</h3>' +
      '<p>Tus ' + cosa + ' aparecen solos en tu Google Calendar, en un calendario aparte. Si alguien saca, cambia o cancela, se actualiza en unos minutos.</p>' +
      (mails.length ? '<div>' + mails.map(function (m) { return '<div class="gc-m"><span>' + esc(m) + '</span><button data-q="' + esc(m) + '">Quitar</button></div>'; }).join('') + '</div>' : '') +
      '<div class="gc-fila" style="margin-top:8px"><input type="email" id="gc-mail" placeholder="' + (mails.length ? 'Sumar otro mail de Google' : 'Tu mail de Google (Gmail)') + '" autocomplete="email"><button class="gc-b" id="gc-con">' + (mails.length ? 'Sumar' : 'Conectar') + '</button>' +
      (r.link && mails.length ? '<a class="gc-b sec" href="' + esc(r.link) + '" target="_blank" rel="noopener">Abrir en Google Calendar</a>' : '') + '</div>' +
      '<div class="gc-err" id="gc-err"></div>' +
      '<div class="gc-pie">' + (r.n ? r.n + ' ' + cosa + ' en el calendario' : 'Todavía no hay ' + cosa + ' próximos') + (r.cuando ? ' · actualizado ' + hace(r.cuando) : '') +
      ' · <button class="gc-m" style="display:inline;border:0;padding:0;background:none;text-decoration:underline;cursor:pointer;font:inherit;color:inherit" id="gc-ya">Actualizar ahora</button></div>' +
      (mails.length ? '' : '<div class="gc-pie">Google te va a mandar un mail para sumar el calendario. Solo vos lo ves.</div>');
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
