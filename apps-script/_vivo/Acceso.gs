// ═══════════════════════════════════════════════════════════════════════════
// Acceso.gs · Usuario y contraseña para entrar al panel (prefijo ac)
// ═══════════════════════════════════════════════════════════════════════════
// Cada persona que usa el panel (el dueño y su equipo) entra con su usuario y su contraseña.
// Los usuarios viven en la pestaña "Accesos" de Nodelico_Locales (una fila por persona y local).
//
// Contraseñas: nunca en texto. Se guarda h1$vueltas$sal$huella: HMAC-SHA256 repetido con una "pimienta" que está
//   solo en Script Properties (AC_CLAVE_PIMIENTA, se crea sola). Sin la pimienta, la pestaña no sirve para adivinarlas.
// Sesión: al entrar, el panel recibe un pase firmado s1.<local>.<usuario>.<versión>.<vence>.<firma> (TURNOS_SECRETO)
//   y lo manda en "k" como antes mandaba el código. acPuerta_ (lo primero de doGet y doPost) lo valida y lo cambia
//   por el código interno de esa persona: dueño = código del panel; equipo = su código de Equipo (restaurantes)
//   o de Profesionales (turnos). Todo lo demás del panel sigue igual. El Worker de Cloudflare corre este mismo código.
// Cuando un local tiene usuarios, los links viejos con el código ya no abren el panel (piden entrar).
// Cambiar la contraseña sube la versión: los pases viejos de esa persona dejan de andar en todos los equipos.
// Olvidé mi contraseña: el dueño recibe un mail con un link de una sola vez (1 hora). El equipo se la pide al dueño.
// Gancho: Pagina_Local.gs › doGet y doPost, primera línea: "var ac = typeof acPuerta_ === 'function' ? acPuerta_(e, b) : null; if (ac) return ac;"
//         Alta.gs › alCrear_: acAltaValidar_(d) antes de crear y acAltaCrear_(...) después de registrar el local.

var AC_HOJA = 'Accesos';
var AC_COLS = ['Slug', 'Usuario', 'Nombre', 'Rol', 'Código', 'Clave', 'Versión', 'Activo', 'Email', 'Creado', 'Último ingreso'];
var AC_VUELTAS = 600;             // vueltas del HMAC al guardar (anotado en cada una). 2000 tardaba 1,5 s en Apps Script; la pimienta secreta suma la protección
var AC_DIAS_RECORDAR = 90;        // "Mantener la sesión iniciada en este equipo"
var AC_HORAS_CORTA = 12;          // sin tildar
var AC_ROLES_RESTO = ['Encargado', 'Mozo', 'Cocina'];
var AC_DENTRO = false, AC_SES = null;
var AC_TZ = 'America/Argentina/Buenos_Aires';

