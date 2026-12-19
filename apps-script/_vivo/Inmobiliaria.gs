// ─────────────────────────────────────────────────────────────
// Nodelico · Inmobiliaria comercial (12/12/2026). Prefijo im. Se apoya en Alquileres.gs (aq*).
// Suma a la administración de alquileres la parte comercial de una inmobiliaria:
//  1. Cartera en venta y alquiler: columnas nuevas en Propiedades (operación, precio de venta, m², dormitorios, baños,
//     cochera, apto crédito, mascotas, varias fotos, video, requisitos). Fotos a Drive desde el panel.
//  2. Página: catálogo con filtros y ficha de cada propiedad (galería, datos, mapa de la zona, consultar por WhatsApp
//     con el código, "Quiero visitarla", compartir). Link directo: <página>#p=P07.
//  3. Interesados (pestaña nueva): quien consulta por la página, por el bot o a mano. Embudo Nuevo → Calificado →
//     Visita agendada → Visitó → Oferta → Cerrado / Perdido, origen (Zonaprop, Argenprop, ML, Instagram, web) y
//     requisitos que el bot va anotando solo (garantía, ingresos, mascotas, mudanza, forma de pago, presupuesto).
//  4. Cruce: para cada propiedad, los interesados que buscan algo así, con el mensaje listo para mandar.
//  5. Opinión después de la visita (link corto que el interesado completa) e informe al propietario
//     (consultas, visitas, opiniones y ofertas de su propiedad).
//  6. Bot: conoce toda la cartera por código, pide requisitos antes de la visita y la agenda con la agenda de siempre.
// Ganchos: Alquileres.gs (aqManejar_, aqHtmlPagina_, aqHtmlPanel_, aqBotContexto_) y Bot.gs (botLocal_ → imAnotar_).
// Datos personales: nombre, WhatsApp y lo que la persona cuenta para alquilar o comprar (Ley 25.326); se borra a pedido.
// Solo editor: crearDemoInmobiliaria() arma la demo "Inmobiliaria Ficticia" (datos ficticios).
// ─────────────────────────────────────────────────────────────
const IM_PROP_COLS = ['Operación', 'Precio venta', 'Moneda', 'm² totales', 'm² cubiertos', 'Dormitorios', 'Baños', 'Cochera', 'Antigüedad', 'Apto crédito', 'Acepta mascotas',
  'Amenities', 'Fotos (links)', 'Video (link)', 'Requisitos', 'Publicada desde'];
const IM_INT_COLS = ['ID', 'Fecha', 'Nombre', 'WhatsApp', 'Origen', 'Operación', 'Propiedad', 'Zona', 'Ambientes', 'Presupuesto', 'Garantía', 'Ingresos', 'Mascotas', 'Mudanza',
  'Forma de pago', 'Estado', 'Próximo seguimiento', 'Opinión', 'Puntaje', 'Interés', 'Conversación', 'Notas'];
const IM_ESTADOS = ['Nuevo', 'Calificado', 'Visita agendada', 'Visitó', 'Oferta', 'Cerrado', 'Perdido'];
const IM_ORIGENES = ['WhatsApp', 'Página', 'Zonaprop', 'Argenprop', 'MercadoLibre', 'Instagram', 'Cartel', 'Recomendación', 'Otro'];
const IM_OPS = ['Alquiler', 'Venta', 'Alquiler y venta', 'Temporario'];
const IM_PROP_ESTADOS = ['Disponible', 'Reservada', 'Alquilada', 'Vendida', 'No disponible'];
const IM_BARRIOS = ['palermo', 'belgrano', 'nunez', 'colegiales', 'coghlan', 'saavedra', 'villa urquiza', 'villa crespo', 'caballito', 'almagro', 'recoleta', 'barrio norte', 'retiro',
  'san telmo', 'puerto madero', 'villa devoto', 'villa del parque', 'flores', 'floresta', 'chacarita', 'boedo', 'balvanera', 'once', 'nunez', 'vicente lopez', 'olivos', 'martinez',
  'san isidro', 'tigre', 'nordelta', 'pilar', 'ramos mejia', 'haedo', 'moron', 'lomas de zamora', 'banfield', 'adrogue', 'quilmes', 'la plata', 'villa ortuzar', 'parque chas', 'agronomia'];

