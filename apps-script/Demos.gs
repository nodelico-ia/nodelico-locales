// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Generador de demos personalizadas (3/12/2026)
// Facu carga nombre y rubro de un comercio (y si quiere logo, colores, carta o servicios,
// o el link de su web o Instagram) en generar-demo.html y en ~1 minuto sale su demo propia:
// página + panel con datos de ejemplo. Usa el mismo camino que el alta (alCrear_ de Alta.gs).
// Las demos quedan marcadas (Configuración demo = Sí, Locales.Origen = Demo, pestaña Demos)
// y se borran con un botón (la carpeta va a la papelera de Drive: se puede recuperar 30 días).
// Datos de ejemplo ficticios. Bot apagado. No le escribe a nadie.
// Acciones (todas con el código de administrador ALTA_ADMIN): demo_web, demo_crear, demo_lista, demo_borrar.
// Ganchos: Alta.gs (alCrear_ con b.demo: no suma al CRM ni manda mail) y MiLocal_Ideas.gs (lpBoton_ llama a dgPagina_: logo).
// Vencimiento (18/12/2026): cada demo vence a los DG_DIAS días (se elige al crearla y se renueva desde la lista de demos).
//   Vencida: la página y el panel muestran "Esta demo venció" con el WhatsApp de Nodelico, y el panel no responde datos.
//   Gancho: Pagina_Local.gs › doGet y doPost, primera línea: "var dg = typeof dgPuerta_ === 'function' ? dgPuerta_(e, b) : null; if (dg) return dg;"
//   Las fechas viven en la columna Vence de la pestaña Demos y en la propiedad DG_VENCEN ({slug: 'aaaa-mm-dd'}), que lee cada pedido.
//   Sin fecha = no vence (demos de los rubros de la web, como smash-morocho). Las webs de muestra (muestras/) se anotan con slug "m:carpeta".
// ════════════════════════════════════════════════════════════════════════════

const DG_HOJA = 'Demos';
const DG_COLS = ['Slug', 'Nombre', 'Rubro', 'Creada', 'Página', 'Panel', 'Planilla', 'Carpeta', 'Prospecto', 'Origen datos', 'Estado', 'Notas', 'Vence'];
const DG_DIAS = 14; // vencimiento por defecto
const DG_WA = '5491132991636'; // WhatsApp de Nodelico

