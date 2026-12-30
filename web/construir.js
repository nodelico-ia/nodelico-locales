// Genera las páginas del sitio a partir de _plantilla.html + i18n/<idioma>.json
// Uso: node web/construir.js
// Para sumar un idioma: copiá i18n/es.json a i18n/pt.json, poné "lang":"pt", "ruta":"pt/" y traducí los textos.
const fs = require('fs'), path = require('path');
const DIR = __dirname;
const CONFIG = require('./config.json');
const BASE = CONFIG.base; // https://nodelico.com/
const base = fs.readFileSync(path.join(DIR, '_base.html'), 'utf8');
// config.json "bot": false = se vende sin el bot de WhatsApp: los textos de i18n/sin-bot/ pisan a los de i18n/ y los planes con bot
// quedan como "Próximamente". Para volver a venderlos: "bot": true y correr este script.
const BOT = CONFIG.bot !== false;
const PARTES = { demo: BOT ? '_demo_chat' : '_demo_web', demo_rubro: BOT ? '_demo_chat_rubro' : '_demo_web', planes: BOT ? '_planes_niveles' : '_planes_unico' };
const frag = n => fs.readFileSync(path.join(DIR, '_paginas', n + '.html'), 'utf8').replace(/\{\{>(\w+)\}\}\n?/g, (_, p) => frag(PARTES[p]));
const logo = fs.readFileSync(path.join(DIR, 'marca/nodelico-logo.svg'), 'utf8')
  .replace(/fill="#202327"/g, 'fill="currentColor"').replace(/fill="#16A05A"/g, 'fill="#16A05A"')
  .replace('role="img" aria-label="Nodelico"', 'aria-hidden="true" focusable="false"');
const version = Date.now().toString(36);
// --vista-previa: arma todo en web/_vista/ (no se sube) e incluye los casos sin publicar, para mostrárselos al comercio
const PREVIA = process.argv.includes('--vista-previa');
const SALIDA = PREVIA ? path.join(DIR, '_vista') : DIR;
// Casos de clientes: un .json por caso en _casos/ (ver _casos/LEEME.md). Los que empiezan con _ son ejemplos.
const CASOS = fs.readdirSync(path.join(DIR, '_casos')).filter(f => f.endsWith('.json'))
  .map(f => Object.assign({ archivo: f }, JSON.parse(fs.readFileSync(path.join(DIR, '_casos', f), 'utf8'))))
  .filter(c => c.publicado === true || PREVIA)
  .sort((a, b) => (a.orden || 99) - (b.orden || 99));
for (const c of CASOS) {
  if (!/^[a-z0-9-]+$/.test(c.slug || '')) throw new Error('Slug inválido en _casos/' + c.archivo);
  if (c.publicado && c.ficticio) throw new Error('Un caso ficticio no se puede publicar: _casos/' + c.archivo);
}

// Demo del hero: el mismo HTML que arma sitio.js, para que la página se vea completa sin JS
function msjHtml(m, t) {
  if (m[0] === 'audio') return `<div class="msj in msj-audio"><span class="audio-play" aria-hidden="true"></span><span class="audio-onda" aria-hidden="true"></span><span class="mono">${esc(m[1])}</span><small>${esc(t.demo.escuchado)}: “${esc(m[2])}”</small></div>`;
  return `<p class="msj ${m[0]}">${esc(m[1])}</p>`;
}
function tablaHtml(e) {
  const fila = (f, cls) => `<div class="hf${cls}" role="row">${f.map((v, i) => `<span${i === 4 ? '' : ''}>${i === 4 ? `<i class="chip${cls ? ' chip-nuevo' : ''}">${esc(v)}</i>` : esc(v)}</span>`).join('')}</div>`;
  return `<div class="hf hf-cab" role="row">${e.cols.map(c => `<span role="columnheader">${esc(c)}</span>`).join('')}</div>` + fila(e.fila, '') + fila(e.nueva, ' hf-nueva');
}

