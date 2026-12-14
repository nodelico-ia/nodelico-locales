// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Alta automática de locales (restaurantes, peluquerías, estética, barberías)
// El dueño completa alta.html (GitHub Pages) con su invitación y queda todo armado:
// planilla propia (copia de la plantilla del rubro), registro en Nodelico_Locales,
// página QR/NFC, panel con su código, QR para imprimir, fila en el CRM y mail a Facu.
// Invitaciones: invitar.html?k=ALTA_ADMIN (solo Facu). Configurar una vez: altaConfigurar.
// Usa helpers de Pagina_Local.gs (nlProp_, nlLeer_, nlActualizar_) y Restaurante_Setup.gs (tabla, FOLDER_ID, C).
// ════════════════════════════════════════════════════════════════════════════
const AL_TZ = 'America/Argentina/Buenos_Aires';
const AL_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const AL_REST_PLANTILLA = '1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo';
const AL_CRM_ID = '1A4KHN5O7OWIRm5yfsGMew5HYVoAkSQZNO5bUqfvHe18';
const AL_TIPOS_REST = ['Restaurante', 'Bar', 'Cafetería', 'Pizzería / delivery', 'Heladería', 'Vinoteca', 'Opiniones y tarjeta', 'Cancha / complejo', 'Otro'];
const AL_TIPOS_TURNOS = ['Peluquería', 'Barbería', 'Estética', 'Uñas', 'Spa', 'Cancha / complejo', 'Clases / estudio', 'Masajes / terapias', 'Lavadero de autos', 'Administración de alquileres', 'Otro'];

// ── Entrada: lo llaman doGet/doPost antes que el resto ──
function altaInterceptar_(e, body) {
  const q = (e && e.parameter) || {};
  const acc = String((body && body.accion) || q.alta || '');
  if (!/^alta_/.test(acc) && !Object.prototype.hasOwnProperty.call(EX_ACCIONES, acc)) return null;
  let r;
  try { r = altaManejar_(acc, q, body || {}); }
  catch (err) { console.error(err && err.stack || err); r = { ok: false, error: 'Algo falló. Probá de nuevo en un minuto.' }; }
  if (r && r.html) return HtmlService.createHtmlOutput(r.html).setTitle('Nodelico').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function altaManejar_(acc, q, b) {
  if (acc === 'alta_invitacion') return alInvitacionVer_(String(q.inv || b.inv || ''));
  if (acc === 'alta_crear') return alCrear_(b);
  if (acc === 'alta_invitar') { alAdmin_(b.k); return alInvitar_(b); }
  if (acc === 'alta_lista') { alAdmin_(b.k); return alLista_(); }
  if (acc === 'alta_compartir') return alCompartir_(q);
  if (Object.prototype.hasOwnProperty.call(EX_ACCIONES, acc)) return EX_ACCIONES[acc](b);
  return { ok: false, error: 'Acción desconocida' };
}

function alAdmin_(k) {
  const a = nlProp_('ALTA_ADMIN');
  if (!a || String(k || '') !== a) throw new Error('Código de administrador incorrecto');
}

// ── Configuración (correr una vez a mano) ──
function altaConfigurar() {
  const pr = PropertiesService.getScriptProperties();
  if (!pr.getProperty('ALTA_ADMIN')) pr.setProperty('ALTA_ADMIN', Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  if (!lc.getSheetByName('Invitaciones')) {
    const sh = tabla(lc, 'Invitaciones', 'Invitaciones de alta', 'Cada link de alta sirve una sola vez. Se crean desde invitar.html.', [
      { n: 'Código', w: 130, textoPlano: true, bold: true },
      { n: 'Para', w: 220 },
      { n: 'Rubro', w: 120 },
      { n: 'Creada', w: 140, textoPlano: true },
      { n: 'Usada', w: 140, textoPlano: true },
      { n: 'Slug', w: 160, textoPlano: true },
      { n: 'Notas', w: 260, wrap: true }
    ], [], {});
  }
  const loc = lc.getSheetByName('Locales'), h = loc.getRange(3, 1, 1, loc.getLastColumn()).getDisplayValues()[0];
  ['Tipo', 'Responsable', 'Email', 'WhatsApp encargado', 'Origen'].forEach(n => {
    if (h.indexOf(n) >= 0) return;
    const c = loc.getLastColumn() + 1;
    loc.getRange(3, c).setValue(n).setBackground('#C8553D').setFontColor('#FFFFFF').setFontWeight('bold');
    loc.setColumnWidth(c, 140);
  });
  Logger.log('ok · invitar: ' + nlProp_('PUB_URL') + 'invitar.html?k=' + pr.getProperty('ALTA_ADMIN'));
}

// ── Invitaciones ──
function alAhora_() { return Utilities.formatDate(new Date(), AL_TZ, 'dd/MM/yyyy HH:mm'); }

function alInvitar_(b) {
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  const cod = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  // Se guarda el rubro tal cual (Lavadero de autos, Vinoteca, Administración de alquileres…): alta.html arma el formulario para ese rubro.
  const rubro = alTxt_(b.rubro, 40);
  nlActualizar_(lc, 'Invitaciones', 'Código', { 'Código': cod, Para: String(b.para || '').slice(0, 80), Rubro: rubro, Creada: alAhora_(), Usada: '', Slug: '', Notas: String(b.notas || '').slice(0, 200) }, true);
  const url = nlProp_('PUB_URL') + 'alta.html?inv=' + cod;
  return { ok: true, codigo: cod, link: url };
}

function alBuscarInv_(cod) {
  if (!/^[a-f0-9]{12}$/.test(cod)) return null;
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  return nlLeer_(lc, 'Invitaciones').filter(r => r['Código'] === cod)[0] || null;
}

function alInvitacionVer_(cod) {
  const r = alBuscarInv_(cod);
  if (!r) return { ok: false, error: 'Este link de alta no existe. Pedile uno nuevo a Nodelico.' };
  if (r.Usada) return { ok: false, usada: true, error: 'Este link ya se usó para dar de alta ' + (r.Slug || 'un local') + '. Si necesitás otro, pedíselo a Nodelico.' };
  return { ok: true, para: r.Para || '', rubro: r.Rubro || '', plan: r.Plan || '' };
}

function alLista_() {
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  const inv = nlLeer_(lc, 'Invitaciones').slice(-30).reverse().map(r => ({ codigo: r['Código'], para: r.Para, creada: r.Creada, usada: r.Usada, slug: r.Slug }));
  const loc = nlLeer_(lc, 'Locales').slice(-30).reverse().map(r => ({ slug: r.Slug, nombre: r.Nombre, rubro: r.Rubro, tipo: r.Tipo || '', alta: r.Alta, activo: r.Activo }));
  return { ok: true, invitaciones: inv, locales: loc, pub: nlProp_('PUB_URL') };
}

// ── Utilidades de texto ──
function alTxt_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200); }
function alTel_(v) { let d = String(v || '').replace(/\D/g, ''); if (!d) return ''; if (/^0/.test(d)) d = d.replace(/^0+/, ''); if (/^15/.test(d) && d.length === 10) d = '11' + d.slice(2); if (d.length === 10) d = '549' + d; else if (/^54(?!9)/.test(d) && d.length === 12) d = '549' + d.slice(2); return d.slice(0, 15); }
function alSlug_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' y ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'local';
}
function alPrecio_(s) {
  const m = String(s || '').match(/\$?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,(\d{1,2}))?/);
  return m ? Number(m[1].replace(/[.\s]/g, '')) : '';
}
function alHora_(s) {
  const m = String(s || '').match(/^(\d{1,2})(?::(\d{2}))?$/); if (!m) return '';
  const h = +m[1], mi = +(m[2] || 0); if (h > 24 || mi > 59) return '';
  return ('0' + (h % 24)).slice(-2) + ':' + ('0' + mi).slice(-2);
}

