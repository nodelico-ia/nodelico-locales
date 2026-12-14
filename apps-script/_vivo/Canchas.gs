// ─────────────────────────────────────────────────────────────
// Nodelico · Canchas y complejos (2/12/2026)
// 1. Deporte por cancha: Profesionales › "Deporte" (Fútbol 5, Pádel, Tenis…). Si está vacío se deduce de la
//    especialidad o del nombre. Cada servicio va solo a las canchas de su deporte (Servicios › "Deporte", o se deduce
//    del nombre o la categoría). En la página el cliente elige primero el deporte y ve solo esas canchas y horarios.
// 2. Turnos fijos: pestaña Fijos (cancha, día de la semana, hora, servicio y cliente). Ocupan el horario todas las
//    semanas y se pasan solos a la agenda (al abrir el panel), así se marcan Llegó/No vino o se cancela una semana.
// 3. Precio por horario: Servicios › "Precio noche" y "Precio finde"; Configuración › hora_noche (por defecto 18:00).
// 4. Panel: pestaña Grilla (canchas × horas del día). Tocar un hueco carga un turno.
// 5. Caja: cobros de canchas, ventas del buffet (pestaña Buffet, con stock) y gastos. "Cerrar caja" arma el resumen
//    del día para mandarle al dueño por WhatsApp.
// Ganchos en Turnos_Local.gs: tuDatos_ (caDatos_), tuOcupado_ (caFijosOcupado_), tuManejar_ (caManejar_),
// tu_disponible (caSlots_), tu_reservar/panel_nuevo (caPrecio_), página (caPaginaJs_), panel (caPanelUi_).
// En Bot.gs: botContextoTurnos_ (caBotContexto_). Sin este archivo todo sigue como antes.
// Solo editor: caMigrarTodo() agrega columnas y pestañas en los locales de canchas; crearDemoCanchaExtras() carga la demo.
// ─────────────────────────────────────────────────────────────

const CA_MEDIOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'];
const CA_DEPORTES = ['Fútbol 5', 'Fútbol 7', 'Fútbol 8', 'Fútbol 11', 'Pádel', 'Tenis', 'Básquet', 'Vóley', 'Hockey', 'Squash', 'Otro'];
let CA_SIN_FIJOS_VIRTUALES = false;

function caNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
function caAdivinar_(txt) {
  const t = caNorm_(txt);
  if (!t) return '';
  if (/padel/.test(t)) return 'Pádel';
  if (/tenis/.test(t)) return 'Tenis';
  if (/basquet|basket/.test(t)) return 'Básquet';
  if (/voley|volley/.test(t)) return 'Vóley';
  if (/hockey/.test(t)) return 'Hockey';
  if (/squash/.test(t)) return 'Squash';
  const f = t.match(/(?:futbol|\bf)\s?(5|6|7|8|9|11)\b/); if (f) return 'Fútbol ' + f[1];
  if (/futbol|soccer/.test(t)) return 'Fútbol';
  return '';
}
// "Fútbol" sirve para "Fútbol 5" y "Fútbol 7"; "Fútbol 5" no sirve para "Fútbol 7". Vacío = sirve para todo.
function caCoincide_(cd, sd) {
  const a = caNorm_(cd), b = caNorm_(sd);
  if (!a || !b) return true;
  return a === b || a.indexOf(b + ' ') === 0 || b.indexOf(a + ' ') === 0;
}
function caDdmmyyyy_(iso) { const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function caHoraNoche_(cfg) { const m = tuMin_(cfg && cfg.hora_noche); return m > 0 ? m : 18 * 60; }
function caDiaIdx_(txt) { const t = caNorm_(txt).slice(0, 3); return ['', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'].indexOf(t); }

// ── 1. Deporte por cancha (desde tuDatos_) ──
function caDatos_(D, ss) {
  const extraP = {}, extraS = {};
  try { nlLeer_(ss, 'Profesionales').forEach(r => { if (r.Profesional) extraP[String(r.Profesional).trim()] = String(r.Deporte || '').trim(); }); } catch (e) { console.log('ca profes: ' + e); }
  try { nlLeer_(ss, 'Servicios').forEach(r => { if (r.Servicio) extraS[String(r.Servicio).trim()] = { dep: String(r.Deporte || '').trim(), pn: tuNum_(r['Precio noche']), pf: tuNum_(r['Precio finde']) }; }); } catch (e) { console.log('ca servicios: ' + e); }
  D.profes.forEach(p => { p.dep = extraP[p.nombre] || caAdivinar_(p.esp) || caAdivinar_(p.nombre); });
  D.servicios.forEach(s => {
    const x = extraS[s.nombre] || {};
    s.pn = x.pn || 0; s.pf = x.pf || 0;
    s.dep = x.dep || caAdivinar_(s.nombre) || caAdivinar_(s.cat) || (/^otros$/i.test(s.cat) ? '' : String(s.cat || ''));
    if (!s.dep) return;
    const ok = s.profes.filter(n => { const P = D.profes.find(p => p.nombre === n); return !P || caCoincide_(P.dep, s.dep); });
    if (ok.length) s.profes = ok;
  });
  return D;
}

// ── 3. Precio por horario ──
function caPrecioEn_(D, S, iso, min) {
  if (!S) return 0;
  let p = S.precio;
  const finde = tuDiaSemana_(iso) >= 6, noche = min >= caHoraNoche_(D.cfg);
  if (finde && S.pf) p = S.pf;
  if (noche && S.pn) p = Math.max(p, S.pn);
  return p;
}
function caPrecio_(D, S, iso, min) {
  if (!S || (!S.pn && !S.pf)) return S;
  return Object.assign({}, S, { precio: caPrecioEn_(D, S, iso, min) });
}
function caSlots_(D, servicio, dias) {
  const S = D.servicios.find(s => s.nombre === servicio);
  if (!S || (!S.pn && !S.pf)) return dias;
  dias.forEach(d => d.slots.forEach(s => { s.pr = caPrecioEn_(D, S, d.iso, tuMin_(s.h)); }));
  return dias;
}

// ── 2. Turnos fijos ──
function caFijos_(ss, todos) {
  if (!ss.getSheetByName('Fijos')) return [];
  return nlLeer_(ss, 'Fijos').filter(r => r.ID && r.Cancha).map(r => ({
    id: String(r.ID).trim(), cancha: String(r.Cancha).trim(), u: caDiaIdx_(r['Día']), dia: String(r['Día'] || ''), a: tuMin_(r.Hora),
    dur: tuNum_(r['Duración (min)']) || 60, servicio: String(r.Servicio || '').trim(), nombre: String(r.Nombre || '').trim(), wa: tuWa_(r.WhatsApp),
    precio: tuNum_(r.Precio), desde: tuIsoDe_(r.Desde), hasta: tuIsoDe_(r.Hasta), activo: !/^no$/i.test(String(r.Activo || '').trim()), notas: String(r.Notas || '')
  })).filter(f => f.u > 0 && f.a >= 0 && (todos || f.activo));
}
function caFijoId_(f, iso) { return 'F-' + f.id + '-' + iso.replace(/-/g, '').slice(2); }
function caFijoVale_(f, iso) { return f.activo && tuDiaSemana_(iso) === f.u && (!f.desde || iso >= f.desde) && (!f.hasta || iso <= f.hasta); }
// Desde tuOcupado_: el fijo ocupa su horario aunque todavía no esté en la agenda.
function caFijosOcupado_(ss, desde, hasta, add) {
  if (CA_SIN_FIJOS_VIRTUALES) return;
  const fs = caFijos_(ss); if (!fs.length) return;
  const ids = {}; nlLeer_(ss, 'Turnos').forEach(r => { if (r.ID) ids[r.ID] = 1; });
  for (let iso = desde, n = 0; iso <= hasta && n < 70; iso = tuSumarDias_(iso, 1), n++)
    fs.forEach(f => { if (caFijoVale_(f, iso) && !ids[caFijoId_(f, iso)]) add(iso, f.cancha, f.a, f.a + f.dur); });
}
// Pasa los fijos de los próximos días a la pestaña Turnos (una vez por día, o forzado al guardar un fijo).
function caGenerarFijos_(ss, D, L, forzar) {
  const cache = CacheService.getScriptCache(), key = 'ca_fj_' + ss.getId().slice(-12) + tuHoy_();
  if (!forzar && cache.get(key)) return { hechos: 0, choques: [] };
  const fs = caFijos_(ss); cache.put(key, '1', 21600);
  if (!fs.length) return { hechos: 0, choques: [] };
  const hoy = tuHoy_(), dias = []; for (let i = 0; i < 8; i++) dias.push(tuSumarDias_(hoy, i));
  const ids = {}; nlLeer_(ss, 'Turnos').forEach(r => { if (r.ID) ids[r.ID] = 1; });
  CA_SIN_FIJOS_VIRTUALES = true;
  let O; try { O = tuOcupado_(ss, dias[0], dias[dias.length - 1]); } finally { CA_SIN_FIJOS_VIRTUALES = false; }
  const out = { hechos: 0, choques: [] };
  dias.forEach(iso => fs.forEach(f => {
    const id = caFijoId_(f, iso);
    if (!caFijoVale_(f, iso) || ids[id]) return;
    if (iso === hoy && f.a < tuAhoraMin_()) return;
    if (!tuLibre_(O, iso, f.cancha, f.a, f.a + f.dur)) { out.choques.push(tuEtiqueta_(iso) + ' ' + tuHora_(f.a) + ' en ' + f.cancha); return; }
    const S = D.servicios.find(s => s.nombre === f.servicio);
    nlAgregar_(ss, 'Turnos', { Comercio_ID: L.cid, ID: id, Fecha: caDdmmyyyy_(iso), Hora: tuHora_(f.a), 'Duración (min)': f.dur, Servicio: f.servicio || (S && S.nombre) || 'Turno fijo',
      Profesional: f.cancha, Nombre: f.nombre, WhatsApp: f.wa, Precio: f.precio || caPrecioEn_(D, S, iso, f.a), Estado: 'Confirmado', Origen: 'Panel', Notas: 'Turno fijo semanal' + (f.notas ? ' · ' + f.notas : '') }, 'ID');
    const k = iso + '|' + f.cancha; (O.occ[k] = O.occ[k] || []).push([f.a, f.a + f.dur]); ids[id] = 1; out.hechos++;
  }));
  return out;
}
function caFijoGuardar_(ss, D, L, b) {
  const cancha = String(b.cancha || '').trim(), u = +b.dia, a = tuMin_(b.hora), S = D.servicios.find(s => s.nombre === String(b.servicio || ''));
  const nombre = String(b.nombre || '').trim().slice(0, 60);
  if (!D.profes.some(p => p.nombre === cancha)) return { ok: false, error: 'Elegí una cancha.' };
  if (!(u >= 1 && u <= 7)) return { ok: false, error: 'Elegí el día de la semana.' };
  if (a < 0) return { ok: false, error: 'Elegí la hora.' };
  if (!S) return { ok: false, error: 'Elegí qué se juega.' };
  if (S.profes.indexOf(cancha) < 0) return { ok: false, error: S.nombre + ' no se juega en ' + cancha + '.' };
  if (nombre.length < 2) return { ok: false, error: 'Escribí el nombre de quien la alquila.' };
  const otro = caFijos_(ss).find(f => f.cancha === cancha && f.u === u && a < f.a + f.dur && a + S.dur > f.a && f.id !== String(b.id || ''));
  if (otro) return { ok: false, error: 'Ese horario ya es fijo de ' + otro.nombre + ' (' + tuHora_(otro.a) + ').' };
  if (!ss.getSheetByName('Fijos')) caMigrar_(ss);
  const id = String(b.id || '') || 'FJ' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(String(b.desde || '')) ? String(b.desde) : tuHoy_(), hasta = /^\d{4}-\d{2}-\d{2}$/.test(String(b.hasta || '')) ? String(b.hasta) : '';
  nlActualizar_(ss, 'Fijos', 'ID', { ID: id, Cancha: cancha, 'Día': TU_DIAS[u], Hora: tuHora_(a), 'Duración (min)': S.dur, Servicio: S.nombre, Nombre: nombre, WhatsApp: tuWa_(b.whatsapp),
    Precio: tuNum_(b.precio) || '', Desde: caDdmmyyyy_(desde), Hasta: hasta ? caDdmmyyyy_(hasta) : '', Activo: 'Sí', Notas: String(b.notas || '').slice(0, 200) }, true);
  const g = caGenerarFijos_(ss, D, L, true);
  return { ok: true, id, choques: g.choques };
}
function caFijoBaja_(ss, b) {
  const id = String(b.id || ''); if (!id) return { ok: false, error: 'Falta el fijo.' };
  nlActualizar_(ss, 'Fijos', 'ID', { ID: id, Activo: 'No' }, false);
  const hoy = tuHoy_(); let n = 0;
  nlLeer_(ss, 'Turnos').forEach(r => {
    if (String(r.ID || '').indexOf('F-' + id + '-') === 0 && /confirm/i.test(r.Estado || '') && tuIsoDe_(r.Fecha) >= hoy) {
      nlActualizar_(ss, 'Turnos', 'ID', { ID: r.ID, Estado: 'Cancelado', Notas: 'Turno fijo dado de baja' }, false); n++;
    }
  });
  return { ok: true, cancelados: n };
}

// ── 5. Caja ──
function caCaja_(ss, D, iso) {
  const movs = ss.getSheetByName('Caja') ? nlLeer_(ss, 'Caja').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso).map(r => ({
    id: r.ID, hora: r.Hora, tipo: r.Tipo, concepto: r.Concepto, cancha: r.Cancha || '', turno: r.Turno_ID || '', monto: tuNum_(r.Monto), medio: r.Medio || '', anulado: /anul/i.test(r.Estado || '') })) : [];
  const vale = movs.filter(m => !m.anulado), cobros = {};
  vale.filter(m => m.tipo === 'Cancha' && m.turno).forEach(m => { cobros[m.turno] = (cobros[m.turno] || 0) + m.monto; });
  const turnos = nlLeer_(ss, 'Turnos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso && !/cancel/i.test(r.Estado || '')).map(r => ({
    id: r.ID, hora: tuHora_(tuMin_(r.Hora)), cancha: r.Profesional, nombre: r.Nombre, precio: tuNum_(r.Precio), estado: r.Estado, cobrado: cobros[r.ID] || 0 }))
    .sort((x, y) => x.hora < y.hora ? -1 : 1);
  const buffet = ss.getSheetByName('Buffet') ? nlLeer_(ss, 'Buffet').filter(r => r.Producto && !/^no$/i.test(String(r.Activo || '').trim())).map(r => ({
    p: String(r.Producto).trim(), cat: r['Categoría'] || '', precio: tuNum_(r.Precio), stock: String(r.Stock).trim() === '' ? null : tuNum_(r.Stock) })) : [];
  const tot = { cancha: 0, buffet: 0, gastos: 0, medios: {} };
  vale.forEach(m => {
    if (m.tipo === 'Cierre') return;
    const s = m.tipo === 'Gasto' ? -m.monto : m.monto;
    if (m.tipo === 'Cancha') tot.cancha += m.monto; else if (m.tipo === 'Buffet') tot.buffet += m.monto; else if (m.tipo === 'Gasto') tot.gastos += m.monto;
    tot.medios[m.medio || 'Sin medio'] = (tot.medios[m.medio || 'Sin medio'] || 0) + s;
  });
  tot.neto = tot.cancha + tot.buffet - tot.gastos;
  const pendientes = turnos.filter(t => t.precio && t.cobrado < t.precio && !/no vino/i.test(t.estado || ''));
  tot.pendiente = pendientes.reduce((s, t) => s + t.precio - t.cobrado, 0);
  return { ok: true, iso, label: tuEtiqueta_(iso), movs: movs.filter(m => m.tipo !== 'Cierre').reverse(), turnos, buffet, tot, cerrada: vale.some(m => m.tipo === 'Cierre'), medios: CA_MEDIOS };
}
function caMov_(ss, L, o) {
  if (!ss.getSheetByName('Caja')) caMigrar_(ss);
  const id = 'C-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
  nlAgregar_(ss, 'Caja', Object.assign({ ID: id, Hora: Utilities.formatDate(new Date(), NL_TZ, 'HH:mm'), Estado: 'OK' }, o), 'ID');
  return id;
}
function caIsoDe_(b) { return /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? String(b.fecha) : tuHoy_(); }
function caMedio_(m) { return CA_MEDIOS.indexOf(String(m || '')) >= 0 ? String(m) : 'Efectivo'; }
function caCobrar_(ss, D, L, b) {
  const t = nlLeer_(ss, 'Turnos').find(r => r.ID === String(b.id || '')); if (!t) return { ok: false, error: 'No encontré ese turno.' };
  const monto = tuNum_(b.monto); if (!monto) return { ok: false, error: 'Poné el monto.' };
  caMov_(ss, L, { Fecha: t.Fecha, Tipo: 'Cancha', Concepto: (t.Servicio || 'Cancha') + ' · ' + (t.Nombre || ''), Cancha: t.Profesional, Turno_ID: t.ID, Cantidad: 1, Monto: monto, Medio: caMedio_(b.medio) });
  return { ok: true };
}
function caVenta_(ss, D, L, b) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 30), prods = {};
  nlLeer_(ss, 'Buffet').forEach(r => { if (r.Producto) prods[String(r.Producto).trim()] = r; });
  let total = 0; const lineas = [];
  for (const it of items) {
    const P = prods[String(it.p || '')], n = Math.min(99, Math.max(1, parseInt(it.n, 10) || 1));
    if (!P) return { ok: false, error: 'No encontré ' + it.p + ' en el buffet.' };
    total += tuNum_(P.Precio) * n; lineas.push(n + ' × ' + String(P.Producto).trim());
  }
  if (!lineas.length) return { ok: false, error: 'Elegí al menos un producto.' };
  items.forEach(it => {
    const P = prods[String(it.p || '')], st = String(P.Stock).trim();
    if (st !== '') nlActualizar_(ss, 'Buffet', 'Producto', { Producto: P.Producto, Stock: Math.max(0, tuNum_(st) - (parseInt(it.n, 10) || 1)) }, false);
  });
  caMov_(ss, L, { Fecha: caDdmmyyyy_(caIsoDe_(b)), Tipo: 'Buffet', Concepto: lineas.join(', ').slice(0, 300), Cantidad: lineas.length, Monto: total, Medio: caMedio_(b.medio) });
  return { ok: true, total };
}
function caGasto_(ss, D, L, b) {
  const monto = tuNum_(b.monto), con = String(b.concepto || '').trim().slice(0, 120);
  if (con.length < 2) return { ok: false, error: 'Escribí en qué se gastó.' };
  if (!monto) return { ok: false, error: 'Poné el monto.' };
  caMov_(ss, L, { Fecha: caDdmmyyyy_(caIsoDe_(b)), Tipo: 'Gasto', Concepto: con, Cantidad: 1, Monto: monto, Medio: caMedio_(b.medio) });
  return { ok: true };
}
function caAnular_(ss, b) {
  const m = nlLeer_(ss, 'Caja').find(r => r.ID === String(b.id || '')); if (!m) return { ok: false, error: 'No encontré ese movimiento.' };
  if (/anul/i.test(m.Estado || '')) return { ok: true };
  nlActualizar_(ss, 'Caja', 'ID', { ID: m.ID, Estado: 'Anulado' }, false);
  if (m.Tipo === 'Buffet') String(m.Concepto || '').split(', ').forEach(x => {
    const k = x.match(/^(\d+) × (.+)$/); if (!k) return;
    const P = nlLeer_(ss, 'Buffet').find(r => String(r.Producto).trim() === k[2]);
    if (P && String(P.Stock).trim() !== '') nlActualizar_(ss, 'Buffet', 'Producto', { Producto: P.Producto, Stock: tuNum_(P.Stock) + +k[1] }, false);
  });
  return { ok: true };
}
function caResumenTxt_(D, C) {
  const t = C.tot, cobrados = C.turnos.filter(x => x.cobrado > 0).length;
  const medios = Object.keys(t.medios).map(m => m + ' ' + tuPlata_(t.medios[m])).join(' · ');
  return ['Caja del ' + C.label + ' · ' + (D.cfg.nombre_local || ''),
    'Canchas: ' + tuPlata_(t.cancha) + ' (' + cobrados + ' de ' + C.turnos.length + ' turnos cobrados)',
    'Buffet: ' + tuPlata_(t.buffet),
    'Gastos: -' + tuPlata_(t.gastos),
    'Total del día: ' + tuPlata_(t.neto),
    medios ? 'Por medio: ' + medios : '',
    t.pendiente ? 'Falta cobrar: ' + tuPlata_(t.pendiente) : 'No quedó nada sin cobrar.'].filter(Boolean).join('\n');
}
function caCerrar_(ss, D, L, b) {
  const iso = caIsoDe_(b), C = caCaja_(ss, D, iso), txt = caResumenTxt_(D, C);
  if (!C.cerrada) caMov_(ss, L, { Fecha: caDdmmyyyy_(iso), Tipo: 'Cierre', Concepto: 'Cierre de caja', Monto: C.tot.neto, Medio: '', Notas: txt.slice(0, 480) });
  nlAvisar_(L, 'caja_cerrada', { fecha: C.label, texto: txt, neto: C.tot.neto });
  const tel = tuWa_(D.cfg.telefono_encargado || D.cfg.whatsapp_local);
  return { ok: true, texto: txt, wa: tel ? 'https://wa.me/' + tel + '?text=' + encodeURIComponent(txt) : '' };
}

