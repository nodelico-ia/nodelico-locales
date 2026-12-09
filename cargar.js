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
    var pedido = esPublica(qs) ? rapido(qs).catch(function () { return directo(qs); }) : directo(qs);

    if (opc && opc.recordar) {
      var k = 'nl_pantalla:' + qs.toString(), vieja = leer(k);
      if (vieja) {
        setTimeout(function () { mostrar(vieja); }, 0);
        pedido.then(function (nueva) {
          if (nueva === vieja) return;
          guardar(k, nueva);
          // Una sola recarga cada 2 minutos, por las dudas.
          var ult = +(leer('nl_recarga') || 0);
          if (Date.now() - ult > 120000) { guardar('nl_recarga', String(Date.now())); location.reload(); }
        }).catch(function () {});
        return;
      }
      pedido = pedido.then(function (html) { guardar(k, html); return html; });
    }
    pedido.then(mostrar).catch(falla);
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
