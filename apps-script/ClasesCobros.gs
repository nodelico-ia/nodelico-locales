// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Clases: cobros, presente con QR y números (va con Clases.gs)
// · Cobros: cuota mensual por alumno, quién pagó y quién debe, ingresos del mes, packs y clases sueltas,
//   recordatorio por WhatsApp (link armado, lo manda el estudio) y comprobante.
// · Presente con QR: un QR fijo en la entrada. El alumno lo escanea, entra con su cuenta y queda presente
//   en la clase que está por empezar (si no estaba anotado y hay lugar, lo anota).
// · Números: ocupación por clase y por horario, asistencia, alumnos que dejaron de venir y pago a cada profe.
// Pestaña nueva Cobros; columnas nuevas Alumnos › "Cuota mensual" y Clases › "Pago al profe".
// Se arman solas la primera vez que se abre Cobros o Números (cxPreparar_). Datos mínimos (Ley 25.326).
// Ganchos en Clases.gs: clManejar_ (cxManejar_), clHtmlPanel_ (cxPanel_) y clHtmlPagina_ (cxPagina_).
// ════════════════════════════════════════════════════════════════════════════
const CX_COB_COLS = ['ID', 'Fecha', 'Mes', 'Tipo', 'WhatsApp', 'Nombre', 'Detalle', 'Monto', 'Medio', 'Estado', 'Registró', 'Notas'];
const CX_TIPOS = ['Cuota', 'Pack', 'Clase suelta', 'Otro'];
const CX_MEDIOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Otro'];
const CX_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CX_CFG = [
  ['clases_cuota_dia', 'Las cuotas vencen el día', 10, 'Día del mes (1 a 28). Después de ese día el panel muestra quién debe.'],
  ['clases_cobro_alias', 'Alias o CBU para cobrar', '', 'Va en el recordatorio de cuota que mandás por WhatsApp.'],
  ['clases_cobro_link', 'Link de pago (opcional)', '', 'Mercado Pago u otro (https://...). Va en el recordatorio.'],
  ['clases_pagar_vacias', 'Pagar al profe las clases sin alumnos', 'No', 'No: una clase sin nadie anotado no cuenta como dada.', ['Sí', 'No']]
];
const CX_ACCIONES = ['panel_cl_cobros', 'panel_cl_cobrar', 'panel_cl_cobro_anular', 'panel_cl_cuota', 'panel_cl_numeros', 'panel_cl_tarifa', 'cl_presente', 'cl_mi_cuota'];

// ── Utilidades ──
function cxMes_(iso) { return String(iso || '').slice(0, 7); }
function cxMesLabel_(mes) { const p = String(mes).split('-'); return (CX_MESES[+p[1] - 1] || '') + ' ' + p[0]; }
function cxMesMover_(mes, n) { const p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
function cxFinMes_(mes) { return tuSumarDias_(cxMesMover_(mes, 1) + '-01', -1); }
function cxDiaVence_(D) { return Math.min(Math.max(tuNum_(clCfg_(D, 'clases_cuota_dia', 10)) || 10, 1), 28); }
function cxQr_(slug) { return Utilities.computeHmacSha256Signature('qrp|' + slug, tuSecreto_()).map(x => ('0' + (x & 255).toString(16)).slice(-2)).join('').slice(0, 8); }
function cxTexto_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@]+/, '').trim().slice(0, n || 80); }
function cxAlias_(D) { return String(clCfg_(D, 'clases_cobro_alias', '') || D.cfg.sena_alias || D.cfg.alias_pago || '').trim(); }
function cxId_(p) { return p + '-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10); }

function cxCobros_(ss) {
  return nlLeer_(ss, 'Cobros').filter(r => r.ID).map(r => {
    const iso = tuIsoDe_(r.Fecha), m = String(r.Mes || '').trim();
    return { id: String(r.ID), iso, mes: /^\d{4}-\d{2}$/.test(m) ? m : cxMes_(iso), tipo: String(r.Tipo || 'Otro'), wa: tuWa_(r.WhatsApp), nombre: r.Nombre || '', detalle: r.Detalle || '',
      monto: tuNum_(r.Monto), medio: r.Medio || '', anulado: /anul/i.test(r.Estado || ''), notas: r.Notas || '' };
  });
}
function cxCuotas_(ss) { const m = {}; nlLeer_(ss, 'Alumnos').forEach(r => { const w = tuWa_(r.WhatsApp); if (w) m[w] = tuNum_(r['Cuota mensual']); }); return m; }
// "8000" = por clase dada · "1500 por alumno" = por alumno presente
function cxTarifa_(txt) { const t = String(txt || ''), n = tuNum_(t); return n ? { monto: n, porAlumno: /alumn|persona|presente|cabeza/i.test(t), txt: t.trim() } : null; }

// ── Planilla: pestaña Cobros, columnas y configuración (idempotente) ──
function cxPreparar_(ss) {
  const hecho = [];
  if (!ss.getSheetByName('Cobros')) {
    const prev = C.accent; C.accent = CL_ACCENT;
    try {
      tabla(ss, 'Cobros', 'Cobros', 'Lo que cobró el estudio: cuotas, packs y clases sueltas. Lo llena el panel (pestaña Cobros). Para anular, Estado = Anulado.', [
        { n: 'ID', w: 150, muted: true }, { n: 'Fecha', w: 100, textoPlano: true }, { n: 'Mes', w: 90, textoPlano: true }, { n: 'Tipo', w: 110, lista: CX_TIPOS }, { n: 'WhatsApp', w: 140, textoPlano: true },
        { n: 'Nombre', w: 170, bold: true }, { n: 'Detalle', w: 200 }, { n: 'Monto', w: 110, precio: true }, { n: 'Medio', w: 120, lista: CX_MEDIOS },
        { n: 'Estado', w: 100, estados: { 'OK': C.green, 'Anulado': C.grey } }, { n: 'Registró', w: 100 }, { n: 'Notas', w: 240, wrap: true }], [], {});
    } finally { C.accent = prev; }
    hecho.push('Cobros');
  }
  if (cxColumna_(ss.getSheetByName('Alumnos'), 'Cuota mensual', '"$" #,##0', 120)) hecho.push('Alumnos › Cuota mensual');
  if (cxColumna_(ss.getSheetByName('Clases'), 'Pago al profe', '@', 150)) hecho.push('Clases › Pago al profe');
  const cf = ss.getSheetByName('Configuración');
  if (cf) {
    const claves = cf.getRange(1, 1, cf.getLastRow(), 1).getValues().map(r => String(r[0])), faltan = CX_CFG.filter(f => claves.indexOf(f[0]) < 0);
    if (faltan.length) {
      let row = cf.getLastRow() + 1;
      if (cf.getMaxRows() < row + faltan.length + 2) cf.insertRowsAfter(cf.getMaxRows(), faltan.length + 4);
      cf.getRange(row, 2, 1, 3).setValues([['Cobros de clases', '', '']]).setBackground('#FBF7F1').setFontColor(CL_ACCENT).setFontWeight('bold').setFontSize(11); cf.setRowHeight(row, 38); row++;
      faltan.forEach(f => {
        cf.getRange(row, 1, 1, 4).setValues([[f[0], f[1], f[2], f[3]]]); cf.setRowHeight(row, 32);
        const c = cf.getRange(row, 3); c.setBackground('#FFFDF9').setFontWeight('bold').setHorizontalAlignment('left');
        if (f[4]) c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(f[4], true).setAllowInvalid(false).build()); else c.clearDataValidations();
        cf.getRange(row, 4).setFontColor('#8A7F75').setFontSize(9).setWrap(true); row++;
      });
      hecho.push('config ' + faltan.length);
    }
  }
  return hecho.join(', ');
}
// Agrega una columna al final de una tabla (encabezado en la fila 3) con el mismo formato que la anterior. true si la agregó.
function cxColumna_(sh, nombre, formato, ancho) {
  if (!sh) return false;
  const h = nlEncabezados_(sh); if (h.indexOf(nombre) >= 0) return false;
  let ult = h.length; while (ult > 1 && !h[ult - 1]) ult--;
  const col = ult + 1;
  if (sh.getMaxColumns() < col) sh.insertColumnAfter(sh.getMaxColumns());
  const filas = Math.max(sh.getMaxRows() - 3, 1);
  sh.getRange(3, ult, filas + 1, 1).copyFormatToRange(sh, col, col, 3, filas + 3);
  sh.getRange(3, col).setValue(nombre);
  sh.getRange(4, col, filas, 1).setNumberFormat(formato).setFontWeight('normal').setWrap(false);
  sh.setColumnWidth(col, ancho || 120);
  return true;
}
function cxListo_(ss) { return ss.getSheetByName('Cobros') && nlEncabezados_(ss.getSheetByName('Alumnos')).indexOf('Cuota mensual') >= 0 && nlEncabezados_(ss.getSheetByName('Clases')).indexOf('Pago al profe') >= 0; }

