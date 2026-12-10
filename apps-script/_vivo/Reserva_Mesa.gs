// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Reservar mesa viendo el plano (10/12/2026, pedido de Facu).
// En la página pública de un restaurante, bar o cafetería el cliente toca "Reservar mesa", elige
// cuántos son, el día y el horario, y después ve el plano del local (mesas, ventanas, puertas, baños,
// barra, plantas…) con las mesas libres para ese horario y toca la que quiere. Deja nombre y WhatsApp
// (con permiso, Ley 25.326) y la reserva queda en la pestaña Reservas con su Mesa, igual que las del bot.
//
// - Se muestra solo si el local toma reservas (mod_reservas = Sí), ya acomodó su plano en el panel
//   (pestaña "Plano de mesas") y, si tiene plan cargado, incluye Gestión del salón.
//   Para apagarlo sin tocar el plano: Configuración › reserva_mesa_online = No.
// - Disponibilidad: Horarios, Fechas_Especiales (cerrado), reserva_anticipacion_horas, reserva_duracion_min
//   (cuánto ocupa una mesa), reserva_max_personas y la capacidad de los sectores reservables de Espacios
//   (mismas reglas que botReservar_ de Bot.gs). Una mesa está ocupada si tiene otra reserva que se pisa
//   en ese horario o, para ahora mismo, si está abierta en el salón.
// - Mesas que se ofrecen: las de sectores reservables, con lugares para el grupo y sin que sobren más de
//   RVM_HOLGURA (que 2 personas no se lleven la mesa de 8). Siempre se puede elegir "Sin preferencia".
// - La página nunca recibe nombres ni teléfonos de otras reservas: solo qué mesa está ocupada y cuándo.
// Acciones públicas (EX_ACCIONES, pasan por nlFreno_): reserva_mesa_ver y reserva_mesa.
// Gancho: lpBoton_ (MiLocal_Ideas.gs) → rvmPagina_(html, q) antes de ptPagina_ (la fila #reservar pasa a ser
// la acción principal de la portada).
// ════════════════════════════════════════════════════════════════════════════

var RVM_DIAS = 30;          // días que se ofrecen para reservar desde la página
var RVM_HOLGURA = 3;        // lugares de más que puede tener la mesa elegida
var RVM_PASO = 30;          // minutos entre horarios
var RVM_DIAS_SEM = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
var RVM_CORTO = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
var RVM_MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

(function () {
  if (typeof EX_ACCIONES === 'undefined') return;
  EX_ACCIONES.reserva_mesa_ver = function (b) { return rvmSeguro_(function () { return rvmVer_(b || {}); }); };
  EX_ACCIONES.reserva_mesa = function (b) { return rvmSeguro_(function () { return rvmReservar_(b || {}); }); };
})();

function rvmSeguro_(f) {
  try { return f(); } catch (e) { console.error('reserva_mesa: ' + (e && e.stack || e)); return { ok: false, error: 'No pudimos completar la reserva. Probá de nuevo en un momento.' }; }
}

// ── Utilidades (propias, para no depender del orden de los otros archivos) ──
function rvmSi_(v) { return v === true || /^(true|s[ií])$/i.test(String(v == null ? '' : v).trim()); }
function rvmNum_(v) { return Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0; }
function rvmMin_(h) { var m = String(h || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : -1; }
function rvmHora_(n) { return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2); }
function rvmHoy_() { return Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd'); }
function rvmAhoraMin_() { var p = Utilities.formatDate(new Date(), NL_TZ, 'HH:mm').split(':'); return +p[0] * 60 + +p[1]; }
function rvmIso_(v) {
  var s = String(v || ''), m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (m) return s;
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}
function rvmUtc_(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2], 12); }
function rvmSumar_(iso, n) { var d = new Date(rvmUtc_(iso) + n * 864e5); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
function rvmDiaSem_(iso) { return new Date(rvmUtc_(iso)).getUTCDay() || 7; } // 1 = lunes … 7 = domingo
function rvmEntre_(a, b) { return Math.round((rvmUtc_(b) - rvmUtc_(a)) / 864e5); }
function rvmDdmm_(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function rvmEtiqueta_(iso) { var p = iso.split('-'); return RVM_DIAS_SEM[rvmDiaSem_(iso)] + ' ' + (+p[2]) + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+p[1] - 1]; }
function rvmTel_(v) {
  var d = String(v || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10) d = '549' + d; else if (d.length === 12 && /^54(?!9)/.test(d)) d = '549' + d.slice(2); else if (d.length === 11 && /^9/.test(d)) d = '54' + d;
  return d.slice(0, 15);
}
function rvmCfg_(ss) { var c = {}; nlLeer_(ss, 'Configuración').forEach(function (r) { if (r.Clave) c[r.Clave] = r.Valor; }); return c; }
function rvmLock_(f) { var lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } }

// ── El local: ¿tiene la reserva con plano encendida? ──
function rvmLocal_(slug) {
  slug = String(slug || '').toLowerCase().trim();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return { error: 'No encontramos el local.' };
  var L = nlLocales_()[slug]; if (!L) return { error: 'No encontramos el local.' };
  var ss = SpreadsheetApp.openById(L.sheet), cfg = rvmCfg_(ss);
  return { slug: slug, L: L, ss: ss, cfg: cfg };
}
function rvmEncendido_(c) {
  if (!rvmSi_(c.cfg.mod_reservas)) return 'Este local no toma reservas online.';
  if (/^no$/i.test(String(c.cfg.reserva_mesa_online || '').trim())) return 'Este local no toma reservas desde la página.';
  if (!c.ss.getSheetByName(typeof MPL_HOJA !== 'undefined' ? MPL_HOJA : 'Plano de mesas')) return 'Este local todavía no armó su plano.';
  if (typeof plDe_ === 'function') {
    var p = null; try { p = plDe_(c.slug); } catch (e) { p = null; }
    if (p && (p.servicios || []).indexOf('salon') < 0) return 'Este local no toma reservas desde la página.';
  }
  return '';
}

// ── Datos que usan la página y la reserva ──
function rvmReglas_(c) {
  var cfg = c.cfg, ss = c.ss;
  var hor = {}; nlLeer_(ss, 'Horarios').forEach(function (r) { if (r['Día']) hor[String(r['Día']).trim()] = r; });
  var cerr = {}; nlLeer_(ss, 'Fechas_Especiales').forEach(function (r) { var iso = rvmIso_(r.Fecha); if (iso && /cerrad/i.test(r['Qué pasa'] || '')) cerr[iso] = String(r.Detalle || 'Cerrado'); });
  // Sectores de Espacios: cuáles se reservan y cuántos lugares suman (para no pasarse de capacidad).
  var res = {}, cap = 0, hayCol = false;
  nlLeer_(ss, 'Espacios').forEach(function (r) {
    var s = String(r.Sector || '').trim(); if (!s) return;
    var tiene = Object.prototype.hasOwnProperty.call(r, 'Reservable'); hayCol = hayCol || tiene;
    var si = !tiene || rvmSi_(r.Reservable); res[s] = si;
    if (si) cap += rvmNum_(r.Lugares);
  });
  return {
    hor: hor, cerr: cerr, res: res, cap: cap,
    dur: rvmNum_(cfg.reserva_duracion_min) || 90, max: rvmNum_(cfg.reserva_max_personas) || 12,
    antic: rvmNum_(cfg.reserva_anticipacion_horas) || 0, tol: rvmNum_(cfg.reserva_tolerancia_min) || 0
  };
}
// Horarios de un día: cada RVM_PASO min, hasta media hora antes de cerrar (como el bot).
function rvmTurnos_(R, iso) {
  var r = R.hor[RVM_DIAS_SEM[rvmDiaSem_(iso)]]; if (!r || !rvmSi_(r.Abre)) return [];
  return [['Mediodía desde', 'Mediodía hasta', 'Mediodía'], ['Noche desde', 'Noche hasta', 'Noche']].map(function (p) {
    var a = rvmMin_(r[p[0]]), b = rvmMin_(r[p[1]]); if (a < 0 || b < 0) return null;
    return { a: a, b: b <= a ? b + 1440 : b, n: p[2] };
  }).filter(Boolean);
}
function rvmHorarios_(R, iso, hoy, ahora) {
  if (R.cerr[iso]) return [];
  var dias = rvmEntre_(hoy, iso), out = [];
  rvmTurnos_(R, iso).forEach(function (t) {
    var ini = Math.ceil(t.a / RVM_PASO) * RVM_PASO, fin = Math.min(t.b - 30, 1439);
    for (var m = ini; m <= fin; m += RVM_PASO) if (dias * 1440 + m - ahora >= R.antic * 60) out.push({ h: rvmHora_(m), m: m, t: t.n });
  });
  return out;
}
// Plano tal como lo ve el cliente (sin nada interno) y qué mesas se ofrecen.
function rvmPlano_(ss, R) {
  var pl = typeof mplLeerPlano_ === 'function' ? mplLeerPlano_(ss) : null; if (!pl) return null;
  var items = pl.items.map(function (x) {
    var o = { tipo: x.tipo, sector: x.sector, x: x.x, y: x.y, w: x.w, h: x.h };
    if (x.forma) o.forma = x.forma; if (x.lugares) o.lugares = x.lugares; if (x.texto) o.texto = x.texto; if (x.giro) o.giro = x.giro;
    if (x.tipo === 'Mesa') { o.mesa = x.mesa; o.reservable = R.res[x.sector] !== false; }
    return o;
  });
  return { sectores: pl.sectores, items: items };
}
// Reservas que ocupan lugar (sin datos personales): fecha, hora, mesa y personas.
function rvmOcupadas_(ss, hoy, hasta) {
  return nlLeer_(ss, 'Reservas').filter(function (r) { return r.ID && !/cancel|no vino/i.test(r.Estado || ''); }).map(function (r) {
    return { f: rvmIso_(r.Fecha), h: rvmMin_(r.Hora), m: rvmNum_(r.Mesa), p: rvmNum_(r.Personas) || 1 };
  }).filter(function (o) { return o.f && o.f >= hoy && o.f <= hasta && o.h >= 0; });
}
function rvmAbiertas_(ss) {
  return nlLeer_(ss, 'Códigos de mesa').filter(function (r) { return rvmNum_(r.Mesa) && String(r['Código'] || '').replace(/\D/g, ''); }).map(function (r) { return rvmNum_(r.Mesa); });
}
function rvmApta_(lugares, personas) { return lugares >= personas && lugares - personas <= RVM_HOLGURA; }
function rvmMesaLibre_(ocup, abiertas, mesa, iso, min, R, hoy, ahora) {
  if (ocup.some(function (o) { return o.m === mesa && o.f === iso && Math.abs(o.h - min) < R.dur; })) return false;
  if (iso === hoy && abiertas.indexOf(mesa) >= 0 && min - ahora < R.dur) return false;
  return true;
}
function rvmPersonasEn_(ocup, iso, min, R) {
  return ocup.filter(function (o) { return o.f === iso && Math.abs(o.h - min) < R.dur; }).reduce(function (a, o) { return a + o.p; }, 0);
}

