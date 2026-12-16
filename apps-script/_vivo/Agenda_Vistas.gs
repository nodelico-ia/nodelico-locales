// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Agenda por día, semana y mes (panel de turnos de todos los rubros:
// estética, peluquería, barbería, canchas, lavaderos).
// - Backend: acción panel_ag_rango (solo lectura). Devuelve los turnos de un rango
//   de hasta 42 días, los horarios de cada profesional y los bloqueos. Con el link
//   de un profesional devuelve solo lo suyo.
// - Panel: selector Día / Semana / Mes arriba de la agenda, filtro por profesional,
//   semana en grilla horaria y mes con la cantidad de turnos por día. Tocar un día o
//   un turno abre la vista del día; tocar un hueco de la semana abre "Nuevo turno".
// Ganchos en Turnos_Local.gs:
//   tuManejar_: antes de cjManejar_ → avManejar_(q, b, T, ss, D, L, cjR)
//   tuHtmlPanel_: antes de </body> → avPanelUi_(D, L, k)
// Prefijo de nombres globales: av / AV_.
// ════════════════════════════════════════════════════════════════════════════
const AV_MAX_DIAS = 42;

function avManejar_(q, b, T, ss, D, L, R) {
  if (String(b.accion || '') !== 'panel_ag_rango') return null;
  try { if (typeof CJ_LEE === 'object') CJ_LEE.panel_ag_rango = 1; } catch (e) {} // Caja_Turnos.gs: es lectura, no va al historial
  return { resp: avRango_(ss, D, b, R && R.rol === 'Profesional' ? String(R.nombre || '') : '') };
}

function avRango_(ss, D, b, yo) {
  const esIso = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const desde = esIso(b.desde) ? String(b.desde) : tuHoy_();
  let hasta = esIso(b.hasta) ? String(b.hasta) : desde;
  if (hasta < desde) hasta = desde;
  if (tuDiasEntre_(desde, hasta) > AV_MAX_DIAS - 1) hasta = tuSumarDias_(desde, AV_MAX_DIAS - 1);
  const mio = p => !yo || p === yo;
  const turnos = [];
  nlLeer_(ss, 'Turnos').forEach(r => {
    if (!r.ID) return;
    const f = tuIsoDe_(r.Fecha); if (!f || f < desde || f > hasta) return;
    const a = tuMin_(r.Hora), p = String(r.Profesional || '').trim(); if (a < 0 || !mio(p)) return;
    turnos.push({ id: String(r.ID), f, hora: tuHora_(a), dur: tuNum_(r['Duración (min)']) || 30, servicio: String(r.Servicio || ''), profesional: p,
      nombre: String(r.Nombre || ''), estado: String(r.Estado || 'Confirmado') });
  });
  // Canchas: turnos fijos que todavía no pasaron a la pestaña Turnos
  if (typeof caFijosOcupado_ === 'function' && D.cancha) {
    try { caFijosOcupado_(ss, desde, hasta, (iso, p, a, fin) => { if (mio(p)) turnos.push({ id: '', f: iso, hora: tuHora_(a), dur: fin - a, servicio: 'Turno fijo', profesional: p, nombre: '', estado: 'Fijo' }); }); } catch (e) {}
  }
  turnos.sort((x, y) => x.f === y.f ? (x.hora < y.hora ? -1 : x.hora > y.hora ? 1 : 0) : (x.f < y.f ? -1 : 1));
  const bloqueos = [];
  nlLeer_(ss, 'Fechas_Especiales').forEach(r => {
    const f = tuIsoDe_(r.Fecha); if (!f || f < desde || f > hasta) return;
    const p = String(r.Profesional || 'Todos').trim() || 'Todos'; if (p !== 'Todos' && !mio(p)) return;
    const a = tuMin_(r.Desde), z = tuMin_(r.Hasta);
    bloqueos.push({ f, p, a: a < 0 ? 0 : a, b: z < 0 ? 1440 : z, motivo: String(r.Motivo || '') });
  });
  return { ok: true, desde, hasta, hoy: tuHoy_(), ahora: tuHora_(tuAhoraMin_()), turnos, bloqueos,
    profes: D.profes.filter(p => mio(p.nombre)).map(p => ({ nombre: p.nombre, dias: p.dias })) };
}

