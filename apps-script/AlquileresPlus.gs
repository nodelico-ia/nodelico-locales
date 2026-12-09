// ─────────────────────────────────────────────────────────────
// Alquileres, extras (9/12/2026). Prefijo ap. Se apoya en Alquileres.gs (aq*, as*).
//  1. Portal del propietario: link propio por dueño (?vista=propietario#p=token) con sus propiedades, cobros, liquidación,
//     servicios, reclamos y actas. Solo lectura.
//  2. Cobro con Mercado Pago desde el portal del inquilino (usa la cuenta MP conectada del local, Cobros_MP.gs).
//  3. Ajuste por ICL o IPC calculado solo con la API pública del BCRA (variables 40 y 27).
//  4. Importar propiedades, propietarios, inquilinos y contratos desde un Excel o CSV.
//  5. Acta de entrega y devolución con fotos por ambiente; el inquilino la ve y da conformidad desde su portal.
//  6. Avisos de fin de contrato: banner en portales y panel, WhatsApp de un toque, y mail automático 90 y 30 días antes.
//  7. Facturas de servicios por mail: se leen del Gmail de Nodelico (facturas@nodelico.com), se cruzan por número de cliente
//     y, si hay clave de Gemini, la IA lee el PDF (total, vencimiento, deuda anterior) y revisa los comprobantes del inquilino.
// ─────────────────────────────────────────────────────────────
const AP_BCRA = 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/';
const AP_ICL = 40, AP_IPC = 27;
const AP_ACTA_COLS = ['ID', 'Fecha', 'Tipo', 'Contrato', 'Propiedad', 'Inquilino', 'Ambientes', 'Medidores', 'Llaves', 'Observaciones', 'Estado', 'Conformidad', 'Notas'];
const AP_EST_AMB = ['Muy bueno', 'Bueno', 'Regular', 'Malo'];
const AP_REMITENTES = ['aysa.com.ar', 'edesur.com.ar', 'edenor.com', 'metrogas.com.ar', 'naturgy.com.ar', 'agip.gob.ar', 'arba.gov.ar', 'ecogas.com.ar', 'camuzzigas.com.ar', 'epec.com.ar', 'absa.com.ar', 'edelap.com.ar'];
function apMailFacturas_() { return nlProp_('AP_FACTURAS_MAIL') || 'facturas@nodelico.com'; }
function apNum_(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
function apHoy_() { return tuHoy_(); }
function apAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }

// ── Planilla: pestaña Actas y columnas nuevas (se arma sola la primera vez) ──
function apPreparar_(ss) {
  const hecho = [];
  if (!ss.getSheetByName('Actas')) {
    const prev = C.accent; C.accent = '#1F5C4D';
    try { tabla(ss, 'Actas', 'Actas de entrega y devolución', 'Las arma el panel (pestaña Actas). Las fotos quedan en Drive, en la carpeta privada "Actas de entrega" junto a la planilla.', [
      { n: 'ID', w: 130, muted: true }, { n: 'Fecha', w: 100, textoPlano: true }, { n: 'Tipo', w: 100, bold: true }, { n: 'Contrato', w: 90 }, { n: 'Propiedad', w: 200, bold: true }, { n: 'Inquilino', w: 160 },
      { n: 'Ambientes', w: 320, wrap: true }, { n: 'Medidores', w: 160 }, { n: 'Llaves', w: 120 }, { n: 'Observaciones', w: 260, wrap: true },
      { n: 'Estado', w: 130, estados: { 'Borrador': C.grey, 'Enviada': C.yellow, 'Conforme': C.green, 'Con observaciones': C.red } }, { n: 'Conformidad', w: 220, wrap: true }, { n: 'Notas', w: 220, wrap: true }], [], {}); }
    finally { C.accent = prev; }
    hecho.push('Actas');
  }
  const col = (n, cols) => { const sh = ss.getSheetByName(n); if (!sh) return; const h = sh.getRange(3, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    cols.forEach(c => { if (h.indexOf(c) < 0) { const k = sh.getLastColumn() + 1; if (sh.getMaxColumns() < k) sh.insertColumnAfter(sh.getMaxColumns()); sh.getRange(3, k).setValue(c).setFontWeight('bold'); h.push(c); hecho.push(n + ' › ' + c); } }); };
  col('Contratos', ['Aviso fin']);
  col('Pagos de servicios', ['Factura', 'Vence', 'Verificación']);
  return hecho;
}
function apPrepararUnaVez_(ss) {
  const k = 'ap_prep_' + ss.getId(), c = CacheService.getScriptCache();
  if (c.get(k)) return; apPreparar_(ss); c.put(k, '1', 6 * 3600);
}

// ── 3. Índices del BCRA (ICL diario, IPC mensual) ──
function apFetchJson_(url) {
  let r;
  try { r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }); }
  catch (e) { r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, validateHttpsCertificates: false }); } // API pública de solo lectura
  if (r.getResponseCode() >= 300) throw new Error('BCRA ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}
function apSerie_(id, desde, hasta) {
  const k = 'ap_bcra_' + id + '_' + desde + '_' + hasta, cache = CacheService.getScriptCache(), c = cache.get(k);
  if (c) return JSON.parse(c);
  const j = apFetchJson_(AP_BCRA + id + '?desde=' + desde + '&hasta=' + hasta + '&limit=3000');
  const res = j.results || [], det = res.length && res[0].detalle ? res[0].detalle : res;
  const out = det.map(x => ({ f: String(x.fecha || '').slice(0, 10), v: +x.valor })).filter(x => x.f && isFinite(x.v)).sort((a, b) => a.f < b.f ? -1 : 1);
  try { cache.put(k, JSON.stringify(out), 6 * 3600); } catch (e) {}
  return out;
}
function apValorAl_(S, iso) { let r = null; S.forEach(x => { if (x.f <= iso) r = x; }); return r; }
// Porcentaje de ajuste del período: ICL = cociente entre el índice de la fecha del ajuste y el del inicio del período (Ley 27.551);
// IPC = variación acumulada de los últimos N meses publicados antes del mes del ajuste.
function apIndice_(c, hoy) {
  hoy = hoy || apHoy_();
  if (!c || !c.prox) return { ok: false, error: 'Este contrato no tiene un próximo ajuste.' };
  const desde = c.ult || c.ini, hasta = c.prox;
  if (/icl/i.test(c.ajuste)) {
    const S = apSerie_(AP_ICL, aqSumarMeses_(desde, -1), hasta > hoy ? hoy : hasta);
    const a = apValorAl_(S, desde), b = apValorAl_(S, hasta);
    if (!a || !b) return { ok: false, error: 'El BCRA no devolvió el ICL de esas fechas.' };
    const pct = Math.round((b.v / a.v - 1) * 10000) / 100;
    return { ok: true, pct, provisorio: b.f < hasta, fuente: 'BCRA, Índice para Contratos de Locación', desde: a.f, hasta: b.f,
      detalle: 'ICL del ' + aqDdmm_(a.f) + ': ' + apNum_(a.v) + ' → ' + aqDdmm_(b.f) + ': ' + apNum_(b.v) + ' = ' + apNum_(pct) + '%.' };
  }
  if (/ipc/i.test(c.ajuste)) {
    const n = Math.max(1, c.cada || 12), mesAj = hasta.slice(0, 7), finIso = aqSumarMeses_(mesAj + '-01', -1);
    const S = apSerie_(AP_IPC, aqSumarMeses_(finIso, -(n + 4)), aqSumarMeses_(mesAj + '-01', 1)).filter(x => x.f.slice(0, 7) <= finIso.slice(0, 7));
    const L = S.slice(-n);
    if (L.length < n) return { ok: false, error: 'El BCRA no devolvió los meses de IPC que hacen falta.' };
    const pct = Math.round((L.reduce((p, x) => p * (1 + x.v / 100), 1) - 1) * 10000) / 100;
    return { ok: true, pct, provisorio: L[L.length - 1].f.slice(0, 7) < finIso.slice(0, 7), fuente: 'INDEC, IPC mensual publicado por el BCRA',
      detalle: 'IPC de ' + aqMesTxt_(L[0].f.slice(0, 7)) + ' a ' + aqMesTxt_(L[L.length - 1].f.slice(0, 7)) + ' (' + L.map(x => apNum_(x.v) + '%').join(' · ') + ') = ' + apNum_(pct) + '% acumulado.' };
  }
  return { ok: false, error: 'El ajuste de este contrato no es por ICL ni IPC.' };
}

// ── 2. Mercado Pago desde el portal del inquilino ──
function apMpOk_(D, slug) { return typeof mpConectado_ === 'function' && !!slug && mpConectado_(slug) && !/^no$/i.test(String(D.cfg.aq_mp || '').trim()); }
function apMpPend_(slug) { try { return JSON.parse(nlProp_('APMP_' + slug) || '{}') || {}; } catch (e) { return {}; } }
function apMpPendGuardar_(slug, o) {
  const k = Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, 40), n = {}; k.forEach(x => n[x] = o[x]);
  PropertiesService.getScriptProperties().setProperty('APMP_' + slug, JSON.stringify(n));
}
function apDebe_(cb, c, hoy) { const e = aqEstado_(cb, c, hoy); return Math.max(0, cb.total + (e.recargo || 0) - (/parcial/i.test(cb.estado) ? cb.pagado : 0)); }
function apMpLink_(ss, D, T, L, c, cobroId) {
  const slug = T.slug; if (!apMpOk_(D, slug)) return { ok: false, error: 'El pago con Mercado Pago no está activado.' };
  const hoy = apHoy_(), cb = aqCobros_(ss).find(x => x.id === String(cobroId || '') && x.con === c.id);
  if (!cb) return { ok: false, error: 'No encontramos ese pago.' };
  if (/pagado/i.test(cb.estado)) return { ok: false, error: 'Ese mes ya figura como pagado.' };
  const monto = apDebe_(cb, c, hoy); if (!monto) return { ok: false, error: 'No hay nada para pagar.' };
  const tok = mpToken_(slug); if (!tok) return { ok: false, error: 'Mercado Pago no está conectado.' };
  const api = String(L.api || nlProp_('API_URL') || ScriptApp.getService().getUrl()), base = L.pub ? nlLinkLocal_(L.pub, slug, '') : '';
  const pref = { items: [{ title: ('Alquiler ' + aqMesTxt_(cb.mes) + ' · ' + c.dir).slice(0, 120), quantity: 1, unit_price: monto, currency_id: 'ARS' }],
    external_reference: slug + '|aq|' + cb.id, notification_url: api + (api.indexOf('?') < 0 ? '?' : '&') + 'ml=mpc&l=' + encodeURIComponent(slug), binary_mode: true,
    statement_descriptor: String(D.cfg.nombre_local || '').normalize('NFD').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 22) || undefined,
    metadata: { nodelico: slug, cobro_alquiler: cb.id }, expires: true, expiration_date_from: mpFechaIso_(Date.now() - 6e4), expiration_date_to: mpFechaIso_(Date.now() + 3 * 864e5) };
  if (base) { const v = base.split('#')[0] + '#inquilino'; pref.back_urls = { success: v, pending: v, failure: v }; pref.auto_return = 'approved'; }
  const r = mpFetch_(tok, 'post', '/checkout/preferences', pref, 'aq-' + cb.id + '-' + monto + '-' + hoy);
  if (r.c >= 300) return { ok: false, error: 'Mercado Pago no armó el cobro. Probá de nuevo en un momento.' };
  const link = String((mpPrueba_(tok) && r.j.sandbox_init_point) || r.j.init_point || '');
  if (!link) return { ok: false, error: 'Mercado Pago no devolvió el link.' };
  const P = apMpPend_(slug); P[cb.id] = Date.now(); apMpPendGuardar_(slug, P);
  return { ok: true, link, monto };
}
// Revisa los cobros con link de MP abierto (al abrir el portal o el panel). Máximo uno por minuto por cobro.
function apMpRevisarPend_(ss, D, slug, conId) {
  if (!conId) apPrepararUnaVez_(ss);
  if (!slug || typeof mpConectado_ !== 'function' || !mpConectado_(slug)) return;
  const P = apMpPend_(slug), ids = Object.keys(P).filter(id => !conId || id.indexOf('A-' + conId + '-') === 0); if (!ids.length) return;
  const cache = CacheService.getScriptCache(), tok = mpToken_(slug); if (!tok) return;
  let cambio = false;
  ids.slice(0, 8).forEach(id => {
    if (Date.now() - P[id] > 20 * 864e5) { delete P[id]; cambio = true; return; }
    if (cache.get('apmp_' + slug + id)) return; cache.put('apmp_' + slug + id, '1', 60);
    const r = mpFetch_(tok, 'get', '/v1/payments/search?sort=date_created&criteria=desc&limit=5&external_reference=' + encodeURIComponent(slug + '|aq|' + id));
    const pago = ((r.j && r.j.results) || []).filter(p => p.status === 'approved')[0];
    if (pago) { apMpPago_(ss, slug, id, pago); delete P[id]; cambio = true; }
  });
  if (cambio) apMpPendGuardar_(slug, P);
}
// Pago aprobado: queda registrado como cualquier pago del panel (recibo correlativo), con medio Mercado Pago.
function apMpPago_(ss, slug, cobroId, pago) {
  if (!pago || pago.status !== 'approved') return { ok: true, estado: pago ? pago.status : '' };
  const cb = aqCobros_(ss).find(x => x.id === cobroId); if (!cb) return { ok: false, error: 'No encontré ese cobro.' };
  const marca = 'MP #' + pago.id; if (cb.notas.indexOf(marca) >= 0) return { ok: true, estado: 'Pagado' };
  const f = String(pago.date_approved || pago.date_created || '').slice(0, 10) || apHoy_();
  const r = aqPanel_('panel_aq_pago', { id: cb.id, monto: String(Math.round(+pago.transaction_amount || cb.total)), medio: 'Mercado Pago', fecha: f, nota: marca + ' (pagó desde el portal)' }, { slug }, ss, { cfg: {} }, {});
  try { const P = apMpPend_(slug); delete P[cobroId]; apMpPendGuardar_(slug, P); } catch (e) {}
  return { ok: true, estado: 'Pagado', recibo: r && r.recibo };
}