// Rubros del generador → tipo del alta + datos de ejemplo.
const DG_HOR_RESTO = { d1: '12:00', h1: '16:00', d2: '20:00', h2: '00:00' };
const DG_RUBROS = {
  'Restaurante': { rubro: 'restaurante', tipo: 'Restaurante', reservas: true, delivery: true, retiro: true, mesa: true, mesas: 12, envio: 1500, minimo: 10000, demora: 40, cerrado: 0,
    lista: 'Entradas\nProvoleta con orégano y tomates asados $9.800\nEmpanada de carne cortada a cuchillo $2.600\nRabas a la romana $14.500\nPrincipales\nBife de chorizo con papas rústicas $24.500\nMilanesa napolitana con puré $18.900\nSorrentinos de jamón y queso con salsa rosa $15.800\nPesca del día con vegetales grillados $21.000\nPostres\nFlan casero con dulce de leche $6.500\nTiramisú $7.200\nBebidas\nAgua mineral $2.800\nGaseosa línea Coca-Cola $3.500\nCopa de Malbec $5.500' },
  'Hamburguesería': { rubro: 'restaurante', tipo: 'Restaurante', reservas: false, delivery: true, retiro: true, mesa: false, mesas: 0, envio: 1500, minimo: 9000, demora: 30, cerrado: 0, hor: { d1: '19:00', h1: '00:00' },
    lista: 'Hamburguesas\nClásica - medallón smash, cheddar, pepinos y salsa de la casa - $11.500\nDoble cheese - doble medallón y doble cheddar - $14.200\nBacon - cheddar, panceta crocante y barbacoa - $15.300\nVeggie - medallón de garbanzos, rúcula y alioli - $12.800\nPara acompañar\nPapas fritas $4.800\nPapas con cheddar y panceta $7.200\nAros de cebolla $5.500\nBebidas\nGaseosa 500 ml $2.900\nCerveza artesanal pinta $5.200\nPostres\nBrownie con helado $6.300' },
  'Pizzería / delivery': { rubro: 'restaurante', tipo: 'Pizzería / delivery', reservas: false, delivery: true, retiro: true, mesa: false, mesas: 0, envio: 1800, minimo: 12000, demora: 45, cerrado: 0, hor: { d1: '19:00', h1: '00:00' },
    lista: 'Pizzas\nMuzzarella $11.500\nFugazzeta rellena $15.900\nNapolitana con jamón $14.200\nCalabresa $13.800\nEmpanadas\nEmpanada de carne $2.300\nEmpanada de jamón y queso $2.200\nDocena de empanadas $24.000\nPromos\nMuzza grande + 6 empanadas $22.500\nBebidas\nGaseosa 1,5 l $4.500\nCerveza 1 l $5.500' },
  'Cafetería': { rubro: 'restaurante', tipo: 'Cafetería', reservas: false, delivery: true, retiro: true, mesa: true, mesas: 10, envio: 1200, minimo: 6000, demora: 30, cerrado: -1, hor: { d1: '08:00', h1: '20:00' },
    lista: 'Cafetería\nEspresso $2.800\nCortado $3.200\nFlat white - doble shot con leche texturizada - $4.300\nCafé con leche $3.600\nTé en hebras $3.000\nDesayunos y meriendas\nTostado de jamón y queso $6.500\nTostadas con palta y huevo $8.200\nYogur con granola y frutas $5.900\nPastelería\nMedialuna de manteca $1.300\nBudín de limón (porción) $3.200\nCookie de chocolate $2.600\nBebidas\nLimonada con menta $4.200\nJugo de naranja exprimido $4.500' },
  'Heladería': { rubro: 'restaurante', tipo: 'Heladería', reservas: false, delivery: true, retiro: true, mesa: false, mesas: 0, envio: 1500, minimo: 8000, demora: 35, cerrado: -1, hor: { d1: '12:00', h1: '00:00' },
    lista: 'Helados\nCucurucho 2 gustos $4.800\nVasito 2 gustos $4.200\n1/4 kg - hasta 3 gustos - $7.500\n1/2 kg - hasta 4 gustos - $13.500\n1 kg - hasta 4 gustos - $24.000\nPostres\nBombón suizo (x8) $9.000\nAlmendrado (porción) $4.500\nCafetería\nCafé con crema $3.800' },
  'Bar': { rubro: 'restaurante', tipo: 'Bar', reservas: true, delivery: false, retiro: false, mesa: true, mesas: 14, envio: '', minimo: '', demora: 20, cerrado: 0, hor: { d1: '18:00', h1: '02:00' },
    lista: 'Tragos\nNegroni $7.800\nGin tonic de la casa $7.200\nFernet con coca $5.800\nAperol spritz $7.500\nCervezas\nPinta IPA $5.200\nPinta Honey $4.900\nPara picar\nTabla de fiambres y quesos - para 2 - $16.500\nPapas bravas $6.800\nNachos con cheddar y guacamole $8.900' },
  'Vinoteca': { rubro: 'restaurante', tipo: 'Vinoteca', reservas: false, delivery: true, retiro: true, mesa: false, mesas: 0, envio: 2500, minimo: 20000, demora: 60, cerrado: 6, hor: { d1: '10:00', h1: '21:00' },
    lista: 'Tintos\nMalbec Reserva 750 ml - Valle de Uco, 12 meses en roble - $14.500\nCabernet Franc 750 ml - Gualtallary - $19.800\nBonarda Joven 750 ml - para todos los días - $7.900\nBlancos\nTorrontés 750 ml - Cafayate, floral - $8.900\nChardonnay 750 ml - con paso por barrica - $13.200\nEspumantes\nExtra Brut 750 ml - método tradicional - $16.700\nRegalos\nEstuche 2 Malbec - caja de madera - $32.000' },
  'Peluquería': { rubro: 'turnos', tipo: 'Peluquería', cerrado: 6, hor: { d1: '10:00', h1: '20:00' },
    profes: [['Carla', 'Color y corte'], ['Nico', 'Corte'], ['Vale', 'Uñas']],
    lista: 'Corte\nCorte y peinado - 60 min - $18.000\nCorte de barbería - 40 min - $14.000\nBrushing - 40 min - $11.000\nColor\nColor raíz - 90 min - $32.000\nMechas o balayage - 180 min - desde $65.000\nTratamientos\nAlisado con keratina - 150 min - desde $55.000\nUñas\nEsmaltado semipermanente - 60 min - $15.000' },
  'Barbería': { rubro: 'turnos', tipo: 'Barbería', cerrado: 6, hor: { d1: '10:00', h1: '20:30' },
    profes: [['Tomi', 'Corte y barba'], ['Fede', 'Corte y color']],
    lista: 'Corte - 40 min - $15.000\nCorte y barba - 60 min - $21.000\nBarba - 30 min - $9.000\nCorte infantil - 30 min - $12.000\nColor o platinado - 90 min - desde $30.000' },
  'Estética': { rubro: 'turnos', tipo: 'Estética', cerrado: 6, hor: { d1: '10:00', h1: '20:00' },
    profes: [['Sofía', 'Cosmetología y faciales'], ['Meli', 'Pestañas y cejas'], ['Juli', 'Depilación y masajes']],
    lista: 'Faciales\nLimpieza facial profunda - 60 min - $26.000\nDermaplaning - 45 min - $24.000\nPeeling químico - 50 min - desde $30.000\nCejas y pestañas\nLifting de pestañas - 60 min - $22.000\nPerfilado y laminado de cejas - 45 min - $18.000\nDepilación\nDepilación definitiva axilas - 20 min - $14.000\nMasajes\nMasaje descontracturante - 60 min - $28.000' },
  'Uñas': { rubro: 'turnos', tipo: 'Uñas', cerrado: 6, hor: { d1: '10:00', h1: '20:00' },
    profes: [['Agus', 'Uñas'], ['Romi', 'Uñas y pies']],
    lista: 'Manos\nEsmaltado semipermanente - 60 min - $15.000\nKapping gel - 90 min - $22.000\nEsculpidas - 120 min - desde $30.000\nRetirado - 30 min - $6.000\nPies\nPedicuría con semipermanente - 75 min - $20.000' },
  'Spa': { rubro: 'turnos', tipo: 'Spa', cerrado: -1, hor: { d1: '10:00', h1: '21:00' },
    profes: [['Lu', 'Masajes'], ['Caro', 'Faciales y corporales']],
    lista: 'Masajes\nMasaje relajante - 60 min - $28.000\nPiedras calientes - 75 min - $34.000\nFaciales\nFacial hidratante - 50 min - $26.000\nCircuito\nDía de spa con almuerzo - 240 min - $85.000' },
  'Masajes / terapias': { rubro: 'turnos', tipo: 'Masajes / terapias', cerrado: 6, hor: { d1: '09:00', h1: '20:00' },
    profes: [['Laura', 'Masajes'], ['Diego', 'Reflexología y masajes']],
    lista: 'Masajes\nMasaje descontracturante - 60 min - $28.000\nMasaje relajante - 60 min - $26.000\nDrenaje linfático - 50 min - $27.000\nTerapias\nReflexología - 45 min - $22.000' },
  'Clases / estudio': { rubro: 'turnos', tipo: 'Clases / estudio', cerrado: 6, hor: { d1: '08:00', h1: '21:00' },
    profes: [['Paula', 'Yoga y pilates']],
    clases: [{ clase: 'Yoga', dias: 'lunes y miércoles', hora: '19:00', dur: 60, profe: 'Paula', cupo: 12 }, { clase: 'Pilates mat', dias: 'martes y jueves', hora: '09:00', dur: 60, profe: 'Paula', cupo: 10 },
      { clase: 'Yoga suave', dias: 'sábado', hora: '10:00', dur: 75, profe: 'Paula', cupo: 14 }],
    lista: 'Sesiones individuales\nClase particular - 60 min - $25.000' },
  'Cancha / complejo': { rubro: 'turnos', tipo: 'Cancha / complejo', cerrado: -1, hor: { d1: '09:00', h1: '00:00' },
    profes: [['Cancha 1', 'Fútbol 5, césped sintético'], ['Cancha 2', 'Fútbol 5, techada'], ['Pádel 1', 'Pádel, blindex']],
    lista: 'Fútbol\nFútbol 5 (1 hora) - 60 min - $42.000\nFútbol 5 (1 h 30) - 90 min - $60.000\nPádel\nPádel (1 hora) - 60 min - $24.000\nPádel (1 h 30) - 90 min - $34.000' },
  'Lavadero de autos': { rubro: 'turnos', tipo: 'Lavadero de autos', cerrado: -1, hor: { d1: '08:00', h1: '19:00' },
    profes: [['Box 1', 'Lavado'], ['Box 2', 'Lavado'], ['Box 3', 'Detailing']],
    lista: 'Lavado\nLavado exterior - 30 min - $9.000\nLavado completo (con interior) - 60 min - $16.000\nLavado de motor - 45 min - $14.000\nTapizados\nLimpieza de tapizados - 2 h - $38.000\nDetailing\nPulido y encerado - 3 h - desde $65.000' },
  'Administración de alquileres': { rubro: 'turnos', tipo: 'Administración de alquileres', cerrado: -1, hor: { d1: '10:00', h1: '18:00' },
    profes: [['Visitas', 'Muestra las propiedades']], lista: 'Visita a una propiedad - 30 min - $0' }
};

