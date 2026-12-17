// Prueba del manifest por local (cloudflare/worker.js → manifestLocal). Uso: node pruebas/worker/manifest.test.mjs
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../../cloudflare/worker.js', import.meta.url), 'utf8');
const pre = src.slice(src.indexOf('const CLAVES'), src.indexOf('const DIEZ_MIN')) + src.slice(src.indexOf('const CORS'), src.indexOf('\n', src.indexOf('const CORS')))
  + src.slice(src.indexOf('function canon'), src.indexOf('\n}\n', src.indexOf('function canon')) + 3);
const manifestLocal = new Function(pre + src.slice(src.indexOf('const escAttr'), src.indexOf('async function inicioLocal')) + '; return manifestLocal;')();
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('✗ ' + m); process.exit(1); } console.log('✓ ' + m); };
const kv = { 'p:l=tijera-zurda': '<html><head><title>Tijera Zurda</title></head><body></body></html>', 'p:l=gualtieri-barber': '<title>Gualtieri Barber Club (demo)</title>' };
const env = { PAGINAS: { get: async k => kv[k] || null } };
const pedir = async (url, host) => { const r = await manifestLocal(new URL(url), env, host); return { s: r.status, j: r.status === 200 ? JSON.parse(await r.text()) : null, h: r.headers }; };
let r = await pedir('https://rapido.nodelico.com/_n/manifest?l=tijera-zurda&o=https%3A%2F%2Flocal.nodelico.com', 'rapido.nodelico.com');
ok(r.s === 200 && r.j.name === 'Tijera Zurda · Panel' && r.j.short_name === 'Tijera Zurda', 'nombre del local desde la copia guardada');
ok(r.j.start_url === 'https://local.nodelico.com/panel.html?l=tijera-zurda' && r.j.id === r.j.start_url && r.j.scope === 'https://local.nodelico.com/', 'desde local.nodelico.com abre el panel de ese local (app propia)');
ok(r.h.get('access-control-allow-origin') === '*' && /manifest\+json/.test(r.h.get('content-type')), 'CORS y tipo');
ok(r.j.icons.length === 4 && r.j.icons.every(i => i.src.startsWith('https://local.nodelico.com/icono-panel-')), 'íconos absolutos');
r = await pedir('https://gualtieri-barber.nodelico.com/_n/manifest', 'gualtieri-barber.nodelico.com');
ok(r.s === 200 && r.j.start_url === 'https://gualtieri-barber.nodelico.com/panel.html' && r.j.name === 'Gualtieri Barber Club · Panel', 'en el subdominio: slug del subdominio y sin "(demo)"');
ok(r.j.short_name === 'Gualtieri', 'nombre corto con palabras enteras: ' + r.j.short_name);
r = await pedir('https://rapido.nodelico.com/_n/manifest?l=casa-nueva', 'rapido.nodelico.com');
ok(r.s === 200 && r.j.name === 'Casa Nueva · Panel', 'sin copia guardada usa el slug');
r = await pedir('https://rapido.nodelico.com/_n/manifest?l=x&o=https%3A%2F%2Fmalo.com', 'rapido.nodelico.com');
ok(r.s === 400, 'slug inválido o de otro sitio: no');
r = await pedir('https://rapido.nodelico.com/_n/manifest?l=tijera-zurda&o=https%3A%2F%2Fmalo.com', 'rapido.nodelico.com');
ok(r.s === 400, 'origen ajeno: no');
console.log(n + ' pruebas OK');
