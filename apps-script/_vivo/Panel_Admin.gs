// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Panel de administrador "Mis clientes" (prefijo ad). Archivo Panel_Admin.gs: tiene que quedar DESPUÉS de Extras.gs (EX_ACCIONES).
// Una sola vista para Facu (admin.html?k=ADMIN): todos los locales con plan, abono, estado,
// bot, links (página, panel, planilla, kit, QR, carpeta) y acciones rápidas.
//
// Acciones (entran por EX_ACCIONES, como Planes.gs; archivo nuevo al final, sin ganchos):
//   ad_lista    admin { k }                                    → { ok, locales, resumen, catalogo, pub }
//   ad_detalle  admin { k, slug }                              → { ok, panel, pagina, qr_mesas, nfc, carpeta, compartir }
//   ad_guardar  admin { k, slug, activo?, bot?, archivado?, notas?, cobro? } → { ok, local }
// Usa de otros archivos: nlLeer_, nlProp_, nlLinkLocal_, alAdmin_, alFirma_ (Alta.gs), plEscribir_, plLimpiar_,
// plCatalogo_, PL_PLANES, PL_SERVICIOS, plOrden_ (Planes.gs), AL_CRM_ID.
// ════════════════════════════════════════════════════════════════════════════

var AD_CACHES = ['tu_locales', 'nl_locales', 'bot_locales'];

function adSi_(v) { return /^(s[ií]|si|true|1)$/i.test(String(v || '').trim()); }
function adTxt_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, max || 300); }
function adEsDemo_(r) { return String(r.Origen || '') === 'Demo' || /\(demo\)/i.test(String(r.Nombre || '')) || /^PRUEBA/i.test(String(r.Origen || '')) || /fictici/i.test(String(r.Slug || '')); }

// Abono mensual de un local según su plan (sin pagos únicos).
function adAbono_(plan, servicios) {
  var o = plOrden_(plan); if (o < 0) return 0;
  var t = PL_PLANES[o].precio;
  PL_SERVICIOS.forEach(function (s) { if (s.agregado && !s.unico && (servicios || []).indexOf(s.k) >= 0) t += s.precio; });
  return t;
}

function adFila_(r, pub) {
  var lim = r.Plan ? plLimpiar_(r.Plan, r.Servicios) : null;
  var wa = String(r.WhatsApp_ID || '').trim(), demo = adEsDemo_(r);
  return {
    slug: String(r.Slug || ''), nombre: String(r.Nombre || ''), rubro: String(r.Rubro || ''), tipo: String(r.Tipo || r.Rubro || ''),
    alta: String(r.Alta || ''), origen: String(r.Origen || ''), demo: demo,
    activo: !/^no$/i.test(String(r.Activo || '').trim()),
    responsable: String(r.Responsable || ''), email: String(r.Email || ''), wa: String(r['WhatsApp encargado'] || ''),
    bot: adSi_(r.Bot_activo), bot_numero: wa ? (/^PRUEBA/i.test(wa) ? 'prueba' : 'real') : '', instagram: !!String(r.Instagram_ID || '').trim(),
    plan: lim ? lim.plan : '', servicios: lim ? lim.servicios : null, abono: lim ? adAbono_(lim.plan, lim.servicios) : 0,
    archivado: adSi_(r.Archivado),
    notas: String(r['Notas Nodelico'] || ''), cobro: String(r['Próximo cobro'] || ''),
    pagina: r.Slug ? nlLinkLocal_(pub, String(r.Slug)) : '',
    planilla: r.Planilla ? 'https://docs.google.com/spreadsheets/d/' + String(r.Planilla).trim() + '/edit' : ''
  };
}

function adLista_() {
  var lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), pub = nlProp_('PUB_URL');
  var locs = nlLeer_(lc, 'Locales').filter(function (r) { return r.Slug; }).map(function (r) { return adFila_(r, pub); }).reverse();
  var invs = nlLeer_(lc, 'Invitaciones');
  var res = { clientes: 0, activos: 0, pausados: 0, demos: 0, archivados: 0, sin_plan: 0, abono: 0, bot_real: 0, invitaciones_sin_usar: 0, por_plan: {} };
  locs.forEach(function (l) {
    if (l.archivado) { res.archivados++; return; }
    if (l.demo) { res.demos++; return; }
    res.clientes++;
    if (!l.activo) { res.pausados++; return; }
    res.activos++; res.abono += l.abono;
    if (!l.plan) res.sin_plan++; else res.por_plan[l.plan] = (res.por_plan[l.plan] || 0) + 1;
    if (l.bot && l.bot_numero === 'real') res.bot_real++;
  });
  invs.forEach(function (r) { if (r['Código'] && !r.Usada) res.invitaciones_sin_usar++; });
  return { ok: true, locales: locs, resumen: res, catalogo: plCatalogo_(), pub: pub };
}

// Lee claves de Configuración (Clave en A, Valor en C).
function adConfig_(ss, claves) {
  var out = {}, sh = ss.getSheetByName('Configuración'); if (!sh) return out;
  var n = sh.getLastRow(); if (n < 4) return out;
  sh.getRange(4, 1, n - 3, 3).getDisplayValues().forEach(function (f) { if (claves.indexOf(f[0]) >= 0) out[f[0]] = String(f[2] || '').trim(); });
  return out;
}