// ── reserva_mesa_ver: todo lo que la página necesita en un solo pedido ──
// Lo que casi no cambia (configuración, horarios, espacios y plano) queda 5 minutos en caché: así la pantalla
// abre leyendo solo Reservas y Códigos de mesa.
function rvmEstatico_(slug) {
  slug = String(slug || '').toLowerCase().trim();
  var cache = CacheService.getScriptCache(), k = 'rvm_e_' + slug, v = null;
  try { v = cache.get(k); } catch (e) {}
  if (v) return JSON.parse(v);
  var c = rvmLocal_(slug); if (c.error) return { error: c.error };
  var no = rvmEncendido_(c), o;
  if (no) o = { apagado: no, wa: String(c.cfg.whatsapp_local || '').replace(/\D/g, '') };
  else {
    var R = rvmReglas_(c), cfg = c.cfg;
    o = { sheet: c.L.sheet, R: R, plano: rvmPlano_(c.ss, R), nombre: String(cfg.nombre_local || ''), wa: String(cfg.whatsapp_local || '').replace(/\D/g, ''),
      direccion: String(cfg.direccion || '').replace(/\s*\(.*?\)/g, ''), mapa: String(cfg.link_maps || '') };
  }
  try { var t = JSON.stringify(o); if (t.length < 90000) cache.put(k, t, 300); } catch (e) {}
  return o;
}

function rvmVer_(b) {
  var E = rvmEstatico_(b.slug); if (E.error) return { ok: false, error: E.error };
  if (E.apagado) return { ok: false, apagado: true, error: E.apagado, wa: E.wa };
  var ss = SpreadsheetApp.openById(E.sheet), c = { ss: ss };
  var R = E.R, hoy = rvmHoy_(), ahora = rvmAhoraMin_(), hasta = rvmSumar_(hoy, RVM_DIAS - 1);
  var dias = [];
  for (var i = 0; i < RVM_DIAS; i++) {
    var iso = rvmSumar_(hoy, i), p = iso.split('-'), ds = rvmDiaSem_(iso);
    dias.push({ iso: iso, d: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : RVM_CORTO[ds], n: +p[2], mes: RVM_MES[+p[1] - 1], largo: rvmEtiqueta_(iso),
      cerrado: R.cerr[iso] ? R.cerr[iso] : '', horarios: rvmHorarios_(R, iso, hoy, ahora) });
  }
  return { ok: true, nombre: E.nombre, hoy: hoy, ahora: rvmHora_(ahora), dias: dias, plano: E.plano,
    ocupadas: rvmOcupadas_(c.ss, hoy, hasta), abiertas: rvmAbiertas_(c.ss), dur: R.dur, cap: R.cap, max: R.max, tol: R.tol, holgura: RVM_HOLGURA,
    wa: E.wa, direccion: E.direccion, mapa: E.mapa };
}

// ── reserva_mesa: valida todo de nuevo en el servidor y guarda ──
function rvmReservar_(b) {
  var c = rvmLocal_(b.slug); if (c.error) return { ok: false, error: c.error };
  var no = rvmEncendido_(c); if (no) return { ok: false, error: no };
  var R = rvmReglas_(c), hoy = rvmHoy_(), ahora = rvmAhoraMin_();
  var iso = rvmIso_(b.fecha), min = rvmMin_(b.hora), personas = parseInt(b.personas, 10) || 0, mesa = parseInt(b.mesa, 10) || 0;
  var nombre = String(b.nombre || '').replace(/[<>=]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60), wa = rvmTel_(b.wa);
  if (!iso || rvmEntre_(hoy, iso) < 0 || rvmEntre_(hoy, iso) >= RVM_DIAS) return { ok: false, error: 'Elegí un día de los próximos ' + RVM_DIAS + '.' };
  if (personas < 1) return { ok: false, error: 'Elegí para cuántas personas.' };
  if (personas > R.max) return { ok: false, error: 'Para más de ' + R.max + ' personas escribinos por WhatsApp y lo armamos.' };
  if (!rvmHorarios_(R, iso, hoy, ahora).some(function (x) { return x.m === min; })) return { ok: false, error: 'Ese horario ya no está disponible. Elegí otro.' };
  if (nombre.length < 2) return { ok: false, error: 'Escribí tu nombre.' };
  if (wa.length < 12) return { ok: false, error: 'Revisá tu WhatsApp: código de área y número, sin el 0 ni el 15.' };
  if (b.acepta !== true) return { ok: false, error: 'Tildá el permiso para que el local te escriba por la reserva.' };
  var it = null;
  if (mesa) {
    var pl = rvmPlano_(c.ss, R);
    it = pl ? pl.items.filter(function (x) { return x.tipo === 'Mesa' && x.mesa === mesa; })[0] : null;
    if (!it) return { ok: false, error: 'Esa mesa ya no está en el plano. Elegí otra.' };
    if (!it.reservable) return { ok: false, error: 'Las mesas de ' + it.sector + ' no se reservan: son por orden de llegada.' };
    if (!rvmApta_(it.lugares || 0, personas)) return { ok: false, error: 'La mesa ' + mesa + ' es para ' + it.lugares + '. Elegí otra para ' + personas + '.' };
  }
  var notas = String(b.notas || '').replace(/[<>]/g, '').trim().slice(0, 240);
  var ocasion = ['Cumpleaños', 'Aniversario', 'Trabajo', 'Otra'].indexOf(String(b.ocasion || '')) >= 0 ? String(b.ocasion) : '';
  return rvmLock_(function () {
    var ocup = rvmOcupadas_(c.ss, iso, iso);
    if (ocup.length && nlLeer_(c.ss, 'Reservas').some(function (r) { return r.ID && rvmIso_(r.Fecha) === iso && rvmTel_(r.WhatsApp) === wa && !/cancel|no vino/i.test(r.Estado || ''); }))
      return { ok: false, error: 'Ya tenés una reserva para ese día. Si querés cambiarla, escribinos por WhatsApp.' };
    if (R.cap && rvmPersonasEn_(ocup, iso, min, R) + personas > R.cap) return { ok: false, lleno: true, error: 'A esa hora ya no hay lugar para ' + personas + '. Probá otro horario.' };
    if (mesa && !rvmMesaLibre_(ocup, iso === hoy ? rvmAbiertas_(c.ss) : [], mesa, iso, min, R, hoy, ahora))
      return { ok: false, ocupada: true, error: 'Alguien acaba de reservar la mesa ' + mesa + ' para ese horario. Elegí otra.' };
    var sh = c.ss.getSheetByName('Reservas'); if (!sh) return { ok: false, error: 'Este local no toma reservas online.' };
    if (mesa && typeof ppCols_ === 'function') ppCols_(sh, ['Mesa']);
    rvmOrigenPagina_(sh);
    var id = 'R-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
    nlAgregar_(c.ss, 'Reservas', { Comercio_ID: c.L.cid, ID: id, Fecha: rvmDdmm_(iso), Hora: rvmHora_(min), Nombre: nombre, WhatsApp: wa, Personas: personas,
      Sector: it ? it.sector : 'Indistinto', 'Ocasión': ocasion, Estado: 'Confirmada', Recordatorio: 'Pendiente', Origen: 'Página', Mesa: mesa || '',
      Notas: ((mesa ? 'Eligió la mesa ' + mesa + ' en el plano. ' : '') + notas).trim() }, 'ID');
    if (typeof nlAvisar_ === 'function') nlAvisar_({ slug: c.slug, cid: c.L.cid }, 'reserva_bot', { id: id, fecha: rvmDdmm_(iso), hora: rvmHora_(min), personas: personas, nombre: nombre, mesa: mesa || '', origen: 'Página' });
    var sena = typeof ppSenaReserva_ === 'function' ? ppSenaReserva_(c.cfg, personas) : null;
    return { ok: true, id: id, fecha: rvmEtiqueta_(iso), iso: iso, hora: rvmHora_(min), personas: personas, mesa: mesa || 0, sector: it ? it.sector : '',
      tolerancia: R.tol, dur: R.dur, sena: sena, nombre: String(c.cfg.nombre_local || ''), direccion: String(c.cfg.direccion || '').replace(/\s*\(.*?\)/g, ''), mapa: String(c.cfg.link_maps || '') };
  });
}

