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

for (const t of idiomas) {
  const raiz = t.ruta ? '../'.repeat(t.ruta.split('/').filter(Boolean).length) : '';
  const hreflang = idiomas.map(o => `<link rel="alternate" hreflang="${o.lang}" href="${BASE}${o.ruta}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${BASE}">`;
  const lista = idiomas.map(o => o.lang === t.lang
      ? `<span class="idioma-actual">${esc(o.nombre_idioma)}</span>`
      : `<a href="${raiz}${o.ruta}" hreflang="${o.lang}" lang="${o.lang}">${esc(o.nombre_idioma)}</a>`).join('\n      ')
    + proximos.filter(p => !idiomas.some(o => o.lang === p.lang))
      .map(p => `\n      <span class="idioma-pronto" lang="${p.lang}">${esc(p.nombre)} <small>· ${esc(t.pie.pronto)}</small></span>`).join('');
  const html = render(plantilla, t, {
    '@url': BASE + t.ruta,
    '@base': BASE,
    '@raiz': raiz,
    '@inicio': raiz + t.ruta || './',
    '@hreflang': hreflang,
    '@logo': logo,
    '@idiomas': lista,
    '@demos': CONFIG.demos,
    '@version': version,
    '@saltar': esc(t.saltar || 'Ir al contenido'),
    '@tabs': t.demo.orden.map((k, i) => `<button type="button" role="tab" data-r="${k}" aria-selected="${i === 0}">${esc(t.demo[k].tab)}</button>`).join(''),
    '@d_inicial': esc(t.demo[t.demo.orden[0]].inicial),
    '@d_contacto': esc(t.demo[t.demo.orden[0]].contacto),
    '@d_hora': esc(t.demo[t.demo.orden[0]].hora),
    '@d_msjs': t.demo[t.demo.orden[0]].msjs.map(m => msjHtml(m, t)).join(''),
    '@d_chips': t.demo[t.demo.orden[0]].chips.map((ch, i) => `<button type="button" class="chip-p" data-i="${i}">${esc(ch[0])}</button>`).join(''),
    '@d_hoja': esc(t.demo[t.demo.orden[0]].hoja),
    '@d_tabla': tablaHtml(t.demo[t.demo.orden[0]]),
    '@demo_json': JSON.stringify(t.demo).replace(/</g, '\\u003c'),
    '@facu_foto': CONFIG.foto_facu ? `<img src="${raiz}${CONFIG.foto_facu}" alt="" width="96" height="96">` : 'FL',
    '@servicios': t.servicios.grupos.map((g, i) => `<details class="serv-grupo"><summary class="serv-lado"><span class="serv-n">${String(i + 1).padStart(2, '0')}</span><span class="serv-tit"><h3>${esc(g.t)}</h3><p class="serv-v">${esc(g.v)}</p></span><span class="serv-cant">${g.items.length}</span><span class="serv-flecha" aria-hidden="true"></span></summary><div class="serv-cuerpo"><ul class="serv-items">${g.items.map(it => `<li><h4>${esc(it[0])}</h4><p>${esc(it[1])}</p></li>`).join('')}</ul>${i === t.servicios.grupos.length - 1 && CONFIG.muestra_web ? `<a class="link-flecha" href="${CONFIG.muestra_web}">${esc(t.servicios.muestra)} →</a>` : ''}</div></details>`).join(''),
    '@email': esc(CONFIG.email || ''),
    '@config': JSON.stringify({ leadUrl: CONFIG.leadUrl || '', whatsapp: CONFIG.whatsapp || '', email: CONFIG.email || '' }),
  });
  const salida = path.join(DIR, t.ruta, 'index.html');
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  fs.writeFileSync(salida, html);
  console.log('✓', path.relative(DIR, salida), '(' + t.lang + ')');
}

// sitemap
fs.writeFileSync(path.join(DIR, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${idiomas.map(t => `  <url><loc>${BASE}${t.ruta}</loc>${idiomas.map(o => `<xhtml:link rel="alternate" hreflang="${o.lang}" href="${BASE}${o.ruta}"/>`).join('')}</url>`).join('\n')}
</urlset>
`);
console.log('✓ sitemap.xml');
