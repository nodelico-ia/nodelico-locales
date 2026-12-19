/**
 * Nodelico · Prospección · Buscar comercios con Google Places y completar mails desde sus webs
 * ---------------------------------------------------------------------------------------------
 * El panel le pide a tu n8n "peluquerías en Caballito". n8n llama a Google Places con la clave guardada
 * en sus Credentials (acá no hay ninguna clave) y devuelve hasta 20 comercios. Usa el mismo workflow que la
 * agencia de influencers (Agencia_Buscar_Marcas), así que no hay que crear nada nuevo en n8n.
 * No hace scraping de Google Maps: es la API oficial.
 *
 * Configuración (una vez), en Apps Script → Configuración del proyecto → Propiedades de la secuencia de comandos:
 *   PV_N8N_URL = https://cinnamon-mastodon.pikapod.net/webhook/agencia-places
 *   PV_CLAVE   = la misma clave de la credencial "Agencia (panel)" de n8n
 */

function pv_buscar(rubro, zona, libre) {
  var R = pvReglas_(), of = pvOfertas_();
  zona = String(zona || '').trim();
  var oferta = rubro ? pvOfertaDe(rubro, of) : null;
  var texto = String(libre || '').trim() || ((oferta && oferta.Buscar_como ? oferta.Buscar_como : String(rubro || '').toLowerCase()) + (zona ? ' en ' + zona : ''));
  if (texto.length < 3) throw new Error('Elegí un rubro y una zona, por ejemplo "Peluquería" en "Caballito".');
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('PV_N8N_URL'), clave = props.getProperty('PV_CLAVE');
  if (!url || !clave) throw new Error('Falta configurar PV_N8N_URL y PV_CLAVE en las propiedades del proyecto.');
  var tope = R.tope_busquedas_dia || 15, k = 'pv_places_' + pvHoy_(), usadas = Number(props.getProperty(k) || 0);
  if (usadas >= tope) throw new Error('Ya hiciste ' + usadas + ' búsquedas hoy (tope ' + tope + '). Mañana se renueva.');
  props.setProperty(k, String(usadas + 1));
  var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'X-Agencia-Clave': clave }, payload: JSON.stringify({ texto: texto.slice(0, 120), cuantos: 20 }) });
  if (r.getResponseCode() !== 200) throw new Error('n8n respondió ' + r.getResponseCode() + '. ¿Está publicado el workflow Agencia_Buscar_Marcas?');
  var lugares = (JSON.parse(r.getContentText()).marcas) || [];
  return pvCargar_(lugares, oferta ? oferta.Rubro : '', zona, texto, usadas + 1, tope);
}

function pvCargar_(lugares, rubro, zona, texto, usadas, tope) {
  return pvConLock_(function () {
    var R = pvReglas_(), of = pvOfertas_(), existentes = pvLeer_('Prospectos');
    var clientes = pvLeer_('Clientes_Activos').map(function (c) { return c.Cliente; }).filter(String);
    var max = 0; existentes.forEach(function (p) { var m = String(p.ID).trim().match(/^P-(\d{1,5})$/); if (m) max = Math.max(max, Number(m[1])); });
    var nuevos = pvProspectosNuevos(lugares, existentes, { rubro: rubro, zona: zona, hoy: pvHoy_(), ofertas: of, excluir: R.excluir, clientes: clientes, ultimoId: max });
    nuevos.forEach(function (p) { pvEscribir_('Prospectos', p); });
    pvEscribir_('Movimientos_Ventas', { Fecha: pvAhora_(), Prospecto_ID: '', Comercio: '', Sentido: 'Búsqueda', Canal: 'Google Places', Texto: texto + ' → ' + nuevos.length + ' nuevos de ' + lugares.length });
    return { buscado: texto, encontrados: lugares.length, sumados: nuevos.length, repetidos: lugares.length - nuevos.length,
      conWhatsApp: nuevos.filter(function (p) { return p.WhatsApp; }).length, usadas: usadas, tope: tope };
  });
}

