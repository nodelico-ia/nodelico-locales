// Prueba de la vista previa de páginas de locales (cloudflare/worker.js → metaLocal). Uso: node pruebas/worker/meta.test.mjs
import fs from 'node:fs';
// El Worker solo exporta su objeto principal: tomamos el bloque de la vista previa del archivo.
const src = fs.readFileSync(new URL('../../cloudflare/worker.js', import.meta.url), 'utf8');
const metaLocal = new Function(src.slice(src.indexOf('const escAttr'), src.indexOf('async function inicioLocal')) + '; return metaLocal;')();
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('✗ ' + m); process.exit(1); } console.log('✓ ' + m); };
const fila = (b, s) => `<a class="row"><span class="rt"><b>${b}</b><small>${s}</small></span></a>`;
const resto = `<html><head><title>Cantina La Esquina</title></head><body><p>Restaurante</p><h1>Cantina La Esquina</h1><span>Hoy cerrado</span>${fila('Ver la carta', '18 platos')}${fila('Reservar o pedir por WhatsApp', 'Sofi')}${fila('Cómo llegar', 'Av. Siempreviva 742, Palermo')}${fila('¿Cómo estuvo?', 'Contanos')}</body></html>`;
const m = metaLocal(resto, 'https://la-esquina.nodelico.com/');
ok(m.includes('<title>Cantina La Esquina</title>'), 'título del local');
ok(m.includes('content="Restaurante en Av. Siempreviva 742, Palermo. Ver la carta · Reservar o pedir por WhatsApp."'), 'descripción con rubro, dirección y acciones');
ok(m.includes('property="og:url" content="https://la-esquina.nodelico.com/"'), 'og:url');
ok(!m.includes('og:image') && m.includes('twitter:card" content="summary"'), 'sin imagen no inventa una');
ok(!m.includes('noindex'), 'un local real se indexa');
const demo = metaLocal('<html><head><title>Burger "X" (demo)</title></head><body><img src="https://lh3.googleusercontent.com/a.jpg"></body></html>', 'https://burger-x.nodelico.com/');
ok(demo.includes('noindex'), 'una demo no se indexa');
ok(demo.includes('og:image" content="https://lh3.googleusercontent.com/a.jpg"'), 'usa la primera imagen');
ok(demo.includes('Burger &quot;X&quot; (demo)'), 'escapa comillas');
ok(metaLocal('<html><body>x</body></html>', 'u') === '', 'sin título no toca nada');
console.log(n + ' pruebas OK');