// ── Utilidades ──
function acHex_(bytes) { return bytes.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function acTxtHex_(s) { s = String(s || ''); var o = ''; for (var i = 0; i < s.length; i++) o += ('000' + s.charCodeAt(i).toString(16)).slice(-4); return o; }
function acHexTxt_(h) { h = String(h || ''); if (!/^([0-9a-f]{4})*$/.test(h)) return ''; var o = ''; for (var i = 0; i < h.length; i += 4) o += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return o; }
function acIgual_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function acFirma_(s) { return acHex_(Utilities.computeHmacSha256Signature(s, tuSecreto_())).slice(0, 32); }
function acJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function acAhora_() { return Utilities.formatDate(new Date(), AC_TZ, 'dd/MM/yyyy HH:mm'); }
function acNormUsuario_(u) { return String(u || '').trim().toLowerCase().replace(/\s+/g, ''); }
function acUsuarioOk_(u) { return /^[a-z0-9][a-z0-9._-]{2,39}$/.test(u); }
function acClaveError_(c, usuario) {
  c = String(c || '');
  if (c.length < 8) return 'La contraseña tiene que tener al menos 8 caracteres.';
  if (c.length > 100) return 'La contraseña es demasiado larga.';
  if (/^(.)\1+$/.test(c) || /^(12345678|123456789|1234567890|password|contraseña|qwerty12|abcd1234|nodelico)/i.test(c)) return 'Esa contraseña es muy fácil de adivinar. Probá con otra.';
  if (usuario && c.toLowerCase() === String(usuario).toLowerCase()) return 'La contraseña no puede ser igual al usuario.';
  return '';
}
// Freno contra intentos repetidos: n pedidos por ventana de seg segundos.
function acFreno_(clave, n, seg) {
  var c = CacheService.getScriptCache(), k = 'acf_' + clave, v = +(c.get(k) || 0);
  if (v >= n) return true;
  c.put(k, String(v + 1), seg);
  return false;
}

// ── Contraseñas ──
function acPimienta_() {
  var pr = PropertiesService.getScriptProperties(), p = pr.getProperty('AC_CLAVE_PIMIENTA');
  if (!p) { p = Utilities.getUuid() + Utilities.getUuid(); pr.setProperty('AC_CLAVE_PIMIENTA', p); }
  return p;
}
function acHuella_(clave, sal, vueltas) {
  var p = acPimienta_(), h = acHex_(Utilities.computeHmacSha256Signature(sal + '|' + clave, p));
  for (var i = 1; i < vueltas; i++) h = acHex_(Utilities.computeHmacSha256Signature(h + sal, p));
  return h;
}
function acClaveGuardar_(clave) {
  var sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return 'h1$' + AC_VUELTAS + '$' + sal + '$' + acHuella_(String(clave), sal, AC_VUELTAS);
}
function acClaveBien_(clave, guardada) {
  var p = String(guardada || '').split('$');
  if (p.length !== 4 || p[0] !== 'h1') return false;
  var v = +p[1]; if (!(v >= 1 && v <= 100000)) return false;
  return acIgual_(acHuella_(String(clave || ''), p[2], v), p[3]);
}

// ── Pestaña Accesos (en Nodelico_Locales) ──
function acLibro_() { return SpreadsheetApp.openById(nlProp_('LOCALES_ID')); }
function acHoja_(crear) {
  var lc = acLibro_(), sh = lc.getSheetByName(AC_HOJA);
  if (sh || !crear) return sh;
  sh = lc.insertSheet(AC_HOJA);
  sh.getRange(1, 1).setValue('Accesos al panel').setFontSize(15).setFontWeight('bold');
  sh.getRange(2, 1).setValue('Usuarios del panel de cada local. Las contraseñas no se guardan: solo una huella que no se puede revertir. No edites esta pestaña a mano; se maneja desde el panel (Cuenta › Usuarios y accesos).');
  sh.getRange(3, 1, 1, AC_COLS.length).setValues([AC_COLS]).setFontWeight('bold');
  sh.setFrozenRows(3);
  try { sh.hideSheet(); } catch (e) {}
  return sh;
}
function acFila_(r) {
  return { fila: r.row_number, slug: String(r.Slug || '').toLowerCase().trim(), usuario: acNormUsuario_(r.Usuario), nombre: String(r.Nombre || '').trim(),
    rol: String(r.Rol || '').trim() || 'Dueño', codigo: String(r['Código'] || '').trim(), clave: String(r.Clave || ''), ver: String(r['Versión'] || '1').trim() || '1',
    activo: !/^(no|false)$/i.test(String(r.Activo || '').trim()), email: String(r.Email || '').trim(), creado: String(r.Creado || ''), ultimo: String(r['Último ingreso'] || '') };
}
function acTodos_() { var sh = acHoja_(false); if (!sh) return []; return nlLeer_(acLibro_(), AC_HOJA).map(acFila_).filter(function (u) { return u.slug && u.usuario; }); }
// Usuarios de un local (en caché 60 s; se borra al cambiar algo).
function acUsuarios_(slug) {
  var c = CacheService.getScriptCache(), k = 'ac_u_' + slug, v = c.get(k);
  if (v) return JSON.parse(v);
  var l = acTodos_().filter(function (u) { return u.slug === slug; });
  try { c.put(k, JSON.stringify(l), 60); } catch (e) {}
  return l;
}
function acOlvidarCache_(slug) { try { CacheService.getScriptCache().removeAll(['ac_u_' + slug, 'ac_m_' + slug]); } catch (e) {} }
// El local "tiene usuarios": hay un dueño activo con contraseña. Desde ahí el link con código ya no alcanza.
function acActivo_(slug) { return acUsuarios_(slug).some(function (u) { return u.rol === 'Dueño' && u.activo && u.clave; }); }
function acEscribir_(u, obj) { var sh = acHoja_(true); nlEscribirFila_(sh, nlEncabezados_(sh), u.fila, obj); }
function acAgregar_(obj) { acHoja_(true); return nlAgregar_(acLibro_(), AC_HOJA, obj, 'Usuario'); }

// ── Datos del local ──
function acLocal_(slug) {
  var c = CacheService.getScriptCache(), k = 'ac_l_' + slug, v = c.get(k);
  if (v) return JSON.parse(v);
  var r = nlLeer_(acLibro_(), 'Locales').filter(function (x) { return String(x.Slug || '').toLowerCase().trim() === slug; })[0];
  if (!r) return null;
  var o = { slug: slug, nombre: String(r.Nombre || slug), planilla: String(r.Planilla || '').trim(), rubro: String(r.Rubro || ''), tipo: String(r.Tipo || ''), email: String(r.Email || '').trim(),
    responsable: String(r.Responsable || '').trim(), origen: String(r.Origen || ''), activo: !/^no$/i.test(String(r.Activo || '')) };
  try { c.put(k, JSON.stringify(o), 300); } catch (e) {}
  return o;
}
function acEsDemo_(L) { return /demo/i.test(L.origen) || /\(demo\)/i.test(L.nombre) || /fictici/.test(L.slug) || /^(la-esquina|estudio-bruma|salvia-estetica|estudio-lumbre|barberia-fierro|complejo-ficticio)$/.test(L.slug); }
// Código del panel del dueño (codigo_panel en turnos, codigo_salon en restaurantes).
function acMaestro_(slug) {
  var c = CacheService.getScriptCache(), k = 'ac_m_' + slug, v = c.get(k);
  if (v) return v;
  var L = nlLocales_()[slug]; if (!L) return '';
  var cfg = {}; nlLeer_(SpreadsheetApp.openById(L.sheet), 'Configuración').forEach(function (r) { if (r.Clave) cfg[r.Clave] = r.Valor; });
  var m = String(cfg.codigo_panel || cfg.codigo_salon || '').trim();
  if (m) try { c.put(k, m, 120); } catch (e) {}
  return m;
}
function acTipoPanel_(L) {
  if (/restaurante/i.test(L.rubro)) return /opini/i.test(L.tipo) ? 'simple' : 'resto';
  if (/cancha|complejo|lavadero|alquiler|propietario|clase|yoga|pilates|danza|masaje|opini/i.test(L.tipo)) return 'simple';
  return 'turnos';
}

// ── Pases (sesión) ──
function acPase_(slug, u, recordar) {
  var vence = Math.floor(Date.now() / 1000) + (recordar ? AC_DIAS_RECORDAR * 86400 : AC_HORAS_CORTA * 3600), uh = acTxtHex_(u.usuario);
  var base = slug + '|' + uh + '|' + u.ver + '|' + vence.toString(36);
  return { t: 's1.' + slug + '.' + uh + '.' + u.ver + '.' + vence.toString(36) + '.' + acFirma_('s1|' + base), vence: vence * 1000 };
}
// Devuelve { slug, usuario, nombre, rol, codigo } o null.
function acSesion_(tok, slug) {
  var p = String(tok || '').split('.');
  if (p.length !== 6 || p[0] !== 's1' || (slug && p[1] !== slug)) return null;
  slug = p[1];
  if (!acIgual_(acFirma_('s1|' + p.slice(1, 5).join('|')), p[5])) return null;
  if (parseInt(p[4], 36) * 1000 < Date.now()) return null;
  var usuario = acHexTxt_(p[2]); if (!usuario) return null;
  var u;
  if (usuario === '~nodelico') { // Nodelico entrando desde "Mis clientes" (12 h)
    if (p[3] !== acVerAdmin_()) return null;
    u = { usuario: usuario, nombre: 'Nodelico', rol: 'Dueño', codigo: '*', ver: p[3], activo: true };
  } else {
    u = acUsuarios_(slug).filter(function (x) { return x.usuario === usuario; })[0];
    if (!u || !u.activo || String(u.ver) !== p[3]) return null;
  }
  var codigo = u.codigo === '*' || u.rol === 'Dueño' ? acMaestro_(slug) : u.codigo;
  if (!codigo) return null;
  return { slug: slug, usuario: u.usuario, nombre: u.nombre, rol: u.rol, codigo: codigo, ver: u.ver, dueno: u.rol === 'Dueño' };
}
// La versión de los pases de Nodelico cambia si cambia el código de administrador.
function acVerAdmin_() { return 'a' + acFirma_('adm|' + (nlProp_('ALTA_ADMIN') || '-')).slice(0, 6); }

// ── Puerta: primera línea de doGet y doPost ──
function acPuerta_(e, b) {
  if (AC_DENTRO) return null;
  AC_SES = null;
  var q = (e && e.parameter) || {}; b = b || {};
  var acc = String(b.accion || ''), esPost = !!acc;
  if (/^ac_/.test(acc)) {
    var r; try { r = acManejar_(acc, b); } catch (x) { console.error('acceso ' + acc + ': ' + (x && x.stack || x)); r = { ok: false, error: 'No pudimos completar el pedido. Probá de nuevo en un momento.' }; }
    return acJson_(r);
  }
  if (esPost && /^(bot_|alta_|ad_|pl_|plan_ver|mt_)/.test(acc)) return null;
  var slug = String((esPost ? b.slug : q.l) || '').toLowerCase().trim(), k = String((esPost ? b.k : q.k) || '').trim();
  if (!slug || !k) return null;
  if (/^s1\./.test(k)) {
    var s = null; try { s = acSesion_(k, slug); } catch (x) { console.log('acSesion_: ' + x); }
    if (!s) return acPedirEntrar_(esPost, q, slug);
    AC_SES = s;
    if (esPost) { b.k = s.codigo; return null; }
    // Pantalla del panel: se arma con el código y adentro se cambia por el pase (así el panel manda el pase en cada pedido).
    var q2 = {}; Object.keys(q).forEach(function (x) { q2[x] = q[x]; }); q2.k = s.codigo;
    var out; AC_DENTRO = true;
    try { out = doGet({ parameter: q2, parameters: (e && e.parameters) || {}, queryString: '' }); } finally { AC_DENTRO = false; }
    try { var c = out.getContent(); if (c && c.indexOf(s.codigo) >= 0) out.setContent(c.split(s.codigo).join(k)); } catch (x) { console.log('acPuerta_ pantalla: ' + x); }
    return out;
  }
  var activo = false; try { activo = acActivo_(slug); } catch (x) { console.log('acActivo_: ' + x); }
  return activo ? acPedirEntrar_(esPost, q, slug) : null;
}
function acPedirEntrar_(esPost, q, slug) {
  var msg = 'Tu sesión venció. Volvé a entrar con tu usuario y contraseña.';
  if (esPost) return acJson_({ ok: false, acceso: 'entrar', error: msg });
  var link = (nlProp_('PANEL_URL') || 'https://local.nodelico.com/panel.html') + '?l=' + encodeURIComponent(slug);
  var html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entrar al panel</title></head>' +
    '<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;text-align:center;padding:24px;font:16px/1.45 system-ui,-apple-system,sans-serif;background:#FBF7F1;color:#2B2622">' +
    '<b style="font-size:18px">Para ver el panel, entrá con tu usuario</b><span style="color:#7A6F66">' + msg + '</span>' +
    '<a href="' + link + '" target="_top" style="justify-self:center;padding:12px 20px;border-radius:12px;background:#2B2622;color:#fff;text-decoration:none;font-weight:600">Entrar</a></body></html>';
  if (q.f === 'json') return acJson_({ acceso: 'entrar', html: html });
  return HtmlService.createHtmlOutput(html).setTitle('Entrar al panel').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ── Acciones ──
function acManejar_(acc, b) {
  var slug = String(b.slug || '').toLowerCase().trim().slice(0, 80);
  switch (acc) {
    case 'ac_estado': return acEstado_(slug, b);
    case 'ac_crear': return acCrear_(slug, b);
    case 'ac_entrar': return acEntrar_(slug, b);
    case 'ac_renovar': return acRenovar_(slug, b);
    case 'ac_olvide': return acOlvide_(slug, b);
    case 'ac_restablecer': return acRestablecer_(slug, b);
    case 'ac_mi_clave': return acMiClave_(slug, b);
    case 'ac_equipo': return acEquipo_(slug, b);
    case 'ac_guardar': return acGuardar_(slug, b);
    case 'ac_admin': return acAdmin_(slug, b);
  }
  return { ok: false, error: 'Acción no válida.' };
}
function acSesionDe_(slug, b) { var s = acSesion_(String(b.k || ''), slug); return s; }
function acRespuestaSesion_(slug, u, recordar) {
  var p = acPase_(slug, u, recordar), L = acLocal_(slug) || {};
  return { ok: true, t: p.t, vence: p.vence, slug: slug, usuario: u.usuario, nombre: u.nombre, rol: u.rol, local: L.nombre || slug, recordar: !!recordar };
}

// ¿El local pide usuario? ¿El que abre con el link viejo es el dueño (puede crear el suyo)?
function acEstado_(slug, b) {
  var L = slug && acLocal_(slug);
  if (!L) return { ok: false, error: 'No encontré el local.' };
  var activo = acActivo_(slug), k = String(b.k || '').trim(), dueno = false;
  if (!activo && k && !/^s1\./.test(k)) dueno = acIgual_(k, acMaestro_(slug) || '-');
  var sug = acNormUsuario_((L.responsable.split(' ')[0] || '') || L.slug.split('-')[0]).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9._-]/g, '');
  return { ok: true, activo: activo, dueno: dueno, demo: acEsDemo_(L), local: L.nombre, sugerido: dueno ? (sug.length >= 3 ? sug : L.slug.slice(0, 20)) : '', email: dueno ? L.email : '' };
}