// ── Router (lo llama clManejar_ en Clases.gs). Devuelve la respuesta o null. ──
function cxManejar_(accion, b, T, ss, D, L, CL, lock) {
  if (CX_ACCIONES.indexOf(accion) < 0) return null;
  if (/^panel_/.test(accion) && !cxListo_(ss)) lock(() => { if (!cxListo_(ss)) cxPreparar_(ss); });
  const hoy = tuHoy_();

  // ─ Página del alumno ─
  if (accion === 'cl_mi_cuota' || accion === 'cl_presente') {
    const wa = clSesion_(T, b);
    if (!wa) return { ok: false, sesion: true, error: 'Entrá con tu WhatsApp y tu PIN para seguir.' };
    if (accion === 'cl_mi_cuota') return { ok: true, cuota: cxMiCuota_(ss, D, wa, hoy) };
    if (String(b.pr || '') !== cxQr_(T.slug)) return { ok: false, error: 'Este QR no es de este estudio. Pedí en recepción que te marquen.' };
    return lock(() => cxPresente_(ss, D, L, CL, wa, String(b.k || ''), hoy));
  }

  // ─ Panel (el código ya lo validó tuManejar_) ─
  if (accion === 'panel_cl_cobros') {
    const mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : cxMes_(hoy);
    return Object.assign({ ok: true }, cxResumenCobros_(ss, D, CL, mes, hoy));
  }
  if (accion === 'panel_cl_cobrar') {
    const tipo = CX_TIPOS.indexOf(String(b.tipo)) >= 0 ? String(b.tipo) : '', medio = CX_MEDIOS.indexOf(String(b.medio)) >= 0 ? String(b.medio) : '';
    const monto = Math.round(tuNum_(b.monto)), mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : cxMes_(hoy), wa = tuWa_(b.wa);
    if (!tipo) return { ok: false, error: 'Elegí qué se cobra.' };
    if (!monto || monto > 50000000) return { ok: false, error: 'Poné el monto.' };
    if (!medio) return { ok: false, error: 'Elegí cómo pagó.' };
    if (!wa && tipo !== 'Clase suelta' && tipo !== 'Otro') return { ok: false, error: 'Elegí el alumno.' };
    const nPack = Math.max(0, Math.min(200, parseInt(b.clases, 10) || 0));
    if (tipo === 'Pack' && !nPack) return { ok: false, error: 'Poné cuántas clases trae el pack.' };
    const r = lock(() => {
      const a = wa ? clAlumno_(ss, wa) : null;
      if (wa && !a) return { ok: false, error: 'No encontré ese alumno.' };
      const nombre = a ? a.nombre : cxTexto_(b.nombre, 60);
      if (!nombre) return { ok: false, error: 'Escribí el nombre.' };
      const det = cxTexto_(b.detalle, 80) || (tipo === 'Cuota' ? 'Cuota de ' + cxMesLabel_(mes) : tipo === 'Pack' ? 'Pack ' + nPack + ' clases' : tipo);
      const id = cxId_('C');
      nlAgregar_(ss, 'Cobros', { ID: id, Fecha: tuDdmm_(hoy), Mes: mes, Tipo: tipo, WhatsApp: wa, Nombre: nombre, Detalle: det, Monto: monto, Medio: medio, Estado: 'OK', 'Registró': 'Panel' }, 'ID');
      if (a && tipo === 'Cuota' && b.fijar) clGuardarAlumno_(ss, { WhatsApp: wa, 'Cuota mensual': monto, Plan: a.plan && !/^paga por clase$/i.test(a.plan) ? undefined : 'Cuota mensual' });
      return { ok: true, id, nombre, det };
    });
    if (!r.ok) return r;
    let creditos = null;
    if (tipo === 'Pack' && wa) {
      const p = clPanel_('panel_cl_pack', { wa, clases: nPack, vence: b.vence, plan: 'Pack ' + nPack + ' clases' }, T, ss, D, L, CL, lock);
      if (!p.ok) return { ok: false, error: 'Se registró el cobro, pero no se pudo cargar el pack: ' + p.error };
      creditos = p.creditos;
    }
    const local = D.cfg.nombre_local || 'el estudio';
    return { ok: true, id: r.id, creditos, wa, texto: 'Hola ' + String(r.nombre).split(' ')[0] + '! Te confirmamos que recibimos tu pago de ' + tuPlata_(monto) + ' (' + r.det + ', ' + medio.toLowerCase() + '). ¡Gracias! ' + local + '.' };
  }
  if (accion === 'panel_cl_cobro_anular') {
    return lock(() => {
      const c = cxCobros_(ss).find(x => x.id === String(b.id || '')); if (!c) return { ok: false, error: 'No encontré ese cobro.' };
      nlActualizar_(ss, 'Cobros', 'ID', { ID: c.id, Estado: 'Anulado', Notas: ((c.notas ? c.notas + ' · ' : '') + 'Anulado desde el panel el ' + tuDdmm_(hoy)).slice(0, 300) }, false);
      return { ok: true };
    });
  }
  if (accion === 'panel_cl_cuota') {
    const wa = tuWa_(b.wa), monto = Math.round(tuNum_(b.monto));
    if (!wa) return { ok: false, error: 'Falta el alumno.' };
    if (monto > 50000000) return { ok: false, error: 'Revisá el monto.' };
    return lock(() => {
      const a = clAlumno_(ss, wa); if (!a) return { ok: false, error: 'No encontré ese alumno.' };
      clGuardarAlumno_(ss, { WhatsApp: wa, 'Cuota mensual': monto || '', Plan: monto && (!a.plan || /^paga por clase$/i.test(a.plan)) ? 'Cuota mensual' : undefined });
      return { ok: true };
    });
  }
  if (accion === 'panel_cl_numeros') {
    const sem = [4, 8, 12].indexOf(+b.semanas) >= 0 ? +b.semanas : 4, mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : cxMes_(hoy);
    return Object.assign({ ok: true }, cxNumeros_(ss, D, CL, sem, hoy), { profes: cxPagoProfes_(ss, D, CL, mes, hoy) });
  }
  if (accion === 'panel_cl_tarifa') {
    const profe = String(b.profe || '').trim(), monto = Math.round(tuNum_(b.monto)), por = !!b.porAlumno;
    if (!profe) return { ok: false, error: 'Falta el profe.' };
    if (monto > 10000000) return { ok: false, error: 'Revisá el monto.' };
    return lock(() => {
      const sh = ss.getSheetByName('Clases'), h = nlEncabezados_(sh), cP = h.indexOf('Profesor/a') + 1, cT = h.indexOf('Pago al profe') + 1;
      if (!cP || !cT) return { ok: false, error: 'Falta la columna Pago al profe en Clases.' };
      let n = 0;
      nlLeer_(ss, 'Clases').forEach(r => { if (String(r['Profesor/a'] || '').trim() === profe) { sh.getRange(r.row_number, cT).setValue(monto ? String(monto) + (por ? ' por alumno' : '') : ''); n++; } });
      return n ? { ok: true, clases: n } : { ok: false, error: 'No encontré clases de ' + profe + '.' };
    });
  }
  return null;
}

// ── Cuota del alumno (para su página) ──
function cxMiCuota_(ss, D, wa, hoy) {
  if (!ss.getSheetByName('Cobros')) return null;
  const cuota = cxCuotas_(ss)[wa] || 0; if (!cuota) return null;
  const mes = cxMes_(hoy), vence = mes + '-' + ('0' + cxDiaVence_(D)).slice(-2);
  const pagado = cxCobros_(ss).filter(c => !c.anulado && c.wa === wa && c.mes === mes && /cuota/i.test(c.tipo)).reduce((s, c) => s + c.monto, 0);
  const debe = Math.max(cuota - pagado, 0);
  return { monto: cuota, debe, mes: cxMesLabel_(mes), vence: tuDdmm_(vence).slice(0, 5), estado: !debe ? 'pago' : hoy > vence ? 'debe' : 'pendiente',
    alias: cxAlias_(D), link: String(clCfg_(D, 'clases_cobro_link', '') || '').trim(), wa: String(D.cfg.whatsapp_local || '').replace(/\D/g, '') };
}

// ── Presente con QR ──
// Busca la clase de hoy que está por empezar o en curso (desde 45 min antes hasta que termina).
function cxPresente_(ss, D, L, CL, wa, k, hoy) {
  const a = clAlumno_(ss, wa); if (!a || a.baja) return { ok: false, sesion: true, error: 'No encontramos tu cuenta. Entrá de nuevo.' };
  const ahora = tuAhoraMin_(), occ = clOcurrencias_(ss, CL, hoy, 1).filter(o => !o.susp && ahora >= o.min - 45 && ahora <= o.min + o.dur);
  if (!occ.length) return { ok: false, error: 'Ahora no hay ninguna clase para marcar. El presente se marca desde 45 minutos antes de que empiece.' };
  const ins = clInscripciones_(ss), cuota = cxMiCuota_(ss, D, wa, hoy);
  const mias = ins.filter(i => i.wa === wa && (clOcupa_(i) || clEspera_(i)) && occ.some(o => o.k === i.k));
  const fin = (o, ya) => ({ ok: true, ya: !!ya, clase: o.clase, hora: o.hora, profe: o.profe, sala: o.sala, nombre: a.nombre, creditos: clCreditos_(clAlumno_(ss, wa)), cuota });
  const anotada = mias.find(i => clOcupa_(i)) || null;
  if (anotada) {
    const o = occ.find(x => x.k === anotada.k);
    if (/presente/i.test(anotada.estado)) return fin(o, true);
    nlActualizar_(ss, 'Inscripciones', 'ID', { ID: anotada.id, Estado: 'Presente', Notas: ((anotada.notas ? anotada.notas + ' · ' : '') + 'Presente con QR ' + tuHora_(ahora)).slice(0, 300) }, false);
    return fin(o);
  }
  // No estaba anotado/a (o estaba en espera): elige la clase y se anota si hay lugar.
  const libres = o => o.cupo - ins.filter(i => i.k === o.k && clOcupa_(i)).length;
  let o = k ? occ.find(x => x.k === k) : null;
  if (!o) {
    if (occ.length > 1) return { ok: false, elegir: occ.map(x => ({ k: x.k, clase: x.clase, hora: x.hora, profe: x.profe, libres: Math.max(libres(x), 0) })), error: '¿A qué clase viniste?' };
    o = occ[0];
  }
  if (libres(o) <= 0) return { ok: false, error: 'La clase de ' + o.clase + ' está completa. Avisá en recepción.' };
  const cr = clCreditos_(a), pide = /^s[ií]/i.test(String(clCfg_(D, 'clases_requiere_pack', 'No')));
  if (cr && cr.vencido) return { ok: false, error: 'Tus clases vencieron el ' + cr.vence + '. Avisá en recepción para cargar un pack.' };
  if ((cr && cr.resto <= 0) || (!cr && pide)) return { ok: false, error: 'No te quedan clases en tu pack. Avisá en recepción.' };
  const espera = mias.find(i => i.k === o.k);
  if (espera) nlActualizar_(ss, 'Inscripciones', 'ID', { ID: espera.id, Estado: 'Presente', 'Usó crédito': cr ? 'Sí' : 'No', Notas: ((espera.notas ? espera.notas + ' · ' : '') + 'Pasó de la espera con QR').slice(0, 300) }, false);
  else nlAgregar_(ss, 'Inscripciones', { ID: cxId_('I'), Fecha: tuDdmm_(o.iso), Hora: o.hora, Clase: o.clase, 'Profesor/a': o.profe, Nombre: a.nombre, WhatsApp: wa,
    Estado: 'Presente', 'Usó crédito': cr ? 'Sí' : 'No', Creada: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Origen: 'QR' }, 'ID');
  if (cr) clGuardarAlumno_(ss, { WhatsApp: wa, 'Clases restantes': cr.resto - 1 });
  return fin(o);
}

