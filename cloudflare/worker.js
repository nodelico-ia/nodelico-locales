// Worker "nodelico-subdominios" (Cloudflare, plan gratis).
// 1) nombre.nodelico.com -> proxy a local.nodelico.com (GitHub Pages); nodelico.com -> /web; www -> nodelico.com.
// 2) /_n/pagina: copia rápida de la página pública del local (carta, turnos) guardada en KV (PAGINAS).
//    Se sirve al instante y se actualiza sola: cron cada 10 min + al visitar si pasaron 10 min + /_n/refrescar.
//    Solo páginas públicas (parámetros l, t, a). Mesa y "mi turno" siguen yendo directo a Apps Script.
//    /_n/panel: lo mismo para la pantalla del panel (ver 2b).
import { apiPanel, motorCron, motorEstado } from './motor/api.js';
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

// 2b) /_n/panel: copia rápida del panel del local (l, k, vista salon/cocina) en KV, para que abra al instante
//     también la primera vez en un equipo nuevo. El panel trae sus datos aparte (POST a Apps Script), así que acá solo va la pantalla.
//     Solo se guarda si Apps Script devolvió el panel de verdad (la pantalla trae el código k adentro): un código
//     inventado no escribe en KV. La clave de KV es una huella, el código no queda a la vista.
const VISTAS_PANEL = ['salon', 'cocina'];
function canonPanel(sp) {
  for (const k of sp.keys()) if (!['l', 'k', 'vista'].includes(k)) return null;
  const l = (sp.get('l') || '').trim().toLowerCase(), k = (sp.get('k') || '').trim(), v = (sp.get('vista') || 'salon').trim();
  if (!/^[a-z0-9_-]{1,80}$/.test(l) || !/^[A-Za-z0-9_-]{4,80}$/.test(k) || !VISTAS_PANEL.includes(v)) return null;
  return { qs: new URLSearchParams({ l, k, vista: v }).toString(), k };
}
async function traerPanel(qs, k) {
  const r = await fetch(API + '?' + qs + '&f=json', { redirect: 'follow', headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('Apps Script ' + r.status);
  const o = await r.json(), html = o && o.html;
  if (typeof html !== 'string' || !html) throw new Error('vacío');
  return { html, valido: html.length > 5000 && html.includes(k) };
}
async function refrescarPanel(env, kv, qs, k, hAnterior) {
  const { html, valido } = await traerPanel(qs, k);
  if (!valido) { if (hAnterior !== undefined) await env.PAGINAS.delete(kv); return html; }
  const h = await huella(html);
  if (h !== hAnterior) await env.PAGINAS.put(kv, html, { metadata: { h, ts: Date.now() } });
  return html;
}
async function panel(url, env, ctx) {
  const c = canonPanel(url.searchParams);
  if (!c) return json({ error: 'parametros' }, { 'x-nodelico-cache': 'no' });
  const kv = 'k:' + (await huella(c.qs));
  const { value, metadata } = await env.PAGINAS.getWithMetadata(kv, { cacheTtl: 30 });
  if (value) {
    const edad = Math.round((Date.now() - ((metadata && metadata.ts) || 0)) / 1000);
    if (!(await marcaReciente('v:' + kv, DIEZ_MIN))) ctx.waitUntil(refrescarPanel(env, kv, c.qs, c.k, metadata && metadata.h).catch(() => {}));
    return json({ html: value }, { 'x-nodelico-cache': 'si', 'x-nodelico-edad': String(edad) });
  }
  const html = await refrescarPanel(env, kv, c.qs, c.k, undefined);
  await marcaReciente('v:' + kv, DIEZ_MIN);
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


// 3) Avisos del panel (Web Push, gratis). /_n/push/clave da la clave pública (se crea una sola vez y queda en KV).
//    /_n/push recibe { subs, msg } desde Apps Script, cifra el mensaje (RFC 8291) y lo manda con VAPID (RFC 8292).
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|android\.googleapis\.com)$/;
const b64u = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const unir = (...l) => { const n = l.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const txt = s => new TextEncoder().encode(s);

async function vapid(env) {
  const g = await env.PAGINAS.get('vapid', { type: 'json' });
  if (g) return g;
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = await crypto.subtle.exportKey('jwk', k.privateKey), pub = b64u(await crypto.subtle.exportKey('raw', k.publicKey));
  const v = { priv, pub };
  await env.PAGINAS.put('vapid', JSON.stringify(v));
  return v;
}
async function hkdf(sal, ikm, info, largo) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, largo * 8));
}
async function cifrar(sub, cuerpo) {
  const uaPub = deB64u(sub.keys.p256dh), auth = deB64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, unir(txt('WebPush: info\0'), uaPub, asPub), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, txt('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(sal, ikm, txt('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, unir(txt(cuerpo), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return unir(sal, rs, new Uint8Array([asPub.length]), asPub, datos);
}
async function jwt(v, aud) {
  const k = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const h = b64u(txt(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), p = b64u(txt(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:contacto@nodelico.com' })));
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, txt(h + '.' + p));
  return h + '.' + p + '.' + b64u(firma);
}
async function empujar(req, env) {
  const v = await vapid(env), o = await req.json().catch(() => ({}));
  const subs = (o.subs || []).slice(0, 50), cuerpo = JSON.stringify(o.msg || {}).slice(0, 3000), out = [];
  for (const s of subs) {
    try {
      const u = new URL(s.endpoint);
      if (u.protocol !== 'https:' || !PUSH_HOSTS.test(u.hostname)) { out.push({ endpoint: s.endpoint, status: 400 }); continue; }
      const r = await fetch(s.endpoint, { method: 'POST', body: await cifrar(s, cuerpo), headers: {
        'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'high',
        authorization: 'vapid t=' + (await jwt(v, u.origin)) + ', k=' + v.pub } });
      out.push({ endpoint: s.endpoint, status: r.status });
    } catch (e) { out.push({ endpoint: s.endpoint, status: 0 }); }
  }
  return json({ ok: true, resultados: out });
}

// 4) Vista previa al compartir (WhatsApp, Instagram, Facebook) y datos para Google.
//    Los que arman la vista previa no corren JavaScript: ven el index.html "Cargando…".
//    Si la página del local ya está guardada en KV, se le suman título, descripción e imagen al index.html.
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sinHtml = s => String(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
function metaLocal(html, urlPagina) {
  const titulo = sinHtml((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  if (!titulo) return '';
  const cuerpo = html.slice(html.search(/<body/i));
  // Las páginas de locales arrancan con el rubro y el nombre, y tienen filas <span class="rt"><b>Acción</b><small>detalle</small>.
  const trozos = sinHtml(cuerpo.replace(/<[^>]+>/g, '|')).split('|').map(x => x.trim()).filter(Boolean);
  const iNom = trozos.indexOf(titulo), rubro = iNom > 0 && trozos[iNom - 1].length < 30 ? trozos[iNom - 1] : '';
  const filas = [...cuerpo.matchAll(/class="rt"[^>]*>\s*<b>([\s\S]*?)<\/b>\s*(?:<small>([\s\S]*?)<\/small>)?/gi)].map(m => [sinHtml(m[1]), sinHtml(m[2] || '')]);
  const llegar = filas.find(f => /^c[oó]mo llegar/i.test(f[0]));
  const dir = llegar ? llegar[1] : (trozos.slice(iNom + 1, iNom + 3).find(x => /\d/.test(x) && /,/.test(x) && x.length < 80) || '');
  const acciones = filas.map(f => f[0]).filter(x => x && !/^c[oó]mo llegar|^¿|instagram|facebook|tiktok/i.test(x)).slice(0, 3);
  let desc = (rubro ? rubro + (dir ? ' en ' + dir : '') + '. ' : (dir ? dir + '. ' : ''))
    + (acciones.length ? acciones.join(' · ') + '.' : '');
  desc = desc.trim();
  if (desc.length < 25) desc = (desc ? desc + ' ' : '') + 'Consultas, turnos y novedades de ' + titulo + '.';
  if (desc.length > 155) desc = desc.slice(0, 152).replace(/\s+\S*$/, '') + '…';
  const img = (cuerpo.match(/<img[^>]+src="(https:\/\/[^"]+)"/i) || [])[1];
  const demo = /\(demo\)|ficti/i.test(titulo);
  return '<title>' + escAttr(titulo) + '</title>'
    + '<meta data-nl name="description" content="' + escAttr(desc) + '">'
    + '<meta data-nl property="og:type" content="website">'
    + '<meta data-nl property="og:title" content="' + escAttr(titulo) + '">'
    + '<meta data-nl property="og:description" content="' + escAttr(desc) + '">'
    + '<meta data-nl property="og:url" content="' + escAttr(urlPagina) + '">'
    + (img ? '<meta data-nl property="og:image" content="' + escAttr(img) + '"><meta data-nl name="twitter:card" content="summary_large_image">' : '<meta data-nl name="twitter:card" content="summary">')
    + (demo ? '<meta data-nl name="robots" content="noindex">' : '');
}
// 6) /_n/manifest?l=slug[&o=https://local.nodelico.com]: manifest del panel con el nombre del local, para que al instalarlo
//    como app quede "Tijera Zurda" y no "Panel". El nombre sale de la copia guardada de la página (KV); si no está, del slug.
//    Cada local es una app distinta (id propio), así un dueño con dos locales puede tener los dos íconos.
async function manifestLocal(u, env, host) {
  const sub = host.split('.')[0];
  let slug = (u.searchParams.get('l') || '').toLowerCase();
  if (!slug && /\.nodelico\.com$/.test(host) && !['local', 'rapido', 'www'].includes(sub)) slug = sub;
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return new Response('falta l', { status: 400, headers: CORS });
  const o = u.searchParams.get('o') || 'https://' + host;
  if (!/^https:\/\/([a-z0-9-]+\.)?nodelico\.com$/.test(o)) return new Response('origen', { status: 400, headers: CORS });
  const enSub = o !== 'https://local.nodelico.com' && o !== 'https://rapido.nodelico.com';
  const html = await env.PAGINAS.get('p:' + canon(new URLSearchParams({ l: slug })), { cacheTtl: 300 }).catch(() => null);
  let nombre = html ? sinHtml((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').replace(/\s*\(demo\)\s*/i, '').trim() : '';
  if (!nombre) nombre = slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  nombre = nombre.slice(0, 45);
  // Debajo del ícono entran ~12 letras: palabras enteras hasta ahí ("Gualtieri Barber Club" → "Gualtieri").
  let corto = '';
  for (const w of nombre.split(' ')) { if ((corto + ' ' + w).trim().length > 12) break; corto = (corto + ' ' + w).trim(); }
  if (!corto) corto = nombre.slice(0, 12);
  const inicio = o + '/panel.html' + (enSub ? '' : '?l=' + slug);
  const base = 'https://local.nodelico.com/';
  const m = {
    id: inicio, name: nombre + ' · Panel', short_name: corto, lang: 'es',
    description: 'Panel de ' + nombre + ': turnos, pedidos, reservas y clientes en un toque.',
    start_url: inicio, scope: o + '/', display: 'standalone', orientation: 'any',
    background_color: '#202327', theme_color: '#202327', categories: ['business', 'productivity'],
    icons: [192, 512].flatMap(s => ['any', 'maskable'].map(p => ({ src: base + 'icono-panel-' + s + '.png', sizes: s + 'x' + s, type: 'image/png', purpose: p }))),
  };
  return new Response(JSON.stringify(m), { headers: Object.assign({ 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=3600' }, CORS) });
}
async function inicioLocal(req, u, env, host) {
  const r = await proxy(req, u, 'https://local.nodelico.com', 'https://' + host);
  if (r.status !== 200 || !(r.headers.get('content-type') || '').includes('text/html')) return r;
  const sp = new URL(req.url).searchParams, sub = host.split('.')[0];
  if (!sp.get('l')) sp.set('l', sub);
  for (const k of [...sp.keys()]) if (/^(utm_|fbclid$|gclid$|igshid$|f$)/.test(k)) sp.delete(k);
  const qs = canon(sp), base = canon(new URLSearchParams({ l: sp.get('l') }));
  if (!base) return r;
  // La copia exacta (con mesa o NFC) o, si no está, la de la página principal del local.
  const guardada = (qs && await env.PAGINAS.get('p:' + qs, { cacheTtl: 60 }).catch(() => null))
    || (qs !== base ? await env.PAGINAS.get('p:' + base, { cacheTtl: 60 }).catch(() => null) : null);
  const metas = guardada ? metaLocal(guardada, 'https://' + host + '/') : '';
  if (!metas) return r;
  const html = (await r.text()).replace(/<title>[^<]*<\/title>/i, metas);
  const h = new Headers(r.headers); h.delete('content-length'); h.delete('etag');
  return new Response(html, { status: 200, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url); const host = u.hostname;
    if (host === 'www.nodelico.com') return Response.redirect('https://nodelico.com' + u.pathname + u.search, 301);
    if (u.pathname === '/_n/push/clave') return json({ clave: (await vapid(env)).pub });
    if (u.pathname === '/_n/push' && req.method === 'POST') { try { return await empujar(req, env); } catch (e) { return json({ ok: false, error: 'fallo' }); } }
    // 5) Lecturas del panel desde acá (motor/api.js); lo demás pasa a Apps Script.
    if (u.pathname === '/_n/api') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: Object.assign({ 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }, CORS) });
      if (req.method === 'GET') return json(await motorEstado(env));
      if (req.method !== 'POST') return new Response('POST', { status: 405, headers: CORS });
      const cuerpo = await req.text();
      if (cuerpo.length > 200000) return new Response('grande', { status: 413, headers: CORS });
      const r = await apiPanel(cuerpo, env, ctx, API);
      return new Response(r.texto, { status: r.via === 'apps' && r.status && r.status !== 200 ? 502 : 200, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
        'x-nodelico-via': r.via + (r.motivo ? '; ' + String(r.motivo).replace(/[^\w .:-]/g, '').slice(0, 60) : '') + (r.ms != null ? '; ' + r.ms + 'ms' : '') }, CORS, { 'access-control-expose-headers': 'x-nodelico-via' }) });
    }
    if (u.pathname === '/_n/manifest') { try { return await manifestLocal(u, env, host); } catch (e) { return new Response('fallo', { status: 500, headers: CORS }); } }
    if (u.pathname === '/_n/pagina' || u.pathname === '/_n/refrescar' || u.pathname === '/_n/panel') {
      if (req.method === 'OPTIONS') return new Response(null, { headers: Object.assign({ 'access-control-allow-methods': 'GET' }, CORS) });
      try {
        if (u.pathname === '/_n/panel') return await panel(u, env, ctx);
        return u.pathname === '/_n/pagina' ? await pagina(u, env, ctx) : await pedirRefresco(u, env, ctx);
      } catch (e) { return json({ error: 'fallo' }, { 'x-nodelico-cache': 'error' }); }
    }
    if (host === 'nodelico.com') { u.hostname = 'local.nodelico.com'; u.pathname = '/web' + u.pathname; return proxy(req, u, 'https://local.nodelico.com/web', 'https://nodelico.com'); }
    const sub = host.split('.')[0];
    if (sub === 'local' || !/^[a-z0-9-]+$/.test(sub)) return new Response('No encontrado', { status: 404 });
    u.hostname = 'local.nodelico.com';
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
      try { return await inicioLocal(req, u, env, host); } catch (e) { /* si falla, la página sale como siempre */ }
    }
    return proxy(req, u, 'https://local.nodelico.com', 'https://' + host);
  },
  // Cada 10 minutos: repasa las páginas guardadas (por tandas si son muchas) y guarda solo las que cambiaron.
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(motorCron(env, API).catch(() => {}));
    const ks = await claves(env, 'p:');
    if (!ks.length) return;
    const tandas = Math.ceil(ks.length / POR_CRON), t = Math.floor(Date.now() / 600000) % tandas;
    const lote = ks.slice(t * POR_CRON, (t + 1) * POR_CRON);
    for (let i = 0; i < lote.length; i += 5) {
      await Promise.all(lote.slice(i, i + 5).map(x => refrescar(env, x.name.slice(2), x.metadata && x.metadata.h).catch(() => {})));
    }
  },
};
