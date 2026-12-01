/* Capri's · visor 360° de las burgers (demo de Nodelico)
   Usa la foto real de cada burger (la misma que el local tiene en su tienda online) como una
   tarjeta holográfica: se gira 360° arrastrando, con brillo tornasolado, líneas de escaneo y
   base de luz. Atrás de la tarjeta van los ingredientes y el precio. Si nadie la toca, gira sola.
   Sin librerías: CSS 3D y un poco de JS. */
(function () {
  'use strict';

  var abierto = false, ui = {}, raf = 0, ultimo = 0;
  var estado = { nombre: '', tamano: 'Doble', holo: true, fotos: null, desc: '' };
  var giro = { y: -18, x: 6, vel: 0, activo: false, px: 0, py: 0, quieto: 2 };

  function crearUI() {
    var d = document.createElement('div');
    d.className = 'visor'; d.hidden = true;
    d.innerHTML =
      '<div class="visor-fondo" data-cerrar></div>' +
      '<div class="visor-caja" role="dialog" aria-modal="true" aria-labelledby="visor-titulo">' +
      '  <div class="visor-cab"><div><span class="visor-rotulo">Vista 360°</span><h3 id="visor-titulo"></h3></div>' +
      '  <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">×</button></div>' +
      '  <div class="visor-escena" aria-label="Foto de la burger. Arrastrá para girarla.">' +
      '    <div class="holo-luz" aria-hidden="true"><i></i><b></b></div>' +
      '    <div class="holo-tarjeta">' +
      '      <div class="holo-cara holo-frente"><img alt="" draggable="false"><span class="holo-brillo"></span><span class="holo-lineas"></span><span class="holo-tamano"></span></div>' +
      '      <div class="holo-cara holo-dorso"><span class="holo-marca">Capri\'s</span><b class="holo-nombre"></b><p class="holo-desc"></p><span class="holo-precio"></span><span class="holo-brillo"></span><span class="holo-lineas"></span></div>' +
      '    </div>' +
      '    <p class="visor-pista">Arrastrá para girarla · atrás están los ingredientes</p>' +
      '  </div>' +
      '  <div class="visor-pie">' +
      '    <div class="visor-tamanos" role="group" aria-label="Tamaño"><button type="button" data-t="Simple">Simple</button><button type="button" data-t="Doble">Doble</button><button type="button" data-t="Triple">Triple</button></div>' +
      '    <button type="button" class="enlace visor-modo"></button>' +
      '    <div class="visor-sumar"><b class="visor-precio"></b><button type="button" class="boton boton-chico">Sumar al pedido</button></div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(d);
    ui = {
      raiz: d, caja: d.querySelector('.visor-caja'), escena: d.querySelector('.visor-escena'), tarjeta: d.querySelector('.holo-tarjeta'),
      foto: d.querySelector('.holo-frente img'), etiqueta: d.querySelector('.holo-tamano'), titulo: d.querySelector('h3'),
      nombre: d.querySelector('.holo-nombre'), desc: d.querySelector('.holo-desc'), precioDorso: d.querySelector('.holo-precio'),
      tamanos: d.querySelector('.visor-tamanos'), modo: d.querySelector('.visor-modo'), pista: d.querySelector('.visor-pista'),
      precio: d.querySelector('.visor-precio'), sumar: d.querySelector('.visor-sumar .boton')
    };
    d.querySelectorAll('[data-cerrar]').forEach(function (b) { b.onclick = cerrar; });
    document.addEventListener('keydown', function (e) {
      if (!abierto) return;
      if (e.key === 'Escape') cerrar();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { giro.y += e.key === 'ArrowLeft' ? -30 : 30; giro.vel = 0; giro.quieto = 0; }
    });
    ui.tamanos.querySelectorAll('button').forEach(function (b) { b.onclick = function () { estado.tamano = b.dataset.t; pintar(); }; });
    ui.modo.onclick = function () { estado.holo = !estado.holo; pintar(); };
    ui.sumar.onclick = function () {
      if (estado.alSumar) estado.alSumar(estado.nombre + ' ' + estado.tamano, estado.precios[estado.tamano]);
      ui.sumar.textContent = 'Sumada ✓'; setTimeout(function () { ui.sumar.textContent = 'Sumar al pedido'; }, 900);
    };
    eventos();
  }

  function eventos() {
    var c = ui.escena;
    c.addEventListener('pointerdown', function (e) {
      giro.activo = true; giro.px = e.clientX; giro.py = e.clientY; giro.vel = 0;
      c.setPointerCapture(e.pointerId); ui.pista.classList.add('oculta');
    });
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      ui.caja.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      ui.caja.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      if (!giro.activo) return;
      var dx = e.clientX - giro.px, dy = e.clientY - giro.py;
      giro.px = e.clientX; giro.py = e.clientY;
      giro.y += dx * 0.5; giro.vel = dx * 0.5;
      giro.x = Math.max(-22, Math.min(22, giro.x - dy * 0.3));
    });
    var soltar = function () { giro.activo = false; giro.quieto = 0; };
    c.addEventListener('pointerup', soltar);
    c.addEventListener('pointercancel', soltar);
  }

  function cuadro(t) {
    var dt = Math.min(0.05, (t - (ultimo || t)) / 1000); ultimo = t;
    if (!giro.activo) {
      giro.y += giro.vel; giro.vel *= 0.93;
      giro.quieto += dt;
      if (giro.quieto > 2.5 && Math.abs(giro.vel) < 0.2) giro.y += 22 * dt;
      giro.x += (6 - giro.x) * 0.03;
    }
    ui.tarjeta.style.transform = 'rotateX(' + giro.x.toFixed(2) + 'deg) rotateY(' + giro.y.toFixed(2) + 'deg)';
    // El brillo tornasolado se mueve con el giro, como una figurita holográfica.
    var ang = ((giro.y % 360) + 360) % 360;
    ui.caja.style.setProperty('--foil', (50 + Math.sin(ang * Math.PI / 180) * 60).toFixed(1) + '%');
    ui.caja.style.setProperty('--tono', Math.round(ang) + 'deg');
    raf = requestAnimationFrame(cuadro);
  }

  function pintar() {
    ui.titulo.textContent = estado.nombre;
    ui.nombre.textContent = estado.nombre;
    ui.desc.textContent = estado.desc || '';
    ui.tamanos.querySelectorAll('button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.t === estado.tamano ? 'true' : 'false');
      b.hidden = !estado.precios[b.dataset.t];
    });
    var src = estado.fotos && (estado.fotos[estado.tamano] || estado.fotos.Simple);
    if (src && ui.foto.getAttribute('src') !== src) {
      ui.foto.classList.add('cambia');
      ui.foto.onload = function () { ui.foto.classList.remove('cambia'); };
      ui.foto.src = src;
    }
    ui.foto.alt = estado.nombre + ' ' + estado.tamano;
    ui.etiqueta.textContent = estado.tamano;
    ui.modo.textContent = estado.holo ? 'Ver la foto sin efecto' : 'Ver holograma';
    ui.caja.classList.toggle('real', !estado.holo);
    var p = '$ ' + (estado.precios[estado.tamano] || 0).toLocaleString('es-AR');
    ui.precio.textContent = p;
    ui.precioDorso.textContent = estado.tamano + ' · ' + p;
  }

  function abrir(opc) {
    if (!ui.raiz) crearUI();
    estado.nombre = opc.nombre; estado.precios = opc.precios; estado.alSumar = opc.alSumar;
    estado.fotos = opc.fotos; estado.desc = opc.desc;
    estado.tamano = opc.tamano && opc.precios[opc.tamano] ? opc.tamano : 'Doble';
    giro.y = -18; giro.x = 6; giro.vel = 0; giro.quieto = 1.5;
    ui.pista.classList.remove('oculta');
    ui.raiz.hidden = false; abierto = true;
    document.body.style.overflow = 'hidden';
    pintar();
    cancelAnimationFrame(raf); ultimo = 0; raf = requestAnimationFrame(cuadro);
    setTimeout(function () { ui.caja.querySelector('.cerrar').focus(); }, 30);
  }
  function cerrar() {
    abierto = false; cancelAnimationFrame(raf);
    ui.raiz.hidden = true; document.body.style.overflow = '';
  }

  window.Visor360 = { abrir: abrir };
})();
