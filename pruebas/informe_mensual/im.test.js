// Pruebas de Informe_Mensual.gs con datos ficticios (dos meses). Uso: node pruebas/informe_mensual/im.test.js [carpeta de salida para el HTML]
// GS=/carpeta/con/los/.gs para probar otra copia (por defecto apps-script/_vivo + los .gs nuevos de apps-script/).
const { crear, libro, fmt } = require('../caja/mock');
const assert = require('assert'), fs = require('fs'), path = require('path');
const VIVO = process.env.GS || path.join(__dirname, '../../apps-script/_vivo'), NUEVO = path.join(__dirname, '../../apps-script');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const ahora = new Date(), mesDe = d => fmt(d, 'X', 'yyyy-MM');
const mesPas = mesDe(new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 0, 15)));
const [Y, M] = mesPas.split('-').map(Number);
const dia = (mesAtras, d, h) => { const x = new Date(Date.UTC(Y, M - 1 - mesAtras, d, 12)); return fmt(x, 'UTC', 'dd/MM/yyyy') + (h != null ? ' ' + ('0' + h).slice(-2) + ':00' : ''); };
let semilla = 7; const azar = n => { semilla = (semilla * 9301 + 49297) % 233280; return Math.floor(semilla / 233280 * n); };
const dias = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];