// ── Router (desde tuManejar_) ──
function caManejar_(q, b, T, ss, D, L, lock) {
  if (!D.cancha) return null;
  const acc = String(b.accion || '');
  if (acc === 'panel_agenda') {
    try { if (!ss.getSheetByName('Fijos') || !ss.getSheetByName('Caja')) lock(() => caMigrar_(ss)); lock(() => caGenerarFijos_(ss, D, L, false)); } catch (e) { console.log('ca agenda: ' + e); }
    return null; // sigue la agenda de siempre
  }
  if (!/^panel_ca_/.test(acc)) return null;
  const r = f => ({ resp: f() });
  if (acc === 'panel_ca_fijos') return r(() => ({ ok: true, fijos: caFijos_(ss, true).map(f => ({ id: f.id, cancha: f.cancha, u: f.u, dia: TU_DIAS[f.u], hora: tuHora_(f.a), dur: f.dur, servicio: f.servicio,
    nombre: f.nombre, wa: f.wa, precio: f.precio, desde: f.desde, hasta: f.hasta, activo: f.activo })) }));
  if (acc === 'panel_ca_fijo_guardar') return r(() => lock(() => caFijoGuardar_(ss, D, L, b)));
  if (acc === 'panel_ca_fijo_baja') return r(() => lock(() => caFijoBaja_(ss, b)));
  if (acc === 'panel_ca_caja') return r(() => caCaja_(ss, D, caIsoDe_(b)));
  if (acc === 'panel_ca_cobrar') return r(() => lock(() => caCobrar_(ss, D, L, b)));
  if (acc === 'panel_ca_venta') return r(() => lock(() => caVenta_(ss, D, L, b)));
  if (acc === 'panel_ca_gasto') return r(() => lock(() => caGasto_(ss, D, L, b)));
  if (acc === 'panel_ca_anular') return r(() => lock(() => caAnular_(ss, b)));
  if (acc === 'panel_ca_cerrar') return r(() => lock(() => caCerrar_(ss, D, L, b)));
  if (acc === 'panel_ca_deporte') return r(() => lock(() => {
    const c = String(b.cancha || ''), dep = String(b.deporte || '').trim().slice(0, 40);
    if (!D.profes.some(p => p.nombre === c)) return { ok: false, error: 'No encontré esa cancha.' };
    if (nlEncabezados_(ss.getSheetByName('Profesionales')).indexOf('Deporte') < 0) caMigrar_(ss);
    nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: c, Deporte: dep }, false);
    return { ok: true };
  }));
  return { resp: { ok: false, error: 'Acción desconocida.' } };
}

