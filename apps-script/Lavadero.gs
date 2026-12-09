// ─────────────────────────────────────────────────────────────
// Nodelico · Lavaderos de autos (8/12/2026)
// Corre sobre el sistema de turnos: cada "profesional" de la planilla es un box o puesto de lavado.
// 1. Precio según el vehículo: Servicios › "Precio SUV / pick-up", "Precio camioneta grande" y "Precio moto".
//    Vacío = mismo precio que el auto. "No" = ese servicio no se hace para ese vehículo.
// 2. Página: el cliente elige primero el vehículo y ve los precios de ese vehículo. No elige box (le toca el primero
//    libre). Deja la patente y el modelo, que quedan en el turno (Turnos › Vehículo, Patente, Modelo y color).
// 3. Panel: pestaña Lavadero con el tablero del día (Por llegar → Lavando → Listo → Entregado), aviso de
//    "tu auto está listo" por WhatsApp y "Llegó sin turno" con búsqueda por patente.
// 4. Bot: precios por vehículo y pide patente; el box lo asigna el sistema.
// 5. Recordatorio para volver: usa Servicios › "Volver cada (días)" (pestaña Clientes del panel, como en turnos).
// Ganchos en Turnos_Local.gs: tuDatos_ (lvDatos_), tuManejar_ (lvManejar_), tu_reservar (lvReservar_ y lvGuardar_),
// tuTemaBase_ (lvTema_), página (lvPaginaJs_), panel (lvPanelUi_). En Bot.gs: botContextoTurnos_ (lvBotContexto_).
// En Alta.gs: tipo "Lavadero de autos" y lvAlta_. Sin este archivo todo sigue como antes.
// Solo editor: crearDemoLavadero() arma la demo "Lavadero Ficticio" (datos ficticios); lvMigrarTodo() suma columnas.
// ─────────────────────────────────────────────────────────────

const LV_TIPO = 'Lavadero de autos';
const LV_RE = /lavadero|lava ?autos|lavado de (autos|vehic|veh[ií]c)|car ?wash|detailing|est[eé]tica (vehicular|automotor)/i;
const LV_VEH = [
  { k: 'auto', n: 'Auto', d: 'Sedán, hatchback o coupé', col: '' },
  { k: 'suv', n: 'SUV o pick-up', d: 'SUV, crossover o pick-up', col: 'Precio SUV / pick-up' },
  { k: 'grande', n: 'Camioneta grande', d: 'Utilitario, van o 7 asientos', col: 'Precio camioneta grande' },
  { k: 'moto', n: 'Moto', d: '', col: 'Precio moto' }
];
const LV_ETAPAS = ['Por llegar', 'Lavando', 'Listo', 'Entregado'];
const LV_COLS_TURNOS = ['Vehículo', 'Patente', 'Modelo y color', 'Lavado'];