// Lista "Categoría:" + "Plato - descripción - $precio" (una por línea). Sirve para carta y servicios.
function alParsearLista_(txt, conDuracion) {
  const out = []; let cat = '';
  String(txt || '').split(/\r?\n/).slice(0, 300).forEach(l => {
    l = l.replace(/^[\s•·*\-–—\d.)]+(?=\D)/, '').trim(); if (!l) return;
    const tienePrecio = /\$\s*\d|\d{3,}/.test(l);
    if (!tienePrecio && (/:$/.test(l) || (l === l.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(l)) || l.split(' ').length <= 3 && !/\d/.test(l))) {
      cat = alCapital_(l.replace(/:$/, '').trim()).slice(0, 40); return;
    }
    let dur = '';
    if (conDuracion) {
      const md = l.match(/(\d{1,3})\s*(?:min|minutos|')\b/i) || l.match(/(\d(?:[.,]\d)?)\s*(?:h|hs|horas?)\b/i);
      if (md) { dur = /h/i.test(md[0]) ? Math.round(parseFloat(md[1].replace(',', '.')) * 60) : +md[1]; l = l.replace(md[0], ' '); }
    }
    const precio = alPrecio_((l.match(/\$\s*[\d.,\s]+/) || l.match(/(\d{1,3}(?:\.\d{3})+|\d{3,})(?!.*\d)/) || [''])[0]);
    let resto = /\$\s*\d/.test(l) ? l.replace(/\$\s*[\d.,\s]+/, ' ') : l.replace(/(\d{1,3}(?:\.\d{3})+|\d{3,})(?!.*\d)/, ' ');
    const desde = /\bdesde\b/i.test(l);
    resto = resto.replace(/\bdesde\b/i, ' ');
    const partes = resto.split(/\s+[-–—|]\s+|\s*\|\s*|\s*\.{3,}\s*|\s*:\s+/).map(x => x.replace(/^[\s\-–—|.,:]+|[\s\-–—|.,:]+$/g, '').trim()).filter(Boolean);
    if (!partes.length) return;
    out.push({ cat, nombre: alCapital_(partes[0]).slice(0, 80), desc: partes.slice(1).join(' · ').slice(0, 200), precio, dur, desde });
  });
  return out.slice(0, 200);
}
function alCapital_(s) { s = String(s || '').trim(); if (s === s.toUpperCase()) s = s.toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }

const AL_CATS_MENU = [['Tintos', /^tintos?$|vinos? tintos?/i], ['Blancos', /^blancos?$|vinos? blancos?/i], ['Rosados', /^rosados?$|vinos? rosados?/i], ['Espumantes', /espumant|champa/i], ['Destilados', /destilad|whisk|^gin|aperitiv/i], ['Regalos', /^regalos?|estuche/i], ['Accesorios', /^accesorios?/i],
['Cafetería', /cafeter|^caf[eé]/i], ['Desayunos y meriendas', /desayun|merienda|brunch/i], ['Pastelería', /pasteler|panader|factura|medialuna|budin|budín|cookie/i], ['Sándwiches', /s[aá]ndw|ciabatta|wrap/i], ['Helados', /helad|cucurucho/i], ['Empanadas', /empanad/i], ['Hamburguesas', /hambur|burger/i],
  ['Entradas', /entrad|picad|tapas|para compartir|empanad/i], ['Pastas', /pasta|ñoqui|noqui|raviol|sorrent/i], ['Pizzas', /pizza|fugazz/i],
  ['Minutas', /minut|milanes|sandw|hambur|burger|lomit/i], ['Postres', /postre|dulce|helad|tortas?/i], ['Bebidas', /bebid|tragos?|vinos?|cervez|gaseos|cafeter|caf[eé]/i],
  ['Promos', /promo|combo|men[uú] del d[ií]a|ejecutiv/i], ['Principales', /princip|parrill|carnes?|pescad|platos?|cocina/i]];
// ── Categorías extra para cafeterías, heladerías y pizzerías (las agrega a la lista del Menú) ──
const AL_CATS_EXTRA = ['Cafetería', 'Desayunos y meriendas', 'Pastelería', 'Sándwiches', 'Helados', 'Empanadas', 'Hamburguesas', 'Tintos', 'Blancos', 'Rosados', 'Espumantes', 'Destilados', 'Regalos', 'Accesorios'];
function alAmpliarCatsMenu_(ssId) {
  // También suma los tipos nuevos (vinoteca, etc.) a la lista de tipo_negocio de Configuración.
  const cf = SpreadsheetApp.openById(ssId).getSheetByName('Configuración');
  if (cf) cf.getDataRange().getValues().forEach((r, i) => { const j = r.indexOf('tipo_negocio'); if (j < 0) return; for (let c = j + 2; c <= j + 3; c++) { const cell = cf.getRange(i + 1, c), v = cell.getDataValidation(); if (v && v.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) { const p = v.getCriteriaValues()[0]; cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(p.concat(AL_TIPOS_REST.filter(x => p.indexOf(x) < 0)), true).setAllowInvalid(false).build()); } } });
  const sh = SpreadsheetApp.openById(ssId).getSheetByName('Menú'); if (!sh) return 'sin Menú';
  const top = sh.getRange(1, 1, Math.min(12, sh.getLastRow() || 1), Math.min(12, sh.getLastColumn() || 1)).getValues();
  let fila = -1, col = -1; top.forEach((r, i) => r.forEach((v, j) => { if (fila < 0 && String(v).trim() === 'Categoría') { fila = i + 1; col = j + 1; } }));
  if (fila < 0) return 'sin columna Categoría';
  const rg = sh.getRange(fila + 1, col, Math.max(1, sh.getMaxRows() - fila), 1), dv = rg.getCell(1, 1).getDataValidation();
  const prev = dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? dv.getCriteriaValues()[0] : [];
  const lista = prev.concat(AL_CATS_EXTRA.filter(x => prev.indexOf(x) < 0));
  rg.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(false).build());
  return lista.length;
}
// Solo editor: amplía la plantilla de restaurantes (las altas nuevas heredan la lista).
function ampliarCategoriasMenu() { Logger.log('plantilla: ' + alAmpliarCatsMenu_(AL_REST_PLANTILLA)); }