// ── Página: elegir deporte primero (se agrega al final del script de la página) ──
function caDatosPagina_(D) {
  const deps = [], serv = {}, precios = {};
  D.servicios.filter(s => s.online).forEach(s => {
    const dep = s.dep || 'Otros'; serv[s.nombre] = dep;
    if (s.pn || s.pf) precios[s.nombre] = { pn: s.pn, pf: s.pf };
    let g = deps.find(x => x.n === dep); if (!g) { g = { n: dep, canchas: {}, desde: 0 }; deps.push(g); }
    s.profes.forEach(p => { g.canchas[p] = 1; });
    if (s.precio && (!g.desde || s.precio < g.desde)) g.desde = s.precio;
  });
  return { deps: deps.map(g => ({ n: g.n, canchas: Object.keys(g.canchas).length, desde: g.desde })), serv, precios, noche: tuHora_(caHoraNoche_(D.cfg)) };
}
function caPaginaJs_(D) {
  return 'var CA=' + tuJ_(caDatosPagina_(D)) + ';(' + caClientePagina_.toString() + ')();';
}
// Corre en el navegador (no en Apps Script).
function caClientePagina_() {
  var TODOS = D.servicios.slice(), p0 = pintar;
  function renumerar(f) { f.querySelectorAll('.paso').forEach(function (x) { var m = x.textContent.match(/^(\d) · (.*)$/); if (m) x.textContent = (+m[1] + 1) + ' · ' + (m[2] === 'Servicio' ? 'Turno' : m[2]); }); }
  function extras() {
    var f = $('#flujo');
    var el = document.createElement('div'); el.className = 'elegido';
    el.innerHTML = '<span>Deporte: <b>' + esc(E.dep) + '</b></span><button>Cambiar</button>';
    el.querySelector('button').onclick = function () { E.dep = null; E.serv = null; E.prof = null; E.dias = null; E.dia = null; E.hora = null; pintar(); };
    f.insertBefore(el, f.firstChild);
    renumerar(f); precios(f);
  }
  function precios(f) {
    if (E.dia && E.serv) f.querySelectorAll('[data-h]').forEach(function (b) { var s = E.dia.slots[+b.dataset.h]; if (s && s.pr && s.pr !== E.serv.precio) b.innerHTML = s.h + '<small style="display:block;font-size:10.5px;font-weight:500;opacity:.8">' + plata(s.pr) + '</small>'; });
    f.querySelectorAll('.resumen div').forEach(function (d) {
      var sp = d.querySelector('span'); if (!sp) return;
      if (sp.textContent === 'Con') sp.textContent = 'Cancha';
      if (sp.textContent === 'Precio' && E.hora && E.hora.pr) d.querySelector('b').textContent = plata(E.hora.pr);
    });
    f.querySelectorAll('.elegido span').forEach(function (s) { if (/^Con /.test(s.textContent)) s.innerHTML = s.innerHTML.replace(/^Con /, 'Cancha: '); });
  }
  pintar = function () {
    var f = $('#flujo');
    if (CA.deps.length < 2 || E.espera || E.cambio) { D.servicios = TODOS; p0(); precios(f); return; }
    if (E.serv && !E.dep) E.dep = CA.serv[E.serv.nombre] || null;
    if (!E.dep) {
      D.servicios = TODOS; E.inicio = true;
      f.innerHTML = '<div class="paso">1 · Deporte</div>' + CA.deps.map(function (d, i) {
        return '<button class="op" data-dep="' + i + '"><span><b>' + esc(d.n) + '</b><small>' + d.canchas + ' cancha' + (d.canchas === 1 ? '' : 's') + '</small></span><span class="pr">' + (d.desde ? 'desde ' + plata(d.desde) : '') + '</span></button>';
      }).join('');
      f.querySelectorAll('[data-dep]').forEach(function (b) { b.onclick = function () { E.dep = CA.deps[+b.dataset.dep].n; pintar(); }; });
      return;
    }
    D.servicios = TODOS.filter(function (s) { return CA.serv[s.nombre] === E.dep; });
    if (!E.serv && D.servicios.length === 1) { E.serv = D.servicios[0]; E.prof = E.serv.profes.length === 1 ? E.serv.profes[0] : null; E.dias = null; p0(); extras(); if (E.prof !== null) cargar(); return; }
    p0(); extras();
  };
  // Lista de precios: suma noche y finde
  var ls = $('#lista-serv');
  if (ls) ls.querySelectorAll('.op').forEach(function (o) {
    var n = o.querySelector('b'), p = n && CA.precios[n.textContent]; if (!p) return;
    var t = []; if (p.pn) t.push('Desde las ' + CA.noche + ': ' + plata(p.pn)); if (p.pf) t.push('Sáb. y dom.: ' + plata(p.pf));
    var sm = o.querySelector('small'); if (sm) sm.innerHTML += '<br>' + esc(t.join(' · '));
  });
  addEventListener('hashchange', function () { if (location.hash === '#listo') document.querySelectorAll('#ok-res span').forEach(function (s) { if (s.textContent === 'Con') s.textContent = 'Cancha'; }); });
}

