// ─────────────────────────────────────────────────────────────
// Nodelico · Caja, equipo, productos e historial del panel de turnos (2/12/2026)
// Para peluquerías, barberías y estéticas. Corre dentro de la web app de Turnos_Local.gs.
// 1. Caja: cuánto y cómo pagó cada turno (con propina), señas, ventas de productos, gastos y cierre del día.
//    Números sale de lo cobrado (si un turno no se cobró en el panel, cuenta su precio de lista).
// 2. Acceso por profesional: Profesionales › "Código acceso". Su link abre el panel solo con su agenda,
//    sus números y su comisión. El servidor bloquea todo lo demás.
// 3. Productos: lo que se vende y los insumos. El stock baja con cada venta y sube con cada compra.
// 4. Historial: cada cambio hecho desde el panel queda en la pestaña Historial (quién, qué y cuándo).
// Pestañas nuevas (se crean solas la primera vez que se usan): Cobros, Gastos, Cierres_Caja, Productos,
// Movimientos_Stock, Historial. Columnas nuevas: Turnos › Cobrado y Medio de pago; Profesionales › Código acceso.
// Ganchos en Turnos_Local.gs: tuDespachar_ (cjAnotar_), tuManejar_ (cjRol_ + cjManejar_), panel_agenda (cobrado),
// tuNumeros_ (cjMonto_, cjNumeros_) y tuHtmlPanel_ (cjPanelUi_). En Resumen_Turnos.gs: caja del día.
// ─────────────────────────────────────────────────────────────

var CJ_SES = null, CJ_INTERNO = false;
const CJ_MEDIOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Débito', 'Crédito', 'Gift card'];
const CJ_CATS = ['Insumos y productos', 'Alquiler', 'Servicios (luz, gas, internet)', 'Sueldos y comisiones', 'Limpieza', 'Publicidad', 'Impuestos', 'Otros'];
const CJ_TIPOS_PROD = ['Venta', 'Insumo', 'Venta e insumo'];
const CJ_COLS = {
  Cobros: ['ID', 'Fecha', 'Hora', 'Turno', 'Cliente', 'WhatsApp', 'Detalle', 'Cantidad', 'Tipo', 'Profesional', 'Monto', 'Medio', 'Propina', 'Quién cobró', 'Estado', 'Notas'],
  Gastos: ['ID', 'Fecha', 'Concepto', 'Categoría', 'Monto', 'Medio', 'Quién', 'Notas'],
  Cierres_Caja: ['Fecha', 'Hora', 'Quién', 'Efectivo inicial', 'Efectivo cobrado', 'Gastos en efectivo', 'Efectivo esperado', 'Efectivo contado', 'Diferencia',
    'Transferencia', 'Mercado Pago', 'Tarjetas', 'Gift card', 'Total cobrado', 'Propinas', 'Gastos', 'Sin cobrar', 'Notas'],
  Productos: ['Producto', 'Tipo', 'Precio venta', 'Costo', 'Stock', 'Stock mínimo', 'Unidad', 'Activo'],
  Movimientos_Stock: ['Fecha y hora', 'Producto', 'Cantidad', 'Motivo', 'Stock después', 'Quién', 'Detalle'],
  Historial: ['Fecha y hora', 'Quién', 'Rol', 'Qué', 'Detalle']
};
const CJ_TIT = { Cobros: 'Cobros', Gastos: 'Gastos', Cierres_Caja: 'Cierres de caja', Productos: 'Productos e insumos', Movimientos_Stock: 'Movimientos de stock', Historial: 'Historial de cambios' };
const CJ_AYUDA = {
  Cobros: 'Lo que se cobró desde el panel: turnos, señas y productos. Para corregir un cobro, anulalo desde el panel (Caja).',
  Gastos: 'Lo que se pagó: insumos, alquiler, servicios. Se cargan desde el panel (Caja › + Gasto).',
  Cierres_Caja: 'Un cierre por día: lo que tendría que haber en efectivo, lo que se contó y la diferencia.',
  Productos: 'Lo que vendés y los insumos que usás. Tipo: Venta, Insumo o Venta e insumo. El stock se mueve solo con las ventas y compras del panel.',
  Movimientos_Stock: 'Cada entrada y salida de stock: ventas, compras, uso de insumos y ajustes. Se completa solo.',
  Historial: 'Quién hizo cada cambio desde el panel. Se completa solo.'
};
const CJ_NO = { ok: false, error: 'Tu acceso no incluye esto. Pedíselo a quien administra el local.' };
// Acciones del panel que solo leen (no van al historial).
const CJ_LEE = { panel_agenda: 1, panel_clientes: 1, panel_numeros: 1, panel_ficha: 1, panel_tecnica: 1, panel_bot: 1, panel_cj_dia: 1, panel_cj_productos: 1,
  panel_cj_equipo: 1, panel_cj_historial: 1, panel_cl_semana: 1, panel_cl_alumnos: 1, panel_cl_alumno: 1,
  // Lecturas de los otros rubros (los paneles las piden seguido: no van al historial y ahorran una escritura por pedido)
  panel_aq_todo: 1, panel_aq_ficha: 1, panel_aq_ev_ver: 1, panel_aq_servicios: 1, panel_aq_comprobante: 1, panel_ap_actas: 1, panel_ap_acta: 1, panel_ap_duenios: 1,
  panel_ap_facturas: 1, panel_ap_vencimientos: 1, panel_ap_indice: 1, panel_ca_caja: 1, panel_ca_fijos: 1, panel_cl_cobros: 1, panel_cl_numeros: 1, panel_gc_ver: 1,
  panel_ho_ver: 1, panel_ho_clases: 1, panel_lv_tablero: 1, panel_mp_ver: 1, panel_sv_ver: 1 };

// ── Utilidades ──
function cjAhoraHm_() { return Utilities.formatDate(new Date(), NL_TZ, 'HH:mm'); }
function cjSello_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function cjId_(p) { return p + '-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10); }
function cjNumS_(v) { const n = tuNum_(v); return /^\s*\$?\s*-/.test(String(v == null ? '' : v)) ? -n : n; }
function cjCant_(v) { const n = parseInt(String(v == null ? '' : v).replace(/[^\d-]/g, ''), 10); return isFinite(n) ? n : 0; }
function cjTxt_(v, n) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim().slice(0, n || 120); }
function cjIso_(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : ''; }
function cjMedio_(v) { const m = CJ_MEDIOS.find(x => x.toLowerCase() === String(v || '').toLowerCase()); return m || 'Efectivo'; }
function cjEsEfectivo_(m) { return /efect/i.test(String(m || 'Efectivo')); }
function cjAnulado_(r) { return /anul/i.test(String(r.Estado || '')); }

// Crea la pestaña con el mismo formato que Opiniones, o le agrega las columnas que falten.
const CJ_HOJA_OK = {};
function cjHoja_(ss, nombre) {
  const cols = CJ_COLS[nombre], memo = ss.getId() + '|' + nombre;
  let sh = ss.getSheetByName(nombre);
  if (sh && CJ_HOJA_OK[memo]) return sh;
  const ck = 'cjhoja_' + memo, cache = CacheService.getScriptCache();
  if (sh && cache.get(ck)) { CJ_HOJA_OK[memo] = 1; return sh; }
  if (!sh) {
    const base = ss.getSheetByName('Opiniones') || ss.getSheetByName('Turnos'), n = cols.length;
    sh = ss.insertSheet(nombre);
    if (base) {
      base.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, n), { formatOnly: true });
      base.getRange(4, 1, 1, 1).copyTo(sh.getRange(4, 1, 200, n), { formatOnly: true });
      sh.getRange(4, 1, 200, n).clearDataValidations();
      try { sh.setTabColor(base.getTabColor()); } catch (e) {}
    }
    sh.getRange(1, 1).setValue(CJ_TIT[nombre] || nombre);
    sh.getRange(2, 1).setValue(CJ_AYUDA[nombre] || '');
    sh.getRange(3, 1, 1, n).setValues([cols]); sh.setFrozenRows(3);
    cols.forEach((c, i) => sh.setColumnWidth(i + 1, /Detalle|Concepto|Notas|Producto|Cliente/.test(c) ? 200 : 115));
    if (nombre === 'Productos') {
      sh.getRange(4, 2, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CJ_TIPOS_PROD, true).build());
      sh.getRange(4, 8, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Sí', 'No'], true).build());
    }
  } else {
    const h = nlEncabezados_(sh), falt = cols.filter(c => h.indexOf(c) < 0);
    if (falt.length) sh.getRange(3, h.length + 1, 1, falt.length).setValues([falt]);
  }
  CJ_HOJA_OK[memo] = 1; cache.put(ck, '1', 21600);
  return sh;
}
function cjColsTurnos_(ss) {
  const memo = ss.getId() + '|cols'; if (CJ_HOJA_OK[memo]) return;
  const ck = 'cjcols_' + ss.getId(), cache = CacheService.getScriptCache();
  if (!cache.get(ck)) {
    tuAgregarCols_(ss, 'Turnos', ['Cobrado', 'Medio de pago'], { Cobrado: 100, 'Medio de pago': 130 });
    tuAgregarCols_(ss, 'Profesionales', ['Código acceso'], { 'Código acceso': 130 });
    cache.put(ck, '1', 21600);
  }
  CJ_HOJA_OK[memo] = 1;
}
function cjBorrarFila_(ss, hoja, col, valor) {
  const r = nlLeer_(ss, hoja).find(x => String(x[col] || '') === String(valor)); if (!r) return false;
  ss.getSheetByName(hoja).deleteRow(r.row_number); return true;
}
function cjCierreDe_(ss, iso) { return nlLeer_(ss, 'Cierres_Caja').find(r => tuIsoDe_(r.Fecha) === iso) || null; }
function cjCerrada_(ss, iso) { return cjCierreDe_(ss, iso) ? { ok: false, error: 'La caja del ' + tuEtiqueta_(iso) + ' ya está cerrada. Si hace falta corregirla, reabrila desde Caja.' } : null; }

// ── Quién entra al panel ──
// Devuelve { rol: 'Dueño' } con el código del panel, { rol: 'Profesional', nombre } con el código de un profesional, o null.
function cjRol_(ss, cfg, k) {
  k = String(k || '').trim(); if (!k) return null;
  if (k === String(cfg.codigo_panel || '').trim()) return { rol: 'Dueño', nombre: 'Dueño' };
  if (k.length < 10) return null;
  const p = nlLeer_(ss, 'Profesionales').find(r => String(r['Código acceso'] || '').trim() === k && String(r.Profesional || '').trim());
  if (!p || !tuSi_(p.Activo)) return null;
  return { rol: 'Profesional', nombre: String(p.Profesional).trim(), com: tuNum_(p['Comisión %']) };
}

// ── Enrutador (desde tuManejar_, antes que los demás) ──
function cjManejar_(q, b, T, ss, D, L, lock, R) {
  if (CJ_INTERNO) return null;
  CJ_SES = R ? { rol: R.rol, nombre: R.nombre } : null;
  if (!R) return null;
  const accion = String(b.accion || '');
  if (R.rol === 'Profesional') return cjProfesional_(q, b, T, ss, D, L, lock, R);
  if (/^panel_cj_/.test(accion)) return { resp: cjAccion_(accion, b, ss, D, L, lock, R) };
  if (accion === 'panel_estado') { try { cjSenaAntes_(ss, D, b, lock, R); } catch (e) { console.log('seña caja: ' + e); } }
  return null;
}