// La lista de Origen de la plantilla (WhatsApp, Teléfono, Instagram, Presencial) no traía "Página": se suma una vez.
function rvmOrigenPagina_(sh) {
  try {
    var h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0], c = h.indexOf('Origen') + 1; if (!c) return;
    var dv = sh.getRange(4, c).getDataValidation(); if (!dv) return;
    var cr = dv.getCriteriaValues(), lista = cr && cr[0];
    if (!Array.isArray(lista) || lista.indexOf('Página') >= 0) return;
    sh.getRange(4, c, Math.max(sh.getMaxRows() - 3, 1), 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista.concat(['Página']), true).setAllowInvalid(false).build());
  } catch (e) { console.log('rvmOrigenPagina_ ' + e); }
}

// ── Página pública: fila "Reservar mesa" + la pantalla de reserva ──
function rvmPaginaOn_(slug) {
  var cache = CacheService.getScriptCache(), k = 'rvm_' + slug, v = cache.get(k);
  if (v) return v === '1';
  var on = false;
  try { var c = rvmLocal_(slug); on = !c.error && !rvmEncendido_(c); } catch (e) { console.log('rvmPaginaOn_ ' + e); }
  cache.put(k, on ? '1' : '0', 300);
  return on;
}
function rvmPagina_(html, q) {
  try {
    q = q || {};
    var slug = String(q.l || '').toLowerCase().trim();
    if (!slug || typeof html !== 'string' || html.indexOf('href="#reservar"') >= 0) return html;
    if (Object.keys(q).some(function (k) { return ['l', 'f', 'a', 't'].indexOf(k) < 0; })) return html; // mesa, panel: no
    if (html.indexOf("fetch('/webhook/local-tarjeta'") < 0 || html.indexOf('<div class="panel">') < 0) return html; // solo la página de gastronomía
    if (!rvmPaginaOn_(slug)) return html;
    return rvmInyectar_(html);
  } catch (e) { console.log('rvmPagina_ ' + e); return html; }
}
// Pura (sin Google): se prueba en Node.
function rvmInyectar_(html) {
  var ico = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="8" width="14" height="8" rx="2"/><path d="M8 5.5h8M8 18.5h8"/></svg>';
  var fila = '<a class="row" href="#reservar"><span class="ic">' + ico + '</span><span class="rt"><b>Reservar mesa</b><small>Elegí tu mesa en el plano del local</small></span><span class="go">›</span></a>';
  var m = html.match(/<div class="panel">(<div class="aviso">[\s\S]*?<\/div>)?/);
  if (!m) return html;
  // Ojo: reemplazos con función (el código tiene "$'" y String.replace lo tomaría como patrón).
  html = html.replace(m[0], function () { return m[0] + fila; });
  var css = '<style id="rvm-css">' + RVM_CSS_ + '</style>', js = '<script>(' + rvmCliente_.toString() + ')();</script>';
  html = html.replace(/<\/head>/i, function () { return css + '</head>'; });
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/, function () { return js + '</body>'; });
}

