// Nodelico · sitio principal (sin dependencias)
(function () {
  var C = window.NODELICO || {};

  // Línea bajo la barra al hacer scroll
  var barra = document.getElementById('barra');
  function linea() { if (barra) barra.classList.toggle('con-linea', window.scrollY > 8); }
  window.addEventListener('scroll', linea, { passive: true }); linea();

  // Escena del hero: se anima una vez, solo si el usuario no pidió menos movimiento
  var escena = document.querySelector('.escena');
  if (escena && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) escena.classList.add('animar');

  // "Consultar" en un plan deja anotado cuál
  document.querySelectorAll('[data-plan]').forEach(function (a) {
    a.addEventListener('click', function () { var f = document.getElementById('f-plan'); if (f) f.value = 'Nivel ' + a.dataset.plan; });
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
    function fin(ok) { boton.disabled = false; if (ok) { form.reset(); decir(form.dataset.ok, 'ok'); } else decir(form.dataset.error, 'mal'); }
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
