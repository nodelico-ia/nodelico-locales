// Genera las páginas del sitio a partir de _plantilla.html + i18n/<idioma>.json
// Uso: node web/construir.js
// Para sumar un idioma: copiá i18n/es.json a i18n/pt.json, poné "lang":"pt", "ruta":"pt/" y traducí los textos.
const fs = require('fs'), path = require('path');
const DIR = __dirname;
const CONFIG = require('./config.json');
const BASE = CONFIG.base; // https://nodelico.com/
const plantilla = fs.readFileSync(path.join(DIR, '_plantilla.html'), 'utf8');
const logo = fs.readFileSync(path.join(DIR, 'marca/nodelico-logo.svg'), 'utf8')
  .replace(/fill="#202327"/g, 'fill="currentColor"').replace(/fill="#16A05A"/g, 'fill="#16A05A"')
  .replace('role="img" aria-label="Nodelico"', 'aria-hidden="true" focusable="false"');
const version = Date.now().toString(36);

// Demo del hero: el mismo HTML que arma sitio.js, para que la página se vea completa sin JS
function msjHtml(m, t) {
  if (m[0] === 'audio') return `<div class="msj in msj-audio"><span class="audio-play" aria-hidden="true"></span><span class="audio-onda" aria-hidden="true"></span><span class="mono">${esc(m[1])}</span><small>${esc(t.demo.escuchado)}: “${esc(m[2])}”</small></div>`;
  return `<p class="msj ${m[0]}">${esc(m[1])}</p>`;
}
function tablaHtml(e) {
  const fila = (f, cls) => `<div class="hf${cls}" role="row">${f.map((v, i) => `<span${i === 4 ? '' : ''}>${i === 4 ? `<i class="chip${cls ? ' chip-nuevo' : ''}">${esc(v)}</i>` : esc(v)}</span>`).join('')}</div>`;
  return `<div class="hf hf-cab" role="row">${e.cols.map(c => `<span role="columnheader">${esc(c)}</span>`).join('')}</div>` + fila(e.fila, '') + fila(e.nueva, ' hf-nueva');
}

const idiomas = fs.readdirSync(path.join(DIR, 'i18n')).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(DIR, 'i18n', f), 'utf8')))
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

const plantillaRubro = fs.readFileSync(path.join(DIR, '_rubro.html'), 'utf8');
const LOCAL = 'https://local.nodelico.com/';
const pesos = n => '$ ' + Math.round(n).toLocaleString('es-AR');

