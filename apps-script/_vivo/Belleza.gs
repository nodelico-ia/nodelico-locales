// ─────────────────────────────────────────────────────────────
// Nodelico · Extras para estéticas, uñas y cosmetología (2/12/2026)
// 1. Seña: Servicios › "Seña ($)". El turno queda "Seña pendiente" hasta que el local la marca
//    como recibida en el panel. Se paga por alias/CBU o link de pago de Mercado Pago del local
//    (Configuración). Si no llega en "sena_minutos", el horario se libera y el turno se cancela.
// 2. Packs de sesiones: pestaña Packs (lo que se vende) y Packs_Clientes (lo que compró cada una).
//    Las sesiones usadas se cuentan solas con los turnos "Llegó" del mismo servicio.
// 3. Gift cards: pestaña Gift_Cards. El local carga Para / De / Monto y se completan solos el código,
//    el saldo, el vencimiento y el link de la tarjeta para compartir (?l=slug&gc=CODIGO).
// 4. Consentimiento: Servicios › "Consentimiento" = Sí. Al reservar hay que aceptarlo; queda en Notas.
// 5. Aviso de service: Configuración › aviso_service = mensaje de "Para volver a llamar" del panel.
// Página "Packs y gift cards": ?l=slug&be=regalos (fila nueva en la página del local).
// Ganchos en Turnos_Local.gs: tuManejar_ (beManejar_), tuDatos_ (sena, cons), tu_reservar (estado,
// notas, consentimiento, mensaje, pago), tuOcupado_ (beSenaVencida_), panel_estado (beTrasEstado_),
// página (beFilas_, consTxt), panel (avisoTxt, botón "Seña recibida").
// Solo editor: beMigrarTodo() crea columnas, filas y pestañas en la plantilla y en los locales de turnos.
// ─────────────────────────────────────────────────────────────

const BE_CONS_DEFAULT = 'Declaro que la información que doy sobre mi salud es verdadera (embarazo o lactancia, alergias, medicación, ' +
  'enfermedades o lesiones en la piel). Me explicaron en qué consiste el tratamiento, sus cuidados y sus posibles efectos ' +
  '(enrojecimiento, sensibilidad o inflamación leve). Acepto hacerlo y seguir las indicaciones. Puedo hacer preguntas o ' +
  'desistir antes de empezar.';

