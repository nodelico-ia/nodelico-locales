// Kit del local: todos sus links en una página. Los datos viajan en el # del link (no llegan a ningún servidor).
// Link nuevo: kit.html?l=…&k=…&n=…&r=…&t=… (ver leer). Link viejo: kit.html#<base64url de {"n":nombre,"r":rubro,"t":tipo,"p":página,"c":panel,"m":qr de mesas,"s":planilla,"e":mail}>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var WA = '5491132991636';
  var GUIAS = 'https://local.nodelico.com/guia/';

  function leer() {
    // Link corto: kit.html?l=local&k=código&n=Nombre&r=rubro&t=tipo[&a=clases][&m=1 mesas][&s=id de la planilla]
    var q = new URLSearchParams(location.search), l = q.get('l'), k = q.get('k');
    if (l && k && /^[a-z0-9-]{2,60}$/.test(l) && /^[A-Za-z0-9_-]{2,80}$/.test(k)) {
      var a = q.get('a'), pan = 'https://local.nodelico.com/panel.html?l=' + l + '&k=' + encodeURIComponent(k), s = q.get('s');
      return { n: q.get('n') || l.replace(/-/g, ' '), r: q.get('r') || '', t: q.get('t') || '',
        p: 'https://' + l + '.nodelico.com/' + (a && /^[A-Za-z0-9_-]{1,80}$/.test(a) ? '?a=' + a : ''), c: pan,
        m: q.get('m') ? pan + '&vista=qr' : '', s: s && /^[A-Za-z0-9_-]{20,}$/.test(s) ? 'https://docs.google.com/spreadsheets/d/' + s + '/edit' : '' };
    }
    // Formato viejo (links ya mandados): datos en base64 en el #.
    try {
      var b = location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/');
      var o = JSON.parse(decodeURIComponent(escape(atob(b))));
      return o && o.n && seguro(o.p) && seguro(o.c) ? o : null;
    } catch (e) { return null; }
  }
  // Solo links de Nodelico: así nadie puede armar un kit que mande a otro lado.
  function seguro(u) {
    try { var h = new URL(u).hostname; return /^https:/.test(u) && (h === 'nodelico.com' || /\.nodelico\.com$/.test(h) || h === 'nodelico-ia.github.io' || h === 'script.google.com'); }
    catch (e) { return false; }
  }
  function sinHttp(u) { return String(u).replace(/^https:\/\//, ''); }
  function guia(o) {
    if (o.r !== 'turnos') return GUIAS + 'restaurantes.html' + (o.t === 'Opiniones y tarjeta' ? '#opiniones' : '');
    if (o.t === 'Cancha / complejo') return GUIAS + 'canchas.html';
    if (/alquiler|inmobiliari/i.test(o.t || '')) return GUIAS + 'alquileres.html';
    if (o.t === 'Clases / estudio' || o.t === 'Masajes / terapias') return GUIAS + 'clases.html';
    return GUIAS + 'turnos.html';
  }

  var o = leer();
  if (!o) {
    $('vacio').hidden = false;
    $('vacioWa').href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hola, necesito de nuevo el link de mi kit de Nodelico.');
    return;
  }
  var solo = o.t === 'Opiniones y tarjeta', turnos = o.r === 'turnos';
  document.title = o.n + ' · Tu kit · Nodelico';
  $('kit').hidden = false;
  $('kNombre').textContent = o.n;

  // Página para clientes
  $('kPagina').href = $('kPaginaAbrir').href = o.p; $('kPagina').textContent = sinHttp(o.p);
  $('kPaginaTxt').textContent = solo ? 'La abren con el QR: ahí dejan su opinión y suman visitas a la tarjeta.'
    : turnos ? 'El link es para Instagram y WhatsApp: ven tus servicios, cómo llegar y sacan turno. El QR es para adentro del local: suma WiFi, tarjeta y opinión.'
    : 'El link es para Instagram y WhatsApp: ven tu carta, horarios y cómo llegar. El QR es para adentro del local: suma WiFi, tarjeta de visitas y opinión.';
  // El QR impreso va adentro del local: abre la vista con WiFi, carta, tarjeta y opinión (t=local, no suma visitas).
  var qrTxt = /[?&]a=/.test(o.p) ? o.p : o.p + (o.p.indexOf('?') < 0 ? '?' : '&') + 't=local';
  if (window.QRCode) new QRCode($('qr'), { text: qrTxt, width: 512, height: 512, colorDark: '#2B2622', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
  var slug = (o.p.match(/[?&]l=([^&]+)/) || [])[1] || 'local';
  $('bajarCartel').onclick = function () { window.nlCartel({ nombre: o.n, tipo: o.t, rubro: o.r, slug: slug }, $('qr')); };
  $('bajarQr').onclick = function () { window.nlBajarQr($('qr'), slug); };
  if (o.m && seguro(o.m)) { $('tMesas').hidden = false; $('kMesas').href = o.m; }

  // Panel y equipo
  $('kPanel').href = $('kPanelAbrir').href = o.c; $('kPanel').textContent = sinHttp(o.c);
  $('kPanelTxt').textContent = solo ? 'Las opiniones de tus clientes y las visitas de la tarjeta.'
    : turnos ? 'Tu agenda, tus clientes, la caja y tus números. Desde el celu o la compu.'
    : 'Pedidos, reservas, caja, opiniones y stock. Desde la tablet, la compu o el celu.';
  $('kGuia').href = guia(o);
  // Planilla: solo links de Google Sheets. Se abre con la cuenta de Google con la que la compartimos.
  if (o.s && /^https:\/\/docs\.google\.com\/spreadsheets\//.test(o.s)) { $('tDatos').hidden = false; $('kDatos').href = o.s; $('kDatosTxt').hidden = true; }
  $('kEquipo').innerHTML = solo ? '<b>Tu equipo.</b> Si alguien más del local mira las opiniones, pasale este mismo panel.'
    : '<b>Links para tu equipo.</b> En el panel, en <b>Equipo</b>, sacás un link para cada persona' + (turnos ? ' (cada profesional ve solo su agenda).' : ' (mozo, cocina o encargado, cada uno ve lo suyo).');

  // Ayuda y guardar
  $('kWa').href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hola, soy de ' + o.n + '. ');
  var yo = location.href;
  var msj = 'Mi kit de Nodelico (' + o.n + '): página, panel, guía y ayuda en un solo link.\n' + yo;
  $('gWa').href = 'https://wa.me/?text=' + encodeURIComponent(msj);
  $('gMail').href = 'mailto:' + encodeURIComponent(o.e || '') + '?subject=' + encodeURIComponent('Tu kit de Nodelico · ' + o.n) + '&body=' + encodeURIComponent(msj);

  var links = { kit: yo, pagina: o.p, panel: o.c };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copiar]'); if (!b) return;
    var u = links[b.getAttribute('data-copiar')], t = b.textContent;
    var ok = function () { b.textContent = 'Copiado'; setTimeout(function () { b.textContent = t; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok, function () { prompt('Copiá el link:', u); }); else prompt('Copiá el link:', u);
  });
})();
