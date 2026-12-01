/* Capri's · visor 360° de las burgers (demo de Nodelico)
   Arma cada burger en 3D con Three.js (r128, en vendor/), sin fotos ni modelos externos.
   Modo holograma (shader propio) o color real. Se gira arrastrando; si nadie la toca, gira sola.
   En la versión real se puede cambiar por un modelo .glb hecho a partir de fotos de la burger. */
(function () {
  'use strict';

  var RECETAS = {
    'Capri Cheeseburger': ['salsa', 'pepinos', 'cebolla'],
    'Apple Bacon Burger': ['bacon', 'manzana', 'cebolla'],
    'Mustard Chili Burger': ['jalapenos', 'mostaza', 'cebolla']
  };
  var COLORES = {
    pan: 0xB8651F, panAbajo: 0xA8581A, carne: 0x3B1C0E, queso: 0xF0A81E, cebolla: 0xF3E6C4,
    pepino: 0x6E8B2E, salsa: 0xF08A5D, bacon: 0xB8452E, manzana: 0xC9782B, jalapeno: 0x3F8F3A, mostaza: 0xF2C200, sesamo: 0xFFF3D6
  };

  var THREE, cargando, abierto = false;
  var ui = {}, estado = { nombre: '', tamano: 'Doble', holo: true, veggie: false };
  var escena, camara, render, grupo, base, haz, particulas, reloj, raf, matsHolo = [];
  var arrastre = { activo: false, x: 0, y: 0, rotY: 0.6, rotX: 0.18, vel: 0, quieto: 0 };

  function cargarThree(listo) {
    if (window.THREE) { THREE = window.THREE; return listo(); }
    if (cargando) { cargando.push(listo); return; }
    cargando = [listo];
    var s = document.createElement('script');
    s.src = 'vendor/three.min.js';
    s.onload = function () { THREE = window.THREE; cargando.forEach(function (f) { f(); }); cargando = null; };
    s.onerror = function () { ui.aviso.textContent = 'No se pudo cargar el visor 3D. Probá de nuevo en un momento.'; ui.aviso.hidden = false; cargando = null; };
    document.head.appendChild(s);
  }

  /* Materiales */
  var HOLO_VS = [
    'varying vec3 vN; varying vec3 vV; varying vec3 vW;',
    'void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;',
    ' vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);',
    ' gl_Position = projectionMatrix * viewMatrix * w; }'
  ].join('\n');
  var HOLO_FS = [
    'uniform vec3 uColor; uniform float uTime;',
    'varying vec3 vN; varying vec3 vV; varying vec3 vW;',
    'void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);',
    ' float scan = smoothstep(0.55, 1.0, sin(vW.y * 90.0 - uTime * 5.0) * 0.5 + 0.5);',
    ' float barrido = smoothstep(0.08, 0.0, abs(fract(vW.y * 0.35 - uTime * 0.25) - 0.5));',
    ' vec3 cian = vec3(0.35, 0.85, 1.0);',
    ' vec3 c = mix(uColor * 0.7, cian, 0.2 + f * 0.8) + cian * (scan * 0.12 + barrido * 0.35);',
    ' float a = 0.5 + f * 0.5 + scan * 0.06 + barrido * 0.2;',
    ' gl_FragColor = vec4(c, clamp(a, 0.0, 1.0)); }'
  ].join('\n');

  function material(color) {
    if (estado.holo) {
      var m = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color).lerp(new THREE.Color(0x4F7BFF), 0.35) }, uTime: { value: 0 } },
        vertexShader: HOLO_VS, fragmentShader: HOLO_FS,
        transparent: true, depthWrite: true, blending: THREE.NormalBlending, side: THREE.FrontSide
      });
      matsHolo.push(m);
      return m;
    }
    return new THREE.MeshStandardMaterial({ color: color, roughness: 0.62, metalness: 0.02 });
  }

  /* Partes de la burger. y = altura de la base de cada capa. */
  function lathe(perfil, color, seg) {
    var pts = perfil.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    return new THREE.Mesh(new THREE.LatheGeometry(pts, seg || 64), material(color));
  }
  function panAbajo() {
    return lathe([[0, 0], [0.92, 0], [1.02, 0.06], [1.06, 0.18], [1.04, 0.3], [0.98, 0.34], [0, 0.34]], COLORES.panAbajo);
  }
  function panArriba() {
    var perfil = [[0, 0], [1.04, 0]];
    for (var i = 0; i <= 14; i++) { var t = i / 14, ang = t * Math.PI / 2; perfil.push([Math.cos(ang) * 1.06, 0.04 + Math.sin(ang) * 0.78]); }
    perfil.push([0, 0.82]);
    var g = new THREE.Group(), pan = lathe(perfil, COLORES.pan);
    g.add(pan);
    // Sésamo en la cúpula
    var semGeo = new THREE.SphereGeometry(0.035, 8, 6), semMat = material(COLORES.sesamo);
    for (var k = 0; k < 34; k++) {
      var a = k * 2.399, r = 0.15 + 0.75 * Math.sqrt((k + 0.5) / 34);
      var y = 0.04 + Math.sqrt(Math.max(0, 1 - Math.pow(r / 1.06, 2))) * 0.78;
      var s = new THREE.Mesh(semGeo, semMat);
      s.scale.set(1.6, 0.6, 0.9);
      s.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      s.lookAt(s.position.clone().multiplyScalar(2));
      s.rotateZ(a);
      g.add(s);
    }
    return g;
  }
  function carne() {
    // Medallón smash: disco fino con borde irregular y crocante
    var geo = new THREE.CylinderGeometry(1.1, 1.12, 0.16, 72, 2);
    var p = geo.attributes.position, v = new THREE.Vector3();
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var r = Math.hypot(v.x, v.z);
      if (r > 0.5) {
        var a = Math.atan2(v.z, v.x), n = 1 + 0.06 * Math.sin(a * 7) + 0.04 * Math.sin(a * 13 + 1.3) + 0.03 * Math.sin(a * 23);
        v.x *= n; v.z *= n; v.y += 0.025 * Math.sin(a * 11);
      }
      p.setXYZ(i, v.x, v.y + 0.08, v.z);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, material(COLORES.carne));
  }
  function queso() {
    // Feta cuadrada que se derrite por las puntas
    var geo = new THREE.PlaneGeometry(1.75, 1.75, 24, 24);
    geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI / 4 + 0.2);
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      var caida = r > 0.95 ? Math.pow(r - 0.95, 1.4) * 0.9 : 0;
      p.setY(i, 0.02 - caida + 0.01 * Math.sin(x * 9) * Math.cos(z * 7));
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, material(COLORES.queso));
  }
  function dispersar(n, crear, radio, semilla) {
    var g = new THREE.Group(), s = semilla || 1;
    function azar() { s = (s * 9301 + 49297) % 233280; return s / 233280; }
    for (var i = 0; i < n; i++) {
      var m = crear(azar), a = azar() * Math.PI * 2, r = Math.sqrt(azar()) * radio;
      m.position.set(Math.cos(a) * r, m.position.y, Math.sin(a) * r);
      m.rotation.y = azar() * Math.PI * 2;
      g.add(m);
    }
    return g;
  }
  function cebolla() {
    var geo = new THREE.BoxGeometry(0.11, 0.05, 0.09), mat = material(COLORES.cebolla);
    return dispersar(46, function (az) { var m = new THREE.Mesh(geo, mat); m.position.y = 0.03 + az() * 0.03; m.rotation.x = az(); return m; }, 0.85, 7);
  }
  function pepinos() {
    var geo = new THREE.CylinderGeometry(0.2, 0.2, 0.04, 28), mat = material(COLORES.pepino);
    var g = new THREE.Group();
    [[0.35, 0.2], [-0.35, 0.3], [0.05, -0.4], [-0.2, -0.05], [0.45, -0.35]].forEach(function (q, i) {
      var m = new THREE.Mesh(geo, mat); m.position.set(q[0], 0.03 + i * 0.006, q[1]); m.rotation.x = 0.05 * i; g.add(m);
    });
    return g;
  }
  function salsa() {
    var geo = new THREE.CylinderGeometry(0.92, 0.95, 0.04, 56);
    var m = new THREE.Mesh(geo, material(COLORES.salsa)); m.position.y = 0.02; return m;
  }
  function bacon() {
    var g = new THREE.Group(), mat = material(COLORES.bacon);
    [-0.3, 0.32].forEach(function (z, i) {
      var geo = new THREE.BoxGeometry(1.75, 0.035, 0.24, 40, 1, 1), p = geo.attributes.position;
      for (var k = 0; k < p.count; k++) p.setY(k, p.getY(k) + 0.05 * Math.sin(p.getX(k) * 7 + i));
      geo.computeVertexNormals();
      var m = new THREE.Mesh(geo, mat); m.position.set(0, 0.06 + i * 0.02, z); m.rotation.y = (i - 1) * 0.35; g.add(m);
    });
    return g;
  }
  function manzana() {
    var g = new THREE.Group(), mat = material(COLORES.manzana);
    for (var i = 0; i < 9; i++) {
      var geo = new THREE.CylinderGeometry(0.32, 0.32, 0.05, 20, 1, false, 0, Math.PI * 0.55);
      var m = new THREE.Mesh(geo, mat), a = i / 9 * Math.PI * 2;
      m.position.set(Math.cos(a) * 0.5, 0.04 + (i % 3) * 0.015, Math.sin(a) * 0.5); m.rotation.y = -a; g.add(m);
    }
    return g;
  }
  function jalapenos() {
    var geo = new THREE.TorusGeometry(0.13, 0.04, 8, 20), mat = material(COLORES.jalapeno);
    return dispersar(11, function (az) { var m = new THREE.Mesh(geo, mat); m.rotation.x = Math.PI / 2 + (az() - 0.5) * 0.4; m.position.y = 0.06; return m; }, 0.8, 3);
  }
  function mostaza() {
    var pts = [];
    for (var i = 0; i <= 60; i++) { var t = i / 60, x = -0.85 + t * 1.7; pts.push(new THREE.Vector3(x, 0.1, 0.55 * Math.sin(t * Math.PI * 5) * Math.sqrt(1 - x * x / 0.9))); }
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.035, 8, false), material(COLORES.mostaza));
  }
  var CREAR = { cebolla: cebolla, pepinos: pepinos, salsa: salsa, bacon: bacon, manzana: manzana, jalapenos: jalapenos, mostaza: mostaza };
  var ALTO = { cebolla: 0.06, pepinos: 0.06, salsa: 0.04, bacon: 0.1, manzana: 0.07, jalapenos: 0.07, mostaza: 0.04 };

  function armarBurger() {
    matsHolo = [];
    if (grupo) { escena.remove(grupo); grupo.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    grupo = new THREE.Group();
    var y = 0, capas = { Simple: 1, Doble: 2, Triple: 3 }[estado.tamano] || 2;
    var receta = RECETAS[estado.nombre.replace(/^Veggie /, '')] || RECETAS['Capri Cheeseburger'];
    function poner(obj, alto) { obj.position.y += y; grupo.add(obj); y += alto; }
    poner(panAbajo(), 0.34);
    for (var i = 0; i < capas; i++) {
      var c = carne();
      if (estado.veggie) c.material = material(0x6B4A2B);
      poner(c, 0.17);
      poner(queso(), 0.03);
    }
    receta.forEach(function (k) { poner(CREAR[k](), ALTO[k]); });
    poner(panArriba(), 0.82);
    grupo.position.y = -y / 2 + 0.05;
    escena.add(grupo);
    base.visible = haz.visible = particulas.visible = estado.holo;
    escena.background = null;
  }

  function armarEscena() {
    escena = new THREE.Scene();
    camara = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camara.position.set(0, 0.9, 7.4);
    camara.lookAt(0, -0.1, 0);
    render = new THREE.WebGLRenderer({ canvas: ui.lienzo, antialias: true, alpha: true });
    render.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    escena.add(new THREE.HemisphereLight(0xFFF6E3, 0x14246F, 0.55));
    var sol = new THREE.DirectionalLight(0xffffff, 0.85); sol.position.set(3, 5, 4); escena.add(sol);
    var contra = new THREE.DirectionalLight(0x7FA0FF, 0.6); contra.position.set(-4, 2, -3); escena.add(contra);

    // Base del holograma: anillos que brillan, un haz de luz y partículas que suben
    base = new THREE.Group();
    var anillo = function (r, a, op) {
      var m = new THREE.Mesh(new THREE.RingGeometry(r, r + a, 96), new THREE.MeshBasicMaterial({ color: 0x5BC8FF, transparent: true, opacity: op, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; return m;
    };
    base.add(anillo(1.35, 0.03, 0.9)); base.add(anillo(1.55, 0.015, 0.5)); base.add(anillo(0.4, 0.9, 0.08));
    base.position.y = -1.45; escena.add(base);
    haz = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 3.4, 64, 1, true), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying float vY; void main(){ float a = smoothstep(1.7, -1.7, vY) * 0.16; gl_FragColor = vec4(0.35, 0.8, 1.0, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    }));
    haz.position.y = 0.25; escena.add(haz);
    var n = 140, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, r = Math.random() * 1.4; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 3.4 - 1.45; pos[i * 3 + 2] = Math.sin(a) * r; }
    var pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    particulas = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x9FE3FF, size: 0.035, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    escena.add(particulas);
    reloj = new THREE.Clock();
  }

  function ajustar() {
    var w = ui.lienzo.clientWidth, h = ui.lienzo.clientHeight;
    if (!w || !h) return;
    render.setSize(w, h, false);
    camara.aspect = w / h;
    camara.position.z = w / h < 0.8 ? 9.2 : 7.4;
    camara.updateProjectionMatrix();
  }

  function cuadro() {
    if (!abierto) return;
    raf = requestAnimationFrame(cuadro);
    var dt = Math.min(reloj.getDelta(), 0.05), t = reloj.elapsedTime;
    if (!arrastre.activo) {
      arrastre.quieto += dt;
      arrastre.vel *= 0.94;
      arrastre.rotY += arrastre.vel + (arrastre.quieto > 1.2 ? dt * 0.55 : 0);
      arrastre.rotX += (0.18 - arrastre.rotX) * 0.03;
    }
    grupo.rotation.y = arrastre.rotY;
    grupo.rotation.x = arrastre.rotX;
    if (estado.holo) {
      grupo.position.y += Math.sin(t * 1.6) * 0.0015;
      matsHolo.forEach(function (m) { m.uniforms.uTime.value = t; });
      base.rotation.y = -t * 0.4;
      var p = particulas.geometry.attributes.position;
      for (var i = 0; i < p.count; i++) { var y = p.getY(i) + dt * 0.35; p.setY(i, y > 1.95 ? -1.45 : y); }
      p.needsUpdate = true;
    }
    render.render(escena, camara);
  }

  /* Arrastrar para girar (mouse y dedo) */
  function eventos() {
    var c = ui.lienzo;
    c.addEventListener('pointerdown', function (e) { arrastre.activo = true; arrastre.x = e.clientX; arrastre.y = e.clientY; arrastre.vel = 0; c.setPointerCapture(e.pointerId); ui.pista.classList.add('oculta'); });
    c.addEventListener('pointermove', function (e) {
      if (!arrastre.activo) return;
      var dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      arrastre.x = e.clientX; arrastre.y = e.clientY;
      arrastre.vel = dx * 0.01; arrastre.rotY += dx * 0.01;
      arrastre.rotX = Math.max(-0.5, Math.min(0.9, arrastre.rotX + dy * 0.006));
    });
    var soltar = function () { arrastre.activo = false; arrastre.quieto = 0; };
    c.addEventListener('pointerup', soltar); c.addEventListener('pointercancel', soltar);
    window.addEventListener('resize', function () { if (abierto) ajustar(); });
  }

  function pintarControles() {
    ui.titulo.textContent = estado.nombre;
    ui.tamanos.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.t === estado.tamano ? 'true' : 'false'); b.hidden = !estado.precios[b.dataset.t]; });
    ui.modo.textContent = estado.holo ? 'Ver en color real' : 'Ver holograma';
    ui.caja.classList.toggle('real', !estado.holo);
    ui.precio.textContent = '$ ' + (estado.precios[estado.tamano] || 0).toLocaleString('es-AR');
  }

  function crearUI() {
    var d = document.createElement('div');
    d.className = 'visor'; d.hidden = true;
    d.innerHTML =
      '<div class="visor-fondo" data-cerrar></div>' +
      '<div class="visor-caja" role="dialog" aria-modal="true" aria-labelledby="visor-titulo">' +
      '  <div class="visor-cab"><div><span class="visor-rotulo">Vista 360°</span><h3 id="visor-titulo"></h3></div>' +
      '  <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">×</button></div>' +
      '  <div class="visor-escena"><canvas aria-label="Burger en 3D. Arrastrá para girarla."></canvas>' +
      '  <p class="visor-pista">Arrastrá para girarla</p><p class="visor-aviso" hidden></p></div>' +
      '  <div class="visor-pie">' +
      '    <div class="visor-tamanos" role="group" aria-label="Tamaño"><button type="button" data-t="Simple">Simple</button><button type="button" data-t="Doble">Doble</button><button type="button" data-t="Triple">Triple</button></div>' +
      '    <button type="button" class="enlace visor-modo"></button>' +
      '    <div class="visor-sumar"><b class="visor-precio"></b><button type="button" class="boton boton-chico">Sumar al pedido</button></div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(d);
    ui = {
      raiz: d, caja: d.querySelector('.visor-caja'), lienzo: d.querySelector('canvas'), titulo: d.querySelector('h3'),
      tamanos: d.querySelector('.visor-tamanos'), modo: d.querySelector('.visor-modo'), pista: d.querySelector('.visor-pista'),
      aviso: d.querySelector('.visor-aviso'), precio: d.querySelector('.visor-precio'), sumar: d.querySelector('.visor-sumar .boton')
    };
    d.querySelectorAll('[data-cerrar]').forEach(function (b) { b.onclick = cerrar; });
    document.addEventListener('keydown', function (e) { if (abierto && e.key === 'Escape') cerrar(); });
    ui.tamanos.querySelectorAll('button').forEach(function (b) { b.onclick = function () { estado.tamano = b.dataset.t; pintarControles(); if (THREE && escena) armarBurger(); }; });
    ui.modo.onclick = function () { estado.holo = !estado.holo; pintarControles(); if (THREE && escena) armarBurger(); };
    ui.sumar.onclick = function () {
      if (estado.alSumar) estado.alSumar(estado.nombre + ' ' + estado.tamano, estado.precios[estado.tamano]);
      ui.sumar.textContent = 'Sumada ✓'; setTimeout(function () { ui.sumar.textContent = 'Sumar al pedido'; }, 900);
    };
    eventos();
  }

  function abrir(opc) {
    if (!ui.raiz) crearUI();
    estado.nombre = opc.nombre; estado.precios = opc.precios; estado.alSumar = opc.alSumar;
    estado.veggie = /^Veggie/.test(opc.nombre);
    estado.tamano = opc.tamano && opc.precios[opc.tamano] ? opc.tamano : 'Doble';
    arrastre.rotY = 0.6; arrastre.rotX = 0.18; arrastre.vel = 0; arrastre.quieto = 2;
    ui.pista.classList.remove('oculta');
    ui.raiz.hidden = false; abierto = true;
    document.body.style.overflow = 'hidden';
    pintarControles();
    cargarThree(function () {
      if (!escena) armarEscena();
      ajustar(); armarBurger();
      cancelAnimationFrame(raf); reloj.getDelta(); cuadro();
    });
    setTimeout(function () { ui.caja.querySelector('.cerrar').focus(); }, 30);
  }
  function cerrar() {
    abierto = false; cancelAnimationFrame(raf);
    ui.raiz.hidden = true; document.body.style.overflow = '';
  }

  window.Visor360 = { abrir: abrir };
})();