// Solo editor: crea las demos de cafetería, heladería y pizzería con datos ficticios, por el mismo camino que una alta.
function crearDemosPedidos() {
  alAmpliarCatsMenu_(AL_REST_PLANTILLA);
  const hor = (d1, h1, d2, h2, cerrado) => { const h = {}; AL_DIAS.forEach((d, i) => h[d] = i === cerrado ? { abre: false } : { abre: true, d1, h1, d2: d2 || '', h2: h2 || '' }); return h; };
  const demos = [
    { wa: 'PRUEBA-CAFE', datos: { rubro: 'restaurante', tipo: 'Cafetería', nombre: 'Café Ficticio', direccion: 'Thames 1800, Palermo (dato ficticio)', instagram: 'cafe.ficticio.demo',
      whatsapp_local: '11 0000-0720', telefono_encargado: '11 0000-0729', horario: hor('08:00', '20:00', '', '', 0), reservas: false, delivery: true, retiro: true, pedido_mesa: true, mesas: 10,
      costo_envio: '1200', pedido_minimo: '6000', demora: 30,
      lista: 'Cafetería\nEspresso $2.800\nCortado $3.200\nFlat white - doble shot con leche texturizada - $4.300\nCafé con leche $3.600\nTé en hebras $3.000\nDesayunos y meriendas\nTostado de jamón y queso $6.500\nTostadas con palta y huevo $8.200\nYogur con granola y frutas $5.900\nPastelería\nMedialuna de manteca $1.300\nBudín de limón (porción) $3.200\nCookie de chocolate $2.600\nSándwiches\nCiabatta de pollo y rúcula $9.800\nBebidas\nLimonada con menta $4.200\nJugo de naranja exprimido $4.500' } },
    { wa: 'PRUEBA-HELADO', datos: { rubro: 'restaurante', tipo: 'Heladería', nombre: 'Heladería Ficticia', direccion: 'Av. Cabildo 2300, Belgrano (dato ficticio)', instagram: 'heladeria.ficticia.demo',
      whatsapp_local: '11 0000-0730', telefono_encargado: '11 0000-0739', horario: hor('12:00', '00:00', '', '', -1), reservas: false, delivery: true, retiro: true, pedido_mesa: false, mesas: 0,
      costo_envio: '1500', pedido_minimo: '8000', demora: 35,
      lista: 'Helados\nCucurucho 2 gustos $4.800\nVasito 2 gustos $4.200\n1/4 kg - hasta 3 gustos - $7.500\n1/2 kg - hasta 4 gustos - $13.500\n1 kg - hasta 4 gustos - $24.000\nPostres\nBombón suizo (x8) $9.000\nAlmendrado (porción) $4.500\nCafetería\nCafé con crema $3.800\nBebidas\nAgua sin gas 500 ml $2.000' } },
    { wa: 'PRUEBA-PIZZA', datos: { rubro: 'restaurante', tipo: 'Pizzería / delivery', nombre: 'Pizzería Ficticia', direccion: 'Av. Rivadavia 6500, Flores (dato ficticio)', instagram: 'pizzeria.ficticia.demo',
      whatsapp_local: '11 0000-0740', telefono_encargado: '11 0000-0749', horario: hor('19:00', '00:00', '', '', 0), reservas: false, delivery: true, retiro: true, pedido_mesa: false, mesas: 0,
      costo_envio: '1800', pedido_minimo: '12000', demora: 45,
      lista: 'Pizzas\nMuzzarella $11.500\nFugazzeta rellena $15.900\nNapolitana con jamón $14.200\nCalabresa $13.800\nMedia muzza y media fugazza $12.800\nEmpanadas\nEmpanada de carne cortada a cuchillo $2.300\nEmpanada de jamón y queso $2.200\nDocena de empanadas $24.000\nPromos\nMuzza grande + 6 empanadas $22.500\nBebidas\nGaseosa 1,5 l $4.500\nCerveza 1 l $5.500' } },
    { wa: 'PRUEBA-VINO', datos: { rubro: 'restaurante', tipo: 'Vinoteca', nombre: 'Vinoteca Ficticia', direccion: 'Av. Santa Fe 3200, Palermo (dato ficticio)', instagram: 'vinoteca.ficticia.demo',
whatsapp_local: '11 0000-0750', telefono_encargado: '11 0000-0759', horario: hor('10:00', '21:00', '', '', 6), reservas: false, delivery: true, retiro: true, pedido_mesa: false, mesas: 0,
costo_envio: '2500', pedido_minimo: '20000', demora: 60,
lista: 'Tintos\nMalbec Reserva Ficticio 750 ml - Valle de Uco, 12 meses en roble - $14.500\nCabernet Franc Ficticio 750 ml - Gualtallary, fresco y especiado - $19.800\nBonarda Joven Ficticia 750 ml - para todos los días - $7.900\nBlend de Altura Ficticio 750 ml - Malbec, Cabernet y Petit Verdot - $28.500\nBlancos\nTorrontés Ficticio 750 ml - Cafayate, floral - $8.900\nChardonnay Ficticio 750 ml - Tupungato, con paso por barrica - $13.200\nRosados\nRosado de Malbec Ficticio 750 ml - $9.400\nEspumantes\nExtra Brut Ficticio 750 ml - método tradicional - $16.700\nDestilados\nGin Ficticio 700 ml - botánicos patagónicos - $21.000\nRegalos\nEstuche 2 Malbec Ficticio - caja de madera - $32.000\nCaja de 6 Bonarda Ficticia - precio por caja - $42.000\nAccesorios\nSacacorchos de dos tiempos $6.500' } }
  ];
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), out = [];
  demos.forEach(x => {
    const ya = nlLeer_(lc, 'Locales').find(r => String(r.WhatsApp_ID || '') === x.wa || String(r.Nombre || '').indexOf(x.datos.nombre) === 0);
    if (ya) {
      const ss = SpreadsheetApp.openById(String(ya.Planilla)), amp = alAmpliarCatsMenu_(String(ya.Planilla));
      const platos = alParsearLista_(x.datos.lista, false).map(p => [alCatMenu_(p.cat, p.nombre), p.nombre, p.desc, p.precio, true, '', false, '']);
      alFilas_(ss, 'Menú', ['Categoría', 'Plato', 'Descripción', 'Precio', 'Disponible', 'Etiqueta', 'Destacado', 'Foto (link)'], platos);
      nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'tipo_negocio', Valor: x.datos.tipo }, false);
      nlActualizar_(lc, 'Locales', 'Slug', { Slug: ya.Slug, WhatsApp_ID: x.wa, Bot_activo: 'Sí' }, false);
      const dv = ss.getSheetByName('Menú').getRange(4, 1).getDataValidation();
      out.push(x.wa + ' rehecho ' + ya.Slug + ' amp=' + amp + ' cats=' + platos.map(p => p[0]).filter((v, i, z) => z.indexOf(v) === i).join('/') + ' dv=' + (dv ? dv.getCriteriaValues()[0].length : 'no'));
      return;
    }
    const d = Object.assign({ email: '', responsable: 'Prueba Nodelico', acepta: true }, x.datos);
    const r = alCrear_({ k: nlProp_('ALTA_ADMIN'), datos: d });
    if (!r || !r.ok) { out.push(x.wa + ' error: ' + (r && r.error)); return; }
    const slug = r.slug || (nlLeer_(lc, 'Locales').find(f => String(f.Nombre || '').indexOf(d.nombre) === 0) || {}).Slug;
    const row = nlLeer_(lc, 'Locales').find(f => f.Slug === slug);
    if (row && row.Planilla) alAmpliarCatsMenu_(String(row.Planilla));
    nlActualizar_(lc, 'Locales', 'Slug', { Slug: slug, Nombre: d.nombre + ' (demo)', WhatsApp_ID: x.wa, Bot_activo: 'Sí' }, false);
    out.push(x.wa + ' → ' + slug);
  });
  CacheService.getScriptCache().removeAll(['nl_locales', 'bot_locales']);
  Logger.log(out.join(' | '));
}