// ── Panel: Grilla, Fijos y Caja (se agrega antes de </body>) ──
function caPanelUi_(D, L, k) {
  const datos = { canchas: D.profes.map(p => ({ n: p.nombre, dep: p.dep || '' })), deportes: CA_DEPORTES, medios: CA_MEDIOS, dias: TU_DIAS,
    paso: (function (p) { return 60 % p === 0 ? p : 30; })(typeof tuPaso_ === 'function' ? tuPaso_(D.cfg) : 30), // filas de la grilla (con 90 min o 2 h se dibuja cada 30)
    servicios: D.servicios.map(s => ({ n: s.nombre, dur: s.dur, profes: s.profes, precio: s.precio, dep: s.dep || '' })) };
  const css = `<style>
.ca-sec{max-width:1100px}.ca-sec h2{font-size:15px;margin:4px 0 6px}.ca-sec p.ay{font-size:13px;color:var(--mut);margin-bottom:10px}
.ca-grid{overflow:auto;border:1px solid var(--line);border-radius:12px;background:var(--card);max-height:72vh}
.ca-grid table{border-collapse:separate;border-spacing:0;width:100%;min-width:520px;font-size:12.5px;table-layout:fixed}.ca-grid th:first-child{width:56px}
.ca-grid th{position:sticky;top:0;background:#FBF8F4;z-index:2;padding:8px 6px;border-bottom:1px solid var(--line);font-size:12px;text-align:left}.ca-grid th small{display:block;font-weight:500;color:var(--mut)}
.ca-grid td{border-bottom:1px solid #EEE9E2;border-left:1px solid #EEE9E2;height:30px;padding:2px;vertical-align:top}
.ca-grid td.h{position:sticky;left:0;background:#FBF8F4;z-index:1;font-weight:600;color:var(--mut);width:56px;border-left:0;padding:4px 6px}
.ca-grid td.cerr{background:repeating-linear-gradient(135deg,#F5F2EE 0 6px,#EFEBE6 6px 12px)}.ca-grid td.bl{background:#ECE8E3}
.ca-grid button.lib{width:100%;height:100%;min-height:26px;border-radius:7px;color:#DDD6CC;font-size:15px}.ca-grid button.lib:hover{background:var(--acc2);color:var(--acc)}
.ca-t{display:block;width:100%;height:100%;text-align:left;border-radius:8px;padding:5px 7px;background:#DCE8F7;color:#1D3F6B;font-size:12px;line-height:1.25;overflow:hidden}
.ca-t b{display:block;font-size:12.5px}.ca-t.Llegó{background:#DDEFD8;color:#245A2E}.ca-t.No{background:#F8D9D4;color:#83261B}.ca-t.Seña{background:#FBEBC8;color:#6E4700}.ca-t.fijo{box-shadow:inset 3px 0 0 var(--acc)}
.ca-ley{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--mut);margin:8px 0}.ca-ley i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.ca-dep{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:6px}.ca-dep b{min-width:110px}.ca-dep select{width:auto;padding:8px 10px}
.ca-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:12px}.ca-kp div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.ca-kp small{display:block;font-size:12px;color:var(--mut)}.ca-kp b{font-size:19px}
.ca-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;align-items:start}
.ca-fila{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:6px;font-size:13.5px}
.ca-fila .q{flex:1;min-width:150px}.ca-fila .q small{display:block;color:var(--mut);font-size:12px}.ca-fila button,.ca-fila a{font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:#fff}
.ca-fila .si{background:var(--ink);color:#fff;border-color:var(--ink)}.ca-fila.anul{opacity:.45;text-decoration:line-through}
.ca-prod{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px;margin-bottom:8px}.ca-prod button{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px;text-align:left;font-size:13px}.ca-prod button small{display:block;color:var(--mut);font-size:11.5px}.ca-prod button[disabled]{opacity:.4}
.ca-tk{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px;font-size:13.5px}
.ca-med{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.ca-med button{font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:99px;border:1px solid var(--line);background:#fff}.ca-med button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.ca-modal{position:fixed;inset:0;background:rgba(20,32,26,.45);display:none;align-items:flex-end;justify-content:center;z-index:30}.ca-modal.on{display:flex}
.ca-caja{background:var(--bg);width:100%;max-width:480px;border-radius:18px 18px 0 0;padding:18px 16px 24px;max-height:92vh;overflow:auto}@media(min-width:700px){.ca-modal{align-items:center}.ca-caja{border-radius:18px}}
.ca-caja h3{font-size:18px;margin-bottom:12px}.ca-res{white-space:pre-line;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;font-size:14px;margin-bottom:10px}
</style>`;
  const html = `<div class="ca-modal" id="ca-m"><div class="ca-caja" id="ca-mc"></div></div>`;
  return css + html + '<script>var CA=' + tuJ_(datos) + ';(' + caClientePanel_.toString() + ')();</script>';
}
// Corre en el navegador del panel (no en Apps Script). Usa D, A, dia, $, esc, plata, api, cargar y pintar del panel.
function caClientePanel_() {
  var vis = null, CJ = null, TK = {}, MED = 'Efectivo';
  var main = document.querySelector('main'), tabs = document.querySelector('.tabs');
  ['grilla', 'fijos', 'caja'].forEach(function (id) { var d = document.createElement('div'); d.id = 'ca-' + id; d.className = 'ca-sec'; d.style.display = 'none'; main.appendChild(d); });
  var ag = tabs.querySelector('[data-tab="agenda"]');
  [['caja', 'Caja'], ['fijos', 'Fijos'], ['grilla', 'Grilla']].forEach(function (x) {
    var b = document.createElement('button'); b.dataset.ca = x[0]; b.textContent = x[1]; ag.parentNode.insertBefore(b, ag.nextSibling);
    b.onclick = function () { mostrar(x[0]); };
  });
  // Después de que cargan los otros agregados del panel: sus pestañas también esconden las nuestras, y la "Caja" general
  // se oculta porque en canchas la reemplaza esta (canchas + buffet + gastos).
  setTimeout(function () {
    tabs.querySelectorAll('button:not([data-ca])').forEach(function (b) {
      if (b.textContent.trim() === 'Caja') { b.style.display = 'none'; return; }
      b.addEventListener('click', function () { vis = null; ['grilla', 'fijos', 'caja'].forEach(function (id) { $('#ca-' + id).style.display = 'none'; }); tabs.querySelectorAll('[data-ca]').forEach(function (x) { x.classList.remove('on'); }); });
    });
  }, 0);
  function mostrar(id) {
    vis = id;
    tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.dataset.ca === id); });
    Array.prototype.forEach.call(main.children, function (c) { c.style.display = c.id === 'ca-' + id ? '' : 'none'; });
    if (id === 'grilla') grilla(); if (id === 'fijos') fijos(); if (id === 'caja') caja();
  }
  var p0 = pintar;
  pintar = function () { p0(); if (vis === 'grilla') grilla(); if (vis === 'caja') caja(); };
  function hm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function mn(h) { var p = String(h || '').split(':'); return +p[0] * 60 + (+p[1] || 0); }
  function modal(h) { $('#ca-mc').innerHTML = h; $('#ca-m').classList.add('on'); $('#ca-mc').querySelectorAll('[data-cerrar]').forEach(function (b) { b.onclick = cerrar; }); }
  function cerrar() { $('#ca-m').classList.remove('on'); }
  $('#ca-m').onclick = function (e) { if (e.target.id === 'ca-m') cerrar(); };
  function medios(sel) { return '<div class="ca-med">' + CA.medios.map(function (m) { return '<button data-med="' + esc(m) + '"' + (m === sel ? ' class="on"' : '') + '>' + esc(m) + '</button>'; }).join('') + '</div>'; }
  function bindMed(c, fn) { c.querySelectorAll('[data-med]').forEach(function (b) { b.onclick = function () { c.querySelectorAll('[data-med]').forEach(function (x) { x.classList.toggle('on', x === b); }); fn(b.dataset.med); }; }); }

  // ── Grilla ──
  function grilla() {
    var c = $('#ca-grilla'); if (!A) { c.innerHTML = '<div class="libre">Cargando…</div>'; return; }
    var paso = CA.paso, ini = 24 * 60, fin = 0, rg = {};
    A.profes.forEach(function (p) { rg[p.nombre] = []; String(p.horario || '').replace(/(\d\d):(\d\d)–(\d\d):(\d\d)/g, function (_, a, b, x, y) { var s = +a * 60 + +b, e = +x * 60 + +y; rg[p.nombre].push([s, e]); ini = Math.min(ini, s); fin = Math.max(fin, e); }); });
    A.turnos.forEach(function (t) { if (t.estado === 'Cancelado') return; var s = mn(t.hora); ini = Math.min(ini, s); fin = Math.max(fin, s + t.dur); });
    if (fin <= ini) { ini = 8 * 60; fin = 23 * 60; }
    ini = Math.floor(ini / paso) * paso;
    var filas = []; for (var t = ini; t < fin; t += paso) filas.push(t);
    var tapado = {}, celdas = {};
    A.profes.forEach(function (p) {
      A.turnos.filter(function (x) { return x.profesional === p.nombre && x.estado !== 'Cancelado'; }).forEach(function (x) {
        var s = mn(x.hora), r0 = Math.floor((s - ini) / paso), n = Math.max(1, Math.ceil((s + x.dur - (ini + r0 * paso)) / paso));
        if (tapado[p.nombre + '|' + r0]) return;
        celdas[p.nombre + '|' + r0] = { t: x, n: n }; for (var i = 1; i < n; i++) tapado[p.nombre + '|' + (r0 + i)] = 1;
      });
    });
    var dep = {}; CA.canchas.forEach(function (x) { dep[x.n] = x.dep; });
    var h = '<div class="ca-ley"><span><i style="background:#DCE8F7"></i>Reservada</span><span><i style="background:#DDEFD8"></i>Llegó</span><span><i style="background:#FBEBC8"></i>Seña pendiente</span><span><i style="background:#DCE8F7;box-shadow:inset 3px 0 0 var(--acc)"></i>Turno fijo</span><span>Tocá un hueco libre para cargar un turno.</span></div>';
    h += '<div class="ca-grid"><table><thead><tr><th></th>' + A.profes.map(function (p) { return '<th>' + esc(p.nombre) + '<small>' + esc(dep[p.nombre] || '') + '</small></th>'; }).join('') + '</tr></thead><tbody>';
    filas.forEach(function (t, r) {
      h += '<tr><td class="h">' + (t % 60 === 0 || paso >= 60 ? hm(t) : '<span style="opacity:.55">' + hm(t) + '</span>') + '</td>';
      A.profes.forEach(function (p) {
        var k = p.nombre + '|' + r; if (tapado[k]) return;
        var C = celdas[k];
        if (C) { var x = C.t, e = String(x.estado || '').split(' ')[0]; h += '<td rowspan="' + C.n + '"><button class="ca-t ' + esc(e) + (/^F-/.test(x.id) ? ' fijo' : '') + '" data-tid="' + esc(x.id) + '"><b>' + esc(x.nombre || 'Sin nombre') + '</b>' + x.hora + ' · ' + esc(x.servicio) + (x.precio ? '<br>' + plata(x.precio) : '') + '</button></td>'; return; }
        var bl = A.bloqueos.some(function (b) { return (b.p === 'Todos' || b.p === p.nombre) && (!b.desde || (t >= mn(b.desde) && t < mn(b.hasta || '24:00'))); });
        var ab = rg[p.nombre].some(function (x) { return t >= x[0] && t < x[1]; });
        h += bl ? '<td class="bl"></td>' : !ab ? '<td class="cerr"></td>' : '<td><button class="lib" data-c="' + esc(p.nombre) + '" data-h="' + hm(t) + '" aria-label="Cargar turno ' + hm(t) + '">+</button></td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<h2 style="margin-top:20px">Deporte de cada cancha</h2><p class="ay">Cuando alguien reserva elige primero el deporte y ve solo esas canchas.</p>' + CA.canchas.map(function (x, i) {
      return '<div class="ca-dep"><b>' + esc(x.n) + '</b><select data-dep="' + i + '"><option value="">Sin definir</option>' + CA.deportes.map(function (d) { return '<option' + (d === x.dep ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('') +
        (x.dep && CA.deportes.indexOf(x.dep) < 0 ? '<option selected>' + esc(x.dep) + '</option>' : '') + '</select><small id="ca-dok' + i + '" style="color:var(--mut)"></small></div>';
    }).join('');
    c.innerHTML = h;
    c.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { nuevo(b.dataset.c, b.dataset.h); }; });
    c.querySelectorAll('[data-tid]').forEach(function (b) { b.onclick = function () { accionesTurno(b.dataset.tid); }; });
    c.querySelectorAll('[data-dep]').forEach(function (s) { s.onchange = function () { var x = CA.canchas[+s.dataset.dep], o = $('#ca-dok' + s.dataset.dep); o.textContent = 'Guardando…'; api({ accion: 'panel_ca_deporte', cancha: x.n, deporte: s.value }).then(function (r) { o.textContent = r.ok ? 'Guardado' : r.error; if (r.ok) x.dep = s.value; }).catch(function () { o.textContent = 'Sin conexión'; }); }; });
  }
  function nuevo(cancha, hora) {
    $('#b-nuevo').click();
    var s = A.servicios.filter(function (x) { return x.profes.indexOf(cancha) >= 0; })[0];
    if (s) { $('#n-serv').value = s.nombre; if (typeof profesDe === 'function') profesDe(); }
    $('#n-prof').value = cancha; $('#n-hora').value = hora;
  }
  function accionesTurno(id) {
    var t = A.turnos.filter(function (x) { return x.id === id; })[0]; if (!t) return;
    var est = t.estado || 'Confirmado', b = '';
    if (est === 'Seña pendiente') b += '<button class="btn" data-e="Confirmado">Seña recibida</button>';
    if (est === 'Confirmado') b += '<button class="btn" data-e="Llegó">Llegó</button><div style="height:8px"></div><button class="btn sec" data-e="No vino">No vino</button>';
    if (est === 'Llegó' || est === 'No vino') b += '<button class="btn sec" data-e="Confirmado">Deshacer</button>';
    modal('<h3>' + esc(t.nombre || 'Turno') + '</h3><div class="ca-res">' + esc(t.hora + ' · ' + t.profesional + '\n' + t.servicio + (t.precio ? ' · ' + plata(t.precio) : '') + '\nEstado: ' + est + (/^F-/.test(t.id) ? '\nTurno fijo semanal' : '') + (t.notas ? '\n' + t.notas : '')) + '</div>' + b +
      '<div style="height:8px"></div><button class="btn sec" id="ca-ir-caja">Cobrar en caja</button>' + (t.wa ? '<div style="height:8px"></div><a class="btn sec" target="_blank" rel="noopener" href="https://wa.me/' + esc(t.wa) + '">WhatsApp</a>' : '') +
      (est !== 'Cancelado' ? '<div style="height:8px"></div><button class="btn sec" data-e="Cancelado" style="color:var(--bad)">' + (/^F-/.test(t.id) ? 'Cancelar solo esta semana' : 'Cancelar turno') + '</button>' : '') +
      '<div class="pie"><button class="btn sec" data-cerrar>Cerrar</button></div>');
    $('#ca-mc').querySelectorAll('[data-e]').forEach(function (x) { x.onclick = function () { x.disabled = true; api({ accion: 'panel_estado', id: t.id, estado: x.dataset.e }).then(function () { cerrar(); cargar(); }); }; });
    $('#ca-ir-caja').onclick = function () { cerrar(); mostrar('caja'); };
  }

  // ── Fijos ──
  var FJ = null;
  function fijos() {
    var c = $('#ca-fijos');
    c.innerHTML = '<h2>Turnos fijos</h2><p class="ay">La misma cancha, el mismo día y horario todas las semanas. Ocupan el horario solos y aparecen en la agenda. Si una semana no vienen, cancelá ese día desde la grilla.</p><div class="acciones" style="justify-content:flex-start"><button class="btn" id="ca-fj-nuevo">+ Nuevo turno fijo</button></div><div id="ca-fj-l"><div class="libre">Cargando…</div></div>';
    $('#ca-fj-nuevo').onclick = function () { formFijo(null); };
    api({ accion: 'panel_ca_fijos' }).then(function (r) {
      if (!r.ok) { $('#ca-fj-l').innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; }
      FJ = r.fijos; var act = FJ.filter(function (f) { return f.activo; }).sort(function (a, b) { return a.u - b.u || (a.hora < b.hora ? -1 : 1); }), h = '';
      if (!act.length) h = '<div class="libre">Todavía no hay turnos fijos.</div>';
      var dAnt = 0;
      act.forEach(function (f) {
        if (f.u !== dAnt) { h += '<div class="cat" style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin:12px 0 6px;font-weight:700">' + esc(f.dia) + '</div>'; dAnt = f.u; }
        h += '<div class="ca-fila"><div class="q"><b>' + f.hora + ' · ' + esc(f.cancha) + '</b><small>' + esc(f.nombre) + ' · ' + esc(f.servicio) + (f.precio ? ' · ' + plata(f.precio) : '') + (f.hasta ? ' · hasta ' + f.hasta.split('-').reverse().join('/') : '') + '</small></div>' +
          (f.wa ? '<a href="https://wa.me/' + esc(f.wa) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + '<button data-ed="' + esc(f.id) + '">Editar</button><button data-baja="' + esc(f.id) + '">Dar de baja</button></div>';
      });
      $('#ca-fj-l').innerHTML = h;
      $('#ca-fj-l').querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { formFijo(FJ.filter(function (f) { return f.id === b.dataset.ed; })[0]); }; });
      $('#ca-fj-l').querySelectorAll('[data-baja]').forEach(function (b) { b.onclick = function () {
        if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = 'Sí, dar de baja'; b.style.color = 'var(--bad)'; return; }
        b.disabled = true; api({ accion: 'panel_ca_fijo_baja', id: b.dataset.baja }).then(function () { fijos(); cargar(); });
      }; });
    }).catch(function () { $('#ca-fj-l').innerHTML = '<div class="err">Sin conexión.</div>'; });
  }
  function formFijo(f) {
    f = f || {};
    var op = function (l, v) { return l.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); };
    modal('<h3>' + (f.id ? 'Editar turno fijo' : 'Nuevo turno fijo') + '</h3>' +
      '<div class="campo"><span>Cancha</span><select id="fj-c">' + op(CA.canchas.map(function (x) { return x.n; }), f.cancha) + '</select></div>' +
      '<div class="campo"><span>Qué se juega</span><select id="fj-s"></select></div>' +
      '<div class="dos"><div class="campo"><span>Día</span><select id="fj-d">' + CA.dias.slice(1).map(function (d, i) { return '<option value="' + (i + 1) + '"' + (f.u === i + 1 ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select></div><div class="campo"><span>Hora</span><input type="time" id="fj-h" step="900" value="' + esc(f.hora || '') + '"></div></div>' +
      '<div class="campo"><span>A nombre de</span><input id="fj-n" maxlength="60" value="' + esc(f.nombre || '') + '"></div>' +
      '<div class="campo"><span>WhatsApp (opcional)</span><input id="fj-w" inputmode="tel" value="' + esc(f.wa || '') + '"></div>' +
      '<div class="campo"><span>Precio por turno (vacío = el de la lista)</span><input id="fj-p" inputmode="numeric" value="' + (f.precio || '') + '"></div>' +
      '<div class="dos"><div class="campo"><span>Empieza</span><input type="date" id="fj-de" value="' + esc(f.desde || dia || '') + '"></div><div class="campo"><span>Termina (opcional)</span><input type="date" id="fj-ha" value="' + esc(f.hasta || '') + '"></div></div>' +
      '<div class="err" id="fj-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="fj-ok">Guardar</button></div>');
    var serv = function () { var c = $('#fj-c').value; $('#fj-s').innerHTML = op(CA.servicios.filter(function (s) { return s.profes.indexOf(c) >= 0; }).map(function (s) { return s.n; }), f.servicio); };
    $('#fj-c').onchange = serv; serv();
    $('#fj-ok').onclick = function () {
      var b = this, wa = $('#fj-w').value.replace(/\D/g, ''); if (wa.length === 10) wa = '549' + wa; b.disabled = true; $('#fj-err').textContent = '';
      api({ accion: 'panel_ca_fijo_guardar', id: f.id || '', cancha: $('#fj-c').value, servicio: $('#fj-s').value, dia: $('#fj-d').value, hora: $('#fj-h').value, nombre: $('#fj-n').value, whatsapp: wa, precio: $('#fj-p').value, desde: $('#fj-de').value, hasta: $('#fj-ha').value })
        .then(function (r) {
          b.disabled = false; if (!r.ok) { $('#fj-err').textContent = r.error; return; }
          if (r.choques && r.choques.length) { modal('<h3>Turno fijo guardado</h3><div class="ca-res">Ojo: estos días ya había otra reserva y no se pasaron a la agenda:\n' + esc(r.choques.join('\n')) + '</div><div class="pie"><button class="btn" data-cerrar>Entendido</button></div>'); } else cerrar();
          fijos(); cargar();
        }).catch(function () { b.disabled = false; $('#fj-err').textContent = 'Sin conexión.'; });
    };
  }

  // ── Caja ──
  function caja() {
    var c = $('#ca-caja'); if (!CJ || CJ.iso !== dia) c.innerHTML = '<div class="libre">Cargando la caja…</div>';
    api({ accion: 'panel_ca_caja', fecha: dia || '' }).then(function (r) { if (!r.ok) { c.innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; } CJ = r; pintarCaja(); })
      .catch(function () { c.innerHTML = '<div class="err">Sin conexión.</div>'; });
  }
  function pintarCaja() {
    var c = $('#ca-caja'), t = CJ.tot, h = '<div id="ca-mpbar"></div>';
    h += '<div class="ca-kp"><div><small>Canchas</small><b>' + plata(t.cancha) + '</b></div><div><small>Buffet</small><b>' + plata(t.buffet) + '</b></div><div><small>Gastos</small><b>-' + plata(t.gastos) + '</b></div><div><small>Total del día</small><b>' + plata(t.neto) + '</b></div><div><small>Falta cobrar</small><b>' + plata(t.pendiente) + '</b></div></div>';
    var md = Object.keys(t.medios); if (md.length) h += '<div class="stats">' + md.map(function (m) { return '<span>' + esc(m) + ': ' + plata(t.medios[m]) + '</span>'; }).join('') + '</div>';
    h += '<div class="ca-cols"><div><h2>Turnos de ' + esc(CJ.label) + '</h2>';
    h += CJ.turnos.length ? CJ.turnos.map(function (x) {
      var ok = x.precio && x.cobrado >= x.precio;
      return '<div class="ca-fila"><div class="q"><b>' + x.hora + ' · ' + esc(x.cancha) + '</b><small>' + esc(x.nombre || '') + ' · ' + (x.precio ? plata(x.precio) : 'sin precio') + (x.cobrado ? ' · cobrado ' + plata(x.cobrado) : '') + '</small></div>' +
        (ok ? '<span class="chip Llegó">Cobrado</span>' : '<button class="si" data-cob="' + esc(x.id) + '">Cobrar</button>') + '</div>';
    }).join('') : '<div class="libre">No hay turnos este día.</div>';
    h += '</div><div><h2>Buffet</h2>';
    if (CJ.buffet.length) {
      h += '<div class="ca-prod">' + CJ.buffet.map(function (p, i) { var sin = p.stock !== null && p.stock - (TK[p.p] || 0) <= 0; return '<button data-pr="' + i + '"' + (sin ? ' disabled' : '') + '><b>' + esc(p.p) + '</b><small>' + plata(p.precio) + (p.stock !== null ? ' · quedan ' + Math.max(0, p.stock - (TK[p.p] || 0)) : '') + '</small></button>'; }).join('') + '</div>';
      var its = Object.keys(TK).filter(function (k) { return TK[k] > 0; }), tot = 0;
      its.forEach(function (k) { var p = CJ.buffet.filter(function (x) { return x.p === k; })[0]; tot += (p ? p.precio : 0) * TK[k]; });
      if (its.length) h += '<div class="ca-tk">' + its.map(function (k) { return TK[k] + ' × ' + esc(k); }).join('<br>') + '<div style="display:flex;justify-content:space-between;margin-top:6px"><b>Total ' + plata(tot) + '</b><button class="mini" id="ca-tk-x">Vaciar</button></div>' + medios(MED) + '<button class="btn" id="ca-tk-ok">Cobrar venta</button>' + (window.NLMP ? '<button class="mp-btn" id="ca-tk-mp">Cobrar con Mercado Pago</button>' : '') + '</div>';
    } else h += '<div class="libre">Cargá los productos en la pestaña Buffet de la planilla (producto, precio y stock).</div>';
    h += '<h2 style="margin-top:14px">Gasto</h2><div class="ca-tk"><div class="dos"><input id="ca-g-c" maxlength="120" placeholder="Ej.: hielo, limpieza"><input id="ca-g-m" inputmode="numeric" placeholder="Monto"></div>' + medios(MED) + '<button class="btn sec" id="ca-g-ok">Anotar gasto</button><div class="err" id="ca-g-err"></div></div>';
    h += '</div></div>';
    h += '<h2 style="margin-top:16px">Movimientos</h2>' + (CJ.movs.length ? CJ.movs.map(function (m) {
      return '<div class="ca-fila' + (m.anulado ? ' anul' : '') + '"><div class="q"><b>' + (m.tipo === 'Gasto' ? '-' : '') + plata(m.monto) + ' · ' + esc(m.tipo) + '</b><small>' + esc(m.hora) + ' · ' + esc(m.concepto) + ' · ' + esc(m.medio) + '</small></div>' + (m.anulado ? '' : '<button data-an="' + esc(m.id) + '">Anular</button>') + '</div>';
    }).join('') : '<div class="libre">Todavía no hay movimientos.</div>');
    h += '<div class="acciones" style="margin-top:14px;justify-content:flex-start"><button class="btn" id="ca-cerrar">' + (CJ.cerrada ? 'Ver resumen del día' : 'Cerrar caja') + '</button></div>';
    c.innerHTML = h;
    c.querySelectorAll('[data-cob]').forEach(function (b) { b.onclick = function () { cobrar(CJ.turnos.filter(function (x) { return x.id === b.dataset.cob; })[0]); }; });
    c.querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () { var p = CJ.buffet[+b.dataset.pr]; TK[p.p] = (TK[p.p] || 0) + 1; pintarCaja(); }; });
    c.querySelectorAll('.ca-tk').forEach(function (x) { bindMed(x, function (m) { MED = m; }); });
    if ($('#ca-tk-x')) $('#ca-tk-x').onclick = function () { TK = {}; pintarCaja(); };
    if (window.NLMP) NLMP.barra($('#ca-mpbar'));
    if ($('#ca-tk-mp')) $('#ca-tk-mp').onclick = function () {
      var its = Object.keys(TK).filter(function (k) { return TK[k] > 0; }).map(function (k) { return { p: k, n: TK[k] }; });
      NLMP.cobrar({ titulo: its.map(function (x) { return x.n + ' × ' + x.p; }).join(', '), datos: { items: its } }, function () { TK = {}; caja(); });
    };
    if ($('#ca-tk-ok')) $('#ca-tk-ok').onclick = function () {
      var b = this; b.disabled = true;
      api({ accion: 'panel_ca_venta', fecha: dia, medio: MED, items: Object.keys(TK).filter(function (k) { return TK[k] > 0; }).map(function (k) { return { p: k, n: TK[k] }; }) })
        .then(function (r) { if (!r.ok) { b.disabled = false; b.textContent = r.error || 'No se pudo cobrar'; return; } TK = {}; caja(); }).catch(function () { b.disabled = false; });
    };
    $('#ca-g-ok').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_ca_gasto', fecha: dia, concepto: $('#ca-g-c').value, monto: $('#ca-g-m').value, medio: MED }).then(function (r) { b.disabled = false; if (!r.ok) { $('#ca-g-err').textContent = r.error; return; } caja(); }); };
    c.querySelectorAll('[data-an]').forEach(function (b) { b.onclick = function () { if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = 'Sí, anular'; return; } b.disabled = true; api({ accion: 'panel_ca_anular', id: b.dataset.an }).then(caja); }; });
    $('#ca-cerrar').onclick = function () {
      var b = this; b.disabled = true;
      api({ accion: 'panel_ca_cerrar', fecha: dia }).then(function (r) {
        b.disabled = false; if (!r.ok) return;
        modal('<h3>Resumen del día</h3><div class="ca-res">' + esc(r.texto) + '</div>' + (r.wa ? '<a class="btn" target="_blank" rel="noopener" href="' + esc(r.wa) + '">Mandar por WhatsApp</a><div style="height:8px"></div>' : '') + '<button class="btn sec" data-cerrar>Cerrar</button>');
        caja();
      });
    };
  }
  function cobrar(x) {
    var m = MED;
    modal('<h3>Cobrar ' + esc(x.hora + ' · ' + x.cancha) + '</h3><div class="ca-res">' + esc((x.nombre || '') + (x.precio ? '\nPrecio: ' + plata(x.precio) : '') + (x.cobrado ? '\nYa cobrado: ' + plata(x.cobrado) : '')) + '</div>' +
      '<div class="campo"><span>Monto</span><input id="cb-m" inputmode="numeric" value="' + Math.max(0, (x.precio || 0) - (x.cobrado || 0)) + '"></div>' + medios(m) +
      '<div class="err" id="cb-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cb-ok">Cobrar</button></div>' + (window.NLMP ? '<button class="mp-btn" id="cb-mp">Cobrar con Mercado Pago</button>' : ''));
    if ($('#cb-mp')) $('#cb-mp').onclick = function () { var mo = +String($('#cb-m').value || '').replace(/[^0-9]/g, '') || 0; cerrar(); NLMP.cobrar({ titulo: x.hora + ' · ' + x.cancha + (x.nombre ? ' · ' + x.nombre : ''), datos: { turno: x.id, monto: mo } }, function () { caja(); }); };
    bindMed($('#ca-mc'), function (v) { m = v; MED = v; });
    $('#cb-ok').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_ca_cobrar', id: x.id, monto: $('#cb-m').value, medio: m }).then(function (r) { b.disabled = false; if (!r.ok) { $('#cb-err').textContent = r.error; return; } cerrar(); caja(); }); };
  }
  mostrar('grilla');
}

// ── Bot (desde botContextoTurnos_) ──
function caBotContexto_(D, ss) {
  const deps = {}; D.profes.forEach(p => { const d = p.dep || 'Sin deporte definido'; (deps[d] = deps[d] || []).push(p.nombre); });
  const precios = D.servicios.filter(s => s.pn || s.pf).map(s => '- ' + s.nombre + ': ' + (s.pn ? 'desde las ' + tuHora_(caHoraNoche_(D.cfg)) + ' ' + tuPlata_(s.pn) : '') + (s.pn && s.pf ? '; ' : '') + (s.pf ? 'sábados y domingos ' + tuPlata_(s.pf) : ''));
  const lineas = ['\nCANCHAS POR DEPORTE\n' + Object.keys(deps).map(d => '- ' + d + ': ' + deps[d].join(', ')).join('\n'),
    'Si el cliente no dijo qué deporte quiere jugar, preguntale primero (' + Object.keys(deps).filter(d => !/sin deporte/i.test(d)).join(', ') + '). Después ofrecé solo horarios de ese deporte usando su servicio en ver_horarios_libres; nunca ofrezcas una cancha de otro deporte.'];
  if (precios.length) lineas.push('\nPRECIOS SEGÚN EL HORARIO (el precio final lo confirma sacar_turno)\n' + precios.join('\n'));
  lineas.push('\nTURNOS FIJOS: el complejo alquila la misma cancha todas las semanas (mismo día y hora). Si lo piden, tomá el pedido (deporte, día, hora y nombre) y derivalo al encargado; no lo confirmes vos.');
  return lineas.join('\n');
}

// ── Migración (solo locales de canchas) ──
const CA_HOJAS = [
  ['Fijos', 'Turnos fijos', 'La misma cancha todas las semanas. Se cargan desde el panel (pestaña Fijos). Activo = No para darlo de baja.',
    ['Comercio_ID', 'ID', 'Cancha', 'Día', 'Hora', 'Duración (min)', 'Servicio', 'Nombre', 'WhatsApp', 'Precio', 'Desde', 'Hasta', 'Activo', 'Notas'], [110, 90, 110, 90, 70, 90, 170, 160, 130, 90, 95, 95, 70, 200]],
  ['Caja', 'Caja', 'Cobros de canchas, ventas del buffet y gastos. Se carga desde el panel (pestaña Caja).',
    ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Tipo', 'Concepto', 'Cancha', 'Turno_ID', 'Cantidad', 'Monto', 'Medio', 'Estado', 'Notas'], [110, 150, 95, 60, 80, 260, 100, 150, 70, 100, 120, 80, 220]],
  ['Buffet', 'Buffet y kiosco', 'Lo que se vende en el complejo. Stock vacío = no se controla. Activo = No para ocultarlo.',
    ['Producto', 'Categoría', 'Precio', 'Costo', 'Stock', 'Activo'], [200, 120, 100, 100, 80, 70]]
];
function caMigrar_(ss) {
  const out = [];
  out.push.apply(out, tuAgregarCols_(ss, 'Profesionales', ['Deporte'], { Deporte: 120 }));
  out.push.apply(out, tuAgregarCols_(ss, 'Servicios', ['Deporte', 'Precio noche', 'Precio finde'], { Deporte: 120, 'Precio noche': 110, 'Precio finde': 110 }));
  // Deporte de cada cancha deducido de su nombre o especialidad, para que el dueño solo lo revise.
  try { nlLeer_(ss, 'Profesionales').forEach(r => { if (r.Profesional && !String(r.Deporte || '').trim()) { const d = caAdivinar_(r.Especialidad) || caAdivinar_(r.Profesional); if (d) nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: r.Profesional, Deporte: d }, false); } }); } catch (e) { out.push('deporte: ' + e); }
  const ref = ss.getSheetByName('Servicios');
  CA_HOJAS.forEach(([nom, tit, ayuda, cols, anchos]) => {
    if (ss.getSheetByName(nom)) return;
    const sh = ss.insertSheet(nom);
    if (sh.getMaxColumns() > cols.length) sh.deleteColumns(cols.length + 1, sh.getMaxColumns() - cols.length);
    if (sh.getMaxRows() > 204) sh.deleteRows(205, sh.getMaxRows() - 204);
    if (ref) {
      ref.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, cols.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      ref.getRange(4, 2, 1, 1).copyTo(sh.getRange(4, 1, 200, cols.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    }
    sh.getRange(1, 1).setValue(tit); sh.getRange(2, 1).setValue(ayuda); sh.getRange(3, 1, 1, cols.length).setValues([cols]);
    sh.getRange(4, 1, 200, cols.length).clearDataValidations().setNumberFormat('@');
    anchos.forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.setFrozenRows(3); sh.setHiddenGridlines(true);
    const si = cols.indexOf('Activo'); if (si >= 0) sh.getRange(4, si + 1, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Sí', 'No'], true).setAllowInvalid(true).build());
    out.push('hoja ' + nom);
  });
  const cf = ss.getSheetByName('Configuración');
  if (cf && !nlLeer_(ss, 'Configuración').some(r => r.Clave === 'hora_noche')) {
    try { nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'hora_noche', Valor: '18:00' }, true); out.push('hora_noche'); } catch (e) { out.push('hora_noche: ' + e); }
  }
  return out.join(', ');
}
function caMigrarTodo() {
  CacheService.getScriptCache().remove('tu_locales');
  const L = tuLocales_();
  Object.keys(L).forEach(s => {
    try { const ss = SpreadsheetApp.openById(L[s].sheet), D = tuDatos_(ss); if (!D.cancha) return; Logger.log(s + ': ' + (caMigrar_(ss) || 'ya estaba')); } catch (e) { Logger.log(s + ': ERROR ' + e); }
  });
}

// Solo editor: precios por horario, buffet, fijos y caja de ejemplo en la demo Complejo Ficticio (datos ficticios).
function crearDemoCanchaExtras() {
  const ss = SpreadsheetApp.openById(nlProp_('CANCHA_DEMO_ID'));
  Logger.log('migración: ' + caMigrar_(ss));
  [['Fútbol 5 (1 hora)', 'Fútbol 5', 48000, 52000], ['Fútbol 5 (1 h 30)', 'Fútbol 5', 69000, 75000], ['Fútbol 7 (1 hora)', 'Fútbol 7', 75000, 80000], ['Pádel (1 hora)', 'Pádel', 28000, 30000], ['Pádel (1 h 30)', 'Pádel', 40000, 43000]]
    .forEach(r => nlActualizar_(ss, 'Servicios', 'Servicio', { Servicio: r[0], Deporte: r[1], 'Precio noche': r[2], 'Precio finde': r[3] }, false));
  [['Cancha 1', 'Fútbol 5'], ['Cancha 2', 'Fútbol 5'], ['Cancha 3', 'Fútbol 7'], ['Pádel 1', 'Pádel'], ['Pádel 2', 'Pádel']]
    .forEach(r => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: r[0], Deporte: r[1] }, false));
  nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'hora_noche', Valor: '18:00' }, true);
  [['Agua 500 ml', 'Bebidas', 1500, 600, 48], ['Gatorade', 'Bebidas', 2800, 1400, 24], ['Gaseosa lata', 'Bebidas', 2200, 1000, 36], ['Cerveza lata', 'Bebidas', 3000, 1500, 30],
   ['Pancho', 'Comida', 2500, 900, ''], ['Hamburguesa', 'Comida', 6500, 2800, ''], ['Alquiler de paletas', 'Alquiler', 3000, 0, ''], ['Tubo de pelotas de pádel', 'Kiosco', 9000, 6000, 10]]
    .forEach(r => nlActualizar_(ss, 'Buffet', 'Producto', { Producto: r[0], 'Categoría': r[1], Precio: r[2], Costo: r[3], Stock: r[4], Activo: 'Sí' }, true));
  const cid = 'TURN-DEMO-004', hoy = tuHoy_();
  [['FJDEMO1', 'Cancha 1', 2, '21:00', 'Fútbol 5 (1 hora)', 'Los Martes FC (ficticio)', '5491100000911'],
   ['FJDEMO2', 'Pádel 1', 4, '19:00', 'Pádel (1 hora)', 'Carla Ficticia', '5491100000912'],
   ['FJDEMO3', 'Cancha 3', 5, '22:00', 'Fútbol 7 (1 hora)', 'Oficina Demo', '5491100000913']]
    .forEach(r => nlActualizar_(ss, 'Fijos', 'ID', { Comercio_ID: cid, ID: r[0], Cancha: r[1], 'Día': TU_DIAS[r[2]], Hora: r[3], 'Duración (min)': 60, Servicio: r[4], Nombre: r[5], WhatsApp: r[6], Desde: caDdmmyyyy_(hoy), Activo: 'Sí', Notas: 'Dato ficticio' }, true));
  const T = tuLocales_()['complejo-ficticio'], D = tuDatos_(ss), L = { slug: 'complejo-ficticio', cid: cid };
  Logger.log('fijos: ' + JSON.stringify(caGenerarFijos_(ss, D, L, true)));
  Logger.log(JSON.stringify(caDatosPagina_(D)));
  return T ? 'ok' : 'falta registrar complejo-ficticio';
}
