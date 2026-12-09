// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Temas: cada local elige el estilo de su página y su panel.
// Configuración (planilla): tema, tema_color, tema_letra. Se cambia en la planilla,
// en el alta o desde el panel (botón "Estilo"). Vacío o "Automático" = diseño del rubro.
// Ganchos: tuTema_ (Turnos_Local) llama a tmAplicar_; tuManejar_ llama a tmManejar_.
// ════════════════════════════════════════════════════════════════════════════
const TM_AUTO = 'Automático (según el rubro)', TM_COLOR_TEMA = '';

// Paletas. bar = barra del panel; hero = encabezado de la página.
const TM_TEMAS = {
  rosa: { nombre: 'Rosa nude', desc: 'Cálido y femenino', letra: 'elegante',
    bg: '#F8F0ED', card: '#FFFBFA', ink: '#3A2A2F', mut: '#7E686E', line: '#ECDDD8', acc: '#A35B6B', onacc: '#FFFFFF', field: '#FFFFFF', star: '#C99A5B',
    hero: 'radial-gradient(120% 90% at 50% 0%,#F1D6D6 0%,#F5E4E1 45%,#F8F0ED 100%)', heroInk: '#3A2A2F', heroMut: '#A35B6B', pill: 'rgba(163,91,107,.09)',
    bar: '#FFFBFA', barInk: '#3A2A2F', barMut: '#8C757B', shadow: '0 12px 34px rgba(120,70,80,.08)' },
  cereza: { nombre: 'Cereza', desc: 'Intenso y elegante', letra: 'elegante',
    bg: '#FAF3F2', card: '#FFFCFB', ink: '#341A21', mut: '#7A6067', line: '#EEDDDC', acc: '#9E3B52', onacc: '#FFFFFF', field: '#FFFFFF', star: '#C99A5B',
    hero: 'linear-gradient(160deg,#5B2232 0%,#3E1621 100%)', heroInk: '#FBEDEE', heroMut: '#E7AEB9', pill: 'rgba(255,255,255,.1)',
    bar: '#4A1B28', barInk: '#FBEDEE', barMut: '#E0B4BD', shadow: '0 12px 34px rgba(80,25,40,.10)' },
  lavanda: { nombre: 'Lavanda', desc: 'Suave y sereno', letra: 'editorial',
    bg: '#F5F3F8', card: '#FEFDFF', ink: '#2D2939', mut: '#6E6880', line: '#E3DFEB', acc: '#735F9E', onacc: '#FFFFFF', field: '#FFFFFF', star: '#C9A35C',
    hero: 'radial-gradient(120% 90% at 50% 0%,#E2DAF0 0%,#ECE7F5 45%,#F5F3F8 100%)', heroInk: '#2D2939', heroMut: '#735F9E', pill: 'rgba(115,95,158,.09)',
    bar: '#FEFDFF', barInk: '#2D2939', barMut: '#7A7490', shadow: '0 12px 34px rgba(70,60,110,.08)' },
  durazno: { nombre: 'Durazno', desc: 'Luminoso y cercano', letra: 'editorial',
    bg: '#FAF2EC', card: '#FFFCF9', ink: '#3A2A22', mut: '#7D6A5F', line: '#EEDFD3', acc: '#A85F45', onacc: '#FFFFFF', field: '#FFFFFF', star: '#D09A4E',
    hero: 'radial-gradient(120% 90% at 50% 0%,#F6D9C6 0%,#F8E6DA 45%,#FAF2EC 100%)', heroInk: '#3A2A22', heroMut: '#A85F45', pill: 'rgba(168,95,69,.09)',
    bar: '#FFFCF9', barInk: '#3A2A22', barMut: '#8A776B', shadow: '0 12px 34px rgba(120,75,50,.08)' },
  salvia: { nombre: 'Salvia', desc: 'Natural y calmo', letra: 'editorial',
    bg: '#F6F3EE', card: '#FFFDFA', ink: '#2F3A33', mut: '#69705F', line: '#E4DED4', acc: '#5F7D66', onacc: '#FFFFFF', field: '#FFFFFF', star: '#C9A35C',
    hero: 'linear-gradient(180deg,#E3EADF 0%,#F6F3EE 100%)', heroInk: '#2F3A33', heroMut: '#5F7D66', pill: 'rgba(47,58,51,.06)',
    bar: '#FFFDFA', barInk: '#2F3A33', barMut: '#737A6E', shadow: '0 12px 34px rgba(47,58,51,.07)' },
  minimal: { nombre: 'Minimal', desc: 'Blanco, negro y aire', letra: 'moderna',
    bg: '#F7F7F5', card: '#FFFFFF', ink: '#141414', mut: '#66665F', line: '#E6E5E1', acc: '#141414', onacc: '#FFFFFF', field: '#FFFFFF', star: '#141414',
    hero: '#FFFFFF', heroInk: '#141414', heroMut: '#66665F', pill: '#F1F1EE',
    bar: '#FFFFFF', barInk: '#141414', barMut: '#77776F', shadow: '0 1px 2px rgba(0,0,0,.04)' },
  noche: { nombre: 'Noche', desc: 'Oscuro con oro rosa', letra: 'elegante',
    bg: '#141114', card: '#1E191D', ink: '#F3ECEA', mut: '#A99CA0', line: '#33292F', acc: '#D9A79B', onacc: '#1B1417', field: '#231D22', star: '#D9A79B',
    hero: 'radial-gradient(120% 90% at 50% 0%,#2C2026 0%,#1A1518 55%,#141114 100%)', heroInk: '#F3ECEA', heroMut: '#D9A79B', pill: 'rgba(255,255,255,.07)',
    bar: '#1A1518', barInk: '#F3ECEA', barMut: '#A99CA0', shadow: '0 12px 34px rgba(0,0,0,.35)' }
};
// Letras: t = títulos, b = texto.
const TM_LETRAS = {
  elegante: { nombre: 'Elegante', q: 'family=Cormorant+Garamond:wght@500;600&family=Jost:wght@400;500;600', t: "'Cormorant Garamond',Georgia,serif", b: "Jost,system-ui,sans-serif", tw: 600, h1: 44, h2: 24, ls: '0' },
  editorial: { nombre: 'Editorial', q: 'family=Fraunces:opsz,wght@9..144,400;9..144,500&family=DM+Sans:wght@400;500;600;700', t: "Fraunces,Georgia,serif", b: "'DM Sans',system-ui,sans-serif", tw: 500, h1: 36, h2: 20, ls: '-.01em' },
  moderna: { nombre: 'Moderna', q: 'family=Manrope:wght@400;500;600;700;800', t: "Manrope,system-ui,sans-serif", b: "Manrope,system-ui,sans-serif", tw: 700, h1: 32, h2: 18, ls: '-.02em' },
  fuerte: { nombre: 'Fuerte', q: 'family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700', t: "'Barlow Condensed',Barlow,sans-serif", b: "Barlow,system-ui,sans-serif", tw: 700, h1: 40, h2: 21, ls: '.01em' }
};
// Colores sugeridos para el acento (el dueño también puede elegir cualquiera).
const TM_ACENTOS = ['#A35B6B', '#B4677A', '#9E3B52', '#735F9E', '#A85F45', '#5F7D66', '#2F6F73', '#A3712C', '#141414'];