// ── 6. Fin de contrato ──
function apVencimientos_(ss, D, hoy) {
  hoy = hoy || apHoy_();
  const lim = aqSumarMeses_(hoy, 3), av = {};
  nlLeer_(ss, 'Contratos').forEach(r => { if (r.ID) av[String(r.ID).trim()] = String(r['Aviso fin'] || ''); });
  return aqContratos_(ss, D).filter(c => c.vigente && c.fin && c.fin >= hoy && c.fin <= lim)
    .map(c => ({ id: c.id, dir: c.dir, inq: c.inq, wa: c.wa, email: c.email, duenio: c.duenio, waD: c.waD, fin: aqDdmm_(c.fin), finIso: c.fin, dias: aqDias_(hoy, c.fin), avisos: av[c.id] || '' }))
    .sort((a, b) => a.dias - b.dias);
}
function apMarcarAviso_(ss, id, txt) {
  const r = nlLeer_(ss, 'Contratos').find(x => String(x.ID).trim() === id); if (!r) return;
  nlActualizar_(ss, 'Contratos', 'ID', { ID: id, 'Aviso fin': (r['Aviso fin'] ? String(r['Aviso fin']) + ' · ' : '') + txt }, false);
}
// Disparador diario (apInstalar): mails de fin de contrato a 90 y 30 días, y resumen a la administración.
function apDiario() {
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), pub = nlProp_('PUB_URL');
  nlLeer_(lc, 'Locales').filter(r => aqEs_(r.Tipo) && r.Planilla && !/^no$/i.test(String(r.Activo || ''))).forEach(r => {
    try {
      const ss = SpreadsheetApp.openById(r.Planilla), D = tuDatos_(ss); D.slug = r.Slug; apPreparar_(ss);
      if (/^no$/i.test(String(D.cfg.aq_avisos_mail || '').trim())) return;
      const link = nlLinkLocal_(pub, r.Slug, ''), nombre = String(D.cfg.nombre_local || ''), adm = String(D.cfg.aq_email || D.cfg.email_resumen || '').trim(), resumen = [];
      apVencimientos_(ss, D).forEach(v => {
        const tramo = v.dias <= 30 ? '30' : '90';
        if (v.avisos.indexOf('mail' + tramo) >= 0) return;
        if (v.email && /@/.test(v.email) && !/demo|ficticia|prueba/i.test(r.Slug)) {
          MailApp.sendEmail({ to: v.email, name: nombre, replyTo: adm || undefined, subject: 'Tu contrato de ' + v.dir + ' termina el ' + v.fin,
            body: 'Hola ' + v.inq.split(' ')[0] + ',\n\nTe escribimos de ' + nombre + ' para recordarte que el contrato de alquiler de ' + v.dir + ' termina el ' + v.fin + ' (en ' + v.dias + ' días).\n\n' +
              'Si querés renovarlo o coordinar la entrega, respondé este mail o escribinos por WhatsApp. También lo ves en tu portal: ' + link + '#inquilino\n\nSaludos,\n' + nombre });
        }
        apMarcarAviso_(ss, v.id, 'mail' + tramo + ' ' + aqDdmm_(apHoy_()));
        resumen.push('• ' + v.dir + ' (' + v.inq + ', dueño ' + (v.duenio || '—') + '): termina el ' + v.fin + ', en ' + v.dias + ' días.');
      });
      if (resumen.length && adm) MailApp.sendEmail({ to: adm, name: 'Nodelico', subject: nombre + ' · contratos que terminan pronto',
        body: 'Estos contratos terminan en los próximos ' + (resumen.length === 1 ? 'días' : 'meses') + ':\n\n' + resumen.join('\n') + '\n\nEn el panel (Contratos) tenés los botones para avisar por WhatsApp al dueño y al inquilino.' });
    } catch (e) { console.log('apDiario ' + r.Slug + ': ' + (e && e.stack || e)); }
  });
  try { apFacturasMail(); } catch (e) { console.log('apDiario facturas: ' + e); }
}
// Correr una vez desde el editor: crea los disparadores (diario 8 h y facturas cada 3 h).
function apInstalar() {
  const ya = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  if (ya.indexOf('apDiario') < 0) ScriptApp.newTrigger('apDiario').timeBased().everyDays(1).atHour(8).inTimezone(NL_TZ).create();
  if (ya.indexOf('apFacturasMail') < 0) ScriptApp.newTrigger('apFacturasMail').timeBased().everyHours(3).create();
  Logger.log('ok: ' + ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()).join(', '));
}

// ── 5. Actas ──
function apActas_(ss) {
  if (!ss.getSheetByName('Actas')) return [];
  return nlLeer_(ss, 'Actas').filter(r => r.ID).map(r => {
    let amb = [], med = {}; try { amb = JSON.parse(String(r.Ambientes || '[]')) || []; } catch (e) {} try { med = JSON.parse(String(r.Medidores || '{}')) || {}; } catch (e) {}
    return { id: String(r.ID), fecha: String(r.Fecha || ''), tipo: String(r.Tipo || 'Entrega'), con: String(r.Contrato || ''), prop: String(r.Propiedad || ''), inq: String(r.Inquilino || ''),
      amb: amb.map(a => ({ n: String(a.n || ''), e: String(a.e || ''), o: String(a.o || ''), f: (a.f || []).map(String) })), med, llaves: String(r.Llaves || ''), obs: String(r.Observaciones || ''),
      estado: String(r.Estado || '') || 'Borrador', conf: String(r.Conformidad || ''), notas: String(r.Notas || '') };
  });
}
function apAmbientesBase_(p) {
  const n = Math.max(1, tuNum_(p && p.amb) || 2), L = ['Entrada y living', 'Cocina', 'Baño'];
  if (/local|oficina/i.test(p && p.tipo || '')) return ['Salón', 'Baño', 'Depósito', 'Frente y vidriera'];
  for (let i = 1; i < n; i++) L.push(n === 2 ? 'Dormitorio' : 'Dormitorio ' + i);
  if (/casa|ph/i.test(p && p.tipo || '')) L.push('Patio o terraza');
  return L;
}
function apCarpeta_(ss, nombre) {
  const padre = DriveApp.getFileById(ss.getId()).getParents(), base = padre.hasNext() ? padre.next() : DriveApp.getRootFolder();
  const it = base.getFoldersByName(nombre); return it.hasNext() ? it.next() : base.createFolder(nombre);
}
function apFotoDeActa_(actas, fid) { return actas.find(a => a.amb.some(x => x.f.indexOf(fid) >= 0)) || null; }
function apFotoDatos_(fid) {
  const bl = DriveApp.getFileById(fid).getBlob(); if (bl.getBytes().length > 4e6) return { ok: false, error: 'La foto es muy pesada.' };
  return { ok: true, datos: 'data:' + bl.getContentType() + ';base64,' + Utilities.base64Encode(bl.getBytes()) };
}
function apActaPublica_(a) { return { id: a.id, fecha: a.fecha, tipo: a.tipo, prop: a.prop, inq: a.inq, amb: a.amb, med: a.med, llaves: a.llaves, obs: a.obs, estado: a.estado, conf: a.conf }; }

// ── Portal del inquilino: datos extra y acciones ──
function apInquilino_(ss, D, c) {
  const hoy = apHoy_(), out = { mp: apMpOk_(D, D.slug), actas: [], fin: null };
  try { out.actas = apActas_(ss).filter(a => a.con === c.id && a.estado !== 'Borrador').map(apActaPublica_); } catch (e) {}
  if (c.fin && c.fin >= hoy && c.fin <= aqSumarMeses_(hoy, 3)) out.fin = { fecha: aqDdmm_(c.fin), dias: aqDias_(hoy, c.fin) };
  return out;
}
function apPublico_(accion, b, T, ss, D, L, c) {
  if (accion === 'aq_mp') return apMpLink_(ss, D, T, L, c, b.id);
  if (/^aq_acta_/.test(accion)) {
    const a = apActas_(ss).find(x => x.id === String(b.acta || '') && x.con === c.id && x.estado !== 'Borrador');
    if (!a) return { ok: false, error: 'No encontramos esa acta.' };
    if (accion === 'aq_acta_foto') { const fid = String(b.fid || ''); if (!a.amb.some(x => x.f.indexOf(fid) >= 0)) return { ok: false, error: 'No encontramos esa foto.' }; return apFotoDatos_(fid); }
    if (accion === 'aq_acta_ok' || accion === 'aq_acta_obs') {
      const obs = aqTxt_(b.texto, 800);
      if (accion === 'aq_acta_obs' && obs.length < 5) return { ok: false, error: 'Contanos qué no coincide.' };
      nlActualizar_(ss, 'Actas', 'ID', { ID: a.id, Estado: accion === 'aq_acta_ok' ? 'Conforme' : 'Con observaciones',
        Conformidad: (accion === 'aq_acta_ok' ? 'Conforme' : 'Con observaciones') + ' · ' + c.inq + ' desde su portal (WhatsApp ' + c.wa + ') · ' + apAhora_() + (obs ? ' · ' + obs : '') }, false);
      try { nlAvisar_(L, 'acta', { id: a.id, propiedad: c.dir, estado: accion === 'aq_acta_ok' ? 'Conforme' : 'Con observaciones' }); } catch (e) {}
      return aqDatosInquilino_(ss, D, c);
    }
  }
  return null;
}

// ── 1. Portal del propietario ──
function apTkDuenio_(slug, d) { return tuCodigo_('aqp|' + slug + '|' + String(d).trim().toLowerCase()); }
function apLinkDuenio_(L, slug, d) {
  const base = L && L.pub ? nlLinkLocal_(L.pub, slug, '').split('#')[0] : '';
  if (!base) return '';
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'vista=propietario' + (/[?&]l=/.test(base) ? '' : '&l=' + encodeURIComponent(slug)) + '#p=' + apTkDuenio_(slug, d);
}
function apPropietario_(accion, b, T, ss, D, L) {
  D.slug = T.slug;
  const P = aqProps_(ss), duenios = {}; P.forEach(p => { if (p.duenio) duenios[p.duenio] = 1; });
  const tk = String(b.tk || ''), d = Object.keys(duenios).find(x => apTkDuenio_(T.slug, x) === tk);
  if (!d) { Utilities.sleep(500); return { ok: false, error: 'Este link no es válido o ya no está activo. Pedile uno nuevo a la administración.' }; }
  const props = P.filter(p => p.duenio === d), ids = props.map(p => p.id), C = aqContratos_(ss, D).filter(c => ids.indexOf(c.prop) >= 0), cids = C.map(c => c.id);
  if (accion === 'ap_foto') { const fid = String(b.fid || ''), a = apFotoDeActa_(apActas_(ss).filter(x => cids.indexOf(x.con) >= 0), fid); if (!a) return { ok: false, error: 'No encontramos esa foto.' }; return apFotoDatos_(fid); }
  if (accion !== 'ap_duenio') return { ok: false, error: 'Acción desconocida.' };
  const hoy = apHoy_(), mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : aqMes_(hoy);
  const cob = aqCobros_(ss).filter(x => cids.indexOf(x.con) >= 0), CM = {}; C.forEach(c => CM[c.id] = c);
  const liq = aqLiquidacion_(ss, D, mes, d, false);
  const hist = [];
  for (let i = 5; i >= 0; i--) {
    const m = aqMes_(aqSumarMeses_(mes + '-01', -i)), L2 = cob.filter(x => x.mes === m && /pagado|parcial/i.test(x.estado));
    const cobrado = L2.reduce((s, x) => s + (Math.min(x.pagado || x.total, x.alq + x.otros) || x.alq), 0), com = L2.reduce((s, x) => s + Math.round((Math.min(x.pagado || x.total, x.alq + x.otros) || x.alq) * CM[x.con].com / 100), 0);
    hist.push({ mes: m, mesTxt: aqMesTxt_(m), cobrado, neto: cobrado - com, liquidado: L2.length > 0 && L2.every(x => x.liq) });
  }
  const contratos = C.filter(c => c.vigente).map(c => {
    const cb = cob.find(x => x.con === c.id && x.mes === mes), e = cb ? aqEstado_(cb, c, hoy) : null;
    return { dir: c.dir, inq: c.inq, ini: aqDdmm_(c.ini), fin: aqDdmm_(c.fin), alq: c.alq, exp: c.exp, ajuste: c.ajuste, cada: c.cada, prox: aqDdmm_(c.prox),
      finDias: c.fin && c.fin >= hoy && c.fin <= aqSumarMeses_(hoy, 3) ? aqDias_(hoy, c.fin) : null,
      cobro: cb ? { est: e.est, total: cb.total, pagado: cb.pagado, fpago: aqDdmm_(cb.fpago), vence: aqDdmm_(cb.vence) } : null };
  });
  const rec = aqReclamos_(ss).filter(x => cids.indexOf(x.con) >= 0).slice(-20).reverse().map(x => ({ fecha: x.fecha, prop: x.prop, tema: x.tema, det: x.det.slice(0, 160), estado: x.estado, costo: x.costo, paga: x.paga }));
  const actas = apActas_(ss).filter(a => cids.indexOf(a.con) >= 0 && a.estado !== 'Borrador').map(apActaPublica_);
  return { ok: true, duenio: d, nombre: D.cfg.nombre_local || '', wa: tuWa_(D.cfg.whatsapp_local), mes, mesTxt: aqMesTxt_(mes), hoy: aqDdmm_(hoy),
    props: props.map(p => ({ dir: aqNombreProp_(p), zona: p.zona, tipo: p.tipo, estado: p.estado })), contratos, liq, hist, reclamos: rec, actas };
}