var RVM_CSS_ = [
  '#rvm{position:fixed;inset:0;z-index:40;background:var(--bg,#FBF7F1);color:var(--ink,#2B2622);overflow-y:auto;-webkit-overflow-scrolling:touch;transform:translateY(24px);opacity:0;pointer-events:none;transition:opacity .22s ease,transform .28s cubic-bezier(.2,.8,.2,1)}',
  '#rvm.on{transform:none;opacity:1;pointer-events:auto}',
  '#rvm *{box-sizing:border-box}',
  '.rv-top{position:sticky;top:0;z-index:3;background:var(--bg,#FBF7F1);border-bottom:1px solid var(--line,#E7DDD1)}',
  '.rv-top .in{max-width:620px;margin:0 auto;display:flex;align-items:center;gap:12px;padding:12px 16px}',
  '.rv-x{width:38px;height:38px;border-radius:50%;border:1px solid var(--line,#E7DDD1);background:var(--card,#fff);color:var(--ink);font-size:22px;line-height:1;cursor:pointer;flex:none;display:grid;place-items:center}',
  '.rv-tt{flex:1;min-width:0}.rv-tt b{display:block;font-size:16px;letter-spacing:-.01em}.rv-tt small{display:block;color:var(--mut,#857A6E);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rv-pasos{display:flex;gap:5px}.rv-pasos i{width:18px;height:4px;border-radius:9px;background:var(--line,#E7DDD1);transition:background .2s}.rv-pasos i.on{background:var(--acc)}',
  '.rv-w{max-width:620px;margin:0 auto;padding:20px 16px 130px}',
  '.rv-h2{font-family:var(--tf,inherit);font-size:24px;letter-spacing:-.02em;margin:4px 0 4px;line-height:1.15}',
  '.rv-sub{color:var(--mut,#857A6E);font-size:14px;margin:0 0 18px}',
  '.rv-lb{display:block;font-size:11.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--mut,#857A6E);margin:22px 0 10px}',
  '.rv-per{display:flex;align-items:center;justify-content:space-between;background:var(--card,#fff);border:1px solid var(--line,#E7DDD1);border-radius:16px;padding:10px 10px 10px 16px}',
  '.rv-per b{font-size:17px}.rv-per small{display:block;color:var(--mut);font-size:12.5px;font-weight:500}',
  '.rv-st{display:flex;align-items:center;gap:6px}.rv-st button{width:42px;height:42px;border-radius:50%;border:1px solid var(--line,#E7DDD1);background:var(--bg,#FBF7F1);font:inherit;font-size:20px;color:var(--ink);cursor:pointer}.rv-st button:disabled{opacity:.35}.rv-st span{min-width:30px;text-align:center;font-size:19px;font-weight:700}',
  '.rv-dias{display:flex;gap:8px;overflow-x:auto;padding:2px 16px 6px;margin:0 -16px;scrollbar-width:none;scroll-snap-type:x proximity}.rv-dias::-webkit-scrollbar{display:none}',
  '.rv-dia{flex:none;width:64px;padding:10px 0 9px;border-radius:16px;border:1px solid var(--line,#E7DDD1);background:var(--card,#fff);text-align:center;cursor:pointer;font:inherit;color:var(--ink);scroll-snap-align:start;transition:background .15s,border-color .15s}',
  '.rv-dia span{display:block;font-size:11.5px;font-weight:600;color:var(--mut)}.rv-dia b{display:block;font-size:20px;line-height:1.25}.rv-dia small{display:block;font-size:11px;color:var(--mut)}',
  '.rv-dia.on{background:var(--ink);border-color:var(--ink);color:#fff}.rv-dia.on span,.rv-dia.on small{color:rgba(255,255,255,.75)}',
  '.rv-dia:disabled{opacity:.42;cursor:default}',
  '.rv-hs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}@media (max-width:380px){.rv-hs{grid-template-columns:repeat(3,1fr)}}',
  '.rv-hh{font:inherit;font-size:15px;font-weight:600;padding:12px 0;border-radius:12px;border:1px solid var(--line,#E7DDD1);background:var(--card,#fff);color:var(--ink);cursor:pointer}',
  '.rv-hh.on{background:var(--acc);border-color:var(--acc);color:var(--onacc,#fff)}.rv-hh:disabled{color:var(--mut);background:transparent;text-decoration:line-through;opacity:.6;cursor:default}',
  '.rv-turno{font-size:12.5px;font-weight:600;color:var(--mut);margin:14px 0 8px}',
  '.rv-nada{background:var(--card,#fff);border:1px dashed var(--line,#E7DDD1);border-radius:16px;padding:18px;color:var(--mut);font-size:14px;text-align:center}',
  '.rv-nada a{color:var(--acc);font-weight:600}',
  '.rv-sects{display:flex;gap:8px;overflow-x:auto;margin:0 -16px 12px;padding:0 16px;scrollbar-width:none}.rv-sects::-webkit-scrollbar{display:none}',
  '.rv-sec{flex:none;font:inherit;font-size:14px;font-weight:600;padding:9px 14px;border-radius:99px;border:1px solid var(--line,#E7DDD1);background:var(--card,#fff);color:var(--ink);cursor:pointer;display:inline-flex;gap:7px;align-items:center}',
  '.rv-sec small{font-size:11.5px;color:var(--mut);font-weight:600}.rv-sec.on{background:var(--ink);border-color:var(--ink);color:#fff}.rv-sec.on small{color:rgba(255,255,255,.7)}',
  '.rv-piso{position:relative;border-radius:22px;border:1px solid var(--line,#E7DDD1);background-color:#FBF9F6;background-image:radial-gradient(rgba(35,31,28,.07) 1.1px,transparent 1.2px);background-size:22px 22px;overflow:auto;-webkit-overflow-scrolling:touch;box-shadow:0 1px 2px rgba(0,0,0,.03),0 12px 30px -18px rgba(0,0,0,.25)}',
  '.rv-lz{position:relative;margin:0 auto}',
  '.rv-it{position:absolute;box-sizing:border-box}',
  '.rv-m{display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;border:1.5px solid #D9CFC3;color:#2B2622;cursor:pointer;font:inherit;padding:0;z-index:2;transition:transform .15s,box-shadow .15s,background .15s;box-shadow:0 6px 14px -10px rgba(35,31,28,.4);-webkit-tap-highlight-color:transparent}',
  '.rv-m.r{border-radius:50%}.rv-m.c{border-radius:12px}',
  '.rv-m .n{font-size:16px;font-weight:800;line-height:1;letter-spacing:-.02em}.rv-m .s{font-size:9.5px;font-weight:700;margin-top:3px;opacity:.7;white-space:nowrap}',
  '.rv-m .sil{position:absolute;border-radius:6px;background:#E3DACE;pointer-events:none}',
  '.rv-m.lib{border-color:var(--acc)}.rv-m.lib:hover{transform:translateY(-1px);box-shadow:0 12px 22px -12px rgba(35,31,28,.5)}',
  '.rv-m.sel{background:var(--acc);border-color:var(--acc);color:var(--onacc,#fff);transform:scale(1.04);box-shadow:0 0 0 5px color-mix(in srgb,var(--acc) 22%,transparent),0 14px 26px -12px rgba(0,0,0,.5)}.rv-m.sel .sil{background:var(--acc);opacity:.45}',
  '.rv-m.ocu{background:#EEE9E3;border-color:#E2DAD0;color:#A89C90;cursor:not-allowed;box-shadow:none;background-image:repeating-linear-gradient(135deg,transparent 0 6px,rgba(0,0,0,.035) 6px 7px)}.rv-m.ocu .sil{background:#E9E2D9}',
  '.rv-m.no{background:#F7F4F0;border-color:#E7E0D7;border-style:dashed;color:#B5AA9E;cursor:not-allowed;box-shadow:none}.rv-m.no .sil{background:#EEE8E1}',
  '.rv-barra{background:linear-gradient(180deg,#5A4A3F,#463830);border-radius:10px;color:#F4ECE3;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;z-index:1}',
  '.rv-barra .ban{position:absolute;border-radius:50%;background:#fff;border:1.5px solid #D6CCC1}',
  '.rv-planta{border-radius:50%;background:radial-gradient(circle at 35% 35%,#9CC59A,#5E8F5C);z-index:1}.rv-planta::before{content:"";position:absolute;inset:22%;border-radius:50%;background:radial-gradient(circle at 40% 40%,#B9DAB6,#77A874)}',
  '.rv-zona{border:1.5px dashed #CDBFAF;border-radius:14px;background:rgba(237,229,219,.45);color:#8A7B6C;display:flex;align-items:center;justify-content:center;font-weight:800;letter-spacing:.12em;text-transform:uppercase;text-align:center;padding:4px;z-index:0}',
  '.rv-pared{background:#3E342D;border-radius:3px;z-index:1}',
  '.rv-ven{background:#E6F1F9;border:1.5px solid #86ABC8;border-radius:3px;z-index:1}.rv-ven::after{content:"";position:absolute;left:0;right:0;top:50%;height:1px;background:#86ABC8}.rv-ven.v::after{left:50%;right:auto;top:0;bottom:0;width:1px;height:auto}',
  '.rv-bano{border:1.5px solid #C9D3DA;border-radius:12px;background-color:#F2F6F8;background-image:linear-gradient(#E2E9EE 1px,transparent 1px),linear-gradient(90deg,#E2E9EE 1px,transparent 1px);background-size:14px 14px;color:#5D7181;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;z-index:0}',
  '.rv-bano svg{fill:currentColor}',
  '.rv-puerta{z-index:1;color:#6B5B4E}.rv-puerta svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
  '.rv-puerta .tx,.rv-ven .tx{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:9.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#8A7B6C;white-space:nowrap;background:rgba(251,249,246,.9);padding:1px 5px;border-radius:5px;z-index:2}',
  '.rv-ley{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;font-weight:600;color:var(--mut);margin:12px 2px 0}.rv-ley span{display:inline-flex;align-items:center;gap:6px}.rv-ley i{width:11px;height:11px;border-radius:4px;display:inline-block}',
  '.rv-sp{display:flex;align-items:center;gap:12px;width:100%;margin-top:14px;font:inherit;text-align:left;padding:14px 16px;border-radius:16px;border:1px solid var(--line,#E7DDD1);background:var(--card,#fff);color:var(--ink);cursor:pointer}',
  '.rv-sp i{width:20px;height:20px;border-radius:50%;border:2px solid var(--line,#D9CFC3);flex:none;display:grid;place-items:center}.rv-sp.on{border-color:var(--acc)}.rv-sp.on i{border-color:var(--acc);background:var(--acc);box-shadow:inset 0 0 0 3px var(--card,#fff)}',
  '.rv-sp b{display:block;font-size:14.5px}.rv-sp small{display:block;font-size:12.5px;color:var(--mut)}',
  '.rv-pie{position:fixed;left:0;right:0;bottom:0;z-index:4;background:color-mix(in srgb,var(--bg,#FBF7F1) 92%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid var(--line,#E7DDD1);padding:12px 16px calc(12px + env(safe-area-inset-bottom))}',
  '.rv-pie .in{max-width:588px;margin:0 auto;display:flex;gap:12px;align-items:center}',
  '.rv-pie .rs{flex:1;min-width:0}.rv-pie .rs b{display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rv-pie .rs small{display:block;font-size:12.5px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rv-btn{font:inherit;font-size:15px;font-weight:700;padding:14px 22px;border-radius:14px;border:0;background:var(--acc);color:var(--onacc,#fff);cursor:pointer;flex:none}.rv-btn:disabled{opacity:.4;cursor:default}',
  '.rv-btn.full{width:100%;display:block;text-align:center;text-decoration:none;margin-top:10px}.rv-btn.sec{background:var(--card,#fff);color:var(--ink);border:1px solid var(--line,#E7DDD1)}',
  '.rv-res{background:var(--card,#fff);border:1px solid var(--line,#E7DDD1);border-radius:18px;padding:4px 16px}',
  '.rv-res div{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--line,#EFE8DF);font-size:14.5px}.rv-res div:last-child{border-bottom:0}.rv-res span{color:var(--mut)}.rv-res b{text-align:right}',
  '.rv-f{display:block;font-size:13px;font-weight:600;margin:16px 0 6px}',
  '.rv-in{width:100%;font:inherit;font-size:16px;padding:13px 14px;border:1px solid var(--line,#E7DDD1);border-radius:12px;background:var(--card,#fff);color:var(--ink)}.rv-in:focus{outline:2px solid var(--acc);outline-offset:-1px}.rv-in.mal{border-color:#A03B2A}',
  'textarea.rv-in{min-height:76px;resize:vertical}',
  '.rv-oc{display:flex;flex-wrap:wrap;gap:8px}.rv-oc button{font:inherit;font-size:13.5px;font-weight:600;padding:8px 13px;border-radius:99px;border:1px solid var(--line,#E7DDD1);background:var(--card,#fff);color:var(--ink);cursor:pointer}.rv-oc button.on{background:var(--ink);border-color:var(--ink);color:#fff}',
  '.rv-ok{display:flex;gap:10px;align-items:flex-start;margin-top:18px;font-size:13px;color:var(--mut);line-height:1.45}.rv-ok input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--acc)}',
  '.rv-err{color:#A03B2A;font-size:14px;font-weight:600;margin-top:12px;min-height:1px}',
  '.rv-fin{text-align:center;padding:18px 0 8px}.rv-fin .ic{width:68px;height:68px;border-radius:50%;margin:0 auto 16px;display:grid;place-items:center;background:var(--acc);color:var(--onacc,#fff);box-shadow:0 12px 28px -10px rgba(0,0,0,.35)}',
  '.rv-fin .ic svg{width:32px;height:32px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}',
  '.rv-nota{background:var(--acc2,#F3EBE3);border-radius:14px;padding:12px 14px;font-size:13.5px;margin-top:12px;line-height:1.45}',
  '.rv-sk{height:52px;border-radius:14px;background:linear-gradient(90deg,var(--line,#EFE8DF) 0,#fff 50%,var(--line,#EFE8DF) 100%);background-size:200% 100%;animation:rvSk 1.2s linear infinite;margin-bottom:10px;opacity:.6}',
  '@keyframes rvSk{to{background-position:-200% 0}}',
  '@media (prefers-reduced-motion:reduce){#rvm,.rv-m{transition:none}.rv-sk{animation:none}}'
].join('');