// Lo que puede hacer un profesional con su link. Todo lo demás se rechaza.
function cjDelegar_(q, b, T, cfg) {
  CJ_INTERNO = true;
  try { return tuManejar_(Object.assign({}, q, { k: cfg.codigo_panel }), Object.assign({}, b, { k: cfg.codigo_panel }), T); }
  finally { CJ_INTERNO = false; }
}
function cjProfesional_(q, b, T, ss, D, L, lock, R) {
  const accion = String(b.accion || ''), yo = R.nombre, k = String(b.k || q.k || '');
  if (!accion) {
    if (q.vista === 'salon' || q.vista === 'panel') return { html: tuHtmlPanel_(D, L, k), titulo: yo + ' · ' + (D.cfg.nombre_local || '') };
    return { html: NL_NOEXISTE };
  }
  const delegar = extra => cjDelegar_(q, Object.assign({}, b, extra || {}), T, D.cfg);
  const turnos = () => nlLeer_(ss, 'Turnos');
  const mio = id => { const t = turnos().find(r => r.ID === String(id || '')); return t && String(t.Profesional || '').trim() === yo ? t : null; };
  const ajeno = { resp: { ok: false, error: 'Ese turno no es tuyo.' } };
  switch (accion) {
    case 'panel_agenda': { const r = delegar(); if (r.resp && r.resp.ok) cjFiltrarAgenda_(r.resp, yo); return r; }
    case 'panel_numeros': { const r = delegar(); if (r.resp && r.resp.ok) cjFiltrarNumeros_(r.resp, yo); return r; }
    case 'panel_estado':
      if (!mio(b.id)) return ajeno;
      try { cjSenaAntes_(ss, D, b, lock, R); } catch (e) { console.log('seña caja: ' + e); }
      return delegar();
    case 'panel_tecnica': case 'panel_tecnica_guardar': case 'panel_foto':
      return mio(b.id) ? delegar() : ajeno;
    case 'panel_ficha': case 'panel_ficha_guardar': {
      const wa = tuWa_(b.wa); if (!wa) return { resp: { ok: false, error: 'Esta persona no tiene WhatsApp cargado.' } };
      return turnos().some(r => tuWa_(r.WhatsApp) === wa && String(r.Profesional || '').trim() === yo) ? delegar() : { resp: { ok: false, error: 'Solo podés ver la ficha de tus clientes.' } };
    }
    case 'panel_nuevo': case 'panel_bloquear': return delegar({ profesional: yo });
    case 'panel_cj_cobrar': case 'panel_cj_venta': case 'panel_cj_productos': case 'panel_cj_stock':
      return { resp: cjAccion_(accion, b, ss, D, L, lock, R) };
  }
  return { resp: CJ_NO };
}
function cjFiltrarAgenda_(r, yo) {
  r.turnos = (r.turnos || []).filter(t => String(t.profesional || '').trim() === yo);
  r.profes = (r.profes || []).filter(p => p.nombre === yo);
  r.bloqueos = (r.bloqueos || []).filter(x => x.p === 'Todos' || x.p === yo);
  r.opiniones = []; r.espera = 0;
  r.servicios = (r.servicios || []).filter(s => (s.profes || []).indexOf(yo) >= 0).map(s => Object.assign({}, s, { profes: [yo] }));
  r.rol = 'Profesional'; r.yo = yo;
}
function cjFiltrarNumeros_(r, yo) {
  const f = (r.filas || []).find(x => x.nombre === yo) || { nombre: yo, atendidos: 0, novino: 0, cancel: 0, plata: 0, comisionPct: 0, comision: 0 };
  r.filas = [f];
  r.total = { atendidos: f.atendidos, novino: f.novino, cancel: f.cancel, plata: f.plata, comision: f.comision, sinCobrar: f.sinCobrar || 0 };
  r.servicios = []; r.conocio = [];
  if (r.caja) r.caja = { soloYo: true, propinas: (r.caja.propinasPor || {})[yo] || 0, productos: (r.caja.productosPor || {})[yo] || 0 };
  r.rol = 'Profesional';
}

// ── Acciones de caja, productos, equipo e historial ──
function cjAccion_(accion, b, ss, D, L, lock, R) {
  const dueno = R.rol === 'Dueño';
  cjColsTurnos_(ss);
  switch (accion) {
    case 'panel_cj_dia': return dueno ? cjDia_(ss, D, b) : CJ_NO;
    case 'panel_cj_cobrar': return lock(() => cjCobrar_(ss, D, b, R));
    case 'panel_cj_venta': return lock(() => cjVenta_(ss, D, b, R));
    case 'panel_cj_anular': return dueno ? lock(() => cjAnular_(ss, b, R)) : CJ_NO;
    case 'panel_cj_gasto': return dueno ? lock(() => cjGasto_(ss, b, R)) : CJ_NO;
    case 'panel_cj_gasto_borrar': return dueno ? lock(() => cjGastoBorrar_(ss, b)) : CJ_NO;
    case 'panel_cj_cierre': return dueno ? lock(() => cjCierre_(ss, D, b, R)) : CJ_NO;
    case 'panel_cj_reabrir': return dueno ? lock(() => cjReabrir_(ss, b)) : CJ_NO;
    case 'panel_cj_productos': return cjProductos_(ss, R);
    case 'panel_cj_producto': return dueno ? lock(() => cjProductoGuardar_(ss, b, R)) : CJ_NO;
    case 'panel_cj_stock': return lock(() => cjStock_(ss, b, R));
    case 'panel_cj_equipo': return dueno ? cjEquipo_(ss, L) : CJ_NO;
    case 'panel_cj_acceso': return dueno ? lock(() => cjAcceso_(ss, b, L)) : CJ_NO;
    case 'panel_cj_historial': return dueno ? cjHistorial_(ss, b) : CJ_NO;
  }
  return { ok: false, error: 'Acción desconocida.' };
}

// Caja de un día
function cjTotales_(cob, gas) {
  const t = { cobrado: 0, propinas: 0, porMedio: {}, efectivo: 0, gastos: 0, gastosEf: 0, servicios: 0, productos: 0, senas: 0, n: 0 };
  cob.filter(r => !cjAnulado_(r)).forEach(r => {
    const m = tuNum_(r.Monto), p = tuNum_(r.Propina), me = cjMedio_(r.Medio);
    t.cobrado += m; t.propinas += p; t.porMedio[me] = (t.porMedio[me] || 0) + m + p; t.n++;
    if (cjEsEfectivo_(me)) t.efectivo += m + p;
    if (/producto/i.test(r.Tipo || '')) t.productos += m; else if (/se[ñn]a/i.test(r.Tipo || '')) t.senas += m; else t.servicios += m;
  });
  gas.forEach(r => { const m = tuNum_(r.Monto); t.gastos += m; if (cjEsEfectivo_(r.Medio)) t.gastosEf += m; });
  return t;
}
function cjSinCobrar_(ss, iso) {
  return nlLeer_(ss, 'Turnos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso && /lleg/i.test(r.Estado || '') && String(r.Cobrado || '').trim() === '')
    .map(r => ({ id: r.ID, hora: tuHora_(Math.max(tuMin_(r.Hora), 0)), nombre: r.Nombre || '', servicio: r.Servicio || '', profesional: r.Profesional || '', precio: tuNum_(r.Precio) }))
    .sort((a, b) => a.hora < b.hora ? -1 : 1);
}
function cjDia_(ss, D, b) {
  const iso = cjIso_(b.fecha) || tuHoy_();
  const cob = nlLeer_(ss, 'Cobros').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso), gas = nlLeer_(ss, 'Gastos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso);
  const ci = cjCierreDe_(ss, iso), tot = cjTotales_(cob, gas);
  return { ok: true, iso, label: tuEtiqueta_(iso), hoy: tuHoy_(), medios: CJ_MEDIOS, cats: CJ_CATS, fondo: tuNum_(D.cfg.caja_fondo),
    cobros: cob.map(r => ({ id: r.ID, hora: r.Hora || '', tipo: r.Tipo || '', detalle: r.Detalle || '', cant: cjCant_(r.Cantidad) || 0, cliente: r.Cliente || '', prof: r.Profesional || '',
      monto: tuNum_(r.Monto), propina: tuNum_(r.Propina), medio: cjMedio_(r.Medio), quien: r['Quién cobró'] || '', anulado: cjAnulado_(r), notas: r.Notas || '' })).reverse(),
    gastos: gas.map(r => ({ id: r.ID, concepto: r.Concepto || '', cat: r['Categoría'] || '', monto: tuNum_(r.Monto), medio: cjMedio_(r.Medio), quien: r['Quién'] || '', notas: r.Notas || '' })).reverse(),
    cierre: ci ? { hora: ci.Hora || '', quien: ci['Quién'] || '', inicial: tuNum_(ci['Efectivo inicial']), esperado: cjNumS_(ci['Efectivo esperado']), contado: tuNum_(ci['Efectivo contado']), dif: cjNumS_(ci.Diferencia), notas: ci.Notas || '' } : null,
    sinCobrar: cjSinCobrar_(ss, iso), tot };
}

// Cobrar un turno (desde la agenda o desde Caja). Se puede cobrar en partes (dos medios).
function cjCobradoTurno_(ss, id) {
  return nlLeer_(ss, 'Cobros').filter(r => String(r.Turno || '') === id && !cjAnulado_(r) && !/producto/i.test(r.Tipo || '')).reduce((s, r) => s + tuNum_(r.Monto), 0);
}
function cjMarcarTurno_(ss, id, medio) {
  const tot = cjCobradoTurno_(ss, id), o = { ID: id, Cobrado: tot > 0 ? tot : '' };
  if (medio !== undefined) o['Medio de pago'] = medio;
  nlActualizar_(ss, 'Turnos', 'ID', o, false);
  return tot;
}
function cjCobrar_(ss, D, b, R) {
  const id = String(b.id || ''), t = nlLeer_(ss, 'Turnos').find(r => r.ID === id);
  if (!t) return { ok: false, error: 'No encontré ese turno.' };
  if (R.rol === 'Profesional' && String(t.Profesional || '').trim() !== R.nombre) return { ok: false, error: 'Ese turno no es tuyo.' };
  if (!/lleg/i.test(t.Estado || '')) return { ok: false, error: 'Primero marcá que llegó.' };
  const monto = tuNum_(b.monto), prop = tuNum_(b.propina), medio = cjMedio_(b.medio);
  if (!monto && !prop) return { ok: false, error: 'Escribí cuánto cobraste.' };
  if (monto > 50000000 || prop > 5000000) return { ok: false, error: 'Revisá el monto.' };
  const isoT = tuIsoDe_(t.Fecha), hoy = tuHoy_(), iso = isoT && isoT <= hoy ? isoT : hoy;
  const cerr = cjCerrada_(ss, iso); if (cerr) return cerr;
  let notas = cjTxt_(b.notas, 200);
  if (medio === 'Gift card') {
    const g = cjUsarGift_(ss, b.gift, monto); if (!g.ok) return g;
    notas = (notas ? notas + ' · ' : '') + 'Gift card ' + g.cod;
  }
  cjHoja_(ss, 'Cobros');
  nlAgregar_(ss, 'Cobros', { ID: cjId_('C'), Fecha: tuDdmm_(iso), Hora: cjAhoraHm_(), Turno: id, Cliente: t.Nombre || '', WhatsApp: tuWa_(t.WhatsApp), Detalle: t.Servicio || '',
    Cantidad: 1, Tipo: 'Servicio', Profesional: t.Profesional || '', Monto: monto, Medio: medio, Propina: prop, 'Quién cobró': R.nombre, Estado: 'OK', Notas: notas }, 'ID');
  const tot = cjMarcarTurno_(ss, id, medio);
  return { ok: true, cobrado: tot, falta: Math.max(0, tuNum_(t.Precio) - tot) };
}
// Gift card como medio de pago: descuenta del saldo (pestaña Gift_Cards de Belleza.gs).
function cjUsarGift_(ss, cod, monto, devolver) {
  cod = String(cod || '').trim().toUpperCase();
  if (!ss.getSheetByName('Gift_Cards')) return { ok: false, error: 'Este local no tiene gift cards.' };
  const g = typeof beGift_ === 'function' ? beGift_(ss, cod) : null;
  if (!g) return { ok: false, error: 'No encontré esa gift card. Revisá el código (ej.: ABCD-1234).' };
  const saldo = tuNum_(g.Saldo), venc = tuIsoDe_(g.Vence);
  if (!devolver) {
    if (venc && venc < tuHoy_()) return { ok: false, error: 'Esa gift card venció el ' + g.Vence + '.' };
    if (saldo < monto) return { ok: false, error: 'A esa gift card le quedan ' + tuPlata_(saldo) + '.' };
  }
  const nuevo = devolver ? saldo + monto : saldo - monto;
  nlActualizar_(ss, 'Gift_Cards', 'Código', { 'Código': g['Código'], Saldo: nuevo, Estado: nuevo <= 0 ? 'Usada' : 'Activa' }, false);
  return { ok: true, cod: String(g['Código']).toUpperCase(), saldo: nuevo };
}
// Al tocar "Seña recibida" la seña queda cobrada en la caja.
function cjSenaAntes_(ss, D, b, lock, R) {
  if (String(b.estado || '') !== 'Confirmado') return;
  const id = String(b.id || ''), t = nlLeer_(ss, 'Turnos').find(r => r.ID === id);
  if (!t || !/se[ñn]a pendiente/i.test(String(t.Estado || ''))) return;
  const S = D.servicios.find(s => s.nombre === String(t.Servicio || '')), sena = S ? S.sena : 0;
  if (!sena) return;
  lock(() => {
    cjColsTurnos_(ss); cjHoja_(ss, 'Cobros');
    nlAgregar_(ss, 'Cobros', { ID: cjId_('C'), Fecha: tuDdmm_(tuHoy_()), Hora: cjAhoraHm_(), Turno: id, Cliente: t.Nombre || '', WhatsApp: tuWa_(t.WhatsApp), Detalle: 'Seña · ' + (t.Servicio || ''),
      Cantidad: 1, Tipo: 'Seña', Profesional: t.Profesional || '', Monto: sena, Medio: 'Transferencia', Propina: 0, 'Quién cobró': R.nombre, Estado: 'OK', Notas: 'Seña del turno del ' + t.Fecha + ' ' + t.Hora }, 'ID');
    cjMarcarTurno_(ss, id, 'Transferencia');
  });
}

// Venta de productos (uno o varios). Baja el stock.
function cjProd_(ss, nombre) { return nlLeer_(ss, 'Productos').find(r => String(r.Producto || '').trim().toLowerCase() === String(nombre || '').trim().toLowerCase()) || null; }
function cjMover_(ss, P, delta, motivo, quien, det) {
  const conStock = String(P.Stock || '').trim() !== '', nuevo = (conStock ? cjNumS_(P.Stock) : 0) + delta;
  nlActualizar_(ss, 'Productos', 'Producto', { Producto: P.Producto, Stock: nuevo }, false);
  cjHoja_(ss, 'Movimientos_Stock');
  nlAgregar_(ss, 'Movimientos_Stock', { 'Fecha y hora': cjSello_(), Producto: P.Producto, Cantidad: delta, Motivo: motivo, 'Stock después': nuevo, 'Quién': quien, Detalle: cjTxt_(det, 160) }, 'Producto');
  P.Stock = String(nuevo);
  return nuevo;
}
function cjVenta_(ss, D, b, R) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20), medio = cjMedio_(b.medio), hoy = tuHoy_();
  const iso = cjIso_(b.fecha) && cjIso_(b.fecha) <= hoy ? cjIso_(b.fecha) : hoy;
  if (!items.length) return { ok: false, error: 'Elegí al menos un producto.' };
  if (medio === 'Gift card') return { ok: false, error: 'Las gift cards se usan para pagar servicios. Elegí otro medio.' };
  const cerr = cjCerrada_(ss, iso); if (cerr) return cerr;
  const prof = R.rol === 'Profesional' ? R.nombre : cjTxt_(b.profesional, 40), lista = [];
  for (const it of items) {
    const P = cjProd_(ss, it.producto), cant = Math.max(1, Math.min(999, cjCant_(it.cant) || 1));
    if (!P || !tuSi_(P.Activo === '' ? 'Sí' : P.Activo) || /^insumo$/i.test(String(P.Tipo || '').trim())) return { ok: false, error: 'El producto "' + cjTxt_(it.producto, 40) + '" no está a la venta.' };
    if (String(P.Stock || '').trim() !== '' && cjNumS_(P.Stock) < cant) return { ok: false, error: 'De ' + P.Producto + ' quedan ' + cjNumS_(P.Stock) + '.' };
    const precio = R.rol === 'Dueño' && String(it.precio || '').trim() !== '' ? tuNum_(it.precio) : tuNum_(P['Precio venta']);
    lista.push({ P, cant, monto: precio * cant });
  }
  cjHoja_(ss, 'Cobros'); cjHoja_(ss, 'Productos');
  const cli = cjTxt_(b.cliente, 60);
  lista.forEach(x => {
    nlAgregar_(ss, 'Cobros', { ID: cjId_('C'), Fecha: tuDdmm_(iso), Hora: cjAhoraHm_(), Turno: cjTxt_(b.turno, 30), Cliente: cli, Detalle: x.P.Producto, Cantidad: x.cant, Tipo: 'Producto',
      Profesional: prof, Monto: x.monto, Medio: medio, Propina: 0, 'Quién cobró': R.nombre, Estado: 'OK', Notas: '' }, 'ID');
    cjMover_(ss, x.P, -x.cant, 'Venta', R.nombre, cli ? 'Venta a ' + cli : 'Venta');
  });
  return { ok: true, total: lista.reduce((s, x) => s + x.monto, 0), bajos: lista.filter(x => tuNum_(x.P['Stock mínimo']) && cjNumS_(x.P.Stock) <= tuNum_(x.P['Stock mínimo'])).map(x => x.P.Producto) };
}

