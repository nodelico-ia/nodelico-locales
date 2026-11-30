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
