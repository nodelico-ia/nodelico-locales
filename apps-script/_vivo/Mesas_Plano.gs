// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Plano de mesas (7/12/2026): el salón dibujado en el panel de restaurantes.
// - Un plano por sector (Salón, Terraza, Barra…): mesas redondas, cuadradas o largas, con sus sillas,
//   barras con banquetas, plantas, zonas (Cocina, Entrada, Baños), paredes y puertas (simple, doble o corrediza).
// - 9/12: todo se agranda o achica arrastrando las manijas de las esquinas y los lados (con el mouse o el dedo).
// - Cada mesa muestra su estado en vivo: libre, ocupada (minutos y consumo), pidió la cuenta, llama al mozo
//   o reservada (hora y nombre). 12/12: verde libre, rojo ocupada (late si pide la cuenta o llama), amarillo reservada;
//   10 min antes de una reserva la mesa late en amarillo y sale un aviso arriba del panel para los mozos (en cualquier pestaña). Tocándola se abre, se carga un pedido, se cobra o se le asigna una reserva.
// - El dueño (o el encargado con permiso de Ajustes) la acomoda arrastrando; se guarda en la pestaña "Plano de mesas".
//   Las mesas nuevas del plano se suman solas a "Códigos de mesa".
// Acción: salon_plano (op ver | guardar). Ganchos en Resto_Plus.gs: rpPuede_ › mplPuede_, rpQue_ › mplQue_, rpPanel_ › mplPanel_.
// ════════════════════════════════════════════════════════════════════════════

var MPL_HOJA = 'Plano de mesas';
var MPL_COLS = ['Tipo', 'Mesa', 'Sector', 'X', 'Y', 'Forma', 'Lugares', 'Ancho', 'Alto', 'Texto', 'Giro'];
var MPL_TIPOS = ['Mesa', 'Barra', 'Planta', 'Zona', 'Pared', 'Puerta', 'Ventana', 'Baño', 'Sector']; // 10/12: ventanas y baños (los ve el cliente al reservar, Reserva_Mesa.gs)
var MPL_FORMAS = ['Redonda', 'Cuadrada', 'Larga'];
// Puertas: Simple (hoja a la izquierda), Simple espejada (a la derecha), Doble o Corrediza. Giro: hacia dónde abre (0, 90, 180, 270).
var MPL_PUERTAS = ['Simple', 'Simple espejada', 'Doble', 'Corrediza'];
function mplGiro_(v) { var n = Math.round((Number(v) || 0) / 90) * 90 % 360; return n < 0 ? n + 360 : n; }

if (typeof RP_ACC !== 'undefined') RP_ACC.salon_plano = function (b) { return mplPlano_(b); };
(function () {
  if (typeof EX_ACCIONES === 'undefined') return;
  EX_ACCIONES.salon_plano = function (b) {
    var op = String((b && b.op) || 'ver');
    if (typeof PP_MEMO !== 'undefined') PP_MEMO = op === 'ver' ? {} : null;
    try { return mplPlano_(b); } finally { if (typeof PP_MEMO !== 'undefined') PP_MEMO = null; }
  };
})();

function mplRol_() { return (typeof PP_ROL !== 'undefined' && PP_ROL) ? PP_ROL : { rol: 'Dueño', perms: [] }; }
function mplTiene_(x) { var p = mplRol_(); return p.rol === 'Dueño' || (p.perms || []).indexOf(x) >= 0; }
function mplPuedeEditar_() { var p = mplRol_(); return p.rol === 'Dueño' || (p.rol === 'Encargado' && (p.perms || []).indexOf('ajustes') >= 0); }
function mplNum_(v, min, max, def) { var n = Math.round(Number(v)); if (!isFinite(n)) return def; return Math.max(min, Math.min(max, n)); }

// Permisos (los llama rpPuede_): ver lo ven todos menos cocina; acomodar, el dueño o el encargado con Ajustes.
function mplPuede_(p, b) {
  var op = String(b.op || 'ver');
  if (p.rol === 'Dueño') return true;
  if (op === 'ver') return p.rol !== 'Cocina';
  return p.rol === 'Encargado' && (p.perms || []).indexOf('ajustes') >= 0;
}
function mplQue_(b, r) {
  if (String(b.accion || '') !== 'salon_plano') return null;
  var n = (b.plano && b.plano.items || []).filter(function (x) { return x && x.tipo === 'Mesa'; }).length;
  return ['Plano de mesas', 'Acomodó el plano (' + n + ' mesas' + (r && r.nuevas && r.nuevas.length ? ', nuevas: ' + r.nuevas.join(', ') : '') + ')'];
}

function mplPlano_(b) {
  var c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  var ss = c.ss, op = String(b.op || 'ver');
  if (op === 'guardar') {
    if (!mplPuedeEditar_()) return { ok: false, error: 'Solo el dueño acomoda el plano.' };
    var g = mplLimpiar_(b.plano || {});
    if (g.error) return { ok: false, error: g.error };
    var nuevas = ppLock_(function () { return mplGuardar_(ss, c.cfg || {}, g); });
    var r = mplVer_(ss); r.nuevas = nuevas; r.guardado = true; return r;
  }
  return mplVer_(ss);
}

// Valida lo que manda el navegador: números enteros, textos cortos, mesas sin repetir.
function mplLimpiar_(pl) {
  var sect = [], items = [], vistas = {};
  (pl.sectores || []).slice(0, 20).forEach(function (s) { s = ppTxt_(s, 30); if (s && sect.indexOf(s) < 0) sect.push(s); });
  if (!sect.length) sect.push('Salón');
  var lista = (pl.items || []).slice(0, 400);
  for (var i = 0; i < lista.length; i++) {
    var x = lista[i] || {}, tipo = MPL_TIPOS.indexOf(x.tipo) >= 0 && x.tipo !== 'Sector' ? x.tipo : null;
    if (!tipo) continue;
    var sec = ppTxt_(x.sector, 30); if (sect.indexOf(sec) < 0) sec = sect[0];
    var it = { tipo: tipo, sector: sec, x: mplNum_(x.x, 0, 4000, 0), y: mplNum_(x.y, 0, 4000, 0), w: mplNum_(x.w, 8, 1200, 80), h: mplNum_(x.h, 8, 1200, 80),
      lugares: mplNum_(x.lugares, 0, 40, 0), forma: MPL_FORMAS.indexOf(x.forma) >= 0 ? x.forma : '', texto: ppTxt_(x.texto, 30), mesa: '', giro: 0 };
    if (tipo === 'Puerta') { it.forma = MPL_PUERTAS.indexOf(x.forma) >= 0 ? x.forma : 'Simple'; it.giro = mplGiro_(x.giro); it.lugares = 0; }
    if (tipo === 'Pared' || tipo === 'Ventana') { it.forma = ''; it.lugares = 0; }
    if (tipo === 'Baño') { it.forma = ''; it.lugares = 0; it.texto = it.texto || 'Baños'; }
    if (tipo === 'Mesa') {
      var m = mplNum_(x.mesa, 0, 999, 0);
      if (!m) return { error: 'Hay una mesa sin número.' };
      if (vistas[m]) return { error: 'La mesa ' + m + ' está dos veces en el plano.' };
      vistas[m] = 1; it.mesa = m; it.forma = it.forma || 'Cuadrada';
      it.lugares = Math.max(1, it.lugares || 4);
    }
    items.push(it);
  }
  return { sectores: sect, items: items };
}

function mplGuardar_(ss, cfg, g) {
  var sh = ppHoja_(ss, MPL_HOJA, MPL_COLS, 'El plano del salón que se ve en el panel (pestaña Mesas). Se acomoda desde el panel: Mesas › Editar plano.');
  var h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  var filas = g.sectores.map(function (s) { return { Tipo: 'Sector', Sector: s }; }).concat(g.items.map(function (x) {
    return { Tipo: x.tipo, Mesa: x.mesa, Sector: x.sector, X: x.x, Y: x.y, Forma: x.forma, Lugares: x.lugares || '', Ancho: x.w, Alto: x.h, Texto: x.texto, Giro: x.giro || '' };
  }));
  var v = filas.map(function (o) { return h.map(function (k) { return o[k] === undefined ? '' : o[k]; }); });
  // Lo que sobra del plano anterior queda en blanco.
  var n = sh.getLastRow();
  for (var i = v.length; i < n - 3; i++) v.push(h.map(function () { return ''; }));
  if (v.length) sh.getRange(4, 1, v.length, h.length).setValues(v);
  // Mesas nuevas: se suman a Códigos de mesa (libres) para que se puedan abrir y tengan su QR.
  var hay = {}, nuevas = [];
  ppLeer_(ss, 'Códigos de mesa', true).forEach(function (r) { var m = ppPlata_(r.Mesa); if (m) hay[m] = 1; });
  g.items.forEach(function (x) {
    if (x.tipo !== 'Mesa' || hay[x.mesa]) return;
    nlAgregar_(ss, 'Códigos de mesa', { Comercio_ID: cfg.comercio_id || '', Mesa: x.mesa }, 'Mesa');
    hay[x.mesa] = 1; nuevas.push(x.mesa);
  });
  return nuevas;
}

function mplLeerPlano_(ss) {
  if (!ss.getSheetByName(MPL_HOJA)) return null;
  var sect = [], items = [];
  ppLeer_(ss, MPL_HOJA, true).forEach(function (r) {
    var tipo = String(r.Tipo || '').trim(), sec = String(r.Sector || '').trim();
    if (sec && sect.indexOf(sec) < 0) sect.push(sec);
    if (MPL_TIPOS.indexOf(tipo) < 0 || tipo === 'Sector') return;
    var it = { tipo: tipo, sector: sec || 'Salón', x: ppPlata_(r.X), y: ppPlata_(r.Y), w: ppPlata_(r.Ancho) || 80, h: ppPlata_(r.Alto) || 80,
      lugares: ppPlata_(r.Lugares), forma: String(r.Forma || ''), texto: String(r.Texto || ''), mesa: ppPlata_(r.Mesa) || '', giro: mplGiro_(r.Giro) };
    if (tipo === 'Mesa' && !it.mesa) return;
    items.push(it);
  });
  if (!sect.length && !items.length) return null;
  if (!sect.length) sect.push('Salón');
  return { sectores: sect, items: items };
}