// ── Panel (se agrega antes de </body>) ──
function avPanelUi_(D, L, k) {
  const datos = { todos: D.profes.map(p => p.nombre) };
  return '<style>' + AV_CSS + '</style><script>var AVD=' + tuJ_(datos) + ';(' + avCliente_.toString() + ')();</script>';
}

const AV_CSS = `
.av-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px}
.av-seg{display:inline-flex;background:var(--pill,rgba(0,0,0,.05));border:1px solid var(--line);border-radius:99px;padding:3px;gap:2px}
.av-seg button{padding:7px 16px;border-radius:99px;font-size:13px;font-weight:600;color:var(--mut);letter-spacing:.01em;transition:background .15s,color .15s}
.av-seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08),0 0 0 1px var(--line)}
.av-pf{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;max-width:100%}.av-pf::-webkit-scrollbar{display:none}
.av-pf button{flex:none;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;padding:6px 12px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--ink);white-space:nowrap}
.av-pf button i{width:8px;height:8px;border-radius:50%;display:inline-block}
.av-pf button.on{background:var(--ink);color:var(--card);border-color:var(--ink)}
.av-vista{display:none}.av-vista.on{display:block}.av-vista.cargando{opacity:.5;transition:opacity .2s}
.av-res{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px;font-size:12.5px;color:var(--mut)}
.av-res span{background:var(--card);border:1px solid var(--line);border-radius:99px;padding:3px 10px}.av-res b{color:var(--ink);font-weight:700}
.av-err{font-size:13px;color:var(--mut);padding:14px;background:var(--card);border:1px solid var(--line);border-radius:14px}
/* Semana */
.av-sc{overflow:auto;border:1px solid var(--line);border-radius:18px;background:var(--card);max-height:max(460px,calc(100vh - 250px));-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity;overscroll-behavior:contain;scroll-padding-left:48px}
.av-g{display:grid;grid-template-columns:48px repeat(7,minmax(96px,1fr));min-width:100%;position:relative}
.av-hd{position:sticky;top:0;z-index:4;background:var(--card);border-bottom:1px solid var(--line);display:contents}
.av-hd>*{position:sticky;top:0;z-index:4;background:var(--card);border-bottom:1px solid var(--line)}
.av-esq{left:0;z-index:6!important}
.av-dh{display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 4px 8px;border-left:1px solid var(--line);scroll-snap-align:start;width:100%}
.av-dh small{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);font-weight:600}
.av-dh b{font-family:var(--tf,inherit);font-size:21px;font-weight:500;line-height:1.15;width:34px;height:34px;display:grid;place-items:center;border-radius:50%}
.av-dh em{font-style:normal;font-size:11px;color:var(--mut);min-height:14px}
.av-dh.hoy small{color:var(--acc)}.av-dh.hoy b{background:var(--acc);color:var(--onacc,#fff)}
.av-dh:hover b{box-shadow:0 0 0 1px var(--line)}
.av-hs{position:sticky;left:0;z-index:3;background:var(--card);border-right:1px solid var(--line)}
.av-hs span{position:absolute;right:7px;font-size:10.5px;color:var(--mut);transform:translateY(-50%);font-variant-numeric:tabular-nums;letter-spacing:.02em}.av-hs span.pri{transform:translateY(3px)}
.av-dc{position:relative;border-left:1px solid var(--line);cursor:copy;background-image:linear-gradient(to bottom,var(--line) 1px,transparent 1px);background-size:100% var(--hh)}
.av-dc.hoy{background-color:var(--sel,var(--acc2))}
.av-dc .av-cerr{position:absolute;left:0;right:0;background:repeating-linear-gradient(135deg,transparent 0 7px,rgba(127,127,127,.07) 7px 8px);pointer-events:none}
.av-dc .av-bl{position:absolute;left:3px;right:3px;border-radius:10px;background:repeating-linear-gradient(135deg,rgba(127,127,127,.13) 0 6px,rgba(127,127,127,.05) 6px 12px);font-size:10.5px;color:var(--mut);padding:4px 6px;overflow:hidden;pointer-events:none;font-weight:600}
.av-ev{position:absolute;border-radius:10px;padding:4px 7px 4px 9px;overflow:hidden;text-align:left;font-size:11.5px;line-height:1.25;color:var(--ink);background:color-mix(in srgb,var(--c) 15%,var(--card));box-shadow:inset 3px 0 0 var(--c),0 0 0 1px color-mix(in srgb,var(--c) 22%,transparent);cursor:pointer;transition:transform .12s,box-shadow .12s}
.av-ev:hover{transform:translateY(-1px);box-shadow:inset 3px 0 0 var(--c),0 4px 14px rgba(0,0,0,.10)}
.av-ev b{display:block;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;opacity:.85}
.av-ev span{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.av-ev small{display:block;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10.5px}
.av-ev.corto{padding-top:2px;padding-bottom:2px}.av-ev.corto b{display:inline;margin-right:4px}.av-ev.corto span{display:inline}
.av-ev.Llegó{opacity:.72}.av-ev.Llegó span::before{content:'✓ ';color:#3F8A4E;font-weight:700}
.av-ev.No{opacity:.5}.av-ev.No span{text-decoration:line-through}
.av-ev.Seña{box-shadow:inset 3px 0 0 var(--c),0 0 0 1px var(--c);background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--c) 10%,var(--card)) 0 6px,color-mix(in srgb,var(--c) 18%,var(--card)) 6px 12px)}
.av-ev.Fijo{background:color-mix(in srgb,var(--c) 8%,var(--card));outline:1px dashed color-mix(in srgb,var(--c) 45%,transparent);outline-offset:-1px}
.av-now{position:absolute;left:-1px;right:0;height:2px;background:var(--acc);z-index:2;pointer-events:none}
.av-now::before{content:'';position:absolute;left:-4px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--acc)}
/* Mes */
.av-mes{border:1px solid var(--line);border-radius:18px;background:var(--card);overflow:hidden}
.av-ms{display:grid;grid-template-columns:repeat(7,1fr)}
.av-ms .av-wd{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);font-weight:600;text-align:center;padding:10px 0 8px;border-bottom:1px solid var(--line)}
.av-md{position:relative;min-height:112px;padding:8px 8px 6px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);text-align:left;display:flex;flex-direction:column;gap:3px;background:color-mix(in srgb,var(--acc) var(--p,0%),var(--card));transition:background .15s}
.av-md:nth-child(7n){border-right:0}.av-md:hover{background:color-mix(in srgb,var(--acc) calc(var(--p,0%) + 6%),var(--card))}
.av-md .n{font-family:var(--tf,inherit);font-size:17px;font-weight:500;width:28px;height:28px;display:grid;place-items:center;border-radius:50%;margin:-3px 0 0 -4px}
.av-md.hoy .n{background:var(--acc);color:var(--onacc,#fff)}
.av-md.fuera{opacity:.38}.av-md.cerr{background-image:repeating-linear-gradient(135deg,transparent 0 7px,rgba(127,127,127,.07) 7px 8px)}
.av-md .l{font-size:11px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink)}
.av-md .l i{font-style:normal;font-variant-numeric:tabular-nums;color:var(--mut);margin-right:4px}
.av-md .l u{text-decoration:none;display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:5px;vertical-align:1px;background:var(--c)}
.av-md .mas{font-size:11px;color:var(--acc);font-weight:600}
.av-md .cnt{display:none}
.av-md .cer{font-size:10.5px;color:var(--mut)}
@media(max-width:700px){
 .av-g{grid-template-columns:40px repeat(7,calc((100vw - 76px)/3.15))}.av-sc{scroll-padding-left:40px}
 .av-dh b{font-size:18px;width:30px;height:30px}
 .av-md{min-height:64px;padding:6px 4px 5px;align-items:center}.av-md .n{margin:0;font-size:15px;width:26px;height:26px}
 .av-md .l,.av-md .mas{display:none}
 .av-md .cnt{display:block;font-size:10.5px;font-weight:700;color:var(--acc);margin-top:auto}
 .av-md .dots{display:flex;gap:2px;justify-content:center}.av-md .dots u{width:5px;height:5px;border-radius:50%;background:var(--c)}
 .av-md .cer{font-size:9.5px}
}
@media(min-width:701px){.av-md .dots{display:none}}
.t.av-flash{animation:avFlash 1.6s ease}
@keyframes avFlash{0%,40%{box-shadow:0 0 0 3px var(--acc)}100%{box-shadow:0 0 0 0 transparent}}
`;

