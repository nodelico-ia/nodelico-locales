// Panel de administrador "Mis clientes" (admin.html?k=ADMIN). Backend: Panel_Admin.gs (ad_lista, ad_detalle, ad_guardar) y Planes.gs (pl_guardar).
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  var P = window.nlPlanes, esc = P.esc, pesos = P.pesos, corto = P.corto;
  var $ = function (id) { return document.getElementById(id); };
  var K = new URLSearchParams(location.search).get('k') || '';
  try { if (K) localStorage.setItem('nl_admin', K); else K = localStorage.getItem('nl_admin') || ''; } catch (e) {}
  var DATOS = null, FILTRO = 'clientes', DET = {}, DET_HOY = {}, abiertos = {};
  try { DET = JSON.parse(localStorage.getItem('nl_admin_det') || '{}') || {}; } catch (e) { DET = {}; }

  function api(o) { o.k = K; return fetch(API, { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); }); }
  // Velocidad: la lista y los links de cada local se guardan en este equipo (es el equipo de Nodelico) y se muestran al instante;
  // Apps Script tarda 3 a 6 segundos por pedido, así que se actualiza por detrás.
  var LS_LISTA = 'nl_admin_lista', LS_DET = 'nl_admin_det';
  function lsLeer(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsGuardar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var BORDE = 'https://rapido.nodelico.com';
  // Deja lista en Cloudflare la pantalla del panel, para que "Abrir panel" abra al instante.
  function calentarPanel(link) {
    try { var u = new URL(link); fetch(BORDE + '/_n/panel?l=' + encodeURIComponent(u.searchParams.get('l') || '') + '&k=' + encodeURIComponent(u.searchParams.get('k') || '') + '&vista=salon').catch(function () {}); } catch (e) {}
  }
  function aviso(t) {
    var d = document.createElement('div'); d.className = 'aviso'; d.textContent = t; document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 2200);
  }
  function copiar(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { aviso('Copiado'); }, function () { prompt('Copiá el link:', t); });
  }
  function telWa(t) { var d = String(t || '').replace(/\D/g, ''); if (d.length === 10) d = '549' + d; return d; }
  var rubroKit = function (l) { return /^turnos$/i.test(l.rubro) ? 'turnos' : 'restaurante'; };

  function entrar() {
    $('aInvitar').href = 'invitar.html?k=' + encodeURIComponent(K);
    $('nuevo').href = 'invitar.html?k=' + encodeURIComponent(K);
    $('aDemo').href = 'generar-demo.html?k=' + encodeURIComponent(K);
    if (!K) { $('entrar').hidden = false; $('app').hidden = true; return; }
    $('entrar').hidden = true; $('app').hidden = false;
    if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
    cargar();
  }
  $('guardarClave').onclick = function () { K = $('clave').value.trim(); try { localStorage.setItem('nl_admin', K); } catch (e) {} entrar(); };

  function cargar() {
    var guardada = lsLeer(LS_LISTA), antes = guardada ? JSON.stringify(guardada) : '';
    if (guardada && guardada.ok) { DATOS = guardada; numeros(); pintar(); }
    api({ accion: 'ad_lista' }).then(function (o) {
      if (o.ok) lsGuardar(LS_LISTA, o);
      if (o.ok && JSON.stringify(o) === antes) { precargar(); return; }
      if (!o.ok) {
        $('lista').innerHTML = '<li class="vacio">' + esc(o.error || 'No se pudo cargar.') + '</li>';
        if (/administrador/i.test(o.error || '')) { K = ''; DATOS = null; DET = {}; try { ['nl_admin', LS_LISTA, LS_DET].forEach(function (x) { localStorage.removeItem(x); }); } catch (e) {} entrar(); }
        return;
      }
      DATOS = o; numeros(); pintar(); precargar();
    }).catch(function () { if (!DATOS) $('lista').innerHTML = '<li class="vacio">Se cortó la conexión. Recargá la página.</li>'; });
  }
  // Trae por detrás (de a uno) los links de los clientes activos y deja calientes sus paneles.
  var precargando = false;
  function precargar() {
    if (precargando || !DATOS) return; precargando = true;
    var cola = DATOS.locales.filter(function (l) { return !l.archivado && !l.demo && l.activo; });
    (function sig() {
      var l = cola.shift(); if (!l) { precargando = false; return; }
      var antes = DET_HOY[l.slug];
      detalle(l); // pide a Apps Script una vez por visita y guarda
      // Si un local tarda mucho en Google, no traba a los demás: a los 15 s sigue con el siguiente.
      var listo = false, seguir = function () { if (listo) return; listo = true; setTimeout(sig, 300); };
      setTimeout(seguir, 15000);
      DET_HOY[l.slug].then(function (o) { if (!antes && o.ok && o.panel) calentarPanel(o.panel); }).catch(function () {}).then(seguir);
    })();
  }

  function numeros() {
    var r = DATOS.resumen, pp = Object.keys(r.por_plan || {}).map(function (k) { return corto(k) + ': ' + r.por_plan[k]; }).join(' · ');
    var n = function (v, t, cl) { return '<div class="num' + (cl ? ' ' + cl : '') + '"><b>' + v + '</b><span>' + t + '</span></div>'; };
    $('numeros').innerHTML = n(r.activos, 'Clientes activos' + (pp ? '<br>' + esc(pp) : '')) + n(pesos(r.abono), 'Abono mensual total', 'acento') +
      n(r.sin_plan, r.sin_plan ? 'Sin plan cargado: tocá "Sin plan"' : 'Todos con plan') + n(r.invitaciones_sin_usar, 'Invitaciones sin usar' + (r.pausados ? ' · ' + r.pausados + ' pausados' : ''));
    var cuenta = { clientes: r.clientes, pausados: r.pausados, sinplan: r.sin_plan, demos: r.demos, archivados: r.archivados || 0, todos: DATOS.locales.length - (r.archivados || 0) };
    document.querySelectorAll('#filtros button').forEach(function (b) {
      var f = b.getAttribute('data-f'), t = b.textContent.replace(/\s*\d+$/, '');
      b.innerHTML = esc(t) + ' <i>' + cuenta[f] + '</i>';
    });
  }

  function pasaFiltro(l) {
    if (FILTRO === 'archivados') return l.archivado;
    if (l.archivado) return false;
    if (FILTRO === 'todos') return true;
    if (FILTRO === 'demos') return l.demo;
    if (l.demo) return false;
    if (FILTRO === 'pausados') return !l.activo;
    if (FILTRO === 'sinplan') return l.activo && !l.plan;
    return true;
  }
  function pintar() {
    var q = $('buscar').value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    var ls = DATOS.locales.filter(function (l) {
      if (!pasaFiltro(l)) return false;
      if (!q) return true;
      return [l.nombre, l.slug, l.tipo, l.responsable, l.email, l.notas].join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').indexOf(q) >= 0;
    });
    $('lista').innerHTML = ls.length ? ls.map(tarjeta).join('') : '<li class="vacio">' + (q ? 'No hay locales con "' + esc(q) + '".' : FILTRO === 'clientes' ? 'Todavía no hay clientes. Sumá el primero con "+ Sumar cliente".' : 'No hay locales acá.') + '</li>';
    ls.forEach(function (l) {
      var li = document.querySelector('[data-slug="' + l.slug + '"]'); if (!li) return;
      li.querySelector('.gestionar').onclick = function () { abrir(li, l); };
      li.querySelector('[data-panel]').onclick = function () { abrirPanel(l); };
      var pz = li.querySelector('[data-pausa]'); if (pz) pz.onclick = function () { pausar(l, pz); };
      var rc = li.querySelector('[data-recuperar]'); if (rc) rc.onclick = function () { archivar(l, false, rc); };
      if (abiertos[l.slug]) abrir(li, l, true);
    });
  }
  function etqBot(l) {
    if (!l.bot_numero) return '<span class="etq sin">Bot sin número</span>';
    if (l.bot_numero === 'prueba') return '<span class="etq' + (l.bot ? '' : ' sin') + '">Bot ' + (l.bot ? 'en prueba' : 'apagado') + '</span>';
    return '<span class="etq ' + (l.bot ? 'ok' : 'mal') + '">Bot ' + (l.bot ? 'prendido' : 'apagado') + '</span>';
  }
  function tarjeta(l) {
    var plan = l.plan ? '<span class="etq plan">' + esc(corto(l.plan)) + '</span>' : '<span class="etq sin">Sin plan</span>';
    return '<li class="loc' + (l.activo ? '' : ' pausado') + '" data-slug="' + esc(l.slug) + '"><div class="fila">' +
      '<div><h3>' + esc(l.nombre || l.slug) + '</h3><div class="meta">' + esc(l.tipo) + ' · alta ' + esc(l.alta || '—') + (l.responsable ? ' · ' + esc(l.responsable) : '') + (l.demo ? ' · demo' : '') + '</div>' +
      '<div class="etqs">' + plan + (l.archivado ? '<span class="etq mal">Eliminado</span>' : '<span class="etq ' + (l.activo ? 'ok' : 'mal') + '">' + (l.activo ? 'Activo' : 'Pausado') + '</span>') + etqBot(l) +
      (l.cobro ? '<span class="etq">Cobro ' + esc(l.cobro) + '</span>' : '') + (l.notas ? '<span class="etq" title="' + esc(l.notas) + '">Nota</span>' : '') + '</div></div>' +
      '<div class="der"><div class="abono">' + (l.plan ? pesos(l.abono) + '<small>por mes</small>' : '<small>—</small>') + '</div></div>' +
      '<div class="rapidos"><a href="' + esc(l.pagina) + '" target="_blank" rel="noopener">Página</a><button type="button" data-panel>Panel</button>' +
      (l.planilla ? '<a href="' + esc(l.planilla) + '" target="_blank" rel="noopener">Planilla</a>' : '') +
      (l.wa ? '<a href="https://wa.me/' + telWa(l.wa) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
      (l.archivado ? '<button type="button" class="pausa" data-recuperar>Recuperar</button>' : '<button type="button" class="pausa' + (l.activo ? '' : ' activar') + '" data-pausa>' + (l.activo ? 'Pausar' : 'Activar') + '</button>') +
      '<button type="button" class="gestionar" aria-expanded="false">Gestionar</button></div></div></li>';
  }

  function detalle(l) {
    var red = DET_HOY[l.slug] || (DET_HOY[l.slug] = api({ accion: 'ad_detalle', slug: l.slug }).then(function (o) { if (o.ok) { DET[l.slug] = o; lsGuardar(LS_DET, DET); } else delete DET_HOY[l.slug]; return o; }, function (e) { delete DET_HOY[l.slug]; throw e; }));
    return DET[l.slug] ? Promise.resolve(DET[l.slug]) : red;
  }
  function abrirPanel(l) {
    var w = window.open('about:blank', '_blank');
    // Entra como Nodelico (12 h) aunque el local tenga usuario y contraseña: el pase va en el # (no queda en el historial del servidor).
    Promise.all([detalle(l), api({ accion: 'ac_admin', slug: l.slug }).catch(function () { return {}; })]).then(function (x) {
      var d = x[0], s = x[1] || {};
      if (d.panel && s.ok && s.t) d = { panel: d.panel.replace(/([?&])k=[^&#]*&?/, '$1').replace(/[?&]$/, '') + '#s=' + s.t };
      if (d.panel) { if (w) w.location = d.panel; else location.href = d.panel; }
      else { if (w) w.close(); aviso(d.error || 'Este local no tiene código de panel.'); }
    }).catch(function () { if (w) w.close(); aviso('Se cortó la conexión.'); });
  }
  // Link corto y legible al kit (ver kitLink en alta.js).
  function kit(l, d) {
    var q = new URLSearchParams(), k = (String(d.panel || '').match(/[?&]k=([^&]+)/) || [])[1];
    q.set('l', l.slug); q.set('k', decodeURIComponent(k || '')); q.set('n', l.nombre.replace(/\s*\(demo\)\s*$/i, '')); q.set('r', rubroKit(l)); q.set('t', l.tipo || '');
    var a = (String(d.pagina || '').match(/[?&]a=([^&]+)/) || [])[1]; if (a) q.set('a', decodeURIComponent(a));
    if (d.qr_mesas) q.set('m', '1');
    var s = (String(l.planilla || '').match(/\/d\/([A-Za-z0-9_-]{20,})/) || [])[1]; if (s) q.set('s', s);
    return new URL('kit.html', location.href).href.split(/[?#]/)[0] + '?' + q.toString();
  }

  function abrir(li, l, sinToggle) {
    var bt = li.querySelector('.gestionar'), ya = li.querySelector('.detalle');
    if (ya && !sinToggle) { ya.remove(); bt.setAttribute('aria-expanded', 'false'); bt.textContent = 'Gestionar'; delete abiertos[l.slug]; return; }
    if (ya) return;
    abiertos[l.slug] = 1; bt.setAttribute('aria-expanded', 'true'); bt.textContent = 'Cerrar';
    var d = document.createElement('div'); d.className = 'detalle';
    d.innerHTML = '<div class="bloque"><h4>Links</h4><div class="links" data-links><div class="lk"><span class="falta">Cargando links…</span></div></div></div>' +
      '<div class="bloque"><h4>Estado</h4>' +
      '<label class="switch"><input type="checkbox" data-activo' + (l.activo ? ' checked' : '') + '><span><b>Página y panel activos</b><small>Si lo pausás, la página, el panel y el bot dejan de andar hasta que lo actives.</small></span></label>' +
      '<label class="switch"><input type="checkbox" data-bot' + (l.bot ? ' checked' : '') + '><span><b>Bot de WhatsApp</b><small>' +
      (l.bot_numero === 'real' ? 'Número conectado.' : l.bot_numero === 'prueba' ? 'Número de prueba (no contesta a clientes reales).' : 'Sin número conectado: aunque lo prendas no contesta.') + (l.instagram ? ' Instagram conectado.' : '') + '</small></span></label>' +
      '<h4>Contacto</h4><div class="contacto">' + (l.responsable ? esc(l.responsable) + '<br>' : '') +
      (l.wa ? '<a href="https://wa.me/' + telWa(l.wa) + '" target="_blank" rel="noopener" style="white-space:nowrap">WhatsApp ' + esc(l.wa) + '</a><br>' : '') +
      (l.email ? '<a href="mailto:' + esc(l.email) + '">' + esc(l.email) + '</a>' : '') + (!l.responsable && !l.wa && !l.email ? '<span class="falta">Sin datos de contacto.</span>' : '') + '</div></div>' +
      '<div class="bloque ancho"><h4>Plan y servicios</h4>' + (l.plan ? '' : '<p class="nota">Sin plan: su panel muestra todo. Al guardar, muestra solo lo que marques.</p>') +
      '<div data-sel></div><div class="guardar"><button class="btn chico" type="button" data-gplan>Guardar plan</button><span data-okplan></span></div><p class="error" data-eplan hidden></p></div>' +
      '<div class="bloque ancho"><h4>Notas y cobro</h4><div class="fila2"><label class="campo"><span>Notas internas <i>solo las ves vos</i></span><textarea data-notas maxlength="500" placeholder="Qué le prometiste, qué falta, cuándo hablar…">' + esc(l.notas) + '</textarea></label>' +
      '<label class="campo"><span>Próximo cobro <i>dd/mm/aaaa</i></span><input type="text" data-cobro maxlength="10" placeholder="10/01/2027" value="' + esc(l.cobro) + '"><small>Para acordarte cuándo le cobrás. No cobra solo.</small></label></div>' +
      '<div class="guardar"><button class="btn chico sec" type="button" data-gnotas>Guardar notas</button><span data-oknotas></span></div><p class="error" data-enotas hidden></p></div>' +
      '<div class="bloque ancho"><h4>Informe mensual</h4><p class="nota">El día 1 le llega por mail el informe del mes anterior (con PDF). Miralo antes, copiá el resumen para WhatsApp o mandate una prueba.</p>' +
      '<div class="guardar"><button class="btn chico sec" type="button" data-inf="ver">Ver informe</button><button class="btn chico sec" type="button" data-inf="wa">Copiar para WhatsApp</button><button class="btn chico sec" type="button" data-inf="probar">Mandarme una prueba</button><span data-okinf></span></div><p class="error" data-einf hidden></p></div>' +
      '<div class="bloque ancho zona"><h4>Eliminar</h4>' + (l.archivado
        ? '<p>Este cliente está eliminado: no se ve en la lista y su página, panel y bot están apagados. Su planilla y su carpeta siguen en tu Drive.</p><button class="btn chico" type="button" data-archivar="0">Recuperar cliente</button>'
        : '<p>Lo saca de tu lista y apaga su página, su panel y su bot. No borra su planilla ni su carpeta de Drive: lo podés recuperar cuando quieras desde el filtro Eliminados.</p><button class="btn chico peligro" type="button" data-archivar="1">Eliminar cliente</button>') + '</div>';
    li.appendChild(d);
    var q = function (s) { return d.querySelector(s); };

    d.querySelectorAll('[data-inf]').forEach(function (bt) {
      bt.onclick = function () {
        var op = bt.getAttribute('data-inf'), e = q('[data-einf]'), w = op === 'ver' ? window.open('', '_blank') : null; e.hidden = true; bt.disabled = true;
        api({ accion: 'ad_informe', slug: l.slug, op: op === 'probar' ? 'probar' : 'ver' }).then(function (o) {
          bt.disabled = false;
          if (!o.ok) { if (w) w.close(); e.textContent = o.error || 'No se pudo armar el informe.'; e.hidden = false; return; }
          if (op === 'probar') aviso('Te lo mandé a ' + o.enviado);
          else if (op === 'wa') copiar(o.whatsapp);
          else if (w) { w.document.write('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Informe ' + esc(o.mes_txt) + ' · ' + esc(l.nombre || l.slug) + '</title><body style="margin:0">' + o.html + '</body>'); w.document.close(); }
          q('[data-okinf]').textContent = o.modo === 'real' ? '' : 'Envío a clientes apagado (modo prueba).';
        }).catch(function () { bt.disabled = false; if (w) w.close(); e.textContent = 'Se cortó la conexión.'; e.hidden = false; });
      };
    });

    var sel = P.selector(q('[data-sel]'), DATOS.catalogo, l.plan ? { plan: l.plan, servicios: l.servicios } : null, l.tipo || l.rubro);
    q('[data-gplan]').onclick = function () {
      var b = this, e = q('[data-eplan]'); e.hidden = true;
      if (!sel.plan()) { e.textContent = 'Elegí el plan.'; e.hidden = false; return; }
      b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'pl_guardar', slug: l.slug, plan: sel.plan(), servicios: sel.servicios() }).then(function (o) {
        b.disabled = false; b.textContent = 'Guardar plan';
        if (!o.ok) { e.textContent = o.error || 'No se pudo guardar.'; e.hidden = false; return; }
        aviso('Plan guardado. Su panel ya muestra lo contratado.');
        recargarLocal(l.slug);
      }).catch(function () { b.disabled = false; b.textContent = 'Guardar plan'; e.textContent = 'Se cortó la conexión.'; e.hidden = false; });
    };

    function guardar(datos, e, alTerminar) {
      e.hidden = true;
      return api(Object.assign({ accion: 'ad_guardar', slug: l.slug }, datos)).then(function (o) {
        if (!o.ok) { e.textContent = o.error || 'No se pudo guardar.'; e.hidden = false; alTerminar(false); return; }
        reemplazar(o.local); alTerminar(true);
      }).catch(function () { e.textContent = 'Se cortó la conexión.'; e.hidden = false; alTerminar(false); });
    }
    q('[data-activo]').onchange = function () {
      var c = this, on = c.checked;
      if (!on && !confirm('¿Pausar ' + l.nombre + '? Su página, su panel y su bot dejan de andar hasta que lo actives.')) { c.checked = true; return; }
      c.disabled = true;
      guardar({ activo: on }, q('[data-enotas]'), function (ok) { c.disabled = false; if (!ok) c.checked = !on; else aviso(on ? 'Local activo' : 'Local pausado'); });
    };
    q('[data-bot]').onchange = function () {
      var c = this, on = c.checked; c.disabled = true;
      guardar({ bot: on }, q('[data-enotas]'), function (ok) { c.disabled = false; if (!ok) c.checked = !on; else aviso(on ? 'Bot prendido' : 'Bot apagado'); });
    };
    q('[data-archivar]').onclick = function () { archivar(l, this.getAttribute('data-archivar') === '1', this); };
    q('[data-gnotas]').onclick = function () {
      var b = this; b.disabled = true;
      guardar({ notas: q('[data-notas]').value, cobro: q('[data-cobro]').value.trim() }, q('[data-enotas]'), function (ok) { b.disabled = false; if (ok) aviso('Notas guardadas'); });
    };

    detalle(l).then(function (x) { pintarLinks(q('[data-links]'), l, x); }).catch(function () { q('[data-links]').innerHTML = '<div class="lk"><span class="falta">No se pudieron cargar los links.</span></div>'; });
  }

  function pintarLinks(el, l, x) {
    if (!x.ok) { el.innerHTML = '<div class="lk"><span class="falta">' + esc(x.error || 'No se pudo cargar.') + '</span></div>'; return; }
    var filas = [['Página', x.pagina || l.pagina], ['Panel del dueño', x.panel], ['QR de mesas', x.qr_mesas], ['Link NFC de caja', x.nfc], ['Planilla', l.planilla], ['Carpeta en Drive', x.carpeta]];
    var k = x.panel ? kit(l, x) : '';
    var html = filas.filter(function (f) { return f[1]; }).map(function (f) {
      return '<div class="lk"><b>' + f[0] + '</b><a href="' + esc(f[1]) + '" target="_blank" rel="noopener">' + esc(String(f[1]).replace(/^https:\/\//, '')) + '</a><button type="button" data-c="' + esc(f[1]) + '">Copiar</button></div>';
    }).join('');
    if (k) {
      var txt = 'Hola! Te paso el kit de ' + l.nombre.replace(/\s*\(demo\)\s*$/i, '') + ' con Nodelico: tu página, tu panel, la guía y la ayuda en un solo link.\n' + k;
      html += '<div class="lk"><b>Kit del local</b><a href="' + esc(k) + '" target="_blank" rel="noopener">Todos sus links en una página</a><button type="button" data-c="' + esc(k) + '">Copiar</button>' +
        (l.wa ? '<a class="btn chico sec" style="flex:none" href="https://wa.me/' + telWa(l.wa) + '?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">Mandar</a>' : '') + '</div>';
    }
    if (x.compartir) html += '<div class="lk"><b>Planilla al dueño</b><a href="' + esc(x.compartir) + '" target="_blank" rel="noopener">Compartirle la planilla (Google le manda un mail)</a></div>';
    el.innerHTML = html || '<div class="lk"><span class="falta">Este local no tiene planilla.</span></div>';
    el.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { copiar(b.getAttribute('data-c')); }; });
  }

  // Pausar/activar desde la tarjeta y eliminar (archivar) o recuperar.
  function guardarLocal(l, datos, bt, ok) {
    var txt = bt.textContent; bt.disabled = true; bt.textContent = 'Guardando…';
    return api(Object.assign({ accion: 'ad_guardar', slug: l.slug }, datos)).then(function (o) {
      bt.disabled = false; bt.textContent = txt;
      if (!o.ok) { aviso(o.error || 'No se pudo guardar.'); return; }
      reemplazar(o.local); aviso(ok);
      // Pausar, activar o eliminar cambia la página pública: se pide al Worker que renueve su copia ya (si no, tarda hasta 10 min).
      if ('activo' in datos || 'archivado' in datos) fetch(BORDE + '/_n/refrescar?l=' + encodeURIComponent(l.slug)).catch(function () {});
    }).catch(function () { bt.disabled = false; bt.textContent = txt; aviso('Se cortó la conexión.'); });
  }
  function pausar(l, bt) {
    if (l.activo && !confirm('¿Pausar ' + l.nombre + '?\n\nSu página, su panel y su bot dejan de andar hasta que lo actives.')) return;
    guardarLocal(l, { activo: !l.activo }, bt, l.activo ? 'Local pausado' : 'Local activo');
  }
  function archivar(l, si, bt) {
    if (si && !confirm('¿Eliminar ' + l.nombre + '?\n\nSale de tu lista y se apagan su página, su panel y su bot. Su planilla y su carpeta quedan en tu Drive, y lo podés recuperar desde el filtro Eliminados.')) return;
    if (si) delete abiertos[l.slug];
    guardarLocal(l, { archivado: si }, bt, si ? 'Cliente eliminado. Lo encontrás en Eliminados.' : 'Cliente recuperado. Queda pausado: activalo cuando quieras.');
  }
  function reemplazar(nuevo) {
    DATOS.locales = DATOS.locales.map(function (x) { return x.slug === nuevo.slug ? nuevo : x; });
    recontar(); pintar();
  }
  function recargarLocal(slug) {
    api({ accion: 'ad_lista' }).then(function (o) { if (o.ok) { DATOS = o; lsGuardar(LS_LISTA, o); numeros(); pintar(); } });
  }
  function recontar() {
    var r = { clientes: 0, activos: 0, pausados: 0, demos: 0, archivados: 0, sin_plan: 0, abono: 0, bot_real: 0, invitaciones_sin_usar: DATOS.resumen.invitaciones_sin_usar, por_plan: {} };
    DATOS.locales.forEach(function (l) {
      if (l.archivado) { r.archivados++; return; }
      if (l.demo) { r.demos++; return; }
      r.clientes++;
      if (!l.activo) { r.pausados++; return; }
      r.activos++; r.abono += l.abono;
      if (!l.plan) r.sin_plan++; else r.por_plan[l.plan] = (r.por_plan[l.plan] || 0) + 1;
    });
    DATOS.resumen = r; numeros();
  }

  document.querySelectorAll('#filtros button').forEach(function (b) {
    b.onclick = function () {
      FILTRO = b.getAttribute('data-f');
      document.querySelectorAll('#filtros button').forEach(function (x) { x.classList.toggle('on', x === b); });
      pintar();
    };
  });
  $('buscar').oninput = function () { if (DATOS) pintar(); };
  entrar();
})();
