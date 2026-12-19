// ─────────────────────────────────────────────────────────────
// Nodelico · Administración de alquileres (8/12/2026)
// Va sobre la planilla de turnos (las visitas a propiedades se agendan con la agenda de siempre) y suma
// las pestañas Propiedades, Contratos, Cobros alquiler, Reclamos y Gastos.
// 1. Panel (vista=salon): cobros del mes (generar, registrar pago, recibo, recordatorio por WhatsApp),
//    contratos (vencimientos y ajustes por índice o %), propiedades, reclamos y liquidación al propietario.
// 2. Página pública: propiedades disponibles (zona, no la dirección exacta) con consulta por WhatsApp,
//    y portal del inquilino (WhatsApp + código del contrato): cuánto paga, cuándo vence, cómo pagar,
//    "ya pagué", historial y reclamos.
// 3. Bot: conoce las propiedades disponibles y manda al portal para pagos y reclamos.
// Datos personales: solo nombre, WhatsApp y email opcional del inquilino y del propietario, para administrar
// el contrato (Ley 25.326). Los datos de un contrato solo los ve quien tiene su código.
// Gancho en Turnos_Local.gs: tuManejar_ (aqManejar_). En Bot.gs: aqBotContexto_. En Alta.gs: tipo y aqAlta_.
// Solo editor: crearDemoAlquileres() arma la demo "Administración Ficticia" (datos ficticios).
// ─────────────────────────────────────────────────────────────
const AQ_TIPO = 'Administración de alquileres';
const AQ_RE = /alquiler|inmobiliari|administraci[oó]n de (propiedades|consorcios?)|propiedades en alquiler|real estate/i;
const AQ_PROP_COLS = ['ID', 'Dirección', 'Unidad', 'Zona', 'Tipo', 'Ambientes', 'Propietario', 'WhatsApp propietario', 'Estado', 'Alquiler pedido', 'Expensas', 'Descripción', 'Foto (link)', 'Publicar'];
const AQ_CON_COLS = ['ID', 'Propiedad', 'Inquilino', 'WhatsApp inquilino', 'Email inquilino', 'Inicio', 'Fin', 'Alquiler', 'Expensas', 'Ajuste', 'Cada (meses)', 'Último ajuste',
  'Día de pago', 'Recargo % por día', 'Comisión %', 'Depósito', 'Estado', 'Código', 'Notas', 'Usuario portal', 'Clave portal'];
const AQ_COB_COLS = ['ID', 'Mes', 'Contrato', 'Propiedad', 'Inquilino', 'Alquiler', 'Expensas', 'Otros', 'Total', 'Vence', 'Estado', 'Pagado', 'Fecha de pago', 'Medio', 'Recibo', 'Liquidado', 'Notas'];
const AQ_REC_COLS = ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Inquilino', 'WhatsApp', 'Tema', 'Urgencia', 'Detalle', 'Estado', 'A cargo de', 'Costo', 'Paga', 'Notas'];
const AQ_GAS_COLS = ['ID', 'Fecha', 'Propiedad', 'Concepto', 'Monto', 'Paga', 'Liquidado'];
const AQ_TEMAS = ['Plomería', 'Electricidad', 'Gas', 'Humedad o filtraciones', 'Cerrajería', 'Electrodomésticos', 'Consorcio', 'Otro'];
const AQ_AJUSTES = ['ICL', 'IPC', 'Casa Propia', '% fijo', 'Sin ajuste'];
const AQ_CFG = [
  ['aq_alias', 'Alias o CBU para cobrar alquileres', '', 'Lo ve el inquilino en su portal.'],
  ['aq_titular', 'Titular de la cuenta', '', ''],
  ['aq_recargo_dia', 'Recargo por día de atraso (%)', '0', 'Se usa si el contrato no dice otro. 0 = sin recargo.'],
  ['aq_comision', 'Comisión de administración (%)', '5', 'Se usa si el contrato no dice otra.'],
  ['aq_mensaje_pago', 'Mensaje al inquilino sobre el pago', 'Cuando pagues, tocá "Ya pagué" así lo registramos.', ''],
  ['aq_modo', 'Quién administra (Propietario o Inmobiliaria)', '', 'Propietario = la página no muestra propiedades y cada inquilino entra con usuario y contraseña. Vacío = según el plan.']
];
const AQ_FUENTES = 'family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Inter+Tight:wght@400;500;600;700';

function aqEs_(tipo) { return AQ_RE.test(String(tipo || '')); }
function aqActivo_(ss, D) { return aqEs_(D && D.cfg && D.cfg.tipo_negocio) && !!ss.getSheetByName('Contratos'); }
// "12,5 %" → 12.5 (tuNum_ borra la coma)
function aqPct_(v) { const m = String(v == null ? '' : v).replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? +m[0] : 0; }
function aqPlata_(v) { const s = String(v == null ? '' : v).replace(/\$|\s/g, ''); if (/^-?\d+(\.\d+)?$/.test(s) && /\.\d{1,2}$/.test(s)) return Math.round(+s); return tuNum_(s); }
function aqTxt_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@]+/, '').trim().slice(0, n || 200); }
function aqIso_(v) { const s = String(v || '').trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; return tuIsoDe_(s); }
function aqDdmm_(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }
function aqMes_(iso) { return String(iso || '').slice(0, 7); }
function aqMesTxt_(mes) { const p = String(mes || '').split('-'); return p.length === 2 ? TU_MES[+p[1] - 1] + ' ' + p[0] : mes; }
function aqSumarMeses_(iso, n) {
  const p = iso.split('-'), y = +p[0], m = +p[1] - 1 + n, Y = y + Math.floor(m / 12), M = ((m % 12) + 12) % 12;
  const ult = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  return Y + '-' + ('0' + (M + 1)).slice(-2) + '-' + ('0' + Math.min(+p[2], ult)).slice(-2);
}
function aqDias_(a, b) { const f = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); return Math.round((f(b) - f(a)) / 864e5); }
function aqCfg_(D, k, def) { const v = D.cfg[k]; return v === undefined || v === '' ? def : v; }

