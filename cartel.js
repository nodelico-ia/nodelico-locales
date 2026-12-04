// Cartel A6 listo para imprimir (nombre del local, QR grande) y QR suelto. Lo usan alta.html y kit.html.
(function () {
  window.nlCartel = function (o, caja) {
    o = o || {}; var qr = caja && (caja.querySelector('canvas') || caja.querySelector('img')); if (!qr) return;
    var W = 1240, H = 1748, c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'), barber = /barber/i.test(o.tipo || ''), turnos = o.rubro === 'turnos', esSolo = o.tipo === 'Opiniones y tarjeta';
    var tinta = barber ? '#141619' : '#2B2622', acento = barber ? '#B08D57' : '#C8553D', fondo = barber ? '#F3F1EE' : '#FBF7F1';
    var f = function (peso, tam) { return peso + ' ' + tam + 'px Montserrat, system-ui, sans-serif'; };
    var partir = function (txt, max, fuente) { x.font = fuente; var pal = String(txt).split(' '), l = [], a = ''; pal.forEach(function (p) { var t = a ? a + ' ' + p : p; if (x.measureText(t).width > max && a) { l.push(a); a = p; } else a = t; }); if (a) l.push(a); return l.slice(0, 2); };
    x.fillStyle = fondo; x.fillRect(0, 0, W, H);
    x.fillStyle = tinta; x.fillRect(0, 0, W, 520);
    x.textAlign = 'center'; x.fillStyle = '#D8CCBF'; x.font = f(600, 34);
    x.fillText(String(esSolo ? 'Tarjeta de beneficios' : o.tipo || (turnos ? 'Turnos online' : 'Carta y pedidos')).toUpperCase().split('').join(String.fromCharCode(8202)), W / 2, 150);
    x.fillStyle = '#FFFFFF';
    var lineas = partir(o.nombre || 'Tu negocio', W - 160, f(700, 96)), y0 = lineas.length > 1 ? 270 : 320;
    lineas.forEach(function (l, i) { x.fillText(l, W / 2, y0 + i * 110); });
    var card = 820, cx = (W - card) / 2, cy = 430;
    x.fillStyle = 'rgba(43,38,34,.10)'; x.beginPath(); x.roundRect ? x.roundRect(cx, cy + 14, card, card, 48) : x.rect(cx, cy + 14, card, card); x.fill();
    x.fillStyle = '#FFFFFF'; x.beginPath(); x.roundRect ? x.roundRect(cx, cy, card, card, 48) : x.rect(cx, cy, card, card); x.fill();
    var dib = function (img) {
      x.imageSmoothingEnabled = false; x.drawImage(img, cx + 70, cy + 70, card - 140, card - 140);
      x.fillStyle = tinta; x.font = f(700, 64);
      x.fillText(esSolo ? 'Escaneá y contanos' : turnos ? 'Escaneá y sacá tu turno' : 'Escaneá y mirá la carta', W / 2, 1400);
      x.fillStyle = '#7A6F66'; x.font = f(500, 38);
      x.fillText(esSolo ? 'Tu opinión nos ayuda y tus visitas suman premios' : turnos ? 'Elegís el servicio, el día y la hora' : 'Precios, horarios y novedades de hoy', W / 2, 1468);
      x.fillStyle = acento; x.fillRect(W / 2 - 60, 1540, 120, 6);
      x.fillStyle = '#9A8F86'; x.font = f(500, 30); x.fillText('Hecho con Nodelico', W / 2, 1640);
      var a = document.createElement('a'); a.download = 'cartel-' + (o.slug || 'local') + '.png'; a.href = c.toDataURL('image/png'); a.click();
    };
    var listo = function () { if (qr.tagName === 'CANVAS') dib(qr); else { var im = new Image(); im.onload = function () { dib(im); }; im.src = qr.src; } };
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load(f(700, 96)), document.fonts.load(f(500, 38))]).then(listo, listo); else listo();
  };

  // QR suelto con margen blanco, para mandar a imprimir.
  window.nlBajarQr = function (caja, nombre) {
    var img = caja && (caja.querySelector('canvas') || caja.querySelector('img')); if (!img) return;
    var c = document.createElement('canvas'), m = 64, n = 512; c.width = c.height = n + m * 2;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    var dibujar = function (f) { x.drawImage(f, m, m, n, n); var a = document.createElement('a'); a.download = 'qr-' + (nombre || 'local') + '.png'; a.href = c.toDataURL('image/png'); a.click(); };
    if (img.tagName === 'CANVAS') dibujar(img); else { var im = new Image(); im.onload = function () { dibujar(im); }; im.src = img.src; }
  };
})();