/* ---------------- Investigar cada comercio antes del primer mensaje ---------------- */

/**
 * Le pide a n8n (workflow Nodelico_Prospeccion_Investigar, búsqueda web de OpenAI, ~USD 0,03 c/u) que busque el comercio
 * en internet y proponga 3 o 4 mejoras concretas. Quedan en las columnas Mejoras e Investigado.
 * Solo comercios Nuevos con WhatsApp o mail, uno por vez, con tope diario (regla tope_investigar_dia).
 */
function pvInvestigar(maximo, soloId) {
  var R = pvReglas_();
  if (pvNorm(R.investigar || 'Sí') !== 'si') return [];
  var props = PropertiesService.getScriptProperties();
  var base = props.getProperty('PV_N8N_URL'), clave = props.getProperty('PV_CLAVE');
  if (!base || !clave) return [];
  var url = props.getProperty('PV_N8N_INVESTIGAR_URL') || base.replace(/\/webhook\/[^\/]+$/, '/webhook/prospeccion-investigar');
  var k = 'pv_investigar_' + pvHoy_(), usadas = Number(props.getProperty(k) || 0), tope = Number(R.tope_investigar_dia || 15);
  var hechos = [];
  pvLeer_('Prospectos').forEach(function (p) {
    if (hechos.length >= (maximo || 3) || usadas >= tope) return;
    if (soloId ? String(p.ID) !== String(soloId) : (p.Estado !== 'Nuevo' || p.Investigado || p.Baja_Solicitada === 'Sí' || !(p.WhatsApp || p.Email))) return;
    usadas++; props.setProperty(k, String(usadas));
    var d = pvPedirInvestigacion_(url, clave, p);
    p.Mejoras = (d.mejoras || []).join(' | ');
    p.Investigado = pvHoy_() + (d.encontrado ? ' · ' + (d.resumen || 'encontrado') : ' · no encontré info, uso lo típico del rubro');
    pvEscribir_('Prospectos', p);
    pvEscribir_('Movimientos_Ventas', { Fecha: pvAhora_(), Prospecto_ID: p.ID, Comercio: p.Nombre_Comercio, Sentido: 'Investigación', Canal: 'Web', Texto: (d.resumen || '') + (p.Mejoras ? ' → ' + p.Mejoras : '') });
    hechos.push(p.Nombre_Comercio + (d.encontrado ? '' : ' (sin info)'));
  });
  return hechos;
}

function pvPedirInvestigacion_(url, clave, p) {
  try {
    var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'X-Agencia-Clave': clave },
      payload: JSON.stringify({ nombre: p.Nombre_Comercio, rubro: p.Rubro, direccion: p.Direccion || p.Zona_Barrio || '', web: p.Instagram_Web || '', telefono: p.Telefono || p.WhatsApp || '', google: p.Notas || '' }) });
    if (r.getResponseCode() !== 200) return { encontrado: false, mejoras: [], resumen: '' };
    var d = JSON.parse(r.getContentText());
    return { encontrado: !!d.encontrado, resumen: String(d.resumen || ''), mejoras: (d.mejoras || []).map(String).filter(String).slice(0, 4) };
  } catch (e) { return { encontrado: false, mejoras: [], resumen: '' }; }
}

/** Desde el panel: uno (con id) o los próximos 3 nuevos. */
function pv_investigar(id) { return pvConLock_(function () { return pvInvestigar(id ? 1 : 3, id || null); }); }

/* ---------------- Mails publicados en la web de cada comercio ---------------- */

var PV_PAGINAS_CONTACTO = ['', '/contacto', '/contact', '/contactanos', '/nosotros'];