// Primer ingreso de un local que ya existía: el dueño (con el link de siempre) crea su usuario.
function acCrear_(slug, b) {
  var L = slug && acLocal_(slug);
  if (!L) return { ok: false, error: 'No encontré el local.' };
  if (acFreno_('cr_' + slug, 10, 900)) return { ok: false, error: 'Demasiados intentos. Esperá unos minutos.' };
  var k = String(b.k || '').trim(), m = acMaestro_(slug);
  if (!m || !acIgual_(k, m)) return { ok: false, error: 'El link del panel no es válido.' };
  var lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    acOlvidarCache_(slug);
    if (acActivo_(slug)) return { ok: false, error: 'Este panel ya tiene usuario. Entrá con tu usuario y contraseña.', activo: true };
    var r = acNuevoDueno_(slug, L, b);
    if (r.error) return { ok: false, error: r.error };
    return acRespuestaSesion_(slug, r.u, b.recordar !== false);
  } finally { lk.releaseLock(); }
}
function acNuevoDueno_(slug, L, d) {
  var usuario = acNormUsuario_(d.usuario), clave = String(d.clave || '');
  if (!acUsuarioOk_(usuario)) return { error: 'El usuario tiene que tener entre 3 y 40 letras o números, sin espacios (también puede llevar . _ -).' };
  var ec = acClaveError_(clave, usuario); if (ec) return { error: ec };
  var email = String(d.email || L.email || '').trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'Revisá el mail.' };
  var ya = acUsuarios_(slug).filter(function (x) { return x.usuario === usuario; })[0];
  var obj = { Slug: slug, Usuario: usuario, Nombre: String(d.nombre || L.responsable || 'Dueño').slice(0, 60), Rol: 'Dueño', 'Código': '*', Clave: acClaveGuardar_(clave),
    'Versión': ya ? String((+ya.ver || 1) + 1) : '1', Activo: 'Sí', Email: email, Creado: acAhora_(), 'Último ingreso': acAhora_() };
  if (ya) acEscribir_(ya, obj); else acAgregar_(obj);
  acOlvidarCache_(slug);
  return { u: { usuario: usuario, nombre: obj.Nombre, rol: 'Dueño', ver: obj['Versión'] } };
}