function alCatMenu_(c, nombre) {
  for (const [k, re] of AL_CATS_MENU) if (re.test(c || '')) return k;
  for (const [k, re] of AL_CATS_MENU) if (re.test(nombre || '')) return k;
  return 'Principales';
}
function alFicha_(tipo, cat, nombre) {
  const t = (cat + ' ' + nombre).toLowerCase();
  if (/color|tintur|mecha|reflej|balayage|platin|decolor|canas/.test(t)) return 'Color';
  if (/u[ñn]as|manicur|pedicur|esmalt|kapping|gel/.test(t)) return 'Uñas';
  if (/pesta[ñn]/.test(t)) return 'Pestañas';
  if (/ceja/.test(t)) return 'Cejas';
  if (/barba|afeit|fade|degrad/.test(t) || /barber/i.test(tipo)) return 'Barbería';
  if (/facial|limpieza|tratam|masaj|depil|peeling|spa/.test(t)) return 'Tratamiento';
  if (/corte|brushing|peinad|alisad/.test(t)) return 'Corte';
  return 'General';
}
// Las columnas con lista desplegable rechazan valores que no están: se elige el más parecido.
function alEnLista_(v, lista) {
  if (!lista || v === '' || typeof v !== 'string') return v;
  const n = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const t = n(v);
  return lista.filter(x => n(x) === t)[0] || lista.filter(x => t.indexOf(n(x)) >= 0 || n(x).indexOf(t) >= 0)[0] || (lista.indexOf('Otro') >= 0 ? 'Otro' : lista[0]);
}
function alCatTurnos_(cat, nombre, tipo) {
  const R = [['Color', /color|tintur|mecha|reflej|balayage|platin|decolor|canas/], ['Uñas', /u[ñn]as|manicur|pedicur|esmalt|kapping/], ['Cejas y pestañas', /ceja|pesta[ñn]/],
    ['Depilación', /depil|cera\b|laser|l[aá]ser/], ['Faciales', /facial|limpieza|peeling|dermapl/], ['Masajes', /masaj|drenaj|relax/], ['Barbería', /barb|afeit|fade|degrad/],
    ['Peinado', /peinad|brushing|recogid|planch/], ['Tratamientos', /tratam|keratin|alisad|botox|nutric|hidrat/], ['Corte', /corte/]];
  const a = String(cat || '').toLowerCase(), b = String(nombre || '').toLowerCase();
  for (const [k, re] of R) if (re.test(a)) return k;
  for (const [k, re] of R) if (re.test(b)) return k;
  return /barber/i.test(tipo) ? 'Barbería' : 'Otro';
}
function alVolver_(ficha) { return { 'Color': 42, 'Uñas': 21, 'Pestañas': 21, 'Cejas': 28, 'Barbería': 21, 'Corte': 35, 'Tratamiento': 30 }[ficha] || ''; }

