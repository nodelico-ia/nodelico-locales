// Panel como app: botón "Instalar app" + guía de un toque (Android, iPhone, compu), nombre del local en el ícono,
// service worker (abre sin conexión con lo último guardado) y aviso cuando se corta internet.
// Lo suma panel.html a la pantalla del panel (va dentro del HTML que se muestra con document.write).
(function () {
  if (window.nlInstalarListo) return;
  window.nlInstalarListo = true;
  var d = document, w = window, nav = navigator, ua = nav.userAgent || '';
  var q = new URLSearchParams(location.search);
  var host = location.hostname;
  var enNodelico = /(^|\.)nodelico\.com$/.test(host);
  var pruebas = /^(localhost|127\.0\.0\.1)$/.test(host);

  var standalone = function () {
    return (w.matchMedia && (w.matchMedia('(display-mode: standalone)').matches || w.matchMedia('(display-mode: fullscreen)').matches || w.matchMedia('(display-mode: window-controls-overlay)').matches)) || nav.standalone === true;
  };
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var dentroDeApp = /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|TikTok|musical_ly|Snapchat|; wv\)/.test(ua);
  var iosOtro = ios && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  var samsung = /SamsungBrowser/.test(ua);
  var macSafari = !ios && /Macintosh/.test(ua) && /Version\/\d+.*Safari/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  var celu = ios || android || /Mobi/.test(ua);

  // ---- Nombre del local, ícono y manifest ----
  var nombre = (d.title || '').split(' · ')[0].trim() || 'Panel';
  var slug = q.get('l') || ((host.match(/^([a-z0-9-]+)\.nodelico\.com$/) || [])[1] || '');
  if (/^(local|www|rapido)$/.test(slug)) slug = '';
  function meta(n, v) { var m = d.querySelector('meta[name="' + n + '"]'); if (!m) { m = d.createElement('meta'); m.name = n; d.head.appendChild(m); } m.content = v; }
  function link(rel, href, extra) {
    var l = d.querySelector('link[rel="' + rel + '"]');
    if (!l) { l = d.createElement('link'); l.rel = rel; d.head.appendChild(l); }
    l.href = href; if (extra) for (var k in extra) l.setAttribute(k, extra[k]);
    return l;
  }
  meta('apple-mobile-web-app-capable', 'yes');
  meta('mobile-web-app-capable', 'yes');
  meta('apple-mobile-web-app-status-bar-style', 'default');
  meta('apple-mobile-web-app-title', nombre.slice(0, 20));
  meta('application-name', nombre.slice(0, 20));
  link('apple-touch-icon', '/icono-panel-180.png', { sizes: '180x180' });
  // Manifest con el nombre del local (Worker /_n/manifest). Si todavía no responde, queda el genérico (manifest.webmanifest).
  if (slug && enNodelico) {
    var borde = w.NL_BORDE != null ? w.NL_BORDE : (host === 'local.nodelico.com' ? 'https://rapido.nodelico.com' : '');
    var murl = borde + '/_n/manifest?l=' + encodeURIComponent(slug) + (borde ? '&o=' + encodeURIComponent(location.origin) : '');
    fetch(murl).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (m) {
      if (m && m.start_url) link('manifest', murl, borde ? { crossorigin: 'anonymous' } : null);
    }).catch(function () {});
  }

  // ---- Service worker: avisos y apertura sin conexión ----
  if ('serviceWorker' in nav && (enNodelico || pruebas) && location.protocol !== 'file:') {
    nav.serviceWorker.register('/sw.js').catch(function () {});
  }

  // ---- Sin conexión ----
  var css = '' +
    '#nl-in-fila{position:fixed;bottom:calc(14px + env(safe-area-inset-bottom));z-index:15;display:flex;gap:8px;align-items:center}' +
    '#nl-in-fila #nl-guia{position:static!important}' +
    '.nl-in-pill{display:inline-flex;align-items:center;gap:7px;padding:9px 14px 9px 12px;border-radius:99px;background:#202327;color:#FAFAF8;border:0;box-shadow:0 8px 22px -10px rgba(0,0,0,.55);font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .15s ease}' +
    '.nl-in-pill:active{transform:scale(.96)}.nl-in-pill i{width:7px;height:7px;border-radius:50%;background:#16A05A;box-shadow:0 0 0 3px rgba(22,160,90,.22)}' +
    '#nl-in-hoja{position:fixed;inset:0;z-index:70;background:rgba(18,19,22,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);display:flex;align-items:flex-end;justify-content:center;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#202327;animation:nlInF .2s ease}' +
    '#nl-in-hoja *{box-sizing:border-box}#nl-in-hoja .nl-in-c{position:relative;background:#FDFCFA;width:100%;max-width:440px;border-radius:22px 22px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px -12px rgba(0,0,0,.3);animation:nlInS .28s cubic-bezier(.2,.8,.2,1);max-height:92vh;overflow:auto}' +
    '@media (min-width:700px){#nl-in-hoja{align-items:center}#nl-in-hoja .nl-in-c{border-radius:22px}}' +
    '@keyframes nlInF{from{opacity:0}}@keyframes nlInS{from{transform:translateY(40px);opacity:0}}' +
    '@media (prefers-reduced-motion:reduce){#nl-in-hoja,#nl-in-hoja .nl-in-c{animation:none}}' +
    '#nl-in-hoja .nl-in-cab{display:flex;gap:14px;align-items:center;margin-bottom:14px}' +
    '#nl-in-hoja .nl-in-ic{width:56px;height:56px;border-radius:14px;flex:none;box-shadow:0 6px 16px -8px rgba(0,0,0,.5)}' +
    '#nl-in-hoja h2{font-size:18px;line-height:1.2;margin:0 0 3px;font-weight:700;letter-spacing:-.01em}' +
    '#nl-in-hoja .nl-in-sub{margin:0;color:#6B6F75;font-size:13.5px}' +
    '#nl-in-hoja ul.nl-in-ben{list-style:none;padding:0;margin:0 0 16px;display:grid;gap:7px}' +
    '#nl-in-hoja ul.nl-in-ben li{display:flex;gap:9px;align-items:flex-start;font-size:14px;color:#3A3E44}' +
    '#nl-in-hoja ul.nl-in-ben svg{flex:none;margin-top:2px;color:#16A05A}' +
    '#nl-in-hoja ol{list-style:none;padding:0;margin:0 0 16px;display:grid;gap:10px;counter-reset:p}' +
    '#nl-in-hoja ol li{counter-increment:p;display:flex;gap:12px;align-items:center;background:#F4F2EE;border-radius:14px;padding:11px 13px;font-size:14.5px}' +
    '#nl-in-hoja ol li:before{content:counter(p);flex:none;width:24px;height:24px;border-radius:50%;background:#202327;color:#FAFAF8;font:700 12px/24px system-ui,sans-serif;text-align:center}' +
    '#nl-in-hoja ol li b{font-weight:650}' +
    '#nl-in-hoja .nl-in-sim{display:inline-flex;vertical-align:-5px;align-items:center;justify-content:center;width:26px;height:26px;border-radius:7px;background:#fff;border:1px solid rgba(0,0,0,.1);margin:0 2px;color:#0A84FF}' +
    '#nl-in-hoja .nl-in-nota{font-size:12.5px;color:#7A7E84;margin:-6px 0 14px}' +
    '#nl-in-hoja .nl-in-bt{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}' +
    '#nl-in-hoja button{position:static;height:auto;width:auto;min-height:0;margin:0;box-shadow:none;text-transform:none;letter-spacing:normal;line-height:1.2;font:inherit;font-weight:600;font-size:14.5px;cursor:pointer;border-radius:12px;border:1px solid rgba(0,0,0,.12);background:#fff;color:inherit;padding:12px 16px;-webkit-tap-highlight-color:transparent}' +
    '#nl-in-hoja button.nl-in-pri{background:#202327;color:#FAFAF8;border-color:#202327;flex:1;min-width:150px}' +
    '#nl-in-net{position:fixed;left:12px;right:12px;margin:0 auto;width:fit-content;top:calc(10px + env(safe-area-inset-top));transform:translateY(-160%);z-index:80;background:#202327;color:#FAFAF8;padding:9px 15px;border-radius:99px;font:600 13px/1.2 system-ui,-apple-system,sans-serif;box-shadow:0 10px 26px -10px rgba(0,0,0,.6);transition:transform .3s ease;display:flex;gap:8px;align-items:center;text-align:center}' +
    '#nl-in-net.on{transform:none}#nl-in-net i{width:7px;height:7px;border-radius:50%;background:#E0A030;flex:none}#nl-in-net.ok i{background:#16A05A}' +
    '#nl-in-toast{position:fixed;left:50%;bottom:calc(70px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:80;background:#202327;color:#FAFAF8;padding:11px 16px;border-radius:14px;font:600 13.5px/1.3 system-ui,sans-serif;box-shadow:0 10px 26px -10px rgba(0,0,0,.6);max-width:calc(100vw - 32px);text-align:center}';
  var st = d.createElement('style'); st.id = 'nl-in-css'; st.textContent = css; d.head.appendChild(st);

  var red = d.createElement('div'); red.id = 'nl-in-net'; red.setAttribute('role', 'status'); red.setAttribute('aria-live', 'polite');
  d.body.appendChild(red);
  var tRed;
  function mostrarRed(on) {
    clearTimeout(tRed);
    red.className = on ? 'on' : 'on ok';
    red.innerHTML = '<i></i>' + (on ? 'Sin conexión. Ves lo último guardado; para cambiar algo, esperá a que vuelva.' : 'Volvió la conexión');
    if (!on) tRed = setTimeout(function () { red.className = ''; }, 2600);
  }
  w.addEventListener('offline', function () { mostrarRed(true); });
  w.addEventListener('online', function () { mostrarRed(false); });
  if (nav.onLine === false) mostrarRed(true);

  // ---- Instalar ----
  if (standalone()) { guardarInst(); return; }
  var promesa = w.nlBip || null; // panel.html lo guarda apenas carga (beforeinstallprompt sale una sola vez)
  w.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); promesa = w.nlBip = e; armar(); });
  w.addEventListener('appinstalled', function () {
    promesa = w.nlBip = null; guardarInst();
    cerrar(); quitarPill();
    toast('Listo. Ya tenés el panel de ' + nombre + ' en tu pantalla de inicio.');
  });
  function guardarInst() { try { localStorage.setItem('nl_inst_ok', '1'); } catch (e) {} }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  // Qué camino tiene este equipo.
  function modo() {
    if (promesa) return 'prompt';
    if (dentroDeApp) return 'afuera';
    if (ios) return iosOtro ? 'ios-otro' : 'ios';
    if (samsung) return 'samsung';
    if (android) return 'android';
    if (macSafari) return 'mac';
    return '';
  }

  var IC = {
    compartir: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
    mas: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
    puntos: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
    puntosH: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    menu: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
    ok: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>'
  };
  function sim(i) { return '<span class="nl-in-sim" aria-hidden="true">' + IC[i] + '</span>'; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function pasos(m) {
    if (m === 'ios') return '<ol>' +
      '<li><span>Tocá ' + sim('compartir') + ' <b>Compartir</b> (abajo en el iPhone, arriba en el iPad). Si no lo ves, tocá ' + sim('puntosH') + ' primero.</span></li>' +
      '<li><span>Bajá y tocá ' + sim('mas') + ' <b>Agregar a pantalla de inicio</b>.</span></li>' +
      '<li><span>Tocá <b>Agregar</b>. Queda el ícono de ' + esc(nombre) + '.</span></li></ol>';
    if (m === 'ios-otro') return '<ol>' +
      '<li><span>Tocá ' + sim('compartir') + ' <b>Compartir</b>, arriba a la derecha junto a la dirección.</span></li>' +
      '<li><span>Tocá ' + sim('mas') + ' <b>Agregar a pantalla de inicio</b>.</span></li>' +
      '<li><span>Tocá <b>Agregar</b>.</span></li></ol>' +
      '<p class="nl-in-nota">Si no aparece la opción, abrí este mismo link en Safari.</p>';
    if (m === 'android') return '<ol>' +
      '<li><span>Tocá ' + sim('puntos') + ' arriba a la derecha.</span></li>' +
      '<li><span>Tocá <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>.</span></li>' +
      '<li><span>Confirmá con <b>Instalar</b>.</span></li></ol>';
    if (m === 'samsung') return '<ol>' +
      '<li><span>Tocá ' + sim('menu') + ' abajo a la derecha.</span></li>' +
      '<li><span>Tocá <b>Agregar página a</b> y después <b>Pantalla de inicio</b>.</span></li>' +
      '<li><span>Confirmá con <b>Agregar</b>.</span></li></ol>';
    if (m === 'mac') return '<ol>' +
      '<li><span>En la barra de arriba tocá <b>Archivo</b>.</span></li>' +
      '<li><span>Elegí <b>Agregar al Dock</b> y confirmá.</span></li></ol>';
    if (m === 'afuera') return '<ol>' +
      '<li><span>Esta pantalla se abrió dentro de otra app (WhatsApp, Instagram…) y desde acá no se puede instalar.</span></li>' +
      '<li><span>Tocá <b>Copiar link</b> y pegalo en ' + (ios ? '<b>Safari</b>' : '<b>Chrome</b>') + '.</span></li>' +
      '<li><span>Ahí vas a ver el botón <b>Instalar app</b>.</span></li></ol>';
    return '';
  }

  var hoja = null;
  function cerrar() { if (hoja) { hoja.remove(); hoja = null; } }
  function abrir(auto) {
    cerrar();
    var m = modo();
    if (!m) return;
    hoja = d.createElement('div'); hoja.id = 'nl-in-hoja';
    hoja.setAttribute('role', 'dialog'); hoja.setAttribute('aria-modal', 'true'); hoja.setAttribute('aria-labelledby', 'nl-in-tit');
    var ben = '<ul class="nl-in-ben">' +
      '<li>' + IC.ok + '<span>Se abre de un toque desde la pantalla de inicio, sin buscar el link.</span></li>' +
      '<li>' + IC.ok + '<span>Pantalla completa, como cualquier app del celu.</span></li>' +
      '<li>' + IC.ok + '<span>Si se corta internet, ves lo último guardado.</span></li></ul>';
    var botones = m === 'prompt'
      ? '<button type="button" data-a="no">Ahora no</button><button type="button" class="nl-in-pri" data-a="instalar">Instalar app</button>'
      : m === 'afuera'
        ? '<button type="button" data-a="no">Cerrar</button><button type="button" class="nl-in-pri" data-a="copiar">Copiar link</button>'
        : '<button type="button" class="nl-in-pri" data-a="no">Entendido</button>';
    hoja.innerHTML = '<div class="nl-in-c"><div class="nl-in-cab"><img class="nl-in-ic" src="/icono-panel-192.png" alt="" width="56" height="56">' +
      '<div><h2 id="nl-in-tit">Tené el panel como app</h2><p class="nl-in-sub">' + esc(nombre) + ' en la pantalla de inicio de ' + (celu ? 'tu celular' : 'tu compu') + '.</p></div></div>' +
      ben + pasos(m) + '<div class="nl-in-bt">' + botones + '</div></div>';
    d.body.appendChild(hoja);
    var pri = hoja.querySelector('.nl-in-pri'); if (pri) try { pri.focus({ preventScroll: true }); } catch (e) {}
    hoja.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (e.target === hoja || (b && b.dataset.a === 'no')) {
        try { localStorage.setItem('nl_inst_no', String(Date.now())); } catch (x) {}
        cerrar(); return;
      }
      if (!b) return;
      if (b.dataset.a === 'instalar' && promesa) {
        var ev = promesa;
        ev.prompt();
        (ev.userChoice || Promise.resolve({})).then(function (r) {
          if (r && r.outcome === 'accepted') { promesa = w.nlBip = null; guardarInst(); cerrar(); quitarPill(); }
          else { try { localStorage.setItem('nl_inst_no', String(Date.now())); } catch (x) {} cerrar(); }
        });
      }
      if (b.dataset.a === 'copiar') {
        var u = location.href;
        (nav.clipboard ? nav.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'Copiado'; }, function () { w.prompt('Copiá este link:', u); });
      }
    });
    d.addEventListener('keydown', function esc_(e) { if (e.key === 'Escape') { cerrar(); d.removeEventListener('keydown', esc_); } });
  }
  w.nlInstalarAbrir = abrir;

  // Botón "Instalar app" al lado de "Guía" (mismo lado; en restaurantes va a la derecha).
  var pill = null;
  function quitarPill() { if (pill) { pill.remove(); pill = null; } }
  function armar() {
    if (standalone() || pill || d.getElementById('nl-in-pill') || !modo()) return;
    // Ya la instaló desde este equipo: el botón vuelve solo si el navegador avisa que se puede instalar de nuevo (la desinstaló).
    if (leer('nl_inst_ok') && !promesa) return;
    if (!celu && modo() !== 'prompt' && modo() !== 'mac') return;
    var guia = d.getElementById('nl-guia');
    var fila = d.getElementById('nl-in-fila');
    if (!fila) {
      fila = d.createElement('div'); fila.id = 'nl-in-fila';
      var der = guia && guia.style.right && guia.style.right !== 'auto';
      fila.style[der ? 'right' : 'left'] = '14px';
      if (der) fila.style.flexDirection = 'row-reverse';
      d.body.appendChild(fila);
      if (guia) fila.appendChild(guia);
    }
    pill = d.createElement('button'); pill.type = 'button'; pill.className = 'nl-in-pill'; pill.id = 'nl-in-pill';
    pill.innerHTML = '<i></i>Instalar app';
    pill.setAttribute('aria-label', 'Instalar el panel como app');
    pill.onclick = function () { abrir(false); };
    fila.appendChild(pill);
    // La primera vez en el celular se ofrece sola (una vez cada 10 días si dijo "Ahora no").
    var no = +(leer('nl_inst_no') || 0);
    if (celu && !leer('nl_inst_ok') && Date.now() - no > 10 * 864e5 && !w.nlInstAuto) {
      w.nlInstAuto = true;
      setTimeout(function () { if (!hoja && !standalone() && !d.querySelector('.modal.on,#nl-suc-hoja')) abrir(true); }, 4500);
    }
  }
  function toast(t) {
    var x = d.createElement('div'); x.id = 'nl-in-toast'; x.setAttribute('role', 'status'); x.textContent = t;
    d.body.appendChild(x); setTimeout(function () { x.remove(); }, 4200);
  }
  // Chrome avisa que se puede instalar un rato después de cargar: en Android esperamos un poco antes de mostrar la guía manual.
  if (promesa || !android || samsung) armar();
  else setTimeout(armar, 2500);
})();