function acEntrar_(slug, b) {
  var usuario = acNormUsuario_(b.usuario).slice(0, 60), clave = String(b.clave || '').slice(0, 200);
  if (!usuario || !clave) return { ok: false, error: 'Escribí tu usuario y tu contraseña.' };
  if (acFreno_('en_' + slug + '_' + usuario, 6, 900) || acFreno_('enl_' + (slug || '-'), 40, 900)) return { ok: false, error: 'Demasiados intentos. Por seguridad, esperá 15 minutos y probá de nuevo.' };
  var cand = slug ? acUsuarios_(slug).filter(function (x) { return x.usuario === usuario; }) : acTodos_().filter(function (x) { return x.usuario === usuario; });
  var u = null;
  for (var i = 0; i < cand.length && !u; i++) if (cand[i].clave && acClaveBien_(clave, cand[i].clave)) u = cand[i];
  if (!cand.length) acClaveBien_(clave, 'h1$' + AC_VUELTAS + '$0000000000000000$0'); // mismo tiempo exista o no el usuario
  if (!u) return { ok: false, error: 'El usuario o la contraseña no coinciden.' };
  if (!u.activo) return { ok: false, error: 'Tu acceso está apagado. Pedile al dueño del local que lo prenda.' };
  if (!nlLocales_()[u.slug]) return { ok: false, error: 'Este local está pausado. Escribinos a Nodelico.' };
  try { acEscribir_(u, { 'Último ingreso': acAhora_() }); } catch (x) { console.log('Último ingreso: ' + x); }
  return acRespuestaSesion_(u.slug, u, b.recordar !== false);
}