// Horario del form: { Lunes: { abre: true, d1: '12:00', h1: '16:00', d2: '20:00', h2: '00:00' }, ... }
function alHorario_(h) {
  const out = {};
  AL_DIAS.forEach(d => {
    const x = (h && h[d]) || {};
    const t = [[alHora_(x.d1), alHora_(x.h1)], [alHora_(x.d2), alHora_(x.h2)]].filter(p => p[0] && p[1]);
    out[d] = { abre: !!x.abre && t.length > 0, t };
  });
  return out;
}

// ── Escritura en planillas ──
function alConfig_(ss, obj) {
  const sh = ss.getSheetByName('Configuración'), n = sh.getLastRow();
  const claves = sh.getRange(4, 1, n - 3, 1).getValues().map(r => String(r[0]));
  const falta = [];
  Object.keys(obj).forEach(k => {
    const i = claves.indexOf(k);
    if (i < 0) { falta.push(k); return; }
    const v = obj[k]; if (v === undefined || v === null) return;
    sh.getRange(4 + i, 3).setValue(typeof v === 'number' || typeof v === 'boolean' ? v : String(v));
  });
  return falta;
}

function alFilas_(ss, hoja, cols, filas) {
  if (!filas.length) return 0;
  const sh = ss.getSheetByName(hoja), h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  if (sh.getMaxRows() < 3 + filas.length + 5) sh.insertRowsAfter(sh.getMaxRows(), filas.length + 10);
  cols.forEach((c, j) => {
    const col = h.indexOf(c) + 1; if (!col) return;
    const dv = sh.getRange(4, col).getDataValidation();
    const lista = dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? dv.getCriteriaValues()[0] : null;
    sh.getRange(4, col, filas.length, 1).setValues(filas.map(f => [alEnLista_(f[j] === undefined ? '' : f[j], lista)]));
  });
  return filas.length;
}

function alCarpeta_(nombre) {
  const raiz = DriveApp.getFolderById(FOLDER_ID), it = raiz.getFoldersByName('Locales');
  const loc = it.hasNext() ? it.next() : raiz.createFolder('Locales');
  return loc.createFolder(nombre);
}

function alSlugLibre_(base) {
  const usados = {}; nlLeer_(SpreadsheetApp.openById(nlProp_('LOCALES_ID')), 'Locales').forEach(r => usados[String(r.Slug).toLowerCase()] = 1);
  ['demo', 'panel', 'alta', 'invitar', 'admin', 'nodelico', 'test'].forEach(s => usados[s] = 1);
  let s = base, i = 2; while (usados[s]) s = base + '-' + (i++);
  return s;
}

function alCodigo_(n) { return Utilities.getUuid().replace(/-/g, '').slice(0, n || 10); }

