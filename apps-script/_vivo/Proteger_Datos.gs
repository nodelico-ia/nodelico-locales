// Nodelico · Proteger datos (3/12/2026). Prefijo pd.
//
// 1) Turnos y reservas duplicados
//    La página, el bot y el panel ya reservan dentro de un LockService y revisan que el horario siga libre
//    justo antes de escribir. Faltaban tres cosas, que se arreglan con los ganchos de Proteger_Datos_ganchos.json:
//    a. Guardar en la planilla ANTES de soltar el candado (SpreadsheetApp.flush). Sin eso, el segundo que entra
//       puede leer la planilla sin el turno del primero y los dos ganan (pasó con los cobros de MP el 3/12).
//    b. El panel de turnos (y canchas) no revisaba si el horario ya estaba dado: ahora avisa, y si el dueño
//       toca Guardar otra vez en los 3 minutos siguientes lo da igual (a veces lo quiere a propósito).
//    c. Las reservas que carga el restaurante desde su panel no miraban la capacidad, y su ID no tenía nada
//       al azar (dos reservas en el mismo segundo quedaban con el mismo ID). Ahora miran la capacidad igual
//       que el bot (pestaña Espacios) y avisan con el mismo "tocá Guardar otra vez".
//
// 2) Backups semanales
//    pdBackupSemanal (domingos 4 a 5 h) copia la planilla de cada local del registro Nodelico_Locales, y el
//    registro mismo, a NODELICO_OPERACIONES › Backups de locales › aaaa-mm-dd. Guarda 8 semanas: las carpetas
//    más viejas van a la papelera de Drive (se pueden recuperar 30 días). Si tarda mucho sigue sola en otra
//    ejecución. Si algo falla, manda un mail a la cuenta de Nodelico.
//    Restaurar: pdRestaurar('slug', 'aaaa-mm-dd') o pdRestaurar('slug', 'aaaa-mm-dd', 'Turnos') desde el editor.
//    Antes de restaurar guarda una copia de cómo estaba ("antes de restaurar"), así se puede volver atrás.
//    Prueba: pdProbarRestauracion() arma una planilla ficticia, la respalda, la rompe, la restaura y la compara.

var PD_SEMANAS = 8;
var PD_CARPETA = 'Backups de locales';
var PD_OCUPADO = 'Ese horario se acaba de ocupar. Elegí otro.';

// ═══ 1. Duplicados ═══

// Segunda vez en 3 minutos con lo mismo = el dueño confirma que lo quiere igual.
function pdConfirmado_(clave) {
  var c = CacheService.getScriptCache(), k = 'pdok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, clave)).slice(0, 22);
  if (c.get(k)) { c.remove(k); return true; }
  c.put(k, '1', 180); return false;
}

// Panel de turnos/canchas: ¿ese profesional (o cancha) ya tiene un turno que se pisa? Lo llama tu_reservar
// dentro del candado. Devuelve null si se puede dar, o la respuesta de error.
function pdChoquePanel_(ss, L, iso, hora, dur, prof, b) {
  if (b && b.forzar === true) return null;
  var fin = hora + (dur || 30), pis = [];
  nlLeer_(ss, 'Turnos').forEach(function (r) {
    if (!r.ID || /cancel/i.test(r.Estado || '') || (typeof beSenaVencida_ === 'function' && beSenaVencida_(r, ss))) return;
    if (tuIsoDe_(r.Fecha) !== iso || String(r.Profesional || '').trim() !== prof) return;
    var a = tuMin_(r.Hora); if (a < 0) return;
    if (hora < a + (tuNum_(r['Duración (min)']) || 30) && fin > a) pis.push(tuHora_(a) + ' ' + (r.Nombre || '') + (r.Servicio ? ' (' + r.Servicio + ')' : ''));
  });
  var fijos = [];
  if (!pis.length && typeof caFijosOcupado_ === 'function') {
    try { caFijosOcupado_(ss, iso, iso, function (i, p, a, z) { if (i === iso && p === prof && hora < z && fin > a) fijos.push(tuHora_(a) + ' turno fijo'); }); } catch (e) { console.log('pd fijos: ' + e); }
  }
  pis = pis.concat(fijos);
  if (!pis.length) return null;
  if (pdConfirmado_([L.slug, iso, hora, prof, b && b.nombre].join('|'))) return null;
  return { ok: false, ocupado: true, error: 'Ese horario ya está ocupado' + (prof ? ' para ' + prof : '') + ': ' + pis.slice(0, 2).join(', ') + '. Si igual lo querés dar, tocá Guardar otra vez.' };
}