// Renueva el pase (el panel lo pide al abrir si pasó una semana): así nadie que lo usa seguido tiene que volver a entrar.
function acRenovar_(slug, b) {
  var s = acSesionDe_(slug, b);
  if (!s) return { ok: false, acceso: 'entrar', error: 'Tu sesión venció.' };
  return acRespuestaSesion_(slug, { usuario: s.usuario, nombre: s.nombre, rol: s.rol, ver: s.ver }, b.recordar !== false);
}

function acOlvide_(slug, b) {
  var usuario = acNormUsuario_(b.usuario).slice(0, 60), generico = { ok: true, msg: 'Si ese usuario es del dueño del local, le mandamos un mail con un link para crear una contraseña nueva. Revisá también el correo no deseado.' };
  if (!usuario) return { ok: false, error: 'Escribí tu usuario.' };
  if (acFreno_('ol_' + (slug || '-'), 5, 3600)) return { ok: false, error: 'Ya mandamos varios mails. Esperá un rato y revisá tu correo.' };
  var cand = (slug ? acUsuarios_(slug) : acTodos_()).filter(function (x) { return x.usuario === usuario; });
  var u = cand[0];
  if (!u) return generico;
  if (u.rol !== 'Dueño') return { ok: true, equipo: true, msg: 'Pedile al dueño del local que te cree una contraseña nueva desde Cuenta › Usuarios y accesos.' };
  var L = acLocal_(u.slug) || {}, email = u.email || L.email;
  if (!email) return { ok: true, sinMail: true, msg: 'No tenemos un mail para mandarte el link. Escribinos por WhatsApp y te ayudamos a entrar.' };
  var vence = (Math.floor(Date.now() / 1000) + 3600).toString(36), uh = acTxtHex_(u.usuario);
  var r = 'r1.' + u.slug + '.' + uh + '.' + u.ver + '.' + vence + '.' + acFirma_('r1|' + u.slug + '|' + uh + '|' + u.ver + '|' + vence);
  var link = (nlProp_('PANEL_URL') || 'https://local.nodelico.com/panel.html') + '?l=' + encodeURIComponent(u.slug) + '#r=' + r;
  acMandarMail_(email, L.nombre || u.slug, u.usuario, link);
  generico.mail = email.replace(/^(.)(.*)(@.*)$/, function (_, a, m, d) { return a + m.replace(/./g, '•').slice(0, 6) + d; });
  generico.msg = 'Te mandamos un mail a ' + generico.mail + ' con un link para crear una contraseña nueva. Vence en una hora.';
  return generico;
}
function acMandarMail_(email, local, usuario, link) {
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var html = '<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:#2B2622;max-width:480px">' +
    '<p style="margin:0 0 14px">Hola,</p><p style="margin:0 0 14px">Pediste crear una contraseña nueva para el panel de <b>' + esc(local) + '</b> (usuario <b>' + esc(usuario) + '</b>).</p>' +
    '<p style="margin:22px 0"><a href="' + esc(link) + '" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#2B2622;color:#fff;text-decoration:none;font-weight:600">Crear contraseña nueva</a></p>' +
    '<p style="margin:0 0 14px;color:#7A6F66;font-size:13px">El link sirve una sola vez y vence en una hora. Si no lo pediste vos, ignorá este mail: tu contraseña sigue igual.</p>' +
    '<p style="margin:24px 0 0;color:#7A6F66;font-size:13px">Nodelico</p></div>';
  MailApp.sendEmail({ to: email, subject: 'Contraseña nueva para el panel de ' + local, htmlBody: html, name: 'Nodelico', replyTo: 'contacto@nodelico.com',
    body: 'Pediste crear una contraseña nueva para el panel de ' + local + ' (usuario ' + usuario + '). Entrá acá (vence en una hora): ' + link });
}
function acRestablecer_(slug, b) {
  var p = String(b.r || '').split('.');
  if (p.length !== 6 || p[0] !== 'r1' || p[1] !== slug) return { ok: false, error: 'El link no es válido. Pedí uno nuevo.' };
  if (!acIgual_(acFirma_('r1|' + p.slice(1, 5).join('|')), p[5]) || parseInt(p[4], 36) * 1000 < Date.now()) return { ok: false, error: 'El link venció o ya se usó. Pedí uno nuevo desde "Olvidé mi contraseña".' };
  var lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    acOlvidarCache_(slug);
    var usuario = acHexTxt_(p[2]), u = acUsuarios_(slug).filter(function (x) { return x.usuario === usuario; })[0];
    if (!u || String(u.ver) !== p[3]) return { ok: false, error: 'El link venció o ya se usó. Pedí uno nuevo desde "Olvidé mi contraseña".' };
    if (!u.activo) return { ok: false, error: 'Este acceso está apagado.' };
    var ec = acClaveError_(b.clave, u.usuario); if (ec) return { ok: false, error: ec };
    var ver = String((+u.ver || 1) + 1);
    acEscribir_(u, { Clave: acClaveGuardar_(String(b.clave)), 'Versión': ver, 'Último ingreso': acAhora_() });
    acOlvidarCache_(slug);
    u.ver = ver;
    return acRespuestaSesion_(slug, u, b.recordar !== false);
  } finally { lk.releaseLock(); }
}
function acMiClave_(slug, b) {
  var s = acSesionDe_(slug, b);
  if (!s || s.usuario === '~nodelico') return { ok: false, acceso: 'entrar', error: 'Tu sesión venció.' };
  if (acFreno_('mc_' + slug + '_' + s.usuario, 6, 900)) return { ok: false, error: 'Demasiados intentos. Esperá 15 minutos.' };
  var lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    acOlvidarCache_(slug);
    var u = acUsuarios_(slug).filter(function (x) { return x.usuario === s.usuario; })[0];
    if (!u || !acClaveBien_(b.actual, u.clave)) return { ok: false, error: 'La contraseña actual no coincide.' };
    var ec = acClaveError_(b.nueva, u.usuario); if (ec) return { ok: false, error: ec };
    var ver = String((+u.ver || 1) + 1);
    acEscribir_(u, { Clave: acClaveGuardar_(String(b.nueva)), 'Versión': ver });
    acOlvidarCache_(slug);
    u.ver = ver;
    return acRespuestaSesion_(slug, u, b.recordar !== false);
  } finally { lk.releaseLock(); }
}