// ── El alta ──
function alCrear_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const inv = alBuscarInv_(String(b.inv || ''));
    const esAdmin = !!nlProp_('ALTA_ADMIN') && String(b.k || '') === nlProp_('ALTA_ADMIN');
    if (!esAdmin) {
      if (!inv) return { ok: false, error: 'Este link de alta no existe. Pedile uno nuevo a Nodelico.' };
      if (inv.Usada) return { ok: false, error: 'Este link ya se usó. Si necesitás otro, pedíselo a Nodelico.' };
    }
    const d = b.datos || {};
    const eAcc = typeof acAltaValidar_ === 'function' ? acAltaValidar_(d) : ''; if (eAcc) return { ok: false, error: eAcc }; // Acceso.gs
    const nombre = alTxt_(d.nombre, 60);
    if (nombre.length < 2) return { ok: false, error: 'Falta el nombre del negocio.' };
    if (!d.acepta) return { ok: false, error: 'Falta aceptar los términos y la política de privacidad.' };
    const turnos = d.rubro === 'turnos';
    const tipos = turnos ? AL_TIPOS_TURNOS : AL_TIPOS_REST;
    const tipo = tipos.indexOf(d.tipo) >= 0 ? d.tipo : tipos[0];
    const wa = alTel_(d.whatsapp_local), enc = alTel_(d.telefono_encargado) || wa;
    if (!enc) return { ok: false, error: 'Falta un WhatsApp de contacto.' };
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(d.email || '').trim()) ? String(d.email).trim().toLowerCase().slice(0, 100) : '';
    const hor = alHorario_(d.horario);
    if (!AL_DIAS.some(x => hor[x].abre)) return { ok: false, error: 'Marcá al menos un día y horario de atención.' };

    const slug = alSlugLibre_(alSlug_(nombre));
    const cid = (turnos ? 'TURN-' : 'REST-') + Utilities.formatDate(new Date(), AL_TZ, 'yyMMdd') + '-' + alCodigo_(4).toUpperCase();
    const carpeta = alCarpeta_(nombre + ' · ' + slug);
    const plantilla = turnos ? nlProp_('TURNOS_PLANTILLA_ID') : AL_REST_PLANTILLA;
    const ssId = DriveApp.getFileById(plantilla).makeCopy(nombre + ' · Nodelico', carpeta).getId();
    if (!turnos) alAmpliarCatsMenu_(ssId);
    const ss = SpreadsheetApp.openById(ssId);
    const comunes = {
      comercio_id: cid, nombre_local: nombre, tipo_negocio: tipo, direccion: alTxt_(d.direccion, 120), link_maps: /^https:\/\//.test(d.link_maps || '') ? alTxt_(d.link_maps, 300) : '',
      instagram: alTxt_(d.instagram, 60).replace(/^(?!@)(?=\w)/, '@'), whatsapp_local: wa, telefono_encargado: enc, email_resumen: email,
      medios_pago: alTxt_(d.medios_pago, 120) || 'Efectivo, transferencia y Mercado Pago',
      link_resena: /^https:\/\//.test(d.link_resena || '') ? alTxt_(d.link_resena, 300) : '', mod_resena: 'Sí',
      mod_fidelizacion: d.fidelizacion ? 'Sí' : 'No', fidelizacion_premio: alTxt_(d.fidelizacion_premio, 100),
      nombre_asistente: alTxt_(d.nombre_asistente, 30) || (turnos ? 'Asistente' : 'Sofi')
    };
    if (d.fidelizacion_meta && +d.fidelizacion_meta >= 2 && +d.fidelizacion_meta <= 20) comunes.fidelizacion_meta = +d.fidelizacion_meta;
    let cfg, codigoPanel, resumen = {};
    if (turnos) {
      codigoPanel = alCodigo_(10);
      cfg = Object.assign(comunes, {
        codigo_panel: codigoPanel, mod_turnos: 'Sí', turno_intervalo_min: +d.intervalo >= 5 && +d.intervalo <= 480 ? Math.round(+d.intervalo / 5) * 5 : 30,
        turno_mensaje: '¡Listo! Te esperamos. Si no podés venir, avisanos así le damos el lugar a otra persona.'
      });
      const servs = alParsearLista_(d.lista, true).map(s => {
        const ficha = alFicha_(tipo, s.cat, s.nombre);
        return [catAdivinar_(s.cat, s.nombre, tipo), s.nombre, s.desc, s.dur || (ficha === 'Color' ? 90 : /barber/i.test(tipo) ? 40 : 45), s.precio, s.desde, 'Todos', true, true, alVolver_(ficha), ficha];
      });
      catAplicar_(ss, tipo); resumen.items = alFilas_(ss, 'Servicios', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Profesionales', 'Online', 'Disponible', 'Volver cada (días)', 'Ficha'], servs);
      const franja = AL_DIAS.map(x => hor[x].abre ? hor[x].t.map(p => p[0].replace(':00', '') + '-' + p[1].replace(':00', '')).join(', ') : '');
      let profes = (Array.isArray(d.profesionales) ? d.profesionales : []).map(p => ({ n: alTxt_(p && p.nombre, 40), e: alTxt_(p && p.especialidad, 60), m: alTxt_(p && p.mail, 80) })).filter(p => p.n).slice(0, 15);
      if (!profes.length) profes = [{ n: alTxt_(d.responsable, 40).split(' ')[0] || nombre, e: '' }];
      resumen.profesionales = alFilas_(ss, 'Profesionales', ['Profesional', 'Especialidad'].concat(AL_DIAS).concat(['Activo']), profes.map(p => [p.n, p.e].concat(franja).concat([true])));
      if (typeof gcAltaMails_ === 'function') gcAltaMails_(ss, profes); // Calendario.gs: cada profesional ve sus turnos
      if (typeof clAlta_ === 'function') { resumen.clases = clAlta_(ss, tipo, d); Object.assign(cfg, clAltaConfig_(tipo, d)); } // Clases.gs
      if (typeof tmAlta_ === 'function') Object.assign(cfg, tmAlta_(d)); // Temas.gs
      if (typeof lvAlta_ === 'function') lvAlta_(ss, tipo, d, cfg); // Lavadero.gs
      if (typeof aqAlta_ === 'function') aqAlta_(ss, tipo, d, cfg); // Alquileres.gs
    } else {
      codigoPanel = alCodigo_(10);
      const mesas = Math.max(0, Math.min(60, parseInt(d.mesas, 10) || 0));
      cfg = Object.assign(comunes, {
        codigo_salon: codigoPanel, codigo_nfc: alCodigo_(8),
        bienvenida: '¡Hola! Soy ' + comunes.nombre_asistente + ', de ' + nombre + '. ¿En qué te puedo ayudar?',
        mod_reservas: d.reservas ? 'Sí' : 'No', mod_pedidos: (d.delivery || d.retiro) ? 'Sí' : 'No', mod_mesa: d.pedido_mesa && mesas ? 'Sí' : 'No',
        zona_envio: alTxt_(d.zona_envio, 150), alias_pago: alTxt_(d.alias_pago, 60)
      });
      if (alPrecio_(d.costo_envio) !== '') cfg.costo_envio = alPrecio_(d.costo_envio);
      if (alPrecio_(d.pedido_minimo) !== '') cfg.pedido_minimo = alPrecio_(d.pedido_minimo);
      if (+d.demora > 0) cfg.tiempo_estimado_min = Math.min(180, +d.demora);
      const platos = alParsearLista_(d.lista, false).map(p => [alCatMenu_(p.cat, p.nombre), p.nombre, p.desc, p.precio, true, '', false, '']);
      resumen.items = alFilas_(ss, 'Menú', ['Categoría', 'Plato', 'Descripción', 'Precio', 'Disponible', 'Etiqueta', 'Destacado', 'Foto (link)'], platos);
      const ho = ss.getSheetByName('Horarios'), hh = ho.getRange(3, 1, 1, ho.getLastColumn()).getDisplayValues()[0], dias = ho.getRange(4, 1, 7, 1).getDisplayValues().map(r => r[0]);
      const delivery = !!d.delivery;
      dias.forEach((dia, i) => {
        const x = hor[dia]; if (!x) return;
        const t1 = x.t[0] || ['', ''], t2 = x.t[1] || ['', ''];
        const vals = { 'Abre': x.abre, 'Mediodía desde': t1[0], 'Mediodía hasta': t1[1], 'Noche desde': t2[0], 'Noche hasta': t2[1], 'Delivery': x.abre && delivery, 'Notas': x.abre ? '' : 'Cerrado' };
        Object.keys(vals).forEach(k => { const c = hh.indexOf(k) + 1; if (c) ho.getRange(4 + i, c).setValue(vals[k]); });
      });
      if (mesas) {
        alFilas_(ss, 'Espacios', ['Sector', 'Mesas', 'Lugares', 'Reservable', 'Notas'], [['Salón', mesas, mesas * 4, !!d.reservas, '']]);
        const cm = ss.getSheetByName('Códigos de mesa');
        if (cm) {
          if (cm.getLastRow() > 3) cm.getRange(4, 1, cm.getLastRow() - 3, cm.getLastColumn()).clearContent();
          const filas = []; for (let i = 1; i <= mesas; i++) filas.push([cid, i, String(1000 + Math.floor(Math.random() * 9000)), '']);
          alFilas_(ss, 'Códigos de mesa', ['Comercio_ID', 'Mesa', 'Código', 'Desde'], filas);
        }
      }
      resumen.mesas = mesas;
    }
    const falta = alConfig_(ss, cfg);
    if (falta.length) console.log('Claves que no están en la plantilla: ' + falta.join(', '));
    ss.rename(nombre + ' · Nodelico');

    const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
    const fila = { Slug: slug, Nombre: nombre, Planilla: ssId, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), AL_TZ, 'dd/MM/yyyy'), Rubro: turnos ? 'Turnos' : 'Restaurante',
      Tipo: tipo, Responsable: alTxt_(d.responsable, 60), Email: email, 'WhatsApp encargado': enc, Origen: b.demo && esAdmin ? 'Demo' : esAdmin && !inv ? 'Prueba (admin)' : 'Formulario' };
    nlActualizar_(lc, 'Locales', 'Slug', fila, true);
    if (inv) nlActualizar_(lc, 'Invitaciones', 'Código', { 'Código': inv['Código'], Usada: alAhora_(), Slug: slug }, false);
    CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales']);
    let usuarioPanel = ''; // Acceso.gs: usuario y contraseña del dueño para entrar al panel
    if (typeof acAltaCrear_ === 'function' && d.usuario) try { usuarioPanel = acAltaCrear_(slug, d, email, alTxt_(d.responsable, 60)); } catch (e) { console.log('Acceso: ' + e); }

    const pub = nlProp_('PUB_URL'), panelBase = nlProp_('PANEL_URL');
    const out = {
      ok: true, planilla: ss.getUrl(), slug, nombre, rubro: turnos ? 'turnos' : 'restaurante', tipo,
      pagina: nlLinkLocal_(pub, slug, cfg.clases_codigo ? 'a=' + cfg.clases_codigo : ''), clases: resumen.clases || 0,
      panel: panelBase + '?l=' + slug + (usuarioPanel ? '' : '&k=' + codigoPanel), usuario: usuarioPanel,
      items: resumen.items || 0, profesionales: resumen.profesionales || 0, mesas: resumen.mesas || 0
    };
    if (!turnos) {
      out.qr_mesas = resumen.mesas && cfg.mod_mesa === 'Sí' ? panelBase + '?l=' + slug + (usuarioPanel ? '' : '&k=' + codigoPanel) + '&vista=qr' : '';
      out.nfc = nlLinkLocal_(pub, slug, 't=' + cfg.codigo_nfc);
    }
    if (!(b.demo && esAdmin)) { // Demos.gs: las demos no van al CRM ni mandan mail
    try { alCrm_(nombre, turnos, ss.getUrl()); } catch (e) { console.log('CRM: ' + e); }
    try { alAvisarFacu_(out, fila, ss.getUrl(), email); } catch (e) { console.log('Mail: ' + e); }
    }
    return out;
  } finally { lock.releaseLock(); }
}

