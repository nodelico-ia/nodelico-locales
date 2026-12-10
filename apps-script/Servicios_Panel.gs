// ─────────────────────────────────────────────────────────────
// Nodelico · Servicios desde el panel (4/12/2026, etapa 2 de "todo desde el panel")
// Pestaña "Servicios" en el panel de turnos y canchas (solo el dueño), al lado de "Horarios":
// 1. Servicios: nombre, categoría, descripción, duración, precio ("desde"), quién lo hace, online, disponible,
//    seña, consentimiento, antes de venir, cuidados después, volver cada (días), ficha; canchas: deporte,
//    precio noche y precio finde. Escribe en la pestaña Servicios, en las mismas columnas que se usaban a mano.
// 2. Packs de sesiones (pestaña Packs, si el local la tiene).
// 3. Seña y consentimiento (Configuración: sena_alias, sena_link, sena_minutos, sena_auto, sena_desde_min, consentimiento_texto).
// 4. Promos de la semana (10/12, pedido de Facu: "unificamos todo en el panel"): pestaña Promos (Promo, Días, Detalle, Activa),
//    se crea sola con la primera promo. Las muestra la portada de la página (Portada.gs › ptDatos_). Acciones panel_sv_promo*
//    (no las lee el motor del Worker: van directo a Apps Script).
// Sin ganchos propios: lo llaman Horarios.gs (hoManejar_ con acciones panel_sv_* y hoUi_ para la interfaz).
// ─────────────────────────────────────────────────────────────

const SV_FICHAS = ['General', 'Corte', 'Color', 'Barbería', 'Uñas', 'Pestañas', 'Cejas', 'Tratamiento'];
const SV_SENA = [
  ['sena_alias', 'Alias o CBU para la seña', 60],
  ['sena_link', 'Link de pago de Mercado Pago (opcional)', 200],
  ['sena_minutos', 'Minutos para mandar la seña', 6],
  ['sena_auto', 'Seña automática', 12],
  ['sena_desde_min', 'Seña solo para servicios de (minutos o más)', 6],
  ['consentimiento_texto', 'Texto del consentimiento', 1500]
];
const SV_PROMO_COLS = ['Promo', 'Días', 'Detalle', 'Activa'];
const SV_DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const SV_QUE = { panel_sv_promo: 'Promo', panel_sv_promo_borrar: 'Borró una promo', panel_sv_guardar: 'Servicio', panel_sv_borrar: 'Borró un servicio', panel_sv_pack: 'Pack', panel_sv_pack_borrar: 'Borró un pack', panel_sv_sena: 'Seña y consentimiento' };

function svAccion_(accion, b, ss, D, lock) {
  try { if (typeof CJ_LEE === 'object') { CJ_LEE.panel_sv_ver = 1; CJ_LEE.panel_sv_promos = 1; } if (typeof CJ_QUE === 'object') Object.keys(SV_QUE).forEach(k => { CJ_QUE[k] = SV_QUE[k]; }); } catch (e) {}
  switch (accion) {
    case 'panel_sv_ver': return svVer_(ss, D);
    case 'panel_sv_guardar': return lock(() => svGuardar_(ss, D, b));
    case 'panel_sv_borrar': return lock(() => svBorrar_(ss, b));
    case 'panel_sv_pack': return lock(() => svPack_(ss, b));
    case 'panel_sv_pack_borrar': return lock(() => svPackBorrar_(ss, b));
    case 'panel_sv_sena': return lock(() => svSena_(ss, D, b));
    case 'panel_sv_promos': return { ok: true, promos: svPromos_(ss) };
    case 'panel_sv_promo': return lock(() => svPromo_(ss, b));
    case 'panel_sv_promo_borrar': return lock(() => svPromoBorrar_(ss, b));
  }
  return { ok: false, error: 'Acción desconocida.' };
}

function svCols_(ss, hoja) { const sh = ss.getSheetByName(hoja); return sh ? nlEncabezados_(sh) : []; }
function svSi_(v) { return v === true || tuSi_(v); }
function svProximos_(ss, servicio) {
  const hoy = tuHoy_(), s = String(servicio).trim().toLowerCase();
  return nlLeer_(ss, 'Turnos').filter(r => String(r.Servicio || '').trim().toLowerCase() === s && !/cancel/i.test(r.Estado || '') && (tuIsoDe_(r.Fecha) || '') >= hoy).length;
}

