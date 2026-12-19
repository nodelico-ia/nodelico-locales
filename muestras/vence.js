// Webs de muestra para prospectos: vencen (18/12/2026). La fecha la manda Apps Script (Demos.gs, slug "m:carpeta",
// se renueva desde generar-demo.html); si no responde, vale la fecha escrita en el index.html (data-vence).
// Script: <script src="../vence.js" data-vence="aaaa-mm-dd" data-nombre="Comercio"></script>
// Vencida: la página se tapa con "Esta demo venció" y el WhatsApp de Nodelico.
(function () {
  var s = document.currentScript, carpeta = (location.pathname.match(/\/muestras\/([a-z0-9-]+)/) || [])[1];
  if (!carpeta) return;
  var nombre = (s && s.getAttribute('data-nombre')) || '', local = (s && s.getAttribute('data-vence')) || '';
  var API = 'https://script.google.com/macros/s/AKfycbx7qBAbwg5OuGm5tDULg-ppLI8558DyZEJayItlEAmviXvdeGHoxf6yCFvrkpmOX-AAfQ/exec';
  function hoy() { return new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); }
  function vencida(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && hoy() > v; }
  var CSS = '#nl-vencida{position:fixed;inset:0;z-index:2147483647;overflow:auto;display:grid;place-items:center;padding:32px 20px;background:#14130F;' +
    'background-image:radial-gradient(1200px 600px at 50% -10%,rgba(201,164,92,.16),transparent 60%),radial-gradient(800px 500px at 100% 110%,rgba(201,164,92,.08),transparent 60%);' +
    'color:#F3EEE4;font:400 16px/1.55 Geist,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;text-align:center}' +
    '#nl-vencida *{box-sizing:border-box}#nl-vencida .dv{width:100%;max-width:440px;animation:dv-in .7s cubic-bezier(.2,.7,.2,1) both}@keyframes dv-in{from{opacity:0;transform:translateY(10px)}}' +
    '#nl-vencida .dv-marca{display:inline-flex;align-items:center;gap:10px;font:600 17px/1 "Bricolage Grotesque",Geist,system-ui,sans-serif;margin:0 0 44px}' +
    '#nl-vencida .dv-n{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#F3EEE4;color:#14130F;font-size:18px;line-height:1;padding-bottom:3px}' +
    '#nl-vencida .dv-et{margin:0 0 14px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#C9A45C}' +
    '#nl-vencida h1{margin:0 0 16px;font:600 clamp(30px,8vw,40px)/1.08 "Bricolage Grotesque",Geist,system-ui,sans-serif;letter-spacing:-.025em;color:#F3EEE4}' +
    '#nl-vencida .dv-tx{margin:0 auto 32px;max-width:36ch;color:rgba(243,238,228,.72)}#nl-vencida .dv-tx b{color:#F3EEE4;font-weight:500}' +
    '#nl-vencida .dv-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 26px;border-radius:99px;background:#F3EEE4;color:#14130F;text-decoration:none;font-weight:500;box-shadow:0 10px 30px -12px rgba(201,164,92,.55)}' +
    '#nl-vencida .dv-btn svg{color:#1FAF5A}#nl-vencida .dv-pie{margin:56px 0 0;font-size:13px;color:rgba(243,238,228,.42)}#nl-vencida .dv-pie a{color:inherit}';
  function tapar() {
    if (document.getElementById('nl-vencida')) return;
    var e = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var wa = 'https://wa.me/5491132991636?text=' + encodeURIComponent('Hola! Quiero volver a ver la demo' + (nombre ? ' de ' + nombre : '') + '.');
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600&family=Geist:wght@400;500&display=swap'; document.head.appendChild(f);
    var d = document.createElement('div'); d.id = 'nl-vencida'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = '<main class="dv"><div class="dv-marca"><span class="dv-n">n</span>nodelico</div><p class="dv-et">Vista previa privada</p><h1>Esta demo venció</h1>' +
      '<p class="dv-tx">' + (nombre ? 'La vista previa de <b>' + e(nombre) + '</b> estuvo disponible por tiempo limitado.' : 'Esta vista previa estuvo disponible por tiempo limitado.') + ' Escribinos y te la volvemos a activar en el momento.</p>' +
      '<a class="dv-btn" href="' + e(wa) + '" target="_blank" rel="noopener"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.2-.2-.5-.3Z"/></svg>Escribinos por WhatsApp</a>' +
      '<p class="dv-pie">Nodelico · empleados digitales para tu negocio · <a href="https://nodelico.com/">nodelico.com</a></p></main>';
    var poner = function () { document.body.appendChild(d); document.documentElement.style.overflow = 'hidden'; document.title = 'Demo vencida · Nodelico'; };
    if (document.body) poner(); else document.addEventListener('DOMContentLoaded', poner);
  }
  function destapar() { var d = document.getElementById('nl-vencida'); if (d) { d.remove(); document.documentElement.style.overflow = ''; } }
  // Lo último que dijo el servidor en este equipo (para no mostrar la página ni un instante si ya venció).
  var k = 'nl_vence:' + carpeta, guardada = null;
  try { guardada = sessionStorage.getItem(k); } catch (x) {}
  if (vencida(guardada !== null ? guardada : local)) tapar();
  fetch(API, { method: 'POST', body: JSON.stringify({ accion: 'demo_info', slug: 'm:' + carpeta }) })
    .then(function (r) { return r.json(); })
    .then(function (o) {
      if (!o || !o.ok) return;
      var v = o.demo ? o.vence : ''; // el servidor manda: sin fecha allá = no vence (se renovó "sin vencimiento")
      try { sessionStorage.setItem(k, v || ''); } catch (x) {}
      if (vencida(v)) tapar(); else destapar();
    }).catch(function () {});
})();