function cjAnular_(ss, b, R) {
  const r = nlLeer_(ss, 'Cobros').find(x => x.ID === String(b.id || '')); if (!r) return { ok: false, error: 'No encontré ese cobro.' };
  if (cjAnulado_(r)) return { ok: false, error: 'Ya estaba anulado.' };
  const cerr = cjCerrada_(ss, tuIsoDe_(r.Fecha)); if (cerr) return cerr;
  nlActualizar_(ss, 'Cobros', 'ID', { ID: r.ID, Estado: 'Anulado', Notas: ((r.Notas ? r.Notas + ' · ' : '') + 'Anulado por ' + R.nombre + ' el ' + cjSello_()).slice(0, 300) }, false);
  if (/producto/i.test(r.Tipo || '')) { const P = cjProd_(ss, r.Detalle); if (P) cjMover_(ss, P, Math.max(1, cjCant_(r.Cantidad)), 'Devolución', R.nombre, 'Se anuló la venta'); }
  const gc = String(r.Notas || '').match(/Gift card ([A-Z0-9]{4}-[A-Z0-9]{4})/);
  if (gc && /gift/i.test(r.Medio || '')) cjUsarGift_(ss, gc[1], tuNum_(r.Monto), true);
  if (r.Turno && !/producto/i.test(r.Tipo || '')) cjMarcarTurno_(ss, String(r.Turno));
  return { ok: true };
}

function cjGasto_(ss, b, R) {
  const hoy = tuHoy_(), iso = cjIso_(b.fecha) && cjIso_(b.fecha) <= hoy ? cjIso_(b.fecha) : hoy;
  const concepto = cjTxt_(b.concepto, 80), monto = tuNum_(b.monto);
  if (concepto.length < 2) return { ok: false, error: 'Escribí en qué se gastó.' };
  if (!monto) return { ok: false, error: 'Escribí el monto.' };
  const cerr = cjCerrada_(ss, iso); if (cerr) return cerr;
  cjHoja_(ss, 'Gastos');
  const id = cjId_('G');
  nlAgregar_(ss, 'Gastos', { ID: id, Fecha: tuDdmm_(iso), Concepto: concepto, 'Categoría': CJ_CATS.indexOf(b.cat) >= 0 ? b.cat : 'Otros', Monto: monto, Medio: cjMedio_(b.medio), 'Quién': R.nombre, Notas: cjTxt_(b.notas, 200) }, 'ID');
  return { ok: true, id };
}
function cjGastoBorrar_(ss, b) {
  const r = nlLeer_(ss, 'Gastos').find(x => x.ID === String(b.id || '')); if (!r) return { ok: false, error: 'No encontré ese gasto.' };
  const cerr = cjCerrada_(ss, tuIsoDe_(r.Fecha)); if (cerr) return cerr;
  cjBorrarFila_(ss, 'Gastos', 'ID', r.ID);
  return { ok: true, concepto: r.Concepto, monto: tuNum_(r.Monto) };
}

function cjCierre_(ss, D, b, R) {
  const iso = cjIso_(b.fecha) || tuHoy_();
  if (iso > tuHoy_()) return { ok: false, error: 'No se puede cerrar un día que todavía no pasó.' };
  if (cjCierreDe_(ss, iso)) return { ok: false, error: 'Esa caja ya está cerrada.' };
  if (String(b.contado == null ? '' : b.contado).trim() === '') return { ok: false, error: 'Contá el efectivo y escribí cuánto hay.' };
  const d = cjDia_(ss, D, { fecha: iso }), t = d.tot, inicial = tuNum_(b.inicial), contado = tuNum_(b.contado);
  const esperado = inicial + t.efectivo - t.gastosEf, dif = contado - esperado, pm = t.porMedio;
  cjHoja_(ss, 'Cierres_Caja');
  nlAgregar_(ss, 'Cierres_Caja', { Fecha: tuDdmm_(iso), Hora: cjAhoraHm_(), 'Quién': R.nombre, 'Efectivo inicial': inicial, 'Efectivo cobrado': t.efectivo, 'Gastos en efectivo': t.gastosEf,
    'Efectivo esperado': esperado, 'Efectivo contado': contado, Diferencia: dif, Transferencia: pm.Transferencia || 0, 'Mercado Pago': pm['Mercado Pago'] || 0,
    Tarjetas: (pm['Débito'] || 0) + (pm['Crédito'] || 0), 'Gift card': pm['Gift card'] || 0, 'Total cobrado': t.cobrado + t.propinas, Propinas: t.propinas, Gastos: t.gastos,
    'Sin cobrar': d.sinCobrar.length, Notas: cjTxt_(b.notas, 200) }, 'Fecha');
  return { ok: true, esperado, contado, dif, sinCobrar: d.sinCobrar.length };
}
function cjReabrir_(ss, b) {
  const iso = cjIso_(b.fecha); if (!iso) return { ok: false, error: 'Falta la fecha.' };
  const r = cjCierreDe_(ss, iso); if (!r) return { ok: false, error: 'Esa caja no estaba cerrada.' };
  ss.getSheetByName('Cierres_Caja').deleteRow(r.row_number);
  return { ok: true };
}

// Para Números: lo cobrado de verdad en el período.
function cjMonto_(r, tot, f) {
  const c = String(r.Cobrado == null ? '' : r.Cobrado).trim();
  if (c !== '') return tuNum_(c);
  tot.sinCobrar = (tot.sinCobrar || 0) + 1; if (f) f.sinCobrar = (f.sinCobrar || 0) + 1;
  return tuNum_(r.Precio);
}
function cjNumeros_(ss, desde, hasta) {
  try {
    if (!ss.getSheetByName('Cobros') && !ss.getSheetByName('Gastos')) return null;
    const dentro = r => { const i = tuIsoDe_(r.Fecha); return i && i >= desde && i <= hasta; };
    const cob = nlLeer_(ss, 'Cobros').filter(r => r.ID && dentro(r)), gas = nlLeer_(ss, 'Gastos').filter(r => r.ID && dentro(r)), t = cjTotales_(cob, gas);
    const propinasPor = {}, productosPor = {}, gastosPor = {};
    cob.filter(r => !cjAnulado_(r)).forEach(r => {
      const p = String(r.Profesional || '').trim() || 'Sin asignar';
      if (tuNum_(r.Propina)) propinasPor[p] = (propinasPor[p] || 0) + tuNum_(r.Propina);
      if (/producto/i.test(r.Tipo || '')) productosPor[p] = (productosPor[p] || 0) + tuNum_(r.Monto);
    });
    gas.forEach(r => { const c = r['Categoría'] || 'Otros'; gastosPor[c] = (gastosPor[c] || 0) + tuNum_(r.Monto); });
    return { cobrado: t.cobrado, propinas: t.propinas, productos: t.productos, senas: t.senas, gastos: t.gastos,
      porMedio: Object.keys(t.porMedio).map(m => ({ medio: m, monto: t.porMedio[m] })).sort((a, b) => b.monto - a.monto),
      gastosPor: Object.keys(gastosPor).map(c => ({ cat: c, monto: gastosPor[c] })).sort((a, b) => b.monto - a.monto), propinasPor, productosPor };
  } catch (e) { console.log('cjNumeros_: ' + e); return null; }
}
// Para el resumen de la noche (Resumen_Turnos.gs).
function cjResumenDia_(ss, iso) {
  try {
    if (!ss.getSheetByName('Cobros')) return null;
    const cob = nlLeer_(ss, 'Cobros').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso), gas = nlLeer_(ss, 'Gastos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso);
    if (!cob.length && !gas.length) return null;
    const t = cjTotales_(cob, gas), ci = cjCierreDe_(ss, iso);
    return { cobrado: t.cobrado, propinas: t.propinas, productos: t.productos, gastos: t.gastos, porMedio: t.porMedio, cerrada: !!ci, dif: ci ? cjNumS_(ci.Diferencia) : 0, sinCobrar: cjSinCobrar_(ss, iso).length };
  } catch (e) { console.log('cjResumenDia_: ' + e); return null; }
}

