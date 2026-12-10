// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Portada nueva de la página del local (10/12/2026)
// La página que abre el cliente (QR, NFC, link, nombre.nodelico.com) pasa de una lista de filas
// a una portada más limpia: logo o iniciales, nombre, rubro · zona, estado, la acción principal
// (sacar turno / reservar), tarjetas grandes de a dos (carta, WiFi, tarjeta de visitas, reseña,
// servicios, packs, cómo llegar…), las promos de la semana y abajo WhatsApp e Instagram.
// Muestra solo lo que el local ya tiene (las filas las arma cada rubro según lo contratado):
// acá solo se reordena y se le da forma. Usa los colores y letras del tema de cada local.
//
// Gancho: lpBoton_ (MiLocal_Ideas.gs) → ptPagina_(html, q), después del WiFi (wfBoton_ con ptSinT_(q)) y del logo de demos.
// Configuración (opcional, por local):
//   portada        → "Lista" vuelve al diseño anterior. Vacío = portada nueva.
//   zona           → barrio o ciudad que sale al lado del rubro (si no, se toma de la dirección).
//   promos_semana  → promos para mostrar (una por línea o separadas con ;) con el formato
//                    "Martes y miércoles: Parrillada para 2 + vino". En restaurantes también se
//                    muestran las de la pestaña Promociones (las que maneja el panel); en turnos/canchas/lavadero/estética
//                    las de la pestaña Promos (panel › Servicios › Promos de la semana, Servicios_Panel.gs).
// Dos vistas (pedido de Facu 10/12):
//   · Link público (Instagram, WhatsApp, web: sin t=) → toda la info: acción principal, carta/servicios,
//     cómo llegar, horarios, promos y contacto. Sin WiFi, sin tarjeta de visitas y sin opinión.
//   · QR o NFC adentro del local (con t=: t=local en el QR impreso del kit, o el código NFC de caja)
//     → lo útil ahí: WiFi, carta, tarjeta de visitas, opinión y promos. Sin "cómo llegar".
//   Si afuera no quedaría nada (local "Opiniones y tarjeta"), se muestra todo igual.
//   t=local NO suma visitas: eso sigue siendo solo con el código NFC de caja (Pagina_Local.gs).
// Reseñas: la tarjeta de opinión es la misma de siempre (sin filtro por estrellas ni premio por reseñar en Google).
// ════════════════════════════════════════════════════════════════════════════