// Plano + estado de cada mesa ahora.
function mplVer_(ss) {
  var ahora = Date.now(), hoy = ppInicioHoy_(), rol = mplRol_();
  var pl = mplLeerPlano_(ss);
  var esp = ss.getSheetByName('Espacios') ? ppLeer_(ss, 'Espacios').map(function (r) {
    return { sector: String(r.Sector || '').trim(), mesas: ppPlata_(r.Mesas), lugares: ppPlata_(r.Lugares) };
  }).filter(function (x) { return x.sector; }) : [];
  var cods = ppLeer_(ss, 'Códigos de mesa', true).filter(function (r) { return ppPlata_(r.Mesa); });
  var est = {};
  var uno = function (m) { return est[m] = est[m] || { abierta: false, desde: '', min: 0, total: 0, pedidos: 0, llamado: null, reservas: [], mozo: '', codigo: '' }; };
  cods.forEach(function (r) {
    var m = ppPlata_(r.Mesa), x = uno(m), cod = String(r['Código'] || '').replace(/\D/g, '');
    x.abierta = !!cod; x.codigo = cod;
    var d = String(r.Desde || ''); x.desde = d.replace(/^\d{2}\/\d{2}\/\d{4}\s*/, '');
    x.t0 = ppCuando_(d) || 0;
    if (x.abierta && x.t0) x.min = Math.max(0, Math.round((ahora - x.t0) / 6e4));
  });
  // Llamados de hoy sin atender (la cuenta pesa más que llamar al mozo).
  if (ss.getSheetByName('Mesas')) ppLeer_(ss, 'Mesas').forEach(function (r) {
    if (!r.ID || !/pendiente/i.test(r.Estado || '')) return;
    var t = ppCuando_(r['Fecha y hora']); if (t < hoy) return;
    var m = ppPlata_(r.Mesa); if (!m) return;
    var x = uno(m), cuenta = /cuenta/i.test(r.Pide || '');
    if (!x.llamado || (cuenta && x.llamado.pide !== 'Cuenta')) x.llamado = { id: String(r.ID), pide: cuenta ? 'Cuenta' : 'Mozo', pago: String(r.Pago || ''), hora: t ? ppHora_(t) : '' };
  });
  // Consumo de la mesa abierta: pedidos de mesa desde que se abrió (o de hoy, si no se sabe la hora).
  if (ss.getSheetByName('Pedidos')) ppPedidos_(ss, hoy).forEach(function (p) {
    if (!p.mesa || p.cancelado) return;
    var x = est[p.mesa]; if (!x || !x.abierta) return;
    if (x.t0 && p.t < x.t0 - 6e4) return;
    x.total += p.total; x.pedidos++;
    if (!x.t0 && !x.min) x.min = Math.max(0, Math.round((ahora - p.t) / 6e4));
  });
  // Reservas de hoy (solo el nombre de pila: el mozo también ve el plano).
  var sinMesa = [], puedeResv = mplTiene_('reservas') && rol.rol !== 'Mozo';
  if (ss.getSheetByName('Reservas')) ppLeer_(ss, 'Reservas').forEach(function (r) {
    if (!r.ID) return;
    var dia = ppCuando_(r.Fecha); if (!dia || dia < hoy || dia >= hoy + 864e5) return;
    var estado = String(r.Estado || ''); if (/lleg|no vino|cancel/i.test(estado)) return;
    var min = ppMinutos_(r.Hora), t = hoy + min * 6e4; if (t < ahora - 90 * 6e4) return;
    var o = { id: String(r.ID), hora: String(r.Hora || '').slice(0, 5), nombre: String(r.Nombre || '').split(' ')[0] || 'Sin nombre', personas: ppPlata_(r.Personas), sector: String(r.Sector || ''), t: t, en: Math.round((t - ahora) / 6e4) };
    var m = ppPlata_(r.Mesa);
    if (m) uno(m).reservas.push(o); else if (puedeResv) sinMesa.push(o);
  });
  Object.keys(est).forEach(function (k) { est[k].reservas.sort(function (a, b) { return a.t - b.t; }); delete est[k].t0; });
  if (typeof rpAsignaciones_ === 'function') try {
    var asig = rpAsignaciones_(ss, hoy);
    Object.keys(est).forEach(function (k) { if (est[k].abierta) est[k].mozo = rpMozoDe_(asig, +k, ahora); });
  } catch (e) { console.log('mp mozos: ' + e); }
  sinMesa.sort(function (a, b) { return a.t - b.t; });
  return { ok: true, ahora: ppHora_(ahora), plano: pl, espacios: esp, mesas: cods.map(function (r) { return ppPlata_(r.Mesa); }), estados: est,
    sinMesa: sinMesa, puedeEditar: mplPuedeEditar_(), puedeReservas: puedeResv, rol: rol.rol, ts: ahora };
}

// ── Panel: estilos y código del plano dentro de la pestaña Mesas ──
function mplPanel_(html, V, L) {
  try {
    if (!V || !V.ok || html.indexOf('id="t-mesas"') < 0) return html;
    var i = html.lastIndexOf('</body>');
    return html.slice(0, i) + '<style>' + MPL_CSS_ + '</style><script>(' + mplCliente_.toString() + ')();</script>' + html.slice(i);
  } catch (e) { console.log('mplPanel_: ' + e); return html; }
}

var MPL_CSS_ = [
  '#mpl{margin:4px 0 22px}',
  '.mpl-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px}',
  '.mpl-bar .izq,.mpl-bar .der{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
  '.mpl-seg{display:inline-flex;background:var(--line2);border-radius:99px;padding:3px}.mpl-seg button{font:inherit;font-size:13.5px;font-weight:700;border:0;background:none;padding:7px 15px;border-radius:99px;color:var(--mut);cursor:pointer}.mpl-seg button.on{background:#fff;color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.12)}',
  '.mpl-sects{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 10px;scrollbar-width:none}.mpl-sects::-webkit-scrollbar{display:none}',
  '.mpl-sec{flex:none;font:inherit;display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);background:#fff;border-radius:12px;padding:8px 13px;cursor:pointer;color:var(--ink2);font-size:14px;font-weight:700}',
  '.mpl-sec small{font-size:11.5px;font-weight:700;color:var(--mut);background:var(--line2);border-radius:99px;padding:2px 7px}',
  '.mpl-sec.on{background:var(--ink);border-color:var(--ink);color:#fff}.mpl-sec.on small{background:rgba(255,255,255,.16);color:#fff}.mpl-sec.mas{border-style:dashed;color:var(--mut)}',
  '.mpl-ley{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;font-weight:600;color:var(--mut);margin:0 2px 10px}.mpl-ley span{display:inline-flex;align-items:center;gap:6px}.mpl-ley i{width:10px;height:10px;border-radius:4px;display:inline-block}',
  '.mpl-piso{position:relative;border-radius:20px;border:1px solid var(--line);background-color:#FBF9F6;background-image:radial-gradient(rgba(35,31,28,.075) 1.1px,transparent 1.2px);background-size:22px 22px;overflow:auto;-webkit-overflow-scrolling:touch;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(35,31,28,.04)}',
  '.mpl-lienzo{position:relative}',
  '.mpl-it{position:absolute;box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}',
  '.mpl-m{display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;border:1.5px solid #E2D9CE;color:var(--ink);cursor:pointer;transition:transform .15s,box-shadow .15s,background .2s;box-shadow:0 1px 1px rgba(35,31,28,.04),0 6px 14px -10px rgba(35,31,28,.35);z-index:2}',
  '.mpl-m:hover{transform:translateY(-1px);box-shadow:0 10px 22px -12px rgba(35,31,28,.45)}',
  '.mpl-m.r{border-radius:50%}.mpl-m.c{border-radius:12px}',
  '.mpl-m .n{font-size:17px;font-weight:800;letter-spacing:-.02em;line-height:1}.mpl-m .s{font-size:10.5px;font-weight:700;margin-top:3px;opacity:.8;white-space:nowrap;line-height:1.15;text-align:center}.mpl-m .s2{font-size:10px;font-weight:600;opacity:.7;white-space:nowrap}',
  '.mpl-m .sil{position:absolute;border-radius:6px;background:#E6DED4;pointer-events:none}',
  // 12/12 colores pedidos por Facu: verde libre, rojo ocupada, amarillo reservada. Pedir la cuenta o llamar al mozo = rojo que late.
  '.mpl-m.lib{background:#E8F5EC;border-color:#3FA66A;color:#17603A}.mpl-m.lib .sil{background:#BFE3CC}',
  '.mpl-m.ocu,.mpl-m.cta,.mpl-m.lla{background:#D64541;border-color:#BF342F;color:#fff}.mpl-m.ocu .sil,.mpl-m.cta .sil,.mpl-m.lla .sil{background:#D64541;opacity:.45}',
  '.mpl-m.res{background:#F7C948;border-color:#DDA70F;color:#3D2C00}.mpl-m.res .sil{background:#F2D57A}',
  '.mpl-m.cta::after,.mpl-m.lla::after,.mpl-m.pronto::before{content:"";position:absolute;inset:-7px;border-radius:inherit;border:2px solid #BF342F;opacity:0;animation:mplLatido 1.8s ease-out infinite;pointer-events:none}',
  '.mpl-m.pronto::before{border:3px solid #F2B705;inset:-9px;animation-duration:1.4s}',
  '.mpl-m.pronto{box-shadow:0 0 0 3px #F7C948,0 10px 22px -10px rgba(120,90,0,.55)}',
  '.mpl-m .rp{position:absolute;bottom:-11px;left:50%;transform:translateX(-50%);height:22px;padding:0 8px;box-sizing:border-box;border-radius:99px;background:#F2B705;color:#3D2C00;font-size:10.5px;font-weight:800;display:flex;align-items:center;gap:4px;box-shadow:0 2px 6px rgba(0,0,0,.2);z-index:3;white-space:nowrap}',
  // Aviso de reserva por llegar: arriba del panel, en cualquier pestaña.
  '#mpl-av{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:45;width:min(560px,calc(100vw - 20px));display:grid;gap:8px;pointer-events:none}',
  '.mpl-av{pointer-events:auto;display:flex;align-items:center;gap:12px;background:#FFF8E1;border:1.5px solid #F2B705;border-left-width:6px;border-radius:14px;padding:10px 10px 10px 12px;box-shadow:0 14px 34px -14px rgba(60,40,0,.45);color:#3D2C00;font-size:14px;animation:mplEntra .3s cubic-bezier(.2,.8,.2,1)}',
  '.mpl-av .q{flex:none;width:42px;height:42px;border-radius:12px;background:#F7C948;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;line-height:1}.mpl-av .q small{font-size:9px;letter-spacing:.06em;text-transform:uppercase;opacity:.75}.mpl-av .q b{font-size:18px}',
  '.mpl-av .t{flex:1;min-width:0}.mpl-av .t b{font-size:14.5px}.mpl-av .t div{font-size:12.5px;font-weight:600;opacity:.8;margin-top:2px}.mpl-av .oc{color:#A3261F;font-weight:800;opacity:1}',
  '.mpl-av button{font:inherit;border:0;cursor:pointer;flex:none}.mpl-av .ver{background:#3D2C00;color:#fff;font-size:13px;font-weight:700;border-radius:10px;padding:8px 12px}.mpl-av .x{background:none;color:#3D2C00;font-size:20px;width:30px;height:30px;border-radius:50%;opacity:.6}',
  '@keyframes mplEntra{0%{opacity:0;transform:translateY(-12px)}100%{opacity:1;transform:none}}',
  '.mpl-av.mas{justify-content:center;font-size:12.5px;font-weight:700;padding:7px 12px;border-left-width:1.5px}',
  '@media (max-width:640px){#mpl-av{top:6px;gap:6px}.mpl-av{font-size:13px;gap:9px;padding:8px 8px 8px 10px}.mpl-av .q{width:36px;height:36px}.mpl-av .q b{font-size:16px}.mpl-av .t b{font-size:13.5px}.mpl-av .t div{font-size:12px}.mpl-av .ver{padding:7px 10px}.mpl-av .x{width:26px}}',
  '@keyframes mplLatido{0%{opacity:.75;transform:scale(.94)}100%{opacity:0;transform:scale(1.18)}}',
  '.mpl-m .mz{position:absolute;top:-9px;right:-9px;min-width:22px;height:22px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:#fff;color:var(--ink);font-size:10.5px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.18);z-index:3}',
  '.mpl-barra{background:linear-gradient(180deg,#5A4A3F,#463830);border-radius:10px;color:#F4ECE3;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;box-shadow:0 8px 18px -12px rgba(0,0,0,.6);z-index:1}',
  '.mpl-barra .ban{position:absolute;width:16px;height:16px;border-radius:50%;background:#fff;border:1.5px solid #D6CCC1;pointer-events:none}',
  '.mpl-planta{border-radius:50%;background:radial-gradient(circle at 35% 35%,#9CC59A,#5E8F5C);box-shadow:0 4px 10px -4px rgba(40,70,40,.6);z-index:1}',
  '.mpl-planta::before{content:"";position:absolute;inset:22%;border-radius:50%;background:radial-gradient(circle at 40% 40%,#B9DAB6,#77A874)}',
  '.mpl-zona{border:1.5px dashed #CDBFAF;border-radius:14px;background:rgba(237,229,219,.45);color:#8A7B6C;display:flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;text-align:center;padding:4px;z-index:0}',
  '.mpl-pared{background:#3E342D;border-radius:3px;box-shadow:0 2px 6px -3px rgba(0,0,0,.5);z-index:1}',
  '.mpl-ventana{background:#E6F1F9;border:1.5px solid #86ABC8;border-radius:3px;z-index:1}.mpl-ventana::after{content:"";position:absolute;left:0;right:0;top:50%;height:1px;background:#86ABC8;pointer-events:none}.mpl-ventana.v::after{left:50%;right:auto;top:0;bottom:0;width:1px;height:auto}',
  '.mpl-bano{border:1.5px solid #C9D3DA;border-radius:12px;background-color:#F2F6F8;background-image:linear-gradient(#E2E9EE 1px,transparent 1px),linear-gradient(90deg,#E2E9EE 1px,transparent 1px);background-size:14px 14px;color:#5D7181;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;text-align:center;z-index:0}.mpl-bano svg{fill:currentColor;pointer-events:none}',
  '.mpl-puerta{z-index:1;color:#6B5B4E}.mpl-puerta svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}',
  '.mpl-puerta .tx{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#8A7B6C;white-space:nowrap;pointer-events:none;background:rgba(251,249,246,.85);padding:1px 5px;border-radius:5px}',
  '.mpl-vacio{padding:46px 20px;text-align:center;color:var(--mut);font-weight:600}',
  '.mpl-aviso{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:12px;font-size:14px;color:var(--ink2)}',
  '.mpl-sueltas{margin-top:10px;font-size:13px;color:var(--mut);font-weight:600}.mpl-sueltas button{font:inherit;font-size:12.5px;font-weight:700;border:1px solid var(--line);background:#fff;border-radius:99px;padding:5px 11px;margin:4px 4px 0 0;cursor:pointer;color:var(--ink)}',
  // Edición
  '.mpl-ed .mpl-it{cursor:grab;touch-action:none}.mpl-ed .mpl-it.sel{outline:2px solid var(--acc);outline-offset:4px;z-index:6}.mpl-ed .mpl-m:hover{transform:none}',
  '.mpl-ed .mpl-puerta.sel,.mpl-ed .mpl-pared.sel,.mpl-ed .mpl-ventana.sel{outline-offset:2px}',
  // Manijas para agrandar o achicar (como en Paint o Photoshop): el área que se toca es más grande que el puntito.
  '.mpl-h{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;box-sizing:border-box;background:#fff;border:2px solid var(--acc);border-radius:4px;z-index:8;touch-action:none;box-shadow:0 1px 4px rgba(0,0,0,.25)}',
  '.mpl-h::before{content:"";position:absolute;inset:-10px}',
  '.mpl-h.nw,.mpl-h.se{cursor:nwse-resize}.mpl-h.ne,.mpl-h.sw{cursor:nesw-resize}.mpl-h.n,.mpl-h.s{cursor:ns-resize}.mpl-h.e,.mpl-h.w{cursor:ew-resize}',
  '.mpl-medida{position:absolute;left:50%;top:100%;margin-top:12px;transform:translateX(-50%);background:var(--ink);color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:7px;white-space:nowrap;pointer-events:none;z-index:9}',
  '@media (pointer:coarse){.mpl-h{width:18px;height:18px;margin:-9px 0 0 -9px}.mpl-h::before{inset:-12px}}',
  '.mpl-herr{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.mpl-herr button{font:inherit;display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);background:#fff;border-radius:12px;padding:8px 12px;font-size:13.5px;font-weight:700;color:var(--ink);cursor:pointer}',
  '.mpl-herr button svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8}',
  '.mpl-insp{margin-top:12px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px;display:flex;flex-wrap:wrap;gap:14px 18px;align-items:flex-end}',
  '.mpl-insp label{display:block;font-size:11.5px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}',
  '.mpl-insp input.in,.mpl-insp select.in{margin:0;width:auto;min-width:70px;padding:8px 10px}',
  '.mpl-paso{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:12px;overflow:hidden}.mpl-paso button{font:inherit;border:0;background:#fff;width:38px;height:38px;font-size:18px;font-weight:700;cursor:pointer;color:var(--ink)}.mpl-paso b{min-width:34px;text-align:center;font-size:15px}',
  '.mpl-insp .mpl-seg button{padding:7px 12px}',
  '.mpl-pie{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}',
  // Ficha de la mesa
  '.mpl-velo{position:fixed;inset:0;background:rgba(25,21,18,.42);z-index:60;opacity:0;pointer-events:none;transition:opacity .2s}.mpl-velo.on{opacity:1;pointer-events:auto}',
  '.mpl-ficha{position:fixed;z-index:61;background:#fff;box-shadow:0 24px 60px -20px rgba(0,0,0,.45);transition:transform .25s cubic-bezier(.2,.8,.2,1),opacity .2s;opacity:0;pointer-events:none;max-height:86vh;overflow:auto}',
  '.mpl-ficha.on{opacity:1;pointer-events:auto}',
  '@media (min-width:701px){.mpl-ficha{top:50%;left:50%;width:420px;border-radius:22px;transform:translate(-50%,-46%)}.mpl-ficha.on{transform:translate(-50%,-50%)}}',
  '@media (max-width:700px){.mpl-ficha{left:0;right:0;bottom:0;border-radius:22px 22px 0 0;transform:translateY(30px);padding-bottom:env(safe-area-inset-bottom)}.mpl-ficha.on{transform:none}}',
  '.mpl-fc{padding:20px 20px 18px}.mpl-fc .cab{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.mpl-fc h3{margin:0;font-size:22px;letter-spacing:-.02em}.mpl-fc .mpl-sub{color:var(--mut);font-size:13.5px;font-weight:600;margin-top:3px}',
  '.mpl-fc .x{border:0;background:var(--line2);width:34px;height:34px;border-radius:50%;font-size:20px;cursor:pointer;color:var(--ink2);flex:none}',
  '.mpl-chip{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:800;border-radius:99px;padding:5px 11px;margin-top:12px}',
  '.mpl-datos{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0 4px}.mpl-datos div{background:var(--line2);border-radius:12px;padding:10px 11px}.mpl-datos span{display:block;font-size:11px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.05em}.mpl-datos b{font-size:17px;letter-spacing:-.01em}',
  '.mpl-cod{display:flex;align-items:center;justify-content:space-between;border:1px dashed var(--line);border-radius:12px;padding:10px 12px;margin-top:10px;font-size:13px;color:var(--mut);font-weight:600}.mpl-cod b{font-size:22px;letter-spacing:.18em;color:var(--ink)}',
  '.mpl-alerta{border-radius:12px;padding:11px 12px;margin-top:12px;font-weight:700;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:10px}',
  '.mpl-rv{margin-top:12px}.mpl-rv h4{margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}.mpl-rv .f{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-top:1px solid var(--line2);font-size:14px}',
  '.mpl-acc{display:grid;gap:8px;margin-top:16px}.mpl-acc .btn{justify-content:center;width:100%;box-sizing:border-box}',
  '@media (max-width:640px){.mpl-m .n{font-size:15px}.mpl-m .s{font-size:9.5px}.mpl-herr button span{display:none}.mpl-herr button{padding:9px}.mpl-datos b{font-size:15px}}'
].join('\n');