// Estilo sugerido por rubro (si Facu no elige otro).
const DG_TEMA_RUBRO = { 'Estética': 'Rosa nude', 'Uñas': 'Cereza', 'Spa': 'Salvia', 'Masajes / terapias': 'Salvia', 'Peluquería': 'Minimal', 'Barbería': 'Noche', 'Clases / estudio': 'Durazno', 'Cancha / complejo': 'Noche' };

// Nombres ficticios para la agenda, pedidos y opiniones de ejemplo.
const DG_GENTE = [['Lucía Demo', '5491100000801'], ['Martín Ficticio', '5491100000802'], ['Ana Prueba', '5491100000803'], ['Sol Ejemplo', '5491100000804'],
  ['Juan Demo', '5491100000805'], ['Paula Ficticia', '5491100000806'], ['Diego Prueba', '5491100000807'], ['Caro Ejemplo', '5491100000808']];

// ── Entrada ──
function dgManejar_(acc, b) {
  try {
    if (acc === 'demo_info') return dgInfo_(b); // público: lo usan el panel y las webs de muestra
    alAdmin_(b.k);
    if (acc === 'demo_renovar') return dgRenovar_(b);
    if (acc === 'demo_web') return dgWeb_(b);
    if (acc === 'demo_crear') return dgCrear_(b);
    if (acc === 'demo_lista') return dgLista_();
    if (acc === 'demo_borrar') return dgBorrar_(b);
    return { ok: false, error: 'Acción desconocida' };
  } catch (e) {
    console.error(e && e.stack || e);
    return { ok: false, error: /administrador/.test(String(e && e.message)) ? 'Código de administrador incorrecto' : 'Algo falló: ' + String(e && e.message || e).slice(0, 160) };
  }
}
if (typeof EX_ACCIONES !== 'undefined') ['demo_web', 'demo_crear', 'demo_lista', 'demo_borrar', 'demo_renovar', 'demo_info'].forEach(function (a) { EX_ACCIONES[a] = function (b) { return dgManejar_(a, b || {}); }; });

// ── Pestaña Demos en Nodelico_Locales ──
function dgHoja_() {
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  let sh = lc.getSheetByName(DG_HOJA);
  if (sh) { if (nlEncabezados_(sh).indexOf('Vence') < 0) { const c = sh.getLastColumn() + 1; sh.getRange(3, c).setValue('Vence').setFontWeight('bold'); sh.getRange(4, c, Math.max(1, sh.getMaxRows() - 3), 1).setNumberFormat('@'); } }
  else {
    sh = tabla(lc, DG_HOJA, 'Demos para prospectos', 'Las crea generar-demo.html. Datos de ejemplo. Borrar una demo manda su carpeta a la papelera de Drive.',
      DG_COLS.map(function (n) { return { n: n, w: /Página|Panel|Notas/.test(n) ? 260 : n === 'Nombre' ? 200 : 130, textoPlano: /Slug|Creada|Planilla|Carpeta|Prospecto|Vence/.test(n), bold: n === 'Nombre', wrap: n === 'Notas' }; }), [], {});
  }
  return { lc: lc, sh: sh };
}

function dgLista_() {
  const H = dgHoja_();
  const filas = nlLeer_(H.lc, DG_HOJA).filter(function (r) { return r.Slug; }).reverse().slice(0, 60);
  return { ok: true, demos: filas.map(function (r) { return { slug: r.Slug, nombre: r.Nombre, rubro: r.Rubro, creada: r.Creada, pagina: r['Página'], panel: r.Panel, estado: r.Estado || 'Activa', prospecto: r.Prospecto || '',
    vence: String(r.Vence || ''), vencida: dgVencida_(String(r.Vence || '')), muestra: /^m:/.test(String(r.Slug)) }; }) };
}