// Productos e insumos
function cjProductos_(ss, R) {
  const dueno = R.rol === 'Dueño';
  const lista = nlLeer_(ss, 'Productos').filter(r => String(r.Producto || '').trim()).map(r => {
    const st = String(r.Stock || '').trim() === '' ? null : cjNumS_(r.Stock), min = tuNum_(r['Stock mínimo']);
    return { producto: String(r.Producto).trim(), tipo: CJ_TIPOS_PROD.indexOf(r.Tipo) >= 0 ? r.Tipo : 'Venta', precio: tuNum_(r['Precio venta']), costo: dueno ? tuNum_(r.Costo) : 0,
      stock: st, min, unidad: r.Unidad || '', activo: tuSi_(r.Activo === '' ? 'Sí' : r.Activo), bajo: st !== null && min > 0 && st <= min };
  });
  if (!dueno) return { ok: true, productos: lista.filter(p => p.activo), medios: CJ_MEDIOS.filter(m => m !== 'Gift card') };
  const movs = nlLeer_(ss, 'Movimientos_Stock').slice(-40).reverse().map(r => ({ f: r['Fecha y hora'] || '', producto: r.Producto || '', cant: cjNumS_(r.Cantidad), motivo: r.Motivo || '', quien: r['Quién'] || '', det: r.Detalle || '' }));
  return { ok: true, productos: lista, movs, tipos: CJ_TIPOS_PROD, medios: CJ_MEDIOS.filter(m => m !== 'Gift card') };
}
function cjProductoGuardar_(ss, b, R) {
  const nom = cjTxt_(b.producto, 60), orig = cjTxt_(b.original, 60);
  if (nom.length < 2) return { ok: false, error: 'Escribí el nombre del producto.' };
  cjHoja_(ss, 'Productos');
  const ya = cjProd_(ss, nom);
  if (ya && (!orig || orig.toLowerCase() !== nom.toLowerCase())) return { ok: false, error: 'Ya hay un producto con ese nombre.' };
  const o = { Producto: nom, Tipo: CJ_TIPOS_PROD.indexOf(b.tipo) >= 0 ? b.tipo : 'Venta', 'Precio venta': tuNum_(b.precio), Costo: tuNum_(b.costo), 'Stock mínimo': tuNum_(b.min),
    Unidad: cjTxt_(b.unidad, 20), Activo: b.activo === false ? 'No' : 'Sí' };
  if (orig) {
    const P = cjProd_(ss, orig); if (!P) return { ok: false, error: 'No encontré ese producto.' };
    const sh = ss.getSheetByName('Productos'); nlEscribirFila_(sh, nlEncabezados_(sh), P.row_number, o);
    return { ok: true };
  }
  o.Stock = 0;
  nlAgregar_(ss, 'Productos', o, 'Producto');
  const ini = cjCant_(b.stock);
  if (ini > 0) cjMover_(ss, cjProd_(ss, nom), ini, 'Stock inicial', R.nombre, '');
  return { ok: true };
}
// Entradas y salidas: Compra (+), Uso (−), Vencido o roto (−), Conteo (deja el número exacto).
function cjStock_(ss, b, R) {
  const P = cjProd_(ss, b.producto); if (!P) return { ok: false, error: 'No encontré ese producto.' };
  const motivo = ['Compra', 'Uso', 'Vencido o roto', 'Conteo'].indexOf(b.motivo) >= 0 ? b.motivo : '';
  if (!motivo) return { ok: false, error: 'Elegí qué pasó.' };
  if (R.rol !== 'Dueño' && motivo !== 'Uso') return CJ_NO;
  const n = Math.abs(cjCant_(b.cant)), actual = String(P.Stock || '').trim() === '' ? 0 : cjNumS_(P.Stock);
  if (motivo === 'Conteo') { if (String(b.cant == null ? '' : b.cant).trim() === '') return { ok: false, error: 'Escribí cuántos contaste.' }; }
  else if (!n) return { ok: false, error: 'Escribí la cantidad.' };
  if (n > 100000) return { ok: false, error: 'Revisá la cantidad.' };
  const delta = motivo === 'Compra' ? n : motivo === 'Conteo' ? n - actual : -n;
  if (motivo === 'Conteo' && !delta) return { ok: true, stock: actual };
  cjHoja_(ss, 'Productos');
  const nuevo = cjMover_(ss, P, delta, motivo, R.nombre, cjTxt_(b.detalle, 120));
  if (motivo === 'Compra' && tuNum_(b.costo) && b.gasto === true) {
    cjHoja_(ss, 'Gastos');
    nlAgregar_(ss, 'Gastos', { ID: cjId_('G'), Fecha: tuDdmm_(tuHoy_()), Concepto: ('Compra: ' + P.Producto + ' × ' + n).slice(0, 80), 'Categoría': 'Insumos y productos', Monto: tuNum_(b.costo), Medio: cjMedio_(b.medio), 'Quién': R.nombre, Notas: cjTxt_(b.detalle, 200) }, 'ID');
  }
  return { ok: true, stock: nuevo };
}

// Equipo: links de acceso por profesional
function cjLinkPanel_(L, k) {
  let base = String(L.panel || '').trim() || 'https://local.nodelico.com/panel.html';
  return base + (base.indexOf('?') > -1 ? '&' : '?') + 'l=' + encodeURIComponent(L.slug) + '&k=' + encodeURIComponent(k);
}
function cjEquipo_(ss, L) {
  cjColsTurnos_(ss);
  const profes = nlLeer_(ss, 'Profesionales').filter(r => String(r.Profesional || '').trim()).map(r => {
    const k = String(r['Código acceso'] || '').trim();
    return { nombre: String(r.Profesional).trim(), esp: r.Especialidad || '', activo: tuSi_(r.Activo), com: tuNum_(r['Comisión %']), acceso: !!k, link: k ? cjLinkPanel_(L, k) : '' };
  });
  return { ok: true, profes };
}
function cjAcceso_(ss, b, L) {
  cjColsTurnos_(ss);
  const nom = cjTxt_(b.profesional, 60), P = nlLeer_(ss, 'Profesionales').find(r => String(r.Profesional || '').trim() === nom);
  if (!P) return { ok: false, error: 'No encontré a esa persona en Profesionales.' };
  const k = b.op === 'quitar' ? '' : 'p' + Utilities.getUuid().replace(/-/g, '').slice(0, 13);
  const sh = ss.getSheetByName('Profesionales'); nlEscribirFila_(sh, nlEncabezados_(sh), P.row_number, { 'Código acceso': k });
  return { ok: true, link: k ? cjLinkPanel_(L, k) : '' };
}

// Historial
function cjHistorial_(ss, b) {
  const n = Math.min(Math.max(tuNum_(b.n) || 80, 20), 400), quien = cjTxt_(b.quien, 60);
  const todas = nlLeer_(ss, 'Historial').filter(r => r['Fecha y hora']);
  const quienes = todas.map(r => String(r['Quién'] || '')).filter((x, i, a) => x && a.indexOf(x) === i);
  const filas = todas.filter(r => !quien || String(r['Quién'] || '') === quien).slice(-n).reverse()
    .map(r => ({ f: r['Fecha y hora'], quien: r['Quién'] || '', rol: r.Rol || '', que: r['Qué'] || '', det: r.Detalle || '' }));
  return { ok: true, filas, quienes, mas: todas.length > n };
}
const CJ_QUE = { panel_nuevo: 'Turno nuevo', panel_estado: 'Cambió un turno', panel_bloquear: 'Bloqueó horario', panel_bot_hacer: 'Asistente', panel_ficha_guardar: 'Ficha de cliente',
  panel_tecnica_guardar: 'Ficha técnica', panel_foto: 'Foto en ficha', panel_espera: 'Lista de espera', panel_avisado: 'Aviso a cliente', panel_baja: 'Baja de cliente', panel_opinion: 'Opinión',
  panel_estilo: 'Estilo de la página', panel_cj_cobrar: 'Cobro', panel_cj_venta: 'Venta de productos', panel_cj_anular: 'Anuló un cobro', panel_cj_gasto: 'Gasto', panel_cj_gasto_borrar: 'Borró un gasto',
  panel_cj_cierre: 'Cierre de caja', panel_cj_reabrir: 'Reabrió la caja', panel_cj_producto: 'Producto', panel_cj_stock: 'Stock', panel_cj_acceso: 'Acceso de profesional' };
function cjDetalle_(acc, b, ss, r) {
  const tu = () => (typeof TU_FILA !== 'undefined' && TU_FILA && TU_FILA.ID === String(b.id || '') ? TU_FILA : nlLeer_(ss, 'Turnos').find(x => x.ID === String(b.id || ''))) || {};
  const quienT = t => [t.Nombre, t.Servicio, (t.Fecha || '') + ' ' + (t.Hora || ''), t.Profesional].filter(x => String(x || '').trim()).join(' · ');
  const P = n => tuPlata_(tuNum_(n));
  switch (acc) {
    case 'panel_estado': return (b.estado || '') + ': ' + quienT(tu());
    case 'panel_nuevo': return [b.nombre, b.servicio, (b.fecha || '') + ' ' + (b.hora || ''), b.profesional].filter(Boolean).join(' · ');
    case 'panel_bloquear': return (b.profesional || 'Todos') + ' · ' + (b.fecha || '') + ' ' + (b.desde ? b.desde + '–' + b.hasta : 'todo el día') + (b.motivo ? ' · ' + b.motivo : '');
    case 'panel_cj_cobrar': return P(b.monto) + ' en ' + cjMedio_(b.medio) + (tuNum_(b.propina) ? ' + propina ' + P(b.propina) : '') + ' · ' + quienT(tu());
    case 'panel_cj_venta': return (b.items || []).map(i => cjTxt_(i.producto, 40) + ' × ' + (cjCant_(i.cant) || 1)).join(', ') + ' · ' + cjMedio_(b.medio) + ' · total ' + P(r && r.resp && r.resp.total);
    case 'panel_cj_anular': return 'Cobro ' + (b.id || '');
    case 'panel_cj_gasto': return cjTxt_(b.concepto, 80) + ' · ' + P(b.monto) + ' (' + cjMedio_(b.medio) + ')';
    case 'panel_cj_gasto_borrar': return r && r.resp ? cjTxt_(r.resp.concepto, 80) + ' · ' + P(r.resp.monto) : '';
    case 'panel_cj_cierre': return 'Día ' + (b.fecha || '') + ' · contado ' + P(b.contado) + ' · diferencia ' + (r && r.resp ? (r.resp.dif < 0 ? '-' : '') + P(Math.abs(r.resp.dif)) : '');
    case 'panel_cj_reabrir': return 'Día ' + (b.fecha || '');
    case 'panel_cj_producto': return cjTxt_(b.producto, 60) + (b.original ? ' (editado)' : ' (nuevo)') + ' · ' + P(b.precio);
    case 'panel_cj_stock': return cjTxt_(b.producto, 60) + ' · ' + (b.motivo || '') + ' ' + (b.cant || '') + (r && r.resp ? ' · queda ' + r.resp.stock : '');
    case 'panel_cj_acceso': return (b.op === 'quitar' ? 'Quitó el acceso de ' : 'Creó link para ') + cjTxt_(b.profesional, 60);
    case 'panel_tecnica_guardar': case 'panel_foto': return quienT(tu());
    case 'panel_ficha_guardar': case 'panel_avisado': case 'panel_baja': return cjTxt_(b.nombre || '', 60) + ' · ' + tuWa_(b.wa).slice(-4).replace(/^/, b.wa ? 'WhatsApp …' : '');
  }
  const o = {}; Object.keys(b || {}).forEach(x => { if (!/^(slug|k|accion|data|foto|plan)$/.test(x) && typeof b[x] !== 'object') o[x] = b[x]; });
  return JSON.stringify(o).slice(0, 250);
}
// Desde tuDespachar_: anota cada cambio que salió bien.
function cjAnotar_(b, T, r) {
  try {
    const acc = String((b && b.accion) || ''), s = CJ_SES;
    if (!s || !/^panel_/.test(acc) || CJ_LEE[acc] || !r || !r.resp || r.resp.ok !== true) return;
    const ss = typeof TU_SS !== 'undefined' && TU_SS && TU_SS.getId() === T.sheet ? TU_SS : SpreadsheetApp.openById(T.sheet), sh = cjHoja_(ss, 'Historial');
    nlAgregar_(ss, 'Historial', { 'Fecha y hora': cjSello_(), 'Quién': s.nombre, Rol: s.rol, 'Qué': CJ_QUE[acc] || acc.replace(/^panel_(cj_|cl_)?/, ''), Detalle: cjTxt_(cjDetalle_(acc, b, ss, r), 300) }, 'Fecha y hora');
  } catch (e) { console.log('cjAnotar_: ' + e); }
  finally { CJ_SES = null; }
}