// ── Código del navegador (se inyecta como texto; usa api, esc, estado, nuevoPedido, cargarParte del panel) ──
function mplCliente_() {
  var sec = document.getElementById('t-mesas'), grid = document.getElementById('ms');
  if (!sec || !grid || document.getElementById('mpl')) return;
  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var aviso = function (t) { if (typeof estado === 'function') estado(t); };
  var pesos = function (n) { return '$' + Math.round(Number(n) || 0).toLocaleString('es-AR'); };
  var mins = function (m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
  var copia = function (o) { return JSON.parse(JSON.stringify(o)); };
  var SVG = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var ICO = { red: SVG('<circle cx="12" cy="12" r="6.5"/>'), cua: SVG('<rect x="6" y="6" width="12" height="12" rx="2"/>'), lar: SVG('<rect x="3" y="8" width="18" height="8" rx="2"/>'),
    bar: SVG('<path d="M3 9h18v4H3z"/><circle cx="6" cy="17" r="1.6"/><circle cx="12" cy="17" r="1.6"/><circle cx="18" cy="17" r="1.6"/>'), pla: SVG('<path d="M12 21v-7"/><path d="M12 14c-4 0-6-3-6-7 4 0 6 3 6 7zM12 14c4 0 6-3 6-7-4 0-6 3-6 7z"/>'),
    zon: SVG('<rect x="3.5" y="5" width="17" height="14" rx="2" stroke-dasharray="3 2.5"/>'),
    pue: SVG('<path d="M3 20h4M17 20h4"/><path d="M7 20V6"/><path d="M7 6a14 14 0 0 1 14 14" stroke-dasharray="2.5 2"/>'), par: SVG('<rect x="3" y="10" width="18" height="4" rx="1" fill="currentColor"/>'),
    ven: SVG('<rect x="3" y="9.5" width="18" height="5" rx="1"/><path d="M3 12h18"/>'), ban: SVG('<circle cx="8" cy="5.5" r="1.6"/><path d="M6.5 9h3l.8 5H9v5H7v-5H5.7z"/><circle cx="16" cy="5.5" r="1.6"/><path d="M14.5 9h3l1.6 6h-2v4h-2v-4h-2z"/>'), lapiz: SVG('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>') };

  var R = null, SECT = '', MODO = 'ver', ED = null, SEL = -1, VISTA = 'plano', TIMER = null, SUCIO = false;
  try { VISTA = localStorage.getItem('mp_vista') || 'plano'; } catch (x) {}

  // Estructura: barra (Plano | Lista, Editar), sectores, leyenda y piso. La lista de siempre queda debajo para quien la prefiera.
  var cont = document.createElement('div'); cont.id = 'mpl';
  var acc = sec.querySelector('.acc');
  sec.insertBefore(cont, grid);
  var ayuda = sec.querySelector('.ayuda');

  function vista(v) {
    VISTA = v; try { localStorage.setItem('mp_vista', v); } catch (x) {}
    grid.style.display = v === 'lista' ? '' : 'none';
    if (ayuda) ayuda.style.display = v === 'lista' ? '' : 'none';
    dibujar();
    if (v === 'plano' && !R) cargar();
  }

  function cargar() {
    return api({ accion: 'salon_plano' }).then(function (r) {
      if (!r || !r.ok) { if (!R) cont.innerHTML = barra() + '<div class="mpl-vacio">' + e((r && r.error) || 'No se pudo cargar el plano.') + '</div>'; ligar(); return; }
      var sinPlano = !r.plano; R = r; R.auto = sinPlano; if (sinPlano) R.plano = auto(r);
      if (r.ts) DESFASE = r.ts - Date.now();
      FIRMA = firma();
      if (MODO === 'ver') dibujar();
      avisos();
    }).catch(function () {});
  }

  // Sin plano guardado: uno de ejemplo con las mesas de Códigos de mesa repartidas por los sectores de Espacios.
  function auto(r) {
    var es = (r.espacios || []).filter(function (x) { return x.sector; });
    var sects = es.length ? es.map(function (x) { return x.sector; }) : ['Salón'];
    var items = [], mesas = (r.mesas || []).slice().sort(function (a, b) { return a - b; });
    var conMesas = es.filter(function (x) { return x.mesas > 0; }), tot = conMesas.reduce(function (s, x) { return s + x.mesas; }, 0);
    var cupo = {}, k = 0;
    if (tot) { conMesas.forEach(function (x, i) { cupo[x.sector] = i === conMesas.length - 1 ? mesas.length - k : Math.round(mesas.length * x.mesas / tot); k += cupo[x.sector]; }); }
    else cupo[sects[0]] = mesas.length;
    var i = 0;
    sects.forEach(function (s) {
      var n = cupo[s] || 0, col = 0, fila = 0;
      for (var j = 0; j < n && i < mesas.length; j++, i++) {
        var forma = j % 3 === 2 ? 'Redonda' : 'Cuadrada', t = tam(forma, 4);
        items.push({ tipo: 'Mesa', mesa: mesas[i], sector: s, forma: forma, lugares: 4, x: 60 + col * 150 + (84 - t.w) / 2, y: 60 + fila * 150 + (84 - t.h) / 2, w: t.w, h: t.h });
        if (++col === 3) { col = 0; fila++; }
      }
      var e2 = es.filter(function (x) { return x.sector === s; })[0];
      if (e2 && !e2.mesas && e2.lugares) {
        var lg = Math.min(16, e2.lugares);
        items.push({ tipo: 'Barra', sector: s, x: 60, y: 60, w: Math.max(200, lg * 42 + 30), h: 54, lugares: lg, texto: 'Barra' });
      }
    });
    return { sectores: sects, items: items };
  }

  function tam(forma, n) {
    n = Math.max(1, n || 4);
    if (forma === 'Redonda') { var d = n <= 2 ? 66 : n <= 4 ? 84 : n <= 6 ? 104 : n <= 8 ? 120 : 136; return { w: d, h: d }; }
    if (forma === 'Cuadrada') { var c = n <= 2 ? 66 : n <= 4 ? 80 : 104; return { w: c, h: c }; }
    var lado = n >= 6 ? n - 2 : n, por = Math.ceil(lado / 2);
    return { w: Math.max(110, por * 40 + 34), h: 78 };
  }

  // Minutos que faltan para una reserva, con el reloj del servidor (el del celular puede estar corrido).
  var DESFASE = 0;
  function faltan(r) { return r.t ? Math.round((r.t - (Date.now() + DESFASE)) / 6e4) : r.en; }
  var PRONTO = 10, TARDE = 20; // aviso desde 10 min antes hasta 20 min después de la hora (si no los marcaron como llegados)
  function reservaYa(m) {
    var x = (R && R.estados || {})[m] || {};
    return (x.reservas || []).filter(function (r) { var f = faltan(r); return f <= PRONTO && f >= -TARDE; })[0] || null;
  }
  function estadoDe(m) {
    var x = (R.estados || {})[m] || {};
    if (x.llamado && x.llamado.pide === 'Cuenta') return 'cta';
    if (x.llamado) return 'lla';
    if (x.abierta) return 'ocu';
    if ((x.reservas || []).some(function (r) { return faltan(r) <= 120; })) return 'res';
    return 'lib';
  }
  var NOM = { lib: 'Libre', ocu: 'Ocupada', cta: 'Pidió la cuenta', lla: 'Llama al mozo', res: 'Reservada' };
  // [fondo, borde, texto, fondo del chip, texto del chip]
  var COL = { lib: ['#E8F5EC', '#3FA66A', '#17603A', '#E3F3E9', '#17603A'], ocu: ['#D64541', '#BF342F', '#fff', '#FBE3E1', '#A3261F'], cta: ['#D64541', '#BF342F', '#fff', '#FBE3E1', '#A3261F'], lla: ['#D64541', '#BF342F', '#fff', '#FBE3E1', '#A3261F'], res: ['#F7C948', '#DDA70F', '#3D2C00', '#FDF3D2', '#6B4E00'] };

  function plano() { return MODO === 'editar' ? ED : R.plano; }
  function enSector(s) { return plano().items.map(function (x, i) { x._i = i; return x; }).filter(function (x) { return x.sector === s; }); }

  function barra() {
    var h = '<div class="mpl-bar"><div class="izq"><div class="mpl-seg" id="mpl-v"><button data-v="plano"' + (VISTA === 'plano' ? ' class="on"' : '') + '>Plano</button><button data-v="lista"' + (VISTA === 'lista' ? ' class="on"' : '') + '>Lista</button></div></div><div class="der" id="mpl-der"></div></div>';
    return h;
  }

  function dibujar() {
    if (VISTA === 'lista') { cont.innerHTML = barra(); ligar(); if (acc) cont.querySelector('#mpl-der').appendChild(acc); return; }
    if (!R) { cont.innerHTML = barra() + '<div class="mpl-piso"><div class="mpl-vacio">Cargando el plano…</div></div>'; ligar(); if (acc) cont.querySelector('#mpl-der').appendChild(acc); return; }
    var P = plano();
    if (P.sectores.indexOf(SECT) < 0) SECT = P.sectores[0];
    var h = barra();
    if (MODO === 'ver' && R.auto && R.puedeEditar) h += '<div class="mpl-aviso"><span>Armamos un plano de ejemplo con tus ' + (R.mesas || []).length + ' mesas. Acomodalo igual que tu local: arrastrá las mesas, cambiá su forma y sumá sectores.</span><button class="btn acc chico" id="mpl-ed2">Acomodar plano</button></div>';
    // Sectores con cuántas mesas libres tiene cada uno.
    h += '<div class="mpl-sects">' + P.sectores.map(function (s) {
      var ms = P.items.filter(function (x) { return x.sector === s && x.tipo === 'Mesa'; });
      var lib = MODO === 'ver' ? ms.filter(function (x) { return estadoDe(x.mesa) === 'lib'; }).length : 0;
      return '<button class="mpl-sec' + (s === SECT ? ' on' : '') + '" data-s="' + e(s) + '">' + e(s) + '<small>' + (MODO === 'ver' ? lib + '/' + ms.length + ' libres' : ms.length + ' mesas') + '</small></button>';
    }).join('') + (MODO === 'editar' ? '<button class="mpl-sec mas" id="mpl-ns">+ Sector</button>' : '') + '</div>';
    if (MODO === 'ver') h += '<div class="mpl-ley">' + ['lib', 'ocu', 'res'].map(function (k) { return '<span><i style="background:' + COL[k][0] + ';border:1.5px solid ' + COL[k][1] + '"></i>' + NOM[k] + '</span>'; }).join('') +
      '<span><i style="background:#D64541;box-shadow:0 0 0 2px #fff,0 0 0 3.5px #BF342F"></i>Late: pide la cuenta o llama</span><span><i style="background:#fff;box-shadow:0 0 0 2px #F2B705"></i>Reserva en ' + PRONTO + ' min</span></div>';
    else h += herramientas();
    h += '<div class="mpl-piso' + (MODO === 'editar' ? ' mpl-ed' : '') + '" id="mpl-piso"><div class="mpl-lienzo" id="mpl-lz"></div></div>';
    if (MODO === 'ver') {
      var ubic = {}; R.plano.items.forEach(function (x) { if (x.tipo === 'Mesa') ubic[x.mesa] = 1; });
      var sueltas = (R.mesas || []).filter(function (m) { return !ubic[m]; });
      if (sueltas.length) h += '<div class="mpl-sueltas">Fuera del plano: ' + sueltas.map(function (m) { return '<button data-sm="' + m + '">Mesa ' + m + '</button>'; }).join('') + '</div>';
    } else h += '<div id="mpl-insp"></div><div class="mpl-pie"><button class="btn sec" id="mpl-cancel">Cancelar</button><button class="btn acc" id="mpl-guardar">Guardar plano</button></div>';
    cont.innerHTML = h;
    ligar();
    if (acc && MODO === 'ver') cont.querySelector('#mpl-der').appendChild(acc);
    if (MODO === 'ver' && R.puedeEditar && !R.auto) { var b = document.createElement('button'); b.className = 'btn sec'; b.id = 'mpl-ed'; b.innerHTML = ICO.lapiz.replace('<svg ', '<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.9;margin-right:6px;vertical-align:-3px" ') + 'Editar plano'; b.onclick = editar; cont.querySelector('#mpl-der').appendChild(b); }
    lienzo();
    if (MODO === 'editar') inspector();
  }

  function herramientas() {
    var b = function (id, ico, t) { return '<button data-add="' + id + '" title="' + t + '">' + ico + '<span>' + t + '</span></button>'; };
    return '<div class="mpl-herr">' + b('Redonda', ICO.red, 'Mesa redonda') + b('Cuadrada', ICO.cua, 'Mesa cuadrada') + b('Larga', ICO.lar, 'Mesa larga') + b('Barra', ICO.bar, 'Barra') + b('Planta', ICO.pla, 'Planta') + b('Zona', ICO.zon, 'Zona') + b('Puerta', ICO.pue, 'Puerta') + b('Ventana', ICO.ven, 'Ventana') + b('Pared', ICO.par, 'Pared') + b('Baño', ICO.ban, 'Baños') + '</div>';
  }

  // Dibuja el sector elegido. En vista se encuadra a lo que hay; editando, deja lugar alrededor para acomodar.
  var ESC = 1, OX = 0, OY = 0;
  function lienzo() {
    var lz = document.getElementById('mpl-lz'), piso = document.getElementById('mpl-piso'); if (!lz) return;
    var its = enSector(SECT), ed = MODO === 'editar';
    if (!its.length && !ed) { lz.innerHTML = '<div class="mpl-vacio">Este sector todavía no tiene mesas.' + (R.puedeEditar ? ' Tocá Editar plano para sumarlas.' : '') + '</div>'; lz.style.width = ''; lz.style.height = ''; return; }
    var x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
    its.forEach(function (x) { x0 = Math.min(x0, x.x); y0 = Math.min(y0, x.y); x1 = Math.max(x1, x.x + x.w); y1 = Math.max(y1, x.y + x.h); });
    var pad = 44;
    if (ed) { x0 = 0; y0 = 0; x1 = Math.max(x1 + 160, 760); y1 = Math.max(y1 + 140, 520); pad = 0; }
    else { x0 -= pad; y0 -= pad; x1 += pad; y1 += pad; }
    var bw = x1 - x0, bh = y1 - y0, cw = piso.clientWidth || 600;
    var s = cw / bw, movil = cw < 560;
    s = Math.min(s, ed ? 1.1 : 1.35); s = Math.max(s, movil ? 0.5 : 0.55);
    ESC = s; OX = x0; OY = y0;
    lz.style.width = Math.max(bw * s, cw - 2) + 'px'; lz.style.height = Math.max(bh * s, ed ? 300 : 220) + 'px';
    lz.innerHTML = its.map(function (x) { return pieza(x, s); }).join('');
    lz.querySelectorAll('.mpl-it').forEach(function (el) {
      var i = +el.getAttribute('data-i');
      if (ed) mover(el, i);
      else if (el.classList.contains('mpl-m')) el.onclick = function () { ficha(+el.getAttribute('data-m')); };
    });
    if (ed && SEL >= 0) { var se = lz.querySelector('[data-i="' + SEL + '"]'); if (se) { se.classList.add('sel'); manijas(se, SEL); } }
  }

  function pieza(x, s) {
    var L = (x.x - OX) * s, T = (x.y - OY) * s, W = x.w * s, H = x.h * s;
    var st = 'left:' + L + 'px;top:' + T + 'px;width:' + W + 'px;height:' + H + 'px';
    if (x.tipo === 'Planta') return '<div class="mpl-it mpl-planta" data-i="' + x._i + '" style="' + st + '"></div>';
    if (x.tipo === 'Pared') return '<div class="mpl-it mpl-pared" data-i="' + x._i + '" style="' + st + '"></div>';
    if (x.tipo === 'Ventana') return '<div class="mpl-it mpl-ventana' + (x.h > x.w ? ' v' : '') + '" data-i="' + x._i + '" style="' + st + '" title="Ventana"></div>';
    if (x.tipo === 'Baño') { var tb2 = Math.round(Math.min(24, 20 * s + 4)); return '<div class="mpl-it mpl-bano" data-i="' + x._i + '" style="' + st + ';font-size:' + Math.max(9, Math.min(12, 11 * s)) + 'px">' + (Math.min(W, H) > 34 ? '<svg viewBox="0 0 24 24" width="' + tb2 + '" height="' + tb2 + '" aria-hidden="true"><circle cx="7" cy="4.5" r="2"/><path d="M5 8h4l1 7H8.5v6h-3v-6H4z"/><circle cx="17" cy="4.5" r="2"/><path d="M15 8h4l2 8h-2.5v5h-3v-5H13z"/></svg>' : '') + (W > 60 && H > 44 ? '<span>' + e(x.texto || 'Baños') + '</span>' : '') + '</div>'; }
    if (x.tipo === 'Puerta') return '<div class="mpl-it mpl-puerta" data-i="' + x._i + '" style="' + st + '">' + puerta(x, W, H) + (x.texto && Math.max(W, H) >= 56 ? '<span class="tx"' + (x.giro % 180 ? ' style="writing-mode:vertical-rl"' : '') + '>' + e(x.texto) + '</span>' : '') + '</div>';
    if (x.tipo === 'Zona') return '<div class="mpl-it mpl-zona" data-i="' + x._i + '" style="' + st + ';font-size:' + Math.max(9, Math.min(13, 12 * s)) + 'px">' + e(x.texto || 'Zona') + '</div>';
    if (x.tipo === 'Barra') {
      var n = x.lugares || 0, ban = '', hor = x.w >= x.h, tb = Math.max(10, 16 * s);
      for (var j = 0; j < n; j++) {
        var f = (j + .5) / n;
        ban += '<span class="ban" style="width:' + tb + 'px;height:' + tb + 'px;' + (hor ? 'left:' + (f * W - tb / 2) + 'px;bottom:' + (-tb - 7 * s) + 'px' : 'top:' + (f * H - tb / 2) + 'px;right:' + (-tb - 7 * s) + 'px') + '"></span>';
      }
      return '<div class="mpl-it mpl-barra" data-i="' + x._i + '" style="' + st + '">' + (W > 90 && H > 26 ? e(x.texto || 'Barra') : '') + ban + '</div>';
    }
    var k = MODO === 'ver' ? estadoDe(x.mesa) : 'lib', es = (R.estados || {})[x.mesa] || {};
    var pr = MODO === 'ver' ? reservaYa(x.mesa) : null;
    var cls = 'mpl-it mpl-m ' + (x.forma === 'Redonda' ? 'r' : 'c') + (MODO === 'ver' ? ' ' + k : '') + (pr ? ' pronto' : '');
    var sub = '', sub2 = '';
    if (MODO === 'ver') {
      if (k === 'cta') sub = 'Cuenta';
      else if (k === 'lla') sub = 'Llama';
      else if (k === 'ocu') { sub = es.min ? mins(es.min) : 'Abierta'; if (es.total) sub2 = pesos(es.total); }
      else if (k === 'res') { var rv = pr || es.reservas[0]; sub = rv.hora; sub2 = rv.nombre; }
      else sub = x.lugares + ' lug.';
    } else sub = x.lugares + ' lug.';
    var chico = Math.min(W, H) < 62;
    var mz = MODO === 'ver' && es.mozo && k !== 'lib' && k !== 'res' ? '<span class="mz" title="' + e(es.mozo) + '">' + e(es.mozo.slice(0, 2).toUpperCase()) + '</span>' : '';
    if (pr) { var f = faltan(pr); mz += '<span class="rp">' + e(pr.hora) + ' · ' + (f > 0 ? 'en ' + f + ' min' : f === 0 ? 'ahora' : 'tarde ' + (-f) + ' min') + '</span>'; }
    return '<div class="' + cls + '" data-i="' + x._i + '" data-m="' + x.mesa + '" role="button" tabindex="0" aria-label="Mesa ' + x.mesa + ', ' + NOM[k] + '" style="' + st + '">' +
      sillas(x, W, H, s) + '<span class="n">' + x.mesa + '</span>' + (sub ? '<span class="s">' + e(sub) + '</span>' : '') + (sub2 && !chico ? '<span class="s2">' + e(sub2) + '</span>' : '') + mz + '</div>';
  }

  // Puerta como en un plano de arquitecto: el vano sobre la pared, la hoja y el arco de apertura.
  // Se dibuja con la pared arriba (u a lo largo, v hacia adentro) y después se gira según x.giro.
  function puerta(x, W, H) {
    var g = x.giro || 0, A = g % 180 ? H : W, B = g % 180 ? W : H;
    var P = function (u, v) {
      var q = g === 0 ? [u, v] : g === 180 ? [W - u, H - v] : g === 90 ? [W - v, u] : [v, H - u];
      return q[0].toFixed(1) + ',' + q[1].toFixed(1);
    };
    var arco = function (cu, du, r1, r2) { var p = []; for (var k = 0; k <= 16; k++) { var a = k / 16 * Math.PI / 2; p.push(P(cu + du * r1 * Math.cos(a), r2 * Math.sin(a))); } return p.join(' '); };
    var o = '<svg aria-hidden="true">';
    o += '<line x1="' + P(0, 0).split(',')[0] + '" y1="' + P(0, 0).split(',')[1] + '" x2="' + P(A, 0).split(',')[0] + '" y2="' + P(A, 0).split(',')[1] + '" stroke="#FBF9F6" stroke-width="6"/>';
    var tope = function (u) { var a = P(u, -3).split(','), b = P(u, 3).split(','); return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="#3E342D" stroke-width="4" stroke-linecap="round"/>'; };
    o += tope(0) + tope(A);
    var hoja = function (u0, u1, v1) { var a = P(u0, 0).split(','), b = P(u1, v1).split(','); return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'; };
    var curva = function (pts) { return '<polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3" opacity=".75"/>'; };
    if (x.forma === 'Corrediza') {
      var t = Math.min(6, B / 2);
      o += '<polygon points="' + [P(0, 2), P(A * .56, 2), P(A * .56, 2 + t), P(0, 2 + t)].join(' ') + '" fill="currentColor" opacity=".85"/>';
      o += '<polygon points="' + [P(A * .44, 2 + t), P(A, 2 + t), P(A, 2 + 2 * t), P(A * .44, 2 + 2 * t)].join(' ') + '" fill="none" stroke="currentColor" stroke-width="1.4"/>';
    } else if (x.forma === 'Doble') {
      o += hoja(0, 0, B) + curva(arco(0, 1, A / 2, B)) + hoja(A, A, B) + curva(arco(A, -1, A / 2, B));
    } else if (x.forma === 'Simple espejada') {
      o += hoja(A, A, B) + curva(arco(A, -1, A, B));
    } else {
      o += hoja(0, 0, B) + curva(arco(0, 1, A, B));
    }
    return o + '</svg>';
  }

  // Sillas alrededor: en ronda para las redondas; por lado para las cuadradas y largas.
  function sillas(x, W, H, s) {
    var n = x.lugares || 0, out = '', lg = Math.max(12, 22 * s), gr = Math.max(5, 8 * s), sep = Math.max(4, 6 * s);
    var silla = function (cx, cy, rot) { return '<span class="sil" style="width:' + lg + 'px;height:' + gr + 'px;left:' + (cx - lg / 2) + 'px;top:' + (cy - gr / 2) + 'px;transform:rotate(' + rot + 'deg)"></span>'; };
    if (x.forma === 'Redonda') {
      var r = W / 2 + sep + gr / 2;
      for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; out += silla(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a), a * 180 / Math.PI + 90); }
      return out;
    }
    // a y b: lados largos; i y d: cabeceras. En las largas, desde 6 lugares va una silla en cada cabecera.
    var hor = W >= H, lados = { a: 0, b: 0, i: 0, d: 0 };
    if (x.forma === 'Cuadrada') { var ord = ['a', 'b', 'i', 'd']; for (var j = 0; j < n; j++) lados[ord[j % 4]]++; }
    else { var resto = n; if (n >= 6) { lados.i = 1; lados.d = 1; resto -= 2; } lados.a = Math.ceil(resto / 2); lados.b = resto - lados.a; }
    var d = sep + gr / 2, fila = function (cant, largo) { var l = []; for (var k = 0; k < cant; k++) l.push((k + .5) / cant * largo); return l; };
    if (hor) {
      fila(lados.a, W).forEach(function (p) { out += silla(p, -d, 0); });
      fila(lados.b, W).forEach(function (p) { out += silla(p, H + d, 0); });
      fila(lados.i, H).forEach(function (p) { out += silla(-d, p, 90); });
      fila(lados.d, H).forEach(function (p) { out += silla(W + d, p, 90); });
    } else {
      fila(lados.a, H).forEach(function (p) { out += silla(-d, p, 90); });
      fila(lados.b, H).forEach(function (p) { out += silla(W + d, p, 90); });
      fila(lados.i, W).forEach(function (p) { out += silla(p, -d, 0); });
      fila(lados.d, W).forEach(function (p) { out += silla(p, H + d, 0); });
    }
    return out;
  }

  function ligar() {
    cont.querySelectorAll('#mpl-v button').forEach(function (b) { b.onclick = function () { if (MODO === 'editar') return; vista(b.getAttribute('data-v')); }; });
    cont.querySelectorAll('.mpl-sec[data-s]').forEach(function (b) {
      b.onclick = function () { SECT = b.getAttribute('data-s'); SEL = -1; dibujar(); };
      if (MODO === 'editar') b.ondblclick = function () { renombrar(b.getAttribute('data-s')); };
    });
    cont.querySelectorAll('[data-sm]').forEach(function (b) { b.onclick = function () { ficha(+b.getAttribute('data-sm')); }; });
    var x;
    if ((x = document.getElementById('mpl-ed2'))) x.onclick = editar;
    if ((x = document.getElementById('mpl-ns'))) x.onclick = nuevoSector;
    if ((x = document.getElementById('mpl-cancel'))) x.onclick = function () { if (SUCIO && x.getAttribute('data-ok') !== '1') { x.setAttribute('data-ok', '1'); x.textContent = '¿Descartar cambios?'; return; } MODO = 'ver'; ED = null; SEL = -1; SUCIO = false; dibujar(); };
    if ((x = document.getElementById('mpl-guardar'))) x.onclick = guardar;
    cont.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { agregar(b.getAttribute('data-add')); }; });
  }

  // ── Edición ──
  function editar() { MODO = 'editar'; ED = copia(R.plano); SEL = -1; SUCIO = !!R.auto; dibujar(); }
  function libre(w, h) {
    var its = enSector(SECT);
    for (var y = 40; y < 1400; y += 30) for (var x = 40; x < 860 - w; x += 30) {
      if (!its.some(function (o) { return x < o.x + o.w + 30 && x + w + 30 > o.x && y < o.y + o.h + 30 && y + h + 30 > o.y; })) return { x: x, y: y };
    }
    return { x: 40, y: 40 };
  }
  function proxima() { var m = 0; ED.items.forEach(function (x) { if (x.tipo === 'Mesa') m = Math.max(m, +x.mesa || 0); }); (R.mesas || []).forEach(function (n) { m = Math.max(m, n); }); return m + 1; }
  function agregar(que) {
    var it;
    if (que === 'Barra') it = { tipo: 'Barra', lugares: 6, w: 6 * 42 + 30, h: 54, texto: 'Barra' };
    else if (que === 'Planta') it = { tipo: 'Planta', w: 46, h: 46 };
    else if (que === 'Zona') it = { tipo: 'Zona', w: 180, h: 110, texto: 'Cocina' };
    else if (que === 'Puerta') it = { tipo: 'Puerta', forma: 'Simple', giro: 0, w: 80, h: 80, texto: 'Entrada' };
    else if (que === 'Pared') it = { tipo: 'Pared', w: 300, h: 12 };
    else if (que === 'Ventana') it = { tipo: 'Ventana', w: 160, h: 12 };
    else if (que === 'Baño') it = { tipo: 'Baño', w: 120, h: 100, texto: 'Baños' };
    else { var t = tam(que, que === 'Larga' ? 6 : 4); it = { tipo: 'Mesa', forma: que, lugares: que === 'Larga' ? 6 : 4, w: t.w, h: t.h, mesa: siguienteSuelta() || proxima() }; }
    var p = libre(it.w, it.h); it.x = p.x; it.y = p.y; it.sector = SECT;
    ED.items.push(it); SEL = ED.items.length - 1; SUCIO = true; dibujar();
    var el = document.querySelector('#mpl-lz [data-i="' + SEL + '"]'); if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
  // Si hay mesas en Códigos de mesa que no están en el plano, la nueva toma ese número primero.
  function siguienteSuelta() { var u = {}; ED.items.forEach(function (x) { if (x.tipo === 'Mesa') u[x.mesa] = 1; }); return (R.mesas || []).filter(function (m) { return !u[m]; }).sort(function (a, b) { return a - b; })[0]; }

  function mover(el, i) {
    var ini = null;
    el.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); var x = ED.items[i];
      ini = { px: ev.clientX, py: ev.clientY, x: x.x, y: x.y, mov: false };
      el.setPointerCapture(ev.pointerId); el.style.cursor = 'grabbing'; el.style.zIndex = 5;
      if (SEL !== i) { SEL = i; document.querySelectorAll('#mpl-lz .sel').forEach(function (z) { z.classList.remove('sel'); }); document.querySelectorAll('#mpl-lz .mpl-h').forEach(function (z) { z.remove(); }); el.classList.add('sel'); manijas(el, i); inspector(); }
    });
    el.addEventListener('pointermove', function (ev) {
      if (!ini) return;
      var dx = (ev.clientX - ini.px) / ESC, dy = (ev.clientY - ini.py) / ESC;
      if (!ini.mov && Math.abs(dx) + Math.abs(dy) < 4) return;
      ini.mov = true;
      var x = ED.items[i];
      x.x = Math.max(0, Math.round((ini.x + dx) / 10) * 10); x.y = Math.max(0, Math.round((ini.y + dy) / 10) * 10);
      el.style.left = (x.x - OX) * ESC + 'px'; el.style.top = (x.y - OY) * ESC + 'px';
    });
    var fin = function () { if (!ini) return; var m = ini.mov; ini = null; el.style.cursor = ''; el.style.zIndex = ''; if (m) { SUCIO = true; lienzo(); } };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
  }

  // Manijas en las esquinas y los lados de lo elegido: se arrastran para agrandar o achicar.
  // Mesas redondas y plantas mantienen la proporción; en las demás, las esquinas con Shift también.
  var MIN = { Mesa: 40, Barra: 40, Planta: 24, Zona: 40, Pared: 8, Puerta: 30, Ventana: 8, 'Baño': 40 };
  function manijas(el, i) {
    var x = ED.items[i]; if (!x) return;
    el.querySelectorAll('.mpl-h,.mpl-medida').forEach(function (z) { z.remove(); });
    var fija = (x.tipo === 'Mesa' && x.forma === 'Redonda') || x.tipo === 'Planta';
    var lados = fija ? ['nw', 'ne', 'se', 'sw'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    if (x.tipo === 'Pared' || x.tipo === 'Ventana') lados = x.w >= x.h ? ['w', 'e'] : ['n', 's'];
    var pos = { nw: [0, 0], n: [50, 0], ne: [100, 0], e: [100, 50], se: [100, 100], s: [50, 100], sw: [0, 100], w: [0, 50] };
    lados.forEach(function (d) {
      var h = document.createElement('span'); h.className = 'mpl-h ' + d; h.setAttribute('aria-label', 'Agrandar o achicar');
      h.style.left = pos[d][0] + '%'; h.style.top = pos[d][1] + '%';
      el.appendChild(h);
      estirar(h, el, i, d, fija);
    });
  }
  function estirar(h, el, i, d, fija) {
    var ini = null, med = null;
    h.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var x = ED.items[i];
      ini = { px: ev.clientX, py: ev.clientY, x: x.x, y: x.y, w: x.w, h: x.h };
      try { h.setPointerCapture(ev.pointerId); } catch (z) {}
      med = document.createElement('span'); med.className = 'mpl-medida'; el.appendChild(med); medida();
    });
    function medida() { var x = ED.items[i]; if (med) med.textContent = (x.tipo === 'Mesa' ? 'Mesa ' + x.mesa + ' · ' : '') + x.w + ' × ' + x.h; }
    h.addEventListener('pointermove', function (ev) {
      if (!ini) return;
      var x = ED.items[i], min = MIN[x.tipo] || 30, r10 = function (n) { return Math.round(n / 10) * 10; };
      var dx = (ev.clientX - ini.px) / ESC, dy = (ev.clientY - ini.py) / ESC;
      var izq = d.indexOf('w') >= 0, der = d.indexOf('e') >= 0, arr = d.indexOf('n') >= 0, aba = d.indexOf('s') >= 0;
      var w = ini.w + (der ? dx : izq ? -dx : 0), hh = ini.h + (aba ? dy : arr ? -dy : 0);
      if ((fija || ev.shiftKey) && d.length === 2) { var f = Math.max(w / ini.w, hh / ini.h); w = ini.w * f; hh = ini.h * f; }
      var lin = x.tipo === 'Pared' || x.tipo === 'Ventana';
      w = Math.max(min, Math.min(1200, lin && !(izq || der) ? ini.w : r10(w) || min));
      hh = Math.max(min, Math.min(1200, lin && !(arr || aba) ? ini.h : r10(hh) || min));
      if (fija) { var m = Math.max(w, hh); w = m; hh = m; }
      x.w = w; x.h = hh;
      x.x = Math.max(0, izq ? ini.x + ini.w - w : ini.x);
      x.y = Math.max(0, arr ? ini.y + ini.h - hh : ini.y);
      // Se redibuja la pieza conservando las manijas (para no perder el dedo o el mouse).
      var tmp = document.createElement('div'); tmp.innerHTML = pieza(x, ESC); var nu = tmp.firstChild;
      el.className = nu.className + ' sel'; el.setAttribute('style', nu.getAttribute('style'));
      Array.prototype.slice.call(el.childNodes).forEach(function (c) { if (!c.classList || (!c.classList.contains('mpl-h') && !c.classList.contains('mpl-medida'))) el.removeChild(c); });
      var primera = el.firstChild;
      Array.prototype.slice.call(nu.childNodes).forEach(function (c) { el.insertBefore(c, primera); });
      medida();
    });
    var fin = function () { if (!ini) return; var x = ED.items[i], cambio = x.w !== ini.w || x.h !== ini.h; ini = null; if (med) med.remove(); med = null; if (cambio) { SUCIO = true; lienzo(); inspector(); } };
    h.addEventListener('pointerup', fin); h.addEventListener('pointercancel', fin);
  }

  function inspector() {
    var c = document.getElementById('mpl-insp'); if (!c) return;
    var x = ED.items[SEL];
    if (!x || x.sector !== SECT) { c.innerHTML = '<div class="mpl-insp" style="color:var(--mut);font-size:14px;font-weight:600">Tocá una mesa, puerta o forma para elegirla. Arrastrala para moverla y estirá los cuadraditos de las esquinas o los lados para agrandarla o achicarla. Doble toque en un sector para renombrarlo.</div>'; return; }
    var paso = function (id, v) { return '<div class="mpl-paso"><button data-p="' + id + '" data-d="-1" aria-label="Menos">−</button><b>' + v + '</b><button data-p="' + id + '" data-d="1" aria-label="Más">+</button></div>'; };
    var h = '<div class="mpl-insp">';
    if (x.tipo === 'Mesa') {
      h += '<div><label for="mpl-num">Mesa</label><input class="in" id="mpl-num" inputmode="numeric" value="' + x.mesa + '" style="width:76px"></div>';
      h += '<div><label>Lugares</label>' + paso('lug', x.lugares) + '</div>';
      h += '<div><label>Forma</label><div class="mpl-seg" id="mpl-fo">' + ['Redonda', 'Cuadrada', 'Larga'].map(function (f) { return '<button data-f="' + f + '"' + (x.forma === f ? ' class="on"' : '') + '>' + f + '</button>'; }).join('') + '</div></div>';
    } else if (x.tipo === 'Barra') {
      h += '<div><label>Banquetas</label>' + paso('lug', x.lugares) + '</div><div><label>Largo</label>' + paso('lar', Math.round(Math.max(x.w, x.h) / 10)) + '</div>';
    } else if (x.tipo === 'Zona' || x.tipo === 'Baño') {
      h += '<div><label for="mpl-tx">Nombre</label><input class="in" id="mpl-tx" maxlength="24" value="' + e(x.texto) + '" style="width:140px"></div><div><label>Ancho</label>' + paso('an', Math.round(x.w / 10)) + '</div><div><label>Alto</label>' + paso('al', Math.round(x.h / 10)) + '</div>';
    } else if (x.tipo === 'Puerta') {
      var simple = x.forma === 'Simple' || x.forma === 'Simple espejada';
      h += '<div><label for="mpl-tx">Nombre</label><input class="in" id="mpl-tx" maxlength="24" value="' + e(x.texto) + '" placeholder="Entrada, Cocina, Baño…" style="width:150px"></div>';
      h += '<div><label>Tipo</label><div class="mpl-seg" id="mpl-pt">' + [['Simple', 'Simple'], ['Doble', 'Doble'], ['Corrediza', 'Corrediza']].map(function (f) { return '<button data-pt="' + f[0] + '"' + ((f[0] === 'Simple' ? simple : x.forma === f[0]) ? ' class="on"' : '') + '>' + f[1] + '</button>'; }).join('') + '</div></div>';
      h += '<div><label>Ancho</label>' + paso('pan', Math.round((x.giro % 180 ? x.h : x.w) / 10)) + '</div>';
      if (simple) h += '<div><button class="btn sec chico" id="mpl-es">Cambiar bisagra</button></div>';
    } else if (x.tipo === 'Pared' || x.tipo === 'Ventana') {
      h += '<div><label>Largo</label>' + paso('lar', Math.round(Math.max(x.w, x.h) / 10)) + '</div><div><label>Grosor</label>' + paso('gro', Math.round(Math.min(x.w, x.h))) + '</div>';
    } else h += '<div><label>Planta</label><span style="font-size:14px;color:var(--mut)">Decoración</span></div>';
    var otros = ED.sectores.filter(function (s) { return s !== SECT; });
    if (otros.length) h += '<div><label for="mpl-ms">Pasar a</label><select class="in" id="mpl-ms"><option value="">—</option>' + otros.map(function (s) { return '<option>' + e(s) + '</option>'; }).join('') + '</select></div>';
    h += '<div style="display:flex;gap:8px;margin-left:auto">' + (x.tipo !== 'Planta' ? '<button class="btn sec chico" id="mpl-gi">Girar</button>' : '') + (x.tipo === 'Mesa' ? '<button class="btn sec chico" id="mpl-du">Duplicar</button>' : '') + '<button class="btn sec chico" id="mpl-qu" style="color:var(--redt)">Quitar</button></div></div>';
    c.innerHTML = h;
    var cambio = function () { SUCIO = true; lienzo(); };
    var rehacer = function () { var t = tam(x.forma, x.lugares), vert = x.h > x.w && x.forma === 'Larga'; x.w = vert ? t.h : t.w; x.h = vert ? t.w : t.h; };
    var num = document.getElementById('mpl-num');
    if (num) num.oninput = function () { var n = parseInt(num.value.replace(/\D/g, ''), 10) || 0; if (!n) return; var otra = ED.items.some(function (o, j) { return j !== SEL && o.tipo === 'Mesa' && +o.mesa === n; }); num.style.borderColor = otra ? 'var(--redt)' : ''; if (otra) return; x.mesa = n; cambio(); };
    c.querySelectorAll('[data-p]').forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute('data-p'), d = +b.getAttribute('data-d');
        if (p === 'lug') { x.lugares = Math.max(x.tipo === 'Barra' ? 0 : 1, Math.min(x.tipo === 'Barra' ? 24 : 20, (x.lugares || 0) + d)); if (x.tipo === 'Mesa') rehacer(); }
        if (p === 'lar') { var hor = x.w >= x.h, v = Math.max(80, Math.min(1000, (hor ? x.w : x.h) + d * 20)); if (hor) x.w = v; else x.h = v; }
        if (p === 'an') x.w = Math.max(40, Math.min(1000, x.w + d * 20));
        if (p === 'al') x.h = Math.max(40, Math.min(1000, x.h + d * 20));
        if (p === 'gro') { var hz = x.w >= x.h, gv = Math.max(8, Math.min(40, (hz ? x.h : x.w) + d * 2)); if (hz) x.h = gv; else x.w = gv; }
        if (p === 'pan') { var ver = x.giro % 180, an = Math.max(30, Math.min(400, (ver ? x.h : x.w) + d * 10)), fo = x.forma === 'Doble' ? an / 2 : x.forma === 'Corrediza' ? 20 : an; if (ver) { x.h = an; x.w = fo; } else { x.w = an; x.h = fo; } }
        cambio(); inspector();
      };
    });
    c.querySelectorAll('#mpl-fo [data-f]').forEach(function (b) { b.onclick = function () { x.forma = b.getAttribute('data-f'); var t = tam(x.forma, x.lugares); x.w = t.w; x.h = t.h; cambio(); inspector(); }; });
    c.querySelectorAll('#mpl-pt [data-pt]').forEach(function (b) { b.onclick = function () {
      var f = b.getAttribute('data-pt'), ver = x.giro % 180, an = ver ? x.h : x.w;
      x.forma = f === 'Simple' && x.forma === 'Simple espejada' ? x.forma : f;
      var fo = f === 'Doble' ? Math.round(an / 2) : f === 'Corrediza' ? 20 : an; if (ver) x.w = fo; else x.h = fo;
      cambio(); inspector(); }; });
    var es = document.getElementById('mpl-es'); if (es) es.onclick = function () { x.forma = x.forma === 'Simple' ? 'Simple espejada' : 'Simple'; cambio(); };
    var tx = document.getElementById('mpl-tx'); if (tx) tx.oninput = function () { x.texto = tx.value; cambio(); };
    var ms = document.getElementById('mpl-ms'); if (ms) ms.onchange = function () { if (!ms.value) return; x.sector = ms.value; var p = libre(x.w, x.h); SECT = ms.value; var q = libre(x.w, x.h); x.x = q.x; x.y = q.y; void p; SUCIO = true; dibujar(); };
    var gi = document.getElementById('mpl-gi'); if (gi) gi.onclick = function () { if (x.tipo === 'Puerta') x.giro = ((x.giro || 0) + 90) % 360; var cx = x.x + x.w / 2, cy = x.y + x.h / 2, w = x.w; x.w = x.h; x.h = w; x.x = Math.max(0, Math.round((cx - x.w / 2) / 10) * 10); x.y = Math.max(0, Math.round((cy - x.h / 2) / 10) * 10); cambio(); };
    var du = document.getElementById('mpl-du'); if (du) du.onclick = function () { var n = copia(x); delete n._i; n.mesa = proxima(); var p = libre(n.w, n.h); n.x = p.x; n.y = p.y; ED.items.push(n); SEL = ED.items.length - 1; SUCIO = true; lienzo(); inspector(); };
    var qu = document.getElementById('mpl-qu'); if (qu) qu.onclick = function () { ED.items.splice(SEL, 1); SEL = -1; SUCIO = true; dibujar(); };
  }

  function nuevoSector() {
    abrir('Nuevo sector', '<label class="f" for="mpl-sn">Nombre</label><input class="in" id="mpl-sn" maxlength="30" placeholder="Terraza, Patio, Primer piso…">', function () {
      var n = val('mpl-sn').trim(); if (!n) return Promise.resolve({ ok: false, error: 'Poné un nombre.' });
      if (ED.sectores.indexOf(n) >= 0) return Promise.resolve({ ok: false, error: 'Ya hay un sector con ese nombre.' });
      ED.sectores.push(n); SECT = n; SEL = -1; SUCIO = true; setTimeout(dibujar, 0); return Promise.resolve({ ok: true });
    });
    setTimeout(function () { var i = document.getElementById('mpl-sn'); if (i) i.focus(); }, 50);
  }
  function renombrar(s) {
    var vacio = !ED.items.some(function (x) { return x.sector === s; });
    abrir('Sector ' + s, '<label class="f" for="mpl-sn">Nombre</label><input class="in" id="mpl-sn" maxlength="30" value="' + e(s) + '">' +
      (vacio && ED.sectores.length > 1 ? '<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:14px"><input type="checkbox" id="mpl-sb"> Borrar este sector (está vacío)</label>' : ''), function () {
      var bor = document.getElementById('mpl-sb');
      if (bor && bor.checked) { ED.sectores.splice(ED.sectores.indexOf(s), 1); SECT = ED.sectores[0]; }
      else {
        var n = val('mpl-sn').trim(); if (!n) return Promise.resolve({ ok: false, error: 'Poné un nombre.' });
        if (n !== s && ED.sectores.indexOf(n) >= 0) return Promise.resolve({ ok: false, error: 'Ya hay un sector con ese nombre.' });
        ED.sectores[ED.sectores.indexOf(s)] = n; ED.items.forEach(function (x) { if (x.sector === s) x.sector = n; }); SECT = n;
      }
      SUCIO = true; setTimeout(dibujar, 0); return Promise.resolve({ ok: true });
    });
  }

  function guardar() {
    var b = document.getElementById('mpl-guardar'); b.disabled = true; b.textContent = 'Guardando…';
    var items = ED.items.map(function (x) { var o = copia(x); delete o._i; return o; });
    api({ accion: 'salon_plano', op: 'guardar', plano: { sectores: ED.sectores, items: items } }).then(function (r) {
      if (!r || !r.ok) { b.disabled = false; b.textContent = 'Guardar plano'; aviso((r && r.error) || 'No se pudo guardar'); return; }
      R = r; R.auto = false; MODO = 'ver'; ED = null; SEL = -1; SUCIO = false; dibujar();
      aviso('Plano guardado' + (r.nuevas && r.nuevas.length ? ' · mesas nuevas: ' + r.nuevas.join(', ') : ''));
      if (typeof cargarParte === 'function') try { cargarParte('mesas'); } catch (x) {}
    }).catch(function () { b.disabled = false; b.textContent = 'Guardar plano'; aviso('Sin conexión. Probá de nuevo.'); });
  }

  // ── Ficha de la mesa: estado y acciones ──
  var velo = document.createElement('div'); velo.className = 'mpl-velo';
  var fic = document.createElement('div'); fic.className = 'mpl-ficha'; fic.setAttribute('role', 'dialog'); fic.setAttribute('aria-modal', 'true');
  document.body.appendChild(velo); document.body.appendChild(fic);
  var cerrarF = function () { velo.classList.remove('on'); fic.classList.remove('on'); };
  velo.onclick = cerrarF;
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrarF(); });

  function ficha(m) {
    var it = R.plano.items.filter(function (x) { return x.tipo === 'Mesa' && +x.mesa === m; })[0] || { lugares: '', sector: '' };
    var es = (R.estados || {})[m] || { reservas: [] }, k = estadoDe(m), c = COL[k];
    var h = '<div class="mpl-fc"><div class="cab"><div><h3>Mesa ' + m + '</h3><div class="mpl-sub">' + e(it.sector || 'Sin ubicar') + (it.lugares ? ' · ' + it.lugares + ' lugares' : '') + (it.forma ? ' · ' + it.forma.toLowerCase() : '') + '</div></div><button class="x" aria-label="Cerrar">×</button></div>';
    h += '<span class="mpl-chip" style="background:' + c[3] + ';color:' + c[4] + '"><i style="width:8px;height:8px;border-radius:50%;background:' + c[1] + '"></i>' + NOM[k] + '</span>';
    var pr = reservaYa(m);
    if (pr) { var fa = faltan(pr); h += '<div class="mpl-alerta" style="background:#FFF3CC;color:#5A4200"><span>Reserva ' + e(pr.hora) + ' · ' + e(pr.nombre) + ' · ' + pr.personas + ' p. <small style="font-weight:700">' + (fa > 0 ? 'en ' + fa + ' min' : fa === 0 ? 'ahora' : 'hace ' + (-fa) + ' min') + '</small>' + (es.abierta ? '<br><small style="color:#A3261F;font-weight:800">La mesa sigue ocupada</small>' : '') + '</span></div>'; }
    if (es.llamado) {
      var cu = es.llamado.pide === 'Cuenta';
      h += '<div class="mpl-alerta" style="background:' + (cu ? '#FDF0D3;color:#7A5206' : '#F8E0DA;color:#8A2E1F') + '"><span>' + (cu ? 'Pide la cuenta' + (es.llamado.pago ? ' · ' + e(es.llamado.pago) : '') : 'Llama al mozo') + ' <small style="font-weight:600;opacity:.75">' + e(es.llamado.hora) + '</small></span>' +
        (cu ? '' : '<button class="btn sec chico" data-a="atendido">Atendido</button>') + '</div>';
    }
    if (es.abierta) {
      h += '<div class="mpl-datos"><div><span>Abierta</span><b>' + (es.min ? mins(es.min) : (es.desde || '—')) + '</b></div><div><span>Consumo</span><b>' + pesos(es.total) + '</b></div><div><span>Pedidos</span><b>' + (es.pedidos || 0) + '</b></div></div>';
      if (es.mozo) h += '<div class="mpl-sub" style="margin-top:6px">Atiende ' + e(es.mozo) + '</div>';
      if (es.codigo) h += '<div class="mpl-cod"><span>Código para pedir desde el QR</span><b>' + e(es.codigo) + '</b></div>';
    }
    if (es.reservas && es.reservas.length) h += '<div class="mpl-rv"><h4>Reservas de hoy</h4>' + es.reservas.map(function (r) {
      return '<div class="f"><span><b>' + e(r.hora) + '</b> · ' + e(r.nombre) + ' · ' + r.personas + ' p.</span>' + (!es.abierta ? '<button class="btn sec chico" data-a="llego" data-r="' + e(r.id) + '">Llegaron</button>' : '') + '</div>';
    }).join('') + '</div>';
    if (!es.abierta && R.puedeReservas && (R.sinMesa || []).length) h += '<div class="mpl-rv"><h4>Sentar una reserva acá</h4><select class="in" id="mpl-rs" style="margin:0"><option value="">Elegí la reserva…</option>' + R.sinMesa.map(function (r) { return '<option value="' + e(r.id) + '">' + e(r.hora) + ' · ' + e(r.nombre) + ' · ' + r.personas + ' p.' + (r.sector ? ' · ' + e(r.sector) : '') + '</option>'; }).join('') + '</select></div>';
    h += '<div class="mpl-acc">';
    if (!es.abierta) h += '<button class="btn acc" data-a="abrir">Abrir mesa</button>';
    else {
      h += '<button class="btn acc" data-a="pedido">Cargar pedido</button>';
      h += '<button class="btn sec" data-a="cerrar">' + (es.llamado && es.llamado.pide === 'Cuenta' ? 'Cobrada · cerrar mesa' : 'Cerrar mesa (cobrada)') + '</button>';
    }
    h += '</div></div>';
    fic.innerHTML = h; velo.classList.add('on'); fic.classList.add('on');
    fic.querySelector('.x').onclick = cerrarF;
    var tras = function (txt) { aviso(txt); cargar().then(function () { if (fic.classList.contains('on')) ficha(m); }); if (typeof cargarParte === 'function') try { cargarParte('mesas'); } catch (x) {} };
    var ocupado = function (b, t) { b.disabled = true; b.textContent = t; };
    fic.querySelectorAll('[data-a]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a');
        if (a === 'pedido') { cerrarF(); pedir(m); return; }
        if (a === 'cerrar' && b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = '¿Seguro? Tocá de nuevo para cerrar'; return; }
        if (a === 'abrir' || a === 'cerrar') {
          ocupado(b, a === 'abrir' ? 'Abriendo…' : 'Cerrando…');
          api({ accion: 'salon_mesa', mesa: m, id: a === 'cerrar' && es.llamado && es.llamado.pide === 'Cuenta' ? es.llamado.id : '', estado: a }).then(function (r) {
            if (!r || !r.ok) { b.disabled = false; b.textContent = a === 'abrir' ? 'Abrir mesa' : 'Cerrar mesa'; aviso((r && r.error) || 'No se pudo'); return; }
            tras('Mesa ' + m + (a === 'abrir' ? ' abierta' : ' cerrada'));
          }).catch(function () { b.disabled = false; aviso('Sin conexión. Probá de nuevo.'); });
        }
        if (a === 'atendido') { ocupado(b, '…'); api({ accion: 'salon_estado', hoja: 'Mesas', id: es.llamado.id, estado: 'Atendido' }).then(function (r) { if (!r || !r.ok) { aviso((r && r.error) || 'No se pudo'); b.disabled = false; b.textContent = 'Atendido'; return; } tras('Llamado atendido'); }); }
        if (a === 'llego') {
          ocupado(b, 'Abriendo…');
          var rid = b.getAttribute('data-r');
          var p1 = R.puedeReservas ? api({ accion: 'salon_estado', hoja: 'Reservas', id: rid, estado: 'Llegó' }).catch(function () {}) : Promise.resolve();
          p1.then(function () { return api({ accion: 'salon_mesa', mesa: m, estado: 'abrir' }); }).then(function (r) { if (!r || !r.ok) { aviso((r && r.error) || 'No se pudo'); b.disabled = false; b.textContent = 'Llegaron'; return; } tras('Llegaron · mesa ' + m + ' abierta'); });
        }
      };
    });
    var rs = document.getElementById('mpl-rs');
    if (rs) rs.onchange = function () {
      if (!rs.value) return; rs.disabled = true;
      api({ accion: 'salon_reservas', op: 'mesa', id: rs.value, mesa: m }).then(function (r) { if (!r || !r.ok) { aviso((r && r.error) || 'No se pudo'); rs.disabled = false; return; } tras('Reserva en la mesa ' + m); if (typeof cargarParte === 'function') try { cargarParte('reservas'); } catch (x) {} });
    };
  }

  // Cargar pedido de una mesa con la ventana de siempre.
  function pedir(m) {
    if (typeof nuevoPedido !== 'function') return;
    nuevoPedido();
    var b = document.querySelector('#p-tipo button[data-v="Mesa"]'); if (b) b.click();
    var i = document.getElementById('p-m'); if (i) i.value = m;
    var t = document.getElementById('m-t'); if (t) t.textContent = 'Pedido · Mesa ' + m;
    var ok = document.getElementById('m-ok'); if (ok) ok.textContent = 'Mandar a la cocina';
  }

  // Se actualiza solo cada 20 s mientras se ve el plano (y no se está editando).
  function visible() { return sec.classList.contains('on') && VISTA === 'plano' && document.visibilityState === 'visible'; }
  function latir() { clearInterval(TIMER); TIMER = setInterval(function () { if (visible() && MODO === 'ver' && !fic.classList.contains('on')) cargar(); }, 20000); }
  new MutationObserver(function () { if (sec.classList.contains('on')) { if (VISTA === 'plano') { if (!R) cargar(); else if (MODO === 'ver') { cargar(); lienzo(); } } } }).observe(sec, { attributes: true, attributeFilter: ['class'] });
  var ancho = 0; window.addEventListener('resize', function () { var w = cont.clientWidth; if (w && Math.abs(w - ancho) > 20) { ancho = w; lienzo(); } });
  window.addEventListener('beforeunload', function (ev) { if (MODO === 'editar' && SUCIO) { ev.preventDefault(); ev.returnValue = ''; } });
  // ── Aviso de reservas por llegar (12/12): arriba del panel, en cualquier pestaña, desde 10 min antes ──
  var FIRMA = '', AVISADAS = {}, CERRADAS = {};
  try { CERRADAS = JSON.parse(sessionStorage.getItem('mpl_av_x') || '{}'); } catch (x) {}
  var caja = document.createElement('div'); caja.id = 'mpl-av'; caja.setAttribute('role', 'status'); caja.setAttribute('aria-live', 'polite'); document.body.appendChild(caja);
  function firma() { if (!R) return ''; return Object.keys(R.estados || {}).map(function (m) { var p = reservaYa(m); return m + estadoDe(m) + (p ? 'p' + faltan(p) : ''); }).join('|'); }
  function pendientes() {
    if (!R) return [];
    var l = [];
    Object.keys(R.estados || {}).forEach(function (m) {
      var x = R.estados[m], p = reservaYa(m);
      if (p) l.push({ mesa: +m, r: p, f: faltan(p), ocupada: !!x.abierta });
    });
    (R.sinMesa || []).forEach(function (r) { var f = faltan(r); if (f <= PRONTO && f >= -TARDE) l.push({ mesa: 0, r: r, f: f }); });
    return l.sort(function (a, b) { return a.r.t - b.r.t; });
  }
  // El navegador solo deja sonar después de un toque: se prepara el audio con el primer toque en el panel.
  document.addEventListener('pointerdown', function prep() { try { var C = window.AudioContext || window.webkitAudioContext; if (C) { sonar.ac = sonar.ac || new C(); if (sonar.ac.resume) sonar.ac.resume(); } } catch (x) {} document.removeEventListener('pointerdown', prep); });
  function sonar() {
    try { if (navigator.vibrate) navigator.vibrate([180, 90, 180]); } catch (x) {}
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      var ac = sonar.ac; if (!ac || ac.state !== 'running') return; var t = ac.currentTime;
      [880, 1175].forEach(function (hz, i) { var o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(0.0001, t + i * .22); g.gain.exponentialRampToValueAtTime(0.25, t + i * .22 + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * .22 + .2); o.start(t + i * .22); o.stop(t + i * .22 + .21); });
    } catch (x) {}
  }
  function avisos() {
    var l = pendientes().filter(function (a) { return !CERRADAS[a.r.id]; }), nueva = false;
    var mas = l.length - 2;
    // Justo debajo de la barra de arriba del panel (que queda fija), centrado en el contenido.
    var hd = document.querySelector('header.top');
    if (hd) { var b = hd.getBoundingClientRect(); if (b.height) { caja.style.top = Math.max(6, b.bottom + 8) + 'px'; caja.style.left = (b.left + b.width / 2) + 'px'; caja.style.width = 'min(560px,' + Math.round(b.width - 20) + 'px)'; } }
    var html = l.slice(0, 2).map(function (a) {
      if (!AVISADAS[a.r.id]) { AVISADAS[a.r.id] = 1; nueva = true; }
      var cuando = a.f > 0 ? 'Llegan en ' + a.f + ' min' : a.f === 0 ? 'Llegan ahora' : 'Llevan ' + (-a.f) + ' min de atraso';
      return '<div class="mpl-av" data-id="' + e(a.r.id) + '"><div class="q"><small>' + (a.mesa ? 'Mesa' : 'Sin') + '</small><b>' + (a.mesa || '—') + '</b></div>' +
        '<div class="t"><b>Reserva ' + e(a.r.hora) + ' · ' + e(a.r.nombre) + (a.r.personas ? ' · ' + a.r.personas + ' p.' : '') + '</b><div>' + cuando +
        (a.ocupada ? ' · <span class="oc">la mesa sigue ocupada</span>' : a.mesa ? ' · dejala lista' : ' · falta asignarle mesa') + '</div></div>' +
        '<button class="ver" data-m="' + a.mesa + '">Ver</button><button class="x" aria-label="Ocultar aviso">×</button></div>';
    }).join('') + (mas > 0 ? '<div class="mpl-av mas">+' + mas + (mas === 1 ? ' reserva más' : ' reservas más') + ' por llegar · cerrá un aviso para verla</div>' : '');
    if (html === caja._html) return; // sin cambios: no se redibuja (si no, la animación de entrada se repite)
    caja._html = html; caja.innerHTML = html;
    l.slice(2).forEach(function (a) { if (!AVISADAS[a.r.id]) { AVISADAS[a.r.id] = 1; nueva = true; } });
    if (nueva) sonar();
    caja.querySelectorAll('.mpl-av[data-id]').forEach(function (d) {
      d.querySelector('.x').onclick = function () { CERRADAS[d.getAttribute('data-id')] = 1; try { sessionStorage.setItem('mpl_av_x', JSON.stringify(CERRADAS)); } catch (x) {} avisos(); };
      d.querySelector('.ver').onclick = function () {
        var m = +this.getAttribute('data-m');
        if (typeof tab === 'function') try { tab('mesas'); } catch (x) {}
        if (VISTA !== 'plano') vista('plano');
        if (m) { var it = R.plano.items.filter(function (x) { return x.tipo === 'Mesa' && +x.mesa === m; })[0]; if (it && it.sector !== SECT) { SECT = it.sector; dibujar(); } ficha(m); }
      };
    });
  }
  // Cada 15 s: recalcula minutos con el reloj (sin pedir nada). Cada 60 s, si el panel está a la vista pero en otra pestaña, trae datos nuevos.
  var vuelta = 0;
  setInterval(function () {
    if (!R) return;
    var f = firma(); if (f !== FIRMA) { FIRMA = f; if (visible() && MODO === 'ver' && !fic.classList.contains('on')) lienzo(); }
    avisos();
    if (++vuelta % 4 === 0 && document.visibilityState === 'visible' && !visible() && MODO === 'ver') cargar();
  }, 15000);

  vista(VISTA); latir();
  if (!R) cargar();
}