// ── Traer datos de la web o el Instagram del comercio (como la vista previa de un link) ──
function dgWeb_(b) {
  let url = String(b.url || '').trim();
  if (!url) return { ok: false, error: 'Pegá el link de la web o del Instagram.' };
  const ig = /^@[A-Za-z0-9._]{2,30}$/.test(url) || /^[A-Za-z0-9_]{2,30}$/.test(url) ? url.replace(/^@/, '') : (url.match(/instagram\.com\/([A-Za-z0-9._]{2,30})/i) || [])[1];
  if (ig) url = 'https://www.instagram.com/' + ig + '/';
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  if (/^https?:\/\/(localhost|127\.|10\.|192\.168\.|169\.254\.)/i.test(url)) return { ok: false, error: 'Ese link no sirve.' };
  const out = { ok: true, url: url, instagram: ig || '', nombre: '', descripcion: '', logo: '', color: '', direccion: '', aviso: '' };
  let html = '';
  try {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NodelicoPreview/1.0)', 'Accept-Language': 'es-AR,es;q=0.9' } });
    if (r.getResponseCode() < 400) html = String(r.getContentText()).slice(0, 600000);
  } catch (e) { console.log('dgWeb_ ' + e); }
  if (!html) { out.aviso = ig ? 'Instagram no deja leer el perfil desde afuera. Subí el logo a mano (una captura de la foto de perfil sirve).' : 'No pudimos abrir esa web. Completá a mano.'; return out; }
  const meta = function (prop) {
    const re1 = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]*content=["\']([^"\']*)["\']', 'i'), re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + prop + '["\']', 'i');
    const m = html.match(re1) || html.match(re2); return m ? dgEnt_(m[1]).trim() : '';
  };
  let nombre = meta('og:site_name') || meta('og:title') || ((html.match(/<title[^>]*>([^<]{1,120})<\/title>/i) || [])[1] || '');
  nombre = dgEnt_(nombre).replace(/\s*\(@[^)]*\).*$/, '').replace(/\s*[•|·–—-]\s*(Instagram|Inicio|Home|Facebook).*$/i, '').replace(/\s+[|–—-]\s+.*$/, '').trim();
  if (/^(instagram|login|iniciar sesi[oó]n)/i.test(nombre)) nombre = '';
  out.nombre = nombre.slice(0, 60);
  out.descripcion = (meta('og:description') || meta('description')).slice(0, 300);
  const tc = meta('theme-color'); if (/^#[0-9a-f]{6}$/i.test(tc) && !/^#(f{6}|0{6})$/i.test(tc)) out.color = tc.toUpperCase();
  // Dirección si la web la publica en JSON-LD (LocalBusiness / Restaurant).
  const ld = html.match(/"streetAddress"\s*:\s*"([^"]{3,80})"(?:[\s\S]{0,200}"addressLocality"\s*:\s*"([^"]{2,40})")?/);
  if (ld) out.direccion = dgEnt_(ld[1] + (ld[2] ? ', ' + ld[2] : '')).slice(0, 120);
  if (!out.instagram) { const m = html.match(/instagram\.com\/([A-Za-z0-9._]{2,30})\/?["'?]/i); if (m && !/^(p|reel|explore|accounts|stories)$/i.test(m[1])) out.instagram = m[1]; }
  // Logo: ícono grande del sitio, si no la imagen para compartir (en Instagram es la foto de perfil).
  const base = url.match(/^https?:\/\/[^/]+/i)[0];
  const abs = function (u) { u = dgEnt_(u || '').trim(); if (!u) return ''; if (/^\/\//.test(u)) return 'https:' + u; if (/^https?:/i.test(u)) return u; return base + (u.charAt(0) === '/' ? '' : '/') + u; };
  const iconos = [];
  html.replace(/<link[^>]+>/gi, function (t) {
    if (!/rel=["'][^"']*(apple-touch-icon|icon)[^"']*["']/i.test(t)) return t;
    const h = (t.match(/href=["']([^"']+)["']/i) || [])[1]; const s = +((t.match(/sizes=["'](\d+)/i) || [])[1] || (/apple-touch/i.test(t) ? 180 : 16));
    if (h && !/\.svg(\?|$)/i.test(h)) iconos.push({ u: abs(h), s: s });
    return t;
  });
  iconos.sort(function (a, c) { return c.s - a.s; });
  const candidatos = (ig ? [abs(meta('og:image'))] : []).concat(iconos.filter(function (x) { return x.s >= 96; }).map(function (x) { return x.u; })).concat(ig ? [] : [abs(meta('og:image'))]).filter(Boolean);
  for (let i = 0; i < candidatos.length && !out.logo; i++) out.logo = dgImagenDataUri_(candidatos[i]);
  if (ig && !out.logo) out.aviso = 'Instagram no mostró la foto de perfil. Subí el logo a mano (una captura sirve).';
  return out;
}
function dgEnt_(s) { return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); }).replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); }); }
function dgImagenDataUri_(u) {
  try {
    const r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true });
    if (r.getResponseCode() >= 400) return '';
    const bl = r.getBlob(), t = String(bl.getContentType() || ''), by = bl.getBytes();
    if (!/^image\/(png|jpe?g|webp|gif|x-icon|vnd\.microsoft\.icon)/i.test(t) || by.length < 400 || by.length > 1500000) return '';
    return 'data:' + t + ';base64,' + Utilities.base64Encode(by);
  } catch (e) { return ''; }
}

// ── Crear la demo ──
function dgCrear_(b) {
  const x = b.datos || {};
  const nombre = alTxt_(x.nombre, 60);
  if (nombre.length < 2) return { ok: false, error: 'Falta el nombre del comercio.' };
  const R = DG_RUBROS[x.rubro];
  if (!R) return { ok: false, error: 'Elegí un rubro.' };
  const hb = R.hor || DG_HOR_RESTO, horario = {};
  AL_DIAS.forEach(function (d, i) { horario[d] = i === R.cerrado ? { abre: false } : { abre: true, d1: hb.d1, h1: hb.h1, d2: hb.d2 || '', h2: hb.h2 || '' }; });
  const lista = String(x.lista || '').trim() ? String(x.lista).slice(0, 8000) : R.lista;
  const turnos = R.rubro === 'turnos';
  const tema = String(x.tema || '') || DG_TEMA_RUBRO[x.rubro] || '';
  const d = {
    rubro: R.rubro, tipo: R.tipo, nombre: nombre, direccion: alTxt_(x.direccion, 120) || 'Dirección de ejemplo', instagram: alTxt_(x.instagram, 60).replace(/^@/, ''),
    whatsapp_local: '11 0000-0' + (100 + Math.floor(Math.random() * 899)), telefono_encargado: '11 0000-0999', email: '', responsable: 'Demo Nodelico', acepta: true,
    horario: horario, lista: lista, reservas: !!R.reservas, delivery: !!R.delivery, retiro: !!R.retiro, pedido_mesa: !!R.mesa, mesas: R.mesas || 0,
    costo_envio: String(R.envio || ''), pedido_minimo: String(R.minimo || ''), demora: R.demora || 30, zona_envio: R.delivery ? 'Hasta 3 km del local' : '',
    fidelizacion: true, fidelizacion_meta: 6, fidelizacion_premio: turnos ? '1 servicio de regalo' : 'Un postre de regalo', intervalo: 30,
    profesionales: (R.profes || []).map(function (p) { return { nombre: p[0], especialidad: p[1] }; }), clases: R.clases || [], clases_codigo_si: false, clases_pack: false,
    tema: tema, tema_color: String(x.color || '').toUpperCase(), tema_letra: String(x.letra || '')
  };
  const r = alCrear_({ k: b.k, datos: d, demo: true });
  if (!r || !r.ok) return r || { ok: false, error: 'No se pudo crear.' };

  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  const row = nlLeer_(lc, 'Locales').filter(function (f) { return f.Slug === r.slug; })[0] || {};
  const ss = SpreadsheetApp.openById(String(row.Planilla));
  const carpeta = DriveApp.getFileById(ss.getId()).getParents().next();
  const extra = { demo: 'Sí', demo_creada: alAhora_() };
  // Estilo: en restaurantes el alta no lo carga; acá sí (la página y el panel lo leen de Configuración).
  if (typeof tmAlta_ === 'function') { const t = tmAlta_(d); if (t.tema && t.tema.indexOf('Autom') !== 0) extra.tema = t.tema; if (t.tema_color) extra.tema_color = t.tema_color; if (t.tema_letra && t.tema_letra !== 'Del tema') extra.tema_letra = t.tema_letra; }
  // Logo (llega como imagen chica desde el navegador).
  const logo = dgGuardarLogo_(x.logo, carpeta, r.slug);
  if (logo) extra.logo_url = logo;
  Object.keys(extra).forEach(function (k) { nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: extra[k] }, true); });
  try { dgSembrar_(ss, turnos, String(row.Comercio_ID || ''), !!R.reservas); } catch (e) { console.log('dgSembrar_ ' + e); }
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: r.slug, Nombre: nombre + ' (demo)', Origen: 'Demo', Bot_activo: 'No' }, false);
  const dias = x.vence_dias === undefined || x.vence_dias === '' ? DG_DIAS : Math.max(0, Math.min(90, Math.round(+x.vence_dias || 0)));
  const vence = dias ? dgFecha_(dias) : '';
  const H = dgHoja_();
  nlActualizar_(H.lc, DG_HOJA, 'Slug', { Slug: r.slug, Nombre: nombre, Rubro: x.rubro, Creada: alAhora_(), 'Página': r.pagina, Panel: r.panel, Planilla: ss.getId(), Carpeta: carpeta.getId(),
    Prospecto: alTxt_(x.prospecto, 40), 'Origen datos': alTxt_(x.origen, 200), Estado: 'Activa', Notas: alTxt_(x.notas, 200), Vence: vence }, true);
  dgGuardarVence_(r.slug, vence);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales', 'dg_' + r.slug, 'wifi_' + r.slug]);
  return { ok: true, slug: r.slug, nombre: nombre, rubro: x.rubro, pagina: r.pagina, panel: r.panel, planilla: ss.getUrl(), logo: !!logo, items: r.items, vence: vence };
}