function lvEs_(tipo) { return LV_RE.test(String(tipo || '')); }
function lvNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
function lvPatente_(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
function lvVehDe_(k) { return LV_VEH.find(v => v.k === k) || LV_VEH[0]; }
// Adivina el vehículo por texto ("SUV", "camioneta", "moto"...). Vacío si no dice nada.
function lvVehTexto_(t) {
  t = lvNorm_(t);
  if (!t) return '';
  if (/\bmotos?\b|motocicleta|scooter/.test(t)) return 'moto';
  if (/camioneta grande|utilitari|\bvan\b|furgon|7 asientos|minibus|trafic|sprinter|kangoo/.test(t)) return 'grande';
  if (/\bsuv\b|pick ?up|pickup|crossover|4x4|camioneta|hilux|ranger|amarok|ecosport|tracker/.test(t)) return 'suv';
  if (/\bauto\b|sedan|hatch|coupe/.test(t)) return 'auto';
  return '';
}
function lvPatenteTexto_(t) {
  const m = String(t || '').toUpperCase().match(/\b([A-Z]{2}\s?\d{3}\s?[A-Z]{2}|[A-Z]{3}\s?\d{3}|[A-Z]\d{3}\s?[A-Z]{3}|\d{3}\s?[A-Z]{3})\b/);
  return m ? lvPatente_(m[1]) : '';
}
// Precio de un servicio para un vehículo: número, o -1 si no se hace.
function lvPrecioV_(S, k) {
  const v = S && S.pv ? S.pv[k] : undefined;
  return v === -1 ? -1 : (v || (S ? S.precio : 0));
}

// ── 1. Datos (desde tuDatos_) ──
function lvDatos_(D, ss) {
  D.estetica = false; // "estética vehicular" no es estética de personas
  const raw = {};
  try { nlLeer_(ss, 'Servicios').forEach(r => { if (r.Servicio) raw[String(r.Servicio).trim()] = r; }); } catch (e) { console.log('lv servicios: ' + e); }
  const todos = D.profes.map(p => p.nombre), usados = { auto: 1 };
  D.servicios.forEach(s => {
    const r = raw[s.nombre] || {};
    // En lavaderos "Todos" (o vacío) son todos los boxes: no se deduce por especialidad.
    const lista = String(r.Profesionales || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
    if ((!lista.length || lista.some(x => /^todos$/i.test(x))) && todos.length) s.profes = todos.slice();
    s.pv = {};
    LV_VEH.forEach(v => {
      if (!v.col) return;
      const txt = String(r[v.col] == null ? '' : r[v.col]).trim();
      if (/^no\b/i.test(txt) || txt === '-') { s.pv[v.k] = -1; usados[v.k] = 1; return; }
      const n = tuNum_(txt); if (n) { s.pv[v.k] = n; usados[v.k] = 1; }
    });
  });
  D.lvVeh = LV_VEH.filter(v => usados[v.k]).map(v => ({ k: v.k, n: v.n, d: v.d }));
  return D;
}

// ── 2. Reserva (desde tu_reservar / panel_nuevo, antes de guardar) ──
// Precio según el vehículo y, si vinieron, patente y modelo en las notas del turno.
// Devuelve null si ese servicio no se hace para ese vehículo (la reserva se rechaza).
function lvReservar_(D, S, b) {
  if (!S) return S;
  const notas = String(b.notas || '');
  const vk = LV_VEH.some(v => v.k === b.vehiculo) ? b.vehiculo : (lvVehTexto_(notas) || 'auto');
  const pat = lvPatente_(b.patente) || lvPatenteTexto_(notas), mod = String(b.modelo || '').replace(/[<>]/g, '').trim().slice(0, 40);
  if (lvPrecioV_(S, vk) === -1 && b.accion !== 'panel_nuevo') return null;
  b._lv = { vk, pat, mod };
  if (b.vehiculo || b.patente || b.modelo) {
    b.notas = [lvVehDe_(vk).n, pat ? 'Patente ' + pat : '', mod, String(b.notas || '').trim()].filter(Boolean).join(' · ').slice(0, 300);
  }
  const p = lvPrecioV_(S, vk);
  return p > 0 && p !== S.precio ? Object.assign({}, S, { precio: p }) : S;
}
// Después de guardar el turno: vehículo y patente en sus columnas (si la planilla ya las tiene).
function lvGuardar_(ss, id, b) {
  const x = b && b._lv; if (!x || !id) return;
  try {
    nlActualizar_(ss, 'Turnos', 'ID', { ID: id, 'Vehículo': lvVehDe_(x.vk).n, Patente: x.pat || undefined, 'Modelo y color': x.mod || undefined }, false);
  } catch (e) { console.log('lv guardar: ' + e); }
}

// ── 3. Tablero del día ──
function lvTurnos_(ss, iso) {
  return nlLeer_(ss, 'Turnos').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso && !/cancel|no vino/i.test(r.Estado || '')).map(r => {
    const notas = String(r.Notas || '');
    const etapa = LV_ETAPAS.indexOf(String(r.Lavado || '').trim()) >= 0 ? String(r.Lavado).trim() : (/lleg/i.test(r.Estado || '') ? 'Lavando' : 'Por llegar');
    return { id: r.ID, hora: tuHora_(tuMin_(r.Hora)), dur: tuNum_(r['Duración (min)']) || 30, servicio: r.Servicio || '', box: r.Profesional || '', nombre: r.Nombre || '',
      wa: tuWa_(r.WhatsApp), precio: tuNum_(r.Precio), estado: r.Estado || '', etapa, veh: r['Vehículo'] || (lvVehDe_(lvVehTexto_(notas) || 'auto').n),
      pat: lvPatente_(r.Patente) || lvPatenteTexto_(notas), mod: r['Modelo y color'] || '', notas, sena: /se[ñn]a pend/i.test(r.Estado || '') };
  }).sort((a, b) => a.hora < b.hora ? -1 : 1);
}
function lvEtapa_(ss, b) {
  const id = String(b.id || ''), et = String(b.etapa || '');
  if (LV_ETAPAS.indexOf(et) < 0) return { ok: false, error: 'Estado no válido.' };
  const t = nlLeer_(ss, 'Turnos').find(r => r.ID === id); if (!t) return { ok: false, error: 'No encontré ese turno.' };
  if (nlEncabezados_(ss.getSheetByName('Turnos')).indexOf('Lavado') < 0) lvMigrar_(ss);
  const o = { ID: id, Lavado: et === 'Por llegar' ? '' : et };
  if (et === 'Por llegar' && /lleg/i.test(t.Estado || '')) o.Estado = 'Confirmado';
  if (et !== 'Por llegar' && /confirm/i.test(t.Estado || '')) o.Estado = 'Llegó';
  nlActualizar_(ss, 'Turnos', 'ID', o, false);
  // Igual que "Llegó" en la agenda: suma la visita del cliente.
  if (o.Estado === 'Llegó' && t.WhatsApp) {
    const w = tuWa_(t.WhatsApp), cl = nlLeer_(ss, 'Clientes').find(r => tuWa_(r.WhatsApp) === w);
    if (cl) nlActualizar_(ss, 'Clientes', 'WhatsApp', { WhatsApp: cl.WhatsApp, Visitas: (tuNum_(cl.Visitas) || 0) + 1, 'Último turno': t.Fecha, 'Profesional habitual': t.Profesional }, false);
  }
  return { ok: true };
}
// Último vehículo y cliente con esa patente (para cargar rápido un auto que llega sin turno).
function lvBuscarPatente_(ss, pat) {
  pat = lvPatente_(pat); if (pat.length < 5) return { ok: true, encontrado: false };
  const ts = nlLeer_(ss, 'Turnos').filter(r => r.ID && (lvPatente_(r.Patente) === pat || lvPatenteTexto_(r.Notas) === pat));
  if (!ts.length) return { ok: true, encontrado: false };
  ts.sort((a, b) => tuIsoDe_(a.Fecha) < tuIsoDe_(b.Fecha) ? 1 : -1);
  const vinieron = ts.filter(r => /lleg/i.test(r.Estado || '')), u = vinieron[0] || ts[0], vino = vinieron.length;
  const vk = LV_VEH.find(v => v.n === u['Vehículo']) || LV_VEH.find(v => v.k === lvVehTexto_(u.Notas)) || LV_VEH[0];
  return { ok: true, encontrado: true, nombre: u.Nombre || '', wa: tuWa_(u.WhatsApp), veh: vk.k, mod: u['Modelo y color'] || '', visitas: vino, ultimo: vinieron[0] ? tuDdmm_(tuIsoDe_(vinieron[0].Fecha)).slice(0, 5) : '', servicio: u.Servicio || '' };
}
// Llegó sin turno: entra directo a "Lavando" en el primer box libre ahora (o el menos cargado).
function lvIngreso_(ss, D, L, b) {
  const S = D.servicios.find(s => s.nombre === String(b.servicio || ''));
  if (!S) return { ok: false, error: 'Elegí el servicio.' };
  const vk = LV_VEH.some(v => v.k === b.vehiculo) ? b.vehiculo : 'auto';
  const precio = lvPrecioV_(S, vk);
  if (precio === -1) return { ok: false, error: S.nombre + ' no se hace para ' + lvVehDe_(vk).n.toLowerCase() + '.' };
  const pat = lvPatente_(b.patente), nombre = String(b.nombre || '').replace(/[<>]/g, '').trim().slice(0, 60) || (pat ? 'Patente ' + pat : '');
  if (nombre.length < 2) return { ok: false, error: 'Poné la patente o el nombre del cliente.' };
  const hoy = tuHoy_(), ahora = Math.floor(tuAhoraMin_() / 5) * 5, O = tuOcupado_(ss, hoy, hoy);
  const boxes = S.profes.length ? S.profes : D.profes.map(p => p.nombre);
  let box = String(b.box || '').trim();
  if (boxes.indexOf(box) < 0) {
    box = boxes.find(p => tuLibre_(O, hoy, p, ahora, ahora + S.dur)) || '';
    if (!box) { const carga = p => (O.occ[hoy + '|' + p] || []).filter(x => x[1] > ahora).length; box = boxes.slice().sort((x, y) => carga(x) - carga(y))[0] || ''; }
  }
  if (nlEncabezados_(ss.getSheetByName('Turnos')).indexOf('Lavado') < 0) lvMigrar_(ss);
  const id = 'T-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10), wa = tuWa_(b.whatsapp).slice(0, 15);
  const mod = String(b.modelo || '').replace(/[<>]/g, '').trim().slice(0, 40);
  nlAgregar_(ss, 'Turnos', { Comercio_ID: L.cid, ID: id, Fecha: tuDdmm_(hoy), Hora: tuHora_(ahora), 'Duración (min)': S.dur, Servicio: S.nombre, Profesional: box, Nombre: nombre, WhatsApp: wa,
    Precio: precio, Estado: 'Llegó', Origen: 'Panel', Notas: ['Sin turno', lvVehDe_(vk).n, pat ? 'Patente ' + pat : '', mod].filter(Boolean).join(' · '),
    'Vehículo': lvVehDe_(vk).n, Patente: pat, 'Modelo y color': mod, Lavado: 'Lavando' }, 'ID');
  if (wa) nlActualizar_(ss, 'Clientes', 'WhatsApp', { Comercio_ID: L.cid, WhatsApp: wa, Nombre: nombre, Baja: 'No' }, true);
  return { ok: true, id, box, precio };
}

// Precios por vehículo desde el panel: { servicio: { suv: '11000' | 'No' | '' , ... } }. Vacío = como el auto.
function lvPrecios_(ss, D, b) {
  const P = b && typeof b.precios === 'object' && b.precios ? b.precios : {};
  if (nlEncabezados_(ss.getSheetByName('Servicios')).indexOf('Precio moto') < 0) lvMigrar_(ss);
  let n = 0;
  Object.keys(P).slice(0, 80).forEach(nombre => {
    if (!D.servicios.some(s => s.nombre === nombre)) return;
    const o = { Servicio: nombre };
    LV_VEH.forEach(v => {
      if (!v.col || !(v.k in P[nombre])) return;
      const x = String(P[nombre][v.k] == null ? '' : P[nombre][v.k]).trim();
      o[v.col] = /^no\b/i.test(x) || x === '-' ? 'No' : (tuNum_(x) || '');
    });
    nlActualizar_(ss, 'Servicios', 'Servicio', o, false); n++;
  });
  return { ok: true, guardados: n };
}

// ── Router (desde tuManejar_) ──
function lvManejar_(q, b, T, ss, D, L, lock) {
  if (!D.lavadero) return null;
  const acc = String(b.accion || '');
  if (!/^panel_lv_/.test(acc)) return null;
  const r = f => ({ resp: f() });
  if (acc === 'panel_lv_tablero') return r(() => {
    if (nlEncabezados_(ss.getSheetByName('Turnos')).indexOf('Lavado') < 0) lock(() => lvMigrar_(ss));
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha || '')) ? String(b.fecha) : tuHoy_();
    return { ok: true, iso, label: tuEtiqueta_(iso), hoy: tuHoy_(), ahora: tuHora_(tuAhoraMin_()), turnos: lvTurnos_(ss, iso) };
  });
  if (acc === 'panel_lv_etapa') return r(() => lock(() => lvEtapa_(ss, b)));
  if (acc === 'panel_lv_patente') return r(() => lvBuscarPatente_(ss, b.patente));
  if (acc === 'panel_lv_ingreso') return r(() => lock(() => lvIngreso_(ss, D, L, b)));
  if (acc === 'panel_lv_precios') return r(() => lock(() => lvPrecios_(ss, D, b)));
  return { resp: { ok: false, error: 'Acción desconocida.' } };
}