// ── Cobros del mes ──
function cxResumenCobros_(ss, D, CL, mes, hoy) {
  const dia = cxDiaVence_(D), vence = mes + '-' + ('0' + dia).slice(-2), finMes = cxFinMes_(mes), mesHoy = cxMes_(hoy);
  const cuotas = cxCuotas_(ss), todos = cxCobros_(ss), cobs = todos.filter(c => !c.anulado && c.mes === mes);
  const lista = clAlumnos_(ss).filter(a => !a.baja && !(tuIsoDe_(a.alta) && tuIsoDe_(a.alta) > finMes)).map(a => {
    const cuota = cuotas[a.wa] || 0, mios = cobs.filter(c => c.wa === a.wa), pc = mios.filter(c => /cuota/i.test(c.tipo)), pagado = pc.reduce((s, c) => s + c.monto, 0);
    let estado = 'sin';
    if (cuota) estado = pagado >= cuota ? 'pago' : (mes < mesHoy || hoy > vence) ? 'debe' : tuDiasEntre_(hoy, vence) <= 3 ? 'pronto' : 'pendiente';
    else if (pagado) estado = 'pago';
    const ult = pc.sort((x, y) => x.iso < y.iso ? 1 : -1)[0];
    return { wa: a.wa, nombre: a.nombre, plan: a.plan, cuota, pagado, debe: cuota ? Math.max(cuota - pagado, 0) : 0, estado, parcial: !!(cuota && pagado && pagado < cuota),
      pago: ult ? { fecha: tuDdmm_(ult.iso).slice(0, 5), medio: ult.medio } : null, otros: mios.filter(c => !/cuota/i.test(c.tipo)).reduce((s, c) => s + c.monto, 0), creditos: clCreditos_(a) };
  }).sort((x, y) => String(x.nombre).localeCompare(String(y.nombre)));
  const por = t => cobs.filter(c => c.tipo === t).reduce((s, c) => s + c.monto, 0), medios = {};
  cobs.forEach(c => { medios[c.medio || 'Otro'] = (medios[c.medio || 'Otro'] || 0) + c.monto; });
  const conCuota = lista.filter(a => a.cuota), deben = lista.filter(a => a.estado === 'debe');
  const profes = cxPagoProfes_(ss, D, CL, mes, hoy);
  const ingresos = cobs.reduce((s, c) => s + c.monto, 0);
  return { mes, label: cxMesLabel_(mes), actual: mes === mesHoy, futuro: mes > mesHoy, vence: tuDdmm_(vence).slice(0, 5), vencio: mes < mesHoy || hoy > vence, alias: cxAlias_(D), link: String(clCfg_(D, 'clases_cobro_link', '') || '').trim(),
    totales: { ingresos, cuotas: por('Cuota'), packs: por('Pack'), sueltas: por('Clase suelta'), otros: por('Otro'), medios,
      esperado: conCuota.reduce((s, a) => s + a.cuota, 0), pagaron: conCuota.filter(a => a.estado === 'pago').length, conCuota: conCuota.length,
      deben: deben.length, deuda: deben.reduce((s, a) => s + a.debe, 0), profes: profes.total, queda: ingresos - profes.total },
    alumnos: lista,
    movimientos: todos.filter(c => c.mes === mes).sort((x, y) => x.iso === y.iso ? (x.id < y.id ? 1 : -1) : x.iso < y.iso ? 1 : -1).slice(0, 300)
      .map(c => ({ id: c.id, fecha: c.iso ? tuDdmm_(c.iso).slice(0, 5) : '', tipo: c.tipo, nombre: c.nombre, detalle: c.detalle, monto: c.monto, medio: c.medio, anulado: c.anulado })) };
}

// ── Números ──
function cxNumeros_(ss, D, CL, sem, hoy) {
  const desde = tuSumarDias_(hoy, -7 * sem + 1), ahora = tuAhoraMin_();
  const occ = clOcurrencias_(ss, CL, desde, 7 * sem).filter(o => !o.susp && (o.iso < hoy || (o.iso === hoy && o.min + o.dur <= ahora)));
  const ins = clInscripciones_(ss), por = {}; ins.forEach(i => { (por[i.k] = por[i.k] || []).push(i); });
  const plant = {}, celdas = {}, vinieron = {};
  let sumOc = 0, pres = 0, falt = 0;
  occ.forEach(o => {
    const xs = (por[o.k] || []).filter(clOcupa_), p = xs.filter(i => /presente/i.test(i.estado)).length, f = xs.filter(i => /falt/i.test(i.estado)).length, oc = Math.min(xs.length / o.cupo, 1);
    xs.forEach(i => { if (/presente/i.test(i.estado) && i.wa) vinieron[i.wa] = 1; });
    sumOc += oc; pres += p; falt += f;
    const kp = o.clase + '|' + o.hora, t = plant[kp] = plant[kp] || { clase: o.clase, hora: o.hora, profe: o.profe, dias: o.dias, cupo: o.cupo, veces: 0, anot: 0, oc: 0, p: 0, f: 0, llenas: 0 };
    t.veces++; t.anot += xs.length; t.oc += oc; t.p += p; t.f += f; if (xs.length >= o.cupo) t.llenas++;
    const kc = tuDiaSemana_(o.iso) + '|' + o.hora, c = celdas[kc] = celdas[kc] || { n: 0, oc: 0 }; c.n++; c.oc += oc;
  });
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  const porClase = Object.keys(plant).map(k => { const t = plant[k];
    return { clase: t.clase, hora: t.hora, profe: t.profe, dias: t.dias.map(d => TU_DCORTO[d]).join(' · '), cupo: t.cupo, veces: t.veces, prom: Math.round(t.anot / t.veces * 10) / 10,
      ocup: pct(t.oc, t.veces), asis: pct(t.p, t.p + t.f), llenas: t.llenas }; }).sort((x, y) => y.ocup - x.ocup);
  const horas = Object.keys(celdas).map(k => k.split('|')[1]).filter((v, i, a) => a.indexOf(v) === i).sort();
  const grilla = { horas, dias: [1, 2, 3, 4, 5, 6, 7].filter(d => Object.keys(celdas).some(k => +k.split('|')[0] === d)).map(d => ({ d, n: TU_DCORTO[d] })), celdas: {} };
  Object.keys(celdas).forEach(k => { grilla.celdas[k] = pct(celdas[k].oc, celdas[k].n); });
  // Dejaron de venir: venían (2+ veces entre 75 y 21 días atrás), hace 21 días o más que no vienen y no tienen nada reservado.
  const corte = tuSumarDias_(hoy, -21), antes = tuSumarDias_(hoy, -75), alu = clAlumnos_(ss).filter(a => !a.baja);
  const dejaron = alu.map(a => {
    const xs = ins.filter(i => i.wa === a.wa && clOcupa_(i) && !/falt/i.test(i.estado));
    if (xs.some(i => i.iso >= corte)) return null;
    const v = xs.filter(i => i.iso >= antes && i.iso < corte); if (v.length < 2) return null;
    const ult = xs.map(i => i.iso).sort().pop();
    return { wa: a.wa, nombre: a.nombre, ultima: tuEtiqueta_(ult), dias: tuDiasEntre_(ult, hoy), veces: v.length, clase: v[v.length - 1].clase, creditos: clCreditos_(a) };
  }).filter(Boolean).sort((x, y) => y.veces - x.veces || x.dias - y.dias).slice(0, 40);
  const nuevos = alu.filter(a => tuIsoDe_(a.alta) && tuIsoDe_(a.alta) >= desde).length;
  return { semanas: sem, desde: tuEtiqueta_(desde), hasta: tuEtiqueta_(hoy),
    resumen: { clases: occ.length, ocup: pct(sumOc, occ.length), asis: pct(pres, pres + falt), alumnos: Object.keys(vinieron).length, nuevos, activos: alu.length },
    porClase, grilla, dejaron, local: D.cfg.nombre_local || '' };
}

// ── Pago a profes del mes: una clase dada = fecha + hora + clase con alguien anotado (o todas, si se pagan las vacías) ──
function cxPagoProfes_(ss, D, CL, mes, hoy) {
  const tar = {}, tarClase = {};
  nlLeer_(ss, 'Clases').forEach(r => { const t = cxTarifa_(r['Pago al profe']), c = String(r.Clase || '').trim(); if (!t || !c) return; tar[c + '|' + tuHora_(Math.max(tuMin_(r.Hora), 0))] = t; if (!tarClase[c]) tarClase[c] = t; });
  const ahora = tuAhoraMin_(), ini = mes + '-01', fin = cxFinMes_(mes) < hoy ? cxFinMes_(mes) : hoy;
  const g = {};
  if (ini <= fin) {
    clInscripciones_(ss).filter(i => i.iso >= ini && i.iso <= fin && clOcupa_(i) && (i.iso < hoy || tuMin_(i.hora) <= ahora)).forEach(i => {
      const x = g[i.k] = g[i.k] || { iso: i.iso, hora: i.hora, clase: i.clase, profe: String(i.profe || '').trim(), anot: 0, p: 0 }; x.anot++; if (/presente/i.test(i.estado)) x.p++;
    });
    if (/^s[ií]/i.test(String(clCfg_(D, 'clases_pagar_vacias', 'No')))) {
      const dias = tuDiasEntre_(ini, fin) + 1;
      clOcurrencias_(ss, CL, ini, dias).filter(o => !o.susp && (o.iso < hoy || o.min <= ahora)).forEach(o => { if (!g[o.k]) g[o.k] = { iso: o.iso, hora: o.hora, clase: o.clase, profe: o.profe, anot: 0, p: 0 }; });
    }
  }
  const P = {};
  Object.keys(g).forEach(k => {
    const x = g[k], t = tar[x.clase + '|' + x.hora] || tarClase[x.clase] || null, nom = x.profe || 'Sin profe asignado';
    const monto = t ? (t.porAlumno ? t.monto * x.p : t.monto) : 0;
    const p = P[nom] = P[nom] || { profe: nom, clases: 0, alumnos: 0, monto: 0, sinTarifa: 0, tarifas: [], detalle: [] };
    p.clases++; p.alumnos += x.p; p.monto += monto; if (!t) p.sinTarifa++; else if (p.tarifas.indexOf(t.txt) < 0) p.tarifas.push(t.txt);
    p.detalle.push({ fecha: tuEtiqueta_(x.iso), iso: x.iso, hora: x.hora, clase: x.clase, presentes: x.p, anotados: x.anot, monto, sinTarifa: !t });
  });
  // Profes de la grilla aunque no hayan dado clases este mes
  CL.forEach(c => { if (c.profe && !P[c.profe]) P[c.profe] = { profe: c.profe, clases: 0, alumnos: 0, monto: 0, sinTarifa: 0, tarifas: [], detalle: [] }; });
  const lista = Object.keys(P).map(n => { const p = P[n]; p.detalle.sort((a, b) => a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : (a.hora < b.hora ? -1 : 1)); return p; })
    .sort((a, b) => b.monto - a.monto || b.clases - a.clases);
  return { mes, label: cxMesLabel_(mes), actual: mes === cxMes_(hoy), total: lista.reduce((s, p) => s + p.monto, 0), sinTarifa: lista.some(p => p.sinTarifa), lista };
}

