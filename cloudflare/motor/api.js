// /_n/api: el panel manda acá sus pedidos POST (el mismo cuerpo que a Apps Script).
// Las lecturas de MOTOR_ACCIONES las contesta el motor leyendo las planillas con la API de Sheets (0,2-0,6 s en vez de 3-5 s).
// Todo lo demás, o si el motor no puede (escribe, usa algo que no tiene, planilla no compartida, cupo de Google), va a Apps Script
// tal cual y se devuelve su respuesta: para el panel no cambia nada.
// Secretos del Worker (los carga Facu): GOOGLE_SA (JSON de la cuenta de servicio) y TURNOS_SECRETO (el de las Script Properties).
// Control: 1 de cada MT_MUESTRA respuestas del motor se compara por detrás con Apps Script; si una acción difiere 3 veces, se apaga
// (KV mt:off:<acción>) y vuelve a Apps Script hasta que se borre esa clave.
import { motorCorrer, MOTOR_HUELLA } from './motor.js';
import { googleMeta, googleValores, googleToken } from './google.js';

// Lecturas de todos los rubros (las mismas que Caja_Turnos.gs › CJ_LEE y Panel_Pro.gs › LEE). Si alguna escribe o usa algo que el motor
// no tiene (Mercado Pago, BCRA, Drive), el motor se da cuenta solo y esa vez contesta Apps Script.
export const MOTOR_ACCIONES = {};
['panel_agenda', 'panel_clientes', 'panel_numeros', 'panel_ficha', 'panel_tecnica', 'panel_bot', 'panel_cj_dia', 'panel_cj_productos', 'panel_cj_equipo', 'panel_cj_historial',
  'panel_cl_semana', 'panel_cl_alumnos', 'panel_cl_alumno', 'panel_cl_cobros', 'panel_cl_numeros', 'panel_aq_todo', 'panel_aq_ficha', 'panel_aq_ev_ver', 'panel_aq_servicios',
  'panel_ap_actas', 'panel_ap_acta', 'panel_ap_duenios', 'panel_ap_facturas', 'panel_ap_vencimientos', 'panel_ca_caja', 'panel_ca_fijos', 'panel_gc_ver', 'panel_ho_ver',
  'panel_ho_clases', 'panel_lv_tablero', 'panel_sv_ver', 'panel_espera', 'panel_ag_rango',
  'reserva_mesa_ver', 'salon_datos', 'salon_resumen', 'salon_reservas', 'salon_caja', 'salon_promos', 'salon_costos', 'salon_clientes', 'salon_ajustes', 'salon_horario', 'salon_numeros', 'salon_equipo', 'salon_historial'
].forEach(a => { MOTOR_ACCIONES[a] = 1; });
const MT_PRIMERAS = 5; // las primeras respuestas de cada acción (por servidor) se comparan todas con Apps Script
const MT_MUESTRA = 10;
const ISO = { vistas: new Map(), estado: 'sin probar', props: null, propsTs: 0, meta: new Map(), aprendido: new Map(), off: new Map(), pausa: 0 };

