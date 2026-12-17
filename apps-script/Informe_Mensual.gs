// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Informe mensual para cada local (17/12/2026)
// El día 1 a las 9 h cada dueño recibe por mail el informe del mes anterior: números grandes con la
// comparación contra el mes anterior, lo que más salió, cuándo lo buscan, el trabajo del bot,
// opiniones y una sugerencia concreta para el mes que viene. Va con el mismo informe en PDF adjunto.
// - Solo datos reales de la planilla del local y de Bot_Actividad (usa cbReporte_ de Controles_Bot.gs).
// - Envío a clientes solo con la Script Property INFORME_MODO = real. Si no, UN mail con todos los
//   informes a la cuenta de Nodelico (modo prueba). Un local se puede sacar con informe_mensual = No
//   en su Configuración. El mail va a email_resumen (o email del dueño).
// - Panel de administrador: acción ad_informe (ver el informe de un local, texto para WhatsApp y
//   mandarse una prueba).
// Ganchos (con typeof): Controles_Bot.gs cbReportesDelMes → imReportesDelMes_, y reporte_mail → imMandar_.
// ════════════════════════════════════════════════════════════════════════════

var IM_DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var IM_MIN_POR_CHARLA = 4; // minutos que le lleva a una persona contestar una conversación (estimado, se aclara en el informe)
var IM_C = { tinta: '#202327', suave: '#5F6368', linea: '#E7E3DC', fondo: '#F6F3EE', papel: '#FFFFFF', verde: '#16A05A', verdeOsc: '#0F7A43', rojo: '#B4442F', crema: '#FBF9F5' };