// ── Lectura ──
// El panel lee sus cinco pestañas de una vez (Lectura_Rapida.gs); cada una se usa una sola vez y después se lee de nuevo.
var AQ_PRE = null;
function aqFilas_(ss, hoja) {
  if (AQ_PRE && AQ_PRE.id === ss.getId() && AQ_PRE.f[hoja]) { const f = AQ_PRE.f[hoja]; delete AQ_PRE.f[hoja]; return f; }
  return nlLeer_(ss, hoja);
}
function aqPrecargar_(ss) {
  if (typeof nlLeerVarias_ !== 'function') return;
  try { AQ_PRE = { id: ss.getId(), f: nlLeerVarias_(ss, ['Propiedades', 'Contratos', 'Cobros alquiler', 'Reclamos', 'Gastos']) }; } catch (e) { AQ_PRE = null; }
}
function aqProps_(ss) {
  return aqFilas_(ss, 'Propiedades').filter(r => r.ID || r['Dirección']).map(r => ({ id: String(r.ID || '').trim(), dir: String(r['Dirección'] || '').trim(), uni: String(r.Unidad || '').trim(),
    zona: String(r.Zona || '').trim(), tipo: String(r.Tipo || '').trim(), amb: String(r.Ambientes || '').trim(), duenio: String(r.Propietario || '').trim(),
    waD: tuWa_(r['WhatsApp propietario']), estado: String(r.Estado || '').trim() || 'Disponible', pedido: aqPlata_(r['Alquiler pedido']), exp: aqPlata_(r.Expensas),
    desc: String(r['Descripción'] || '').trim(), foto: /^https:\/\//.test(String(r['Foto (link)'] || '')) ? String(r['Foto (link)']).trim() : '', publicar: tuSi_(r.Publicar), row: r.row_number }));
}
function aqNombreProp_(p) { return p ? (p.dir + (p.uni ? ' ' + p.uni : '')) : ''; }
function aqContratos_(ss, D, props) {
  const P = {}; (props || aqProps_(ss)).forEach(p => P[p.id] = p);
  const rec = aqPct_(aqCfg_(D, 'aq_recargo_dia', 0)), com = aqPct_(aqCfg_(D, 'aq_comision', 5));
  return aqFilas_(ss, 'Contratos').filter(r => r.ID).map(r => {
    const p = P[String(r.Propiedad || '').trim()] || null;
    const c = { id: String(r.ID).trim(), prop: String(r.Propiedad || '').trim(), dir: p ? aqNombreProp_(p) : String(r.Propiedad || ''), duenio: p ? p.duenio : '', waD: p ? p.waD : '',
      inq: String(r.Inquilino || '').trim(), wa: tuWa_(r['WhatsApp inquilino']), email: String(r['Email inquilino'] || '').trim(),
      ini: aqIso_(r.Inicio), fin: aqIso_(r.Fin), alq: aqPlata_(r.Alquiler), exp: aqPlata_(r.Expensas), ajuste: String(r.Ajuste || '').trim() || 'Sin ajuste',
      cada: tuNum_(r['Cada (meses)']), ult: aqIso_(r['Último ajuste']), dia: Math.min(Math.max(tuNum_(r['Día de pago']) || 10, 1), 28),
      rec: String(r['Recargo % por día'] || '') === '' ? rec : aqPct_(r['Recargo % por día']), com: String(r['Comisión %'] || '') === '' ? com : aqPct_(r['Comisión %']),
      dep: aqPlata_(r['Depósito']), estado: String(r.Estado || '').trim() || 'Vigente', cod: String(r['Código'] || '').trim(), notas: String(r.Notas || ''), row: r.row_number,
      usu: String(r['Usuario portal'] || '').trim(), clave: String(r['Clave portal'] || '').trim() };
    c.vigente = /vigente/i.test(c.estado);
    c.prox = c.cada && !/sin ajuste/i.test(c.ajuste) && c.ini ? aqProxAjuste_(c) : '';
    return c;
  });
}
// Próximo ajuste: cada N meses desde el inicio (o desde el último ajuste).
function aqProxAjuste_(c) {
  let d = c.ult || c.ini; if (!d) return '';
  if (!c.ult) d = aqSumarMeses_(c.ini, c.cada); else d = aqSumarMeses_(c.ult, c.cada);
  return d;
}
function aqCobros_(ss) {
  return aqFilas_(ss, 'Cobros alquiler').filter(r => r.ID).map(r => ({ id: String(r.ID), mes: String(r.Mes || '').trim(), con: String(r.Contrato || '').trim(), prop: String(r.Propiedad || ''),
    inq: String(r.Inquilino || ''), alq: aqPlata_(r.Alquiler), exp: aqPlata_(r.Expensas), otros: aqPlata_(r.Otros), total: aqPlata_(r.Total), vence: aqIso_(r.Vence),
    estado: String(r.Estado || '').trim() || 'Pendiente', pagado: aqPlata_(r.Pagado), fpago: aqIso_(r['Fecha de pago']), medio: String(r.Medio || ''), recibo: String(r.Recibo || ''),
    liq: String(r.Liquidado || ''), notas: String(r.Notas || ''), row: r.row_number }));
}
// Estado a mostrar (Vencido se calcula, no se guarda) y recargo por atraso.
function aqEstado_(cb, c, hoy) {
  if (/pagado/i.test(cb.estado)) return { est: 'Pagado', recargo: 0 };
  const dias = cb.vence && hoy > cb.vence ? aqDias_(cb.vence, hoy) : 0;
  const recargo = dias && c && c.rec ? Math.round(cb.total * c.rec / 100 * dias) : 0;
  if (/informado/i.test(cb.estado)) return { est: 'Informado', recargo, dias };
  if (/parcial/i.test(cb.estado)) return { est: 'Parcial', recargo, dias };
  return { est: dias ? 'Vencido' : 'Pendiente', recargo, dias };
}
function aqReclamos_(ss) {
  return aqFilas_(ss, 'Reclamos').filter(r => r.ID).map(r => ({ id: String(r.ID), fecha: String(r.Fecha || ''), con: String(r.Contrato || ''), prop: String(r.Propiedad || ''), inq: String(r.Inquilino || ''),
    wa: tuWa_(r.WhatsApp), tema: String(r.Tema || ''), urg: String(r.Urgencia || ''), det: String(r.Detalle || ''), estado: String(r.Estado || '').trim() || 'Nuevo', cargo: String(r['A cargo de'] || ''),
    costo: aqPlata_(r.Costo), paga: String(r.Paga || ''), notas: String(r.Notas || ''), row: r.row_number }));
}
function aqGastos_(ss) {
  return aqFilas_(ss, 'Gastos').filter(r => r.ID).map(r => ({ id: String(r.ID), fecha: aqIso_(r.Fecha), prop: String(r.Propiedad || ''), concepto: String(r.Concepto || ''), monto: aqPlata_(r.Monto),
    paga: String(r.Paga || 'Propietario'), liq: String(r.Liquidado || ''), row: r.row_number }));
}

// Crea los cobros del mes para cada contrato vigente que lo cubre (no duplica).
function aqGenerar_(ss, D, mes) {
  if (!/^\d{4}-\d{2}$/.test(mes)) return 0;
  const ya = {}; aqCobros_(ss).forEach(c => ya[c.id] = 1);
  const ini = mes + '-01', fin = aqSumarMeses_(ini, 1);
  let n = 0;
  aqContratos_(ss, D).forEach(c => { if (aqGenerarUno_(ss, c, mes, ya)) n++; });
  return n;
}
function aqGenerarUno_(ss, c, mes, ya) {
  const ini = mes + '-01', fin = aqSumarMeses_(ini, 1);
  if (!c.vigente || !c.alq || (c.ini && c.ini >= fin) || (c.fin && c.fin < ini)) return false;
  const id = 'A-' + c.id + '-' + mes; if (ya[id]) return false;
  nlAgregar_(ss, 'Cobros alquiler', { ID: id, Mes: "'" + mes, Contrato: c.id, Propiedad: c.dir, Inquilino: c.inq, Alquiler: c.alq, Expensas: c.exp || 0, Otros: 0, Total: c.alq + (c.exp || 0),
    Vence: aqDdmm_(mes + '-' + ('0' + c.dia).slice(-2)), Estado: 'Pendiente' }, 'ID');
  ya[id] = 1; return true;
}

// ── Router ──
function aqManejar_(q, b, T, ss, D, L, lock) {
  const accion = String(b.accion || ''), esAq = /^(aq_|ap_|im_|panel_aq_|panel_ap_|panel_im_)/.test(accion);
  if (!esAq && accion) return null;
  if (!aqActivo_(ss, D)) return esAq ? { resp: { ok: false, error: 'Este local no administra alquileres.' } } : null;
  if (!accion) {
    if (q.vista === 'salon') return { html: aqHtmlPanel_(D, L), titulo: (D.cfg.nombre_local || '') + ' · Alquileres' };
    if (q.vista === 'propietario' && typeof apHtmlPropietario_ === 'function') return { html: apHtmlPropietario_(D, L), titulo: (D.cfg.nombre_local || '') + ' · Propietarios' };
    if (!q.vista && !q.t) {
      if (typeof imCartera_ === 'function') try { if (imActivo_(ss, D, L.slug)) { imPrepararUnaVez_(ss); D.imCartera = imCartera_(ss); } } catch (e) { console.log('im pagina: ' + e); } // Inmobiliaria.gs
      return { html: aqHtmlPagina_(D, L, aqProps_(ss)), titulo: D.cfg.nombre_local || '' };
    }
    return null;
  }
  if (/^(im_|panel_im_)/.test(accion)) return { resp: typeof imManejar_ === 'function' ? imManejar_(accion, b, T, ss, D, L, lock) : { ok: false, error: 'Acción desconocida.' } }; // Inmobiliaria.gs
  if (/^ap_/.test(accion)) return { resp: typeof apPropietario_ === 'function' ? apPropietario_(accion, b, T, ss, D, L) : { ok: false, error: 'Acción desconocida.' } };
  // La ficha y los pedazos de video no escriben la planilla con riesgo de choque: van sin el candado (un video tarda varios segundos por parte).
  const r = /^panel_aq_(ficha|ev_parte|ev_ver)$/.test(accion) ? aqPanel_(accion, b, T, ss, D, L) : /^panel_a[qp]_/.test(accion) ? lock(() => aqPanel_(accion, b, T, ss, D, L)) : (/^aq_(informar|reclamo|servicio|acta_ok|acta_obs)$/.test(accion) ? lock(() => aqPublico_(accion, b, T, ss, D, L)) : aqPublico_(accion, b, T, ss, D, L));
  // Al guardar desde el panel, la respuesta ya trae el panel actualizado: el cambio se ve sin un segundo pedido.
  if (b.todo && r && r.ok && aqGuarda_(accion, b)) try { try { SpreadsheetApp.flush(); } catch (e) {} r.todo = aqPanel_('panel_aq_todo', { mes: String(b.todo) }, T, ss, D, L); } catch (e) { console.log('aq todo: ' + e); }
  return { resp: r };
}

// Acciones del panel que cambian datos (las demás solo leen).
function aqGuarda_(accion, b) {
  if (!/^panel_aq_/.test(accion) || /^panel_aq_(todo|ficha|ev_|servicios|comprobante)/.test(accion)) return false;
  return accion !== 'panel_aq_liquidacion' || !!b.marcar;
}

// ── Portal del inquilino ──
function aqTk_(slug, id) { return tuCodigo_('aq|' + slug + '|' + id); }
// Propietario (plan Propietario o aq_modo = Propietario): la página no muestra sus propiedades y cada inquilino
// entra con el usuario y la contraseña que le genera el dueño desde el panel. La contraseña se guarda con hash.
function aqEsDuenio_(D, slug) {
  const m = String(D.cfg.aq_modo || '').trim();
  if (/^propietari/i.test(m)) return true;
  if (m) return false;
  try { const p = typeof plDe_ === 'function' ? plDe_(slug) : null; return !!(p && p.plan === 'aq0'); } catch (e) { return false; }
}
function aqColsAcceso_(ss) {
  const sh = ss.getSheetByName('Contratos'); if (!sh) return;
  const h = nlEncabezados_(sh); let c = sh.getLastColumn();
  ['Usuario portal', 'Clave portal'].forEach(n => { if (h.indexOf(n) < 0) sh.getRange(3, ++c).setValue(n).setFontWeight('bold'); });
}
function aqHex_(bytes) { return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function aqHashClave_(sal, clave) { return aqHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + clave, Utilities.Charset.UTF_8)); }
function aqClaveOk_(guardada, clave) { const p = String(guardada || '').split(':'); return p.length === 2 && !!p[0] && aqHashClave_(p[0], clave) === p[1]; }
// Contraseña al azar de 8 letras y números fáciles de dictar (sin 0/o, 1/l/i).
function aqNuevaClave_() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789', hx = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  let s = ''; for (let i = 0; i < 8; i++) s += a[parseInt(hx.substr(i * 4, 4), 16) % a.length]; return s;
}
function aqNuevoUsuario_(nombre, usados) {
  const limpio = String(nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const base = ((limpio[0] || 'inquilino').slice(0, 12) + (limpio[1] ? limpio[1][0] : '')) || 'inquilino';
  for (let i = 0; i < 50; i++) { const u = base + (10 + Math.floor(Math.random() * 90)); if (usados.indexOf(u) < 0) return u; }
  return base + Utilities.getUuid().slice(0, 4);
}
// Da (o renueva) el acceso del inquilino. La contraseña se muestra una sola vez: después solo se puede generar otra.
function aqDarAcceso_(ss, D, c) {
  aqColsAcceso_(ss);
  const usados = aqContratos_(ss, D).filter(x => x.id !== c.id).map(x => x.usu.toLowerCase());
  const usuario = c.usu && usados.indexOf(c.usu.toLowerCase()) < 0 ? c.usu : aqNuevoUsuario_(c.inq, usados), clave = aqNuevaClave_(), sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  nlActualizar_(ss, 'Contratos', 'ID', { ID: c.id, 'Usuario portal': usuario, 'Clave portal': sal + ':' + aqHashClave_(sal, clave) }, false);
  return { usuario, clave };
}
function aqDatosInquilino_(ss, D, c) {
  const hoy = tuHoy_(), cob = aqCobros_(ss).filter(x => x.con === c.id && x.mes <= aqMes_(hoy)).sort((a, b) => b.mes < a.mes ? -1 : 1).slice(0, 12);
  return { ok: true, c: c.id, tk: aqTk_(D.slug || '', c.id), inq: c.inq.split(' ')[0], dir: c.dir, ini: aqDdmm_(c.ini), fin: aqDdmm_(c.fin), alq: c.alq, exp: c.exp,
    ajuste: c.ajuste, cada: c.cada, prox: c.prox ? aqDdmm_(c.prox) : '', dia: c.dia, rec: c.rec,
    cobros: cob.map(x => { const e = aqEstado_(x, c, hoy); return { id: x.id, mes: aqMesTxt_(x.mes), total: x.total, vence: aqDdmm_(x.vence), est: e.est, recargo: e.recargo, pagado: x.pagado, fpago: aqDdmm_(x.fpago), recibo: x.recibo }; }),
    servicios: asInquilino_(ss, c, hoy),
    reclamos: aqReclamos_(ss).filter(x => x.con === c.id).slice(-8).reverse().map(x => ({ fecha: x.fecha, tema: x.tema, det: x.det.slice(0, 140), estado: x.estado })),
    extra: typeof apInquilino_ === 'function' ? apInquilino_(ss, D, c) : null };
}
function aqPublico_(accion, b, T, ss, D, L) {
  D.slug = T.slug;
  if (accion === 'aq_entrar' && b.usuario !== undefined) {
    const u = String(b.usuario || '').trim().toLowerCase(), cl = String(b.clave || '').trim();
    if (!u || !cl) return { ok: false, error: 'Completá tu usuario y tu contraseña.' };
    const cache = CacheService.getScriptCache(), ck = 'aqf_' + T.slug + '_' + u.slice(0, 40), fallos = +(cache.get(ck) || 0);
    if (fallos >= 8) return { ok: false, error: 'Probaste muchas veces. Esperá 15 minutos o pedile los datos a tu propietario.' };
    const c = aqContratos_(ss, D).find(x => x.vigente && x.usu && x.usu.toLowerCase() === u && aqClaveOk_(x.clave, cl));
    if (!c) { cache.put(ck, String(fallos + 1), 900); Utilities.sleep(600); return { ok: false, error: 'Usuario o contraseña incorrectos.' }; }
    cache.remove(ck);
    return aqDatosInquilino_(ss, D, c);
  }
  if (accion === 'aq_entrar') {
    const wa = tuWa_(b.wa), cod = String(b.cod || '').trim().toLowerCase();
    if (!wa || !cod) return { ok: false, error: 'Completá tu WhatsApp y el código del contrato.' };
    const c = aqContratos_(ss, D).find(x => x.vigente && x.cod && x.cod.toLowerCase() === cod && x.wa && (x.wa === wa || x.wa.slice(-8) === wa.slice(-8)));
    if (!c) { Utilities.sleep(600); return { ok: false, error: 'No encontramos un contrato con esos datos. Revisá el código o escribinos.' }; }
    return aqDatosInquilino_(ss, D, c);
  }
  const c = aqContratos_(ss, D).find(x => x.id === String(b.c || ''));
  if (!c || !c.vigente || String(b.tk || '') !== aqTk_(T.slug, c.id)) return { ok: false, error: 'Tu sesión venció. Volvé a entrar.', salir: true };
  if (accion === 'aq_datos') { if (typeof apMpRevisarPend_ === 'function') try { apMpRevisarPend_(ss, D, T.slug, c.id); } catch (e) { console.log('ap mp: ' + e); } return aqDatosInquilino_(ss, D, c); }
  if (accion === 'aq_informar') {
    const cb = aqCobros_(ss).find(x => x.id === String(b.id || '') && x.con === c.id);
    if (!cb) return { ok: false, error: 'No encontramos ese pago.' };
    if (/pagado/i.test(cb.estado)) return { ok: false, error: 'Ese pago ya figura como pagado.' };
    const nota = aqTxt_(b.nota, 200), medio = aqTxt_(b.medio, 40);
    nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Informado', Medio: medio || cb.medio, Notas: (cb.notas ? cb.notas + ' · ' : '') + 'Inquilino avisó que pagó ' + Utilities.formatDate(new Date(), NL_TZ, 'dd/MM HH:mm') + (nota ? ': ' + nota : '') }, false);
    return aqDatosInquilino_(ss, D, c);
  }
  if (accion === 'aq_reclamo') {
    const tema = AQ_TEMAS.indexOf(String(b.tema)) >= 0 ? String(b.tema) : 'Otro', det = aqTxt_(b.detalle, 600), urg = /urgente/i.test(String(b.urgencia)) ? 'Urgente' : 'Normal';
    if (det.length < 8) return { ok: false, error: 'Contanos un poco más qué pasa.' };
    const abiertos = aqReclamos_(ss).filter(x => x.con === c.id && !/resuelto/i.test(x.estado)).length;
    if (abiertos >= 6) return { ok: false, error: 'Tenés varios reclamos abiertos. Escribinos por WhatsApp.' };
    const id = 'R-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss');
    nlAgregar_(ss, 'Reclamos', { ID: id, Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Contrato: c.id, Propiedad: c.dir, Inquilino: c.inq, WhatsApp: c.wa, Tema: tema, Urgencia: urg,
      Detalle: det, Estado: 'Nuevo' }, 'ID');
    try { nlAvisar_(L, 'reclamo', { id, propiedad: c.dir, tema, urgencia: urg }); } catch (e) {}
    const r = aqDatosInquilino_(ss, D, c); r.nuevo = id; return r;
  }
  const rs = asPublico_(accion, b, ss, D, c); if (rs) return rs;
  const rx = typeof apPublico_ === 'function' ? apPublico_(accion, b, T, ss, D, L, c) : null; if (rx) return rx;
  return { ok: false, error: 'Acción desconocida.' };
}

// ── Panel ──
function aqPanel_(accion, b, T, ss, D, L) {
  const hoy = tuHoy_(), rs = asPanel_(accion, b, ss, D); if (rs) return rs;
  const rx = /^panel_ap_/.test(accion) && typeof apPanel_ === 'function' ? apPanel_(accion, b, T, ss, D, L) : null; if (rx) return rx;
  const rd = /^panel_aq_(ficha|ev_)/.test(accion) && typeof dnPanel_ === 'function' ? dnPanel_(accion, b, T, ss, D, L) : null; if (rd) return rd;
  if (accion === 'panel_aq_todo') {
    if (typeof apMpRevisarPend_ === 'function') try { apMpRevisarPend_(ss, D, T.slug, ''); } catch (e) { console.log('ap mp: ' + e); }
    const mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : aqMes_(hoy);
    aqPrecargar_(ss);
    try { return aqTodo_(b, T, ss, D, L, hoy, mes); } finally { AQ_PRE = null; }
  }
  return aqPanelResto_(accion, b, T, ss, D, L, hoy);
}
function aqTodo_(b, T, ss, D, L, hoy, mes) {
  {
    const P = aqProps_(ss), C = aqContratos_(ss, D, P), CM = {}; C.forEach(c => CM[c.id] = c);
    const cob = aqCobros_(ss).filter(x => x.mes === mes).map(x => { const c = CM[x.con], e = aqEstado_(x, c, hoy);
      return { id: x.id, con: x.con, prop: x.prop, inq: x.inq, wa: c ? c.wa : '', alq: x.alq, exp: x.exp, otros: x.otros, total: x.total, vence: aqDdmm_(x.vence), est: e.est, dias: e.dias || 0, recargo: e.recargo,
        pagado: x.pagado, fpago: aqDdmm_(x.fpago), medio: x.medio, recibo: x.recibo, liq: x.liq, notas: x.notas, duenio: c ? c.duenio : '' }; });
    const en60 = aqSumarMeses_(hoy, 2), R = aqReclamos_(ss), G = aqGastos_(ss);
    const con = C.map(c => ({ id: c.id, prop: c.prop, dir: c.dir, inq: c.inq, wa: c.wa, ini: aqDdmm_(c.ini), fin: aqDdmm_(c.fin), alq: c.alq, exp: c.exp, ajuste: c.ajuste, cada: c.cada,
      prox: aqDdmm_(c.prox), proxIso: c.prox, ajusteYa: !!(c.vigente && c.prox && c.prox <= aqSumarMeses_(hoy, 1)), vence: !!(c.vigente && c.fin && c.fin <= en60), vencido: !!(c.fin && c.fin < hoy),
      dia: c.dia, com: c.com, rec: c.rec, estado: c.estado, cod: c.cod, duenio: c.duenio, waD: c.waD, notas: c.notas.slice(-300), usu: c.usu, acceso: !!(c.usu && c.clave) }));
    const kpi = { cobrado: cob.reduce((s, x) => s + (x.est === 'Pagado' ? (x.pagado || x.total) : x.est === 'Parcial' ? x.pagado : 0), 0),
      aCobrar: cob.reduce((s, x) => s + (x.est === 'Pagado' ? 0 : x.total - (x.pagado || 0)), 0), vencidos: cob.filter(x => x.est === 'Vencido').length,
      informados: cob.filter(x => x.est === 'Informado').length, reclamos: R.filter(x => !/resuelto/i.test(x.estado)).length,
      vencen: con.filter(x => x.vence && !x.vencido).length, ajustes: con.filter(x => x.ajusteYa).length, vigentes: C.filter(c => c.vigente).length,
      disponibles: P.filter(p => /disponible/i.test(p.estado)).length };
    return { ok: true, mes, mesTxt: aqMesTxt_(mes), hoy: aqDdmm_(hoy), sinGenerar: C.filter(c => c.vigente && c.alq).length > cob.length, cobros: cob, contratos: con,
      props: P.map(p => ({ id: p.id, dir: aqNombreProp_(p), zona: p.zona, tipo: p.tipo, amb: p.amb, duenio: p.duenio, waD: p.waD, estado: p.estado, pedido: p.pedido, exp: p.exp, publicar: p.publicar })),
      reclamos: R.slice(-80).reverse().map(x => ({ id: x.id, fecha: x.fecha, prop: x.prop, inq: x.inq, wa: x.wa, tema: x.tema, urg: x.urg, det: x.det, estado: x.estado, cargo: x.cargo, costo: x.costo, paga: x.paga })),
      gastos: G.filter(g => aqMes_(g.fecha) === mes).map(g => ({ id: g.id, fecha: aqDdmm_(g.fecha), prop: g.prop, concepto: g.concepto, monto: g.monto, paga: g.paga, liq: g.liq })),
      kpi, cfg: { alias: String(D.cfg.aq_alias || ''), titular: String(D.cfg.aq_titular || ''), nombre: D.cfg.nombre_local || '', dir: D.cfg.direccion || '', wa: tuWa_(D.cfg.whatsapp_local),
        duenio: aqEsDuenio_(D, T.slug), pagina: L.pub ? nlLinkLocal_(L.pub, T.slug, '') : '' } };
  }
}
function aqPanelResto_(accion, b, T, ss, D, L, hoy) {
  if (accion === 'panel_aq_generar') { const n = aqGenerar_(ss, D, String(b.mes || '')); return { ok: true, n }; }
  if (accion === 'panel_aq_pago') {
    const cb = aqCobros_(ss).find(x => x.id === String(b.id || '')); if (!cb) return { ok: false, error: 'No encontramos ese cobro.' };
    const monto = aqPlata_(b.monto) || cb.total, medio = aqTxt_(b.medio, 40) || 'Transferencia', f = aqIso_(b.fecha) || hoy;
    const pagado = Math.min((/parcial/i.test(cb.estado) ? cb.pagado : 0) + monto, 99999999);
    let recibo = cb.recibo;
    if (!recibo) { const n = aqCobros_(ss).reduce((m, x) => Math.max(m, tuNum_(x.recibo)), 0); recibo = 'R-' + ('0000' + (n + 1)).slice(-5); }
    nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Pagado: pagado, 'Fecha de pago': aqDdmm_(f), Medio: medio, Estado: pagado >= cb.total ? 'Pagado' : 'Parcial', Recibo: recibo,
      Notas: aqTxt_(b.nota, 200) ? (cb.notas ? cb.notas + ' · ' : '') + aqTxt_(b.nota, 200) : undefined }, false);
    return { ok: true, recibo };
  }
  if (accion === 'panel_aq_anular_pago') {
    const cb = aqCobros_(ss).find(x => x.id === String(b.id || '')); if (!cb) return { ok: false, error: 'No encontramos ese cobro.' };
    if (cb.liq) return { ok: false, error: 'Ese cobro ya se liquidó al propietario.' };
    nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Pagado: '', 'Fecha de pago': '', Estado: 'Pendiente', Notas: (cb.notas ? cb.notas + ' · ' : '') + 'Pago anulado ' + aqDdmm_(hoy) }, false);
    return { ok: true };
  }
  if (accion === 'panel_aq_otros') { // sumar un cargo (ABL, reparación a cargo del inquilino…) a un cobro
    const cb = aqCobros_(ss).find(x => x.id === String(b.id || '')); if (!cb) return { ok: false, error: 'No encontramos ese cobro.' };
    const otros = aqPlata_(b.monto) * (/^-/.test(String(b.monto)) ? -1 : 1);
    nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Otros: otros, Total: cb.alq + cb.exp + otros, Notas: aqTxt_(b.concepto, 80) ? (cb.notas ? cb.notas + ' · ' : '') + 'Otros: ' + aqTxt_(b.concepto, 80) : undefined }, false);
    return { ok: true };
  }
  if (accion === 'panel_aq_ajuste') {
    const c = aqContratos_(ss, D).find(x => x.id === String(b.id || '')); if (!c) return { ok: false, error: 'No encontramos ese contrato.' };
    const pct = aqPct_(b.pct); if (!(pct > -50 && pct < 500) || !pct) return { ok: false, error: 'Poné el porcentaje de aumento (por ejemplo 18,5).' };
    const nuevo = Math.round(c.alq * (1 + pct / 100) / 100) * 100, desde = c.prox || hoy;
    nlActualizar_(ss, 'Contratos', 'ID', { ID: c.id, Alquiler: nuevo, 'Último ajuste': aqDdmm_(desde),
      Notas: (c.notas ? c.notas + '\n' : '') + aqDdmm_(hoy) + ': ajuste ' + c.ajuste + ' ' + String(pct).replace('.', ',') + '% · ' + tuPlata_(c.alq) + ' → ' + tuPlata_(nuevo) + ' desde ' + aqDdmm_(desde) }, false);
    // Si el cobro del mes del ajuste ya estaba generado y sin pagar, se actualiza.
    const cb = aqCobros_(ss).find(x => x.con === c.id && x.mes === aqMes_(desde) && !/pagado|parcial/i.test(x.estado));
    if (cb) nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Alquiler: nuevo, Total: nuevo + cb.exp + cb.otros }, false);
    return { ok: true, nuevo };
  }
  // Cambiar el alquiler a mano (arreglo de palabra, monto distinto al del índice, cambio de expensas o de cómo se ajusta).
  if (accion === 'panel_aq_precio') {
    const c = aqContratos_(ss, D).find(x => x.id === String(b.id || '')); if (!c) return { ok: false, error: 'No encontramos ese contrato.' };
    const alq = aqPlata_(b.alq); if (!(alq >= 1000 && alq < 1e9)) return { ok: false, error: 'Poné el nuevo alquiler por mes.' };
    const exp = String(b.exp == null ? '' : b.exp).trim() === '' ? c.exp : aqPlata_(b.exp);
    const mesHoy = aqMes_(hoy), desde = /^\d{4}-\d{2}$/.test(String(b.desde || '')) ? String(b.desde) : mesHoy;
    if (desde < mesHoy || desde > aqMes_(aqSumarMeses_(hoy, 12))) return { ok: false, error: 'Elegí desde qué mes rige.' };
    const o = { ID: c.id, Alquiler: alq, Expensas: exp || '' };
    let aj = c.ajuste, cada = c.cada;
    if (b.ajuste !== undefined && AQ_AJUSTES.indexOf(String(b.ajuste)) >= 0) { aj = String(b.ajuste); cada = /sin ajuste/i.test(aj) ? 0 : (tuNum_(b.cada) || c.cada || 3); o.Ajuste = aj; o['Cada (meses)'] = cada || ''; }
    // Si cuenta como el ajuste que tocaba, el próximo se calcula desde esa fecha.
    if (b.cuenta && c.prox) o['Último ajuste'] = aqDdmm_(c.prox);
    const cambio = [];
    if (alq !== c.alq) cambio.push('alquiler ' + tuPlata_(c.alq) + ' → ' + tuPlata_(alq));
    if ((exp || 0) !== (c.exp || 0)) cambio.push('expensas ' + tuPlata_(c.exp || 0) + ' → ' + tuPlata_(exp || 0));
    if (aj !== c.ajuste || (cada || 0) !== (c.cada || 0)) cambio.push('ajuste ' + aj + (cada ? ' cada ' + cada + ' meses' : ''));
    if (!cambio.length && !o['Último ajuste']) return { ok: false, error: 'No cambiaste nada.' };
    const motivo = aqTxt_(b.motivo, 120), MS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], desdeTxt = MS[+desde.slice(5) - 1] + ' ' + desde.slice(0, 4);
    o.Notas = (c.notas ? c.notas + '\n' : '') + aqDdmm_(hoy) + ': cambio a mano · ' + (cambio.join(' · ') || 'cuenta como ajuste') + ' desde ' + desdeTxt + (o['Último ajuste'] ? ' (cuenta como el ajuste del ' + aqDdmm_(c.prox) + ')' : '') + (motivo ? ' · ' + motivo : '');
    // Los meses anteriores a «desde» que todavía no se generaron quedan con el monto viejo.
    const ya = {}; aqCobros_(ss).forEach(x => ya[x.id] = 1);
    for (let m = mesHoy; m < desde; m = aqMes_(aqSumarMeses_(m + '-01', 1))) aqGenerarUno_(ss, c, m, ya);
    nlActualizar_(ss, 'Contratos', 'ID', o, false);
    // Los cobros ya generados desde ese mes y sin pagar pasan al monto nuevo.
    let n = 0;
    aqCobros_(ss).filter(x => x.con === c.id && x.mes >= desde && !/pagado|parcial/i.test(x.estado)).forEach(x => {
      nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: x.id, Alquiler: alq, Expensas: exp || 0, Total: alq + (exp || 0) + x.otros }, false); n++; });
    return { ok: true, alq, exp: exp || 0, desde, desdeTxt, cobros: n };
  }
  if (accion === 'panel_aq_reclamo') {
    const r = aqReclamos_(ss).find(x => x.id === String(b.id || '')); if (!r) return { ok: false, error: 'No encontramos ese reclamo.' };
    const o = { ID: r.id };
    if (b.estado !== undefined) { if (['Nuevo', 'En curso', 'Resuelto'].indexOf(String(b.estado)) < 0) return { ok: false, error: 'Estado no válido.' }; o.Estado = String(b.estado); }
    if (b.cargo !== undefined) o['A cargo de'] = aqTxt_(b.cargo, 60);
    if (b.costo !== undefined) o.Costo = aqPlata_(b.costo) || '';
    if (b.paga !== undefined) o.Paga = ['Propietario', 'Inquilino', 'Inmobiliaria'].indexOf(String(b.paga)) >= 0 ? String(b.paga) : '';
    nlActualizar_(ss, 'Reclamos', 'ID', o, false);
    // Un arreglo con costo a cargo del propietario se descuenta en la liquidación.
    if (o.Estado === 'Resuelto' && (o.Costo || r.costo) && (o.Paga || r.paga) === 'Propietario') {
      const p = aqContratos_(ss, D).find(c => c.id === r.con);
      nlActualizar_(ss, 'Gastos', 'ID', { ID: 'G-' + r.id, Fecha: aqDdmm_(hoy), Propiedad: p ? p.prop : r.prop, Concepto: 'Reclamo ' + r.tema + (o['A cargo de'] || r.cargo ? ' (' + (o['A cargo de'] || r.cargo) + ')' : ''), Monto: o.Costo || r.costo, Paga: 'Propietario' }, true);
    }
    return { ok: true };
  }
  if (accion === 'panel_aq_gasto') {
    const P = aqProps_(ss), p = P.find(x => x.id === String(b.prop || '')); if (!p) return { ok: false, error: 'Elegí la propiedad.' };
    const monto = aqPlata_(b.monto), concepto = aqTxt_(b.concepto, 80); if (!monto || !concepto) return { ok: false, error: 'Completá concepto y monto.' };
    nlAgregar_(ss, 'Gastos', { ID: 'G-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss'), Fecha: aqDdmm_(aqIso_(b.fecha) || hoy), Propiedad: p.id, Concepto: concepto, Monto: monto,
      Paga: /inmobil/i.test(String(b.paga)) ? 'Inmobiliaria' : 'Propietario' }, 'ID');
    return { ok: true };
  }
  if (accion === 'panel_aq_prop') { // estado y publicar desde el panel
    const p = aqProps_(ss).find(x => x.id === String(b.id || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
    const o = { ID: p.id };
    if (b.estado !== undefined) { if (['Disponible', 'Reservada', 'Alquilada', 'Vendida', 'No disponible'].indexOf(String(b.estado)) < 0) return { ok: false, error: 'Estado no válido.' }; o.Estado = String(b.estado); }
    if (b.publicar !== undefined) o.Publicar = !!b.publicar;
    if (b.pedido !== undefined) o['Alquiler pedido'] = aqPlata_(b.pedido) || '';
    nlActualizar_(ss, 'Propiedades', 'ID', o, false);
    return { ok: true };
  }
  if (accion === 'panel_aq_acceso') {
    const c = aqContratos_(ss, D).find(x => x.id === String(b.id || '')); if (!c) return { ok: false, error: 'No encontramos ese contrato.' };
    if (!c.vigente) return { ok: false, error: 'El contrato no está vigente.' };
    return Object.assign({ ok: true }, aqDarAcceso_(ss, D, c));
  }
  if (accion === 'panel_aq_prop_nueva') {
    const dir = aqTxt_(b.dir, 120); if (dir.length < 3) return { ok: false, error: 'Poné la dirección.' };
    const P = aqProps_(ss), uni = aqTxt_(b.uni, 30);
    if (P.some(p => p.dir.toLowerCase() === dir.toLowerCase() && p.uni.toLowerCase() === uni.toLowerCase())) return { ok: false, error: 'Esa propiedad ya está cargada.' };
    if (P.length >= 300) return { ok: false, error: 'Llegaste al máximo de propiedades.' };
    let n = 0; P.forEach(p => { const m = p.id.match(/^P(\d+)$/); if (m) n = Math.max(n, +m[1]); });
    const id = 'P' + ('0' + (n + 1)).slice(-2), duenio = aqEsDuenio_(D, T.slug);
    nlAgregar_(ss, 'Propiedades', { ID: id, 'Dirección': dir, Unidad: uni, Zona: aqTxt_(b.zona, 60), Tipo: aqTxt_(b.tipo, 40) || 'Departamento', Ambientes: tuNum_(b.amb) || '',
      Propietario: aqTxt_(b.duenio, 80) || (duenio ? aqTxt_(D.cfg.responsable || D.cfg.nombre_local, 80) : ''), 'WhatsApp propietario': tuWa_(b.waD) ? "'" + tuWa_(b.waD) : '',
      Estado: 'Disponible', 'Alquiler pedido': aqPlata_(b.pedido) || '', Expensas: aqPlata_(b.exp) || '', 'Descripción': aqTxt_(b.desc, 400), Publicar: !duenio && !!b.publicar }, 'ID');
    return { ok: true, id };
  }
  if (accion === 'panel_aq_contrato_nuevo') {
    const p = aqProps_(ss).find(x => x.id === String(b.prop || '')); if (!p) return { ok: false, error: 'Elegí la propiedad.' };
    const inq = aqTxt_(b.inq, 80); if (inq.length < 2) return { ok: false, error: 'Poné el nombre del inquilino.' };
    // Acuerdo de palabra (sin contrato firmado): sin fecha de fin ni ajuste; el monto es opcional. Sirve para darle acceso al inquilino igual.
    const palabra = !!b.palabra, alq = aqPlata_(b.alq); if (!alq && !palabra) return { ok: false, error: 'Poné el monto del alquiler.' };
    const ini = aqIso_(b.ini) || (palabra ? hoy : ''), fin = palabra ? '' : aqIso_(b.fin);
    if (!palabra && (!ini || !fin)) return { ok: false, error: 'Poné las fechas de inicio y fin.' };
    if (!palabra && fin <= ini) return { ok: false, error: 'La fecha de fin tiene que ser después del inicio.' };
    const C = aqContratos_(ss, D);
    if (C.some(c => c.vigente && c.prop === p.id)) return { ok: false, error: 'Esa propiedad ya tiene un contrato vigente.' };
    let n = 0; C.forEach(c => { const m = c.id.match(/^C(\d+)$/); if (m) n = Math.max(n, +m[1]); });
    const id = 'C' + ('0' + (n + 1)).slice(-2), aj = !palabra && AQ_AJUSTES.indexOf(String(b.ajuste)) >= 0 ? String(b.ajuste) : 'Sin ajuste';
    aqColsAcceso_(ss);
    nlAgregar_(ss, 'Contratos', { ID: id, Propiedad: p.id, Inquilino: inq, 'WhatsApp inquilino': tuWa_(b.wa) ? "'" + tuWa_(b.wa) : '', 'Email inquilino': aqTxt_(b.email, 80),
      Inicio: aqDdmm_(ini), Fin: aqDdmm_(fin), Alquiler: alq || '', Expensas: aqPlata_(b.exp) || '', Ajuste: aj, 'Cada (meses)': /sin ajuste/i.test(aj) ? '' : (tuNum_(b.cada) || ''),
      'Día de pago': Math.min(Math.max(tuNum_(b.dia) || 10, 1), 28), 'Depósito': aqPlata_(b.dep) || '', Estado: fin && fin < hoy ? 'Finalizado' : 'Vigente', 'Código': aqCodigo_(),
      Notas: (palabra ? 'Acuerdo de palabra (sin contrato firmado). ' : '') + 'Cargado desde el panel ' + aqDdmm_(hoy) }, 'ID');
    nlActualizar_(ss, 'Propiedades', 'ID', { ID: p.id, Estado: 'Alquilada', Publicar: false }, false);
    const out = { ok: true, id };
    if (aqEsDuenio_(D, T.slug) && (palabra || fin >= hoy)) { const c = aqContratos_(ss, D).find(x => x.id === id); if (c) Object.assign(out, aqDarAcceso_(ss, D, c)); }
    return out;
  }
  if (accion === 'panel_aq_liquidacion') return aqLiquidacion_(ss, D, String(b.mes || ''), String(b.duenio || ''), !!b.marcar);
  return { ok: false, error: 'Acción desconocida.' };
}

// Liquidación al propietario: alquileres cobrados del mes − comisión − gastos a su cargo.
// Las expensas no entran (van al consorcio).
function aqLiquidacion_(ss, D, mes, duenio, marcar) {
  if (!/^\d{4}-\d{2}$/.test(mes)) return { ok: false, error: 'Mes no válido.' };
  const C = aqContratos_(ss, D), P = aqProps_(ss), CM = {}; C.forEach(c => CM[c.id] = c);
  const dueños = {}; P.forEach(p => { if (p.duenio) dueños[p.duenio] = p.waD || dueños[p.duenio] || ''; });
  if (!duenio) return { ok: true, duenios: Object.keys(dueños).sort() };
  const props = P.filter(p => p.duenio === duenio), ids = props.map(p => p.id), noms = {}; props.forEach(p => noms[p.id] = aqNombreProp_(p));
  const cob = aqCobros_(ss).filter(x => x.mes === mes && CM[x.con] && ids.indexOf(CM[x.con].prop) >= 0 && /pagado|parcial/i.test(x.estado));
  const gas = aqGastos_(ss).filter(g => aqMes_(g.fecha) === mes && ids.indexOf(g.prop) >= 0 && g.paga === 'Propietario');
  const lineas = cob.map(x => { const c = CM[x.con], base = Math.min(x.pagado || x.total, x.alq + x.otros) || x.alq, com = Math.round(base * c.com / 100);
    return { id: x.id, prop: c.dir, inq: c.inq, cobrado: base, comPct: c.com, com, fpago: aqDdmm_(x.fpago), recibo: x.recibo, liq: x.liq }; });
  const g = gas.map(x => ({ id: x.id, prop: noms[x.prop] || x.prop, concepto: x.concepto, monto: x.monto, fecha: aqDdmm_(x.fecha), liq: x.liq }));
  const tot = { cobrado: lineas.reduce((s, x) => s + x.cobrado, 0), com: lineas.reduce((s, x) => s + x.com, 0), gastos: g.reduce((s, x) => s + x.monto, 0) };
  tot.neto = tot.cobrado - tot.com - tot.gastos;
  if (marcar) {
    const f = Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy');
    lineas.forEach(x => { if (!x.liq) nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: x.id, Liquidado: f }, false); });
    g.forEach(x => { if (!x.liq) nlActualizar_(ss, 'Gastos', 'ID', { ID: x.id, Liquidado: f }, false); });
  }
  const pend = C.filter(c => c.vigente && ids.indexOf(c.prop) >= 0).filter(c => !cob.some(x => x.con === c.id)).map(c => c.dir);
  const sv = asResumenDuenio_(ss, ids, mes).map(x => Object.assign(x, { dir: noms[x.prop] || x.prop }));
  return { ok: true, duenio, wa: dueños[duenio] || '', mes, mesTxt: aqMesTxt_(mes), lineas, gastos: g, tot, pendientes: pend, marcado: !!marcar, servicios: sv };
}