function adDetalle_(slug) {
  var lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  var r = nlLeer_(lc, 'Locales').filter(function (x) { return x.Slug === slug; })[0];
  if (!r) return { ok: false, error: 'No encontré ese local.' };
  var pub = nlProp_('PUB_URL'), base = nlProp_('PANEL_URL'), out = { ok: true, slug: slug };
  if (!r.Planilla) return out;
  var ss = SpreadsheetApp.openById(String(r.Planilla).trim());
  var c = adConfig_(ss, ['codigo_panel', 'codigo_salon', 'clases_codigo', 'codigo_nfc', 'mod_mesa']);
  var k = c.codigo_panel || c.codigo_salon || '';
  out.pagina = nlLinkLocal_(pub, slug, c.clases_codigo ? 'a=' + c.clases_codigo : '');
  if (k) out.panel = base + '?l=' + slug + '&k=' + k;
  if (k && c.codigo_salon && c.mod_mesa === 'Sí') out.qr_mesas = base + '?l=' + slug + '&k=' + k + '&vista=qr';
  if (c.codigo_nfc) out.nfc = nlLinkLocal_(pub, slug, 't=' + c.codigo_nfc);
  try { var p = DriveApp.getFileById(ss.getId()).getParents(); if (p.hasNext()) out.carpeta = p.next().getUrl(); } catch (e) { console.log('adDetalle_ carpeta: ' + e); }
  if (r.Email && typeof alFirma_ === 'function') out.compartir = nlProp_('API_URL') + '?alta=alta_compartir&s=' + encodeURIComponent(slug) + '&f=' + alFirma_('share:' + slug);
  return out;
}

function adGuardar_(b) {
  var slug = String(b.slug || '');
  var lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  var r = nlLeer_(lc, 'Locales').filter(function (x) { return x.Slug === slug; })[0];
  if (!r) return { ok: false, error: 'No encontré ese local.' };
  var d = {};
  if (b.activo !== undefined) d.Activo = b.activo ? 'Sí' : 'No';
  if (b.bot !== undefined) d.Bot_activo = b.bot ? 'Sí' : 'No';
  // Eliminar = archivar: se pausa (página, panel y bot dejan de andar) y se oculta de la lista.
  // No borra la planilla ni la carpeta: se puede recuperar desde el filtro Eliminados.
  if (b.archivado !== undefined) {
    d.Archivado = b.archivado ? 'Sí' : '';
    if (b.archivado) { d.Activo = 'No'; d.Bot_activo = 'No'; }
  }
  if (b.notas !== undefined) d['Notas Nodelico'] = adTxt_(b.notas, 500);
  if (b.cobro !== undefined) {
    var cb = adTxt_(b.cobro, 10);
    if (cb && !/^\d{2}\/\d{2}\/\d{4}$/.test(cb)) return { ok: false, error: 'La fecha de cobro va como dd/mm/aaaa.' };
    d['Próximo cobro'] = cb;
  }
  if (!Object.keys(d).length) return { ok: false, error: 'No hay nada para guardar.' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { plEscribir_('Locales', 'Slug', slug, d); } finally { lock.releaseLock(); }
  try { CacheService.getScriptCache().removeAll(AD_CACHES.concat(['pl_' + slug])); } catch (e) {}
  if (d.Bot_activo && r.Planilla) try { adCrmBot_(String(r.Planilla).trim(), d.Bot_activo === 'Sí' ? 'Activo' : 'Pausado'); } catch (e) { console.log('adGuardar_ CRM: ' + e); }
  Object.keys(d).forEach(function (k) { r[k] = d[k]; });
  return { ok: true, local: adFila_(r, nlProp_('PUB_URL')) };
}

// CRM Clientes_Activos: Estado_Bot (busca la fila por el link de la planilla).
function adCrmBot_(planillaId, estado) {
  var sh = SpreadsheetApp.openById(AL_CRM_ID).getSheetByName('Clientes_Activos'); if (!sh) return;
  var v = sh.getDataRange().getDisplayValues(), h = v[0], cL = h.indexOf('Link_Sheet_Cliente'), cE = h.indexOf('Estado_Bot');
  if (cL < 0 || cE < 0) return;
  for (var i = v.length - 1; i > 0; i--) if (v[i][cL].indexOf(planillaId) >= 0) { sh.getRange(i + 1, cE + 1).setValue(estado); return; }
}

function adManejar_(acc, b) {
  b = b || {};
  alAdmin_(b.k);
  if (acc === 'ad_lista') return adLista_();
  if (!/^[a-z0-9-]{2,60}$/.test(String(b.slug || ''))) return { ok: false, error: 'Falta el local.' };
  if (acc === 'ad_detalle') return adDetalle_(String(b.slug));
  if (acc === 'ad_guardar') return adGuardar_(b);
  return { ok: false, error: 'Acción desconocida' };
}

if (typeof EX_ACCIONES !== 'undefined') ['ad_lista', 'ad_detalle', 'ad_guardar'].forEach(function (a) {
  EX_ACCIONES[a] = function (b) { return adManejar_(a, b); };
});

// Prueba desde el editor (solo lee): resumen y links de la demo La Esquina, con los códigos tapados.
function probarPanelAdmin() {
  var o = adLista_();
  Logger.log(o.locales.length + ' locales · ' + JSON.stringify(o.resumen));
  o.locales.slice(0, 40).forEach(function (l) { Logger.log([l.slug, l.demo ? 'demo' : 'cliente', l.activo ? 'activo' : 'pausado', l.plan || 'sin plan', 'bot ' + (l.bot_numero || '-')].join(' · ')); });
  Logger.log(JSON.stringify(adDetalle_('la-esquina')).replace(/([?&](k|f|t)=)[^&"]+/g, '$1***'));
}