// ── 4. Importar desde Excel/CSV (el navegador lee el archivo y manda filas ya mapeadas) ──
function apSigId_(L, pref) { let n = 0; L.forEach(x => { const m = String(x).match(new RegExp('^' + pref + '(\\d+)$')); if (m) n = Math.max(n, +m[1]); }); return n; }
function apImportar_(ss, D, filas, probar) {
  if (!Array.isArray(filas) || !filas.length) return { ok: false, error: 'El archivo no tiene filas.' };
  if (filas.length > 500) return { ok: false, error: 'Máximo 500 filas por vez.' };
  const hoy = apHoy_(), P = aqProps_(ss), C = aqContratos_(ss, D), clave = (d, u) => (d + '|' + u).toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
  const PK = {}; P.forEach(p => PK[clave(p.dir, p.uni)] = p.id);
  let nP = apSigId_(P.map(p => p.id), 'P'), nC = apSigId_(C.map(c => c.id), 'C');
  const nuevasP = [], nuevosC = [], errores = [], saltadas = [];
  const fecha = v => { const s = String(v || '').trim(); if (!s) return ''; const iso = /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : aqIso_(s.replace(/-/g, '/')); const ok = /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !isNaN(Date.parse(iso + 'T12:00:00Z')) && new Date(iso + 'T12:00:00Z').toISOString().slice(0, 10) === iso; return ok ? iso : null; };
  const ajuste = v => { const s = String(v || ''); return /icl/i.test(s) ? 'ICL' : /ipc|inflac/i.test(s) ? 'IPC' : /casa/i.test(s) ? 'Casa Propia' : /fij|%/i.test(s) ? '% fijo' : s ? 'Sin ajuste' : ''; };
  filas.forEach((f, i) => {
    const n = i + 2, dir = aqTxt_(f.dir, 120), uni = aqTxt_(f.uni, 30);
    if (!dir) { if (Object.keys(f).some(k => String(f[k] || '').trim())) errores.push('Fila ' + n + ': falta la dirección.'); return; }
    const k = clave(dir, uni); let pid = PK[k];
    if (!pid) {
      pid = 'P' + ('0' + (++nP)).slice(-2); PK[k] = pid;
      nuevasP.push({ ID: pid, 'Dirección': dir, Unidad: uni, Zona: aqTxt_(f.zona, 60), Tipo: aqTxt_(f.tipo, 40) || 'Departamento', Ambientes: tuNum_(f.amb) || '', Propietario: aqTxt_(f.duenio, 80),
        'WhatsApp propietario': tuWa_(f.waD) ? "'" + tuWa_(f.waD) : '', Estado: aqTxt_(f.inq, 80) ? 'Alquilada' : 'Disponible', 'Alquiler pedido': aqTxt_(f.inq, 80) ? '' : (aqPlata_(f.alq) || ''), Expensas: aqPlata_(f.exp) || '', Publicar: false });
    }
    const inq = aqTxt_(f.inq, 80); if (!inq) return;
    if (C.concat(nuevosC.map(x => ({ prop: x.Propiedad, inq: x.Inquilino, vigente: true }))).some(c => c.prop === pid && c.inq.toLowerCase() === inq.toLowerCase())) { saltadas.push('Fila ' + n + ': ' + inq + ' ya tiene contrato en ' + dir + '.'); return; }
    const ini = fecha(f.ini), fin = fecha(f.fin), alq = aqPlata_(f.alq);
    if (ini === null || fin === null) { errores.push('Fila ' + n + ': no entendemos la fecha de inicio o fin (usá dd/mm/aaaa).'); return; }
    if (!alq) { errores.push('Fila ' + n + ': falta el monto del alquiler de ' + inq + '.'); return; }
    nuevosC.push({ ID: 'C' + ('0' + (++nC)).slice(-2), Propiedad: pid, Inquilino: inq, 'WhatsApp inquilino': tuWa_(f.wa) ? "'" + tuWa_(f.wa) : '', 'Email inquilino': aqTxt_(f.email, 80),
      Inicio: ini ? aqDdmm_(ini) : '', Fin: fin ? aqDdmm_(fin) : '', Alquiler: alq, Expensas: aqPlata_(f.exp) || '', Ajuste: ajuste(f.ajuste) || 'Sin ajuste', 'Cada (meses)': tuNum_(f.cada) || '',
      'Último ajuste': fecha(f.ult) ? aqDdmm_(fecha(f.ult)) : '', 'Día de pago': tuNum_(f.dia) || 10, 'Comisión %': f.com !== undefined && String(f.com).trim() !== '' ? aqPct_(f.com) : '',
      'Depósito': aqPlata_(f.dep) || '', Estado: fin && fin < hoy ? 'Finalizado' : 'Vigente', 'Código': aqCodigo_(), Notas: 'Importado ' + aqDdmm_(hoy) });
  });
  if (!probar) { nuevasP.forEach(p => nlAgregar_(ss, 'Propiedades', p, 'ID')); nuevosC.forEach(c => nlAgregar_(ss, 'Contratos', c, 'ID')); }
  return { ok: true, probar: !!probar, props: nuevasP.length, contratos: nuevosC.length, errores: errores.slice(0, 30), saltadas: saltadas.slice(0, 30),
    muestra: nuevosC.slice(0, 5).map(c => c.Inquilino + ' · ' + c.Propiedad + ' · ' + tuPlata_(c.Alquiler)) };
}

// ── Panel ──
function apPanel_(accion, b, T, ss, D, L) {
  D.slug = T.slug; const hoy = apHoy_();
  if (accion === 'panel_ap_indice') { const c = aqContratos_(ss, D).find(x => x.id === String(b.id || '')); try { return apIndice_(c, hoy); } catch (e) { return { ok: false, error: 'No pudimos consultar el BCRA (' + e.message + ').' }; } }
  if (accion === 'panel_ap_vencimientos') return { ok: true, lista: apVencimientos_(ss, D, hoy), pagina: L.pub ? nlLinkLocal_(L.pub, T.slug, '') : '' };
  if (accion === 'panel_ap_avisado') { const id = String(b.id || ''), a = /due/i.test(String(b.a)) ? 'wa dueño' : 'wa inquilino'; apPrepararUnaVez_(ss); apMarcarAviso_(ss, id, a + ' ' + aqDdmm_(hoy)); return { ok: true }; }
  if (accion === 'panel_ap_duenios') {
    const P = aqProps_(ss), C = aqContratos_(ss, D), M = {};
    P.forEach(p => { if (!p.duenio) return; const m = M[p.duenio] || (M[p.duenio] = { duenio: p.duenio, wa: p.waD, props: 0, alquiladas: 0 }); m.props++; if (!m.wa) m.wa = p.waD; if (C.some(c => c.prop === p.id && c.vigente)) m.alquiladas++; });
    return { ok: true, lista: Object.keys(M).sort().map(k => Object.assign(M[k], { link: apLinkDuenio_(L, T.slug, k) })) };
  }
  if (accion === 'panel_ap_importar') { apPrepararUnaVez_(ss); return apImportar_(ss, D, b.filas, !!b.probar); }
  if (/^panel_ap_acta/.test(accion) || accion === 'panel_ap_foto') return apPanelActas_(accion, b, T, ss, D, L);
  if (accion === 'panel_ap_facturas') return apPanelFacturas_(ss, D, String(b.mes || '') || aqMes_(hoy));
  if (accion === 'panel_ap_facturas_revisar') { try { const r = apFacturasMail(ss.getId()); return Object.assign({ ok: true }, r); } catch (e) { return { ok: false, error: /permiso|authoriz|gmail/i.test(String(e)) ? 'Falta habilitar la lectura del mail de facturas.' : String(e.message || e) }; } }
  return null;
}
function apPanelActas_(accion, b, T, ss, D, L) {
  apPrepararUnaVez_(ss);
  const A = apActas_(ss), a = A.find(x => x.id === String(b.id || ''));
  if (accion === 'panel_ap_actas') {
    const C = aqContratos_(ss, D).filter(c => c.vigente || A.some(x => x.con === c.id));
    return { ok: true, actas: A.slice().reverse().map(x => Object.assign(apActaPublica_(x), { con: x.con, fotos: x.amb.reduce((s, y) => s + y.f.length, 0) })), contratos: C.map(c => ({ id: c.id, dir: c.dir, inq: c.inq, wa: c.wa })),
      estados: AP_EST_AMB, pagina: L.pub ? nlLinkLocal_(L.pub, T.slug, '') : '' };
  }
  if (accion === 'panel_ap_acta_nueva') {
    const c = aqContratos_(ss, D).find(x => x.id === String(b.con || '')); if (!c) return { ok: false, error: 'Elegí el contrato.' };
    const p = aqProps_(ss).find(x => x.id === c.prop), tipo = /devol/i.test(String(b.tipo)) ? 'Devolución' : 'Entrega';
    const prev = A.filter(x => x.con === c.id && x.tipo === 'Entrega').slice(-1)[0];
    const amb = (tipo === 'Devolución' && prev ? prev.amb.map(x => x.n) : apAmbientesBase_(p)).map(n => ({ n, e: 'Bueno', o: '', f: [] }));
    const id = 'ACT-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss');
    nlAgregar_(ss, 'Actas', { ID: id, Fecha: aqDdmm_(apHoy_()), Tipo: tipo, Contrato: c.id, Propiedad: c.dir, Inquilino: c.inq, Ambientes: JSON.stringify(amb), Medidores: '{}', Llaves: '', Observaciones: '', Estado: 'Borrador' }, 'ID');
    return { ok: true, id };
  }
  if (accion === 'panel_ap_foto') { const fid = String(b.fid || ''); if (!apFotoDeActa_(A, fid)) return { ok: false, error: 'No encontramos esa foto.' }; return apFotoDatos_(fid); }
  if (!a) return { ok: false, error: 'No encontramos esa acta.' };
  if (accion === 'panel_ap_acta') return { ok: true, acta: Object.assign(apActaPublica_(a), { con: a.con, notas: a.notas }) };
  if (a.estado === 'Conforme' && accion !== 'panel_ap_acta_enviar') return { ok: false, error: 'El inquilino ya dio conformidad: el acta no se puede cambiar.' };
  if (accion === 'panel_ap_acta_guardar') {
    const viejo = {}; a.amb.forEach(x => x.f.forEach(f => viejo[f] = 1));
    const amb = (Array.isArray(b.amb) ? b.amb : []).slice(0, 30).map(x => ({ n: aqTxt_(x.n, 50) || 'Ambiente', e: AP_EST_AMB.indexOf(String(x.e)) >= 0 ? String(x.e) : 'Bueno', o: aqTxt_(x.o, 400),
      f: (Array.isArray(x.f) ? x.f : []).map(String).filter(f => viejo[f]).slice(0, 12) }));
    const med = {}; ['luz', 'gas', 'agua'].forEach(k => { if (b.med && b.med[k] !== undefined) med[k] = aqTxt_(b.med[k], 30); });
    nlActualizar_(ss, 'Actas', 'ID', { ID: a.id, Tipo: /devol/i.test(String(b.tipo || a.tipo)) ? 'Devolución' : 'Entrega', Ambientes: JSON.stringify(amb), Medidores: JSON.stringify(med), Llaves: aqTxt_(b.llaves, 120), Observaciones: aqTxt_(b.obs, 1000) }, false);
    return { ok: true };
  }
  if (accion === 'panel_ap_acta_foto') {
    const i = +b.i; if (!a.amb[i]) return { ok: false, error: 'Ambiente no válido.' };
    if (a.amb[i].f.length >= 12) return { ok: false, error: 'Máximo 12 fotos por ambiente.' };
    const m = String(b.archivo || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/); if (!m) return { ok: false, error: 'Tiene que ser una foto.' };
    if (m[2].length > 3e6) return { ok: false, error: 'La foto es muy pesada.' };
    const f = apCarpeta_(ss, 'Actas de entrega').createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), 'image/' + m[1], a.id + ' ' + a.amb[i].n.replace(/[^\wáéíóúñ ]/gi, '') + ' ' + (a.amb[i].f.length + 1) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])));
    a.amb[i].f.push(f.getId());
    nlActualizar_(ss, 'Actas', 'ID', { ID: a.id, Ambientes: JSON.stringify(a.amb) }, false);
    return { ok: true, fid: f.getId() };
  }
  if (accion === 'panel_ap_acta_quitar_foto') {
    const fid = String(b.fid || ''); a.amb.forEach(x => { x.f = x.f.filter(f => f !== fid); });
    nlActualizar_(ss, 'Actas', 'ID', { ID: a.id, Ambientes: JSON.stringify(a.amb) }, false);
    try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {}
    return { ok: true };
  }
  if (accion === 'panel_ap_acta_enviar') {
    if (a.estado === 'Borrador' || a.estado === 'Con observaciones') nlActualizar_(ss, 'Actas', 'ID', { ID: a.id, Estado: 'Enviada', Notas: (a.notas ? a.notas + ' · ' : '') + 'Enviada ' + apAhora_() }, false);
    return { ok: true };
  }
  return { ok: false, error: 'Acción desconocida.' };
}