// ── Diseño: azul petróleo y celeste agua, letra Manrope ──
const LV_CSS = `:root{--bg:#EEF2F5;--card:#fff;--ink:#0E1C26;--mut:#5D6B76;--line:#D5DEE5;--acc:#1478B8;--acc2:#DDEEF8}
body{font-family:Manrope,system-ui,sans-serif;font-size:15px}
h1,h2,.paso,.cat{font-family:Manrope,system-ui,sans-serif}
header{background:radial-gradient(120% 90% at 100% 0%,rgba(77,170,226,.28) 0,transparent 55%),linear-gradient(160deg,#0E1C26 0%,#13324A 100%)}
.panel{position:relative;z-index:1}header .tipo{color:#9CD3F2;letter-spacing:.2em}header h1{font-size:31px;font-weight:800;letter-spacing:-.6px}
.panel,.op,.elegido,.resumen,.caja-esp{border-radius:14px}.ic,.dia,.hora{border-radius:11px}
.ic{background:var(--acc2)}.op.sel{background:#F0F7FC}.dia.sel{background:var(--acc);border-color:var(--acc)}.dia.sel small{color:#D7ECF8}
.lv-pat{text-transform:uppercase;letter-spacing:.12em;font-weight:700}`;
function lvTema_(D) {
  return { color: '#0E1C26', fuente: 'family=Manrope:wght@400;500;600;700;800', css: LV_CSS,
    txt: { reservar: 'Reservar lavado', sub: 'Elegí tu vehículo, el lavado y el horario', quien: '¿En qué box?', primero: 'El primer box libre', primeroSub: 'Te damos el que esté disponible', prof: 'Box', otro: 'Reservar otro lavado' } };
}

