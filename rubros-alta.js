// Rubros del alta: lo usan invitar.html (para armar el link) y alta.js (para personalizar el formulario).
// s = lo que va en el link (?r=), t = tipo que se guarda, r = motor (restaurante o turnos).
(function () {
  var R = [
    { s: 'restaurante', t: 'Restaurante', r: 'restaurante', g: 'Gastronomía', tu: 'tu restaurante', c: ['#B04530', '#963A28'],
      lead: 'Tu carta online con fotos, reservas, pedidos para retirar o con delivery y pedidos desde la mesa. Te lleva unos 5 minutos.',
      ph: 'Ej.: Cantina Don Pepe', premio: 'Ej.: un postre de regalo', wa: 'la carta online, las reservas y los pedidos' },
    { s: 'bar', t: 'Bar', r: 'restaurante', g: 'Gastronomía', tu: 'tu bar', c: ['#9A3E2C', '#7E3124'],
      lead: 'Tu carta de tragos y comidas online, reservas de mesa y pedidos desde la mesa con QR. Te lleva unos 5 minutos.',
      ph: 'Ej.: Bar Ramallo', premio: 'Ej.: un trago de regalo', wa: 'la carta online y las reservas' },
    { s: 'cafeteria', t: 'Cafetería', r: 'restaurante', g: 'Gastronomía', tu: 'tu cafetería', c: ['#8A5A3C', '#704830'],
      lead: 'Tu carta online, pedidos para llevar y una tarjeta de visitas para que vuelvan por el café. Te lleva unos 5 minutos.',
      ph: 'Ej.: Café del Parque', premio: 'Ej.: el sexto café gratis', wa: 'la carta online y los pedidos para llevar' },
    { s: 'pizzeria', t: 'Pizzería / delivery', r: 'restaurante', g: 'Gastronomía', tu: 'tu pizzería', c: ['#B83A2C', '#9A2F23'],
      lead: 'Tu carta online, pedidos con delivery o para retirar y aviso al cliente cuando sale el pedido. Te lleva unos 5 minutos.',
      ph: 'Ej.: Pizzería Atilio', premio: 'Ej.: una muzza gratis', wa: 'la carta online y los pedidos con delivery' },
    { s: 'heladeria', t: 'Heladería', r: 'restaurante', g: 'Gastronomía', tu: 'tu heladería', c: ['#A84765', '#8E3A54'],
      lead: 'Tus gustos y precios online, pedidos con delivery o para retirar y tarjeta de visitas. Te lleva unos 5 minutos.',
      ph: 'Ej.: Heladería Polo Sur', premio: 'Ej.: un cuarto de regalo', wa: 'los gustos online y los pedidos con delivery' },
    { s: 'vinoteca', t: 'Vinoteca', r: 'restaurante', g: 'Gastronomía', tu: 'tu vinoteca', c: ['#7B2D3B', '#62232F'],
      lead: 'Tu catálogo online, pedidos por WhatsApp y venta solo a mayores de 18. Te lleva unos 5 minutos.',
      ph: 'Ej.: Vinoteca Malbec', premio: 'Ej.: 10% en la próxima compra', wa: 'el catálogo online y los pedidos' },
    { s: 'opiniones', t: 'Opiniones y tarjeta', r: 'restaurante', g: 'Cualquier comercio', tu: 'tu comercio', c: ['#3D6B5C', '#2F5548'],
      lead: 'Un QR o NFC en el mostrador para juntar opiniones y una tarjeta de visitas con premio. Te lleva 3 minutos.',
      ph: 'Ej.: Almacén Doña Chela', premio: 'Ej.: un 10% de descuento', wa: 'las opiniones y la tarjeta de visitas' },
    { s: 'peluqueria', t: 'Peluquería', r: 'turnos', g: 'Belleza', tu: 'tu peluquería', c: ['#8E5A6B', '#764A59'],
      lead: 'Turnos online las 24 horas, agenda por profesional, fichas de clientes y recordatorios. Te lleva unos 5 minutos.',
      ph: 'Ej.: Tijera Zurda', premio: 'Ej.: un brushing de regalo', wa: 'los turnos online' },
    { s: 'estetica', t: 'Estética', r: 'turnos', g: 'Belleza', tu: 'tu centro de estética', c: ['#A35B6B', '#8A4B59'],
      lead: 'Turnos online por tratamiento y profesional, fichas, seña y cuidados antes y después. Te lleva unos 5 minutos.',
      ph: 'Ej.: Ofelia Estética', premio: 'Ej.: una limpieza facial de regalo', wa: 'los turnos online' },
    { s: 'unas', t: 'Uñas', r: 'turnos', g: 'Belleza', tu: 'tu estudio de uñas', c: ['#A64C63', '#8C3F53'],
      lead: 'Turnos online por servicio y manicura, recordatorios y tarjeta de visitas. Te lleva unos 5 minutos.',
      ph: 'Ej.: Nails Studio', premio: 'Ej.: un esmaltado de regalo', wa: 'los turnos online' },
    { s: 'spa', t: 'Spa', r: 'turnos', g: 'Belleza', tu: 'tu spa', c: ['#56735D', '#46604C'],
      lead: 'Turnos online por tratamiento y cabina, packs, gift cards y recordatorios. Te lleva unos 5 minutos.',
      ph: 'Ej.: Spa Las Toninas', premio: 'Ej.: un masaje de 30 min', wa: 'los turnos online' },
    { s: 'barberia', t: 'Barbería', r: 'turnos', g: 'Belleza', tu: 'tu barbería', c: ['#8A6A3C', '#715632'],
      lead: 'Turnos online por barbero, fila sin turno, ficha de cada cliente y recordatorios. Te lleva unos 5 minutos.',
      ph: 'Ej.: Gualtieri Barber Club', premio: 'Ej.: el sexto corte gratis', wa: 'los turnos online' },
    { s: 'canchas', t: 'Cancha / complejo', r: 'turnos', g: 'Deportes y clases', tu: 'tu complejo', c: ['#2F7D4F', '#25643F'],
      lead: 'Reservas online por cancha y deporte, turnos fijos, seña y caja del buffet. Te lleva unos 5 minutos.',
      ph: 'Ej.: Complejo La Bombonera', premio: 'Ej.: una hora de cancha gratis', wa: 'las reservas online de las canchas' },
    { s: 'clases', t: 'Clases / estudio', r: 'turnos', g: 'Deportes y clases', tu: 'tu estudio', c: ['#6A5A9E', '#574A84'],
      lead: 'Grilla de clases con cupos, packs de clases, alumnos y cobros. Te lleva unos 5 minutos.',
      ph: 'Ej.: Espacio Ventolera', premio: 'Ej.: una clase de regalo', wa: 'la grilla de clases y las reservas online' },
    { s: 'masajes', t: 'Masajes / terapias', r: 'turnos', g: 'Deportes y clases', tu: 'tu espacio', c: ['#557368', '#465F55'],
      lead: 'Turnos online por terapeuta, sesiones, packs y recordatorios. Te lleva unos 5 minutos.',
      ph: 'Ej.: Espacio Raíz', premio: 'Ej.: una sesión de regalo', wa: 'los turnos online' },
    { s: 'lavadero', t: 'Lavadero de autos', r: 'turnos', g: 'Servicios', tu: 'tu lavadero', c: ['#1F6FA8', '#195B8A'],
      lead: 'Turnos por box, precio según el vehículo y aviso de «tu auto está listo» por WhatsApp. Te lleva unos 5 minutos.',
      ph: 'Ej.: Lavadero Norte', premio: 'Ej.: el sexto lavado gratis', wa: 'los turnos online' },
    { s: 'alquileres', t: 'Administración de alquileres', r: 'turnos', g: 'Servicios', tu: 'tu administración', c: ['#3B5A7A', '#2F4862'],
      lead: 'Cobros del mes, ajustes por índice, reclamos de inquilinos, liquidación a propietarios y visitas. Te lleva unos 5 minutos.',
      ph: 'Ej.: Administración Arrieta & Hijos', premio: '', wa: 'la administración de alquileres' }
  ];
  var porS = {}, porT = {};
  R.forEach(function (x) { porS[x.s] = x; porT[x.t.toLowerCase()] = x; });
  // Busca el rubro por el código del link, por el nombre exacto o, para links viejos, por palabras sueltas.
  function buscar(v) {
    v = String(v || '').trim(); if (!v) return null;
    var l = v.toLowerCase();
    if (porS[l]) return porS[l];
    if (porT[l]) return porT[l];
    var re = [[/alquiler|inmobiliari/, 'alquileres'], [/lavadero|lava ?autos|car ?wash|detailing/, 'lavadero'], [/masaj|terap/, 'masajes'],
      [/clase|yoga|pilates|gimnas|danza|idioma|cer[aá]mica|estudio/, 'clases'], [/cancha|complejo|p[aá]del|f[uú]tbol/, 'canchas'], [/barber/, 'barberia'],
      [/u[ñn]as|manicur/, 'unas'], [/\bspa\b/, 'spa'], [/est[eé]tica/, 'estetica'], [/pelu/, 'peluqueria'], [/opini|tarjeta/, 'opiniones'],
      [/vino|bodega|licorer|bebida/, 'vinoteca'], [/helad/, 'heladeria'], [/pizz|delivery/, 'pizzeria'], [/caf/, 'cafeteria'], [/\bbar\b/, 'bar'], [/resto|restaurante|parrilla|comida/, 'restaurante']];
    for (var i = 0; i < re.length; i++) if (re[i][0].test(l)) return porS[re[i][1]];
    return null;
  }
  window.NL_RUBROS = { lista: R, buscar: buscar };
})();