// ── Página pública ──
const AQ_CSS = `:root{--bg:#F3F1EC;--paper:#FFFFFF;--ink:#17252B;--ink2:#3A4A50;--mut:#6F7C80;--line:#DFDDD6;--line2:#ECEAE4;--acc:#1F5C4D;--acc2:#E3EEE9;--warn:#946200;--warn2:#F8EDD3;--bad:#A23B2C;--bad2:#F6E0DA;--ok:#2E6B3F;--ok2:#E2EFE4}
*{box-sizing:border-box;margin:0;padding:0}html{-webkit-text-size-adjust:100%}
body{background:var(--bg);color:var(--ink);font:15px/1.45 'Inter Tight',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}button[disabled]{opacity:.5;cursor:default}
input,select,textarea{font:inherit;color:var(--ink);width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 13px;background:#fff}
input:focus,select:focus,textarea:focus{outline:2px solid var(--acc);outline-offset:-1px;border-color:transparent}
.serif{font-family:Newsreader,Georgia,serif;font-weight:400}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;font-weight:600;padding:12px 18px;border-radius:10px;background:var(--ink);color:#fff;font-size:14.5px}
.btn.acc{background:var(--acc)}.btn.sec{background:var(--paper);color:var(--ink);border:1px solid var(--line)}.btn.full{display:flex;width:100%}.btn.chico{padding:8px 12px;font-size:13px}
.err{color:var(--bad);font-size:13px;margin-top:10px}.err:empty{display:none}
.tag{display:inline-block;font-size:11.5px;font-weight:600;padding:3px 8px;border-radius:99px;background:var(--line2);color:var(--ink2);white-space:nowrap}
.tag.ok{background:var(--ok2);color:var(--ok)}.tag.warn{background:var(--warn2);color:var(--warn)}.tag.bad{background:var(--bad2);color:var(--bad)}.tag.acc{background:var(--acc2);color:var(--acc)}
.vacio{color:var(--mut);font-size:14px;padding:18px 0;text-align:center}
.hoja{position:fixed;inset:0;z-index:40;display:none;align-items:flex-end;justify-content:center;background:rgba(15,25,30,.45)}
.hoja.on{display:flex}.hoja .in{background:var(--paper);width:100%;max-width:460px;border-radius:18px 18px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));max-height:92vh;overflow:auto;position:relative}
@media(min-width:760px){.hoja{align-items:center}.hoja .in{border-radius:18px}}
.hoja h3{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:24px;margin-bottom:4px}.hoja .sub{color:var(--mut);font-size:13.5px;margin-bottom:16px}
.campo{margin-bottom:12px}.campo>span{display:block;font-size:13px;font-weight:600;margin-bottom:6px}.campo small{display:block;color:var(--mut);font-size:12px;margin-top:5px}
.cerrar{position:absolute;right:14px;top:10px;font-size:26px;line-height:1;color:var(--mut)}
.res{border:1px solid var(--line);border-radius:12px;padding:2px 14px;margin:14px 0}.res div{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line2);font-size:14px}.res div:last-child{border:0}.res span{color:var(--mut)}`;