// Reservas que carga el restaurante desde su panel (salon_reserva). Reemplaza el conLock + nlAgregar_ de Pagina_Local.
function pdReservaPanel_(ss, L, V, conLock) {
  var f = V.fila;
  f.ID = String(f.ID || 'R-') + Math.floor(Math.random() * 90 + 10);
  if (V.resp) V.resp.id = f.ID;
  return conLock(function () {
    var lleno = pdCapacidad_(ss, f.Fecha, f.Hora, parseInt(f.Personas, 10) || 0);
    if (lleno && !pdConfirmado_(['r', L.slug, f.Fecha, f.Hora, f.Personas, f.Nombre].join('|')))
      return { ok: false, lleno: true, error: 'A esa hora ya hay ' + lleno.usadas + ' de ' + lleno.cap + ' lugares reservados. Si igual la querés cargar, tocá Guardar otra vez.' };
    nlAgregar_(ss, 'Reservas', f, 'ID');
    return V.resp;
  });
}
// Igual que botReservar_ (Bot.gs): suma de lugares de los sectores que se reservan contra las reservas que se pisan.
function pdCapacidad_(ss, fecha, hora, personas) {
  var espacios = nlLeer_(ss, 'Espacios'); if (!espacios.length) return null;
  var k0 = Object.keys(espacios[0]);
  var kCap = k0.filter(function (k) { return /capacidad|personas|lugares/i.test(k); })[0], kRes = k0.filter(function (k) { return /reserv/i.test(k); })[0];
  if (!kCap) return null;
  var cap = espacios.filter(function (r) { return !kRes || tuSi_(r[kRes]); }).reduce(function (a, r) { return a + tuNum_(r[kCap]); }, 0);
  if (!cap) return null;
  var cfg = {}; nlLeer_(ss, 'Configuración').forEach(function (r) { if (r.Clave) cfg[String(r.Clave).trim()] = r.Valor; });
  var dur = tuNum_(cfg.reserva_duracion_min) || 90, iso = tuIsoDe_(fecha), h = tuMin_(hora);
  var usadas = nlLeer_(ss, 'Reservas').filter(function (r) { return r.ID && tuIsoDe_(r.Fecha) === iso && !/cancel|no vino/i.test(r.Estado || ''); })
    .filter(function (r) { var x = tuMin_(r.Hora); return x >= 0 && Math.abs(x - h) < dur; }).reduce(function (a, r) { return a + (parseInt(r.Personas, 10) || 0); }, 0);
  return usadas + personas > cap ? { usadas: usadas, cap: cap } : null;
}

// ═══ 2. Backups ═══

function pdInstalarBackups() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (/^pdBackup/.test(t.getHandlerFunction())) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pdBackupSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(4).inTimezone('America/Argentina/Buenos_Aires').create();
  Logger.log('Listo: backup todos los domingos entre las 4 y las 5. Carpeta: ' + pdCarpeta_().getUrl());
}

function pdCarpeta_() {
  var pr = PropertiesService.getScriptProperties(), id = pr.getProperty('PD_BACKUP_FOLDER_ID');
  if (id) try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {}
  var raiz = DriveApp.getFolderById(FOLDER_ID), it = raiz.getFoldersByName(PD_CARPETA);
  var c = it.hasNext() ? it.next() : raiz.createFolder(PD_CARPETA);
  c.setDescription('Copias semanales de las planillas de cada local (Nodelico). Se guardan ' + PD_SEMANAS + ' semanas. Restaurar con pdRestaurar desde Apps Script.');
  pr.setProperty('PD_BACKUP_FOLDER_ID', c.getId());
  return c;
}

function pdIdDe_(v) { var s = String(v || '').trim(), m = s.match(/\/d\/([\w-]{20,})/); return m ? m[1] : (/^[\w-]{20,}$/.test(s) ? s : ''); }

// Lista de lo que se respalda: el registro de locales y la planilla de cada local (activos o no; sin repetir).
function pdLista_() {
  var out = [], vistos = {}, regId = nlProp_('LOCALES_ID');
  var add = function (slug, id) { id = pdIdDe_(id); if (id && !vistos[id]) { vistos[id] = 1; out.push({ slug: slug, id: id }); } };
  if (regId) {
    add('_registro-locales', regId);
    nlLeer_(SpreadsheetApp.openById(regId), 'Locales').forEach(function (r) { add(String(r.Slug || '').toLowerCase().trim() || 'sin-slug', r.Planilla); });
  }
  return out;
}

function pdBackupSemanal() {
  var lk = LockService.getScriptLock(); if (!lk.tryLock(1000)) { Logger.log('Ya hay un backup corriendo.'); return; }
  try { pdBackupCorrer_(false); } finally { lk.releaseLock(); }
}
function pdBackupSeguir() { pdBackupSemanal(); }