function bePlata_(n) { return typeof tuPlata_ === 'function' ? tuPlata_(n) : '$' + Math.round(+n || 0); }
function beNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
function beWa_(v) { return String(v || '').replace(/\D/g, ''); }
function beAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function beFechaIso_(v) { return typeof tuIsoDe_ === 'function' ? tuIsoDe_(v) : ''; }
function beIsoMasDias_(dias) { return Utilities.formatDate(new Date(Date.now() + dias * 864e5), NL_TZ, 'yyyy-MM-dd'); }
function beDmy_(iso) { const p = String(iso).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
function beLinkPagina_(L) {
  const pub = String((L && L.pub) || '');
  if (!pub || pub.indexOf('local.nodelico.com') > -1) return 'https://' + L.slug + '.nodelico.com/';
  return pub + '?l=' + L.slug;
}

// ── Datos por servicio (desde tuDatos_) ──
function beSenaServ_(r, cfg) { return tuNum_(r['Seña ($)'] || r['Seña'] || '') || (typeof xtSenaAuto_ === 'function' ? xtSenaAuto_(r, cfg) : 0); } // Extras_Turnos.gs: seña automática para servicios largos

// ── Seña ──
function beEstadoNuevo_(S, interno) { return !interno && S && S.sena ? 'Seña pendiente' : 'Confirmado'; }
function beLinkPago_(cfg, S, interno) {
  if (interno || !S || !S.sena) return '';
  const u = String(cfg.sena_link || '').trim();
  return /^https:\/\//i.test(u) ? u : '';
}
function beWaComp_(cfg, S, interno, cuando, nombre) {
  if (interno || !S || !S.sena) return '';
  const wa = beWa_(cfg.whatsapp_local); if (!wa) return '';
  const t = 'Hola! Soy ' + String(nombre || '').split(' ')[0] + '. Te mando el comprobante de la seña (' + bePlata_(S.sena) + ') de mi turno de ' +
    S.nombre + ' del ' + cuando + '.';
  return 'https://wa.me/' + wa + '?text=' + encodeURIComponent(t);
}
// Si la clienta tiene un pack vigente con sesiones de ese servicio, ya pagó: no se le pide seña.
function beSinSenaPorPack_(ss, wa, S) {
  try { const p = bePackDe_(ss, wa, S && S.nombre); if (p && p.restan > 0) return Object.assign({}, S, { sena: 0 }); } catch (e) { console.log('pack seña: ' + e); }
  return S;
}
function beMinutosSena_(cfg) { const n = tuNum_(cfg.sena_minutos); return n >= 10 ? n : 60; }

// Mensaje de confirmación: seña + pack + lo que ya armó catMensaje_.
function beMensaje_(base, cfg, S, interno, ss, wa) {
  let pre = '';
  if (!interno && S && S.sena) {
    const alias = String(cfg.sena_alias || '').trim();
    pre = 'Tu turno queda reservado ' + beMinutosSena_(cfg) + ' minutos hasta que mandes la seña de ' + bePlata_(S.sena) + '.' +
      (alias ? ' Alias o CBU: ' + alias + '.' : '') + ' Después mandanos el comprobante por WhatsApp y te lo confirmamos.\n\n';
  }
  let post = '';
  try {
    const p = ss && wa ? bePackDe_(ss, wa, S && S.nombre) : null;
    if (p) post = '\n\nTu pack "' + p.pack + '": ' + (p.restan > 0 ? 'te quedan ' + p.restan + ' de ' + p.sesiones + ' sesiones (esta todavía no se descontó).' : 'ya usaste todas las sesiones.');
  } catch (e) { console.log('pack: ' + e); }
  return pre + String(base || 'Te esperamos.') + post;
}

// El turno con seña sin pagar deja de ocupar el horario cuando vence.
const BE_CFG_CACHE = {};
function beCfg_(ss) {
  const id = ss.getId(); if (BE_CFG_CACHE[id]) return BE_CFG_CACHE[id];
  const c = {}; nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) c[r.Clave] = r.Valor; });
  return (BE_CFG_CACHE[id] = c);
}
function beCreado_(id) { // T-yyMMdd-HHmmssNN → Date
  const m = String(id || '').match(/^T-(\d{2})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/); if (!m) return null;
  return new Date('20' + m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + m[6] + '-03:00');
}
function beSenaVencida_(r, ss) {
  if (!/se[ñn]a pendiente/i.test(String(r.Estado || ''))) return false;
  const c = beCreado_(r.ID); if (!c) return false;
  return Date.now() - c.getTime() > beMinutosSena_(beCfg_(ss)) * 60000;
}
// Al abrir el panel: los turnos con seña vencida pasan a Cancelado (se puede deshacer desde el panel).
function beCancelarVencidas_(ss) {
  const sh = ss.getSheetByName('Turnos'); if (!sh) return 0;
  const h = nlEncabezados_(sh), ce = h.indexOf('Estado') + 1, cn = h.indexOf('Notas') + 1; let n = 0;
  nlLeer_(ss, 'Turnos').forEach(r => {
    if (!beSenaVencida_(r, ss)) return;
    sh.getRange(r.row_number, ce).setValue('Cancelado');
    if (cn) sh.getRange(r.row_number, cn).setValue(((r.Notas ? r.Notas + ' · ' : '') + 'Se canceló solo: la seña no llegó a tiempo').slice(0, 300));
    n++;
  });
  return n;
}

// ── Consentimiento ──
function beConsTexto_(cfg) { return String(cfg.consentimiento_texto || '').trim() || BE_CONS_DEFAULT; }
function beNotas_(b, S, panel) {
  let n = String((b && b.notas) || '').slice(0, 300);
  if (!panel && S && S.cons && b && b.consentimiento === true) n = (n ? n + ' · ' : '') + 'Consentimiento aceptado online el ' + beAhora_();
  return n.slice(0, 300);
}