function dgGuardarLogo_(dataUri, carpeta, slug) {
  const m = String(dataUri || '').match(/^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return '';
  const by = Utilities.base64Decode(m[2]);
  if (by.length > 900000) return '';
  const f = carpeta.createFile(Utilities.newBlob(by, m[1], 'logo-' + slug + '.' + (m[1].split('/')[1].replace('jpeg', 'jpg'))));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + f.getId() + '=w400';
}

// Agenda, pedidos, reservas y opiniones de ejemplo para que el panel no arranque vacío.
function dgSembrar_(ss, turnos, cid, conReservas) {
  const hoy = tuHoy_(), dia = function (n) { return tuDdmm_(tuSumarDias_(hoy, n)); }, G = DG_GENTE;
  if (turnos) {
    const serv = nlLeer_(ss, 'Servicios').filter(function (s) { return s.Servicio; });
    const prof = nlLeer_(ss, 'Profesionales').filter(function (p) { return p.Profesional; }).map(function (p) { return p.Profesional; });
    if (serv.length && prof.length) {
      const plan = [[0, '10:00', 'Llegó', 'Página'], [0, '12:30', 'Confirmado', 'WhatsApp'], [0, '16:00', 'Confirmado', 'Página'], [0, '18:00', 'Confirmado', 'WhatsApp'],
        [1, '11:00', 'Confirmado', 'Página'], [1, '15:30', 'Confirmado', 'WhatsApp'], [2, '17:00', 'Confirmado', 'Página'], [-1, '17:00', 'No vino', 'Página']];
      plan.forEach(function (p, i) {
        const s = serv[i % serv.length], g = G[i % G.length];
        nlActualizar_(ss, 'Turnos', 'ID', { Comercio_ID: cid, ID: 'T-DEMO-' + (i + 1), Fecha: dia(p[0]), Hora: p[1], 'Duración (min)': +s['Duración (min)'] || 45, Servicio: s.Servicio,
          Profesional: prof[i % prof.length], Nombre: g[0], WhatsApp: g[1], Precio: alPrecio_(s.Precio) || '', Estado: p[2], Origen: p[3], Notas: '' }, true);
      });
      G.slice(0, 5).forEach(function (g, i) { nlActualizar_(ss, 'Clientes', 'WhatsApp', { Comercio_ID: cid, WhatsApp: g[1], Nombre: g[0], Consentimiento: 'Sí', Visitas: 1 + i * 2, 'Último turno': dia(-7 * (i + 1)), Baja: 'No' }, true); });
    }
    try {
      nlActualizar_(ss, 'Opiniones', 'ID', { ID: 'O-DEMO-1', 'Fecha y hora': new Date(Date.now() - 26 * 36e5), Estrellas: 5, Comentario: 'Súper atentos, volví a reservar por la página en un minuto.', WhatsApp: '', Estado: 'Nueva' }, true);
      nlActualizar_(ss, 'Opiniones', 'ID', { ID: 'O-DEMO-2', 'Fecha y hora': new Date(Date.now() - 4 * 864e5), Estrellas: 4, Comentario: 'Muy lindo todo, la espera un poco larga.', WhatsApp: '', Estado: 'Vista' }, true);
    } catch (e) {}
    return;
  }
  const menu = nlLeer_(ss, 'Menú').filter(function (r) { return r.Plato; });
  const item = function (i) { const m = menu[i % Math.max(1, menu.length)] || {}; return { n: m.Plato || 'Plato del día', p: alPrecio_(m.Precio) || 9000 }; };
  try {
    const sh = ss.getSheetByName('Reservas');
    if (sh && conReservas) [[0, '13:00', 4, 'Confirmada', 'WhatsApp', ''], [0, '21:30', 2, 'Confirmada', 'WhatsApp', 'Aniversario'], [1, '21:00', 8, 'Pendiente', 'Instagram', 'Cumpleaños'], [2, '13:30', 3, 'Confirmada', 'WhatsApp', '']]
      .forEach(function (r, i) { const g = G[i]; nlActualizar_(ss, 'Reservas', 'ID', { Comercio_ID: cid, ID: 'R-DEMO-' + (i + 1), Fecha: dia(r[0]), Hora: r[1], Nombre: g[0], WhatsApp: g[1], Personas: r[2], Sector: 'Salón', 'Ocasión': r[5], Estado: r[3], Recordatorio: 'Pendiente', Origen: r[4], Notas: '' }, true); });
  } catch (e) { console.log('reservas ' + e); }
  try {
    [[25, 'Delivery', 'En preparación', 'Transferencia'], [10, 'Retiro', 'Nuevo', 'Efectivo'], [3, 'Delivery', 'Nuevo', 'Mercado Pago'], [26 * 60, 'Delivery', 'Entregado', 'Mercado Pago']].forEach(function (p, i) {
      const a = item(i), c = item(i + 3), g = G[i + 4];
      nlActualizar_(ss, 'Pedidos', 'ID', { Comercio_ID: cid, ID: 'P-DEMO-' + (i + 1), 'Fecha y hora': new Date(Date.now() - p[0] * 60000), Nombre: g[0], WhatsApp: g[1], Pedido: '1 ' + a.n + ', 1 ' + c.n,
        Total: a.p + c.p, Entrega: p[1], 'Dirección': p[1] === 'Delivery' ? 'Calle de ejemplo 123' : '', Pago: p[3], Estado: p[2], Notas: '' }, true);
    });
  } catch (e) { console.log('pedidos ' + e); }
  try {
    nlActualizar_(ss, 'Opiniones', 'ID', { Comercio_ID: cid, ID: 'O-DEMO-1', 'Fecha y hora': new Date(Date.now() - 20 * 36e5), Estrellas: 5, Comentario: 'Pedí por WhatsApp y llegó rapidísimo. Todo riquísimo.', Estado: 'Nueva' }, true);
    nlActualizar_(ss, 'Opiniones', 'ID', { Comercio_ID: cid, ID: 'O-DEMO-2', 'Fecha y hora': new Date(Date.now() - 3 * 864e5), Estrellas: 3, Comentario: 'Rico, pero tardó más de lo que decía.', Estado: 'Nueva' }, true);
  } catch (e) { console.log('opiniones ' + e); }
}

// ── Borrar una demo (solo si es demo: nunca toca un local real) ──
function dgBorrar_(b) {
  const slug = String(b.slug || '').toLowerCase().trim();
  if (!slug) return { ok: false, error: 'Falta cuál demo.' };
  const H = dgHoja_(), demo = nlLeer_(H.lc, DG_HOJA).filter(function (r) { return r.Slug === slug; })[0];
  if (!demo) return { ok: false, error: 'Esa no es una demo creada con el generador.' };
  if (demo.Estado === 'Borrada') return { ok: true, ya: true };
  if (/^m:/.test(slug)) return { ok: false, error: 'Es una web de muestra: se saca del sitio, no desde acá. Podés vencerla.' };
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const loc = H.lc.getSheetByName('Locales'), filas = nlLeer_(H.lc, 'Locales').filter(function (r) { return r.Slug === slug; });
    filas.forEach(function (r) { if (r.Origen !== 'Demo') throw new Error('El local ' + slug + ' no está marcado como demo: no se borra.'); });
    // Primero la planilla y la carpeta a la papelera (recuperables 30 días), después la fila del registro.
    try { if (demo.Carpeta) DriveApp.getFolderById(String(demo.Carpeta)).setTrashed(true); } catch (e) { console.log('carpeta ' + e); }
    try { if (demo.Planilla) DriveApp.getFileById(String(demo.Planilla)).setTrashed(true); } catch (e) { console.log('planilla ' + e); }
    filas.sort(function (a, c) { return c.row_number - a.row_number; }).forEach(function (r) { loc.deleteRow(r.row_number); });
    dgGuardarVence_(slug, '');
    nlActualizar_(H.lc, DG_HOJA, 'Slug', { Slug: slug, Estado: 'Borrada', Notas: String(demo.Notas || '') + (demo.Notas ? ' · ' : '') + 'Borrada ' + alAhora_() }, false);
    CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales', 'dg_' + slug, 'wifi_' + slug]);
    return { ok: true, slug: slug };
  } finally { lock.releaseLock(); }
}

