// Prueba de /_n/panel del Worker (copia rápida del panel en KV). Uso: node pruebas/velocidad/panel_worker.test.mjs
import worker from '../../cloudflare/worker.js';
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('✗ ' + m); process.exit(1); } console.log('✓ ' + m); };
const KV = new Map(); let escrituras = 0, pedidosGoogle = 0;
const env = { PAGINAS: {
  async getWithMetadata(k) { const v = KV.get(k); return v ? { value: v.v, metadata: v.m } : { value: null, metadata: null }; },
  async put(k, v, o) { escrituras++; KV.set(k, { v, m: o && o.metadata }); },
  async delete(k) { KV.delete(k); }, async get(k) { const v = KV.get(k); return v ? v.v : null; },
  async list() { return { keys: [...KV.keys()].map(name => ({ name })), list_complete: true }; } } };
const marcas = new Set();
globalThis.caches = { default: { async match(r) { return marcas.has(r.url) ? new Response('1') : undefined; }, async put(r) { marcas.add(r.url); } } };
let HTML = (k) => '<html><body><script>var D={k:"' + k + '"}</script>' + 'x'.repeat(6000) + '</body></html>';
globalThis.fetch = async (u) => {
  pedidosGoogle++;
  const q = new URL(u).searchParams, k = q.get('k');
  const html = k === 'BUENO1' ? HTML(k) : '<p>Ingresá el código del panel</p>';
  return new Response(JSON.stringify({ html }), { headers: { 'content-type': 'application/json' } });
};
const pend = []; const ctx = { waitUntil: p => pend.push(p) };
const pedir = async (qs) => { const r = await worker.fetch(new Request('https://rapido.nodelico.com/_n/panel?' + qs), env, ctx); await Promise.all(pend.splice(0)); return { r, o: await r.json() }; };

let x = await pedir('l=pizzeria&k=BUENO1&vista=salon');
ok(x.o.html.includes('BUENO1') && x.r.headers.get('x-nodelico-cache') === 'nueva', 'primera vez: lo trae de Google y lo devuelve');
ok(escrituras === 1 && [...KV.keys()][0].startsWith('k:') && ![...KV.keys()][0].includes('BUENO1'), 'queda guardado con una huella (el código no queda a la vista)');
const g = pedidosGoogle;
x = await pedir('l=pizzeria&k=BUENO1');
ok(x.r.headers.get('x-nodelico-cache') === 'si' && pedidosGoogle === g, 'segunda vez: sale de la copia sin esperar a Google (vista salon por defecto)');
x = await pedir('l=pizzeria&k=INVENTADO&vista=salon');
ok(x.o.html.includes('Ingresá') && escrituras === 1, 'un código inventado no se guarda en KV');
x = await pedir('l=pizzeria&k=BUENO1&vista=qr');
ok(x.o.error === 'parametros', 'otras vistas (QR) no pasan por la copia');
x = await pedir('l=pizzeria&k=BUENO1&vista=salon&m=3');
ok(x.o.error === 'parametros', 'parámetros extra no pasan por la copia');
// Cambia el panel (deploy nuevo): al pasar 10 minutos se refresca solo.
HTML = (k) => '<html><body><script>var D={k:"' + k + '"}</script>NUEVO' + 'x'.repeat(6000) + '</body></html>';
marcas.clear();
x = await pedir('l=pizzeria&k=BUENO1&vista=salon');
ok(!x.o.html.includes('NUEVO') && escrituras === 2, 'devuelve la copia al instante y la actualiza por detrás');
x = await pedir('l=pizzeria&k=BUENO1&vista=salon');
ok(x.o.html.includes('NUEVO'), 'la siguiente apertura ya trae la nueva');
console.log(n + ' pruebas OK');