// ── Código del navegador (se inyecta como texto en la página del local; usa D.slug y API de la página) ──
function rvmCliente_() {
  if (typeof D === 'undefined' || !D || !D.slug || document.getElementById('rvm')) return;
  var URL_API = typeof API !== 'undefined' ? API : '/webhook/local-api';
  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var pedir = function (o) { o.slug = D.slug; return fetch(URL_API, { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); }); };
  var leer = function (k) { try { return localStorage.getItem(k) || ''; } catch (x) { return ''; } };
  var guardar = function (k, v) { try { localStorage.setItem(k, v); } catch (x) {} };
  var waLocal = function () { return (R && R.wa) || ''; };
  var hhmm = function (m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); };

  var S = { paso: 1, per: 2, dia: '', min: -1, mesa: 0, sinPref: false, sect: '', oc: '' }, R = null, cargando = null, RES = null;
  var capa = document.createElement('div'); capa.id = 'rvm'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); capa.setAttribute('aria-label', 'Reservar mesa');
  document.body.appendChild(capa);
  var antesOverflow = '';

  function abrir() {
    if (!capa.classList.contains('on')) { antesOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    capa.classList.add('on'); dibujar();
    if (!R && !cargando) cargar();
  }
  function cerrar() { capa.classList.remove('on'); document.body.style.overflow = antesOverflow; if (S.paso === 4) { S = { paso: 1, per: S.per, dia: '', min: -1, mesa: 0, sinPref: false, sect: '', oc: '' }; R = null; } }
  function ruta() { if (location.hash === '#reservar') abrir(); else if (capa.classList.contains('on')) cerrar(); }
  window.addEventListener('hashchange', ruta);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && capa.classList.contains('on')) salir(); });
  function salir() { if (location.hash === '#reservar') history.back(); else cerrar(); }

  function cargar() {
    // cargar.js la manda por el Worker de Cloudflare (motor, medio segundo); si no puede, va a Apps Script.
    cargando = pedir({ accion: 'reserva_mesa_ver' }).then(function (r) {
      cargando = null;
      if (!r || !r.ok) { R = { error: (r && r.error) || 'No pudimos cargar las reservas.' }; dibujar(); return; }
      R = r; R.ahora = (function (h) { var m = String(h || '').match(/(\d+):(\d+)/); return m ? +m[1] * 60 + +m[2] : 0; })(r.ahora);
      S.per = Math.min(S.per, r.max);
      var d = r.dias.filter(function (x) { return libresDia(x).length; })[0]; S.dia = d ? d.iso : (r.dias[0] || {}).iso;
      dibujar();
    }).catch(function () { cargando = null; R = { error: 'Sin conexión. Probá de nuevo en un momento.' }; dibujar(); });
  }

  // ── Disponibilidad (el servidor la vuelve a controlar al confirmar) ──
  function mesas() { return R && R.plano ? R.plano.items.filter(function (x) { return x.tipo === 'Mesa'; }) : []; }
  function apta(x) { return x.reservable && (x.lugares || 0) >= S.per && (x.lugares || 0) - S.per <= R.holgura; }
  function libre(m, iso, min) {
    if (R.ocupadas.some(function (o) { return o.m === m && o.f === iso && Math.abs(o.h - min) < R.dur; })) return false;
    if (iso === R.hoy && R.abiertas.indexOf(m) >= 0 && min - R.ahora < R.dur) return false;
    return true;
  }
  function hayLugar(iso, min) {
    if (!R.cap) return true;
    var n = R.ocupadas.filter(function (o) { return o.f === iso && Math.abs(o.h - min) < R.dur; }).reduce(function (a, o) { return a + o.p; }, 0);
    return n + S.per <= R.cap;
  }
  function mesasLibres(iso, min) { return mesas().filter(function (x) { return apta(x) && libre(x.mesa, iso, min); }); }
  function slotOk(iso, min) { return hayLugar(iso, min) && (mesasLibres(iso, min).length > 0 || !mesas().some(function (x) { return x.reservable; })); }
  function libresDia(d) { return d.horarios.filter(function (h) { return slotOk(d.iso, h.m); }); }
  function diaSel() { return R.dias.filter(function (d) { return d.iso === S.dia; })[0]; }

  // ── Pantallas ──
  function cabecera(sub) {
    var p = ''; for (var i = 1; i <= 3; i++) p += '<i' + (S.paso >= i ? ' class="on"' : '') + '></i>';
    return '<div class="rv-top"><div class="in"><button class="rv-x" id="rv-x" aria-label="' + (S.paso > 1 && S.paso < 4 ? 'Volver' : 'Cerrar') + '">' + (S.paso > 1 && S.paso < 4 ? '‹' : '×') + '</button>' +
      '<div class="rv-tt"><b>Reservar mesa</b><small>' + e(sub || D.nombre || '') + '</small></div>' + (S.paso < 4 ? '<div class="rv-pasos" aria-hidden="true">' + p + '</div>' : '') + '</div></div>';
  }
  function resumen() {
    var d = diaSel(); if (!d || S.min < 0) return '';
    return (d.iso === R.hoy ? 'Hoy' : d.iso === (R.dias[1] || {}).iso ? 'Mañana' : d.largo) + ' · ' + hhmm(S.min) + ' · ' + S.per + (S.per === 1 ? ' persona' : ' personas');
  }

  function dibujar() {
    if (!capa.classList.contains('on')) return;
    var h = '';
    if (!R) h = cabecera() + '<div class="rv-w"><div class="rv-h2">¿Cuándo venís?</div><p class="rv-sub">Buscando mesas libres…</p><div class="rv-sk"></div><div class="rv-sk"></div><div class="rv-sk" style="height:180px"></div></div>';
    else if (R.error) h = cabecera() + '<div class="rv-w"><div class="rv-nada">' + e(R.error) + (waLocal() ? '<br><br><a href="https://wa.me/' + e(waLocal()) + '" target="_blank" rel="noopener">Escribinos por WhatsApp</a>' : '') + '</div></div>';
    else if (S.paso === 1) h = pasoCuando();
    else if (S.paso === 2) h = pasoMesa();
    else if (S.paso === 3) h = pasoDatos();
    else h = pasoListo();
    capa.innerHTML = h;
    var x = document.getElementById('rv-x'); if (x) x.onclick = function () { if (S.paso > 1 && S.paso < 4) { S.paso--; dibujar(); capa.scrollTop = 0; } else salir(); };
    if (R && !R.error) ligar();
  }

  function pasoCuando() {
    var d = diaSel(), h = cabecera(R.nombre) + '<div class="rv-w"><div class="rv-h2">¿Cuándo venís?</div><p class="rv-sub">Elegí el día y el horario. Después elegís tu mesa en el plano.</p>';
    h += '<div class="rv-per"><div><b>' + S.per + (S.per === 1 ? ' persona' : ' personas') + '</b><small>Hasta ' + R.max + ' por reserva</small></div><div class="rv-st"><button id="rv-pm" aria-label="Una persona menos"' + (S.per <= 1 ? ' disabled' : '') + '>−</button><span>' + S.per + '</span><button id="rv-pp" aria-label="Una persona más"' + (S.per >= R.max ? ' disabled' : '') + '>+</button></div></div>';
    h += '<span class="rv-lb">Día</span><div class="rv-dias" id="rv-dias">' + R.dias.map(function (x) {
      var n = libresDia(x).length;
      return '<button class="rv-dia' + (x.iso === S.dia ? ' on' : '') + '" data-d="' + x.iso + '"' + (n ? '' : ' disabled') + ' aria-label="' + e(x.largo) + (n ? '' : ', sin lugar') + '"><span>' + e(x.d) + '</span><b>' + x.n + '</b><small>' + (x.cerrado ? 'Cerrado' : n ? e(x.mes) : (x.horarios.length ? 'Completo' : 'Cerrado')) + '</small></button>';
    }).join('') + '</div>';
    h += '<span class="rv-lb">Horario</span>';
    if (!d || !d.horarios.length) h += '<div class="rv-nada">' + (d && d.cerrado ? 'Ese día el local está cerrado' + (d.cerrado !== 'Cerrado' ? ' (' + e(d.cerrado) + ')' : '') + '.' : 'Ese día no hay horarios para reservar.') + '</div>';
    else {
      var turnos = []; d.horarios.forEach(function (x) { if (turnos.indexOf(x.t) < 0) turnos.push(x.t); });
      turnos.forEach(function (t) {
        if (turnos.length > 1) h += '<div class="rv-turno">' + e(t) + '</div>';
        h += '<div class="rv-hs">' + d.horarios.filter(function (x) { return x.t === t; }).map(function (x) {
          var ok = slotOk(d.iso, x.m);
          return '<button class="rv-hh' + (x.m === S.min ? ' on' : '') + '" data-h="' + x.m + '"' + (ok ? '' : ' disabled aria-label="' + x.h + ', sin lugar"') + '>' + x.h + '</button>';
        }).join('') + '</div>';
      });
    }
    if (S.per >= R.max && waLocal()) h += '<p class="rv-sub" style="margin-top:16px">¿Son más de ' + R.max + '? <a style="color:var(--acc);font-weight:600" href="https://wa.me/' + e(waLocal()) + '?text=' + encodeURIComponent('Hola! Quiero reservar para un grupo grande') + '" target="_blank" rel="noopener">Escribinos y lo armamos</a>.</p>';
    h += '</div>' + pie(resumen() || 'Elegí día y horario', S.min >= 0 ? 'Después, tu mesa' : '', 'Elegir mesa', S.min < 0 || !slotOk(S.dia, S.min));
    return h;
  }

  function pie(t, s, boton, off) {
    return '<div class="rv-pie"><div class="in"><div class="rs"><b>' + e(t) + '</b>' + (s ? '<small>' + e(s) + '</small>' : '') + '</div><button class="rv-btn" id="rv-sig"' + (off ? ' disabled' : '') + '>' + e(boton) + '</button></div></div>';
  }

  // Qué tiene cerca una mesa (ventana, barra, puerta) para contárselo al cliente.
  function cerca(x) {
    var c = [], d = function (o) { var dx = Math.max(o.x - (x.x + x.w), x.x - (o.x + o.w), 0), dy = Math.max(o.y - (x.y + x.h), x.y - (o.y + o.h), 0); return Math.sqrt(dx * dx + dy * dy); };
    var otros = R.plano.items.filter(function (o) { return o.sector === x.sector && o !== x; });
    if (otros.some(function (o) { return o.tipo === 'Ventana' && d(o) <= 60; })) c.push('junto a la ventana');
    else if (otros.some(function (o) { return o.tipo === 'Puerta' && /entrada/i.test(o.texto || '') && d(o) <= 70; })) c.push('cerca de la entrada');
    if (otros.some(function (o) { return o.tipo === 'Planta' && d(o) <= 40; }) && !c.length) c.push('junto a las plantas');
    return c[0] || '';
  }

  function pasoMesa() {
    var P = R.plano, libres = mesasLibres(S.dia, S.min);
    var sects = P.sectores.filter(function (s) { return P.items.some(function (x) { return x.sector === s && x.tipo === 'Mesa'; }); });
    if (!S.sect || sects.indexOf(S.sect) < 0) {
      var con = sects.filter(function (s) { return libres.some(function (x) { return x.sector === s; }); });
      S.sect = (S.mesa && libres.filter(function (x) { return x.mesa === S.mesa; })[0] || {}).sector || con[0] || sects[0] || '';
    }
    var h = cabecera(resumen()) + '<div class="rv-w"><div class="rv-h2">Elegí tu mesa</div><p class="rv-sub">' + (libres.length ? 'Tocá una de las mesas disponibles para ' + S.per + '.' : 'No quedan mesas para elegir a esa hora, pero el local te guarda lugar igual.') + '</p>';
    if (sects.length > 1) h += '<div class="rv-sects">' + sects.map(function (s) {
      var n = libres.filter(function (x) { return x.sector === s; }).length, rs = mesas().some(function (x) { return x.sector === s && x.reservable; });
      return '<button class="rv-sec' + (s === S.sect ? ' on' : '') + '" data-s="' + e(s) + '">' + e(s) + '<small>' + (n ? n + (n === 1 ? ' libre' : ' libres') : rs ? 'sin lugar' : 'sin reserva') + '</small></button>';
    }).join('') + '</div>';
    h += '<div class="rv-piso" id="rv-piso"><div class="rv-lz" id="rv-lz"></div></div>';
    h += '<div class="rv-ley"><span><i style="background:#fff;border:1.5px solid var(--acc)"></i>Disponible</span><span><i style="background:var(--acc)"></i>Tu mesa</span><span><i style="background:#EEE9E3;border:1.5px solid #E2DAD0"></i>Reservada</span><span><i style="background:#F7F4F0;border:1.5px dashed #D9D0C5"></i>Otra capacidad</span></div>';
    h += '<button class="rv-sp' + (S.sinPref ? ' on' : '') + '" id="rv-sp"><i></i><span><b>Sin preferencia</b><small>Que el local elija la mejor mesa libre</small></span></button>';
    h += '</div>';
    var m = S.mesa ? mesas().filter(function (x) { return x.mesa === S.mesa; })[0] : null;
    var t = m ? 'Mesa ' + m.mesa + ' · ' + m.sector : S.sinPref ? 'Sin preferencia' : 'Elegí una mesa', sub = m ? [m.lugares + ' lugares', cerca(m)].filter(Boolean).join(' · ') : S.sinPref ? 'El local te asigna la mesa' : resumen();
    return h + pie(t, sub, 'Continuar', !m && !S.sinPref);
  }

  function pasoDatos() {
    var m = S.mesa ? mesas().filter(function (x) { return x.mesa === S.mesa; })[0] : null, d = diaSel();
    var h = cabecera(resumen()) + '<div class="rv-w"><div class="rv-h2">Tus datos</div><p class="rv-sub">Para confirmar la reserva y avisarte si hay algún cambio.</p>';
    h += '<div class="rv-res"><div><span>Día</span><b>' + e(d.largo) + '</b></div><div><span>Horario</span><b>' + hhmm(S.min) + ' h</b></div><div><span>Personas</span><b>' + S.per + '</b></div><div><span>Mesa</span><b>' + (m ? m.mesa + ' · ' + e(m.sector) + (cerca(m) ? ' · ' + e(cerca(m)) : '') : 'La elige el local') + '</b></div></div>';
    h += '<label class="rv-f" for="rv-n">Nombre y apellido</label><input class="rv-in" id="rv-n" maxlength="60" autocomplete="name" value="' + e(leer('nl_nombre')) + '">';
    h += '<label class="rv-f" for="rv-w">WhatsApp</label><input class="rv-in" id="rv-w" type="tel" inputmode="tel" autocomplete="tel" placeholder="11 2345 6789" value="' + e(leer('nodelico_wa_' + D.slug)) + '">';
    h += '<span class="rv-f">¿Es una ocasión especial? <span style="color:var(--mut);font-weight:500">(opcional)</span></span><div class="rv-oc" id="rv-oc">' + ['Cumpleaños', 'Aniversario', 'Trabajo'].map(function (o) { return '<button data-o="' + o + '"' + (S.oc === o ? ' class="on"' : '') + '>' + o + '</button>'; }).join('') + '</div>';
    h += '<label class="rv-f" for="rv-o">Algo que debamos saber <span style="color:var(--mut);font-weight:500">(opcional)</span></label><textarea class="rv-in" id="rv-o" maxlength="240" placeholder="Silla para bebé, alergias, celíacos…"></textarea>';
    h += '<label class="rv-ok"><input type="checkbox" id="rv-ac"><span>Acepto que ' + e(R.nombre || D.nombre) + ' use mi WhatsApp solo para esta reserva (confirmación y recordatorio). Puedo pedir la baja cuando quiera.</span></label>';
    h += '<div class="rv-err" id="rv-err" role="alert"></div></div>';
    return h + pie(resumen(), m ? 'Mesa ' + m.mesa : 'Sin preferencia de mesa', 'Confirmar reserva', false);
  }

  function pasoListo() {
    var r = RES, gcal = '';
    try {
      var p = r.iso.split('-'), ini = p.join('') + 'T' + r.hora.replace(':', '') + '00', f = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], +r.hora.slice(0, 2), +r.hora.slice(3) + (r.dur || 90)));
      var fin = f.getUTCFullYear() + ('0' + (f.getUTCMonth() + 1)).slice(-2) + ('0' + f.getUTCDate()).slice(-2) + 'T' + ('0' + f.getUTCHours()).slice(-2) + ('0' + f.getUTCMinutes()).slice(-2) + '00';
      gcal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Reserva en ' + r.nombre) + '&dates=' + ini + '/' + fin + '&ctz=America/Argentina/Buenos_Aires' + (r.direccion ? '&location=' + encodeURIComponent(r.direccion) : '') + '&details=' + encodeURIComponent(r.personas + ' personas' + (r.mesa ? ' · mesa ' + r.mesa : ''));
    } catch (x) {}
    var h = cabecera(r.nombre) + '<div class="rv-w"><div class="rv-fin"><div class="ic"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><div class="rv-h2">¡Reserva confirmada!</div><p class="rv-sub">Te esperamos' + (S.nom ? ', ' + e(S.nom) : '') + '.</p></div>';
    h += '<div class="rv-res"><div><span>Día</span><b>' + e(r.fecha) + '</b></div><div><span>Horario</span><b>' + e(r.hora) + ' h</b></div><div><span>Personas</span><b>' + r.personas + '</b></div><div><span>Mesa</span><b>' + (r.mesa ? r.mesa + ' · ' + e(r.sector) : 'La asigna el local') + '</b></div>' + (r.direccion ? '<div><span>Dirección</span><b>' + e(r.direccion) + '</b></div>' : '') + '</div>';
    if (r.tolerancia) h += '<div class="rv-nota">Te guardamos la mesa ' + r.tolerancia + ' minutos. Si se te complica, avisanos por WhatsApp.</div>';
    if (r.sena) h += '<div class="rv-nota"><b>Seña:</b> $' + Number(r.sena.monto || 0).toLocaleString('es-AR') + (r.sena.alias ? ' al alias <b>' + e(r.sena.alias) + '</b>' : '') + (r.sena.link ? ' · <a style="color:var(--acc);font-weight:700" href="' + e(r.sena.link) + '" target="_blank" rel="noopener">Pagar la seña</a>' : '') + '. Mandanos el comprobante por WhatsApp.</div>';
    if (gcal) h += '<a class="rv-btn full" href="' + e(gcal) + '" target="_blank" rel="noopener">Agendar en mi calendario</a>';
    if (r.mapa || r.direccion) h += '<a class="rv-btn full sec" href="' + e(r.mapa || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(r.direccion)) + '" target="_blank" rel="noopener">Cómo llegar</a>';
    h += '<button class="rv-btn full sec" id="rv-fin">Volver al inicio</button></div>';
    return h;
  }

  // ── Plano (mismo dibujo que el panel, solo para mirar y elegir) ──
  function lienzo() {
    var lz = document.getElementById('rv-lz'), piso = document.getElementById('rv-piso'); if (!lz) return;
    var its = R.plano.items.filter(function (x) { return x.sector === S.sect; });
    if (!its.length) { lz.innerHTML = '<div class="rv-nada" style="margin:16px">Este sector no tiene mesas para reservar.</div>'; return; }
    var x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
    its.forEach(function (x) { x0 = Math.min(x0, x.x); y0 = Math.min(y0, x.y); x1 = Math.max(x1, x.x + x.w); y1 = Math.max(y1, x.y + x.h); });
    var pad = 34; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    var cw = (piso.clientWidth || 340) - 2, s = Math.max(0.42, Math.min(1.25, cw / (x1 - x0)));
    lz.style.width = Math.max((x1 - x0) * s, cw) + 'px'; lz.style.height = (y1 - y0) * s + 'px';
    var off = Math.max(0, (cw - (x1 - x0) * s) / 2);
    lz.innerHTML = its.map(function (x) { return pieza(x, s, x0 - off / s, y0); }).join('');
    lz.querySelectorAll('[data-m]').forEach(function (b) {
      b.onclick = function () { if (b.disabled) return; var m = +b.getAttribute('data-m'); S.mesa = S.mesa === m ? 0 : m; S.sinPref = false; dibujar(); };
    });
  }
  function pieza(x, s, OX, OY) {
    var L = (x.x - OX) * s, T = (x.y - OY) * s, W = x.w * s, H = x.h * s, st = 'left:' + L + 'px;top:' + T + 'px;width:' + W + 'px;height:' + H + 'px';
    var fs = Math.max(8.5, Math.min(12, 11 * s));
    if (x.tipo === 'Planta') return '<div class="rv-it rv-planta" style="' + st + '"></div>';
    if (x.tipo === 'Pared') return '<div class="rv-it rv-pared" style="' + st + '"></div>';
    if (x.tipo === 'Ventana') return '<div class="rv-it rv-ven' + (x.h > x.w ? ' v' : '') + '" style="' + st + '" title="Ventana"></div>';
    if (x.tipo === 'Baño') return '<div class="rv-it rv-bano" style="' + st + ';font-size:' + fs + 'px">' + (Math.min(W, H) > 34 ? '<svg viewBox="0 0 24 24" width="' + Math.round(Math.min(22, 20 * s + 4)) + '" height="' + Math.round(Math.min(22, 20 * s + 4)) + '" aria-hidden="true"><circle cx="7" cy="4.5" r="2"/><path d="M5 8h4l1 7H8.5v6h-3v-6H4z"/><circle cx="17" cy="4.5" r="2"/><path d="M15 8h4l2 8h-2.5v5h-3v-5H13z"/></svg>' : '') + (W > 46 && H > 38 ? '<span>' + e(x.texto || 'Baños') + '</span>' : '') + '</div>';
    if (x.tipo === 'Zona') return '<div class="rv-it rv-zona" style="' + st + ';font-size:' + fs + 'px">' + e(x.texto || '') + '</div>';
    if (x.tipo === 'Puerta') return '<div class="rv-it rv-puerta" style="' + st + '">' + puerta(x, W, H) + (x.texto && Math.max(W, H) >= 36 ? '<span class="tx"' + (x.giro % 180 ? ' style="writing-mode:vertical-rl"' : '') + '>' + e(x.texto) + '</span>' : '') + '</div>';
    if (x.tipo === 'Barra') {
      var n = x.lugares || 0, ban = '', hor = x.w >= x.h, tb = Math.max(9, 15 * s);
      for (var j = 0; j < n; j++) { var f = (j + .5) / n; ban += '<span class="ban" style="width:' + tb + 'px;height:' + tb + 'px;' + (hor ? 'left:' + (f * W - tb / 2) + 'px;bottom:' + (-tb - 6 * s) + 'px' : 'top:' + (f * H - tb / 2) + 'px;right:' + (-tb - 6 * s) + 'px') + '"></span>'; }
      return '<div class="rv-it rv-barra" style="' + st + ';font-size:' + fs + 'px">' + (W > 70 && H > 16 ? e(x.texto || 'Barra') : '') + ban + '</div>';
    }
    if (x.tipo !== 'Mesa') return '';
    var ok = apta(x), lib = ok && libre(x.mesa, S.dia, S.min), sel = S.mesa === x.mesa && lib;
    var k = sel ? 'sel' : lib ? 'lib' : !x.reservable || !ok ? 'no' : 'ocu';
    var sub = sel ? 'Tu mesa' : lib ? x.lugares + ' lug.' : k === 'ocu' ? 'Reservada' : !x.reservable ? 'Sin reserva' : 'Para ' + x.lugares;
    var lbl = 'Mesa ' + x.mesa + ', ' + x.lugares + ' lugares, ' + (sel ? 'elegida' : lib ? 'disponible' : k === 'ocu' ? 'reservada' : 'no disponible para ' + S.per);
    return '<button class="rv-it rv-m ' + (x.forma === 'Redonda' ? 'r' : 'c') + ' ' + k + '" data-m="' + x.mesa + '" style="' + st + '" aria-label="' + e(lbl) + '"' + (lib ? '' : ' disabled') + (sel ? ' aria-pressed="true"' : '') + '>' +
      sillas(x, W, H, s) + '<span class="n">' + x.mesa + '</span>' + (Math.min(W, H) >= 50 ? '<span class="s">' + e(sub) + '</span>' : '') + '</button>';
  }
  function sillas(x, W, H, s) {
    var n = x.lugares || 0, out = '', lg = Math.max(11, 20 * s), gr = Math.max(5, 7 * s), sep = Math.max(3, 6 * s);
    var silla = function (cx, cy, rot) { return '<span class="sil" style="width:' + lg + 'px;height:' + gr + 'px;left:' + (cx - lg / 2) + 'px;top:' + (cy - gr / 2) + 'px;transform:rotate(' + rot + 'deg)"></span>'; };
    if (x.forma === 'Redonda') { var r = W / 2 + sep + gr / 2; for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; out += silla(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a), a * 180 / Math.PI + 90); } return out; }
    var hor = W >= H, l = { a: 0, b: 0, i: 0, d: 0 };
    if (x.forma === 'Cuadrada') { var ord = ['a', 'b', 'i', 'd']; for (var j = 0; j < n; j++) l[ord[j % 4]]++; }
    else { var resto = n; if (n >= 6) { l.i = 1; l.d = 1; resto -= 2; } l.a = Math.ceil(resto / 2); l.b = resto - l.a; }
    var d = sep + gr / 2, fila = function (c, largo) { var o = []; for (var k = 0; k < c; k++) o.push((k + .5) / c * largo); return o; };
    if (hor) { fila(l.a, W).forEach(function (p) { out += silla(p, -d, 0); }); fila(l.b, W).forEach(function (p) { out += silla(p, H + d, 0); }); fila(l.i, H).forEach(function (p) { out += silla(-d, p, 90); }); fila(l.d, H).forEach(function (p) { out += silla(W + d, p, 90); }); }
    else { fila(l.a, H).forEach(function (p) { out += silla(-d, p, 90); }); fila(l.b, H).forEach(function (p) { out += silla(W + d, p, 90); }); fila(l.i, W).forEach(function (p) { out += silla(p, -d, 0); }); fila(l.d, W).forEach(function (p) { out += silla(p, H + d, 0); }); }
    return out;
  }
  function puerta(x, W, H) {
    var g = x.giro || 0, A = g % 180 ? H : W, B = g % 180 ? W : H;
    var P = function (u, v) { var q = g === 0 ? [u, v] : g === 180 ? [W - u, H - v] : g === 90 ? [W - v, u] : [v, H - u]; return q[0].toFixed(1) + ',' + q[1].toFixed(1); };
    var ln = function (a, b, extra) { a = a.split(','); b = b.split(','); return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" ' + extra + '/>'; };
    var arco = function (cu, du, r1, r2) { var p = []; for (var k = 0; k <= 14; k++) { var a = k / 14 * Math.PI / 2; p.push(P(cu + du * r1 * Math.cos(a), r2 * Math.sin(a))); } return '<polyline points="' + p.join(' ') + '" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 3" opacity=".7"/>'; };
    var o = '<svg aria-hidden="true">' + ln(P(0, 0), P(A, 0), 'stroke="#FBF9F6" stroke-width="6"') + ln(P(0, -3), P(0, 3), 'stroke="#3E342D" stroke-width="4" stroke-linecap="round"') + ln(P(A, -3), P(A, 3), 'stroke="#3E342D" stroke-width="4" stroke-linecap="round"');
    var hoja = function (u0, u1, v1) { return ln(P(u0, 0), P(u1, v1), 'stroke="currentColor" stroke-width="2.2" stroke-linecap="round"'); };
    if (x.forma === 'Corrediza') { var t = Math.min(6, B / 2); o += '<polygon points="' + [P(0, 2), P(A * .56, 2), P(A * .56, 2 + t), P(0, 2 + t)].join(' ') + '" fill="currentColor" opacity=".85"/><polygon points="' + [P(A * .44, 2 + t), P(A, 2 + t), P(A, 2 + 2 * t), P(A * .44, 2 + 2 * t)].join(' ') + '" fill="none" stroke="currentColor" stroke-width="1.3"/>'; }
    else if (x.forma === 'Doble') o += hoja(0, 0, B) + arco(0, 1, A / 2, B) + hoja(A, A, B) + arco(A, -1, A / 2, B);
    else if (x.forma === 'Simple espejada') o += hoja(A, A, B) + arco(A, -1, A, B);
    else o += hoja(0, 0, B) + arco(0, 1, A, B);
    return o + '</svg>';
  }

  function ligar() {
    var b;
    if ((b = document.getElementById('rv-pm'))) b.onclick = function () { S.per = Math.max(1, S.per - 1); S.mesa = 0; dibujar(); };
    if ((b = document.getElementById('rv-pp'))) b.onclick = function () { S.per = Math.min(R.max, S.per + 1); S.mesa = 0; if (S.min >= 0 && !slotOk(S.dia, S.min)) S.min = -1; dibujar(); };
    capa.querySelectorAll('[data-d]').forEach(function (x) { x.onclick = function () { S.dia = x.getAttribute('data-d'); S.min = -1; S.mesa = 0; dibujar(); }; });
    capa.querySelectorAll('[data-h]').forEach(function (x) { x.onclick = function () { S.min = +x.getAttribute('data-h'); S.mesa = 0; dibujar(); }; });
    capa.querySelectorAll('[data-s]').forEach(function (x) { x.onclick = function () { S.sect = x.getAttribute('data-s'); dibujar(); }; });
    capa.querySelectorAll('[data-o]').forEach(function (x) { x.onclick = function () { var o = x.getAttribute('data-o'); S.oc = S.oc === o ? '' : o; capa.querySelectorAll('[data-o]').forEach(function (y) { y.classList.toggle('on', y.getAttribute('data-o') === S.oc); }); }; });
    if ((b = document.getElementById('rv-sp'))) b.onclick = function () { S.sinPref = !S.sinPref; if (S.sinPref) S.mesa = 0; dibujar(); };
    if ((b = document.getElementById('rv-fin'))) b.onclick = salir;
    var dias = document.getElementById('rv-dias'), on = dias && dias.querySelector('.on');
    if (on && dias.scrollLeft === 0 && on.offsetLeft > dias.clientWidth - 70) dias.scrollLeft = on.offsetLeft - 16;
    if (S.paso === 2) lienzo();
    if ((b = document.getElementById('rv-sig'))) b.onclick = function () {
      if (S.paso === 1) { if (!R.plano || !mesas().some(function (x) { return x.reservable; })) { S.sinPref = true; S.paso = 3; } else S.paso = 2; dibujar(); capa.scrollTop = 0; return; }
      if (S.paso === 2) { S.paso = 3; dibujar(); capa.scrollTop = 0; return; }
      if (S.paso === 3) confirmar(b);
    };
  }

  function confirmar(b) {
    var n = document.getElementById('rv-n'), w = document.getElementById('rv-w'), ac = document.getElementById('rv-ac'), err = document.getElementById('rv-err');
    var mal = function (el, t) { err.textContent = t; if (el) { el.classList.add('mal'); el.focus(); } };
    [n, w].forEach(function (x) { x.classList.remove('mal'); });
    if (n.value.trim().length < 2) return mal(n, 'Escribí tu nombre.');
    if (w.value.replace(/\D/g, '').length < 10) return mal(w, 'Escribí tu WhatsApp con código de área (sin el 0 ni el 15).');
    if (!ac.checked) return mal(null, 'Tildá el permiso para que el local te escriba por la reserva.');
    b.disabled = true; b.textContent = 'Reservando…'; err.textContent = '';
    pedir({ accion: 'reserva_mesa', fecha: S.dia, hora: hhmm(S.min), personas: S.per, mesa: S.sinPref ? 0 : S.mesa, nombre: n.value, wa: w.value, acepta: true, ocasion: S.oc, notas: document.getElementById('rv-o').value }).then(function (r) {
      if (!r || !r.ok) {
        b.disabled = false; b.textContent = 'Confirmar reserva'; err.textContent = (r && r.error) || 'No pudimos reservar. Probá de nuevo.';
        if (r && (r.ocupada || r.lleno)) { R.ocupadas.push({ f: S.dia, h: S.min, m: r.ocupada ? S.mesa : 0, p: r.lleno ? 999 : 0 }); setTimeout(function () { S.paso = r.ocupada ? 2 : 1; S.mesa = 0; if (r.lleno) S.min = -1; dibujar(); }, 1600); }
        return;
      }
      guardar('nl_nombre', n.value.trim()); guardar('nodelico_wa_' + D.slug, w.value.trim());
      S.nom = n.value.trim().split(' ')[0]; RES = r; S.paso = 4; R.ocupadas.push({ f: S.dia, h: S.min, m: r.mesa || 0, p: S.per }); dibujar(); capa.scrollTop = 0;
    }).catch(function () { b.disabled = false; b.textContent = 'Confirmar reserva'; err.textContent = 'Sin conexión. Probá de nuevo.'; });
  }

  window.addEventListener('resize', function () { if (S.paso === 2 && capa.classList.contains('on')) lienzo(); });
  ruta();
}