// ── Utilidades ──
function imPlata_(n) { return '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function imNum_(n) { return String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function imFecha_(txt) { // 'dd/MM/yyyy [HH:mm]' → { dia: 0-6, hora: 0-23 } o null
  var m = String(txt || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/); if (!m) return null;
  return { dia: new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])).getUTCDay(), hora: m[4] === undefined ? -1 : +m[4] };
}
function imTel_(v) { var d = String(v || '').replace(/\D/g, ''); return d.length >= 8 ? d.slice(-10) : ''; }
function imTop_(cuenta, n) { return Object.keys(cuenta).map(function (k) { return { k: k, n: cuenta[k] }; }).sort(function (a, b) { return b.n - a.n || (a.k < b.k ? -1 : 1); }).slice(0, n || 3); }
function imSumar_(o, k, n) { if (k) o[k] = (o[k] || 0) + (n || 1); }
function imCambio_(ahora, antes) { // → { txt:'+18%', sube:true } o null si no se puede comparar
  if (!(antes > 0)) return null;
  var p = Math.round((ahora - antes) / antes * 100);
  return { p: p, txt: (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%', sube: p > 0, igual: p === 0 };
}
function imFranja_(h) { return h < 0 ? '' : ('0' + h).slice(-2) + ' a ' + ('0' + ((h + 1) % 24)).slice(-2) + ' h'; }
function imCfg_(ss) { try { return botCfg_(ss); } catch (e) { return {}; } }
function imTipo_(ss) { return ss.getSheetByName('Turnos') ? 'turnos' : (ss.getSheetByName('Pedidos') || ss.getSheetByName('Reservas')) ? 'restaurante' : ''; }

// Platos de un pedido: "2 x Milanesa napolitana\n1 x Flan" (también separados por coma o ·)
function imPlatos_(txt) {
  var out = [];
  String(txt || '').split(/\n|,(?![^(]*\))|·|;/).forEach(function (p) {
    p = p.trim(); if (!p) return;
    var m = p.match(/^(\d+)\s*[x×]\s*(.+)$/i), n = m ? +m[1] : 1, nom = (m ? m[2] : p).replace(/\s*[-–(].*$/, '').replace(/\$\s*[\d.]+/g, '').trim();
    if (nom && nom.length <= 60) out.push({ k: nom.charAt(0).toUpperCase() + nom.slice(1), n: n });
  });
  return out;
}

// ── Datos del informe ──
function imInforme_(ss, slug, mes) {
  var tipo = imTipo_(ss); if (!tipo) return null;
  // el rubro sale de las pestañas de la planilla (canchas y lavaderos usan Turnos; cafés, bares, etc. Pedidos)
  var R = cbReporte_(ss, slug, mes, tipo), A = cbReporte_(ss, slug, cbMesAntes_(R.mes), tipo), cfg = imCfg_(ss);
  var I = { ok: true, slug: slug, local: R.local, mes: R.mes, mes_txt: R.mes_txt, mes_antes_txt: cbMesNombre_(cbMesAntes_(R.mes)), en_curso: R.en_curso,
    rubro: tipo, R: R, A: A, top: [], top_titulo: '', dia: '', franja: '', clientes: 0, nuevos: 0, ticket: 0, ticket_antes: 0 };
  var mesDe = function (v) { return cbMes_(v); }, antes = cbMesAntes_(R.mes);
  var dias = {}, horas = {}, top = {}, tels = {}, viejos = {}, ingresoA = 0, nA = 0;
  if (tipo === 'turnos') {
    var T = nlLeer_(ss, 'Turnos').filter(function (r) { return r.ID; });
    T.forEach(function (r) {
      var m = mesDe(r.Fecha), tel = imTel_(r.WhatsApp), vivo = !/cancel/i.test(String(r.Estado || ''));
      if (m && m < R.mes && tel) viejos[tel] = 1;
      if (m === antes && /lleg|atendid/i.test(String(r.Estado || ''))) { ingresoA += cbNum_(r.Cobrado || r.Precio); nA++; }
      if (m !== R.mes || !vivo) return;
      var f = imFecha_(r.Fecha + ' ' + (r.Hora || '')); if (f) { imSumar_(dias, f.dia); if (f.hora >= 0) imSumar_(horas, f.hora); }
      imSumar_(top, String(r.Servicio || '').trim());
      if (tel) tels[tel] = 1;
    });
    I.top_titulo = 'Los servicios más pedidos';
    I.ticket = R.turnos && R.turnos.vinieron ? R.turnos.facturado / R.turnos.vinieron : 0;
    if (R.turnos) { var pr = {}; T.forEach(function (r) { if (mesDe(r.Fecha) === R.mes && !/cancel/i.test(String(r.Estado || '')) && r.Profesional) imSumar_(pr, r.Profesional); }); I.profesionales = imTop_(pr, 5); }
  } else {
    var P = nlLeer_(ss, 'Pedidos').filter(function (r) { return r.ID; });
    P.forEach(function (r) {
      var m = mesDe(r['Fecha y hora']), tel = imTel_(r.WhatsApp), vivo = r.Estado !== 'Cancelado';
      if (m && m < R.mes && tel) viejos[tel] = 1;
      if (m === antes && vivo) { ingresoA += cbNum_(r.Total); nA++; }
      if (m !== R.mes || !vivo) return;
      var f = imFecha_(r['Fecha y hora']); if (f) { imSumar_(dias, f.dia); if (f.hora >= 0) imSumar_(horas, f.hora); }
      imPlatos_(r.Pedido).forEach(function (p) { imSumar_(top, p.k, p.n); });
      if (tel) tels[tel] = 1;
    });
    nlLeer_(ss, 'Reservas').forEach(function (r) {
      var m = mesDe(r.Fecha), tel = imTel_(r.WhatsApp);
      if (m && m < R.mes && tel) viejos[tel] = 1;
      if (m === R.mes && r.Estado !== 'Cancelada') { if (tel) tels[tel] = 1; var f = imFecha_(r.Fecha + ' ' + (r.Hora || '')); if (f) imSumar_(dias, f.dia); }
    });
    I.top_titulo = 'Lo que más se pidió';
    I.ticket = R.pedidos && R.pedidos.total ? R.pedidos.vendido / R.pedidos.total : 0;
  }
  I.ticket_antes = nA ? ingresoA / nA : 0;
  I.top = imTop_(top, 5);
  var d = imTop_(dias, 1)[0], h = imTop_(horas, 1)[0];
  I.dia = d && d.n > 1 ? IM_DIAS[+d.k] : ''; I.franja = h && h.n > 1 ? imFranja_(+h.k) : '';
  I.clientes = Object.keys(tels).length; I.nuevos = Object.keys(tels).filter(function (t) { return !viejos[t]; }).length;
  // Bot: conversaciones de noche (21 a 9 h) y tiempo que se ahorró el local
  var sh = ss.getSheetByName(CB_HOJA), noche = 0;
  if (sh && sh.getLastRow() >= 4) sh.getRange(4, 1, sh.getLastRow() - 3, 1).getDisplayValues().forEach(function (f) {
    if (cbMes_(f[0]) !== R.mes) return; var x = imFecha_(f[0]); if (x && (x.hora >= 21 || x.hora < 9)) noche++;
  });
  I.noche = noche; I.horas_ahorradas = Math.round(R.bot.atendidas * IM_MIN_POR_CHARLA / 60 * 10) / 10;
  // Opiniones del mes
  var op = nlLeer_(ss, 'Opiniones').filter(function (r) { return r.ID && mesDe(r['Fecha y hora']) === R.mes && +r.Estrellas > 0; });
  var opA = nlLeer_(ss, 'Opiniones').filter(function (r) { return r.ID && mesDe(r['Fecha y hora']) === antes && +r.Estrellas > 0; });
  var prom = function (l) { return l.length ? Math.round(l.reduce(function (s, r) { return s + +r.Estrellas; }, 0) / l.length * 10) / 10 : 0; };
  var cita = op.filter(function (r) { return +r.Estrellas >= 5 && String(r.Comentario || '').trim().length >= 12 && String(r.Comentario).length <= 200; })
    .sort(function (a, b) { return String(b.Comentario).length - String(a.Comentario).length; })[0];
  I.opiniones = { total: op.length, promedio: prom(op), promedio_antes: prom(opA), cita: cita ? String(cita.Comentario).trim() : '', a_mejorar: op.filter(function (r) { return +r.Estrellas <= 3; }).length };
  I.destacados = imDestacados_(I); I.sugerencia = imSugerencia_(I, cfg);
  return I;
}

// KPIs grandes (4) según el rubro, con la comparación contra el mes anterior
function imKpis_(I) {
  var R = I.R, A = I.A, B = R.bot, BA = A.bot, k = [];
  var kpi = function (t, v, vA, fmt, menosEsMejor) { var c = imCambio_(v, vA); if (c && menosEsMejor) c.bueno = !c.sube; else if (c) c.bueno = c.sube; k.push({ t: t, v: fmt ? fmt(v) : imNum_(v), c: c }); };
  if (I.rubro === 'turnos') {
    kpi('Turnos', R.turnos.total, A.turnos ? A.turnos.total : 0);
    kpi('Facturado', R.turnos.facturado, A.turnos ? A.turnos.facturado : 0, imPlata_);
  } else {
    kpi('Pedidos', R.pedidos.total, A.pedidos ? A.pedidos.total : 0);
    kpi('Vendido', R.pedidos.vendido, A.pedidos ? A.pedidos.vendido : 0, imPlata_);
  }
  if (B.sin_registro) k.push({ t: 'Conversaciones', v: '—', c: null, nota: 'sin registro del asistente' });
  else kpi('Conversaciones', B.conversaciones, BA.sin_registro ? 0 : BA.conversaciones);
  if (I.rubro === 'turnos') kpi('Ausencias', R.turnos.ausencias, A.turnos ? A.turnos.ausencias : 0, null, true);
  else kpi('Reservas', R.reservas.total, A.reservas ? A.reservas.total : 0);
  return k;
}

// Tres frases cortas con lo más importante del mes (solo si hay datos para decirlo)
function imDestacados_(I) {
  var R = I.R, A = I.A, B = R.bot, out = [], prin = I.rubro === 'turnos' ? R.turnos.total : R.pedidos.total, prinA = I.rubro === 'turnos' ? (A.turnos || {}).total : (A.pedidos || {}).total;
  var palabra = I.rubro === 'turnos' ? 'turnos' : 'pedidos', c = imCambio_(prin, prinA || 0);
  if (c && c.p >= 5) out.push('Tuviste ' + c.p + '% más ' + palabra + ' que en ' + I.mes_antes_txt.split(' ')[0] + '.');
  if (!B.sin_registro && B.conversaciones && B.atendidas) out.push('El asistente resolvió ' + Math.round(B.atendidas / B.conversaciones * 100) + '% de las conversaciones sin que tuvieras que intervenir' + (I.noche ? ', ' + I.noche + ' de ellas de noche' : '') + '.');
  var porBot = I.rubro === 'turnos' ? R.turnos.por_asistente : R.pedidos.por_asistente + R.reservas.por_asistente;
  if (porBot && out.length < 3) out.push(imNum_(porBot) + ' ' + (I.rubro === 'turnos' ? 'turnos se sacaron' : 'pedidos y reservas entraron') + ' directo por WhatsApp o Instagram, sin que atiendas el teléfono.');
  if (I.nuevos && out.length < 3) out.push(I.nuevos + (I.nuevos === 1 ? ' cliente te eligió' : ' clientes te eligieron') + ' por primera vez.');
  if (I.dia && out.length < 3) out.push('Tu día más fuerte fue el ' + I.dia + (I.franja ? ', y la franja de ' + I.franja + ' la más pedida' : '') + '.');
  if (I.opiniones.total && I.opiniones.promedio >= 4.5 && out.length < 3) out.push('Te calificaron con ' + String(I.opiniones.promedio).replace('.', ',') + ' estrellas de promedio.');
  return out.slice(0, 3);
}

// Una sola sugerencia concreta para el mes que viene (reglas fijas, en orden de impacto)
function imSugerencia_(I, cfg) {
  var R = I.R;
  if (I.rubro === 'turnos' && R.turnos.total >= 10 && R.turnos.ausencias / R.turnos.total >= 0.1) {
    var plata = R.turnos.facturado && R.turnos.vinieron ? R.turnos.ausencias * R.turnos.facturado / R.turnos.vinieron : 0;
    return { t: 'Pedí seña para cortar las ausencias', d: R.turnos.ausencias + ' turnos quedaron vacíos' + (plata >= 1000 ? ' (unos ' + imPlata_(Math.round(plata / 1000) * 1000) + ' que no entraron)' : '') + '. Con la seña activada, el bot la pide al reservar y la mayoría de los que faltan avisan antes. Se prende desde el panel, en Servicios.' };
  }
  if (I.rubro !== 'turnos' && R.reservas.total >= 8 && R.reservas.ausencias / R.reservas.total >= 0.12)
    return { t: 'Confirmá las reservas el mismo día', d: R.reservas.ausencias + ' reservas no se presentaron. Un recordatorio a la mañana con opción de cancelar libera esas mesas a tiempo.' };
  if (I.opiniones.a_mejorar >= 2)
    return { t: 'Respondé las opiniones bajas', d: I.opiniones.a_mejorar + ' clientes dejaron 3 estrellas o menos. Están en tu panel, en Opiniones: una respuesta a tiempo suele recuperar al cliente.' };
  if (I.dia && I.top.length)
    return { t: 'Aprovechá tu ' + I.dia, d: 'Es el día que más te buscan. Una promo del ' + (I.top[0] ? I.top[0].k.toLowerCase() : 'producto estrella') + ' en el día más flojo de la semana ayuda a repartir la demanda; la cargás en Promos y el asistente la ofrece solo.' };
  if (!R.bot.sin_registro && R.bot.conversaciones < 10)
    return { t: 'Sumá el link a tu Instagram', d: 'El asistente atendió pocas conversaciones. Poner el link de reservas en la bio y en las historias es lo que más mueve el número.' };
  return null;
}

// ── Mail (HTML con tablas y estilos en línea: se ve igual en Gmail, Outlook y el celular) ──
function imHtml_(I, opc) {
  opc = opc || {}; var C = IM_C, R = I.R, B = R.bot, e = cbEsc_;
  var serif = "Georgia,'Times New Roman',serif", sans = "'Helvetica Neue',Helvetica,Arial,sans-serif";
  var et = function (t) { return '<div style="font:600 11px/1 ' + sans + ';letter-spacing:.14em;text-transform:uppercase;color:' + C.suave + ';margin:0 0 14px">' + t + '</div>'; };
  var sec = function (t, h) { return '<tr><td style="padding:30px 36px 0">' + et(t) + h + '</td></tr>'; };
  var linea = '<tr><td style="padding:30px 36px 0"><div style="border-top:1px solid ' + C.linea + '"></div></td></tr>';
  var h = '';
  if (!opc.pdf) h += '<div style="display:none;max-height:0;overflow:hidden">' + e(I.destacados[0] || ('Tus números de ' + I.mes_txt)) + '</div>';
  h += '<div style="background:' + (opc.pdf ? '#fff' : C.fondo) + ';padding:' + (opc.pdf ? '0' : '28px 12px') + ';font-family:' + sans + ';color:' + C.tinta + '">';
  h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:' + C.papel + ';border-collapse:collapse' + (opc.pdf ? '' : ';border:1px solid ' + C.linea) + '">';
  // Encabezado
  h += '<tr><td style="padding:30px 36px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td style="font:700 17px/1 ' + sans + ';letter-spacing:-.01em;color:' + C.tinta + '">nodel<span style="position:relative">i</span>co<span style="color:' + C.verde + '">.</span></td>' +
    '<td align="right" style="font:500 12px/1 ' + sans + ';color:' + C.suave + '">' + (opc.prueba ? '<span style="color:' + C.rojo + ';font-weight:700">PRUEBA · </span>' : '') + 'Informe mensual</td></tr></table></td></tr>';
  h += '<tr><td style="padding:34px 36px 0"><div style="font:400 14px/1.4 ' + sans + ';color:' + C.suave + ';text-transform:capitalize">' + e(I.mes_txt) + (I.en_curso ? ' <span style="text-transform:none">(hasta hoy)</span>' : '') + '</div>' +
    '<div style="font:400 34px/1.15 ' + serif + ';color:' + C.tinta + ';margin-top:6px;letter-spacing:-.01em">' + e(I.local) + '</div></td></tr>';
  // Destacados
  if (I.destacados.length) h += '<tr><td style="padding:18px 36px 0">' + I.destacados.map(function (t) {
    return '<div style="font:400 15px/1.55 ' + sans + ';color:' + C.tinta + ';padding:3px 0 3px 16px;border-left:2px solid ' + C.verde + ';margin:6px 0">' + e(t) + '</div>'; }).join('') + '</td></tr>';
  // KPIs 2x2
  var K = imKpis_(I), celda = function (x) {
    var c = x.c, chip = c ? '<span style="font:600 12px/1 ' + sans + ';color:' + (c.igual ? C.suave : c.bueno ? C.verdeOsc : C.rojo) + '">' + (c.igual ? '= ' : c.sube ? '▲ ' : '▼ ') + c.txt.replace(/^[+−]/, '') + '</span><span style="font:400 12px/1 ' + sans + ';color:' + C.suave + '"> vs. ' + e(I.mes_antes_txt.split(' ')[0]) + '</span>'
      : '<span style="font:400 12px/1 ' + sans + ';color:' + C.suave + '">' + (x.nota || 'primer mes medido') + '</span>';
    return '<td width="50%" valign="top" style="padding:18px 18px 18px 0;border-top:1px solid ' + C.linea + '"><div style="font:500 12px/1 ' + sans + ';color:' + C.suave + '">' + x.t + '</div>' +
      '<div style="font:400 32px/1.1 ' + serif + ';color:' + C.tinta + ';margin:8px 0 8px">' + x.v + '</div>' + chip + '</td>';
  };
  h += '<tr><td style="padding:26px 36px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>' + celda(K[0]) + celda(K[1]) + '</tr><tr>' + celda(K[2]) + celda(K[3]) + '</tr></table></td></tr>';
  // Lo que más salió
  if (I.top.length) {
    var max = I.top[0].n;
    h += linea + sec(I.top_titulo, '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' + I.top.map(function (t, i) {
      return '<tr><td style="padding:7px 0;font:400 14px/1.3 ' + sans + ';color:' + C.tinta + '"><span style="color:' + C.suave + ';display:inline-block;width:20px">' + (i + 1) + '</span>' + e(t.k) + '</td>' +
        '<td width="38%" style="padding:7px 0 7px 12px"><div style="background:' + C.fondo + ';height:6px"><div style="background:' + (i ? '#9FD9B8' : C.verde) + ';height:6px;width:' + Math.max(6, Math.round(t.n / max * 100)) + '%"></div></div></td>' +
        '<td width="44" align="right" style="padding:7px 0;font:600 14px/1 ' + sans + ';color:' + C.tinta + '">' + imNum_(t.n) + '</td></tr>';
    }).join('') + '</table>');
  }
  // Tus clientes
  var dato = function (t, v, n) { return '<td width="33%" valign="top" style="padding:0 12px 0 0"><div style="font:400 24px/1.1 ' + serif + ';color:' + C.tinta + '">' + v + '</div><div style="font:400 12px/1.4 ' + sans + ';color:' + C.suave + ';margin-top:6px">' + t + (n ? '<br>' + n : '') + '</div></td>'; };
  var ticketC = imCambio_(I.ticket, I.ticket_antes);
  var fila = [];
  if (I.clientes) fila.push(dato('clientes distintos', imNum_(I.clientes), I.nuevos ? I.nuevos + ' por primera vez' : ''));
  if (I.ticket) fila.push(dato(I.rubro === 'turnos' ? 'ticket promedio' : 'ticket promedio', imPlata_(I.ticket), ticketC && !ticketC.igual ? ticketC.txt + ' vs. ' + I.mes_antes_txt.split(' ')[0] : ''));
  if (I.dia) fila.push(dato('tu día más fuerte', I.dia.charAt(0).toUpperCase() + I.dia.slice(1), I.franja ? 'pico de ' + I.franja : ''));
  if (fila.length) h += linea + sec('Tus clientes', '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + fila.join('') + '</tr></table>');
  // Asistente
  if (!B.sin_registro && B.conversaciones) {
    var pct = Math.round(B.atendidas / B.conversaciones * 100);
    h += linea + sec('Tu asistente de WhatsApp' + (B.instagram ? ' e Instagram' : ''),
      '<div style="font:400 15px/1.6 ' + sans + ';color:' + C.tinta + '">Atendió <b>' + imNum_(B.conversaciones) + ' conversaciones</b> y resolvió solo el <b>' + pct + '%</b>' +
      (B.a_persona ? '; ' + B.a_persona + ' las pasó a vos porque necesitaban una persona' : '') + '.' +
      (I.noche ? ' ' + I.noche + ' llegaron de noche, entre las 21 y las 9.' : '') +
      (I.horas_ahorradas >= 1 ? ' Son unas <b>' + String(I.horas_ahorradas).replace('.', ',') + ' horas</b> que no estuviste con el celular en la mano.' : '') + '</div>' +
      (B.parcial ? '<div style="font:400 12px/1.5 ' + sans + ';color:' + C.suave + ';margin-top:8px">Cuenta desde el ' + e(B.registro_desde) + ', cuando empezó el registro.</div>' : ''));
  }
  // Opiniones
  var O = I.opiniones;
  if (O.total) h += linea + sec('Opiniones', '<div style="font:400 15px/1.6 ' + sans + ';color:' + C.tinta + '"><span style="font:400 24px/1 ' + serif + '">' + String(O.promedio).replace('.', ',') + '</span> <span style="color:#C9A227">★</span> de promedio en ' + O.total + (O.total === 1 ? ' opinión' : ' opiniones') +
    (O.promedio_antes ? ' <span style="color:' + C.suave + ';font-size:13px">(' + String(O.promedio_antes).replace('.', ',') + ' en ' + e(I.mes_antes_txt.split(' ')[0]) + ')</span>' : '') + '.</div>' +
    (O.cita ? '<div style="font:italic 400 17px/1.5 ' + serif + ';color:' + C.tinta + ';margin-top:14px;padding:16px 20px;background:' + C.crema + '">“' + e(O.cita) + '”</div>' : ''));
  // Sugerencia
  if (I.sugerencia) h += '<tr><td style="padding:30px 36px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.tinta + '"><tr><td style="padding:22px 24px">' +
    '<div style="font:600 11px/1 ' + sans + ';letter-spacing:.14em;text-transform:uppercase;color:#8FD9AE">Para ' + e(imMesSiguiente_(I.mes)) + '</div>' +
    '<div style="font:400 20px/1.3 ' + serif + ';color:#fff;margin-top:10px">' + e(I.sugerencia.t) + '</div>' +
    '<div style="font:400 14px/1.6 ' + sans + ';color:#D5D8DC;margin-top:8px">' + e(I.sugerencia.d) + '</div></td></tr></table></td></tr>';
  // Pie
  h += '<tr><td style="padding:26px 36px 30px"><div style="font:400 12px/1.6 ' + sans + ';color:' + C.suave + '">Todos los números salen de tu planilla y del registro del asistente; lo que se anotó en otro lado no aparece.' +
    (I.horas_ahorradas >= 1 ? ' Las horas ahorradas son un estimado de ' + IM_MIN_POR_CHARLA + ' minutos por conversación.' : '') +
    ' ¿Algo no te cierra? Respondé este mail y lo vemos.</div></td></tr>';
  h += '</table>';
  if (!opc.pdf) h += '<div style="max-width:600px;margin:14px auto 0;text-align:center;font:400 11px/1.6 ' + sans + ';color:#9AA0A6">Nodelico · nodelico.com<br>Si no querés recibir este informe, respondé "no más informes".</div>';
  return h + '</div>';
}
function imMesSiguiente_(mes) { var p = mes.split('-'), y = +p[0], m = +p[1] + 1; if (m > 12) { m = 1; y++; } return cbMesNombre_(y + '-' + ('0' + m).slice(-2)).split(' ')[0]; }

// Texto corto para mandar por WhatsApp a mano (el envío por WhatsApp lo hace Facu)
function imWhatsapp_(I) {
  var K = imKpis_(I), t = 'Hola! Te paso el resumen de *' + I.mes_txt + '* de ' + I.local + ':\n\n';
  K.forEach(function (k) { if (k.v === '—') return; t += '• ' + k.t + ': *' + k.v + '*' + (k.c && !k.c.igual ? ' (' + k.c.txt + ' vs. ' + I.mes_antes_txt.split(' ')[0] + ')' : '') + '\n'; });
  if (I.top[0]) t += '• Lo más pedido: ' + I.top[0].k + '\n';
  if (I.sugerencia) t += '\nPara ' + imMesSiguiente_(I.mes) + ': ' + I.sugerencia.t.charAt(0).toLowerCase() + I.sugerencia.t.slice(1) + '.\n';
  return t + '\nEl informe completo te llegó por mail.';
}
function imTexto_(I) { return I.destacados.join('\n') + '\n\n' + imKpis_(I).map(function (k) { return k.t + ': ' + k.v + (k.c ? ' (' + k.c.txt + ')' : ''); }).join('\n'); }
function imPdf_(I, prueba) {
  var html = '<html><head><meta charset="utf-8"><style>@page{margin:14mm}body{margin:0}</style></head><body>' + imHtml_(I, { pdf: true, prueba: prueba }) + '</body></html>';
  return Utilities.newBlob(html, 'text/html', 'informe.html').getAs('application/pdf').setName('Informe ' + I.mes_txt + ' · ' + I.local + '.pdf');
}
function imMandar_(I, para, prueba) {
  var m = { to: para, name: 'Nodelico', subject: (prueba ? '[PRUEBA] ' : '') + I.local + ' · tu informe de ' + I.mes_txt.split(' ')[0], htmlBody: imHtml_(I, { prueba: prueba }), body: imTexto_(I) };
  try { m.attachments = [imPdf_(I, prueba)]; } catch (e) { console.log('PDF: ' + e); }
  var resp = nlProp_('INFORME_RESPONDER'); if (resp) m.replyTo = resp;
  MailApp.sendEmail(m);
}

// ── Envío mensual (lo llama el activador cbReportesDelMes del día 1 a las 9 h) ──
function imReportesDelMes_(mes) {
  mes = mes || cbMesAntes_(Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM'));
  var real = nlProp_('INFORME_MODO') === 'real', L = nlLocales_(), junt = [], log = [];
  Object.keys(L).forEach(function (slug) {
    try {
      var ss = SpreadsheetApp.openById(L[slug].sheet); cbOlvidar_(ss);
      var cfg = imCfg_(ss); if (/^no$/i.test(String(cfg.informe_mensual || '').trim())) { log.push(slug + ': informe apagado'); return; }
      var I = imInforme_(ss, slug, mes); if (!I) { log.push(slug + ': rubro sin informe'); return; }
      if (!real) { junt.push(I); return; }
      var para = String(cfg.email_resumen || cfg.email || '').trim();
      if (!para) { log.push(slug + ': sin email_resumen'); return; }
      imMandar_(I, para, false); log.push(slug + ' → ' + para);
    } catch (e) { log.push(slug + ': error ' + e); }
  });
  if (!real && junt.length) MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: 'Nodelico',
    subject: '[PRUEBA] Informes de ' + cbMesNombre_(mes) + ' (' + junt.length + ' locales, no se mandaron a los clientes)',
    htmlBody: junt.map(function (I) { return imHtml_(I, { prueba: true }); }).join('<div style="height:24px"></div>'), body: junt.map(imTexto_).join('\n\n') });
  console.log(log.join('\n') || (junt.length + ' informes juntos (modo prueba)'));
  return log;
}

// ── Panel de administrador: ver el informe de un local y mandarse una prueba ──
function imAdmin_(b) {
  alAdmin_(b.k);
  var slug = String(b.slug || ''), L = nlLocales_()[slug]; if (!L) return { ok: false, error: 'No encuentro ese local.' };
  var mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : cbMesAntes_(Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM'));
  var I = imInforme_(SpreadsheetApp.openById(L.sheet), slug, mes); if (!I) return { ok: false, error: 'Este rubro todavía no tiene informe mensual.' };
  if (b.op === 'probar') { var yo = Session.getEffectiveUser().getEmail(); imMandar_(I, yo, true); return { ok: true, enviado: yo }; }
  return { ok: true, mes: mes, mes_txt: I.mes_txt, html: imHtml_(I, {}), whatsapp: imWhatsapp_(I), modo: nlProp_('INFORME_MODO') === 'real' ? 'real' : 'prueba' };
}
if (typeof EX_ACCIONES !== 'undefined') EX_ACCIONES.ad_informe = function (b) { return imAdmin_(b || {}); };

// Prueba desde el editor: manda a tu propia cuenta el informe del mes pasado de un local.
function probarInformeMensual() {
  var slug = 'estudio-bruma', L = nlLocales_()[slug], mes = cbMesAntes_(Utilities.formatDate(new Date(), NL_TZ, 'yyyy-MM'));
  var I = imInforme_(SpreadsheetApp.openById(L.sheet), slug, mes);
  imMandar_(I, Session.getEffectiveUser().getEmail(), true); Logger.log(imWhatsapp_(I));
}

// Desde el editor: prender o apagar el envío del informe a los clientes (Script Property INFORME_MODO).
function informeActivarEnvio() { PropertiesService.getScriptProperties().setProperty('INFORME_MODO', 'real'); Logger.log('Envío a clientes: prendido'); }
function informeApagarEnvio() { PropertiesService.getScriptProperties().deleteProperty('INFORME_MODO'); Logger.log('Envío a clientes: apagado (modo prueba)'); }