// Corre en el navegador del panel (no en Apps Script). Usa D, A, dia, $, esc, api, cargar, pintar y mover del panel.
function avCliente_() {
  var ag = $('#agenda'), cols = $('#cols'), avisoEsp = $('#aviso-esp');
  if (!ag || !cols) return;
  var DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var PAL = ['#8E6FB5', '#C0806A', '#5E9A88', '#B5709A', '#C29A4E', '#5F86A8', '#8C9A5E', '#A86F6F'];
  var V = 'dia', PF = '', AV = null, AVk = '', n = 0;
  try { V = localStorage.getItem('nl_av_' + D.slug) || 'dia'; PF = localStorage.getItem('nl_avp_' + D.slug) || ''; } catch (e) {}
  if (['dia', 'semana', 'mes'].indexOf(V) < 0) V = 'dia';
  function guardar() { try { localStorage.setItem('nl_av_' + D.slug, V); localStorage.setItem('nl_avp_' + D.slug, PF); } catch (e) {} }
  function hoyCli() { return new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); }
  function base() { return dia || (A && A.iso) || hoyCli(); }
  function u(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay() || 7; } // 1 = lunes … 7 = domingo
  function hm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function mn(h) { var p = String(h || '').split(':'); return +p[0] * 60 + (+p[1] || 0); }
  function color(p) { var i = AVD.todos.indexOf(p); return AVD.todos.length < 2 || PF ? 'var(--acc)' : PAL[(i < 0 ? AVD.todos.length : i) % PAL.length]; }
  function lunes(iso) { return mover(iso, 1 - u(iso)); }
  function rango() {
    var b = base();
    if (V === 'semana') { var l = lunes(b); return [l, mover(l, 6)]; }
    var p = b.split('-'), ini = p[0] + '-' + p[1] + '-01', dfin = new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(), fin = p[0] + '-' + p[1] + '-' + ('0' + dfin).slice(-2);
    return [lunes(ini), mover(lunes(fin), 6)];
  }
  function corto(iso) { var p = iso.split('-'); return +p[2] + ' ' + MESES[+p[1] - 1].slice(0, 3); }
  function etiqueta() {
    if (V === 'dia') return;
    var b = base(), r = rango(), t;
    if (V === 'semana') { var p0 = r[0].split('-'), p1 = r[1].split('-'); t = p0[1] === p1[1] ? +p0[2] + ' – ' + corto(r[1]) : corto(r[0]) + ' – ' + corto(r[1]); if (r[0] <= hoyCli() && hoyCli() <= r[1] && innerWidth > 480) t = 'Esta semana · ' + t; }
    else { var q = b.split('-'); t = MESES[+q[1] - 1] + ' ' + q[0]; t = t.charAt(0).toUpperCase() + t.slice(1); }
    $('#fecha').textContent = t; $('#fecha').style.textTransform = 'none';
  }

  // ── Barra: Día / Semana / Mes + filtro por profesional ──
  var bar = document.createElement('div'); bar.className = 'av-bar';
  bar.innerHTML = '<div class="av-seg" role="tablist" aria-label="Ver la agenda por">' + [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']].map(function (x) { return '<button type="button" role="tab" data-av-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div class="av-pf" id="av-pf"></div>';
  ag.insertBefore(bar, ag.firstChild);
  var box = document.createElement('div'); box.className = 'av-vista'; box.id = 'av-vista'; cols.parentNode.insertBefore(box, cols.nextSibling);
  bar.querySelectorAll('[data-av-v]').forEach(function (b) { b.onclick = function () { cambiar(b.getAttribute('data-av-v')); }; });

  function chips() {
    var el = $('#av-pf'), ps = (A && A.profes ? A.profes.map(function (p) { return p.nombre; }) : AVD.todos);
    if ((A && A.rol === 'Profesional') || ps.length < 2) { el.innerHTML = ''; if (PF && ps.indexOf(PF) < 0) PF = ''; return; }
    if (PF && ps.indexOf(PF) < 0) PF = '';
    el.innerHTML = '<button type="button" data-av-pf=""' + (PF ? '' : ' class="on"') + '>Todos</button>' + ps.map(function (p) { return '<button type="button" data-av-pf="' + esc(p) + '"' + (PF === p ? ' class="on"' : '') + '><i style="background:' + PAL[AVD.todos.indexOf(p) % PAL.length] + '"></i>' + esc(p) + '</button>'; }).join('');
    el.querySelectorAll('[data-av-pf]').forEach(function (b) { b.onclick = function () { PF = b.getAttribute('data-av-pf'); guardar(); chips(); if (V === 'dia') filtroDia(); else dibujar(); }; });
  }
  function filtroDia() {
    cols.querySelectorAll('.col').forEach(function (c) { var h = c.querySelector('h2'), nom = h && h.firstChild ? String(h.firstChild.textContent || '').trim() : ''; c.style.display = !PF || nom === PF || nom === 'Sin profesional asignado' ? '' : 'none'; });
  }
  function aplicar() {
    bar.querySelectorAll('[data-av-v]').forEach(function (b) { var on = b.getAttribute('data-av-v') === V; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    var d = V === 'dia';
    if (d) $('#fecha').style.textTransform = '';
    cols.style.display = d ? '' : 'none'; if (avisoEsp) avisoEsp.style.display = d ? '' : 'none';
    box.classList.toggle('on', !d);
    var pr = $('#prev'), nx = $('#next');
    if (pr) pr.setAttribute('aria-label', d ? 'Día anterior' : V === 'semana' ? 'Semana anterior' : 'Mes anterior');
    if (nx) nx.setAttribute('aria-label', d ? 'Día siguiente' : V === 'semana' ? 'Semana siguiente' : 'Mes siguiente');
  }
  function cambiar(v) {
    if (v === V) return; V = v; guardar(); aplicar();
    if (V === 'dia') { if (A && A.iso !== base()) { cols.style.opacity = .45; cargar(); } else if (A) { pintar(); } return; }
    etiqueta(); traer();
  }
  function abrirDia(iso, id) {
    V = 'dia'; guardar(); dia = iso; aplicar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    var p = iso.split('-'); $('#fecha').textContent = p[2] + '/' + p[1] + ' …'; cols.style.opacity = .45;
    AV_BUSCAR = id || ''; cargar();
  }
  var AV_BUSCAR = '';
  function buscar() {
    if (!AV_BUSCAR) return; var id = AV_BUSCAR; AV_BUSCAR = '';
    var el = cols.querySelector('[data-id="' + id + '"],[data-tec="' + id + '"],[data-cj-cob="' + id + '"]'), t = el && el.closest('.t'); if (!t) return;
    setTimeout(function () { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.classList.remove('av-flash'); void t.offsetWidth; t.classList.add('av-flash'); }, 120);
  }

  // ── Navegación: en semana y mes las flechas mueven de a semana o de a mes ──
  var pr = $('#prev'), nx = $('#next'), pr0 = pr && pr.onclick, nx0 = nx && nx.onclick;
  function paso(s) {
    if (V === 'semana') dia = mover(base(), 7 * s);
    else { var p = base().split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + s, 1)).toISOString().slice(0, 10), h = hoyCli(); dia = d.slice(0, 7) === h.slice(0, 7) ? h : d; }
    etiqueta(); box.classList.add('cargando'); traer();
  }
  if (pr) pr.onclick = function () { if (V === 'dia') return pr0 && pr0.apply(this, arguments); paso(-1); };
  if (nx) nx.onclick = function () { if (V === 'dia') return nx0 && nx0.apply(this, arguments); paso(1); };

  // Cada vez que el panel pinta (al cargar, cada 30 s y después de cada cambio) se actualizan semana o mes.
  var p0 = pintar;
  pintar = function () { p0.apply(this, arguments); chips(); if (V === 'dia') { filtroDia(); buscar(); } else { etiqueta(); traer(true); } };

  function traer(sil) {
    var r = rango(), key = r[0] + '|' + r[1], m = ++n;
    if (key !== AVk) { if (!AV || !sil) box.classList.add('cargando'); if (!AV) box.innerHTML = '<div class="av-err">Cargando la agenda…</div>'; }
    api({ accion: 'panel_ag_rango', desde: r[0], hasta: r[1] }).then(function (x) {
      if (m !== n) return; box.classList.remove('cargando');
      if (!x || !x.ok) { box.innerHTML = '<div class="av-err">' + esc((x && x.error) || 'No se pudo cargar la agenda.') + '</div>'; return; }
      AV = x; AVk = key; dibujar();
    }).catch(function () { if (m === n) { box.classList.remove('cargando'); if (!AV) box.innerHTML = '<div class="av-err">Sin conexión. Probá de nuevo.</div>'; } });
  }
  function visibles() {
    return AV.turnos.filter(function (t) { return !/cancel/i.test(t.estado) && (!PF || t.profesional === PF); });
  }
  function profesF() { return AV.profes.filter(function (p) { return !PF || p.nombre === PF; }); }
  function abiertoDia(iso) { // franjas en que atiende alguien (de los filtrados) ese día
    var w = u(iso), out = [];
    profesF().forEach(function (p) { (p.dias[w] || []).forEach(function (r) { out.push([r[0], r[1]]); }); });
    return out;
  }
  function bloqDia(iso) { return AV.bloqueos.filter(function (b) { return b.f === iso && (b.p === 'Todos' || !PF || b.p === PF); }); }
  function cerradoTodo(iso) { return bloqDia(iso).some(function (b) { return b.p === 'Todos' && b.a <= 0 && b.b >= 1440; }); }
  function dibujar() { if (!AV || V === 'dia') return; if (V === 'semana') semana(); else mes(); }

  // ── Semana: columnas por día y franjas horarias ──
  function semana() {
    var r = rango(), dias = [], i, ts = visibles(), cel = innerWidth <= 700, pph = cel ? 54 : 60;
    for (i = 0; i < 7; i++) dias.push(mover(r[0], i));
    var h0 = 24 * 60, h1 = 0;
    dias.forEach(function (d) { abiertoDia(d).forEach(function (x) { h0 = Math.min(h0, x[0]); h1 = Math.max(h1, x[1]); }); });
    ts.forEach(function (t) { if (t.f < r[0] || t.f > r[1]) return; var a = mn(t.hora); h0 = Math.min(h0, a); h1 = Math.max(h1, a + t.dur); });
    if (h1 <= h0) { h0 = 9 * 60; h1 = 20 * 60; }
    h0 = Math.floor(h0 / 60) * 60; h1 = Math.min(24 * 60, Math.ceil(h1 / 60) * 60); if (h1 - h0 < 4 * 60) h1 = Math.min(24 * 60, h0 + 4 * 60);
    var alto = (h1 - h0) / 60 * pph, y = function (m) { return (m - h0) / 60 * pph; };
    var tot = 0, h = '<div class="av-sc" id="av-sc"><div class="av-g" style="--hh:' + pph + 'px"><div class="av-hd"><div class="av-esq"></div>';
    dias.forEach(function (d, k) {
      var c = ts.filter(function (t) { return t.f === d; }).length; tot += c;
      h += '<button type="button" class="av-dh' + (d === AV.hoy ? ' hoy' : '') + '" data-av-dia="' + d + '" aria-label="Ver el ' + DIAS[k] + ' ' + (+d.slice(8)) + '"><small>' + DIAS[k] + '</small><b>' + (+d.slice(8)) + '</b><em>' + (c ? c + ' turno' + (c === 1 ? '' : 's') : '') + '</em></button>';
    });
    h += '</div><div class="av-hs" style="height:' + alto + 'px">';
    for (var m = h0; m < h1; m += 60) h += '<span' + (m === h0 ? ' class="pri"' : '') + ' style="top:' + y(m) + 'px">' + hm(m) + '</span>';
    h += '</div>';
    dias.forEach(function (d) {
      h += '<div class="av-dc' + (d === AV.hoy ? ' hoy' : '') + '" data-av-col="' + d + '" style="height:' + alto + 'px">';
      // fuera de horario
      var ab = abiertoDia(d).sort(function (a, b) { return a[0] - b[0]; }), cur = h0;
      ab.forEach(function (x) { if (x[0] > cur) h += '<div class="av-cerr" style="top:' + y(cur) + 'px;height:' + (y(Math.min(x[0], h1)) - y(cur)) + 'px"></div>'; cur = Math.max(cur, x[1]); });
      if (cur < h1) h += '<div class="av-cerr" style="top:' + y(Math.max(cur, h0)) + 'px;height:' + (y(h1) - y(Math.max(cur, h0))) + 'px"></div>';
      bloqDia(d).forEach(function (b) { var a = Math.max(b.a, h0), z = Math.min(b.b, h1); if (z > a) h += '<div class="av-bl" style="top:' + y(a) + 'px;height:' + (y(z) - y(a)) + 'px">' + esc(b.motivo || 'Bloqueado') + (b.p !== 'Todos' && !PF ? ' · ' + esc(b.p) : '') + '</div>'; });
      // turnos, en carriles si se pisan
      var ev = ts.filter(function (t) { return t.f === d; }).map(function (t) { var a = mn(t.hora); return { t: t, a: a, b: a + t.dur }; }).sort(function (p, q) { return p.a - q.a || q.b - p.b; });
      var grupo = [], fin = -1, carr = [];
      function cerrar() { var nc = carr.length; grupo.forEach(function (e) { e.nc = nc; }); grupo = []; carr = []; }
      ev.forEach(function (e) { if (grupo.length && e.a >= fin) { cerrar(); fin = -1; } var j = 0; while (carr[j] != null && carr[j] > e.a) j++; carr[j] = e.b; e.c = j; grupo.push(e); fin = Math.max(fin, e.b); });
      cerrar();
      ev.forEach(function (e) {
        var t = e.t, top = y(Math.max(e.a, h0)), hgt = Math.max(22, y(Math.min(e.b, h1)) - top - 2), w = 100 / e.nc, cls = 'av-ev ' + esc(t.estado.split(' ')[0]) + (hgt < 40 ? ' corto' : '');
        var tit = t.hora + '–' + hm(e.b) + ' · ' + (t.nombre || t.servicio) + (t.servicio && t.nombre ? ' · ' + t.servicio : '') + (t.profesional ? ' · ' + t.profesional : '') + ' · ' + t.estado;
        h += '<button type="button" class="' + cls + '" data-av-ev="' + esc(t.id) + '" data-av-evd="' + d + '" title="' + esc(tit) + '" style="--c:' + color(t.profesional) + ';top:' + top + 'px;height:' + hgt + 'px;left:calc(' + (e.c * w) + '% + 2px);width:calc(' + w + '% - 4px)">' +
          '<b>' + t.hora + '</b><span>' + esc(t.nombre || t.servicio) + '</span>' + (hgt >= 54 ? '<small>' + esc(t.nombre ? t.servicio : '') + (AVD.todos.length > 1 && !PF && t.profesional ? (t.nombre ? ' · ' : '') + esc(t.profesional) : '') + '</small>' : '') + '</button>';
      });
      if (d === AV.hoy) { var am = mn(AV.ahora); if (am > h0 && am < h1) h += '<div class="av-now" style="top:' + y(am) + 'px"></div>'; }
      h += '</div>';
    });
    h += '</div></div>';
    var canc = AV.turnos.filter(function (t) { return /cancel/i.test(t.estado) && (!PF || t.profesional === PF) && t.f >= r[0] && t.f <= r[1]; }).length;
    box.innerHTML = '<div class="av-res"><span><b>' + tot + '</b> turno' + (tot === 1 ? '' : 's') + ' en la semana</span>' + (canc ? '<span>' + canc + ' cancelado' + (canc === 1 ? '' : 's') + '</span>' : '') + '<span>Tocá un hueco libre para dar un turno</span></div>' + h;
    var sc = $('#av-sc');
    box.querySelectorAll('[data-av-dia]').forEach(function (b) { b.onclick = function () { abrirDia(b.getAttribute('data-av-dia')); }; });
    box.querySelectorAll('[data-av-ev]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); abrirDia(b.getAttribute('data-av-evd'), b.getAttribute('data-av-ev')); }; });
    box.querySelectorAll('[data-av-col]').forEach(function (c) {
      c.onclick = function (e) {
        if (e.target !== c && !e.target.classList.contains('av-cerr')) return;
        var rc = c.getBoundingClientRect(), m = h0 + Math.floor((e.clientY - rc.top) / pph * 60 / 15) * 15;
        nuevo(c.getAttribute('data-av-col'), hm(Math.max(h0, Math.min(m, h1 - 15))));
      };
    });
    // Que se vea hoy (en el celu entran 3 días) y la primera hora con turnos
    if (sc && !sc.dataset.ok) {
      sc.dataset.ok = '1';
      var hc = sc.querySelector('.av-dh.hoy'); if (hc && cel) sc.scrollLeft = Math.max(0, hc.getBoundingClientRect().left - sc.getBoundingClientRect().left - 40);
      var pri = ts.filter(function (t) { return t.f >= r[0] && t.f <= r[1]; }).map(function (t) { return mn(t.hora); }).sort(function (a, b) { return a - b; })[0];
      if (pri != null && y(pri) > 120) sc.scrollTop = y(pri) - 60;
    }
  }
  function nuevo(iso, hora) {
    if (!A || !$('#b-nuevo')) return;
    var d0 = dia; dia = iso; $('#b-nuevo').click(); dia = d0;
    $('#n-fecha').value = iso; $('#n-hora').value = hora;
    if (PF && $('#n-prof')) { var o = Array.prototype.filter.call($('#n-prof').options, function (x) { return x.value === PF; })[0]; if (o) $('#n-prof').value = PF; }
  }

  // ── Mes: grilla con la cantidad de turnos por día ──
  function mes() {
    var r = rango(), b = base(), mm = b.slice(0, 7), ts = visibles(), por = {}, max = 0, tot = 0, d, i;
    ts.forEach(function (t) { (por[t.f] = por[t.f] || []).push(t); });
    Object.keys(por).forEach(function (k) { if (k.slice(0, 7) === mm) { max = Math.max(max, por[k].length); tot += por[k].length; } });
    var h = '<div class="av-mes"><div class="av-ms">' + DIAS.map(function (x) { return '<div class="av-wd">' + x + '</div>'; }).join('');
    for (d = r[0], i = 0; d <= r[1] && i < 42; d = mover(d, 1), i++) {
      var l = por[d] || [], c = l.length, fuera = d.slice(0, 7) !== mm, cerr = !c && (cerradoTodo(d) || !abiertoDia(d).length);
      var pct = c && max ? Math.round(4 + 14 * c / max) : 0;
      h += '<button type="button" class="av-md' + (d === AV.hoy ? ' hoy' : '') + (fuera ? ' fuera' : '') + (cerr ? ' cerr' : '') + '" data-av-dia="' + d + '" style="--p:' + pct + '%" aria-label="' + (+d.slice(8)) + ' de ' + MESES[+d.slice(5, 7) - 1] + ': ' + c + ' turno' + (c === 1 ? '' : 's') + '">' +
        '<span class="n">' + (+d.slice(8)) + '</span>' +
        l.slice(0, 3).map(function (t) { return '<span class="l" style="--c:' + color(t.profesional) + '"><u></u><i>' + t.hora + '</i>' + esc(t.nombre || t.servicio) + '</span>'; }).join('') +
        (c > 3 ? '<span class="mas">+' + (c - 3) + ' más</span>' : '') +
        (c ? '<span class="dots">' + l.slice(0, 4).map(function (t) { return '<u style="--c:' + color(t.profesional) + '"></u>'; }).join('') + '</span><span class="cnt">' + c + '</span>' : (cerr && !fuera ? '<span class="cer">Cerrado</span>' : '')) + '</button>';
    }
    h += '</div></div>';
    var top = Object.keys(por).filter(function (k) { return k.slice(0, 7) === mm; }).sort(function (a, z) { return por[z].length - por[a].length; })[0];
    box.innerHTML = '<div class="av-res"><span><b>' + tot + '</b> turno' + (tot === 1 ? '' : 's') + ' en el mes</span>' + (top && por[top].length > 1 ? '<span>Día más cargado: <b>' + DIAS[u(top) - 1].toLowerCase() + ' ' + (+top.slice(8)) + '</b> (' + por[top].length + ')</span>' : '') + '</div>' + h;
    box.querySelectorAll('[data-av-dia]').forEach(function (x) { x.onclick = function () { abrirDia(x.getAttribute('data-av-dia')); }; });
  }

  addEventListener('resize', function () { if (V === 'semana' && AV) { var w = innerWidth <= 700; if (w !== window.__avCel) { window.__avCel = w; dibujar(); } } });
  window.__avCel = innerWidth <= 700;
  aplicar(); chips();
  if (V !== 'dia') { etiqueta(); traer(); }
}