async function aAppsScript(api, cuerpo) {
  const r = await fetch(api, { method: 'POST', body: cuerpo, headers: { 'content-type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
  return { status: r.status, texto: await r.text() };
}

// Script Properties no secretas (las trae el cron de Apps Script y quedan en KV).
async function propiedades(env) {
  if (ISO.props && Date.now() - ISO.propsTs < 60e3) return ISO.props;
  const p = await env.PAGINAS.get('mt:props', { type: 'json', cacheTtl: 60 });
  if (p) { ISO.props = p; ISO.propsTs = Date.now(); }
  return p;
}

async function apagada(env, acc) {
  const c = ISO.off.get(acc);
  if (c && Date.now() - c.ts < 60e3) return c.v;
  const v = !!(await env.PAGINAS.get('mt:off:' + acc, { cacheTtl: 60 }));
  ISO.off.set(acc, { v, ts: Date.now() });
  return v;
}

// Metadatos de una planilla (pestañas y tamaños): 2 min en memoria.
async function meta(env, id) {
  const m = ISO.meta.get(id);
  if (m && Date.now() - m.ts < 120e3) return m.v;
  const ck = 'https://motor.nodelico.com/meta/' + encodeURIComponent(id), c = await caches.default.match(ck);
  const v = c ? await c.json() : await googleMeta(env, id);
  if (!c) await caches.default.put(ck, new Response(JSON.stringify(v), { headers: { 'cache-control': 'max-age=300' } }));
  ISO.meta.set(id, { v, ts: Date.now() });
  return v;
}

// La planilla de Locales es la misma para todos los paneles: se guarda 20 s por centro de datos (la API de Sheets permite 60 lecturas
// por minuto a la cuenta). Si con esa copia el pedido da error (por ejemplo, un local recién creado), se repite con la planilla al día.
function leerCon(env, locales, uso) {
  const valores = async (id, hojas, crudo) => {
    if (!hojas.length) return {};
    if (id !== locales || uso.fresco) return googleValores(env, id, hojas, crudo);
    const ck = 'https://motor.nodelico.com/loc/' + (crudo ? 'r/' : 'f/') + encodeURIComponent(hojas.slice().sort().join('|')), c = await caches.default.match(ck);
    if (c) { uso.cache = true; return c.json(); }
    const v = await googleValores(env, id, hojas, crudo);
    await caches.default.put(ck, new Response(JSON.stringify(v), { headers: { 'cache-control': 'max-age=20' } }));
    return v;
  };
  return async function (pedidos, datos) {
    await Promise.all(Object.keys(pedidos).map(async id => {
      const p = pedidos[id], L = datos[id] = datos[id] || { meta: null, fmt: {}, raw: {} };
      if (!L.meta || p.meta) L.meta = await meta(env, id);
      const existe = h => Object.prototype.hasOwnProperty.call(L.meta.hojas, h);
      const fmt = (p.todas ? Object.keys(L.meta.hojas) : p.hojas).filter(h => existe(h) && !L.fmt[h]);
      const raw = (p.crudas || []).filter(h => existe(h) && !L.raw[h]);
      const [a, b] = await Promise.all([valores(id, fmt, false), valores(id, raw, true)]);
      Object.assign(L.fmt, a); Object.assign(L.raw, b);
    }));
  };
}

// Las pestañas que usó una acción para un local quedan aprendidas: la próxima vez se traen todas en un solo viaje.
async function aprendido(acc, slug) {
  const k = acc + '|' + slug, m = ISO.aprendido.get(k);
  if (m) return m;
  const r = await caches.default.match('https://motor.nodelico.com/a/' + MOTOR_HUELLA + '/' + encodeURIComponent(k));
  if (!r) return null;
  const v = await r.json().catch(() => null); if (v) ISO.aprendido.set(k, v);
  return v;
}
async function aprender(acc, slug, usado) {
  const k = acc + '|' + slug, s = JSON.stringify(usado), m = ISO.aprendido.get(k);
  if (m && JSON.stringify(m) === s) return;
  ISO.aprendido.set(k, usado);
  await caches.default.put('https://motor.nodelico.com/a/' + MOTOR_HUELLA + '/' + encodeURIComponent(k), new Response(s, { headers: { 'cache-control': 'max-age=604800' } }));
}

// Devuelve { texto, via: 'motor' | 'apps' , motivo? }
export async function apiPanel(cuerpo, env, ctx, api) {
  let b = null; try { b = JSON.parse(cuerpo); } catch (e) {}
  const acc = b && String(b.accion || ''), slug = b && String(b.slug || '');
  let motivo = 'accion';
  if (acc && MOTOR_ACCIONES[acc] && slug && env.GOOGLE_SA && Date.now() > ISO.pausa) {
    try {
      const props = await propiedades(env);
      if (!props) { motivo = 'sin props'; if (!(await marcaMotor('props', 60))) ctx.waitUntil(motorCron(env, api).catch(() => {})); }
      else if (await apagada(env, acc)) motivo = 'apagada';
      else {
        const P = { valores: props.valores || {}, secretas: props.secretas || [], secretos: env.TURNOS_SECRETO ? { TURNOS_SECRETO: env.TURNOS_SECRETO } : {} };
        const ap = await aprendido(acc, slug);
        const t0 = Date.now(), uso = {}, loc = P.valores.LOCALES_ID;
        let r = await motorCorrer(cuerpo, {}, P, leerCon(env, loc, uso), ap);
        if (r.ok && uso.cache && /^\{"ok":false/.test(r.texto)) { uso.fresco = true; r = await motorCorrer(cuerpo, {}, P, leerCon(env, loc, uso), ap); }
        if (r.ok) {
          ctx.waitUntil(aprender(acc, slug, r.usado).catch(() => {}));
          const n = (ISO.vistas.get(acc) || 0) + 1; ISO.vistas.set(acc, n);
          if (n <= MT_PRIMERAS || Math.random() * MT_MUESTRA < 1) ctx.waitUntil(controlar(env, api, acc, cuerpo, r.texto).catch(() => {}));
          return { texto: r.texto, via: 'motor', ms: Date.now() - t0 };
        }
        motivo = r.motivo;
      }
    } catch (e) {
      motivo = 'error ' + String(e && e.message || e).slice(0, 60);
      if (e && e.status === 429) ISO.pausa = Date.now() + 60e3; // cupo de la API de Sheets: un minuto todo a Apps Script
    }
  }
  const r = await aAppsScript(api, cuerpo);
  return { texto: r.texto, via: 'apps', motivo, status: r.status };
}

// Compara con Apps Script. Diferencias: se cuentan (KV mt:dif:<acción>, con la última) y a la tercera se apaga la acción.
async function controlar(env, api, acc, cuerpo, texto) {
  const r = await aAppsScript(api, cuerpo), sinHora = x => x.replace(/"ahora":"\d\d:\d\d"/g, ''); // la hora puede cambiar entre los dos pedidos
  if (r.status !== 200 || sinHora(r.texto) === sinHora(texto)) return;
  let i = 0; while (i < texto.length && texto[i] === r.texto[i]) i++;
  const k = 'mt:dif:' + acc, prev = await env.PAGINAS.get(k, { type: 'json' }) || { n: 0 };
  const n = prev.n + 1;
  await env.PAGINAS.put(k, JSON.stringify({ n, ts: Date.now(), motor: texto.slice(Math.max(0, i - 80), i + 120), apps: r.texto.slice(Math.max(0, i - 80), i + 120) }), { expirationTtl: 7 * 86400 });
  if (n >= 3) { await env.PAGINAS.put('mt:off:' + acc, '1'); ISO.off.delete(acc); }
}

async function marcaMotor(nombre, segundos) {
  const c = caches.default, req = new Request('https://motor.nodelico.com/marca/' + nombre);
  if (await c.match(req)) return true;
  await c.put(req, new Response('1', { headers: { 'cache-control': 'max-age=' + segundos } }));
  return false;
}
// GET /_n/api: estado del motor (sin datos de las planillas ni secretos).
export async function motorEstado(env) {
  const p = await env.PAGINAS.get('mt:props', { type: 'json' }).catch(() => null);
  const e = await env.PAGINAS.get('mt:error').catch(() => null);
  return { google_sa: !!env.GOOGLE_SA, turnos_secreto: !!env.TURNOS_SECRETO, propiedades: !!p, error: e || '', aislado: ISO.estado, huella: MOTOR_HUELLA };
}

// Cron: trae de Apps Script las Script Properties no secretas (y le pasa el mail de la cuenta de servicio para que comparta las planillas).
export async function motorCron(env, api) {
  try { await motorCronUna(env, api); ISO.estado = 'ok'; if (await env.PAGINAS.get('mt:error')) await env.PAGINAS.delete('mt:error'); }
  catch (e) {
    const m = String(e && e.paso || 'error'); ISO.estado = m; // solo el paso, nunca el mensaje (podría traer parte de una clave)
    if ((await env.PAGINAS.get('mt:error')) !== m) await env.PAGINAS.put('mt:error', m, { expirationTtl: 86400 });
    throw e;
  }
}
const paso = (p, f) => Promise.resolve().then(f).catch(e => { const x = new Error(p); x.paso = p + (e && e.status ? ' ' + e.status : ''); throw x; });
async function motorCronUna(env, api) {
  if (!env.GOOGLE_SA || !env.TURNOS_SECRETO) { const x = new Error('faltan secretos'); x.paso = 'faltan secretos'; throw x; }
  const cuenta = await paso('GOOGLE_SA no es el JSON de la clave', () => { const j = JSON.parse(env.GOOGLE_SA); if (!j.client_email || !j.private_key) throw new Error(); return j.client_email; });
  await paso('Google no acepta la clave', () => googleToken(env));
  const ts = Date.now(), clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.TURNOS_SECRETO), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const firma = [...new Uint8Array(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode('mt_props|' + ts)))].map(x => x.toString(16).padStart(2, '0')).join('');
  const r = await paso('Apps Script no responde', () => aAppsScript(api, JSON.stringify({ accion: 'mt_props', ts, firma, cuenta })));
  const j = await paso('Apps Script devolvió algo raro', () => JSON.parse(r.texto));
  if (!j.ok) { const x = new Error(); x.paso = j.error === 'firma' ? 'TURNOS_SECRETO no coincide con Apps Script' : 'mt_props ' + String(j.error || r.status).slice(0, 40); throw x; }
  const nuevo = JSON.stringify({ valores: j.valores, secretas: j.secretas });
  const viejo = await env.PAGINAS.get('mt:props');
  if (viejo !== nuevo) await env.PAGINAS.put('mt:props', nuevo); // solo si cambió (cupo de escrituras de KV)
  ISO.props = null;
}