// ── Usuarios y accesos (solo el dueño) ──
function acSoloDueno_(slug, b) {
  var s = acSesionDe_(slug, b);
  if (!s) return { error: { ok: false, acceso: 'entrar', error: 'Tu sesión venció.' } };
  if (!s.dueno) return { error: { ok: false, error: 'Solo el dueño puede ver y cambiar los usuarios.' } };
  return { s: s };
}
function acTope_(slug) {
  try {
    if (typeof plDe_ !== 'function') return 0;
    var r = plDe_(slug); if (!r) return 0;
    return PL_USUARIOS[(PL_PLANES[plOrden_(r.plan)] || {}).nivel] || 3;
  } catch (e) { return 0; }
}
function acEquipo_(slug, b) {
  var a = acSoloDueno_(slug, b); if (a.error) return a.error;
  var L = acLocal_(slug), tp = acTipoPanel_(L), lista = acUsuarios_(slug);
  var out = { ok: true, tipo: tp, rubro: L.tipo, local: L.nombre, yo: a.s.usuario, tope: acTope_(slug),
    usuarios: lista.map(function (u) { return { usuario: u.usuario, nombre: u.nombre, rol: u.rol === 'Profesional' ? 'Profesional' : u.rol, activo: u.activo, ultimo: u.ultimo, creado: u.creado, email: u.rol === 'Dueño' ? u.email : '' }; }),
    roles: tp === 'resto' ? AC_ROLES_RESTO.slice() : tp === 'turnos' ? ['Acceso completo', 'Profesional'] : ['Acceso completo'], profesionales: [], sinUsuario: [] };
  var ss = SpreadsheetApp.openById(nlLocales_()[slug].sheet), usados = lista.map(function (u) { return u.codigo; });
  if (tp === 'turnos' && ss.getSheetByName('Profesionales')) {
    nlLeer_(ss, 'Profesionales').forEach(function (r) {
      var n = String(r.Profesional || '').trim(); if (!n) return;
      var k = String(r['Código acceso'] || '').trim();
      if (!(k && usados.indexOf(k) >= 0)) out.profesionales.push(n);
    });
  }
  if (tp === 'resto' && ss.getSheetByName('Equipo')) {
    nlLeer_(ss, 'Equipo').forEach(function (r) {
      var k = String(r['Código'] || '').trim(); if (!k || usados.indexOf(k) >= 0 || /^(no|false)$/i.test(String(r.Activo || '').trim())) return;
      out.sinUsuario.push({ nombre: String(r.Nombre || '').trim(), rol: typeof ppRolNorm_ === 'function' ? ppRolNorm_(r.Rol) : String(r.Rol || ''), ref: acFirma_('eq|' + slug + '|' + k).slice(0, 12) });
    });
  }
  return out;
}
function acGuardar_(slug, b) {
  var a = acSoloDueno_(slug, b); if (a.error) return a.error;
  var op = String(b.op || ''), L = acLocal_(slug), tp = acTipoPanel_(L), res = null, fila = null;
  acOlvidarCache_(slug);
  var lista = acUsuarios_(slug), usuario = acNormUsuario_(b.usuario), u = lista.filter(function (x) { return x.usuario === usuario; })[0];
  if (op === 'nuevo') {
    var nombre = String(b.nombre || '').replace(/[<>]/g, '').trim().slice(0, 60);
    if (nombre.length < 2) return { ok: false, error: 'Escribí el nombre de la persona.' };
    if (!acUsuarioOk_(usuario)) return { ok: false, error: 'El usuario tiene que tener entre 3 y 40 letras o números, sin espacios (también puede llevar . _ -).' };
    if (u || acTodos_().some(function (x) { return x.usuario === usuario; })) return { ok: false, error: 'Ese usuario ya existe. Probá con otro (por ejemplo, agregale el nombre del local).' };
    var ec = acClaveError_(b.clave, usuario); if (ec) return { ok: false, error: ec };
    var tope = acTope_(slug), activos = lista.filter(function (x) { return x.rol !== 'Dueño' && x.activo; }).length;
    if (tope && activos + 1 >= tope) return { ok: false, error: 'Tu plan permite ' + tope + ' usuarios del panel (con vos incluido). Si necesitás más, escribinos y te los sumamos.' };
    var rol = String(b.rol || ''), codigo = '', ss = SpreadsheetApp.openById(nlLocales_()[slug].sheet);
    // El código interno se arma antes (Equipo y Profesionales tienen su propio candado).
    if (tp === 'resto') {
      if (AC_ROLES_RESTO.indexOf(rol) < 0) return { ok: false, error: 'Elegí qué hace en el local.' };
      if (b.ref) { // persona que ya estaba en Equipo con su link
        nlLeer_(ss, 'Equipo').forEach(function (r) { var k = String(r['Código'] || '').trim(); if (k && acFirma_('eq|' + slug + '|' + k).slice(0, 12) === String(b.ref)) { codigo = k; rol = typeof ppRolNorm_ === 'function' ? ppRolNorm_(r.Rol) : rol; } });
        if (!codigo) return { ok: false, error: 'No encontré a esa persona en el equipo.' };
      } else {
        var r1 = ppEquipo_({ slug: slug, k: acMaestro_(slug), op: 'agregar', nombre: nombre, rol: rol });
        if (!r1 || !r1.ok || !r1.codigo) return { ok: false, error: (r1 && r1.error) || 'No pude sumarlo al equipo.' };
        codigo = r1.codigo;
      }
    } else if (tp === 'turnos' && rol === 'Profesional') {
      var pn = String(b.profesional || '').trim(), P = nlLeer_(ss, 'Profesionales').filter(function (r) { return String(r.Profesional || '').trim() === pn; })[0];
      if (!P) return { ok: false, error: 'Elegí qué profesional es.' };
      codigo = String(P['Código acceso'] || '').trim();
      if (!codigo) {
        if (typeof cjAcceso_ !== 'function') return { ok: false, error: 'No pude crear su acceso.' };
        var r2 = cjAcceso_(ss, { profesional: pn }, { slug: slug, panel: nlProp_('PANEL_URL') });
        codigo = decodeURIComponent((String(r2 && r2.link || '').match(/[?&]k=([^&]+)/) || [])[1] || '');
        if (!codigo) return { ok: false, error: 'No pude crear su acceso.' };
      }
    } else { rol = 'Acceso completo'; codigo = '*'; }
    fila = { Slug: slug, Usuario: usuario, Nombre: nombre, Rol: rol, 'Código': codigo, Clave: acClaveGuardar_(String(b.clave)), 'Versión': '1', Activo: 'Sí', Email: '', Creado: acAhora_(), 'Último ingreso': '' };
  } else if (!u) return { ok: false, error: 'No encontré ese usuario.' };
  var esYo = u && (u.usuario === a.s.usuario || u.rol === 'Dueño');
  var cambio = null;
  if (op === 'clave') {
    if (u.rol === 'Dueño' && u.usuario !== a.s.usuario && a.s.usuario !== '~nodelico') return { ok: false, error: 'No se puede cambiar la contraseña de otro dueño.' };
    var ec2 = acClaveError_(b.clave, u.usuario); if (ec2) return { ok: false, error: ec2 };
    cambio = { Clave: acClaveGuardar_(String(b.clave)), 'Versión': String((+u.ver || 1) + 1) };
  } else if (op === 'activar') {
    if (esYo) return { ok: false, error: 'Tu propio acceso no se puede apagar.' };
    cambio = { Activo: b.activo ? 'Sí' : 'No' };
  } else if (op === 'email') {
    if (u.rol !== 'Dueño') return { ok: false, error: 'El mail es solo para el dueño.' };
    var em = String(b.email || '').trim().toLowerCase();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return { ok: false, error: 'Revisá el mail.' };
    cambio = { Email: em };
  } else if (op === 'borrar') {
    if (esYo) return { ok: false, error: 'Tu propio acceso no se puede borrar.' };
  } else if (op !== 'nuevo') return { ok: false, error: 'Operación no válida.' };
  var lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    acOlvidarCache_(slug);
    var ahora = acUsuarios_(slug), u2 = ahora.filter(function (x) { return x.usuario === usuario; })[0];
    if (op === 'nuevo') {
      if (u2) return { ok: false, error: 'Ese usuario ya existe. Probá con otro.' };
      acAgregar_(fila);
    } else {
      if (!u2) return { ok: false, error: 'No encontré ese usuario.' };
      if (op === 'borrar') acHoja_(true).deleteRow(u2.fila); else acEscribir_(u2, cambio);
    }
    acOlvidarCache_(slug);
    res = { hecho: op, usuario: usuario };
  } finally { lk.releaseLock(); }
  // Si el dueño cambió su propia contraseña, le damos el pase nuevo (el viejo ya no sirve).
  var nuevoPase = null;
  if (op === 'clave' && usuario === a.s.usuario) {
    var yo = acUsuarios_(slug).filter(function (x) { return x.usuario === usuario; })[0];
    if (yo) { nuevoPase = acRespuestaSesion_(slug, yo, b.recordar !== false); b.k = nuevoPase.t; }
  }
  var out = acEquipo_(slug, b); out.hecho = res.hecho; out.usuario = res.usuario;
  if (nuevoPase) { out.t = nuevoPase.t; out.vence = nuevoPase.vence; }
  return out;
}