// ── Migración y demo (solo editor) ──
function cjMigrar_(id) {
  const ss = SpreadsheetApp.openById(id);
  tuAgregarCols_(ss, 'Turnos', ['Cobrado', 'Medio de pago'], { Cobrado: 100, 'Medio de pago': 130 });
  tuAgregarCols_(ss, 'Profesionales', ['Código acceso'], { 'Código acceso': 130 });
  Object.keys(CJ_COLS).forEach(n => cjHoja_(ss, n));
  const sh = ss.getSheetByName('Configuración');
  if (sh) {
    const v = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().map(r => r[0]);
    if (v.indexOf('caja_fondo') < 0) {
      const at = sh.getLastRow() + 1, fil = v.findIndex((x, i) => i >= 3 && x) + 1;
      if (sh.getMaxRows() < at + 1) sh.insertRowsAfter(sh.getMaxRows(), 3);
      if (fil > 0) sh.getRange(fil, 1, 1, sh.getLastColumn()).copyTo(sh.getRange(at, 1, 1, sh.getLastColumn()), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      sh.getRange(at, 1, 1, 4).clearDataValidations().setValues([['caja_fondo', 'Efectivo inicial de la caja', 0, 'Con cuánto cambio arranca la caja cada día. El panel lo propone al cerrar.']]);
    }
  }
  return ss.getName();
}
// Crea pestañas y columnas en la plantilla, las demos y todos los locales de turnos (no en clases ni canchas).
function cjMigrarTodo() {
  const L = tuLocales_(), ids = [nlProp_('TURNOS_PLANTILLA_ID'), nlProp_('TURNOS_DEMO_ID'), nlProp_('BARBER_DEMO_ID'), nlProp_('ESTETICA_DEMO_ID')].concat(Object.keys(L).map(s => L[s].sheet)), vistos = {};
  ids.filter(Boolean).forEach(id => {
    if (vistos[id]) return; vistos[id] = 1;
    try {
      const ss = SpreadsheetApp.openById(id), tipo = String((nlLeer_(ss, 'Configuración').find(r => r.Clave === 'tipo_negocio') || {}).Valor || '');
      if (ss.getSheetByName('Clases') || /cancha|complejo|p[aá]del|f[uú]tbol|tenis/i.test(tipo)) { Logger.log(id + ' → salteado (' + (tipo || 'clases') + ')'); return; }
      Logger.log(id + ' → ' + cjMigrar_(id));
    } catch (e) { Logger.log(id + ' → error ' + e); }
  });
}
// Productos y movimientos ficticios en las 3 demos (Estudio Bruma, Barbería Fierro, Salvia). Idempotente.
function cjSembrarDemos() {
  const demos = {
    TURNOS_DEMO_ID: [['Shampoo reparador 300 ml', 'Venta e insumo', 14500, 7800, 12, 4, 'u'], ['Máscara nutritiva 250 g', 'Venta', 18900, 9900, 6, 3, 'u'], ['Oxidante 20 vol 1 L', 'Insumo', 0, 6200, 3, 4, 'u'], ['Tintura 7.1 (tubo)', 'Insumo', 0, 4800, 18, 10, 'u']],
    BARBER_DEMO_ID: [['Pomada mate 100 g', 'Venta', 12900, 6400, 9, 3, 'u'], ['Aceite para barba 30 ml', 'Venta', 11500, 5200, 2, 3, 'u'], ['Hojas de afeitar (caja 100)', 'Insumo', 0, 9800, 4, 2, 'caja']],
    ESTETICA_DEMO_ID: [['Sérum vitamina C 30 ml', 'Venta', 24900, 12500, 5, 2, 'u'], ['Protector solar FPS 50', 'Venta', 19800, 10400, 8, 3, 'u'], ['Cera tibia 800 g', 'Insumo', 0, 15600, 1, 2, 'lata'], ['Pegamento pestañas 5 ml', 'Insumo', 0, 8900, 3, 2, 'u']]
  };
  Object.keys(demos).forEach(p => {
    const id = nlProp_(p); if (!id) return;
    cjMigrar_(id);
    const ss = SpreadsheetApp.openById(id);
    demos[p].forEach(x => { if (!cjProd_(ss, x[0])) nlAgregar_(ss, 'Productos', { Producto: x[0], Tipo: x[1], 'Precio venta': x[2], Costo: x[3], Stock: x[4], 'Stock mínimo': x[5], Unidad: x[6], Activo: 'Sí' }, 'Producto'); });
    Logger.log(p + ' → ' + ss.getName() + ': productos de prueba listos');
  });
}
function probarCaja() {
  const ss = SpreadsheetApp.openById(nlProp_('TURNOS_DEMO_ID')), D = tuDatos_(ss);
  Logger.log(JSON.stringify(cjDia_(ss, D, {}).tot));
  Logger.log(JSON.stringify(cjProductos_(ss, { rol: 'Dueño' }).productos.slice(0, 3)));
}

// ── Panel: pestañas Caja, Productos y Equipo; botón Cobrar en la agenda; vista por profesional ──
function cjPanelUi_(D, L) {
  const s = CJ_SES || { rol: 'Dueño', nombre: 'Dueño' };
  const cfg = { rol: s.rol, yo: s.rol === 'Profesional' ? s.nombre : '', medios: CJ_MEDIOS, cats: CJ_CATS, tipos: CJ_TIPOS_PROD, gift: false };
  return '<style>' + CJ_CSS + '</style>' + CJ_HTML + '<script>var CJC=' + tuJ_(cfg) + ';</script><script>' + CJ_JS + '</script>';
}
const CJ_CSS = `.tabs{overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.tabs::-webkit-scrollbar{display:none}.tabs button{flex:none;white-space:nowrap}
.acciones{flex-wrap:wrap}
.cj-ok{display:inline-flex;align-items:center;font-size:12px;font-weight:700;padding:6px 10px;border-radius:9px;background:#DDEFD8;color:#2F6B3A}
.cj-sec{max-width:820px}.cj-sec h2{font-size:15px;margin:18px 0 6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.cj-sec h2:first-child{margin-top:2px}
.cj-sec p.ay{font-size:13px;color:var(--mut);margin-bottom:10px}
.cj-bts{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px}.cj-bts .btn{width:auto;padding:10px 14px;font-size:14px}
.cj-row{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.cj-row .q{flex:1;min-width:170px}.cj-row .q b{display:block;font-size:14px}.cj-row .q small{color:var(--mut);font-size:12.5px}
.cj-row .m{font-weight:700;font-size:15px;white-space:nowrap}.cj-row.anul{opacity:.5}.cj-row.anul .m{text-decoration:line-through}
.cj-row button,.cj-row a{font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:#fff;color:var(--ink)}
.cj-row button.si,.cj-row a.si{background:var(--ink);color:#fff;border-color:var(--ink)}
.cj-est{display:inline-block;font-size:11px;font-weight:700;padding:2px 9px;border-radius:99px;background:#DDEFD8;color:#2F6B3A;margin-left:6px}.cj-est.ab{background:#FBEBC8;color:#7A4E00}
.cj-mal{color:#9B2C1F}.cj-bien{color:#2F6B3A}.cj-vacio{font-size:13px;color:var(--mut);padding:8px 2px}
.cj-chips{display:flex;flex-wrap:wrap;gap:6px}.cj-chips button{font-size:13px;font-weight:600;padding:8px 12px;border-radius:99px;border:1px solid var(--line);background:#fff;color:var(--ink)}.cj-chips button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.cj-res{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;font-size:14px}.cj-res div{display:flex;justify-content:space-between;padding:3px 0}.cj-res div.t{font-weight:700;border-top:1px solid var(--line);margin-top:4px;padding-top:7px}
.cj-pr{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}.cj-pr .q{flex:1;font-size:14px}.cj-pr .q small{display:block;color:var(--mut);font-size:12px}
.cj-pr button{width:34px;height:34px;border-radius:99px;border:1px solid var(--line);background:#fff;font-size:18px;font-weight:700;color:var(--ink)}.cj-pr b{min-width:22px;text-align:center}
.cj-bajo{background:#F8D9D4;color:#9B2C1F;border-radius:10px;padding:9px 12px;font-size:13px;margin-bottom:10px}
.cj-tab{overflow-x:auto}.cj-tab .tabla{min-width:520px}
.cj-hi{font-size:13px;border-bottom:1px solid var(--line);padding:8px 2px}.cj-hi b{font-weight:600}.cj-hi small{color:var(--mut);display:block;font-size:12px}
.cj-link{font-size:12px;color:var(--mut);word-break:break-all;margin-top:4px}
@media(max-width:600px){main{padding:12px}.acciones{justify-content:stretch}.acciones .btn{flex:1 1 auto}.bar{gap:8px}.nav{margin-left:0;width:100%;justify-content:space-between}.nav .fecha{flex:1}.kpis{grid-template-columns:1fr 1fr}.kpis b{font-size:17px}.tabla th,.tabla td{padding:9px 8px;font-size:13px}.t .b button,.t .b a{padding:8px 10px}}
body:has(.modal.on) .bt-fab,body:has(.modal.on) .tm-btn{display:none!important}
body.cj-pro #bt-fab,body.cj-pro .tm-btn,body.cj-pro .tabs [data-tab="clientes"],body.cj-pro .tabs [data-tab="opiniones"],body.cj-pro .tabs [data-tab="trabajos"]{display:none!important}`;
const CJ_HTML = `<div class="modal" id="cj-m-cob"><div class="caja"><h3>Cobrar</h3><div id="cj-cob-info" class="cj-vacio" style="padding-top:0"></div>
<div class="dos"><div class="campo"><span>Monto</span><input id="cj-cob-monto" inputmode="numeric"></div><div class="campo"><span>Propina (opcional)</span><input id="cj-cob-prop" inputmode="numeric" placeholder="0"></div></div>
<div class="campo"><span>Cómo pagó</span><div class="cj-chips" id="cj-cob-medios"></div></div>
<div class="campo" id="cj-cob-gc" style="display:none"><span>Código de la gift card</span><input id="cj-cob-gift" placeholder="ABCD-1234" autocapitalize="characters"></div>
<div class="campo"><span>Nota (opcional)</span><input id="cj-cob-notas" maxlength="200" placeholder="Ej.: pagó una parte en efectivo"></div>
<div class="err" id="cj-cob-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cj-cob-ok">Guardar cobro</button></div></div></div>
<div class="modal" id="cj-m-venta"><div class="caja"><h3>Venta de productos</h3><div id="cj-v-lista"><div class="cj-vacio">Cargando…</div></div>
<div class="campo" style="margin-top:10px"><span>Cómo pagó</span><div class="cj-chips" id="cj-v-medios"></div></div>
<div class="dos"><div class="campo"><span>Cliente (opcional)</span><input id="cj-v-cli" maxlength="60"></div><div class="campo" id="cj-v-pw"><span>Lo vendió</span><select id="cj-v-prof"></select></div></div>
<div class="cj-res" id="cj-v-tot"></div><div class="err" id="cj-v-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cj-v-ok">Cobrar venta</button></div></div></div>
<div class="modal" id="cj-m-gasto"><div class="caja"><h3>Nuevo gasto</h3>
<div class="campo"><span>En qué se gastó</span><input id="cj-g-con" maxlength="80" placeholder="Ej.: algodón y guantes, luz de noviembre"></div>
<div class="dos"><div class="campo"><span>Monto</span><input id="cj-g-monto" inputmode="numeric"></div><div class="campo"><span>Tipo</span><select id="cj-g-cat"></select></div></div>
<div class="campo"><span>Cómo se pagó</span><div class="cj-chips" id="cj-g-medios"></div></div>
<div class="campo"><span>Nota (opcional)</span><input id="cj-g-notas" maxlength="200"></div>
<div class="err" id="cj-g-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cj-g-ok">Guardar gasto</button></div></div></div>
<div class="modal" id="cj-m-cierre"><div class="caja"><h3>Cerrar caja</h3><div id="cj-c-aviso"></div>
<div class="dos"><div class="campo"><span>Efectivo al abrir</span><input id="cj-c-ini" inputmode="numeric"></div><div class="campo"><span>Efectivo que contaste</span><input id="cj-c-cont" inputmode="numeric" placeholder="Contá la caja"></div></div>
<div class="cj-res" id="cj-c-res"></div><div class="campo"><span>Nota (opcional)</span><input id="cj-c-notas" maxlength="200" placeholder="Ej.: retiré $50.000 para el banco"></div>
<div class="err" id="cj-c-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cj-c-ok">Cerrar caja</button></div></div></div>
<div class="modal" id="cj-m-prod"><div class="caja"><h3 id="cj-p-tit">Producto</h3>
<div class="campo"><span>Nombre</span><input id="cj-p-nom" maxlength="60" placeholder="Ej.: Shampoo reparador 300 ml"></div>
<div class="dos"><div class="campo"><span>Tipo</span><select id="cj-p-tipo"></select></div><div class="campo"><span>Unidad (opcional)</span><input id="cj-p-uni" maxlength="20" placeholder="u, caja, litro"></div></div>
<div class="dos"><div class="campo"><span>Precio de venta</span><input id="cj-p-precio" inputmode="numeric"></div><div class="campo"><span>Costo (opcional)</span><input id="cj-p-costo" inputmode="numeric"></div></div>
<div class="dos"><div class="campo" id="cj-p-sw"><span>Stock actual</span><input id="cj-p-stock" inputmode="numeric" placeholder="0"></div><div class="campo"><span>Avisar cuando quede</span><input id="cj-p-min" inputmode="numeric" placeholder="Ej.: 3"></div></div>
<label class="ck2"><input type="checkbox" id="cj-p-act" checked> Activo (se puede vender o usar)</label>
<div class="err" id="cj-p-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cj-p-ok">Guardar</button></div></div></div>
<div class="modal" id="cj-m-stock"><div class="caja"><h3 id="cj-s-tit">Stock</h3><div class="cj-vacio" id="cj-s-act" style="padding-top:0"></div>
<div class="campo"><span>Qué pasó</span><div class="cj-chips" id="cj-s-mot"></div></div>
<div class="campo"><span id="cj-s-lc">Cantidad</span><input id="cj-s-cant" inputmode="numeric"></div>
<div id="cj-s-compra"><div class="dos"><div class="campo"><span>Cuánto pagaste en total (opcional)</span><input id="cj-s-costo" inputmode="numeric"></div><div class="campo"><span>Cómo</span><select id="cj-s-medio"></select></div></div>
<label class="ck2"><input type="checkbox" id="cj-s-gasto" checked> Anotarlo también en Gastos</label></div>
<div class="campo"><span>Detalle (opcional)</span><input id="cj-s-det" maxlength="120" placeholder="Ej.: proveedor, factura"></div>
<div class="err" id="cj-s-err"></div><div class="pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn" id="cj-s-ok">Guardar</button></div></div></div>`;
const CJ_JS = `(function(){
window.CJX=function(){return CJ};var PRO=CJC.rol==='Profesional',CJ={cob:null,medio:'Efectivo',vm:'Efectivo',gm:'Efectivo',dia:null,prods:null,cant:{},nu:null,smot:'Compra',sprod:null,editar:'',eq:null,hq:'',hn:80};
function q(s){return document.querySelector(s)}
function num(v){return +(String(v==null?'':v).replace(/[^0-9]/g,''))||0}
function fdmy(iso){var p=String(iso||'').split('-');return p.length===3?p[2]+'/'+p[1]:''}
function modalCerrar(m){m.classList.remove('on')}
document.querySelectorAll('[id^="cj-m-"]').forEach(function(m){m.onclick=function(e){if(e.target===m)modalCerrar(m)};m.querySelectorAll('[data-cerrar]').forEach(function(b){b.onclick=function(){modalCerrar(m)}})});
function chips(el,lista,sel,cb){el.innerHTML=lista.map(function(x){return '<button type="button"'+(x===sel?' class="on"':'')+'>'+esc(x)+'</button>'}).join('');el.querySelectorAll('button').forEach(function(b){b.onclick=function(){el.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b)});cb(b.textContent)}})}
function dosToques(b,txt,fn){if(b.dataset.seg!=='1'){b.dataset.seg='1';b.dataset.txt=b.textContent;b.textContent=txt||'¿Seguro?';setTimeout(function(){if(b.dataset.seg==='1'){b.dataset.seg='';b.textContent=b.dataset.txt}},4000);return}b.dataset.seg='';b.disabled=true;fn()}

// Respuestas que interesan
var api0=api;api=function(b){return api0(b).then(function(r){if(b.accion==='panel_numeros')CJ.nu=r;return r})};

// Vista del profesional
if(PRO){document.body.classList.add('cj-pro');var sm=q('.bar small');if(sm)sm.firstChild.textContent='Agenda de '+CJC.yo+' ';var kp=q('#k-prof');if(kp)kp.innerHTML='<option>'+esc(CJC.yo)+'</option>';document.title=CJC.yo+' · '+D.nombre}

// Pestañas nuevas
var BASE=['agenda','opiniones','clientes','numeros','trabajos'],MIAS=PRO?[]:[['caja','Caja'],['productos','Productos'],['equipo','Equipo']];
var tabs=q('.tabs'),main=q('main');
MIAS.forEach(function(t){var b=document.createElement('button');b.dataset.tab='cj-'+t[0];b.textContent=t[1];var ref=tabs.querySelector('[data-tab="trabajos"]');tabs.insertBefore(b,ref);var d=document.createElement('div');d.id='cj-'+t[0];d.className='cj-sec';d.style.display='none';main.appendChild(d)});
function mostrarMia(id){MIAS.forEach(function(t){var d=q('#cj-'+t[0]);if(d)d.style.display=('cj-'+t[0])===id?'':'none'})}
tabs.querySelectorAll('button').forEach(function(b){
 if(/^cj-/.test(b.dataset.tab)){b.onclick=function(){tabs.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b)});BASE.forEach(function(id){var e=q('#'+id);if(e)e.style.display='none'});mostrarMia(b.dataset.tab);if(b.dataset.tab==='cj-caja')caja();if(b.dataset.tab==='cj-productos')productos();if(b.dataset.tab==='cj-equipo'){equipo();historial()}}}
 else b.addEventListener('click',function(){mostrarMia('')})});
function visible(id){var e=q('#'+id);return e&&e.style.display!=='none'}

// Botón de venta en la agenda
var acc=q('#agenda .acciones');if(acc){var bv=document.createElement('button');bv.className='btn sec';bv.textContent='Vender producto';bv.onclick=function(){venta()};acc.insertBefore(bv,acc.firstChild)}

// Agenda: cobrar cada turno
var tarjeta0=tarjeta;tarjeta=function(t){var h=tarjeta0(t);if(t.estado!=='Llegó')return h;
 var c=t.cobrado,x;
 if(c!=null&&c!=='')x='<span class="cj-ok">Cobrado '+plata(c)+(t.medio?' · '+esc(t.medio):'')+'</span>'+(t.precio&&+c<t.precio?'<button data-cj-cob="'+esc(t.id)+'">Cobrar resto</button>':'');
 else x='<button class="si" data-cj-cob="'+esc(t.id)+'">Cobrar'+(t.precio?' '+plata(t.precio):'')+'</button>';
 var i=h.lastIndexOf('</div></div>');return i>0?h.slice(0,i)+x+h.slice(i):h};
var pintar0=pintar;pintar=function(){pintar0();document.querySelectorAll('#cols [data-cj-cob]').forEach(function(b){b.onclick=function(){var t=(A.turnos||[]).filter(function(x){return x.id===b.dataset.cjCob})[0];if(t)cobrar(t)}});if(visible('cj-caja')&&(!CJ.dia||CJ.dia.iso!==dia))caja()};
function cobrar(t,alFin){CJ.cob={t:t,fin:alFin};var ya=+t.cobrado||0,falta=Math.max(0,(t.precio||0)-ya);
 q('#cj-cob-info').innerHTML='<b>'+esc(t.nombre||'')+'</b> · '+esc(t.servicio||'')+(t.profesional?' · '+esc(t.profesional):'')+'<br>'+(t.precio?'Precio '+plata(t.precio):'Sin precio cargado')+(ya?' · ya cobrado '+plata(ya):'');
 q('#cj-cob-monto').value=falta||'';q('#cj-cob-prop').value='';q('#cj-cob-notas').value='';q('#cj-cob-gift').value='';q('#cj-cob-err').textContent='';CJ.medio='Efectivo';q('#cj-cob-gc').style.display='none';
 chips(q('#cj-cob-medios'),CJC.medios,'Efectivo',function(m){CJ.medio=m;q('#cj-cob-gc').style.display=m==='Gift card'?'':'none'});abrir('#cj-m-cob');setTimeout(function(){q('#cj-cob-monto').focus()},80)}
q('#cj-cob-ok').onclick=function(){var b=this,c=CJ.cob;if(!c)return;b.disabled=true;q('#cj-cob-err').textContent='';
 api({accion:'panel_cj_cobrar',id:c.t.id,monto:num(q('#cj-cob-monto').value),propina:num(q('#cj-cob-prop').value),medio:CJ.medio,gift:q('#cj-cob-gift').value,notas:q('#cj-cob-notas').value}).then(function(r){b.disabled=false;if(!r.ok){q('#cj-cob-err').textContent=r.error;return}modalCerrar(q('#cj-m-cob'));alertar('cobro guardado');cargar();if(visible('cj-caja'))caja()}).catch(function(){b.disabled=false;q('#cj-cob-err').textContent='Sin conexión. No se guardó.'})};

// Venta de productos
function venta(){CJ.cant={};CJ.vm='Efectivo';q('#cj-v-err').textContent='';q('#cj-v-cli').value='';q('#cj-v-lista').innerHTML='<div class="cj-vacio">Cargando…</div>';abrir('#cj-m-venta');
 q('#cj-v-pw').style.display=PRO?'none':'';q('#cj-v-prof').innerHTML='<option value="">Nadie en especial</option>'+D.profes.map(function(p){return '<option>'+esc(p)+'</option>'}).join('');
 chips(q('#cj-v-medios'),CJC.medios.filter(function(m){return m!=='Gift card'}),'Efectivo',function(m){CJ.vm=m});
 api({accion:'panel_cj_productos'}).then(function(r){if(!r.ok){q('#cj-v-lista').innerHTML='<div class="err">'+esc(r.error)+'</div>';return}CJ.prods=r.productos;pintarVenta()}).catch(function(){q('#cj-v-lista').innerHTML='<div class="err">Sin conexión.</div>'})}
function pintarVenta(){var ps=(CJ.prods||[]).filter(function(p){return p.activo&&p.tipo!=='Insumo'});
 if(!ps.length){q('#cj-v-lista').innerHTML='<div class="cj-vacio">Todavía no hay productos a la venta.'+(PRO?' Pedile a quien administra que los cargue.':' Cargalos en la pestaña Productos.')+'</div>';q('#cj-v-tot').innerHTML='';return}
 q('#cj-v-lista').innerHTML=ps.map(function(p,i){var n=CJ.cant[p.producto]||0;return '<div class="cj-pr"><div class="q">'+esc(p.producto)+'<small>'+plata(p.precio)+(p.stock!==null?' · quedan '+p.stock:'')+'</small></div><button data-vm="'+i+'" aria-label="Menos">−</button><b>'+n+'</b><button data-vp="'+i+'" aria-label="Más">+</button></div>'}).join('');
 q('#cj-v-lista').querySelectorAll('[data-vp],[data-vm]').forEach(function(b){b.onclick=function(){var p=ps[+(b.dataset.vp||b.dataset.vm)],n=CJ.cant[p.producto]||0;n+=b.dataset.vp!=null?1:-1;if(n<0)n=0;if(p.stock!==null&&n>p.stock)n=p.stock;CJ.cant[p.producto]=n;pintarVenta()}});
 var tot=0,cu=0;ps.forEach(function(p){var n=CJ.cant[p.producto]||0;tot+=n*p.precio;cu+=n});q('#cj-v-tot').innerHTML='<div class="t"><span>'+cu+' producto'+(cu===1?'':'s')+'</span><span>'+plata(tot)+'</span></div>'}
q('#cj-v-ok').onclick=function(){var b=this,items=Object.keys(CJ.cant).filter(function(k){return CJ.cant[k]>0}).map(function(k){return {producto:k,cant:CJ.cant[k]}});
 if(!items.length){q('#cj-v-err').textContent='Sumá al menos un producto con el +.';return}b.disabled=true;q('#cj-v-err').textContent='';
 api({accion:'panel_cj_venta',items:items,medio:CJ.vm,cliente:q('#cj-v-cli').value,profesional:q('#cj-v-prof').value,fecha:visible('cj-caja')&&CJ.dia?CJ.dia.iso:''}).then(function(r){b.disabled=false;if(!r.ok){q('#cj-v-err').textContent=r.error;return}modalCerrar(q('#cj-m-venta'));alertar('venta guardada · '+plata(r.total)+(r.bajos&&r.bajos.length?' · queda poco de '+r.bajos.join(', '):''));if(visible('cj-caja'))caja();if(visible('cj-productos'))productos()}).catch(function(){b.disabled=false;q('#cj-v-err').textContent='Sin conexión. No se guardó.'})};

// Caja del día
function caja(){var d=q('#cj-caja');if(!CJ.dia)d.innerHTML='<div class="cj-vacio">Cargando la caja…</div>';else d.style.opacity=.55;
 api({accion:'panel_cj_dia',fecha:dia||''}).then(function(r){d.style.opacity=1;if(!r.ok){d.innerHTML='<div class="err">'+esc(r.error)+'</div>';return}CJ.dia=r;pintarCaja()}).catch(function(){d.style.opacity=1})}
function pintarCaja(){var r=CJ.dia,t=r.tot,pm=t.porMedio,ci=r.cierre,h='';
 h+='<h2><span>Caja · '+(r.iso===r.hoy?'Hoy, ':'')+esc(r.label)+(ci?'<span class="cj-est">Cerrada</span>':'<span class="cj-est ab">Abierta</span>')+'</span></h2>';
 h+='<p class="ay">Lo que entró de verdad: turnos cobrados, señas y productos. Cambiá de día con las flechas de arriba.</p>';
 h+='<div class="kpis"><div><small>Cobrado</small><b>'+plata(t.cobrado+t.propinas)+'</b></div><div><small>En efectivo</small><b>'+plata(t.efectivo)+'</b></div><div><small>Otros medios</small><b>'+plata(t.cobrado+t.propinas-t.efectivo)+'</b></div><div><small>Gastos</small><b>'+plata(t.gastos)+'</b></div></div>';
 var med=Object.keys(pm);if(med.length)h+='<div class="stats">'+med.map(function(m){return '<span>'+esc(m)+' '+plata(pm[m])+'</span>'}).join('')+(t.propinas?'<span>Propinas '+plata(t.propinas)+'</span>':'')+(t.productos?'<span>Productos '+plata(t.productos)+'</span>':'')+(t.senas?'<span>Señas '+plata(t.senas)+'</span>':'')+'</div>';
 if(!ci)h+='<div class="cj-bts"><button class="btn" id="cj-b-cierre">Cerrar caja</button><button class="btn sec" id="cj-b-venta">+ Venta de producto</button><button class="btn sec" id="cj-b-gasto">+ Gasto</button></div>';
 else{var dif=ci.dif;h+='<div class="cj-res"><div><span>Efectivo esperado</span><b>'+plata(ci.esperado)+'</b></div><div><span>Efectivo contado</span><b>'+plata(ci.contado)+'</b></div><div class="t"><span>Diferencia</span><span class="'+(dif<0?'cj-mal':dif>0?'cj-bien':'')+'">'+(dif<0?'Falta ':dif>0?'Sobra ':'')+plata(Math.abs(dif))+'</span></div>'+(ci.notas?'<div><small>'+esc(ci.notas)+'</small></div>':'')+'<div><small>Cerró '+esc(ci.quien)+' a las '+esc(ci.hora)+'</small><button class="mini" id="cj-b-reabrir" style="background:none;border:0">Reabrir</button></div></div>'}
 if(r.sinCobrar.length){h+='<h2>Atendidos sin cobrar</h2><p class="ay">Llegaron pero todavía no se anotó cuánto pagaron.</p>'+r.sinCobrar.map(function(s,i){return '<div class="cj-row"><div class="q"><b>'+esc(s.hora)+' · '+esc(s.nombre)+'</b><small>'+esc(s.servicio)+' · '+esc(s.profesional)+'</small></div><span class="m">'+(s.precio?plata(s.precio):'')+'</span>'+(ci?'':'<button class="si" data-cj-sc="'+i+'">Cobrar</button>')+'</div>'}).join('')}
 h+='<h2>Cobros<small style="font-weight:500;color:var(--mut);font-size:12px">'+t.n+'</small></h2>';
 h+=r.cobros.length?r.cobros.map(function(c){var det=c.tipo==='Producto'?c.detalle+(c.cant>1?' × '+c.cant:''):c.detalle;return '<div class="cj-row'+(c.anulado?' anul':'')+'"><div class="q"><b>'+esc(det)+(c.cliente?' · '+esc(c.cliente):'')+'</b><small>'+esc(c.hora)+' · '+esc(c.tipo)+(c.prof?' · '+esc(c.prof):'')+' · '+esc(c.medio)+(c.propina?' · propina '+plata(c.propina):'')+(c.anulado?' · anulado':'')+(c.quien&&c.quien!=='Dueño'?' · cobró '+esc(c.quien):'')+'</small></div><span class="m">'+plata(c.monto)+'</span>'+(!c.anulado&&!ci?'<button data-cj-an="'+esc(c.id)+'">Anular</button>':'')+'</div>'}).join(''):'<div class="cj-vacio">Todavía no hay cobros este día.</div>';
 h+='<h2>Gastos</h2>';
 h+=r.gastos.length?r.gastos.map(function(g){return '<div class="cj-row"><div class="q"><b>'+esc(g.concepto)+'</b><small>'+esc(g.cat)+' · '+esc(g.medio)+(g.notas?' · '+esc(g.notas):'')+'</small></div><span class="m">'+plata(g.monto)+'</span>'+(!ci?'<button data-cj-gb="'+esc(g.id)+'">Borrar</button>':'')+'</div>'}).join(''):'<div class="cj-vacio">Sin gastos este día.</div>';
 h+='<p class="ay" style="margin-top:14px">Todo queda también en las pestañas Cobros, Gastos y Cierres_Caja de tu planilla.</p>';
 var d=q('#cj-caja');d.innerHTML=h;
 if(q('#cj-b-cierre'))q('#cj-b-cierre').onclick=cierre;if(q('#cj-b-venta'))q('#cj-b-venta').onclick=venta;if(q('#cj-b-gasto'))q('#cj-b-gasto').onclick=gasto;
 if(q('#cj-b-reabrir'))q('#cj-b-reabrir').onclick=function(){var b=this;dosToques(b,'¿Reabrir?',function(){api({accion:'panel_cj_reabrir',fecha:r.iso}).then(function(x){if(!x.ok)alertar(x.error);caja()})})};
 d.querySelectorAll('[data-cj-sc]').forEach(function(b){b.onclick=function(){var s=r.sinCobrar[+b.dataset.cjSc];cobrar({id:s.id,nombre:s.nombre,servicio:s.servicio,profesional:s.profesional,precio:s.precio,cobrado:''})}});
 d.querySelectorAll('[data-cj-an]').forEach(function(b){b.onclick=function(){dosToques(b,'¿Anular?',function(){api({accion:'panel_cj_anular',id:b.dataset.cjAn}).then(function(x){if(!x.ok)alertar(x.error);caja();cargar()})})}});
 d.querySelectorAll('[data-cj-gb]').forEach(function(b){b.onclick=function(){dosToques(b,'¿Borrar?',function(){api({accion:'panel_cj_gasto_borrar',id:b.dataset.cjGb}).then(function(x){if(!x.ok)alertar(x.error);caja()})})}})}
function gasto(){q('#cj-g-con').value='';q('#cj-g-monto').value='';q('#cj-g-notas').value='';q('#cj-g-err').textContent='';CJ.gm='Efectivo';
 q('#cj-g-cat').innerHTML=CJC.cats.map(function(c){return '<option>'+esc(c)+'</option>'}).join('');chips(q('#cj-g-medios'),CJC.medios.filter(function(m){return m!=='Gift card'}),'Efectivo',function(m){CJ.gm=m});abrir('#cj-m-gasto')}
q('#cj-g-ok').onclick=function(){var b=this;b.disabled=true;q('#cj-g-err').textContent='';api({accion:'panel_cj_gasto',fecha:CJ.dia?CJ.dia.iso:'',concepto:q('#cj-g-con').value,monto:num(q('#cj-g-monto').value),cat:q('#cj-g-cat').value,medio:CJ.gm,notas:q('#cj-g-notas').value}).then(function(r){b.disabled=false;if(!r.ok){q('#cj-g-err').textContent=r.error;return}modalCerrar(q('#cj-m-gasto'));caja()}).catch(function(){b.disabled=false;q('#cj-g-err').textContent='Sin conexión. No se guardó.'})};
function cierre(){var r=CJ.dia;q('#cj-c-ini').value=r.fondo||0;q('#cj-c-cont').value='';q('#cj-c-notas').value='';q('#cj-c-err').textContent='';
 q('#cj-c-aviso').innerHTML=r.sinCobrar.length?'<div class="cj-bajo">Hay '+r.sinCobrar.length+' turno'+(r.sinCobrar.length===1?'':'s')+' atendido'+(r.sinCobrar.length===1?'':'s')+' sin cobrar. Si ya pagaron, cobralos antes de cerrar.</div>':'';calcCierre();abrir('#cj-m-cierre')}
function calcCierre(){var t=CJ.dia.tot,ini=num(q('#cj-c-ini').value),esp=ini+t.efectivo-t.gastosEf,cv=q('#cj-c-cont').value.trim(),c=num(cv),dif=c-esp;
 q('#cj-c-res').innerHTML='<div><span>Efectivo al abrir</span><span>'+plata(ini)+'</span></div><div><span>+ Cobrado en efectivo</span><span>'+plata(t.efectivo)+'</span></div><div><span>− Gastos en efectivo</span><span>'+plata(t.gastosEf)+'</span></div><div class="t"><span>Tendría que haber</span><span>'+plata(esp)+'</span></div>'+(cv?'<div class="t"><span>Diferencia</span><span class="'+(dif<0?'cj-mal':dif>0?'cj-bien':'')+'">'+(dif<0?'Falta ':dif>0?'Sobra ':'Justo · ')+plata(Math.abs(dif))+'</span></div>':'')}
q('#cj-c-ini').oninput=calcCierre;q('#cj-c-cont').oninput=calcCierre;
q('#cj-c-ok').onclick=function(){var b=this;if(!q('#cj-c-cont').value.trim()){q('#cj-c-err').textContent='Contá el efectivo y escribí cuánto hay.';return}b.disabled=true;q('#cj-c-err').textContent='';
 api({accion:'panel_cj_cierre',fecha:CJ.dia.iso,inicial:num(q('#cj-c-ini').value),contado:num(q('#cj-c-cont').value),notas:q('#cj-c-notas').value}).then(function(r){b.disabled=false;if(!r.ok){q('#cj-c-err').textContent=r.error;return}modalCerrar(q('#cj-m-cierre'));caja()}).catch(function(){b.disabled=false;q('#cj-c-err').textContent='Sin conexión. No se cerró.'})};

// Productos e insumos
function productos(){var d=q('#cj-productos');if(!CJ.prods)d.innerHTML='<div class="cj-vacio">Cargando…</div>';
 api({accion:'panel_cj_productos'}).then(function(r){if(!r.ok){d.innerHTML='<div class="err">'+esc(r.error)+'</div>';return}CJ.prods=r.productos;CJ.movs=r.movs||[];pintarProductos()})}
function pintarProductos(){var ps=CJ.prods,bajos=ps.filter(function(p){return p.bajo&&p.activo}),h='<h2><span>Productos e insumos</span><button class="btn" style="width:auto;padding:9px 14px;font-size:14px" id="cj-b-np">+ Producto</button></h2><p class="ay">Lo que vendés y lo que usás para trabajar. El stock baja solo con cada venta y sube cuando cargás una compra.</p>';
 if(bajos.length)h+='<div class="cj-bajo"><b>Queda poco:</b> '+bajos.map(function(p){return esc(p.producto)+' ('+p.stock+')'}).join(', ')+'</div>';
 h+='<div class="cj-bts"><button class="btn sec" id="cj-b-vp">Vender producto</button></div>';
 h+=ps.length?ps.map(function(p,i){return '<div class="cj-row'+(p.activo?'':' anul')+'"><div class="q"><b>'+esc(p.producto)+'</b><small>'+esc(p.tipo)+(p.tipo!=='Insumo'?' · '+plata(p.precio):'')+(p.costo?' · costo '+plata(p.costo):'')+(p.activo?'':' · inactivo')+'</small></div><span class="m'+(p.bajo?' cj-mal':'')+'">'+(p.stock===null?'–':p.stock)+(p.unidad?' '+esc(p.unidad):'')+'</span><button class="si" data-cj-st="'+i+'">Stock</button><button data-cj-ed="'+i+'">Editar</button></div>'}).join(''):'<div class="cj-vacio">Todavía no cargaste productos. Tocá “+ Producto”.</div>';
 if(CJ.movs.length)h+='<h2>Últimos movimientos</h2>'+CJ.movs.map(function(m){return '<div class="cj-hi"><b>'+esc(m.producto)+'</b> '+(m.cant>0?'+':'')+m.cant+' · '+esc(m.motivo)+'<small>'+esc(m.f)+' · '+esc(m.quien)+(m.det?' · '+esc(m.det):'')+'</small></div>'}).join('');
 var d=q('#cj-productos');d.innerHTML=h;q('#cj-b-np').onclick=function(){producto(null)};q('#cj-b-vp').onclick=venta;
 d.querySelectorAll('[data-cj-ed]').forEach(function(b){b.onclick=function(){producto(CJ.prods[+b.dataset.cjEd])}});
 d.querySelectorAll('[data-cj-st]').forEach(function(b){b.onclick=function(){stock(CJ.prods[+b.dataset.cjSt])}})}
function producto(p){CJ.editar=p?p.producto:'';q('#cj-p-tit').textContent=p?'Editar producto':'Nuevo producto';q('#cj-p-tipo').innerHTML=CJC.tipos.map(function(t){return '<option>'+esc(t)+'</option>'}).join('');
 q('#cj-p-nom').value=p?p.producto:'';q('#cj-p-tipo').value=p?p.tipo:'Venta';q('#cj-p-uni').value=p?p.unidad:'';q('#cj-p-precio').value=p&&p.precio?p.precio:'';q('#cj-p-costo').value=p&&p.costo?p.costo:'';q('#cj-p-stock').value='';q('#cj-p-min').value=p&&p.min?p.min:'';q('#cj-p-act').checked=p?p.activo:true;
 q('#cj-p-sw').style.display=p?'none':'';q('#cj-p-err').textContent='';abrir('#cj-m-prod')}
q('#cj-p-ok').onclick=function(){var b=this;b.disabled=true;q('#cj-p-err').textContent='';api({accion:'panel_cj_producto',original:CJ.editar,producto:q('#cj-p-nom').value,tipo:q('#cj-p-tipo').value,unidad:q('#cj-p-uni').value,precio:num(q('#cj-p-precio').value),costo:num(q('#cj-p-costo').value),stock:num(q('#cj-p-stock').value),min:num(q('#cj-p-min').value),activo:q('#cj-p-act').checked}).then(function(r){b.disabled=false;if(!r.ok){q('#cj-p-err').textContent=r.error;return}modalCerrar(q('#cj-m-prod'));productos()}).catch(function(){b.disabled=false;q('#cj-p-err').textContent='Sin conexión. No se guardó.'})};
function stock(p){CJ.sprod=p;q('#cj-s-tit').textContent=p.producto;q('#cj-s-act').textContent='Stock actual: '+(p.stock===null?'sin cargar':p.stock+(p.unidad?' '+p.unidad:''));q('#cj-s-cant').value='';q('#cj-s-costo').value='';q('#cj-s-det').value='';q('#cj-s-err').textContent='';
 q('#cj-s-medio').innerHTML=CJC.medios.filter(function(m){return m!=='Gift card'}).map(function(m){return '<option>'+esc(m)+'</option>'}).join('');
 var set=function(m){CJ.smot=m;q('#cj-s-compra').style.display=m==='Compra'?'':'none';q('#cj-s-lc').textContent=m==='Conteo'?'Cuántos hay ahora (contados)':m==='Compra'?'Cuántos entraron':'Cuántos salieron'};
 chips(q('#cj-s-mot'),['Compra','Uso','Vencido o roto','Conteo'],'Compra',set);set('Compra');abrir('#cj-m-stock')}
q('#cj-s-ok').onclick=function(){var b=this;b.disabled=true;q('#cj-s-err').textContent='';api({accion:'panel_cj_stock',producto:CJ.sprod.producto,motivo:CJ.smot,cant:q('#cj-s-cant').value.replace(/[^0-9]/g,''),costo:num(q('#cj-s-costo').value),medio:q('#cj-s-medio').value,gasto:q('#cj-s-gasto').checked,detalle:q('#cj-s-det').value}).then(function(r){b.disabled=false;if(!r.ok){q('#cj-s-err').textContent=r.error;return}modalCerrar(q('#cj-m-stock'));productos()}).catch(function(){b.disabled=false;q('#cj-s-err').textContent='Sin conexión. No se guardó.'})};

// Equipo: links por profesional + historial
function equipo(){var d=q('#cj-equipo');if(!CJ.eq)d.innerHTML='<div class="cj-vacio">Cargando…</div><div id="cj-hi"></div>';
 api({accion:'panel_cj_equipo'}).then(function(r){if(!r.ok)return;CJ.eq=r.profes;pintarEquipo()})}
function pintarEquipo(){var h='<h2>Acceso de cada profesional</h2><p class="ay">Cada uno entra con su propio link y ve solo su agenda, sus clientes del día, sus números y su comisión. No ve la caja, los gastos ni a los demás. Si alguien deja de trabajar, quitale el acceso.</p>';
 h+=CJ.eq.length?CJ.eq.map(function(p,i){var wa=p.link?'https://wa.me/?text='+encodeURIComponent('Hola '+p.nombre.split(' ')[0]+'! Este es tu acceso al panel de '+D.nombre+' para ver tu agenda y tu comisión: '+p.link+' (es personal, no lo compartas).'):'';
  return '<div class="cj-row'+(p.activo?'':' anul')+'"><div class="q"><b>'+esc(p.nombre)+'</b><small>'+(p.esp?esc(p.esp)+' · ':'')+(p.com?'comisión '+p.com+'%':'sin comisión cargada')+(p.activo?'':' · inactivo')+'</small>'+(p.link?'<div class="cj-link">'+esc(p.link)+'</div>':'')+'</div>'+
  (p.link?'<a class="si" href="'+esc(wa)+'" target="_blank" rel="noopener">Mandar por WhatsApp</a><button data-cj-cp="'+i+'">Copiar</button><button data-cj-ac="'+i+'" data-op="quitar">Quitar acceso</button>':'<button class="si" data-cj-ac="'+i+'" data-op="crear">Crear link</button>')+'</div>'}).join(''):'<div class="cj-vacio">No hay profesionales cargados.</div>';
 h+='<p class="ay" style="margin-top:8px">La comisión se carga en la columna “Comisión %” de la pestaña Profesionales de tu planilla.</p><div id="cj-hi"></div>';
 var d=q('#cj-equipo'),hi=q('#cj-hi'),viejo=hi?hi.innerHTML:'';d.innerHTML=h;q('#cj-hi').innerHTML=viejo;
 d.querySelectorAll('[data-cj-cp]').forEach(function(b){b.onclick=function(){var l=CJ.eq[+b.dataset.cjCp].link;try{navigator.clipboard.writeText(l);b.textContent='Copiado'}catch(e){prompt('Copiá el link',l)}}});
 d.querySelectorAll('[data-cj-ac]').forEach(function(b){b.onclick=function(){var p=CJ.eq[+b.dataset.cjAc],op=b.dataset.op,go=function(){b.disabled=true;api({accion:'panel_cj_acceso',profesional:p.nombre,op:op}).then(function(r){if(!r.ok)alertar(r.error);equipo();historial()})};if(op==='quitar')dosToques(b,'¿Quitar?',go);else go()}})}
function historial(){api({accion:'panel_cj_historial',quien:CJ.hq,n:CJ.hn}).then(function(r){var e=q('#cj-hi');if(!r.ok||!e)return;
 var h='<h2 style="margin-top:26px"><span>Historial de cambios</span><select id="cj-hq" style="width:auto;max-width:220px;padding:7px 10px;font-size:13px"><option value="">Todos</option>'+r.quienes.map(function(x){return '<option'+(x===CJ.hq?' selected':'')+'>'+esc(x)+'</option>'}).join('')+'</select></h2><p class="ay">Cada cambio hecho desde el panel: quién lo hizo, qué y cuándo. También queda en la pestaña Historial de la planilla.</p>';
 h+=r.filas.length?r.filas.map(function(f){return '<div class="cj-hi"><b>'+esc(f.que)+'</b> · '+esc(f.det)+'<small>'+esc(f.f)+' · '+esc(f.quien)+'</small></div>'}).join(''):'<div class="cj-vacio">Todavía no hay cambios anotados.</div>';
 if(r.mas)h+='<button class="link" id="cj-hm">Ver más</button>';e.innerHTML=h;
 q('#cj-hq').onchange=function(){CJ.hq=this.value;CJ.hn=80;historial()};if(q('#cj-hm'))q('#cj-hm').onclick=function(){CJ.hn+=200;historial()}})}

// Números: suma lo cobrado de verdad, gastos y resultado
var nu=q('#nu');if(nu)new MutationObserver(function(){var r=CJ.nu;if(!r||!r.ok||q('#cj-nu')||!nu.firstChild)return;var c=r.caja,T=r.total,h='';
 if(PRO){h='<div id="cj-nu"><h2 style="margin-top:20px">Lo tuyo</h2><table class="tabla"><tr><td>Facturado por tus servicios</td><td>'+plata(T.plata)+'</td></tr>'+(T.comision?'<tr><td>Tu comisión</td><td><b>'+plata(T.comision)+'</b></td></tr>':'')+(c&&c.propinas?'<tr><td>Propinas</td><td>'+plata(c.propinas)+'</td></tr>':'')+(c&&c.productos?'<tr><td>Productos que vendiste</td><td>'+plata(c.productos)+'</td></tr>':'')+'</table></div>'}
 else if(c){var res=c.cobrado-c.gastos-(T.comision||0);
  h='<div id="cj-nu"><h2 style="margin-top:20px">Caja del período</h2><table class="tabla"><tr><th>Medio</th><th>Entró</th></tr>'+c.porMedio.map(function(m){return '<tr><td>'+esc(m.medio)+'</td><td>'+plata(m.monto)+'</td></tr>'}).join('')+'<tr class="tot"><td>Total (con propinas)</td><td>'+plata(c.cobrado+c.propinas)+'</td></tr></table>';
  h+='<table class="tabla" style="margin-top:10px"><tr><td>Cobrado sin propinas</td><td>'+plata(c.cobrado)+'</td></tr>'+(c.productos?'<tr><td>de eso, productos</td><td>'+plata(c.productos)+'</td></tr>':'')+'<tr><td>− Gastos</td><td>'+plata(c.gastos)+'</td></tr>'+(T.comision?'<tr><td>− Comisiones</td><td>'+plata(T.comision)+'</td></tr>':'')+'<tr class="tot"><td>Te queda</td><td class="'+(res<0?'cj-mal':'')+'">'+(res<0?'-':'')+plata(Math.abs(res))+'</td></tr></table>';
  if(c.gastosPor.length)h+='<h2 style="margin-top:20px">Gastos por tipo</h2><table class="tabla"><tr><th>Tipo</th><th>Monto</th></tr>'+c.gastosPor.map(function(g){return '<tr><td>'+esc(g.cat)+'</td><td>'+plata(g.monto)+'</td></tr>'}).join('')+'</table>';
  var pp=Object.keys(c.propinasPor||{});if(pp.length)h+='<h2 style="margin-top:20px">Propinas por profesional</h2><table class="tabla"><tr><th>'+esc(D.txt.prof)+'</th><th>Propinas</th></tr>'+pp.map(function(k){return '<tr><td>'+esc(k)+'</td><td>'+plata(c.propinasPor[k])+'</td></tr>'}).join('')+'</table>';
  h+='</div>'}
 if(T&&T.sinCobrar)h+='<div style="font-size:12px;color:var(--mut);margin-top:8px">'+T.sinCobrar+' turno'+(T.sinCobrar===1?'':'s')+' atendido'+(T.sinCobrar===1?'':'s')+' no se cobr'+(T.sinCobrar===1?'ó':'aron')+' en el panel: en Facturado cuentan con su precio de lista.</div>';
 if(h)nu.insertAdjacentHTML('beforeend',h)}).observe(nu,{childList:true});
})();`;