/** Para prospectos con web y sin mail: entra a su web (inicio y contacto) y toma el mail que publican. Cada uno se revisa una vez. */
function pvBuscarMails(maximo) {
  var hechos = [], hoy = pvHoy_(), revisados = 0;
  pvLeer_('Prospectos').forEach(function (p) {
    if (revisados >= (maximo || 10) || p.Email || !p.Instagram_Web || p.Mail_buscado || PV_FIN.indexOf(p.Estado) >= 0) return;
    var base = pvBaseWeb(p.Instagram_Web);
    if (!base) return;
    revisados++;
    var encontrados = [];
    PV_PAGINAS_CONTACTO.some(function (pag) {
      try {
        var r = UrlFetchApp.fetch(base + pag, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (r.getResponseCode() === 200) encontrados = encontrados.concat(pvMailsDeHtml(r.getContentText()));
      } catch (e) {}
      return pvElegirMail(encontrados, base);
    });
    var mail = pvElegirMail(encontrados, base);
    p.Mail_buscado = hoy + (mail ? '' : ' sin mail');
    if (mail) { p.Email = mail; p.Origen_Dato = (p.Origen_Dato ? p.Origen_Dato + ' · ' : '') + 'mail publicado en su web'; hechos.push(p.Nombre_Comercio + ': ' + mail); }
    pvEscribir_('Prospectos', p);
  });
  return hechos;
}

/** Desde el panel. */
function pv_buscarMails() { return pvConLock_(function () { return pvBuscarMails(10); }); }

function pvBaseWeb(web) {
  var w = String(web || '').trim();
  if (!w || /instagram\.com|facebook\.com|tiktok\.com|linktr\.ee|wa\.me|google\.|pedidosya|rappi|mercadolibre/i.test(w)) return '';
  if (!/^https?:\/\//i.test(w)) w = 'https://' + w;
  var m = w.match(/^(https?:\/\/[^\/?#]+)/i);
  return m ? m[1].toLowerCase() : '';
}

function pvMailsDeHtml(html) {
  var t = String(html || '').replace(/&#64;|&commat;|\s*\[at\]\s*|\s*\(at\)\s*/gi, '@').replace(/%40/g, '@');
  var out = [], re = /mailto:([^"'?\s>]+)|([a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,})/gi, m;
  while ((m = re.exec(t))) {
    var e = String(m[1] || m[2]).toLowerCase().replace(/^mailto:/, '').replace(/[.,;]+$/, '');
    if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(e)) continue;
    if (/\.(png|jpe?g|gif|svg|webp|css|js)$/.test(e)) continue;
    if (/(sentry|wixpress|example|ejemplo|domain|email\.com|godaddy|cloudflare|wordpress|yourname|tudominio)/.test(e)) continue;
    if (out.indexOf(e) < 0) out.push(e);
  }
  return out;
}

/** Prefiere mails del mismo dominio y casillas de contacto o turnos; evita no-reply, RR. HH. y facturación. */
function pvElegirMail(mails, base) {
  if (!mails || !mails.length) return '';
  var dominio = String(base || '').replace(/^https?:\/\/(www\.)?/, '');
  var puntaje = function (e) {
    var p = 0, user = e.split('@')[0], dom = e.split('@')[1];
    if (dominio && (dom === dominio || dominio.indexOf(dom) >= 0 || dom.indexOf(dominio) >= 0)) p += 10;
    if (/^(contacto|contact|hola|hello|info|consultas|turnos|reservas|pedidos|administracion|ventas)/.test(user)) p += 5;
    if (/^(no-?reply|noreply|postmaster|abuse|webmaster|rrhh|cv|empleo|trabaja|jobs|facturacion|pagos|proveedores)/.test(user)) p -= 20;
    return p;
  };
  var orden = mails.slice().sort(function (a, b) { return puntaje(b) - puntaje(a); });
  return puntaje(orden[0]) > -10 ? orden[0] : '';
}

if (typeof module !== 'undefined') module.exports = { pvBaseWeb: pvBaseWeb, pvMailsDeHtml: pvMailsDeHtml, pvElegirMail: pvElegirMail };