function imActivo_(ss, D, slug) {
  if (!aqActivo_(ss, D)) return false;
  if (/^no$/i.test(String(D.cfg.im_comercial || '').trim())) return false;
  return !aqEsDuenio_(D, slug || D.slug || '');
}
function imAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function imTk_(slug, id) { return tuCodigo_('im|' + slug + '|' + id); }
function imNum_(v) { const m = String(v == null ? '' : v).replace(/\./g, '').replace(',', '.').match(/\d+(\.\d+)?/); return m ? +m[0] : 0; }
function imUsd_(n) { return 'U$S ' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

// ── Planilla: columnas nuevas en Propiedades y pestaña Interesados (una vez por planilla) ──
function imPreparar_(ss) {
  const hecho = [], sh = ss.getSheetByName('Propiedades'); if (!sh) return hecho;
  const h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  IM_PROP_COLS.forEach(c => { if (h.indexOf(c) < 0) { const k = sh.getLastColumn() + 1; if (sh.getMaxColumns() < k) sh.insertColumnAfter(sh.getMaxColumns()); sh.getRange(3, k).setValue(c).setFontWeight('bold'); h.push(c); hecho.push('Propiedades › ' + c); } });
  if (!ss.getSheetByName('Interesados')) {
    const prev = C.accent; C.accent = '#1F5C4D';
    try { tabla(ss, 'Interesados', 'Interesados', 'Personas que consultaron por una propiedad (página, bot o a mano). El bot completa los requisitos solo. Datos mínimos y solo para esta búsqueda (Ley 25.326): si alguien pide que lo borres, borrá la fila.', [
      { n: 'ID', w: 120, muted: true }, { n: 'Fecha', w: 120, textoPlano: true }, { n: 'Nombre', w: 160, bold: true }, { n: 'WhatsApp', w: 140, textoPlano: true }, { n: 'Origen', w: 110 },
      { n: 'Operación', w: 90 }, { n: 'Propiedad', w: 90 }, { n: 'Zona', w: 130 }, { n: 'Ambientes', w: 90 }, { n: 'Presupuesto', w: 120 }, { n: 'Garantía', w: 140 }, { n: 'Ingresos', w: 150 },
      { n: 'Mascotas', w: 90 }, { n: 'Mudanza', w: 120 }, { n: 'Forma de pago', w: 140 },
      { n: 'Estado', w: 130, estados: { 'Nuevo': C.yellow, 'Calificado': C.blue, 'Visita agendada': C.blue, 'Visitó': C.orange, 'Oferta': C.orange, 'Cerrado': C.green, 'Perdido': C.grey } },
      { n: 'Próximo seguimiento', w: 130, textoPlano: true }, { n: 'Opinión', w: 260, wrap: true }, { n: 'Puntaje', w: 80, num: true }, { n: 'Interés', w: 110 }, { n: 'Conversación', w: 320, wrap: true },
      { n: 'Notas', w: 260, wrap: true }], [], {}); }
    finally { C.accent = prev; }
    hecho.push('Interesados');
  }
  return hecho;
}
function imPrepararUnaVez_(ss) {
  const k = 'im_prep_' + ss.getId(), c = CacheService.getScriptCache();
  if (c.get(k)) return; imPreparar_(ss); c.put(k, '1', 6 * 3600);
}

// ── Lectura ──
function imFotos_(s) { return String(s || '').split(/[\s,|]+/).filter(u => /^https:\/\//.test(u)).slice(0, 12); }
function imCartera_(ss) {
  return nlLeer_(ss, 'Propiedades').filter(r => r.ID).map(r => {
    const fotos = imFotos_(r['Fotos (links)']), f1 = /^https:\/\//.test(String(r['Foto (link)'] || '')) ? String(r['Foto (link)']).trim() : '';
    if (f1 && fotos.indexOf(f1) < 0) fotos.unshift(f1);
    const op = IM_OPS.indexOf(String(r['Operación'] || '').trim()) >= 0 ? String(r['Operación']).trim() : 'Alquiler';
    return { id: String(r.ID).trim(), dir: String(r['Dirección'] || '').trim(), uni: String(r.Unidad || '').trim(), zona: String(r.Zona || '').trim(), tipo: String(r.Tipo || '').trim() || 'Propiedad',
      amb: tuNum_(r.Ambientes), duenio: String(r.Propietario || '').trim(), waD: tuWa_(r['WhatsApp propietario']), estado: String(r.Estado || '').trim() || 'Disponible',
      precio: aqPlata_(r['Alquiler pedido']), exp: aqPlata_(r.Expensas), desc: String(r['Descripción'] || '').trim(), publicar: tuSi_(r.Publicar), op,
      venta: aqPlata_(r['Precio venta']), moneda: /\$|ars|peso/i.test(String(r.Moneda || '')) && !/u\$s|usd/i.test(String(r.Moneda || '')) ? 'ARS' : 'USD',
      m2t: imNum_(r['m² totales']), m2c: imNum_(r['m² cubiertos']), dorm: tuNum_(r.Dormitorios), banos: tuNum_(r['Baños']), cochera: String(r.Cochera || '').trim(),
      antig: String(r['Antigüedad'] || '').trim(), credito: tuSi_(r['Apto crédito']), mascotas: tuSi_(r['Acepta mascotas']), amen: String(r.Amenities || '').trim(),
      fotos, video: /^https:\/\//.test(String(r['Video (link)'] || '')) ? String(r['Video (link)']).trim() : '', req: String(r.Requisitos || '').trim(),
      desde: aqIso_(r['Publicada desde']), row: r.row_number };
  });
}
function imEsVenta_(p) { return /venta/i.test(p.op); }
function imEsAlq_(p) { return /alquiler|temporario/i.test(p.op); }
function imTitulo_(p) { return p.tipo + (p.amb ? ' · ' + p.amb + (p.amb === 1 ? ' ambiente' : ' ambientes') : ''); }
function imPrecioTxt_(p) {
  const v = imEsVenta_(p) && p.venta ? (p.moneda === 'ARS' ? tuPlata_(p.venta) : imUsd_(p.venta)) : '', a = imEsAlq_(p) && p.precio ? tuPlata_(p.precio) + ' por mes' : '';
  return [v, a].filter(Boolean).join(' o ') || 'Consultar precio';
}
// Solo lo que se puede mostrar en la página (nunca la dirección exacta, el dueño ni su WhatsApp).
function imPublica_(p) {
  return { id: p.id, op: p.op, tipo: p.tipo, zona: p.zona, amb: p.amb, dorm: p.dorm, banos: p.banos, m2t: p.m2t, m2c: p.m2c, cochera: p.cochera, antig: p.antig, credito: p.credito,
    mascotas: p.mascotas, amen: p.amen, fotos: p.fotos, video: p.video, req: p.req, desc: p.desc.slice(0, 1200), precio: p.precio, exp: p.exp, venta: p.venta, moneda: p.moneda,
    res: /reservada/i.test(p.estado) };
}
function imVisibles_(cart) { return cart.filter(p => p.publicar && /disponible|reservada/i.test(p.estado)); }

function imInteresados_(ss) {
  return nlLeer_(ss, 'Interesados').filter(r => r.ID).map(r => ({ id: String(r.ID), fecha: String(r.Fecha || ''), nombre: String(r.Nombre || '').trim(), wa: tuWa_(r.WhatsApp),
    origen: String(r.Origen || '').trim() || 'WhatsApp', op: String(r['Operación'] || '').trim(), prop: String(r.Propiedad || '').trim().toUpperCase(), zona: String(r.Zona || '').trim(),
    amb: tuNum_(r.Ambientes), pres: String(r.Presupuesto || '').trim(), gar: String(r['Garantía'] || '').trim(), ing: String(r.Ingresos || '').trim(), masc: String(r.Mascotas || '').trim(),
    mud: String(r.Mudanza || '').trim(), pago: String(r['Forma de pago'] || '').trim(), estado: IM_ESTADOS.indexOf(String(r.Estado || '').trim()) >= 0 ? String(r.Estado).trim() : 'Nuevo',
    seg: aqIso_(r['Próximo seguimiento']), opinion: String(r['Opinión'] || '').trim(), puntaje: tuNum_(r.Puntaje), interes: String(r['Interés'] || '').trim(),
    conv: String(r['Conversación'] || ''), notas: String(r.Notas || ''), row: r.row_number }));
}
// Presupuesto: "U$S 120.000", "hasta 800 mil", "650000" → { n, usd }
function imPres_(s, op) {
  const t = botNorm_(s); if (!t) return null;
  const m = t.match(/(\d[\d.,]*)\s*(mil|k|lucas|millones?|palos?)?/); if (!m) return null;
  let n = +m[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.') || 0;
  if (/^(mil|k|lucas)$/.test(m[2] || '')) n *= 1000; if (/^(millon|millones|palo|palos)$/.test(m[2] || '')) n *= 1e6;
  const usd = /u\$?s|usd|dolar|verdes/.test(t) || (/venta|compra/i.test(op || '') && !/\$\s*\d|pesos/.test(t) && n < 3e6);
  return n ? { n, usd } : null;
}
// ¿La propiedad le sirve a este interesado? Operación, zona, ambientes y presupuesto (10 % de margen).
function imCoincide_(i, p) {
  if (!/disponible|reservada/i.test(p.estado)) return false;
  const quiereVenta = /venta|compra/i.test(i.op), quiereAlq = /alquiler|temporario/i.test(i.op);
  if (quiereVenta && !imEsVenta_(p)) return false;
  if (quiereAlq && !imEsAlq_(p)) return false;
  if (!quiereVenta && !quiereAlq && !i.prop) return false;
  if (i.zona) { const z = botNorm_(p.zona), zs = botNorm_(i.zona).split(/\s*(?:,|\/|\by\b)\s*/).filter(Boolean); if (zs.length && !zs.some(x => z.indexOf(x) >= 0 || x.indexOf(z) >= 0)) return false; }
  if (i.amb && p.amb && p.amb < i.amb) return false;
  const pr = imPres_(i.pres, i.op);
  if (pr) {
    if (pr.usd) { if (imEsVenta_(p) && p.moneda === 'USD' && p.venta && p.venta > pr.n * 1.1) return false; }
    else if (quiereAlq || !quiereVenta) { if (p.precio && p.precio > pr.n * 1.1) return false; }
  }
  if (i.masc === 'Sí' && imEsAlq_(p) && !p.mascotas && !quiereVenta) return false;
  return true;
}

// ── Router (lo llama aqManejar_) ──
function imManejar_(accion, b, T, ss, D, L, lock) {
  D.slug = T.slug;
  if (!imActivo_(ss, D, T.slug)) return { ok: false, error: 'Este local no tiene la parte comercial activa.' };
  imPrepararUnaVez_(ss);
  if (accion === 'im_consulta') return lock(() => imConsulta_(b, T, ss, D, L));
  if (accion === 'im_opinion_ver') return imOpinionVer_(b, T, ss);
  if (accion === 'im_opinion') return lock(() => imOpinion_(b, T, ss, D, L));
  if (accion === 'panel_im_todo') return imTodo_(T, ss, D, L);
  if (accion === 'panel_im_informe') return imInforme_(b, T, ss, D, L);
  if (accion === 'panel_im_foto') return lock(() => imFoto_(b, T, ss));
  // Ficha completa de la propiedad (AlquileresDuenio.gs), igual que la del propietario. La ficha y las partes de video van sin candado.
  const fi = accion.match(/^panel_im_(ficha|ev_foto|ev_iniciar|ev_parte|ev_ver|ev_quitar|ev_pagina)$/);
  if (fi && typeof dnPanel_ === 'function') { const a = 'panel_aq_' + fi[1]; return /^(ficha|ev_parte|ev_ver)$/.test(fi[1]) ? dnPanel_(a, b, T, ss, D, L) : lock(() => dnPanel_(a, b, T, ss, D, L)); }
  return lock(() => imPanelGuardar_(accion, b, T, ss, D, L));
}

// ── Página: consulta y opinión ──
function imConsulta_(b, T, ss, D, L) {
  const nombre = aqTxt_(b.nombre, 80), wa = tuWa_(b.wa), cart = imCartera_(ss), p = cart.find(x => x.id === String(b.prop || '').toUpperCase() && x.publicar);
  if (nombre.length < 2) return { ok: false, error: 'Poné tu nombre.' };
  if (wa.length < 8) return { ok: false, error: 'Poné tu WhatsApp con código de área.' };
  if (!b.acepto) return { ok: false, error: 'Tenés que aceptar que te contactemos por esta consulta.' };
  const cuando = aqTxt_(b.cuando, 80), msj = aqTxt_(b.mensaje, 400);
  const datos = { Nombre: nombre, Origen: 'Página', Propiedad: p ? p.id : '', 'Operación': p ? (imEsVenta_(p) && !imEsAlq_(p) ? 'Venta' : imEsAlq_(p) && !imEsVenta_(p) ? 'Alquiler' : p.op) : '',
    Zona: p ? p.zona : '', Ambientes: p && p.amb ? p.amb : '' };
  const id = imGuardarInteresado_(ss, wa, datos, (p ? 'Pidió visitar ' + p.id : 'Consulta desde la página') + (cuando ? ' · prefiere ' + cuando : '') + (msj ? ' · ' + msj : ''));
  try { nlAvisar_(L, 'consulta', { id, nombre, propiedad: p ? p.id + ' ' + imTitulo_(p) + ' (' + p.zona + ')' : '', cuando }); } catch (e) {}
  return { ok: true, id };
}
// Crea o completa al interesado (uno por WhatsApp). Nunca pisa lo que ya estaba con un dato vacío.
function imGuardarInteresado_(ss, wa, datos, nota) {
  const ya = imInteresados_(ss).find(x => x.wa && (x.wa === wa || x.wa.slice(-8) === wa.slice(-8)));
  const o = {}; Object.keys(datos).forEach(k => { if (datos[k] !== '' && datos[k] != null) o[k] = datos[k]; });
  const linea = imAhora_() + ' · ' + nota;
  if (ya) {
    if (ya.origen && ya.origen !== 'WhatsApp') delete o.Origen;
    if (ya.nombre && o.Nombre && ya.nombre.length >= o.Nombre.length) delete o.Nombre;
    o.ID = ya.id; o.Notas = (ya.notas ? ya.notas + '\n' : '') + linea;
    if (ya.estado === 'Perdido' || ya.estado === 'Cerrado') o.Estado = 'Nuevo';
    nlActualizar_(ss, 'Interesados', 'ID', o, false); return ya.id;
  }
  const id = 'I-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 9);
  nlAgregar_(ss, 'Interesados', Object.assign({ ID: id, Fecha: "'" + imAhora_(), WhatsApp: "'" + wa, Estado: 'Nuevo', Origen: 'WhatsApp', Notas: linea }, o), 'ID');
  return id;
}
function imOpinionVer_(b, T, ss) {
  const i = imInteresados_(ss).find(x => x.id === String(b.id || ''));
  if (!i || String(b.tk || '') !== imTk_(T.slug, i.id)) return { ok: false, error: 'El link no es válido.' };
  const p = i.prop ? imCartera_(ss).find(x => x.id === i.prop) : null;
  return { ok: true, nombre: i.nombre.split(' ')[0], prop: p ? imTitulo_(p) + (p.zona ? ' en ' + p.zona : '') : '', foto: p && p.fotos[0] || '', hecha: !!i.puntaje };
}
function imOpinion_(b, T, ss, D, L) {
  const i = imInteresados_(ss).find(x => x.id === String(b.id || ''));
  if (!i || String(b.tk || '') !== imTk_(T.slug, i.id)) return { ok: false, error: 'El link no es válido.' };
  const pt = Math.min(Math.max(tuNum_(b.puntaje), 1), 5), interes = ['Quiero ofertar', 'Me interesa, tengo dudas', 'No es para mí'].indexOf(String(b.interes)) >= 0 ? String(b.interes) : '';
  if (!interes) return { ok: false, error: 'Elegí una opción.' };
  const com = aqTxt_(b.comentario, 600), o = { ID: i.id, Puntaje: pt, 'Interés': interes, 'Opinión': com || '(sin comentario)' };
  if (/ofertar/.test(interes)) o.Estado = 'Oferta'; else if (/no es/i.test(interes)) o.Estado = 'Perdido'; else if (IM_ESTADOS.indexOf(i.estado) < 3) o.Estado = 'Visitó';
  nlActualizar_(ss, 'Interesados', 'ID', o, false);
  try { nlAvisar_(L, 'opinion', { id: i.id, nombre: i.nombre, propiedad: i.prop, puntaje: pt, interes, comentario: com }); } catch (e) {}
  return { ok: true };
}

// ── Panel ──
function imVisitas_(ss) {
  const hoy = tuHoy_(), por = {};
  nlLeer_(ss, 'Turnos').forEach(r => {
    const wa = tuWa_(r.WhatsApp), iso = tuIsoDe_(r.Fecha); if (!wa || !iso || /cancel/i.test(String(r.Estado || ''))) return;
    if (!/visita/i.test(String(r.Servicio || ''))) return;
    const k = wa.slice(-8), x = por[k] || (por[k] = { prox: null, ult: null }), t = { iso, f: aqDdmm_(iso), h: String(r.Hora || '').slice(0, 5), quien: String(r.Profesional || ''), notas: String(r.Notas || '') };
    if (iso >= hoy) { if (!x.prox || iso < x.prox.iso) x.prox = t; } else if (!x.ult || iso > x.ult.iso) x.ult = t;
  });
  return por;
}
function imTodo_(T, ss, D, L) {
  const hoy = tuHoy_(), cart = imCartera_(ss), I = imInteresados_(ss), V = imVisitas_(ss), base = L.pub ? nlLinkLocal_(L.pub, T.slug, '') : '';
  const lista = I.map(i => {
    const v = (i.wa && V[i.wa.slice(-8)]) || {}, p = i.prop ? cart.find(x => x.id === i.prop) : null;
    let est = i.estado; if ((est === 'Nuevo' || est === 'Calificado') && v.prox) est = 'Visita agendada'; if (est === 'Visita agendada' && !v.prox && v.ult) est = 'Visitó';
    const req = [i.gar && 'Garantía: ' + i.gar, i.ing && 'Ingresos: ' + i.ing, i.masc && 'Mascotas: ' + i.masc, i.mud && 'Mudanza: ' + i.mud, i.pago && 'Pago: ' + i.pago].filter(Boolean);
    return { id: i.id, fecha: i.fecha, nombre: i.nombre, wa: i.wa, origen: i.origen, op: i.op, prop: i.prop, propTxt: p ? imTitulo_(p) + (p.zona ? ' · ' + p.zona : '') : '', foto: p && p.fotos[0] || '',
      zona: i.zona, amb: i.amb, pres: i.pres, req, estado: est, seg: i.seg ? aqDdmm_(i.seg) : '', segVence: !!(i.seg && i.seg <= hoy), visita: v.prox || null, visito: v.ult || null,
      opinion: i.opinion, puntaje: i.puntaje, interes: i.interes, conv: i.conv.slice(-700), notas: i.notas.slice(-600),
      link: base ? base + '#opinion=' + i.id + '.' + imTk_(T.slug, i.id) : '',
      coincide: cart.filter(p2 => p2.publicar && p2.id !== i.prop && imCoincide_(i, p2)).map(p2 => p2.id).slice(0, 8) };
  }).reverse();
  const props = cart.map(p => {
    const con = lista.filter(i => i.prop === p.id);
    return { id: p.id, dir: aqNombreProp_(p), zona: p.zona, tipo: p.tipo, amb: p.amb, dorm: p.dorm, banos: p.banos, m2t: p.m2t, m2c: p.m2c, cochera: p.cochera, antig: p.antig, credito: p.credito,
      mascotas: p.mascotas, amen: p.amen, op: p.op, estado: p.estado, precio: p.precio, exp: p.exp, venta: p.venta, moneda: p.moneda, desc: p.desc, req: p.req, fotos: p.fotos, video: p.video,
      publicar: p.publicar, duenio: p.duenio, waD: p.waD, desde: p.desde ? aqDdmm_(p.desde) : '', precioTxt: imPrecioTxt_(p), titulo: imTitulo_(p),
      consultas: con.length, visitas: con.filter(i => i.visito || /visit|oferta|cerrado/i.test(i.estado)).length,
      interesados: lista.filter(i => i.prop !== p.id && i.coincide.indexOf(p.id) >= 0 && !/cerrado|perdido/i.test(i.estado)).map(i => i.id) };
  });
  const semana = tuSumarDias_(hoy, -7);
  const kpi = { nuevos: I.filter(i => { const f = tuIsoDe_(i.fecha); return f && f >= semana; }).length, activos: lista.filter(i => !/cerrado|perdido/i.test(i.estado)).length,
    visitas: lista.filter(i => i.visita).length, ofertas: lista.filter(i => i.estado === 'Oferta').length, seguir: lista.filter(i => i.segVence && !/cerrado|perdido/i.test(i.estado)).length,
    publicadas: imVisibles_(cart).length, venta: cart.filter(p => imEsVenta_(p) && /disponible|reservada/i.test(p.estado)).length, alquiler: cart.filter(p => imEsAlq_(p) && /disponible|reservada/i.test(p.estado)).length };
  return { ok: true, interesados: lista, props, kpi, estados: IM_ESTADOS, origenes: IM_ORIGENES, ops: IM_OPS, propEstados: IM_PROP_ESTADOS, pagina: base, nombre: D.cfg.nombre_local || '',
    visitas: (L.panel || '') + '?l=' + T.slug + '&k=' + String(D.cfg.codigo_panel || '') + '&vista=panel' };
}
function imPanelGuardar_(accion, b, T, ss, D, L) {
  if (accion === 'panel_im_estado') {
    const i = imInteresados_(ss).find(x => x.id === String(b.id || '')); if (!i) return { ok: false, error: 'No encontramos a esa persona.' };
    const o = { ID: i.id };
    if (b.estado !== undefined) { if (IM_ESTADOS.indexOf(String(b.estado)) < 0) return { ok: false, error: 'Estado no válido.' }; o.Estado = String(b.estado); }
    if (b.seg !== undefined) o['Próximo seguimiento'] = aqIso_(b.seg) ? aqDdmm_(aqIso_(b.seg)) : '';
    if (b.nota) o.Notas = (i.notas ? i.notas + '\n' : '') + imAhora_() + ' · ' + aqTxt_(b.nota, 400);
    ['zona', 'pres', 'gar', 'ing', 'masc', 'mud', 'pago', 'op', 'prop', 'origen'].forEach(k => { if (b[k] !== undefined) o[{ zona: 'Zona', pres: 'Presupuesto', gar: 'Garantía', ing: 'Ingresos', masc: 'Mascotas', mud: 'Mudanza', pago: 'Forma de pago', op: 'Operación', prop: 'Propiedad', origen: 'Origen' }[k]] = aqTxt_(b[k], 80); });
    if (b.amb !== undefined) o.Ambientes = tuNum_(b.amb) || '';
    nlActualizar_(ss, 'Interesados', 'ID', o, false); return { ok: true };
  }
  if (accion === 'panel_im_nuevo') {
    const nombre = aqTxt_(b.nombre, 80), wa = tuWa_(b.wa); if (nombre.length < 2 || wa.length < 8) return { ok: false, error: 'Poné nombre y WhatsApp.' };
    const origen = IM_ORIGENES.indexOf(String(b.origen)) >= 0 ? String(b.origen) : 'Otro';
    const id = imGuardarInteresado_(ss, wa, { Nombre: nombre, Origen: origen, 'Operación': aqTxt_(b.op, 30), Propiedad: aqTxt_(b.prop, 10).toUpperCase(), Zona: aqTxt_(b.zona, 80),
      Ambientes: tuNum_(b.amb) || '', Presupuesto: aqTxt_(b.pres, 40) }, 'Cargado a mano' + (aqTxt_(b.nota, 300) ? ' · ' + aqTxt_(b.nota, 300) : ''));
    return { ok: true, id };
  }
  if (accion === 'panel_im_borrar') { // pedido de baja (Ley 25.326): se borran sus datos
    const i = imInteresados_(ss).find(x => x.id === String(b.id || '')); if (!i) return { ok: false, error: 'No encontramos a esa persona.' };
    ss.getSheetByName('Interesados').deleteRow(i.row); return { ok: true };
  }
  if (accion === 'panel_im_prop') return imGuardarProp_(b, T, ss, D);
  if (accion === 'panel_im_foto_quitar') {
    const p = imCartera_(ss).find(x => x.id === String(b.id || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
    const url = String(b.url || ''), fotos = p.fotos.filter(f => f !== url), o = { ID: p.id, 'Fotos (links)': fotos.join('\n') };
    if (fotos.length !== p.fotos.length) { o['Foto (link)'] = fotos[0] || ''; nlActualizar_(ss, 'Propiedades', 'ID', o, false); }
    const m = url.match(/googleusercontent\.com\/d\/([\w-]{20,})/); if (m) try { DriveApp.getFileById(m[1]).setTrashed(true); } catch (e) {}
    return { ok: true, fotos };
  }
  if (accion === 'panel_im_foto_orden') {
    const p = imCartera_(ss).find(x => x.id === String(b.id || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
    const url = String(b.url || ''); if (p.fotos.indexOf(url) < 0) return { ok: false, error: 'No encontramos esa foto.' };
    const fotos = [url].concat(p.fotos.filter(f => f !== url));
    nlActualizar_(ss, 'Propiedades', 'ID', { ID: p.id, 'Fotos (links)': fotos.join('\n'), 'Foto (link)': url }, false); return { ok: true, fotos };
  }
  if (accion === 'panel_im_avisado') {
    const i = imInteresados_(ss).find(x => x.id === String(b.id || '')); if (!i) return { ok: false, error: 'No encontramos a esa persona.' };
    const que = String(b.que || '') === 'opinion' ? 'Se le pidió la opinión de la visita' : 'Se le ofreció ' + aqTxt_(b.prop, 10);
    nlActualizar_(ss, 'Interesados', 'ID', { ID: i.id, Notas: (i.notas ? i.notas + '\n' : '') + imAhora_() + ' · ' + que }, false); return { ok: true };
  }
  return { ok: false, error: 'Acción desconocida.' };
}
function imGuardarProp_(b, T, ss, D) {
  const cart = imCartera_(ss), nueva = !b.id, p = nueva ? null : cart.find(x => x.id === String(b.id)); if (!nueva && !p) return { ok: false, error: 'No encontramos esa propiedad.' };
  const op = IM_OPS.indexOf(String(b.op)) >= 0 ? String(b.op) : (p ? p.op : 'Alquiler');
  const dir = aqTxt_(b.dir, 120); if (nueva && dir.length < 3) return { ok: false, error: 'Poné la dirección (no se muestra en la página).' };
  const o = {};
  if (b.dir !== undefined) o['Dirección'] = dir; if (b.uni !== undefined) o.Unidad = aqTxt_(b.uni, 30); if (b.zona !== undefined) o.Zona = aqTxt_(b.zona, 60);
  if (b.tipo !== undefined) o.Tipo = aqTxt_(b.tipo, 40) || 'Departamento'; if (b.amb !== undefined) o.Ambientes = tuNum_(b.amb) || '';
  if (b.duenio !== undefined) o.Propietario = aqTxt_(b.duenio, 80); if (b.waD !== undefined) o['WhatsApp propietario'] = tuWa_(b.waD) ? "'" + tuWa_(b.waD) : '';
  if (b.estado !== undefined) { if (IM_PROP_ESTADOS.indexOf(String(b.estado)) < 0) return { ok: false, error: 'Estado no válido.' }; o.Estado = String(b.estado); }
  if (b.precio !== undefined) o['Alquiler pedido'] = aqPlata_(b.precio) || ''; if (b.exp !== undefined) o.Expensas = aqPlata_(b.exp) || '';
  if (b.venta !== undefined) o['Precio venta'] = aqPlata_(b.venta) || ''; if (b.moneda !== undefined) o.Moneda = /ars|\$|peso/i.test(String(b.moneda)) && !/usd|u\$s/i.test(String(b.moneda)) ? 'ARS' : 'USD';
  if (b.desc !== undefined) o['Descripción'] = aqTxt_(b.desc, 1500); if (b.publicar !== undefined) o.Publicar = !!b.publicar;
  o['Operación'] = op;
  [['m2t', 'm² totales'], ['m2c', 'm² cubiertos']].forEach(x => { if (b[x[0]] !== undefined) o[x[1]] = imNum_(b[x[0]]) || ''; });
  [['dorm', 'Dormitorios'], ['banos', 'Baños']].forEach(x => { if (b[x[0]] !== undefined) o[x[1]] = tuNum_(b[x[0]]) || ''; });
  [['cochera', 'Cochera', 40], ['antig', 'Antigüedad', 40], ['amen', 'Amenities', 300], ['req', 'Requisitos', 400]].forEach(x => { if (b[x[0]] !== undefined) o[x[1]] = aqTxt_(b[x[0]], x[2]); });
  if (b.credito !== undefined) o['Apto crédito'] = !!b.credito; if (b.mascotas !== undefined) o['Acepta mascotas'] = !!b.mascotas;
  if (b.video !== undefined) o['Video (link)'] = /^https:\/\//.test(String(b.video || '').trim()) ? String(b.video).trim().slice(0, 300) : '';
  if (b.publicar && (!p || !p.desde)) o['Publicada desde'] = aqDdmm_(tuHoy_());
  if (nueva) {
    if (cart.some(x => x.dir.toLowerCase() === dir.toLowerCase() && x.uni.toLowerCase() === String(o.Unidad || '').toLowerCase())) return { ok: false, error: 'Esa propiedad ya está cargada.' };
    if (cart.length >= 300) return { ok: false, error: 'Llegaste al máximo de propiedades.' };
    let n = 0; cart.forEach(x => { const m = x.id.match(/^P(\d+)$/); if (m) n = Math.max(n, +m[1]); });
    o.ID = 'P' + ('0' + (n + 1)).slice(-2); if (!o.Estado) o.Estado = 'Disponible';
    nlAgregar_(ss, 'Propiedades', o, 'ID'); return { ok: true, id: o.ID };
  }
  o.ID = p.id; nlActualizar_(ss, 'Propiedades', 'ID', o, false); return { ok: true, id: p.id };
}
// Foto de una propiedad: JPEG achicado en el navegador, a Drive (carpeta "Fotos de propiedades"), visible con el link.
function imFoto_(b, T, ss) {
  const p = imCartera_(ss).find(x => x.id === String(b.id || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
  if (p.fotos.length >= 12) return { ok: false, error: 'Llegaste a 12 fotos. Quitá alguna para subir otra.' };
  const m = String(b.foto || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/); if (!m) return { ok: false, error: 'La foto no llegó bien.' };
  const bytes = Utilities.base64Decode(m[1]); if (bytes.length > 1800000) return { ok: false, error: 'La foto es muy pesada.' };
  const padre = DriveApp.getFileById(ss.getId()).getParents(), base = padre.hasNext() ? padre.next() : DriveApp.getRootFolder();
  const it = base.getFoldersByName('Fotos de propiedades'), carpeta = it.hasNext() ? it.next() : base.createFolder('Fotos de propiedades');
  const f = carpeta.createFile(Utilities.newBlob(bytes, 'image/jpeg', p.id + '-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMddHHmmss') + '.jpg'));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const url = 'https://lh3.googleusercontent.com/d/' + f.getId() + '=w1600', fotos = p.fotos.concat([url]);
  nlActualizar_(ss, 'Propiedades', 'ID', { ID: p.id, 'Fotos (links)': fotos.join('\n'), 'Foto (link)': fotos[0] }, false);
  return { ok: true, fotos };
}
// Informe al propietario: cuánta gente consultó, visitó y qué opinó de su propiedad.
function imInforme_(b, T, ss, D, L) {
  const p = imCartera_(ss).find(x => x.id === String(b.id || '')); if (!p) return { ok: false, error: 'No encontramos esa propiedad.' };
  const V = imVisitas_(ss), I = imInteresados_(ss).filter(i => i.prop === p.id), hoy = tuHoy_();
  const origen = {}; I.forEach(i => origen[i.origen] = (origen[i.origen] || 0) + 1);
  const visitaron = I.filter(i => (i.wa && V[i.wa.slice(-8)] && V[i.wa.slice(-8)].ult) || /visit|oferta|cerrado/i.test(i.estado) || i.puntaje);
  const agendadas = I.filter(i => i.wa && V[i.wa.slice(-8)] && V[i.wa.slice(-8)].prox).length;
  const op = I.filter(i => i.puntaje), prom = op.length ? Math.round(op.reduce((s, i) => s + i.puntaje, 0) / op.length * 10) / 10 : 0;
  return { ok: true, prop: { id: p.id, titulo: imTitulo_(p), dir: aqNombreProp_(p), zona: p.zona, precio: imPrecioTxt_(p), duenio: p.duenio, waD: p.waD, foto: p.fotos[0] || '',
    dias: p.desde ? Math.max(0, aqDias_(p.desde, hoy)) : 0, desde: p.desde ? aqDdmm_(p.desde) : '' },
    consultas: I.length, origen, visitas: visitaron.length, agendadas, ofertas: I.filter(i => i.estado === 'Oferta' || /ofertar/i.test(i.interes)).length, prom,
    opiniones: op.map(i => ({ nombre: i.nombre.split(' ')[0], puntaje: i.puntaje, interes: i.interes, opinion: i.opinion })).slice(-12), nombre: D.cfg.nombre_local || '', hoy: aqDdmm_(hoy) };
}

// ── Bot ──
function imBotContexto_(D, ss) {
  const slug = D.slug || D.cfg.slug || ''; if (!imActivo_(ss, D, slug)) return '';
  const cart = imVisibles_(imCartera_(ss)), link = nlLinkLocal_(nlProp_('PUB_URL'), slug, '');
  const lin = p => '- ' + p.id + ' [' + p.op + (/reservada/i.test(p.estado) ? ', RESERVADA' : '') + ']: ' + [imTitulo_(p), p.zona, p.dorm ? p.dorm + ' dorm.' : '', p.banos ? p.banos + ' baño' + (p.banos > 1 ? 's' : '') : '',
    p.m2t ? p.m2t + ' m² tot.' : '', p.m2c ? p.m2c + ' m² cub.' : '', p.cochera ? 'cochera: ' + p.cochera : '', p.antig ? 'antigüedad: ' + p.antig : '', imEsVenta_(p) && p.credito ? 'apto crédito' : '',
    imEsAlq_(p) ? (p.mascotas ? 'acepta mascotas' : 'sin mascotas') : '', p.amen ? 'amenities: ' + p.amen : ''].filter(Boolean).join(', ') + '. Precio: ' + imPrecioTxt_(p) +
    (p.exp ? ' + ' + tuPlata_(p.exp) + ' de expensas' : '') + (p.req ? '. Requisitos: ' + p.req : '') + (p.desc ? '. ' + p.desc.slice(0, 220) : '') + ' · Ficha con fotos: ' + link + '#p=' + p.id;
  return '\nCARTERA DE PROPIEDADES (venta y alquiler; el código es lo que va entre corchetes al principio)\n' + (cart.length ? cart.map(lin).join('\n') : 'No hay propiedades publicadas ahora.') +
    '\nCÓMO ATENDER A UN INTERESADO: si nombra un código, un link de Zonaprop, Argenprop o MercadoLibre, o describe una propiedad, ubicala en la cartera y contestá con sus datos y el link de la ficha. ' +
    'Si es para alquilar, antes de ofrecer la visita preguntá en el mismo mensaje: qué garantía tiene (propietaria o seguro de caución), si tiene ingresos demostrables, cuántos van a vivir, si tiene mascotas y para cuándo se quiere mudar. ' +
    'Si es para comprar, preguntá cómo pagaría (contado o crédito hipotecario) y si necesita vender otra propiedad antes. ' +
    'Después ofrecé la visita y agendala con ver_horarios_libres y sacar_turno (servicio "Visita a una propiedad"), usando el nombre de la persona. ' +
    'Si busca algo que no está en la cartera, preguntá zona, ambientes, presupuesto y si es alquiler o compra, y decile que le avisamos apenas entre algo así. ' +
    'Nunca des la dirección exacta (solo la zona) ni datos del propietario; la dirección se pasa al confirmar la visita. No inventes propiedades, precios ni requisitos que no estén acá.';
}
// Cada mensaje que llega al bot: si es de un interesado (no de un inquilino), queda anotado con lo que contó.
function imAnotar_(R, ss, wa, b) {
  const D = { cfg: botCfg_(ss), slug: R.slug };
  if (!b || !b.texto || !aqActivo_(ss, D) || !imActivo_(ss, D, R.slug)) return;
  if (!ss.getSheetByName('Interesados')) imPreparar_(ss);
  const w8 = wa.slice(-8);
  if (aqContratos_(ss, D).some(c => c.vigente && c.wa && c.wa.slice(-8) === w8)) return; // inquilino: lo atiende el portal
  if (imCartera_(ss).some(p => p.waD && p.waD.slice(-8) === w8)) return; // propietario
  const lk = LockService.getScriptLock(); if (!lk.tryLock(5000)) return;
  try {
    const t = botNorm_(b.texto), cart = imCartera_(ss), ya = imInteresados_(ss).find(x => x.wa && x.wa.slice(-8) === w8), o = imLeerTexto_(t, cart, ya);
    if (!ya && !o.Propiedad && !o['Operación'] && !/propiedad|depto|departamento|casa|ph\b|alquil|compr|venta|vend|visita|ambiente|monoambiente|lote|terreno|local|oficina|cochera/.test(t)) return;
    if (!ya) { o.Origen = o.Origen || (b.canal === 'instagram' ? 'Instagram' : 'WhatsApp'); if (b.nombre) o.Nombre = aqTxt_(b.nombre, 80); }
    const linea = imAhora_() + ': ' + aqTxt_(b.texto, 300);
    if (ya) {
      o.ID = ya.id; o['Conversación'] = ((ya.conv ? ya.conv + '\n' : '') + linea).slice(-1500);
      Object.keys(o).forEach(k => { if (k !== 'ID' && k !== 'Conversación' && k !== 'Estado' && o[k] === '') delete o[k]; });
      if (ya.origen !== 'WhatsApp' && ya.origen !== 'Instagram') delete o.Origen;
      if (ya.estado === 'Nuevo' && imCalificado_(Object.assign({}, { gar: ya.gar, pago: ya.pago, mud: ya.mud, pres: ya.pres }, { gar: o['Garantía'] || ya.gar, pago: o['Forma de pago'] || ya.pago, mud: o.Mudanza || ya.mud, pres: o.Presupuesto || ya.pres }))) o.Estado = 'Calificado';
      nlActualizar_(ss, 'Interesados', 'ID', o, false);
    } else {
      const id = 'I-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 9);
      nlAgregar_(ss, 'Interesados', Object.assign({ ID: id, Fecha: "'" + imAhora_(), WhatsApp: "'" + wa, Estado: imCalificado_({ gar: o['Garantía'], pago: o['Forma de pago'], mud: o.Mudanza, pres: o.Presupuesto }) ? 'Calificado' : 'Nuevo',
        'Conversación': linea, Notas: imAhora_() + ' · Primer mensaje por ' + botOrigen_(b) }, o), 'ID');
    }
  } finally { lk.releaseLock(); }
}
function imCalificado_(x) { return !!((x.gar || x.pago) && (x.mud || x.pres)); }
// Lee del mensaje lo que sirve para calificar (sin IA: palabras clave). t viene normalizado (minúsculas, sin acentos).
function imLeerTexto_(t, cart, ya) {
  const o = {};
  const cod = t.match(/\b(p\s?-?\d{1,3})\b/);
  if (cod) { const id = 'P' + ('0' + cod[1].replace(/\D/g, '')).slice(-2), p = cart.find(x => x.id === id); if (p) { o.Propiedad = p.id; if (!ya || !ya.zona) o.Zona = p.zona; if (!ya || !ya.op) o['Operación'] = imEsVenta_(p) && !imEsAlq_(p) ? 'Venta' : 'Alquiler'; } }
  if (/zonaprop/.test(t)) o.Origen = 'Zonaprop'; else if (/argenprop/.test(t)) o.Origen = 'Argenprop'; else if (/mercado ?libre|mercadolibre/.test(t)) o.Origen = 'MercadoLibre';
  else if (/cartel/.test(t)) o.Origen = 'Cartel'; else if (/me recomend|recomendaron|recomendacion/.test(t)) o.Origen = 'Recomendación';
  if (!o['Operación']) { if (/\b(comprar|compra|compro|en venta|a la venta)\b/.test(t)) o['Operación'] = 'Venta'; else if (/alquil|alquiler|temporario/.test(t)) o['Operación'] = 'Alquiler'; }
  if (/garantia propietaria|garantia de propiedad|tengo garantia|con garantia/.test(t)) o['Garantía'] = 'Propietaria';
  if (/caucion|finaer|seguro de alquiler|fianza/.test(t)) o['Garantía'] = 'Seguro de caución';
  if (/sin garantia|no tengo garantia/.test(t)) o['Garantía'] = 'No tiene';
  if (/recibo de sueldo|recibos de sueldo|relacion de dependencia|en blanco/.test(t)) o.Ingresos = 'Relación de dependencia';
  else if (/monotribut|autonomo|responsable inscripto|independiente/.test(t)) o.Ingresos = 'Monotributo / autónomo';
  if (/sin mascota|no tengo mascota|no tengo animal/.test(t)) o.Mascotas = 'No';
  else if (/\b(perro|perra|perrito|gato|gata|gatito|mascota)s?\b/.test(t)) o.Mascotas = 'Sí';
  const mes = t.match(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ya mismo|lo antes posible|cuanto antes|inmediat\w*|fin de mes|principio de mes|proximo mes|mes que viene)\b/);
  if (mes && /mud|entrar|ingres|para|desde|a partir|necesito|busco/.test(t)) o.Mudanza = mes[1].replace(/^setiembre$/, 'septiembre');
  if (/credito hipotecario|hipotecario|con credito|credito del banco/.test(t)) o['Forma de pago'] = 'Crédito hipotecario';
  else if (/\bcontado\b|efectivo|billete/.test(t)) o['Forma de pago'] = 'Contado';
  if (/tengo que vender|necesito vender|vender (mi|el|la) (casa|depto|departamento|ph)/.test(t)) o['Forma de pago'] = ((o['Forma de pago'] || '') + ' · necesita vender').replace(/^ · /, '');
  const amb = t.match(/\b([1-6])\s*amb/) || t.match(/\b(un|dos|tres|cuatro|cinco)\s+ambientes?\b/), dorm = t.match(/\b([1-5])\s*dorm/);
  if (/monoambiente/.test(t)) o.Ambientes = 1; else if (amb) o.Ambientes = { un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 }[amb[1]] || +amb[1]; else if (dorm) o.Ambientes = +dorm[1] + 1;
  const pr = t.match(/(?:hasta|presupuesto|maximo|tope|no mas de|alrededor de|unos)\s*(?:de\s*)?((?:u\$?s|usd|\$)?\s*[\d.,]+\s*(?:mil|k|lucas|millones?|palos?)?(?:\s*(?:dolares|usd|pesos))?)/);
  if (pr) o.Presupuesto = pr[1].trim();
  const zonas = cart.map(p => botNorm_(p.zona)).filter(Boolean).concat(IM_BARRIOS), z = zonas.filter((x, i) => zonas.indexOf(x) === i).filter(x => x.length > 3 && new RegExp('\\b' + x + '\\b').test(t));
  if (z.length && !o.Zona) o.Zona = z.slice(0, 3).map(x => x.replace(/\b\w/g, c => c.toUpperCase())).join(', ');
  return o;
}

// ── HTML: página (catálogo, ficha, opinión) ──
function imPaginaExtra_(D, L) {
  const cart = D.imCartera; if (!cart) return '';
  const cfg = D.cfg, datos = { cart: imVisibles_(cart).map(imPublica_), ciudad: String(cfg.ciudad || 'Buenos Aires'), nombre: cfg.nombre_local || '' };
  return '<style>' + IM_CSS_PAGINA + '</style><script>var IMD=' + tuJ_(datos) + ';(' + imPaginaJs_.toString() + ')();</script>';
}
const IM_CSS_PAGINA = `.im-fil{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 16px}.im-fil select{width:auto;padding:8px 10px;font-size:13.5px;border-radius:99px;background:#fff}
.im-seg{display:flex;gap:4px;background:var(--paper);border:1px solid var(--line);border-radius:99px;padding:3px}.im-seg button{padding:7px 14px;border-radius:99px;font-size:13.5px;font-weight:600;color:var(--mut)}.im-seg button.on{background:var(--ink);color:#fff}
.pr{cursor:pointer;transition:transform .15s,box-shadow .15s}.pr:hover{transform:translateY(-2px);box-shadow:0 14px 30px rgba(15,25,30,.10)}
.im-op{position:absolute;right:12px;top:12px;background:rgba(23,37,43,.82);color:#fff;font-size:11px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;padding:5px 9px;border-radius:99px}
.im-n{position:absolute;right:12px;bottom:12px;background:rgba(0,0,0,.5);color:#fff;font-size:11.5px;padding:3px 8px;border-radius:99px}
.im-dat{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--ink2);font-size:13px}.im-dat span{white-space:nowrap}.im-cod{font-size:11.5px;color:var(--mut);font-weight:600;letter-spacing:.08em}
.im-ficha{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto;display:none}.im-ficha.on{display:block}
.im-ficha .top{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:rgba(243,241,236,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.im-ficha .top button{font-weight:600;font-size:14px;padding:8px 12px;border-radius:9px;border:1px solid var(--line);background:#fff}
.im-gal{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:6px;max-width:1040px;margin:0 auto;padding:12px 14px 0;scrollbar-width:none}.im-gal::-webkit-scrollbar{display:none}
.im-gal div{flex:0 0 88%;max-width:760px;aspect-ratio:3/2;border-radius:14px;background:#DCE3E1 center/cover no-repeat;scroll-snap-align:center}
@media(min-width:900px){.im-gal div{flex-basis:70%}}
.im-cu{max-width:1040px;margin:0 auto;padding:18px 18px 120px;display:grid;grid-template-columns:1fr 340px;gap:26px;align-items:start}@media(max-width:860px){.im-cu{grid-template-columns:1fr}}
.im-cu h2{font-family:Newsreader,Georgia,serif;font-weight:400;font-size:clamp(28px,5vw,40px);line-height:1.08;margin:6px 0 8px}
.im-pz{font-size:26px;font-weight:700;letter-spacing:-.3px}.im-pz small{display:block;font-size:13.5px;font-weight:500;color:var(--mut);letter-spacing:0}
.im-gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin:18px 0}.im-gr div{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.im-gr small{display:block;color:var(--mut);font-size:11.5px;text-transform:uppercase;letter-spacing:.08em;font-weight:600}.im-gr b{font-size:16px}
.im-tx{font-size:15px;line-height:1.6;color:var(--ink2);white-space:pre-line}.im-vid{display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:14px;background:#0E1417}.im-h{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:24px 0 8px;font-weight:600}
.im-map{width:100%;height:240px;border:0;border-radius:14px;background:#E4E8E6}
.im-lado{position:sticky;top:70px;background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:8px}
.im-lado .btn{width:100%}.im-ok{background:var(--acc2);color:var(--acc);border-radius:12px;padding:14px;font-size:14px}
.im-barra{position:fixed;left:0;right:0;bottom:0;z-index:3;display:none;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.96);border-top:1px solid var(--line)}
.im-barra .btn{flex:1}@media(max-width:860px){.im-barra{display:flex}.im-lado .im-btns{display:none}}
.im-op-chip{display:inline-block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:var(--acc)}
.im-est{display:flex;gap:6px;margin:12px 0}.im-est button{flex:1;font-size:26px;border:1px solid var(--line);border-radius:12px;padding:8px 0;background:#fff;color:#C9CFD0}.im-est button.on{color:#D39B12;border-color:#D39B12}
.im-int button{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:8px;font-weight:600;background:#fff}.im-int button.on{border-color:var(--acc);background:var(--acc2);color:var(--acc)}`;

// Corre en el navegador (página pública). Reemplaza la lista de propiedades por el catálogo y agrega la ficha.
function imPaginaJs_() {
  var I = window.AQI, M = window.IMD; if (!I || !M) return;
  var $ = function (s) { return document.querySelector(s); }, esc = I.esc, plata = I.plata;
  function usd(n) { return 'U$S ' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function venta(p) { return /venta/i.test(p.op); }
  function alq(p) { return /alquiler|temporario/i.test(p.op); }
  // Video de la propiedad dentro de la ficha: Drive (subido desde el panel) o YouTube; Instagram y otros quedan como link.
  function embed(u) {
    var m = String(u || '').match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{20,})/); if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
    m = String(u || '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/); if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1];
    return '';
  }
  function titulo(p) { return (p.tipo || 'Propiedad') + (p.amb ? ' · ' + p.amb + (p.amb === 1 ? ' ambiente' : ' ambientes') : ''); }
  function precio(p, corto) {
    var v = venta(p) && p.venta ? (p.moneda === 'ARS' ? plata(p.venta) : usd(p.venta)) : '', a = alq(p) && p.precio ? plata(p.precio) + (corto ? ' /mes' : ' por mes') : '';
    return v && a ? v + ' <small>o ' + a + '</small>' : v || a || '<small>Consultá el precio</small>';
  }
  var tipoEl = $('header .tipo'); if (tipoEl && M.cart.some(venta)) tipoEl.textContent = 'Inmobiliaria · venta y alquiler';
  var sw = $('.sw button[data-v="props"]'); if (sw) sw.textContent = 'Propiedades';
  var F = { op: '', tipo: '', zona: '', amb: '' };
  var tieneV = M.cart.some(venta), tieneA = M.cart.some(alq);
  function opciones(campo, txt) {
    var vals = []; M.cart.forEach(function (p) { var v = p[campo]; if (v && vals.indexOf(v) < 0) vals.push(v); });
    if (vals.length < 2) return '';
    vals.sort(function (a, b) { return a > b ? 1 : -1; });
    return '<select data-c="' + campo + '"><option value="">' + txt + '</option>' + vals.map(function (v) { return '<option' + (String(F[campo]) === String(v) ? ' selected' : '') + ' value="' + esc(v) + '">' + esc(campo === 'amb' ? v + (v === 1 ? ' ambiente' : ' ambientes') : v) + '</option>'; }).join('') + '</select>';
  }
  function catalogo() {
    var L = M.cart.filter(function (p) { return (!F.op || (F.op === 'Venta' ? venta(p) : alq(p))) && (!F.tipo || p.tipo === F.tipo) && (!F.zona || p.zona === F.zona) && (!F.amb || String(p.amb) === String(F.amb)); });
    var h = '<h2 class="t">' + (tieneV && tieneA ? 'Propiedades en venta y alquiler' : tieneV ? 'Propiedades en venta' : 'Disponibles para alquilar') + '</h2><div class="st">' + (M.cart.length ? 'Tocá una propiedad para ver fotos, datos y pedir una visita.' : 'Por ahora no tenemos propiedades publicadas.') + '</div>';
    if (M.cart.length > 1) h += '<div class="im-fil">' + (tieneV && tieneA ? '<div class="im-seg">' + [['', 'Todas'], ['Venta', 'Venta'], ['Alquiler', 'Alquiler']].map(function (o) { return '<button data-op="' + o[0] + '" class="' + (F.op === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>' : '') +
      opciones('tipo', 'Tipo') + opciones('zona', 'Zona') + opciones('amb', 'Ambientes') + '</div>';
    h += '<div class="grid">' + L.map(function (p) {
      var f = p.fotos[0];
      return '<div class="pr" data-p="' + esc(p.id) + '"><div class="ft"' + (f ? ' style="background-image:url(\'' + esc(f) + '\')"' : '') + '>' + (f ? '' : '<div class="ph"><svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg></div>') +
        (p.res ? '<span class="tag warn">Reservada</span>' : '') + '<span class="im-op">' + esc(venta(p) && alq(p) ? 'Venta y alquiler' : p.op) + '</span>' + (p.fotos.length > 1 ? '<span class="im-n">' + p.fotos.length + ' fotos</span>' : '') + '</div>' +
        '<div class="cu"><div class="zo">' + esc(p.zona || '') + '</div><h3>' + esc(titulo(p)) + '</h3><div class="pz">' + precio(p, true) + '</div>' +
        '<div class="im-dat">' + [p.m2t ? p.m2t + ' m²' : '', p.dorm ? p.dorm + (p.dorm === 1 ? ' dormitorio' : ' dormitorios') : '', p.banos ? p.banos + (p.banos === 1 ? ' baño' : ' baños') : '', p.cochera && !/^no/i.test(p.cochera) ? 'Cochera' : '', venta(p) && p.credito ? 'Apto crédito' : ''].filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>' +
        '<div class="im-cod">CÓDIGO ' + esc(p.id) + '</div></div></div>';
    }).join('') + (L.length ? '' : '<div class="vacio">No hay propiedades con esos filtros.</div>') + '</div>';
    $('#v-props').innerHTML = h;
    $('#v-props').querySelectorAll('[data-op]').forEach(function (b) { b.onclick = function () { F.op = b.dataset.op; catalogo(); }; });
    $('#v-props').querySelectorAll('select[data-c]').forEach(function (s) { s.onchange = function () { F[s.dataset.c] = s.value; catalogo(); }; });
    $('#v-props').querySelectorAll('[data-p]').forEach(function (c) { c.onclick = function () { location.hash = 'p=' + c.dataset.p; }; });
  }
  var fi = document.createElement('div'); fi.className = 'im-ficha'; fi.id = 'im-ficha'; document.body.appendChild(fi);
  var antes = document.title;
  function cerrarFicha() { fi.classList.remove('on'); document.body.style.overflow = ''; document.title = antes; }
  function ficha(id) {
    var p = M.cart.filter(function (x) { return x.id === id; })[0]; if (!p) { cerrarFicha(); return; }
    var txt = 'Hola, vi la propiedad ' + p.id + ' (' + titulo(p) + (p.zona ? ', ' + p.zona : '') + ') en la página. ¿Sigue disponible?';
    var datos = [['Operación', venta(p) && alq(p) ? 'Venta y alquiler' : p.op], ['Ambientes', p.amb], ['Dormitorios', p.dorm], ['Baños', p.banos], ['Sup. total', p.m2t ? p.m2t + ' m²' : ''], ['Sup. cubierta', p.m2c ? p.m2c + ' m²' : ''],
      ['Cochera', p.cochera], ['Antigüedad', p.antig], ['Expensas', p.exp ? plata(p.exp) : ''], venta(p) ? ['Apto crédito', p.credito ? 'Sí' : 'No'] : null, alq(p) ? ['Mascotas', p.mascotas ? 'Se aceptan' : 'No'] : null].filter(function (x) { return x && x[1]; });
    var btns = '<a class="btn acc" target="_blank" rel="noopener" href="' + (D.wa ? I.wa(txt) : '#') + '">Consultar por WhatsApp</a><button class="btn" data-vis>Quiero visitarla</button>';
    fi.innerHTML = '<div class="top"><button data-x>← Volver</button><span class="im-cod">CÓDIGO ' + esc(p.id) + '</span><button data-sh>Compartir</button></div>' +
      '<div class="im-gal">' + (p.fotos.length ? p.fotos.map(function (f) { return '<div style="background-image:url(\'' + esc(f) + '\')"></div>'; }).join('') : '<div></div>') + '</div>' +
      '<div class="im-cu"><div><span class="im-op-chip">' + esc(p.zona || '') + '</span>' + (p.res ? ' <span class="tag warn">Reservada</span>' : '') + '<h2>' + esc(titulo(p)) + '</h2><div class="im-pz">' + precio(p) + (p.exp ? '<small>+ ' + plata(p.exp) + ' de expensas</small>' : '') + '</div>' +
      '<div class="im-gr">' + datos.map(function (d) { return '<div><small>' + esc(d[0]) + '</small><b>' + esc(d[1]) + '</b></div>'; }).join('') + '</div>' +
      (p.desc ? '<div class="im-h">Descripción</div><div class="im-tx">' + esc(p.desc) + '</div>' : '') +
      (p.amen ? '<div class="im-h">Amenities</div><div class="im-tx">' + esc(p.amen) + '</div>' : '') +
      (p.req && alq(p) ? '<div class="im-h">Requisitos para alquilar</div><div class="im-tx">' + esc(p.req) + '</div>' : '') +
      (p.video ? '<div class="im-h">Video</div>' + (embed(p.video) ? '<iframe class="im-vid" src="' + esc(embed(p.video)) + '" allow="autoplay; fullscreen; encrypted-media" allowfullscreen loading="lazy"></iframe>' : '<a class="btn sec" target="_blank" rel="noopener" href="' + esc(p.video) + '">Ver el video de la propiedad</a>') : '') +
      (p.zona ? '<div class="im-h">Zona</div><iframe class="im-map" loading="lazy" referrerpolicy="no-referrer" src="https://maps.google.com/maps?q=' + encodeURIComponent(p.zona + ', ' + M.ciudad) + '&z=14&output=embed"></iframe><div class="st" style="font-size:12.5px;margin-top:6px">La dirección exacta te la pasamos al coordinar la visita.</div>' : '') +
      '</div><div class="im-lado"><b style="font-size:15px">¿Te interesa?</b><div class="st" style="margin:0;font-size:13px">Escribinos o dejanos tus datos y coordinamos la visita.</div><div class="im-btns" style="display:flex;flex-direction:column;gap:8px">' + btns + '</div><div id="im-form"></div></div></div>' +
      '<div class="im-barra">' + btns + '</div>';
    fi.classList.add('on'); fi.scrollTop = 0; document.body.style.overflow = 'hidden'; document.title = titulo(p) + ' · ' + M.nombre;
    fi.querySelector('[data-x]').onclick = function () { history.length > 1 && /#p=/.test(location.hash) ? (location.hash = '') : cerrarFicha(); };
    fi.querySelector('[data-sh]').onclick = function () {
      var u = location.href.split('#')[0] + '#p=' + p.id, b = this;
      if (navigator.share) navigator.share({ title: titulo(p), text: titulo(p) + (p.zona ? ' en ' + p.zona : ''), url: u }).catch(function () {});
      else { try { navigator.clipboard.writeText(u); b.textContent = 'Link copiado'; } catch (e) {} }
    };
    fi.querySelectorAll('[data-vis]').forEach(function (b) { b.onclick = function () { form(p); }; });
  }
  function form(p) {
    var el = fi.querySelector('#im-form');
    el.innerHTML = '<div class="campo" style="margin-top:6px"><span>Tu nombre</span><input id="im-n" autocomplete="name" maxlength="80"></div><div class="campo"><span>Tu WhatsApp</span><input id="im-w" inputmode="tel" autocomplete="tel" placeholder="11 2345 6789"></div>' +
      '<div class="campo"><span>¿Cuándo te queda bien? (opcional)</span><input id="im-c" maxlength="80" placeholder="Ej.: martes a la tarde"></div>' +
      '<label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;color:var(--mut);margin-bottom:10px"><input type="checkbox" id="im-a" style="width:18px;height:18px;flex:0 0 18px;margin-top:1px"> Acepto que me contacten por WhatsApp por esta consulta. Mis datos se usan solo para esto y puedo pedir que los borren.</label>' +
      '<button class="btn full acc" id="im-ok">Enviar</button><div class="err" id="im-e"></div>';
    if (window.innerWidth < 860) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fi.querySelector('#im-ok').onclick = function () {
      var b = this; b.disabled = true; fi.querySelector('#im-e').textContent = '';
      I.api({ accion: 'im_consulta', prop: p.id, nombre: fi.querySelector('#im-n').value, wa: fi.querySelector('#im-w').value, cuando: fi.querySelector('#im-c').value, acepto: fi.querySelector('#im-a').checked })
        .then(function (x) {
          b.disabled = false; if (!x.ok) { fi.querySelector('#im-e').textContent = x.error; return; }
          el.innerHTML = '<div class="im-ok"><b>¡Listo!</b> Te escribimos por WhatsApp para coordinar la visita.' + '</div>' + (D.visitas ? '<a class="btn full sec" style="margin-top:8px" href="' + esc(D.visitasLink) + '">Elegir día y hora ahora</a>' : '');
        }).catch(function () { b.disabled = false; fi.querySelector('#im-e').textContent = 'No pudimos enviarlo. Probá de nuevo o escribinos por WhatsApp.'; });
    };
  }
  // Opinión después de la visita: <página>#opinion=ID.token
  function opinion(v) {
    var p = v.split('.'), id = p[0], tk = p[1], el = $('#v-props'), pt = 0, it = '';
    document.querySelectorAll('.sw').forEach(function (s) { s.style.display = 'none'; });
    el.innerHTML = '<div class="vacio">Cargando…</div>';
    I.api({ accion: 'im_opinion_ver', id: id, tk: tk }).then(function (x) {
      if (!x.ok) { el.innerHTML = '<div class="portal" style="margin-top:20px"><div class="err">' + esc(x.error) + '</div></div>'; return; }
      if (x.hecha) { el.innerHTML = '<div class="portal" style="margin-top:20px"><h2 class="t" style="margin-top:0">¡Gracias, ' + esc(x.nombre) + '!</h2><div class="st">Ya recibimos tu opinión.</div></div>'; return; }
      el.innerHTML = '<div class="portal" style="margin-top:20px">' + (x.foto ? '<div style="aspect-ratio:16/9;border-radius:12px;background:#DCE3E1 url(\'' + esc(x.foto) + '\') center/cover;margin-bottom:14px"></div>' : '') +
        '<h2 class="t" style="margin-top:0">¿Qué te pareció, ' + esc(x.nombre) + '?</h2><div class="st">' + esc(x.prop || 'La propiedad que visitaste') + '. Son 20 segundos.</div>' +
        '<div class="im-est">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-pt="' + n + '" aria-label="' + n + ' estrellas">★</button>'; }).join('') + '</div>' +
        '<div class="im-int">' + ['Quiero ofertar', 'Me interesa, tengo dudas', 'No es para mí'].map(function (t) { return '<button data-it="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
        '<div class="campo"><textarea id="im-com" rows="3" maxlength="600" placeholder="¿Algo que te gustó o que no? (opcional)"></textarea></div><button class="btn full acc" id="im-env">Enviar</button><div class="err" id="im-e2"></div></div>';
      el.querySelectorAll('[data-pt]').forEach(function (b) { b.onclick = function () { pt = +b.dataset.pt; el.querySelectorAll('[data-pt]').forEach(function (c) { c.classList.toggle('on', +c.dataset.pt <= pt); }); }; });
      el.querySelectorAll('[data-it]').forEach(function (b) { b.onclick = function () { it = b.dataset.it; el.querySelectorAll('[data-it]').forEach(function (c) { c.classList.toggle('on', c === b); }); }; });
      $('#im-env').onclick = function () {
        if (!pt) { $('#im-e2').textContent = 'Elegí cuántas estrellas.'; return; } if (!it) { $('#im-e2').textContent = 'Elegí una opción.'; return; }
        var b = this; b.disabled = true;
        I.api({ accion: 'im_opinion', id: id, tk: tk, puntaje: pt, interes: it, comentario: $('#im-com').value }).then(function (r) {
          if (!r.ok) { b.disabled = false; $('#im-e2').textContent = r.error; return; }
          el.innerHTML = '<div class="portal" style="margin-top:20px"><h2 class="t" style="margin-top:0">¡Gracias!</h2><div class="st">' + (/ofertar/.test(it) ? 'Te escribimos enseguida para armar la oferta.' : 'Tu opinión nos ayuda mucho.') + '</div></div>';
        });
      };
    });
  }
  function ruta() {
    var h = decodeURIComponent(location.hash.slice(1)), m = h.match(/^p=([\w-]+)$/), o = h.match(/^opinion=([\w-]+\.\w+)$/);
    if (o) { cerrarFicha(); return opinion(o[1]); }
    if (m) ficha(m[1].toUpperCase()); else cerrarFicha();
  }
  window.addEventListener('hashchange', ruta);
  catalogo(); ruta();
}

// ── HTML: panel (pestañas Interesados y Cartera) ──
function imPanelExtra_(D, L) { return '<style>' + IM_CSS_PANEL + '</style><script>(' + imPanelJs_.toString() + ')();</script>'; }
const IM_CSS_PANEL = `.im-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}@media(max-width:760px){.im-k{grid-template-columns:1fr 1fr}}
.im-emb{display:flex;gap:6px;overflow-x:auto;margin-bottom:10px;padding-bottom:2px}.im-emb button{flex:0 0 auto;border:1px solid var(--line);background:var(--paper);border-radius:12px;padding:8px 12px;text-align:left;min-width:104px}
.im-emb button b{display:block;font-size:20px;line-height:1.1}.im-emb button small{color:var(--mut);font-size:12px;font-weight:600}.im-emb button.on{background:var(--ink);color:#fff;border-color:var(--ink)}.im-emb button.on small{color:#B9C6C9}
.im-lst{display:flex;flex-direction:column;gap:8px}.im-i{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:13px 15px;display:grid;grid-template-columns:52px 1fr auto;gap:12px;align-items:start;cursor:pointer}
.im-i:hover{border-color:#C9CDC6}.im-i .ft{width:52px;height:52px;border-radius:10px;background:#E4E8E6 center/cover}.im-i b{font-size:15px}.im-i small{display:block;color:var(--mut);font-size:12.5px;margin-top:1px}
.im-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.im-chips span{font-size:11.5px;background:#F1F0EB;border-radius:99px;padding:2px 8px;color:var(--ink2)}.im-chips span.vis{background:var(--acc2);color:var(--acc);font-weight:600}.im-chips span.seg{background:var(--warn2);color:var(--warn);font-weight:600}
.im-d{text-align:right;display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.im-car{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}.im-c{background:var(--paper);border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
.im-c .ft{aspect-ratio:16/10;background:#E4E8E6 center/cover;position:relative}.im-c .ft .tag{position:absolute;left:10px;top:10px}.im-c .ft .op{position:absolute;right:10px;top:10px;background:rgba(23,37,43,.82);color:#fff;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:700;padding:4px 8px;border-radius:99px}.im-c .ft .op.v{background:rgba(138,75,18,.92)}.im-c .ft .op.a{background:rgba(44,74,107,.92)}.im-c .ft{cursor:pointer}.im-c .cu b.ab{cursor:pointer}.im-c .cu b.ab:hover{text-decoration:underline}
.kp.fil{cursor:pointer}.kp.fil.on{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.im-c .cu{padding:12px 14px 14px;display:flex;flex-direction:column;gap:4px;flex:1}.im-c .cu b{font-size:15px}.im-c .cu small{color:var(--mut);font-size:12.5px}
.im-c .st2{display:flex;gap:10px;font-size:12.5px;color:var(--ink2);margin-top:4px}.im-c .ac{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.im-c .ac button,.im-c .ac a{font-size:12.5px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 10px}
.im-c .ac .pri{background:var(--acc);color:#fff;border-color:var(--acc)}
.im-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.im-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.im-chk{display:flex;gap:16px;flex-wrap:wrap;font-size:13.5px;margin:4px 0 12px}.im-chk label{display:flex;gap:6px;align-items:center}.im-chk input{width:18px;height:18px}
.im-big .in{max-width:640px}.im-fts{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.im-fts .f1{width:86px;height:86px;border-radius:8px;background:#E7E9E6 center/cover;position:relative;border:1px solid var(--line)}
.im-fts .f1 button{position:absolute;top:3px;background:rgba(0,0,0,.6);color:#fff;border-radius:99px;width:22px;height:22px;font-size:12px;line-height:22px}.im-fts .f1 .q{right:3px}.im-fts .f1 .p{left:3px}
.im-fts label{width:86px;height:86px;border-radius:8px;border:1px dashed var(--line);display:grid;place-items:center;color:var(--mut);font-size:12px;text-align:center;cursor:pointer;background:#fff}
.im-conv{font-size:12.5px;color:var(--ink2);background:#F7F6F2;border-radius:10px;padding:10px 12px;white-space:pre-line;max-height:180px;overflow:auto;margin:8px 0}
.im-inf .kp b{font-size:28px}.im-inf .stars{color:#D39B12}
@media print{body.imp-inf .wrap,body.imp-inf .bar{display:none!important}body.imp-inf .hoja{display:block!important;position:static;background:none}body.imp-inf .hoja .in{max-width:none;box-shadow:none}}`;

// Corre en el navegador (panel de la inmobiliaria).
function imPanelJs_() {
  var X = window.AQX; if (!X || (window.D && window.D.duenio)) return;
  var $ = function (s) { return document.querySelector(s); }, esc = X.esc, plata = X.plata, api = X.api, hoja = X.hoja, cerrar = X.cerrar;
  var tabs = $('#tabs'), wrap = $('.wrap'), M = null, cargando = false, fEst = 'activos', buscar = '';
  [['interesados', 'Interesados'], ['cartera', 'Cartera']].reverse().forEach(function (t) {
    var b = document.createElement('button'); b.dataset.t = t[0]; b.textContent = t[1]; b.onclick = function () { X.ir(t[0]); }; tabs.insertBefore(b, tabs.firstChild);
    var s = document.createElement('section'); s.id = 'v-' + t[0]; s.hidden = true; wrap.appendChild(s);
  });
  var mesBar = $('.mes'), avisos = $('#avisos');
  tabs.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var mio = b.dataset.t === 'interesados' || b.dataset.t === 'cartera'; mesBar.style.display = mio ? 'none' : ''; avisos.style.display = mio ? 'none' : ''; }, true);
  function usd(n) { return 'U$S ' + String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  var esperan = []; // si ya hay un pedido en camino, se espera a ese (antes se perdía el aviso y quedaba «Cargando…»)
  function traer(cb) {
    if (cb) esperan.push(cb); if (cargando) return; cargando = true;
    api({ accion: 'panel_im_todo' }).then(function (x) {
      cargando = false; var L = esperan; esperan = [];
      if (!x.ok) { var s = $('#v-interesados'); if (s) s.innerHTML = '<div class="err">' + esc(x.error) + '</div>'; return; }
      M = x; L.forEach(function (f) { try { f(); } catch (e) { console.log(e); } });
    }).catch(function () { cargando = false; esperan = []; });
  }
  function refrescarPagina() { if (M && M.pagina) try { fetch(M.pagina.split('?')[0].replace(/\/?$/, '/') + '_n/refrescar?l=' + encodeURIComponent((window.D && window.D.slug) || ''), { mode: 'no-cors' }); } catch (e) {} }
  function kpis(tipo) {
    var K = M.kpi;
    $('#kpis').innerHTML = (tipo === 'i' ? '<div class="kp"><small>Consultas nuevas (7 días)</small><b>' + K.nuevos + '</b><em>' + K.activos + ' interesados activos</em></div>' +
      '<div class="kp"><small>Visitas agendadas</small><b>' + K.visitas + '</b><em>&nbsp;</em></div><div class="kp' + (K.ofertas ? ' ok' : '') + '"><small>Ofertas</small><b>' + K.ofertas + '</b><em>&nbsp;</em></div>' +
      '<div class="kp' + (K.seguir ? ' bad' : '') + '"><small>Seguimientos para hoy</small><b>' + K.seguir + '</b><em>&nbsp;</em></div>'
      : '<div class="kp"><small>Publicadas</small><b>' + K.publicadas + '</b><em>se ven en la página</em></div><div class="kp"><small>En venta</small><b>' + K.venta + '</b><em>disponibles o reservadas</em></div>' +
      '<div class="kp"><small>En alquiler</small><b>' + K.alquiler + '</b><em>disponibles o reservadas</em></div><div class="kp"><small>Interesados activos</small><b>' + K.activos + '</b><em>&nbsp;</em></div>');
  }
  function tagEst(e) { return '<span class="tag ' + ({ 'Nuevo': 'warn', 'Calificado': 'acc', 'Visita agendada': 'acc', 'Visitó': '', 'Oferta': 'ok', 'Cerrado': 'ok', 'Perdido': '' }[e] || '') + '">' + esc(e) + '</span>'; }
  function prop(id) { return M.props.filter(function (p) { return p.id === id; })[0]; }
  function pers(id) { return M.interesados.filter(function (p) { return p.id === id; })[0]; }
  function nombre1(n) { return String(n || '').split(' ')[0] || ''; }
  // Para la ficha de cada propiedad (AlquileresDuenio.gs) y la lista de Propiedades (Alquileres.gs).
  var fOpC = 'todas';
  X.imProp = function (id) { return M ? prop(id) || null : null; };
  X.imPersona = function (id) { return M ? pers(id) || null : null; };
  X.imInteresados = function (id) { return M ? M.interesados.filter(function (i) { return i.prop === id; }) : []; };
  X.imTraer = function (cb) { traer(function () { if (cb) cb(); else repintar(); }); };
  X.im = { editar: function (id) { editar(id ? prop(id) : null); }, fotos: function (id) { fotos(prop(id)); }, informe: function (id) { informe(id); }, cruce: function (id) { cruce(prop(id)); },
    abrir: function (id) { abrir(id); }, tagEst: function (e) { return tagEst(e); }, pagina: function () { return M ? M.pagina : ''; } };
  function repintar() {
    if (X.fichaAbierta && X.fichaAbierta()) return X.mostrar();
    var t = $('#tabs button.on'); t = t && t.dataset.t;
    if (t === 'cartera' || t === 'interesados') X.tabs[t](); else if (t === 'props') X.mostrar();
  }
  var irViejo = X.ir; X.ir = function (t) { var mio = t === 'interesados' || t === 'cartera'; mesBar.style.display = mio ? 'none' : ''; avisos.style.display = mio ? 'none' : ''; if (mio && X.cerrarFicha) X.cerrarFicha(); irViejo(t); };
  setTimeout(function () { traer(function () { var t = $('#tabs button.on'); if (t && t.dataset.t === 'props') X.mostrar(); }); }, 300);
  // ── Interesados ──
  X.tabs.interesados = function () {
    var el = $('#v-interesados'); mesBar.style.display = 'none'; avisos.style.display = 'none';
    if (!M) { el.innerHTML = '<div class="vacio">Cargando…</div>'; traer(X.tabs.interesados); return; }
    kpis('i');
    var cuenta = {}; M.interesados.forEach(function (i) { cuenta[i.estado] = (cuenta[i.estado] || 0) + 1; });
    var activos = M.interesados.filter(function (i) { return !/Cerrado|Perdido/.test(i.estado); }).length;
    var L = M.interesados.filter(function (i) { return (fEst === 'activos' ? !/Cerrado|Perdido/.test(i.estado) : fEst === 'todos' || i.estado === fEst) && (!buscar || (i.nombre + ' ' + i.wa + ' ' + i.prop + ' ' + i.zona).toLowerCase().indexOf(buscar) >= 0); });
    L.sort(function (a, b) { return (b.segVence ? 1 : 0) - (a.segVence ? 1 : 0); });
    var h = '<div class="cab" style="margin-bottom:10px"><div class="im-emb"><button data-e="activos" class="' + (fEst === 'activos' ? 'on' : '') + '"><b>' + activos + '</b><small>Activos</small></button>' +
      M.estados.map(function (e) { return '<button data-e="' + esc(e) + '" class="' + (fEst === e ? 'on' : '') + '"><b>' + (cuenta[e] || 0) + '</b><small>' + esc(e) + '</small></button>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:8px"><input id="im-bus" placeholder="Buscar" value="' + esc(buscar) + '" style="width:160px;padding:8px 10px"><button class="btn chico" id="im-nuevo">+ Interesado</button></div></div>';
    h += '<div class="im-lst">' + (L.length ? L.map(function (i) {
      var ch = [];
      if (i.visita) ch.push('<span class="vis">Visita ' + esc(i.visita.f.slice(0, 5)) + ' ' + esc(i.visita.h) + '</span>');
      if (i.segVence) ch.push('<span class="seg">Seguir hoy</span>'); else if (i.seg) ch.push('<span>Seguir ' + esc(i.seg.slice(0, 5)) + '</span>');
      if (i.op) ch.push('<span>' + esc(i.op) + '</span>'); if (i.zona) ch.push('<span>' + esc(i.zona) + '</span>'); if (i.amb) ch.push('<span>' + i.amb + ' amb.</span>'); if (i.pres) ch.push('<span>' + esc(i.pres) + '</span>');
      i.req.forEach(function (r) { ch.push('<span>' + esc(r) + '</span>'); });
      if (i.puntaje) ch.push('<span>' + '★'.repeat(i.puntaje) + ' ' + esc(i.interes) + '</span>');
      return '<div class="im-i" data-i="' + esc(i.id) + '"><div class="ft"' + (i.foto ? ' style="background-image:url(\'' + esc(i.foto) + '\')"' : '') + '></div><div><b>' + esc(i.nombre || ('+' + i.wa)) + '</b><small>' +
        esc([i.origen, i.prop ? i.prop + ' · ' + i.propTxt : '', i.fecha.slice(0, 10)].filter(Boolean).join(' · ')) + '</small><div class="im-chips">' + ch.join('') + '</div></div>' +
        '<div class="im-d">' + tagEst(i.estado) + (i.coincide.length ? '<small style="color:var(--acc);font-weight:600">' + i.coincide.length + (i.coincide.length === 1 ? ' propiedad le sirve' : ' propiedades le sirven') + '</small>' : '') + '</div></div>';
    }).join('') : '<div class="tabla"><div class="vacio">' + (M.interesados.length ? 'No hay interesados en este estado.' : 'Todavía no hay interesados. Cuando alguien consulte por el bot o por la página, aparece acá solo.') + '</div></div>') + '</div>';
    el.innerHTML = h;
    el.querySelectorAll('[data-e]').forEach(function (b) { b.onclick = function () { fEst = b.dataset.e; X.tabs.interesados(); }; });
    el.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { abrir(b.dataset.i); }; });
    $('#im-bus').oninput = function () { buscar = this.value.toLowerCase().trim(); var p = this.selectionStart; X.tabs.interesados(); var n = $('#im-bus'); n.focus(); n.setSelectionRange(p, p); };
    $('#im-nuevo').onclick = nuevo;
  };
  function abrir(id) {
    var i = pers(id); if (!i) return; var p = i.prop ? prop(i.prop) : null;
    var tSaludo = 'Hola ' + nombre1(i.nombre) + ', te escribo de ' + M.nombre + '. ';
    var tOp = i.link ? tSaludo + '¿Qué te pareció la visita' + (p ? ' a ' + p.titulo + ' en ' + p.zona : '') + '? Si nos dejás tu opinión acá nos ayuda un montón (son 20 segundos): ' + i.link : '';
    var mails = i.coincide.map(prop).filter(Boolean);
    hoja('<h3>' + esc(i.nombre || '+' + i.wa) + '</h3><div class="sub">' + esc(i.origen) + ' · desde ' + esc(i.fecha) + (i.wa ? ' · +' + esc(i.wa) : '') + '</div>' +
      (p ? '<div class="it" style="display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:10px"><div style="width:54px;height:54px;border-radius:8px;background:#E4E8E6 url(\'' + esc(p.fotos[0] || '') + '\') center/cover;flex:0 0 54px"></div><div><b>' + esc(p.id + ' · ' + p.titulo) + '</b><div style="color:var(--mut);font-size:12.5px">' + esc(p.zona + ' · ' + p.precioTxt) + '</div></div><button class="btn chico sec" id="ie-fi" style="margin-left:auto">Ver ficha</button></div>' : '') +
      (i.visita ? '<div class="aviso" style="background:var(--acc2);color:var(--acc)">Visita agendada: ' + esc(i.visita.f + ' ' + i.visita.h) + (i.visita.quien ? ' con ' + esc(i.visita.quien) : '') + '</div>' : '') +
      (i.opinion ? '<div class="aviso" style="background:#F7F6F2;color:var(--ink2)"><span><b>' + '★'.repeat(i.puntaje) + ' ' + esc(i.interes) + '</b><br>' + esc(i.opinion) + '</span></div>' : '') +
      '<div class="im-2"><div class="campo"><span>Estado</span><select id="ie-e">' + M.estados.map(function (e) { return '<option' + (e === i.estado ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Próximo seguimiento</span><input type="date" id="ie-s" value="' + (i.seg ? i.seg.split('/').reverse().join('-') : '') + '"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Operación</span><select id="ie-op"><option></option>' + ['Alquiler', 'Venta'].map(function (o) { return '<option' + (o === i.op ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Zona</span><input id="ie-z" value="' + esc(i.zona) + '"></div><div class="campo"><span>Presupuesto</span><input id="ie-p" value="' + esc(i.pres) + '"></div></div>' +
      (i.req.length ? '<div class="im-chips" style="margin-bottom:10px">' + i.req.map(function (r) { return '<span>' + esc(r) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="campo"><span>Nota</span><input id="ie-n" maxlength="400" placeholder="Ej.: llamó, quiere ver el sábado"></div>' +
      '<button class="btn full" id="ie-ok">Guardar</button><div class="err" id="ie-err"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' + (i.wa ? '<a class="btn chico sec" target="_blank" rel="noopener" href="' + X.wa(i.wa, tSaludo) + '">WhatsApp</a>' : '') +
      (i.wa ? '<a class="btn chico sec" href="' + esc(M.visitas) + '">Agendar visita</a>' : '') +
      (tOp && i.wa && !i.puntaje ? '<a class="btn chico sec" target="_blank" rel="noopener" id="ie-op2" href="' + X.wa(i.wa, tOp) + '">Pedir opinión de la visita</a>' : '') + '</div>' +
      (mails.length ? '<div class="blk"><h5 style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:18px 0 8px">Le pueden servir</h5>' + mails.map(function (m) {
        var t = tSaludo + 'Entró una propiedad que puede interesarte: ' + m.titulo + ' en ' + m.zona + ', ' + m.precioTxt + '. Mirá las fotos acá: ' + M.pagina + '#p=' + m.id + ' ¿Querés que coordinemos una visita?';
        return '<div style="display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:8px 10px;margin-bottom:6px"><div style="width:44px;height:44px;border-radius:8px;background:#E4E8E6 url(\'' + esc(m.fotos[0] || '') + '\') center/cover;flex:0 0 44px"></div><div style="flex:1;min-width:0"><b style="font-size:13.5px">' + esc(m.id + ' · ' + m.titulo) + '</b><div style="color:var(--mut);font-size:12px">' + esc(m.zona + ' · ' + m.precioTxt) + '</div></div>' +
          (i.wa ? '<a class="btn chico sec" target="_blank" rel="noopener" data-of="' + esc(m.id) + '" href="' + X.wa(i.wa, t) + '">Ofrecer</a>' : '') + '</div>';
      }).join('') + '</div>' : '') +
      (i.conv ? '<h5 style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:18px 0 0">Lo que escribió</h5><div class="im-conv">' + esc(i.conv) + '</div>' : '') +
      (i.notas ? '<h5 style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:12px 0 0">Historial</h5><div class="im-conv">' + esc(i.notas) + '</div>' : '') +
      '<button class="btn chico sec" id="ie-del" style="margin-top:12px;color:var(--bad)">Borrar sus datos (lo pidió)</button>');
    $('#ie-ok').onclick = function () {
      var b = this; b.disabled = true;
      api({ accion: 'panel_im_estado', id: i.id, estado: $('#ie-e').value, seg: $('#ie-s').value, nota: $('#ie-n').value, op: $('#ie-op').value, zona: $('#ie-z').value, pres: $('#ie-p').value }).then(function (x) {
        b.disabled = false; if (!x.ok) { $('#ie-err').textContent = x.error; return; } cerrar(); traer(X.tabs.interesados); });
    };
    if ($('#ie-fi')) $('#ie-fi').onclick = function () { cerrar(); X.ficha(p.id, 'resumen', X.fichaAbierta && X.fichaAbierta() ? 'props' : 'interesados'); };
    if ($('#ie-op2')) $('#ie-op2').addEventListener('click', function () { api({ accion: 'panel_im_avisado', id: i.id, que: 'opinion' }); });
    document.querySelectorAll('[data-of]').forEach(function (a) { a.addEventListener('click', function () { a.textContent = 'Ofrecida ✓'; api({ accion: 'panel_im_avisado', id: i.id, prop: a.dataset.of }); }); });
    $('#ie-del').onclick = function () { if (!confirm('¿Borrar los datos de ' + (i.nombre || 'esta persona') + '? No se puede deshacer.')) return; api({ accion: 'panel_im_borrar', id: i.id }).then(function () { cerrar(); traer(X.tabs.interesados); }); };
  }
  function nuevo() {
    hoja('<h3>Nuevo interesado</h3><div class="sub">Alguien que llamó, vino a la oficina o vio un cartel. Los del bot y la página se cargan solos.</div>' +
      '<div class="im-2"><div class="campo"><span>Nombre</span><input id="in-n"></div><div class="campo"><span>WhatsApp</span><input id="in-w" inputmode="tel"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Origen</span><select id="in-o">' + M.origenes.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Operación</span><select id="in-op"><option>Alquiler</option><option>Venta</option></select></div><div class="campo"><span>Propiedad (código)</span><input id="in-p" placeholder="P07"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Zona</span><input id="in-z"></div><div class="campo"><span>Ambientes</span><input id="in-a" inputmode="numeric"></div><div class="campo"><span>Presupuesto</span><input id="in-pr"></div></div>' +
      '<div class="campo"><span>Nota</span><input id="in-no"></div><button class="btn full" id="in-ok">Guardar</button><div class="err" id="in-e"></div>');
    $('#in-ok').onclick = function () {
      var b = this; b.disabled = true;
      api({ accion: 'panel_im_nuevo', nombre: $('#in-n').value, wa: $('#in-w').value, origen: $('#in-o').value, op: $('#in-op').value, prop: $('#in-p').value, zona: $('#in-z').value, amb: $('#in-a').value, pres: $('#in-pr').value, nota: $('#in-no').value })
        .then(function (x) { b.disabled = false; if (!x.ok) { $('#in-e').textContent = x.error; return; } cerrar(); traer(X.tabs.interesados); });
    };
  }
  // ── Cartera ──
  X.tabs.cartera = function () {
    var el = $('#v-cartera'); mesBar.style.display = 'none'; avisos.style.display = 'none';
    if (!M) { el.innerHTML = '<div class="vacio">Cargando…</div>'; traer(X.tabs.cartera); return; }
    kpis('c');
    var esV = function (p) { return /venta/i.test(p.op); }, esA = function (p) { return /alquiler|temporario/i.test(p.op); };
    var LP = M.props.filter(function (p) { return fOpC === 'todas' || (fOpC === 'venta' ? esV(p) : esA(p)); });
    var h = '<div class="cab" style="margin-bottom:10px"><div class="filtros" style="margin:0">' + [['todas', 'Todas', M.props.length], ['alquiler', 'En alquiler', M.props.filter(esA).length], ['venta', 'En venta', M.props.filter(esV).length]].map(function (f) {
      return '<button data-fop="' + f[0] + '" class="' + (fOpC === f[0] ? 'on' : '') + '">' + f[1] + ' · ' + f[2] + '</button>'; }).join('') + '</div><button class="btn chico" id="im-np">+ Propiedad</button></div>' +
      '<div class="st" style="margin:0 0 12px;color:var(--mut);font-size:13.5px">Tocá una propiedad para ver su ficha completa. Lo que publicás se ve en <a href="' + esc(M.pagina) + '" target="_blank" rel="noopener" style="text-decoration:underline">tu página</a>, cada una con su link para mandar por WhatsApp o Instagram.</div>';
    h += '<div class="im-car">' + (LP.length ? LP.map(function (p) {
      var vis = p.publicar && /Disponible|Reservada/.test(p.estado);
      return '<div class="im-c"><div class="ft" data-fi="' + esc(p.id) + '"' + (p.fotos[0] ? ' style="background-image:url(\'' + esc(p.fotos[0]) + '\')"' : '') + '><span class="tag ' + (p.estado === 'Disponible' ? 'ok' : p.estado === 'Reservada' ? 'warn' : '') + '">' + esc(p.estado) + '</span><span class="op ' + (esV(p) && !esA(p) ? 'v' : esA(p) && !esV(p) ? 'a' : '') + '">' + esc(p.op) + '</span></div>' +
        '<div class="cu"><b class="ab" data-fi="' + esc(p.id) + '">' + esc(p.id + ' · ' + p.titulo) + '</b><small>' + esc(p.dir + (p.zona ? ' · ' + p.zona : '')) + '</small><div style="font-weight:700;margin-top:2px">' + esc(p.precioTxt) + '</div>' +
        '<div class="st2"><span>' + p.consultas + (p.consultas === 1 ? ' consulta' : ' consultas') + '</span><span>' + p.visitas + (p.visitas === 1 ? ' visita' : ' visitas') + '</span><span>' + (vis ? 'Publicada' : 'No se ve en la página') + '</span></div>' +
        '<div class="ac"><button class="pri" data-fi="' + esc(p.id) + '">Ver ficha</button><button data-ed="' + esc(p.id) + '">Editar</button><button data-fo="' + esc(p.id) + '">Fotos (' + p.fotos.length + ')</button>' + (vis ? '<button data-sh="' + esc(p.id) + '">Copiar link</button>' : '') +
        '<button data-in="' + esc(p.id) + '">Informe al dueño</button>' + (p.interesados.length ? '<button class="pri" data-cr="' + esc(p.id) + '">' + p.interesados.length + (p.interesados.length === 1 ? ' interesado busca esto' : ' interesados buscan esto') + '</button>' : '') + '</div></div></div>';
    }).join('') : '<div class="tabla" style="grid-column:1/-1"><div class="vacio">No hay propiedades ' + (fOpC === 'venta' ? 'en venta.' : 'en alquiler.') + '</div></div>') + '</div>';
    el.innerHTML = h;
    $('#im-np').onclick = function () { editar(null); };
    el.querySelectorAll('[data-fop]').forEach(function (b) { b.onclick = function () { fOpC = b.dataset.fop; X.tabs.cartera(); }; });
    el.querySelectorAll('[data-fi]').forEach(function (b) { b.onclick = function () { X.ficha(b.dataset.fi, 'resumen', 'cartera'); }; });
    // Las tarjetas «En venta» / «En alquiler» de arriba también filtran.
    var kp = document.querySelectorAll('#kpis .kp'); [[1, 'venta'], [2, 'alquiler']].forEach(function (k) { var d = kp[k[0]]; if (!d) return; d.classList.add('fil'); d.classList.toggle('on', fOpC === k[1]); d.onclick = function () { fOpC = fOpC === k[1] ? 'todas' : k[1]; X.tabs.cartera(); }; });
    el.querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { editar(prop(b.dataset.ed)); }; });
    el.querySelectorAll('[data-fo]').forEach(function (b) { b.onclick = function () { fotos(prop(b.dataset.fo)); }; });
    el.querySelectorAll('[data-in]').forEach(function (b) { b.onclick = function () { informe(b.dataset.in); }; });
    el.querySelectorAll('[data-cr]').forEach(function (b) { b.onclick = function () { cruce(prop(b.dataset.cr)); }; });
    el.querySelectorAll('[data-sh]').forEach(function (b) { b.onclick = function () { try { navigator.clipboard.writeText(M.pagina + '#p=' + b.dataset.sh); b.textContent = 'Copiado ✓'; } catch (e) { prompt('Copiá el link', M.pagina + '#p=' + b.dataset.sh); } }; });
  };
  function editar(p) {
    var v = function (k) { return p && p[k] != null ? p[k] : ''; }, sel = function (id, ops, val) { return '<select id="' + id + '">' + ops.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'; };
    hoja('<h3>' + (p ? 'Editar ' + esc(p.id) : 'Nueva propiedad') + '</h3><div class="sub">La dirección y el dueño no se muestran en la página: ahí solo se ve la zona.</div>' +
      '<div class="im-2"><div class="campo"><span>Operación</span>' + sel('ep-op', M.ops, v('op') || 'Venta') + '</div><div class="campo"><span>Estado</span>' + sel('ep-es', M.propEstados, v('estado') || 'Disponible') + '</div></div>' +
      '<div class="im-3"><div class="campo" style="grid-column:span 2"><span>Dirección' + (p ? ' (no se cambia acá)' : '') + '</span><input id="ep-dir" value="' + esc(p ? p.dir : '') + '"' + (p ? ' disabled' : '') + '></div><div class="campo"><span>Zona / barrio</span><input id="ep-zo" value="' + esc(v('zona')) + '"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Tipo</span>' + sel('ep-ti', ['Departamento', 'Casa', 'PH', 'Local', 'Oficina', 'Terreno', 'Cochera', 'Galpón', 'Quinta'], v('tipo') || 'Departamento') + '</div><div class="campo"><span>Ambientes</span><input id="ep-am" inputmode="numeric" value="' + esc(v('amb') || '') + '"></div><div class="campo"><span>Dormitorios</span><input id="ep-do" inputmode="numeric" value="' + esc(v('dorm') || '') + '"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Baños</span><input id="ep-ba" inputmode="numeric" value="' + esc(v('banos') || '') + '"></div><div class="campo"><span>m² totales</span><input id="ep-mt" inputmode="decimal" value="' + esc(v('m2t') || '') + '"></div><div class="campo"><span>m² cubiertos</span><input id="ep-mc" inputmode="decimal" value="' + esc(v('m2c') || '') + '"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Precio de venta</span><input id="ep-ve" inputmode="numeric" value="' + esc(v('venta') || '') + '"></div><div class="campo"><span>Moneda</span>' + sel('ep-mo', ['USD', 'ARS'], v('moneda') || 'USD') + '</div><div class="campo"><span>Alquiler por mes ($)</span><input id="ep-pr" inputmode="numeric" value="' + esc(v('precio') || '') + '"></div></div>' +
      '<div class="im-3"><div class="campo"><span>Expensas ($)</span><input id="ep-ex" inputmode="numeric" value="' + esc(v('exp') || '') + '"></div><div class="campo"><span>Cochera</span><input id="ep-co" value="' + esc(v('cochera')) + '" placeholder="Sí, fija"></div><div class="campo"><span>Antigüedad</span><input id="ep-an" value="' + esc(v('antig')) + '" placeholder="10 años / A estrenar"></div></div>' +
      '<div class="im-chk"><label><input type="checkbox" id="ep-cr"' + (p && p.credito ? ' checked' : '') + '> Apto crédito</label><label><input type="checkbox" id="ep-ma"' + (p && p.mascotas ? ' checked' : '') + '> Acepta mascotas</label><label><input type="checkbox" id="ep-pu"' + (!p || p.publicar ? ' checked' : '') + '> Publicar en la página</label></div>' +
      '<div class="campo"><span>Descripción</span><textarea id="ep-de" rows="4" maxlength="1500">' + esc(v('desc')) + '</textarea></div>' +
      '<div class="campo"><span>Amenities</span><input id="ep-ame" value="' + esc(v('amen')) + '" placeholder="Pileta, SUM, parrilla, seguridad 24 h"></div>' +
      '<div class="campo"><span>Requisitos para alquilar</span><input id="ep-rq" value="' + esc(v('req')) + '" placeholder="Garantía propietaria o seguro de caución, ingresos 3 veces el alquiler"></div>' +
      '<div class="campo"><span>Video (link de YouTube, Instagram o Drive)</span><input id="ep-vi" value="' + esc(v('video')) + '"></div>' +
      '<div class="im-2"><div class="campo"><span>Propietario</span><input id="ep-du" value="' + esc(v('duenio')) + '"></div><div class="campo"><span>WhatsApp del propietario</span><input id="ep-wd" inputmode="tel" value="' + esc(v('waD')) + '"></div></div>' +
      '<button class="btn full acc" id="ep-ok">' + (p ? 'Guardar cambios' : 'Cargar propiedad') + '</button><div class="err" id="ep-e"></div>');
    document.getElementById('hoja').classList.add('im-big');
    $('#ep-ok').onclick = function () {
      var b = this; b.disabled = true;
      var o = { accion: 'panel_im_prop', id: p ? p.id : '', op: $('#ep-op').value, estado: $('#ep-es').value, dir: $('#ep-dir').value, zona: $('#ep-zo').value, tipo: $('#ep-ti').value, amb: $('#ep-am').value, dorm: $('#ep-do').value,
        banos: $('#ep-ba').value, m2t: $('#ep-mt').value, m2c: $('#ep-mc').value, venta: $('#ep-ve').value, moneda: $('#ep-mo').value, precio: $('#ep-pr').value, exp: $('#ep-ex').value, cochera: $('#ep-co').value,
        antig: $('#ep-an').value, credito: $('#ep-cr').checked, mascotas: $('#ep-ma').checked, publicar: $('#ep-pu').checked, desc: $('#ep-de').value, amen: $('#ep-ame').value, req: $('#ep-rq').value,
        video: $('#ep-vi').value, duenio: $('#ep-du').value, waD: $('#ep-wd').value };
      if (p) delete o.dir;
      api(o).then(function (x) {
        b.disabled = false; if (!x.ok) { $('#ep-e').textContent = x.error; return; }
        cerrar(); document.getElementById('hoja').classList.remove('im-big'); refrescarPagina();
        traer(function () { if (X.fichaAbierta && X.fichaAbierta()) { X.cargar(); X.mostrar(); } else X.tabs.cartera(); if (!p) fotos(prop(x.id)); });
      });
    };
  }
  function leer(f, cb) {
    if (!/^image\//.test(f.type)) return cb(null, 'Tiene que ser una foto.');
    var img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () { var k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); cb(c.toDataURL('image/jpeg', 0.8)); };
    img.onerror = function () { cb(null, 'No pudimos leer la foto.'); }; img.src = u;
  }
  function fotos(p) {
    if (!p) return;
    function pintar() {
      $('#fp-l').innerHTML = p.fotos.map(function (f, i) { return '<div class="f1" style="background-image:url(\'' + esc(f) + '\')">' + (i ? '<button class="p" title="Poner primera" data-pr="' + esc(f) + '">★</button>' : '') + '<button class="q" title="Quitar" data-q="' + esc(f) + '">×</button></div>'; }).join('') +
        (p.fotos.length < 12 ? '<label>+ Fotos<input type="file" id="fp-f" accept="image/*" multiple hidden></label>' : '');
      document.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { b.disabled = true; api({ accion: 'panel_im_foto_quitar', id: p.id, url: b.dataset.q }).then(function (x) { if (x.ok) { p.fotos = x.fotos; pintar(); hecho(); } }); }; });
      document.querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () { api({ accion: 'panel_im_foto_orden', id: p.id, url: b.dataset.pr }).then(function (x) { if (x.ok) { p.fotos = x.fotos; pintar(); hecho(); } }); }; });
      if ($('#fp-f')) $('#fp-f').onchange = function () {
        var fs = Array.prototype.slice.call(this.files, 0, 12 - p.fotos.length), n = 0;
        var sig = function () {
          if (!fs.length) { $('#fp-e').textContent = ''; hecho(); return; }
          var f = fs.shift(); n++; $('#fp-e').textContent = 'Subiendo foto ' + n + '…';
          leer(f, function (d, e) { if (e) { $('#fp-e').textContent = e; return sig(); }
            api({ accion: 'panel_im_foto', id: p.id, foto: d }).then(function (x) { if (!x.ok) { $('#fp-e').textContent = x.error; return; } p.fotos = x.fotos; pintar(); sig(); }).catch(function () { $('#fp-e').textContent = 'Se cortó la conexión. Probá de nuevo.'; }); });
        };
        sig();
      };
    }
    function hecho() { refrescarPagina(); traer(function () { if ($('#hoja').classList.contains('on')) return; if (X.fichaAbierta && X.fichaAbierta()) X.mostrar(); else X.tabs.cartera(); }); }
    hoja('<h3>Fotos de ' + esc(p.id) + '</h3><div class="sub">' + esc(p.titulo + ' · ' + p.zona) + '. Hasta 12. La primera es la portada (★ para cambiarla). Se achican solas antes de subir.</div><div class="im-fts" id="fp-l"></div><div class="err" id="fp-e" style="color:var(--mut)"></div><button class="btn full" data-cerrar style="margin-top:10px">Listo</button>');
    pintar();
  }
  function cruce(p) {
    var L = p.interesados.map(pers).filter(Boolean);
    hoja('<h3>Le puede servir a…</h3><div class="sub">' + esc(p.id + ' · ' + p.titulo + ' · ' + p.zona + ' · ' + p.precioTxt) + '. Buscan algo así (operación, zona, ambientes y presupuesto).</div>' + L.map(function (i) {
      var t = 'Hola ' + nombre1(i.nombre) + ', te escribo de ' + M.nombre + '. Entró una propiedad que puede interesarte: ' + p.titulo + ' en ' + p.zona + ', ' + p.precioTxt + '. Mirá las fotos acá: ' + M.pagina + '#p=' + p.id + ' ¿Querés que coordinemos una visita?';
      return '<div style="display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px"><div style="flex:1;min-width:0"><b>' + esc(i.nombre || '+' + i.wa) + '</b><div style="color:var(--mut);font-size:12.5px">' + esc([i.op, i.zona, i.amb ? i.amb + ' amb.' : '', i.pres].filter(Boolean).join(' · ')) + '</div></div>' +
        (i.wa ? '<a class="btn chico acc" target="_blank" rel="noopener" data-of="' + esc(i.id) + '" href="' + X.wa(i.wa, t) + '">Ofrecer por WhatsApp</a>' : '') + '</div>';
    }).join(''));
    document.querySelectorAll('[data-of]').forEach(function (a) { a.addEventListener('click', function () { a.textContent = 'Ofrecida ✓'; a.classList.remove('acc'); api({ accion: 'panel_im_avisado', id: a.dataset.of, prop: p.id }); }); });
  }
  function informe(id) {
    hoja('<div class="vacio">Armando el informe…</div>');
    api({ accion: 'panel_im_informe', id: id }).then(function (x) {
      if (!x.ok) { hoja('<div class="err">' + esc(x.error) + '</div>'); return; }
      var P = x.prop, org = Object.keys(x.origen).map(function (k) { return k + ': ' + x.origen[k]; }).join(' · ');
      var txt = 'Hola ' + nombre1(P.duenio) + ', te paso cómo viene ' + P.titulo + ' en ' + P.zona + (P.dias ? ' (' + P.dias + ' días publicada)' : '') + ': ' + x.consultas + ' consultas, ' + x.visitas + ' visitas' + (x.agendadas ? ' y ' + x.agendadas + ' agendadas' : '') +
        (x.prom ? '. Puntaje promedio de quienes la vieron: ' + String(x.prom).replace('.', ',') + ' de 5' : '') + (x.ofertas ? '. Hay ' + x.ofertas + (x.ofertas === 1 ? ' interesado en ofertar' : ' interesados en ofertar') : '') + '. Cualquier cosa me escribís. ' + x.nombre;
      hoja('<div class="im-inf"><div class="sub" style="margin:0">' + esc(x.nombre) + ' · ' + esc(x.hoy) + '</div><h3>Informe de tu propiedad</h3><div class="sub">' + esc(P.titulo + ' · ' + P.dir + ' · ' + P.precio) + (P.desde ? ' · publicada desde ' + esc(P.desde) : '') + '</div>' +
        (P.foto ? '<div style="aspect-ratio:16/8;border-radius:12px;background:#E4E8E6 url(\'' + esc(P.foto) + '\') center/cover;margin-bottom:12px"></div>' : '') +
        '<div class="kpis" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div class="kp"><small>Consultas</small><b>' + x.consultas + '</b></div><div class="kp"><small>Visitas</small><b>' + x.visitas + '</b><em>' + (x.agendadas ? x.agendadas + ' agendadas' : '&nbsp;') + '</em></div>' +
        '<div class="kp"><small>Puntaje</small><b>' + (x.prom ? String(x.prom).replace('.', ',') : '—') + '</b><em>de 5</em></div><div class="kp' + (x.ofertas ? ' ok' : '') + '"><small>Quieren ofertar</small><b>' + x.ofertas + '</b></div></div>' +
        (org ? '<div class="st" style="font-size:13px;color:var(--mut);margin-bottom:10px">De dónde vinieron: ' + esc(org) + '</div>' : '') +
        (x.opiniones.length ? '<h5 style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin:14px 0 6px">Qué dijeron después de verla</h5>' + x.opiniones.map(function (o) { return '<div style="border-top:1px solid var(--line2);padding:8px 0;font-size:13.5px"><span class="stars">' + '★'.repeat(o.puntaje) + '</span> <b>' + esc(o.nombre) + '</b> · ' + esc(o.interes) + (o.opinion && o.opinion !== '(sin comentario)' ? '<div style="color:var(--ink2)">' + esc(o.opinion) + '</div>' : '') + '</div>'; }).join('') : '<div class="st" style="font-size:13px;color:var(--mut)">Todavía no hay opiniones de visitas.</div>') +
        '<div class="noimp" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' + (P.waD ? '<a class="btn acc" target="_blank" rel="noopener" href="' + X.wa(P.waD, txt) + '">Mandar al dueño por WhatsApp</a>' : '') + '<button class="btn sec" id="inf-imp">Imprimir o PDF</button></div></div>');
      $('#inf-imp').onclick = function () { document.body.classList.add('imp-inf'); window.print(); setTimeout(function () { document.body.classList.remove('imp-inf'); }, 500); };
    });
  }
  // Abre en Interesados apenas carga el panel (lo nuevo de la inmobiliaria).
  var tocoTab = false; tabs.addEventListener('click', function () { tocoTab = true; });
  var espera = setInterval(function () { if (tocoTab) return clearInterval(espera); if (X.R() && M) { clearInterval(espera); if (M.interesados && M.interesados.length && !/#(cobros|contratos)/.test(location.hash)) { mesBar.style.display = 'none'; avisos.style.display = 'none'; X.ir('interesados'); } } }, 150);
  setTimeout(function () { clearInterval(espera); }, 30000);
  setInterval(function () { if (!document.hidden && !$('#hoja').classList.contains('on')) traer(function () { var t = $('#tabs button.on'); if (t && X.tabs[t.dataset.t] && /interesados|cartera/.test(t.dataset.t)) X.tabs[t.dataset.t](); }); }, 120000);
}

// Actas de la demo: baja fotos de ejemplo (Unsplash) a la carpeta privada de actas y arma dos actas. Borra las de la corrida anterior.
function imDemoActas_(ss, K, P, m, U) {
  const sh = ss.getSheetByName('Actas'); if (!sh) return;
  apActas_(ss).forEach(a => a.amb.forEach(x => x.f.forEach(f => { try { DriveApp.getFileById(f).setTrashed(true); } catch (e) {} })));
  if (sh.getLastRow() > 3) sh.getRange(4, 1, sh.getLastRow() - 3, sh.getLastColumn()).clearContent();
  const car = apCarpeta_(ss, 'Actas de entrega');
  const foto = (id, nom) => { try { return car.createFile(UrlFetchApp.fetch(U(id, 900)).getBlob().setName(nom + '.jpg')).getId(); } catch (e) { Logger.log('foto ' + nom + ': ' + e); return ''; } };
  const arma = (aid, c, amb, est, med, llaves, obs, conf, fecha) => {
    const k = K.find(x => x[0] === c), p = P.find(x => x[0] === k[1]);
    const A = amb.map(x => ({ n: x[0], e: x[1], o: x[2], f: x[3].map((f, j) => foto(f, aid + ' ' + x[0] + ' ' + (j + 1))).filter(String) }));
    nlAgregar_(ss, 'Actas', { ID: aid, Fecha: fecha, Tipo: 'Entrega', Contrato: c, Propiedad: p[1] + ' ' + p[2], Inquilino: k[2], Ambientes: JSON.stringify(A), Medidores: JSON.stringify(med), Llaves: llaves,
      Observaciones: obs, Estado: est, Conformidad: conf, Notas: 'Demo' }, 'ID');
  };
  arma('ACT-DEMO-1', 'C03', [['Entrada y living', 'Muy bueno', 'Pintura nueva, piso flotante sin marcas.', ['1505693416388-ac5ce068fe85']],
    ['Cocina', 'Bueno', 'Anafe y horno funcionando. Una alacena con la bisagra floja.', ['1556911220-bff31c812dba']], ['Baño', 'Bueno', 'Grifería y depósito OK.', ['1552321554-5fefe8c9ef14']]],
    'Conforme', { luz: '048213', gas: '—', agua: '—' }, '2 juegos (puerta y portero)', 'Se entrega pintado y limpio.', 'Conforme · Tomás Ejemplo desde su portal (WhatsApp 5491100000723) · ' + m(-23) + ' 18:40', m(-23));
  arma('ACT-DEMO-2', 'C04', [['Salón', 'Bueno', 'Piso de porcelanato con dos baldosas marcadas.', ['1441986300917-64674bd600d8']], ['Baño', 'Bueno', '', ['1552321554-5fefe8c9ef14']],
    ['Depósito', 'Regular', 'Humedad en la pared del fondo (avisado al dueño).', []], ['Frente y vidriera', 'Muy bueno', 'Vidriera y persiana funcionando.', []]],
    'Enviada', { luz: '112907', agua: '3-998877-1' }, '3 llaves y control de la persiana', 'Local en condiciones para gastronomía.', '', m(-11));
}

// ── Demo (solo editor). Datos ficticios. Arma "Inmobiliaria Ficticia" (slug inmobiliaria-ficticia). ──
function crearDemoInmobiliaria() {
  const pr = PropertiesService.getScriptProperties();
  let id = nlProp_('INMOBILIARIA_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Inmobiliaria_DEMO', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('INMOBILIARIA_DEMO_ID', id); }
  try { tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id); } catch (e) {}
  Logger.log('pestañas: ' + aqPreparar_(id));
  const ss = SpreadsheetApp.openById(id); Logger.log('comercial: ' + imPreparar_(ss).join(', '));
  const cid = 'TURN-DEMO-INM', hoy = tuHoy_(), mes = aqMes_(hoy);
  let cod = nlProp_('INMOBILIARIA_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('INMOBILIARIA_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Inmobiliaria Ficticia', tipo_negocio: AQ_TIPO, direccion: 'Av. Cabildo 2450, Belgrano (dato ficticio)', instagram: '@inmobiliaria.ficticia.demo',
    whatsapp_local: '5491100000700', telefono_encargado: '5491100000799', mod_turnos: 'Sí', turno_anticipacion_horas: 4, turno_dias_adelante: 14, turno_intervalo_min: 30, turno_cancelar_horas: 3,
    turno_mensaje: 'Listo, te esperamos en la visita. Te pasamos la dirección exacta por WhatsApp. Si no podés venir, avisanos.', medios_pago: 'Transferencia', codigo_panel: cod, mod_resena: 'No', mod_fidelizacion: 'No',
    nombre_asistente: 'Sofía', tono: 'Cercano', aq_modo: 'Inmobiliaria', aq_alias: 'INMO.FICTICIA.DEMO', aq_titular: 'Inmobiliaria Ficticia (demo)', aq_recargo_dia: '0,5', aq_comision: '5',
    aq_mensaje_pago: 'Cuando pagues, tocá "Ya pagué" así lo registramos y te queda el recibo.', ciudad: 'Buenos Aires' };
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, true));
  const sv = ss.getSheetByName('Servicios'); if (sv.getLastRow() > 3) sv.getRange(4, 1, sv.getLastRow() - 3, sv.getLastColumn()).clearContent();
  nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': '', Servicio: 'Visita a una propiedad', 'Descripción': 'Te acompañamos a ver la propiedad', 'Duración (min)': 30, Precio: 0, 'Precio desde': false, Profesionales: 'Todos', Online: true, Disponible: true }, true);
  const pf = ss.getSheetByName('Profesionales'); if (pf.getLastRow() > 3) pf.getRange(4, 1, pf.getLastRow() - 3, pf.getLastColumn()).clearContent();
  [['Sofía', 'Ventas', '10-19', '10-19', '10-19', '10-19', '10-19', '10-14', ''], ['Martín', 'Alquileres', '9-18', '9-18', '9-18', '9-18', '9-18', '', '']]
    .forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: p[2], Martes: p[3], 'Miércoles': p[4], Jueves: p[5], Viernes: p[6], 'Sábado': p[7], Domingo: p[8], Activo: true }, true));
  const limpiar = n => { const sh = ss.getSheetByName(n); if (sh && sh.getLastRow() > 3) sh.getRange(4, 1, sh.getLastRow() - 3, sh.getLastColumn()).clearContent(); };
  ['Propiedades', 'Contratos', 'Cobros alquiler', 'Reclamos', 'Gastos', 'Interesados', 'Turnos', 'Servicios propiedad', 'Pagos de servicios'].forEach(limpiar);
  // Columnas de la parte de alquileres extra (Actas, Aviso fin, Factura/Vence/Verificación) antes de cargar datos.
  try { apPreparar_(ss); } catch (e) { Logger.log('apPreparar_: ' + e); }
  const U = (x, w) => 'https://images.unsplash.com/photo-' + x + '?auto=format&fit=crop&w=' + (w || 1600) + '&q=70';
  const F = { living1: U('1502672260266-1c1ef2d93688'), living2: U('1493809842364-78817add7ffb'), cocina1: U('1556911220-bff31c812dba'), dorm1: U('1522771739844-6a9f6d5f14af'),
    bano1: U('1552321554-5fefe8c9ef14'), balcon: U('1512918728675-ed5a9ecdebfd'), casa1: U('1568605114967-8130f3a36994'), casa2: U('1570129477492-45c003edd2be'), jardin: U('1600585154340-be6161a56a0c'),
    ph1: U('1600596542815-ffad4c1539a9'), mono: U('1505693416388-ac5ce068fe85'), loft: U('1536376072261-38c75010e6c9'), local: U('1441986300917-64674bd600d8'), cocina2: U('1556909114-f6e7ad7d3136'),
    living3: U('1560448204-e02f11c3d0e2'), dorm2: U('1505691938895-1758d7feb511'), pileta: U('1576013551627-0cc20b96c2a7'), terraza: U('1600566753190-17f0baa2a6c3') };
  const fs = a => a.map(k => F[k]).join('\n');
  // [ID, dirección, unidad, zona, tipo, amb, dueño, wa dueño, estado, alquiler, expensas, descripción, publicar, operación, venta, m2t, m2c, dorm, baños, cochera, antigüedad, crédito, mascotas, amenities, fotos, requisitos, días publicada]
  const P = [
    ['P01', 'Av. Ficticia 1234', '3° B', 'Belgrano', 'Departamento', 2, 'Marta Ejemplo', '5491100000711', 'Alquilada', 540000, 85000, '', false, 'Alquiler', '', 52, 48, 1, 1, '', '15 años', false, false, '', fs(['living1']), '', 300],
    ['P02', 'Calle Demo 456', 'PB', 'Colegiales', 'Departamento', 3, 'Marta Ejemplo', '5491100000711', 'Alquilada', 690000, 110000, '', false, 'Alquiler', '', 70, 66, 2, 1, '', '30 años', false, true, '', fs(['living2']), '', 200],
    ['P03', 'Av. Inventada 900', '7° A', 'Palermo', 'Departamento', 1, 'Jorge Ficticio', '5491100000712', 'Alquilada', 480000, 70000, '', false, 'Alquiler', '', 34, 32, 0, 1, '', '8 años', false, false, '', fs(['mono']), '', 120],
    ['P04', 'Calle Ejemplo 2280', '5° C', 'Belgrano', 'Departamento', 2, 'Marta Ejemplo', '5491100000711', 'Disponible', 620000, 90000, 'Luminoso dos ambientes al contrafrente con balcón aterrazado y cocina separada. Placard en el dormitorio, baño completo con ventana. A 3 cuadras de Cabildo y del subte D.', true, 'Alquiler', '', 50, 45, 1, 1, 'No', '20 años', false, true, 'Laundry, terraza común', fs(['living3', 'cocina1', 'dorm1', 'bano1', 'balcon']), 'Garantía propietaria o seguro de caución. Ingresos demostrables (3 veces el alquiler). Contrato a 2 años con ajuste ICL cada 6 meses.', 12],
    ['P05', 'Calle Demo 1500', '2° D', 'Coghlan', 'Departamento', 3, 'Inversiones Demo SA', '5491100000713', 'Disponible', 780000, 120000, 'Tres ambientes al frente con dependencia de servicio. Living comedor amplio, cocina con lavadero, dos dormitorios con placard. A dos cuadras de la estación Coghlan.', true, 'Alquiler y venta', 158000, 78, 72, 2, 2, 'No', '40 años', true, false, '', fs(['living2', 'cocina2', 'dorm2', 'bano1']), 'Garantía propietaria o seguro de caución. Ingresos demostrables.', 25],
    ['P06', 'Av. Inventada 4100', '', 'Saavedra', 'PH', 3, 'Jorge Ficticio', '5491100000712', 'Reservada', '', 0, 'PH reciclado sin expensas, con patio y terraza propia con parrilla. Dos dormitorios, cocina integrada y lavadero. Ideal familia.', true, 'Venta', 135000, 95, 70, 2, 1, 'No', 'Reciclado 2022', true, true, 'Terraza propia con parrilla', fs(['ph1', 'terraza', 'cocina1', 'dorm1']), '', 40],
    ['P07', 'Pasaje Prueba 78', '', 'Villa Urquiza', 'Casa', 5, 'Familia Ejemplo', '5491100000714', 'Disponible', '', 0, 'Casa en dos plantas sobre lote propio, con jardín, pileta y quincho. Cuatro dormitorios (uno en suite), escritorio, cocina comedor diario y cochera para dos autos. Calle arbolada y tranquila.', true, 'Venta', 395000, 300, 240, 4, 3, 'Sí, para 2 autos', '25 años', true, true, 'Pileta, quincho con parrilla, jardín', fs(['casa1', 'jardin', 'pileta', 'living1', 'cocina2', 'dorm2']), '', 18],
    ['P08', 'Av. Ficticia 3300', '9° A', 'Núñez', 'Departamento', 4, 'Inversiones Demo SA', '5491100000713', 'Disponible', '', 210000, 'Semipiso de cuatro ambientes con vista abierta al río. Living comedor con balcón corrido, cocina con isla, tres dormitorios (uno en suite) y cochera fija. Edificio con amenities.', true, 'Venta', 289000, 118, 104, 3, 2, 'Sí, fija', '12 años', true, false, 'Pileta, gimnasio, SUM, seguridad 24 h', fs(['living3', 'balcon', 'cocina1', 'dorm1', 'bano1', 'pileta']), '', 6],
    ['P09', 'Calle Inventada 615', '1° B', 'Palermo', 'Departamento', 1, 'Jorge Ficticio', '5491100000712', 'Disponible', 520000, 65000, 'Monoambiente divisible a estrenar, con balcón y cocina integrada. Edificio con terraza y laundry. A metros de Plaza Serrano.', true, 'Alquiler y venta', 98000, 38, 34, 0, 1, 'No', 'A estrenar', true, true, 'Terraza con parrilla, laundry', fs(['loft', 'mono', 'bano1']), 'Seguro de caución. Ingresos demostrables.', 4],
    ['P10', 'Av. Ejemplo 5100', 'Local', 'Villa Urquiza', 'Local', '', 'Familia Ejemplo', '5491100000714', 'Disponible', 950000, 0, 'Local a la calle sobre avenida, 60 m² con vidriera de 6 m, baño y depósito. Ideal gastronomía o comercio.', true, 'Alquiler', '', 75, 60, 0, 1, 'No', '30 años', false, false, '', fs(['local']), 'Garantía propietaria. Contrato a 3 años.', 30],
    ['P11', 'Calle Ejemplo 3300', 'Local 2', 'Núñez', 'Local', '', 'Inversiones Demo SA', '5491100000713', 'Alquilada', 900000, 45000, '', false, 'Alquiler', '', 50, 45, 0, 1, '', '35 años', false, false, '', fs(['local']), '', 400]];
  P.forEach(p => nlAgregar_(ss, 'Propiedades', { ID: p[0], 'Dirección': p[1], Unidad: p[2], Zona: p[3], Tipo: p[4], Ambientes: p[5], Propietario: p[6], 'WhatsApp propietario': "'" + p[7], Estado: p[8], 'Alquiler pedido': p[9],
    Expensas: p[10], 'Descripción': p[11], 'Foto (link)': p[24].split('\n')[0], Publicar: p[12], 'Operación': p[13], 'Precio venta': p[14], Moneda: p[14] ? 'USD' : '', 'm² totales': p[15], 'm² cubiertos': p[16],
    Dormitorios: p[17], 'Baños': p[18], Cochera: p[19], 'Antigüedad': p[20], 'Apto crédito': p[21], 'Acepta mascotas': p[22], Amenities: p[23], 'Fotos (links)': p[24], Requisitos: p[25],
    'Publicada desde': p[12] ? aqDdmm_(tuSumarDias_(hoy, -p[26])) : '' }, 'ID'));
  const m = n => aqDdmm_(aqSumarMeses_(mes + '-01', n));
  const K = [['C01', 'P01', 'Lucía Ficticia', '5491100000721', m(-14), m(22), 540000, 85000, 'ICL', 6, m(-2), 10, 'inm001'],
    ['C02', 'P02', 'Pedro Demo', '5491100000722', m(-5), m(31), 690000, 110000, 'IPC', 3, m(-2), 10, 'inm002'],
    ['C03', 'P03', 'Tomás Ejemplo', '5491100000723', m(-23), m(1), 480000, 70000, 'IPC', 3, m(-2), 10, 'inm003'],
    ['C04', 'P11', 'Café Ficticio SRL', '5491100000724', m(-11), m(25), 900000, 45000, '% fijo', 4, m(-4), 5, 'inm004']];
  // C01 ajusta por ICL este mes (último ajuste hace 6 meses), C03 termina el mes que viene (aviso de fin), C04 ajusta por % fijo este mes.
  K[0][10] = m(-6);
  K.forEach(k => nlAgregar_(ss, 'Contratos', { ID: k[0], Propiedad: k[1], Inquilino: k[2], 'WhatsApp inquilino': "'" + k[3], Inicio: k[4], Fin: k[5], Alquiler: k[6], Expensas: k[7], Ajuste: k[8], 'Cada (meses)': k[9], 'Último ajuste': k[10],
    'Día de pago': k[11], 'Depósito': k[6], Estado: 'Vigente', 'Código': k[12], Notas: '' }, 'ID'));
  const D = tuDatos_(ss); D.cfg.aq_comision = 5;
  const mes2 = aqMes_(aqSumarMeses_(mes + '-01', -2)), medios = ['Transferencia', 'Transferencia', 'Mercado Pago', 'Efectivo'];
  [-2, -1, 0].forEach(n => aqGenerar_(ss, D, aqMes_(aqSumarMeses_(mes + '-01', n))));
  let rn = 0;
  aqCobros_(ss).forEach((cb, i) => {
    const dia = Math.max(+cb.vence.slice(8) - 2, 1);
    if (cb.mes < mes) nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Pagado', Pagado: cb.total, 'Fecha de pago': aqDdmm_(cb.mes + '-' + ('0' + dia).slice(-2)), Medio: medios[i % 4], Recibo: 'R-' + ('0000' + (++rn)).slice(-5),
      Liquidado: cb.mes === mes2 ? aqDdmm_(cb.mes + '-15') : '' }, false);
    else if (cb.con === 'C01') nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Pagado', Pagado: cb.total, 'Fecha de pago': aqDdmm_(hoy), Medio: 'Mercado Pago', Recibo: 'R-' + ('0000' + (++rn)).slice(-5) }, false);
    else if (cb.con === 'C02') nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Informado', Medio: 'Transferencia', Notas: 'Inquilino avisó que pagó (demo)' }, false);
    else if (cb.con === 'C04') nlActualizar_(ss, 'Cobros alquiler', 'ID', { ID: cb.id, Estado: 'Parcial', Pagado: 500000, 'Fecha de pago': aqDdmm_(cb.mes + '-05'), Medio: 'Transferencia', Recibo: 'R-' + ('0000' + (++rn)).slice(-5), Notas: 'Pagó una parte, el resto la semana que viene (demo)' }, false);
    // C03 queda pendiente y vencido: muestra el recargo y el botón de recordar por WhatsApp.
  });
  // Reclamos y gastos (el resuelto a cargo del propietario pasa a Gastos y entra en la liquidación).
  const KP = c => { const k = K.find(x => x[0] === c), p = P.find(x => x[0] === k[1]); return { k, dir: p[1] + ' ' + p[2] }; };
  [['Humedad o filtraciones', 'Normal', 'Mancha de humedad en el techo del dormitorio después de la lluvia.', 'Nuevo', '', '', '', 'C02', -2],
   ['Plomería', 'Urgente', 'Pierde agua debajo de la bacha de la cocina, se moja el mueble.', 'En curso', 'Plomero Demo', 35000, 'Propietario', 'C01', -4],
   ['Electricidad', 'Normal', 'Salta la térmica cuando uso el horno y el lavarropas juntos.', 'Nuevo', '', '', '', 'C03', -1],
   ['Cerrajería', 'Normal', 'La persiana del local se traba al bajarla.', 'Resuelto', 'Cerrajería Ficticia', 48000, 'Propietario', 'C04', -9]]
    .forEach((r, i) => { const x = KP(r[7]); nlAgregar_(ss, 'Reclamos', { ID: 'R-DEMO-' + (i + 1), Fecha: aqDdmm_(tuSumarDias_(hoy, r[8])) + ' 10:' + (15 + i), Contrato: r[7], Propiedad: x.dir, Inquilino: x.k[2], WhatsApp: "'" + x.k[3],
      Tema: r[0], Urgencia: r[1], Detalle: r[2], Estado: r[3], 'A cargo de': r[4], Costo: r[5], Paga: r[6] }, 'ID'); });
  nlAgregar_(ss, 'Gastos', { ID: 'G-R-DEMO-4', Fecha: aqDdmm_(tuSumarDias_(hoy, -8)), Propiedad: 'P11', Concepto: 'Reclamo Cerrajería (Cerrajería Ficticia)', Monto: 48000, Paga: 'Propietario' }, 'ID');
  nlAgregar_(ss, 'Gastos', { ID: 'G-DEMO-2', Fecha: aqDdmm_(tuSumarDias_(hoy, -6)), Propiedad: 'P02', Concepto: 'ABL del bimestre', Monto: 24000, Paga: 'Propietario' }, 'ID');
  // Servicios de cada propiedad (números ficticios): estado del mes, una factura leída del mail y un comprobante revisado por IA.
  const SV = [['P01', 'Luz', 'Edesur', '00123456', 'Inquilino', 'Pagado', 23400, 'IA: comprobante OK · $ 23.400'], ['P01', 'Gas', 'Metrogas', '7700112233', 'Inquilino', 'Pendiente', 18900, ''],
    ['P01', 'Agua (AySA)', 'AySA', '1-234567-8', 'Propietario', 'Pagado', 15800, ''], ['P01', 'ABL / Inmobiliario', 'AGIP', '3456789', 'Propietario', 'Pagado', 12900, ''],
    ['P02', 'Luz', 'Edenor', '99887766', 'Inquilino', 'Con deuda', 41200, ''], ['P02', 'Gas', 'Metrogas', '7700445566', 'Inquilino', 'Pagado', 18700, 'IA: revisar, el monto $ 17.200 no coincide con la factura de $ 18.700'],
    ['P02', 'ABL / Inmobiliario', 'AGIP', '1122334', 'Propietario', 'Pendiente', 0, ''], ['P03', 'Luz', 'Edesur', '55443322', 'Inquilino', 'Pagado', 32300, ''],
    ['P03', 'Expensas', 'Consorcio Av. Inventada 900', '7A', 'Inquilino', 'Pagado', 70000, ''], ['P11', 'Luz', 'Edesur', '00776655', 'Inquilino', 'Pagado', 88000, ''], ['P11', 'Agua (AySA)', 'AySA', '3-998877-1', 'Inquilino', 'Pendiente', 0, '']];
  SV.forEach((v, i) => {
    const sid = 'SV-DEMO-' + (i + 1), mail = i === 1 || i === 4;
    nlAgregar_(ss, 'Servicios propiedad', { ID: sid, Propiedad: v[0], Servicio: v[1], Empresa: v[2], 'Número de cliente': "'" + v[3], Titular: P.find(x => x[0] === v[0])[6], Paga: v[4], Activo: true }, 'ID');
    if (v[5] !== 'Pendiente' || mail) nlAgregar_(ss, 'Pagos de servicios', { ID: 'S-' + sid + '-' + mes, Mes: "'" + mes, Servicio: sid, Propiedad: v[0], Estado: v[5], Monto: v[6], Fecha: aqDdmm_(tuSumarDias_(hoy, -2 - i % 4)) + ' 11:00',
      Origen: mail ? 'Mail' : v[4] === 'Inquilino' ? 'Inquilino' : 'Panel', Vence: mail ? aqDdmm_(tuSumarDias_(hoy, 6)) : '', 'Verificación': v[7],
      Notas: mail ? 'Factura por mail ' + aqDdmm_(tuSumarDias_(hoy, -3)).slice(0, 5) + ': ' + tuPlata_(v[6]) + (v[5] === 'Con deuda' ? ' · informa deuda anterior ' + tuPlata_(38900) : '') + ' (demo)' : 'Demo (sin comprobante)' }, 'ID');
  });
  // Actas de entrega con fotos (Drive, carpeta privada "Actas de entrega"): una conforme y una esperando conformidad del inquilino.
  try { imDemoActas_(ss, K, P, m, U); } catch (e) { Logger.log('actas demo: ' + e); }
  // Interesados (todos ficticios, WhatsApp 54911000008xx) y sus visitas en la agenda.
  const d = n => aqDdmm_(tuSumarDias_(hoy, n)), t = n => d(n) + ' ' + ['10:12', '11:40', '15:05', '18:22', '20:47', '09:31'][Math.abs(n) % 6];
  const I = [
    ['I-DEMO-01', t(-1), 'Valentina Ficticia', '5491100000801', 'Zonaprop', 'Alquiler', 'P04', 'Belgrano', 2, '$ 700.000', 'Seguro de caución', 'Relación de dependencia', 'Sí', 'enero', '', 'Visita agendada', '', '', '', '',
      d(-1).slice(0, 5) + ' 20:47: Hola! Vi en Zonaprop el depto de Belgrano P04, sigue disponible?\n' + d(-1).slice(0, 5) + ' 20:49: Tengo seguro de caución y trabajo en relación de dependencia, tengo un gato. Me quiero mudar en enero'],
    ['I-DEMO-02', t(-2), 'Martín Demo', '5491100000802', 'WhatsApp', 'Venta', 'P08', 'Núñez', 3, 'U$S 300.000', '', '', '', '', 'Crédito hipotecario', 'Visitó', d(3), '', '', '',
      d(-2).slice(0, 5) + ' 11:40: Buenas, me interesa el semipiso de Núñez. Es apto crédito? Pensamos comprar con crédito hipotecario, presupuesto hasta 300 mil dólares'],
    ['I-DEMO-03', t(-3), 'Carla Ejemplo', '5491100000803', 'Instagram', 'Venta', 'P07', 'Villa Urquiza', 5, 'U$S 400.000', '', '', 'Sí', '', 'Contado · necesita vender', 'Oferta', '', 'Nos encantó el jardín y la pileta. La cocina habría que renovarla. Queremos ofertar 370 mil.', 5, 'Quiero ofertar', ''],
    ['I-DEMO-04', t(0), 'Diego Prueba', '5491100000804', 'Página', 'Alquiler', 'P09', 'Palermo', 1, '', '', '', '', '', '', 'Nuevo', '', '', '', '', ''],
    ['I-DEMO-05', t(-5), 'Florencia Ficticia', '5491100000805', 'MercadoLibre', 'Alquiler', 'P05', 'Coghlan, Belgrano', 3, '$ 900.000', 'Propietaria', 'Monotributo / autónomo', 'No', 'febrero', '', 'Calificado', d(0), '', '', '',
      d(-5).slice(0, 5) + ' 15:05: Hola, vi en mercado libre el 3 ambientes de Coghlan. Tengo garantía propietaria, soy monotributista. Busco para febrero, hasta 900 mil'],
    ['I-DEMO-06', t(-9), 'Joaquín Demo', '5491100000806', 'Argenprop', 'Venta', 'P06', 'Saavedra', 3, 'U$S 140.000', '', '', '', '', 'Crédito hipotecario', 'Visitó', '', 'Lindo PH pero la terraza es más chica de lo que parecía en las fotos.', 3, 'Me interesa, tengo dudas', ''],
    ['I-DEMO-07', t(-12), 'Sofía Ejemplo', '5491100000807', 'Cartel', 'Venta', '', 'Villa Urquiza, Saavedra', 3, 'U$S 150.000', '', '', '', '', 'Contado', 'Calificado', d(1), '', '', '', ''],
    ['I-DEMO-08', t(-20), 'Lucas Ficticio', '5491100000808', 'Zonaprop', 'Alquiler', 'P03', 'Palermo', 1, '$ 500.000', 'No tiene', '', '', '', '', 'Perdido', '', '', '', '', ''],
    ['I-DEMO-09', t(-1), 'Agustina Prueba', '5491100000809', 'WhatsApp', 'Alquiler', '', 'Palermo', 1, '$ 600.000', 'Seguro de caución', 'Relación de dependencia', 'Sí', 'marzo', '', 'Calificado', '', '', '', '', ''],
    ['I-DEMO-11', t(-40), 'Rocío Ficticia', '5491100000811', 'Zonaprop', 'Alquiler', 'P01', 'Belgrano', 2, '$ 560.000', 'Seguro de caución', 'Relación de dependencia', 'No', 'inmediata', '', 'Cerrado', '', 'Excelente atención, muy rápido todo.', 5, 'Quiero ofertar', ''],
    ['I-DEMO-10', t(-30), 'Nicolás Ejemplo', '5491100000810', 'Recomendación', 'Venta', 'P07', 'Villa Urquiza', 4, 'U$S 420.000', '', '', '', '', 'Contado', 'Visitó', '', 'Muy linda, buena distribución. Nos queda un poco lejos del trabajo.', 4, 'Me interesa, tengo dudas', '']];
  I.forEach(x => nlAgregar_(ss, 'Interesados', { ID: x[0], Fecha: "'" + x[1], Nombre: x[2], WhatsApp: "'" + x[3], Origen: x[4], 'Operación': x[5], Propiedad: x[6], Zona: x[7], Ambientes: x[8], Presupuesto: x[9],
    'Garantía': x[10], Ingresos: x[11], Mascotas: x[12], Mudanza: x[13], 'Forma de pago': x[14], Estado: x[15], 'Próximo seguimiento': x[16], 'Opinión': x[17], Puntaje: x[18], 'Interés': x[19], 'Conversación': x[20],
    Notas: x[1] + ' · Primer contacto por ' + x[4] }, 'ID'));
  const T = [['Valentina Ficticia', '5491100000801', 1, '11:00', 'Martín'], ['Martín Demo', '5491100000802', -1, '17:30', 'Sofía'], ['Carla Ejemplo', '5491100000803', -3, '10:30', 'Sofía'],
    ['Joaquín Demo', '5491100000806', -6, '16:00', 'Sofía'], ['Nicolás Ejemplo', '5491100000810', -25, '12:00', 'Sofía'], ['Florencia Ficticia', '5491100000805', 2, '18:00', 'Martín']];
  T.forEach((x, i) => { const iso = tuSumarDias_(hoy, x[2]); nlAgregar_(ss, 'Turnos', { Comercio_ID: cid, ID: 'T-DEMO-INM-' + (i + 1), Fecha: aqDdmm_(iso), Hora: x[3], 'Duración (min)': 30, Servicio: 'Visita a una propiedad', Profesional: x[4],
    Nombre: x[0], WhatsApp: "'" + x[1], Precio: 0, Estado: x[2] < 0 ? 'Llegó' : 'Confirmado', Origen: 'WhatsApp', Notas: 'Demo' }, 'ID'); });
  ss.rename('Nodelico_Inmobiliaria_DEMO_Inmobiliaria_Ficticia');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'inmobiliaria-ficticia', Nombre: 'Inmobiliaria Ficticia (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos', Tipo: AQ_TIPO, WhatsApp_ID: 'PRUEBA-INMOBILIARIA', Bot_activo: 'Sí' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales', 'im_prep_' + id, 'ap_prep_' + id]);
  Logger.log('ok ' + id + ' · página: ' + nlLinkLocal_(nlProp_('PUB_URL'), 'inmobiliaria-ficticia', '') + ' · panel: ' + nlProp_('PANEL_URL') + '?l=inmobiliaria-ficticia&k=' + cod);
}
