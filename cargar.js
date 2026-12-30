// Demos que cambiaron de nombre (17/12/2026): los links viejos siguen andando y pasan al nuevo.
window.NL_RENOMBRADOS = {"la-esquina":"cantina-pirovano","estudio-bruma":"tijera-zurda","barberia-fierro":"gualtieri-barber","salvia-estetica":"ofelia-estetica","estudio-lumbre":"espacio-ventolera","cafe-ficticio":"cafe-mansilla","heladeria-ficticia":"nonna-pina","pizzeria-ficticia":"pizzeria-atilio","complejo-ficticio":"lo-de-pato","vinoteca-ficticia":"la-damajuana","lavadero-ficticio":"brillo-gutierrez","alquileres-ficticia":"arrieta-hijos","inmobiliaria-ficticia":"larranaga-propiedades","burger-ficticia":"smash-morocho"};
window.nlRenombrar = function (p) {
  var h = location.hostname.match(/^([a-z0-9-]+)\.nodelico\.com$/), n = h && window.NL_RENOMBRADOS[h[1]];
  if (n) { p.delete('l'); var q = p.toString(); location.replace('https://' + n + '.nodelico.com' + location.pathname + (q ? '?' + q : '') + location.hash); return true; }
  var l = p.get('l'), m = l && window.NL_RENOMBRADOS[l];
  if (m) { p.set('l', m); try { history.replaceState(null, '', location.pathname + '?' + p.toString() + location.hash); } catch (e) {} }
  return false;
};
// Trae la página del local y la muestra.
// Rápido: las páginas públicas (carta, turnos) salen de la copia en Cloudflare (/_n/pagina), que se actualiza sola.
// Si esa copia no responde, se pide directo a Apps Script como antes.
// El panel guarda su pantalla en el equipo: abre al instante y, si hubo cambios, se recarga una vez con lo nuevo.
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  var host = location.hostname;
  // En nombre.nodelico.com el Worker está en el mismo sitio; desde local.nodelico.com (GitHub Pages) se usa rapido.nodelico.com.
  var BORDE = (/\.nodelico\.com$/.test(host) && host !== 'local.nodelico.com') ? '' : 'https://rapido.nodelico.com';
  window.NL_BORDE = BORDE;

  // Cartelito "Guardando…" (17/12): cada cambio del panel (cobrar, marcar Llegó, cocina, caja…) tarda unos segundos en Apps Script.
  // Si pasa más de medio segundo, abajo aparece "Guardando…" y al terminar "Guardado" (o "No se pudo guardar"),
  // así nadie cree que no anduvo y toca dos veces. Solo para acciones del panel que cambian algo; las lecturas no lo muestran.
  var NL_ESCRIBE = /guardar|nuev|estado|cobr|venta|abrir|cerrar|cierre|borrar|bloquear|agregar|crear|anular|pago|pagar|cancelar|hacer|foto|stock|producto|reabrir|baja|avisado|activar|ingreso|etapa|patente|precio|ajuste|generar|liquidacion|reclamo|gasto|anotar|cuota|pack|tarifa|suspender|importar|enviar|quitar|iniciar|parte$|prop$|clase$|especial$|reglas|profe$|sena|promo$|estilo|desconectar|point|lv_precios|comprobante|contrato/;
  var guardando = 0, gTimer = null, gOcultar = null;
  function gCartel(txt, color) {
    var d = document.getElementById('nl-guardando');
    if (!d) {
      if (!document.body) return;
      d = document.createElement('div'); d.id = 'nl-guardando'; d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite');
      d.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom));z-index:70;padding:10px 16px;border-radius:99px;color:#fff;font:600 14px/1 system-ui,-apple-system,sans-serif;box-shadow:0 10px 28px -10px rgba(0,0,0,.5);pointer-events:none;transition:opacity .2s');
      document.body.appendChild(d);
    }
    d.textContent = txt; d.style.background = color || '#202327'; d.style.opacity = txt ? '1' : '0';
  }
  // Panel de turnos, clases, alquileres, etc.: el nombre de la acción dice si cambia algo.
  // Restaurantes (salon_*): la misma acción lee o guarda según el "op" que lleva.
  function nlEscribe(acc, b) {
    if (/^panel_/.test(acc)) return NL_ESCRIBE.test(acc.slice(6));
    if (!/^salon_/.test(acc) || !b) return false;
    if (b.op) return !/^(ver|maestro)$/.test(String(b.op));
    return b.estado !== undefined || /^salon_(pedido|reserva|pago|plato|stock|foto|reparto)$/.test(acc);
  }
  function nlGuardando(acc, pr, body) {
    if (!nlEscribe(acc, body)) return pr;
    guardando++; clearTimeout(gOcultar);
    if (!gTimer) gTimer = setTimeout(function () { gTimer = null; if (guardando > 0) gCartel('Guardando…'); }, 500);
    var fin = function (ok) {
      guardando = Math.max(0, guardando - 1); if (guardando) return;
      clearTimeout(gTimer); gTimer = null;
      var d = document.getElementById('nl-guardando');
      if (ok === null) { gCartel(''); return; } // el panel ya muestra su propio error
      if (!ok) gCartel('No se pudo guardar. Revisá la conexión y probá de nuevo.', '#B3261E');
      else if (d && d.style.opacity === '1') gCartel('Guardado ✓', '#1E7A46'); else return;
      gOcultar = setTimeout(function () { gCartel(''); }, ok ? 1200 : 3500);
    };
    pr.then(function (r) {
      if (!r || !r.ok) return fin(false);
      r.clone().text().then(function (t) { fin(/"ok"\s*:\s*false/.test(t) ? null : true); }).catch(function () { fin(true); });
    }, function () { fin(false); });
    return pr;
  }

  // Lecturas del panel (agenda, clientes, números, alquileres) por Cloudflare (/_n/api): las contesta en menos de medio segundo
  // leyendo las planillas directo; si no puede, el mismo Worker se las pide a Apps Script. Si el Worker no responde, va directo como antes.
  // Va primero: los demás ganchos de fetch (datos guardados, aviso de cambios) quedan por encima y siguen viendo la URL de Apps Script.
  (function () {
    var LEC = {}, f0 = window.fetch; // mismas acciones que cloudflare/motor/api.js › MOTOR_ACCIONES
    ('panel_agenda panel_clientes panel_numeros panel_ficha panel_tecnica panel_bot panel_cj_dia panel_cj_productos panel_cj_equipo panel_cj_historial ' +
      'panel_cl_semana panel_cl_alumnos panel_cl_alumno panel_cl_cobros panel_cl_numeros panel_aq_todo panel_aq_ficha panel_aq_ev_ver panel_aq_servicios ' +
      'panel_ap_actas panel_ap_acta panel_ap_duenios panel_ap_facturas panel_ap_vencimientos panel_ca_caja panel_ca_fijos panel_gc_ver panel_ho_ver ' +
      'panel_ho_clases panel_lv_tablero panel_sv_ver panel_espera panel_ag_rango salon_datos salon_resumen salon_reservas salon_caja salon_promos salon_costos ' +
      'salon_clientes salon_ajustes salon_horario salon_numeros salon_equipo salon_historial reserva_mesa_ver').split(' ').forEach(function (a) { LEC[a] = 1; });
    if (!f0) return;
    window.fetch = function (u, o) {
      var acc = '';
      if (o && o.method === 'POST' && typeof o.body === 'string' && String(u).indexOf('script.google.com/macros/') >= 0) try { acc = String(JSON.parse(o.body).accion || ''); } catch (e) {}
      var bo = null; if (acc) try { bo = JSON.parse(o.body); } catch (e) {}
      if (!LEC[acc] || (acc === 'panel_bot' && bo && !bo.op)) return nlGuardando(acc, f0.apply(this, arguments), bo); // panel_bot sin op = asistente: directo a Apps Script
      var self = this, args = arguments;
      return nlGuardando(acc, f0(BORDE + '/_n/api', { method: 'POST', body: o.body, headers: { 'content-type': 'text/plain;charset=utf-8' } })
        .then(function (r) { if (!r.ok) throw new Error('borde ' + r.status); return r; })
        .catch(function () { return f0.apply(self, args); }), bo);
    };
  })();
  var PUBLICOS = { l: 1, t: 1, a: 1 };

  function limpiar(params) {
    var qs = new URLSearchParams(params);
    Array.from(qs.keys()).forEach(function (k) { if (/^(utm_|fbclid$|gclid$|igshid$|f$)/.test(k)) qs.delete(k); });
    return qs;
  }
  function esPublica(qs) {
    var ok = !!qs.get('l');
    qs.forEach(function (v, k) { if (!PUBLICOS[k]) ok = false; });
    return ok;
  }
  function soloHtml(o) { if (!o || typeof o.html !== 'string' || !o.html) throw new Error('vacío'); return o.html; }
  function directo(qs) {
    var q = new URLSearchParams(qs); q.set('f', 'json');
    // Google no deja pasar un parámetro llamado "c" al script: lo mandamos como "cod".
    if (q.has('c')) { q.set('cod', q.get('c')); q.delete('c'); }
    return fetch(API + '?' + q.toString()).then(function (r) { return r.json(); }).then(soloHtml);
  }
  function rapido(qs) {
    return fetch(BORDE + '/_n/pagina?' + qs.toString())
      .then(function (r) { if (!r.ok) throw new Error('borde ' + r.status); return r.json(); })
      .then(soloHtml);
  }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guardar(k, v) { try { if (v.length < 1500000) localStorage.setItem(k, v); } catch (e) {} }

  // Las demos (locales ficticios y demos armadas para prospectos) no deben aparecer en Google:
  // se marcan con noindex. Las páginas de clientes reales se indexan normal.
  var DEMOS = /^(la-esquina|estudio-bruma|salvia-estetica|estudio-lumbre|barberia-fierro|complejo-ficticio)$|ficti/;
  function sinIndexarDemo(slug, html) {
    var titulo = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
    var esDemo = DEMOS.test(String(slug || '')) || /\(demo\)|ficti/i.test(titulo);
    if (!esDemo || /name=["']robots["']/i.test(html)) return html;
    return html.replace(/<head([^>]*)>/i, '<head$1><meta name="robots" content="noindex">');
  }
  // El Worker le suma al index.html título, descripción y vista previa (data-nl). Se pasan a la página del local
  // para que sigan estando después de mostrarla (Google lee la página ya armada).
  function conMetas(html) {
    var metas = Array.prototype.map.call(document.querySelectorAll('meta[data-nl]'), function (m) { return m.outerHTML; }).join('');
    if (!metas || /name=["']description["']/i.test(html)) return html;
    if (/name=["']robots["']/i.test(html)) metas = metas.replace(/<meta data-nl="" name="robots"[^>]*>/, '');
    return html.replace(/<head([^>]*)>/i, '<head$1>' + metas);
  }
  window.nlCargar = function (params, alListo, opc) {
    var qs = limpiar(params), aviso = document.getElementById('nl-cargando');
    var t = setTimeout(function () { if (aviso) aviso.querySelector('small').textContent = 'Está tardando un poco más de lo normal…'; }, 6000);
    var mostrar = function (html) {
      clearTimeout(t);
      if (alListo) html = alListo(html);
      html = sinIndexarDemo(qs.get('l'), html);
      html = conMetas(html);
      document.open(); document.write(html); document.close();
    };
    var falla = function () {
      clearTimeout(t);
      if (aviso) aviso.innerHTML = '<b>No pudimos abrir la página</b><small>Revisá la conexión y probá de nuevo.</small><button onclick="location.reload()">Reintentar</button>';
    };
    if (!(opc && opc.recordar)) {
      (esPublica(qs) ? rapido(qs).catch(function () { return directo(qs); }) : directo(qs)).then(mostrar).catch(falla);
      return;
    }
    // Panel: muestra la pantalla guardada en este equipo; si no hay (equipo nuevo), la copia de Cloudflare (/_n/panel).
    // En los dos casos pide la de Apps Script por detrás y, si cambió, la guarda y recarga una vez.
    var k = 'nl_pantalla:' + qs.toString();
    var fresca = directo(qs);
    pantallaLeer(k).then(function (vieja) {
      if (vieja) return { html: vieja, de: 'equipo' };
      return panelRapido(qs).then(function (h) { return { html: h, de: 'borde' }; }, function () { return null; });
    }).then(function (v) {
      if (!v) { fresca.then(function (h) { pantallaGuardar(k, h); return h; }).then(mostrar).catch(falla); return; }
      setTimeout(function () { mostrar(v.html); }, 0);
      if (v.de === 'borde') pantallaGuardar(k, v.html);
      fresca.then(function (nueva) {
        if (nueva === v.html) return;
        pantallaGuardar(k, nueva);
        // Una sola recarga cada 2 minutos, por las dudas.
        var ult = +(leer('nl_recarga') || 0);
        if (Date.now() - ult > 120000) { guardar('nl_recarga', String(Date.now())); location.reload(); }
      }).catch(function () {});
    });
  };

  // Copia del panel en Cloudflare: solo con l, k y vista (salón o cocina).
  function panelRapido(qs) {
    var ok = !!(qs.get('l') && qs.get('k')) && /^(salon|cocina)?$/.test(qs.get('vista') || '');
    qs.forEach(function (v, x) { if (!/^(l|k|vista)$/.test(x)) ok = false; });
    if (!ok) return Promise.reject(new Error('no'));
    return fetch(BORDE + '/_n/panel?' + qs.toString())
      .then(function (r) { if (!r.ok) throw new Error('borde ' + r.status); return r.json(); })
      .then(soloHtml);
  }

  // La pantalla del panel pesa cientos de KB: va al almacenamiento grande del navegador (Cache Storage), no a localStorage,
  // que tiene 5 MB y se llenaba al abrir varios paneles (entonces no se guardaba y cada apertura esperaba a Google).
  var CAJA = 'nl-pantallas-v1';
  function urlDe(k) { return location.origin + '/__pantalla/' + encodeURIComponent(k); }
  function pantallaLeer(k) {
    var vieja = leer(k);
    if (vieja) { // de la versión anterior: la pasa al almacenamiento grande y libera localStorage
      pantallaGuardar(k, vieja).then(function (ok) { if (ok) try { localStorage.removeItem(k); } catch (e) {} });
      return Promise.resolve(vieja);
    }
    if (!window.caches) return Promise.resolve(null);
    return caches.open(CAJA).then(function (c) { return c.match(urlDe(k)); })
      .then(function (r) { return r ? r.text() : null; }).catch(function () { return null; });
  }
  function pantallaGuardar(k, v) {
    if (!window.caches) { guardar(k, v); return Promise.resolve(false); }
    return caches.open(CAJA).then(function (c) {
      return c.put(urlDe(k), new Response(v, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    }).then(function () { return true; }, function () { guardar(k, v); return false; });
  }

  // Datos del panel al instante (turnos, clases, lavadero, alquileres; restaurantes ya lo hace solo).
  // La primera lectura de cada pantalla al abrir sale de lo último guardado en este equipo y, por detrás, se pide a Apps Script.
  // Si llegó algo distinto: en turnos se vuelve a dibujar; en los demás, si todavía no tocaste nada, se recarga
  // (abre al instante con lo nuevo) y si ya estabas usando el panel aparece un aviso para actualizar.
  // Las lecturas siguientes (refresco automático, después de un cambio) van siempre directo a Apps Script.
  var DATOS_PRIMERA = { panel_agenda: 'cargar', panel_cl_semana: '', panel_lv_tablero: '', panel_aq_todo: '' };
  window.nlDatosRapidos = function (slug) {
    var f0 = window.fetch, usadas = {}, fresco = {}, tocado = false, CD = 'nl-datos-v1';
    ['pointerdown', 'keydown'].forEach(function (ev) { addEventListener(ev, function () { tocado = true; }, true); });
    var urlD = function (b) { return location.origin + '/__datos/' + encodeURIComponent(slug) + '/' + encodeURIComponent(b); };
    var leerD = function (b) {
      if (!window.caches) return Promise.resolve(null);
      return caches.open(CD).then(function (c) { return c.match(urlD(b)); }).then(function (r) { return r ? r.text() : null; }).catch(function () { return null; });
    };
    var guardarD = function (b, t) {
      if (window.caches) caches.open(CD).then(function (c) { return c.put(urlD(b), new Response(t, { headers: { 'content-type': 'application/json' } })); }).catch(function () {});
    };
    var resp = function (t) { return new Response(t, { status: 200, headers: { 'content-type': 'application/json' } }); };
    var avisar = function () {
      if (document.getElementById('nl-novedad')) return;
      var d = document.createElement('button'); d.id = 'nl-novedad'; d.type = 'button';
      d.textContent = 'Hay novedades · Actualizar';
      d.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom));z-index:60;padding:11px 18px;border-radius:99px;border:0;background:#202327;color:#fff;font:600 14px/1 system-ui,-apple-system,sans-serif;box-shadow:0 10px 28px -10px rgba(0,0,0,.5);cursor:pointer');
      d.onclick = function () { location.reload(); };
      document.body.appendChild(d);
    };
    window.fetch = function (u, o) {
      var b = o && o.method === 'POST' && typeof o.body === 'string' ? o.body : '', acc = '';
      if (b && String(u).indexOf('script.google.com') >= 0) try { acc = String(JSON.parse(b).accion || ''); } catch (e) {}
      if (acc && fresco[b]) { var ya = fresco[b]; delete fresco[b]; return Promise.resolve(resp(ya)); }
      if (!acc || !Object.prototype.hasOwnProperty.call(DATOS_PRIMERA, acc) || usadas[b]) {
        if (acc && usadas[b] === undefined) usadas[b] = 1;
        return f0.apply(this, arguments).then(function (r) {
          if (acc && Object.prototype.hasOwnProperty.call(DATOS_PRIMERA, acc) && r.ok) r.clone().text().then(function (t) { if (/"ok":true/.test(t)) guardarD(b, t); }).catch(function () {});
          return r;
        });
      }
      usadas[b] = 1;
      var self = this, args = arguments;
      return leerD(b).then(function (vieja) {
        var red = f0.apply(self, args);
        var fresca = red.then(function (r) { return r.clone().text().then(function (t) { if (r.ok && /"ok":true/.test(t)) guardarD(b, t); return { r: r, t: t }; }); });
        if (!vieja) return fresca.then(function (x) { return x.r; });
        fresca.then(function (x) {
          if (!x.r.ok || x.t === vieja || !/"ok":true/.test(x.t)) return;
          var hook = DATOS_PRIMERA[acc];
          if (hook && typeof window[hook] === 'function') { fresco[b] = x.t; window[hook](); return; }
          if (tocado) { avisar(); return; }
          var ult = +(leer('nl_recarga_datos') || 0);
          if (Date.now() - ult > 60000) { guardar('nl_recarga_datos', String(Date.now())); location.reload(); } else avisar();
        }).catch(function () {});
        return resp(vieja);
      });
    };
  };

  // Después de un cambio en el panel que se ve en la página pública (stock, plato del día, fotos, horarios…),
  // le avisa a Cloudflare para que actualice la copia rápida enseguida.
  window.nlAvisarCambios = function (slug) {
    var f0 = window.fetch, espera = null;
    var PUBLICO = /stock|plato|foto|carta|menu|promo|horario|ajuste|precio|servicio|profesional|novedad|config|estilo|gusto|gift|compras/;
    window.fetch = function (u, o) {
      var pr = f0.apply(this, arguments);
      try {
        if (o && o.method === 'POST' && typeof o.body === 'string' && String(u).indexOf('script.google.com') >= 0) {
          var b = JSON.parse(o.body), acc = String(b.accion || '');
          var soloLee = window.LEE && window.LEE[acc] && !Object.keys(b).some(function (x) { return !/^(accion|slug|k|parte|vista|desde|hasta|fecha|dia)$/.test(x); });
          if (PUBLICO.test(acc) && !soloLee) pr.then(function () {
            clearTimeout(espera);
            espera = setTimeout(function () { f0(BORDE + '/_n/refrescar?l=' + encodeURIComponent(slug)).catch(function () {}); }, 3000);
          }).catch(function () {});
        }
      } catch (e) {}
      return pr;
    };
  };
})();
