// Worker "nodelico-subdominios" (Cloudflare, plan gratis).
// 1) nombre.nodelico.com -> proxy a local.nodelico.com (GitHub Pages); nodelico.com -> /web; www -> nodelico.com.
// 2) /_n/pagina: copia rápida de la página pública del local (carta, turnos) guardada en KV (PAGINAS).
//    Se sirve al instante y se actualiza sola: cron cada 10 min + al visitar si pasaron 10 min + /_n/refrescar.
//    Solo páginas públicas (parámetros l, t, a). Mesa, panel y "mi turno" siguen yendo directo a Apps Script.
const API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
const CLAVES = ['l', 't', 'a'];
const DIEZ_MIN = 600;
const POR_CRON = 20; // el plan gratis permite 50 pedidos externos por ejecución (cada página usa 2 por la redirección de Google)
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-nodelico-cache, x-nodelico-edad' };

async function proxy(req, url, desde, hacia) {
  const r = await fetch(url.toString(), { method: req.method, headers: { accept: req.headers.get('accept') || '*/*' }, redirect: 'manual' });
  const h = new Headers(r.headers); const loc = h.get('location');
  if (loc) h.set('location', loc.replace(desde, hacia).replace(desde.replace('https:', 'http:'), hacia));
  return new Response(r.body, { status: r.status, headers: h });
}

function canon(sp) {
  for (const k of sp.keys()) if (!CLAVES.includes(k)) return null;
  const p = new URLSearchParams();
  for (const k of CLAVES) {
    let v = (sp.get(k) || '').trim(); if (!v) continue;
    if (k !== 't') v = v.toLowerCase();
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(v)) return null;
    p.set(k, v);
  }
  return p.get('l') ? p.toString() : null;
}

async function huella(s) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Trae la página de Apps Script. null = el local no existe (o respuesta rara): no se guarda.
async function traer(qs) {
  const r = await fetch(API + '?' + qs + '&f=json', { redirect: 'follow', headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('Apps Script ' + r.status);
  const o = await r.json();
  const html = o && o.html;
  if (typeof html !== 'string' || html.length < 1500 || html.includes('No encontramos este local')) return null;
  return html;
}

// Actualiza una página. Solo escribe en KV si cambió (el plan gratis tiene 1.000 escrituras por día).
async function refrescar(env, qs, hAnterior) {
  const k = 'p:' + qs, html = await traer(qs);
  if (html === null) { if (hAnterior !== undefined) await env.PAGINAS.delete(k); return null; }
  const h = await huella(html);
  if (h !== hAnterior) await env.PAGINAS.put(k, html, { metadata: { h, ts: Date.now() } });
  return html;
}

// Marca por centro de datos para no pedirle a Google más de una vez cada tantos segundos.
async function marcaReciente(nombre, segundos) {
  const c = caches.default, req = new Request('https://marca.nodelico.com/' + encodeURIComponent(nombre));
  if (await c.match(req)) return true;
  await c.put(req, new Response('1', { headers: { 'cache-control': 'max-age=' + segundos } }));
  return false;
}

function json(o, extra) {
  return new Response(JSON.stringify(o), { headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS, extra || {}) });
}

async function pagina(url, env, ctx) {
  const qs = canon(url.searchParams);
  if (!qs) return json({ error: 'parametros' }, { 'x-nodelico-cache': 'no' });
  const k = 'p:' + qs;
  const { value, metadata } = await env.PAGINAS.getWithMetadata(k, { cacheTtl: 30 });
  if (value) {
    const edad = Math.round((Date.now() - ((metadata && metadata.ts) || 0)) / 1000);
    if (!(await marcaReciente('v:' + qs, DIEZ_MIN))) ctx.waitUntil(refrescar(env, qs, metadata && metadata.h).catch(() => {}));
    return json({ html: value }, { 'x-nodelico-cache': 'si', 'x-nodelico-edad': String(edad) });
  }
  const html = await refrescar(env, qs, undefined); // primera vez: se espera a Google y queda guardada
  if (html === null) return json({ error: 'no existe' }, { 'x-nodelico-cache': 'no' });
  await marcaReciente('v:' + qs, DIEZ_MIN);
  return json({ html }, { 'x-nodelico-cache': 'nueva' });
}

async function claves(env, prefijo) {
  const out = []; let cursor;
  do {
    const l = await env.PAGINAS.list({ prefix: prefijo, cursor });
    out.push(...l.keys);
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  return out;
}

// El panel avisa después de un cambio (stock, carta, promos) y se actualiza la página del local.
async function pedirRefresco(url, env, ctx) {
  const slug = (url.searchParams.get('l') || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,80}$/.test(slug)) return json({ ok: false }, { 'x-nodelico-cache': 'no' });
  if (await marcaReciente('r:' + slug, 20)) return json({ ok: true, ya: true });
  ctx.waitUntil((async () => {
    const ks = (await claves(env, 'p:l=' + slug)).filter(x => x.name === 'p:l=' + slug || x.name.startsWith('p:l=' + slug + '&'));
    for (const x of ks.slice(0, POR_CRON)) await refrescar(env, x.name.slice(2), x.metadata && x.metadata.h).catch(() => {});
  })());
  return json({ ok: true });
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url); const host = u.hostname;
    if (host === 'www.nodelico.com') return Response.redirect('https://nodelico.com' + u.pathname + u.search, 301);
    if (u.pathname === '/_n/pagina' || u.pathname === '/_n/refrescar') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: Object.assign({ 'access-control-allow-methods': 'GET' }, CORS) });
      try {
        return u.pathname === '/_n/pagina' ? await pagina(u, env, ctx) : await pedirRefresco(u, env, ctx);
      } catch (e) { return json({ error: 'fallo' }, { 'x-nodelico-cache': 'error' }); }
    }
    if (host === 'nodelico.com') { u.hostname = 'local.nodelico.com'; u.pathname = '/web' + u.pathname; return proxy(req, u, 'https://local.nodelico.com/web', 'https://nodelico.com'); }
    const sub = host.split('.')[0];
    if (sub === 'local' || !/^[a-z0-9-]+$/.test(sub)) return new Response('No encontrado', { status: 404 });
    u.hostname = 'local.nodelico.com';
    return proxy(req, u, 'https://local.nodelico.com', 'https://' + host);
  },
  // Cada 10 minutos: repasa las páginas guardadas (por tandas si son muchas) y guarda solo las que cambiaron.
  async scheduled(ev, env, ctx) {
    const ks = await claves(env, 'p:');
    if (!ks.length) return;
    const tandas = Math.ceil(ks.length / POR_CRON), t = Math.floor(Date.now() / 600000) % tandas;
    const lote = ks.slice(t * POR_CRON, (t + 1) * POR_CRON);
    for (let i = 0; i < lote.length; i += 5) {
      await Promise.all(lote.slice(i, i + 5).map(x => refrescar(env, x.name.slice(2), x.metadata && x.metadata.h).catch(() => {})));
    }
  },
};
