// Usuario y contraseña del panel (backend: Apps Script › Acceso.gs).
// 1. Antes de abrir el panel: si el local tiene usuarios, pide entrar (o crear la contraseña con el link de siempre, la primera vez).
// 2. La sesión queda en este equipo (90 días si se tilda "Mantener la sesión iniciada"; si no, hasta cerrar el navegador)
//    y se renueva sola una vez por semana. El panel manda el pase en "k", como antes mandaba el código.
// 3. Ya adentro: botón "Cuenta" con Usuarios y accesos (solo el dueño), cambiar la contraseña y cerrar sesión.
// 4. Si un pedido contesta que la sesión venció (contraseña cambiada, acceso apagado), avisa y vuelve a pedir entrar.
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  var SEMANA = 7 * 86400000, DIA = 86400000;
  var A = window.nlAcceso = { ses: null, slug: '' };

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function leerJ(st, k) { try { return JSON.parse(st.getItem(k) || 'null'); } catch (e) { return null; } }
  function guardarJ(st, k, v) { try { st.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function borrar(st, k) { try { st.removeItem(k); } catch (e) {} }
  var F0 = window.fetch;
  function api(b) {
    return F0(API, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'No hay conexión. Revisá internet y probá de nuevo.' }; });
  }

  // ── Sesión en este equipo ──
  function sesLeer(slug) {
    var s = leerJ(localStorage, 'nl_ses:' + slug) || leerJ(sessionStorage, 'nl_ses:' + slug);
    if (!s || !s.t || !(s.vence > Date.now() + 60000)) return null;
    return s;
  }
  function sesGuardar(r) {
    var s = { t: r.t, vence: r.vence, usuario: r.usuario, nombre: r.nombre, rol: r.rol, local: r.local, recordar: !!r.recordar, desde: Date.now() };
    borrar(localStorage, 'nl_ses:' + r.slug); borrar(sessionStorage, 'nl_ses:' + r.slug);
    guardarJ(r.recordar ? localStorage : sessionStorage, 'nl_ses:' + r.slug, s);
    guardarJ(localStorage, 'nl_acst:' + r.slug, { activo: true, ts: Date.now() });
    return s;
  }
  function sesBorrar(slug) { borrar(localStorage, 'nl_ses:' + slug); borrar(sessionStorage, 'nl_ses:' + slug); }
  // Pantallas guardadas del panel con un pase viejo (cargar.js las guarda por link): se borran para no ocupar lugar.
  function limpiarPantallas(t) {
    if (!t || !window.caches) return;
    var x = encodeURIComponent(t);
    caches.open('nl-pantallas-v1').then(function (c) { return c.keys().then(function (ks) { ks.forEach(function (r) { if (r.url.indexOf(x) >= 0 || r.url.indexOf(encodeURIComponent(x)) >= 0) c.delete(r); }); }); }).catch(function () {});
  }
  function urlLimpia(slug, vista) {
    var q = new URLSearchParams(location.search);
    q.delete('k');
    if (!/^[a-z0-9-]+\.nodelico\.com$/.test(location.hostname) || /^(local|www)\./.test(location.hostname)) q.set('l', slug);
    if (vista && vista !== 'salon') q.set('vista', vista);
    var s = q.toString();
    try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); } catch (e) {}
  }

  // Si un pedido dice que la sesión venció, se avisa y se vuelve a la pantalla de entrar.
  function vigilar(slug) {
    window.fetch = function (u, o) {
      var pr = F0.apply(this, arguments), url = String(u && u.url || u);
      if (!(o && o.method === 'POST') || !/script\.google\.com\/macros|\/_n\/api/.test(url)) return pr;
      return pr.then(function (r) {
        r.clone().text().then(function (t) { if (t.indexOf('"acceso":"entrar"') >= 0) vencida(slug); }).catch(function () {});
        return r;
      });
    };
  }
  var avisada = false;
  function vencida(slug) {
    if (avisada) return; avisada = true;
    var viejo = A.ses && A.ses.t;
    sesBorrar(slug); guardarJ(localStorage, 'nl_acst:' + slug, { activo: true, ts: Date.now() });
    limpiarPantallas(viejo);
    estilos();
    var d = document.createElement('div'); d.className = 'nla-velo';
    d.innerHTML = '<div class="nla-caja nla-chica" role="alertdialog" aria-labelledby="nla-v-t"><h2 id="nla-v-t">Tu sesión se cerró</h2><p class="nla-ayuda">Puede ser porque cambiaron tu contraseña o apagaron tu acceso. Volvé a entrar con tu usuario.</p>' +
      '<button class="nla-btn" type="button" id="nla-v-ir">Entrar de nuevo</button></div>';
    document.body.appendChild(d);
    $('nla-v-ir').onclick = function () { location.href = location.pathname + '?l=' + encodeURIComponent(slug); };
  }

  // ── Antes de abrir el panel ──
  // p: parámetros del panel (l, k, vista). seguir(): abre el panel como siempre.
  A.antes = function (p, seguir) {
    var slug = A.slug = p.get('l'), vista = p.get('vista') || 'salon', h = location.hash;
    vigilar(slug);
    var listo = function (s) {
      A.ses = s; p.set('k', s.t); urlLimpia(slug, vista);
      if (Date.now() - (s.desde || 0) > SEMANA) renovar(slug, s);
      seguir();
    };
    var mr = h.match(/^#r=([\w.-]+)/);
    if (mr) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} pantallaNueva(slug, mr[1], listo); return; }
    var ms = h.match(/^#s=([\w.-]+)/); // Nodelico entrando desde "Mis clientes"
    if (ms) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      var p1 = ms[1].split('.');
      if (p1[1] === slug) { listo(sesGuardar({ t: ms[1], vence: parseInt(p1[4], 36) * 1000, usuario: '~nodelico', nombre: 'Nodelico', rol: 'Dueño', local: '', recordar: false, slug: slug })); return; }
    }
    var k = p.get('k') || '';
    if (/^s1\./.test(k) && k.split('.')[1] === slug && !sesLeer(slug)) { // link con pase (pantalla de cocina, QR de mesas)
      var p2 = k.split('.');
      if (parseInt(p2[4], 36) * 1000 > Date.now()) sesGuardar({ t: k, vence: parseInt(p2[4], 36) * 1000, usuario: '', nombre: '', rol: '', local: '', recordar: false, slug: slug });
    }
    var s = sesLeer(slug);
    if (s) { listo(s); return; }
    if (/^s1\./.test(k)) { p.delete('k'); k = ''; }
    var st = leerJ(localStorage, 'nl_acst:' + slug);
    var consultar = function () { return api({ accion: 'ac_estado', slug: slug, k: k }); };
    var decidir = function (e) {
      if (!e || !e.ok) { seguir(); return; } // sin conexión o local inexistente: el panel muestra su propio aviso
      guardarJ(localStorage, 'nl_acst:' + slug, { activo: !!e.activo, dueno: !!e.dueno, demo: !!e.demo, ts: Date.now() });
      if (e.activo) { p.delete('k'); pantallaEntrar(slug, e.local, listo); return; }
      if (e.dueno && !e.demo) { pantallaCrear(slug, k, e, listo); return; }
      seguir();
    };
    // Sin usuarios todavía (demos, o el link de alguien del equipo): abre al instante y revisa por detrás.
    if (st && !st.activo && (st.demo || !st.dueno) && k && Date.now() - st.ts < DIA) {
      seguir();
      consultar().then(function (e) {
        if (!e || !e.ok) return;
        guardarJ(localStorage, 'nl_acst:' + slug, { activo: !!e.activo, dueno: !!e.dueno, demo: !!e.demo, ts: Date.now() });
        if (e.activo || (e.dueno && !e.demo)) location.reload();
      });
      return;
    }
    if (st && st.activo) { p.delete('k'); pantallaEntrar(slug, '', listo); consultar().then(function (e) { if (e && e.ok && !e.activo) { guardarJ(localStorage, 'nl_acst:' + slug, { activo: false, dueno: !!e.dueno, demo: !!e.demo, ts: Date.now() }); location.reload(); } }); return; }
    if (!k) {
      pantallaEntrar(slug, '', listo);
      consultar().then(function (e) {
        if (!e || !e.ok) return;
        if (!e.activo) { marco(slug, '<h1>' + esc(e.local) + '</h1><p class="nla-ayuda">Para abrir el panel por primera vez en este equipo, usá el link del panel que te pasamos.</p>'); return; }
        var t = $('nla-local'); if (t) t.textContent = e.local;
      });
      return;
    }
    consultar().then(decidir);
  };
  function renovar(slug, s) {
    api({ accion: 'ac_renovar', slug: slug, k: s.t, recordar: s.recordar }).then(function (r) {
      if (r && r.ok && r.t) { var n = sesGuardar(r); n.desde = Date.now(); } // el pase nuevo se usa desde la próxima vez que se abra
    });
  }

  // ── Pantallas ──
  var OJO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  function campoClave(id, etiqueta, auto, ayuda) {
    return '<label class="nla-campo"><span>' + etiqueta + '</span><div class="nla-clave"><input id="' + id + '" type="password" autocomplete="' + auto + '" maxlength="100" required>' +
      '<button type="button" class="nla-ojo" data-ojo="' + id + '" aria-label="Mostrar contraseña">' + OJO + '</button></div>' + (ayuda ? '<small>' + ayuda + '</small>' : '') + '</label>';
  }
  function marco(slug, cuerpo) {
    estilos();
    var c = $('nl-cargando') || document.body;
    c.className = 'nla-fondo'; c.removeAttribute('id');
    c.innerHTML = '<main class="nla-caja" id="nla">' + cuerpo + '</main><p class="nla-pie">Nodelico</p>';
    c.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ojo]'); if (!b) return;
      var i = $(b.getAttribute('data-ojo')); i.type = i.type === 'password' ? 'text' : 'password';
      b.setAttribute('aria-label', i.type === 'password' ? 'Mostrar contraseña' : 'Ocultar contraseña'); b.classList.toggle('on', i.type === 'text');
    });
    var f = c.querySelector('input'); if (f) setTimeout(function () { try { f.focus(); } catch (e) {} }, 50);
  }
  function ocupado(btn, si, txt) { btn.disabled = si; if (txt) btn.textContent = txt; }
  function error(id, t) { var e = $(id); e.textContent = t || ''; e.hidden = !t; }

  function pantallaEntrar(slug, local, listo) {
    marco(slug, '<p class="nla-ojal">Panel</p><h1 id="nla-local">' + esc(local || '') + '</h1><p class="nla-ayuda">Entrá con tu usuario y tu contraseña.</p>' +
      '<form id="nla-f" novalidate><label class="nla-campo"><span>Usuario</span><input id="nla-u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="60" required></label>' +
      campoClave('nla-c', 'Contraseña', 'current-password') +
      '<label class="nla-tilde"><input type="checkbox" id="nla-r" checked><span>Mantener la sesión iniciada en este equipo</span></label>' +
      '<p class="nla-error" id="nla-e" role="alert" hidden></p><button class="nla-btn" id="nla-b">Entrar</button></form>' +
      '<button type="button" class="nla-link" id="nla-olv">Olvidé mi contraseña</button>');
    $('nla-f').onsubmit = function (ev) {
      ev.preventDefault();
      var u = $('nla-u').value.trim(), c = $('nla-c').value, b = $('nla-b');
      if (!u || !c) { error('nla-e', 'Escribí tu usuario y tu contraseña.'); return; }
      error('nla-e'); ocupado(b, true, 'Entrando…');
      api({ accion: 'ac_entrar', slug: slug, usuario: u, clave: c, recordar: $('nla-r').checked }).then(function (r) {
        if (!r.ok) { ocupado(b, false, 'Entrar'); error('nla-e', r.error); return; }
        if (r.slug !== slug) { location.href = location.pathname + '?l=' + encodeURIComponent(r.slug); sesGuardar(r); return; }
        restaurarCargando(); listo(sesGuardar(r));
      });
    };
    $('nla-olv').onclick = function () { pantallaOlvide(slug, $('nla-u').value.trim(), function () { pantallaEntrar(slug, local || ($('nla-local') || {}).textContent, listo); }); };
  }
  function pantallaOlvide(slug, usuario, volver) {
    marco(slug, '<h1>¿Olvidaste tu contraseña?</h1><p class="nla-ayuda">Si sos el dueño, te mandamos un mail con un link para crear una nueva. Si sos del equipo, pedísela al dueño del local.</p>' +
      '<form id="nla-f" novalidate><label class="nla-campo"><span>Usuario</span><input id="nla-u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="60" value="' + esc(usuario) + '"></label>' +
      '<p class="nla-error" id="nla-e" role="alert" hidden></p><p class="nla-ok" id="nla-ok" hidden></p><button class="nla-btn" id="nla-b">Mandarme el link</button></form>' +
      '<button type="button" class="nla-link" id="nla-vol">Volver a entrar</button>');
    $('nla-vol').onclick = volver;
    $('nla-f').onsubmit = function (ev) {
      ev.preventDefault();
      var b = $('nla-b'); error('nla-e'); ocupado(b, true, 'Mandando…');
      api({ accion: 'ac_olvide', slug: slug, usuario: $('nla-u').value.trim() }).then(function (r) {
        ocupado(b, false, 'Mandarme el link');
        if (!r.ok) { error('nla-e', r.error); return; }
        var o = $('nla-ok'); o.textContent = r.msg; o.hidden = false; b.hidden = true;
      });
    };
  }
  function pantallaCrear(slug, k, e, listo) {
    marco(slug, '<p class="nla-ojal">' + esc(e.local) + '</p><h1>Protegé tu panel</h1>' +
      '<p class="nla-ayuda">Desde ahora entrás con usuario y contraseña. Así, aunque alguien consiga el link, no puede ver tu panel.</p>' +
      '<form id="nla-f" novalidate><label class="nla-campo"><span>Tu usuario</span><input id="nla-u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="40" value="' + esc(e.sugerido || '') + '"><small>Sin espacios. Podés usar letras, números y . _ -</small></label>' +
      campoClave('nla-c', 'Contraseña', 'new-password', 'Al menos 8 caracteres.') + campoClave('nla-c2', 'Repetila', 'new-password') +
      '<label class="nla-campo"><span>Tu mail <i>para recuperarla si te la olvidás</i></span><input id="nla-m" type="email" autocomplete="email" maxlength="100" value="' + esc(e.email || '') + '"></label>' +
      '<label class="nla-tilde"><input type="checkbox" id="nla-r" checked><span>Mantener la sesión iniciada en este equipo</span></label>' +
      '<p class="nla-error" id="nla-e" role="alert" hidden></p><button class="nla-btn" id="nla-b">Crear y entrar</button></form>' +
      '<p class="nla-nota">Si alguien de tu equipo entraba con su propio link, después le creás su usuario en <b>Cuenta › Usuarios y accesos</b>. Los links viejos dejan de abrir el panel.</p>');
    $('nla-f').onsubmit = function (ev) {
      ev.preventDefault();
      var b = $('nla-b'), c = $('nla-c').value;
      if (c !== $('nla-c2').value) { error('nla-e', 'Las dos contraseñas no coinciden.'); return; }
      error('nla-e'); ocupado(b, true, 'Creando…');
      api({ accion: 'ac_crear', slug: slug, k: k, usuario: $('nla-u').value.trim(), clave: c, email: $('nla-m').value.trim(), recordar: $('nla-r').checked }).then(function (r) {
        if (!r.ok) { ocupado(b, false, 'Crear y entrar'); error('nla-e', r.error); if (r.activo) setTimeout(function () { location.reload(); }, 1800); return; }
        try { var g = JSON.parse(localStorage.getItem('nl_panel') || '{}'); if (g.l === slug) { g.k = ''; localStorage.setItem('nl_panel', JSON.stringify(g)); } } catch (x) {}
        restaurarCargando(); listo(sesGuardar(r));
      });
    };
  }
  function pantallaNueva(slug, r, listo) {
    marco(slug, '<h1>Contraseña nueva</h1><p class="nla-ayuda">Elegí una contraseña nueva para entrar a tu panel. Las sesiones abiertas en otros equipos se cierran.</p>' +
      '<form id="nla-f" novalidate>' + campoClave('nla-c', 'Contraseña nueva', 'new-password', 'Al menos 8 caracteres.') + campoClave('nla-c2', 'Repetila', 'new-password') +
      '<label class="nla-tilde"><input type="checkbox" id="nla-r" checked><span>Mantener la sesión iniciada en este equipo</span></label>' +
      '<p class="nla-error" id="nla-e" role="alert" hidden></p><button class="nla-btn" id="nla-b">Guardar y entrar</button></form>');
    $('nla-f').onsubmit = function (ev) {
      ev.preventDefault();
      var b = $('nla-b'), c = $('nla-c').value;
      if (c !== $('nla-c2').value) { error('nla-e', 'Las dos contraseñas no coinciden.'); return; }
      error('nla-e'); ocupado(b, true, 'Guardando…');
      api({ accion: 'ac_restablecer', slug: slug, r: r, clave: c, recordar: $('nla-r').checked }).then(function (x) {
        if (!x.ok) { ocupado(b, false, 'Guardar y entrar'); error('nla-e', x.error); return; }
        restaurarCargando(); listo(sesGuardar(x));
      });
    };
  }
  function restaurarCargando() {
    var c = document.querySelector('.nla-fondo'); if (!c) return;
    c.className = ''; c.id = 'nl-cargando';
    c.innerHTML = '<div class="punto"></div><b>Abriendo el panel</b><small>Un segundo…</small>';
  }

  // ── Ya adentro: botón Cuenta ──
  // Se agrega a la pantalla del panel (panel.html › nlCargar). lado: 'right' en restaurantes (como Guía), 'left' en el resto.
  A.boton = function (h, lado) {
    if (!A.ses) return h;
    var b = '<button type="button" id="nla-cuenta" onclick="nlAcceso.abrir()" aria-label="Tu cuenta y usuarios del panel" style="position:fixed;' + lado + ':14px;bottom:calc(60px + env(safe-area-inset-bottom));z-index:15;display:inline-flex;align-items:center;gap:6px;padding:9px 13px;border-radius:99px;background:#fff;color:#202327;border:1px solid rgba(0,0,0,.12);box-shadow:0 6px 18px -8px rgba(0,0,0,.35);font:600 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer">' +
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.4-4 4.5-6 8-6s6.6 2 8 6"/></svg>Cuenta</button>' +
      '<style>#nl-suc{bottom:calc(106px + env(safe-area-inset-bottom))!important}</style>';
    b += '<script>nlAcceso.notaEquipo()<\/script>';
    var i = h.lastIndexOf('</body>'); return i > 0 ? h.slice(0, i) + b + h.slice(i) : h + b; // el último </body>: puede haber otro adentro del JavaScript de la pantalla
  };
  // Las secciones viejas de "un link por persona" (Equipo en restaurantes y turnos) avisan que ahora es con usuario.
  A.notaEquipo = function () {
    if (!A.ses || A.ses.rol !== 'Dueño' || !window.MutationObserver) return;
    var poner = function () {
      [].forEach.call(document.querySelectorAll('h2'), function (t) {
        if (!/^(Equipo y accesos|Acceso de cada profesional)/.test(t.textContent) || t.parentNode.querySelector('.nla-nota-eq')) return;
        var d = document.createElement('div'); d.className = 'nla-nota-eq';
        d.setAttribute('style', 'margin:0 0 14px;padding:12px 14px;border-radius:12px;background:#FBF4E6;color:#2B2622;font:14px/1.45 system-ui,-apple-system,sans-serif;display:flex;gap:12px;align-items:center;flex-wrap:wrap');
        d.innerHTML = '<span style="flex:1;min-width:220px"><b>Ahora cada persona entra con su usuario y contraseña.</b> Los links de esta lista ya no abren el panel. Para que alguien entre, creale su acceso.</span>' +
          '<button type="button" style="padding:9px 14px;border-radius:10px;border:1px solid #2B2622;background:#2B2622;color:#fff;font:600 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer">Usuarios y accesos</button>';
        d.querySelector('button').onclick = function () { A.abrir(); };
        t.parentNode.insertBefore(d, t.nextSibling);
      });
    };
    new MutationObserver(function () { poner(); }).observe(document.body, { childList: true, subtree: true });
    poner();
  };
  var EQ = null;
  A.abrir = function () {
    estilos();
    var s = A.ses, v = document.querySelector('.nla-velo'); if (v) { v.remove(); return; }
    v = document.createElement('div'); v.className = 'nla-velo'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Tu cuenta');
    var dueno = s.rol === 'Dueño', ini = (s.nombre || s.usuario || '?').trim().charAt(0).toUpperCase();
    v.innerHTML = '<div class="nla-caja nla-hoja"><div class="nla-cab"><span class="nla-ini" aria-hidden="true">' + esc(ini) + '</span><div><b>' + esc(s.nombre || s.usuario) + '</b>' +
      '<small>' + esc(s.usuario === '~nodelico' ? 'Entraste como Nodelico' : s.usuario + ' · ' + (s.rol === 'Acceso completo' ? 'acceso completo' : String(s.rol || '').toLowerCase())) + '</small></div>' +
      '<button type="button" class="nla-x" data-cerrar aria-label="Cerrar">×</button></div>' +
      (dueno ? '<section id="nla-eq"><h2>Usuarios y accesos</h2><p class="nla-ayuda">Cargando…</p></section>' : '') +
      (s.usuario !== '~nodelico' ? '<section><h2>Tu contraseña</h2><div id="nla-mc"><button type="button" class="nla-btn sec" id="nla-mc-ab">Cambiar mi contraseña</button></div></section>' : '') +
      '<div class="nla-fin"><button type="button" class="nla-link peligro" id="nla-salir">Cerrar sesión en este equipo</button></div></div>';
    document.body.appendChild(v);
    v.addEventListener('click', function (e) {
      if (e.target === v || e.target.closest('[data-cerrar]')) { v.remove(); return; }
      var o = e.target.closest('[data-ojo]'); if (o) { var i = $(o.getAttribute('data-ojo')); i.type = i.type === 'password' ? 'text' : 'password'; o.classList.toggle('on', i.type === 'text'); }
    });
    $('nla-salir').onclick = function () { sesBorrar(A.slug); limpiarPantallas(s.t); location.href = location.pathname + '?l=' + encodeURIComponent(A.slug); };
    if ($('nla-mc-ab')) $('nla-mc-ab').onclick = miClave;
    if (dueno) api({ accion: 'ac_equipo', slug: A.slug, k: s.t }).then(pintarEquipo);
  };
  function miClave() {
    $('nla-mc').innerHTML = '<form id="nla-mc-f" novalidate>' + campoClave('nla-mc-a', 'Contraseña actual', 'current-password') + campoClave('nla-mc-n', 'Contraseña nueva', 'new-password', 'Al menos 8 caracteres. Se cierran tus sesiones en otros equipos.') +
      '<p class="nla-error" id="nla-mc-e" role="alert" hidden></p><button class="nla-btn" id="nla-mc-b">Guardar contraseña</button></form>';
    $('nla-mc-f').onsubmit = function (ev) {
      ev.preventDefault();
      var b = $('nla-mc-b'); error('nla-mc-e'); ocupado(b, true, 'Guardando…');
      api({ accion: 'ac_mi_clave', slug: A.slug, k: A.ses.t, actual: $('nla-mc-a').value, nueva: $('nla-mc-n').value, recordar: A.ses.recordar }).then(function (r) {
        if (!r.ok) { ocupado(b, false, 'Guardar contraseña'); error('nla-mc-e', r.error); return; }
        cambiarPase(r);
        $('nla-mc').innerHTML = '<p class="nla-ok">Listo, tu contraseña nueva ya funciona.</p>';
      });
    };
  }
  // El pase cambió (contraseña nueva): se guarda y se recarga para que el panel use el nuevo.
  function cambiarPase(r) {
    var viejo = A.ses.t;
    r.recordar = A.ses.recordar; r.slug = A.slug; r.local = A.ses.local;
    A.ses = sesGuardar(r); limpiarPantallas(viejo);
    setTimeout(function () { location.reload(); }, 1400);
  }

  var ROL_AYUDA = { 'Encargado': 'La operación del día. Lo que más puede tocar lo elegís en Ajustes › Equipo.', 'Mozo': 'Mesas y pedidos de mesa.', 'Cocina': 'Solo la pantalla de cocina.',
    'Acceso completo': 'Ve y cambia todo el panel, menos los usuarios.', 'Profesional': 'Solo su agenda, sus clientes del día y sus números.' };
  function pintarEquipo(r) {
    var c = $('nla-eq'); if (!c) return;
    if (!r || !r.ok) { c.innerHTML = '<h2>Usuarios y accesos</h2><p class="nla-error">' + esc((r && r.error) || 'No se pudo cargar.') + '</p>'; return; }
    EQ = r;
    var filas = r.usuarios.map(function (u) {
      var yo = u.usuario === r.yo, rolTxt = u.rol === 'Dueño' ? 'Dueño' : u.rol;
      return '<li class="nla-u' + (u.activo ? '' : ' apagado') + '"><div><b>' + esc(u.nombre || u.usuario) + (yo ? ' <em>(vos)</em>' : '') + '</b><small>' + esc(u.usuario) + ' · ' + esc(rolTxt) +
        (u.activo ? (u.ultimo ? ' · entró ' + esc(u.ultimo.split(' ')[0]) : ' · todavía no entró') : ' · apagado') + '</small></div>' +
        (u.rol === 'Dueño' ? '' : '<div class="nla-acc"><button type="button" class="nla-mini" data-clave="' + esc(u.usuario) + '">Contraseña</button><button type="button" class="nla-mini" data-act="' + esc(u.usuario) + '" data-on="' + (u.activo ? 0 : 1) + '">' + (u.activo ? 'Apagar' : 'Prender') + '</button>' +
          '<button type="button" class="nla-mini peligro" data-quitar="' + esc(u.usuario) + '" aria-label="Quitar a ' + esc(u.nombre) + '">Quitar</button></div>') + '</li>';
    }).join('');
    var empleados = r.usuarios.filter(function (u) { return u.rol !== 'Dueño' && u.activo; }).length;
    var lleno = r.tope && empleados + 1 >= r.tope;
    c.innerHTML = '<h2>Usuarios y accesos</h2><p class="nla-ayuda">Cada persona entra con su usuario y su contraseña, y ve solo lo que le corresponde. Si alguien deja de trabajar con vos, apagá su acceso.</p>' +
      '<p class="nla-error" id="nla-eq-e" role="alert" hidden></p><ul class="nla-lista">' + filas + '</ul>' +
      (r.sinUsuario && r.sinUsuario.length ? '<div class="nla-aviso"><b>Ya estaban en tu equipo con un link</b><small>Ese link ya no abre el panel. Dales usuario:</small>' + r.sinUsuario.map(function (x) {
        return '<button type="button" class="nla-mini" data-ref="' + esc(x.ref) + '" data-n="' + esc(x.nombre) + '" data-r="' + esc(x.rol) + '">' + esc(x.nombre) + ' · ' + esc(x.rol) + '</button>'; }).join('') + '</div>' : '') +
      (/alquiler/i.test(r.rubro || '') ? '<p class="nla-nota">Los inquilinos no entran acá: su acceso a la página se da desde cada propiedad (Dar acceso).</p>' : '') +
      (lleno ? '<p class="nla-nota">Tu plan permite ' + r.tope + ' usuarios del panel (con vos incluido). Si necesitás más, escribinos y te los sumamos.</p>' : '<button type="button" class="nla-btn sec" id="nla-nuevo">+ Sumar una persona</button>') +
      '<div id="nla-form"></div>';
    if ($('nla-nuevo')) $('nla-nuevo').onclick = function () { formNuevo({}); };
    c.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ref) formNuevo({ ref: b.dataset.ref, nombre: b.dataset.n, rol: b.dataset.r });
      else if (b.dataset.clave) formClave(b.dataset.clave);
      else if (b.dataset.act) guardar({ op: 'activar', usuario: b.dataset.act, activo: b.dataset.on === '1' }, b);
      else if (b.dataset.quitar) { if (b.dataset.seguro) guardar({ op: 'borrar', usuario: b.dataset.quitar }, b); else { b.dataset.seguro = '1'; b.textContent = '¿Seguro?'; } }
    };
  }
  function guardar(o, btn, alTerminar) {
    o.accion = 'ac_guardar'; o.slug = A.slug; o.k = A.ses.t;
    if (btn) btn.disabled = true;
    return api(o).then(function (r) {
      if (btn) btn.disabled = false;
      if (!r.ok) { if ($('nla-form-e')) error('nla-form-e', r.error); else if ($('nla-eq-e')) error('nla-eq-e', r.error); return r; }
      if (r.t) cambiarPase(r);
      pintarEquipo(r);
      if (alTerminar) alTerminar(r);
      return r;
    });
  }
  function claveSugerida() {
    var a = 'abcdefghijkmnpqrstuvwxyz', n = '23456789', s = '', x = new Uint32Array(10);
    (window.crypto || window.msCrypto).getRandomValues(x);
    for (var i = 0; i < 8; i++) s += (i === 4 ? '-' : '') + (i % 4 === 3 ? n[x[i] % n.length] : a[x[i] % a.length]);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function usuarioDe(nombre) {
    var b = String(nombre || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/);
    var loc = A.slug.split('-')[0].slice(0, 12);
    return (b[0] || 'equipo') + (b[1] ? '.' + b[1].charAt(0) : '') + '.' + loc;
  }
  function formNuevo(pre) {
    var r = EQ, f = $('nla-form'), n = $('nla-nuevo'); if (n) n.hidden = true;
    var roles = pre.ref ? [pre.rol] : r.roles;
    f.innerHTML = '<form class="nla-sub" id="nla-nf" novalidate><h3>' + (pre.ref ? 'Usuario para ' + esc(pre.nombre) : 'Sumar una persona') + '</h3>' +
      '<label class="nla-campo"><span>Nombre</span><input id="nla-nn" maxlength="60" value="' + esc(pre.nombre || '') + '"' + (pre.ref ? ' readonly' : '') + '></label>' +
      (roles.length > 1 ? '<label class="nla-campo"><span>¿Qué hace?</span><select id="nla-nr">' + roles.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select><small id="nla-nra"></small></label>' : '<input type="hidden" id="nla-nr" value="' + esc(roles[0]) + '"><p class="nla-nota" style="margin:0">' + esc(ROL_AYUDA[roles[0]] || '') + '</p>') +
      '<label class="nla-campo" id="nla-npw" hidden><span>¿Quién es?</span><select id="nla-np">' + (r.profesionales || []).map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></label>' +
      '<label class="nla-campo"><span>Usuario</span><input id="nla-nu" autocapitalize="none" spellcheck="false" maxlength="40" value="' + esc(pre.nombre ? usuarioDe(pre.nombre) : '') + '"></label>' +
      '<label class="nla-campo"><span>Contraseña</span><div class="nla-clave"><input id="nla-nc" type="text" maxlength="100" value="' + claveSugerida() + '" autocomplete="off"><button type="button" class="nla-ojo" id="nla-ng" aria-label="Generar otra">↻</button></div><small>Se la pasás vos. Después la puede cambiar desde Cuenta.</small></label>' +
      '<p class="nla-error" id="nla-form-e" role="alert" hidden></p><div class="nla-fila"><button type="button" class="nla-btn sec" id="nla-nx">Cancelar</button><button class="nla-btn" id="nla-nb">Crear acceso</button></div></form>';
    var sel = $('nla-nr'), ayuda = function () { var v = sel.value; if ($('nla-nra')) $('nla-nra').textContent = ROL_AYUDA[v] || ''; $('nla-npw').hidden = v !== 'Profesional'; if (v === 'Profesional' && !$('nla-nn').value) { $('nla-nn').value = $('nla-np').value; $('nla-nu').value = usuarioDe($('nla-np').value); } };
    if (sel.tagName === 'SELECT') { sel.onchange = ayuda; ayuda(); }
    $('nla-np').onchange = function () { $('nla-nn').value = this.value; $('nla-nu').value = usuarioDe(this.value); };
    $('nla-nn').oninput = function () { if (!$('nla-nu').dataset.tocado) $('nla-nu').value = usuarioDe(this.value); };
    $('nla-nu').oninput = function () { this.dataset.tocado = '1'; };
    $('nla-ng').onclick = function () { $('nla-nc').value = claveSugerida(); };
    $('nla-nx').onclick = function () { f.innerHTML = ''; if (n) n.hidden = false; };
    $('nla-nf').onsubmit = function (ev) {
      ev.preventDefault();
      var o = { op: 'nuevo', nombre: $('nla-nn').value.trim(), rol: sel.value, profesional: $('nla-np').value, usuario: $('nla-nu').value.trim(), clave: $('nla-nc').value, ref: pre.ref || '' };
      error('nla-form-e');
      guardar(o, $('nla-nb'), function () { mostrarDatos(o.nombre, o.usuario.toLowerCase(), o.clave); });
    };
    try { $('nla-nn').focus(); } catch (e) {}
  }
  function formClave(usuario) {
    var f = $('nla-form'), u = EQ.usuarios.filter(function (x) { return x.usuario === usuario; })[0] || {};
    f.innerHTML = '<form class="nla-sub" id="nla-cf" novalidate><h3>Contraseña nueva para ' + esc(u.nombre || usuario) + '</h3>' +
      '<label class="nla-campo"><span>Contraseña</span><div class="nla-clave"><input id="nla-cc" type="text" maxlength="100" value="' + claveSugerida() + '" autocomplete="off"><button type="button" class="nla-ojo" id="nla-cg" aria-label="Generar otra">↻</button></div><small>La anterior deja de andar y se cierran sus sesiones abiertas.</small></label>' +
      '<p class="nla-error" id="nla-form-e" role="alert" hidden></p><div class="nla-fila"><button type="button" class="nla-btn sec" id="nla-cx">Cancelar</button><button class="nla-btn" id="nla-cb">Guardar</button></div></form>';
    $('nla-cg').onclick = function () { $('nla-cc').value = claveSugerida(); };
    $('nla-cx').onclick = function () { f.innerHTML = ''; };
    $('nla-cf').onsubmit = function (ev) { ev.preventDefault(); var c = $('nla-cc').value; error('nla-form-e'); guardar({ op: 'clave', usuario: usuario, clave: c }, $('nla-cb'), function () { mostrarDatos(u.nombre, usuario, c); }); };
    f.scrollIntoView({ block: 'nearest' });
  }
  function mostrarDatos(nombre, usuario, clave) {
    var f = $('nla-form'); if (!f) return;
    var link = location.origin + location.pathname + (/^(local|www)\./.test(location.hostname) || !/\.nodelico\.com$/.test(location.hostname) ? '?l=' + encodeURIComponent(A.slug) : '');
    var txt = 'Hola ' + String(nombre || '').split(' ')[0] + ', este es tu acceso al panel de ' + (EQ.local || '') + ':\n' + link + '\nUsuario: ' + usuario + '\nContraseña: ' + clave;
    f.innerHTML = '<div class="nla-sub nla-datos"><h3>Pasale estos datos</h3><p class="nla-ayuda">Por seguridad, la contraseña no se vuelve a mostrar. Si se la olvida, le generás otra.</p>' +
      '<dl><dt>Link</dt><dd>' + esc(link.replace(/^https:\/\//, '')) + '</dd><dt>Usuario</dt><dd>' + esc(usuario) + '</dd><dt>Contraseña</dt><dd>' + esc(clave) + '</dd></dl>' +
      '<div class="nla-fila"><a class="nla-btn sec" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(txt) + '">Mandar por WhatsApp</a><button type="button" class="nla-btn sec" id="nla-dc">Copiar</button></div>' +
      '<button type="button" class="nla-link" id="nla-dl">Listo</button></div>';
    $('nla-dc').onclick = function () { var b = this; try { navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copiado'; }); } catch (e) {} };
    $('nla-dl').onclick = function () { f.innerHTML = ''; var n = $('nla-nuevo'); if (n) n.hidden = false; };
  }

  // ── Estilos (una sola vez) ──
  function estilos() {
    if ($('nla-css')) return;
    var s = document.createElement('style'); s.id = 'nla-css';
    s.textContent =
      '.nla-caja [hidden]{display:none!important}' +
      '.nla-fondo{min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px 18px calc(24px + env(safe-area-inset-bottom));background:#FBF7F1;color:#2B2622;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.nla-caja{width:100%;max-width:380px;box-sizing:border-box;background:#fff;border:1px solid rgba(43,38,34,.09);border-radius:20px;padding:28px 24px;box-shadow:0 24px 60px -36px rgba(43,38,34,.45);color:#2B2622;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left}' +
      '.nla-caja h1{font-size:24px;line-height:1.15;letter-spacing:-.01em;margin:0 0 6px;font-weight:650}.nla-caja h1:empty{display:none}.nla-caja h2{font-size:15px;margin:0 0 6px}.nla-caja h3{font-size:15px;margin:0 0 10px}' +
      '.nla-ojal{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#7A6F66;font-weight:600}' +
      '.nla-ayuda{margin:0 0 18px;color:#6E645B;font-size:14px}.nla-nota{margin:16px 0 0;color:#6E645B;font-size:13px}.nla-pie{margin:18px 0 0;font-size:12px;letter-spacing:.06em;color:#A39788}' +
      '.nla-campo{display:flex;flex-direction:column;gap:6px;margin:0 0 14px;font-size:13px;font-weight:600}.nla-campo i{font-style:normal;font-weight:400;color:#7A6F66}.nla-campo small{font-weight:400;color:#7A6F66;font-size:12px}' +
      '.nla-campo input,.nla-campo select{font:inherit;font-size:16px;font-weight:400;padding:12px 13px;border-radius:12px;border:1px solid rgba(43,38,34,.18);background:#fff;color:#2B2622;width:100%;box-sizing:border-box;outline:none}' +
      '.nla-campo input:focus,.nla-campo select:focus{border-color:#2B2622;box-shadow:0 0 0 3px rgba(43,38,34,.08)}.nla-campo input[readonly]{background:#F6F2EC}' +
      '.nla-clave{position:relative}.nla-clave input{padding-right:46px}.nla-ojo{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:36px;height:36px;border:0;background:none;color:#8A7F75;border-radius:9px;cursor:pointer;font-size:18px;display:grid;place-items:center}.nla-ojo.on{color:#2B2622}' +
      '.nla-tilde{display:flex;gap:10px;align-items:center;margin:2px 0 16px;font-size:14px;color:#4A423C;cursor:pointer}.nla-tilde input{width:18px;height:18px;accent-color:#2B2622;margin:0}' +
      '.nla-btn{display:inline-flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;padding:13px 18px;border-radius:12px;border:1px solid #2B2622;background:#2B2622;color:#fff;font:600 15px/1.2 inherit;font-family:inherit;cursor:pointer;text-decoration:none}' +
      '.nla-btn:disabled{opacity:.55;cursor:default}.nla-btn.sec{background:#fff;color:#2B2622;border-color:rgba(43,38,34,.2)}' +
      '.nla-link{display:block;margin:14px auto 0;border:0;background:none;color:#6E645B;font:inherit;font-size:14px;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:6px}.nla-link.peligro{color:#9A3B2F}' +
      '.nla-error{margin:-4px 0 12px;color:#9A3B2F;font-size:13.5px}.nla-ok{margin:0 0 14px;color:#2F6B4F;font-size:14px}' +
      '.nla-velo{position:fixed;inset:0;z-index:70;background:rgba(24,20,17,.42);display:flex;align-items:flex-end;justify-content:center}' +
      '.nla-velo .nla-caja{max-width:460px;border-radius:20px 20px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));max-height:88vh;overflow:auto}' +
      '.nla-velo .nla-chica{border-radius:20px;margin:auto 16px}@media (min-width:700px){.nla-velo{align-items:center}.nla-velo .nla-caja{border-radius:20px}}' +
      '.nla-cab{display:flex;align-items:center;gap:12px;padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid rgba(43,38,34,.08)}.nla-cab div{flex:1;min-width:0}.nla-cab b{display:block;font-size:16px}.nla-cab small{color:#7A6F66;font-size:13px}' +
      '.nla-ini{width:40px;height:40px;border-radius:50%;background:#F1EBE3;display:grid;place-items:center;font-weight:650;color:#2B2622}.nla-x{border:0;background:none;font-size:26px;line-height:1;color:#7A6F66;cursor:pointer;padding:4px 8px}' +
      '.nla-velo section{margin-bottom:20px}.nla-lista{list-style:none;margin:0 0 12px;padding:0;border:1px solid rgba(43,38,34,.09);border-radius:14px}' +
      '.nla-u{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:11px 12px}.nla-u+.nla-u{border-top:1px solid rgba(43,38,34,.07)}.nla-u b{font-size:14px}.nla-u em{font-style:normal;font-weight:400;color:#7A6F66}.nla-u small{display:block;color:#7A6F66;font-size:12.5px}' +
      '.nla-u.apagado b,.nla-u.apagado small{opacity:.55}.nla-acc{display:flex;gap:6px}' +
      '.nla-mini{border:1px solid rgba(43,38,34,.16);background:#fff;color:#2B2622;border-radius:9px;padding:6px 9px;font:600 12.5px/1 inherit;font-family:inherit;cursor:pointer}.nla-mini.peligro{color:#9A3B2F}' +
      '.nla-aviso{background:#FBF4E6;border-radius:12px;padding:12px;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:6px}.nla-aviso b,.nla-aviso small{width:100%}.nla-aviso small{color:#6E645B}' +
      '.nla-sub{margin-top:14px;padding:16px;border-radius:14px;background:#FAF7F3;border:1px solid rgba(43,38,34,.07)}.nla-fila{display:flex;gap:8px}.nla-fila>*{flex:1}' +
      '.nla-datos dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0 0 14px;font-size:14px}.nla-datos dt{color:#7A6F66}.nla-datos dd{margin:0;font-weight:600;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}' +
      '.nla-fin{border-top:1px solid rgba(43,38,34,.08);padding-top:6px}' +
      '@media (prefers-color-scheme:dark){.nla-fondo{background:#1E1B19;color:#F1ECE6}.nla-caja{background:#272320;color:#F1ECE6;border-color:rgba(255,255,255,.08)}' +
      '.nla-ayuda,.nla-nota,.nla-campo small,.nla-campo i,.nla-cab small,.nla-u small,.nla-u em,.nla-datos dt,.nla-link{color:#B3A79B}.nla-tilde{color:#DDD3C9}' +
      '.nla-campo input,.nla-campo select,.nla-mini,.nla-btn.sec{background:#1E1B19;color:#F1ECE6;border-color:rgba(255,255,255,.16)}.nla-campo input[readonly]{background:#2E2A26}' +
      '.nla-btn{background:#F1ECE6;color:#1E1B19;border-color:#F1ECE6}.nla-tilde input{accent-color:#F1ECE6}.nla-ojo.on{color:#F1ECE6}.nla-ini{background:#3A342F;color:#F1ECE6}' +
      '.nla-sub{background:#221F1C;border-color:rgba(255,255,255,.07)}.nla-aviso{background:#332B1E}.nla-lista,.nla-u+.nla-u,.nla-cab,.nla-fin{border-color:rgba(255,255,255,.08)}.nla-error,.nla-link.peligro,.nla-mini.peligro{color:#E59A8C}.nla-ok{color:#8FCCAA}}';
    document.head.appendChild(s);
  }
})();