const PT_CACHE_SEG = 600;
const PT_DIAS_LARGO = { lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves', vie: 'Viernes', sab: 'Sábado', dom: 'Domingo' };

// Datos del local que la página no trae: zona, promos y si el local prefiere el diseño anterior.
function ptDatos_(slug) {
  const cache = CacheService.getScriptCache(), k = 'pt_' + slug, c = cache.get(k);
  if (c) return JSON.parse(c);
  let d = { zona: '', promos: [], lista: false };
  try {
    const TU = tuLocales_()[slug], L = TU ? null : nlLocales_()[slug], id = TU ? TU.sheet : (L && L.sheet);
    if (id) {
      const ss = SpreadsheetApp.openById(id), cfg = botCfg_(ss);
      d.lista = /^(lista|cl[aá]sic[ao]|anterior)$/i.test(String(cfg.portada || '').trim());
      d.zona = ptZona_(cfg);
      d.promos = ptPromosTexto_(cfg.promos_semana);
      if (!TU && ss.getSheetByName('Promociones') && typeof ppPromosTodas_ === 'function') {
        ppPromosTodas_(ss).filter(p => p.activa).forEach(p => {
          d.promos.push({ dia: ptDiasTxt_(p.dias), txt: p.nombre, det: typeof ppDescPromo_ === 'function' && p.tipo !== 'Combo' ? ppDescPromo_(p) : (p.tipo === 'Combo' && p.precio ? '$' + String(p.precio).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '') });
        });
      }
      if (TU && ss.getSheetByName('Promos') && typeof svPromos_ === 'function') { // turnos, canchas, lavadero, estética, barbería: panel › Servicios
        svPromos_(ss).filter(p => p.activa).forEach(p => { d.promos.push({ dia: ptDiasTxt_(p.dias), txt: p.promo, det: p.det }); });
      }
      d.promos = d.promos.slice(0, 5);
    }
  } catch (e) { console.log('ptDatos_ ' + e); }
  cache.put(k, JSON.stringify(d), PT_CACHE_SEG);
  return d;
}

// Barrio/ciudad: Configuración zona o barrio; si no, lo último de la dirección ("Av. X 742, Palermo" → Palermo).
function ptZona_(cfg) {
  const z = String(cfg.zona || cfg.barrio || '').trim();
  if (z) return z.slice(0, 30);
  const dir = String(cfg.direccion || '').replace(/\(.*?\)/g, '').trim(), p = dir.split(',').map(s => s.trim()).filter(Boolean);
  if (p.length < 2) return '';
  const u = p[p.length - 1].replace(/\b(CABA|Argentina)\b/gi, '').trim() || (p.length > 2 ? p[p.length - 2] : '');
  return u && !/\d/.test(u) && u.length <= 26 ? u : '';
}

// "Martes y miércoles: Parrillada para 2 + vino; Domingo: Niños comen gratis"
function ptPromosTexto_(v) {
  return String(v || '').split(/\n|;/).map(s => s.trim()).filter(Boolean).map(s => {
    const i = s.indexOf(':');
    return i > 0 && i < 30 ? { dia: s.slice(0, i).trim(), txt: s.slice(i + 1).trim(), det: '' } : { dia: '', txt: s, det: '' };
  }).filter(p => p.txt);
}

// "Mar, Mié" → "Mar y Mié"; "Todos" → "Todos los días"; "Lun, Mar, Mié, Jue, Vie" → "Lun a Vie".
function ptDiasTxt_(dias) {
  const s = String(dias || '').trim();
  if (!s || /todos/i.test(s)) return 'Todos los días';
  const p = s.split(/[\s,;]+|\by\b/).map(x => x.trim()).filter(Boolean);
  const nd = x => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3);
  if (p.length === 1) return PT_DIAS_LARGO[nd(p[0])] || p[0];
  if (p.length === 5 && nd(p[0]) === 'lun' && nd(p[4]) === 'vie') return 'Lun a Vie';
  if (p.length === 2 && nd(p[0]) === 'sab' && nd(p[1]) === 'dom') return 'Fin de semana';
  return p.slice(0, -1).join(', ') + ' y ' + p[p.length - 1];
}

// El WiFi (wfBoton_) solo se arma sin parámetros extra: adentro del local llega con t=, así que se lo pasamos sin t.
// lpBoton_: html = wfBoton_(html, ptSinT_(q)).
function ptSinT_(q) { const o = {}; Object.keys(q || {}).forEach(k => { if (k !== 't') o[k] = q[k]; }); return o; }

function ptPagina_(html, q) {
  try {
    q = q || {};
    const slug = String(q.l || '').toLowerCase().trim();
    if (!slug || typeof html !== 'string' || html.indexOf('pt-portada') >= 0) return html;
    if (Object.keys(q).some(k => ['l', 'f', 'a', 't'].indexOf(k) < 0)) return html; // mesa, panel, "mi turno": quedan como están
    const otra = PT_OTRA.some(r => r.test(html)); // clases y alquileres: su propia pantalla
    if (!otra && (!/<header>(<img class="dg-logo"[^>]*>)?<div class="tipo">/.test(html) || html.indexOf('<div class="panel">') < 0)) return html;
    const d = ptDatos_(slug);
    if (d.lista) return html;
    if (otra) return ptOtra_(html, Object.assign({}, d, { enLocal: !!String(q.t || '').trim() }));
    return ptTransformar_(html, Object.assign({}, d, { enLocal: !!String(q.t || '').trim() }));
  } catch (e) { console.log('ptPagina_ ' + e); return html; }
}

