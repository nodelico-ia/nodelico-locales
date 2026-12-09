// Auditoría de contraste (WCAG AA) de alta, kit, invitar y admin, en modo claro y oscuro y con colores de varios rubros.
// Muestra todas las secciones ocultas y mide cada texto contra su fondo real. Correr: node pruebas/contraste/contraste.js
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.env.OUT || '/tmp/contraste'; fs.mkdirSync(out, { recursive: true });
const raiz = path.resolve(__dirname, '../..'), f = p => 'file://' + path.join(raiz, p);
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const KIT = b64({ n: 'Susana Ficticia', r: 'turnos', t: 'Peluquería', p: 'https://susana.nodelico.com/', c: 'https://local.nodelico.com/panel.html?l=susana&k=X', m: 'https://local.nodelico.com/panel.html?l=susana&m=1', s: 'https://script.google.com/x', e: 'a@ejemplo.com' });
const L = o => Object.assign({ rubro: 'Turnos', tipo: 'Peluquería', alta: '02/12/2026', origen: 'Formulario', demo: false, activo: true, responsable: 'Ana Prueba', email: 'a@ejemplo.com', wa: '1100000000', bot: true, bot_numero: 'real', instagram: false, plan: 'n2', servicios: ['bot'], abono: 160000, notas: 'Nota', cobro: '' }, o);
const CAT = { planes: [['pagina', 'Plan Página', 45000, ['facturacion']], ['n1', 'Nivel 1 · Recepcionista IA', 125000, ['bot']], ['n2', 'Nivel 2 · Agendador y CRM', 160000, ['bot', 'asistente']]], servicios: [{ k: 'bot', n: 'Bot de WhatsApp', d: 'Mensajes' }, { k: 'asistente', n: 'Asistente', d: 'Cargar rápido' }, { k: 'facturacion', n: 'Facturación', d: 'ARCA' }] };
const LOCS = [L({ slug: 'a', nombre: 'Pizzería Ficticia', rubro: 'Restaurante', tipo: 'Pizzería' }), L({ slug: 'b', nombre: 'Pelu Ficticia', activo: false, bot: false, plan: '' }), L({ slug: 'c', nombre: 'Demo (demo)', demo: true })];
async function api(r) {
  const q = JSON.parse(r.request().postData() || '{}'); let o = { ok: true };
  if (q.accion === 'ad_lista') o = { ok: true, catalogo: CAT, pub: 'https://local.nodelico.com/', locales: LOCS, resumen: { clientes: 2, activos: 1, pausados: 1, demos: 1, sin_plan: 1, abono: 160000, bot_real: 1, invitaciones_sin_usar: 1, por_plan: { n2: 1 } } };
  else if (q.accion === 'ad_detalle') o = { ok: true, pagina: 'https://x.nodelico.com/', panel: 'https://local.nodelico.com/panel.html?l=x&k=K', planilla: 'https://docs.google.com/x', carpeta: 'https://drive.google.com/x', plan: 'n2', servicios: ['bot'] };
  else o = { ok: true, catalogo: CAT, link: 'https://local.nodelico.com/alta.html?i=abc', codigo: 'abc' };
  await r.fulfill({ contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
}
const PAGINAS = [
  ['alta', 'alta.html'], ...['restaurante', 'bar', 'cafeteria', 'pizzeria', 'heladeria', 'vinoteca', 'opiniones', 'peluqueria', 'estetica', 'unas', 'spa', 'barberia', 'canchas', 'clases', 'masajes', 'lavadero', 'alquileres'].map(r => ['alta-' + r, 'alta.html?r=' + r]),
  ['kit', 'kit.html#' + KIT], ['kit-vacio', 'kit.html'], ['invitar', 'invitar.html?k=ADMIN'], ['admin', 'admin.html?k=ADMIN'], ['admin-entrar', 'admin.html'], ['generar-demo', 'generar-demo.html?k=ADMIN']
];
function medir() {
  const P = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] == null ? 1 : v[3]]; };
  const mezcla = (a, b) => { const t = a[3]; return [a[0] * t + b[0] * (1 - t), a[1] * t + b[1] * (1 - t), a[2] * t + b[2] * (1 - t), 1]; };
  const lum = c => { const k = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * k[0] + .7152 * k[1] + .0722 * k[2]; };
  const fondo = el => {
    const capas = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none') return null;
      const c = P(s.backgroundColor); if (c && c[3] > 0) { capas.push(c); if (c[3] >= 1) break; }
    }
    let r = [255, 255, 255, 1]; for (let i = capas.length - 1; i >= 0; i--) r = mezcla(capas[i], r); return r;
  };
  const malos = [], vistos = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    if (!n.textContent.trim()) continue; const el = n.parentElement; if (vistos.has(el)) continue; vistos.add(el);
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || !r.height || s.visibility === 'hidden' || +s.opacity === 0 || el.closest('[hidden],script,style,option')) continue;
    if (el.closest('.btn[disabled],button[disabled]')) continue; // deshabilitados: WCAG los exime
    const bg = fondo(el); if (!bg) continue;
    const c = mezcla(P(s.color), bg), a = lum(c), b = lum(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const px = parseFloat(s.fontSize), grande = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (grande ? 3 : 4.5)) malos.push({ t: n.textContent.trim().slice(0, 50), ratio: +ratio.toFixed(2), sel: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : ''), color: s.color, bg: 'rgb(' + bg.slice(0, 3).map(Math.round) + ')' });
  }
  return malos;
}
(async () => {
  const b = await chromium.launch(); let total = 0;
  for (const esquema of ['light', 'dark']) for (const [nom, url] of PAGINAS) {
    const pg = await b.newPage({ viewport: { width: 620, height: 900 }, colorScheme: esquema });
    pg.on('dialog', d => d.dismiss());
    await pg.route('https://script.google.com/**', api); await pg.route('https://fonts.**', r => r.abort()); await pg.route('https://cdnjs.**', r => r.abort());
    await pg.goto(f(url)); await pg.waitForTimeout(400);
    if (nom === 'admin') { await pg.waitForSelector('.loc').catch(() => {}); for (const g of await pg.$$('.gestionar')) await g.click().catch(() => {}); await pg.waitForTimeout(300); }
    if (nom === 'invitar') { const p = await pg.$('.planes button'); if (p) await p.click().catch(() => {}); }
    if (nom.startsWith('alta')) await pg.evaluate(() => { document.querySelectorAll('section.paso,#tarjetaMesas,#bloqueEstilo,.sub,#campoMesas,#bloqueClases,#bloqueProfes,#campoTipo,#otroRubroCaja').forEach(e => { e.hidden = false; }); const o = document.querySelector('.opcion'); if (o) o.classList.add('on'); });
    if (nom.startsWith('kit') || nom === 'invitar') await pg.evaluate(() => document.querySelectorAll('[hidden]:not(input)').forEach(e => { if (!/^(error|sinClave)$/.test(e.id)) e.hidden = false; }));
    const m = await pg.evaluate(medir); total += m.length;
    console.log((m.length ? 'MAL ' : 'OK  ') + esquema + ' ' + nom);
    m.forEach(x => console.log('     ' + x.ratio + '  ' + x.sel + '  "' + x.t + '"  ' + x.color + ' sobre ' + x.bg));
    await pg.screenshot({ path: out + '/' + esquema + '-' + nom + '.png', fullPage: true });
    await pg.close();
  }
  await b.close();
  console.log(total ? total + ' textos con poco contraste' : 'Todo se lee bien (WCAG AA)'); process.exitCode = total ? 1 : 0;
})();