// ════════════════════════════════════════════════════════════════════════════
// Panel: pestañas Cobros y Números + QR de presente
// ════════════════════════════════════════════════════════════════════════════
function cxPanel_(D, L) {
  const cfg = D.cfg, porCodigo = /c[oó]digo/i.test(String(clCfg_(D, 'clases_acceso', 'Abierta'))) && cfg.clases_codigo;
  const qr = L.pub ? nlLinkLocal_(L.pub, L.slug, (porCodigo ? 'a=' + encodeURIComponent(String(cfg.clases_codigo).trim()) + '&' : '') + 'pr=' + cxQr_(L.slug)) : '';
  const datos = { qr, alias: cxAlias_(D) };
  return {
    barra: '<button id="cx-bqr">QR de presente</button>',
    tabs: '<button data-t="cobros">Cobros</button><button data-t="numeros">Números</button>',
    secciones: '<section id="v-cobros" hidden><div class="vacio">Cargando…</div></section><section id="v-numeros" hidden><div class="vacio">Cargando…</div></section>',
    css: CX_CSS_PANEL,
    js: '<script>var CXD=' + tuJ_(datos) + ';(' + cxPanelJs_.toString() + ')();</script>'
  };
}
const CX_CSS_PANEL = `
.tabs{max-width:100%;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tabs button{flex:none}
@media(max-width:520px){.tabs{width:auto}.tabs button{padding:8px 12px;font-size:13.5px}.bar #cx-bqr{padding:7px 9px}}
@media(max-width:420px){.bar #b-link{display:none}}
.cx-mes{display:flex;align-items:center;gap:10px;margin:2px 0 14px}.cx-mes h2{font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:26px;flex:1;text-transform:capitalize}
.cx-mes button.n{width:38px;height:38px;border-radius:11px;border:1px solid var(--line);background:var(--paper);font-size:18px}
.cx-kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
@media(max-width:760px){.cx-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}}
.cx-k{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:13px 14px;min-width:0}.cx-k small{display:block;font-size:12px;color:var(--mut);font-weight:600}
.cx-k b{display:block;font-family:'Young Serif',Georgia,serif;font-weight:400;font-size:24px;line-height:1.2;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cx-k em{display:block;font-style:normal;font-size:12px;color:var(--mut);margin-top:2px}
.cx-k.bad b{color:var(--bad)}.cx-k.ok b{color:var(--sage)}.cx-k .br{height:5px;border-radius:9px;background:var(--line2);margin-top:8px;overflow:hidden}.cx-k .br i{display:block;height:100%;background:var(--sage)}
.cx-chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 10px}.cx-chips::-webkit-scrollbar{display:none}
.cx-chips button{flex:none;font-size:13px;font-weight:600;border:1px solid var(--line);background:var(--paper);border-radius:99px;padding:7px 12px;color:var(--ink2)}.cx-chips button.on{background:var(--ink);border-color:var(--ink);color:#fff}
.cx-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.cx-top .sp{flex:1}.cx-top input{max-width:260px;padding:9px 11px;font-size:14px}
.cx-t{background:var(--paper);border:1px solid var(--line);border-radius:18px;overflow:hidden;margin-bottom:16px}
.cx-f{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line2);font-size:14px}.cx-f:last-child{border:0}
.cx-f .nm{flex:1;min-width:0}.cx-f .nm b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cx-f .nm small{color:var(--mut);font-size:12px}
.cx-f .mt{text-align:right;min-width:86px}.cx-f .mt b{display:block}.cx-f .mt small{color:var(--mut);font-size:11.5px}
.cx-f .ac{display:flex;gap:6px}.cx-f .ac button,.cx-f .ac a{font-size:12.5px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:9px;padding:7px 10px;white-space:nowrap}
.cx-f .ac .pri{background:var(--ink);border-color:var(--ink);color:#fff}
@media(max-width:600px){.cx-f{flex-wrap:wrap;gap:8px 10px}.cx-f .nm{flex-basis:calc(100% - 110px)}.cx-f .ac{width:100%;justify-content:flex-end}}
.cx-h{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);font-weight:600;margin:20px 0 8px;display:flex;justify-content:space-between;gap:10px;align-items:baseline}.cx-h small{letter-spacing:0;text-transform:none;font-weight:500}
.cx-mov{display:grid;grid-template-columns:48px 1fr auto 26px;gap:10px;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line2);font-size:13.5px}.cx-mov:last-child{border:0}
.cx-mov .d small{display:block;color:var(--mut);font-size:12px}.cx-mov.an{opacity:.5}.cx-mov.an b{text-decoration:line-through}.cx-mov button{color:var(--mut);font-size:16px}
.cx-seg{display:flex;flex-wrap:wrap;gap:6px}.cx-seg button{font-size:13px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:10px;padding:9px 12px}.cx-seg button.on{background:var(--ink);border-color:var(--ink);color:#fff}
.cx-ok{text-align:center;padding:4px 0 8px}.cx-ok .tk{width:56px;height:56px;border-radius:50%;background:var(--sage2);display:grid;place-items:center;margin:0 auto 10px;color:var(--sage);font-size:26px;font-weight:700}
.cx-bar{display:flex;align-items:center;gap:8px}.cx-bar .br{flex:1;height:8px;border-radius:9px;background:var(--line2);overflow:hidden;min-width:60px}.cx-bar .br i{display:block;height:100%;border-radius:9px;background:var(--sage)}
.cx-bar .br i.m{background:var(--warn)}.cx-bar .br i.b{background:var(--bad)}.cx-bar b{min-width:40px;text-align:right;font-size:13.5px}
.cx-cl{display:grid;grid-template-columns:1.6fr 1.4fr .8fr .7fr;gap:12px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--line2);font-size:13.5px}.cx-cl:last-child{border:0}
.cx-cl.h{background:#FBF7F1;font-size:11.5px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.06em}.cx-cl small{display:block;color:var(--mut);font-size:12px}
@media(max-width:640px){.cx-cl{grid-template-columns:1fr 1fr}.cx-cl.h{display:none}.cx-cl .c3,.cx-cl .c4{font-size:12.5px;color:var(--mut)}}
.cx-heat{overflow-x:auto}.cx-heat table{border-collapse:separate;border-spacing:4px;font-size:12.5px;margin:0 auto}.cx-heat th{font-weight:600;color:var(--mut);padding:2px 4px;text-transform:capitalize}
.cx-heat td{width:58px;height:40px;border-radius:10px;text-align:center;font-weight:700;background:var(--line2);color:var(--ink2)}.cx-heat td.v{background:transparent}
.cx-pf{background:var(--paper);border:1px solid var(--line);border-radius:18px;margin-bottom:10px;overflow:hidden}
.cx-pf .cab{display:flex;align-items:center;gap:12px;padding:14px 16px;cursor:pointer}.cx-pf .cab .nm{flex:1;min-width:0}.cx-pf .cab .nm b{font-size:15.5px}.cx-pf .cab .nm small{display:block;color:var(--mut);font-size:12.5px}
.cx-pf .cab .mt{font-family:'Young Serif',Georgia,serif;font-size:22px}.cx-pf .det{display:none;border-top:1px solid var(--line2)}.cx-pf.ab .det{display:block}
.cx-pf .det .cx-f{padding:9px 16px;font-size:13px}.cx-pf .acc{display:flex;gap:8px;flex-wrap:wrap;padding:12px 16px;background:#FBF7F1}.cx-pf .acc button{font-size:13px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:10px;padding:8px 12px}
#cx-qr{display:grid;place-items:center;padding:14px;background:#fff;border:1px solid var(--line);border-radius:16px;margin:6px 0 14px}#cx-qr img,#cx-qr canvas{width:220px;height:220px}
`;