// Nodelico entra al panel de un cliente desde "Mis clientes" (admin.html), sin conocer su contraseña. 12 horas.
function acAdmin_(slug, b) {
  var adm = nlProp_('ALTA_ADMIN');
  if (!adm || !acIgual_(String(b.k || ''), adm)) return { ok: false, error: 'Código de administrador no válido.' };
  if (!acLocal_(slug)) return { ok: false, error: 'No encontré el local.' };
  var p = acPase_(slug, { usuario: '~nodelico', ver: acVerAdmin_() }, false);
  return { ok: true, t: p.t, vence: p.vence, slug: slug, usuario: '~nodelico', nombre: 'Nodelico', rol: 'Dueño', local: acLocal_(slug).nombre };
}

// ── Alta (Alta.gs) ──
function acAltaValidar_(d) {
  if (!d || !d.usuario) return '';
  var u = acNormUsuario_(d.usuario);
  if (!acUsuarioOk_(u)) return 'El usuario del panel tiene que tener entre 3 y 40 letras o números, sin espacios.';
  if (acTodos_().some(function (x) { return x.usuario === u; })) return 'Ese usuario del panel ya existe. Elegí otro.';
  return acClaveError_(d.clave, u);
}
// Lo llama alCrear_ (que ya tiene el candado) después de registrar el local. Devuelve el usuario creado.
function acAltaCrear_(slug, d, email, nombre) {
  if (!d || !d.usuario) return '';
  acOlvidarCache_(slug);
  var r = acNuevoDueno_(slug, { email: email, responsable: nombre }, { usuario: d.usuario, clave: d.clave, email: email, nombre: String(d.responsable || '').trim() || 'Dueño' });
  if (r.error) throw new Error(r.error);
  return r.u.usuario;
}

// Prueba en el editor (no cambia nada): cuánto tarda una contraseña y que firme bien.
function probarAcceso() {
  var t = Date.now(), g = acClaveGuardar_('prueba-de-clave');
  Logger.log('guardar: ' + (Date.now() - t) + ' ms · ' + g.slice(0, 30) + '…');
  t = Date.now(); Logger.log('verificar bien: ' + acClaveBien_('prueba-de-clave', g) + ' · mal: ' + acClaveBien_('otra', g) + ' · ' + (Date.now() - t) + ' ms');
  Logger.log('locales con usuario: ' + acTodos_().filter(function (u) { return u.rol === 'Dueño'; }).length);
}