function aqHtmlPagina_(D, L, P) {
  const cfg = D.cfg, wa = tuWa_(cfg.whatsapp_local), duenio = aqEsDuenio_(D, L.slug);
  // Propietario: sus propiedades no se muestran (ni la dirección): la página es solo el acceso del inquilino.
  if (duenio) P = [];
  const props = (P || []).filter(p => p.publicar && /disponible|reservada/i.test(p.estado)).map(p => ({ id: p.id, zona: p.zona, tipo: p.tipo, amb: p.amb, pedido: p.pedido, exp: p.exp, desc: p.desc.slice(0, 260), foto: p.foto, res: /reservada/i.test(p.estado) }));
  const visitas = D.servicios && D.servicios.some(s => s.online) && tuSi_(cfg.mod_turnos ?? 'Sí');
  const datos = { slug: L.slug, api: L.api, nombre: cfg.nombre_local || '', wa, props, visitas, visitasLink: '?vista=turnos' + (L.pub && L.pub.indexOf('local.nodelico.com') < 0 ? '&l=' + L.slug : ''),
    alias: String(cfg.aq_alias || ''), titular: String(cfg.aq_titular || ''), msjPago: String(aqCfg_(D, 'aq_mensaje_pago', '')), temas: AQ_TEMAS,
    ig: String(cfg.instagram || '').replace(/^@/, ''), dir: duenio ? '' : cfg.direccion || '', horario: String(cfg.horario_atencion || ''), duenio };
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#17252B">
<title>${tuE_(cfg.nombre_local)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${AQ_FUENTES}&display=swap" rel="stylesheet">
<style>${AQ_CSS}
header{background:var(--ink);color:#fff;padding:34px 18px 70px}
header .in{max-width:1040px;margin:0 auto}header .tipo{font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:#9FC2B6;font-weight:600}
header h1{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:clamp(32px,6vw,48px);line-height:1.04;letter-spacing:-.5px;margin-top:8px}
header p{color:#B9C6C9;font-size:14px;margin-top:8px}
main{max-width:1040px;margin:-46px auto 0;padding:0 18px 56px}
.sw{display:flex;gap:4px;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:4px;width:max-content;box-shadow:0 8px 24px rgba(15,25,30,.08)}
.sw button{padding:9px 16px;border-radius:9px;font-weight:600;font-size:14px;color:var(--mut)}.sw button.on{background:var(--ink);color:#fff}
h2.t{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:28px;margin:26px 0 4px}.st{color:var(--mut);font-size:14px;margin-bottom:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px}
.pr{background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}
.pr .ft{aspect-ratio:16/10;background:#DCE3E1 center/cover no-repeat;position:relative}
.pr .ft .ph{position:absolute;inset:0;display:grid;place-items:center;color:#8FA19D}.pr .ft .ph svg{width:44px;height:44px;stroke:currentColor;fill:none;stroke-width:1.3}
.pr .ft .tag{position:absolute;left:12px;top:12px}
.pr .cu{padding:14px 16px 16px;display:flex;flex-direction:column;gap:6px;flex:1}
.pr .zo{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);font-weight:600}
.pr h3{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:22px;line-height:1.15}
.pr .pz{font-size:20px;font-weight:700}.pr .pz small{font-size:13px;font-weight:500;color:var(--mut)}
.pr p{color:var(--ink2);font-size:13.5px;flex:1}
.pr .ac{display:flex;gap:8px;margin-top:8px}.pr .ac .btn{flex:1;padding:10px 12px;font-size:13.5px}
.portal{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:20px;max-width:520px}
.pago{background:var(--ink);color:#fff;border-radius:16px;padding:20px;margin:18px 0 12px}
.pago small{color:#B9C6C9;font-size:12.5px;display:block}.pago .m{font-family:Newsreader,Georgia,serif;font-size:42px;line-height:1.05;margin:6px 0 2px}
.pago .fila{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px}
.pago .btn{background:#fff;color:var(--ink)}.pago .tag{background:rgba(255,255,255,.14);color:#fff}.pago .tag.bad{background:#F6E0DA;color:var(--bad)}.pago .tag.ok{background:#E2EFE4;color:var(--ok)}
.alias{display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--paper);border:1px dashed var(--line);border-radius:12px;padding:12px 14px;margin-bottom:12px}
.alias b{font-size:15px;word-break:break-all}.alias small{display:block;color:var(--mut);font-size:12px}
.blk h5{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:22px 0 8px;font-weight:600}
.it{display:flex;align-items:center;gap:12px;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:11px 14px;margin-bottom:8px}
.it .d{flex:1;min-width:0}.it .d b{display:block;font-size:14.5px}.it .d small{color:var(--mut);font-size:12.5px}
.top-i{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:24px}.top-i b{font-size:16px}.top-i button{color:var(--mut);font-size:13px;text-decoration:underline;text-underline-offset:3px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.chips button{border:1px solid var(--line);border-radius:99px;padding:7px 12px;font-size:13px;background:#fff}.chips button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.mas{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:34px}
.mas a{display:flex;align-items:center;gap:12px;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:14px}.mas b{display:block;font-size:14px}.mas small{color:var(--mut);font-size:12.5px}
footer{text-align:center;font-size:11px;color:#9AA4A6;margin-top:30px}
body.duenio header{padding-bottom:40px}body.duenio main{margin-top:0}
</style></head><body${duenio ? ' class="duenio"' : ''}>
<header><div class="in"><div class="tipo">${duenio ? 'Portal del inquilino' : 'Administración de alquileres'}</div><h1>${tuE_(cfg.nombre_local)}</h1>${cfg.direccion && !duenio ? '<p>' + tuE_(cfg.direccion) + '</p>' : ''}</div></header>
<main><div class="sw"${duenio ? ' style="display:none"' : ''}><button class="on" data-v="props">Propiedades</button><button data-v="inq">Soy inquilino</button></div>
<section id="v-props"></section><section id="v-inq" hidden></section>
<div class="mas" id="mas"></div><footer>Hecho con Nodelico</footer></main>
<div class="hoja" id="hoja"><div class="in"><button class="cerrar" aria-label="Cerrar" data-cerrar>×</button><div id="hoja-c"></div></div></div>
<script>var D=${tuJ_(datos)};(${aqPaginaJs_.toString()})();</script>${typeof apPaginaExtra_ === 'function' ? apPaginaExtra_(D, L) : ''}${typeof imPaginaExtra_ === 'function' ? imPaginaExtra_(D, L) : ''}</body></html>`;
}

// Corre en el navegador.
function aqPaginaJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plata(n) { return '$' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function api(b) { b.slug = D.slug; return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function wa(txt) { return 'https://wa.me/' + D.wa + '?text=' + encodeURIComponent(txt); }
  function hoja(h) { $('#hoja-c').innerHTML = h; $('#hoja').classList.add('on'); }
  function cerrar() { $('#hoja').classList.remove('on'); }
  $('#hoja').onclick = function (e) { if (e.target.id === 'hoja' || e.target.hasAttribute('data-cerrar')) cerrar(); };
  var KEY = 'nl_aq_' + D.slug, S = null, filtro = '';
  try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  var CASA = '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>';

  document.querySelectorAll('.sw button').forEach(function (b) { b.onclick = function () { ver(b.dataset.v); }; });
  function ver(v) {
    document.querySelectorAll('.sw button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === v); });
    $('#v-props').hidden = v !== 'props'; $('#v-inq').hidden = v !== 'inq';
    if (v === 'inq') inq();
  }
  function props() {
    var tipos = []; D.props.forEach(function (p) { if (p.tipo && tipos.indexOf(p.tipo) < 0) tipos.push(p.tipo); });
    var L = D.props.filter(function (p) { return !filtro || p.tipo === filtro; });
    var h = '<h2 class="t">Disponibles para alquilar</h2><div class="st">' + (D.props.length ? 'Consultanos por WhatsApp o pedí una visita.' : 'Por ahora no tenemos propiedades publicadas.') + '</div>';
    if (tipos.length > 1) h += '<div class="chips"><button data-f="" class="' + (!filtro ? 'on' : '') + '">Todas</button>' + tipos.map(function (t) { return '<button data-f="' + esc(t) + '" class="' + (filtro === t ? 'on' : '') + '">' + esc(t) + '</button>'; }).join('') + '</div>';
    h += '<div class="grid">' + L.map(function (p) {
      var tit = (p.tipo || 'Propiedad') + (p.amb ? ' · ' + p.amb + (/^\d+$/.test(p.amb) ? (p.amb === '1' ? ' ambiente' : ' ambientes') : '') : '');
      var txt = 'Hola, vi en la página la propiedad ' + p.id + ' (' + tit + (p.zona ? ', ' + p.zona : '') + '). ¿Sigue disponible? ¿Puedo coordinar una visita?';
      return '<div class="pr"><div class="ft"' + (p.foto ? ' style="background-image:url(\'' + esc(p.foto) + '\')"' : '') + '>' + (p.foto ? '' : '<div class="ph">' + CASA + '</div>') + (p.res ? '<span class="tag warn">Reservada</span>' : '') + '</div>' +
        '<div class="cu"><div class="zo">' + esc(p.zona || '') + '</div><h3>' + esc(tit) + '</h3>' +
        (p.pedido ? '<div class="pz">' + plata(p.pedido) + ' <small>por mes' + (p.exp ? ' + ' + plata(p.exp) + ' de expensas' : '') + '</small></div>' : '<div class="pz"><small>Consultá el precio</small></div>') +
        (p.desc ? '<p>' + esc(p.desc) + '</p>' : '<p></p>') +
        '<div class="ac">' + (D.wa ? '<a class="btn acc" target="_blank" rel="noopener" href="' + wa(txt) + '">Consultar</a>' : '') + (D.visitas ? '<a class="btn sec" href="' + esc(D.visitasLink) + '">Pedir visita</a>' : '') + '</div></div></div>';
    }).join('') + '</div>';
    $('#v-props').innerHTML = h;
    $('#v-props').querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filtro = b.dataset.f; props(); }; });
  }
  function guardar(r) { S = { c: r.c, tk: r.tk }; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function salir() { S = null; try { localStorage.removeItem(KEY); } catch (e) {} inq(); }
  function inq(r) {
    var el = $('#v-inq');
    if (!S && D.duenio) {
      el.innerHTML = '<h2 class="t">Entrá a tu alquiler</h2><div class="st">Mirá cuánto pagás este mes, avisá que pagaste y hacé reclamos.</div>' +
        '<form class="portal" id="i-form"><div class="campo"><span>Usuario</span><input id="i-u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="40"></div>' +
        '<div class="campo"><span>Contraseña</span><input id="i-p" type="password" autocomplete="current-password" maxlength="40"><small>Te los pasa tu propietario. Si no los tenés o te los olvidaste, pedíselos por WhatsApp.</small></div>' +
        '<button class="btn full" id="i-ok">Entrar</button><div class="err" id="i-err"></div></form>';
      $('#i-form').onsubmit = function (e) {
        e.preventDefault(); var b = $('#i-ok'); b.disabled = true; $('#i-err').textContent = '';
        api({ accion: 'aq_entrar', usuario: $('#i-u').value, clave: $('#i-p').value }).then(function (x) { b.disabled = false; if (!x.ok) { $('#i-err').textContent = x.error; return; } guardar(x); pintar(x); })
          .catch(function () { b.disabled = false; $('#i-err').textContent = 'No pudimos conectarnos. Probá de nuevo.'; });
      };
      return;
    }
    if (!S) {
      el.innerHTML = '<h2 class="t">Portal del inquilino</h2><div class="st">Mirá cuánto pagás este mes, avisá que pagaste y hacé reclamos.</div>' +
        '<div class="portal"><div class="campo"><span>Tu WhatsApp</span><input id="i-wa" inputmode="tel" autocomplete="tel" placeholder="11 2345 6789"></div>' +
        '<div class="campo"><span>Código del contrato</span><input id="i-cod" autocomplete="off" maxlength="12" placeholder="Te lo pasamos al firmar"><small>Si no lo tenés, pedinoslo por WhatsApp.</small></div>' +
        '<button class="btn full" id="i-ok">Entrar</button><div class="err" id="i-err"></div></div>';
      $('#i-ok').onclick = function () {
        var b = this; b.disabled = true; $('#i-err').textContent = '';
        api({ accion: 'aq_entrar', wa: $('#i-wa').value, cod: $('#i-cod').value }).then(function (x) { b.disabled = false; if (!x.ok) { $('#i-err').textContent = x.error; return; } guardar(x); pintar(x); })
          .catch(function () { b.disabled = false; $('#i-err').textContent = 'No pudimos conectarnos. Probá de nuevo.'; });
      };
      return;
    }
    if (r) return pintar(r);
    el.innerHTML = '<div class="vacio">Cargando…</div>';
    api({ accion: 'aq_datos', c: S.c, tk: S.tk }).then(function (x) { if (!x.ok) { if (x.salir) return salir(); el.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; } pintar(x); });
  }
  function pintar(R) {
    var el = $('#v-inq'), act = R.cobros.filter(function (c) { return c.est !== 'Pagado'; }).slice(-1)[0] || R.cobros[0];
    var h = '<div class="top-i"><b>Hola, ' + esc(R.inq) + '</b><button id="i-salir">Salir</button></div><div class="st" style="margin:2px 0 0">' + esc(R.dir) + '</div>';
    if (act) {
      var tag = act.est === 'Pagado' ? '<span class="tag ok">Pagado</span>' : act.est === 'Vencido' ? '<span class="tag bad">Vencido</span>' : act.est === 'Informado' ? '<span class="tag">Avisaste que pagaste</span>' : act.est === 'Parcial' ? '<span class="tag">Pago parcial</span>' : '<span class="tag">Vence el ' + esc(act.vence) + '</span>';
      var monto = act.total + (act.recargo || 0) - (act.est === 'Parcial' ? act.pagado : 0);
      h += '<div class="pago"><small>' + (act.est === 'Pagado' ? 'Último pago · ' : 'A pagar · ') + esc(act.mes) + '</small><div class="m">' + plata(act.est === 'Pagado' ? act.pagado || act.total : monto) + '</div>' +
        (act.recargo ? '<small>Incluye ' + plata(act.recargo) + ' de recargo por atraso</small>' : '') +
        '<div class="fila">' + tag + (/Pendiente|Vencido|Parcial/.test(act.est) ? '<button class="btn chico" id="i-pague" data-id="' + esc(act.id) + '">Ya pagué</button>' : '') + '</div></div>';
      if (D.alias && act.est !== 'Pagado') h += '<div class="alias"><div><small>Transferí a</small><b>' + esc(D.alias) + '</b>' + (D.titular ? '<small>' + esc(D.titular) + '</small>' : '') + '</div><button class="btn sec chico" id="i-copiar">Copiar</button></div>';
      if (D.msjPago && act.est !== 'Pagado') h += '<div class="st" style="font-size:13px">' + esc(D.msjPago) + '</div>';
    }
    h += '<div class="blk"><h5>Tu contrato</h5><div class="res"><div><span>Alquiler actual</span><b>' + plata(R.alq) + '</b></div>' + (R.exp ? '<div><span>Expensas</span><b>' + plata(R.exp) + '</b></div>' : '') +
      '<div><span>Vence cada mes el día</span><b>' + R.dia + '</b></div>' + (R.prox ? '<div><span>Próximo ajuste (' + esc(R.ajuste) + ')</span><b>' + esc(R.prox) + '</b></div>' : '') +
      '<div><span>Contrato</span><b>' + (R.fin ? esc(R.ini) + ' al ' + esc(R.fin) : 'Acuerdo de palabra' + (R.ini ? ', desde ' + esc(R.ini) : '')) + '</b></div></div></div>';
    if (R.servicios && R.servicios.length) h += '<div class="blk"><h5>Servicios de este mes</h5>' + R.servicios.map(function (x) {
      var tg = x.estado === 'Pagado' ? 'ok' : x.estado === 'Con deuda' ? 'bad' : x.estado === 'No vino factura' ? '' : 'warn';
      return '<div class="it"><div class="d"><b>' + esc(x.tipo) + (x.empresa ? ' · ' + esc(x.empresa) : '') + '</b><small>' + (x.num ? 'Cliente ' + esc(x.num) : '') + (x.monto ? ' · ' + plata(x.monto) : '') +
        (x.link ? ' · <a href="' + esc(x.link) + '" target="_blank" rel="noopener" style="text-decoration:underline">ver factura</a>' : '') + '</small></div>' +
        (x.estado === 'Pagado' ? '<span class="tag ok">Pagado</span>' : '<button class="btn chico sec" data-sv="' + esc(x.id) + '">' + (x.estado === 'Pendiente' ? 'Subir comprobante' : '<span class="tag ' + tg + '">' + esc(x.estado) + '</span>') + '</button>') + '</div>';
    }).join('') + '</div>';
    h += '<div class="blk"><h5>Reclamos</h5><button class="btn acc full" id="i-rec">Hacer un reclamo</button><div style="margin-top:10px">' + (R.reclamos.length ? R.reclamos.map(function (x) {
      return '<div class="it"><div class="d"><b>' + esc(x.tema) + '</b><small>' + esc(x.fecha) + ' · ' + esc(x.det) + '</small></div><span class="tag ' + (x.estado === 'Resuelto' ? 'ok' : x.estado === 'En curso' ? 'acc' : '') + '">' + esc(x.estado) + '</span></div>';
    }).join('') : '<div class="vacio" style="padding:8px 0">No tenés reclamos.</div>') + '</div></div>';
    h += '<div class="blk"><h5>Pagos</h5>' + R.cobros.map(function (c) {
      return '<div class="it"><div class="d"><b style="text-transform:capitalize">' + esc(c.mes) + '</b><small>' + plata(c.total) + (c.fpago ? ' · pagado el ' + esc(c.fpago) : ' · vence ' + esc(c.vence)) + (c.recibo ? ' · recibo ' + esc(c.recibo) : '') + '</small></div>' +
        '<span class="tag ' + (c.est === 'Pagado' ? 'ok' : c.est === 'Vencido' ? 'bad' : '') + '">' + esc(c.est) + '</span></div>';
    }).join('') + '</div>';
    el.innerHTML = h;
    $('#i-salir').onclick = salir;
    if ($('#i-copiar')) $('#i-copiar').onclick = function () { try { navigator.clipboard.writeText(D.alias); this.textContent = 'Copiado'; } catch (e) {} };
    if ($('#i-pague')) $('#i-pague').onclick = function () { pague(this.dataset.id); };
    $('#i-rec').onclick = reclamo;
    el.querySelectorAll('[data-sv]').forEach(function (b) { b.onclick = function () { servicio(R.servicios.filter(function (x) { return x.id === b.dataset.sv; })[0]); }; });
    if (window.AQI && AQI.despues) try { AQI.despues(R, el); } catch (e) { console.log(e); }
  }
  // Achica la foto antes de mandarla (máx. 1600 px, JPEG): un comprobante no necesita más.
  function leer(f, cb) {
    if (f.type === 'application/pdf') { if (f.size > 3e6) return cb(null, 'El PDF es muy pesado (máximo 3 MB).'); var r = new FileReader(); r.onload = function () { cb(r.result); }; r.readAsDataURL(f); return; }
    if (!/^image\//.test(f.type)) return cb(null, 'Tiene que ser una foto o un PDF.');
    var img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () { var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); cb(c.toDataURL('image/jpeg', 0.72)); };
    img.onerror = function () { cb(null, 'No pudimos leer la foto.'); }; img.src = u;
  }
  function servicio(x) {
    hoja('<h3>' + esc(x.tipo) + '</h3><div class="sub">' + esc([x.empresa, x.num ? 'cliente ' + x.num : ''].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="campo"><span>¿Cómo está?</span><select id="s-e"><option>Pagado</option><option>Con deuda</option><option>No vino factura</option></select></div>' +
      '<div class="campo" id="s-fc"><span>Foto o PDF del comprobante</span><input type="file" id="s-f" accept="image/*,application/pdf"></div>' +
      '<div class="campo"><span>Monto (opcional)</span><input id="s-m" inputmode="numeric"></div>' +
      '<button class="btn full acc" id="s-ok">Guardar</button><div class="err" id="s-err"></div>');
    $('#s-e').onchange = function () { $('#s-fc').querySelector('span').textContent = this.value === 'Pagado' ? 'Foto o PDF del comprobante' : 'Foto de la factura (opcional)'; };
    $('#s-ok').onclick = function () {
      var b = this, f = $('#s-f').files[0], est = $('#s-e').value; $('#s-err').textContent = '';
      if (!f && est === 'Pagado') { $('#s-err').textContent = 'Subí la foto o el PDF del comprobante.'; return; }
      b.disabled = true; b.textContent = 'Subiendo…';
      var mandar = function (dato) { api({ accion: 'aq_servicio', c: S.c, tk: S.tk, id: x.id, estado: est, monto: $('#s-m').value, archivo: dato || '' }).then(function (r) {
        b.disabled = false; b.textContent = 'Guardar'; if (!r.ok) { $('#s-err').textContent = r.error; return; } cerrar(); pintar(r); }).catch(function () { b.disabled = false; b.textContent = 'Guardar'; $('#s-err').textContent = 'No se pudo subir. Probá de nuevo.'; }); };
      if (f) leer(f, function (d, e) { if (e) { b.disabled = false; b.textContent = 'Guardar'; $('#s-err').textContent = e; return; } mandar(d); }); else mandar('');
    };
  }
  function pague(id) {
    hoja('<h3>Avisar que pagaste</h3><div class="sub">Lo revisamos y te queda el recibo acá.</div><div class="campo"><span>¿Cómo pagaste?</span><select id="p-m"><option>Transferencia</option><option>Mercado Pago</option><option>Efectivo</option><option>Depósito</option></select></div>' +
      '<div class="campo"><span>Algún dato (opcional)</span><input id="p-n" maxlength="200" placeholder="Ej.: transferí desde la cuenta de mi pareja"></div><button class="btn full" id="p-ok">Avisar</button><div class="err" id="p-err"></div>');
    $('#p-ok').onclick = function () { var b = this; b.disabled = true;
      api({ accion: 'aq_informar', c: S.c, tk: S.tk, id: id, medio: $('#p-m').value, nota: $('#p-n').value }).then(function (x) { b.disabled = false; if (!x.ok) { $('#p-err').textContent = x.error; return; } cerrar(); pintar(x); }); };
  }
  function reclamo() {
    hoja('<h3>Hacer un reclamo</h3><div class="sub">Contanos qué pasa. Si es una urgencia (pérdida de gas, agua o luz), escribinos también por WhatsApp.</div>' +
      '<div class="campo"><span>Tema</span><select id="r-t">' + D.temas.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>¿Qué pasa?</span><textarea id="r-d" rows="4" maxlength="600" placeholder="Ej.: pierde agua la canilla del baño desde ayer"></textarea></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-bottom:14px"><input type="checkbox" id="r-u" style="width:18px;height:18px"> Es urgente</label>' +
      '<button class="btn full acc" id="r-ok">Enviar reclamo</button><div class="err" id="r-err"></div>');
    $('#r-ok').onclick = function () { var b = this; b.disabled = true;
      var t = $('#r-t').value, d = $('#r-d').value, u = $('#r-u').checked;
      api({ accion: 'aq_reclamo', c: S.c, tk: S.tk, tema: t, detalle: d, urgencia: u ? 'Urgente' : 'Normal' }).then(function (x) { b.disabled = false; if (!x.ok) { $('#r-err').textContent = x.error; return; }
        pintar(x);
        hoja('<h3>Reclamo enviado</h3><div class="sub">Número ' + esc(x.nuevo) + '. Lo vas a ver acá cuando cambie de estado.</div>' + (D.wa ? '<a class="btn full sec" target="_blank" rel="noopener" href="' + wa('Hola, hice el reclamo ' + x.nuevo + ' (' + t + ') desde la página' + (u ? '. Es urgente.' : '.')) + '">Avisar también por WhatsApp</a>' : '') +
          '<button class="btn full" style="margin-top:8px" data-cerrar>Listo</button>'); }); };
  }
  window.AQI = { api: api, hoja: hoja, cerrar: cerrar, esc: esc, plata: plata, leer: leer, wa: wa, pintar: pintar, S: function () { return S; } };
  var mas = '';
  if (D.wa) mas += '<a target="_blank" rel="noopener" href="https://wa.me/' + D.wa + '"><div><b>WhatsApp</b><small>' + (D.duenio ? 'Consultas' : 'Consultas y visitas') + '</small></div></a>';
  if (D.ig) mas += '<a target="_blank" rel="noopener" href="https://instagram.com/' + esc(D.ig) + '"><div><b>Instagram</b><small>@' + esc(D.ig) + '</small></div></a>';
  if (D.dir) mas += '<a target="_blank" rel="noopener" href="https://maps.google.com/?q=' + encodeURIComponent(D.dir) + '"><div><b>Oficina</b><small>' + esc(D.dir) + '</small></div></a>';
  $('#mas').innerHTML = mas;
  props();
  if (D.duenio || S || /inquilino/.test(location.hash)) setTimeout(function () { ver('inq'); }, 0);
}

// ── Panel ──
function aqHtmlPanel_(D, L) {
  const cfg = D.cfg, k = String(cfg.codigo_panel || '');
  const base = L.pub ? nlLinkLocal_(L.pub, L.slug, '') : '';
  const datos = { slug: L.slug, api: L.api, k, nombre: cfg.nombre_local || '', pagina: base, agenda: (L.panel || '') + '?l=' + L.slug + '&k=' + k + '&vista=panel', temas: AQ_TEMAS, ajustes: AQ_AJUSTES,
    duenio: aqEsDuenio_(D, L.slug) && typeof dnPanelExtra_ === 'function' };
  // Inmobiliaria con parte comercial (Inmobiliaria.gs): también abre la ficha de cada propiedad (AlquileresDuenio.gs).
  datos.im = !datos.duenio && typeof imPanelExtra_ === 'function' && !/^no$/i.test(String(cfg.im_comercial || '').trim());
  // Propietario: panel simple con 4 pestañas (Propiedades, Cobros, Contratos, Reclamos) y ficha por propiedad (AlquileresDuenio.gs).
  const tabs = datos.duenio ? [['props', 'Propiedades'], ['cobros', 'Cobros'], ['contratos', 'Contratos'], ['reclamos', 'Reclamos']]
    : [['cobros', 'Cobros'], ['contratos', 'Contratos'], ['props', 'Propiedades'], ['reclamos', 'Reclamos'], ['servs', 'Servicios'], ['liq', 'Liquidaciones']];
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#17252B">
<title>${tuE_(cfg.nombre_local)} · ${/inmobili/i.test(String(cfg.tipo_negocio || '')) ? 'Inmobiliaria' : 'Alquileres'}</title><link rel="manifest" href="?l=${L.slug}&k=${k}&vista=manifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${AQ_FUENTES}&display=swap" rel="stylesheet">
<style>${AQ_CSS}
body{background:#EFEDE7}
.bar{background:var(--ink);color:#fff;position:sticky;top:0;z-index:20}
.bar .in{max-width:1200px;margin:0 auto;padding:12px 18px;display:flex;align-items:center;gap:12px}
.bar b.serif{font-size:20px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar a,.bar button{font-size:13px;font-weight:600;color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:9px;padding:7px 11px;white-space:nowrap}
@media(max-width:700px){.bar .opc{display:none}}
.wrap{max-width:1200px;margin:0 auto;padding:16px 18px 60px}
.cab{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.tabs{display:flex;gap:4px;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:4px;overflow-x:auto;max-width:100%}
.tabs button{padding:8px 14px;border-radius:9px;font-weight:600;font-size:14px;color:var(--mut);white-space:nowrap}.tabs button.on{background:var(--ink);color:#fff}
.tabs button i{font-style:normal;font-size:11px;background:var(--bad);color:#fff;border-radius:99px;padding:1px 6px;margin-left:6px}
.mes{display:flex;align-items:center;gap:6px}.mes button{width:36px;height:36px;border:1px solid var(--line);background:var(--paper);border-radius:9px;font-size:17px}
.mes b{min-width:120px;text-align:center;text-transform:capitalize;font-family:Newsreader,Georgia,serif;font-weight:400;font-size:22px}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
.kp{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:13px 15px}.kp small{display:block;color:var(--mut);font-size:12px;font-weight:500}
.kp b{display:block;font-size:24px;font-weight:700;letter-spacing:-.3px;margin-top:2px}.kp em{font-style:normal;font-size:12px;color:var(--mut)}
.kp.bad b{color:var(--bad)}.kp.ok b{color:var(--ok)}
@media(max-width:760px){.kpis{grid-template-columns:1fr 1fr}}
.aviso{background:var(--warn2);color:#5E4200;border-radius:12px;padding:12px 14px;font-size:13.5px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.tabla{background:var(--paper);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.f{display:grid;gap:12px;align-items:center;padding:11px 16px;border-bottom:1px solid var(--line2);font-size:14px}.f:last-child{border:0}
.f.h{background:#F7F6F2;font-size:11.5px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.06em}
.f b{display:block;font-weight:600}.f small{color:var(--mut);font-size:12px;display:block}
.f .ac{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}.f .ac button,.f .ac a{font-size:12.5px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 10px}
.f .ac .pri{background:var(--ink);color:#fff;border-color:var(--ink)}
.cob{grid-template-columns:2fr 1.1fr .9fr 1fr 230px}.con{grid-template-columns:2fr 1.2fr 1fr 1.1fr 170px}.prp{grid-template-columns:2.2fr 1fr 1fr 1fr 150px}.rcl{grid-template-columns:2.2fr 1.1fr 1fr 210px}
.r{text-align:right}
@media(max-width:820px){.f{grid-template-columns:1fr auto!important}.f.h{display:none}.f .c3,.f .c4{display:none}.f .ac{grid-column:1/-1;justify-content:flex-start}}
.filtros{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.filtros button{border:1px solid var(--line);background:var(--paper);border-radius:99px;padding:6px 12px;font-size:13px;font-weight:500}.filtros button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.liq{display:grid;grid-template-columns:280px 1fr;gap:14px;align-items:start}@media(max-width:820px){.liq{grid-template-columns:1fr}}
.lista-d{background:var(--paper);border:1px solid var(--line);border-radius:14px;overflow:hidden}.lista-d button{display:block;width:100%;text-align:left;padding:11px 14px;border-bottom:1px solid var(--line2);font-weight:600;font-size:14px}.lista-d button.on{background:var(--acc2);color:var(--acc)}
.doc{background:#fff;border:1px solid var(--line);border-radius:14px;padding:24px}
.doc h3{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:26px}.doc .sub{color:var(--mut);font-size:13px;margin:2px 0 16px}
.doc table{width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px}.doc th{text-align:left;font-size:11.5px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--line);padding:6px 4px}
.doc td{border-bottom:1px solid var(--line2);padding:8px 4px}.doc td.r,.doc th.r{text-align:right}.doc .tot td{font-weight:700;border:0;font-size:15px}
.doc .acc{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.upd{color:#9FB0B4;font-size:12px;margin-left:8px;font-family:'Inter Tight',sans-serif}
@media print{body{background:#fff}.bar,.cab,.tabs,.kpis,.aviso,.lista-d,.doc .acc,.noimp{display:none!important}.wrap{padding:0}.liq{display:block}.doc{border:0;padding:0}section[hidden]{display:none}.hoja{position:static;background:none}.hoja .in{box-shadow:none;max-width:none}body.imp-hoja .wrap{display:none!important}body:not(.imp-hoja) .hoja{display:none!important}}
</style></head><body>
<div class="bar"><div class="in"><b class="serif">${tuE_(cfg.nombre_local)}<span class="upd" id="upd"></span></b>${D.servicios.length ? '<a href="' + tuE_(datos.agenda) + '">Visitas</a>' : ''}${base ? '<a class="opc" target="_blank" rel="noopener" href="' + tuE_(base) + '">Ver página</a>' : ''}</div></div>
<div class="wrap"><div class="cab"><div class="tabs" id="tabs">${tabs.map((t, i) => '<button' + (i ? '' : ' class="on"') + ' data-t="' + t[0] + '">' + t[1] + '</button>').join('')}</div>
<div class="mes"><button id="m-ant" aria-label="Mes anterior">‹</button><b id="m-txt"></b><button id="m-sig" aria-label="Mes siguiente">›</button></div></div>
<div class="kpis" id="kpis"></div><div id="avisos"></div>
<section id="v-cobros"><div class="vacio">Cargando…</div></section><section id="v-contratos" hidden></section><section id="v-props" hidden></section><section id="v-reclamos" hidden></section><section id="v-servs" hidden></section><section id="v-liq" hidden></section></div>
<div class="hoja" id="hoja"><div class="in"><button class="cerrar noimp" aria-label="Cerrar" data-cerrar>×</button><div id="hoja-c"></div></div></div>
<script>var D=${tuJ_(datos)};(${aqPanelJs_.toString()})();</script>${typeof apPanelExtra_ === 'function' ? apPanelExtra_(D, L) : ''}${datos.im ? imPanelExtra_(D, L) : ''}${(datos.duenio || datos.im) && typeof dnPanelExtra_ === 'function' ? dnPanelExtra_(D, L) : ''}</body></html>`;
}

function aqPanelJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plata(n) { return (n < 0 ? '−' : '') + '$' + String(Math.abs(Math.round(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  // Si es un guardado, pide que la respuesta traiga el panel actualizado (un solo viaje en vez de dos).
  var fresco = 0;
  function guarda(b) { return /^panel_aq_/.test(b.accion) && !/^panel_aq_(todo|ficha|ev_|servicios|comprobante)/.test(b.accion) && (b.accion !== 'panel_aq_liquidacion' || !!b.marcar); }
  function api(b) {
    b.slug = D.slug; b.k = D.k; var m = guarda(b) ? mes : ''; if (m) b.todo = m;
    return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }).then(function (x) {
      if (x && x.todo) { if (x.todo.ok && x.todo.mes === mes) { carga++; R = x.todo; fresco = Date.now(); $('#upd').textContent = ''; try { mostrar(); } catch (e) {} } delete x.todo; }
      return x;
    });
  }
  function wa(n, txt) { return 'https://wa.me/' + n + (txt ? '?text=' + encodeURIComponent(txt) : ''); }
  function hoja(h) { $('#hoja-c').innerHTML = h; $('#hoja').classList.add('on'); }
  function cerrar() { $('#hoja').classList.remove('on'); }
  $('#hoja').onclick = function (e) { if (e.target.id === 'hoja' || e.target.hasAttribute('data-cerrar')) cerrar(); };
  function hoyMes() { var d = new Date(Date.now() - 3 * 3600e3); return d.toISOString().slice(0, 7); }
  function moverMes(m, n) { var p = m.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); }
  var mes = hoyMes(), tab = D.duenio ? 'props' : 'cobros', R = null, fCob = '', fRec = 'abiertos', duenio = '', carga = 0;
  document.querySelectorAll('#tabs button').forEach(function (b) { b.onclick = function () { tab = b.dataset.t; if (AQX.cerrarFicha) AQX.cerrarFicha(); mostrar(); }; });
  $('#m-ant').onclick = function () { mes = moverMes(mes, -1); cargar(); };
  $('#m-sig').onclick = function () { mes = moverMes(mes, 1); cargar(); };
  function cargar(despues) {
    if (R && Date.now() - fresco < 5000) { fresco = 0; mostrar(); if (typeof despues === 'function') despues(); return; } // recién llegó con el guardado
    var n = ++carga; $('#upd').textContent = '· actualizando…';
    api({ accion: 'panel_aq_todo', mes: mes }).then(function (r) {
      if (n !== carga) return; $('#upd').textContent = '';
      if (!r.ok) { $('#v-cobros').innerHTML = '<div class="err">' + esc(r.error) + '</div>'; return; }
      R = r; mostrar(); if (typeof despues === 'function') despues();
    }).catch(function () { $('#upd').textContent = '· sin conexión'; });
  }
  function mostrar() {
    if (!R) return;
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); });
    document.querySelectorAll('.wrap > section').forEach(function (s) { s.hidden = s.id !== 'v-' + tab; });
    $('#m-txt').textContent = R.mesTxt;
    var K = R.kpi;
    var rb = $('#tabs [data-t="reclamos"]'); rb.innerHTML = 'Reclamos' + (K.reclamos ? '<i>' + K.reclamos + '</i>' : '');
    $('#kpis').innerHTML = '<div class="kp ok"><small>Cobrado en ' + esc(R.mesTxt) + '</small><b>' + plata(K.cobrado) + '</b></div>' +
      '<div class="kp"><small>Falta cobrar</small><b>' + plata(K.aCobrar) + '</b><em>' + (K.informados ? K.informados + ' avisaron que pagaron' : '&nbsp;') + '</em></div>' +
      '<div class="kp' + (K.vencidos ? ' bad' : '') + '"><small>Vencidos</small><b>' + K.vencidos + '</b><em>' + K.vigentes + (K.vigentes === 1 ? ' contrato vigente' : ' contratos vigentes') + '</em></div>' +
      '<div class="kp' + (K.reclamos ? ' bad' : '') + '"><small>Reclamos abiertos</small><b>' + K.reclamos + '</b><em>' + K.disponibles + (K.disponibles === 1 ? ' propiedad disponible' : ' propiedades disponibles') + '</em></div>';
    var av = '';
    if (R.sinGenerar) av += '<div class="aviso"><span>Faltan generar cobros de ' + esc(R.mesTxt) + ' para algunos contratos.</span><button class="btn chico" id="b-gen">Generar cobros del mes</button></div>';
    if (K.ajustes) av += '<div class="aviso"><span>' + K.ajustes + (K.ajustes === 1 ? ' contrato tiene' : ' contratos tienen') + ' ajuste este mes o el que viene.</span><button class="btn chico sec" data-ir="contratos">Ver contratos</button></div>';
    if (K.vencen) av += '<div class="aviso"><span>' + K.vencen + (K.vencen === 1 ? ' contrato vence' : ' contratos vencen') + ' en los próximos 60 días.</span><button class="btn chico sec" data-ir="contratos">Ver</button></div>';
    $('#avisos').innerHTML = av;
    if ($('#b-gen')) $('#b-gen').onclick = function () { this.disabled = true; api({ accion: 'panel_aq_generar', mes: mes }).then(cargar); };
    document.querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { tab = b.dataset.ir; mostrar(); }; });
    var F = { cobros: cobros, contratos: contratos, props: props, reclamos: reclamos, servs: servs, liq: liq };
    (F[tab] || AQX.tabs[tab] || cobros)();
    if (AQX.despues) try { AQX.despues(tab); } catch (e) { console.log(e); }
  }
  function tagEst(e) { return '<span class="tag ' + (e === 'Pagado' ? 'ok' : e === 'Vencido' ? 'bad' : e === 'Informado' ? 'warn' : e === 'Parcial' ? 'acc' : '') + '">' + esc(e === 'Informado' ? 'Avisó que pagó' : e) + '</span>'; }
  function cobros() {
    var L = R.cobros.filter(function (c) { return !fCob || (fCob === 'falta' ? c.est !== 'Pagado' : c.est === fCob); });
    var h = '<div class="filtros">' + [['', 'Todos'], ['falta', 'Falta cobrar'], ['Vencido', 'Vencidos'], ['Informado', 'Avisaron'], ['Pagado', 'Pagados']].map(function (f) { return '<button data-f="' + f[0] + '" class="' + (fCob === f[0] ? 'on' : '') + '">' + f[1] + '</button>'; }).join('') + '</div>';
    if (!R.cobros.length) { $('#v-cobros').innerHTML = h + '<div class="tabla"><div class="vacio">Todavía no hay cobros para ' + esc(R.mesTxt) + '.</div></div>'; enlazarFiltros(); return; }
    h += '<div class="tabla"><div class="f cob h"><span>Propiedad e inquilino</span><span>Total</span><span class="c3">Vence</span><span class="c4">Estado</span><span></span></div>' + L.map(function (c) {
      var debe = c.total + (c.recargo || 0) - (c.est === 'Parcial' ? c.pagado : 0);
      var rec = 'Hola ' + c.inq.split(' ')[0] + ', te escribo de ' + R.cfg.nombre + '. Te recuerdo el alquiler de ' + R.mesTxt + ' de ' + c.prop + ': ' + plata(debe) + (c.recargo ? ' (con ' + plata(c.recargo) + ' de recargo por ' + c.dias + ' días de atraso)' : '') +
        ', vence' + (c.est === 'Vencido' ? 'ió' : '') + ' el ' + c.vence + '.' + (R.cfg.alias ? ' Alias: ' + R.cfg.alias + '.' : '') + ' Cuando pagues avisanos desde la página o por acá. ¡Gracias!';
      return '<div class="f cob"><div><b>' + esc(c.prop) + '</b><small>' + esc(c.inq) + '</small></div><div><b>' + plata(c.total) + '</b><small>' + (c.recargo ? '+ ' + plata(c.recargo) + ' recargo' : c.exp ? 'alq. ' + plata(c.alq) + ' + exp. ' + plata(c.exp) : '&nbsp;') + '</small></div>' +
        '<div class="c3">' + esc(c.vence) + (c.dias ? '<small>' + c.dias + ' días de atraso</small>' : '') + '</div><div class="c4">' + tagEst(c.est) + (c.fpago ? '<small>' + esc(c.fpago) + ' · ' + esc(c.medio) + '</small>' : '') + '</div>' +
        '<div class="ac">' + (c.est !== 'Pagado' ? '<button class="pri" data-pago="' + esc(c.id) + '">Registrar pago</button>' + (c.wa ? '<a target="_blank" rel="noopener" href="' + wa(c.wa, rec) + '">Recordar</a>' : '') : '<button data-recibo="' + esc(c.id) + '">Recibo</button>') +
        '<button data-mas="' + esc(c.id) + '" aria-label="Más">···</button></div></div>';
    }).join('') + (L.length ? '' : '<div class="vacio">Nada en este filtro.</div>') + '</div>';
    $('#v-cobros').innerHTML = h; enlazarFiltros();
    document.querySelectorAll('[data-pago]').forEach(function (b) { b.onclick = function () { pago(b.dataset.pago); }; });
    document.querySelectorAll('[data-recibo]').forEach(function (b) { b.onclick = function () { recibo(b.dataset.recibo); }; });
    document.querySelectorAll('[data-mas]').forEach(function (b) { b.onclick = function () { masCobro(b.dataset.mas); }; });
  }
  function enlazarFiltros() { document.querySelectorAll('#v-cobros [data-f]').forEach(function (b) { b.onclick = function () { fCob = b.dataset.f; cobros(); }; }); }
  function buscar(id) { return R.cobros.filter(function (c) { return c.id === id; })[0] || (AQX.cobroExtra ? AQX.cobroExtra(id) : null); }
  function pago(id) {
    var c = buscar(id), debe = c.total + (c.recargo || 0) - (c.est === 'Parcial' ? c.pagado : 0);
    hoja('<h3>Registrar pago</h3><div class="sub">' + esc(c.prop) + ' · ' + esc(c.inq) + '</div>' + (c.notas ? '<div class="aviso" style="display:block">' + esc(c.notas) + '</div>' : '') +
      '<div class="campo"><span>Monto</span><input id="p-mo" inputmode="numeric" value="' + debe + '"><small>Total del mes ' + plata(c.total) + (c.recargo ? ' + recargo ' + plata(c.recargo) : '') + '. Si paga menos, queda como pago parcial.</small></div>' +
      '<div class="campo"><span>Medio</span><select id="p-me">' + ['Transferencia', 'Mercado Pago', 'Efectivo', 'Depósito', 'Cheque'].map(function (m) { return '<option' + (m === c.medio ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Fecha</span><input id="p-fe" type="date" value="' + new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) + '"></div>' +
      '<button class="btn full" id="p-ok">Guardar y hacer recibo</button><div class="err" id="p-err"></div>');
    $('#p-ok').onclick = function () { var b = this; b.disabled = true;
      api({ accion: 'panel_aq_pago', id: id, monto: $('#p-mo').value, medio: $('#p-me').value, fecha: $('#p-fe').value }).then(function (x) { b.disabled = false;
        if (!x.ok) { $('#p-err').textContent = x.error; return; }
        cargar(function () { var sig = function () { mostrar(); recibo(id); }; if (AQX.refrescar) AQX.refrescar(sig); else sig(); }); }); };
  }
  function masCobro(id) {
    var c = buscar(id);
    hoja('<h3>' + esc(c.prop) + '</h3><div class="sub">' + esc(c.inq) + ' · ' + esc(R.mesTxt) + '</div>' + (c.notas ? '<div class="aviso" style="display:block">' + esc(c.notas) + '</div>' : '') +
      '<div class="campo"><span>Sumar otros cargos (ABL, arreglo a cargo del inquilino…)</span><input id="o-mo" inputmode="numeric" placeholder="Monto" value="' + (c.otros || '') + '"></div><div class="campo"><input id="o-co" placeholder="Concepto" maxlength="80"></div>' +
      '<button class="btn full sec" id="o-ok">Guardar cargo</button>' + (c.est === 'Pagado' || c.est === 'Parcial' ? '<button class="btn full sec" style="margin-top:8px;color:var(--bad)" id="o-an">Anular el pago</button>' : '') + '<div class="err" id="o-err"></div>');
    $('#o-ok').onclick = function () { api({ accion: 'panel_aq_otros', id: id, monto: $('#o-mo').value, concepto: $('#o-co').value }).then(function (x) { if (!x.ok) { $('#o-err').textContent = x.error; return; } cerrar(); cargar(); }); };
    if ($('#o-an')) $('#o-an').onclick = function () { if (this.dataset.ok) { api({ accion: 'panel_aq_anular_pago', id: id }).then(function (x) { if (!x.ok) { $('#o-err').textContent = x.error; return; } cerrar(); cargar(); }); } else { this.dataset.ok = 1; this.textContent = 'Tocá de nuevo para anular'; } };
  }
  function recibo(id) {
    var c = buscar(id); if (!c) return;
    var txt = 'Hola ' + c.inq.split(' ')[0] + ', te paso el recibo ' + c.recibo + ' por el alquiler de ' + R.mesTxt + ' de ' + c.prop + ': ' + plata(c.pagado || c.total) + ', pagado el ' + c.fpago + '. ¡Gracias! ' + R.cfg.nombre;
    hoja('<div class="doc" style="border:0;padding:0"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><h3>Recibo ' + esc(c.recibo) + '</h3><div class="sub">' + esc(R.cfg.nombre) + (R.cfg.dir ? ' · ' + esc(R.cfg.dir) : '') + '</div></div></div>' +
      '<div class="res"><div><span>Recibimos de</span><b>' + esc(c.inq) + '</b></div><div><span>Por el alquiler de</span><b style="text-align:right">' + esc(c.prop) + '</b></div><div><span>Período</span><b style="text-transform:capitalize">' + esc(R.mesTxt) + '</b></div>' +
      '<div><span>Alquiler</span><b>' + plata(c.alq) + '</b></div>' + (c.exp ? '<div><span>Expensas</span><b>' + plata(c.exp) + '</b></div>' : '') + (c.otros ? '<div><span>Otros</span><b>' + plata(c.otros) + '</b></div>' : '') +
      ((c.pagado || 0) > (c.alq || 0) + (c.exp || 0) + (c.otros || 0) ? '<div><span>Recargo por mora</span><b>' + plata(c.pagado - (c.alq || 0) - (c.exp || 0) - (c.otros || 0)) + '</b></div>' : '') + // 17/12: el recibo tiene que sumar
      '<div><span>Total pagado</span><b>' + plata(c.pagado || c.total) + '</b></div><div><span>Fecha y medio</span><b>' + esc(c.fpago) + ' · ' + esc(c.medio) + '</b></div></div>' +
      '<div class="sub" style="font-size:11.5px">Recibo emitido por la administración. No es factura.</div>' +
      '<div class="acc noimp" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="r-imp">Imprimir o PDF</button>' + (c.wa ? '<a class="btn sec" target="_blank" rel="noopener" href="' + wa(c.wa, txt) + '">Mandar por WhatsApp</a>' : '') + '</div></div>');
    $('#r-imp').onclick = function () { document.body.classList.add('imp-hoja'); window.print(); setTimeout(function () { document.body.classList.remove('imp-hoja'); }, 500); };
  }
  function contratos() {
    var L = R.contratos.slice().sort(function (a, b) { var pa = function (c) { return (/vigente/i.test(c.estado) ? 4 : 0) + (c.ajusteYa ? 2 : 0) + (c.vence ? 1 : 0); }; return pa(b) - pa(a); });
    var DU = R.cfg.duenio;
    $('#v-contratos').innerHTML = '<div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button class="btn chico" id="b-con">+ Contrato</button></div><div class="tabla"><div class="f con h"><span>Propiedad e inquilino</span><span>Alquiler</span><span class="c3">Ajuste</span><span class="c4">Vigencia</span><span></span></div>' + (L.length ? L.map(function (c) {
      return '<div class="f con"><div><b>' + esc(c.dir) + '</b><small>' + esc(c.inq) + (DU ? (c.acceso ? ' · usuario ' + esc(c.usu) : ' · sin acceso a la página') : ' · código ' + esc(c.cod || '—')) + '</small></div><div><b>' + plata(c.alq) + '</b><small>' + (c.exp ? '+ ' + plata(c.exp) + ' exp.' : 'día ' + c.dia) + '</small></div>' +
        '<div class="c3">' + esc(c.ajuste) + (c.cada ? ' cada ' + c.cada + ' m' : '') + (c.prox ? '<small>' + (c.ajusteYa ? '<span class="tag warn">Ajusta ' + esc(c.prox) + '</span>' : 'próximo ' + esc(c.prox)) + '</small>' : '') + '</div>' +
        '<div class="c4">' + (c.fin ? esc(c.ini) + ' al ' + esc(c.fin) : 'De palabra, desde ' + esc(c.ini)) + '<small>' + (c.vencido ? '<span class="tag bad">Terminó</span>' : c.vence ? '<span class="tag warn">Vence pronto</span>' : esc(c.estado)) + '</small></div>' +
        '<div class="ac">' + (DU && /vigente/i.test(c.estado) ? '<button class="' + (c.acceso ? '' : 'pri') + '" data-acc="' + esc(c.id) + '">' + (c.acceso ? 'Nueva contraseña' : 'Dar acceso') + '</button>' : '') + (c.prox ? '<button class="' + (c.ajusteYa ? 'pri' : '') + '" data-aj="' + esc(c.id) + '">Ajustar</button>' : '') + (/vigente/i.test(c.estado) ? '<button data-pr="' + esc(c.id) + '">Cambiar alquiler</button>' : '') + (c.wa ? '<a target="_blank" rel="noopener" href="' + wa(c.wa) + '">Inquilino</a>' : '') + (c.waD ? '<a target="_blank" rel="noopener" href="' + wa(c.waD) + '">Dueño</a>' : '') + '</div></div>';
    }).join('') : '<div class="vacio">Todavía no hay contratos. Tocá «+ Contrato» para cargar el primero.</div>') + '</div>';
    document.querySelectorAll('[data-aj]').forEach(function (b) { b.onclick = function () { ajuste(b.dataset.aj); }; });
    document.querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () { precio(b.dataset.pr); }; });
    document.querySelectorAll('[data-acc]').forEach(function (b) { b.onclick = function () { acceso(b.dataset.acc); }; });
    $('#b-con').onclick = nuevoContrato;
  }
  // Usuario y contraseña del inquilino (solo propietarios). La contraseña se ve una sola vez.
  function mostrarAcceso(c, x, titulo, ev) {
    var t = 'Hola ' + c.inq.split(' ')[0] + ', para ver tus pagos, avisar que pagaste y hacer reclamos entrá a ' + (R.cfg.pagina || 'la página') + ' con\nUsuario: ' + x.usuario + '\nContraseña: ' + x.clave;
    hoja('<h3>' + esc(titulo) + '</h3><div class="sub">' + esc(c.dir || c.prop || '') + ' · ' + esc(c.inq) + '</div>' +
      '<div class="res"><div><span>Página</span><b style="word-break:break-all;text-align:right">' + esc(R.cfg.pagina || '—') + '</b></div><div><span>Usuario</span><b>' + esc(x.usuario) + '</b></div><div><span>Contraseña</span><b style="font-size:18px;letter-spacing:.06em">' + esc(x.clave) + '</b></div></div>' +
      '<div class="sub">Pasásela ahora: por seguridad no la guardamos y no se puede volver a ver. Si se la olvida, generás otra.</div>' +
      (c.wa ? '<a class="btn full" target="_blank" rel="noopener" href="' + wa(c.wa, t) + '">Mandar por WhatsApp</a>' : '') +
      '<button class="btn full sec" style="margin-top:8px" id="x-cop">Copiar los datos</button>' +
      (ev ? '<button class="btn full acc" style="margin-top:8px" id="x-ev">Subir fotos y videos de la entrega</button><div class="sub" style="margin-top:6px">Sirven de evidencia de cómo estaba la propiedad si después pasa algo.</div>' : '') + '<button class="btn full sec" style="margin-top:8px" data-cerrar>Listo</button>');
    if (ev) $('#x-ev').onclick = ev;
    $('#x-cop').onclick = function () { try { navigator.clipboard.writeText(t); this.textContent = 'Copiado'; } catch (e) {} };
  }
  function acceso(id) {
    var c = R.contratos.filter(function (x) { return x.id === id; })[0];
    hoja('<h3>' + (c.acceso ? 'Nueva contraseña' : 'Dar acceso a la página') + '</h3><div class="sub">' + esc(c.dir) + ' · ' + esc(c.inq) + '</div>' +
      '<div class="sub">' + (c.acceso ? 'La contraseña anterior deja de andar. El usuario sigue siendo ' + esc(c.usu) + '.' : 'Generamos un usuario y una contraseña para que ' + esc(c.inq.split(' ')[0]) + ' entre a la página y vea solo lo de su alquiler.') + '</div>' +
      '<button class="btn full" id="x-ok">' + (c.acceso ? 'Generar otra contraseña' : 'Generar usuario y contraseña') + '</button><div class="err" id="x-err"></div>');
    $('#x-ok').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_aq_acceso', id: id }).then(function (x) { b.disabled = false; if (!x.ok) { $('#x-err').textContent = x.error; return; } mostrarAcceso(c, x, 'Acceso listo'); cargar(); }); };
  }
  function nuevoContrato(propId) {
    var libres = R.props.filter(function (p) { return !R.contratos.some(function (c) { return c.prop === p.id && /vigente/i.test(c.estado); }); });
    if (!libres.length) { hoja('<h3>Nuevo contrato</h3><div class="sub">' + (R.props.length ? 'Todas tus propiedades tienen un contrato vigente.' : 'Primero cargá la propiedad.') + '</div><button class="btn full" id="x-np">+ Propiedad</button>'); $('#x-np').onclick = nuevaProp; return; }
    hoja('<h3>Nuevo contrato</h3><div class="sub">Después lo podés completar en la pestaña Contratos de la planilla.</div>' +
      '<div class="campo"><span>¿Hay contrato firmado?</span><select id="n-pal"><option value="">Sí, hay contrato firmado</option><option value="1">No, es un acuerdo de palabra</option></select>' +
      '<small id="n-pal-a" style="display:none;margin-top:6px;color:var(--mut)">Sin fechas ni ajustes. Igual podés darle acceso al inquilino para que vea el estado de la propiedad, sus pagos y haga reclamos.</small></div>' +
      '<div class="campo"><span>Propiedad</span><select id="n-p">' + libres.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === propId ? ' selected' : '') + '>' + esc(p.dir) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Inquilino</span><input id="n-i" maxlength="80" placeholder="Nombre y apellido"></div>' +
      '<div class="campo"><span>WhatsApp del inquilino</span><input id="n-w" inputmode="tel" placeholder="11 2345 6789"></div>' +
      '<div class="campo"><span>Mail del inquilino <i style="font-style:normal;color:var(--mut);font-weight:400">opcional</i></span><input id="n-e" type="email" maxlength="80"></div>' +
      '<div class="ap-3" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="campo"><span>Inicio</span><input id="n-ini" type="date"></div><div class="campo"><span>Fin</span><input id="n-fin" type="date"></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="campo"><span>Alquiler por mes</span><input id="n-a" inputmode="numeric" placeholder="$"></div><div class="campo"><span>Expensas</span><input id="n-x" inputmode="numeric" placeholder="$ (opcional)"></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px"><div class="campo"><span>Ajuste</span><select id="n-aj">' + D.ajustes.map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select></div><div class="campo"><span>Cada (meses)</span><input id="n-c" inputmode="numeric" value="3"></div><div class="campo"><span>Día de pago</span><input id="n-d" inputmode="numeric" value="10"></div></div>' +
      '<div class="campo"><span>Depósito <i style="font-style:normal;color:var(--mut);font-weight:400">opcional</i></span><input id="n-dep" inputmode="numeric" placeholder="$"></div>' +
      (R.cfg.duenio ? '<div class="sub">Al guardar te damos el usuario y la contraseña del inquilino para la página.</div>' : '') +
      '<button class="btn full" id="n-ok">Guardar contrato</button><div class="err" id="n-err"></div>');
    $('#n-aj').onchange = function () { $('#n-c').disabled = this.value === 'Sin ajuste'; }; $('#n-aj').onchange();
    $('#n-pal').onchange = function () { // acuerdo de palabra: se esconden fechas, ajuste y depósito; el monto pasa a ser opcional
      var pal = !!this.value; [$('#n-fin'), $('#n-aj'), $('#n-dep')].forEach(function (el) { var c = el.closest('.campo'); if (c) c.style.display = pal ? 'none' : ''; });
      $('#n-c').closest('.campo').style.display = pal ? 'none' : ''; $('#n-pal-a').style.display = pal ? 'block' : 'none';
      $('#n-ini').closest('.campo').querySelector('span').textContent = pal ? 'Desde (opcional)' : 'Inicio'; $('#n-a').placeholder = pal ? '$ (opcional)' : '$';
    };
    $('#n-ok').onclick = function () {
      var b = this; b.disabled = true; $('#n-err').textContent = '';
      var q = { accion: 'panel_aq_contrato_nuevo', prop: $('#n-p').value, inq: $('#n-i').value, wa: $('#n-w').value, email: $('#n-e').value, ini: $('#n-ini').value, fin: $('#n-fin').value,
        alq: $('#n-a').value, exp: $('#n-x').value, ajuste: $('#n-aj').value, cada: $('#n-c').value, dia: $('#n-d').value, dep: $('#n-dep').value, palabra: !!$('#n-pal').value };
      api(q).then(function (x) {
        b.disabled = false; if (!x.ok) { $('#n-err').textContent = x.error; return; }
        var p = R.props.filter(function (y) { return y.id === q.prop; })[0] || {};
        // Propietario: al guardar el contrato se ofrece subir las fotos y videos de cómo se entrega la propiedad.
        var ev = AQX.evidencia ? function () { AQX.evidencia(q.prop); } : null;
        if (x.usuario) mostrarAcceso({ inq: q.inq, wa: (q.wa || '').replace(/\D/g, ''), dir: p.dir }, x, 'Contrato guardado', ev);
        else if (ev) { hoja('<h3>Contrato guardado</h3><div class="sub">' + esc(p.dir) + ' · ' + esc(q.inq) + '</div><button class="btn full acc" id="x-ev">Subir fotos y videos de la entrega</button><div class="sub" style="margin-top:8px">Sirven de evidencia de cómo estaba la propiedad si después pasa algo.</div><button class="btn full sec" style="margin-top:8px" data-cerrar>Ahora no</button>'); $('#x-ev').onclick = ev; }
        else cerrar();
        cargar();
      }).catch(function () { b.disabled = false; $('#n-err').textContent = 'No pudimos guardarlo. Probá de nuevo.'; });
    };
  }
  function nuevaProp() {
    var DU = R.cfg.duenio;
    hoja('<h3>Nueva propiedad</h3><div class="sub">' + (DU ? 'Solo la ves vos: no se publica en la página.' : 'Queda sin publicar: la publicás desde la lista cuando quieras.') + '</div>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr;gap:8px"><div class="campo"><span>Dirección</span><input id="q-d" maxlength="120" placeholder="Calle y número"></div><div class="campo"><span>Unidad</span><input id="q-u" maxlength="30" placeholder="Ej.: 3° B"></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px"><div class="campo"><span>Tipo</span><select id="q-t"><option>Departamento</option><option>Casa</option><option>PH</option><option>Local</option><option>Oficina</option><option>Cochera</option><option>Otro</option></select></div>' +
      '<div class="campo"><span>Ambientes</span><input id="q-a" inputmode="numeric"></div><div class="campo"><span>Barrio</span><input id="q-z" maxlength="60"></div></div>' +
      (DU ? '' : '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="campo"><span>Propietario</span><input id="q-o" maxlength="80"></div><div class="campo"><span>WhatsApp del propietario</span><input id="q-ow" inputmode="tel"></div></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="campo"><span>Alquiler pedido</span><input id="q-p" inputmode="numeric" placeholder="$"></div><div class="campo"><span>Expensas</span><input id="q-x" inputmode="numeric" placeholder="$"></div></div>') +
      '<button class="btn full" id="q-ok">Guardar propiedad</button><div class="err" id="q-err"></div>');
    var v = function (id) { var e = $(id); return e ? e.value : ''; };
    $('#q-ok').onclick = function () {
      var b = this; b.disabled = true; $('#q-err').textContent = '';
      api({ accion: 'panel_aq_prop_nueva', dir: v('#q-d'), uni: v('#q-u'), tipo: v('#q-t'), amb: v('#q-a'), zona: v('#q-z'), duenio: v('#q-o'), waD: v('#q-ow'), pedido: v('#q-p'), exp: v('#q-x') }).then(function (x) {
        b.disabled = false; if (!x.ok) { $('#q-err').textContent = x.error; return; }
        hoja('<h3>Propiedad guardada</h3><div class="sub">' + esc(v('#q-d')) + '. ¿Ya está alquilada?</div><button class="btn full" id="q-con">Cargar su contrato</button><button class="btn full sec" style="margin-top:8px" data-cerrar>Ahora no</button>');
        $('#q-con').onclick = function () { cargar(function () { tab = 'contratos'; mostrar(); nuevoContrato(); }); };
        cargar();
      }).catch(function () { b.disabled = false; $('#q-err').textContent = 'No pudimos guardarla. Probá de nuevo.'; });
    };
  }
  function ajuste(id) {
    var c = R.contratos.filter(function (x) { return x.id === id; })[0];
    var link = /icl/i.test(c.ajuste) ? 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables_datos.asp?serie=7988' : /ipc/i.test(c.ajuste) ? 'https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31' : '';
    hoja('<h3>Ajustar alquiler</h3><div class="sub">' + esc(c.dir) + ' · ' + esc(c.ajuste) + (c.cada ? ' cada ' + c.cada + ' meses' : '') + ' · desde ' + esc(c.prox) + '</div>' +
      '<div class="res"><div><span>Alquiler actual</span><b>' + plata(c.alq) + '</b></div><div><span>Nuevo</span><b id="a-n">—</b></div></div>' +
      '<div class="campo"><span>Aumento (%)</span><input id="a-p" inputmode="decimal" placeholder="Ej.: 18,4"><small>' + (link ? 'Sacalo de la variación del índice en el período (<a href="' + link + '" target="_blank" rel="noopener" style="text-decoration:underline">ver ' + esc(c.ajuste) + '</a>). ' : '') + 'Se redondea a los $100.</small></div>' +
      '<button class="btn full" id="a-ok">Aplicar ajuste</button><div class="err" id="a-err"></div>' +
      '<button class="btn full sec" style="margin-top:8px" id="a-mano">Acordamos otro monto: ponerlo a mano</button>');
    $('#a-mano').onclick = function () { var p = parseFloat(($('#a-p').value || '').replace(',', '.')); precio(id, p ? Math.round(c.alq * (1 + p / 100) / 100) * 100 : 0, true); };
    $('#a-p').oninput = function () { var p = parseFloat(this.value.replace(',', '.')); $('#a-n').textContent = p ? plata(Math.round(c.alq * (1 + p / 100) / 100) * 100) : '—'; };
    if (/icl|ipc/i.test(c.ajuste)) {
      $('#a-p').placeholder = 'Calculando con el ' + c.ajuste + '…';
      api({ accion: 'panel_ap_indice', id: id }).then(function (x) {
        if (!x.ok || !$('#a-p') || $('#a-p').value) { if ($('#a-p')) $('#a-p').placeholder = 'Ej.: 18,4'; return; }
        $('#a-p').value = String(x.pct).replace('.', ','); $('#a-p').oninput();
        var s = $('#a-p').parentNode.querySelector('small'); s.innerHTML = esc(x.detalle) + (x.provisorio ? ' <b>Provisorio:</b> todavía no está publicado el dato de la fecha del ajuste.' : '') + ' Fuente: ' + esc(x.fuente) + '. Se redondea a los $100.';
      });
    }
    $('#a-ok').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_aq_ajuste', id: id, pct: $('#a-p').value }).then(function (x) { b.disabled = false; if (!x.ok) { $('#a-err').textContent = x.error; return; }
      var t = 'Hola ' + c.inq.split(' ')[0] + ', te escribo de ' + R.cfg.nombre + '. Según el contrato, desde el ' + c.prox + ' el alquiler de ' + c.dir + ' se ajusta por ' + c.ajuste + ' y pasa a ' + plata(x.nuevo) + '. Cualquier duda, escribinos.';
      hoja('<h3>Ajuste aplicado</h3><div class="sub">Nuevo alquiler: ' + plata(x.nuevo) + '. Quedó anotado en el contrato.</div>' + (c.wa ? '<a class="btn full" target="_blank" rel="noopener" href="' + wa(c.wa, t) + '">Avisar al inquilino por WhatsApp</a>' : '') + '<button class="btn full sec" style="margin-top:8px" data-cerrar>Listo</button>');
      cargar(); }); };
  }
  // Cambiar el alquiler a mano: arreglo de palabra, otro monto que el del índice, expensas o cómo se ajusta.
  function precio(id, sugerido, comoAjuste) {
    var c = R.contratos.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var h = String(R.hoy || '').split('/'), y = +h[2], m = +h[1], meses = [];
    for (var i = 0; i < 4; i++) { var mm = m + i, yy = y + Math.floor((mm - 1) / 12); mm = (mm - 1) % 12 + 1; meses.push([yy + '-' + ('0' + mm).slice(-2), (i === 0 ? 'Este mes (' : i === 1 ? 'El mes que viene (' : '') + MESES[mm - 1] + (i < 2 ? ')' : ' ' + yy)]); }
    // Si el ajuste es en el mes que viene, por defecto rige desde ahí.
    var pi = c.proxIso && c.ajusteYa ? c.proxIso.slice(0, 7) : meses[0][0];
    hoja('<h3>Cambiar alquiler</h3><div class="sub">' + esc(c.dir) + ' · ' + esc(c.inq) + '. Para un arreglo de palabra o si acordaron un monto distinto al del índice.</div>' +
      '<div class="res"><div><span>Alquiler actual</span><b>' + plata(c.alq) + (c.exp ? ' + ' + plata(c.exp) + ' exp.' : '') + '</b></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="campo"><span>Nuevo alquiler</span><input id="pr-a" inputmode="numeric" placeholder="$" value="' + (sugerido || c.alq) + '"></div><div class="campo"><span>Expensas</span><input id="pr-x" inputmode="numeric" placeholder="$ (opcional)" value="' + (c.exp || '') + '"></div></div>' +
      '<div class="campo"><span>Desde</span><select id="pr-d">' + meses.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === pi ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select><small>Los cobros de ese mes en adelante que no estén pagos pasan al monto nuevo. Los anteriores quedan como estaban.</small></div>' +
      (c.prox ? '<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-bottom:14px"><input type="checkbox" id="pr-cu" style="width:18px;height:18px"' + (comoAjuste || c.ajusteYa ? ' checked' : '') + '> Cuenta como el ajuste del ' + esc(c.prox) + ' (el próximo se calcula desde ahí)</label>' : '') +
      '<details style="margin-bottom:12px"><summary style="cursor:pointer;font-size:13.5px;color:var(--mut)">Cambiar cómo se ajusta</summary><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px"><div class="campo"><span>Ajuste</span><select id="pr-aj">' + D.ajustes.map(function (a) { return '<option' + (a === c.ajuste ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></div><div class="campo"><span>Cada (meses)</span><input id="pr-c" inputmode="numeric" value="' + (c.cada || 3) + '"></div></div></details>' +
      '<div class="campo"><span>Motivo <i style="font-style:normal;color:var(--mut);font-weight:400">opcional, queda anotado en el contrato</i></span><input id="pr-m" maxlength="120" placeholder="Ej.: arreglo de palabra con el inquilino"></div>' +
      '<button class="btn full" id="pr-ok">Guardar alquiler</button><div class="err" id="pr-err"></div>');
    $('#pr-aj').onchange = function () { $('#pr-c').disabled = this.value === 'Sin ajuste'; }; $('#pr-aj').onchange();
    $('#pr-ok').onclick = function () {
      var b = this; b.disabled = true; $('#pr-err').textContent = '';
      var q = { accion: 'panel_aq_precio', id: id, alq: $('#pr-a').value, exp: $('#pr-x').value, desde: $('#pr-d').value, motivo: $('#pr-m').value, cuenta: !!($('#pr-cu') && $('#pr-cu').checked) };
      if ($('#pr-aj').value !== c.ajuste || (+$('#pr-c').value || 0) !== (c.cada || 0)) { q.ajuste = $('#pr-aj').value; q.cada = $('#pr-c').value; }
      api(q).then(function (x) {
        b.disabled = false; if (!x.ok) { $('#pr-err').textContent = x.error; return; }
        var t = 'Hola ' + c.inq.split(' ')[0] + ', te escribo de ' + R.cfg.nombre + '. Como quedamos, desde ' + x.desdeTxt + ' el alquiler de ' + c.dir + ' pasa a ' + plata(x.alq) + (x.exp ? ' más ' + plata(x.exp) + ' de expensas' : '') + '. Cualquier duda, escribime.';
        hoja('<h3>Alquiler actualizado</h3><div class="sub">Desde ' + esc(x.desdeTxt) + ': ' + plata(x.alq) + (x.exp ? ' + ' + plata(x.exp) + ' de expensas' : '') + '. Quedó anotado en el contrato' + (x.cobros ? ' y se actualizaron ' + x.cobros + (x.cobros === 1 ? ' cobro sin pagar' : ' cobros sin pagar') : '') + '.</div>' +
          (c.wa ? '<a class="btn full" target="_blank" rel="noopener" href="' + wa(c.wa, t) + '">Avisar al inquilino por WhatsApp</a>' : '') + '<button class="btn full sec" style="margin-top:8px" data-cerrar>Listo</button>');
        cargar(function () { if (AQX.refrescar) AQX.refrescar(mostrar); });
      }).catch(function () { b.disabled = false; $('#pr-err').textContent = 'No pudimos guardarlo. Probá de nuevo.'; });
    };
  }
  function props() {
    if (AQX.pintarFicha && AQX.pintarFicha()) return; // con una propiedad abierta se ve su ficha
    var DU = R.cfg.duenio, FI = !!AQX.ficha;
    // Inmobiliaria: cada propiedad trae su operación (alquiler / venta) de la cartera (Inmobiliaria.gs) y se puede filtrar.
    var IMC = !DU && !!AQX.imProp, opDe = function (p) { var m = IMC && AQX.imProp(p.id); return m ? m.op : 'Alquiler'; };
    var esV = function (p) { return /venta/i.test(opDe(p)); }, esA = function (p) { return /alquiler|temporario/i.test(opDe(p)); };
    var fOp = IMC ? (AQX.fOp || 'todas') : 'todas';
    var P = R.props.filter(function (p) { return fOp === 'todas' || (fOp === 'venta' ? esV(p) : esA(p)); });
    var estados = function (p) { var L = ['Disponible', 'Reservada'].concat(esA(p) ? ['Alquilada'] : [], IMC && esV(p) ? ['Vendida'] : [], ['No disponible']); if (L.indexOf(p.estado) < 0) L.push(p.estado); return L; };
    var opTag = function (p) { if (!IMC) return ''; var o = opDe(p); return '<span class="op-tag ' + (esV(p) && esA(p) ? 'op-av' : esV(p) ? 'op-v' : 'op-a') + '">' + esc(o) + '</span> '; };
    var precio = function (p) { var m = IMC && AQX.imProp(p.id); return m ? esc(m.precioTxt) : p.pedido ? plata(p.pedido) : '—'; };
    var filtros = IMC ? '<div class="filtros" style="margin:0">' + [['todas', 'Todas', R.props.length], ['alquiler', 'En alquiler', R.props.filter(esA).length], ['venta', 'En venta', R.props.filter(esV).length]].map(function (f) {
      return '<button data-fop="' + f[0] + '" class="' + (fOp === f[0] ? 'on' : '') + '">' + f[1] + ' · ' + f[2] + '</button>'; }).join('') + '</div>' : '<span></span>';
    $('#v-props').innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">' + filtros + '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (FI && DU ? '' : '<button class="btn chico sec" id="b-gasto">+ Gasto de una propiedad</button>') + '<button class="btn chico" id="b-prop">+ Propiedad</button></div></div><div class="tabla"><div class="f prp h"><span>Propiedad</span><span>Estado</span><span class="c3">Propietario</span><span class="c4">' + (IMC ? 'Precio' : 'Alquiler pedido') + '</span><span></span></div>' + (P.length ? P.map(function (p) {
      return '<div class="f prp' + (FI ? ' abre" data-fi="' + esc(p.id) + '"' : '"') + '><div><b>' + opTag(p) + esc(p.dir) + '</b><small>' + esc([IMC ? p.id : '', p.tipo, p.amb ? p.amb + ' amb.' : '', p.zona].filter(Boolean).join(' · ')) + '</small></div>' +
        '<div><select data-est="' + esc(p.id) + '" style="padding:6px 8px;font-size:13px">' + estados(p).map(function (e) { return '<option' + (e === p.estado ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('') + '</select></div>' +
        '<div class="c3">' + esc(p.duenio || '—') + '</div><div class="c4">' + precio(p) + (DU ? '' : '<small>' + (p.publicar ? 'Se ve en la página' : 'No se publica') + '</small>') + '</div>' +
        '<div class="ac">' + (FI ? '<button class="pri" data-fb="' + esc(p.id) + '">' + (DU ? 'Abrir ›' : 'Ver ficha ›') + '</button>' : '') + (DU ? '' : '<button data-pub="' + esc(p.id) + '">' + (p.publicar ? 'Ocultar' : 'Publicar') + '</button>') + (p.waD && !FI ? '<a target="_blank" rel="noopener" href="' + wa(p.waD) + '">Dueño</a>' : '') + '</div></div>';
    }).join('') : '<div class="vacio">' + (R.props.length ? 'No hay propiedades ' + (fOp === 'venta' ? 'en venta.' : 'en alquiler.') : 'Todavía no hay propiedades. Tocá «+ Propiedad» para cargar la primera.') + '</div>') + '</div>' +
      (R.gastos.length && !(FI && DU) ? '<h4 style="margin:18px 0 8px;font-size:13px;color:var(--mut);text-transform:uppercase;letter-spacing:.08em">Gastos de ' + esc(R.mesTxt) + '</h4><div class="tabla">' + R.gastos.map(function (g) { return '<div class="f prp"><div><b>' + esc(g.concepto) + '</b><small>' + esc(g.fecha) + '</small></div><div>' + plata(g.monto) + '</div><div class="c3">' + esc(g.paga) + '</div><div class="c4">' + (g.liq ? 'Liquidado' : '') + '</div><div></div></div>'; }).join('') + '</div>' : '');
    document.querySelectorAll('[data-est]').forEach(function (s) { s.onchange = function () { api({ accion: 'panel_aq_prop', id: s.dataset.est, estado: s.value }).then(function () { cargar(); if (AQX.imTraer) AQX.imTraer(); }); }; });
    document.querySelectorAll('[data-pub]').forEach(function (b) { b.onclick = function () { var p = P.filter(function (x) { return x.id === b.dataset.pub; })[0]; api({ accion: 'panel_aq_prop', id: p.id, publicar: !p.publicar }).then(function () { cargar(); if (AQX.imTraer) AQX.imTraer(); }); }; });
    document.querySelectorAll('[data-fop]').forEach(function (b) { b.onclick = function () { AQX.fOp = b.dataset.fop; props(); }; });
    if ($('#b-gasto')) $('#b-gasto').onclick = function () { if (!R.props.length) return nuevaProp(); gasto(); };
    $('#b-prop').onclick = IMC && AQX.im ? function () { AQX.im.editar(null); } : nuevaProp;
    // Ficha: se abre tocando la fila (menos el selector de estado y los botones) o «Abrir».
    document.querySelectorAll('[data-fi]').forEach(function (f) { f.onclick = function (e) { if (e.target.closest('select,a,[data-pub]')) return; AQX.ficha(f.dataset.fi); }; });
  }
  function gasto(propId) {
    hoja('<h3>Gasto de una propiedad</h3><div class="sub">Se descuenta en la liquidación del propietario si lo paga él.</div>' +
      '<div class="campo"><span>Propiedad</span><select id="g-p">' + R.props.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === propId ? ' selected' : '') + '>' + esc(p.dir) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Concepto</span><input id="g-c" maxlength="80" placeholder="Ej.: cambio de termotanque"></div><div class="campo"><span>Monto</span><input id="g-m" inputmode="numeric"></div>' +
      '<div class="campo"><span>Lo paga</span><select id="g-q"><option>Propietario</option><option>Inmobiliaria</option></select></div><button class="btn full" id="g-ok">Guardar</button><div class="err" id="g-err"></div>');
    $('#g-ok').onclick = function () { api({ accion: 'panel_aq_gasto', prop: $('#g-p').value, concepto: $('#g-c').value, monto: $('#g-m').value, paga: $('#g-q').value }).then(function (x) { if (!x.ok) { $('#g-err').textContent = x.error; return; } cerrar(); cargar(); }); };
  }
  function reclamos() {
    var L = R.reclamos.filter(function (r) { return fRec === 'todos' || r.estado !== 'Resuelto'; });
    $('#v-reclamos').innerHTML = '<div class="filtros"><button data-r="abiertos" class="' + (fRec === 'abiertos' ? 'on' : '') + '">Abiertos</button><button data-r="todos" class="' + (fRec === 'todos' ? 'on' : '') + '">Todos</button></div>' +
      '<div class="tabla"><div class="f rcl h"><span>Reclamo</span><span>Propiedad</span><span class="c3">Estado</span><span></span></div>' + (L.length ? L.map(function (r) {
        return '<div class="f rcl"><div><b>' + (r.urg === 'Urgente' ? '<span class="tag bad">Urgente</span> ' : '') + esc(r.tema) + '</b><small>' + esc(r.det) + '</small><small>' + esc(r.fecha) + '</small></div>' +
          '<div>' + esc(r.prop) + '<small>' + esc(r.inq) + '</small></div><div class="c3">' + tagR(r.estado) + (r.cargo ? '<small>' + esc(r.cargo) + '</small>' : '') + '</div>' +
          '<div class="ac"><button class="pri" data-rc="' + esc(r.id) + '">Actualizar</button>' + (r.wa ? '<a target="_blank" rel="noopener" href="' + wa(r.wa, 'Hola ' + r.inq.split(' ')[0] + ', te escribo de ' + R.cfg.nombre + ' por tu reclamo de ' + r.tema.toLowerCase() + '. ') + '">Inquilino</a>' : '') + '</div></div>';
      }).join('') : '<div class="vacio">' + (fRec === 'abiertos' ? 'No hay reclamos abiertos.' : 'Todavía no hay reclamos.') + '</div>') + '</div>';
    document.querySelectorAll('[data-r]').forEach(function (b) { b.onclick = function () { fRec = b.dataset.r; reclamos(); }; });
    document.querySelectorAll('[data-rc]').forEach(function (b) { b.onclick = function () { reclamo(b.dataset.rc); }; });
  }
  function tagR(e) { return '<span class="tag ' + (e === 'Resuelto' ? 'ok' : e === 'En curso' ? 'acc' : 'warn') + '">' + esc(e) + '</span>'; }
  function reclamo(id) {
    var r = R.reclamos.filter(function (x) { return x.id === id; })[0] || (AQX.reclamoExtra ? AQX.reclamoExtra(id) : null); if (!r) return;
    hoja('<h3>' + esc(r.tema) + '</h3><div class="sub">' + esc(r.prop) + ' · ' + esc(r.inq) + ' · ' + esc(r.fecha) + '</div><div class="aviso" style="display:block;background:#F7F6F2;color:var(--ink)">' + esc(r.det) + '</div>' +
      '<div class="campo"><span>Estado</span><select id="c-e">' + ['Nuevo', 'En curso', 'Resuelto'].map(function (e) { return '<option' + (e === r.estado ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>A cargo de (plomero, cerrajero…)</span><input id="c-c" maxlength="60" value="' + esc(r.cargo) + '"></div>' +
      '<div class="campo"><span>Costo</span><input id="c-m" inputmode="numeric" value="' + (r.costo || '') + '"></div>' +
      '<div class="campo"><span>Lo paga</span><select id="c-p"><option></option>' + ['Propietario', 'Inquilino', 'Inmobiliaria'].map(function (e) { return '<option' + (e === r.paga ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select><small>Si lo paga el propietario, al resolverlo se descuenta en su liquidación.</small></div>' +
      '<button class="btn full" id="c-ok">Guardar</button><div class="err" id="c-err"></div>');
    $('#c-ok').onclick = function () { api({ accion: 'panel_aq_reclamo', id: id, estado: $('#c-e').value, cargo: $('#c-c').value, costo: $('#c-m').value, paga: $('#c-p').value }).then(function (x) { if (!x.ok) { $('#c-err').textContent = x.error; return; } cerrar(); cargar(); }); };
  }
  function tagS(e) { return '<span class="tag ' + (e === 'Pagado' ? 'ok' : e === 'Con deuda' ? 'bad' : e === 'Pendiente' ? 'warn' : '') + '">' + esc(e) + '</span>'; }
  function servs() {
    var el = $('#v-servs');
    api({ accion: 'panel_aq_servicios', mes: mes }).then(function (x) {
      if (!x.ok) { el.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      var por = {}, orden = []; x.servicios.forEach(function (s) { if (!por[s.prop]) { por[s.prop] = []; orden.push(s.prop); } por[s.prop].push(s); });
      var falta = x.servicios.filter(function (s) { return s.estado === 'Pendiente' || s.estado === 'Con deuda'; }).length;
      var h = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><div class="st" style="margin:0">' +
        (x.servicios.length ? (falta ? falta + ' de ' + x.servicios.length + ' servicios sin comprobante o con deuda en ' + esc(R.mesTxt) + '.' : 'Todos los servicios de ' + esc(R.mesTxt) + ' están al día.') : '') +
        '</div><button class="btn chico" id="b-sv">+ Servicio de una propiedad</button></div>';
      h += orden.length ? orden.map(function (p) { var L = por[p];
        return '<div class="tabla" style="margin-bottom:12px"><div class="f h" style="grid-template-columns:1fr auto;text-transform:none;letter-spacing:0;font-size:13px;color:var(--ink)"><span><b>' + esc(L[0].dir) + '</b></span><span>' + esc(L[0].duenio) + '</span></div>' +
          L.map(function (s) {
            return '<div class="f rcl"><div><b>' + esc(s.tipo) + (s.empresa ? ' · ' + esc(s.empresa) : '') + '</b><small>' + (s.num ? 'Cliente ' + esc(s.num) : '') + (s.titular ? ' · ' + esc(s.titular) : '') + '</small></div>' +
              '<div>' + tagS(s.estado) + '<small>' + (s.monto ? plata(s.monto) + ' · ' : '') + 'paga ' + esc(s.paga.toLowerCase()) + '</small></div><div class="c3">' + (s.fecha ? '<small>' + esc(s.fecha) + (s.origen ? ' · ' + esc(s.origen.toLowerCase()) : '') + '</small>' : '') + '</div>' +
              '<div class="ac">' + (s.comp ? '<button class="pri" data-cv="' + esc(s.id) + '">Ver comprobante</button>' : '') + '<select data-se="' + esc(s.id) + '" style="width:auto;padding:6px 8px;font-size:12.5px">' +
              ['Pendiente', 'Pagado', 'Con deuda', 'No vino factura'].map(function (e) { return '<option' + (e === s.estado ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>' +
              (s.link ? '<a target="_blank" rel="noopener" href="' + esc(s.link) + '">Consultar</a>' : '') + '</div></div>';
          }).join('') + '</div>'; }).join('') : '<div class="tabla"><div class="vacio">Cargá los servicios de cada propiedad (AySA, luz, gas, ABL…) con su número de cliente.</div></div>';
      el.innerHTML = h;
      el.querySelectorAll('[data-se]').forEach(function (sl) { sl.onchange = function () { api({ accion: 'panel_aq_servicio_estado', id: sl.dataset.se, mes: mes, estado: sl.value }).then(servs); }; });
      el.querySelectorAll('[data-cv]').forEach(function (b) { b.onclick = function () { comprobante(b.dataset.cv); }; });
      $('#b-sv').onclick = function () { nuevoServicio(x); };
    });
  }
  function comprobante(id) {
    hoja('<h3>Comprobante</h3><div class="vacio">Cargando…</div>');
    api({ accion: 'panel_aq_comprobante', id: id, mes: mes }).then(function (x) {
      if (!x.ok) { $('#hoja-c').innerHTML = '<h3>Comprobante</h3><div class="err">' + esc(x.error) + '</div>'; return; }
      $('#hoja-c').innerHTML = '<h3>Comprobante</h3><div class="sub">' + esc(x.fecha) + (x.monto ? ' · ' + plata(x.monto) : '') + '</div>' +
        (/pdf/.test(x.tipo) ? '<iframe src="' + x.datos + '" style="width:100%;height:60vh;border:1px solid var(--line);border-radius:10px"></iframe>' : '<img src="' + x.datos + '" alt="Comprobante" style="width:100%;border-radius:10px;border:1px solid var(--line)">') +
        '<a class="btn full sec" style="margin-top:10px" download="comprobante" href="' + x.datos + '">Descargar</a>';
    });
  }
  function nuevoServicio(x) {
    hoja('<h3>Servicio de una propiedad</h3><div class="sub">El número de cliente está en la factura. Si lo paga el inquilino, lo ve en su portal para subir el comprobante.</div>' +
      '<div class="campo"><span>Propiedad</span><select id="n-p">' + x.props.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.dir) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Servicio</span><select id="n-t">' + x.tipos.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Empresa</span><input id="n-e" maxlength="40" placeholder="Ej.: Edesur, Metrogas, AySA"></div>' +
      '<div class="campo"><span>Número de cliente o cuenta</span><input id="n-n" maxlength="40"></div><div class="campo"><span>Titular (opcional)</span><input id="n-ti" maxlength="60"></div>' +
      '<div class="campo"><span>Lo paga</span><select id="n-q"><option>Inquilino</option><option>Propietario</option><option>Inmobiliaria</option></select></div>' +
      '<button class="btn full" id="n-ok">Guardar</button><div class="err" id="n-err"></div>');
    $('#n-ok').onclick = function () { api({ accion: 'panel_aq_servicio_nuevo', prop: $('#n-p').value, tipo: $('#n-t').value, empresa: $('#n-e').value, num: $('#n-n').value, titular: $('#n-ti').value, paga: $('#n-q').value })
      .then(function (r) { if (!r.ok) { $('#n-err').textContent = r.error; return; } cerrar(); servs(); }); };
  }
  function liq() {
    var el = $('#v-liq');
    api({ accion: 'panel_aq_liquidacion', mes: mes }).then(function (x) {
      if (!x.ok) { el.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      if (!duenio || x.duenios.indexOf(duenio) < 0) duenio = x.duenios[0] || '';
      el.innerHTML = '<div class="liq"><div class="lista-d">' + (x.duenios.length ? x.duenios.map(function (d) { return '<button data-d="' + esc(d) + '" class="' + (d === duenio ? 'on' : '') + '">' + esc(d) + '</button>'; }).join('') : '<div class="vacio">Cargá el propietario en cada propiedad.</div>') + '</div><div id="liq-d"></div></div>';
      el.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { duenio = b.dataset.d; liq(); }; });
      if (duenio) detalle(false);
    });
  }
  function detalle(marcar) {
    api({ accion: 'panel_aq_liquidacion', mes: mes, duenio: duenio, marcar: marcar }).then(function (x) {
      if (!x.ok) { $('#liq-d').innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      var T = x.tot, txt = 'Hola ' + x.duenio.split(' ')[0] + ', te paso la liquidación de ' + x.mesTxt + ' de ' + R.cfg.nombre + ':\n' + x.lineas.map(function (l) { return '• ' + l.prop + ': ' + plata(l.cobrado) + ' − comisión ' + plata(l.com); }).join('\n') +
        (x.gastos.length ? '\nGastos: ' + x.gastos.map(function (g) { return g.concepto + ' ' + plata(g.monto); }).join(', ') : '') + '\nTe transferimos ' + plata(T.neto) + '.' + (x.pendientes.length ? '\nFalta cobrar: ' + x.pendientes.join(', ') + '.' : '') +
        (x.servicios.length ? '\nServicios: ' + x.servicios.map(function (s) { return s.tipo + ' ' + s.dir + ': ' + s.estado.toLowerCase(); }).join('; ') + '.' : '');
      $('#liq-d').innerHTML = '<div class="doc"><h3>Liquidación · ' + esc(x.duenio) + '</h3><div class="sub" style="text-transform:capitalize">' + esc(x.mesTxt) + ' · ' + esc(R.cfg.nombre) + '</div>' +
        '<table><tr><th>Propiedad</th><th>Inquilino</th><th class="r">Cobrado</th><th class="r">Comisión</th></tr>' + (x.lineas.length ? x.lineas.map(function (l) { return '<tr><td>' + esc(l.prop) + '</td><td>' + esc(l.inq) + '</td><td class="r">' + plata(l.cobrado) + '</td><td class="r">' + plata(l.com) + ' <small style="color:var(--mut)">(' + String(l.comPct).replace('.', ',') + '%)</small></td></tr>'; }).join('') : '<tr><td colspan="4" style="color:var(--mut)">Sin cobros este mes.</td></tr>') + '</table>' +
        (x.gastos.length ? '<table><tr><th>Gasto</th><th>Propiedad</th><th class="r">Monto</th></tr>' + x.gastos.map(function (g) { return '<tr><td>' + esc(g.concepto) + '</td><td>' + esc(g.prop) + '</td><td class="r">' + plata(g.monto) + '</td></tr>'; }).join('') + '</table>' : '') +
        '<table><tr><td>Total cobrado</td><td class="r">' + plata(T.cobrado) + '</td></tr><tr><td>Comisión</td><td class="r">− ' + plata(T.com) + '</td></tr>' + (T.gastos ? '<tr><td>Gastos</td><td class="r">− ' + plata(T.gastos) + '</td></tr>' : '') + '<tr class="tot"><td>A transferir</td><td class="r">' + plata(T.neto) + '</td></tr></table>' +
        (x.pendientes.length ? '<div class="aviso" style="display:block">Falta cobrar: ' + esc(x.pendientes.join(', ')) + '</div>' : '') +
        (x.servicios.length ? '<table><tr><th>Servicio</th><th>Propiedad</th><th>Cliente</th><th class="r">Estado</th></tr>' + x.servicios.map(function (s) { return '<tr><td>' + esc(s.tipo) + (s.empresa ? ' · ' + esc(s.empresa) : '') + '</td><td>' + esc(s.dir) + '</td><td>' + esc(s.num) + '</td><td class="r">' + tagS(s.estado) + '</td></tr>'; }).join('') + '</table>' : '') +
        '<div class="acc"><button class="btn" id="l-imp">Imprimir o PDF</button>' + (x.wa ? '<a class="btn sec" target="_blank" rel="noopener" href="' + wa(x.wa, txt) + '">Mandar por WhatsApp</a>' : '') +
        (x.lineas.some(function (l) { return !l.liq; }) ? '<button class="btn sec" id="l-mar">Marcar como liquidado</button>' : x.lineas.length ? '<span class="tag ok" style="align-self:center">Liquidado</span>' : '') + '</div></div>';
      $('#l-imp').onclick = function () { window.print(); };
      if ($('#l-mar')) $('#l-mar').onclick = function () { this.disabled = true; detalle(true); };
    });
  }
  var AQX = window.AQX = { tabs: {}, api: api, hoja: hoja, cerrar: cerrar, esc: esc, plata: plata, wa: wa, cargar: cargar,
    R: function () { return R; }, mes: function () { return mes; }, ir: function (t) { tab = t; mostrar(); }, mostrar: function () { mostrar(); },
    pago: pago, recibo: recibo, ajuste: ajuste, precio: precio, acceso: acceso, reclamo: reclamo, nuevoContrato: nuevoContrato, gasto: gasto, comprobante: comprobante, tagEst: tagEst, tagR: tagR, tagS: tagS };
  setTimeout(cargar, 0);
  setInterval(function () { if (!document.hidden && !$('#hoja').classList.contains('on')) cargar(); }, 120000);
}

// ── Bot ──
function aqBotContexto_(D, ss) {
  if (!aqActivo_(ss, D)) return '';
  const P = aqProps_(ss).filter(p => p.publicar && /disponible/i.test(p.estado));
  const link = nlLinkLocal_(nlProp_('PUB_URL'), D.slug || D.cfg.slug || '', '');
  return '\nADMINISTRACIÓN DE ALQUILERES\n' + (P.length ? 'Propiedades disponibles para alquilar:\n' + P.map(p => '- ' + p.id + ': ' + [p.tipo, p.amb ? p.amb + ' ambientes' : '', p.zona].filter(Boolean).join(', ') +
    (p.pedido ? ', ' + tuPlata_(p.pedido) + ' por mes' + (p.exp ? ' + ' + tuPlata_(p.exp) + ' de expensas' : '') : '') + (p.desc ? '. ' + p.desc.slice(0, 160) : '')).join('\n') : 'Ahora no hay propiedades disponibles publicadas.') +
    '\nREGLAS: no des la dirección exacta de una propiedad disponible; para visitarla, tomá nombre y día que prefiere y avisá a una persona' + (D.servicios && D.servicios.some(s => s.online) ? ' o sacá un turno de visita con ver_horarios_libres y sacar_turno' : '') + '. ' +
    'Si es inquilino y pregunta cuánto paga, cómo pagar, o quiere avisar que pagó o hacer un reclamo, mandale el portal del inquilino: ' + link + '#inquilino (entra con su WhatsApp y el código del contrato). ' +
    'Nunca des datos de un contrato, montos de otro inquilino ni datos de propietarios. Si es una urgencia (gas, agua, luz), pedile que también llame o escriba a la administración y avisá a una persona.' +
    (typeof imBotContexto_ === 'function' ? (function () { try { return imBotContexto_(D, ss); } catch (e) { console.log('im bot: ' + e); return ''; } })() : ''); // Inmobiliaria.gs
}

// ── Alta, migración y plantilla ──
function aqPreparar_(ssId) {
  const ss = SpreadsheetApp.openById(ssId), hecho = [], prev = C.accent; C.accent = '#1F5C4D';
  try {
    if (!ss.getSheetByName('Propiedades')) { tabla(ss, 'Propiedades', 'Propiedades', 'Una fila por propiedad que administrás. Zona es lo que se ve en la página (no la dirección). Publicar = se ve en la página si está disponible.', [
      { n: 'ID', w: 80, bold: true }, { n: 'Dirección', w: 220, bold: true }, { n: 'Unidad', w: 80 }, { n: 'Zona', w: 140 }, { n: 'Tipo', w: 120 }, { n: 'Ambientes', w: 90, num: true },
      { n: 'Propietario', w: 170 }, { n: 'WhatsApp propietario', w: 150, textoPlano: true }, { n: 'Estado', w: 120, estados: { 'Disponible': C.green, 'Reservada': C.yellow, 'Alquilada': C.blue, 'No disponible': C.grey } },
      { n: 'Alquiler pedido', w: 130, precio: true }, { n: 'Expensas', w: 110, precio: true }, { n: 'Descripción', w: 280, wrap: true }, { n: 'Foto (link)', w: 160 }, { n: 'Publicar', w: 80, check: true }], [], {}); hecho.push('Propiedades'); }
    if (!ss.getSheetByName('Contratos')) { tabla(ss, 'Contratos', 'Contratos', 'Un contrato por fila. Propiedad = ID de la pestaña Propiedades. Código = lo que usa el inquilino para entrar a su portal (no lo compartas con nadie más). Datos del inquilino solo para administrar el contrato (Ley 25.326).', [
      { n: 'ID', w: 90, bold: true }, { n: 'Propiedad', w: 90 }, { n: 'Inquilino', w: 180, bold: true }, { n: 'WhatsApp inquilino', w: 150, textoPlano: true }, { n: 'Email inquilino', w: 180 },
      { n: 'Inicio', w: 100, textoPlano: true }, { n: 'Fin', w: 100, textoPlano: true }, { n: 'Alquiler', w: 120, precio: true }, { n: 'Expensas', w: 110, precio: true },
      { n: 'Ajuste', w: 110 }, { n: 'Cada (meses)', w: 100, num: true }, { n: 'Último ajuste', w: 110, textoPlano: true }, { n: 'Día de pago', w: 90, num: true },
      { n: 'Recargo % por día', w: 120 }, { n: 'Comisión %', w: 100 }, { n: 'Depósito', w: 110, precio: true },
      { n: 'Estado', w: 110, estados: { 'Vigente': C.green, 'Finalizado': C.grey, 'Rescindido': C.red } }, { n: 'Código', w: 100, muted: true }, { n: 'Notas', w: 320, wrap: true }, { n: 'Usuario portal', w: 120 }, { n: 'Clave portal', w: 90, muted: true }], [], {}); hecho.push('Contratos'); }
    if (!ss.getSheetByName('Cobros alquiler')) { tabla(ss, 'Cobros alquiler', 'Cobros de alquiler', 'Un cobro por contrato y mes. Los arma el panel (Generar cobros del mes). Mes en formato 2026-12.', [
      { n: 'ID', w: 170, muted: true }, { n: 'Mes', w: 80, textoPlano: true }, { n: 'Contrato', w: 90 }, { n: 'Propiedad', w: 210, bold: true }, { n: 'Inquilino', w: 170 },
      { n: 'Alquiler', w: 110, precio: true }, { n: 'Expensas', w: 100, precio: true }, { n: 'Otros', w: 90, precio: true }, { n: 'Total', w: 110, precio: true }, { n: 'Vence', w: 100, textoPlano: true },
      { n: 'Estado', w: 110, estados: { 'Pendiente': C.yellow, 'Informado': C.blue, 'Parcial': C.blue, 'Pagado': C.green } }, { n: 'Pagado', w: 110, precio: true }, { n: 'Fecha de pago', w: 110, textoPlano: true },
      { n: 'Medio', w: 110 }, { n: 'Recibo', w: 90 }, { n: 'Liquidado', w: 100, textoPlano: true }, { n: 'Notas', w: 300, wrap: true }], [], {}); hecho.push('Cobros alquiler'); }
    if (!ss.getSheetByName('Reclamos')) { tabla(ss, 'Reclamos', 'Reclamos', 'Los cargan los inquilinos desde su portal (o vos a mano). Si lo paga el propietario, al resolverlo pasa a Gastos.', [
      { n: 'ID', w: 150, muted: true }, { n: 'Fecha', w: 130, textoPlano: true }, { n: 'Contrato', w: 90 }, { n: 'Propiedad', w: 200, bold: true }, { n: 'Inquilino', w: 160 }, { n: 'WhatsApp', w: 140, textoPlano: true },
      { n: 'Tema', w: 150 }, { n: 'Urgencia', w: 90 }, { n: 'Detalle', w: 320, wrap: true }, { n: 'Estado', w: 110, estados: { 'Nuevo': C.yellow, 'En curso': C.blue, 'Resuelto': C.green } },
      { n: 'A cargo de', w: 150 }, { n: 'Costo', w: 100, precio: true }, { n: 'Paga', w: 110 }, { n: 'Notas', w: 260, wrap: true }], [], {}); hecho.push('Reclamos'); }
    if (!ss.getSheetByName('Gastos')) { tabla(ss, 'Gastos', 'Gastos', 'Arreglos y gastos de cada propiedad. Los que paga el propietario se descuentan en su liquidación.', [
      { n: 'ID', w: 150, muted: true }, { n: 'Fecha', w: 100, textoPlano: true }, { n: 'Propiedad', w: 90 }, { n: 'Concepto', w: 260, bold: true }, { n: 'Monto', w: 110, precio: true }, { n: 'Paga', w: 110 }, { n: 'Liquidado', w: 100, textoPlano: true }], [], {}); hecho.push('Gastos'); }
    asPreparar_(ss).forEach(x => hecho.push(x));
  } finally { C.accent = prev; }
  const cf = ss.getSheetByName('Configuración'), claves = cf.getRange(1, 1, cf.getLastRow(), 1).getValues().map(r => String(r[0]));
  const faltan = AQ_CFG.filter(f => claves.indexOf(f[0]) < 0);
  if (faltan.length) {
    let row = cf.getLastRow() + 1;
    if (cf.getMaxRows() < row + faltan.length + 2) cf.insertRowsAfter(cf.getMaxRows(), faltan.length + 4);
    cf.getRange(row, 2, 1, 3).setValues([['Alquileres', '', '']]).setFontWeight('bold').setFontSize(11); row++;
    faltan.forEach(f => { cf.getRange(row, 1, 1, 4).setValues([[f[0], f[1], f[2], f[3]]]); cf.getRange(row, 3).clearDataValidations().setFontWeight('bold'); cf.getRange(row, 4).setFontColor('#8A7F75').setFontSize(9).setWrap(true); row++; });
    hecho.push('config ' + faltan.length);
  }
  cf.getDataRange().getValues().forEach((r, i) => { if (r[0] === 'tipo_negocio') tuAmpliarLista_(cf.getRange(i + 1, 3), [AQ_TIPO]); });
  return hecho.join(', ');
}
function aqCodigo_() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
// Completa códigos de contrato vacíos (cada inquilino entra con el suyo).
function aqCompletarCodigos_(ss) {
  let n = 0; nlLeer_(ss, 'Contratos').forEach(r => { if (r.ID && !String(r['Código'] || '').trim()) { nlActualizar_(ss, 'Contratos', 'ID', { ID: r.ID, 'Código': aqCodigo_() }, false); n++; } });
  return n;
}
function aqAlta_(ss, tipo, d, cfg) {
  if (!aqEs_(tipo)) return;
  try { aqPreparar_(ss.getId()); } catch (e) { console.log('aq alta: ' + e); }
  cfg.turno_mensaje = 'Listo, te esperamos en la visita. Si no podés venir, avisanos por WhatsApp.';
  cfg.aq_comision = cfg.aq_comision || 5;
  cfg.mod_resena = 'No';
  // Alta de un propietario (plan Propietario): sin comisión y con la página como portal privado del inquilino.
  if (d && d.propietario) { cfg.aq_modo = 'Propietario'; cfg.aq_comision = 0; }
  else if (d && d.quien === 'admin') cfg.aq_modo = 'Inmobiliaria';
}
// Correr a mano (editor) en todas las planillas de alquileres registradas.
function aqMigrarTodo() {
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), out = [];
  nlLeer_(lc, 'Locales').filter(r => aqEs_(r.Tipo) && r.Planilla).forEach(r => { try { out.push(r.Slug + ': ' + aqPreparar_(r.Planilla) + ' · códigos ' + aqCompletarCodigos_(SpreadsheetApp.openById(r.Planilla))); } catch (e) { out.push(r.Slug + ': ' + e); } });
  Logger.log(out.join('\n'));
}

// ── Demo (solo editor). Datos ficticios. ──
function crearDemoAlquileres() {
  const pr = PropertiesService.getScriptProperties();
  let id = nlProp_('ALQUILERES_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Alquileres_DEMO', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('ALQUILERES_DEMO_ID', id); }
  try { tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id); } catch (e) {}
  Logger.log('pestañas: ' + aqPreparar_(id));
  const ss = SpreadsheetApp.openById(id), cid = 'TURN-DEMO-ALQ', hoy = tuHoy_(), mes = aqMes_(hoy);
  let cod = nlProp_('ALQUILERES_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('ALQUILERES_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Administración Ficticia', tipo_negocio: AQ_TIPO, direccion: 'Av. Cabildo 2200, Belgrano (dato ficticio)', instagram: '@administracion.ficticia.demo',
    whatsapp_local: '5491100000600', telefono_encargado: '5491100000699', mod_turnos: 'Sí', turno_anticipacion_horas: 12, turno_dias_adelante: 14, turno_intervalo_min: 30, turno_cancelar_horas: 6,
    turno_mensaje: 'Listo, te esperamos en la visita. Si no podés venir, avisanos por WhatsApp.', medios_pago: 'Transferencia', codigo_panel: cod, mod_resena: 'No', mod_fidelizacion: 'No', nombre_asistente: 'Clara', tono: 'Cercano',
    aq_alias: 'ADMIN.FICTICIA.ALQ', aq_titular: 'Administración Ficticia (demo)', aq_recargo_dia: '0,5', aq_comision: '5', aq_mensaje_pago: 'Cuando pagues, tocá "Ya pagué" así lo registramos y te queda el recibo.' };
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, false));
  // Visitas: servicio de la agenda de turnos
  const sv = ss.getSheetByName('Servicios'); if (sv.getLastRow() > 3) sv.getRange(4, 1, sv.getLastRow() - 3, sv.getLastColumn()).clearContent();
  nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': '', Servicio: 'Visita a una propiedad', 'Descripción': 'Te acompañamos a ver la propiedad', 'Duración (min)': 30, Precio: 0, 'Precio desde': false, Profesionales: 'Todos', Online: true, Disponible: true }, true);
  const pf = ss.getSheetByName('Profesionales'); if (pf.getLastRow() > 3) pf.getRange(4, 1, pf.getLastRow() - 3, pf.getLastColumn()).clearContent();
  [['Clara', 'Visitas', '10-18', '10-18', '10-18', '10-18', '10-18', '10-13', '']].forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: p[2], Martes: p[3], 'Miércoles': p[4], Jueves: p[5], Viernes: p[6], 'Sábado': p[7], Domingo: p[8], Activo: true }, true));
  const limpiar = n => { const sh = ss.getSheetByName(n); if (sh.getLastRow() > 3) sh.getRange(4, 1, sh.getLastRow() - 3, sh.getLastColumn()).clearContent(); };
  ['Propiedades', 'Contratos', 'Cobros alquiler', 'Reclamos', 'Gastos'].forEach(limpiar);
  const P = [
    ['P01', 'Av. Ficticia 1234', '3° B', 'Belgrano', 'Departamento', 2, 'Marta Ejemplo', '5491100000611', 'Alquilada', '', 85000, '', '', false],
    ['P02', 'Calle Demo 456', 'PB', 'Colegiales', 'Departamento', 3, 'Marta Ejemplo', '5491100000611', 'Alquilada', '', 110000, '', '', false],
    ['P03', 'Pasaje Prueba 78', '', 'Villa Urquiza', 'Casa', 4, 'Jorge Ficticio', '5491100000612', 'Alquilada', '', 0, '', '', false],
    ['P04', 'Av. Inventada 900', '7° A', 'Palermo', 'Departamento', 1, 'Jorge Ficticio', '5491100000612', 'Alquilada', '', 70000, '', '', false],
    ['P05', 'Calle Ejemplo 3300', 'Local 2', 'Núñez', 'Local', '', 'Inversiones Demo SA', '5491100000613', 'Alquilada', '', 45000, '', '', false],
    ['P06', 'Av. Ficticia 1234', '5° C', 'Belgrano', 'Departamento', 2, 'Marta Ejemplo', '5491100000611', 'Disponible', 620000, 90000, 'Luminoso, contrafrente, balcón y cocina separada. Apto profesional.', '', true],
    ['P07', 'Calle Demo 1500', '2° D', 'Coghlan', 'Departamento', 3, 'Inversiones Demo SA', '5491100000613', 'Disponible', 780000, 120000, 'Tres ambientes al frente con dependencia. A dos cuadras del tren.', '', true],
    ['P08', 'Av. Inventada 4100', '', 'Saavedra', 'PH', 3, 'Jorge Ficticio', '5491100000612', 'Reservada', 700000, 0, 'PH sin expensas con patio y terraza propia.', '', true]];
  P.forEach(p => nlAgregar_(ss, 'Propiedades', { ID: p[0], 'Dirección': p[1], Unidad: p[2], Zona: p[3], Tipo: p[4], Ambientes: p[5], Propietario: p[6], 'WhatsApp propietario': p[7], Estado: p[8], 'Alquiler pedido': p[9], Expensas: p[10], 'Descripción': p[11], 'Foto (link)': p[12], Publicar: p[13] }, 'ID'));
  const m = n => aqDdmm_(aqSumarMeses_(mes + '-01', n));
  const K = [
    ['C01', 'P01', 'Lucía Ficticia', '5491100000621', m(-14), m(22), 540000, 85000, 'ICL', 6, m(-2), 10, 'demo01'],
    ['C02', 'P02', 'Pedro Demo', '5491100000622', m(-5), m(31), 690000, 110000, 'IPC', 3, m(-2), 10, 'demo02'],
    ['C03', 'P03', 'Familia Prueba', '5491100000623', m(-20), m(1), 850000, 0, 'ICL', 6, m(-8), 5, 'demo03'],
    ['C04', 'P04', 'Tomás Ejemplo', '5491100000624', m(-3), m(33), 480000, 70000, 'IPC', 3, '', 10, 'demo04'],
    ['C05', 'P05', 'Café Ficticio SRL', '5491100000625', m(-11), m(25), 900000, 45000, '% fijo', 4, m(-3), 5, 'demo05']];
  K.forEach(k => nlAgregar_(ss, 'Contratos', { ID: k[0], Propiedad: k[1], Inquilino: k[2], 'WhatsApp inquilino': k[3], Inicio: k[4], Fin: k[5], Alquiler: k[6], Expensas: k[7], Ajuste: k[8], 'Cada (meses)': k[9], 'Último ajuste': k[10],
    'Día de pago': k[11], 'Recargo % por día': '', 'Comisión %': '', 'Depósito': k[6], Estado: 'Vigente', 'Código': k[12], Notas: '' }, 'ID'));
  // Cobros: dos meses atrás pagados, el anterior casi todos pagados, este mes mezcla
  const D = tuDatos_(ss); D.cfg.aq_comision = 5;
  [-2, -1, 0].forEach(n => aqGenerar_(ss, D, aqMes_(aqSumarMeses_(mes + '-01', n))));
  let rn = 0; const medios = ['Transferencia', 'Transferencia', 'Mercado Pago', 'Efectivo'];
  aqCobros_(ss).forEach((cb, i) => {
    const dia = +cb.vence.slice(8);
    if (cb.mes < mes && !(cb.mes === aqMes_(aqSumarMeses_(mes + '-01', -1)) && cb.con === 'C03')) {
      nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Pagado', Pagado: cb.total, 'Fecha de pago': aqDdmm_(cb.mes + '-' + ('0' + Math.max(dia - 2, 1)).slice(-2)), Medio: medios[i % 4], Recibo: 'R-' + ('0000' + (++rn)).slice(-5),
        Liquidado: cb.mes === aqMes_(aqSumarMeses_(mes + '-01', -2)) ? aqDdmm_(cb.mes + '-15') : '' }, false);
    } else if (cb.mes === mes && cb.con === 'C01') nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Pagado', Pagado: cb.total, 'Fecha de pago': aqDdmm_(hoy), Medio: 'Transferencia', Recibo: 'R-' + ('0000' + (++rn)).slice(-5) }, false);
    else if (cb.mes === mes && cb.con === 'C02') nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Informado', Medio: 'Transferencia', Notas: 'Inquilino avisó que pagó (demo)' }, false);
  });
  [['Plomería', 'Urgente', 'Pierde agua debajo de la bacha de la cocina, se moja el mueble.', 'En curso', 'Plomero Demo', 35000, 'Propietario', 'C01', -1],
   ['Electricidad', 'Normal', 'Salta la térmica cuando uso el horno y el lavarropas juntos.', 'Nuevo', '', '', '', 'C04', 0],
   ['Humedad o filtraciones', 'Normal', 'Mancha de humedad en el techo del dormitorio después de la lluvia.', 'Nuevo', '', '', '', 'C02', 0],
   ['Cerrajería', 'Normal', 'La cerradura de la puerta de entrada se traba.', 'Resuelto', 'Cerrajería Ficticia', 18000, 'Propietario', 'C05', -1]]
    .forEach((r, i) => { const c = K.find(k => k[0] === r[7]), p = P.find(x => x[0] === c[1]);
      nlAgregar_(ss, 'Reclamos', { ID: 'R-DEMO-' + (i + 1), Fecha: aqDdmm_(tuSumarDias_(hoy, -3 - i * 4)) + ' 10:' + (10 + i), Contrato: c[0], Propiedad: p[1] + ' ' + p[2], Inquilino: c[2], WhatsApp: c[3], Tema: r[0], Urgencia: r[1], Detalle: r[2], Estado: r[3], 'A cargo de': r[4], Costo: r[5], Paga: r[6] }, 'ID'); });
  nlAgregar_(ss, 'Gastos', { ID: 'G-R-DEMO-4', Fecha: aqDdmm_(tuSumarDias_(hoy, -10)), Propiedad: 'P05', Concepto: 'Reclamo Cerrajería (Cerrajería Ficticia)', Monto: 18000, Paga: 'Propietario' }, 'ID');
  nlAgregar_(ss, 'Gastos', { ID: 'G-DEMO-2', Fecha: aqDdmm_(tuSumarDias_(hoy, -6)), Propiedad: 'P02', Concepto: 'ABL del bimestre', Monto: 24000, Paga: 'Propietario' }, 'ID');
  // Servicios de cada propiedad (números ficticios) y su estado del mes
  ['Servicios propiedad', 'Pagos de servicios'].forEach(limpiar);
  const SV = [['P01', 'Luz', 'Edesur', '00123456', 'Inquilino', 'Pagado', 23400], ['P01', 'Gas', 'Metrogas', '7700112233', 'Inquilino', 'Pendiente', 0], ['P01', 'Agua (AySA)', 'AySA', '1-234567-8', 'Propietario', 'Pagado', 15800],
    ['P01', 'ABL / Inmobiliario', 'AGIP', '3456789', 'Propietario', 'Pagado', 12900], ['P02', 'Luz', 'Edenor', '99887766', 'Inquilino', 'Con deuda', 41200], ['P02', 'Gas', 'Metrogas', '7700445566', 'Inquilino', 'Pagado', 18700],
    ['P02', 'ABL / Inmobiliario', 'AGIP', '1122334', 'Propietario', 'Pendiente', 0], ['P03', 'Luz', 'Edenor', '55443322', 'Inquilino', 'Pagado', 52300], ['P03', 'Gas', 'Naturgy', '20304050', 'Inquilino', 'Pagado', 26100],
    ['P04', 'Luz', 'Edesur', '00998877', 'Inquilino', 'Pendiente', 0], ['P05', 'Luz', 'Edesur', '00776655', 'Inquilino', 'Pagado', 88000]];
  SV.forEach((v, i) => {
    const sid = 'SV-DEMO-' + (i + 1);
    nlAgregar_(ss, 'Servicios propiedad', { ID: sid, Propiedad: v[0], Servicio: v[1], Empresa: v[2], 'Número de cliente': "'" + v[3], Titular: P.find(x => x[0] === v[0])[6], Paga: v[4], Activo: true }, 'ID');
    if (v[5] !== 'Pendiente') nlAgregar_(ss, 'Pagos de servicios', { ID: 'S-' + sid + '-' + mes, Mes: "'" + mes, Servicio: sid, Propiedad: v[0], Estado: v[5], Monto: v[6], Fecha: aqDdmm_(tuSumarDias_(hoy, -2 - i % 4)) + ' 11:00', Origen: v[4] === 'Inquilino' ? 'Inquilino' : 'Panel', Notas: 'Demo (sin comprobante)' }, 'ID');
  });
  ss.rename('Nodelico_Alquileres_DEMO_Administracion_Ficticia');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'alquileres-ficticia', Nombre: 'Administración Ficticia (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos', Tipo: AQ_TIPO, WhatsApp_ID: 'PRUEBA-ALQUILERES', Bot_activo: 'Sí' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales']);
  Logger.log('ok ' + id + ' · página: ' + nlLinkLocal_(nlProp_('PUB_URL'), 'alquileres-ficticia', '') + ' · panel: ' + nlProp_('PANEL_URL') + '?l=alquileres-ficticia&k=' + cod + ' · inquilino demo: 5491100000621 código demo01');
}

// ─────────────────────────────────────────────────────────────
// Servicios de cada propiedad (AySA, luz, gas, ABL, expensas…) (9/12/2026)
// Las empresas no tienen una forma pública de consultar la deuda por número de cliente, así que el control es
// por comprobante: el inquilino marca cada servicio del mes como pagado y sube la foto o el PDF desde su portal.
// Los comprobantes quedan en Drive, en una carpeta privada junto a la planilla; el panel los muestra a través del API.
// ─────────────────────────────────────────────────────────────
const AS_TIPOS = ['Agua (AySA)', 'Luz', 'Gas', 'ABL / Inmobiliario', 'Expensas', 'Internet / cable', 'Otro'];
const AS_EST = ['Pendiente', 'Pagado', 'Con deuda', 'No vino factura'];
// Link oficial para consultar la factura o la deuda, según la empresa.
const AS_LINKS = [[/aysa/i, 'https://www.aysa.com.ar/usuarios/oficina-virtual'], [/edesur/i, 'https://www.edesur.com.ar/'], [/edenor/i, 'https://www.edenor.com/'],
  [/metrogas/i, 'https://www.metrogas.com.ar/'], [/naturgy/i, 'https://www.naturgy.com.ar/'], [/agip|abl/i, 'https://lb.agip.gob.ar/ConsultaABL/'], [/arba|inmobiliario/i, 'https://www.arba.gov.ar/']];
function asLink_(s) { if (/^https:\/\//.test(s.link)) return s.link; const t = s.empresa + ' ' + s.tipo; const m = AS_LINKS.find(x => x[0].test(t)); return m ? m[1] : ''; }
function asServicios_(ss) {
  if (!ss.getSheetByName('Servicios propiedad')) return [];
  return nlLeer_(ss, 'Servicios propiedad').filter(r => r.ID && r.Propiedad).map(r => {
    const s = { id: String(r.ID).trim(), prop: String(r.Propiedad).trim(), tipo: String(r.Servicio || '').trim() || 'Otro', empresa: String(r.Empresa || '').trim(),
      num: String(r['Número de cliente'] || '').trim(), titular: String(r.Titular || '').trim(), paga: String(r.Paga || '').trim() || 'Inquilino', link: String(r.Link || '').trim(),
      activo: String(r.Activo || '') === '' || tuSi_(r.Activo) };
    s.link = asLink_(s); return s;
  }).filter(s => s.activo);
}
function asPagos_(ss, mes) {
  if (!ss.getSheetByName('Pagos de servicios')) return [];
  return nlLeer_(ss, 'Pagos de servicios').filter(r => r.ID && (!mes || String(r.Mes).trim() === mes)).map(r => ({ id: String(r.ID), mes: String(r.Mes).trim(), serv: String(r.Servicio || ''),
    prop: String(r.Propiedad || ''), estado: String(r.Estado || '').trim() || 'Pendiente', monto: aqPlata_(r.Monto), comp: String(r.Comprobante || ''), fecha: String(r.Fecha || ''),
    origen: String(r.Origen || ''), notas: String(r.Notas || '') }));
}
// Estado del mes de cada servicio de las propiedades pedidas (sin fila = Pendiente).
function asEstado_(ss, props, mes) {
  const P = {}; asPagos_(ss, mes).forEach(p => P[p.serv] = p);
  return asServicios_(ss).filter(s => !props || props.indexOf(s.prop) >= 0).map(s => {
    const p = P[s.id] || null;
    return { id: s.id, prop: s.prop, tipo: s.tipo, empresa: s.empresa, num: s.num, titular: s.titular, paga: s.paga, link: s.link,
      estado: p ? p.estado : 'Pendiente', monto: p ? p.monto : 0, comp: !!(p && p.comp), fecha: p ? p.fecha : '', origen: p ? p.origen : '' };
  });
}
function asGuardarPago_(ss, mes, s, o) {
  const id = 'S-' + s.id + '-' + mes;
  return nlActualizar_(ss, 'Pagos de servicios', 'ID', Object.assign({ ID: id, Mes: "'" + mes, Servicio: s.id, Propiedad: s.prop }, o), true);
}
// Guarda el comprobante (imagen o PDF en base64) en Drive, en una carpeta privada al lado de la planilla.
function asComprobante_(ss, s, mes, datos, tipoMime) {
  const m = String(datos || '').match(/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return { error: 'El archivo tiene que ser una foto o un PDF.' };
  if (m[3].length > 4.2e6) return { error: 'El archivo es muy pesado (máximo 3 MB).' };
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[m[1]];
  const padre = DriveApp.getFileById(ss.getId()).getParents(), base = padre.hasNext() ? padre.next() : DriveApp.getRootFolder();
  const it = base.getFoldersByName('Comprobantes de servicios'), dir = it.hasNext() ? it.next() : base.createFolder('Comprobantes de servicios');
  const f = dir.createFile(Utilities.newBlob(Utilities.base64Decode(m[3]), m[1], mes + ' ' + s.prop + ' ' + s.tipo.replace(/[^\wáéíóúñ ]/gi, '') + '.' + ext));
  return { id: f.getId() };
}
// Portal del inquilino: servicios que paga él, con su estado del mes.
function asInquilino_(ss, c, hoy) {
  const mes = aqMes_(hoy || tuHoy_());
  return asEstado_(ss, [c.prop], mes).filter(s => /inquilino/i.test(s.paga)).map(s => ({ id: s.id, tipo: s.tipo, empresa: s.empresa, num: s.num, link: s.link, estado: s.estado, monto: s.monto, comp: s.comp }));
}
function asPublico_(accion, b, ss, D, c) {
  if (accion !== 'aq_servicio') return null;
  const s = asServicios_(ss).find(x => x.id === String(b.id || '') && x.prop === c.prop && /inquilino/i.test(x.paga));
  if (!s) return { ok: false, error: 'No encontramos ese servicio.' };
  const mes = aqMes_(tuHoy_()), est = /deuda/i.test(String(b.estado)) ? 'Con deuda' : /no vino/i.test(String(b.estado)) ? 'No vino factura' : 'Pagado';
  const o = { Estado: est, Monto: aqPlata_(b.monto) || '', Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Origen: 'Inquilino', Notas: aqTxt_(b.nota, 200) };
  if (b.archivo) { const r = asComprobante_(ss, s, mes, b.archivo); if (r.error) return { ok: false, error: r.error }; o.Comprobante = r.id; }
  else if (est === 'Pagado') return { ok: false, error: 'Subí la foto o el PDF del comprobante.' };
  asGuardarPago_(ss, mes, s, o);
  if (b.archivo && typeof apVerificarComprobante_ === 'function') try { apVerificarComprobante_(ss, mes, s, b.archivo, o); } catch (e) { console.log('ap verificar: ' + e); }
  return aqDatosInquilino_(ss, D, c);
}
function asPanel_(accion, b, ss, D) {
  if (accion === 'panel_aq_servicios') {
    const mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : aqMes_(tuHoy_());
    const P = {}; aqProps_(ss).forEach(p => P[p.id] = p);
    const L = asEstado_(ss, null, mes).map(s => Object.assign(s, { dir: P[s.prop] ? aqNombreProp_(P[s.prop]) : s.prop, duenio: P[s.prop] ? P[s.prop].duenio : '' }));
    return { ok: true, mes, servicios: L, tipos: AS_TIPOS, props: Object.keys(P).map(k => ({ id: k, dir: aqNombreProp_(P[k]) })) };
  }
  if (accion === 'panel_aq_servicio_estado') {
    const s = asServicios_(ss).find(x => x.id === String(b.id || '')); if (!s) return { ok: false, error: 'No encontramos ese servicio.' };
    const mes = String(b.mes || ''); if (!/^\d{4}-\d{2}$/.test(mes)) return { ok: false, error: 'Mes no válido.' };
    if (AS_EST.indexOf(String(b.estado)) < 0) return { ok: false, error: 'Estado no válido.' };
    asGuardarPago_(ss, mes, s, { Estado: String(b.estado), Monto: aqPlata_(b.monto) || '', Fecha: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'), Origen: 'Panel' });
    return { ok: true };
  }
  if (accion === 'panel_aq_servicio_nuevo') {
    const prop = aqProps_(ss).find(p => p.id === String(b.prop || '')); if (!prop) return { ok: false, error: 'Elegí la propiedad.' };
    const tipo = AS_TIPOS.indexOf(String(b.tipo)) >= 0 ? String(b.tipo) : 'Otro', num = aqTxt_(b.num, 40);
    if (!num && !/expensas/i.test(tipo)) return { ok: false, error: 'Poné el número de cliente o de cuenta.' };
    const id = 'SV-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMddHHmmss');
    nlAgregar_(ss, 'Servicios propiedad', { ID: id, Propiedad: prop.id, Servicio: tipo, Empresa: aqTxt_(b.empresa, 40), 'Número de cliente': "'" + num, Titular: aqTxt_(b.titular, 60),
      Paga: /propiet/i.test(String(b.paga)) ? 'Propietario' : /inmobil/i.test(String(b.paga)) ? 'Inmobiliaria' : 'Inquilino', Activo: true }, 'ID');
    return { ok: true, id };
  }
  if (accion === 'panel_aq_comprobante') {
    const p = asPagos_(ss).find(x => x.serv === String(b.id || '') && x.mes === String(b.mes || ''));
    if (!p || !p.comp) return { ok: false, error: 'No hay comprobante.' };
    const f = DriveApp.getFileById(p.comp), bl = f.getBlob();
    if (bl.getBytes().length > 4e6) return { ok: false, error: 'El archivo es muy pesado para mostrarlo acá.' };
    return { ok: true, tipo: bl.getContentType(), datos: 'data:' + bl.getContentType() + ';base64,' + Utilities.base64Encode(bl.getBytes()), monto: p.monto, fecha: p.fecha };
  }
  return null;
}
// Para la liquidación: cómo están las cuentas de las propiedades del dueño ese mes.
function asResumenDuenio_(ss, ids, mes) {
  return asEstado_(ss, ids, mes).map(s => ({ prop: s.prop, tipo: s.tipo, empresa: s.empresa, num: s.num, paga: s.paga, estado: s.estado, monto: s.monto, comp: s.comp }));
}
function asPreparar_(ss) {
  const hecho = [];
  if (!ss.getSheetByName('Servicios propiedad')) { tabla(ss, 'Servicios propiedad', 'Servicios de cada propiedad', 'AySA, luz, gas, ABL, expensas… con su número de cliente. Paga = quién lo paga (el inquilino sube el comprobante desde su portal).', [
    { n: 'ID', w: 130, muted: true }, { n: 'Propiedad', w: 90 }, { n: 'Servicio', w: 150, bold: true }, { n: 'Empresa', w: 130 }, { n: 'Número de cliente', w: 160, textoPlano: true },
    { n: 'Titular', w: 170 }, { n: 'Paga', w: 110 }, { n: 'Link', w: 200 }, { n: 'Activo', w: 70, check: true }], [], {}); hecho.push('Servicios propiedad'); }
  if (!ss.getSheetByName('Pagos de servicios')) { tabla(ss, 'Pagos de servicios', 'Pagos de servicios', 'Un estado por servicio y mes. Lo cargan el inquilino desde su portal (con comprobante) o el panel.', [
    { n: 'ID', w: 190, muted: true }, { n: 'Mes', w: 80, textoPlano: true }, { n: 'Servicio', w: 130 }, { n: 'Propiedad', w: 90 }, { n: 'Estado', w: 130, estados: { 'Pendiente': C.yellow, 'Pagado': C.green, 'Con deuda': C.red, 'No vino factura': C.grey } },
    { n: 'Monto', w: 110, precio: true }, { n: 'Comprobante', w: 200, muted: true }, { n: 'Fecha', w: 130, textoPlano: true }, { n: 'Origen', w: 90 }, { n: 'Notas', w: 260, wrap: true }], [], {}); hecho.push('Pagos de servicios'); }
  return hecho;
}