// Código del navegador del panel (Cobros, Números y QR). Usa D (datos del panel) y CXD.
function cxPanelJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plata(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function api(b) { b.slug = D.slug; b.k = D.k; return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function wa(n, txt) { return 'https://wa.me/' + n + (txt ? '?text=' + encodeURIComponent(txt) : ''); }
  function hoja(h) { $('#hoja-c').innerHTML = h; $('#hoja').classList.add('on'); }
  function cerrar() { $('#hoja').classList.remove('on'); }
  function pila(n) { return String(n || '').split(' ')[0]; }
  function mover(mes, n) { var p = mes.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  function seg(id, ops, sel) { return '<div class="cx-seg" id="' + id + '">' + ops.map(function (o) { return '<button type="button" data-v="' + esc(o) + '"' + (o === sel ? ' class="on"' : '') + '>' + esc(o) + '</button>'; }).join('') + '</div>'; }
  function segOn(id, fn) { var el = $('#' + id); el.querySelectorAll('button').forEach(function (b) { b.onclick = function () { el.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); if (fn) fn(b.dataset.v); }; }); }
  function segVal(id) { var b = $('#' + id + ' button.on'); return b ? b.dataset.v : ''; }
  var C = null, mes = '', filtro = 'deben', buscar = '', N = null, sem = 4, pmes = '', abiertos = {};

  // Pestañas: se suman a las de Clases.gs
  document.querySelectorAll('.tabs [data-t]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.t;
      document.querySelectorAll('.tabs [data-t]').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('#v-cobros').hidden = t !== 'cobros'; $('#v-numeros').hidden = t !== 'numeros';
      if (t === 'cobros' || t === 'numeros') { $('#v-clases').hidden = true; $('#v-alumnos').hidden = true; }
      if (t === 'cobros') cobros(); if (t === 'numeros') numeros();
      try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&])cxt=[^&]*/, '$1').replace(/[?&]$/, '') + (t === 'cobros' || t === 'numeros' ? '#' + t : '')); } catch (e) {}
    });
  });

  // ─ Cobros ─
  function cobros() {
    var v = $('#v-cobros'); if (!C) v.innerHTML = '<div class="vacio">Cargando cobros…</div>';
    api({ accion: 'panel_cl_cobros', mes: mes }).then(function (r) {
      if (!r.ok) { v.innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; }
      C = r; mes = r.mes; pintarCobros();
    }).catch(function () { v.innerHTML = '<div class="vacio">Sin conexión.</div>'; });
  }
  function estadoTag(a) {
    if (a.estado === 'pago') return '<span class="tag ok">Pagó' + (a.pago ? ' ' + esc(a.pago.fecha) : '') + '</span>';
    if (a.estado === 'debe') return '<span class="tag bad">Debe ' + plata(a.debe) + '</span>';
    if (a.estado === 'pronto') return '<span class="tag warn">Vence el ' + esc(C.vence) + '</span>';
    if (a.estado === 'pendiente') return '<span class="tag">Pendiente</span>';
    return '<span class="tag">Sin cuota</span>';
  }
  function recordatorio(a) {
    return 'Hola ' + pila(a.nombre) + '! Te escribimos de ' + D.nombre + ': ' + (a.estado === 'debe' ? 'te recordamos que está pendiente' : 'te recordamos que el ' + C.vence + ' vence') + ' la cuota de ' + C.label + ' (' + plata(a.debe || a.cuota) + ').' +
      (C.alias ? ' Podés transferir al alias ' + C.alias + '.' : '') + (C.link ? ' O pagar acá: ' + C.link : '') + ' Si ya la pagaste, avisanos y lo corregimos. ¡Gracias!';
  }
  function pintarCobros() {
    var T = C.totales, v = $('#v-cobros'), pc = T.conCuota ? Math.round(T.pagaron / T.conCuota * 100) : 0;
    var cuenta = { deben: 0, cobrar: 0, pagaron: 0, todos: 0, sin: 0 };
    C.alumnos.forEach(function (a) { cuenta.todos++; if (a.estado === 'debe') cuenta.deben++; if (a.estado === 'pronto' || a.estado === 'pendiente') cuenta.cobrar++; if (a.estado === 'pago') cuenta.pagaron++; if (a.estado === 'sin') cuenta.sin++; });
    if (filtro === 'deben' && !cuenta.deben) filtro = cuenta.cobrar ? 'cobrar' : 'todos';
    var lista = C.alumnos.filter(function (a) {
      if (buscar && String(a.nombre).toLowerCase().indexOf(buscar) < 0 && a.wa.indexOf(buscar.replace(/\D/g, '') || '~') < 0) return false;
      return filtro === 'todos' || (filtro === 'deben' && a.estado === 'debe') || (filtro === 'cobrar' && (a.estado === 'pronto' || a.estado === 'pendiente')) || (filtro === 'pagaron' && a.estado === 'pago') || (filtro === 'sin' && a.estado === 'sin');
    });
    var medios = Object.keys(T.medios).map(function (m) { return esc(m) + ' ' + plata(T.medios[m]); }).join(' · ');
    v.innerHTML = '<div class="cx-mes"><button class="n" data-mm="-1" aria-label="Mes anterior">‹</button><h2>' + esc(C.label) + '</h2><button class="n" data-mm="1" aria-label="Mes siguiente">›</button></div>' +
      '<div class="cx-kpi"><div class="cx-k"><small>Ingresos del mes</small><b>' + plata(T.ingresos) + '</b><em>' + (medios || 'Todavía sin cobros') + '</em></div>' +
      '<div class="cx-k ok"><small>Cuotas cobradas</small><b>' + T.pagaron + '<span style="font-size:15px;color:var(--mut)"> de ' + T.conCuota + '</span></b><div class="br"><i style="width:' + pc + '%"></i></div></div>' +
      '<div class="cx-k' + (T.deben ? ' bad' : '') + '"><small>Deben</small><b>' + plata(T.deuda) + '</b><em>' + (T.deben ? T.deben + (T.deben === 1 ? ' alumno' : ' alumnos') + ' · vencían el ' + esc(C.vence) : C.vencio ? 'Nadie debe' : 'Vencen el ' + esc(C.vence)) + '</em></div>' +
      '<div class="cx-k"><small>Pago a profes</small><b>' + plata(T.profes) + '</b><em>Queda ' + plata(T.queda) + '</em></div></div>' +
      (T.deben ? '<div class="aviso">' + T.deben + (T.deben === 1 ? ' cuota vencida' : ' cuotas vencidas') + '. <a href="#" id="cx-rec">Mandar recordatorios por WhatsApp</a></div>' : '') +
      '<div class="cx-top"><input id="cx-bus" placeholder="Buscar alumno" value="' + esc(buscar) + '"><span class="sp"></span><button class="btn acc" id="cx-nuevo">+ Registrar cobro</button></div>' +
      '<div class="cx-chips">' + [['deben', 'Deben'], ['cobrar', 'Por cobrar'], ['pagaron', 'Pagaron'], ['sin', 'Sin cuota'], ['todos', 'Todos']].map(function (f) {
        return '<button data-f="' + f[0] + '"' + (filtro === f[0] ? ' class="on"' : '') + '>' + f[1] + ' · ' + cuenta[f[0]] + '</button>'; }).join('') + '</div>' +
      '<div class="cx-t">' + (lista.length ? lista.map(function (a) {
        var info = a.cuota ? 'Cuota ' + plata(a.cuota) + (a.parcial ? ' · pagó ' + plata(a.pagado) : '') : esc(a.plan || 'Paga por clase');
        if (a.creditos) info += ' · ' + a.creditos.resto + ' clases' + (a.creditos.vencido ? ' (vencidas)' : '');
        if (a.otros) info += ' · otros ' + plata(a.otros);
        return '<div class="cx-f"><div class="nm"><b>' + esc(a.nombre) + '</b><small>' + info + '</small></div><div class="mt">' + estadoTag(a) + '</div><div class="ac">' +
          ((a.estado === 'debe' || a.estado === 'pronto' || a.estado === 'pendiente') ? '<a target="_blank" rel="noopener" href="' + wa(a.wa, recordatorio(a)) + '">Recordar</a>' : '') +
          (a.estado === 'sin' ? '<button data-cuota="' + esc(a.wa) + '">Poner cuota</button>' : '') +
          '<button class="pri" data-cob="' + esc(a.wa) + '">Cobrar</button></div></div>'; }).join('')
        : '<div class="vac">' + (C.alumnos.length ? (filtro === 'deben' ? 'Nadie debe este mes.' : 'No hay alumnos en esta lista.') : 'Todavía no hay alumnos.') + '</div>') + '</div>' +
      (cuenta.sin && filtro !== 'sin' ? '<div class="sub" style="color:var(--mut);font-size:12.5px;margin:-8px 0 12px">' + cuenta.sin + ' alumnos pagan por pack o por clase (sin cuota fija). Para ponerles cuota, tocá "Sin cuota".</div>' : '') +
      '<div class="cx-h">Movimientos de ' + esc(C.label) + '<small>' + C.movimientos.filter(function (m) { return !m.anulado; }).length + ' cobros</small></div><div class="cx-t">' + (C.movimientos.length ? C.movimientos.map(function (m) {
        return '<div class="cx-mov' + (m.anulado ? ' an' : '') + '"><b>' + esc(m.fecha) + '</b><div class="d"><b>' + esc(m.nombre) + '</b><small>' + esc(m.detalle || m.tipo) + ' · ' + esc(m.medio) + (m.anulado ? ' · anulado' : '') + '</small></div><b>' + plata(m.monto) + '</b>' +
          (m.anulado ? '<span></span>' : '<button data-anu="' + esc(m.id) + '" title="Anular" aria-label="Anular cobro">×</button>') + '</div>'; }).join('') : '<div class="vac">Todavía no se registró ningún cobro este mes.</div>') + '</div>';
    v.querySelectorAll('[data-mm]').forEach(function (b) { b.onclick = function () { mes = mover(mes, +b.dataset.mm); C = null; cobros(); }; });
    v.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filtro = b.dataset.f; pintarCobros(); }; });
    v.querySelectorAll('[data-cob]').forEach(function (b) { b.onclick = function () { cobrar(b.dataset.cob); }; });
    v.querySelectorAll('[data-cuota]').forEach(function (b) { b.onclick = function () { ponerCuota(b.dataset.cuota); }; });
    v.querySelectorAll('[data-anu]').forEach(function (b) { b.onclick = function () { if (b.dataset.seg !== '1') { b.dataset.seg = '1'; b.textContent = '¿Anular?'; b.style.fontSize = '12px'; b.style.color = 'var(--bad)'; return; }
      b.disabled = true; api({ accion: 'panel_cl_cobro_anular', id: b.dataset.anu }).then(function () { cobros(); }); }; });
    var bus = $('#cx-bus'); bus.oninput = function () { buscar = bus.value.trim().toLowerCase(); var p = bus.selectionStart; pintarCobros(); var n = $('#cx-bus'); n.focus(); try { n.setSelectionRange(p, p); } catch (e) {} };
    $('#cx-nuevo').onclick = function () { cobrar(''); };
    if ($('#cx-rec')) $('#cx-rec').onclick = function (e) { e.preventDefault();
      var ds = C.alumnos.filter(function (a) { return a.estado === 'debe'; });
      hoja('<h3>Recordar cuotas</h3><div class="sub">Se abre WhatsApp con el mensaje escrito. Mandalo de a uno.' + (C.alias ? '' : ' Tip: cargá tu alias en la Configuración (clases_cobro_alias) para que vaya en el mensaje.') + '</div>' +
        ds.map(function (a) { return '<a class="btn sec full" style="margin-bottom:8px;justify-content:space-between" target="_blank" rel="noopener" href="' + wa(a.wa, recordatorio(a)) + '"><span>' + esc(a.nombre) + '</span><span>' + plata(a.debe) + '</span></a>'; }).join('') + '<button class="btn full" data-cerrar>Listo</button>'); };
  }
  function porWa(w) { return (C && C.alumnos.filter(function (a) { return a.wa === w; })[0]) || null; }
  function ponerCuota(w) {
    var a = porWa(w);
    hoja('<h3>Cuota mensual</h3><div class="sub">' + esc(a.nombre) + '. Desde este mes el panel te avisa si paga o debe.</div><div class="campo"><span>Monto por mes</span><input id="cq-m" inputmode="numeric" placeholder="35000" value="' + (a.cuota || '') + '"></div>' +
      '<button class="btn acc full" id="cq-ok">Guardar</button><div style="height:8px"></div>' + (a.cuota ? '<button class="btn sec full" id="cq-sin">Sacar la cuota</button>' : '') + '<div class="err" id="cq-err"></div>');
    var env = function (m) { api({ accion: 'panel_cl_cuota', wa: w, monto: m }).then(function (r) { if (!r.ok) { $('#cq-err').textContent = r.error; return; } cerrar(); cobros(); }); };
    $('#cq-ok').onclick = function () { env($('#cq-m').value); }; if ($('#cq-sin')) $('#cq-sin').onclick = function () { env(0); };
  }
  function cobrar(w) {
    var a = w ? porWa(w) : null, tipo = a ? (a.cuota ? 'Cuota' : 'Pack') : 'Cuota', hoy = new Date(), venc = new Date(hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate()).toISOString().slice(0, 10);
    var opts = C.alumnos.map(function (x) { return '<option value="' + esc(x.wa) + '">' + esc(x.nombre) + '</option>'; }).join('');
    hoja('<h3>Registrar cobro</h3><div class="sub">' + (a ? esc(a.nombre) + (a.cuota ? ' · cuota ' + plata(a.cuota) : '') : 'Queda en la pestaña Cobros de la planilla.') + '</div>' +
      (a ? '' : '<div class="campo"><span>Alumno</span><select id="cb-a"><option value="">Elegí…</option>' + opts + '<option value="-">Otra persona (clase suelta)</option></select></div><div class="campo" id="cb-nw" hidden><span>Nombre</span><input id="cb-n" maxlength="60"></div>') +
      '<div class="campo"><span>Qué paga</span>' + seg('cb-t', ['Cuota', 'Pack', 'Clase suelta', 'Otro'], tipo) + '</div>' +
      '<div class="campo" id="cb-pk" hidden><span>Clases del pack</span>' + seg('cb-pn', ['4', '8', '12'], '8') + '<input id="cb-pv" type="date" value="' + venc + '" style="margin-top:8px"><small>Se cargan al alumno y vencen ese día.</small></div>' +
      '<div class="campo"><span>Monto</span><input id="cb-m" inputmode="numeric" placeholder="$"></div>' +
      '<div class="campo"><span>Cómo pagó</span>' + seg('cb-md', ['Efectivo', 'Transferencia', 'Mercado Pago', 'Otro'], 'Transferencia') + '</div>' +
      '<label class="ck" id="cb-fw"><input type="checkbox" id="cb-f"><span id="cb-ft">Guardar este monto como su cuota de cada mes</span></label>' +
      '<div class="campo"><span>Detalle (opcional)</span><input id="cb-d" maxlength="80" placeholder="Cuota de ' + esc(C.label) + '"></div>' +
      '<button class="btn acc full" id="cb-ok">Registrar</button><div class="err" id="cb-err"></div>');
    var sel = function () { return a || porWa($('#cb-a') ? $('#cb-a').value : ''); };
    var ajustar = function () {
      var t = segVal('cb-t'), x = sel(), m = $('#cb-m');
      $('#cb-pk').hidden = t !== 'Pack';
      $('#cb-fw').style.display = t === 'Cuota' && x ? '' : 'none';
      if (t === 'Cuota' && x) { if (!m.dataset.toc) m.value = x.debe || x.cuota || ''; $('#cb-f').checked = !x.cuota; $('#cb-ft').textContent = x.cuota ? 'Cambiar su cuota de cada mes a este monto' : 'Guardar este monto como su cuota de cada mes'; }
      else if (!m.dataset.toc) m.value = '';
      if ($('#cb-nw')) $('#cb-nw').hidden = $('#cb-a').value !== '-';
    };
    $('#cb-m').oninput = function () { this.dataset.toc = '1'; };
    segOn('cb-t', ajustar); segOn('cb-pn'); segOn('cb-md'); if ($('#cb-a')) $('#cb-a').onchange = function () { $('#cb-m').dataset.toc = ''; ajustar(); }; ajustar();
    $('#cb-ok').onclick = function () {
      var b = $('#cb-ok'), x = sel(), t = segVal('cb-t'); b.disabled = true; b.textContent = 'Guardando…'; $('#cb-err').textContent = '';
      api({ accion: 'panel_cl_cobrar', wa: x ? x.wa : '', nombre: $('#cb-n') ? $('#cb-n').value : '', tipo: t, monto: $('#cb-m').value, medio: segVal('cb-md'), mes: C.mes, detalle: $('#cb-d').value,
        fijar: t === 'Cuota' && $('#cb-f').checked, clases: t === 'Pack' ? segVal('cb-pn') : 0, vence: $('#cb-pv').value }).then(function (r) {
        b.disabled = false; b.textContent = 'Registrar';
        if (!r.ok) { $('#cb-err').textContent = r.error; return; }
        hoja('<div class="cx-ok"><div class="tk">✓</div><h3>Cobro registrado</h3><div class="sub">' + (r.creditos ? 'Se cargó el pack: ahora tiene ' + r.creditos.resto + ' clases.' : 'Ya suma en los ingresos del mes.') + '</div></div>' +
          (r.wa ? '<a class="btn sec full" target="_blank" rel="noopener" href="' + wa(r.wa, r.texto) + '">Mandarle el comprobante por WhatsApp</a><div style="height:8px"></div>' : '') + '<button class="btn full" data-cerrar>Listo</button>');
        cobros();
      }).catch(function () { b.disabled = false; b.textContent = 'Registrar'; $('#cb-err').textContent = 'Sin conexión. No se guardó.'; });
    };
  }

  // ─ Números ─
  function numeros() {
    var v = $('#v-numeros'); if (!N) v.innerHTML = '<div class="vacio">Calculando…</div>';
    api({ accion: 'panel_cl_numeros', semanas: sem, mes: pmes }).then(function (r) {
      if (!r.ok) { v.innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; }
      N = r; pmes = r.profes.mes; pintarNumeros();
    }).catch(function () { v.innerHTML = '<div class="vacio">Sin conexión.</div>'; });
  }
  function barra(p) { if (p === null) return '<span style="color:var(--mut)">—</span>'; return '<div class="cx-bar"><div class="br"><i class="' + (p < 40 ? 'b' : p < 65 ? 'm' : '') + '" style="width:' + p + '%"></i></div><b>' + p + '%</b></div>'; }
  function calor(p) { if (p === null || p === undefined) return ''; var a = 0.12 + p / 100 * 0.78; return 'background:rgba(95,116,98,' + a.toFixed(2) + ');color:' + (p > 55 ? '#fff' : 'var(--ink)'); }
  function pintarNumeros() {
    var R = N.resumen, P = N.profes, v = $('#v-numeros');
    var h = '<div class="cx-top"><div class="cx-chips" style="margin:0">' + [4, 8, 12].map(function (s) { return '<button data-sem="' + s + '"' + (sem === s ? ' class="on"' : '') + '>Últimas ' + s + ' semanas</button>'; }).join('') + '</div></div>' +
      '<div class="sub" style="color:var(--mut);font-size:12.5px;margin:-4px 0 12px">Del ' + esc(N.desde) + ' al ' + esc(N.hasta) + ', solo clases que ya pasaron.</div>' +
      '<div class="cx-kpi"><div class="cx-k"><small>Clases dadas</small><b>' + R.clases + '</b></div><div class="cx-k"><small>Ocupación promedio</small><b>' + (R.ocup === null ? '—' : R.ocup + '%') + '</b><div class="br"><i style="width:' + (R.ocup || 0) + '%"></i></div></div>' +
      '<div class="cx-k"><small>Asistencia</small><b>' + (R.asis === null ? '—' : R.asis + '%') + '</b><em>de los que se anotaron y se marcó</em></div><div class="cx-k"><small>Alumnos que vinieron</small><b>' + R.alumnos + '</b><em>' + R.nuevos + ' nuevos · ' + R.activos + ' activos</em></div></div>';
    h += '<div class="cx-h">Ocupación por clase<small>' + (N.porClase.length ? 'de la más llena a la más vacía' : '') + '</small></div><div class="cx-t">' + (N.porClase.length ? '<div class="cx-cl h"><span>Clase</span><span>Ocupación</span><span>Promedio</span><span>Asistencia</span></div>' +
      N.porClase.map(function (c) { return '<div class="cx-cl"><div><b>' + esc(c.clase) + '</b><small>' + esc(c.dias + ' · ' + c.hora + (c.profe ? ' · ' + c.profe : '')) + '</small></div><div>' + barra(c.ocup) + '</div><div class="c3">' + c.prom.toString().replace('.', ',') + ' de ' + c.cupo +
        (c.llenas ? '<small>' + c.llenas + ' de ' + c.veces + ' llenas</small>' : '<small>' + c.veces + ' clases</small>') + '</div><div class="c4">' + (c.asis === null ? '—' : c.asis + '% vino') + '</div></div>'; }).join('')
      : '<div class="vac">Todavía no hay clases pasadas en este período.</div>') + '</div>';
    if (N.grilla.horas.length) {
      h += '<div class="cx-h">Por día y horario<small>% de lugares ocupados</small></div><div class="cx-t cx-heat" style="padding:10px"><table><tr><th></th>' + N.grilla.dias.map(function (d) { return '<th>' + esc(d.n) + '</th>'; }).join('') + '</tr>' +
        N.grilla.horas.map(function (hr) { return '<tr><th>' + esc(hr) + '</th>' + N.grilla.dias.map(function (d) { var p = N.grilla.celdas[d.d + '|' + hr]; return p === undefined ? '<td class="v"></td>' : '<td style="' + calor(p) + '">' + p + '%</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    }
    h += '<div class="cx-h">Dejaron de venir<small>venían seguido y hace 3 semanas o más que no vienen</small></div><div class="cx-t">' + (N.dejaron.length ? N.dejaron.map(function (a) {
      var txt = 'Hola ' + pila(a.nombre) + '! Te extrañamos en ' + D.nombre + '. ¿Cómo andás? Si querés volver, ya podés reservar tu lugar' + (D.link ? ' acá: ' + D.link : ' por acá.');
      return '<div class="cx-f"><div class="nm"><b>' + esc(a.nombre) + '</b><small>Venía a ' + esc(a.clase) + ' · ' + a.veces + ' veces antes · última ' + esc(a.ultima) + ' (hace ' + a.dias + ' días)' + (a.creditos && a.creditos.resto > 0 ? ' · le quedan ' + a.creditos.resto + ' clases' : '') + '</small></div>' +
        '<div class="ac"><a target="_blank" rel="noopener" href="' + wa(a.wa, txt) + '">Escribirle</a></div></div>'; }).join('') : '<div class="vac">Nadie dejó de venir. Bien ahí.</div>') + '</div>';
    h += '<div class="cx-h" id="cx-pp">Pago a profes<small></small></div><div class="cx-mes" style="margin-bottom:10px"><button class="n" data-pm="-1" aria-label="Mes anterior">‹</button><h2 style="font-size:21px">' + esc(P.label) + '</h2><button class="n" data-pm="1" aria-label="Mes siguiente">›</button></div>' +
      '<div class="cx-kpi" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="cx-k"><small>Total a pagar' + (P.actual ? ' hasta hoy' : '') + '</small><b>' + plata(P.total) + '</b></div><div class="cx-k"><small>Clases dadas</small><b>' + P.lista.reduce(function (s, p) { return s + p.clases; }, 0) + '</b></div></div>' +
      (P.sinTarifa ? '<div class="aviso">Hay clases sin tarifa cargada. Tocá un profe y "Cambiar tarifa" (por clase o por alumno presente).</div>' : '') +
      (P.lista.length ? P.lista.map(function (p) {
        var k = p.profe, ab = abiertos[k];
        return '<div class="cx-pf' + (ab ? ' ab' : '') + '"><div class="cab" data-pf="' + esc(k) + '"><div class="nm"><b>' + esc(p.profe) + '</b><small>' + p.clases + (p.clases === 1 ? ' clase' : ' clases') + ' · ' + p.alumnos + ' alumnos presentes · ' +
          (p.tarifas.length ? esc(p.tarifas.join(' / ')) : 'sin tarifa') + (p.sinTarifa && p.tarifas.length ? ' (faltan ' + p.sinTarifa + ')' : '') + '</small></div><div class="mt">' + plata(p.monto) + '</div></div>' +
          '<div class="det">' + (p.detalle.length ? p.detalle.map(function (d) { return '<div class="cx-f"><div class="nm"><b>' + esc(d.fecha + ' · ' + d.hora) + '</b><small>' + esc(d.clase) + ' · ' + d.presentes + (d.presentes === 1 ? ' presente' : ' presentes') + ' de ' + d.anotados + '</small></div><div class="mt">' + (d.sinTarifa ? '<small>sin tarifa</small>' : plata(d.monto)) + '</div></div>'; }).join('')
            : '<div class="vac">No dio clases este mes.</div>') +
          '<div class="acc"><button data-tar="' + esc(k) + '">Cambiar tarifa</button>' + (p.detalle.length ? '<button data-cop="' + esc(k) + '">Copiar detalle</button>' : '') + '</div></div></div>'; }).join('') : '<div class="vac">No hay profes en la grilla.</div>');
    v.innerHTML = h;
    v.querySelectorAll('[data-sem]').forEach(function (b) { b.onclick = function () { sem = +b.dataset.sem; numeros(); }; });
    v.querySelectorAll('[data-pm]').forEach(function (b) { b.onclick = function () { pmes = mover(pmes, +b.dataset.pm); numeros(); }; });
    v.querySelectorAll('[data-pf]').forEach(function (b) { b.onclick = function () { var k = b.dataset.pf; abiertos[k] = !abiertos[k]; b.parentNode.classList.toggle('ab', abiertos[k]); }; });
    v.querySelectorAll('[data-tar]').forEach(function (b) { b.onclick = function () { tarifa(b.dataset.tar); }; });
    v.querySelectorAll('[data-cop]').forEach(function (b) { b.onclick = function () {
      var p = P.lista.filter(function (x) { return x.profe === b.dataset.cop; })[0];
      var t = D.nombre + ' · ' + p.profe + ' · ' + P.label + '\n' + p.detalle.map(function (d) { return d.fecha + ' ' + d.hora + ' ' + d.clase + ' (' + d.presentes + ' presentes)' + (d.sinTarifa ? '' : ': ' + plata(d.monto)); }).join('\n') + '\nTotal: ' + plata(p.monto) + ' por ' + p.clases + ' clases';
      try { navigator.clipboard.writeText(t); b.textContent = 'Copiado'; } catch (e) { hoja('<h3>Detalle</h3><textarea style="width:100%;height:240px">' + esc(t) + '</textarea>'); } }; });
  }
  function tarifa(profe) {
    var p = N.profes.lista.filter(function (x) { return x.profe === profe; })[0], t = (p.tarifas[0] || ''), n = t.replace(/\D/g, ''), por = /alumn/i.test(t);
    hoja('<h3>Tarifa de ' + esc(profe) + '</h3><div class="sub">Se guarda en todas sus clases (columna Pago al profe de la pestaña Clases). Si una clase paga distinto, cambiala en la planilla.</div>' +
      '<div class="campo"><span>Cómo se le paga</span>' + seg('tf-p', ['Por clase dada', 'Por alumno presente'], por ? 'Por alumno presente' : 'Por clase dada') + '</div>' +
      '<div class="campo"><span>Monto</span><input id="tf-m" inputmode="numeric" placeholder="8000" value="' + esc(n) + '"></div><button class="btn acc full" id="tf-ok">Guardar</button><div class="err" id="tf-err"></div>');
    segOn('tf-p');
    $('#tf-ok').onclick = function () { var b = this; b.disabled = true;
      api({ accion: 'panel_cl_tarifa', profe: profe, monto: $('#tf-m').value, porAlumno: segVal('tf-p') === 'Por alumno presente' }).then(function (r) { b.disabled = false; if (!r.ok) { $('#tf-err').textContent = r.error; return; } cerrar(); numeros(); }); };
  }

  // ─ QR de presente ─
  function qr() {
    if (!CXD.qr) { hoja('<h3>QR de presente</h3><div class="sub">Todavía no hay página publicada para este local.</div>'); return; }
    hoja('<h3>QR de presente</h3><div class="sub">Imprimilo y pegalo en la entrada. Cada alumno lo escanea al llegar con su celular y queda presente en la clase (si no estaba anotado y hay lugar, lo anota y descuenta del pack).</div><div id="cx-qr"><div class="vacio">Armando el QR…</div></div>' +
      '<button class="btn acc full" id="qr-imp">Imprimir cartel</button><div style="height:8px"></div><button class="btn sec full" id="qr-cop">Copiar link</button>');
    var pintar = function () { $('#cx-qr').innerHTML = ''; new QRCode($('#cx-qr'), { text: CXD.qr, width: 440, height: 440, colorDark: '#2A231E', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M }); };
    if (window.QRCode) pintar(); else { var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; s.onload = pintar; s.onerror = function () { $('#cx-qr').innerHTML = '<div class="err">No se pudo armar el QR. Revisá la conexión.</div>'; }; document.head.appendChild(s); }
    $('#qr-cop').onclick = function () { try { navigator.clipboard.writeText(CXD.qr); this.textContent = 'Copiado'; } catch (e) {} };
    $('#qr-imp').onclick = function () {
      var c = $('#cx-qr canvas'), img = c ? c.toDataURL('image/png') : ($('#cx-qr img') || {}).src; if (!img) return;
      var w = window.open('', '_blank'); if (!w) return;
      w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>QR de presente</title><link href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;700&family=Young+Serif&display=swap" rel="stylesheet"><style>body{margin:0;font-family:Figtree,sans-serif;color:#2A231E;text-align:center}.c{padding:56px 40px}h1{font-family:"Young Serif",serif;font-weight:400;font-size:44px;margin:0 0 6px}p{font-size:20px;color:#6B5F54;margin:0 0 34px}img{width:380px;height:380px}small{display:block;margin-top:30px;font-size:14px;color:#9A8E82}</style></head><body><div class="c"><h1>' +
        esc(D.nombre) + '</h1><p>Escaneá al llegar y quedás presente</p><img src="' + img + '"><small>Abrí la cámara del celular y apuntá al código</small></div><script>setTimeout(function(){print()},700)<\/script></body></html>');
      w.document.close();
    };
  }
  $('#cx-bqr').onclick = qr;
  if (/#(cobros|numeros)$/.test(location.hash)) { var t = document.querySelector('.tabs [data-t="' + location.hash.slice(1) + '"]'); if (t) t.click(); }
}

// ════════════════════════════════════════════════════════════════════════════
// Página del alumno: estado de la cuota y presente con QR
// ════════════════════════════════════════════════════════════════════════════
function cxPagina_(D, L) {
  return {
    css: `.cx-cu{display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:14px 18px;margin:12px 0 4px}
.cx-cu .ic{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-weight:700;flex:none;background:var(--sage2);color:var(--sage)}.cx-cu.debe .ic{background:var(--bad2);color:var(--bad)}.cx-cu.pend .ic{background:var(--warn2);color:var(--warn)}
.cx-cu .t{flex:1;min-width:180px}.cx-cu .t b{display:block;font-size:14.5px}.cx-cu .t small{color:var(--mut);font-size:12.5px}.cx-cu .t small b{display:inline;font-size:12.5px;color:var(--ink2)}
.cx-pr{display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:var(--acc);color:#fff;border-radius:18px;padding:16px 18px;margin:12px 0 4px}.cx-pr div{flex:1;min-width:200px}.cx-pr b{font-size:15.5px}.cx-pr small{display:block;opacity:.85;font-size:13px}.cx-pr .btn{background:#fff;color:var(--acc-d)}`,
    html: '<div id="cx-cuota"></div>',
    js: '<script>(' + cxPaginaJs_.toString() + ')();</script>'
  };
}
function cxPaginaJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plata(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  var KEY = 'nl_cl_' + D.slug;
  function S() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function api(b) { var s = S(); b.slug = D.slug; b.a = s.a || ''; if (s.wa) { b.wa = s.wa; b.tk = s.tk; } return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function hoja(h) { $('#hoja-c').innerHTML = h; $('#hoja').classList.add('on'); }
  var pr = '', visto = null, haciendo = false;
  try { pr = new URLSearchParams(location.search).get('pr') || ''; } catch (e) {}
  function sacarPr() { pr = ''; try { var u = new URL(location.href); u.searchParams.delete('pr'); history.replaceState(null, '', u.toString()); } catch (e) {} pintarPr(); }

  function cuota(c) {
    var el = $('#cx-cuota'); if (!el) return;
    if (!c) { el.innerHTML = ''; return; }
    var cls = c.estado === 'pago' ? '' : c.estado === 'debe' ? ' debe' : ' pend';
    var tit = c.estado === 'pago' ? 'Cuota de ' + c.mes + ' pagada' : c.estado === 'debe' ? 'Tenés pendiente la cuota de ' + c.mes : 'Cuota de ' + c.mes + ': vence el ' + c.vence;
    var sub = c.estado === 'pago' ? '¡Gracias! Ya está registrada.' : plata(c.debe) + (c.alias ? ' · alias <b>' + esc(c.alias) + '</b>' : '') + ' · Mandá el comprobante por WhatsApp y te la marcamos.';
    var bot = c.estado === 'pago' ? '' : (c.link ? '<a class="btn acc" target="_blank" rel="noopener" href="' + esc(c.link) + '">Pagar</a>' : '') +
      (c.wa ? '<a class="btn sec" target="_blank" rel="noopener" href="https://wa.me/' + c.wa + '?text=' + encodeURIComponent('Hola! Te mando el comprobante de la cuota de ' + c.mes + '.') + '">Mandar comprobante</a>' : '');
    el.innerHTML = '<div class="cx-cu' + cls + '"><div class="ic">' + (c.estado === 'pago' ? '✓' : '$') + '</div><div class="t"><b>' + esc(tit) + '</b><small>' + sub + '</small></div>' + bot + '</div>';
  }
  function pintarPr() {
    var el = $('#cx-cuota'); if (!el) return;
    var old = $('#cx-prb'); if (old) old.remove();
    if (!pr || S().wa) return;
    var d = document.createElement('div'); d.id = 'cx-prb'; d.className = 'cx-pr';
    d.innerHTML = '<div><b>Marcá tu presente</b><small>Entrá con tu WhatsApp y tu PIN (o creá tu cuenta) y quedás presente en la clase de ahora.</small></div><button class="btn">Entrar</button>';
    d.querySelector('button').onclick = function () { var b = $('#b-entrar'); if (b) b.click(); };
    el.parentNode.insertBefore(d, el);
  }
  function presente(k) {
    if (haciendo) return; haciendo = true;
    hoja('<div class="vacio">Marcando tu presente…</div>');
    api({ accion: 'cl_presente', pr: pr, k: k || '' }).then(function (r) {
      haciendo = false;
      if (r.elegir) {
        hoja('<h3>¿A qué clase viniste?</h3><div class="sub">Hay más de una clase ahora.</div>' + r.elegir.map(function (c) { return '<button class="btn sec full" style="margin-bottom:8px;justify-content:space-between" data-k="' + esc(c.k) + '"><span>' + esc(c.hora + ' · ' + c.clase) + '</span><small style="color:var(--mut)">' + esc(c.profe || '') + '</small></button>'; }).join(''));
        document.querySelectorAll('#hoja-c [data-k]').forEach(function (b) { b.onclick = function () { presente(b.dataset.k); }; });
        return;
      }
      if (!r.ok) { hoja('<h3>No pudimos marcarte</h3><div class="sub">' + esc(r.error) + '</div><button class="btn full" data-cerrar>Entendido</button>'); if (!r.sesion) sacarPr(); return; }
      hoja('<div class="ok-g"><div class="tk"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></div><h3>' + (r.ya ? 'Ya estabas presente' : '¡Presente, ' + esc(String(r.nombre || '').split(' ')[0]) + '!') + '</h3><div class="sub">' + esc(r.clase + ' · ' + r.hora + (r.profe ? ' con ' + r.profe : '') + (r.sala ? ' · ' + r.sala : '')) + '</div></div>' +
        (r.creditos ? '<div class="res"><div><span>Te quedan</span><b>' + r.creditos.resto + (r.creditos.resto === 1 ? ' clase' : ' clases') + '</b></div></div>' : '') +
        (r.cuota && r.cuota.estado !== 'pago' ? '<div class="sub" style="margin-bottom:12px">' + (r.cuota.estado === 'debe' ? 'Recordá que tenés pendiente la cuota de ' : 'La cuota de ') + esc(r.cuota.mes) + (r.cuota.estado === 'debe' ? '' : ' vence el ' + esc(r.cuota.vence)) + ' (' + plata(r.cuota.debe) + ').</div>' : '') +
        '<button class="btn acc full" data-cerrar>Listo</button>');
      sacarPr(); cuota(r.cuota);
    }).catch(function () { haciendo = false; hoja('<h3>Sin conexión</h3><div class="sub">No se marcó el presente. Probá de nuevo.</div><button class="btn full" id="cx-re">Reintentar</button>'); $('#cx-re').onclick = function () { presente(k); }; });
  }
  function mirar() {
    var w = S().wa || '';
    if (w === visto) return; visto = w; pintarPr();
    if (!w) { cuota(null); return; }
    if (pr) presente();
    api({ accion: 'cl_mi_cuota' }).then(function (r) { if (r.ok && S().wa === w) cuota(r.cuota); }).catch(function () {});
  }
  mirar(); setInterval(mirar, 1200);
}

// ── Demo (solo editor): arma Cobros en Estudio Lumbre con cuotas, tarifas y algunos cobros ficticios ──
function demoCobrosClases() {
  const ss = SpreadsheetApp.openById(nlProp_('CLASES_DEMO_ID')), hoy = tuHoy_(), mes = cxMes_(hoy);
  Logger.log('preparar: ' + (cxPreparar_(ss) || 'ya estaba'));
  nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'clases_cobro_alias', Valor: 'estudio.lumbre.demo' }, false);
  const cuotas = { '5491100000701': 0, '5491100000702': 0, '5491100000703': 42000, '5491100000704': 35000, '5491100000705': 35000, '5491100000706': 0, '5491100000707': 30000 };
  Object.keys(cuotas).forEach(w => clGuardarAlumno_(ss, { WhatsApp: w, 'Cuota mensual': cuotas[w] || '' }));
  const tar = { 'Inés': '9000', 'Lola': '1800 por alumno', 'Paz': '15000', 'Tomás': '7000' }, sh = ss.getSheetByName('Clases'), cT = nlEncabezados_(sh).indexOf('Pago al profe') + 1;
  nlLeer_(ss, 'Clases').forEach(r => { const t = tar[String(r['Profesor/a'] || '').trim()]; if (t) sh.getRange(r.row_number, cT).setValue(t); });
  const ya = cxCobros_(ss).filter(c => c.mes === mes && /DEMO/.test(c.id)).length;
  if (!ya) [['5491100000703', 'Sofía Ejemplo', 'Cuota', 42000, 'Transferencia', 'Cuota de ' + cxMesLabel_(mes)], ['5491100000707', 'Agustina Ejemplo', 'Cuota', 15000, 'Efectivo', 'Cuota de ' + cxMesLabel_(mes) + ' (parte)'],
    ['5491100000701', 'Camila Ficticia', 'Pack', 64000, 'Mercado Pago', 'Pack 8 clases'], ['', 'Clase de prueba', 'Clase suelta', 9000, 'Efectivo', 'Clase suelta']]
    .forEach((c, i) => nlAgregar_(ss, 'Cobros', { ID: 'C-DEMO-' + mes + '-' + (i + 1), Fecha: tuDdmm_(mes + '-0' + (i + 1)), Mes: mes, Tipo: c[2], WhatsApp: c[0], Nombre: c[1], Detalle: c[5], Monto: c[3], Medio: c[4], Estado: 'OK', 'Registró': 'Demo' }, 'ID'));
  Logger.log('panel: ' + nlProp_('PANEL_URL') + '?l=estudio-lumbre&k=' + nlProp_('CLASES_DEMO_PANEL') + '&vista=salon#cobros');
}
// Prepara Cobros en todos los locales de clases (idempotente). Correr una vez desde el editor; igual se arma solo al abrir Cobros.
function cxMigrarTodo() {
  const L = tuLocales_(), hechos = [];
  Object.keys(L).forEach(slug => { try { const ss = SpreadsheetApp.openById(L[slug].sheet); if (ss.getSheetByName('Clases')) hechos.push(slug + ': ' + (cxPreparar_(ss) || 'ok')); } catch (e) { hechos.push(slug + ': ' + e); } });
  Logger.log(hechos.join(' · ') || 'ninguno');
}