function alCrm_(nombre, turnos, url) {
  const sh = SpreadsheetApp.openById(AL_CRM_ID).getSheetByName('Clientes_Activos'); if (!sh) return;
  const top = sh.getRange(1, 1, Math.min(5, sh.getMaxRows()), sh.getLastColumn()).getDisplayValues();
  const hr = top.findIndex(r => r.indexOf('Cliente') >= 0); if (hr < 0) return;
  const h = top[hr], fila = sh.getLastRow() + 1;
  const vals = { Cliente: nombre, Rubro: turnos ? 'Estética' : 'Restaurante/Delivery', Fecha_Alta: new Date(), Estado_Bot: 'Pausado', Link_Sheet_Cliente: url };
  Object.keys(vals).forEach(k => { const c = h.indexOf(k) + 1; if (c) try { sh.getRange(fila, c).setValue(vals[k]); } catch (e) { console.log('CRM ' + k + ': ' + e); } });
}

function alFirma_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, nlProp_('ALTA_ADMIN') || 'x')).replace(/=+$/, '').slice(0, 22);
}

function alAvisarFacu_(o, fila, urlPlanilla, email) {
  const yo = Session.getEffectiveUser().getEmail(); if (!yo) return;
  const e = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const api = nlProp_('API_URL');
  const share = email ? api + '?alta=alta_compartir&s=' + encodeURIComponent(o.slug) + '&f=' + alFirma_('share:' + o.slug) : '';
  const li = (t, u) => u ? '<p style="margin:6px 0"><b>' + e(t) + ':</b> <a href="' + e(u) + '">' + e(u) + '</a></p>' : '';
  const html = '<div style="font-family:Arial,sans-serif;color:#2B2622;max-width:560px">' +
    '<h2 style="margin:0 0 4px">Alta nueva: ' + e(o.nombre) + '</h2>' +
    '<p style="color:#7A6F66;margin:0 0 14px">' + e(fila.Tipo) + ' · ' + e(fila.Origen) + ' · ' + e(fila.Alta) + '</p>' +
    '<p>Responsable: ' + e(fila.Responsable || '—') + ' · WhatsApp: ' + e(fila['WhatsApp encargado']) + ' · Mail: ' + e(email || '—') + '</p>' +
    '<p>' + (o.rubro === 'turnos' ? o.items + ' servicios y ' + o.profesionales + ' profesionales cargados.' : o.items + ' platos cargados' + (o.mesas ? ' y ' + o.mesas + ' mesas.' : '.')) + '</p>' +
    li('Página (QR)', o.pagina) + li('Panel', o.panel) + li('QR de mesas', o.qr_mesas) + li('Link del NFC de caja', o.nfc) + li('Planilla', urlPlanilla) +
    (share ? '<p style="margin-top:18px"><a href="' + e(share) + '" style="background:#C8553D;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Compartir la planilla con ' + e(email) + '</a></p><p style="color:#7A6F66;font-size:12px">Google le manda un mail al dueño con el acceso. Solo pasa si tocás el botón.</p>' : '') +
    '<p style="color:#7A6F66;font-size:12px;margin-top:18px">El asistente de WhatsApp queda en modo prueba hasta conectar Meta.</p></div>';
  MailApp.sendEmail({ to: yo, subject: 'Nodelico · alta nueva: ' + o.nombre, htmlBody: html, name: 'Nodelico Altas' });
}

function alCompartir_(q) {
  const slug = String(q.s || '').toLowerCase();
  const pag = (t, s) => ({ html: '<div style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;padding:0 16px;color:#2B2622"><h2>' + t + '</h2><p style="color:#7A6F66">' + s + '</p></div>' });
  if (!slug || String(q.f || '') !== alFirma_('share:' + slug)) return pag('Link inválido', 'Abrilo desde el mail de alta.');
  const r = nlLeer_(SpreadsheetApp.openById(nlProp_('LOCALES_ID')), 'Locales').filter(x => String(x.Slug).toLowerCase() === slug)[0];
  if (!r || !r.Email) return pag('No encontré el local', 'O no dejó mail.');
  DriveApp.getFileById(r.Planilla).addEditor(r.Email);
  return pag('Listo', 'Compartí la planilla de ' + r.Nombre.replace(/[<>&]/g, '') + ' con ' + r.Email.replace(/[<>&]/g, '') + ' como editor.');
}