// ── Packs ──
function bePacksDe_(ss, wa) {
  wa = beWa_(wa); if (!wa) return [];
  const ventas = nlLeer_(ss, 'Packs_Clientes').filter(r => beWa_(r.WhatsApp) === wa && String(r.Servicio || '').trim());
  if (!ventas.length) return [];
  const turnos = nlLeer_(ss, 'Turnos').filter(r => beWa_(r.WhatsApp) === wa && /^lleg/i.test(String(r.Estado || '')));
  const hoy = Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd');
  return ventas.map(r => {
    const desde = beFechaIso_(r.Desde) || '0000-00-00', vence = beFechaIso_(r.Vence) || '9999-12-31';
    const serv = beNorm_(r.Servicio), ses = tuNum_(r.Sesiones);
    const usadas = turnos.filter(t => beNorm_(t.Servicio) === serv && (beFechaIso_(t.Fecha) || '') >= desde && (beFechaIso_(t.Fecha) || '') <= vence).length;
    return { row: r.row_number, pack: String(r.Pack || r.Servicio), servicio: String(r.Servicio).trim(), sesiones: ses, usadas: Math.min(usadas, ses), restan: Math.max(0, ses - usadas), vence, vencido: vence < hoy };
  });
}
function bePackDe_(ss, wa, servicio) {
  if (!servicio || !ss.getSheetByName('Packs_Clientes')) return null;
  return bePacksDe_(ss, wa).filter(p => !p.vencido && beNorm_(p.servicio) === beNorm_(servicio))[0] || null;
}
// Escribe Usadas / Restan en Packs_Clientes para una clienta (o para todas si wa está vacío).
function bePacksActualizar_(ss, wa) {
  const sh = ss.getSheetByName('Packs_Clientes'); if (!sh) return 0;
  const h = nlEncabezados_(sh), cu = h.indexOf('Usadas') + 1, cr = h.indexOf('Restan') + 1; if (!cu || !cr) return 0;
  const was = wa ? [beWa_(wa)] : nlLeer_(ss, 'Packs_Clientes').map(r => beWa_(r.WhatsApp)).filter((x, i, a) => x && a.indexOf(x) === i);
  let n = 0;
  was.forEach(w => bePacksDe_(ss, w).forEach(p => { sh.getRange(p.row, cu).setValue(p.usadas); sh.getRange(p.row, cr).setValue(p.restan); n++; }));
  return n;
}
function beTrasEstado_(ss, fila, est) {
  try { if (fila && fila.WhatsApp && (est === 'Llegó' || fila.Estado === 'Llegó')) bePacksActualizar_(ss, fila.WhatsApp); } catch (e) { console.log('packs: ' + e); }
}

// ── Gift cards ──
function beCodigo_() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  for (let i = 0; i < 8; i++) s += a.charAt(Math.floor(Math.random() * a.length));
  return s.slice(0, 4) + '-' + s.slice(4);
}
// Completa código, saldo, vencimiento, estado y link en las filas nuevas. Devuelve cuántas tocó.
function beGiftCompletar_(ss, L) {
  const sh = ss.getSheetByName('Gift_Cards'); if (!sh || sh.getLastRow() < 4) return 0;
  const cfg = beCfg_(ss), dias = tuNum_(cfg.gift_vence_dias) || 90, h = nlEncabezados_(sh), col = k => h.indexOf(k) + 1;
  const hoy = Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM-dd'); let n = 0;
  nlLeer_(ss, 'Gift_Cards').forEach(r => {
    const monto = tuNum_(r.Monto); if (!monto) return;
    const set = {};
    let cod = String(r['Código'] || '').trim().toUpperCase();
    if (!cod) { cod = beCodigo_(); set['Código'] = cod; }
    if (String(r.Saldo || '').trim() === '') set.Saldo = monto;
    if (!String(r.Creada || '').trim()) set.Creada = beDmy_(hoy);
    if (!String(r.Vence || '').trim()) set.Vence = beDmy_(beIsoMasDias_(dias));
    const venc = beFechaIso_(set.Vence || r.Vence), saldo = set.Saldo !== undefined ? set.Saldo : tuNum_(r.Saldo);
    const est = saldo <= 0 ? 'Usada' : (venc && venc < hoy ? 'Vencida' : 'Activa');
    if (String(r.Estado || '') !== est) set.Estado = est;
    const base = beLinkPagina_(L), link = base + (base.indexOf('?') > -1 ? '&' : '?l=' + L.slug + '&') + 'gc=' + encodeURIComponent(cod);
    if (String(r.Link || '') !== link) set.Link = link;
    Object.keys(set).forEach(k => { if (col(k)) sh.getRange(r.row_number, col(k)).setValue(set[k]); });
    if (Object.keys(set).length) n++;
  });
  return n;
}
function beGift_(ss, cod) {
  cod = String(cod || '').trim().toUpperCase(); if (!/^[A-Z0-9-]{4,20}$/.test(cod)) return null;
  return nlLeer_(ss, 'Gift_Cards').find(r => String(r['Código'] || '').trim().toUpperCase() === cod) || null;
}
function beGiftMontos_(cfg) {
  return String(cfg.gift_montos || '').split(/[,;\/]/).map(x => tuNum_(x)).filter(x => x > 0).slice(0, 6);
}