// ── Página: vehículo primero, precios por vehículo, patente en los datos ──
function lvDatosPagina_(D) {
  const pv = {};
  D.servicios.filter(s => s.online).forEach(s => { if (Object.keys(s.pv || {}).length) pv[s.nombre] = s.pv; });
  return { veh: D.lvVeh || [{ k: 'auto', n: 'Auto', d: '' }], pv };
}
function lvPaginaJs_(D) {
  return 'var LV=' + tuJ_(lvDatosPagina_(D)) + ';(' + lvClientePagina_.toString() + ')();';
}
// Corre en el navegador (no en Apps Script). Usa D, E, $, esc, plata, pintar, api y cargar de la página.
function lvClientePagina_() {
  var TODOS = D.servicios.slice(), p0 = pintar, a0 = api, V = LV.veh, G2 = {};
  try { G2 = JSON.parse(localStorage.getItem('nl_lv_' + D.slug) || '{}'); } catch (e) {}
  function precio(s, k) { var p = LV.pv[s.nombre], x = p && p[k]; return x === -1 ? -1 : (x || s.precio); }
  function conPrecios(k) {
    return TODOS.filter(function (s) { return precio(s, k) !== -1; }).map(function (s) { var o = {}; for (var x in s) o[x] = s[x]; o.precio = precio(s, k); return o; });
  }
  function desde(k) { var m = 0; TODOS.forEach(function (s) { var p = precio(s, k); if (p > 0 && (!m || p < m)) m = p; }); return m; }
  var PASOS = { 'Servicio': 1, 'Día y horario': 2, 'Tus datos': 3 };
  function renumerar(f) {
    f.querySelectorAll('.paso').forEach(function (x) { var m = x.textContent.match(/^\d · (.*)$/); if (m && PASOS[m[1]]) x.textContent = (PASOS[m[1]] + (V.length > 1 ? 1 : 0)) + ' · ' + (m[1] === 'Servicio' ? 'Lavado' : m[1]); });
  }
  function extras(f) {
    if (V.length > 1 && E.veh) {
      var el = document.createElement('div'); el.className = 'elegido';
      el.innerHTML = '<span>Vehículo: <b>' + esc(E.veh.n) + '</b></span><button>Cambiar</button>';
      el.querySelector('button').onclick = function () { E.veh = null; E.serv = null; E.prof = null; E.dias = null; E.dia = null; E.hora = null; pintar(); };
      f.insertBefore(el, f.firstChild);
    }
    f.querySelectorAll('[data-x="prof"]').forEach(function (b) { b.parentNode.style.display = 'none'; });
    renumerar(f);
    f.querySelectorAll('.resumen span').forEach(function (s) { if (s.textContent === 'Con') s.textContent = 'Box'; });
    var res = f.querySelector('.resumen'), wa = $('#t-wa'), cum = $('#t-cd');
    if (cum) cum.closest('.campo').style.display = 'none'; // el cumpleaños no hace falta en un lavadero
    if (res && wa && $('#t-nom') && !$('#lv-pat')) {
      var d = document.createElement('div'), ref = wa.closest('.campo').nextSibling;
      d.innerHTML = '<div class="campo"><span>Patente</span><input id="lv-pat" class="lv-pat" maxlength="9" autocomplete="off" placeholder="AB 123 CD" value="' + esc(G2.pat || '') + '"></div>' +
        '<div class="campo"><span>Modelo y color (opcional)</span><input id="lv-mod" maxlength="40" placeholder="Ej.: Gol Trend gris" value="' + esc(G2.mod || '') + '"></div>';
      while (d.firstChild) wa.closest('.campo').parentNode.insertBefore(d.firstChild, ref);
      ['lv-pat', 'lv-mod'].forEach(function (id) { $('#' + id).oninput = function () { G2[id === 'lv-pat' ? 'pat' : 'mod'] = this.value; }; });
    }
  }
  pintar = function () {
    var f = $('#flujo');
    if (E.espera || E.cambio) { D.servicios = TODOS; p0(); return; }
    if (V.length > 1 && !E.veh) {
      D.servicios = TODOS; E.inicio = true;
      f.innerHTML = '<div class="paso">1 · Tu vehículo</div>' + V.map(function (v, i) {
        var m = desde(v.k);
        return '<button class="op" data-veh="' + i + '"><span><b>' + esc(v.n) + '</b><small>' + esc(v.d || '') + '</small></span><span class="pr">' + (m ? 'desde ' + plata(m) : '') + '</span></button>';
      }).join('');
      f.querySelectorAll('[data-veh]').forEach(function (b) { b.onclick = function () { E.veh = V[+b.dataset.veh]; E.serv = null; E.prof = null; pintar(); }; });
      return;
    }
    D.servicios = E.veh ? conPrecios(E.veh.k) : TODOS;
    if (E.serv) {
      var m = D.servicios.filter(function (s) { return s.nombre === E.serv.nombre; })[0]; if (m) E.serv = m;
      if (E.prof === null) E.prof = ''; // el box lo asigna el sistema: el primero libre
    }
    p0(); extras(f);
  };
  api = function (b) {
    if (b && b.accion === 'tu_reservar' && !b.cambiar) {
      var pat = $('#lv-pat') ? $('#lv-pat').value : '', mod = $('#lv-mod') ? $('#lv-mod').value : '';
      b.vehiculo = E.veh ? E.veh.k : 'auto'; b.patente = pat; b.modelo = mod;
      try { localStorage.setItem('nl_lv_' + D.slug, JSON.stringify({ pat: pat, mod: mod })); } catch (e) {}
    }
    return a0(b);
  };
  // Lista de precios: suma el precio de cada vehículo
  var ls = $('#lista-serv');
  if (ls && V.length > 1) ls.querySelectorAll('.op').forEach(function (o) {
    var n = o.querySelector('b'), s = n && TODOS.filter(function (x) { return x.nombre === n.textContent; })[0]; if (!s) return;
    var t = V.slice(1).map(function (v) { var p = precio(s, v.k); return p === -1 ? '' : v.n + ' ' + plata(p); }).filter(Boolean);
    var sm = o.querySelector('small'); if (sm && t.length) sm.innerHTML += '<br>' + esc(t.join(' · '));
  });
  addEventListener('hashchange', function () { if (location.hash === '#listo') document.querySelectorAll('#ok-res span').forEach(function (s) { if (s.textContent === 'Con') s.textContent = 'Box'; }); });
}