function svVer_(ss, D) {
  const h = svCols_(ss, 'Servicios'); if (!h.length) return { ok: false, error: 'Falta la pestaña Servicios.' };
  const tiene = c => h.indexOf(c) >= 0;
  const servicios = nlLeer_(ss, 'Servicios').filter(r => String(r.Servicio || '').trim()).map(r => ({
    fila: r.row_number, nombre: String(r.Servicio).trim(), cat: String(r['Categoría'] || ''), desc: String(r['Descripción'] || ''),
    dur: tuNum_(r['Duración (min)']) || 30, precio: tuNum_(r.Precio), desde: svSi_(r['Precio desde']), profes: String(r.Profesionales || '').trim(),
    online: r.Online === '' || r.Online === undefined ? true : svSi_(r.Online), disp: r.Disponible === '' || r.Disponible === undefined ? true : svSi_(r.Disponible),
    volver: tuNum_(r['Volver cada (días)']) || '', ficha: String(r.Ficha || ''), antes: String(r['Antes de venir'] || ''), cuidados: String(r['Cuidados después'] || ''),
    sena: tuNum_(r['Seña ($)']) || '', cons: svSi_(r.Consentimiento), dep: String(r.Deporte || ''), pn: tuNum_(r['Precio noche']) || '', pf: tuNum_(r['Precio finde']) || ''
  }));
  const cats = servicios.map(s => s.cat).filter((x, i, a) => x && a.indexOf(x) === i);
  const profes = nlLeer_(ss, 'Profesionales').filter(r => String(r.Profesional || '').trim() && tuSi_(r.Activo)).map(r => String(r.Profesional).trim());
  let packs = null;
  if (ss.getSheetByName('Packs')) packs = nlLeer_(ss, 'Packs').filter(r => String(r.Pack || '').trim()).map(r => ({ fila: r.row_number, pack: String(r.Pack).trim(),
    servicio: String(r.Servicio || ''), sesiones: tuNum_(r.Sesiones) || '', precio: tuNum_(r.Precio) || '', vence: tuNum_(r['Vence (días)']) || '', desc: String(r['Descripción'] || ''),
    activo: r.Activo === '' || r.Activo === undefined ? true : svSi_(r.Activo) }));
  const sena = {}; const conSena = tiene('Seña ($)');
  if (conSena) SV_SENA.forEach(x => { sena[x[0]] = D.cfg[x[0]] === undefined ? '' : String(D.cfg[x[0]]); });
  return { ok: true, cancha: !!D.cancha, cols: { sena: conSena, cons: tiene('Consentimiento'), antes: tiene('Antes de venir'), cuidados: tiene('Cuidados después'),
    volver: tiene('Volver cada (días)'), ficha: tiene('Ficha'), dep: tiene('Deporte'), pn: tiene('Precio noche'), pf: tiene('Precio finde'), online: tiene('Online'), desde: tiene('Precio desde') },
    servicios, cats, profes, packs, sena: conSena ? sena : null, fichas: SV_FICHAS.concat(servicios.map(x => x.ficha).filter((x, i, a) => x && SV_FICHAS.indexOf(x) < 0 && a.indexOf(x) === i)) };
}

function svGuardar_(ss, D, b) {
  const sh = ss.getSheetByName('Servicios'); if (!sh) return { ok: false, error: 'Falta la pestaña Servicios.' };
  const h = nlEncabezados_(sh), filas = nlLeer_(ss, 'Servicios'), tiene = c => h.indexOf(c) >= 0;
  const nombre = hoTxt_(b.nombre, 60); if (!nombre) return { ok: false, error: 'Poné el nombre del servicio.' };
  const dur = Math.round(Number(b.dur)); if (!(dur >= 5 && dur <= 720)) return { ok: false, error: 'La duración va de 5 a 720 minutos.' };
  const num = (v, max) => { if (v === '' || v == null) return ''; const n = Math.round(tuNum_(v)); return n > max ? max : n; };
  let actual = null;
  if (b.fila) {
    actual = filas.find(r => r.row_number === +b.fila);
    if (!actual || String(actual.Servicio || '').trim() !== hoTxt_(b.original, 60)) return { ok: false, error: 'La lista cambió mientras editabas. Actualizá y probá de nuevo.' };
  }
  const otro = filas.find(r => String(r.Servicio || '').trim().toLowerCase() === nombre.toLowerCase() && (!actual || r.row_number !== actual.row_number));
  if (otro) return { ok: false, error: 'Ya hay un servicio con ese nombre.' };
  if (actual && nombre !== String(actual.Servicio).trim()) { const n = svProximos_(ss, actual.Servicio);
    if (n) return { ok: false, error: 'No se puede cambiar el nombre: hay ' + n + ' turno(s) próximos de este servicio. Cambialo después de esos turnos o creá uno nuevo.' }; }
  let profes = Array.isArray(b.profes) ? b.profes.map(x => hoTxt_(x, 40)).filter(Boolean) : [];
  const todos = !profes.length || profes.indexOf('Todos') >= 0;
  const obj = { Servicio: nombre, 'Categoría': hoTxt_(b.cat, 40) || (D.cancha ? 'Canchas' : 'Otros'), 'Descripción': hoTxt_(b.desc, 300), 'Duración (min)': dur,
    Precio: num(b.precio, 1e9), Profesionales: todos ? 'Todos' : profes.join(', ') };
  const bool = (col, v) => { if (tiene(col)) obj[col] = hoBool_(filas, col, !!v); };
  bool('Precio desde', b.desde); bool('Online', b.online !== false); bool('Disponible', b.disp !== false);
  if (tiene('Volver cada (días)')) obj['Volver cada (días)'] = num(b.volver, 730);
  if (tiene('Ficha')) obj.Ficha = b.ficha === undefined ? (actual ? actual.Ficha : '') : hoTxt_(b.ficha, 30);
  if (tiene('Antes de venir')) obj['Antes de venir'] = hoTxt_(b.antes, 500);
  if (tiene('Cuidados después')) obj['Cuidados después'] = hoTxt_(b.cuidados, 500);
  if (tiene('Seña ($)')) obj['Seña ($)'] = num(b.sena, 1e9);
  if (tiene('Consentimiento')) obj.Consentimiento = b.cons ? 'Sí' : '';
  if (tiene('Deporte')) obj.Deporte = hoTxt_(b.dep, 30);
  if (tiene('Precio noche')) obj['Precio noche'] = num(b.pn, 1e9);
  if (tiene('Precio finde')) obj['Precio finde'] = num(b.pf, 1e9);
  if (obj['Seña ($)'] && obj.Precio && obj['Seña ($)'] > obj.Precio) return { ok: false, error: 'La seña no puede ser más que el precio.' };
  if (actual) nlEscribirFila_(sh, h, actual.row_number, obj); else nlAgregar_(ss, 'Servicios', obj, 'Servicio');
  if (typeof hoLimpiarCache_ === 'function') hoLimpiarCache_();
  return { ok: true };
}
function svBorrar_(ss, b) {
  const sh = ss.getSheetByName('Servicios'), r = nlLeer_(ss, 'Servicios').find(x => x.row_number === +b.fila);
  if (!sh || !r || String(r.Servicio || '').trim() !== hoTxt_(b.original, 60)) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' };
  const n = svProximos_(ss, r.Servicio);
  if (n) return { ok: false, error: 'Tiene ' + n + ' turno(s) próximos. Mejor pausalo (destildá "Disponible") y borralo después.' };
  sh.deleteRow(r.row_number);
  return { ok: true };
}