// ── 7. Facturas de servicios por mail + IA ──
function apGeminiOk_() { return !!nlProp_('GEMINI_API_KEY'); }
function apGemini_(partes) {
  const key = nlProp_('GEMINI_API_KEY'); if (!key) return null;
  const modelo = nlProp_('GEMINI_MODEL') || 'gemini-flash-latest';
  const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent', { method: 'post', contentType: 'application/json',
    muteHttpExceptions: true, headers: { 'x-goog-api-key': key }, payload: JSON.stringify({ contents: [{ parts: partes }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
  if (r.getResponseCode() >= 300) { console.log('Gemini ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300)); return null; }
  try {
    const j = JSON.parse(r.getContentText()), t = ((j.candidates || [])[0] || {}).content.parts.map(p => p.text || '').join('');
    return JSON.parse(t.replace(/^\s*```(json)?/, '').replace(/```\s*$/, ''));
  } catch (e) { console.log('Gemini respuesta: ' + e); return null; }
}
function apDigitos_(s) { return String(s || '').replace(/\D/g, ''); }
function apNumPlata_(v) { if (typeof v === 'number') return Math.round(v); const s = String(v || '').replace(/[^\d.,-]/g, ''); if (!s) return 0; const n = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/[.,](?=\d{3}\b)/g, ''); return Math.round(+n) || 0; }
const AP_PROMPT_FACTURA = 'Es una factura o aviso de deuda de un servicio de Argentina (luz, gas, agua, ABL, impuesto inmobiliario, expensas, internet). Devolvé solo un JSON con estas claves: ' +
  'empresa, numero_cliente (el número de cliente, cuenta, suministro o partida tal como figura), titular, periodo, vencimiento (AAAA-MM-DD, el primer vencimiento), total (número, total a pagar), ' +
  'deuda_anterior (número; 0 si dice que no registra deuda o saldo anterior; null si no figura). Si no es una factura, devolvé {"es_factura": false}.';
const AP_PROMPT_COMPROBANTE = 'Es la foto o el PDF de un comprobante de pago de un servicio de Argentina. Devolvé solo un JSON con: es_comprobante (true/false), empresa, numero_cliente (si figura), ' +
  'monto (número), fecha (AAAA-MM-DD), aprobado (true si el pago figura como aprobado o realizado).';
// Datos de la factura sin IA: busca total, vencimiento y deuda anterior en el texto del mail.
function apFacturaTexto_(t) {
  const m = (re) => { const x = String(t).match(re); return x ? x[1] : ''; };
  const ven = m(/venc\w*[^\d]{0,30}(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i), total = m(/total(?:\s+a\s+pagar)?[^\d$]{0,25}\$?\s*([\d.]+,\d{2}|\d+)/i), deuda = m(/(?:deuda|saldo)\s+anterior[^\d$]{0,25}\$?\s*([\d.]+,\d{2}|\d+)/i);
  let vIso = ''; if (ven) { const p = ven.split(/[\/\-.]/); vIso = (p[2].length === 2 ? '20' + p[2] : p[2]) + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[0]).slice(-2); }
  return { vencimiento: vIso, total: apNumPlata_(total), deuda_anterior: deuda ? apNumPlata_(deuda) : (/no\s+registra\s+deuda|sin\s+deuda/i.test(t) ? 0 : null) };
}
// Índice número de cliente → servicio, de todas las administraciones (o de una sola planilla).
function apIndiceServicios_(soloId) {
  const out = [], lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlLeer_(lc, 'Locales').filter(r => aqEs_(r.Tipo) && r.Planilla && (!soloId || r.Planilla === soloId)).forEach(r => {
    try { const ss = SpreadsheetApp.openById(r.Planilla); asServicios_(ss).forEach(s => { const d = apDigitos_(s.num); if (d.length >= 6) out.push({ slug: r.Slug, ss, s, d }); }); } catch (e) { console.log('ap índice ' + r.Slug + ': ' + e); }
  });
  return out;
}
function apEtiqueta_(n) { return GmailApp.getUserLabelByName(n) || GmailApp.createLabel(n); }
// Disparador (cada 3 h) o botón del panel. Lee los mails de facturas de los últimos 40 días que no se procesaron.
function apFacturasMail(soloId) {
  const mail = apMailFacturas_(), hecho = apEtiqueta_('Nodelico/Facturas'), sin = apEtiqueta_('Nodelico/Facturas sin cruzar');
  const q = '{to:' + mail + ' deliveredto:' + mail + ' ' + AP_REMITENTES.map(x => 'from:' + x).join(' ') + '} newer_than:40d -label:nodelico-facturas -label:nodelico-facturas-sin-cruzar';
  const hilos = GmailApp.search(q, 0, 30); if (!hilos.length) return { leidas: 0, cruzadas: 0 };
  const IX = apIndiceServicios_(soloId); let leidas = 0, cruzadas = 0;
  hilos.forEach(h => {
    let alguna = false;
    h.getMessages().forEach(msg => {
      leidas++;
      const txt = msg.getSubject() + '\n' + msg.getPlainBody(), plano = apDigitos_(txt.replace(/[\s\-\/.]/g, '')), pdfs = msg.getAttachments().filter(a => /pdf/i.test(a.getContentType()) && a.getSize() < 8e6);
      let datos = null, hits = IX.filter(x => plano.indexOf(x.d) >= 0);
      if (apGeminiOk_() && pdfs.length) {
        datos = apGemini_([{ inline_data: { mime_type: 'application/pdf', data: Utilities.base64Encode(pdfs[0].getBytes()) } }, { text: AP_PROMPT_FACTURA }]);
        if (datos && datos.es_factura === false) datos = null;
        const d = datos && apDigitos_(datos.numero_cliente); if (d && d.length >= 5) { const h2 = IX.filter(x => x.d === d || x.d.indexOf(d) >= 0 || d.indexOf(x.d) >= 0); if (h2.length) hits = h2; }
      }
      if (!datos) datos = apFacturaTexto_(txt);
      hits.forEach(x => { apRegistrarFactura_(x.ss, x.s, datos, pdfs[0] || null, msg); cruzadas++; alguna = true; });
    });
    h.addLabel(alguna ? hecho : sin);
  });
  PropertiesService.getScriptProperties().setProperty('AP_FACTURAS_ULTIMA', apAhora_() + ' · ' + leidas + ' mails, ' + cruzadas + ' facturas cruzadas');
  return { leidas, cruzadas };
}
function apRegistrarFactura_(ss, s, datos, pdf, msg) {
  apPrepararUnaVez_(ss);
  const ven = /^\d{4}-\d{2}-\d{2}$/.test(String(datos.vencimiento || '')) ? String(datos.vencimiento) : '';
  const mes = ven ? aqMes_(ven) : aqMes_(apHoy_()), prev = aqMes_(aqSumarMeses_(mes + '-01', -1));
  const P = asPagos_(ss), act = P.find(p => p.serv === s.id && p.mes === mes), ant = P.find(p => p.serv === s.id && p.mes === prev);
  let fid = '';
  if (pdf) try { fid = apCarpeta_(ss, 'Facturas de servicios').createFile(pdf.copyBlob().setName(mes + ' ' + s.prop + ' ' + s.tipo.replace(/[^\wáéíóúñ ]/gi, '') + '.pdf')).getId(); } catch (e) { console.log('ap factura pdf: ' + e); }
  const total = apNumPlata_(datos.total), deuda = datos.deuda_anterior === null || datos.deuda_anterior === undefined || datos.deuda_anterior === '' ? null : apNumPlata_(datos.deuda_anterior);
  const nota = 'Factura por mail ' + Utilities.formatDate(msg.getDate(), NL_TZ, 'dd/MM') + (datos.periodo ? ' (' + aqTxt_(datos.periodo, 40) + ')' : '') + (total ? ': ' + tuPlata_(total) : '') + (deuda ? ' · informa deuda anterior ' + tuPlata_(deuda) : '');
  asGuardarPago_(ss, mes, s, { Estado: act && /pagado/i.test(act.estado) ? act.estado : 'Pendiente', Monto: total || (act ? act.monto : '') || '', Factura: fid || (act ? undefined : ''), Vence: ven ? aqDdmm_(ven) : '',
    Fecha: act ? act.fecha : apAhora_(), Origen: act ? act.origen : 'Mail', Notas: ((act && act.notas ? act.notas + ' · ' : '') + nota).slice(-480) });
  // La factura nueva dice si la anterior quedó paga.
  if (deuda !== null) {
    if (deuda > 0) {
      if (ant && /pagado/i.test(ant.estado) && ant.comp) asGuardarPago_(ss, prev, s, { Notas: ((ant.notas ? ant.notas + ' · ' : '') + 'Ojo: la factura siguiente informa deuda anterior de ' + tuPlata_(deuda) + '. Revisar el comprobante.').slice(-480) });
      else asGuardarPago_(ss, prev, s, { Estado: 'Con deuda', Monto: (ant && ant.monto) || deuda, Origen: 'Mail', Fecha: apAhora_(), Notas: ((ant && ant.notas ? ant.notas + ' · ' : '') + 'La factura siguiente informa deuda anterior de ' + tuPlata_(deuda) + '.').slice(-480) });
    } else if (!ant || !/pagado/i.test(ant.estado)) {
      asGuardarPago_(ss, prev, s, { Estado: 'Pagado', Monto: (ant && ant.monto) || '', Origen: 'Mail', Fecha: apAhora_(), Notas: ((ant && ant.notas ? ant.notas + ' · ' : '') + 'Pagado según la factura siguiente (sin deuda anterior).').slice(-480) });
    }
  }
}
// Revisión del comprobante que sube el inquilino (solo si hay clave de Gemini).
function apVerificarComprobante_(ss, mes, s, archivo, o) {
  if (!apGeminiOk_()) return;
  const m = String(archivo || '').match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/); if (!m) return;
  const r = apGemini_([{ inline_data: { mime_type: m[1], data: m[2] } }, { text: AP_PROMPT_COMPROBANTE }]); if (!r) return;
  const fact = asPagos_(ss).find(p => p.serv === s.id && p.mes === mes), esperado = fact && /factura por mail/i.test(fact.notas) ? fact.monto : 0;
  const monto = apNumPlata_(r.monto), dNum = apDigitos_(r.numero_cliente), dServ = apDigitos_(s.num), motivos = [];
  if (r.es_comprobante === false) motivos.push('no parece un comprobante de pago');
  if (r.aprobado === false) motivos.push('no figura como aprobado');
  if (dNum && dServ && dNum.indexOf(dServ) < 0 && dServ.indexOf(dNum) < 0) motivos.push('el número de cliente no coincide (' + r.numero_cliente + ')');
  if (esperado && monto && Math.abs(monto - esperado) > Math.max(50, esperado * 0.02)) motivos.push('el monto ' + tuPlata_(monto) + ' no coincide con la factura de ' + tuPlata_(esperado));
  const txt = motivos.length ? 'IA: revisar, ' + motivos.join('; ') : 'IA: comprobante OK' + (monto ? ' · ' + tuPlata_(monto) : '') + (r.fecha ? ' · ' + aqDdmm_(String(r.fecha).slice(0, 10)) : '');
  asGuardarPago_(ss, mes, s, { 'Verificación': txt, Monto: o.Monto || monto || '' });
}
function apPanelFacturas_(ss, D, mes) {
  apPrepararUnaVez_(ss);
  const P = {}; aqProps_(ss).forEach(p => P[p.id] = aqNombreProp_(p));
  const S = {}; asServicios_(ss).forEach(s => S[s.id] = s);
  const L = asPagos_(ss, mes).filter(p => S[p.serv]).map(p => ({ dir: P[p.prop] || p.prop, tipo: S[p.serv].tipo, empresa: S[p.serv].empresa, num: S[p.serv].num, estado: p.estado, monto: p.monto, notas: p.notas, origen: p.origen }));
  const ver = nlLeer_(ss, 'Pagos de servicios').filter(r => String(r.Mes).trim() === mes && String(r['Verificación'] || '')).map(r => ({ serv: String(r.Servicio), v: String(r['Verificación']) }));
  const cods = [];
  try {
    const adm = String(D.cfg.aq_email || D.cfg.email_resumen || '').trim().toLowerCase();
    if (adm) GmailApp.search('from:forwarding-noreply@google.com newer_than:7d', 0, 10).forEach(h => { const sj = h.getFirstMessageSubject(); const m = sj.match(/\(#(\d+)\)/); if (m && sj.toLowerCase().indexOf(adm) >= 0) cods.push(m[1]); });
  } catch (e) {}
  return { ok: true, mail: apMailFacturas_(), ia: apGeminiOk_(), ultima: nlProp_('AP_FACTURAS_ULTIMA') || '', lista: L, verificaciones: ver.map(x => ({ tipo: S[x.serv] ? S[x.serv].tipo : '', dir: S[x.serv] ? P[S[x.serv].prop] || '' : '', v: x.v })),
    codigos: cods, adm: String(D.cfg.aq_email || D.cfg.email_resumen || '') };
}

// ── HTML: piezas que se suman al panel y a la página ──
function apPanelExtra_(D, L) {
  return '<style>' + AP_CSS_PANEL + '</style><script>(' + apPanelJs_.toString() + ')();</script><script src="https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.mini.min.js" defer></script>';
}
function apPaginaExtra_(D, L) { return '<style>' + AP_CSS_PAGINA + '</style><script>(' + apPaginaJs_.toString() + ')();</script>'; }
const AP_CSS_PANEL = `.ap-fot{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.ap-fot .ft{width:74px;height:74px;border-radius:8px;background:#E7E9E6 center/cover;position:relative;border:1px solid var(--line)}
.ap-fot .ft button{position:absolute;right:2px;top:2px;background:rgba(0,0,0,.55);color:#fff;border-radius:99px;width:20px;height:20px;font-size:13px;line-height:20px}
.ap-fot label{width:74px;height:74px;border-radius:8px;border:1px dashed var(--line);display:grid;place-items:center;color:var(--mut);font-size:12px;text-align:center;cursor:pointer;background:#fff}
.ap-amb{border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:10px;background:#fff}.ap-amb .fila{display:flex;gap:8px}.ap-amb .fila input{flex:1}.ap-amb .fila select{width:130px}
.ap-amb textarea{margin-top:8px}.ap-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.ap-acta .in{max-width:620px}
.ap-map{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;font-size:13px;align-items:center}.ap-map select{padding:6px 8px;font-size:13px}
.ap-pre{font-size:12.5px;color:var(--mut);background:#F7F6F2;border-radius:10px;padding:10px 12px;margin:10px 0;max-height:160px;overflow:auto}
.ap-cod{font-size:28px;font-weight:700;letter-spacing:.08em}
@media print{body.imp-acta .wrap,body.imp-acta .bar{display:none!important}body.imp-acta .hoja{display:block!important;position:static;background:none}body.imp-acta .hoja .in{max-width:none;box-shadow:none}}`;
const AP_CSS_PAGINA = `.ap-ban{background:var(--warn2);color:#5E4200;border-radius:12px;padding:12px 14px;font-size:13.5px;margin:14px 0}
.ap-mp{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:#009EE3;color:#fff;border-radius:10px;padding:12px;font-weight:700;font-size:14.5px}
.ap-fotos{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.ap-fotos button{width:64px;height:64px;border-radius:8px;background:#E7E9E6 center/cover;border:1px solid var(--line);font-size:11px;color:var(--mut)}`;

// Corre en el navegador (panel). Suma pestañas Actas, Propietarios y Facturas, el aviso de fin de contrato e Importar.
function apPanelJs_() {
  var X = window.AQX; if (!X) return;
  var $ = function (s) { return document.querySelector(s); }, esc = X.esc, plata = X.plata, api = X.api, hoja = X.hoja, cerrar = X.cerrar;
  var tabs = $('#tabs'), wrap = $('.wrap');
  [['actas', 'Actas'], ['duenios', 'Propietarios'], ['facturas', 'Facturas']].forEach(function (t) {
    var b = document.createElement('button'); b.dataset.t = t[0]; b.textContent = t[1]; b.onclick = function () { X.ir(t[0]); }; tabs.appendChild(b);
    var s = document.createElement('section'); s.id = 'v-' + t[0]; s.hidden = true; wrap.appendChild(s);
  });
  var venc = null;
  function cargarVenc() { api({ accion: 'panel_ap_vencimientos' }).then(function (x) { if (x.ok) { venc = x; avisoVenc(); } }); }
  function avisoVenc() {
    var el = $('#avisos'); if (!el || !venc) return;
    var v = venc.lista.filter(function (x) { return !/wa dueño/.test(x.avisos) || !/wa inquilino/.test(x.avisos); });
    var old = $('#ap-venc'); if (old) old.remove();
    if (!v.length) return;
    var d = document.createElement('div'); d.className = 'aviso'; d.id = 'ap-venc';
    d.innerHTML = '<span>' + (v.length === 1 ? 'El contrato de ' + esc(v[0].dir) + ' termina en ' + v[0].dias + ' días.' : v.length + ' contratos terminan en los próximos 90 días.') + ' Avisá al dueño y al inquilino.</span><button class="btn chico">Avisar</button>';
    d.querySelector('button').onclick = hojaVenc; el.appendChild(d);
  }
  function hojaVenc() {
    var R = X.R();
    hoja('<h3>Contratos que terminan</h3><div class="sub">Tocá cada botón para mandar el aviso por WhatsApp. Queda anotado en el contrato.</div>' + venc.lista.map(function (v) {
      var tD = 'Hola ' + (v.duenio || '').split(' ')[0] + ', te escribo de ' + R.cfg.nombre + '. El contrato de ' + v.dir + ' con ' + v.inq + ' termina el ' + v.fin + ' (en ' + v.dias + ' días). ¿Querés renovarlo con el mismo inquilino, actualizar el precio o ponerlo en alquiler? Así nos organizamos.';
      var tI = 'Hola ' + v.inq.split(' ')[0] + ', te escribo de ' + R.cfg.nombre + '. Te recuerdo que el contrato de ' + v.dir + ' termina el ' + v.fin + ' (en ' + v.dias + ' días). ¿Te interesa renovarlo? Contanos así lo hablamos con el propietario.';
      return '<div class="it" style="display:block;border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:8px"><b>' + esc(v.dir) + '</b><div style="color:var(--mut);font-size:12.5px">' + esc(v.inq) + ' · termina ' + esc(v.fin) + ' · ' + v.dias + ' días' + (v.avisos ? ' · ' + esc(v.avisos) : '') + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' + (v.waD ? '<a class="btn chico sec" target="_blank" rel="noopener" data-av="' + esc(v.id) + '" data-a="dueño" href="' + X.wa(v.waD, tD) + '">Avisar al dueño</a>' : '<span class="tag">Sin WhatsApp del dueño</span>') +
        (v.wa ? '<a class="btn chico sec" target="_blank" rel="noopener" data-av="' + esc(v.id) + '" data-a="inquilino" href="' + X.wa(v.wa, tI) + '">Avisar al inquilino</a>' : '') + '</div></div>';
    }).join(''));
    document.querySelectorAll('[data-av]').forEach(function (a) { a.addEventListener('click', function () { a.classList.remove('sec'); a.textContent = 'Avisado ✓'; api({ accion: 'panel_ap_avisado', id: a.dataset.av, a: a.dataset.a }).then(cargarVenc); }); });
  }
  X.despues = function (tab) {
    avisoVenc();
    if (tab === 'props' && !$('#ap-imp')) {
      var g = $('#b-gasto'); if (!g) return;
      var b = document.createElement('button'); b.className = 'btn chico sec'; b.id = 'ap-imp'; b.textContent = 'Importar desde Excel'; b.style.marginRight = '8px'; b.onclick = importar; g.parentNode.insertBefore(b, g);
    }
  };
  // ── Importar ──
  var CAMPOS = [['dir', 'Dirección', /direcci|domicilio|calle/], ['uni', 'Unidad / piso', /unidad|piso|depto|dpto/], ['zona', 'Zona / barrio', /zona|barrio|localidad/], ['tipo', 'Tipo', /^tipo/],
    ['amb', 'Ambientes', /ambiente/], ['duenio', 'Propietario', /propietari|due[nñ]o|locador/], ['waD', 'WhatsApp propietario', /(tel|cel|whats).*(propiet|due[nñ]|locador)|(propiet|due[nñ]|locador).*(tel|cel|whats)/],
    ['inq', 'Inquilino', /inquilin|locatari/], ['wa', 'WhatsApp inquilino', /(tel|cel|whats)/], ['email', 'Email inquilino', /mail/], ['ini', 'Inicio', /inicio|desde|comienz/], ['fin', 'Fin', /fin|hasta|vencim/],
    ['alq', 'Alquiler', /alquiler|monto|precio|canon/], ['exp', 'Expensas', /expensa/], ['ajuste', 'Ajuste (ICL/IPC)', /ajuste|[ií]ndice|actualiz/], ['cada', 'Cada (meses)', /cada|frecuen|period/],
    ['ult', 'Último ajuste', /[uú]ltimo/], ['dia', 'Día de pago', /d[ií]a/], ['com', 'Comisión %', /comisi/], ['dep', 'Depósito', /dep[oó]sito|garant/]];
  function importar() {
    hoja('<h3>Importar desde Excel</h3><div class="sub">Subí un Excel o CSV con una fila por propiedad (y su contrato, si está alquilada). Antes de guardar te mostramos qué se va a cargar.</div>' +
      '<div class="campo"><input type="file" id="ap-f" accept=".xlsx,.xls,.csv,.ods"></div><a class="btn chico sec" id="ap-mod" href="#">Bajar planilla modelo</a><div id="ap-i"></div><div class="err" id="ap-e"></div>');
    $('#ap-mod').onclick = function (e) {
      e.preventDefault();
      var csv = CAMPOS.map(function (c) { return c[1]; }).join(';') + '\nAv. Ejemplo 123;3° B;Palermo;Departamento;2;Ana Dueña;1122334455;Juan Inquilino;1166778899;juan@mail.com;01/03/2026;28/02/2029;650000;90000;ICL;6;;10;5;650000\n';
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'modelo-alquileres.csv'; a.click();
    };
    $('#ap-f').onchange = function () {
      var f = this.files[0]; if (!f) return; $('#ap-e').textContent = '';
      if (!window.XLSX) { $('#ap-e').textContent = 'Todavía se está cargando el lector de Excel. Probá en unos segundos.'; return; }
      var r = new FileReader();
      r.onload = function () {
        try {
          var wb = XLSX.read(new Uint8Array(r.result), { type: 'array', cellDates: true }), sh = wb.Sheets[wb.SheetNames[0]];
          var filas = XLSX.utils.sheet_to_json(sh, { header: 1, raw: false, dateNF: 'dd/mm/yyyy', defval: '' }).filter(function (x) { return x.some(function (v) { return String(v).trim(); }); });
          if (filas.length < 2) { $('#ap-e').textContent = 'El archivo no tiene filas.'; return; }
          mapear(filas[0].map(String), filas.slice(1));
        } catch (e) { $('#ap-e').textContent = 'No pudimos leer el archivo. Guardalo como .xlsx o .csv y probá de nuevo.'; }
      };
      r.readAsArrayBuffer(f);
    };
  }
  function mapear(cab, filas) {
    var usado = {}, map = {};
    CAMPOS.forEach(function (c) { var i = -1; cab.forEach(function (h, j) { if (i < 0 && !usado[j] && c[2].test(h.toLowerCase())) i = j; }); if (i >= 0) { usado[i] = 1; map[c[0]] = i; } });
    $('#ap-i').innerHTML = '<div class="ap-pre">' + filas.length + ' filas. Revisá qué columna va en cada dato:</div><div class="ap-map">' + CAMPOS.map(function (c) {
      return '<span>' + esc(c[1]) + '</span><select data-c="' + c[0] + '"><option value="-1">—</option>' + cab.map(function (h, j) { return '<option value="' + j + '"' + (map[c[0]] === j ? ' selected' : '') + '>' + esc(h || 'Columna ' + (j + 1)) + '</option>'; }).join('') + '</select>';
    }).join('') + '</div><button class="btn full" style="margin-top:12px" id="ap-prob">Revisar</button><div id="ap-r"></div>';
    function armar() {
      var m = {}; document.querySelectorAll('[data-c]').forEach(function (s) { m[s.dataset.c] = +s.value; });
      return filas.map(function (f) { var o = {}; Object.keys(m).forEach(function (k) { if (m[k] >= 0) o[k] = String(f[m[k]] == null ? '' : f[m[k]]).trim(); }); return o; });
    }
    $('#ap-prob').onclick = function () {
      var b = this, F = armar(); b.disabled = true; $('#ap-e').textContent = '';
      api({ accion: 'panel_ap_importar', filas: F, probar: true }).then(function (x) {
        b.disabled = false; if (!x.ok) { $('#ap-e').textContent = x.error; return; }
        $('#ap-r').innerHTML = '<div class="ap-pre"><b>Se van a cargar ' + x.props + ' propiedades y ' + x.contratos + ' contratos.</b>' + (x.muestra.length ? '<br>' + x.muestra.map(esc).join('<br>') : '') +
          (x.saltadas.length ? '<br><br>Ya estaban: ' + x.saltadas.map(esc).join('<br>') : '') + (x.errores.length ? '<br><br><span style="color:var(--bad)">' + x.errores.map(esc).join('<br>') + '</span>' : '') + '</div>' +
          (x.props || x.contratos ? '<button class="btn full acc" id="ap-ok">Cargar ' + (x.props + x.contratos) + ' filas</button>' : '');
        if ($('#ap-ok')) $('#ap-ok').onclick = function () { var c = this; c.disabled = true; c.textContent = 'Cargando…';
          api({ accion: 'panel_ap_importar', filas: F }).then(function (y) { if (!y.ok) { c.disabled = false; $('#ap-e').textContent = y.error; return; }
            hoja('<h3>Listo</h3><div class="sub">Se cargaron ' + y.props + ' propiedades y ' + y.contratos + ' contratos. A cada inquilino le armamos su código para entrar al portal (lo ves en Contratos).</div><button class="btn full" data-cerrar>Ver</button>'); X.cargar(); }); };
      });
    };
  }
  // ── Propietarios ──
  X.tabs.duenios = function () {
    var el = $('#v-duenios'); el.innerHTML = '<div class="vacio">Cargando…</div>';
    api({ accion: 'panel_ap_duenios' }).then(function (x) {
      if (!x.ok) { el.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      var R = X.R();
      el.innerHTML = '<div class="st" style="margin-bottom:10px;color:var(--mut);font-size:14px">Cada propietario tiene su portal: ve sus propiedades, si el inquilino pagó, la liquidación, los servicios, los reclamos y las actas. Solo lectura.</div>' +
        '<div class="tabla"><div class="f prp h"><span>Propietario</span><span>Propiedades</span><span class="c3">Alquiladas</span><span class="c4"></span><span></span></div>' + (x.lista.length ? x.lista.map(function (d, i) {
          var t = 'Hola ' + d.duenio.split(' ')[0] + ', te paso tu portal de ' + R.cfg.nombre + '. Ahí ves tus propiedades, si el inquilino pagó, la liquidación del mes y los servicios: ' + d.link;
          return '<div class="f prp"><div><b>' + esc(d.duenio) + '</b></div><div>' + d.props + '</div><div class="c3">' + d.alquiladas + '</div><div class="c4"></div><div class="ac">' +
            (d.link ? '<a target="_blank" rel="noopener" href="' + esc(d.link) + '">Ver portal</a><button data-cp="' + i + '">Copiar link</button>' + (d.wa ? '<a class="pri" target="_blank" rel="noopener" href="' + X.wa(d.wa, t) + '">Mandar</a>' : '') : '') + '</div></div>';
        }).join('') : '<div class="vacio">Cargá el propietario en cada propiedad.</div>') + '</div>';
      el.querySelectorAll('[data-cp]').forEach(function (b) { b.onclick = function () { try { navigator.clipboard.writeText(x.lista[+b.dataset.cp].link); b.textContent = 'Copiado'; } catch (e) {} }; });
    });
  };
  // ── Facturas por mail ──
  X.tabs.facturas = function () {
    var el = $('#v-facturas'); el.innerHTML = '<div class="vacio">Cargando…</div>';
    api({ accion: 'panel_ap_facturas', mes: X.mes() }).then(function (x) {
      if (!x.ok) { el.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      var mail = x.lista.filter(function (s) { return /factura por mail/i.test(s.notas); });
      el.innerHTML = '<div class="liq"><div class="doc" style="padding:18px"><h3 style="font-size:22px">Cómo llegan las facturas</h3><div class="sub">Adherí cada servicio a la factura digital con este mail, o reenviá las facturas que te llegan:</div>' +
        '<div class="alias" style="display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px dashed var(--line);border-radius:10px;padding:10px 12px"><b style="font-size:13.5px;word-break:break-all">' + esc(x.mail) + '</b><button class="btn chico sec" id="ap-cm">Copiar</button></div>' +
        '<div class="sub" style="margin-top:12px">Cada factura se cruza por el número de cliente cargado en Servicios. La factura nueva dice si la anterior quedó paga (deuda anterior), así el mes anterior se marca solo.</div>' +
        '<div class="res"><div><span>Lectura con IA</span><b>' + (x.ia ? 'Activa' : 'Sin activar') + '</b></div><div><span>Última revisión</span><b style="text-align:right">' + esc(x.ultima || '—') + '</b></div></div>' +
        (x.codigos.length ? '<div class="aviso" style="display:block">Código para confirmar el reenvío de Gmail de ' + esc(x.adm) + ':<div class="ap-cod">' + x.codigos.map(esc).join(' · ') + '</div></div>' : '') +
        '<button class="btn full sec" id="ap-rev">Revisar el mail ahora</button><div class="err" id="ap-re"></div></div>' +
        '<div><div class="tabla">' + (mail.length ? mail.map(function (s) {
          return '<div class="f rcl"><div><b>' + esc(s.tipo) + (s.empresa ? ' · ' + esc(s.empresa) : '') + '</b><small>' + esc(s.dir) + ' · cliente ' + esc(s.num) + '</small></div><div>' + (s.monto ? plata(s.monto) : '') + '</div><div class="c3"><span class="tag ' + (s.estado === 'Pagado' ? 'ok' : s.estado === 'Con deuda' ? 'bad' : 'warn') + '">' + esc(s.estado) + '</span></div><div><small>' + esc(s.notas.split(' · ').slice(-1)[0]) + '</small></div></div>';
        }).join('') : '<div class="vacio">Todavía no llegaron facturas por mail de ' + esc(X.R().mesTxt) + '.</div>') + '</div>' +
        (x.verificaciones.length ? '<h4 style="margin:18px 0 8px;font-size:13px;color:var(--mut);text-transform:uppercase;letter-spacing:.08em">Comprobantes revisados con IA</h4><div class="tabla">' + x.verificaciones.map(function (v) {
          return '<div class="f rcl"><div><b>' + esc(v.tipo) + '</b><small>' + esc(v.dir) + '</small></div><div class="c3" style="grid-column:span 3">' + (/revisar/.test(v.v) ? '<span class="tag bad">Revisar</span> ' : '<span class="tag ok">OK</span> ') + '<small>' + esc(v.v) + '</small></div></div>';
        }).join('') + '</div>' : '') + '</div></div>';
      $('#ap-cm').onclick = function () { try { navigator.clipboard.writeText(x.mail); this.textContent = 'Copiado'; } catch (e) {} };
      $('#ap-rev').onclick = function () { var b = this; b.disabled = true; b.textContent = 'Revisando…';
        api({ accion: 'panel_ap_facturas_revisar' }).then(function (y) { b.disabled = false; b.textContent = 'Revisar el mail ahora'; if (!y.ok) { $('#ap-re').textContent = y.error; return; } X.tabs.facturas(); }); };
    });
  };
  // ── Actas ──
  var A = null;
  X.tabs.actas = function () {
    var el = $('#v-actas'); el.innerHTML = '<div class="vacio">Cargando…</div>';
    api({ accion: 'panel_ap_actas' }).then(function (x) {
      if (!x.ok) { el.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      A = x;
      el.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><div style="color:var(--mut);font-size:14px">Acta de entrega al empezar el contrato y de devolución al terminar, con fotos de cada ambiente.</div><button class="btn chico" id="ap-na">+ Nueva acta</button></div>' +
        '<div class="tabla"><div class="f rcl h"><span>Acta</span><span>Inquilino</span><span class="c3">Estado</span><span></span></div>' + (x.actas.length ? x.actas.map(function (a) {
          return '<div class="f rcl"><div><b>' + esc(a.tipo) + ' · ' + esc(a.prop) + '</b><small>' + esc(a.fecha) + ' · ' + a.amb.length + ' ambientes · ' + a.fotos + ' fotos</small></div><div>' + esc(a.inq) + '</div>' +
            '<div class="c3"><span class="tag ' + (a.estado === 'Conforme' ? 'ok' : a.estado === 'Con observaciones' ? 'bad' : a.estado === 'Enviada' ? 'warn' : '') + '">' + esc(a.estado) + '</span>' + (a.conf ? '<small>' + esc(a.conf.slice(0, 90)) + '</small>' : '') + '</div>' +
            '<div class="ac"><button class="pri" data-ac="' + esc(a.id) + '">' + (a.estado === 'Borrador' ? 'Completar' : 'Ver') + '</button></div></div>';
        }).join('') : '<div class="vacio">Todavía no hay actas.</div>') + '</div>';
      $('#ap-na').onclick = nuevaActa;
      el.querySelectorAll('[data-ac]').forEach(function (b) { b.onclick = function () { abrirActa(b.dataset.ac); }; });
    });
  };
  function nuevaActa() {
    hoja('<h3>Nueva acta</h3><div class="campo"><span>Contrato</span><select id="ap-c">' + A.contratos.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.dir + ' · ' + c.inq) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Tipo</span><select id="ap-t"><option>Entrega</option><option>Devolución</option></select><small>En la devolución se copian los ambientes del acta de entrega para comparar.</small></div><button class="btn full" id="ap-ok">Crear</button><div class="err" id="ap-e"></div>');
    $('#ap-ok').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_ap_acta_nueva', con: $('#ap-c').value, tipo: $('#ap-t').value }).then(function (x) { b.disabled = false; if (!x.ok) { $('#ap-e').textContent = x.error; return; } X.tabs.actas(); abrirActa(x.id); }); };
  }
  var fotoCache = {};
  function foto(fid, el) {
    if (fotoCache[fid]) { el.style.backgroundImage = 'url(' + fotoCache[fid] + ')'; return; }
    api({ accion: 'panel_ap_foto', fid: fid }).then(function (x) { if (x.ok) { fotoCache[fid] = x.datos; el.style.backgroundImage = 'url(' + x.datos + ')'; el.dataset.src = x.datos; } });
  }
  function achicar(f, cb) {
    if (!/^image\//.test(f.type)) return cb(null, 'Tiene que ser una foto.');
    var img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () { var k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); cb(c.toDataURL('image/jpeg', 0.7)); };
    img.onerror = function () { cb(null, 'No pudimos leer la foto.'); }; img.src = u;
  }
  function abrirActa(id) {
    hoja('<div class="vacio">Cargando…</div>'); $('#hoja').classList.add('ap-acta');
    api({ accion: 'panel_ap_acta', id: id }).then(function (x) { if (!x.ok) { $('#hoja-c').innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; } editar(x.acta); });
  }
  function editar(a) {
    var fija = a.estado === 'Conforme', R = X.R(), con = A.contratos.filter(function (c) { return c.id === a.con; })[0] || {};
    var h = '<h3>Acta de ' + esc(a.tipo.toLowerCase()) + '</h3><div class="sub">' + esc(a.prop) + ' · ' + esc(a.inq) + ' · ' + esc(a.fecha) + ' · <span class="tag">' + esc(a.estado) + '</span></div>' +
      (a.conf ? '<div class="aviso" style="display:block">' + esc(a.conf) + '</div>' : '') + '<div id="ap-ambs">' + a.amb.map(function (m, i) {
        return '<div class="ap-amb" data-i="' + i + '"><div class="fila"><input class="ap-n" value="' + esc(m.n) + '" maxlength="50"' + (fija ? ' disabled' : '') + '><select class="ap-e"' + (fija ? ' disabled' : '') + '>' + A.estados.map(function (e) { return '<option' + (e === m.e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select></div>' +
          '<textarea class="ap-o" rows="2" maxlength="400" placeholder="Detalle: paredes, pisos, aberturas, artefactos…"' + (fija ? ' disabled' : '') + '>' + esc(m.o) + '</textarea><div class="ap-fot">' + m.f.map(function (f) { return '<div class="ft" data-f="' + esc(f) + '">' + (fija ? '' : '<button data-q="' + esc(f) + '" aria-label="Quitar">×</button>') + '</div>'; }).join('') +
          (fija ? '' : '<label>+ Foto<input type="file" accept="image/*" multiple hidden data-up="' + i + '"></label>') + '</div></div>';
      }).join('') + '</div>' + (fija ? '' : '<button class="btn chico sec" id="ap-ma">+ Ambiente</button>') +
      '<h4 style="margin:16px 0 8px;font-size:13px">Medidores y llaves</h4><div class="ap-3"><input id="ap-luz" placeholder="Luz" value="' + esc(a.med.luz || '') + '"' + (fija ? ' disabled' : '') + '><input id="ap-gas" placeholder="Gas" value="' + esc(a.med.gas || '') + '"' + (fija ? ' disabled' : '') + '><input id="ap-agua" placeholder="Agua" value="' + esc(a.med.agua || '') + '"' + (fija ? ' disabled' : '') + '></div>' +
      '<div class="campo" style="margin-top:8px"><input id="ap-ll" placeholder="Llaves entregadas (ej.: 3 llaves y 1 control)" value="' + esc(a.llaves) + '"' + (fija ? ' disabled' : '') + '></div>' +
      '<div class="campo"><textarea id="ap-ob" rows="3" placeholder="Observaciones generales"' + (fija ? ' disabled' : '') + '>' + esc(a.obs) + '</textarea></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap" class="noimp">' + (fija ? '' : '<button class="btn" id="ap-g">Guardar</button><button class="btn acc" id="ap-env">Guardar y mandar al inquilino</button>') + '<button class="btn sec" id="ap-imp">Imprimir o PDF</button></div><div class="err" id="ap-e"></div>';
    $('#hoja-c').innerHTML = h;
    document.querySelectorAll('.ap-fot .ft').forEach(function (d) { foto(d.dataset.f, d); });
    function leerForm() {
      var amb = []; document.querySelectorAll('.ap-amb').forEach(function (d) {
        amb.push({ n: d.querySelector('.ap-n').value, e: d.querySelector('.ap-e').value, o: d.querySelector('.ap-o').value, f: [].map.call(d.querySelectorAll('.ft'), function (x) { return x.dataset.f; }) }); });
      return { accion: 'panel_ap_acta_guardar', id: a.id, amb: amb, med: { luz: $('#ap-luz').value, gas: $('#ap-gas').value, agua: $('#ap-agua').value }, llaves: $('#ap-ll').value, obs: $('#ap-ob').value };
    }
    function guardar(cb) { var d = leerForm(); api(d).then(function (x) { if (!x.ok) { $('#ap-e').textContent = x.error; return; } a.amb = d.amb; a.med = d.med; a.llaves = d.llaves; a.obs = d.obs; if (cb) cb(); }); }
    if (!fija) {
      $('#ap-g').onclick = function () { var b = this; b.disabled = true; guardar(function () { b.disabled = false; b.textContent = 'Guardado ✓'; setTimeout(function () { b.textContent = 'Guardar'; }, 1500); X.tabs.actas(); }); };
      $('#ap-env').onclick = function () { var b = this; b.disabled = true; guardar(function () { api({ accion: 'panel_ap_acta_enviar', id: a.id }).then(function () {
        var t = 'Hola ' + a.inq.split(' ')[0] + ', te escribo de ' + R.cfg.nombre + '. Te dejamos el acta de ' + a.tipo.toLowerCase() + ' de ' + a.prop + ' con las fotos de cada ambiente. Revisala y confirmala desde tu portal: ' + (A.pagina ? A.pagina.split('#')[0] + '#inquilino' : '') + ' (entrás con tu WhatsApp y el código del contrato).';
        hoja('<h3>Acta enviada</h3><div class="sub">El inquilino la ve en su portal y puede confirmarla o hacer observaciones.</div>' + (con.wa ? '<a class="btn full" target="_blank" rel="noopener" href="' + X.wa(con.wa, t) + '">Avisarle por WhatsApp</a>' : '') + '<button class="btn full sec" style="margin-top:8px" data-cerrar>Listo</button>');
        X.tabs.actas(); }); }); };
      $('#ap-ma').onclick = function () { a.amb.push({ n: 'Ambiente', e: 'Bueno', o: '', f: [] }); guardar(function () { editar(a); }); };
      document.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = '?'; return; }
        api({ accion: 'panel_ap_acta_quitar_foto', id: a.id, fid: b.dataset.q }).then(function () { a.amb.forEach(function (m) { m.f = m.f.filter(function (f) { return f !== b.dataset.q; }); }); b.parentNode.remove(); }); }; });
      document.querySelectorAll('[data-up]').forEach(function (inp) { inp.onchange = function () {
        var i = +inp.dataset.up, files = [].slice.call(inp.files), lab = inp.parentNode;
        guardar(function () {
          (function sig() { var f = files.shift(); if (!f) { lab.firstChild.textContent = '+ Foto'; return; } lab.firstChild.textContent = 'Subiendo…';
            achicar(f, function (d, e) { if (e) { $('#ap-e').textContent = e; return sig(); }
              api({ accion: 'panel_ap_acta_foto', id: a.id, i: i, archivo: d }).then(function (x) { if (!x.ok) { $('#ap-e').textContent = x.error; return sig(); }
                a.amb[i].f.push(x.fid); fotoCache[x.fid] = d; var t = document.createElement('div'); t.className = 'ft'; t.dataset.f = x.fid; t.style.backgroundImage = 'url(' + d + ')'; lab.parentNode.insertBefore(t, lab); sig(); }); }); })();
        });
      }; });
    }
    $('#ap-imp').onclick = function () {
      var w = '<div class="doc" style="border:0;padding:0"><h3>Acta de ' + esc(a.tipo.toLowerCase()) + '</h3><div class="sub">' + esc(R.cfg.nombre) + ' · ' + esc(a.prop) + ' · Inquilino: ' + esc(a.inq) + ' · ' + esc(a.fecha) + '</div>' +
        a.amb.map(function (m) { return '<div style="break-inside:avoid;margin-bottom:12px"><b>' + esc(m.n) + '</b> · ' + esc(m.e) + (m.o ? '<div style="font-size:13px">' + esc(m.o) + '</div>' : '') +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + m.f.map(function (f) { return fotoCache[f] ? '<img src="' + fotoCache[f] + '" style="width:150px;height:110px;object-fit:cover;border-radius:6px">' : ''; }).join('') + '</div></div>'; }).join('') +
        '<div class="res"><div><span>Medidores</span><b>Luz ' + esc(a.med.luz || '—') + ' · Gas ' + esc(a.med.gas || '—') + ' · Agua ' + esc(a.med.agua || '—') + '</b></div><div><span>Llaves</span><b>' + esc(a.llaves || '—') + '</b></div></div>' +
        (a.obs ? '<p style="font-size:13px">' + esc(a.obs) + '</p>' : '') + (a.conf ? '<p style="font-size:12.5px;color:var(--mut)">' + esc(a.conf) + '</p>' : '') +
        '<div style="display:flex;gap:40px;margin-top:50px;font-size:12px;color:var(--mut)"><div style="flex:1;border-top:1px solid #999;padding-top:6px">Firma administración</div><div style="flex:1;border-top:1px solid #999;padding-top:6px">Firma inquilino</div></div></div>';
      $('#hoja-c').innerHTML = w; document.body.classList.add('imp-acta'); setTimeout(function () { window.print(); document.body.classList.remove('imp-acta'); editar(a); }, 400);
    };
  }
  var oc = cerrar; X.cerrar = function () { $('#hoja').classList.remove('ap-acta'); oc(); };
  $('#hoja').addEventListener('click', function (e) { if (e.target.id === 'hoja' || e.target.hasAttribute('data-cerrar')) $('#hoja').classList.remove('ap-acta'); });
  cargarVenc();
}

// Corre en el navegador (portal del inquilino): botón de Mercado Pago, aviso de fin de contrato y actas.
function apPaginaJs_() {
  var I = window.AQI; if (!I) return;
  var esc = I.esc, plata = I.plata;
  I.despues = function (R, el) {
    var X = R.extra; if (!X) return;
    var pago = el.querySelector('.pago');
    if (X.fin) { var d = document.createElement('div'); d.className = 'ap-ban'; d.innerHTML = '<b>Tu contrato termina el ' + esc(X.fin.fecha) + '</b> (en ' + X.fin.dias + ' días). Si querés renovarlo, avisanos así lo hablamos con el propietario.'; el.insertBefore(d, el.children[2] || null); }
    var bt = el.querySelector('#i-pague');
    if (X.mp && bt && pago) {
      var mp = document.createElement('button'); mp.className = 'ap-mp'; mp.textContent = 'Pagar con Mercado Pago'; pago.parentNode.insertBefore(mp, pago.nextSibling);
      mp.onclick = function () { var S = I.S(); mp.disabled = true; mp.textContent = 'Abriendo Mercado Pago…';
        I.api({ accion: 'aq_mp', c: S.c, tk: S.tk, id: bt.dataset.id }).then(function (x) { if (!x.ok) { mp.disabled = false; mp.textContent = x.error; return; } location.href = x.link; })
          .catch(function () { mp.disabled = false; mp.textContent = 'No se pudo abrir. Probá de nuevo.'; }); };
    }
    if (X.actas && X.actas.length) {
      var b = document.createElement('div'); b.className = 'blk';
      b.innerHTML = '<h5>Actas de entrega</h5>' + X.actas.map(function (a, i) {
        return '<div class="it"><div class="d"><b>Acta de ' + esc(a.tipo.toLowerCase()) + '</b><small>' + esc(a.fecha) + ' · ' + a.amb.length + ' ambientes</small></div>' +
          (a.estado === 'Enviada' ? '<button class="btn chico acc" data-acta="' + i + '">Revisar y confirmar</button>' : '<button class="btn chico sec" data-acta="' + i + '"><span class="tag ' + (a.estado === 'Conforme' ? 'ok' : 'bad') + '">' + esc(a.estado) + '</span></button>') + '</div>';
      }).join('');
      var rec = el.querySelectorAll('.blk'); el.insertBefore(b, rec[rec.length - 2] || null);
      b.querySelectorAll('[data-acta]').forEach(function (x) { x.onclick = function () { acta(X.actas[+x.dataset.acta]); }; });
    }
  };
  function acta(a) {
    var S = I.S();
    I.hoja('<h3>Acta de ' + esc(a.tipo.toLowerCase()) + '</h3><div class="sub">' + esc(a.prop) + ' · ' + esc(a.fecha) + '</div>' + a.amb.map(function (m) {
      return '<div style="border-top:1px solid var(--line2);padding:10px 0"><b>' + esc(m.n) + '</b> <span class="tag">' + esc(m.e) + '</span>' + (m.o ? '<div style="font-size:13.5px;color:var(--ink2)">' + esc(m.o) + '</div>' : '') +
        (m.f.length ? '<div class="ap-fotos">' + m.f.map(function (f) { return '<button data-fo="' + esc(f) + '">Ver</button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('') + '<div class="res"><div><span>Medidores</span><b>Luz ' + esc(a.med.luz || '—') + ' · Gas ' + esc(a.med.gas || '—') + ' · Agua ' + esc(a.med.agua || '—') + '</b></div><div><span>Llaves</span><b>' + esc(a.llaves || '—') + '</b></div></div>' +
      (a.obs ? '<div class="st" style="font-size:13.5px">' + esc(a.obs) + '</div>' : '') +
      (a.estado === 'Enviada' ? '<button class="btn full acc" id="ac-ok">Estoy de acuerdo</button><div class="campo" style="margin-top:12px"><textarea id="ac-t" rows="3" maxlength="800" placeholder="Si algo no coincide, contanos qué"></textarea></div><button class="btn full sec" id="ac-obs">Mandar observaciones</button>' : '<div class="st" style="font-size:12.5px">' + esc(a.conf) + '</div>') +
      '<div class="err" id="ac-e"></div>');
    document.querySelectorAll('[data-fo]').forEach(function (b) { b.onclick = function () { if (b.dataset.src) return window.open(b.dataset.src); b.textContent = '…';
      I.api({ accion: 'aq_acta_foto', c: S.c, tk: S.tk, acta: a.id, fid: b.dataset.fo }).then(function (x) { if (!x.ok) { b.textContent = '×'; return; } b.dataset.src = x.datos; b.textContent = ''; b.style.backgroundImage = 'url(' + x.datos + ')'; }); }; b.click(); });
    function mandar(accion, txt) { I.api({ accion: accion, c: S.c, tk: S.tk, acta: a.id, texto: txt || '' }).then(function (x) { if (!x.ok) { document.querySelector('#ac-e').textContent = x.error; return; } I.cerrar(); I.pintar(x); }); }
    if (document.querySelector('#ac-ok')) { document.querySelector('#ac-ok').onclick = function () { this.disabled = true; mandar('aq_acta_ok'); }; document.querySelector('#ac-obs').onclick = function () { mandar('aq_acta_obs', document.querySelector('#ac-t').value); }; }
  }
}

// ── Página del portal del propietario ──
function apHtmlPropietario_(D, L) {
  const cfg = D.cfg, datos = { slug: L.slug, api: L.api, nombre: cfg.nombre_local || '', wa: tuWa_(cfg.whatsapp_local) };
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#17252B"><meta name="robots" content="noindex">
<title>${tuE_(cfg.nombre_local)} · Propietarios</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?${AQ_FUENTES}&display=swap" rel="stylesheet">
<style>${AQ_CSS}
header{background:var(--ink);color:#fff;padding:28px 18px 64px}header .in{max-width:980px;margin:0 auto}header .tipo{font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:#9FC2B6;font-weight:600}
header h1{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:clamp(30px,5.5vw,44px);line-height:1.05;margin-top:8px}header p{color:#B9C6C9;font-size:14px;margin-top:6px}
main{max-width:980px;margin:-42px auto 0;padding:0 18px 56px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:18px;margin-bottom:14px}
.card h2{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:24px;margin-bottom:10px}
.kp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px}.kp div{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:13px 15px}
.kp small{display:block;color:var(--mut);font-size:12px}.kp b{display:block;font-size:24px;font-weight:700;margin-top:2px}@media(max-width:640px){.kp{grid-template-columns:1fr 1fr}}
.mes{display:flex;align-items:center;gap:6px;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:4px;width:max-content;box-shadow:0 8px 24px rgba(15,25,30,.08);margin-bottom:14px}
.mes button{width:34px;height:34px;border-radius:9px;font-size:17px}.mes b{min-width:130px;text-align:center;font-family:Newsreader,Georgia,serif;font-weight:400;font-size:20px;text-transform:capitalize}
.it{display:flex;align-items:center;gap:12px;border-top:1px solid var(--line2);padding:11px 0}.it:first-of-type{border-top:0}.it .d{flex:1;min-width:0}.it .d b{display:block;font-size:14.5px}.it .d small{color:var(--mut);font-size:12.5px;display:block}
table{width:100%;border-collapse:collapse;font-size:13.5px}th{text-align:left;font-size:11.5px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--line);padding:6px 4px}
td{border-bottom:1px solid var(--line2);padding:8px 4px}.r{text-align:right}tr.tot td{font-weight:700;border:0;font-size:15px}
.barras{display:flex;align-items:flex-end;gap:8px;height:120px;margin-top:8px}.barras div{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:var(--mut)}
.barras i{display:block;width:100%;background:var(--acc);border-radius:6px 6px 2px 2px;min-height:2px}.barras div.on i{background:var(--ink)}
.ap-ban{background:var(--warn2);color:#5E4200;border-radius:12px;padding:12px 14px;font-size:13.5px;margin-bottom:14px}
.fotos{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.fotos button{width:64px;height:64px;border-radius:8px;background:#E7E9E6 center/cover;border:1px solid var(--line);font-size:11px;color:var(--mut)}
footer{text-align:center;font-size:11px;color:#9AA4A6;margin-top:30px}
@media print{header,.mes,.noimp{display:none!important}main{margin:0}.card{border:0;padding:0}}
</style></head><body>
<header><div class="in"><div class="tipo">Portal del propietario</div><h1 id="h-n">${tuE_(cfg.nombre_local)}</h1><p id="h-s">Tus propiedades, cobros y liquidaciones.</p></div></header>
<main id="m"><div class="card"><div class="vacio">Cargando…</div></div></main>
<div class="hoja" id="hoja"><div class="in"><button class="cerrar" aria-label="Cerrar" data-cerrar>×</button><div id="hoja-c"></div></div></div>
<script>var D=${tuJ_(datos)};(${apPropietarioJs_.toString()})();</script></body></html>`;
}
function apPropietarioJs_() {
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plata(n) { return (n < 0 ? '−' : '') + '$' + String(Math.abs(Math.round(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function api(b) { b.slug = D.slug; return fetch(D.api, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function hoja(h) { $('#hoja-c').innerHTML = h; $('#hoja').classList.add('on'); }
  $('#hoja').onclick = function (e) { if (e.target.id === 'hoja' || e.target.hasAttribute('data-cerrar')) $('#hoja').classList.remove('on'); };
  var m = String(location.hash).match(/p=([\w-]+)/), KEY = 'nl_ap_' + D.slug, tk = m ? m[1] : '';
  try { if (tk) localStorage.setItem(KEY, tk); else tk = localStorage.getItem(KEY) || ''; } catch (e) {}
  var mes = '', R = null;
  function tagE(e) { return '<span class="tag ' + (e === 'Pagado' ? 'ok' : e === 'Vencido' ? 'bad' : e === 'Informado' || e === 'Parcial' ? 'warn' : '') + '">' + esc(e === 'Informado' ? 'Avisó que pagó' : e) + '</span>'; }
  function moverMes(x, n) { var p = x.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); }
  function cargar() {
    if (!tk) { $('#m').innerHTML = '<div class="card"><div class="err">Este link no es válido. Pedile a la administración tu link del portal.</div></div>'; return; }
    api({ accion: 'ap_duenio', tk: tk, mes: mes }).then(function (x) { if (!x.ok) { $('#m').innerHTML = '<div class="card"><div class="err">' + esc(x.error) + '</div></div>'; return; } R = x; mes = x.mes; pintar(); })
      .catch(function () { $('#m').innerHTML = '<div class="card"><div class="err">No pudimos conectarnos. Probá de nuevo.</div></div>'; });
  }
  function pintar() {
    var x = R, Lq = x.liq || {}, T = Lq.tot || { cobrado: 0, com: 0, gastos: 0, neto: 0 };
    $('#h-n').textContent = 'Hola, ' + x.duenio.split(' ')[0]; $('#h-s').textContent = x.nombre + ' · ' + x.props.length + (x.props.length === 1 ? ' propiedad' : ' propiedades');
    var h = '<div class="mes noimp"><button id="m-a" aria-label="Mes anterior">‹</button><b>' + esc(x.mesTxt) + '</b><button id="m-s" aria-label="Mes siguiente">›</button></div>';
    x.contratos.filter(function (c) { return c.finDias !== null; }).forEach(function (c) { h += '<div class="ap-ban">El contrato de <b>' + esc(c.dir) + '</b> termina el ' + esc(c.fin) + ' (en ' + c.finDias + ' días). Hablemos si querés renovarlo o volver a alquilarla.</div>'; });
    var cobr = x.contratos.filter(function (c) { return c.cobro && c.cobro.est === 'Pagado'; }).length;
    h += '<div class="kp"><div><small>Te corresponde en ' + esc(x.mesTxt) + '</small><b>' + plata(T.neto) + '</b></div><div><small>Inquilinos que pagaron</small><b>' + cobr + ' de ' + x.contratos.length + '</b></div><div><small>Gastos del mes</small><b>' + plata(T.gastos) + '</b></div></div>';
    h += '<div class="card"><h2>Tus propiedades</h2>' + x.contratos.map(function (c) {
      return '<div class="it"><div class="d"><b>' + esc(c.dir) + '</b><small>' + esc(c.inq) + ' · ' + plata(c.alq) + ' por mes · contrato ' + esc(c.ini) + ' al ' + esc(c.fin) + (c.prox ? ' · próximo ajuste ' + esc(c.ajuste) + ' el ' + esc(c.prox) : '') + '</small></div>' +
        (c.cobro ? tagE(c.cobro.est) : '<span class="tag">Sin cobro</span>') + '</div>';
    }).join('') + x.props.filter(function (p) { return !x.contratos.some(function (c) { return c.dir === p.dir; }); }).map(function (p) {
      return '<div class="it"><div class="d"><b>' + esc(p.dir) + '</b><small>' + esc([p.tipo, p.zona].filter(Boolean).join(' · ')) + '</small></div><span class="tag">' + esc(p.estado) + '</span></div>';
    }).join('') + '</div>';
    h += '<div class="card"><h2 style="text-transform:none">Liquidación de ' + esc(x.mesTxt) + '</h2><table><tr><th>Propiedad</th><th class="r">Cobrado</th><th class="r">Comisión</th></tr>' + ((Lq.lineas || []).length ? Lq.lineas.map(function (l) {
      return '<tr><td>' + esc(l.prop) + '<div style="color:var(--mut);font-size:12px">' + esc(l.inq) + (l.fpago ? ' · pagó el ' + esc(l.fpago) : '') + '</div></td><td class="r">' + plata(l.cobrado) + '</td><td class="r">' + plata(l.com) + '</td></tr>'; }).join('') : '<tr><td colspan="3" style="color:var(--mut)">Todavía no hay cobros este mes.</td></tr>') + '</table>' +
      ((Lq.gastos || []).length ? '<table style="margin-top:10px"><tr><th>Gasto</th><th>Propiedad</th><th class="r">Monto</th></tr>' + Lq.gastos.map(function (g) { return '<tr><td>' + esc(g.concepto) + '</td><td>' + esc(g.prop) + '</td><td class="r">' + plata(g.monto) + '</td></tr>'; }).join('') + '</table>' : '') +
      '<table style="margin-top:10px"><tr><td>Total cobrado</td><td class="r">' + plata(T.cobrado) + '</td></tr><tr><td>Comisión</td><td class="r">− ' + plata(T.com) + '</td></tr>' + (T.gastos ? '<tr><td>Gastos</td><td class="r">− ' + plata(T.gastos) + '</td></tr>' : '') + '<tr class="tot"><td>Para vos</td><td class="r">' + plata(T.neto) + '</td></tr></table>' +
      ((Lq.lineas || []).length && Lq.lineas.every(function (l) { return l.liq; }) ? '<div style="margin-top:8px"><span class="tag ok">Liquidado</span></div>' : '') + '<button class="btn sec chico noimp" style="margin-top:12px" id="b-imp">Imprimir o PDF</button></div>';
    var mx = Math.max.apply(null, x.hist.map(function (y) { return y.neto; }).concat([1]));
    h += '<div class="card"><h2>Últimos 6 meses</h2><div class="barras">' + x.hist.map(function (y) { return '<div class="' + (y.mes === x.mes ? 'on' : '') + '" title="' + plata(y.neto) + '"><span>' + (y.neto ? plata(y.neto / 1000).replace('$', '$') + 'k' : '') + '</span><i style="height:' + Math.round(y.neto / mx * 80) + 'px"></i><span style="text-transform:capitalize">' + esc(y.mesTxt.split(' ')[0]) + '</span></div>'; }).join('') + '</div></div>';
    if ((Lq.servicios || []).length) h += '<div class="card"><h2>Servicios</h2>' + Lq.servicios.map(function (s) {
      return '<div class="it"><div class="d"><b>' + esc(s.tipo) + (s.empresa ? ' · ' + esc(s.empresa) : '') + '</b><small>' + esc(s.dir) + ' · cliente ' + esc(s.num) + ' · paga ' + esc(String(s.paga).toLowerCase()) + (s.monto ? ' · ' + plata(s.monto) : '') + '</small></div><span class="tag ' + (s.estado === 'Pagado' ? 'ok' : s.estado === 'Con deuda' ? 'bad' : s.estado === 'Pendiente' ? 'warn' : '') + '">' + esc(s.estado) + '</span></div>';
    }).join('') + '</div>';
    h += '<div class="card"><h2>Reclamos</h2>' + (x.reclamos.length ? x.reclamos.map(function (r) {
      return '<div class="it"><div class="d"><b>' + esc(r.tema) + ' · ' + esc(r.prop) + '</b><small>' + esc(r.fecha) + ' · ' + esc(r.det) + (r.costo ? ' · costo ' + plata(r.costo) + (r.paga ? ' (' + esc(r.paga.toLowerCase()) + ')' : '') : '') + '</small></div><span class="tag ' + (r.estado === 'Resuelto' ? 'ok' : r.estado === 'En curso' ? 'acc' : 'warn') + '">' + esc(r.estado) + '</span></div>';
    }).join('') : '<div class="vacio">Sin reclamos.</div>') + '</div>';
    if (x.actas.length) h += '<div class="card"><h2>Actas de entrega</h2>' + x.actas.map(function (a, i) {
      return '<div class="it"><div class="d"><b>' + esc(a.tipo) + ' · ' + esc(a.prop) + '</b><small>' + esc(a.fecha) + ' · ' + esc(a.inq) + '</small></div><button class="btn chico sec" data-a="' + i + '">Ver</button></div>'; }).join('') + '</div>';
    h += '<div class="card noimp" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span style="color:var(--mut);font-size:14px">¿Dudas sobre tu liquidación?</span>' + (x.wa ? '<a class="btn acc" target="_blank" rel="noopener" href="https://wa.me/' + x.wa + '?text=' + encodeURIComponent('Hola, soy ' + x.duenio + ', te escribo por la liquidación de ' + x.mesTxt + '.') + '">Escribir a la administración</a>' : '') + '</div><footer>Hecho con Nodelico</footer>';
    $('#m').innerHTML = h;
    $('#m-a').onclick = function () { mes = moverMes(mes, -1); cargar(); }; $('#m-s').onclick = function () { mes = moverMes(mes, 1); cargar(); };
    $('#b-imp').onclick = function () { window.print(); };
    document.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { acta(x.actas[+b.dataset.a]); }; });
  }
  function acta(a) {
    hoja('<h3>Acta de ' + esc(a.tipo.toLowerCase()) + '</h3><div class="sub">' + esc(a.prop) + ' · ' + esc(a.fecha) + ' · ' + esc(a.estado) + '</div>' + a.amb.map(function (m) {
      return '<div style="border-top:1px solid var(--line2);padding:10px 0"><b>' + esc(m.n) + '</b> <span class="tag">' + esc(m.e) + '</span>' + (m.o ? '<div style="font-size:13.5px">' + esc(m.o) + '</div>' : '') + (m.f.length ? '<div class="fotos">' + m.f.map(function (f) { return '<button data-fo="' + esc(f) + '">…</button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('') + (a.conf ? '<div style="font-size:12.5px;color:var(--mut);margin-top:8px">' + esc(a.conf) + '</div>' : ''));
    document.querySelectorAll('[data-fo]').forEach(function (b) { api({ accion: 'ap_foto', tk: tk, fid: b.dataset.fo }).then(function (x) { if (!x.ok) return; b.textContent = ''; b.style.backgroundImage = 'url(' + x.datos + ')'; b.onclick = function () { window.open(x.datos); }; }); });
  }
  cargar();
}