// ── Panel: pestaña Lavadero (se agrega antes de </body>) ──
function lvPanelUi_(D, L, k) {
  const datos = { veh: LV_VEH.map(v => ({ k: v.k, n: v.n })), boxes: D.profes.map(p => p.nombre), etapas: LV_ETAPAS,
    servicios: D.servicios.map(s => ({ n: s.nombre, precio: s.precio, pv: s.pv || {}, dur: s.dur })) };
  const css = `<style>
.lv-sec{max-width:1200px}.lv-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}.lv-top h2{font-size:15px;margin-right:auto}
.lv-top button{font-size:13px;font-weight:700;padding:9px 14px;border-radius:10px;border:1px solid var(--line);background:#fff}.lv-top .lv-si{background:var(--ink);color:#fff;border-color:var(--ink)}
.lv-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px}.lv-kp div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.lv-kp small{display:block;font-size:12px;color:var(--mut)}.lv-kp b{font-size:19px}
.lv-cols{display:grid;grid-template-columns:repeat(4,minmax(220px,1fr));gap:10px;align-items:start;overflow-x:auto}
.lv-col{background:rgba(0,0,0,.025);border-radius:14px;padding:8px;min-height:120px}.lv-col h3{font-size:13px;font-weight:800;display:flex;justify-content:space-between;padding:4px 6px 8px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
.lv-col h3 i{font-style:normal;background:#fff;border:1px solid var(--line);border-radius:99px;padding:0 8px;color:var(--ink)}
.lv-c{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 11px;margin-bottom:8px;font-size:13px;box-shadow:0 1px 0 rgba(0,0,0,.03)}
.lv-c .lv-pt{display:inline-block;font-weight:800;letter-spacing:.12em;border:1.5px solid var(--ink);border-radius:6px;padding:1px 7px;font-size:13px;background:#fff}
.lv-c .lv-hd{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px}.lv-c .lv-hr{color:var(--mut);font-weight:700;font-size:12px}
.lv-c .lv-sv{font-weight:700}.lv-c .lv-mt{color:var(--mut);font-size:12px;margin-top:2px}.lv-c .lv-bt{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.lv-c .lv-bt button,.lv-c .lv-bt a{font-size:12.5px;font-weight:700;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:#fff;text-decoration:none;color:inherit}
.lv-c .lv-bt .lv-si{background:var(--acc);border-color:var(--acc);color:#fff}.lv-c .lv-bt .lv-wa{background:#1F8F4E;border-color:#1F8F4E;color:#fff}
.lv-c.Listo{border-color:#9FD0B0;background:#F4FBF6}.lv-c.Entregado{opacity:.6}.lv-c.sena{border-style:dashed}
.lv-vacio{font-size:12.5px;color:var(--mut);padding:8px 6px}
.lv-modal{position:fixed;inset:0;background:rgba(14,28,38,.45);display:none;align-items:flex-end;justify-content:center;z-index:30}.lv-modal.on{display:flex}
.lv-caja{background:var(--bg);width:100%;max-width:460px;border-radius:18px 18px 0 0;padding:18px 16px 24px;max-height:92vh;overflow:auto}@media(min-width:700px){.lv-modal{align-items:center}.lv-caja{border-radius:18px}}
.lv-caja h3{font-size:18px;margin-bottom:12px}.lv-caja .pat{text-transform:uppercase;letter-spacing:.14em;font-weight:800;font-size:18px}
.lv-veh{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 8px}.lv-veh button{font-size:12.5px;font-weight:700;padding:8px 11px;border-radius:99px;border:1px solid var(--line);background:#fff}.lv-veh button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.lv-hint{font-size:12.5px;color:var(--mut);margin:-4px 0 10px;min-height:16px}
@media(max-width:900px){.lv-cols{grid-template-columns:repeat(4,78vw);scroll-snap-type:x mandatory}.lv-col{scroll-snap-align:start}}
</style>`;
  const html = `<div class="lv-modal" id="lv-m"><div class="lv-caja" id="lv-mc"></div></div>`;
  return css + html + '<script>var LVP=' + tuJ_(datos) + ';(' + lvClientePanel_.toString() + ')();</script>';
}
// Corre en el navegador del panel (no en Apps Script). Usa D, A, dia, $, esc, plata, api y pintar del panel.
function lvClientePanel_() {
  var vis = false, TB = null, timer = null, VK = 'auto';
  var main = document.querySelector('main'), tabs = document.querySelector('.tabs');
  var sec = document.createElement('div'); sec.id = 'lv-tab'; sec.className = 'lv-sec'; sec.style.display = 'none'; main.appendChild(sec);
  var ag = tabs.querySelector('[data-tab="agenda"]'), bt = document.createElement('button');
  bt.dataset.lv = '1'; bt.textContent = 'Lavadero'; ag.parentNode.insertBefore(bt, ag.nextSibling);
  bt.onclick = function () { mostrar(); };
  setTimeout(function () {
    tabs.querySelectorAll('button:not([data-lv])').forEach(function (b) {
      b.addEventListener('click', function () { vis = false; sec.style.display = 'none'; bt.classList.remove('on'); if (timer) { clearInterval(timer); timer = null; } });
    });
  }, 0);
  function mostrar() {
    vis = true;
    tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === bt); });
    Array.prototype.forEach.call(main.children, function (c) { c.style.display = c === sec ? '' : 'none'; });
    cargarT(); if (!timer) timer = setInterval(function () { if (vis && !document.hidden) cargarT(); }, 60000);
  }
  var p0 = pintar;
  pintar = function () { p0(); if (vis) cargarT(); };
  function fecha() { return (typeof dia !== 'undefined' && dia) || ''; }
  function cargarT() {
    api({ accion: 'panel_lv_tablero', fecha: fecha() }).then(function (r) { if (!r.ok) { sec.innerHTML = '<div class="err">' + esc(r.error || 'No se pudo cargar.') + '</div>'; return; } TB = r; dibujar(); })
      .catch(function () { if (!TB) sec.innerHTML = '<div class="lv-vacio">Sin conexión.</div>'; });
  }
  function msjListo(t) {
    var n = String(t.nombre || '').split(' ')[0], que = t.mod || (t.veh ? 'tu ' + t.veh.toLowerCase() : 'tu vehículo');
    if (/^patente /i.test(n)) n = '';
    return 'Hola' + (n ? ' ' + n : '') + ', te escribo de ' + D.nombre + '. Ya podés pasar a retirar ' + (t.mod ? 'tu ' + t.mod : que) + (t.pat ? ' (' + t.pat + ')' : '') + '.' + (t.precio ? ' Total: ' + plata(t.precio) + '.' : '') + ' ¡Gracias!';
  }
  function tarjeta(t) {
    var i = LVP.etapas.indexOf(t.etapa), sig = LVP.etapas[i + 1], ant = LVP.etapas[i - 1];
    var b = '';
    if (sig) b += '<button class="lv-si" data-lv-id="' + esc(t.id) + '" data-lv-et="' + esc(sig) + '">' + (sig === 'Lavando' ? 'Llegó, a lavar' : sig === 'Listo' ? 'Está listo' : 'Entregado') + '</button>';
    if (t.etapa === 'Listo' && t.wa) b += '<a class="lv-wa" target="_blank" rel="noopener" href="https://wa.me/' + esc(t.wa) + '?text=' + encodeURIComponent(msjListo(t)) + '">Avisar por WhatsApp</a>';
    if (ant) b += '<button data-lv-id="' + esc(t.id) + '" data-lv-et="' + esc(ant) + '" title="Volver al paso anterior">↩</button>';
    return '<div class="lv-c ' + esc(t.etapa) + (t.sena ? ' sena' : '') + '"><div class="lv-hd">' + (t.pat ? '<span class="lv-pt">' + esc(t.pat) + '</span>' : '<span class="lv-hr">Sin patente</span>') + '<span class="lv-hr">' + esc(t.hora) + (t.box ? ' · ' + esc(t.box) : '') + '</span></div>' +
      '<div class="lv-sv">' + esc(t.servicio) + (t.precio ? ' · ' + plata(t.precio) : '') + '</div><div class="lv-mt">' + esc([t.veh, t.mod].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="lv-mt">' + esc(t.nombre) + (t.sena ? ' · seña pendiente' : '') + '</div><div class="lv-bt">' + b + '</div></div>';
  }
  function dibujar() {
    var r = TB, cnt = {}, total = 0, hechos = 0;
    LVP.etapas.forEach(function (e) { cnt[e] = r.turnos.filter(function (t) { return t.etapa === e; }); });
    r.turnos.forEach(function (t) { total += t.precio || 0; if (t.etapa === 'Entregado') hechos += t.precio || 0; });
    var h = '<div class="lv-top"><h2>' + (r.iso === r.hoy ? 'Hoy · ' : '') + esc(r.label) + ' <small style="font-weight:500;color:var(--mut)">· ' + esc(r.ahora) + '</small></h2>' +
      (r.iso === r.hoy ? '<button class="lv-si" id="lv-nuevo">+ Llegó sin turno</button>' : '') + '<button id="lv-pre">Precios por vehículo</button><button id="lv-upd">Actualizar</button></div>';
    h += '<div class="lv-kp"><div><small>Vehículos del día</small><b>' + r.turnos.length + '</b></div><div><small>Lavando ahora</small><b>' + cnt['Lavando'].length + '</b></div><div><small>Listos para retirar</small><b>' + cnt['Listo'].length + '</b></div><div><small>Entregados</small><b>' + plata(hechos) + '</b><small>de ' + plata(total) + '</small></div></div>';
    h += '<div class="lv-cols">' + LVP.etapas.map(function (e) {
      return '<div class="lv-col"><h3>' + esc(e) + '<i>' + cnt[e].length + '</i></h3>' + (cnt[e].map(tarjeta).join('') || '<div class="lv-vacio">' + (e === 'Por llegar' ? 'No hay turnos por llegar.' : 'Vacío.') + '</div>') + '</div>';
    }).join('') + '</div>';
    sec.innerHTML = h;
    sec.querySelectorAll('[data-lv-et]').forEach(function (b) {
      b.onclick = function () {
        b.disabled = true; var id = b.dataset.lvId, et = b.dataset.lvEt;
        TB.turnos.forEach(function (t) { if (t.id === id) t.etapa = et; }); dibujar();
        api({ accion: 'panel_lv_etapa', id: id, etapa: et }).then(function (x) { if (!x.ok) alert(x.error || 'No se pudo cambiar.'); cargarT(); }).catch(cargarT);
      };
    });
    if ($('#lv-nuevo')) $('#lv-nuevo').onclick = nuevo;
    $('#lv-upd').onclick = cargarT; $('#lv-pre').onclick = precios;
  }
  function precios() {
    var vs = LVP.veh.slice(1);
    $('#lv-mc').innerHTML = '<h3>Precios por vehículo</h3><p style="font-size:13px;color:var(--mut);margin:-6px 0 12px">El precio de auto es el de la lista de servicios. Vacío = igual que el auto. Poné <b>No</b> si ese servicio no se hace para ese vehículo.</p>' +
      LVP.servicios.map(function (s, i) {
        return '<div style="background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px"><b style="font-size:14px">' + esc(s.n) + '</b> <small style="color:var(--mut)">· auto ' + plata(s.precio) + '</small>' +
          '<div style="display:grid;grid-template-columns:repeat(' + vs.length + ',1fr);gap:6px;margin-top:6px">' + vs.map(function (v) {
            var x = s.pv[v.k]; return '<label style="font-size:11.5px;color:var(--mut)">' + esc(v.n) + '<input data-pi="' + i + '" data-pk="' + v.k + '" inputmode="numeric" style="width:100%;margin-top:2px" value="' + (x === -1 ? 'No' : x ? x : '') + '"></label>';
          }).join('') + '</div></div>';
      }).join('') + '<div class="err" id="lv-pe"></div><div class="pie"><button class="btn sec" id="lv-x">Cancelar</button><button class="btn" id="lv-pok">Guardar precios</button></div>';
    $('#lv-m').classList.add('on');
    $('#lv-x').onclick = function () { $('#lv-m').classList.remove('on'); };
    $('#lv-pok').onclick = function () {
      var b = this, P = {};
      $('#lv-mc').querySelectorAll('[data-pi]').forEach(function (inp) { var s = LVP.servicios[+inp.dataset.pi]; (P[s.n] = P[s.n] || {})[inp.dataset.pk] = inp.value; });
      b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'panel_lv_precios', precios: P }).then(function (r) {
        if (!r.ok) { b.disabled = false; b.textContent = 'Guardar precios'; $('#lv-pe').textContent = r.error || 'No se pudo guardar.'; return; }
        LVP.servicios.forEach(function (s) { var p = P[s.n]; if (!p) return; Object.keys(p).forEach(function (k) { var v = String(p[k]).trim(); s.pv[k] = /^no/i.test(v) || v === '-' ? -1 : (+v.replace(/\D/g, '') || undefined); }); });
        b.textContent = 'Guardado'; setTimeout(function () { $('#lv-m').classList.remove('on'); }, 600);
      }).catch(function () { b.disabled = false; b.textContent = 'Guardar precios'; $('#lv-pe').textContent = 'Sin conexión.'; });
    };
  }
  function precioDe(s, k) { var x = s.pv[k]; return x === -1 ? -1 : (x || s.precio); }
  function servOpts() {
    return LVP.servicios.filter(function (s) { return precioDe(s, VK) !== -1; }).map(function (s) { var p = precioDe(s, VK); return '<option value="' + esc(s.n) + '">' + esc(s.n) + (p ? ' · ' + plata(p) : '') + '</option>'; }).join('');
  }
  function nuevo() {
    VK = 'auto';
    $('#lv-mc').innerHTML = '<h3>Llegó sin turno</h3>' +
      '<div class="campo"><span>Patente</span><input id="lv-p" class="pat" maxlength="9" autocomplete="off" placeholder="AB123CD"></div><div class="lv-hint" id="lv-h"></div>' +
      '<div class="campo"><span>Vehículo</span><div class="lv-veh" id="lv-v">' + LVP.veh.map(function (v) { return '<button type="button" data-k="' + v.k + '"' + (v.k === VK ? ' class="on"' : '') + '>' + esc(v.n) + '</button>'; }).join('') + '</div></div>' +
      '<div class="campo"><span>Servicio</span><select id="lv-s">' + servOpts() + '</select></div>' +
      '<div class="campo"><span>Box</span><select id="lv-b"><option value="">El primero libre</option>' + LVP.boxes.map(function (b) { return '<option>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><span>Modelo y color (opcional)</span><input id="lv-mo" maxlength="40" placeholder="Ej.: Corolla blanco"></div>' +
      '<div class="campo"><span>Nombre (opcional)</span><input id="lv-n" maxlength="60"></div>' +
      '<div class="campo"><span>WhatsApp (opcional, para avisarle cuando está listo)</span><input id="lv-w" inputmode="tel" placeholder="11 2345 6789"></div>' +
      '<div class="err" id="lv-e"></div><div class="pie"><button class="btn sec" id="lv-x">Cancelar</button><button class="btn" id="lv-ok">Entra a lavar</button></div>';
    $('#lv-m').classList.add('on');
    $('#lv-x').onclick = function () { $('#lv-m').classList.remove('on'); };
    $('#lv-m').onclick = function (e) { if (e.target.id === 'lv-m') $('#lv-m').classList.remove('on'); };
    function vehiculo(k) { VK = k; var sel = $('#lv-s').value; $('#lv-s').innerHTML = servOpts(); if (sel) $('#lv-s').value = sel; $('#lv-v').querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === k); }); }
    $('#lv-v').querySelectorAll('button').forEach(function (b) { b.onclick = function () { vehiculo(b.dataset.k); }; });
    var ult = '';
    $('#lv-p').oninput = function () {
      var p = this.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (p.length < 6 || p === ult) return; ult = p;
      api({ accion: 'panel_lv_patente', patente: p }).then(function (r) {
        if (!r.ok || ult !== p) return;
        if (!r.encontrado) { $('#lv-h').textContent = 'Patente nueva.'; return; }
        $('#lv-h').textContent = 'Ya vino ' + r.visitas + (r.visitas === 1 ? ' vez' : ' veces') + (r.ultimo ? ' · última: ' + r.ultimo : '') + (r.servicio ? ' (' + r.servicio + ')' : '') + '.';
        if (!$('#lv-n').value) $('#lv-n').value = r.nombre || '';
        if (!$('#lv-w').value) $('#lv-w').value = r.wa || '';
        if (!$('#lv-mo').value) $('#lv-mo').value = r.mod || '';
        vehiculo(r.veh || 'auto');
        if (r.servicio && LVP.servicios.some(function (s) { return s.n === r.servicio; })) $('#lv-s').value = r.servicio;
      });
    };
    $('#lv-ok').onclick = function () {
      var b = this, wa = $('#lv-w').value.replace(/\D/g, ''); if (wa.length === 10) wa = '549' + wa;
      b.disabled = true; b.textContent = 'Guardando…'; $('#lv-e').textContent = '';
      api({ accion: 'panel_lv_ingreso', patente: $('#lv-p').value, vehiculo: VK, servicio: $('#lv-s').value, box: $('#lv-b').value, modelo: $('#lv-mo').value, nombre: $('#lv-n').value, whatsapp: wa })
        .then(function (r) { if (!r.ok) { b.disabled = false; b.textContent = 'Entra a lavar'; $('#lv-e').textContent = r.error || 'No se pudo guardar.'; return; } $('#lv-m').classList.remove('on'); cargarT(); })
        .catch(function () { b.disabled = false; b.textContent = 'Entra a lavar'; $('#lv-e').textContent = 'Sin conexión. Probá de nuevo.'; });
    };
    setTimeout(function () { $('#lv-p').focus(); }, 50);
  }
  if (/[?&#]lavadero\b/.test(location.href)) mostrar();
}

// ── Bot (desde botContextoTurnos_) ──
function lvBotContexto_(D, ss) {
  const V = D.lvVeh || [LV_VEH[0]], lineas = [];
  if (V.length > 1) {
    lineas.push('\nPRECIOS SEGÚN EL VEHÍCULO (los de la lista de servicios son para auto)\n' + D.servicios.map(s =>
      '- ' + s.nombre + ': ' + V.map(v => { const p = lvPrecioV_(s, v.k); return v.n + ' ' + (p === -1 ? 'no se hace' : (s.desde ? 'desde ' : '') + tuPlata_(p)); }).join('; ')).join('\n'));
    lineas.push('Antes de dar un precio, preguntá qué vehículo es (' + V.map(v => v.n.toLowerCase()).join(', ') + ') y respondé con el precio de ese vehículo.');
  }
  lineas.push('\nLAVADERO: los "profesionales" son boxes de lavado. No preguntes por box: el sistema asigna el primero libre (en ver_horarios_libres y sacar_turno dejá el profesional vacío). ' +
    'Para sacar el turno pedí también la patente (si no la sabe, seguí igual). En sacar_turno poné en notas: "Vehículo: <tipo> · Patente: <patente> · <modelo y color si lo dijo>". ' +
    'Si preguntan cuándo está listo su auto, decí que le avisan por WhatsApp apenas esté listo para retirar.');
  return lineas.join('\n');
}

// ── Alta (desde alCrear_, después de cargar servicios y boxes) ──
function lvAlta_(ss, tipo, d, cfg) {
  if (!lvEs_(tipo)) return;
  try { lvPreparar_(ss.getId()); lvMigrar_(ss); } catch (e) { console.log('lv alta: ' + e); }
  cfg.turno_mensaje = '¡Listo! Te esperamos. Te avisamos por WhatsApp cuando tu vehículo esté listo para retirar.';
}

// ── Migración: columnas nuevas (solo locales de lavadero) ──
function lvMigrar_(ss) {
  const hecho = [].concat(
    tuAgregarCols_(ss, 'Servicios', LV_VEH.filter(v => v.col).map(v => v.col), { 'Precio SUV / pick-up': 150, 'Precio camioneta grande': 170, 'Precio moto': 110 }),
    tuAgregarCols_(ss, 'Turnos', LV_COLS_TURNOS, { 'Vehículo': 130, Patente: 100, 'Modelo y color': 150, Lavado: 100 }));
  return hecho;
}
// Suma "Lavadero de autos" a la lista de tipo de negocio de la planilla (para que se pueda elegir y escribir).
function lvPreparar_(id) {
  const ss = SpreadsheetApp.openById(id), out = [];
  const cf = ss.getSheetByName('Configuración'), v = cf.getDataRange().getValues();
  v.forEach((r, i) => { const j = r.indexOf('tipo_negocio'); if (j >= 0) { cf.getRange(i + 1, j + 2).clearDataValidations(); out.push('tipo ' + tuAmpliarLista_(cf.getRange(i + 1, j + 3), [LV_TIPO])); } });
  if (typeof catAplicar_ === 'function') { const t = (nlLeer_(ss, 'Configuración').find(r => r.Clave === 'tipo_negocio') || {}).Valor; if (lvEs_(t)) out.push('cat ' + catAplicar_(ss, t)); }
  return out.join(' ');
}
function lvMigrarTodo() {
  CacheService.getScriptCache().remove('tu_locales');
  const loc = tuLocales_();
  Object.keys(loc).forEach(slug => {
    try {
      const ss = SpreadsheetApp.openById(loc[slug].sheet), t = (nlLeer_(ss, 'Configuración').find(r => r.Clave === 'tipo_negocio') || {}).Valor;
      if (lvEs_(t)) Logger.log(slug + ': ' + lvMigrar_(ss).join(', '));
    } catch (e) { Logger.log(slug + ': ERROR ' + e); }
  });
}

// ── Demo "Lavadero Ficticio" (solo editor, datos ficticios) ──
function crearDemoLavadero() {
  const pr = PropertiesService.getScriptProperties();
  Logger.log('plantilla: ' + lvPreparar_(nlProp_('TURNOS_PLANTILLA_ID')));
  let id = nlProp_('LAVADERO_DEMO_ID');
  if (!id) { id = DriveApp.getFileById(nlProp_('TURNOS_PLANTILLA_ID')).makeCopy('Nodelico_Turnos_DEMO_Lavadero_Ficticio', DriveApp.getFolderById(FOLDER_ID)).getId(); pr.setProperty('LAVADERO_DEMO_ID', id); }
  tuMigrarFicha_(id); tuMigrarExtras_(id); tuMigrarFicha2_(id);
  const ss = SpreadsheetApp.openById(id), cid = 'TURN-DEMO-LAV', hoy = tuHoy_(), f = n => tuDdmm_(tuSumarDias_(hoy, n));
  let cod = nlProp_('LAVADERO_DEMO_PANEL'); if (!cod) { cod = Utilities.getUuid().replace(/-/g, '').slice(0, 10); pr.setProperty('LAVADERO_DEMO_PANEL', cod); }
  const cfg = { comercio_id: cid, nombre_local: 'Lavadero Ficticio', tipo_negocio: LV_TIPO, direccion: 'Av. Juan B. Justo 5100, Villa Crespo (dato ficticio)', instagram: '@lavadero.ficticio.demo',
    whatsapp_local: '5491100000800', telefono_encargado: '5491100000899', mod_turnos: 'Sí', turno_anticipacion_horas: 1, turno_dias_adelante: 14, turno_intervalo_min: 30, turno_cancelar_horas: 3,
    turno_mensaje: '¡Listo! Te esperamos. Te avisamos por WhatsApp cuando tu vehículo esté listo para retirar.', medios_pago: 'Efectivo, transferencia y Mercado Pago', codigo_panel: cod, mod_resena: 'Sí',
    mod_fidelizacion: 'Sí', fidelizacion_meta: 8, fidelizacion_premio: 'Un lavado exterior sin cargo', nombre_asistente: 'Lavadero', tono: 'Cercano', email_resumen: '' };
  lvPreparar_(id);
  Object.keys(cfg).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: cfg[k] }, false));
  lvPreparar_(id); lvMigrar_(ss);
  // [categoría, servicio, descripción, min, auto, SUV, camioneta grande, moto, boxes, volver (días), desde]
  [['Lavado', 'Lavado exterior', 'Carrocería, llantas y vidrios, secado a mano', 30, 9000, 11000, 13500, 6000, 'Todos', 15, false],
   ['Lavado', 'Lavado completo', 'Exterior + aspirado, tablero y vidrios por dentro', 60, 16000, 19000, 23000, 'No', 'Todos', 21, false],
   ['Lavado', 'Lavado de motor', 'Desengrasado y lavado del motor', 45, 14000, 16000, 18000, 'No', 'Box 1, Box 2', 90, false],
   ['Tapizados', 'Limpieza de tapizados', 'Asientos y alfombras con máquina, secado incluido', 120, 38000, 45000, 55000, 'No', 'Box 1, Box 2', 120, false],
   ['Detailing', 'Pulido y encerado', 'Corrección de rayones finos y cera protectora', 180, 65000, 78000, 92000, 'No', 'Box 3', 120, true],
   ['Detailing', 'Tratamiento cerámico', 'Protección de pintura de larga duración', 360, 180000, 210000, 240000, 'No', 'Box 3', 365, true]]
    .forEach(r => nlActualizar_(ss, 'Servicios', 'Servicio', { 'Categoría': r[0], Servicio: r[1], 'Descripción': r[2], 'Duración (min)': r[3], Precio: r[4], 'Precio SUV / pick-up': r[5],
      'Precio camioneta grande': r[6], 'Precio moto': r[7], Profesionales: r[8], 'Volver cada (días)': r[9], 'Precio desde': r[10], Online: true, Disponible: true, Ficha: 'General' }, true));
  const sem = '8-19', sab = '8-17', dom = '9-13';
  [['Box 1', 'Lavado y tapizados'], ['Box 2', 'Lavado y tapizados'], ['Box 3', 'Detailing']]
    .forEach(p => nlActualizar_(ss, 'Profesionales', 'Profesional', { Profesional: p[0], Especialidad: p[1], Lunes: sem, Martes: sem, 'Miércoles': sem, Jueves: sem, Viernes: sem, 'Sábado': sab, Domingo: p[0] === 'Box 3' ? '' : dom, Activo: true, 'Comisión %': 0 }, true));
  // [id, día, hora, min, servicio, box, nombre, wa, precio, estado, origen, vehículo, patente, modelo, lavado]
  [['T-LF-01', 0, '09:00', 30, 'Lavado exterior', 'Box 1', 'Martín Ficticio', '5491100000801', 9000, 'Llegó', 'Página', 'Auto', 'AB123CD', 'Gol Trend gris', 'Entregado'],
   ['T-LF-02', 0, '10:00', 60, 'Lavado completo', 'Box 2', 'Carla Demo', '5491100000802', 19000, 'Llegó', 'WhatsApp', 'SUV o pick-up', 'AE456FG', 'Ecosport blanca', 'Listo'],
   ['T-LF-03', 0, '10:30', 180, 'Pulido y encerado', 'Box 3', 'Diego Ejemplo', '5491100000803', 65000, 'Llegó', 'Página', 'Auto', 'AC789HJ', 'Corolla negro', 'Lavando'],
   ['T-LF-04', 0, '11:30', 30, 'Lavado exterior', 'Box 1', 'Laura Prueba', '5491100000804', 13500, 'Llegó', 'Página', 'Camioneta grande', 'AD321KL', 'Kangoo blanca', 'Lavando'],
   ['T-LF-05', 0, '16:00', 60, 'Lavado completo', 'Box 1', 'Pablo Ficticio', '5491100000805', 16000, 'Confirmado', 'WhatsApp', 'Auto', 'AF654MN', 'Cronos rojo', ''],
   ['T-LF-06', 0, '17:00', 45, 'Lavado de motor', 'Box 2', 'Sofía Demo', '5491100000806', 16000, 'Confirmado', 'Página', 'SUV o pick-up', 'AG987PQ', 'Hilux gris', ''],
   ['T-LF-07', 1, '09:30', 120, 'Limpieza de tapizados', 'Box 1', 'Martín Ficticio', '5491100000801', 38000, 'Confirmado', 'Página', 'Auto', 'AB123CD', 'Gol Trend gris', ''],
   ['T-LF-08', 2, '10:00', 30, 'Lavado exterior', 'Box 2', 'Nico Prueba', '5491100000807', 6000, 'Confirmado', 'WhatsApp', 'Moto', 'A123BCD', 'Honda Wave', ''],
   ['T-LF-H1', -16, '10:00', 30, 'Lavado exterior', 'Box 1', 'Martín Ficticio', '5491100000801', 9000, 'Llegó', 'Página', 'Auto', 'AB123CD', 'Gol Trend gris', 'Entregado'],
   ['T-LF-H2', -24, '12:00', 60, 'Lavado completo', 'Box 2', 'Carla Demo', '5491100000802', 19000, 'Llegó', 'WhatsApp', 'SUV o pick-up', 'AE456FG', 'Ecosport blanca', 'Entregado'],
   ['T-LF-H3', -30, '15:00', 30, 'Lavado exterior', 'Box 1', 'Julia Ejemplo', '5491100000808', 9000, 'Llegó', 'Página', 'Auto', 'AH111RS', 'Fiat Uno azul', 'Entregado']]
    .forEach(t => nlActualizar_(ss, 'Turnos', 'ID', { Comercio_ID: cid, ID: t[0], Fecha: f(t[1]), Hora: t[2], 'Duración (min)': t[3], Servicio: t[4], Profesional: t[5], Nombre: t[6], WhatsApp: t[7], Precio: t[8],
      Estado: t[9], Origen: t[10], Notas: [t[11], 'Patente ' + t[12], t[13]].join(' · '), 'Vehículo': t[11], Patente: t[12], 'Modelo y color': t[13], Lavado: t[14] }, true));
  [['5491100000801', 'Martín Ficticio', { Preferencias: 'Siempre pide sin silicona en el tablero', 'Cómo nos conoció': 'Pasó por la puerta' }], ['5491100000802', 'Carla Demo', { 'Cómo nos conoció': 'Instagram' }],
   ['5491100000803', 'Diego Ejemplo', { 'Cómo nos conoció': 'Google o Maps' }], ['5491100000804', 'Laura Prueba', { 'Cómo nos conoció': 'Recomendación' }],
   ['5491100000805', 'Pablo Ficticio', {}], ['5491100000806', 'Sofía Demo', {}], ['5491100000807', 'Nico Prueba', {}], ['5491100000808', 'Julia Ejemplo', { 'Cómo nos conoció': 'Instagram' }]]
    .forEach(c => nlActualizar_(ss, 'Clientes', 'WhatsApp', Object.assign({ Comercio_ID: cid, WhatsApp: c[0], Nombre: c[1], Consentimiento: 'Sí', Baja: 'No' }, c[2]), true));
  ss.rename('Nodelico_Turnos_DEMO_Lavadero_Ficticio');
  const lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlActualizar_(lc, 'Locales', 'Slug', { Slug: 'lavadero-ficticio', Nombre: 'Lavadero Ficticio (demo)', Planilla: id, Comercio_ID: cid, Activo: 'Sí', Alta: Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy'), Rubro: 'Turnos', WhatsApp_ID: 'PRUEBA-LAVADERO', Bot_activo: 'Sí' }, true);
  CacheService.getScriptCache().removeAll(['tu_locales', 'nl_locales', 'bot_locales']);
  Logger.log('ok ' + id + ' · página: ' + nlProp_('PUB_URL') + '?l=lavadero-ficticio · panel: ' + nlProp_('PANEL_URL') + '?l=lavadero-ficticio&k=' + cod);
}
