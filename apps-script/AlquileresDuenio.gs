// ═══════════════════════════════════════════════════════════════════════════
// AlquileresDuenio.gs · Panel simple del PROPIETARIO (prefijo dn)
// ═══════════════════════════════════════════════════════════════════════════
// Cuando el local es un propietario (plan Propietario o aq_modo = Propietario, ver aqEsDuenio_):
//  1. El panel muestra solo Propiedades, Cobros, Contratos y Reclamos (las tarjetas de arriba quedan igual).
//  2. Cada propiedad se abre en una ficha con pestañas: Resumen, Contrato, Pagos, Servicios, Reclamos,
//     Gastos y Fotos y videos.
//  3. Fotos y videos de la entrega: al cargar el contrato se ofrece subirlos como evidencia del estado.
//     Quedan en Drive, en la carpeta privada "Fotos y videos de entrega" junto a la planilla (una
//     subcarpeta por propiedad), y en la pestaña "Fotos y videos" de la planilla con fecha y contrato.
//     Los videos suben por partes de 8 MB (subida reanudable de Drive) y se ven en el panel bajándolos por partes.
// Inmobiliarias (15/12): mismo panel completo de Alquileres.gs, y además cada propiedad abre esta ficha (desde Propiedades o
// Cartera) con pestañas extra Publicación e Interesados (datos de Inmobiliaria.gs, que ya carga el panel). Las propiedades
// solo en venta muestran Resumen, Publicación, Interesados y Fotos y videos. Sus pedidos van como panel_im_ficha /
// panel_im_ev_* (Inmobiliaria.gs › imManejar_ los pasa a dnPanel_), así no dependen de la copia del motor en el Worker.
// Ganchos (en Alquileres.gs): aqHtmlPanel_ (dnPanelExtra_), aqPanel_ (dnPanel_) y aqManejar_ (sin candado
// para panel_aq_ficha / panel_aq_ev_parte / panel_aq_ev_ver).

const DN_HOJA = 'Fotos y videos';
const DN_COLS = ['ID', 'Fecha', 'Contrato', 'Propiedad', 'Tipo', 'Nombre', 'Archivo', 'Tamaño', 'Miniatura', 'Notas', 'Quitado', 'Uso'];
// Uso: «Entrega» (evidencia privada del estado al entregarla) o «Publicación» (para mostrar la propiedad: se comparte con link y,
// en inmobiliarias, el video va a la ficha de la página si la propiedad no tenía otro).
const DN_CARPETA = 'Fotos y videos de entrega';
const DN_MAX_VIDEO = 300 * 1024 * 1024; // 300 MB por video
const DN_PARTE = 8 * 1024 * 1024;       // múltiplo de 256 KB, como pide Drive

// ── Planilla ──
function dnHoja_(ss) {
  let sh = ss.getSheetByName(DN_HOJA);
  if (sh) { const h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; if (h.indexOf('Uso') < 0) sh.getRange(3, sh.getLastColumn() + 1).setValue('Uso').setFontWeight('bold').setBackground('#17252B').setFontColor('#FFFFFF'); return sh; }
  sh = ss.insertSheet(DN_HOJA);
  sh.getRange(1, 1).setValue('Fotos y videos de la entrega').setFontSize(15).setFontWeight('bold');
  sh.getRange(2, 1).setValue('Las carga el panel (ficha de cada propiedad). Los archivos quedan en Drive, en la carpeta privada "' + DN_CARPETA + '" junto a esta planilla. No borres filas: sirven de evidencia.').setFontColor('#5A6569');
  sh.getRange(3, 1, 1, DN_COLS.length).setValues([DN_COLS]).setFontWeight('bold').setBackground('#17252B').setFontColor('#FFFFFF');
  sh.setFrozenRows(3);
  [130, 130, 90, 90, 70, 220, 130, 90, 80, 220, 110].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  return sh;
}
function dnEvidencias_(ss) {
  if (!ss.getSheetByName(DN_HOJA)) return [];
  return nlLeer_(ss, DN_HOJA).filter(r => r.ID && r.Archivo && !String(r.Quitado || '').trim()).map(r => ({ id: String(r.ID), fecha: String(r.Fecha || ''), con: String(r.Contrato || ''),
    prop: String(r.Propiedad || ''), tipo: /video/i.test(String(r.Tipo)) ? 'Video' : 'Foto', nombre: String(r.Nombre || ''), archivo: String(r.Archivo), tam: tuNum_(r['Tamaño']),
    mini: /^data:image\/jpeg;base64,/.test(String(r.Miniatura || '')) ? String(r.Miniatura) : '', notas: String(r.Notas || ''), uso: /publica/i.test(String(r.Uso || '')) ? 'Publicación' : 'Entrega' }));
}
function dnCarpeta_(ss, p) {
  const padre = DriveApp.getFileById(ss.getId()).getParents(), base = padre.hasNext() ? padre.next() : DriveApp.getRootFolder();
  const it = base.getFoldersByName(DN_CARPETA), dir = it.hasNext() ? it.next() : base.createFolder(DN_CARPETA);
  const nom = (p.id + ' ' + aqNombreProp_(p)).replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 80);
  const it2 = dir.getFoldersByName(nom); return it2.hasNext() ? it2.next() : dir.createFolder(nom);
}
function dnAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function dnRegistrar_(ss, o) {
  dnHoja_(ss);
  const id = 'EV-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + '-' + Utilities.getUuid().slice(0, 4);
  nlAgregar_(ss, DN_HOJA, { ID: id, Fecha: dnAhora_(), Contrato: o.con || '', Propiedad: o.prop, Tipo: o.tipo, Nombre: aqTxt_(o.nombre, 120), Archivo: o.archivo, 'Tamaño': o.tam || '',
    Miniatura: o.mini || '', Notas: aqTxt_(o.notas, 300), Uso: o.uso || 'Entrega' }, 'ID');
  return id;
}
// Contrato al que se asocia la evidencia: el vigente de la propiedad (o el último).
function dnContratoDe_(ss, D, propId) {
  const C = aqContratos_(ss, D).filter(c => c.prop === propId);
  return (C.filter(c => c.vigente).slice(-1)[0] || C.slice(-1)[0] || { id: '' }).id;
}
function dnUso_(v) { return /publica/i.test(String(v || '')) ? 'Publicación' : 'Entrega'; }
function dnLink_(id) { return 'https://drive.google.com/file/d/' + id + '/view'; }
// Archivo para mostrar la propiedad: cualquiera con el link lo puede ver (para mandarlo por WhatsApp o ponerlo en la página).
function dnPublicar_(ss, D, T, propId, fid, tipo) {
  try { DriveApp.getFileById(fid).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.log('dn publicar: ' + e); }
  if (tipo !== 'Video' || typeof imActivo_ !== 'function' || !imActivo_(ss, D, T.slug)) return;
  const r = nlLeer_(ss, 'Propiedades').find(x => String(x.ID).trim() === propId);
  if (r && !String(r['Video (link)'] || '').trim()) nlActualizar_(ss, 'Propiedades', 'ID', { ID: propId, 'Video (link)': dnLink_(fid) }, false);
}
function dnMini_(v) { const s = String(v || ''); return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 45000 ? s : ''; }