// ── Packs ──
function svPack_(ss, b) {
  const sh = ss.getSheetByName('Packs'); if (!sh) return { ok: false, error: 'Este local no tiene packs.' };
  const h = nlEncabezados_(sh), filas = nlLeer_(ss, 'Packs');
  const pack = hoTxt_(b.pack, 60); if (!pack) return { ok: false, error: 'Poné el nombre del pack.' };
  const ses = Math.round(Number(b.sesiones)); if (!(ses >= 1 && ses <= 100)) return { ok: false, error: 'Las sesiones van de 1 a 100.' };
  const precio = Math.round(tuNum_(b.precio)); if (!precio) return { ok: false, error: 'Poné el precio del pack.' };
  const serv = hoTxt_(b.servicio, 60);
  if (!serv || !nlLeer_(ss, 'Servicios').some(r => String(r.Servicio || '').trim() === serv)) return { ok: false, error: 'Elegí el servicio del pack.' };
  let actual = null;
  if (b.fila) { actual = filas.find(r => r.row_number === +b.fila); if (!actual || String(actual.Pack || '').trim() !== hoTxt_(b.original, 60)) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' }; }
  if (filas.some(r => String(r.Pack || '').trim().toLowerCase() === pack.toLowerCase() && (!actual || r.row_number !== actual.row_number))) return { ok: false, error: 'Ya hay un pack con ese nombre.' };
  const obj = { Pack: pack, Servicio: serv, Sesiones: ses, Precio: precio, 'Vence (días)': b.vence === '' || b.vence == null ? '' : Math.min(Math.max(Math.round(tuNum_(b.vence)), 1), 730),
    'Descripción': hoTxt_(b.desc, 300), Activo: hoBool_(filas, 'Activo', b.activo !== false) };
  if (actual) nlEscribirFila_(sh, h, actual.row_number, obj); else nlAgregar_(ss, 'Packs', obj, 'Pack');
  return { ok: true };
}
function svPackBorrar_(ss, b) {
  const sh = ss.getSheetByName('Packs'), r = sh ? nlLeer_(ss, 'Packs').find(x => x.row_number === +b.fila) : null;
  if (!r || String(r.Pack || '').trim() !== hoTxt_(b.original, 60)) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' };
  const vendidos = nlLeer_(ss, 'Packs_Clientes').filter(x => String(x.Pack || '').trim() === String(r.Pack).trim()).length;
  if (vendidos) return { ok: false, error: 'Ya se vendió ' + vendidos + ' vez/veces. Pausalo (destildá "Activo") en vez de borrarlo.' };
  sh.deleteRow(r.row_number);
  return { ok: true };
}

// ── Promos de la semana (pestaña Promos) ──
function svPromos_(ss) {
  if (!ss.getSheetByName('Promos')) return [];
  return nlLeer_(ss, 'Promos').filter(r => String(r.Promo || '').trim()).map(r => ({ fila: r.row_number, promo: String(r.Promo).trim(),
    dias: String(r['Días'] || '').trim() || 'Todos', det: String(r.Detalle || ''), activa: r.Activa === '' || r.Activa === undefined ? true : svSi_(r.Activa) }));
}
// "Lun, Mar" / "Todos": solo días conocidos, en orden.
function svDias_(v) {
  const nd = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3);
  const p = String(v || '').split(/[\s,;]+/).map(nd).filter(Boolean);
  if (!p.length || p.indexOf('tod') >= 0) return 'Todos';
  const d = SV_DIAS.filter(x => p.indexOf(nd(x)) >= 0);
  return !d.length || d.length === 7 ? 'Todos' : d.join(', ');
}
function svPromoHoja_(ss) {
  let sh = ss.getSheetByName('Promos');
  if (sh) return sh;
  if (typeof ppHoja_ === 'function') return ppHoja_(ss, 'Promos', SV_PROMO_COLS, 'Promos de la semana. Las carga el panel (Servicios) y salen en la página. Días: Todos o Lun, Mar…');
  sh = ss.insertSheet('Promos'); sh.getRange(1, 1).setValue('Promos').setFontWeight('bold');
  sh.getRange(3, 1, 1, SV_PROMO_COLS.length).setValues([SV_PROMO_COLS]).setFontWeight('bold'); sh.setFrozenRows(3);
  return sh;
}
function svPromoCache_(b) { try { if (b.slug) CacheService.getScriptCache().remove('pt_' + String(b.slug)); } catch (e) {} }
function svPromo_(ss, b) {
  const promo = hoTxt_(b.promo, 70); if (!promo) return { ok: false, error: 'Escribí la promo. Ej.: 2x1 en corte de barba.' };
  const sh = svPromoHoja_(ss), h = nlEncabezados_(sh), filas = nlLeer_(ss, 'Promos');
  let actual = null;
  if (b.fila) { actual = filas.find(r => r.row_number === +b.fila); if (!actual || String(actual.Promo || '').trim() !== hoTxt_(b.original, 70)) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' }; }
  else if (filas.filter(r => String(r.Promo || '').trim()).length >= 12) return { ok: false, error: 'Llegaste a 12 promos. Borrá alguna vieja antes de sumar otra.' };
  const obj = { Promo: promo, 'Días': svDias_(b.dias), Detalle: hoTxt_(b.det, 90), Activa: filas.length ? hoBool_(filas, 'Activa', b.activa !== false) : (b.activa !== false ? 'Sí' : 'No') };
  if (actual) nlEscribirFila_(sh, h, actual.row_number, obj); else nlAgregar_(ss, 'Promos', obj, 'Promo');
  svPromoCache_(b);
  return { ok: true };
}
function svPromoBorrar_(ss, b) {
  const sh = ss.getSheetByName('Promos'), r = sh ? nlLeer_(ss, 'Promos').find(x => x.row_number === +b.fila) : null;
  if (!r || String(r.Promo || '').trim() !== hoTxt_(b.original, 70)) return { ok: false, error: 'La lista cambió. Actualizá y probá de nuevo.' };
  sh.deleteRow(r.row_number);
  svPromoCache_(b);
  return { ok: true };
}

// ── Seña y consentimiento (Configuración) ──
function svSena_(ss, D, b) {
  const out = {};
  for (const x of SV_SENA) {
    if (b[x[0]] === undefined) continue;
    let v = hoTxt_(b[x[0]], x[2]);
    if (x[0] === 'consentimiento_texto') v = String(b[x[0]] || '').replace(/\r/g, '').trim().slice(0, x[2]);
    if (x[0] === 'sena_link' && v && !/^https:\/\/\S+$/.test(v)) return { ok: false, error: 'El link de pago tiene que empezar con https://' };
    if (x[0] === 'sena_minutos' && v && !(tuNum_(v) >= 10 && tuNum_(v) <= 1440)) return { ok: false, error: 'Los minutos para mandar la seña van de 10 a 1440.' };
    if (x[0] === 'sena_auto' && v) { const w = v.replace(/[$.\s]/g, '');
      if (!/^\d+%?$/.test(w)) return { ok: false, error: 'La seña automática es un monto (ej.: 5000) o un porcentaje (ej.: 20%).' };
      v = /%/.test(w) ? Math.min(parseInt(w, 10), 100) + '%' : String(parseInt(w, 10)); }
    if (x[0] === 'sena_desde_min' && v) v = String(Math.min(tuNum_(v), 720));
    out[x[0]] = v;
  }
  const ya = {}; nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) ya[r.Clave] = 1; });
  Object.keys(out).forEach(k => { const x = SV_SENA.find(y => y[0] === k), o = { Clave: k, Valor: out[k] === '' ? '' : "'" + out[k] }; if (!ya[k]) o['Opción'] = x[1];
    nlActualizar_(ss, 'Configuración', 'Clave', o, true); });
  return { ok: true };
}