// ── Prueba sin formulario (datos ficticios) ──
function probarAltaRestaurante() {
  const h = {}; AL_DIAS.forEach((d, i) => h[d] = i === 0 ? { abre: false } : { abre: true, d1: '12:00', h1: '15:30', d2: '20:00', h2: '00:00' });
  Logger.log(JSON.stringify(alCrear_({ k: nlProp_('ALTA_ADMIN'), datos: {
    rubro: 'restaurante', tipo: 'Restaurante', nombre: 'Parrilla El Ficticio', direccion: 'Calle Falsa 123, Caballito (dato ficticio)', instagram: 'elficticio.demo',
    whatsapp_local: '11 0000-0710', telefono_encargado: '11 0000-0799', email: '', responsable: 'Prueba Nodelico', acepta: true,
    horario: h, reservas: true, delivery: true, retiro: true, pedido_mesa: true, mesas: 8, costo_envio: '1500', pedido_minimo: '9000', demora: 45,
    lista: 'ENTRADAS\nProvoleta - con orégano - $9.500\nEmpanada de carne $2.200\nParrilla:\nBife de chorizo 400 g con guarnición $24.000\nVacío para dos - $32.000\nPostres\nFlan casero con dulce de leche $6.500\nBebidas\nAgua sin gas 500 ml $2.500'
  } })));
}
function probarAltaTurnos() {
  const h = {}; AL_DIAS.forEach((d, i) => h[d] = i === 6 ? { abre: false } : { abre: true, d1: '10:00', h1: i === 5 ? '15:00' : '20:00' });
  Logger.log(JSON.stringify(alCrear_({ k: nlProp_('ALTA_ADMIN'), datos: {
    rubro: 'turnos', tipo: 'Barbería', nombre: 'Barbería Ficticia Norte', direccion: 'Av. Siempre Viva 500, Núñez (dato ficticio)', instagram: '@ficticia.norte',
    whatsapp_local: '1100000810', telefono_encargado: '', email: '', responsable: 'Juan Prueba', acepta: true, horario: h, intervalo: 15,
    profesionales: [{ nombre: 'Juan', especialidad: 'Fade' }, { nombre: 'Lucas', especialidad: 'Barba' }],
    lista: 'Corte - 40 min - $15.000\nCorte y barba - 1 h - $21.000\nBarba 30 min $9000\nColor\nPlatinado 90 min desde $30.000'
  } })));
}

// ── Fotos de los platos (desde el panel o el alta) ──
// Recibe una foto ya achicada en el navegador (JPEG en base64), la guarda en la carpeta del local
// (visible con el link, para que la carta la muestre) y escribe el link en Menú › Foto (link).
function alFoto_(b) {
  const slug = String(b.slug || '').toLowerCase().trim(), L = nlLocales_()[slug];
  if (!L) return { ok: false, error: 'No encontré el local.' };
  const ss = SpreadsheetApp.openById(L.sheet), cfg = {};
  nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  const k = String(cfg.codigo_salon || '').trim();
  if (!k || String(b.k || '') !== k) return { ok: false, error: 'El link del panel no es válido.' };
  const plato = alTxt_(b.plato, 80); if (!plato) return { ok: false, error: 'Falta el plato.' };
  const m = String(b.foto || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) return { ok: false, error: 'La foto no llegó bien.' };
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > 1500000) return { ok: false, error: 'La foto es muy pesada.' };
  const fila = nlLeer_(ss, 'Menú').filter(r => String(r.Plato || '').trim().toLowerCase() === plato.toLowerCase())[0];
  if (!fila) return { ok: false, error: 'Ese plato no está en la carta.' };
  const padre = DriveApp.getFileById(L.sheet).getParents(), base = padre.hasNext() ? padre.next() : DriveApp.getFolderById(FOLDER_ID);
  const it = base.getFoldersByName('Fotos de la carta'), carpeta = it.hasNext() ? it.next() : base.createFolder('Fotos de la carta');
  const vieja = String(fila['Foto (link)'] || '').match(/googleusercontent\.com\/d\/([\w-]{20,})/);
  const f = carpeta.createFile(Utilities.newBlob(bytes, 'image/jpeg', alSlug_(plato) + '-' + Utilities.formatDate(new Date(), AL_TZ, 'yyMMddHHmmss') + '.jpg'));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const url = 'https://lh3.googleusercontent.com/d/' + f.getId() + '=w900';
  const sh = ss.getSheetByName('Menú'), h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0], col = h.indexOf('Foto (link)') + 1;
  if (!col) return { ok: false, error: 'La planilla no tiene la columna Foto (link).' };
  sh.getRange(fila.row_number, col).setValue(url);
  if (vieja) try { const fv = DriveApp.getFileById(vieja[1]); const pv = fv.getParents(); if (pv.hasNext() && pv.next().getId() === carpeta.getId()) fv.setTrashed(true); } catch (e) {}
  return { ok: true, plato: fila.Plato, foto: url };
}




// Uso único (29/11): borra del CRM las filas de prueba de Vinoteca Ficticia.
function borrarCrmVinoteca() {
  const sh = SpreadsheetApp.openById(AL_CRM_ID).getSheetByName('Clientes_Activos');
  const v = sh.getDataRange().getDisplayValues();
  const filas = [];
  v.forEach((r, i) => { if (i > 0 && r.join(' ').indexOf('Vinoteca Ficticia') >= 0) filas.push(i + 1); });
  console.log('filas: ' + filas.join(',') + ' de ' + v.length);
  filas.reverse().forEach(f => sh.deleteRow(f));
  console.log('borradas: ' + filas.length);
}



// Link público de un local: en local.nodelico.com usa el subdominio (nombre.nodelico.com).
function nlLinkLocal_(pub, slug, extra) {
  pub = String(pub || '');
  if (pub.indexOf('local.nodelico.com') > -1) return 'https://' + slug + '.nodelico.com/' + (extra ? '?' + extra : '');
  return pub + '?l=' + slug + (extra ? '&' + extra : '');
}
