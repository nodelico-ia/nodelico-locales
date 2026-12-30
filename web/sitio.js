// Nodelico · sitio principal (sin dependencias)
(function () {
  var C = window.NODELICO || {};

  // Medición anónima: solo cuenta visitas y clics por página y origen (sin cookies, sin IP, sin datos personales).
  // Para no contar tus propias visitas: abrí una vez nodelico.com/?nomedir en cada equipo (y ?medir para volver).
  var medir = (function () {
    var url = C.medir, host = location.hostname;
    try {
      var q = new URLSearchParams(location.search);
      if (q.has('nomedir')) localStorage.setItem('nodelico_nomedir', '1');
      if (q.has('medir')) localStorage.removeItem('nodelico_nomedir');
      if (localStorage.getItem('nodelico_nomedir')) url = '';
    } catch (e) {}
    if (!url || !/(^|\.)nodelico\.com$/.test(host)) return function () {};
    var origen = 'directo';
    try {
      var utm = new URLSearchParams(location.search).get('utm_source'), ref = document.referrer ? new URL(document.referrer).hostname : '';
      var guardado = sessionStorage.getItem('nodelico_origen');
      if (utm) origen = utm;
      else if (ref && !/(^|\.)nodelico\.com$/.test(ref)) origen = ref.replace(/^(www|m|l|lm)\./, '').replace(/\.(com|net|org)(\.\w\w)?$/, '');
      else if (guardado) origen = guardado;
      sessionStorage.setItem('nodelico_origen', origen);
    } catch (e) {}
    return function (ev) {
      try {
        var b = JSON.stringify({ accion: 'evento_web', e: ev, p: location.pathname, o: origen });
        if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([b], { type: 'text/plain;charset=utf-8' }))) return;
        fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: b });
      } catch (e) {}
    };
  })();
  medir('visita');
  if (/^\/(estetica|peluquerias|canchas|restaurantes|lavaderos|alquileres)\//.test(location.pathname)) medir('rubro');
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a');
    if (!a) return;
    var h = a.getAttribute('href') || '', k = a.dataset.medir;
    if (!k) {
      if (a.id === 'calc-cta') k = 'calculadora_cta';
      else if (a.closest('.plan-pie')) k = 'plan_consultar';
      else if (/wa\.me\//.test(h)) k = 'whatsapp';
      else if (/^mailto:/.test(h)) k = 'mail';
      else if (/contacto\/?(\?|#|$)/.test(h)) k = 'cta_demo';
      else if (/local\.nodelico\.com\/(planes|demo|\?l=)/.test(h)) k = 'probar_demo';
    }
    if (k) medir(k);
  });

  // Línea bajo la barra al hacer scroll
  var barra = document.getElementById('barra');
  function linea() { if (barra) barra.classList.toggle('con-linea', window.scrollY > 8); }
  window.addEventListener('scroll', linea, { passive: true }); linea();

  // Demo del hero: chat por rubro que se escribe como una persona
  (function () {
    var datosEl = document.getElementById('d-datos'), chat = document.getElementById('d-chat');
    if (!datosEl || !chat) return;
    var D = JSON.parse(datosEl.textContent), quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var $ = function (id) { return document.getElementById(id); };
    var estado = $('d-estado'), chips = $('d-chips'), turno = 0, actual = D.orden[0], visto = false;
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function burbuja(m) {
      var el = document.createElement(m[0] === 'audio' ? 'div' : 'p');
      if (m[0] === 'audio') { el.className = 'msj in msj-audio'; el.innerHTML = '<span class="audio-play" aria-hidden="true"></span><span class="audio-onda" aria-hidden="true"></span><span class="mono">' + esc(m[1]) + '</span><small>' + esc(D.escuchado) + ': “' + esc(m[2]) + '”</small>'; }
      else { el.className = 'msj ' + m[0]; el.textContent = m[1]; }
      return el;
    }
    function bajar() { chat.scrollTop = chat.scrollHeight; }
    function escribiendo(on) {
      estado.lastElementChild.textContent = on ? estado.dataset.esc : estado.dataset.en;
      estado.classList.toggle('esc', on);
      var p = chat.querySelector('.msj-puntos');
      if (on && !p) { p = document.createElement('p'); p.className = 'msj out msj-puntos'; p.innerHTML = '<i></i><i></i><i></i>'; chat.appendChild(p); bajar(); }
      if (!on && p) p.remove();
    }
    function espera(ms, t) { return new Promise(function (ok, no) { setTimeout(function () { t === turno ? ok() : no(); }, quieto ? 0 : ms); }); }
    // Demora proporcional al largo (acelerada para la web: en WhatsApp es 15 a 30 s)
    function demora(m) { return Math.min(3200, 900 + String(m[1]).length * 28); }
    function reproducir(lista, t, limpiar) {
      if (limpiar) chat.innerHTML = '';
      var p = Promise.resolve();
      lista.forEach(function (m) {
        p = p.then(function () {
          if (m[0] === 'out') { escribiendo(true); return espera(demora(m), t).then(function () { escribiendo(false); chat.appendChild(burbuja(m)); bajar(); return espera(350, t); }); }
          return espera(m[0] === 'audio' ? 900 : 700, t).then(function () { chat.appendChild(burbuja(m)); bajar(); return espera(500, t); });
        });
      });
      return p.catch(function () {});
    }
    function tabla(e) {
      var fila = function (f, nueva) { return '<div class="hf' + (nueva ? ' hf-nueva' : '') + '" role="row">' + f.map(function (v, i) { return '<span>' + (i === 4 ? '<i class="chip' + (nueva ? ' chip-nuevo' : '') + '">' + esc(v) + '</i>' : esc(v)) + '</span>'; }).join('') + '</div>'; };
      return '<div class="hf hf-cab" role="row">' + e.cols.map(function (c) { return '<span role="columnheader">' + esc(c) + '</span>'; }).join('') + '</div>' + fila(e.fila) + fila(e.nueva, true);
    }
    function elegir(k, animar) {
      var e = D[k]; if (!e) return; actual = k; var t = ++turno;
      document.querySelectorAll('.demo-tabs [data-r]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.r === k ? 'true' : 'false'); });
      $('d-av').textContent = e.inicial; $('d-contacto').textContent = e.contacto; $('d-hora').textContent = e.hora; $('d-hoja').textContent = e.hoja;
      var link = $('d-link'); if (link) { link.hidden = k === 'taller'; link.href = link.href.split('#')[0] + '#' + k; }
      chips.querySelectorAll('.chip-p').forEach(function (b) { b.remove(); });
      e.chips.forEach(function (ch, i) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chip-p'; b.dataset.i = i; b.textContent = ch[0]; chips.appendChild(b); });
      chips.classList.remove('listo');
      var tb = $('d-tabla'); tb.innerHTML = tabla(e); tb.classList.remove('llego');
      escribiendo(false);
      if (!animar) { chat.innerHTML = ''; e.msjs.forEach(function (m) { chat.appendChild(burbuja(m)); }); chips.classList.add('listo'); tb.classList.add('llego'); bajar(); return; }
      reproducir(e.msjs, t, true).then(function () { if (t !== turno) return; tb.classList.add('llego'); chips.classList.add('listo'); });
    }
    document.querySelectorAll('.demo-tabs [data-r]').forEach(function (b) { b.addEventListener('click', function () { elegir(b.dataset.r, true); }); });
    chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('.chip-p'); if (!b) return;
      var ch = D[actual].chips[+b.dataset.i]; b.remove(); var t = ++turno;
      reproducir([['in', ch[0]]].concat(ch[1].map(function (x) { return ['out', x]; })), t, false);
    });
    // Arranca cuando el chat se ve (en el celular queda más abajo)
    if (quieto || !('IntersectionObserver' in window)) { chips.classList.add('listo'); $('d-tabla').classList.add('llego'); return; }
    var io = new IntersectionObserver(function (es) { if (!visto && es[0].isIntersecting) { visto = true; io.disconnect(); elegir(actual, true); } }, { threshold: .35 });
    io.observe(chat);
  })();

  // Hero sin bot (config "bot": false): página del local de demostración + lo que entra en el panel
  (function () {
    var datosEl = document.getElementById('d-datos'), img = document.getElementById('w-img');
    if (!datosEl || !img) return;
    var D = JSON.parse(datosEl.textContent).web, $ = function (id) { return document.getElementById(id); };
    document.querySelectorAll('.demo-tabs [data-r]').forEach(function (b) {
      b.addEventListener('click', function () {
        var e = D[b.dataset.r]; if (!e) return;
        document.querySelectorAll('.demo-tabs [data-r]').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        img.src = e.img; img.alt = e.contacto; $('w-aviso').textContent = e.aviso; $('d-hora').textContent = e.hora;
        $('d-hoja').textContent = e.hoja; $('d-link').href = e.url;
        var tb = $('d-tabla'); tb.classList.remove('llego'); tb.innerHTML = e.tabla; void tb.offsetWidth; tb.classList.add('llego');
      });
    });
  })();

  // Calculadora de rentabilidad: una cuenta simple, todo en el navegador
  (function () {
    var f = document.getElementById('calc'); if (!f) return;
    var $ = function (id) { return document.getElementById(id); };
    var mon = f.dataset.moneda || '$', pesos = function (n) { return mon + ' ' + Math.round(n).toLocaleString('es-AR'); };
    var num = function (id) { return +String($(id).value).replace(/\D/g, '') || 0; };
    function cuenta() {
      ['c-consultas', 'c-perdidas', 'c-conv', 'c-margen'].forEach(function (id) { var i = $(id); $(id + '-v').textContent = (+i.value).toLocaleString('es-AR') + i.dataset.suf; });
      var ventas = num('c-consultas') * num('c-perdidas') / 100 * num('c-conv') / 100,
        fact = ventas * num('c-ticket'), gan = fact * num('c-margen') / 100, abono = +$('c-plan').value, neto = gan - abono;
      $('r-ventas').textContent = ventas.toLocaleString('es-AR', { maximumFractionDigits: 1 });
      $('r-fact').textContent = pesos(fact); $('r-gan').textContent = pesos(gan);
      $('r-abono').textContent = '− ' + pesos(abono);
      $('r-neto').textContent = (neto < 0 ? '− ' : '') + pesos(Math.abs(neto));
      var v = $('r-ver'); v.textContent = neto < 0 ? f.dataset.bajo : f.dataset.ok; v.classList.toggle('bajo', neto < 0);
    }
    $('c-ticket').addEventListener('input', function () {
      var n = String(this.value).replace(/\D/g, '').slice(0, 9); this.value = n ? (+n).toLocaleString('es-AR') : '';
    });
    // Al pedir contacto desde la calculadora, va el resumen de sus números
    var cta = document.getElementById('calc-cta');
    if (cta) cta.addEventListener('click', function () {
      var txt = 'Calculadora: ' + num('c-consultas') + ' consultas/mes, ' + num('c-perdidas') + '% perdidas, ticket ' + mon + ' ' + num('c-ticket') + ', ' + $('c-plan').selectedOptions[0].textContent;
      var h = document.getElementById('f-plan');
      if (cta.getAttribute('href').charAt(0) === '#') { if (h) h.value = txt; }
      else cta.href = cta.getAttribute('href').split('?')[0] + '?plan=' + encodeURIComponent(txt);
    });
    var usada = false; f.addEventListener('input', function () { if (!usada) { usada = true; medir('calculadora_uso'); } });
    f.addEventListener('input', cuenta); f.addEventListener('change', cuenta); cuenta();
  })();

  // Plan o números que vienen de otra página (contacto/?plan=...)
  try { var q = new URLSearchParams(location.search).get('plan'), fp = document.getElementById('f-plan'); if (q && fp) fp.value = q.slice(0, 200); } catch (e) {}

  // Planes: lista de gastronomía con salón u otros rubros (?lista=gastro|otro). El botón "Quiero este" anota cuál.
  try {
    var lq = new URLSearchParams(location.search).get('lista'), lr = document.getElementById('lista-' + lq);
    if (lr) lr.checked = true;
    var listaCta = function () {
      var g = document.getElementById('lista-gastro'), con = g && g.checked;
      document.querySelectorAll('[data-plan-base]').forEach(function (a) {
        a.href = a.getAttribute('href').split('?')[0] + '?plan=' + encodeURIComponent(a.dataset.planBase + (con ? ' · gastronomía con salón' : ' · otro rubro'));
      });
    };
    document.querySelectorAll('.lista-radio').forEach(function (r) { r.addEventListener('change', function () { listaCta(); medir('planes_lista_' + r.value); }); });
    listaCta();
  } catch (e) {}

  // Menú del celular: se cierra al elegir una opción
  document.querySelectorAll('.menu-cel a').forEach(function (a) { a.addEventListener('click', function () { a.closest('details').open = false; }); });

  // "Consultar" en un plan deja anotado cuál
  document.querySelectorAll('[data-plan]').forEach(function (a) {
    a.addEventListener('click', function () { var f = document.getElementById('f-plan'); if (f) f.value = a.dataset.plan; });
  });

  // Formulario de contacto
  var form = document.getElementById('form'), estado = document.getElementById('form-estado');
  if (!form) return;
  function decir(txt, clase) { estado.textContent = txt; estado.className = 'form-estado' + (clase ? ' ' + clase : ''); }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = {};
    new FormData(form).forEach(function (v, k) { d[k] = String(v).trim(); });
    if (!d.nombre || !d.negocio || !d.contacto || !form.querySelector('#f-consent').checked) { decir(form.dataset.falta, 'mal'); return; }
    d.idioma = form.dataset.lang; d.origen = location.href; d.fecha = new Date().toISOString();
    var boton = form.querySelector('button'); boton.disabled = true; decir(form.dataset.enviando);
    function fin(ok) { boton.disabled = false; if (ok) { form.reset(); decir(form.dataset.ok, 'ok'); medir('formulario_enviado'); } else decir(form.dataset.error, 'mal'); }
    if (C.leadUrl) {
      // Apps Script: text/plain evita el preflight CORS
      fetch(C.leadUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'lead_web', datos: d }) })
        .then(function () { fin(true); }, function () { fin(false); });
    } else if (C.whatsapp) {
      var txt = 'Hola, soy ' + d.nombre + ' de ' + d.negocio + (d.rubro ? ' (' + d.rubro + ')' : '') + '. Quiero una demo de Nodelico.';
      window.open('https://wa.me/' + C.whatsapp + '?text=' + encodeURIComponent(txt), '_blank', 'noopener');
      fin(true);
    } else if (C.email) {
      location.href = 'mailto:' + C.email + '?subject=' + encodeURIComponent('Demo Nodelico · ' + d.negocio) + '&body=' + encodeURIComponent(JSON.stringify(d, null, 2));
      fin(true);
    } else {
      fin(false);
    }
  });
})();