// ── Interfaz (corre en el navegador, ES5). Usa window.hoTab de Horarios.gs. ──
function svJs_() {
  if (typeof window.hoTab !== 'function') return;
  var C = HOC, S = { v: null, abiertos: {} };
  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(b) { b.slug = C.slug; b.k = C.k; return fetch(C.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function plata(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function aviso(t) { if (typeof alertar === 'function') try { alertar(t); } catch (e) {} }
  var sec = null;
  window.hoTab(C.cancha ? 'Precios' : 'Servicios', 'servicios', function (s) { sec = s; cargar(); });

  function cargar() {
    if (!S.v) sec.innerHTML = '<div class="ho-vac">Cargando servicios…</div>'; else sec.style.opacity = .6;
    api({ accion: 'panel_sv_ver' }).then(function (r) { sec.style.opacity = 1; if (!r.ok) { sec.innerHTML = '<div class="ho-err">' + esc(r.error) + '</div>'; return; } S.v = r; pintar(); })
      .catch(function () { sec.style.opacity = 1; sec.innerHTML = '<div class="ho-err">No pudimos cargar los servicios. Revisá la conexión.</div>'; });
  }
  function resumen(s) {
    var p = [(s.desde ? 'desde ' : '') + (s.precio ? plata(s.precio) : 'sin precio'), s.dur + ' min'];
    if (S.v.cancha && (s.pn || s.pf)) p.push((s.pn ? 'noche ' + plata(s.pn) : '') + (s.pn && s.pf ? ' · ' : '') + (s.pf ? 'finde ' + plata(s.pf) : ''));
    if (!S.v.cancha) p.push(!s.profes || /^todos$/i.test(s.profes) ? 'todo el equipo' : s.profes);
    if (s.dep) p.push(s.dep);
    return p.join(' · ');
  }
  function pintar() {
    var V = S.v, h = '', grupos = {};
    V.servicios.forEach(function (s, i) { var c = s.cat || 'Otros'; (grupos[c] = grupos[c] || []).push(i); });
    h += '<h2>' + (V.cancha ? 'Turnos y precios' : 'Servicios y precios') + ' <button class="ho-btn sec" type="button" id="sv-nuevo">+ Nuevo ' + (V.cancha ? 'tipo de turno' : 'servicio') + '</button></h2>';
    h += '<p class="ho-ay">Lo que se puede reservar, cuánto dura y cuánto sale. La página, el bot y la lista de precios lo toman en el momento.</p><div id="sv-lista">';
    h += V.servicios.length ? '' : '<div class="ho-vac">Todavía no hay servicios.</div>';
    Object.keys(grupos).forEach(function (c) { h += '<div class="sv-cat">' + esc(c) + '</div>' + grupos[c].map(function (i) { var s = V.servicios[i];
      return '<div class="ho-card" data-s="' + i + '"><div class="ho-cab"><div class="q"><b>' + esc(s.nombre) + '</b>' + (!s.disp ? '<span class="ho-tag">Pausado</span>' : '') +
        (s.disp && !s.online ? '<span class="ho-tag">Solo por WhatsApp</span>' : '') + (s.sena ? '<span class="ho-tag">Seña ' + plata(s.sena) + '</span>' : '') +
        '<small>' + esc(resumen(s)) + '</small></div><span class="fl">›</span></div><div class="ho-body"></div></div>'; }).join(''); });
    h += '</div>';
    if (V.packs) {
      h += '<h2>Packs de sesiones <button class="ho-btn sec" type="button" id="sv-pk-n">+ Nuevo pack</button></h2><p class="ho-ay">Se muestran en la página, en "Packs y gift cards". Las sesiones usadas se cuentan solas.</p><div id="sv-pks">';
      h += V.packs.length ? V.packs.map(function (p, i) { return '<div class="ho-card" data-p="' + i + '"><div class="ho-cab"><div class="q"><b>' + esc(p.pack) + '</b>' + (!p.activo ? '<span class="ho-tag">Pausado</span>' : '') +
        '<small>' + p.sesiones + ' sesiones de ' + esc(p.servicio) + ' · ' + plata(p.precio) + (p.vence ? ' · vence a los ' + p.vence + ' días' : '') + '</small></div><span class="fl">›</span></div><div class="ho-body"></div></div>'; }).join('') : '<div class="ho-vac">Todavía no hay packs.</div>';
      h += '</div>';
    }
    if (V.sena) { var Z = V.sena;
      h += '<h2>Seña y consentimiento</h2><p class="ho-ay">Cómo te pagan la seña de los servicios que la piden. Si no llega a tiempo, el horario se libera solo.</p><div class="ho-card"><div style="padding:14px"><div class="ho-f">' +
        '<label>Alias o CBU<input id="sv-z-sena_alias" maxlength="60" value="' + esc(Z.sena_alias) + '" placeholder="Ej.: mi.local.mp"></label>' +
        '<label>Link de pago (opcional)<input id="sv-z-sena_link" maxlength="200" value="' + esc(Z.sena_link) + '" placeholder="https://mpago.la/…"></label>' +
        '<label>Minutos para mandar la seña<input id="sv-z-sena_minutos" type="number" min="10" max="1440" value="' + esc(Z.sena_minutos) + '" placeholder="60"></label>' +
        '<label>Seña automática<input id="sv-z-sena_auto" maxlength="12" value="' + esc(Z.sena_auto) + '" placeholder="Ej.: 20% o 5000"></label>' +
        '<label>Solo para servicios de (minutos o más)<input id="sv-z-sena_desde_min" type="number" min="0" max="720" value="' + esc(Z.sena_desde_min) + '" placeholder="Ej.: 90"></label></div>' +
        (V.cols.cons ? '<label style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--hm);font-weight:600">Texto del consentimiento (vacío = texto general)<textarea id="sv-z-consentimiento_texto" rows="3" maxlength="1500">' + esc(Z.consentimiento_texto) + '</textarea></label>' : '') +
        '<div class="ho-pie"><button class="ho-btn" type="button" id="sv-z-ok">Guardar</button><span class="ho-err" id="sv-z-err"></span></div></div></div>';
    }
    h += '<h2>Promos de la semana <button class="ho-btn sec" type="button" id="sv-pr-n" disabled>+ Nueva promo</button></h2><p class="ho-ay">Salen en tu página, debajo de los botones, con el día de cada una. Pausala cuando no corra.</p><div id="sv-prs"><div class="ho-vac">Cargando promos…</div></div>';
    sec.innerHTML = h;
    cargarPromos();
    qa('.ho-card[data-s]', sec).forEach(function (el) { var s = V.servicios[+el.dataset.s]; q('.ho-cab', el).onclick = function () { if (!q('.ho-body', el).innerHTML) formServ(el, s); el.classList.toggle('ab'); S.abiertos[s.nombre] = el.classList.contains('ab'); }; if (S.abiertos[s.nombre]) { formServ(el, s); el.classList.add('ab'); } });
    q('#sv-nuevo').onclick = function () { var d = nuevaCard('#sv-lista', V.cancha ? 'Tipo de turno nuevo' : 'Servicio nuevo'); formServ(d, { nuevo: true, nombre: '', cat: '', desc: '', dur: V.cancha ? 60 : 30, precio: '', desde: false, profes: 'Todos', online: true, disp: true, volver: '', ficha: '', antes: '', cuidados: '', sena: '', cons: false, dep: '', pn: '', pf: '' }); this.disabled = true; };
    if (V.packs) { qa('.ho-card[data-p]', sec).forEach(function (el) { var p = V.packs[+el.dataset.p]; q('.ho-cab', el).onclick = function () { if (!q('.ho-body', el).innerHTML) formPack(el, p); el.classList.toggle('ab'); }; });
      q('#sv-pk-n').onclick = function () { var d = nuevaCard('#sv-pks', 'Pack nuevo'); formPack(d, { nuevo: true, pack: '', servicio: '', sesiones: 4, precio: '', vence: 90, desc: '', activo: true }); this.disabled = true; }; }
    if (V.sena) q('#sv-z-ok').onclick = function () { var b = this, o = { accion: 'panel_sv_sena' }; qa('[id^="sv-z-"]', sec).forEach(function (i) { if (i.tagName !== 'BUTTON' && i.tagName !== 'SPAN') o[i.id.slice(5)] = i.value; });
      b.disabled = true; q('#sv-z-err').textContent = ''; api(o).then(function (r) { b.disabled = false; q('#sv-z-err').innerHTML = r.ok ? '<span class="ho-okm">Guardado</span>' : esc(r.error); }).catch(function () { b.disabled = false; q('#sv-z-err').textContent = 'Sin conexión.'; }); };
  }
  // ── Promos de la semana ──
  var DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  function diasTxt(d) { if (!d || /todos/i.test(d)) return 'Todos los días'; var p = d.split(/\s*,\s*/); if (p.length === 5 && p[0] === 'Lun' && p[4] === 'Vie') return 'Lun a Vie'; if (p.length === 2 && p[0] === 'Sáb' && p[1] === 'Dom') return 'Fin de semana'; return p.length > 1 ? p.slice(0, -1).join(', ') + ' y ' + p[p.length - 1] : p[0]; }
  function cargarPromos() {
    api({ accion: 'panel_sv_promos' }).then(function (r) { var l = q('#sv-prs', sec); if (!l) return; if (!r.ok) { l.innerHTML = '<div class="ho-err">' + esc(r.error) + '</div>'; return; } S.promos = r.promos || []; pintarPromos(); })
      .catch(function () { var l = q('#sv-prs', sec); if (l) l.innerHTML = '<div class="ho-err">No pudimos cargar las promos.</div>'; });
  }
  function pintarPromos() {
    var l = q('#sv-prs', sec), P = S.promos; if (!l) return;
    l.innerHTML = P.length ? P.map(function (p, i) { return '<div class="ho-card" data-pr="' + i + '"><div class="ho-cab"><div class="q"><b>' + esc(p.promo) + '</b>' + (!p.activa ? '<span class="ho-tag">Pausada</span>' : '') +
      '<small>' + esc(diasTxt(p.dias)) + (p.det ? ' · ' + esc(p.det) : '') + '</small></div><span class="fl">›</span></div><div class="ho-body"></div></div>'; }).join('') : '<div class="ho-vac">Todavía no hay promos. Ej.: "Martes: 2x1 en perfilado de cejas".</div>';
    qa('.ho-card[data-pr]', l).forEach(function (el) { var p = P[+el.dataset.pr]; q('.ho-cab', el).onclick = function () { if (!q('.ho-body', el).innerHTML) formPromo(el, p); el.classList.toggle('ab'); }; });
    var n = q('#sv-pr-n', sec); n.disabled = false; n.onclick = function () { var d = nuevaCard('#sv-prs', 'Promo nueva'); formPromo(d, { nuevo: true, promo: '', dias: 'Todos', det: '', activa: true }); this.disabled = true; };
  }
  function formPromo(el, p) {
    var bd = q('.ho-body', el), todos = !p.dias || /todos/i.test(p.dias), sel = todos ? [] : p.dias.split(/\s*,\s*/);
    bd.innerHTML = '<div class="ho-f">' + campo('Promo', 'promo', p.promo, ' maxlength="70" placeholder="Ej.: 2x1 en perfilado de cejas"') + campo('Detalle (opcional)', 'det', p.det, ' maxlength="90" placeholder="Ej.: de 10 a 14 h, con turno"') + '</div>' +
      '<div style="margin-bottom:10px"><div style="font-size:12.5px;color:var(--hm);font-weight:600;margin-bottom:6px">Qué días</div><div class="ho-chips" data-di><button type="button" data-v="Todos"' + (todos ? ' class="on"' : '') + '>Todos los días</button>' +
      DIAS.map(function (d) { return '<button type="button" data-v="' + d + '"' + (sel.indexOf(d) >= 0 ? ' class="on"' : '') + '>' + d + '</button>'; }).join('') + '</div></div>' +
      ck('Activa (se muestra en la página)', 'activa', p.activa) +
      '<div class="ho-pie"><button class="ho-btn" type="button" data-ok>Guardar</button>' + (p.nuevo ? '<button class="ho-btn sec" type="button" data-cancel>Cancelar</button>' : '<button class="ho-btn sec" type="button" data-borrar>Borrar</button>') + '<span class="ho-err"></span></div>';
    var di = q('[data-di]', bd), err = q('.ho-err', bd), v = function (k) { var i = q('[data-k="' + k + '"]', bd); return i.type === 'checkbox' ? i.checked : i.value; };
    qa('button', di).forEach(function (b) { b.onclick = function () { if (b.dataset.v === 'Todos') { qa('button', di).forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
      b.classList.toggle('on'); var alguno = qa('button.on', di).some(function (x) { return x.dataset.v !== 'Todos'; }); q('[data-v="Todos"]', di).classList.toggle('on', !alguno); }; });
    function listo() { cargarPromos(); try { var u = (window.NL_BORDE || '') + '/_n/refrescar?l=' + encodeURIComponent(C.slug); fetch(u); fetch(u + '&t=local'); } catch (z) {} }
    q('[data-ok]', bd).onclick = function () { var b = this, ds = qa('button.on', di).map(function (x) { return x.dataset.v; }).filter(function (x) { return x !== 'Todos'; });
      b.disabled = true; err.textContent = '';
      api({ accion: 'panel_sv_promo', fila: p.fila || '', original: p.promo, promo: v('promo'), det: v('det'), dias: ds.length ? ds.join(', ') : 'Todos', activa: v('activa') }).then(function (r) {
        b.disabled = false; if (!r.ok) { err.textContent = r.error; return; } aviso('Promo guardada. En unos minutos se ve en tu página.'); listo(); }).catch(function () { b.disabled = false; err.textContent = 'Sin conexión.'; }); };
    var ca = q('[data-cancel]', bd); if (ca) ca.onclick = function () { el.remove(); q('#sv-pr-n').disabled = false; };
    var bo = q('[data-borrar]', bd); if (bo) bo.onclick = function () { dos(bo, '¿Borrar seguro?', function () { api({ accion: 'panel_sv_promo_borrar', fila: p.fila, original: p.promo }).then(function (r) { if (!r.ok) { bo.disabled = false; bo.textContent = 'Borrar'; err.textContent = r.error; return; } listo(); }).catch(function () { bo.disabled = false; }); }); };
  }
  function nuevaCard(lista, tit) { var d = document.createElement('div'); d.className = 'ho-card ho-nuevo ab'; d.innerHTML = '<div class="ho-cab"><div class="q"><b>' + esc(tit) + '</b></div></div><div class="ho-body"></div>'; var l = q(lista, sec); l.insertBefore(d, l.firstChild); return d; }
  function campo(t, k, v, extra) { return '<label>' + esc(t) + '<input data-k="' + k + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '></label>'; }
  function area(t, k, v, ph) { return '<label style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--hm);font-weight:600;margin-bottom:10px">' + esc(t) + '<textarea data-k="' + k + '" rows="2" maxlength="500" placeholder="' + esc(ph || '') + '">' + esc(v) + '</textarea></label>'; }
  function ck(t, k, v) { return '<label class="ho-ck"><input type="checkbox" data-k="' + k + '"' + (v ? ' checked' : '') + '> ' + esc(t) + '</label>'; }
  function formServ(el, s) {
    var V = S.v, X = V.cols, bd = q('.ho-body', el), todos = !s.profes || /^todos$/i.test(s.profes), sel = todos ? [] : s.profes.split(/\s*,\s*/);
    var h = '<div class="ho-f">' + (s.nuevo ? campo('Nombre', 'nombre', '', ' maxlength="60" placeholder="' + (V.cancha ? 'Ej.: Fútbol 5 (1 hora)' : 'Ej.: Corte y brushing') + '"') : campo('Nombre', 'nombre', s.nombre, ' maxlength="60"')) +
      campo('Categoría', 'cat', s.cat, ' maxlength="40" list="sv-cats"') + campo('Duración (min)', 'dur', s.dur, ' type="number" min="5" max="720"') + campo('Precio', 'precio', s.precio, ' type="number" min="0" inputmode="numeric"') +
      (V.cancha && X.pn ? campo('Precio de noche (opcional)', 'pn', s.pn, ' type="number" min="0"') : '') + (V.cancha && X.pf ? campo('Precio de finde (opcional)', 'pf', s.pf, ' type="number" min="0"') : '') +
      (V.cancha && X.dep ? campo('Deporte', 'dep', s.dep, ' maxlength="30" placeholder="Ej.: Pádel"') : '') +
      (X.sena ? campo('Seña ($, opcional)', 'sena', s.sena, ' type="number" min="0"') : '') + (X.volver && !V.cancha ? campo('Volver a llamar cada (días)', 'volver', s.volver, ' type="number" min="0" placeholder="Ej.: 35"') : '') +
      (X.ficha && !V.cancha ? '<label>Ficha técnica<select data-k="ficha"><option value="">—</option>' + V.fichas.map(function (f) { return '<option' + (f === s.ficha ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select></label>' : '') + '</div>' +
      '<datalist id="sv-cats">' + V.cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>';
    if (!V.cancha && V.profes.length) h += '<div style="margin-bottom:10px"><div style="font-size:12.5px;color:var(--hm);font-weight:600;margin-bottom:6px">Quién lo hace</div><div class="ho-chips" data-pr><button type="button" data-v="Todos"' + (todos ? ' class="on"' : '') + '>Todo el equipo</button>' +
      V.profes.map(function (p) { return '<button type="button" data-v="' + esc(p) + '"' + (!todos && sel.indexOf(p) >= 0 ? ' class="on"' : '') + '>' + esc(p) + '</button>'; }).join('') + '</div></div>';
    h += area('Descripción', 'desc', s.desc, 'Qué incluye. Se ve en la página.');
    if (X.antes && !V.cancha) h += area('Antes de venir (opcional)', 'antes', s.antes, 'Ej.: venir sin maquillaje');
    if (X.cuidados && !V.cancha) h += area('Cuidados después (opcional)', 'cuidados', s.cuidados, 'Ej.: no mojar por 24 horas');
    h += '<div class="ho-f">' + ck('Disponible (se puede reservar)', 'disp', s.disp) + (X.online ? ck('Se reserva online (si no, solo por WhatsApp)', 'online', s.online) : '') +
      (X.desde ? ck('El precio es "desde"', 'desde', s.desde) : '') + (X.cons && !V.cancha ? ck('Pide consentimiento al reservar', 'cons', s.cons) : '') + '</div>';
    h += '<div class="ho-pie"><button class="ho-btn" type="button" data-ok>Guardar</button>' + (s.nuevo ? '<button class="ho-btn sec" type="button" data-cancel>Cancelar</button>' : '<button class="ho-btn sec" type="button" data-borrar>Borrar</button>') + '<span class="ho-err"></span></div>';
    bd.innerHTML = h;
    var pr = q('[data-pr]', bd); if (pr) qa('button', pr).forEach(function (b) { b.onclick = function () { if (b.dataset.v === 'Todos') { qa('button', pr).forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
      b.classList.toggle('on'); var alguno = qa('button.on', pr).some(function (x) { return x.dataset.v !== 'Todos'; }); q('[data-v="Todos"]', pr).classList.toggle('on', !alguno); }; });
    var err = q('.ho-err', bd), v = function (k) { var i = q('[data-k="' + k + '"]', bd); return i ? (i.type === 'checkbox' ? i.checked : i.value) : undefined; };
    q('[data-ok]', bd).onclick = function () { var b = this, profes = pr ? qa('button.on', pr).map(function (x) { return x.dataset.v; }) : ['Todos'];
      b.disabled = true; err.textContent = '';
      api({ accion: 'panel_sv_guardar', fila: s.fila || '', original: s.nombre, nombre: v('nombre'), cat: v('cat'), dur: v('dur'), precio: v('precio'), pn: v('pn'), pf: v('pf'), dep: v('dep'), sena: v('sena'), volver: v('volver'), ficha: v('ficha'),
        desc: v('desc'), antes: v('antes'), cuidados: v('cuidados'), disp: v('disp'), online: v('online'), desde: v('desde'), cons: v('cons'), profes: profes }).then(function (r) {
        b.disabled = false; if (!r.ok) { err.textContent = r.error; return; } S.abiertos[s.nombre] = false; aviso('Servicio guardado'); cargar(); if (typeof window.cargar === 'function') try { window.cargar(); } catch (e) {}
      }).catch(function () { b.disabled = false; err.textContent = 'Sin conexión. Probá de nuevo.'; }); };
    var ca = q('[data-cancel]', bd); if (ca) ca.onclick = function () { el.remove(); q('#sv-nuevo').disabled = false; };
    var bo = q('[data-borrar]', bd); if (bo) bo.onclick = function () { dos(bo, '¿Borrar seguro?', function () { api({ accion: 'panel_sv_borrar', fila: s.fila, original: s.nombre }).then(function (r) { if (!r.ok) { bo.disabled = false; bo.textContent = 'Borrar'; err.textContent = r.error; return; } cargar(); }).catch(function () { bo.disabled = false; err.textContent = 'Sin conexión.'; }); }); };
  }
  function formPack(el, p) {
    var V = S.v, bd = q('.ho-body', el);
    bd.innerHTML = '<div class="ho-f">' + campo('Nombre del pack', 'pack', p.pack, ' maxlength="60" placeholder="Ej.: 4 sesiones de láser"') +
      '<label>Servicio<select data-k="servicio"><option value="">Elegí…</option>' + V.servicios.map(function (s) { return '<option' + (s.nombre === p.servicio ? ' selected' : '') + '>' + esc(s.nombre) + '</option>'; }).join('') + '</select></label>' +
      campo('Sesiones', 'sesiones', p.sesiones, ' type="number" min="1" max="100"') + campo('Precio del pack', 'precio', p.precio, ' type="number" min="0"') + campo('Vence a los (días)', 'vence', p.vence, ' type="number" min="1" max="730" placeholder="Vacío = no vence"') + '</div>' +
      area('Descripción (opcional)', 'desc', p.desc, '') + ck('Activo (se ofrece en la página)', 'activo', p.activo) +
      '<div class="ho-pie"><button class="ho-btn" type="button" data-ok>Guardar</button>' + (p.nuevo ? '<button class="ho-btn sec" type="button" data-cancel>Cancelar</button>' : '<button class="ho-btn sec" type="button" data-borrar>Borrar</button>') + '<span class="ho-err"></span></div>';
    var err = q('.ho-err', bd), v = function (k) { var i = q('[data-k="' + k + '"]', bd); return i.type === 'checkbox' ? i.checked : i.value; };
    q('[data-ok]', bd).onclick = function () { var b = this; b.disabled = true; err.textContent = '';
      api({ accion: 'panel_sv_pack', fila: p.fila || '', original: p.pack, pack: v('pack'), servicio: v('servicio'), sesiones: v('sesiones'), precio: v('precio'), vence: v('vence'), desc: v('desc'), activo: v('activo') }).then(function (r) {
        b.disabled = false; if (!r.ok) { err.textContent = r.error; return; } aviso('Pack guardado'); cargar(); }).catch(function () { b.disabled = false; err.textContent = 'Sin conexión.'; }); };
    var ca = q('[data-cancel]', bd); if (ca) ca.onclick = function () { el.remove(); q('#sv-pk-n').disabled = false; };
    var bo = q('[data-borrar]', bd); if (bo) bo.onclick = function () { dos(bo, '¿Borrar seguro?', function () { api({ accion: 'panel_sv_pack_borrar', fila: p.fila, original: p.pack }).then(function (r) { if (!r.ok) { bo.disabled = false; bo.textContent = 'Borrar'; err.textContent = r.error; return; } cargar(); }).catch(function () { bo.disabled = false; }); }); };
  }
  function dos(b, txt, fn) { if (b.dataset.seg !== '1') { b.dataset.seg = '1'; var t0 = b.textContent; b.textContent = txt; setTimeout(function () { if (b.dataset.seg === '1') { b.dataset.seg = ''; b.textContent = t0; } }, 4000); return; } b.dataset.seg = ''; b.disabled = true; fn(); }
}