// ── Página: filas nuevas ──
function bePacksVenta_(ss) {
  return nlLeer_(ss, 'Packs').filter(r => String(r.Pack || '').trim() && tuSi_(r.Activo === '' ? 'Sí' : r.Activo))
    .map(r => ({ pack: String(r.Pack).trim(), servicio: String(r.Servicio || '').trim(), sesiones: tuNum_(r.Sesiones), precio: tuNum_(r.Precio), vence: tuNum_(r['Vence (días)']), desc: String(r['Descripción'] || '').trim() }));
}
function beFilas_(D, L, fila) {
  try {
    const T = tuLocales_()[L.slug]; if (!T) return '';
    const ss = SpreadsheetApp.openById(T.sheet), packs = ss.getSheetByName('Packs') ? bePacksVenta_(ss) : [], montos = beGiftMontos_(D.cfg);
    const gift = !!ss.getSheetByName('Gift_Cards') && montos.length > 0;
    const fx = typeof xtFilaActiva_ === 'function' && xtFilaActiva_(D) ? fila('?l=' + encodeURIComponent(L.slug) + '&fila=1', 'cal', 'Fila sin turno', (function () { const e = typeof tuAbiertoAhora_ === 'function' ? tuAbiertoAhora_(D) : { on: true }; return e.on ? 'Anotate y mirá cuántos tenés adelante' : String(e.txt || 'Cerrada ahora').replace('Cerrado · ', 'Cerrada ahora · ').replace('Cerrado por hoy', 'Cerrada por hoy'); })()) : '';
    if (!packs.length && !gift) return fx;
    const sub = [packs.length ? packs.length + (packs.length === 1 ? ' pack' : ' packs') : '', gift ? 'gift cards desde ' + bePlata_(Math.min.apply(null, montos)) : ''].filter(String).join(' · ');
    const ab = D.barber || D.cancha;
    return fx + fila('?l=' + encodeURIComponent(L.slug) + '&be=regalos', 'lista', packs.length && gift ? (ab ? 'Abonos y gift cards' : 'Packs y gift cards') : (packs.length ? (ab ? 'Abono mensual' : 'Packs de sesiones') : 'Gift cards para regalar'), sub.replace(/ packs?\b/, ab ? ' abono' + (packs.length === 1 ? '' : 's') : '$&'));
  } catch (e) { console.log('beFilas_: ' + e); return ''; }
}