// Hace el backup de esta semana. Si ya hay uno a medias de hoy, sigue desde donde quedó.
function pdBackupCorrer_(soloSlugs) {
  var t0 = Date.now(), pr = PropertiesService.getScriptProperties(), hoy = Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd');
  var est = JSON.parse(pr.getProperty('PD_ESTADO') || '{}');
  if (est.fecha !== hoy || soloSlugs) est = { fecha: hoy, hechos: [], errores: [] };
  var raiz = pdCarpeta_(), it = raiz.getFoldersByName(hoy), dir = it.hasNext() ? it.next() : raiz.createFolder(hoy);
  var lista = pdLista_().filter(function (x) { return !soloSlugs || soloSlugs.indexOf(x.slug) >= 0; }), falta = false;
  for (var i = 0; i < lista.length; i++) {
    var x = lista[i]; if (est.hechos.indexOf(x.id) >= 0) continue;
    if (Date.now() - t0 > 4.5 * 60 * 1000) { falta = true; break; }
    try {
      var f = DriveApp.getFileById(x.id);
      f.makeCopy(x.slug + ' · ' + f.getName() + ' · backup ' + hoy, dir);
      est.hechos.push(x.id);
    } catch (e) { est.errores.push(x.slug + ': ' + e.message); est.hechos.push(x.id); }
  }
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pdBackupSeguir') ScriptApp.deleteTrigger(t); });
  if (falta && !soloSlugs) {
    pr.setProperty('PD_ESTADO', JSON.stringify(est));
    ScriptApp.newTrigger('pdBackupSeguir').timeBased().after(60 * 1000).create();
    Logger.log('Sigue en un minuto: ' + est.hechos.length + ' de ' + lista.length);
    return est;
  }
  pr.deleteProperty('PD_ESTADO');
  var borradas = soloSlugs ? [] : pdLimpiarViejos_(raiz);
  var res = { fecha: hoy, copias: est.hechos.length - est.errores.length, errores: est.errores, a_papelera: borradas, carpeta: dir.getUrl() };
  pr.setProperty('PD_ULTIMO', JSON.stringify(res));
  if (est.errores.length && !soloSlugs) {
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Nodelico · el backup semanal tuvo ' + est.errores.length + ' error(es)',
      'Copias hechas: ' + res.copias + '\n\nErrores:\n' + est.errores.join('\n') + '\n\nCarpeta: ' + res.carpeta); } catch (e) { console.log('pd mail: ' + e); }
  }
  Logger.log(JSON.stringify(res));
  return res;
}

// Manda a la papelera las carpetas de backup con más de PD_SEMANAS semanas.
function pdLimpiarViejos_(raiz) {
  var limite = Utilities.formatDate(new Date(Date.now() - PD_SEMANAS * 7 * 864e5 - 864e5), NL_TZ, 'yyyy-MM-dd'), out = [];
  var it = raiz.getFolders();
  while (it.hasNext()) { var d = it.next(), n = d.getName(); if (/^\d{4}-\d{2}-\d{2}$/.test(n) && n < limite) { d.setTrashed(true); out.push(n); } }
  return out;
}

// Backup de un solo local ahora (desde el editor), por ejemplo antes de un cambio grande: pdBackupAhora('estudio-bruma')
function pdBackupAhora(slug) { return pdBackupCorrer_([String(slug)]); }

// Busca la copia de un local en la carpeta de una fecha.
function pdCopiaDe_(slug, fecha) {
  var it = pdCarpeta_().getFoldersByName(fecha); if (!it.hasNext()) throw new Error('No hay backup del ' + fecha + '.');
  var fs = it.next().getFiles(), pre = slug + ' · ';
  while (fs.hasNext()) { var f = fs.next(); if (f.getName().indexOf(pre) === 0 && !/antes de restaurar/.test(f.getName())) return f; }
  throw new Error('En el backup del ' + fecha + ' no está ' + slug + '.');
}
function pdPlanillaDe_(slug) {
  if (slug === '_registro-locales') return nlProp_('LOCALES_ID');
  var x = pdLista_().filter(function (y) { return y.slug === slug; })[0];
  if (!x) throw new Error('No encontré el local ' + slug + ' en Nodelico_Locales.'); return x.id;
}