// ── Página pública: logo del local (cualquier local con logo_url) y marca discreta de vista previa en demos ──
function dgDatos_(slug) {
  const cache = CacheService.getScriptCache(), k = 'dg_' + slug, c = cache.get(k);
  if (c) return JSON.parse(c);
  let d = {};
  try {
    const TU = tuLocales_()[slug], L = TU ? null : nlLocales_()[slug], id = TU ? TU.sheet : (L && L.sheet);
    if (id) { const cfg = botCfg_(SpreadsheetApp.openById(id)); d = { logo: /^https:\/\//.test(String(cfg.logo_url || '')) ? String(cfg.logo_url) : '', demo: /^s[ií]$/i.test(String(cfg.demo || '')),
      color: /^#[0-9a-f]{6}$/i.test(String(cfg.tema_color || '').trim()) && !String(cfg.tema || '').trim() ? String(cfg.tema_color).trim() : '' }; }
  } catch (e) { console.log('dgDatos_ ' + e); }
  cache.put(k, JSON.stringify(d), 600);
  return d;
}
function dgPagina_(html, q) {
  try {
    const slug = String((q && q.l) || '').toLowerCase().trim();
    if (!slug || typeof html !== 'string' || html.indexOf('<header><div class="tipo">') < 0 || html.indexOf('dg-logo') >= 0) return html;
    if (Object.keys(q).some(function (k) { return ['l', 'f', 'a', 't', 'm'].indexOf(k) < 0; })) return html;
    const d = dgDatos_(slug);
    if (!d.logo && !d.demo) return html;
    // Demo con color y sin estilo elegido: la cabecera toma el color de la marca (en locales reales no cambia nada).
    let tinte = '';
    if (d.demo && d.color) {
      const c = d.color, rgb = [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }), luz = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
      const osc = '#' + rgb.map(function (v) { return ('0' + Math.round(v * .72).toString(16)).slice(-2); }).join('');
      const tx = luz > 165 ? '#1d1d1f' : '#ffffff';
      tinte = 'header{background:linear-gradient(180deg,' + c + ' 0%,' + osc + ' 100%)!important;color:' + tx + '!important}header h1{color:' + tx + '!important}header .tipo{color:' + tx + '!important;opacity:.78}' +
        '.ic svg,.ac svg{stroke:' + c + '}';
    }
    const e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    let css = '<style>.dg-logo{display:block;width:84px;height:84px;object-fit:contain;border-radius:22px;background:#fff;padding:8px;box-sizing:border-box;margin:0 0 16px;box-shadow:0 6px 24px rgba(0,0,0,.14)}' +
      '.dg-c .dg-logo{margin:0 auto 16px}' + tinte + '.dg-prev{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:60;font:600 11px/1 system-ui,-apple-system,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#fff;background:rgba(20,20,20,.55);padding:7px 11px;border-radius:99px;backdrop-filter:blur(6px);pointer-events:none}</style>';
    if (d.logo) html = html.replace('<header><div class="tipo">', '<header><img class="dg-logo" src="' + e(d.logo) + '" alt="" onerror="this.remove()"><div class="tipo">');
    const js = '<script>(function(){var h=document.querySelector("header");if(h&&getComputedStyle(h).textAlign==="center")h.classList.add("dg-c")})();<\/script>';
    const v = dgVencen_()[slug], marca = d.demo ? '<div class="dg-prev">Demo · datos de ejemplo' + (v ? ' · hasta el ' + dgDdmm_(v) : '') + '</div>' : '';
    return html.replace(/<\/body>(?![\s\S]*<\/body>)/, css + marca + js + '</body>');
  } catch (err) { return html; }
}

// ── Vencimiento de demos (18/12/2026) ──
// Fechas en hora de Argentina (UTC-3 fijo). La demo anda hasta el final del día de "Vence".
function dgHoy_() { return new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); }
function dgFecha_(dias) { return new Date(Date.now() - 3 * 36e5 + dias * 864e5).toISOString().slice(0, 10); }
function dgDdmm_(v) { const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (+m[3]) + '/' + (+m[2]) : String(v); }
function dgVencida_(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && dgHoy_() > String(v); }
let DG_VENCEN_MEMO = null;
function dgVencen_() {
  if (DG_VENCEN_MEMO) return DG_VENCEN_MEMO;
  let m = {}; try { m = JSON.parse(nlProp_('DG_VENCEN') || '{}') || {}; } catch (e) { m = {}; }
  DG_VENCEN_MEMO = m; return m;
}
function dgGuardarVence_(slug, vence) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    let m = {}; try { m = JSON.parse(PropertiesService.getScriptProperties().getProperty('DG_VENCEN') || '{}') || {}; } catch (e) {}
    if (vence) m[slug] = vence; else delete m[slug];
    PropertiesService.getScriptProperties().setProperty('DG_VENCEN', JSON.stringify(m));
    DG_VENCEN_MEMO = m;
  } finally { lock.releaseLock(); }
}

