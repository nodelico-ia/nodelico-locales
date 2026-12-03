// Genera las páginas del sitio a partir de _plantilla.html + i18n/<idioma>.json
// Uso: node web/construir.js
// Para sumar un idioma: copiá i18n/es.json a i18n/pt.json, poné "lang":"pt", "ruta":"pt/" y traducí los textos.
const fs = require('fs'), path = require('path');
const DIR = __dirname;
const CONFIG = require('./config.json');
const BASE = CONFIG.base; // https://nodelico.com/
const base = fs.readFileSync(path.join(DIR, '_base.html'), 'utf8');
const frag = n => fs.readFileSync(path.join(DIR, '_paginas', n + '.html'), 'utf8');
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
function calcHtml(t, def, cta) {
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
      <a class="btn btn-chico" href="${cta}" id="calc-cta">${esc(c.cta)}</a>
    </form>
  </div>
</section>`;
}

const paginas = []; // para el sitemap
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
      '@base': BASE, '@raiz': rr, '@r': r, '@inicio': r || './', '@logo': logo, '@idiomas': listaIdiomas, '@demos': CONFIG.demos, '@version': version,
      '@saltar': esc(t.saltar || 'Ir al contenido'), '@email': esc(CONFIG.email || ''), '@nav': nav,
      '@facu_foto': CONFIG.foto_facu ? `<img src="${rr}${CONFIG.foto_facu}" alt="" width="96" height="96">` : 'FL',
      '@config': JSON.stringify({ leadUrl: CONFIG.leadUrl || '', whatsapp: CONFIG.whatsapp || '', email: CONFIG.email || '' }),
      '@url': BASE + ruta, '@hreflang': `<link rel="alternate" hreflang="${t.lang}" href="${BASE}${ruta}">`, '@demo_script': '',
    }, typeof extra === 'function' ? extra(r) : extra);
    if (esp['@demo_json']) esp['@demo_script'] = `<script type="application/json" id="d-datos">${esp['@demo_json']}</script>`;
    const cuerpoHtml = render(cuerpo, datos, esp);
    const html = render(base, datos, Object.assign(esp, { '@cuerpo': cuerpoHtml }));
    const sal = path.join(DIR, ruta, 'index.html');
    fs.mkdirSync(path.dirname(sal), { recursive: true });
    fs.writeFileSync(sal, html);
    paginas.push(BASE + ruta);
    console.log('✓', path.relative(DIR, sal));
  }

  // Inicio
  pagina(t.ruta, frag('inicio'), t, r => Object.assign(demoEspeciales(t, t.demo.orden), {
    '@titulo': esc(t.meta.titulo), '@desc': esc(t.meta.descripcion), '@hreflang': hreflang,
    '@rubros_cards': rubros.map((x, i) => `<li><a class="rubro-card" href="${r}${x.slug}/"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(x.tab)}</h3><p>${esc(x.card)}</p><span class="link-flecha">${esc(t.rubros_home.ver)} →</span></a></li>`).join(''),
    '@planes_res': ['n0', 'n1', 'n2', 'n3'].map(n => `<li${n === 'n2' ? ' class="res-reco"' : ''}><a href="${r}planes/"><span class="res-nivel">${esc(t.planes[n + '_nivel'])}</span><h3>${esc(t.planes[n + '_t'])}</h3><p>${esc(t.planes[n + '_d'])}</p><b class="res-precio">${esc(t.planes[n + '_p'])}<small> ${esc(t.planes.por_mes)}</small></b></a></li>`).join(''),
  }));
  // Subpáginas
  for (const k of SECCIONES) {
    const m = t.paginas[k];
    pagina(t.ruta + k + '/', frag(k), t, r => ({
      '@titulo': esc(m.titulo), '@desc': esc(m.desc),
      '@calc': calcHtml(t, t.calc.def, r + 'contacto/'),
      '@servicios': t.servicios.grupos.map((g, i) => `<details class="serv-grupo"${i === 0 ? ' open' : ''}><summary class="serv-lado"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><span class="serv-tit"><h3>${esc(g.t)}</h3><p class="serv-v">${esc(g.v)}</p></span><span class="serv-cant">${g.items.length}</span><span class="serv-flecha" aria-hidden="true"></span></summary><div class="serv-cuerpo"><ul class="serv-items">${g.items.map(it => `<li><h4>${esc(it[0])}</h4><p>${esc(it[1])}</p></li>`).join('')}</ul>${i === t.servicios.grupos.length - 1 && CONFIG.muestra_web ? `<a class="link-flecha" href="${CONFIG.muestra_web}">${esc(t.servicios.muestra)} →</a>` : ''}</div></details>`).join(''),
    }), k);
  }
  // Páginas por rubro: nodelico.com/<slug>/
  for (const x of rubros) {
    const demoUrl = LOCAL + '?l=' + x.demo_l;
    pagina(t.ruta + x.slug + '/', frag('rubro'), Object.assign({}, t, { p: x }), Object.assign(demoEspeciales(t, [x.chat]), {
      '@titulo': esc(x.titulo_meta), '@desc': esc(x.desc_meta),
      '@calc': calcHtml(t, x.calc, '#contacto'),
      '@demo_url': demoUrl,
      '@otras': x.otras.length ? `<p class="demo-otras">${esc(t.rubro_txt.demo_otras)} ${x.otras.map(o => `<a class="link-flecha" href="${LOCAL}?l=${o[0]}" target="_blank" rel="noopener">${esc(o[1])}</a>`).join(' ')}</p>` : '',
      '@rubro_opts': t.rubros_tira.lista.map(o => `<option${o === x.rubro_form ? ' selected' : ''}>${esc(o)}</option>`).join(''),
    }));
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
