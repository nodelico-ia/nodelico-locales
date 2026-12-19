// ─────────────────────────────────────────────────────────────
// Nodelico · Lectura rápida de planillas (10/12/2026)
// Lee varias pestañas de una planilla en UN pedido a la API de Sheets (servicio avanzado "Sheets" v4).
// Medido en susana-2: 8 pestañas en 0,3-0,5 s, contra 3,7-4,3 s leyendo una por una con nlLeer_.
// Devuelve lo mismo que nlLeer_ (valores tal como se ven, row_number, filas vacías afuera).
// Si la API falla (pestaña que no existe, tope de pedidos), lee como siempre: nunca queda sin datos.
// Usado por tuDatos_ (Turnos_Local.gs) y el panel de alquileres (Alquileres.gs, aqFilas_).
// ─────────────────────────────────────────────────────────────
function nlLeerVarias_(ss, hojas) {
  const out = {}, pedir = (hojas || []).filter((h, i, a) => h && a.indexOf(h) === i);
  if (!pedir.length) return out;
  let vr = null;
  if (pedir.length > 1 && typeof Sheets !== 'undefined' && Sheets.Spreadsheets) {
    const cache = CacheService.getScriptCache();
    if (!cache.get('nl_lv_pausa')) {
      try {
        try { SpreadsheetApp.flush(); } catch (e) {} // lo escrito antes en este mismo pedido tiene que estar en la planilla
        vr = Sheets.Spreadsheets.Values.batchGet(ss.getId(), { ranges: pedir.map(h => "'" + h.replace(/'/g, "''") + "'"), valueRenderOption: 'FORMATTED_VALUE' }).valueRanges || [];
        if (vr.length !== pedir.length) vr = null;
      } catch (e) {
        vr = null; const m = String(e && e.message || e);
        if (/429|quota|rate|exceeded/i.test(m)) cache.put('nl_lv_pausa', '1', 60); // al tope: un minuto leyendo como siempre
        else if (!/parse range/i.test(m)) console.log('nlLeerVarias_: ' + m);
      }
    }
  }
  pedir.forEach((h, k) => { out[h] = vr ? nlFilas_(vr[k].values || []) : nlLeer_(ss, h); });
  return out;
}
// Filas de una pestaña con el formato de siempre: títulos en la fila 3, datos desde la 4.
function nlFilas_(t) {
  const L = []; if (t.length < 4) return L;
  const h = t[2] || []; let c = 0; t.forEach(x => { if (x && x.length > c) c = x.length; });
  for (let i = 3; i < t.length; i++) {
    const v = t[i] || []; let vacia = true; const o = { row_number: i + 1 };
    for (let j = 0; j < c; j++) { if (!h[j]) continue; const x = v[j] === undefined || v[j] === null ? '' : String(v[j]); o[h[j]] = x; if (j > 0 && x !== '' && x !== 'FALSE') vacia = false; }
    if (!vacia) L.push(o);
  }
  return L;
}


// TEMPORAL 17/12 (borrar después de correr): copia claves por local de los slugs viejos a los nuevos de las demos renombradas.
function qaCopiarClavesRenombre() {
  const M = { 'la-esquina': 'cantina-pirovano', 'estudio-bruma': 'tijera-zurda', 'barberia-fierro': 'gualtieri-barber', 'salvia-estetica': 'ofelia-estetica', 'estudio-lumbre': 'espacio-ventolera', 'cafe-ficticio': 'cafe-mansilla', 'heladeria-ficticia': 'nonna-pina', 'pizzeria-ficticia': 'pizzeria-atilio', 'complejo-ficticio': 'lo-de-pato', 'vinoteca-ficticia': 'la-damajuana', 'lavadero-ficticio': 'brillo-gutierrez', 'alquileres-ficticia': 'arrieta-hijos', 'inmobiliaria-ficticia': 'larranaga-propiedades', 'burger-ficticia': 'smash-morocho' };
  const P = PropertiesService.getScriptProperties(), todas = P.getProperties(), hecho = [], ya = [];
  Object.keys(todas).forEach(function (k) {
    if (!/^(FE_|MP_|GC_E_)/.test(k)) return;
    Object.keys(M).forEach(function (v) {
      if (k.indexOf(v) < 0) return;
      const n = k.split(v).join(M[v]);
      if (todas[n] !== undefined) { ya.push(n); return; }
      P.setProperty(n, todas[k]); hecho.push(k + ' -> ' + n);
    });
  });
  Logger.log('Copiadas: ' + JSON.stringify(hecho));
  Logger.log('Ya estaban: ' + JSON.stringify(ya));
}


// TEMPORAL 17/12 (borrar): mide cuánto tarda cada paso de la entrada (solo lee; la acción inventada no guarda nada).
function qaMedir() {
  const out = [], slug = 'tijera-zurda', k = '4ef2e4acd6';
  function m(n, f) { const a = Date.now(); try { f(); } catch (x) { out.push(n + ' ERROR ' + x); } out.push(n + ': ' + (Date.now() - a) + ' ms'); }
  function post(o) { return { parameter: {}, postData: { contents: JSON.stringify(o) } }; }
  m('nlLocales_', function () { nlLocales_(); });
  m('nlLocales_ (2)', function () { nlLocales_(); });
  m('tuLocales_', function () { tuLocales_(); });
  m('acActivo_', function () { acActivo_(slug); });
  m('plDe_', function () { plDe_(slug); });
  m('acPuerta_', function () { acPuerta_(post({}), { accion: 'panel_cj_dia', slug: slug, k: k }); });
  m('plPuerta_', function () { plPuerta_(post({}), { accion: 'panel_cj_dia', slug: slug, k: k }); });
  m('ppAccesos_', function () { ppAccesos_(post({}), { accion: 'panel_cj_dia', slug: slug, k: k }); });
  m('doPost accion inventada', function () { doPost(post({ accion: 'qa_nada', slug: slug })); });
  m('doPost panel_cj_dia (lee)', function () { doPost(post({ accion: 'panel_cj_dia', slug: slug, k: k })); });
  m('doPost panel_cj_dia (lee, 2)', function () { doPost(post({ accion: 'panel_cj_dia', slug: slug, k: k })); });
  Logger.log(out.join('\n'));
}
