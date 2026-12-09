// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Resumen del día para el dueño (por mail, todas las noches)
// Usa el registro de locales y las mismas planillas que la página y el panel.
// Mientras RESUMEN_MODO no sea "real", el mail llega solo a la cuenta de Nodelico con [PRUEBA].
// ════════════════════════════════════════════════════════════════════════════

function rsFecha_(v) {
  var m = String(v || '').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  return m ? ('0' + m[1]).slice(-2) + '/' + ('0' + m[2]).slice(-2) : '';
}
function rsNum_(v) { return Number(String(v || '').replace(/[^0-9]/g, '')) || 0; }
function rsPlata_(n) { return '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function rsEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// Arma los números del día de un local. dia = 'dd/MM' (por defecto hoy).
function resumenDeLocal_(sheetId, dia) {
  var ss = SpreadsheetApp.openById(sheetId);
  dia = dia || Utilities.formatDate(new Date(), NL_TZ, 'dd/MM');
  var cfg = {}; nlLeer_(ss, 'Configuración').forEach(function (r) { if (r.Clave) cfg[r.Clave] = r.Valor; });

  var ped = nlLeer_(ss, 'Pedidos').filter(function (r) { return r.ID && rsFecha_(r['Fecha y hora']) === dia; });
  var validos = ped.filter(function (r) { return r.Estado !== 'Cancelado'; });
  var porTipo = {}, platos = {}, total = 0;
  validos.forEach(function (r) {
    var t = r.Entrega || 'Otro', $ = rsNum_(r.Total);
    porTipo[t] = porTipo[t] || { n: 0, plata: 0 }; porTipo[t].n++; porTipo[t].plata += $; total += $;
    String(r.Pedido || '').replace(/(\d+)\s*x\s*(.+?)(?=\s*(?:,|\n|\s\d+\s*x\s|$))/g, function (_, n, p) { p = p.trim(); platos[p] = (platos[p] || 0) + Number(n); });
  });
  var top = Object.keys(platos).sort(function (a, b) { return platos[b] - platos[a]; }).slice(0, 5).map(function (p) { return { plato: p, n: platos[p] }; });

  var res = nlLeer_(ss, 'Reservas').filter(function (r) { return r.ID && rsFecha_(r.Fecha) === dia; });
  var est = function (e) { return res.filter(function (r) { return r.Estado === e; }); };
  var personas = res.filter(function (r) { return r.Estado !== 'Cancelada'; }).reduce(function (s, r) { return s + (rsNum_(r.Personas) || 0); }, 0);

  var opi = nlLeer_(ss, 'Opiniones').filter(function (r) { return r.ID && rsFecha_(r['Fecha y hora']) === dia; });
  var estrellas = opi.map(function (r) { return rsNum_(r.Estrellas); }).filter(function (n) { return n > 0; });
  var prom = estrellas.length ? estrellas.reduce(function (a, b) { return a + b; }, 0) / estrellas.length : 0;
  var bajas = opi.filter(function (r) { var e = rsNum_(r.Estrellas); return e > 0 && e <= 3; });

  var sinStock = nlLeer_(ss, 'Menú').filter(function (r) { return r.Plato && /^(no|false)$/i.test(String(r.Disponible || '')); }).map(function (r) { return r.Plato; });

  return {
    local: cfg.nombre_local || ss.getName(), email: String(cfg.email_resumen || '').trim(), dia: dia,
    pedidos: validos.length, cancelados: ped.length - validos.length, total: total, porTipo: porTipo, top: top,
    reservas: res.length - est('Cancelada').length, personas: personas, llegaron: est('Llegó').length, noVinieron: est('No vino').length, canceladas: est('Cancelada').length,
    opiniones: opi.length, promedio: prom, bajas: bajas.map(function (r) { return { estrellas: rsNum_(r.Estrellas), comentario: r.Comentario || '', mesa: r.Mesa || '' }; }),
    sinStock: sinStock
  };
}

function resumenHtml_(R, prueba) {
  var fila = function (a, b) { return '<tr><td style="padding:6px 0;color:#6B625B">' + a + '</td><td style="padding:6px 0;text-align:right;font-weight:600">' + b + '</td></tr>'; };
  var bloque = function (titulo, cuerpo) { return '<div style="margin:18px 0 0"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#C8553D;font-weight:700;margin-bottom:6px">' + titulo + '</div>' + cuerpo + '</div>'; };
  var tipos = Object.keys(R.porTipo).map(function (t) { return fila(rsEsc_(t), R.porTipo[t].n + ' · ' + rsPlata_(R.porTipo[t].plata)); }).join('');
  var h = '<div style="font-family:Helvetica,Arial,sans-serif;background:#FBF7F1;padding:24px"><div style="max-width:520px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #EEE6DC">';
  h += '<div style="background:#2B2622;color:#fff;padding:20px 22px"><div style="font-size:12px;opacity:.7">' + (prueba ? '[PRUEBA] ' : '') + 'Resumen del ' + R.dia + '</div><div style="font-size:20px;font-weight:700;margin-top:4px">' + rsEsc_(R.local) + '</div></div><div style="padding:6px 22px 22px">';
  h += bloque('Pedidos', R.pedidos ? '<table style="width:100%;border-collapse:collapse;font-size:14px">' + fila('Total vendido', rsPlata_(R.total)) + tipos + (R.cancelados ? fila('Cancelados', R.cancelados) : '') + '</table>' : '<div style="font-size:14px;color:#6B625B">Hoy no hubo pedidos.</div>');
  if (R.top.length) h += bloque('Lo más pedido', '<div style="font-size:14px;line-height:1.7">' + R.top.map(function (t) { return rsEsc_(t.plato) + ' <span style="color:#6B625B">× ' + t.n + '</span>'; }).join('<br>') + '</div>');
  h += bloque('Reservas', R.reservas || R.canceladas ? '<table style="width:100%;border-collapse:collapse;font-size:14px">' + fila('Reservas', R.reservas + ' (' + R.personas + ' personas)') + fila('Llegaron', R.llegaron) + (R.noVinieron ? fila('No vinieron', R.noVinieron) : '') + (R.canceladas ? fila('Canceladas', R.canceladas) : '') + '</table>' : '<div style="font-size:14px;color:#6B625B">Hoy no hubo reservas.</div>');
  if (R.opiniones) h += bloque('Opiniones', '<table style="width:100%;border-collapse:collapse;font-size:14px">' + fila('Recibidas', R.opiniones) + fila('Promedio', R.promedio.toFixed(1).replace('.', ',') + ' ★') + '</table>' +
    R.bajas.map(function (b) { return '<div style="margin-top:8px;padding:10px 12px;background:#FBEDEA;border-radius:10px;font-size:13px">' + b.estrellas + ' ★' + (b.mesa ? ' · Mesa ' + rsEsc_(b.mesa) : '') + (b.comentario ? '<br>“' + rsEsc_(b.comentario) + '”' : '') + '</div>'; }).join(''));
  if (R.sinStock.length) h += bloque('Quedó sin stock', '<div style="font-size:14px">' + R.sinStock.map(rsEsc_).join(', ') + '</div><div style="font-size:12px;color:#6B625B;margin-top:4px">Acordate de volver a activarlos en el panel cuando haya.</div>');
  h += '</div></div><div style="max-width:520px;margin:10px auto 0;font-size:11px;color:#9A9089;text-align:center">Hecho con Nodelico</div></div>';
  return h;
}

// Corre todas las noches: un mail por local activo con email_resumen cargado.
function enviarResumenesDelDia() {
  var real = nlProp_('RESUMEN_MODO') === 'real', yo = Session.getEffectiveUser().getEmail(), locales = nlLocales_(), enviados = [];
  Object.keys(locales).forEach(function (slug) {
    if (tuLocales_()[slug]) return; // los de turnos van aparte
    if (typeof rpYaMandado_ === 'function' && rpYaMandado_(slug)) return; // ya le llegó el resumen al cerrar la caja
    try {
      var R = resumenDeLocal_(locales[slug].sheet);
      var para = real ? R.email : yo;
      if (!para) { console.log(slug + ': sin email_resumen, no se manda'); return; }
      MailApp.sendEmail({ to: para, name: 'Nodelico', subject: (real ? '' : '[PRUEBA] ') + 'Resumen del día · ' + R.local + ' · ' + R.dia,
        htmlBody: resumenHtml_(R, !real), body: R.local + ': ' + R.pedidos + ' pedidos (' + rsPlata_(R.total) + '), ' + R.reservas + ' reservas, ' + R.opiniones + ' opiniones.' });
      enviados.push(slug + ' → ' + (real ? para : 'cuenta Nodelico'));
    } catch (e) { console.error(slug + ': ' + e); }
  });
  enviados = enviados.concat(rtEnviarTodos_(real, yo));
  Logger.log('Resúmenes: ' + (enviados.join(', ') || 'ninguno'));
}

// Ver el resumen de la demo en el log, sin mandar nada.
function probarResumenDemo() { Logger.log(JSON.stringify(resumenDeLocal_(NL_DEMO['la-esquina'].sheet))); }

// Programa el envío todas las noches a las 23 (hora de Buenos Aires). Correr una sola vez.
function instalarResumenDiario() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'enviarResumenesDelDia') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarResumenesDelDia').timeBased().atHour(23).nearMinute(15).everyDays(1).inTimezone(NL_TZ).create();
  Logger.log('ok: resumen diario programado a las 23:15');
}