// Estudio de uñas ficticio: 58 turnos el mes pasado, 47 el anterior
const servicios = [['Kapping gel', 14000], ['Semipermanente manos', 11000], ['Esculpidas', 19000], ['Pedicura spa', 13000], ['Retiro + esmaltado', 8000]];
const turnos = [], nombres = ['Lucía Ferrante', 'Abril Sosa Paz', 'Malena Iturbe', 'Ceci Lorusso', 'Juana Pradere', 'Vera Albisu', 'Noe Garmendia', 'Pili Strasser'];
let id = 1;
[[0, 58], [1, 47]].forEach(([atras, n]) => { for (let i = 0; i < n; i++) {
  const s = servicios[Math.min(azar(7), 4)], d = 1 + azar(27), h = 10 + azar(9), est = i % 9 === 0 ? 'No vino' : i % 13 === 0 ? 'Cancelado' : 'Llegó';
  turnos.push(['C2', 'T-' + id++, dia(atras, d), ('0' + h).slice(-2) + ':00', '60', s[0], i % 3 ? 'Ludmila' : 'Rocío', nombres[azar(8)], '54911' + (30000000 + azar(atras ? 40 : 60)), String(s[1]), est, i % 2 ? 'WhatsApp' : 'Página', '']);
} });
const act = []; for (let i = 0; i < 74; i++) { const h = i % 5 === 0 ? 23 : 11 + (i % 8); act.push([dia(0, 1 + (i % 27), h), '', '', '', i % 6 ? 'WhatsApp' : 'Instagram', String(2 + (i % 5)), i % 11 === 0 ? 'Pasó a una persona' : 'El bot', 'k' + i]); }
for (let i = 0; i < 51; i++) act.push([dia(1, 1 + (i % 27), 12), '', '', '', 'WhatsApp', '3', 'El bot', 'kA' + i]);
const clave = t => { const m = t.match(/(\d+)\/(\d+)\/(\d+) (\d+)/); return m[3] + m[2] + m[1] + ('0' + m[4]).slice(-2); };
act.sort((a, b) => clave(a[0]) < clave(b[0]) ? -1 : 1);
const TUR = libro('T1', {
  'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','Ciruela Estudio de Uñas',''],['codigo_panel','','DUENO12345',''],['email_resumen','','duena@ejemplo.com','']]),
  Turnos: H('T', ['Comercio_ID','ID','Fecha','Hora','Duración (min)','Servicio','Profesional','Nombre','WhatsApp','Precio','Estado','Origen','Notas'], turnos),
  Bot_Actividad: H('B', ['Inicio','Último mensaje','Cliente','Contacto','Canal','Mensajes','Atendió','Clave'], act),
  Opiniones: H('O', ['ID','Fecha y hora','Estrellas','Comentario','Profesional','WhatsApp','Estado'], [
    ['O1', dia(0, 4, 18), '5', 'Ludmila es una genia, el kapping me duró casi un mes entero y sacar turno por WhatsApp fue facilísimo.', '', '', 'Vista'],
    ['O2', dia(0, 9, 12), '5', 'Impecable todo.', '', '', 'Vista'], ['O3', dia(0, 15, 17), '4', 'Muy lindo lugar', '', '', 'Nueva'], ['O4', dia(1, 15, 17), '4', 'Bien', '', '', 'Vista']]),
  Clientes: H('Cl', ['WhatsApp','Nombre'], [])
});
// Cantina ficticia: pedidos y reservas
const platos = ['Milanesa a caballo', 'Ñoquis de papa', 'Flan con dulce de leche', 'Vermú de la casa', 'Provoleta'];
const ped = [], res = [];
[[0, 96], [1, 81]].forEach(([atras, n]) => { for (let i = 0; i < n; i++) {
  const a = platos[azar(5)], b = platos[azar(5)], tot = 9000 + azar(25) * 1000, d = 1 + azar(27);
  ped.push(['C1', 'P-' + id++, dia(atras, d, 12 + (i % 2 ? 9 : 1)), 'Cliente', '54911' + (40000000 + azar(atras ? 50 : 80)), '2 x ' + a + '\n1 x ' + b, String(tot), i % 3 ? 'Delivery' : 'Retiro', '', 'Efectivo', i % 17 ? 'Entregado' : 'Cancelado', '', i % 2 ? 'WhatsApp' : 'Página']);
} });
for (let i = 0; i < 31; i++) res.push(['C1', 'R-' + i, dia(0, 1 + azar(27)), '21:00', 'Mesa', '54911' + (50000000 + i), String(2 + azar(5)), '', '', i % 6 ? 'Llegó' : 'No vino', '', 'WhatsApp', '']);
const RES = libro('R1', {
  'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','Cantina Tano Bruno',''],['codigo_salon','','SALON123',''],['email_resumen','','tano@ejemplo.com','']]),
  Pedidos: H('P', ['Comercio_ID','ID','Fecha y hora','Nombre','WhatsApp','Pedido','Total','Entrega','Dirección','Pago','Estado','Notas','Origen'], ped),
  Reservas: H('R', ['Comercio_ID','ID','Fecha','Hora','Nombre','WhatsApp','Personas','Sector','Ocasión','Estado','Recordatorio','Origen','Notas'], res),
  Opiniones: H('O', ['ID','Fecha y hora','Estrellas','Comentario','Mesa','WhatsApp','Estado'], [['O1', dia(0, 3, 22), '2', 'Tardó mucho', '', '', 'Nueva'], ['O2', dia(0, 5, 22), '3', 'Frío', '', '', 'Nueva']])
});
const SIN = libro('A1', { 'Configuración': H('C', ['Clave','Qué es','Valor','Ayuda'], [['nombre_local','','Alquileres X','']]), Contratos: H('C', ['ID'], []) });
const LOC = libro('LOC', { Locales: H('L', ['Slug','Planilla','Rubro','Activo','Comercio_ID'], [['ciruela','T1','Turnos','Sí','C2'], ['tano-bruno','R1','Restaurante','Sí','C1'], ['alq','A1','Alquileres','Sí','C3']]) });
const props = { LOCALES_ID: 'LOC', ADMIN_CLAVE: 'adm' };
const archivos = ['Pagina_Local.gs','Turnos_Local.gs','Bot.gs','Controles_Bot.gs'].map(f => path.join(fs.existsSync(path.join(NUEVO, f)) && f === 'Controles_Bot.gs' ? NUEVO : VIVO, f)).concat([path.join(NUEVO, 'Informe_Mensual.gs')]);
const ctx = crear(archivos, { T1: TUR, R1: RES, A1: SIN, LOC }, props);
let mails = []; ctx.MailApp.sendEmail = m => mails.push(m);
ctx.Session = { getEffectiveUser: () => ({ getEmail: () => 'nodelico@ejemplo.com' }) };
ctx.Utilities.newBlob = (h) => ({ getAs: () => ({ setName: n => ({ nombre: n, html: h }) }) });
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const I = ctx.imInforme_(TUR, 'ciruela', mesPas);
ok(I && I.rubro === 'turnos' && I.R.turnos.total > 40, 'turnos del mes ' + (I && I.R.turnos.total));
ok(I.top.length === 5 && I.top[0].n >= I.top[1].n, 'top servicios');
ok(I.R.bot.conversaciones === 74 && I.noche > 0, 'bot y noche ' + I.R.bot.conversaciones + ' ' + I.noche);
ok(I.opiniones.total === 3 && /kapping/i.test(I.opiniones.cita), 'opiniones y cita');
ok(I.destacados.length >= 2, 'destacados ' + JSON.stringify(I.destacados));
ok(I.sugerencia && /seña/i.test(I.sugerencia.t), 'sugerencia seña por ausencias ' + JSON.stringify(I.sugerencia));
const K = ctx.imKpis_(I); ok(K.length === 4 && K[0].c && K[2].c, 'kpis con comparación');
const J = ctx.imInforme_(RES, 'tano-bruno', mesPas);
ok(J.rubro === 'restaurante' && J.top[0] && platos.indexOf(J.top[0].k) >= 0, 'platos ' + JSON.stringify(J.top));
ok(/opiniones bajas|reservas/i.test(J.sugerencia.t), 'sugerencia resto ' + J.sugerencia.t);
ok(ctx.imInforme_(SIN, 'alq', mesPas) === null, 'rubro sin informe');
ok(ctx.imPlatos_('2 x Milanesa napolitana ($12.000)\n1 x Flan').map(p => p.k + p.n).join() === 'Milanesa napolitana2,Flan1', 'parseo platos');
// Envío: modo prueba = un solo mail a Nodelico
let log = ctx.imReportesDelMes_(mesPas);
ok(mails.length === 1 && mails[0].to === 'nodelico@ejemplo.com' && /PRUEBA/.test(mails[0].subject), 'modo prueba junta todo');
// Modo real = un mail por local con PDF; respeta informe_mensual = No
props.INFORME_MODO = 'real'; mails = [];
RES._h['Configuración'].v.push(['informe_mensual', '', 'No', '']);
log = ctx.imReportesDelMes_(mesPas);
ok(mails.length === 1 && mails[0].to === 'duena@ejemplo.com' && mails[0].attachments.length === 1 && /\.pdf$/.test(mails[0].attachments[0].nombre), 'real: mail con PDF ' + JSON.stringify(log));
ok(log.some(l => /tano-bruno: informe apagado/.test(l)), 'informe apagado por local');
// El activador viejo usa el informe nuevo
mails = []; ctx.cbReportesDelMes(); ok(mails.length === 1, 'cbReportesDelMes → informe nuevo');
// Panel admin
ctx.alAdmin_ = k => { if (k !== 'adm') throw new Error('Clave de administrador incorrecta'); };
const A = ctx.EX_ACCIONES ? ctx.EX_ACCIONES.ad_informe({ k: 'adm', slug: 'ciruela', mes: mesPas }) : ctx.imAdmin_({ k: 'adm', slug: 'ciruela', mes: mesPas });
ok(A.ok && /Ciruela/.test(A.html) && /\*Turnos\*|Turnos: \*/.test(A.whatsapp), 'admin ve informe');
ok(!/undefined|NaN/.test(A.html + ctx.imHtml_(J, {})), 'sin undefined/NaN en el HTML');
console.log(n + ' pruebas OK');
const out = process.argv[2];
if (out) { fs.mkdirSync(out, { recursive: true });
  const pag = h => '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0">' + h + '</body>';
  fs.writeFileSync(path.join(out, 'turnos.html'), pag(ctx.imHtml_(I, {})));
  fs.writeFileSync(path.join(out, 'resto.html'), pag(ctx.imHtml_(J, {})));
  fs.writeFileSync(path.join(out, 'turnos_pdf.html'), pag(ctx.imHtml_(I, { pdf: true })));
  fs.writeFileSync(path.join(out, 'whatsapp.txt'), ctx.imWhatsapp_(I) + '\n\n---\n\n' + ctx.imWhatsapp_(J));
}