// Transformación pura (sin servicios de Google): se prueba igual en Node y en el navegador.
// d = { zona, promos: [{ dia, txt, det }], enLocal }
function ptTransformar_(html, d) {
  d = d || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sinTags = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

  // ── Encabezado: logo o iniciales, nombre, rubro · zona ──
  const mh = html.match(/<header>(<img class="dg-logo"[^>]*>)?<div class="tipo">([\s\S]*?)<\/div><h1>([\s\S]*?)<\/h1>/);
  if (!mh) return html;
  const tipo = sinTags(mh[2]), nombre = sinTags(mh[3]);
  const ini = ptIniciales_(nombre);
  const logo = mh[1] ? mh[1].replace('class="dg-logo"', 'class="pt-logo"') : '';
  const sub = [tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase() : '', d.zona || ''].filter(Boolean).map(esc).join('<i>·</i>');
  html = html.replace(mh[0], '<header class="pt-h"><div class="pt-av' + (logo ? ' pt-av-img' : '') + '" aria-hidden="true">' + (logo || '<span>' + esc(ini) + '</span>') + '</div><h1>' + mh[3] + '</h1>' + (sub ? '<div class="pt-sub">' + sub + '</div>' : ''));

  // ── Filas → tarjetas ──
  const re = /<div class="panel">(<div class="aviso">[\s\S]*?<\/div>)?((?:<a class="row"[\s\S]*?<\/a>)*)<\/div>/;
  const mp = html.match(re);
  if (!mp) return html;
  const filas = (mp[2].match(/<a class="row"[\s\S]*?<\/a>/g) || []).map(a => {
    const href = (a.match(/href="([^"]*)"/) || [])[1] || '', t = sinTags((a.match(/<b>([\s\S]*?)<\/b>/) || [])[1]), s = sinTags((a.match(/<small>([\s\S]*?)<\/small>/) || [])[1]);
    const attrs = (a.match(/^<a class="row" href="[^"]*"([^>]*)>/) || [])[1] || '';
    const ic = (a.match(/<span class="ic">([\s\S]*?)<\/span>/) || [])[1] || '';
    let tipoF = 'tile';
    if (/^https:\/\/wa\.me\//.test(href) && /whats/i.test(t)) tipoF = 'wa';
    else if (/instagram\.com/.test(href)) tipoF = 'ig';
    else if (/^#(turno|reservar|clase|clases)$/.test(href)) tipoF = 'main';
    return { a, href, t, s, attrs, ic, tipo: tipoF };
  });
  const corto = f => { // títulos y bajadas más cortos para que entren en la tarjeta
    let t = f.t, s = f.s;
    if (/^#tarjeta$/.test(f.href)) t = 'Mi tarjeta';
    if (esMapa(f)) { t = 'Cómo llegar'; s = s.split(',')[0]; }
    return { t, s: s ? s.charAt(0).toUpperCase() + s.slice(1) : s };
  };
  const tarjeta = (f, cls) => {
    const c = corto(f);
    return '<a class="row ' + cls + '" href="' + f.href + '"' + f.attrs + '><span class="ic">' + f.ic + '</span><span class="rt"><b>' + esc(c.t) + '</b>' + (c.s ? '<small>' + esc(c.s) + '</small>' : '') + '</span>' + (cls === 'pt-main' ? '<span class="go">›</span>' : '') + '</a>';
  };
  const esMapa = f => /google\.com\/maps|maps\.google|maps\.app|goo\.gl\/maps/.test(f.href) || /^c[oó]mo llegar$/i.test(f.t);
  const deAdentro = f => /^#(tarjeta|opinar)$/.test(f.href) || /^¿?c[oó]mo (estuvo|te fue)/i.test(f.t); // tarjeta de visitas y opinión
  const main = filas.filter(f => f.tipo === 'main');
  let tiles = filas.filter(f => f.tipo === 'tile' && !esMapa(f)).concat(filas.filter(f => f.tipo === 'tile' && esMapa(f))); // cómo llegar, al final
  let afuera = false;
  if (d.enLocal) tiles = tiles.filter(f => !esMapa(f));
  else if (main.length + tiles.filter(f => !esMapa(f) && !deAdentro(f)).length > 0) { tiles = tiles.filter(f => !deAdentro(f)); afuera = true; }
  const wa = filas.filter(f => f.tipo === 'wa')[0], ig = filas.filter(f => f.tipo === 'ig')[0];
  const icoWa = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.7L4 20z"/></svg>';
  const icoIg = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/></svg>';
  const boton = (f, cls, ico, txt) => '<a class="pt-b ' + cls + '" href="' + f.href + '"' + f.attrs + '>' + ico + '<span>' + txt + '</span></a>';
  const promos = (d.promos || []).filter(p => p && p.txt);
  const bloquePromos = promos.length ? '<section class="pt-promos" aria-label="Promos de la semana"><h2>Promos de la semana</h2><ul>' + promos.map(p =>
    '<li>' + (p.dia ? '<span class="pt-dia">' + esc(p.dia) + '</span>' : '') + '<span class="pt-pt"><b>' + esc(p.txt) + '</b>' + (p.det ? '<small>' + esc(p.det) + '</small>' : '') + '</span></li>').join('') + '</ul></section>' : '';
  const redes = (wa ? boton(wa, 'pt-wa', icoWa, 'WhatsApp') : '') + (ig ? boton(ig, 'pt-ig', icoIg, 'Instagram') : '');
  const icoHor = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  const horTile = afuera && html.indexOf('<details class="hor">') >= 0 ? '<a class="row pt-t" href="#" id="pt-hor"><span class="ic">' + icoHor + '</span><span class="rt"><b>Horarios</b><small>Toda la semana</small></span></a>' : '';
  const nuevo = '<div class="pt-portada">' + (mp[1] || '') + main.map(f => tarjeta(f, 'pt-main')).join('') +
    '<div class="panel pt-grid">' + tiles.filter(f => !esMapa(f)).map(f => tarjeta(f, 'pt-t')).join('') + horTile + tiles.filter(esMapa).map(f => tarjeta(f, 'pt-t')).join('') + '</div>' + bloquePromos +
    (redes ? '<div class="pt-redes' + (wa && ig ? '' : ' pt-uno') + '">' + redes + '</div>' : '') + '</div>';
  html = html.replace(mp[0], nuevo);
  if (afuera) html = html.replace(/<style>#nl-wifi\{[\s\S]*?<\/style><script>\(function\(\)\{var W=[\s\S]*?<\/script>/, ''); // el WiFi, solo adentro

  // ── Estilo: usa las variables de cada página y de cada tema (colores, letras) ──
  const css = ptCss_();
  html = html.replace(/<\/head>/i, css + '</head>');
  // WiFi (lo agrega Wifi.gs en el navegador): título corto en la tarjeta.
  const js = '<script>(function(){var h=document.getElementById("pt-hor"),d=document.querySelector("details.hor");if(h&&d)h.onclick=function(e){e.preventDefault();d.open=true;d.scrollIntoView({behavior:"smooth",block:"start"})};' +
    'var r=document.getElementById("nl-wifi-row");if(!r)return;r.classList.add("pt-t");var b=r.querySelector(".rt b"),s=r.querySelector(".rt small");if(b)b.textContent="WiFi";if(s&&/clave/i.test(s.textContent))s.textContent="Tocá y copiá la clave"})();<\/script>';
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/, js + '</body>');
}

function ptIniciales_(nombre) {
  const chicas = { la: 1, el: 1, los: 1, las: 1, de: 1, del: 1, y: 1, the: 1, en: 1 };
  const pal = String(nombre || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w && !chicas[w.toLowerCase()]);
  return (pal.length >= 2 ? pal[0][0] + pal[pal.length - 1][0] : (pal[0] || nombre || 'N').slice(0, pal[0] && pal[0].length > 3 ? 1 : 2)).toUpperCase();
}

function ptCss_() {
  return '<style id="pt-css">' +
    'header.pt-h{padding:34px 20px 56px;text-align:center}' +
    '.pt-av{width:68px;height:68px;border-radius:50%;margin:0 auto 16px;display:grid;place-items:center;background:var(--acc);color:var(--onacc,#fff);box-shadow:0 0 0 4px rgba(255,255,255,.10),0 10px 28px rgba(0,0,0,.18)}' +
    '.pt-av span{font-family:var(--tf,inherit);font-size:24px;font-weight:600;letter-spacing:.02em;line-height:1}' +
    '.pt-av-img{background:#fff;overflow:hidden}.pt-av-img img{width:100%;height:100%;object-fit:contain;padding:10px;box-sizing:border-box;display:block;margin:0;box-shadow:none;border-radius:0;background:none}' +
    'header.pt-h h1{margin:0 0 6px;line-height:1.08}' +
    '.pt-sub{font-size:14px;opacity:.78;margin-bottom:16px;letter-spacing:.01em}.pt-sub i{font-style:normal;margin:0 7px;opacity:.6}' +
    '.pt-portada{position:relative;margin-top:-30px}' +
    '.pt-portada>.aviso{border-radius:16px;border:1px solid var(--line);margin-bottom:10px;box-shadow:0 6px 20px rgba(0,0,0,.05)}' +
    '.pt-portada .row{border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;-webkit-tap-highlight-color:transparent;transition:transform .12s ease}' +
    '.pt-portada .row:active{transform:scale(.985)}' +
    '.pt-portada .row:last-child{border-bottom:1px solid var(--line)}' +
    '.row.pt-main{display:flex;align-items:center;gap:14px;padding:17px 18px;border-radius:20px;margin-bottom:10px;background:var(--acc);border-color:var(--acc);color:var(--onacc,#fff);box-shadow:0 12px 28px rgba(0,0,0,.14)}' +
    '.row.pt-main .ic{background:rgba(255,255,255,.16);border-radius:50%}.row.pt-main .ic svg{stroke:currentColor}' +
    '.row.pt-main .rt b{font-size:16.5px;color:inherit}.row.pt-main .rt small{color:inherit;opacity:.8}.row.pt-main .go{color:inherit;opacity:.7}' +
    '.panel.pt-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0;background:none;border:0;border-radius:0;box-shadow:none;overflow:visible}' +
    '.pt-grid .row{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:16px;padding:16px 15px 16px;border-radius:20px;min-height:118px;box-shadow:0 1px 2px rgba(0,0,0,.03),0 8px 22px rgba(0,0,0,.045)}' +
    '.pt-grid .row:last-child:nth-child(odd){grid-column:1/-1;flex-direction:row;align-items:center;min-height:0}' +
    '.pt-grid .ic{width:38px;height:38px;border-radius:50%;background:var(--acc2)}.pt-grid .ic svg{width:19px;height:19px}' +
    '.pt-grid .rt{flex:none;width:100%}.pt-grid .rt b{font-size:15px;line-height:1.22;font-weight:600}' +
    '.pt-grid .rt small{font-size:12.5px;line-height:1.35;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.pt-grid .row:last-child:nth-child(odd) .rt{flex:1;width:auto}.pt-grid .go{display:none}' +
    '.pt-promos{margin-top:10px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:18px 18px 8px;box-shadow:0 1px 2px rgba(0,0,0,.03),0 8px 22px rgba(0,0,0,.045)}' +
    '.pt-promos h2{font-size:17px;margin:0 0 6px;font-family:var(--tf,inherit)}.pt-promos ul{list-style:none;margin:0;padding:0}' +
    '.pt-promos li{display:flex;gap:14px;align-items:baseline;padding:10px 0;border-top:1px solid var(--line)}.pt-promos li:first-child{border-top:0}' +
    '.pt-dia{flex:none;width:96px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);line-height:1.3}' +
    '.pt-pt{flex:1;min-width:0}.pt-pt b{display:block;font-weight:500;font-size:14.5px;line-height:1.3}.pt-pt small{display:block;color:var(--mut);font-size:12.5px;margin-top:2px}' +
    '.pt-redes{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.pt-redes.pt-uno{grid-template-columns:1fr}' +
    '.pt-b{display:flex;align-items:center;justify-content:center;gap:9px;height:54px;border-radius:18px;font-weight:600;font-size:15px;text-decoration:none;transition:transform .12s ease}.pt-b:active{transform:scale(.985)}' +
    '.pt-b svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.pt-wa{background:var(--ink);color:var(--bg)}.pt-ig{background:var(--card);color:var(--ink);border:1px solid var(--line)}' +
    '@media(min-width:520px){.pt-grid .row{min-height:132px}}' +
    '</style>';
}

// ── Clases y alquileres (10/12, Facu: "el mismo estilo para todos los negocios que lo requieran") ──
// Tienen su propia pantalla (grilla de clases con reserva, propiedades disponibles y portal del inquilino), que queda igual.
// Se cambia lo mismo que en los otros rubros: encabezado con iniciales y "Rubro · zona", promos de la semana y abajo
// tarjetas de a dos (sesiones individuales, cómo llegar…) con WhatsApp e Instagram como botones. La lista de abajo (#mas)
// en clases la arma el navegador, por eso se reordena en el navegador (mismo resultado en las dos).
const PT_OTRA = [/<div><div class="tipo">[\s\S]*?<\/div><h1>[\s\S]*?<\/h1><div class="dir">/, /<header><div class="in"><div class="tipo">/];
function ptOtra_(html, d) {
  d = d || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sinTags = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
  let m = html.match(/<div><div class="tipo">([\s\S]*?)<\/div><h1>([\s\S]*?)<\/h1><div class="dir">([\s\S]*?)<\/div><\/div>/);
  const clases = !!m;
  if (!m) m = html.match(/<div class="in"><div class="tipo">([\s\S]*?)<\/div><h1>([\s\S]*?)<\/h1>(?:<p>([\s\S]*?)<\/p>)?/);
  if (!m || html.indexOf('id="mas"') < 0) return html;
  const tipo = sinTags(m[1]), nombre = sinTags(m[2]), dir = sinTags(m[3]);
  let rubro = /alquiler/i.test(tipo) ? 'Alquileres' : tipo.split('/')[0].trim();
  rubro = rubro ? rubro.charAt(0).toUpperCase() + rubro.slice(1).toLowerCase() : '';
  const zona = d.zona || ptZona_({ direccion: dir });
  const sub = [rubro, zona].filter(Boolean).map(esc).join('<i>·</i>');
  const cab = '<div class="pt-x-h"><div class="pt-av" aria-hidden="true"><span>' + esc(ptIniciales_(nombre)) + '</span></div><div class="pt-x-n"><h1>' + m[2] + '</h1>' +
    (sub ? '<div class="pt-sub">' + sub + '</div>' : '') + '</div></div>';
  html = html.replace(m[0], clases ? cab : '<div class="in">' + cab);

  const promos = (d.promos || []).filter(p => p && p.txt);
  if (promos.length) html = html.replace('<div class="mas" id="mas">', '<section class="pt-promos pt-x" aria-label="Promos de la semana"><h2>Promos de la semana</h2><ul>' + promos.map(p =>
    '<li>' + (p.dia ? '<span class="pt-dia">' + esc(p.dia) + '</span>' : '') + '<span class="pt-pt"><b>' + esc(p.txt) + '</b>' + (p.det ? '<small>' + esc(p.det) + '</small>' : '') + '</span></li>').join('') + '</ul></section><div class="mas" id="mas">');

  const css = ptCss_().replace('</style>',
    ':root{--card:var(--paper,#fff)}' +
    '.pt-x-h{display:flex;align-items:center;gap:14px;position:relative}.pt-x-h .pt-av{width:56px;height:56px;margin:0;flex:none}.pt-x-h .pt-av span{font-size:20px}' +
    '.pt-x-n{min-width:0}.pt-x-n h1{margin:0 0 4px;line-height:1.08}.pt-x-h .pt-sub{margin:0;font-size:13.5px}' +
    '.pt-x.pt-promos{margin-top:24px}' +
    '.mas.pt-mas{display:block;margin-top:24px}.pt-mas .panel.pt-grid{margin:0}' +
    '.pt-mas .row{border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;-webkit-tap-highlight-color:transparent}' +
    '.pt-mas .ic{display:grid;place-items:center;flex:none}.pt-mas .ic svg{fill:none;stroke:var(--acc);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.pt-mas .rt b{display:block}.pt-mas .rt small{color:var(--mut)}' +
    '.mas.pt-mas a.pt-b{padding:0 14px;border-radius:18px;justify-content:center}.mas.pt-mas a.pt-wa{background:var(--ink);color:var(--bg);border:1px solid var(--ink)}' +
    '.mas.pt-mas a.pt-ig{background:var(--card);color:var(--ink)}.mas.pt-mas a.pt-b svg{stroke:currentColor}' +
    '</style>');
  html = html.replace(/<\/head>/i, css + '</head>');
  const js = '<script>(function(){var LOCAL=' + (d.enLocal ? 1 : 0) + ';' +
    'var PIN=\'<svg viewBox="0 0 24 24"><path d="M12 21s-6-5.4-6-11a6 6 0 0 1 12 0c0 5.6-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>\',' +
    'FLE=\'<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>\',' +
    'WA=\'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.7L4 20z"/></svg>\',' +
    'IG=\'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/></svg>\';' +
    'function e(s){return String(s||"").replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
    'function at(a){var t=a.getAttribute("target");return \' href="\'+e(a.getAttribute("href"))+\'"\'+(t?\' target="\'+e(t)+\'" rel="noopener"\':"")}' +
    'function armar(){var m=document.getElementById("mas");if(!m||m.querySelector(".pt-grid"))return;var as=[].slice.call(m.children).filter(function(x){return x.tagName==="A"});if(!as.length)return;' +
    'var wa=null,ig=null,ts=[],ma=[];as.forEach(function(a){var h=a.getAttribute("href")||"";if(!wa&&/wa\\.me\\//.test(h))wa=a;else if(!ig&&/instagram\\.com/.test(h))ig=a;else if(/maps\\.google|google\\.com\\/maps|maps\\.app|goo\\.gl\\/maps/.test(h))ma.push(a);else ts.push(a)});' +
    'if(LOCAL)ma=[];' +
    'function tj(a,mapa){var b=a.querySelector("b"),s=a.querySelector("small"),sv=a.querySelector("svg"),t=b?b.textContent:a.textContent,st=s?s.textContent:"";if(mapa){t="Cómo llegar";st=st.split(",")[0]}' +
    'return \'<a class="row pt-t"\'+at(a)+\'><span class="ic">\'+(mapa?PIN:(sv?sv.outerHTML:FLE))+\'</span><span class="rt"><b>\'+e(t)+\'</b>\'+(st?\'<small>\'+e(st)+\'</small>\':"")+\'</span></a>\'}' +
    'var g=ts.map(function(a){return tj(a,0)}).concat(ma.map(function(a){return tj(a,1)})).join("");' +
    'var r=(wa?\'<a class="pt-b pt-wa"\'+at(wa)+\'>\'+WA+\'<span>WhatsApp</span></a>\':"")+(ig?\'<a class="pt-b pt-ig"\'+at(ig)+\'>\'+IG+\'<span>Instagram</span></a>\':"");' +
    'm.classList.add("pt-mas");m.innerHTML=(g?\'<div class="panel pt-grid">\'+g+\'</div>\':"")+(r?\'<div class="pt-redes\'+(wa&&ig?"":" pt-uno")+\'">\'+r+\'</div>\':"")}' +
    'armar();var m=document.getElementById("mas");if(m&&window.MutationObserver)new MutationObserver(armar).observe(m,{childList:true})})();<\/script>';
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/, js + '</body>');
}