// ── Páginas propias: packs y gift cards (?be=regalos) y tarjeta de regalo (?gc=CODIGO) ──
function beHtmlBase_(D, titulo, cuerpo) {
  const TM = tuTema_(D), c = TM.color || '#6E8B74';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="${c}">
<title>${tuE_(titulo)}</title><link href="https://fonts.googleapis.com/css2?${TM.fuente || 'family=DM+Sans:wght@400;500;600;700'}&display=swap" rel="stylesheet">
<style>:root{--c:${c}}*{box-sizing:border-box}body{margin:0;background:#FBF8F5;color:#2A2522;font-family:'DM Sans','Montserrat',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.w{max-width:520px;margin:0 auto;padding:28px 18px 48px}.top{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--c);font-weight:600}
h1{font-family:'Fraunces',Georgia,serif;font-weight:500;font-size:30px;line-height:1.15;margin:6px 0 6px}p.s{margin:0 0 22px;color:#6F655E;font-size:15px;line-height:1.5}
h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#8A7F77;margin:28px 0 10px;font-weight:600}
.it{background:#fff;border:1px solid #EEE6DF;border-radius:16px;padding:16px;margin-bottom:10px;display:flex;gap:12px;align-items:center}
.it .t{flex:1}.it b{display:block;font-size:16px;font-weight:600}.it small{display:block;color:#7C726B;font-size:13px;margin-top:3px;line-height:1.4}
.pr{font-weight:700;white-space:nowrap}.bt{display:inline-block;background:var(--c);color:#fff;text-decoration:none;border-radius:999px;padding:11px 18px;font-weight:600;font-size:14px;border:0}
.bt.l{background:transparent;color:var(--c);border:1.5px solid var(--c)}.mt{display:flex;flex-wrap:wrap;gap:8px}.vol{display:inline-block;margin-top:26px;color:#7C726B;font-size:14px}
.card{position:relative;border-radius:22px;padding:26px 24px;color:#fff;background:linear-gradient(135deg,var(--c),color-mix(in srgb,var(--c) 55%,#1d1a18));box-shadow:0 18px 40px -18px rgba(0,0,0,.45);overflow:hidden;aspect-ratio:1.6/1;display:flex;flex-direction:column;justify-content:space-between}
.card:after{content:'';position:absolute;right:-60px;top:-60px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.12)}
.card .n{font-size:13px;letter-spacing:.16em;text-transform:uppercase;opacity:.9}.card .m{font-family:'Fraunces',Georgia,serif;font-size:44px;font-weight:500;line-height:1}
.card .p{font-size:15px;opacity:.95}.cod{font-family:ui-monospace,Menlo,monospace;font-size:20px;letter-spacing:.12em;background:#fff;border:1px dashed var(--c);color:#2A2522;border-radius:12px;padding:12px;text-align:center;margin:18px 0 8px}
.dt{display:flex;justify-content:space-between;font-size:14px;color:#6F655E;padding:8px 0;border-bottom:1px solid #EEE6DF}.dt b{color:#2A2522}.est{font-weight:700}
</style></head><body><div class="w">${cuerpo}</div></body></html>`;
}
function beHtmlRegalos_(ss, D, L) {
  const cfg = D.cfg, wa = beWa_(cfg.whatsapp_local), nom = cfg.nombre_local || '', packs = ss.getSheetByName('Packs') ? bePacksVenta_(ss) : [], montos = beGiftMontos_(cfg);
  const waLink = t => wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(t) : '#';
  let h = `<div class="top">${tuE_(nom)}</div><h1>${D.barber || D.cancha ? 'Abonos y gift cards' : 'Packs y gift cards'}</h1><p class="s">${D.barber || D.cancha ? 'Pagá una vez por mes y venís sin pensar en la seña, o regalale a alguien. Lo coordinamos por WhatsApp.' : 'Ahorrá con un pack de sesiones o regalale un mimo a alguien. Lo coordinamos por WhatsApp.'}</p>`;
  if (packs.length) {
    h += '<h2>' + (D.barber || D.cancha ? 'Abonos del mes' : 'Packs de sesiones') + '</h2>' + packs.map(p => `<div class="it"><div class="t"><b>${tuE_(p.pack)}</b><small>${p.sesiones ? p.sesiones + ' sesiones' : ''}${p.servicio ? ' de ' + tuE_(p.servicio) : ''}${p.vence ? ' · para usar en ' + p.vence + ' días' : ''}${p.desc ? '<br>' + tuE_(p.desc) : ''}</small></div><div style="text-align:right"><div class="pr">${p.precio ? bePlata_(p.precio) : ''}</div><a class="bt" style="margin-top:8px" target="_blank" rel="noopener" href="${tuE_(waLink('Hola! Quiero el ' + p.pack + (p.precio ? ' (' + bePlata_(p.precio) + ')' : '') + '. ¿Cómo lo pago?'))}">Lo quiero</a></div></div>`).join('');
  }
  if (montos.length && ss.getSheetByName('Gift_Cards')) {
    h += `<h2>Gift cards</h2><div class="it"><div class="t"><b>Regalá ${tuE_(nom)}</b><small>Elegí el monto, nos pasás para quién es y te mandamos la tarjeta digital con su código. Vale ${tuNum_(cfg.gift_vence_dias) || 90} días para cualquier servicio.</small><div class="mt" style="margin-top:12px">` +
      montos.map(m => `<a class="bt l" target="_blank" rel="noopener" href="${tuE_(waLink('Hola! Quiero regalar una gift card de ' + bePlata_(m) + '. Es para: '))}">${bePlata_(m)}</a>`).join('') + '</div></div></div>';
  }
  if (!packs.length && !montos.length) h += '<p class="s">Por ahora no hay packs ni gift cards.</p>';
  h += `<a class="vol" href="${tuE_(beLinkPagina_(L))}">← Volver a ${tuE_(nom)}</a>`;
  return beHtmlBase_(D, 'Packs y gift cards · ' + nom, h);
}
function beHtmlGift_(ss, D, L, cod) {
  const cfg = D.cfg, nom = cfg.nombre_local || '', g = beGift_(ss, cod);
  if (!g) return beHtmlBase_(D, nom, `<div class="top">${tuE_(nom)}</div><h1>No encontramos esa gift card</h1><p class="s">Revisá el código o escribinos por WhatsApp.</p><a class="vol" href="${tuE_(beLinkPagina_(L))}">← Ir a ${tuE_(nom)}</a>`);
  const saldo = tuNum_(g.Saldo === '' ? g.Monto : g.Saldo), est = String(g.Estado || 'Activa');
  const reservar = beLinkPagina_(L) + '#turno';
  const h = `<div class="top">Gift card</div><h1 style="margin-bottom:18px">Un regalo para vos${g.Para ? ', ' + tuE_(String(g.Para).split(' ')[0]) : ''}</h1>
<div class="card"><div class="n">${tuE_(nom)}</div><div><div class="m">${bePlata_(tuNum_(g.Monto))}</div><div class="p" style="margin-top:8px">${g.Para ? 'Para ' + tuE_(g.Para) : ''}${g.De ? (g.Para ? ' · ' : '') + 'De ' + tuE_(g.De) : ''}</div></div></div>
<div class="cod">${tuE_(String(g['Código']).toUpperCase())}</div>
${g.Mensaje ? `<p class="s" style="margin:14px 0;font-style:italic">“${tuE_(g.Mensaje)}”</p>` : ''}
<div class="dt"><span>Saldo</span><b>${bePlata_(saldo)}</b></div><div class="dt"><span>Vence</span><b>${tuE_(g.Vence || '')}</b></div><div class="dt"><span>Estado</span><b class="est">${tuE_(est)}</b></div>
<p class="s" style="margin-top:16px">Mostrá este código cuando vengas. Sirve para cualquier servicio de ${tuE_(nom)}.</p>
${/activa/i.test(est) ? `<a class="bt" href="${tuE_(reservar)}">Reservar turno</a>` : ''}`;
  return beHtmlBase_(D, 'Gift card · ' + nom, h);
}

// ── Enrutador (desde tuManejar_) ──
function beManejar_(q, b, T, ss, D, L, lock) {
  if (typeof xtManejar_ === 'function') { const rx = xtManejar_(q, b, T, ss, D, L, lock); if (rx) return rx; } // Extras_Turnos.gs: fila y clientes repetidos
  const accion = String(b.accion || '');
  if (accion) return null;
  try {
    if (q.gc) return { html: beHtmlGift_(ss, D, L, q.gc), titulo: 'Gift card' };
    if (q.be === 'regalos') return { html: beHtmlRegalos_(ss, D, L), titulo: 'Packs y gift cards' };
    if ((q.vista === 'salon' || q.vista === 'panel') && String(q.k || '') === String(D.cfg.codigo_panel || '-')) {
      // Mantenimiento liviano al abrir el panel.
      beCancelarVencidas_(ss); beGiftCompletar_(ss, L);
    }
  } catch (e) { console.log('beManejar_: ' + (e && e.stack || e)); }
  return null;
}

// ── Migración (solo editor) ──
const BE_CFG_FILAS = [
  ['sena_alias', 'Alias o CBU para la seña', '', 'Se muestra al reservar un servicio con seña.'],
  ['sena_link', 'Link de pago de Mercado Pago (opcional)', '', 'Un link de cobro tuyo (https://...). Si está, aparece el botón "Pagar la seña".'],
  ['sena_minutos', 'Minutos para mandar la seña', 60, 'Si no llega, el horario se libera solo.'],
  ['consentimiento_texto', 'Texto del consentimiento', '', 'Para los servicios con Consentimiento = Sí. Vacío = texto general.'],
  ['gift_montos', 'Montos de gift card', '', 'Ej.: 20000, 35000, 50000. Vacío = no se ofrecen.'],
  ['gift_vence_dias', 'Validez de la gift card (días)', 90, ''],
  ['sena_desde_min', 'Seña solo para servicios de (minutos o más)', '', 'Ej.: 90. Con "Seña automática" cargada, los servicios de esa duración o más piden seña. La columna Seña ($) de Servicios siempre manda.'],
  ['sena_auto', 'Seña automática', '', 'Monto fijo (ej.: 5000) o porcentaje del precio (ej.: 20%). Vacío = solo la seña de cada servicio.'],
  ['fila_activa', 'Fila sin turno', '', 'Sí = los clientes se anotan en la fila virtual desde la página (?fila=1) y vos la manejás desde el panel (botón Fila).'],
  ['fila_min_persona', 'Minutos por persona en la fila', '', 'Para calcular la espera. Vacío = lo que dura el corte.'],
  ['fila_max', 'Máximo de personas en la fila', 25, ''],
  ['aviso_service', 'Mensaje para volver a llamar', '', 'Lo usa el panel en "Para volver a llamar". Podés usar {nombre}, {servicio}, {semanas} y {link}. Vacío = mensaje general.']
];
const BE_HOJAS = [
  ['Packs', 'Packs de sesiones', 'Lo que vendés en packs. Se muestra en la página, en "Packs y gift cards".',
    ['Pack', 'Servicio', 'Sesiones', 'Precio', 'Vence (días)', 'Descripción', 'Activo'], [200, 200, 90, 110, 110, 260, 80]],
  ['Packs_Clientes', 'Packs vendidos', 'Una fila por pack que compró cada clienta. "Usadas" y "Restan" se completan solas con los turnos que marcás como Llegó.',
    ['WhatsApp', 'Nombre', 'Pack', 'Servicio', 'Sesiones', 'Desde', 'Vence', 'Usadas', 'Restan', 'Pagado', 'Notas'], [140, 160, 180, 180, 80, 100, 100, 80, 80, 100, 220]],
  ['Gift_Cards', 'Gift cards', 'Cargá Para, De y Monto. El código, el saldo, el vencimiento y el link se completan solos al abrir el panel. Mandá el link a quien la regaló.',
    ['Código', 'Para', 'De', 'Monto', 'Saldo', 'Mensaje', 'Creada', 'Vence', 'Estado', 'Link', 'Notas'], [120, 150, 150, 100, 100, 240, 100, 100, 90, 300, 200]]
];
function beColumnasServicios_(ss) {
  const sh = ss.getSheetByName('Servicios'); if (!sh) return 0;
  let n = 0;
  [['Seña ($)', 'Monto de la seña para reservar online. Vacío = sin seña.'], ['Consentimiento', 'Sí = al reservar hay que aceptar el consentimiento (Configuración).']].forEach(([t, nota]) => {
    const h = nlEncabezados_(sh); if (h.indexOf(t) >= 0) return;
    const ult = h.filter(String).length;
    if (sh.getMaxColumns() <= ult) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
    sh.getRange(3, ult).copyTo(sh.getRange(3, ult + 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(3, ult + 1).setValue(t).setNote(nota);
    const rg = sh.getRange(4, ult + 1, Math.max(1, sh.getMaxRows() - 3), 1).clearDataValidations();
    if (t === 'Consentimiento') rg.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Sí', 'No'], true).setAllowInvalid(true).build());
    sh.setColumnWidth(ult + 1, t === 'Consentimiento' ? 130 : 100); n++;
  });
  return n;
}
function beFilasConfig_(ss) {
  const sh = ss.getSheetByName('Configuración'); if (!sh) return 0;
  const v = sh.getRange(1, 1, sh.getLastRow(), 2).getDisplayValues(), claves = v.map(r => r[0]);
  const faltan = BE_CFG_FILAS.filter(f => claves.indexOf(f[0]) < 0); if (!faltan.length) return 0;
  let sec = -1, fil = -1;
  v.forEach((r, i) => { if (i >= 3 && !r[0] && r[1] && sec < 0) sec = i + 1; if (i >= 3 && r[0] && fil < 0) fil = i + 1; });
  let at = sh.getLastRow() + 1;
  if (sh.getMaxRows() < at + faltan.length + 1) sh.insertRowsAfter(sh.getMaxRows(), faltan.length + 2);
  if (claves.indexOf('sena_alias') < 0 && claves.indexOf('gift_montos') < 0) {
    if (sec > 0) sh.getRange(sec, 1, 1, sh.getLastColumn()).copyTo(sh.getRange(at, 1, 1, sh.getLastColumn()), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(at, 2).setValue('Seña, packs y regalos'); at++;
  }
  faltan.forEach(f => {
    if (fil > 0) sh.getRange(fil, 1, 1, sh.getLastColumn()).copyTo(sh.getRange(at, 1, 1, sh.getLastColumn()), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(at, 1, 1, 4).clearDataValidations().setValues([f]); at++;
  });
  return faltan.length;
}
function beHojas_(ss) {
  let n = 0;
  const ref = ss.getSheetByName('Servicios');
  BE_HOJAS.forEach(([nom, tit, ayuda, cols, anchos]) => {
    if (ss.getSheetByName(nom)) return;
    const sh = ss.insertSheet(nom);
    if (sh.getMaxColumns() > cols.length) sh.deleteColumns(cols.length + 1, sh.getMaxColumns() - cols.length);
    if (sh.getMaxRows() > 104) sh.deleteRows(105, sh.getMaxRows() - 104);
    if (ref) {
      ref.getRange(1, 1, 3, 1).copyTo(sh.getRange(1, 1, 3, cols.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      ref.getRange(4, 2, 1, 1).copyTo(sh.getRange(4, 1, 100, cols.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    }
    sh.getRange(1, 1).setValue(tit); sh.getRange(2, 1).setValue(ayuda); sh.getRange(3, 1, 1, cols.length).setValues([cols]);
    sh.getRange(4, 1, 100, cols.length).clearDataValidations();
    anchos.forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.setFrozenRows(3); sh.setHiddenGridlines(true);
    if (nom === 'Packs') sh.getRange(4, cols.indexOf('Activo') + 1, 100, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Sí', 'No'], true).build());
    if (nom === 'Packs_Clientes') sh.getRange(4, cols.indexOf('Usadas') + 1, 100, 2).setBackground('#F4F1EE');
    if (nom === 'Gift_Cards') sh.getRange(4, cols.indexOf('Estado') + 1, 100, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Activa', 'Usada', 'Vencida', 'Anulada'], true).setAllowInvalid(true).build());
    n++;
  });
  return n;
}
// Suma "Seña pendiente" a la lista de Estado de Turnos (con color ámbar). Sin esto la hoja rechaza el estado.
function beEstadoLista_(ss) {
  const sh = ss.getSheetByName('Turnos'); if (!sh) return 0;
  const c = nlEncabezados_(sh).indexOf('Estado') + 1; if (!c) return 0;
  const rg = sh.getRange(4, c, Math.max(1, sh.getMaxRows() - 3), 1);
  const dv = rg.getDataValidation();
  let lista = ['Confirmado', 'Llegó', 'No vino', 'Cancelado'];
  if (dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) lista = dv.getCriteriaValues()[0].slice();
  if (lista.indexOf('Seña pendiente') > -1) return 0;
  lista.splice(1, 0, 'Seña pendiente');
  rg.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(false).build());
  const reglas = sh.getConditionalFormatRules();
  reglas.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Seña pendiente').setBackground('#FCEBC7').setFontColor('#8A5A00').setRanges([rg]).build());
  sh.setConditionalFormatRules(reglas);
  return 1;
}
function beMigrar_(id) {
  const ss = SpreadsheetApp.openById(id);
  return 'servicios +' + beColumnasServicios_(ss) + ', config +' + beFilasConfig_(ss) + ', hojas +' + beHojas_(ss) + ', estado +' + beEstadoLista_(ss);
}
function beMigrarTodo() {
  CacheService.getScriptCache().remove('tu_locales');
  const ids = {}, pl = nlProp_('TURNOS_PLANTILLA_ID'); if (pl) ids[pl] = 'plantilla';
  const L = tuLocales_(); Object.keys(L).forEach(s => { ids[L[s].sheet] = s; });
  Object.keys(ids).forEach(id => { try { Logger.log(ids[id] + ': ' + beMigrar_(id)); } catch (e) { Logger.log(ids[id] + ': ERROR ' + e); } });
}

// Solo editor: prueba de lectura sin escribir (usa Salvia, ficticia).
function probarBelleza() {
  const T = tuLocales_()['salvia-estetica']; const ss = SpreadsheetApp.openById(T.sheet), D = tuDatos_(ss);
  Logger.log(JSON.stringify(D.servicios.slice(0, 3).map(s => ({ n: s.nombre, sena: s.sena, cons: s.cons }))));
  Logger.log(beMensaje_('Te esperamos.', D.cfg, { nombre: 'Limpieza facial profunda', sena: 5000 }, false, ss, '5491100000801'));
  Logger.log(JSON.stringify(bePacksDe_(ss, '5491100000801')));
}