// Pisa los textos con los de i18n/sin-bot/<mismo archivo>. Los objetos se mezclan, las listas se reemplazan enteras y rubro_pags va por slug.
function pisar(a, b) {
  for (const k of Object.keys(b)) {
    if (k === 'rubro_pags' && Array.isArray(a[k])) {
      for (const s of Object.keys(b[k])) if (!a[k].some(x => x.slug === s)) throw new Error('sin-bot: no existe el rubro ' + s);
      a[k] = a[k].map(x => pisar(x, b[k][x.slug] || {}));
    } else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') pisar(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
function sinBot(t, archivo) {
  const f = path.join(DIR, 'i18n/sin-bot', archivo);
  if (BOT) return t;
  if (!fs.existsSync(f)) throw new Error('Falta i18n/sin-bot/' + archivo + ' (config.json tiene "bot": false)');
  return pisar(t, JSON.parse(fs.readFileSync(f, 'utf8')));
}

const idiomas = fs.readdirSync(path.join(DIR, 'i18n')).filter(f => f.endsWith('.json'))
  .map(f => sinBot(JSON.parse(fs.readFileSync(path.join(DIR, 'i18n', f), 'utf8')), f))
  .sort((a, b) => (a.ruta === '' ? -1 : b.ruta === '' ? 1 : a.lang.localeCompare(b.lang)));
const proximos = CONFIG.proximos_idiomas || [];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tomar = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

function render(txt, datos, especiales) {
  txt = txt.replace(/\{\{#each ([\w.]+)\}\}([\s\S]*?)\{\{\/each\}\}/g, (_, ruta, cuerpo) => {
    const lista = tomar(datos, ruta);
    if (!Array.isArray(lista)) throw new Error('No es lista: ' + ruta);
    return lista.map(item => cuerpo.replace(/\{\{\.(\d*)\}\}/g, (_, i) => esc(i === '' ? item : item[+i]))).join('');
  });
  return txt.replace(/\{\{(@?[\w.]+)\}\}/g, (_, clave) => {
    if (clave[0] === '@') { if (!(clave in especiales)) throw new Error('Falta especial ' + clave); return especiales[clave]; }
    const v = tomar(datos, clave);
    if (v === undefined) throw new Error('Falta el texto "' + clave + '" en ' + datos.lang + '.json');
    return esc(v);
  });
}

const LOCAL = 'https://local.nodelico.com/';
// Moneda de cada idioma/país: "moneda": {"simbolo": "USD", "codigo": "USD"} en el .json (sin el dato, pesos argentinos)
const monedaDe = t => Object.assign({ simbolo: '$', codigo: 'ARS' }, t.moneda || {});
const pesosDe = t => n => monedaDe(t).simbolo + ' ' + Math.round(n).toLocaleString('es-AR');

// Demo de chat (hero): misma estructura para la home (varios rubros) y para cada página de rubro (uno solo)
const DEMO_LOCAL = {}; // rubro del chat → local de demostración
function demoEspeciales(t, orden, rr) {
  if (!BOT) return demoWeb(t, orden, rr);
  const d0 = t.demo[orden[0]];
  const datos = Object.assign({}, t.demo, { orden });
  return {
    '@tabs': orden.length > 1 ? orden.map((k, i) => `<button type="button" role="tab" data-r="${k}" aria-selected="${i === 0}">${esc(t.demo[k].tab)}</button>`).join('') : '',
    '@d_inicial': esc(d0.inicial), '@d_contacto': esc(d0.contacto), '@d_hora': esc(d0.hora),
    '@d_msjs': d0.msjs.map(m => msjHtml(m, t)).join(''),
    '@d_chips': d0.chips.map((ch, i) => `<button type="button" class="chip-p" data-i="${i}">${esc(ch[0])}</button>`).join(''),
    '@d_hoja': esc(d0.hoja), '@d_tabla': tablaHtml(d0),
    '@demo_json': JSON.stringify(datos).replace(/</g, '\\u003c'),
  };
}

// Sin bot: el hero muestra la página real del local de demostración y lo que entra en el panel
function demoWeb(t, orden, rr) {
  (t.rubro_pags || []).forEach(x => { DEMO_LOCAL[x.chat] = x.demo_l; });
  const uno = k => ({ img: rr + 'marca/demos/' + k + '.webp', url: LOCAL + '?l=' + DEMO_LOCAL[k], contacto: t.demo[k].contacto, hora: t.demo[k].hora, hoja: t.demo[k].hoja, aviso: t.demo[k].aviso, tabla: tablaHtml(t.demo[k]) });
  const d0 = uno(orden[0]);
  return {
    '@tabs': orden.length > 1 ? orden.map((k, i) => `<button type="button" role="tab" data-r="${k}" aria-selected="${i === 0}">${esc(t.demo[k].tab)}</button>`).join('') : '',
    '@d_img': esc(d0.img), '@d_contacto': esc(d0.contacto), '@d_hora': esc(d0.hora), '@d_hoja': esc(d0.hoja), '@d_aviso': esc(d0.aviso), '@d_tabla': d0.tabla, '@demo_url': esc(d0.url),
    '@demo_json': orden.length > 1 ? JSON.stringify({ web: Object.fromEntries(orden.map(k => [k, uno(k)])) }).replace(/</g, '\\u003c') : '',
  };
}

// Calculadora de rentabilidad (se calcula en sitio.js; acá va el HTML con los valores iniciales ya resueltos)
function calcHtml(t, def, cta, h = 'h2', propios) {
  const pesos = pesosDe(t), mon = monedaDe(t);
  const c = Object.assign({}, t.calc, propios ? { planes: propios } : {}), plan = c.planes.find(p => p[0] === def.plan) || c.planes[1];
  const ventas = def.consultas * def.perdidas / 100 * def.conv / 100, fact = ventas * def.ticket, gan = fact * def.margen / 100, neto = gan - plan[2];
  const rango = (id, txt, min, max, paso, val, suf) => `<label class="calc-campo" for="c-${id}"><span class="calc-et">${esc(txt)}</span><output class="mono" id="c-${id}-v">${val.toLocaleString('es-AR')}${suf}</output><input type="range" id="c-${id}" min="${min}" max="${max}" step="${paso}" value="${val}" data-suf="${suf}"></label>`;
  return `<section class="calc" id="calculadora">
  <div class="ancho calc-in">
    <div class="calc-txt">
      <p class="eyebrow">${esc(c.eyebrow)}</p>
      <${h}>${esc(c.titulo)}</${h}>
      <p class="texto">${esc(c.intro)}</p>
    </div>
    <form class="calc-caja" id="calc" onsubmit="return false" data-ok="${esc(c.ok)}" data-bajo="${esc(c.bajo)}" data-moneda="${esc(mon.simbolo)}">
      <div class="calc-campos">
        ${rango('consultas', c.consultas, 50, 3000, 50, def.consultas, '')}
        ${rango('perdidas', c.perdidas, 5, 50, 1, def.perdidas, '%')}
        <label class="calc-campo" for="c-ticket"><span class="calc-et">${esc(c.ticket)}</span><span class="calc-pesos"><span aria-hidden="true">${esc(mon.simbolo)}</span><input type="text" inputmode="numeric" id="c-ticket" value="${def.ticket.toLocaleString('es-AR')}" autocomplete="off"></span></label>
        ${rango('conv', c.conv, 5, 80, 1, def.conv, '%')}
        ${rango('margen', c.margen, 10, 90, 1, def.margen, '%')}
        <label class="calc-campo" for="c-plan"><span class="calc-et">${esc(c.plan)}</span><select id="c-plan">${c.planes.map(p => `<option value="${p[2]}"${p === plan ? ' selected' : ''}>${esc(p[1])} · ${pesos(p[2])}</option>`).join('')}</select></label>
      </div>
      <dl class="calc-res" aria-live="polite">
        <div><dt>${esc(c.r_ventas)}</dt><dd class="mono" id="r-ventas">${ventas.toLocaleString('es-AR', { maximumFractionDigits: 1 })}</dd></div>
        <div><dt>${esc(c.r_fact)}</dt><dd class="mono" id="r-fact">${pesos(fact)}</dd></div>
        <div><dt>${esc(c.r_margen)}</dt><dd class="mono" id="r-gan">${pesos(gan)}</dd></div>
        <div><dt>${esc(c.r_abono)}</dt><dd class="mono" id="r-abono">− ${pesos(plan[2])}</dd></div>
        <div class="calc-neto"><dt>${esc(c.r_neto)}</dt><dd class="mono" id="r-neto">${neto < 0 ? '− ' : ''}${pesos(Math.abs(neto))}</dd></div>
      </dl>
      <p class="calc-veredicto${neto < 0 ? ' bajo' : ''}" id="r-ver">${esc(neto < 0 ? c.bajo : c.ok)}</p>
      <p class="calc-nota">${esc(c.nota)}</p>
      <a class="btn btn-chico" href="${cta}" id="calc-cta">${esc(c.cta)}</a>
    </form>
  </div>
</section>`;
}

// Planes propios de un rubro (hoy, alquileres: por cantidad de contratos). Misma tarjeta que /planes.
function planesRubroHtml(t, pp) {
  if (!pp) return '';
  const card = (x, i) => `<article class="plan${x.reco ? ' plan-reco' : ''}">
        <p class="plan-nivel">${esc(x.limite)}${x.reco ? ` <span class="sello">${esc(t.planes.reco)}</span>` : ''}</p>
        <h3>${esc(x.t)}</h3>
        <p class="plan-d">${esc(x.d)}</p>
        <p class="plan-precio"><b>${esc(x.p)}</b> <span>${esc(t.planes.por_mes)}</span></p>
        <p class="plan-mas">${esc(i ? t.planes.incluye_anterior : '')}</p>
        <div class="plan-lista"><ul>${x.i.map(it => `<li>${esc(it)}</li>`).join('')}</ul></div>
        <div class="plan-pie"><span class="plan-sin">${esc(t.planes.sin_instalacion)}</span><a class="btn btn-chico${x.reco ? '' : ' btn-linea'}" href="#contacto" data-plan="${esc(x.t)}">${esc(t.planes.cta)}</a></div>
      </article>`;
  return `<section class="planes planes-pag" id="planes-rubro">
  <div class="ancho">
    <div class="sec-cab"><div><p class="eyebrow">${esc(pp.eyebrow)}</p><h2>${esc(pp.titulo)}</h2><p class="texto">${esc(pp.bajada)}</p></div></div>
    <div class="escalera">${pp.lista.map(card).join('')}</div>
    <p class="extras"><b>${esc(pp.extra)}</b> ${esc(pp.nota)}</p>
  </div>
</section>`;
}

// Tabla comparativa de planes (página /planes). Valores "si"/"no" van con ícono; el resto, texto.
const ICO_SI = '<svg class="cmp-si" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".12"/><path d="M6 10.2l2.6 2.6L14 7.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function tablaPlanesHtml(t, r) {
  const c = t.comparar_planes, ns = ['n0', 'n1', 'n2', 'n3'];
  const celda = (v, i) => {
    const cls = i === 2 ? ' class="cmp-reco"' : '';
    if (v === 'si') return `<td${cls}>${ICO_SI}<span class="oculto">${esc(c.si)}</span></td>`;
    if (v === 'no') return `<td${cls}><span class="cmp-no" aria-hidden="true"></span><span class="oculto">${esc(c.no)}</span></td>`;
    return `<td${cls}><span class="cmp-txt">${esc(v)}</span></td>`;
  };
  const cab = ns.map((n, i) => `<th scope="col"${i === 2 ? ' class="cmp-reco"' : ''}><span class="cmp-plan">${esc(t.planes[n + '_t'])}</span><span class="cmp-corto" aria-hidden="true">${esc(c.cortos[i])}</span><b class="cmp-precio solo-gastro">${esc(t.planes.lista[n + '_p'])}</b><b class="cmp-precio solo-otro">${esc(t.planes[n + '_p'])}</b></th>`).join('');
  const grupos = c.grupos.map(g => `<tbody${g.salon ? ' class="solo-gastro"' : ''}><tr class="cmp-grupo"><th scope="colgroup" colspan="5">${esc(g.t)}</th></tr>${g.filas.map(f => `<tr><th scope="row">${esc(f[0])}</th>${f.length === 2 ? `<td colspan="4" class="cmp-todos"><span class="cmp-txt">${esc(f[1])}</span></td>` : f.slice(1).map(celda).join('')}</tr>`).join('')}</tbody>`).join('');
  const pie = `<tfoot><tr><th scope="row"><span class="cmp-pie-t">${esc(c.alta_t)} ${esc(c.alta)} · ${esc(t.planes.por_mes)}</span></th>${ns.map((n, i) => `<td${i === 2 ? ' class="cmp-reco"' : ''}><a class="btn btn-chico${i === 2 ? '' : ' btn-linea'}" href="${r}contacto/?plan=${encodeURIComponent(t.planes[n + '_nivel'])}" aria-label="${esc(t.planes.cta)}: ${esc(t.planes[n + '_t'])}">${esc(t.planes.cta)}</a></td>`).join('')}</tr></tfoot>`;
  return `<div class="cmp" id="comparar">
      <div class="cmp-cab"><p class="eyebrow">${esc(c.eyebrow)}</p><h2>${esc(c.titulo)}</h2><p class="texto">${esc(c.intro)}</p></div>
      <table class="cmp-tabla">
        <caption class="oculto">${esc(c.titulo)}</caption>
        <colgroup><col class="cmp-c0"><col><col><col><col></colgroup>
        <thead><tr><th scope="col" class="cmp-col"><span>${esc(c.col)}</span><small>${esc(c.precio_t)}</small></th>${cab}</tr></thead>
        ${grupos}
        ${pie}
      </table>
    </div>`;
}

// Datos estructurados (schema.org) para Google: planes con precio y servicio por rubro
const ld = o => `<script type="application/ld+json">${JSON.stringify(Object.assign({ '@context': 'https://schema.org' }, o)).replace(/</g, '\\u003c')}</script>`;
const ORG = { '@type': 'Organization', name: 'Nodelico', url: BASE };
const precioNum = p => String(p).replace(/\D/g, '');
function ldPlanes(t, url) {
  return ld({ '@type': 'Service', name: t.paginas.planes.titulo.split(' · ')[0] + ' · Nodelico', serviceType: BOT ? 'Asistente de WhatsApp con IA para comercios' : 'Turnos, reservas y pedidos online para comercios', provider: ORG, areaServed: { '@type': 'Country', name: 'Argentina' }, url,
    offers: [['', t.planes], [' · ' + t.planes.lista.gastro, t.planes.lista]].flatMap(([suf, pr]) => (BOT ? ['n0', 'n1', 'n2', 'n3'] : ['n0']).map(n => ({ '@type': 'Offer', name: (n === 'n0' ? t.planes.n0_nivel : t.planes[n + '_nivel'] + ' · ' + t.planes[n + '_t']) + suf, description: t.planes[n + '_d'], price: precioNum(pr[n + '_p']), priceCurrency: monedaDe(t).codigo, url,
      priceSpecification: { '@type': 'UnitPriceSpecification', price: precioNum(pr[n + '_p']), priceCurrency: monedaDe(t).codigo, unitCode: 'MON', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } } }))) });
}
// Lista de precios de un rubro: gastronomía con salón (x.lista = 'gastro') o la general
const listaDe = (t, x) => x.lista === 'gastro' ? t.planes.lista : t.planes;
function ldRubro(t, x, url) {
  return ld({ '@type': 'Service', name: x.titulo_meta.split(' · ')[0], description: x.desc_meta, serviceType: BOT ? 'Asistente de WhatsApp con IA' : 'Turnos, reservas y pedidos online', provider: ORG, areaServed: { '@type': 'Country', name: 'Argentina' }, url,
    offers: x.planes_propios
      ? { '@type': 'AggregateOffer', lowPrice: precioNum(x.planes_propios.lista[0].p), highPrice: precioNum(x.planes_propios.lista.slice(-1)[0].p), priceCurrency: monedaDe(t).codigo, offerCount: x.planes_propios.lista.length, url: url + '#planes-rubro' }
      : { '@type': 'AggregateOffer', lowPrice: precioNum(listaDe(t, x).n0_p), highPrice: precioNum(listaDe(t, x)[BOT ? 'n3_p' : 'n0_p']), priceCurrency: monedaDe(t).codigo, offerCount: BOT ? 4 : 1, url: BASE + t.ruta + 'planes/?lista=' + (x.lista || 'otro') } })
    + ld({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Nodelico', item: BASE + t.ruta }, { '@type': 'ListItem', position: 2, name: x.tab, item: url }] });
}

// Formas directas de contacto (agenda y WhatsApp); solo las que estén configuradas en config.json
const ICO_AGENDA = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 15l2 2 4-4"/></svg>';
const ICO_WA = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.24-.64.8-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>';
function waLink(texto) { return 'https://wa.me/' + String(CONFIG.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent(texto); }
function viasHtml(t) {
  const v = t.vias, items = [];
  if (CONFIG.agenda) items.push(`<a class="via via-agenda" href="${esc(CONFIG.agenda)}" target="_blank" rel="noopener" data-medir="agenda"><span class="via-ico">${ICO_AGENDA}</span><span class="via-txt"><b>${esc(v.agenda_t)}</b><small>${esc(v.agenda_d)}</small></span><span class="via-flecha" aria-hidden="true">→</span></a>`);
  if (CONFIG.whatsapp) items.push(`<a class="via" href="${esc(waLink(v.wa_msj))}" target="_blank" rel="noopener" data-medir="whatsapp"><span class="via-ico">${ICO_WA}</span><span class="via-txt"><b>${esc(v.wa_t)}</b><small>${esc(v.wa_d)}</small></span><span class="via-flecha" aria-hidden="true">→</span></a>`);
  if (!items.length) return '';
  return `<div class="vias"><p class="vias-tit">${esc(v.titulo)}</p>${items.join('')}<p class="vias-o">${esc(v.form_o)}</p></div>`;
}
function flotanteHtml(t, ruta) {
  if (!CONFIG.whatsapp) return '';
  const f = t.flotante, pag = ruta.replace(t.ruta, '').replace(/\/$/, '');
  const msj = f.msj + (pag ? ' (' + 'nodelico.com/' + pag + ')' : '');
  return `<a class="wa-flot" href="${esc(waLink(msj))}" target="_blank" rel="noopener" data-medir="whatsapp_flotante" aria-label="${esc(f.aria)}">${ICO_WA}<span>${esc(f.texto)}</span></a>`;
}

function casoCard(c, r, tc) {
  const m = (c.metricas || [])[0];
  return `<li><a class="caso-card" href="${r}casos/${c.slug}/"><span class="caso-card-rubro">${esc(c.rubro)} · ${esc(c.barrio)}</span><h3>${esc(c.local)}</h3>${m ? `<p class="caso-card-met"><b class="mono">${esc(m[0])}</b> ${esc(m[1])}</p>` : ''}<p>${esc(c.titular)}</p><span class="link-flecha">${esc(tc.ver)} →</span></a></li>`;
}

const paginas = []; // para el sitemap
const HOY = new Date().toISOString().slice(0, 10);
// Secciones del sitio: la home corta y una subpágina por tema
const SECCIONES = ['servicios', 'planes', 'calculadora', 'contacto'];
for (const t of idiomas) {
  const hreflang = idiomas.map(o => `<link rel="alternate" hreflang="${o.lang}" href="${BASE}${o.ruta}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${BASE}">`;
  const rubros = t.rubro_pags || [];
  // Arma una página: ruta relativa a la raíz del sitio, fragmento y datos propios
  function pagina(ruta, cuerpo, datos, extra, actual) {
    const rr = '../'.repeat(ruta.split('/').filter(Boolean).length), r = rr + t.ruta;
    const listaIdiomas = idiomas.map(o => o.lang === t.lang
        ? `<span class="idioma-actual">${esc(o.nombre_idioma)}</span>`
        : `<a href="${rr}${o.ruta}" hreflang="${o.lang}" lang="${o.lang}">${esc(o.nombre_idioma)}</a>`).join('\n      ')
      + proximos.filter(p => !idiomas.some(o => o.lang === p.lang))
        .map(p => `\n      <span class="idioma-pronto" lang="${p.lang}">${esc(p.nombre)} <small>· ${esc(t.pie.pronto)}</small></span>`).join('');
    const nav = [['rubros', (r || './') + '#rubros'], ['servicios', r + 'servicios/'], ['planes', r + 'planes/'], ['calculadora', r + 'calculadora/'], ['preguntas', r + 'planes/#preguntas']]
      .map(([k, h]) => `<a href="${h}"${k === actual ? ' aria-current="page"' : ''}>${esc(t.nav[k])}</a>`).join('');
    const esp = Object.assign({
      '@base': BASE, '@raiz': rr, '@r': r, '@inicio': r || './', '@logo': logo, '@idiomas': (idiomas.length > 1 || proximos.length) ? `<div>\n      <h4>${esc(t.pie.idioma)}</h4>\n      ${listaIdiomas}\n    </div>` : '', '@demos': CONFIG.demos, '@version': version,
      '@saltar': esc(t.saltar || 'Ir al contenido'), '@email': esc(CONFIG.email || ''), '@nav': nav,
      '@facu_foto': CONFIG.foto_facu ? `<img src="${rr}${CONFIG.foto_facu}" alt="" width="96" height="96">` : 'FL',
      '@config': JSON.stringify({ leadUrl: CONFIG.leadUrl || '', whatsapp: CONFIG.whatsapp || '', email: CONFIG.email || '', medir: CONFIG.medir && CONFIG.leadUrl ? CONFIG.leadUrl : '' }),
      '@vias': viasHtml(t), '@flotante': actual === 'contacto' ? '' : flotanteHtml(t, ruta),
      '@url': BASE + ruta, '@jsonld': '', '@hreflang': `<link rel="alternate" hreflang="${t.lang}" href="${BASE}${ruta}">`, '@demo_script': '',
    }, typeof extra === 'function' ? extra(r) : extra);
    if (esp['@demo_json']) esp['@demo_script'] = `<script type="application/json" id="d-datos">${esp['@demo_json']}</script>`;
    const cuerpoHtml = render(cuerpo, datos, esp);
    const html = render(base, datos, Object.assign(esp, { '@cuerpo': cuerpoHtml }));
    const sal = path.join(SALIDA, ruta, 'index.html');
    fs.mkdirSync(path.dirname(sal), { recursive: true });
    fs.writeFileSync(sal, html);
    paginas.push(BASE + ruta);
    console.log('✓', path.relative(DIR, sal));
  }

  // Inicio
  pagina(t.ruta, frag('inicio'), t, r => Object.assign(demoEspeciales(t, t.demo.orden, '../'.repeat(t.ruta.split('/').filter(Boolean).length)), {
    '@titulo': esc(t.meta.titulo), '@desc': esc(t.meta.descripcion), '@hreflang': hreflang,
    '@rubros_cards': rubros.map((x, i) => `<li><a class="rubro-card" href="${r}${x.slug}/"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(x.tab)}</h3><p>${esc(x.card)}</p><span class="link-flecha">${esc(t.rubros_home.ver)} →</span></a></li>`).join(''),
    '@res_clase': BOT ? '' : ' res-sin-bot',
    '@planes_res': ['n0', 'n1', 'n2', 'n3'].map(n => !BOT && n !== 'n0' ? `<li class="res-pronto"><a href="${r}planes/#con-bot"><span class="res-nivel">${esc(t.planes.pronto)}</span><h3>${esc(t.planes[n + '_t'])}</h3><p>${esc(t.planes[n + '_d'])}</p></a></li>` : `<li${n === (BOT ? 'n2' : 'n0') ? ' class="res-reco"' : ''}><a href="${r}planes/"><span class="res-nivel">${esc(t.planes[n + '_nivel'])}</span><h3>${esc(t.planes[n + '_t'])}</h3><p>${esc(t.planes[n + '_d'])}</p><b class="res-precio">${esc(t.planes[n + '_p'])}<small> ${esc(t.planes.por_mes)}</small></b><small class="res-gastro">${esc(t.planes.lista.desde_gastro)}: ${esc(t.planes.lista[n + '_p'])}</small></a></li>`).join(''),
  }));
  // Subpáginas
  for (const k of SECCIONES) {
    const m = t.paginas[k];
    pagina(t.ruta + k + '/', frag(k), t, r => ({
      '@titulo': esc(m.titulo), '@desc': esc(m.desc),
      '@calc': calcHtml(t, t.calc.def, r + 'contacto/', k === 'calculadora' ? 'h1' : 'h2'),
      '@planes_todo': (t.planes.todo || []).map(g => `<div class="unico-g${g.salon ? ' solo-gastro' : g.otro ? ' solo-otro' : ''}"><h3>${esc(g.t)}</h3><ul>${g.filas.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>`).join(''),
      '@tabla_planes': k === 'planes' && BOT ? tablaPlanesHtml(t, r) : '',
      '@jsonld': k === 'planes' ? ldPlanes(t, BASE + t.ruta + k + '/') : '',
      '@servicios': t.servicios.grupos.map((g, i) => `<details class="serv-grupo"${i === 0 ? ' open' : ''}><summary class="serv-lado"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><span class="serv-tit"><h3>${esc(g.t)}</h3><p class="serv-v">${esc(g.v)}</p></span><span class="serv-cant">${g.items.length}</span><span class="serv-flecha" aria-hidden="true"></span></summary><div class="serv-cuerpo"><ul class="serv-items">${g.items.map(it => `<li><h4>${esc(it[0])}</h4><p>${esc(it[1])}</p></li>`).join('')}</ul>${(t.servicios.grupos.some(x => x.muestra) ? g.muestra : i === t.servicios.grupos.length - 1) && CONFIG.muestra_web ? `<a class="link-flecha" href="${CONFIG.muestra_web}">${esc(t.servicios.muestra)} →</a>` : ''}</div></details>`).join(''),
    }), k);
  }
  // Casos de clientes: nodelico.com/casos/ y nodelico.com/casos/<slug>/
  const tc = t.casos, cs = CASOS;
  pagina(t.ruta + 'casos/', frag('casos'), t, r => ({
    '@titulo': esc(t.paginas.casos.titulo), '@desc': esc(t.paginas.casos.desc),
    '@casos_h1': esc(cs.length ? tc.h1 : tc.h1_vacio), '@casos_bajada': esc(cs.length ? tc.bajada : tc.bajada_vacio),
    '@fund_plan': encodeURIComponent(tc.fund_plan),
    '@casos_lista': cs.length ? `<section class="casos-lista"><div class="ancho"><ul class="casos-grilla">${cs.map(c => casoCard(c, r, tc)).join('')}</ul></div></section>` : '',
  }), 'casos');
  for (const c of cs) {
    const otros = cs.filter(o => o !== c).slice(0, 3);
    pagina(t.ruta + 'casos/' + c.slug + '/', frag('caso'), Object.assign({}, t, { c }), r => ({
      '@titulo': esc(c.local + ' · ' + t.pie.casos + ' · Nodelico'), '@desc': esc(c.resumen),
      '@vista_previa': c.publicado ? '' : `<p class="previa">${esc(tc.vista_previa)}</p>`,
      '@caso_foto': c.foto ? `<img src="${r}${esc(c.foto)}" alt="" width="56" height="56">` : '',
      '@caso_logo': c.logo ? `<img class="caso-logo" src="${r}${esc(c.logo)}" alt="${esc(c.local)}" height="56">` : `<p class="caso-logo-txt">${esc(c.local)}</p>`,
      '@caso_link': c.url ? `<a class="link-flecha" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url_texto || tc.visitar)} ↗</a>` : '',
      '@caso_otros': otros.length ? `<section class="casos-lista casos-otros"><div class="ancho"><h2>${esc(tc.otros)}</h2><ul class="casos-grilla">${otros.map(o => casoCard(o, r, tc)).join('')}</ul></div></section>` : '',
    }), 'casos');
  }

  // Páginas por rubro: nodelico.com/<slug>/
  for (const x of rubros) {
    const demoUrl = LOCAL + '?l=' + x.demo_l;
    pagina(t.ruta + x.slug + '/', frag('rubro'), Object.assign({}, t, { p: x }), Object.assign(demoEspeciales(t, [x.chat], '../'.repeat((t.ruta + x.slug + '/').split('/').filter(Boolean).length)), {
      '@titulo': esc(x.titulo_meta), '@desc': esc(x.desc_meta),
      '@jsonld': ldRubro(t, x, BASE + t.ruta + x.slug + '/'),
      '@calc': calcHtml(t, x.calc, '#contacto', 'h2', (x.planes_propios && x.planes_propios.planes_calc) || x.planes_calc),
      '@planes_rubro': planesRubroHtml(t, x.planes_propios),
      '@plan_link': x.planes_propios ? '#planes-rubro' : '../'.repeat((t.ruta + x.slug + '/').split('/').filter(Boolean).length) + t.ruta + 'planes/?lista=' + (x.lista || 'otro') + '#planes',
      '@demo_url': demoUrl,
      '@otras': x.otras.length ? `<p class="demo-otras">${esc(t.rubro_txt.demo_otras)} ${x.otras.map(o => `<a class="link-flecha" href="${LOCAL}?l=${o[0]}" target="_blank" rel="noopener">${esc(o[1])}</a>`).join(' ')}</p>` : '',
      '@rubro_opts': t.rubros_tira.lista.map(o => `<option${o === x.rubro_form ? ' selected' : ''}>${esc(o)}</option>`).join(''),
    }));
  }
}

// Vista previa: copia estilos, script y marca para que web/_vista/ se vea igual que el sitio
if (PREVIA) {
  for (const f of ['sitio.css', 'sitio.js', 'marca', 'casos/img']) {
    if (fs.existsSync(path.join(DIR, f))) fs.cpSync(path.join(DIR, f), path.join(SALIDA, f), { recursive: true });
  }
  console.log('Vista previa lista en web/_vista/ (no se sube a GitHub).');
  process.exit(0);
}

// sitemap
fs.writeFileSync(path.join(DIR, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${idiomas.map(t => `  <url><loc>${BASE}${t.ruta}</loc><lastmod>${HOY}</lastmod>${idiomas.map(o => `<xhtml:link rel="alternate" hreflang="${o.lang}" href="${BASE}${o.ruta}"/>`).join('')}</url>`).join('\n')}
${paginas.filter(u => !idiomas.some(t => BASE + t.ruta === u)).map(u => `  <url><loc>${u}</loc><lastmod>${HOY}</lastmod></url>`).join('\n')}
</urlset>
`);
console.log('✓ sitemap.xml');