function tmClave_(v, mapa) {
  const s = String(v == null ? '' : v).trim().toLowerCase(); if (!s) return '';
  if (mapa[s]) return s;
  return Object.keys(mapa).find(k => mapa[k].nombre.toLowerCase() === s) || '';
}
function tmLeer_(cfg) {
  const c = String(cfg.tema_color || '').trim();
  return { tema: tmClave_(cfg.tema, TM_TEMAS), letra: tmClave_(cfg.tema_letra, TM_LETRAS), color: /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : '' };
}

// Arma el CSS de un tema. Es autocontenida: el panel la usa también en el navegador para la vista previa.
function tmCss_(t, f, color) {
  function hx(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function mezcla(a, b, w) { var x = hx(a), y = hx(b); return '#' + x.map(function (v, i) { return ('0' + Math.round(v * w + y[i] * (1 - w)).toString(16)).slice(-2); }).join(''); }
  function lum(h) { return hx(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (s, v, i) { return s + v * [.2126, .7152, .0722][i]; }, 0); }
  var acc = color || t.acc, onacc = color ? (lum(color) > .38 ? '#1A1416' : '#FFFFFF') : t.onacc, oscuro = lum(t.bg) < .1;
  var acc2 = mezcla(acc, t.card, oscuro ? .2 : .13), sel = mezcla(acc, t.card, oscuro ? .12 : .06);
  var heroMut = color && t.heroMut === t.acc ? acc : t.heroMut;
  var v = ':root{--bg:' + t.bg + ';--card:' + t.card + ';--ink:' + t.ink + ';--mut:' + t.mut + ';--line:' + t.line + ';--acc:' + acc + ';--acc2:' + acc2 + ';--sel:' + sel + ';--onacc:' + onacc +
    ';--field:' + t.field + ';--hero:' + t.hero + ';--heroink:' + t.heroInk + ';--heromut:' + heroMut + ';--pill:' + t.pill + ';--bar:' + t.bar + ';--barink:' + t.barInk + ';--barmut:' + t.barMut +
    ';--sombra:' + t.shadow + ';--star:' + t.star + ';--tf:' + f.t + ';--bf:' + f.b + '}' + (oscuro ? 'html{color-scheme:dark}' : '');
  var comun = 'body{font-family:var(--bf);background:var(--bg);color:var(--ink)}' +
    'h1,h2,h3,.top h2,.ok h2,.caja h3{font-family:var(--tf);font-weight:' + f.tw + ';letter-spacing:' + f.ls + '}' +
    'input,textarea,select{background:var(--field);color:var(--ink);border-color:var(--line);border-radius:14px}input::placeholder,textarea::placeholder{color:var(--mut);opacity:.7}' +
    'input:focus,textarea:focus,select:focus{outline-color:var(--acc)}' +
    '.btn{background:var(--acc);color:var(--onacc);border-radius:99px;letter-spacing:.02em}.btn.sec{background:var(--card);color:var(--ink);border-color:var(--line)}';
  var pagina = 'header{background:var(--hero);color:var(--heroink);padding:46px 16px 66px}' +
    'header .tipo{color:var(--heromut);letter-spacing:.24em;font-weight:600;font-size:11.5px}' +
    'header h1{font-size:' + f.h1 + 'px;line-height:1.04;margin:10px 0 16px}' +
    'header .estado,.estado{background:var(--pill);color:var(--heroink)}' +
    '.panel{border-radius:24px;box-shadow:var(--sombra);border-color:var(--line);background:var(--card)}' +
    '.aviso{background:var(--acc2);color:var(--ink)}.row{border-color:var(--line)}.row:active{background:var(--sel)}' +
    '.ic{border-radius:50%;background:var(--acc2)}.ic svg{stroke:var(--acc)}.go{color:var(--mut);opacity:.45}' +
    'footer{color:var(--mut);opacity:.75;letter-spacing:.08em}' +
    '.top{background:var(--bg);border-color:var(--line)}.top a{background:var(--card);border-color:var(--line);border-radius:50%}.top h2{font-size:' + f.h2 + 'px}' +
    '.paso{color:var(--acc);letter-spacing:.16em}.cat{letter-spacing:.16em}' +
    '.op,.elegido,.resumen,.caja-esp{border-radius:18px;background:var(--card);border-color:var(--line)}.op.sel{background:var(--sel);border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset}' +
    '.dia,.hora{background:var(--card);border-color:var(--line)}.dia{width:62px;border-radius:20px}.hora{border-radius:99px}' +
    '.dia.sel,.hora.sel{background:var(--acc);border-color:var(--acc);color:var(--onacc)}.dia.sel small{color:var(--onacc);opacity:.85}' +
    '.cambio{background:var(--acc2)}.linkbox button{background:var(--field);border-color:var(--line)}' +
    '.estrellas button{color:var(--line)}.estrellas button.on{color:var(--star)}.ok h2{font-size:' + (f.h2 + 6) + 'px}';
  var panel = '.bar{background:var(--bar);color:var(--barink);border-bottom:1px solid var(--line)}.bar h1{font-family:var(--tf);font-size:' + Math.round(f.h2 * .95) + 'px;font-weight:' + f.tw + '}' +
    '.bar small,.upd{color:var(--barmut)}.nav button{background:var(--pill);color:var(--barink)}' +
    '.tabs{background:var(--bar);border-bottom:1px solid var(--line)}.tabs button{color:var(--barmut)}.tabs button.on{color:var(--barink);border-color:var(--acc)}.tabs i{background:var(--acc);color:var(--onacc)}' +
    '.t,.op,.vl,.kpis div,.cl,.stats span,.tabla{background:var(--card);border-color:var(--line)}.t,.vl,.kpis div,.op{border-radius:16px}.lista{border-color:var(--line)}' +
    '.t .n,.tabla th{background:var(--sel)}.t .b button,.t .b a,.vl a,.vl button,.per button,.bt-acc button{background:var(--field);color:var(--ink);border-color:var(--line);border-radius:99px}' +
    '.t .b .si,.vl a.wa,.per button.on,.bt-acc button.si{background:var(--acc);color:var(--onacc);border-color:var(--acc)}' +
    '.caja{background:var(--bg);color:var(--ink)}.modal{background:rgba(20,14,16,.5)}.mini,.esperar{color:var(--acc)}';
  return { pagina: v + comun + pagina, panel: v + comun + panel };
}

// Lo llama tuTema_: si el local eligió estilo, reemplaza colores y letra del rubro (los textos del rubro quedan).
function tmAplicar_(D, base) {
  const e = tmLeer_(D.cfg || {});
  if (!e.tema && !e.letra && !e.color) return Object.assign({}, base, { panelUi: tmPanelUi_(D, e) });
  const t = TM_TEMAS[e.tema || (D.estetica ? 'salvia' : '')];
  if (!t) { // Automático + solo color o letra: retoque sobre el diseño del rubro.
    const f = TM_LETRAS[e.letra], extra = (e.color ? ':root{--acc:' + e.color + '}.btn,.hora.sel,.dia.sel{background:' + e.color + ';border-color:' + e.color + '}' : '') +
      (f ? 'body{font-family:' + f.b + '}h1,h2,h3,.top h2,.ok h2,.bar h1{font-family:' + f.t + ';font-weight:' + f.tw + '}' : '');
    return Object.assign({}, base, { fuente: f ? base.fuente + '&' + f.q : base.fuente, css: (base.css || '') + extra, panelCss: extra, panelUi: tmPanelUi_(D, e) });
  }
  const f = TM_LETRAS[e.letra || t.letra], css = tmCss_(t, f, e.color);
  return Object.assign({}, base, { color: /^#/.test(t.bar) ? t.bar : t.bg, fuente: f.q, css: css.pagina, panelCss: css.panel, panelUi: tmPanelUi_(D, e) });
}

// ── Panel: botón "Estilo" con vista previa en vivo ──
function tmPanelUi_(D, e) {
  const temas = {}, letras = {};
  Object.keys(TM_TEMAS).forEach(k => { temas[k] = TM_TEMAS[k]; });
  Object.keys(TM_LETRAS).forEach(k => { letras[k] = TM_LETRAS[k]; });
  const ini = { tema: e.tema || '', letra: e.letra || '', color: e.color || '', rubro: D.estetica ? 'salvia' : '' };
  const fuentes = Object.keys(TM_LETRAS).map(k => TM_LETRAS[k].q).join('&');
  return `<style>
.tm-btn{display:inline-flex;align-items:center;gap:6px}.tm-btn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.tm-caja{max-width:560px}.tm-caja h3{margin-bottom:2px}.tm-ay{font-size:13px;color:var(--mut);margin-bottom:14px}
.tm-t{font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);font-weight:600;margin:16px 0 8px}
.tm-temas{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}@media(min-width:520px){.tm-temas{grid-template-columns:repeat(3,1fr)}}
.tm-tema{text-align:left;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--card);padding:0;transition:transform .15s}
.tm-tema:active{transform:scale(.98)}.tm-tema.on{border-color:var(--acc);box-shadow:0 0 0 2px var(--acc)}
.tm-mini{height:74px;padding:12px 12px 0;display:flex;flex-direction:column;justify-content:space-between}
.tm-mini b{font-size:19px;line-height:1}.tm-mini span{display:flex;gap:4px;padding-bottom:10px}.tm-mini i{width:22px;height:8px;border-radius:99px;display:block}
.tm-nom{padding:9px 12px 10px;font-size:13px;font-weight:600}.tm-nom small{display:block;font-weight:400;font-size:11.5px;color:var(--mut)}
.tm-auto{grid-column:1/-1;padding:11px 12px;font-size:13px}
.tm-cols{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.tm-col{width:34px;height:34px;border-radius:50%;border:2px solid var(--card);box-shadow:0 0 0 1px var(--line)}.tm-col.on{box-shadow:0 0 0 2px var(--ink)}
.tm-col.tm-def{background:conic-gradient(from 0deg,#A35B6B,#735F9E,#5F7D66,#A85F45,#A35B6B);opacity:.85}
.tm-otro{position:relative;width:34px;height:34px;border-radius:50%;border:1px dashed var(--mut);display:grid;place-items:center;font-size:18px;color:var(--mut);overflow:hidden}
.tm-otro input{position:absolute;inset:0;opacity:0;cursor:pointer;padding:0;border:0}
.tm-letras{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.tm-letra{border:1px solid var(--line);border-radius:14px;padding:10px 12px;text-align:left;background:var(--card)}.tm-letra.on{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset}
.tm-letra b{display:block;font-size:20px;line-height:1.15}.tm-letra small{font-size:11.5px;color:var(--mut)}
.tm-ok{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:11px 16px;border-radius:99px;font-size:14px;font-weight:600;z-index:40;box-shadow:0 8px 24px rgba(0,0,0,.2)}
.bt-fab,.bt-h{background:var(--acc);color:var(--onacc,#fff)}.bt-h button,.bt-q,.bt-f button{color:var(--onacc,#fff)}.bt-a,.bt-f{background:var(--card)}
.tm-abierto .bt-fab{display:none}
.tm-ver{display:inline-block;margin-top:12px;font-size:13px;font-weight:600;color:var(--acc);text-decoration:underline;text-underline-offset:3px}
</style>
<div class="modal" id="m-estilo"><div class="caja tm-caja"><h3>Estilo de tu página</h3><p class="tm-ay">Elegí cómo se ve tu página de turnos y este panel. Lo vas viendo acá mismo antes de guardar.</p>
<div class="tm-t">Tema</div><div class="tm-temas" id="tm-temas"></div>
<div class="tm-t">Color principal</div><div class="tm-cols" id="tm-cols"></div>
<div class="tm-t">Letra</div><div class="tm-letras" id="tm-letras"></div>
<div class="pie"><button class="btn sec" id="tm-no">Cancelar</button><button class="btn" id="tm-si">Guardar estilo</button></div>
<a class="tm-ver" id="tm-ver" target="_blank" rel="noopener">Ver mi página</a></div></div>
<script>
(function(){
var TEMAS=${JSON.stringify(temas)},LETRAS=${JSON.stringify(letras)},ACENTOS=${JSON.stringify(TM_ACENTOS)},INI=${JSON.stringify(ini)},AUTO=${JSON.stringify(TM_AUTO)};
var tmCss=${tmCss_.toString()};
var est={tema:INI.tema,letra:INI.letra,color:INI.color},vivo=document.createElement('style');document.body.appendChild(vivo);
var fl=document.createElement('link');fl.rel='stylesheet';var cargadas=false;
function $(i){return document.getElementById(i)}
function h(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function aplicar(){var k=est.tema||INI.rubro;if(!k||!TEMAS[k]){vivo.textContent=est.color?':root{--acc:'+est.color+'}':'';return}
 var css=tmCss(TEMAS[k],LETRAS[est.letra||TEMAS[k].letra],est.color);vivo.textContent=css.panel;
 var m=document.querySelector('meta[name=theme-color]');if(m)m.content=/^#/.test(TEMAS[k].bar)?TEMAS[k].bar:TEMAS[k].bg}
function pintar(){
 $('tm-temas').innerHTML='<button class="tm-tema tm-auto'+(est.tema?'':' on')+'" data-t="">'+h(AUTO)+'</button>'+Object.keys(TEMAS).map(function(k){var t=TEMAS[k],f=LETRAS[t.letra];
  return '<button class="tm-tema'+(est.tema===k?' on':'')+'" data-t="'+k+'"><div class="tm-mini" style="background:'+t.hero+';color:'+t.heroInk+'"><b style="font-family:'+h(f.t)+';font-weight:'+f.tw+'">Aa</b><span><i style="background:'+t.acc+'"></i><i style="background:'+t.card+';box-shadow:0 0 0 1px '+t.line+'"></i><i style="background:'+t.bg+';box-shadow:0 0 0 1px '+t.line+'"></i></span></div><div class="tm-nom">'+h(t.nombre)+'<small>'+h(t.desc)+'</small></div></button>'}).join('');
 $('tm-cols').innerHTML='<button class="tm-col tm-def'+(est.color?'':' on')+'" data-c="" title="El del tema" aria-label="Color del tema"></button>'+ACENTOS.map(function(c){return '<button class="tm-col'+(est.color===c?' on':'')+'" data-c="'+c+'" style="background:'+c+'" aria-label="'+c+'"></button>'}).join('')+
  '<label class="tm-otro'+(est.color&&ACENTOS.indexOf(est.color)<0?' on':'')+'" title="Otro color" style="'+(est.color&&ACENTOS.indexOf(est.color)<0?'background:'+est.color+';border-style:solid;color:#fff':'')+'">+<input type="color" id="tm-pick" value="'+(est.color||'#A35B6B')+'"></label>';
 var base=TEMAS[est.tema||INI.rubro];$('tm-letras').innerHTML='<button class="tm-letra'+(est.letra?'':' on')+'" data-l=""><b style="font-family:inherit">Del tema</b><small>'+(base?h(LETRAS[base.letra].nombre):'La del rubro')+'</small></button>'+Object.keys(LETRAS).map(function(k){var f=LETRAS[k];
  return '<button class="tm-letra'+(est.letra===k?' on':'')+'" data-l="'+k+'"><b style="font-family:'+h(f.t)+';font-weight:'+f.tw+'">'+h(f.nombre)+'</b><small style="font-family:'+h(f.b)+'">Turnos con estilo</small></button>'}).join('');
 [].forEach.call($('tm-temas').children,function(b){b.onclick=function(){est.tema=b.getAttribute('data-t');pintar();aplicar()}});
 [].forEach.call(document.querySelectorAll('#tm-cols .tm-col'),function(b){b.onclick=function(){est.color=b.getAttribute('data-c');pintar();aplicar()}});
 $('tm-pick').oninput=function(){est.color=this.value.toUpperCase();aplicar()};$('tm-pick').onchange=function(){est.color=this.value.toUpperCase();pintar();aplicar()};
 [].forEach.call($('tm-letras').children,function(b){b.onclick=function(){est.letra=b.getAttribute('data-l');pintar();aplicar()}});
}
function abrir(){if(!cargadas){fl.href='https://fonts.googleapis.com/css2?${fuentes}&display=swap';document.head.appendChild(fl);cargadas=true}
 est={tema:INI.tema,letra:INI.letra,color:INI.color};pintar();$('m-estilo').classList.add('on');document.body.classList.add('tm-abierto');
 var pub=D.pub;$('tm-ver').style.display=pub?'':'none';if(pub)$('tm-ver').href=pub.indexOf('local.nodelico.com')>-1?'https://'+D.slug+'.nodelico.com/':pub+'?l='+encodeURIComponent(D.slug)}
function cerrar(){$('m-estilo').classList.remove('on');document.body.classList.remove('tm-abierto')}
$('tm-no').onclick=function(){est={tema:INI.tema,letra:INI.letra,color:INI.color};vivo.textContent='';cerrar()};
$('m-estilo').onclick=function(e){if(e.target===this)$('tm-no').onclick()};
$('tm-si').onclick=function(){var b=this;b.disabled=true;b.textContent='Guardando…';
 api({accion:'panel_estilo',tema:est.tema,letra:est.letra,color:est.color}).then(function(r){b.disabled=false;b.textContent='Guardar estilo';
  if(!r.ok){alert(r.error||'No se pudo guardar.');return}INI.tema=est.tema;INI.letra=est.letra;INI.color=est.color;cerrar();
  var t=document.createElement('div');t.className='tm-ok';t.textContent='Listo: tu página ya tiene el estilo nuevo';document.body.appendChild(t);setTimeout(function(){t.remove()},3200)})
 .catch(function(){b.disabled=false;b.textContent='Guardar estilo';alert('Sin conexión. No se guardó nada.')})};
var nav=document.querySelector('.nav'),btn=document.createElement('button');btn.className='tm-btn';btn.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.6-1.3-.6-2.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/></svg>Estilo';btn.onclick=abrir;
if(nav)nav.appendChild(btn);
})();
</script>`;
}

// ── Acción del panel: guardar el estilo en la planilla ──
function tmManejar_(q, b, T, ss, D, L, lock) {
  if (String(b.accion || '') !== 'panel_estilo') return null;
  const tema = String(b.tema || ''), letra = String(b.letra || ''), color = String(b.color || '').toUpperCase();
  if (tema && !TM_TEMAS[tema]) return { resp: { ok: false, error: 'Ese tema no existe.' } };
  if (letra && !TM_LETRAS[letra]) return { resp: { ok: false, error: 'Esa letra no existe.' } };
  if (color && !/^#[0-9A-F]{6}$/.test(color)) return { resp: { ok: false, error: 'Ese color no es válido.' } };
  return { resp: lock(() => {
    tmMigrar_(ss);
    const val = { tema: tema ? TM_TEMAS[tema].nombre : TM_AUTO, tema_color: color, tema_letra: letra ? TM_LETRAS[letra].nombre : 'Del tema' };
    Object.keys(val).forEach(k => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: val[k] }, false));
    return { ok: true };
  }) };
}

// ── Planilla: filas tema / tema_color / tema_letra en Configuración ──
function tmMigrar_(ssOId) {
  const ss = typeof ssOId === 'string' ? SpreadsheetApp.openById(ssOId) : ssOId, sh = ss.getSheetByName('Configuración');
  if (!sh) return 'sin Configuración';
  const n = sh.getLastRow(), claves = sh.getRange(1, 1, n, 1).getValues().map(r => String(r[0]));
  if (claves.indexOf('tema') >= 0) return 'ya estaba';
  let ref = claves.indexOf('nombre_local') + 1; if (ref < 4) ref = n; // fila "normal" para copiar el formato
  let refSec = 0; for (let i = 4; i <= n; i++) if (!claves[i - 1] && sh.getRange(i, 2).getValue()) { refSec = i; break; }
  const filas = [
    ['', 'Estilo de la página y el panel', '', ''],
    ['tema', 'Tema', TM_AUTO, 'Colores de tu página y del panel. También se cambia desde el panel, botón "Estilo".', [TM_AUTO].concat(Object.keys(TM_TEMAS).map(k => TM_TEMAS[k].nombre))],
    ['tema_color', 'Color principal (opcional)', '', 'Un color en formato #RRGGBB (ej.: #A35B6B). Vacío = el del tema.'],
    ['tema_letra', 'Letra', 'Del tema', '', ['Del tema'].concat(Object.keys(TM_LETRAS).map(k => TM_LETRAS[k].nombre))]
  ];
  const r0 = n + 1; sh.insertRowsAfter(n, filas.length);
  filas.forEach((f, i) => {
    const row = r0 + i;
    sh.getRange(f[0] ? ref : (refSec || ref), 1, 1, 4).copyTo(sh.getRange(row, 1, 1, 4), { formatOnly: true });
    const c = sh.getRange(row, 3); c.clearDataValidations();
    sh.getRange(row, 1, 1, 4).setValues([f.slice(0, 4)]);
    if (f[4]) c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(f[4], true).setAllowInvalid(false).build());
    if (f[0] === 'tema_color') c.setNumberFormat('@');
    sh.setRowHeight(row, f[0] ? 32 : 38);
  });
  return 'filas de estilo agregadas';
}
// Correr una vez desde el editor: suma las filas de estilo a la plantilla, las demos y todos los locales de turnos.
function migrarTemasTodo() {
  const L = tuLocales_(), ids = ['TURNOS_PLANTILLA_ID', 'TURNOS_DEMO_ID', 'BARBER_DEMO_ID', 'ESTETICA_DEMO_ID', 'CANCHA_DEMO_ID'].map(nlProp_).concat(Object.keys(L).map(s => L[s].sheet)), vistos = {};
  ids.filter(Boolean).forEach(id => { if (vistos[id]) return; vistos[id] = 1; try { Logger.log(id + ' → ' + tmMigrar_(id)); } catch (e) { Logger.log(id + ' → error: ' + e); } });
}

// ── Alta: lo que elige el dueño en el formulario ──
function tmAlta_(d) {
  const t = tmClave_(d && d.tema, TM_TEMAS), l = tmClave_(d && d.tema_letra, TM_LETRAS), c = String((d && d.tema_color) || '').toUpperCase();
  return { tema: t ? TM_TEMAS[t].nombre : TM_AUTO, tema_letra: l ? TM_LETRAS[l].nombre : 'Del tema', tema_color: /^#[0-9A-F]{6}$/.test(c) ? c : '' };
}

// Prueba rápida desde el editor (no toca nada).
function probarTemas() {
  const D = { cfg: { tema: 'Rosa nude', tema_color: '', tema_letra: '' }, estetica: true };
  const r = tmAplicar_(D, { color: '#000', fuente: 'x', css: '', txt: {} });
  Logger.log([r.color, r.fuente, r.css.length, r.panelCss.length, r.panelUi.length].join(' | '));
  Logger.log(JSON.stringify(tmAlta_({ tema: 'noche', tema_letra: 'moderna', tema_color: '#a35b6b' })));
}
