// Selector de plan + servicios (lo usan invitar.html y admin.html).
// nlPlanes.selector(el, catalogo, inicial, rubro, alElegir) → { plan(), servicios(), repintar() }
// Al cambiar de plan se marcan los servicios que trae; los agregados quedan como estaban.
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var pesos = function (n) { return '$ ' + Number(n || 0).toLocaleString('es-AR'); };
  var esResto = function (r) { return !r || /restaurante|vinoteca|bar|caf|pizz|helad/i.test(r); };
  var corto = function (k) { return { pagina: 'Página', n1: 'Nivel 1', n2: 'Nivel 2', n3: 'Nivel 3' }[k] || ''; };
  function selector(el, CAT, ini, rubro, alElegir) {
    var plan = ini && ini.plan || '', marc = {};
    (ini && ini.servicios || []).forEach(function (k) { marc[k] = 1; });
    var rub = function () { return typeof rubro === 'function' ? rubro() : rubro; };
    function pinta() {
      var res = esResto(rub());
      var incl = CAT.servicios.filter(function (x) { return !x.agregado; }), agr = CAT.servicios.filter(function (x) { return x.agregado && (x.solo !== 'resto' || res); });
      var fila = function (x) {
        var precio = x.agregado ? '+ ' + pesos(x.precio) + (x.unico ? ' único' : '/mes') : '';
        return '<label><input type="checkbox" data-s="' + x.k + '"' + (marc[x.k] ? ' checked' : '') + '><span><b>' + esc(x.n) + '</b><small>' + esc(x.d) + '</small></span>' + (precio ? '<em>' + precio + '</em>' : '') + '</label>';
      };
      var tot = 0, unico = 0, p = CAT.planes.filter(function (x) { return x.k === plan; })[0];
      if (p) tot = p.precio;
      agr.forEach(function (x) { if (marc[x.k]) { if (x.unico) unico += x.precio; else tot += x.precio; } });
      el.innerHTML = '<div class="planes">' + CAT.planes.map(function (x) {
        return '<button type="button" data-p="' + x.k + '"' + (x.k === plan ? ' class="on"' : '') + '>' + esc(corto(x.k)) + '<small>' + pesos(x.precio) + '</small></button>';
      }).join('') + '</div><div class="servs"><div class="grupo">Funciones del panel</div>' + incl.map(fila).join('') +
        (agr.length ? '<div class="grupo">Agregados</div>' + agr.map(fila).join('') : '') + '</div>' +
        (p ? '<div class="total"><span>' + esc(p.n) + '</span><span>Abono <b>' + pesos(tot) + '/mes</b>' + (unico ? ' + ' + pesos(unico) + ' único' : '') + '</span></div>' : '');
      el.querySelectorAll('[data-p]').forEach(function (bt) {
        bt.onclick = function () {
          plan = bt.getAttribute('data-p');
          var def = CAT.planes.filter(function (x) { return x.k === plan; })[0].servicios;
          CAT.servicios.forEach(function (x) { if (!x.agregado) marc[x.k] = def.indexOf(x.k) >= 0 ? 1 : 0; });
          if (alElegir) alElegir(plan);
          pinta();
        };
      });
      el.querySelectorAll('[data-s]').forEach(function (c) { c.onchange = function () { marc[c.getAttribute('data-s')] = c.checked ? 1 : 0; pinta(); }; });
    }
    pinta();
    return {
      plan: function () { return plan; },
      servicios: function () {
        var res = esResto(rub());
        return CAT.servicios.filter(function (x) { return marc[x.k] && (x.solo !== 'resto' || res); }).map(function (x) { return x.k; });
      },
      repintar: pinta
    };
  }
  window.nlPlanes = { selector: selector, esc: esc, pesos: pesos, esResto: esResto, corto: corto };
})();