// ── Acciones del panel ──
function dnPanel_(accion, b, T, ss, D, L) {
  if (!aqEsDuenio_(D, T.slug) && !(typeof imActivo_ === 'function' && imActivo_(ss, D, T.slug))) return { ok: false, error: 'Esto es solo para propietarios e inmobiliarias.' };
  const P = aqProps_(ss), hoy = tuHoy_();
  if (accion === 'panel_aq_ficha') {
    const p = P.find(x => x.id === String(b.prop || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
    const mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : aqMes_(hoy), en60 = aqSumarMeses_(hoy, 2);
    const C = aqContratos_(ss, D).filter(c => c.prop === p.id).sort((a, x) => (x.vigente - a.vigente) || (x.ini > a.ini ? 1 : -1)), CM = {}, cids = C.map(c => c.id);
    C.forEach(c => CM[c.id] = c);
    const cob = aqCobros_(ss).filter(x => cids.indexOf(x.con) >= 0).sort((a, x) => x.mes > a.mes ? 1 : -1).slice(0, 36).map(x => { const c = CM[x.con], e = aqEstado_(x, c, hoy);
      return { id: x.id, mes: x.mes, mesTxt: aqMesTxt_(x.mes), con: x.con, prop: x.prop, inq: x.inq, wa: c ? c.wa : '', alq: x.alq, exp: x.exp, otros: x.otros, total: x.total, vence: aqDdmm_(x.vence),
        est: e.est, dias: e.dias || 0, recargo: e.recargo, pagado: x.pagado, fpago: aqDdmm_(x.fpago), medio: x.medio, recibo: x.recibo, notas: x.notas }; });
    const deuda = cob.filter(x => x.est !== 'Pagado' && x.mes <= aqMes_(hoy)).reduce((s, x) => s + x.total + (x.recargo || 0) - (x.est === 'Parcial' ? x.pagado || 0 : 0), 0);
    const nom = aqNombreProp_(p);
    const rec = aqReclamos_(ss).filter(r => cids.indexOf(r.con) >= 0 || r.prop === nom).reverse().slice(0, 60)
      .map(x => ({ id: x.id, fecha: x.fecha, prop: x.prop, inq: x.inq, wa: x.wa, tema: x.tema, urg: x.urg, det: x.det, estado: x.estado, cargo: x.cargo, costo: x.costo, paga: x.paga }));
    const gas = aqGastos_(ss).filter(g => g.prop === p.id).reverse().slice(0, 60).map(g => ({ id: g.id, fecha: aqDdmm_(g.fecha), concepto: g.concepto, monto: g.monto, paga: g.paga }));
    const sv = asEstado_(ss, [p.id], mes);
    const vidPag = String((nlLeer_(ss, 'Propiedades').find(x => String(x.ID).trim() === p.id) || {})['Video (link)'] || '');
    const ev = dnEvidencias_(ss).filter(e => e.prop === p.id).reverse().map(e => ({ id: e.id, fecha: e.fecha, con: e.con, tipo: e.tipo, nombre: e.nombre, tam: e.tam, mini: e.mini, uso: e.uso,
      link: e.uso === 'Publicación' ? dnLink_(e.archivo) : '', enPagina: e.uso === 'Publicación' && vidPag.indexOf(e.archivo) >= 0 }));
    const con = C.map(c => ({ id: c.id, prop: c.prop, dir: c.dir, inq: c.inq, wa: c.wa, email: c.email, ini: aqDdmm_(c.ini), fin: aqDdmm_(c.fin), alq: c.alq, exp: c.exp, ajuste: c.ajuste, cada: c.cada,
      prox: aqDdmm_(c.prox), ajusteYa: !!(c.vigente && c.prox && c.prox <= aqSumarMeses_(hoy, 1)), vence: !!(c.vigente && c.fin && c.fin <= en60), vencido: !!(c.fin && c.fin < hoy),
      diasFin: c.fin ? aqDias_(hoy, c.fin) : 0, dia: c.dia, dep: c.dep, rec: c.rec, estado: c.estado, usu: c.usu, acceso: !!(c.usu && c.clave), notas: c.notas.slice(-600) }));
    return { ok: true, mes, mesTxt: aqMesTxt_(mes), prop: { id: p.id, dir: nom, zona: p.zona, tipo: p.tipo, amb: p.amb, estado: p.estado, pedido: p.pedido, exp: p.exp, desc: p.desc },
      contratos: con, cobros: cob, deuda, servicios: sv, tipos: AS_TIPOS, reclamos: rec, gastos: gas, ev, maxVideo: DN_MAX_VIDEO, parte: DN_PARTE };
  }
  if (accion === 'panel_aq_ev_foto') {
    const p = P.find(x => x.id === String(b.prop || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
    const m = String(b.archivo || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/); if (!m) return { ok: false, error: 'Tiene que ser una foto.' };
    if (m[2].length > 8e6) return { ok: false, error: 'La foto es muy pesada.' };
    const bytes = Utilities.base64Decode(m[2]), nombre = aqTxt_(b.nombre, 80).replace(/\.[a-z0-9]{2,4}$/i, '') || 'foto';
    const f = dnCarpeta_(ss, p).createFile(Utilities.newBlob(bytes, 'image/' + m[1], Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd HHmm') + ' ' + nombre.replace(/[\\/:*?"<>|]/g, ' ') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])));
    const uso = dnUso_(b.uso), id = dnRegistrar_(ss, { con: dnContratoDe_(ss, D, p.id), prop: p.id, tipo: 'Foto', nombre: f.getName(), archivo: f.getId(), tam: bytes.length, mini: dnMini_(b.mini), uso });
    if (uso === 'Publicación') dnPublicar_(ss, D, T, p.id, f.getId(), 'Foto');
    return { ok: true, id };
  }
  if (accion === 'panel_aq_ev_iniciar') {
    const p = P.find(x => x.id === String(b.prop || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
    const mime = String(b.mime || ''), size = Math.floor(+b.size || 0);
    if (!/^video\/[a-z0-9.+-]+$/i.test(mime)) return { ok: false, error: 'Tiene que ser un video.' };
    if (!(size > 0)) return { ok: false, error: 'El video está vacío.' };
    if (size > DN_MAX_VIDEO) return { ok: false, error: 'El video pesa más de ' + Math.round(DN_MAX_VIDEO / 1048576) + ' MB. Grabá videos más cortos (uno por ambiente).' };
    const nombre = (Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd HHmm') + ' ' + (aqTxt_(b.nombre, 80) || 'video')).replace(/[\\/:*?"<>|]/g, ' ');
    const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(size) },
      payload: JSON.stringify({ name: nombre, mimeType: mime, parents: [dnCarpeta_(ss, p).getId()] }) });
    const h = r.getAllHeaders(), url = h.Location || h.location;
    if (r.getResponseCode() >= 300 || !url) { console.log('dn iniciar: ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300)); return { ok: false, error: 'Drive no aceptó el video. Probá de nuevo en un rato.' }; }
    const up = Utilities.getUuid().replace(/-/g, '');
    CacheService.getScriptCache().put('dnup_' + up, JSON.stringify({ url, slug: T.slug, ss: ss.getId(), prop: p.id, con: dnContratoDe_(ss, D, p.id), nombre, mime, size, mini: dnMini_(b.mini), uso: dnUso_(b.uso) }), 21600);
    return { ok: true, up, parte: DN_PARTE };
  }
  if (accion === 'panel_aq_ev_parte') {
    const cache = CacheService.getScriptCache(), raw = cache.get('dnup_' + String(b.up || '').replace(/[^a-f0-9]/g, ''));
    if (!raw) return { ok: false, error: 'La subida venció. Volvé a elegir el video.' };
    const u = JSON.parse(raw); if (u.slug !== T.slug || u.ss !== ss.getId()) return { ok: false, error: 'La subida no es de este panel.' };
    const desde = Math.floor(+b.desde || 0), datos = String(b.datos || '');
    if (!/^[A-Za-z0-9+/=]+$/.test(datos)) return { ok: false, error: 'Parte del video dañada.' };
    const bytes = Utilities.base64Decode(datos), hasta = desde + bytes.length - 1;
    if (!bytes.length || hasta >= u.size || (hasta + 1 < u.size && bytes.length % 262144)) return { ok: false, error: 'Parte del video dañada.' };
    const r = UrlFetchApp.fetch(u.url, { method: 'put', contentType: u.mime, payload: bytes, muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'Content-Range': 'bytes ' + desde + '-' + hasta + '/' + u.size } });
    const code = r.getResponseCode();
    if (code === 308) { const rg = String(r.getAllHeaders().Range || r.getAllHeaders().range || ''), mm = rg.match(/-(\d+)$/); return { ok: true, sigue: true, recibido: mm ? +mm[1] + 1 : 0 }; }
    if (code === 200 || code === 201) {
      let fid = ''; try { fid = JSON.parse(r.getContentText()).id; } catch (e) {}
      if (!fid) return { ok: false, error: 'Drive no devolvió el video.' };
      cache.remove('dnup_' + b.up);
      const id = dnRegistrar_(ss, { con: u.con, prop: u.prop, tipo: 'Video', nombre: u.nombre, archivo: fid, tam: u.size, mini: u.mini, uso: dnUso_(u.uso) });
      if (dnUso_(u.uso) === 'Publicación') dnPublicar_(ss, D, T, u.prop, fid, 'Video');
      return { ok: true, fin: true, id };
    }
    console.log('dn parte: ' + code + ' ' + r.getContentText().slice(0, 300));
    return { ok: false, error: 'Se cortó la subida (' + code + '). Probá de nuevo.', reintentar: code >= 500 };
  }
  if (accion === 'panel_aq_ev_ver') {
    const e = dnEvidencias_(ss).find(x => x.id === String(b.id || '')); if (!e) return { ok: false, error: 'No encontramos ese archivo.' };
    if (e.tipo === 'Foto') {
      const bl = DriveApp.getFileById(e.archivo).getBlob(); if (bl.getBytes().length > 9e6) return { ok: false, error: 'La foto es muy pesada para verla acá.' };
      return { ok: true, tipo: bl.getContentType(), datos: Utilities.base64Encode(bl.getBytes()), total: bl.getBytes().length, desde: 0 };
    }
    const desde = Math.max(0, Math.floor(+b.desde || 0)), hasta = desde + DN_PARTE - 1;
    const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(e.archivo) + '?alt=media&supportsAllDrives=true', { muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + desde + '-' + hasta } });
    const code = r.getResponseCode(); if (code !== 206 && code !== 200) return { ok: false, error: 'No pudimos traer el video (' + code + ').' };
    const cr = String(r.getAllHeaders()['Content-Range'] || r.getAllHeaders()['content-range'] || ''), tot = cr.match(/\/(\d+)$/), bytes = r.getContent();
    return { ok: true, tipo: String(r.getAllHeaders()['Content-Type'] || r.getAllHeaders()['content-type'] || 'video/mp4').split(';')[0], datos: Utilities.base64Encode(bytes), desde, total: tot ? +tot[1] : bytes.length };
  }
  if (accion === 'panel_aq_ev_pagina') { // inmobiliaria: este video es el que se ve en la ficha de la página
    const e = dnEvidencias_(ss).find(x => x.id === String(b.id || '')); if (!e || e.tipo !== 'Video' || e.uso !== 'Publicación') return { ok: false, error: 'Elegí un video de la propiedad.' };
    nlActualizar_(ss, 'Propiedades', 'ID', { ID: e.prop, 'Video (link)': dnLink_(e.archivo) }, false); return { ok: true };
  }
  if (accion === 'panel_aq_ev_quitar') {
    const e = dnEvidencias_(ss).find(x => x.id === String(b.id || '')); if (!e) return { ok: false, error: 'No encontramos ese archivo.' };
    nlActualizar_(ss, DN_HOJA, 'ID', { ID: e.id, Quitado: dnAhora_() }, false);
    if (e.uso === 'Publicación') { const r = nlLeer_(ss, 'Propiedades').find(x => String(x.ID).trim() === e.prop); if (r && String(r['Video (link)'] || '').indexOf(e.archivo) >= 0) nlActualizar_(ss, 'Propiedades', 'ID', { ID: e.prop, 'Video (link)': '' }, false); }
    try { DriveApp.getFileById(e.archivo).setTrashed(true); } catch (x) { console.log('dn quitar: ' + x); } // queda 30 días en la papelera de Drive
    return { ok: true };
  }
  return null;
}

// ── Navegador ──
function dnPanelExtra_(D, L) { return '<style>' + DN_CSS + '</style><script>(' + dnPanelJs_.toString() + ')();</script>'; }
const DN_CSS = `.f.prp.abre{cursor:pointer}.f.prp.abre:hover{background:#FAF9F6}
.fi-cab{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.fi-volver{font-size:13.5px;font-weight:600;color:var(--ink2);border:1px solid var(--line);background:var(--paper);border-radius:9px;padding:7px 12px;margin-bottom:10px}
.fi-cab h2{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:30px;line-height:1.1;color:var(--ink)}.fi-cab .sub{color:var(--mut);font-size:13.5px;margin-top:4px}
.fi-cab .ac{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.fi-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin-bottom:14px;overflow-x:auto}
.fi-tabs button{padding:10px 14px;font-weight:600;font-size:14px;color:var(--mut);border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap}
.fi-tabs button.on{color:var(--ink);border-bottom-color:var(--ink)}
.fi-tabs button i{font-style:normal;font-size:11px;background:var(--bad);color:#fff;border-radius:99px;padding:1px 6px;margin-left:6px}
.fi-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}@media(max-width:820px){.fi-grid{grid-template-columns:1fr 1fr}}@media(max-width:520px){.fi-grid{grid-template-columns:1fr}}
.fi-c{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:14px 16px}.fi-c small{display:block;color:var(--mut);font-size:12px;font-weight:500}
.fi-c b{display:block;font-size:19px;font-weight:700;margin-top:2px;color:var(--ink)}.fi-c em{display:block;font-style:normal;font-size:12.5px;color:var(--ink2);margin-top:2px}
.fi-c.bad b{color:var(--bad)}.fi-c.ok b{color:var(--ok)}.fi-c a,.fi-c button.lk{display:inline-block;margin-top:8px;font-size:13px;font-weight:600;color:var(--acc);text-decoration:underline;text-underline-offset:2px}
.fi-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}.fi-bar p{color:var(--ink2);font-size:14px;max-width:640px}
.fi-dat{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:4px 16px}
.fi-dat div{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line2);font-size:14px}.fi-dat div:last-child{border:0}.fi-dat span{color:var(--mut)}.fi-dat b{text-align:right;color:var(--ink)}
.fi-pasos{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ev-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.ev{position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:#DCDAD3 center/cover;aspect-ratio:4/3;display:block;width:100%;text-align:left}
.ev .pie{position:absolute;left:0;right:0;bottom:0;padding:18px 9px 7px;background:linear-gradient(transparent,rgba(10,18,22,.82));color:#fff;font-size:11.5px;font-weight:600}
.ev .play{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:42px;height:42px;border-radius:99px;background:rgba(10,18,22,.72);color:#fff;display:grid;place-items:center;font-size:16px}
.ev.sin{display:grid;place-items:center;color:var(--ink2);font-size:13px;font-weight:600;background:#E7E5DF}
.ev-sube{border:1.5px dashed #9AA6A9;border-radius:14px;padding:18px;background:var(--paper);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.ev-sube b{display:block;font-size:15px;color:var(--ink)}.ev-sube small{display:block;color:var(--ink2);font-size:13px;margin-top:2px}
.ev-sube .bts{display:flex;gap:8px;flex-wrap:wrap}.ev-sube label{cursor:pointer}
.ev-prog{background:var(--acc2);color:var(--acc);border-radius:10px;padding:10px 12px;font-size:13.5px;font-weight:600;margin-bottom:12px}.ev-prog:empty{display:none}
.ev-barra{height:6px;border-radius:99px;background:#C9DCD4;margin-top:6px;overflow:hidden}.ev-barra i{display:block;height:100%;background:var(--acc);width:0}
.ev-ver img,.ev-ver video{display:block;width:100%;max-height:70vh;object-fit:contain;background:#0E1417;border-radius:10px}
.hoja.ancha .in{max-width:760px}
.op-tag{display:inline-block;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;padding:3px 8px;border-radius:99px;vertical-align:1px;white-space:nowrap}
.op-a{background:#E3EAF2;color:#2C4A6B}.op-v{background:#F4E6D6;color:#8A4B12}.op-av{background:linear-gradient(90deg,#E3EAF2 50%,#F4E6D6 50%);color:#3A4A50}
.fi-gal{display:grid;grid-template-columns:2fr 1fr 1fr;grid-auto-rows:120px;gap:8px;margin-bottom:12px}.fi-gal a{border-radius:12px;background:#E4E8E6 center/cover;display:block}
.fi-gal a:first-child{grid-row:span 2}@media(max-width:620px){.fi-gal{grid-template-columns:1fr 1fr;grid-auto-rows:110px}.fi-gal a:first-child{grid-column:span 2}}
.fi-ch{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.fi-ch span{font-size:12.5px;background:var(--paper);border:1px solid var(--line);border-radius:99px;padding:4px 10px;color:var(--ink2)}
.fi-ac{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}
.fi-per{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;padding:11px 16px;border-bottom:1px solid var(--line2);cursor:pointer}.fi-per:last-child{border:0}.fi-per:hover{background:#FAF9F6}
.fi-per b{font-size:14.5px}.fi-per small{display:block;color:var(--mut);font-size:12.5px;margin-top:1px}
body.fi-on #kpis,body.fi-on #avisos,body.fi-on .mes{display:none!important}
.fi-h4{margin:18px 0 8px;font-size:13px;color:var(--mut);text-transform:uppercase;letter-spacing:.08em}`;

function dnPanelJs_() {
  var X = window.AQX; if (!X || !window.D || !(window.D.duenio || window.D.im)) return;
  var IM = !window.D.duenio; // inmobiliaria: suma Publicación e Interesados (Inmobiliaria.gs) y las de venta tienen menos pestañas
  var $ = function (s) { return document.querySelector(s); }, esc = X.esc, plata = X.plata, hoja = X.hoja;
  var api = function (b) { if (IM && /^panel_aq_(ficha|ev_)/.test(b.accion)) b.accion = b.accion.replace('panel_aq_', 'panel_im_'); return X.api(b); };
  var abierta = '', ftab = 'resumen', F = null, fCarga = 0, subiendo = false, origen = 'props';
  var T_ALQ = [['resumen', 'Resumen'], ['contrato', 'Contrato'], ['pagos', 'Pagos'], ['servicios', 'Servicios'], ['reclamos', 'Reclamos'], ['gastos', 'Gastos'], ['fotos', 'Fotos y videos']];
  function el() { return $('#v-props'); }
  // Datos comerciales de la propiedad (cartera de la inmobiliaria), si están.
  function com() { return IM && X.imProp ? X.imProp(abierta) : null; }
  function esVenta() { var m = com(); return !!(m && /venta/i.test(m.op)); }
  function esAlq() { var m = com(); return !m || /alquiler|temporario/i.test(m.op); }
  function tabs() {
    if (!IM) return T_ALQ;
    var t = [['resumen', 'Resumen'], ['publicacion', 'Publicación'], ['interesados', 'Interesados']];
    return esAlq() ? t.concat(T_ALQ.slice(1)) : t.concat([['fotos', 'Fotos y videos']]);
  }
  X.ficha = function (id, t, desde) { if (abierta !== id) F = null; abierta = id; ftab = t || 'resumen'; origen = desde || 'props'; X.ir('props'); window.scrollTo(0, 0); };
  X.fichaAbierta = function () { return abierta; };
  X.cerrarFicha = function () { if (subiendo) return; abierta = ''; F = null; enFicha(); };
  // Inmobiliaria: con la ficha abierta se esconden las tarjetas de cobros y los avisos de arriba (la ficha tiene los suyos).
  function enFicha() { document.body.classList.toggle('fi-on', IM && !!abierta); }
  X.evidencia = function (propId) { X.cerrar(); X.ficha(propId, 'fotos'); };
  X.cobroExtra = function (id) { return F && F.cobros.filter(function (c) { return c.id === id; })[0]; };
  X.reclamoExtra = function (id) { return F && F.reclamos.filter(function (r) { return r.id === id; })[0]; };
  X.refrescar = function (cb) { if (!abierta) return cb(); traer(cb); };
  // Llamado desde props(): si hay una propiedad abierta, se pinta la ficha en vez de la lista.
  X.pintarFicha = function () {
    enFicha();
    if (!abierta) return false;
    if (subiendo && $('#ev-prog')) return true; // no se repinta mientras sube un archivo
    if (F && F.prop.id === abierta) pintar(); else el().innerHTML = '<button class="fi-volver" data-volver>' + volverTxt() + '</button><div class="vacio">Cargando la propiedad…</div>';
    enlazarVolver();
    if (!subiendo) traer();
    return true;
  };
  function traer(cb) {
    var n = ++fCarga, id = abierta;
    api({ accion: 'panel_aq_ficha', prop: id, mes: X.mes() }).then(function (x) {
      if (n !== fCarga || id !== abierta) return;
      if (!x.ok) { el().innerHTML = '<button class="fi-volver" data-volver>' + volverTxt() + '</button><div class="err">' + esc(x.error) + '</div>'; enlazarVolver(); return; }
      F = x; if (!subiendo) pintar(); if (typeof cb === 'function') cb();
      if (IM && !com() && X.imTraer) X.imTraer(function () { if (abierta === id && !subiendo) pintar(); }); // la cartera todavía no había llegado
    });
  }
  function volverTxt() { return origen === 'cartera' ? '‹ Cartera' : origen === 'interesados' ? '‹ Interesados' : '‹ Propiedades'; }
  function enlazarVolver() { var v = el().querySelector('[data-volver]'); if (v) { v.textContent = volverTxt(); v.onclick = function () { if (subiendo) return; abierta = ''; F = null; enFicha(); if (origen !== 'props') X.ir(origen); else X.mostrar(); }; } }
  function estadosDe() { var L = ['Disponible', 'Reservada'].concat(esAlq() ? ['Alquilada'] : [], IM && esVenta() ? ['Vendida'] : [], ['No disponible']); if (L.indexOf(F.prop.estado) < 0) L.push(F.prop.estado); return L; }
  function opTag() { var m = com(); if (!m) return ''; return '<span class="op-tag ' + (esVenta() && esAlq() ? 'op-av' : esVenta() ? 'op-v' : 'op-a') + '">' + esc(m.op) + '</span> '; }
  function vigente() { return F.contratos.filter(function (c) { return /vigente/i.test(c.estado); })[0] || null; }
  function abiertos() { return F.reclamos.filter(function (r) { return r.estado !== 'Resuelto'; }).length; }
  function waL(n, t) { return X.wa(n, t); }
  function pintar() {
    var p = F.prop, c = vigente(), ra = abiertos(), m = com(), TB = tabs();
    if (!TB.some(function (t) { return t[0] === ftab; })) ftab = 'resumen';
    var nInt = m ? X.imInteresados(p.id).length : 0;
    var h = '<button class="fi-volver" data-volver></button><div class="fi-cab"><div><h2>' + esc(p.dir) + '</h2><div class="sub">' + opTag() + esc([m ? p.id : '', p.tipo, p.amb ? p.amb + ' amb.' : '', p.zona].filter(Boolean).join(' · ')) +
      ' · <span class="tag ' + (/alquilada|vendida/i.test(p.estado) ? 'acc' : /disponible/i.test(p.estado) ? 'ok' : /reservada/i.test(p.estado) ? 'warn' : '') + '">' + esc(p.estado) + '</span>' + (m ? ' · <b style="color:var(--ink)">' + esc(m.precioTxt) + '</b>' : '') + '</div></div><div class="ac">' +
      (m && m.publicar && /Disponible|Reservada/.test(p.estado) && X.im && X.im.pagina() ? '<a class="btn chico sec" target="_blank" rel="noopener" href="' + esc(X.im.pagina() + '#p=' + p.id) + '">Ver en la página</a>' : '') +
      (m && X.im ? '<button class="btn chico sec" id="fi-ed">Editar</button>' : '') +
      (m && m.waD ? '<a class="btn chico sec" target="_blank" rel="noopener" href="' + waL(m.waD) + '">Propietario</a>' : '') +
      (c && c.wa ? '<a class="btn chico sec" target="_blank" rel="noopener" href="' + waL(c.wa) + '">WhatsApp de ' + esc(c.inq.split(' ')[0]) + '</a>' : '') + '</div></div>' +
      '<div class="fi-tabs" id="fi-tabs">' + TB.map(function (t) { return '<button data-ft="' + t[0] + '" class="' + (t[0] === ftab ? 'on' : '') + '">' + t[1] + (t[0] === 'reclamos' && ra ? '<i>' + ra + '</i>' : '') + (t[0] === 'fotos' && F.ev.length ? ' <span style="color:var(--mut);font-weight:500">' + F.ev.length + '</span>' : '') + (t[0] === 'interesados' && nInt ? ' <span style="color:var(--mut);font-weight:500">' + nInt + '</span>' : '') + '</button>'; }).join('') + '</div><div id="fi-c"></div>';
    el().innerHTML = h; enlazarVolver();
    if ($('#fi-ed')) $('#fi-ed').onclick = function () { X.im.editar(p.id); };
    el().querySelectorAll('[data-ft]').forEach(function (b) { b.onclick = function () { if (subiendo) return; ftab = b.dataset.ft; pintar(); }; });
    if (ftab === 'resumen' && IM && !esAlq()) return resumenVenta();
    ({ resumen: resumen, publicacion: publicacion, interesados: interesados, contrato: contrato, pagos: pagos, servicios: servicios, reclamos: reclamos, gastos: gastos, fotos: fotos }[ftab] || resumen)();
  }
  function ir(t) { ftab = t; pintar(); }
  // ── Resumen ──
  function resumen() {
    var p = F.prop, c = vigente(), sp = F.servicios.filter(function (s) { return s.estado === 'Pendiente' || s.estado === 'Con deuda'; }).length, ra = abiertos(), ult = F.cobros[0];
    var h = '<div class="fi-grid">' +
      '<div class="fi-c"><small>Inquilino</small><b>' + (c ? esc(c.inq) : 'Sin inquilino') + '</b><em>' + (c ? (c.acceso ? 'Entra a la página con el usuario ' + esc(c.usu) : 'Todavía sin acceso a la página') : 'No hay un contrato vigente') + '</em>' + (c ? '<button class="lk" data-ir="contrato">Ver contrato</button>' : '<button class="lk" id="fi-nc">Cargar inquilino y darle acceso</button>') + '</div>' +
      '<div class="fi-c"><small>Alquiler</small><b>' + (c ? plata(c.alq) : p.pedido ? plata(p.pedido) : '—') + '</b><em>' + (c ? (c.prox ? (c.ajusteYa ? 'Ajusta el ' : 'Próximo ajuste ') + esc(c.prox) + ' (' + esc(c.ajuste) + ')' : 'Sin ajuste') : p.pedido ? 'Precio pedido' : '&nbsp;') + '</em>' + (c && !c.vencido ? '<button class="lk" data-pr="' + esc(c.id) + '">Cambiar alquiler</button>' : '') + '</div>' +
      '<div class="fi-c' + (F.deuda ? ' bad' : ' ok') + '"><small>Falta cobrar</small><b>' + plata(F.deuda) + '</b><em>' + (ult ? 'Último: ' + esc(ult.mesTxt) + ' · ' + esc(ult.est === 'Informado' ? 'avisó que pagó' : ult.est.toLowerCase()) : 'Todavía no hay cobros') + '</em><button class="lk" data-ir="pagos">Ver pagos</button></div>' +
      '<div class="fi-c"><small>Contrato</small><b>' + (c ? (c.fin ? esc(c.ini) + ' al ' + esc(c.fin) : 'De palabra') : '—') + '</b><em>' + (c ? (c.vencido ? 'Terminó' : c.fin && c.diasFin <= 90 ? 'Termina en ' + c.diasFin + ' días' : 'Vigente') : '&nbsp;') + '</em></div>' +
      '<div class="fi-c' + (sp ? ' bad' : '') + '"><small>Servicios de ' + esc(F.mesTxt) + '</small><b>' + (F.servicios.length ? (sp ? sp + ' sin pagar' : 'Al día') : 'Sin cargar') + '</b><em>' + F.servicios.length + (F.servicios.length === 1 ? ' servicio cargado' : ' servicios cargados') + '</em><button class="lk" data-ir="servicios">Ver servicios</button></div>' +
      '<div class="fi-c' + (ra ? ' bad' : '') + '"><small>Reclamos abiertos</small><b>' + ra + '</b><em>' + F.reclamos.length + ' en total</em><button class="lk" data-ir="reclamos">Ver reclamos</button></div>' + tarjetasIm() + '</div>' +
      '<div class="ev-sube" style="margin-top:12px"><div><b>Videos y fotos</b><small>' + (function () { var pu = F.ev.filter(function (e) { return e.uso === 'Publicación'; }).length, en = F.ev.length - pu;
        return (pu ? pu + (pu === 1 ? ' para mostrar la propiedad' : ' para mostrar la propiedad') : 'Todavía no subiste videos para mostrar la propiedad') + ' · ' + (en ? en + ' de la entrega (evidencia)' : 'sin evidencia de la entrega') + '.'; })() + '</small></div><div class="bts"><button class="btn chico' + (F.ev.length ? ' sec' : ' acc') + '" data-ir="fotos">' + (F.ev.length ? 'Ver videos y fotos' : 'Subir videos y fotos') + '</button></div></div>' +
      '<div class="fi-dat" style="margin-top:12px"><div><span>Estado de la propiedad</span><b><select id="fi-est" style="width:auto;padding:6px 8px;font-size:13px">' + estadosDe().map(function (e) { return '<option' + (e === p.estado ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select></b></div>' +
      (p.exp ? '<div><span>Expensas</span><b>' + plata(p.exp) + '</b></div>' : '') + (p.desc ? '<div><span>Descripción</span><b style="font-weight:500;max-width:70%">' + esc(p.desc) + '</b></div>' : '') + '</div>';
    $('#fi-c').innerHTML = h;
    $('#fi-c').querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { ir(b.dataset.ir); }; });
    $('#fi-c').querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () { X.precio(b.dataset.pr); }; });
    if ($('#fi-nc')) $('#fi-nc').onclick = function () { X.nuevoContrato(F.prop.id); };
    enlazarIm();
    $('#fi-est').onchange = function () { cambiarEstado(this.value); };
  }
  function cambiarEstado(v) { api({ accion: 'panel_aq_prop', id: F.prop.id, estado: v }).then(function () { F.prop.estado = v; X.cargar(); if (X.imTraer) X.imTraer(function () { if (abierta) pintar(); }); }); }
  // ── Inmobiliaria: tarjetas, publicación e interesados ──
  function tarjetasIm() {
    var m = com(); if (!m) return '';
    var L = X.imInteresados(m.id), act = L.filter(function (i) { return !/Cerrado|Perdido/.test(i.estado); }).length, of = L.filter(function (i) { return i.estado === 'Oferta'; }).length;
    return '<div class="fi-c"><small>Propietario</small><b>' + esc(m.duenio || 'Sin cargar') + '</b><em>' + (m.waD ? '+' + esc(m.waD) : 'Sin WhatsApp') + '</em>' + (X.im ? '<button class="lk" id="fi-inf">Informe al dueño</button>' : '') + '</div>' +
      '<div class="fi-c"><small>Publicación</small><b>' + (m.publicar && /Disponible|Reservada/.test(F.prop.estado) ? 'Se ve en la página' : 'No se publica') + '</b><em>' + m.fotos.length + (m.fotos.length === 1 ? ' foto' : ' fotos') + (m.desde ? ' · desde ' + esc(m.desde) : '') + '</em><button class="lk" data-ir="publicacion">Ver publicación</button></div>' +
      '<div class="fi-c' + (of ? ' ok' : '') + '"><small>Consultas y visitas</small><b>' + m.consultas + ' · ' + m.visitas + '</b><em>' + act + ' interesados activos' + (of ? ' · ' + of + (of === 1 ? ' oferta' : ' ofertas') : '') + '</em><button class="lk" data-ir="interesados">Ver interesados</button></div>';
  }
  function enlazarIm() {
    var m = com();
    if ($('#fi-inf')) $('#fi-inf').onclick = function () { X.im.informe(m.id); };
    if ($('#fi-cr')) $('#fi-cr').onclick = function () { X.im.cruce(m.id); };
    if ($('#fi-fo')) $('#fi-fo').onclick = function () { X.im.fotos(m.id); };
    if ($('#fi-ed2')) $('#fi-ed2').onclick = function () { X.im.editar(m.id); };
    if ($('#fi-lk')) $('#fi-lk').onclick = function () { var u = X.im.pagina() + '#p=' + m.id, b = this; try { navigator.clipboard.writeText(u); b.textContent = 'Copiado ✓'; } catch (e) { prompt('Copiá el link', u); } };
    $('#fi-c').querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { ir(b.dataset.ir); }; });
    $('#fi-c').querySelectorAll('[data-per]').forEach(function (b) { b.onclick = function () { X.im.abrir(b.dataset.per); }; });
  }
  function resumenVenta() {
    var p = F.prop, m = com(), L = X.imInteresados(p.id), act = L.filter(function (i) { return !/Cerrado|Perdido/.test(i.estado); }).length, of = L.filter(function (i) { return i.estado === 'Oferta'; }).length;
    var h = '<div class="fi-grid">' +
      '<div class="fi-c"><small>Precio de venta</small><b>' + esc(m.precioTxt) + '</b><em>' + (m.exp ? 'Expensas ' + plata(m.exp) : '&nbsp;') + '</em><button class="lk" data-ir="publicacion">Ver publicación</button></div>' +
      '<div class="fi-c"><small>Consultas</small><b>' + m.consultas + '</b><em>' + act + ' interesados activos</em><button class="lk" data-ir="interesados">Ver interesados</button></div>' +
      '<div class="fi-c' + (of ? ' ok' : '') + '"><small>Visitas y ofertas</small><b>' + m.visitas + ' · ' + of + '</b><em>' + m.visitas + (m.visitas === 1 ? ' visita' : ' visitas') + ', ' + of + (of === 1 ? ' oferta' : ' ofertas') + '</em></div>' +
      '<div class="fi-c"><small>Propietario</small><b>' + esc(m.duenio || 'Sin cargar') + '</b><em>' + (m.waD ? '+' + esc(m.waD) : 'Sin WhatsApp') + '</em>' + (X.im ? '<button class="lk" id="fi-inf">Informe al dueño</button>' : '') + '</div>' +
      '<div class="fi-c"><small>Publicación</small><b>' + (m.publicar && /Disponible|Reservada/.test(p.estado) ? 'Se ve en la página' : 'No se publica') + '</b><em>' + m.fotos.length + (m.fotos.length === 1 ? ' foto' : ' fotos') + (m.desde ? ' · desde ' + esc(m.desde) : '') + '</em></div>' +
      '<div class="fi-c' + (m.interesados.length ? ' ok' : '') + '"><small>Buscan algo así</small><b>' + m.interesados.length + '</b><em>interesados de otras consultas</em>' + (m.interesados.length ? '<button class="lk" id="fi-cr">Ofrecérsela</button>' : '') + '</div></div>' +
      '<div class="fi-dat" style="margin-top:12px"><div><span>Estado de la propiedad</span><b><select id="fi-est" style="width:auto;padding:6px 8px;font-size:13px">' + estadosDe().map(function (e) { return '<option' + (e === p.estado ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select></b></div>' +
      '<div><span>Dirección</span><b>' + esc(p.dir) + '</b></div>' + (m.desc ? '<div><span>Descripción</span><b style="font-weight:500;max-width:70%">' + esc(m.desc) + '</b></div>' : '') + '</div>';
    $('#fi-c').innerHTML = h; enlazarIm();
    $('#fi-est').onchange = function () { cambiarEstado(this.value); };
  }
  function si(v) { return v ? 'Sí' : 'No'; }
  function publicacion() {
    var p = F.prop, m = com(); if (!m) { $('#fi-c').innerHTML = '<div class="vacio">Cargando la publicación…</div>'; return; }
    var ch = [m.tipo, m.amb ? m.amb + ' amb.' : '', m.dorm ? m.dorm + (m.dorm === 1 ? ' dormitorio' : ' dormitorios') : '', m.banos ? m.banos + (m.banos === 1 ? ' baño' : ' baños') : '',
      m.m2t ? m.m2t + ' m² totales' : '', m.m2c ? m.m2c + ' m² cubiertos' : '', m.cochera ? 'Cochera: ' + m.cochera : '', m.antig ? m.antig : '', m.credito ? 'Apto crédito' : '', m.mascotas ? 'Acepta mascotas' : ''].filter(Boolean);
    var fila = function (k, v) { return v ? '<div><span>' + k + '</span><b style="font-weight:500;max-width:70%">' + v + '</b></div>' : ''; };
    var precioV = m.venta ? (m.moneda === 'ARS' ? plata(m.venta) : 'U$S ' + String(Math.round(m.venta)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')) : '';
    var h = (m.fotos.length ? '<div class="fi-gal">' + m.fotos.slice(0, 5).map(function (f) { return '<a target="_blank" rel="noopener" href="' + esc(f) + '" style="background-image:url(\'' + esc(f) + '\')"></a>'; }).join('') + '</div>' : '<div class="tabla" style="margin-bottom:12px"><div class="vacio">Todavía no tiene fotos.</div></div>') +
      '<div class="fi-ac">' + (X.im ? '<button class="btn chico" id="fi-ed2">Editar datos</button><button class="btn chico sec" id="fi-fo">Fotos (' + m.fotos.length + ')</button>' : '') +
      (m.publicar && /Disponible|Reservada/.test(p.estado) && X.im && X.im.pagina() ? '<button class="btn chico sec" id="fi-lk">Copiar link de la ficha</button><a class="btn chico sec" target="_blank" rel="noopener" href="' + esc(X.im.pagina() + '#p=' + p.id) + '">Ver en la página</a>' : '') +
      (X.im ? '<button class="btn chico sec" id="fi-inf">Informe al dueño</button>' : '') + '</div>' +
      (ch.length ? '<div class="fi-ch">' + ch.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="fi-dat">' + fila('Código', esc(p.id)) + fila('Operación', esc(m.op)) + fila('Precio de venta', esc(precioV)) + fila('Alquiler por mes', m.precio && esAlq() ? plata(m.precio) : '') + fila('Expensas', m.exp ? plata(m.exp) : '') +
      fila('Dirección (no se publica)', esc(p.dir)) + fila('Zona', esc(m.zona)) + fila('Amenities', esc(m.amen)) + fila('Requisitos', esc(m.req)) + fila('Descripción', esc(m.desc)) +
      fila('Video', m.video ? '<a style="color:var(--acc);text-decoration:underline" target="_blank" rel="noopener" href="' + esc(m.video) + '">Ver video</a>' : '') +
      fila('Propietario', esc(m.duenio) + (m.waD ? ' · <a style="color:var(--acc);text-decoration:underline" target="_blank" rel="noopener" href="' + waL(m.waD) + '">+' + esc(m.waD) + '</a>' : '')) +
      fila('En la página', m.publicar && /Disponible|Reservada/.test(p.estado) ? 'Publicada' + (m.desde ? ' desde ' + esc(m.desde) : '') : 'No se publica') + '</div>';
    $('#fi-c').innerHTML = h; enlazarIm();
  }
  function interesados() {
    var m = com(); if (!m) { $('#fi-c').innerHTML = '<div class="vacio">Cargando interesados…</div>'; return; }
    var L = X.imInteresados(m.id), B = m.interesados.map(X.imPersona).filter(Boolean);
    var per = function (i, extra) {
      var d = [i.origen, i.fecha.slice(0, 10), i.visita ? 'Visita ' + i.visita.f.slice(0, 5) + ' ' + i.visita.h : '', i.puntaje ? '★'.repeat(i.puntaje) + ' ' + i.interes : '', extra].filter(Boolean).join(' · ');
      return '<div class="fi-per" data-per="' + esc(i.id) + '"><div><b>' + esc(i.nombre || '+' + i.wa) + '</b><small>' + esc(d) + '</small></div><div>' + X.im.tagEst(i.estado) + '</div></div>'; };
    var h = '<div class="fi-bar"><p>Quienes consultaron por esta propiedad (bot, página o a mano). Tocá a alguien para ver su ficha, agendar la visita o pedirle opinión.</p>' + (B.length ? '<button class="btn chico" id="fi-cr">Ofrecérsela a ' + B.length + '</button>' : '') + '</div>' +
      '<div class="tabla">' + (L.length ? L.map(function (i) { return per(i, ''); }).join('') : '<div class="vacio">Todavía nadie consultó por esta propiedad.</div>') + '</div>' +
      (B.length ? '<h4 class="fi-h4">Buscan algo así</h4><div class="tabla">' + B.map(function (i) { return per(i, [i.op, i.zona, i.pres].filter(Boolean).join(', ')); }).join('') + '</div>' : '');
    $('#fi-c').innerHTML = h; enlazarIm();
  }
  // ── Contrato ──
  function contrato() {
    var c = vigente(), otros = F.contratos.filter(function (x) { return x !== c; }), h = '';
    if (!c) h = '<div class="tabla"><div class="vacio">Esta propiedad no tiene un contrato vigente.<div style="margin-top:12px"><button class="btn" id="fi-nc">+ Cargar contrato</button></div></div></div>';
    else h = '<div class="fi-bar"><p>' + (c.vencido ? '<span class="tag bad">Terminó</span> ' : c.vence ? '<span class="tag warn">Vence pronto</span> ' : '') + (c.ajusteYa ? '<span class="tag warn">Ajusta ' + esc(c.prox) + '</span> ' : '') + 'Contrato ' + esc(c.id) + ' con ' + esc(c.inq) + '.</p><div class="fi-pasos" style="margin:0">' +
      (c.prox ? '<button class="btn chico' + (c.ajusteYa ? '' : ' sec') + '" id="fi-aj">Ajustar por ' + esc(c.ajuste) + '</button>' : '') + '<button class="btn chico sec" id="fi-pr">Cambiar alquiler</button><button class="btn chico sec" id="fi-ac">' + (c.acceso ? 'Nueva contraseña' : 'Dar acceso a la página') + '</button></div></div>' +
      '<div class="fi-dat"><div><span>Inquilino</span><b>' + esc(c.inq) + '</b></div>' + (c.wa ? '<div><span>WhatsApp</span><b><a style="color:var(--acc);text-decoration:underline" target="_blank" rel="noopener" href="' + waL(c.wa) + '">+' + esc(c.wa) + '</a></b></div>' : '') + (c.email ? '<div><span>Mail</span><b>' + esc(c.email) + '</b></div>' : '') +
      '<div><span>Vigencia</span><b>' + (c.fin ? esc(c.ini) + ' al ' + esc(c.fin) : 'Acuerdo de palabra, desde ' + esc(c.ini)) + '</b></div><div><span>Alquiler</span><b>' + plata(c.alq) + (c.exp ? ' + ' + plata(c.exp) + ' de expensas' : '') + '</b></div>' +
      '<div><span>Ajuste</span><b>' + esc(c.ajuste) + (c.cada ? ' cada ' + c.cada + ' meses' : '') + (c.prox ? ' · próximo ' + esc(c.prox) : '') + '</b></div><div><span>Día de pago</span><b>' + c.dia + ' de cada mes' + (c.rec ? ' · recargo ' + String(c.rec).replace('.', ',') + '% por día' : '') + '</b></div>' +
      (c.dep ? '<div><span>Depósito</span><b>' + plata(c.dep) + '</b></div>' : '') + '<div><span>Acceso del inquilino</span><b>' + (c.acceso ? 'Usuario ' + esc(c.usu) : 'Sin acceso') + '</b></div>' +
      (c.notas ? '<div><span>Cambios y notas</span><b style="font-weight:500;white-space:pre-line;max-width:70%">' + esc(c.notas) + '</b></div>' : '') + '</div>' +
      '<div class="ev-sube" style="margin-top:12px"><div><b>Estado de la propiedad al entregarla</b><small>' + (F.ev.length ? F.ev.length + ' fotos y videos guardados.' : 'Subí fotos y videos de cada ambiente: si después pasa algo, tenés la evidencia con fecha.') + '</small></div><div class="bts"><button class="btn chico acc" data-ir="fotos">' + (F.ev.length ? 'Ver o sumar' : 'Subir fotos y videos') + '</button></div></div>';
    if (otros.length) h += '<h4 style="margin:18px 0 8px;font-size:13px;color:var(--mut);text-transform:uppercase;letter-spacing:.08em">Contratos anteriores</h4><div class="tabla">' + otros.map(function (o) {
      return '<div class="f rcl"><div><b>' + esc(o.inq) + '</b><small>' + (o.fin ? esc(o.ini) + ' al ' + esc(o.fin) : 'De palabra, desde ' + esc(o.ini)) + '</small></div><div>' + plata(o.alq) + '</div><div class="c3"><span class="tag">' + esc(o.estado) + '</span></div><div></div></div>'; }).join('') + '</div>';
    $('#fi-c').innerHTML = h;
    if ($('#fi-nc')) $('#fi-nc').onclick = function () { X.nuevoContrato(F.prop.id); };
    if ($('#fi-aj')) $('#fi-aj').onclick = function () { X.ajuste(c.id); };
    if ($('#fi-pr')) $('#fi-pr').onclick = function () { X.precio(c.id); };
    if ($('#fi-ac')) $('#fi-ac').onclick = function () { X.acceso(c.id); };
    $('#fi-c').querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { ir(b.dataset.ir); }; });
  }
  // ── Pagos ──
  function pagos() {
    var L = F.cobros;
    $('#fi-c').innerHTML = '<div class="fi-bar"><p>' + (F.deuda ? 'Falta cobrar ' + plata(F.deuda) + '.' : 'No hay deudas de alquiler.') + ' Los cobros de cada mes se generan en la pestaña Cobros.</p></div>' +
      '<div class="tabla"><div class="f cob h"><span>Mes</span><span>Total</span><span class="c3">Vence</span><span class="c4">Estado</span><span></span></div>' + (L.length ? L.map(function (c) {
        return '<div class="f cob"><div><b style="text-transform:capitalize">' + esc(c.mesTxt) + '</b><small>' + esc(c.inq) + '</small></div><div><b>' + plata(c.total) + '</b><small>' + (c.recargo ? '+ ' + plata(c.recargo) + ' recargo' : c.exp ? 'alq. ' + plata(c.alq) + ' + exp. ' + plata(c.exp) : '&nbsp;') + '</small></div>' +
          '<div class="c3">' + esc(c.vence) + (c.dias ? '<small>' + c.dias + ' días de atraso</small>' : '') + '</div><div class="c4">' + X.tagEst(c.est) + (c.fpago ? '<small>' + esc(c.fpago) + ' · ' + esc(c.medio) + '</small>' : '') + '</div>' +
          '<div class="ac">' + (c.est !== 'Pagado' ? '<button class="pri" data-pg="' + esc(c.id) + '">Registrar pago</button>' : '') + (c.recibo ? '<button data-rb="' + esc(c.id) + '">Recibo</button>' : '') + '</div></div>';
      }).join('') : '<div class="vacio">Todavía no hay cobros de esta propiedad.</div>') + '</div>';
    $('#fi-c').querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { X.pago(b.dataset.pg); }; });
    $('#fi-c').querySelectorAll('[data-rb]').forEach(function (b) { b.onclick = function () { X.recibo(b.dataset.rb); }; });
  }
  // ── Servicios ──
  function servicios() {
    var L = F.servicios;
    $('#fi-c').innerHTML = '<div class="fi-bar"><p>Agua, luz, gas, ABL y expensas de esta propiedad en ' + esc(F.mesTxt) + '. Si los paga el inquilino, sube el comprobante desde su página.</p><button class="btn chico" id="fi-ns">+ Servicio</button></div>' +
      '<div class="tabla">' + (L.length ? L.map(function (s) {
        return '<div class="f rcl"><div><b>' + esc(s.tipo) + (s.empresa ? ' · ' + esc(s.empresa) : '') + '</b><small>' + (s.num ? 'Cliente ' + esc(s.num) : '') + (s.titular ? ' · ' + esc(s.titular) : '') + '</small></div>' +
          '<div>' + X.tagS(s.estado) + '<small>' + (s.monto ? plata(s.monto) + ' · ' : '') + 'paga ' + esc(s.paga.toLowerCase()) + '</small></div><div class="c3">' + (s.fecha ? '<small>' + esc(s.fecha) + '</small>' : '') + '</div>' +
          '<div class="ac">' + (s.comp ? '<button class="pri" data-cv="' + esc(s.id) + '">Ver comprobante</button>' : '') + '<select data-se="' + esc(s.id) + '" style="width:auto;padding:6px 8px;font-size:12.5px">' +
          ['Pendiente', 'Pagado', 'Con deuda', 'No vino factura'].map(function (e) { return '<option' + (e === s.estado ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>' +
          (s.link ? '<a target="_blank" rel="noopener" href="' + esc(s.link) + '">Consultar</a>' : '') + '</div></div>';
      }).join('') : '<div class="vacio">Cargá los servicios de esta propiedad con su número de cliente (está en la factura).</div>') + '</div>';
    $('#fi-c').querySelectorAll('[data-se]').forEach(function (sl) { sl.onchange = function () { api({ accion: 'panel_aq_servicio_estado', id: sl.dataset.se, mes: F.mes, estado: sl.value }).then(function () { traer(); }); }; });
    $('#fi-c').querySelectorAll('[data-cv]').forEach(function (b) { b.onclick = function () { X.comprobante(b.dataset.cv); }; });
    $('#fi-ns').onclick = nuevoServicio;
  }
  function nuevoServicio() {
    hoja('<h3>Servicio de ' + esc(F.prop.dir) + '</h3><div class="sub">El número de cliente está en la factura. Si lo paga el inquilino, lo ve en su página para subir el comprobante.</div>' +
      '<div class="campo"><span>Servicio</span><select id="fs-t">' + F.tipos.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Empresa</span><input id="fs-e" maxlength="40" placeholder="Ej.: Edesur, Metrogas, AySA"></div>' +
      '<div class="campo"><span>Número de cliente o cuenta</span><input id="fs-n" maxlength="40"></div><div class="campo"><span>Titular (opcional)</span><input id="fs-ti" maxlength="60"></div>' +
      '<div class="campo"><span>Lo paga</span><select id="fs-q"><option>Inquilino</option><option>Propietario</option></select></div>' +
      '<button class="btn full" id="fs-ok">Guardar</button><div class="err" id="fs-err"></div>');
    $('#fs-ok').onclick = function () { var b = this; b.disabled = true;
      api({ accion: 'panel_aq_servicio_nuevo', prop: F.prop.id, tipo: $('#fs-t').value, empresa: $('#fs-e').value, num: $('#fs-n').value, titular: $('#fs-ti').value, paga: $('#fs-q').value })
        .then(function (r) { b.disabled = false; if (!r.ok) { $('#fs-err').textContent = r.error; return; } X.cerrar(); traer(); }); };
  }
  // ── Reclamos ──
  function reclamos() {
    var L = F.reclamos;
    $('#fi-c').innerHTML = '<div class="fi-bar"><p>Los reclamos los hace el inquilino desde su página. Acá anotás quién lo arregla, cuánto costó y quién lo paga.</p></div><div class="tabla"><div class="f rcl h"><span>Reclamo</span><span>Fecha</span><span class="c3">Estado</span><span></span></div>' + (L.length ? L.map(function (r) {
      return '<div class="f rcl"><div><b>' + (r.urg === 'Urgente' ? '<span class="tag bad">Urgente</span> ' : '') + esc(r.tema) + '</b><small>' + esc(r.det) + '</small></div><div>' + esc(r.fecha) + '<small>' + esc(r.inq) + '</small></div>' +
        '<div class="c3">' + X.tagR(r.estado) + (r.cargo ? '<small>' + esc(r.cargo) + (r.costo ? ' · ' + plata(r.costo) : '') + '</small>' : '') + '</div><div class="ac"><button class="pri" data-rc="' + esc(r.id) + '">Actualizar</button>' +
        (r.wa ? '<a target="_blank" rel="noopener" href="' + waL(r.wa, 'Hola ' + r.inq.split(' ')[0] + ', te escribo por tu reclamo de ' + r.tema.toLowerCase() + '. ') + '">Inquilino</a>' : '') + '</div></div>';
    }).join('') : '<div class="vacio">No hay reclamos de esta propiedad.</div>') + '</div>';
    $('#fi-c').querySelectorAll('[data-rc]').forEach(function (b) { b.onclick = function () { X.reclamo(b.dataset.rc); }; });
  }
  // ── Gastos ──
  function gastos() {
    var L = F.gastos, tot = L.reduce(function (s, g) { return s + g.monto; }, 0);
    $('#fi-c').innerHTML = '<div class="fi-bar"><p>Arreglos, impuestos y otros gastos de la propiedad' + (L.length ? ': ' + plata(tot) + ' en total' : '') + '.</p><button class="btn chico" id="fi-ng">+ Gasto</button></div><div class="tabla">' + (L.length ? L.map(function (g) {
      return '<div class="f rcl"><div><b>' + esc(g.concepto) + '</b><small>' + esc(g.fecha) + '</small></div><div><b>' + plata(g.monto) + '</b></div><div class="c3"></div><div></div></div>'; }).join('') : '<div class="vacio">Todavía no cargaste gastos de esta propiedad.</div>') + '</div>';
    $('#fi-ng').onclick = function () { X.gasto(F.prop.id); };
  }
  // ── Fotos y videos ──
  function fotos() {
    var PU = F.ev.filter(function (e) { return e.uso === 'Publicación'; }), EN = F.ev.filter(function (e) { return e.uso !== 'Publicación'; }), conEnt = !IM || esAlq() || EN.length;
    var item = function (e) {
      return '<button class="ev' + (e.mini ? '' : ' sin') + '" data-ev="' + esc(e.id) + '"' + (e.mini ? ' style="background-image:url(' + e.mini + ')"' : '') + '>' + (e.mini || e.tipo === 'Video' ? '' : 'Foto') + (e.tipo === 'Video' ? '<span class="play">▶</span>' : '') +
        (e.enPagina ? '<span class="tag ok" style="position:absolute;left:8px;top:8px">En la página</span>' : '') + '<span class="pie">' + esc(e.fecha) + (e.tipo === 'Video' && e.tam ? ' · ' + Math.max(1, Math.round(e.tam / 1048576)) + ' MB' : '') + '</span></button>'; };
    var grilla = function (L, vacio) { return L.length ? '<div class="ev-grid">' + L.map(item).join('') + '</div>' : '<div class="tabla"><div class="vacio">' + vacio + '</div></div>'; };
    $('#fi-c').innerHTML = '<div class="ev-prog" id="ev-prog"></div><div class="err" id="ev-err"></div>' +
      '<div class="ev-sube"><div><b>Videos de la propiedad</b><small>' + (IM ? 'Para mostrarla: el video se ve en la ficha de tu página y cada uno tiene un link para mandar por WhatsApp. Hasta ' + Math.round(F.maxVideo / 1048576) + ' MB por video.'
        : 'Para mostrarla a quien la quiera alquilar o comprar: cada video y foto tiene un link para mandar por WhatsApp. Hasta ' + Math.round(F.maxVideo / 1048576) + ' MB por video.') + '</small></div>' +
      '<div class="bts"><label class="btn chico acc">+ Videos<input type="file" accept="video/*" multiple hidden id="ev-pv"></label>' + (IM && X.im ? '<button class="btn chico" id="ev-pfi">Fotos de la publicación</button>' : '<label class="btn chico">+ Fotos<input type="file" accept="image/*" multiple hidden id="ev-pf"></label>') + '</div></div>' +
      grilla(PU, 'Todavía no subiste videos de la propiedad. Grabá un recorrido con el celular y subilo acá.') +
      (conEnt ? '<h4 class="fi-h4">Estado al entregarla</h4><div class="ev-sube"><div><b>Evidencia de la entrega</b><small>Sacá fotos y videos de cada ambiente, paredes, pisos, artefactos y medidores. Quedan guardados en tu Drive, privados y con fecha.</small></div>' +
        '<div class="bts"><label class="btn chico">+ Fotos<input type="file" accept="image/*" multiple hidden id="ev-f"></label><label class="btn chico">+ Videos<input type="file" accept="video/*" multiple hidden id="ev-v"></label></div></div>' +
        grilla(EN, 'Todavía no hay fotos ni videos de la entrega.') : '');
    $('#ev-pv').onchange = function () { subir([].slice.call(this.files), 'video', 'Publicación'); };
    if ($('#ev-pf')) $('#ev-pf').onchange = function () { subir([].slice.call(this.files), 'foto', 'Publicación'); };
    if ($('#ev-pfi')) $('#ev-pfi').onclick = function () { X.im.fotos(F.prop.id); };
    if ($('#ev-f')) $('#ev-f').onchange = function () { subir([].slice.call(this.files), 'foto', 'Entrega'); };
    if ($('#ev-v')) $('#ev-v').onchange = function () { subir([].slice.call(this.files), 'video', 'Entrega'); };
    $('#fi-c').querySelectorAll('[data-ev]').forEach(function (b) { b.onclick = function () { ver(b.dataset.ev); }; });
  }
  function prog(t, pct) { var p = $('#ev-prog'); if (!p) return; p.innerHTML = t ? esc(t) + (pct >= 0 ? '<div class="ev-barra"><i style="width:' + Math.round(pct) + '%"></i></div>' : '') : ''; }
  function error(t) { var e = $('#ev-err'); if (e) e.textContent = t || ''; }
  function imagen(f, lado, cal, cb) {
    var img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () { var k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); cb(c.toDataURL('image/jpeg', cal)); };
    img.onerror = function () { URL.revokeObjectURL(u); cb(null); }; img.src = u;
  }
  function miniVideo(f, cb) {
    var v = document.createElement('video'), u = URL.createObjectURL(f), listo = false;
    var fin = function (d) { if (listo) return; listo = true; try { URL.revokeObjectURL(u); } catch (e) {} cb(d || ''); };
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadeddata = function () { try { v.currentTime = Math.min(1, (v.duration || 2) / 3); } catch (e) { fin(''); } };
    v.onseeked = function () { try { var k = 360 / Math.max(v.videoWidth || 1, v.videoHeight || 1), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); fin(c.toDataURL('image/jpeg', 0.6)); } catch (e) { fin(''); } };
    v.onerror = function () { fin(''); }; setTimeout(function () { fin(''); }, 7000); v.src = u;
  }
  function b64(blob, cb) { var r = new FileReader(); r.onload = function () { cb(String(r.result).split(',')[1] || ''); }; r.onerror = function () { cb(null); }; r.readAsDataURL(blob); }
  function subir(files, tipo, uso) {
    if (!files.length) return; error('');
    var prop = F.prop.id, tot = files.length, n = 0, hechos = 0;
    subiendo = true; window.onbeforeunload = function () { return 'Se está subiendo un archivo.'; };
    function terminar() { subiendo = false; window.onbeforeunload = null; prog(hechos ? (hechos === 1 ? 'Listo: se guardó 1 archivo.' : 'Listo: se guardaron ' + hechos + ' archivos.') : '', -1); traer(); }
    (function sig() {
      var f = files.shift(); if (!f) return terminar(); n++;
      var nom = tot > 1 ? ' ' + n + ' de ' + tot : '';
      if (tipo === 'foto') {
        if (!/^image\//.test(f.type)) { error('«' + f.name + '» no es una foto.'); return sig(); }
        prog('Subiendo foto' + nom + '…', 10);
        imagen(f, 1920, 0.82, function (d) {
          if (!d) { error('No pudimos leer «' + f.name + '».'); return sig(); }
          imagen(f, 360, 0.6, function (m) {
            api({ accion: 'panel_aq_ev_foto', prop: prop, archivo: d, mini: m || '', nombre: f.name, uso: uso }).then(function (x) { if (!x.ok) error(x.error); else hechos++; sig(); })
              .catch(function () { error('Se cortó la conexión subiendo «' + f.name + '».'); sig(); });
          });
        });
        return;
      }
      if (!/^video\//.test(f.type)) { error('«' + f.name + '» no es un video.'); return sig(); }
      if (f.size > F.maxVideo) { error('«' + f.name + '» pesa ' + Math.round(f.size / 1048576) + ' MB. El máximo es ' + Math.round(F.maxVideo / 1048576) + ' MB: grabá videos más cortos (uno por ambiente).'); return sig(); }
      prog('Preparando video' + nom + '…', 0);
      miniVideo(f, function (m) {
        api({ accion: 'panel_aq_ev_iniciar', prop: prop, nombre: f.name, mime: f.type, size: f.size, mini: m, uso: uso }).then(function (x) {
          if (!x.ok) { error(x.error); return sig(); }
          var parte = x.parte || F.parte, intentos = 0;
          (function pedazo(desde) {
            prog('Subiendo video' + nom + '… ' + Math.round(desde / f.size * 100) + '% (no cierres esta pantalla)', desde / f.size * 100);
            b64(f.slice(desde, Math.min(desde + parte, f.size)), function (d) {
              if (d === null) { error('No pudimos leer «' + f.name + '».'); return sig(); }
              api({ accion: 'panel_aq_ev_parte', up: x.up, desde: desde, datos: d }).then(function (y) {
                if (!y.ok) { if (y.reintentar && intentos++ < 3) return setTimeout(function () { pedazo(desde); }, 2000); error(y.error); return sig(); }
                intentos = 0;
                if (y.fin) { hechos++; return sig(); }
                pedazo(y.recibido || Math.min(desde + parte, f.size));
              }).catch(function () { if (intentos++ < 3) return setTimeout(function () { pedazo(desde); }, 3000); error('Se cortó la conexión subiendo «' + f.name + '».'); sig(); });
            });
          })(0);
        }).catch(function () { error('Se cortó la conexión.'); sig(); });
      });
    })();
  }
  var cacheVer = {};
  function ver(id) {
    var e = F.ev.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var pub = e.uso === 'Publicación', tw = 'Te paso ' + (e.tipo === 'Video' ? 'un video' : 'una foto') + ' de ' + [F.prop.tipo, F.prop.zona].filter(Boolean).join(' en ') + ': ' + e.link;
    hoja('<h3>' + (e.tipo === 'Video' ? 'Video' : 'Foto') + (pub ? ' de la propiedad' : ' de la entrega') + '</h3><div class="sub">' + esc(e.fecha) + ' · ' + esc(e.nombre) + '</div><div class="ev-ver" id="ev-ver"><div class="vacio">Cargando…</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' + (pub && e.link ? '<a class="btn acc" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(tw) + '">Mandar por WhatsApp</a><button class="btn sec" id="ev-lk">Copiar link</button>' : '') +
      (pub && IM && e.tipo === 'Video' && !e.enPagina ? '<button class="btn sec" id="ev-pg">Mostrar en la página</button>' : '') +
      '<a class="btn sec" id="ev-baj" hidden>Descargar</a><button class="btn sec" id="ev-q" style="color:var(--bad)">Quitar</button></div><div class="err" id="ev-e"></div>');
    if ($('#ev-lk')) $('#ev-lk').onclick = function () { var b = this; try { navigator.clipboard.writeText(e.link); b.textContent = 'Copiado ✓'; } catch (x) { prompt('Copiá el link', e.link); } };
    if ($('#ev-pg')) $('#ev-pg').onclick = function () { var b = this; b.disabled = true; api({ accion: 'panel_aq_ev_pagina', id: id }).then(function (x) { if (!x.ok) { b.disabled = false; $('#ev-e').textContent = x.error; return; } b.textContent = 'Se ve en la página ✓'; traer(); if (X.imTraer) X.imTraer(); }); };
    $('#hoja').classList.add('ancha');
    var cuando = function (url, tipo) {
      if (!$('#ev-ver')) return;
      $('#ev-ver').innerHTML = e.tipo === 'Video' ? '<video controls playsinline src="' + url + '"></video>' : '<img alt="Foto de la entrega" src="' + url + '">';
      var a = $('#ev-baj'); a.href = url; a.download = e.nombre || 'archivo'; a.hidden = false;
    };
    if (cacheVer[id]) cuando(cacheVer[id]);
    else {
      var partes = [], tipo = '';
      (function traerParte(desde) {
        api({ accion: 'panel_aq_ev_ver', id: id, desde: desde }).then(function (x) {
          if (!x.ok) { if ($('#ev-ver')) $('#ev-ver').innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
          var bin = atob(x.datos), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          partes.push(u8); tipo = x.tipo; var lleva = desde + u8.length;
          if (lleva < x.total && u8.length) { if ($('#ev-ver')) $('#ev-ver').innerHTML = '<div class="vacio">Cargando el video… ' + Math.round(lleva / x.total * 100) + '%</div>'; return traerParte(lleva); }
          cacheVer[id] = URL.createObjectURL(new Blob(partes, { type: tipo })); cuando(cacheVer[id]);
        }).catch(function () { if ($('#ev-ver')) $('#ev-ver').innerHTML = '<div class="err">Se cortó la conexión.</div>'; });
      })(0);
    }
    $('#ev-q').onclick = function () {
      var b = this; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Tocá de nuevo para quitarlo'; return; }
      b.disabled = true; api({ accion: 'panel_aq_ev_quitar', id: id }).then(function (x) { if (!x.ok) { b.disabled = false; $('#ev-e').textContent = x.error; return; } X.cerrar(); traer(); });
    };
  }
  var oc = X.cerrar; X.cerrar = function () { $('#hoja').classList.remove('ancha'); oc(); };
  $('#hoja').addEventListener('click', function (ev) { if (ev.target.id === 'hoja' || ev.target.hasAttribute('data-cerrar')) $('#hoja').classList.remove('ancha'); });
}