// Restaurar: pdRestaurar('estudio-bruma', '2026-12-06')  ·  solo una pestaña: pdRestaurar('estudio-bruma', '2026-12-06', 'Turnos')
// Copia los datos (valores y fórmulas) de la copia a la planilla de verdad, que sigue siendo la misma (mismo link,
// mismo panel). Formatos y validaciones quedan como están. Antes guarda una copia "antes de restaurar".
function pdRestaurar(slug, fecha, pestana) {
  var destinoId = pdPlanillaDe_(slug), copia = pdCopiaDe_(slug, fecha);
  return pdRestaurarDesde_(destinoId, copia.getId(), slug, pestana);
}
function pdRestaurarDesde_(destinoId, copiaId, slug, pestana) {
  var dest = SpreadsheetApp.openById(destinoId), src = SpreadsheetApp.openById(copiaId);
  var lk = LockService.getScriptLock(); lk.waitLock(30000);
  try {
    var stamp = Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd HH.mm');
    var antes = DriveApp.getFileById(destinoId).makeCopy(slug + ' · antes de restaurar ' + stamp, pdCarpeta_());
    var hojas = src.getSheets().filter(function (s) { return !pestana || s.getName() === pestana; }), hechas = [];
    if (!hojas.length) throw new Error('La copia no tiene la pestaña ' + pestana + '.');
    hojas.forEach(function (s) {
      var d = dest.getSheetByName(s.getName()) || dest.insertSheet(s.getName());
      var nr = Math.max(s.getLastRow(), 1), nc = Math.max(s.getLastColumn(), 1);
      if (d.getMaxRows() < nr) d.insertRowsAfter(d.getMaxRows(), nr - d.getMaxRows());
      if (d.getMaxColumns() < nc) d.insertColumnsAfter(d.getMaxColumns(), nc - d.getMaxColumns());
      d.getRange(1, 1, d.getMaxRows(), d.getMaxColumns()).clearContent();
      var r = s.getRange(1, 1, nr, nc), v = r.getValues(), fx = r.getFormulas();
      for (var i = 0; i < v.length; i++) for (var j = 0; j < v[i].length; j++) if (fx[i][j]) v[i][j] = fx[i][j];
      d.getRange(1, 1, nr, nc).setValues(v);
      hechas.push(s.getName() + ' (' + Math.max(nr - 3, 0) + ' filas)');
    });
    SpreadsheetApp.flush();
    ['tu_locales', 'nl_locales', 'bot_locales'].forEach(function (k) { CacheService.getScriptCache().remove(k); });
    var res = { ok: true, restaurado: hechas, copia_de_antes: antes.getUrl() };
    Logger.log(JSON.stringify(res)); return res;
  } finally { lk.releaseLock(); }
}

// Prueba de punta a punta con una planilla ficticia (no toca ningún local). Deja todo en la papelera al terminar.
function pdProbarRestauracion() {
  var ss = SpreadsheetApp.create('PRUEBA-RESTAURAR (ficticio, se borra solo)'), id = ss.getId();
  DriveApp.getFileById(id).moveTo(pdCarpeta_());
  var sh = ss.getSheets()[0].setName('Turnos');
  var filas = [['Turnos'], ['ayuda'], ['ID', 'Fecha', 'Hora', 'Nombre', 'WhatsApp', 'Estado'],
    ['T-1', '10/12/2026', '10:00', 'Ana Prueba', '5491100000001', 'Confirmado'],
    ['T-2', '10/12/2026', '11:00', 'Beto Prueba', '5491100000002', 'Confirmado'],
    ['T-3', '11/12/2026', '12:00', 'Caro Prueba', '5491100000003', 'Llegó']];
  filas.forEach(function (f) { while (f.length < 6) f.push(''); });
  sh.getRange(1, 1, filas.length, 6).setValues(filas);
  sh.getRange('H4').setFormula('=COUNTA(A4:A)');
  ss.insertSheet('Clientes').getRange(1, 1, 4, 2).setValues([['Clientes', ''], ['ayuda', ''], ['WhatsApp', 'Nombre'], ['5491100000001', 'Ana Prueba']]);
  SpreadsheetApp.flush();
  var foto = function (s) { return JSON.stringify(s.getSheets().map(function (x) { var r = x.getDataRange(); return [x.getName(), r.getValues(), r.getFormulas()]; })); };
  var original = foto(ss);
  var copia = DriveApp.getFileById(id).makeCopy('prueba-restaurar · backup', pdCarpeta_());
  // "Accidente": se borran dos turnos, se pisa un nombre y se vacía Clientes.
  sh.deleteRows(5, 2); sh.getRange('D4').setValue('PISADO'); ss.getSheetByName('Clientes').clearContents(); SpreadsheetApp.flush();
  var roto = foto(SpreadsheetApp.openById(id)) !== original;
  var res = pdRestaurarDesde_(id, copia.getId(), 'prueba-restaurar');
  var igual = foto(SpreadsheetApp.openById(id)) === original;
  DriveApp.getFileById(id).setTrashed(true); copia.setTrashed(true);
  DriveApp.getFileById(res.copia_de_antes.match(/\/d\/([\w-]+)/)[1]).setTrashed(true);
  var out = { roto_antes_de_restaurar: roto, igual_al_original_despues: igual, pestanas: res.restaurado };
  Logger.log(JSON.stringify(out));
  if (!igual) throw new Error('La restauración no dejó la planilla igual: ' + JSON.stringify(out));
  return out;
}