// Agrega la fila email_resumen en Configuración (demo y plantilla), después de telefono_encargado.
function agregarEmailResumen_(id) {
  var sh = SpreadsheetApp.openById(id).getSheetByName('Configuración');
  var v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return r[0]; });
  if (v.indexOf('email_resumen') >= 0) return 'ya estaba';
  var i = v.indexOf('telefono_encargado'); if (i < 0) return 'no encontré telefono_encargado';
  sh.insertRowAfter(i + 1);
  sh.getRange(i + 1, 1, 1, sh.getLastColumn()).copyTo(sh.getRange(i + 2, 1, 1, sh.getLastColumn()), { formatOnly: true });
  var h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0], fila = {};
  fila.Clave = 'email_resumen'; fila['Opción'] = 'Mail para el resumen de cada noche'; fila.Valor = ''; fila['Para qué sirve'] = 'Todas las noches llega un resumen con ventas, reservas y opiniones. Dejalo vacío si no lo querés.';
  h.forEach(function (n, j) { if (fila[n] !== undefined) sh.getRange(i + 2, j + 1).setValue(fila[n]); });
  return 'ok';
}
function agregarEmailResumenTodo() {
  Logger.log('demo: ' + agregarEmailResumen_(NL_DEMO['la-esquina'].sheet));
  Logger.log('plantilla: ' + agregarEmailResumen_('1f59yZlh59OK_JQW7UOxoqqOVlvNjNoFGO7k4_OVrlxo'));
}