// Renovar (dias > 0: vence dentro de esos días desde hoy), sin vencimiento (dias = 0) o vencer ya (dias = -1).
function dgRenovar_(b) {
  const slug = String(b.slug || '').toLowerCase().trim(), dias = Math.round(+b.dias);
  if (!slug || isNaN(dias) || dias < -1 || dias > 90) return { ok: false, error: 'Faltan datos.' };
  const H = dgHoja_(), demo = nlLeer_(H.lc, DG_HOJA).filter(function (r) { return r.Slug === slug; })[0];
  if (!demo || demo.Estado === 'Borrada') return { ok: false, error: 'Esa demo no está en la lista.' };
  const vence = dias === 0 ? '' : dgFecha_(dias);
  nlActualizar_(H.lc, DG_HOJA, 'Slug', { Slug: slug, Vence: vence }, false);
  dgGuardarVence_(slug, vence);
  try { CacheService.getScriptCache().remove('dg_' + slug); } catch (e) {}
  return { ok: true, slug: slug, vence: vence, vencida: dgVencida_(vence) };
}

// Público: ¿es una demo y hasta cuándo anda? (marca "Demo" del panel y webs de muestra).
function dgInfo_(b) {
  const slug = String(b.slug || '').toLowerCase().trim().slice(0, 80), v = dgVencen_()[slug] || '';
  return { ok: true, demo: !!v, vence: v, hasta: v ? dgDdmm_(v) : '', vencida: dgVencida_(v) };
}

