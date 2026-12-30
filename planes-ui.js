// Selector de plan + servicios para admin.html (misma lógica que invitar.html, con los planes propios de alquileres).
// nlPlanes.selector(el, catalogo, inicial, rubro, alElegir) → { plan(), servicios(), repintar() }
// Al cambiar de plan se marcan los servicios que trae; los agregados quedan como estaban.
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var pesos = function (n) { return '$ ' + Number(n || 0).toLocaleString('es-AR'); };
  var esResto = function (r) { return !r || /restaurante|vinoteca|\bbar\b|caf|pizz|helad/i.test(r); };
  var esAlq = function (r) { return /alquiler/i.test(r || ''); };
  var corto = function (k) { return { pagina: 'Página', n1: 'Nivel 1', n2: 'Nivel 2', n3: 'Nivel 3', aq0: 'Propietario', aq1: 'Administración', aq2: 'Adm. + IA', aq3: 'Completa' }[k] || ''; };
  // Alquileres tiene planes propios (por contratos); el resto de los rubros, los generales.
  var planesDe = function (CAT, r) {
    var a = esAlq(r) && CAT.planes.some(function (x) { return x.solo === 'alq'; });
    return CAT.planes.filter(function (x) { return a ? x.solo === 'alq' : !x.solo; });
  };
  var vaAgregado = function (x, r) { return x.solo === 'resto' ? esResto(r) : x.solo === 'alq' ? esAlq(r) : true; };
  function selector(el, CAT, ini, rubro, alElegir) {
    var plan = ini && ini.plan || '', marc = {};
    var tocado = {}, quien = ''; // alquileres: 'prop' (propietario) o 'inmo' (inmobiliaria o administración)
    (ini && ini.servicios || []).forEach(function (k) { marc[k] = 1; });
    var rub = function () { return typeof rubro === 'function' ? rubro() : rubro; };
    function pinta() {
      var rb = rub(), lista = planesDe(CAT, rb);
      if (plan && !lista.some(function (x) { return x.k === plan; })) plan = '';
      // Alquileres: primero se elige quién contrata. Propietario = plan Propietario; inmobiliaria = los otros planes.
      var esQ = lista.some(function (x) { return x.k === 'aq0'; });
      if (esQ && !quien && plan) quien = plan === 'aq0' ? 'prop' : 'inmo';
      if (esQ) lista = lista.filter(function (x) { return quien === 'prop' ? x.k === 'aq0' : quien === 'inmo' ? x.k !== 'aq0' : false; });
      var incl = CAT.servicios.filter(function (x) { return !x.agregado; }), agr = CAT.servicios.filter(function (x) { return x.agregado && vaAgregado(x, rb); });
      var tot = 0, unico = 0, p = CAT.planes.filter(function (x) { return x.k === plan; })[0];
      var fila = function (x) {
        var precio = x.lista ? (p && p.salon ? '+ ' + pesos(p.salon - p.precio) + '/mes' : 'Lista con salón') : x.agregado ? '+ ' + pesos(x.precio) + (x.unico ? ' único' : '/mes') : '';
        return '<label><input type="checkbox" data-s="' + x.k + '"' + (marc[x.k] ? ' checked' : '') + '><span><b>' + esc(x.n) + '</b><small>' + esc(x.d) + '</small></span>' + (precio ? '<em>' + precio + '</em>' : '') + '</label>';
      };
      // Gestión del salón (gastronomía con mesas): el plan pasa a su lista con salón en vez de sumar un agregado.
      var conSalon = agr.some(function (x) { return x.lista && marc[x.k]; });
      var precioDe = function (x) { return conSalon && x.salon ? x.salon : x.precio; };
      if (p) tot = precioDe(p);
      agr.forEach(function (x) { if (marc[x.k] && !x.lista) { if (x.unico) unico += x.precio; else tot += x.precio; } });
      el.innerHTML = (esQ ? '<div class="quien"><span>¿Quién contrata?</span><div class="planes q2">' +
        [['prop', 'Propietario', 'Alquila sus propias propiedades'], ['inmo', 'Inmobiliaria', 'O administración: propiedades de terceros']].map(function (q) {
          return '<button type="button" data-q="' + q[0] + '"' + (quien === q[0] ? ' class="on"' : '') + '>' + q[1] + '<small>' + q[2] + '</small></button>'; }).join('') + '</div></div>' +
        (quien ? '' : '<p class="nota">Propietario recibe el panel simple (Propiedades, Cobros, Contratos y Reclamos). Inmobiliaria, el panel completo.</p>') : '') +
        '<div class="planes">' + lista.map(function (x) {
        return '<button type="button" data-p="' + x.k + '"' + (x.k === plan ? ' class="on"' : '') + '>' + esc(corto(x.k)) + '<small>' + pesos(precioDe(x)) + '</small></button>';
      }).join('') + '</div><div class="servs"><div class="grupo">Funciones del panel</div>' + incl.map(fila).join('') +
        (agr.length ? '<div class="grupo">Agregados</div>' + agr.map(fila).join('') : '') + '</div>' +
        (p ? '<div class="total"><span>' + esc(p.n) + '</span><span>Abono <b>' + pesos(tot) + '/mes</b>' + (unico ? ' + ' + pesos(unico) + ' único' : '') + '</span></div>' : '');
      el.querySelectorAll('[data-p]').forEach(function (bt) {
        bt.onclick = function () {
          plan = bt.getAttribute('data-p');
          var def = CAT.planes.filter(function (x) { return x.k === plan; })[0].servicios;
          CAT.servicios.forEach(function (x) { if (!x.agregado) marc[x.k] = def.indexOf(x.k) >= 0 ? 1 : 0; });
          // Plan Página en rubros con turnos (peluquería, estética, canchas, lavaderos): incluye el asistente del panel y la ficha de clientes (Facu, 30/12/2026).
          if (plan === 'pagina' && String(rb || '').trim() && !esResto(rb) && !esAlq(rb) && !/clase|estudio/i.test(rb)) ['asistente', 'crm'].forEach(function (k) { if (!tocado[k]) marc[k] = 1; });
          // Gastronomía: la Gestión del salón viene marcada (lista con salón) salvo que se haya destildado a mano.
          if (!tocado.salon && String(rb || '').trim() && agr.some(function (x) { return x.k === 'salon'; })) marc.salon = 1;
          if (alElegir) alElegir(plan);
          pinta();
        };
      });
      el.querySelectorAll('[data-q]').forEach(function (bt) {
        bt.onclick = function () {
          quien = bt.getAttribute('data-q');
          if (quien === 'prop') { plan = ''; pinta(); var b0 = el.querySelector('[data-p="aq0"]'); if (b0) b0.click(); return; }
          if (plan === 'aq0') plan = '';
          pinta();
        };
      });
      el.querySelectorAll('[data-s]').forEach(function (c) { c.onchange = function () { tocado[c.getAttribute('data-s')] = 1; marc[c.getAttribute('data-s')] = c.checked ? 1 : 0; pinta(); }; });
    }
    pinta();
    return {
      plan: function () { return plan; },
      servicios: function () {
        var rb = rub();
        return CAT.servicios.filter(function (x) { return marc[x.k] && (!x.agregado || vaAgregado(x, rb)); }).map(function (x) { return x.k; });
      },
      repintar: pinta
    };
  }
  window.nlPlanes = { selector: selector, esc: esc, pesos: pesos, esResto: esResto, esAlq: esAlq, corto: corto };
})();
