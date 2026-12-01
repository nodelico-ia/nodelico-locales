// Nodelico · WiFi del local en la página pública (1/12/2026)
// La carta o lista de precios en PDF ya no va como botón en la página: la página ya muestra la carta,
// y el PDF queda para que el bot lo mande por WhatsApp (?ml=carta_pdf sigue andando).
// En su lugar, si el local cargó su WiFi en Configuración (wifi_red y wifi_clave), aparece
// "Conectarse al WiFi": un toque copia la clave y muestra la red. Ningún navegador deja que una
// página conecte el celular a una red sola; para eso está el QR de WiFi impreso (wfQrTexto_).
// Lo llama lpBoton_ (MiLocal_Ideas.gs) desde doGet.

const WF_CACHE_SEG = 600;

function wfDatos_(slug) {
  const cache = CacheService.getScriptCache(), k = 'wifi_' + slug, c = cache.get(k);
  if (c) return JSON.parse(c);
  let d = {};
  try {
    const TU = tuLocales_()[slug], L = TU ? null : mlLocal_(slug), id = TU ? TU.sheet : (L && L.sheet);
    if (id) {
      const cfg = botCfg_(SpreadsheetApp.openById(id));
      const red = String(cfg.wifi_red || '').trim(), clave = String(cfg.wifi_clave || '').trim();
      if (red) d = { red: red, clave: clave };
    }
  } catch (e) { console.log(e); }
  cache.put(k, JSON.stringify(d), WF_CACHE_SEG);
  return d;
}

// Texto del QR de WiFi estándar (lo leen la cámara de iPhone y Android y conectan con un toque).
function wfQrTexto_(red, clave) {
  const e = s => String(s).replace(/([\\;,:"])/g, '\\$1');
  return 'WIFI:T:' + (clave ? 'WPA' : 'nopass') + ';S:' + e(red) + ';' + (clave ? 'P:' + e(clave) + ';' : '') + ';';
}

function wfBoton_(html, q) {
  try {
    const slug = String(q.l || '').toLowerCase().trim();
    if (!slug || typeof html !== 'string' || html.indexOf('</body>') < 0 || html.indexOf('id="nl-wifi-row"') >= 0) return html;
    if (Object.keys(q).some(k => ['l', 'f', 'a'].indexOf(k) < 0)) return html; // solo la página principal
    const w = wfDatos_(slug);
    if (!w.red) return html;
    const icono = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14 0"/><path d="M1.5 9a16 16 0 0 1 21 0"/><path d="M8.5 16.1a6 6 0 0 1 7 0"/><path d="M12 20h.01"/></svg>';
    const css = '<style>#nl-wifi{position:fixed;inset:0;z-index:99;display:none;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.45)}' +
      '#nl-wifi.on{display:flex}#nl-wifi .h{background:#fff;color:#1d1d1f;width:100%;max-width:480px;border-radius:20px 20px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));font:15px/1.45 system-ui,-apple-system,sans-serif}' +
      '#nl-wifi h3{margin:0 0 14px;font-size:18px}#nl-wifi .d{background:#f4f4f2;border-radius:12px;padding:12px 14px;margin-bottom:10px}#nl-wifi .d small{display:block;color:#777;font-size:12px}' +
      '#nl-wifi .d b{font-size:17px;word-break:break-all}#nl-wifi p{margin:12px 0;color:#555;font-size:14px}#nl-wifi button{width:100%;border:0;border-radius:12px;padding:13px;font:600 15px system-ui,sans-serif;cursor:pointer}' +
      '#nl-wifi .ok{background:#1d1d1f;color:#fff;margin-bottom:8px}#nl-wifi .x{background:#f4f4f2;color:#1d1d1f}</style>';
    const js = '<script>(function(){var W=' + JSON.stringify(w) + ',I=' + JSON.stringify(icono) + ';' +
      'function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
      'function copiar(t){try{if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t)}catch(e){}var x=document.createElement("textarea");x.value=t;x.setAttribute("readonly","");x.style.position="fixed";x.style.opacity="0";document.body.appendChild(x);x.select();try{document.execCommand("copy")}catch(e){}x.remove();return Promise.resolve()}' +
      'function abrir(ev){ev.preventDefault();var m=document.getElementById("nl-wifi");' +
      'if(!m){m=document.createElement("div");m.id="nl-wifi";m.setAttribute("role","dialog");m.setAttribute("aria-label","WiFi");' +
      'm.innerHTML=\'<div class="h"><h3>WiFi del local</h3><div class="d"><small>Red</small><b>\'+esc(W.red)+\'</b></div>\'+(W.clave?\'<div class="d"><small>Clave</small><b>\'+esc(W.clave)+\'</b></div><p id="nl-wifi-p">Copiamos la clave. Abrí Ajustes › WiFi, elegí <b>\'+esc(W.red)+\'</b> y pegala.</p><button class="ok" id="nl-wifi-c">Copiar la clave otra vez</button>\':\'<p>Es una red abierta: abrí Ajustes › WiFi y elegí <b>\'+esc(W.red)+\'</b>.</p>\')+\'<button class="x" id="nl-wifi-x">Listo</button></div>\';' +
      'document.body.appendChild(m);m.onclick=function(e){if(e.target===m)m.classList.remove("on")};document.getElementById("nl-wifi-x").onclick=function(){m.classList.remove("on")};' +
      'var c=document.getElementById("nl-wifi-c");if(c)c.onclick=function(){copiar(W.clave);c.textContent="Copiada"}}' +
      'if(W.clave)copiar(W.clave);m.classList.add("on")}' +
      'function poner(){if(document.getElementById("nl-wifi-row"))return;var r=[].slice.call(document.querySelectorAll(".panel > .row"));if(!r.length)return;' +
      'var ref=r.filter(function(x){return /carta|men[uú]|servicios|precios|canchas/i.test(x.textContent)})[0]||r[0];' +
      'var a=document.createElement("a");a.id="nl-wifi-row";a.className="row";a.href="#";a.onclick=abrir;' +
      'a.innerHTML=\'<span class="ic">\'+I+\'</span><span class="rt"><b>Conectarse al WiFi</b><small>\'+(W.clave?"Tocá y copiamos la clave":"Red abierta")+\'</small></span><span class="go">›</span>\';' +
      'ref.parentNode.insertBefore(a,ref.nextSibling)}' +
      'poner();new MutationObserver(poner).observe(document.body,{childList:true,subtree:true})})();<\/script>';
    return html.replace(/<\/body>(?![\s\S]*<\/body>)/, css + js + '</body>');
  } catch (e) { return html; }
}

// Datos de prueba: WiFi ficticio en los locales de demo con página de carta o servicios.
function wifiDemos() {
  [['pizzeria-ficticia', 'Pizzeria_Ficticia', 'muzza2026'], ['la-esquina', 'LaEsquina_Clientes', 'esquina1234'],
   ['estudio-bruma', 'Bruma_Invitados', 'bruma2026'], ['salvia-estetica', 'Salvia_Clientas', 'salvia2026']].forEach(x => {
    const TU = tuLocales_()[x[0]], L = TU ? null : botLocales_().find(l => l.slug === x[0]), id = TU ? TU.sheet : (L && L.sheet);
    if (!id) return console.log('sin planilla: ' + x[0]);
    const ss = SpreadsheetApp.openById(id);
    nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'wifi_red', Valor: x[1] }, true);
    nlActualizar_(ss, 'Configuración', 'Clave', { Clave: 'wifi_clave', Valor: x[2] }, true);
    CacheService.getScriptCache().remove('wifi_' + x[0]);
    console.log('WiFi cargado: ' + x[0]);
  });
}