// Puerta: si el local es una demo vencida, ni la página ni el panel responden (va primero en doGet y doPost).
function dgPuerta_(e, b) {
  try {
    const q = (e && e.parameter) || {}; b = b || {};
    const acc = String(b.accion || q.accion || '');
    if (/^(ad_|demo_|alta_|mt_)/.test(acc)) return null;
    const slug = String(b.slug || q.l || '').toLowerCase().trim();
    if (!slug) return null;
    const v = dgVencen_()[slug];
    if (!v || !dgVencida_(v)) return null;
    if (b.accion) return ContentService.createTextOutput(JSON.stringify({ ok: false, demo_vencida: true, error: 'Esta demo venció. Escribinos por WhatsApp y te la volvemos a activar.' })).setMimeType(ContentService.MimeType.JSON);
    const html = dgVencidaHtml_(slug);
    if (q.f === 'json') return ContentService.createTextOutput(JSON.stringify({ html: html })).setMimeType(ContentService.MimeType.JSON);
    return HtmlService.createHtmlOutput(html).setTitle('Demo vencida · Nodelico').addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (x) { console.log('dgPuerta_: ' + x); return null; }
}

// Pantalla "Esta demo venció" (misma que muestras/vence.js). Más de 1.500 caracteres para que el Worker la guarde como copia.
function dgVencidaHtml_(slug) {
  let nombre = '';
  try { const r = nlLeer_(dgHoja_().lc, DG_HOJA).filter(function (x) { return x.Slug === slug; })[0]; nombre = r ? String(r.Nombre || '') : ''; } catch (e) {}
  const e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const wa = 'https://wa.me/' + DG_WA + '?text=' + encodeURIComponent('Hola! Quiero volver a ver la demo' + (nombre ? ' de ' + nombre : '') + '.');
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
    '<meta name="robots" content="noindex, nofollow, noarchive"><meta name="theme-color" content="#14130F"><title>Demo vencida · Nodelico</title>' +
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600&family=Geist:wght@400;500&display=swap" rel="stylesheet">' +
    '<style>' + DG_VENCIDA_CSS + '</style></head><body data-demo-vencida="1"><main class="dv">' +
    '<div class="dv-marca"><span class="dv-n">n</span>nodelico</div>' +
    '<p class="dv-et">Vista previa privada</p>' +
    '<h1>Esta demo venció</h1>' +
    '<p class="dv-tx">' + (nombre ? 'La vista previa de <b>' + e(nombre) + '</b> estuvo disponible por tiempo limitado.' : 'Esta vista previa estuvo disponible por tiempo limitado.') + ' Escribinos y te la volvemos a activar en el momento.</p>' +
    '<a class="dv-btn" href="' + e(wa) + '" target="_blank" rel="noopener"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.2-.2-.5-.3Z"/></svg>Escribinos por WhatsApp</a>' +
    '<p class="dv-pie">Nodelico · empleados digitales para tu negocio · <a href="https://nodelico.com/">nodelico.com</a></p>' +
    '</main></body></html>';
}
const DG_VENCIDA_CSS = '*{box-sizing:border-box}html,body{margin:0;min-height:100%}body{min-height:100vh;display:grid;place-items:center;padding:32px 20px;background:#14130F;' +
  'background-image:radial-gradient(1200px 600px at 50% -10%,rgba(201,164,92,.16),transparent 60%),radial-gradient(800px 500px at 100% 110%,rgba(201,164,92,.08),transparent 60%);' +
  'color:#F3EEE4;font:400 16px/1.55 Geist,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}' +
  '.dv{width:100%;max-width:440px;text-align:center;animation:dv-in .7s cubic-bezier(.2,.7,.2,1) both}@keyframes dv-in{from{opacity:0;transform:translateY(10px)}}' +
  '.dv-marca{display:inline-flex;align-items:center;gap:10px;font:600 17px/1 "Bricolage Grotesque",Geist,system-ui,sans-serif;letter-spacing:-.01em;margin:0 0 44px;color:#F3EEE4}' +
  '.dv-n{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#F3EEE4;color:#14130F;font-size:18px;line-height:1;padding-bottom:3px}' +
  '.dv-et{margin:0 0 14px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#C9A45C}' +
  'h1{margin:0 0 16px;font:600 clamp(30px,8vw,40px)/1.08 "Bricolage Grotesque",Geist,system-ui,sans-serif;letter-spacing:-.025em}' +
  '.dv-tx{margin:0 auto 32px;max-width:36ch;color:rgba(243,238,228,.72)}.dv-tx b{color:#F3EEE4;font-weight:500}' +
  '.dv-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 26px;border-radius:99px;background:#F3EEE4;color:#14130F;text-decoration:none;font-weight:500;' +
  'box-shadow:0 10px 30px -12px rgba(201,164,92,.55);transition:transform .15s,box-shadow .15s}.dv-btn:hover{transform:translateY(-1px);box-shadow:0 14px 34px -12px rgba(201,164,92,.7)}' +
  '.dv-btn svg{color:#1FAF5A}.dv-pie{margin:56px 0 0;font-size:13px;color:rgba(243,238,228,.42)}.dv-pie a{color:inherit}';

// Una sola vez desde el editor (18/12/2026): columna Vence, fechas de las demos de prospectos (14 días desde que se crearon)
// y las webs de muestra de prospectos. smash-morocho (demo de la web) queda sin vencimiento.
function configurarVencimientoDemos() {
  const H = dgHoja_(), filas = nlLeer_(H.lc, DG_HOJA);
  const fijas = { 'depilacion-patricia': '2026-12-29', 'casa-mono': '2026-12-30' };
  const muestras = [
    ['m:casa-mono', 'Casa Mono (web de muestra)', '2026-12-30'],
    ['m:depilacion-patricia', 'Depilación Patricia (web de muestra)', '2026-12-29'],
    ['m:cruzzolin', 'Cruzzolin (web de muestra)', '2026-12-16']
  ];
  Object.keys(fijas).forEach(function (s) { if (filas.some(function (r) { return r.Slug === s; })) { nlActualizar_(H.lc, DG_HOJA, 'Slug', { Slug: s, Vence: fijas[s] }, false); dgGuardarVence_(s, fijas[s]); } });
  muestras.forEach(function (m) {
    const c = m[0].slice(2);
    nlActualizar_(H.lc, DG_HOJA, 'Slug', { Slug: m[0], Nombre: m[1], Rubro: 'Web de muestra', Creada: alAhora_(), 'Página': 'https://local.nodelico.com/muestras/' + c + '/', Panel: '', Estado: 'Activa', Vence: m[2] }, true);
    dgGuardarVence_(m[0], m[2]);
  });
  Logger.log(nlProp_('DG_VENCEN'));
}

// Prueba desde el editor (crea una demo ficticia y la deja en la lista).
function probarGeneradorDemo() {
  const r = dgCrear_({ k: nlProp_('ALTA_ADMIN'), datos: { nombre: 'Burger Ficticia', rubro: 'Hamburguesería', tema: '', color: '#D9480F' } });
  Logger.log(JSON.stringify(r));
}
// Prueba de "Traer datos" con la web de Nodelico (no toca nada).
function probarDemoWeb() { const r = dgWeb_({ url: 'https://nodelico.com' }); r.logo = r.logo ? r.logo.slice(0, 40) + '… (' + r.logo.length + ')' : ''; Logger.log(JSON.stringify(r)); }