// Demo de chat (hero): misma estructura para la home (varios rubros) y para cada página de rubro (uno solo)
function demoEspeciales(t, orden) {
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

// Calculadora de rentabilidad (se calcula en sitio.js; acá va el HTML con los valores iniciales ya resueltos)
function calcHtml(t, def) {
  const c = t.calc, plan = c.planes.find(p => p[0] === def.plan) || c.planes[1];
  const ventas = def.consultas * def.perdidas / 100 * def.conv / 100, fact = ventas * def.ticket, gan = fact * def.margen / 100, neto = gan - plan[2];
  const rango = (id, txt, min, max, paso, val, suf) => `<label class="calc-campo" for="c-${id}"><span class="calc-et">${esc(txt)}</span><output class="mono" id="c-${id}-v">${val.toLocaleString('es-AR')}${suf}</output><input type="range" id="c-${id}" min="${min}" max="${max}" step="${paso}" value="${val}" data-suf="${suf}"></label>`;
  return `<section class="calc" id="calculadora">
  <div class="ancho calc-in">
    <div class="calc-txt">
      <p class="eyebrow">${esc(c.eyebrow)}</p>
      <h2>${esc(c.titulo)}</h2>
      <p class="texto">${esc(c.intro)}</p>
    </div>
    <form class="calc-caja" id="calc" onsubmit="return false" data-ok="${esc(c.ok)}" data-bajo="${esc(c.bajo)}">
      <div class="calc-campos">
        ${rango('consultas', c.consultas, 50, 3000, 50, def.consultas, '')}
        ${rango('perdidas', c.perdidas, 5, 50, 1, def.perdidas, '%')}
        <label class="calc-campo" for="c-ticket"><span class="calc-et">${esc(c.ticket)}</span><span class="calc-pesos"><span aria-hidden="true">$</span><input type="text" inputmode="numeric" id="c-ticket" value="${def.ticket.toLocaleString('es-AR')}" autocomplete="off"></span></label>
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
      <a class="btn btn-chico" href="#contacto" data-plan="Calculadora">${esc(c.cta)}</a>
    </form>
  </div>
</section>`;
}

const paginas = []; // para el sitemap
for (const t of idiomas) {
  const raiz = t.ruta ? '../'.repeat(t.ruta.split('/').filter(Boolean).length) : '';
  const hreflang = idiomas.map(o => `<link rel="alternate" hreflang="${o.lang}" href="${BASE}${o.ruta}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${BASE}">`;
  const listaIdiomas = r => idiomas.map(o => o.lang === t.lang
      ? `<span class="idioma-actual">${esc(o.nombre_idioma)}</span>`
      : `<a href="${r}${o.ruta}" hreflang="${o.lang}" lang="${o.lang}">${esc(o.nombre_idioma)}</a>`).join('\n      ')
    + proximos.filter(p => !idiomas.some(o => o.lang === p.lang))
      .map(p => `\n      <span class="idioma-pronto" lang="${p.lang}">${esc(p.nombre)} <small>· ${esc(t.pie.pronto)}</small></span>`).join('');
  const comunes = r => ({
    '@base': BASE, '@raiz': r, '@logo': logo, '@idiomas': listaIdiomas(r), '@demos': CONFIG.demos, '@version': version,
    '@saltar': esc(t.saltar || 'Ir al contenido'), '@email': esc(CONFIG.email || ''),
    '@facu_foto': CONFIG.foto_facu ? `<img src="${r}${CONFIG.foto_facu}" alt="" width="96" height="96">` : 'FL',
    '@config': JSON.stringify({ leadUrl: CONFIG.leadUrl || '', whatsapp: CONFIG.whatsapp || '', email: CONFIG.email || '' }),
  });
  const rubros = t.rubro_pags || [];
  const html = render(plantilla, t, Object.assign(comunes(raiz), demoEspeciales(t, t.demo.orden), {
    '@url': BASE + t.ruta,
    '@inicio': raiz + t.ruta || './',
    '@hreflang': hreflang,
    '@calc': calcHtml(t, t.calc.def),
    '@rubros_cards': rubros.map((r, i) => `<li><a class="rubro-card" href="${r.slug}/"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(r.tab)}</h3><p>${esc(r.card)}</p><span class="link-flecha">${esc(t.rubros_home.ver)} →</span></a></li>`).join(''),
    '@servicios': t.servicios.grupos.map((g, i) => `<details class="serv-grupo"><summary class="serv-lado"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><span class="serv-tit"><h3>${esc(g.t)}</h3><p class="serv-v">${esc(g.v)}</p></span><span class="serv-cant">${g.items.length}</span><span class="serv-flecha" aria-hidden="true"></span></summary><div class="serv-cuerpo"><ul class="serv-items">${g.items.map(it => `<li><h4>${esc(it[0])}</h4><p>${esc(it[1])}</p></li>`).join('')}</ul>${i === t.servicios.grupos.length - 1 && CONFIG.muestra_web ? `<a class="link-flecha" href="${CONFIG.muestra_web}">${esc(t.servicios.muestra)} →</a>` : ''}</div></details>`).join(''),
  }));
  const salida = path.join(DIR, t.ruta, 'index.html');
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  fs.writeFileSync(salida, html);
  paginas.push(BASE + t.ruta);
  console.log('✓', path.relative(DIR, salida), '(' + t.lang + ')');

  // Páginas por rubro: nodelico.com/<slug>/
  for (const r of rubros) {
    const ruta = t.ruta + r.slug + '/', rr = '../'.repeat(ruta.split('/').filter(Boolean).length);
    const demoUrl = LOCAL + '?l=' + r.demo_l;
    const h = render(plantillaRubro, Object.assign({}, t, { p: r }), Object.assign(comunes(rr), demoEspeciales(t, [r.chat]), {
      '@url': BASE + ruta,
      '@inicio': rr + t.ruta || './',
      '@hreflang': `<link rel="alternate" hreflang="${t.lang}" href="${BASE}${ruta}">`,
      '@calc': calcHtml(t, r.calc),
      '@demo_url': demoUrl,
      '@otras': r.otras.length ? `<p class="demo-otras">${esc(t.rubro_txt.demo_otras)} ${r.otras.map(o => `<a class="link-flecha" href="${LOCAL}?l=${o[0]}" target="_blank" rel="noopener">${esc(o[1])}</a>`).join(' ')}</p>` : '',
      '@rubro_opts': t.rubros_tira.lista.map(o => `<option${o === r.rubro_form ? ' selected' : ''}>${esc(o)}</option>`).join(''),
    }));
    const sal = path.join(DIR, ruta, 'index.html');
    fs.mkdirSync(path.dirname(sal), { recursive: true });
    fs.writeFileSync(sal, h);
    paginas.push(BASE + ruta);
    console.log('✓', path.relative(DIR, sal));
  }
}

// sitemap
fs.writeFileSync(path.join(DIR, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${idiomas.map(t => `  <url><loc>${BASE}${t.ruta}</loc>${idiomas.map(o => `<xhtml:link rel="alternate" hreflang="${o.lang}" href="${BASE}${o.ruta}"/>`).join('')}</url>`).join('\n')}
${paginas.filter(u => !idiomas.some(t => BASE + t.ruta === u)).map(u => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);
console.log('✓ sitemap.xml');
