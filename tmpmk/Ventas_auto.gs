/**
 * Nodelico · Prospección · Modo automático por mail (apagado de fábrica)
 * -----------------------------------------------------------------------
 * Cada 15 minutos, solo con comercios a los que VOS ya les escribiste por mail desde el panel:
 *  1. Completa mails desde las webs (hasta 10 por vuelta).
 *  2. Lee las respuestas nuevas y entiende qué dijeron.
 *     · Le interesa → le contesta con 3 horarios libres de tu Calendar.
 *     · Elige un horario → agenda la demo en tu Calendar y le confirma.
 *     · BAJA → no le escribe más. "No, gracias" → perdido.
 *     · Pregunta el precio, propone otro horario, hace preguntas o está molesto → NO contesta, pausa ese chat y te avisa.
 *  3. Manda el seguimiento de las 48 hs (uno solo) y el recordatorio el día de la demo.
 *
 * Con primer_contacto_automatico = Sí también manda el primer mail a los comercios nuevos con mail
 * (tope_primeros_dia por día, de lunes a viernes en horario_envio). Todo sale desde tu Gmail con tu firma.
 * Los precios nunca los dice el automático: si preguntan, o preguntan si es un bot, pausa y te avisa.
 * Regla envio_automatico (pestaña Reglas_Ventas): No (apagado) · Prueba (todo te llega a vos) · Sí.
 * Prender: pvActivarAutomatico(). Apagar: pvApagarAutomatico().
 */

function pvActivarAutomatico() {
  pvApagarAutomatico();
  ScriptApp.newTrigger('pvAutomatico').timeBased().everyMinutes(15).create();
  return 'Automático prendido: revisa cada 15 minutos. El modo lo define la regla envio_automatico.';
}

function pvApagarAutomatico() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pvAutomatico') ScriptApp.deleteTrigger(t); });
  return 'Automático apagado.';
}

function pvAutomatico() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { salteado: true };
  try {
    var R = pvReglas_();
    var modo = pvNorm(R.envio_automatico || 'No');
    if (modo !== 'si' && modo !== 'prueba') return { apagado: true };
    var ctx = { R: R, prueba: modo === 'prueba', yo: pvYo_(), hoy: pvHoy_(), ahora: pvAhora_(), hechos: [], avisos: [], enviados: 0, of: pvOfertas_() };
    ctx.tope = Math.max(0, (R.tope_diario_mails || 30) - pvEnviadosHoy_(ctx.hoy));
    pvBuscarMails(10).forEach(function (h) { ctx.hechos.push('Encontré el mail de ' + h); });
    if (pvEnHorario(ctx.ahora, R.horario_envio)) pvInvestigar(3);
    pvLeerRespuestas_(ctx);
    if (typeof mkCorrer_ === 'function') mkCorrer_(ctx); // Mail_Marketing.gs: secuencia de interesados y resumen
    pvMandarPendientes_(ctx);
    pvPrimerosContactos_(ctx);
    if (ctx.avisos.length) pvAvisar_(ctx);
    var res = { hechos: ctx.hechos, avisos: ctx.avisos, enviados: ctx.enviados };
  } finally { lock.releaseLock(); }
  if (res && typeof mkBuscarDelDia_ === 'function') res.busqueda = mkBuscarDelDia_(); // fuera del candado
  return res;
}

function pvYo_() { try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; } }

function pvEnviadosHoy_(hoy) {
  return pvLeer_('Movimientos_Ventas').filter(function (m) { return String(m.Fecha).slice(0, 10) === hoy && m.Sentido === 'Enviado' && /^Mail auto/.test(m.Canal); }).length;
}

/** Último mensaje del hilo que no mandaste vos, si es nuevo. En Prueba, tus respuestas con "RESPUESTA:" cuentan como del comercio. */
function pvNuevoMensaje_(hiloId, leido, ctx) {
  var hilo; try { hilo = GmailApp.getThreadById(hiloId); } catch (e) { return null; }
  if (!hilo) return null;
  var msgs = hilo.getMessages();
  for (var i = msgs.length - 1; i >= 0; i--) {
    var m = msgs[i];
    if (m.getId() === leido) return null;
    var cuerpo = pvSinCitas(m.getPlainBody());
    var esMio = ctx.yo && String(m.getFrom()).toLowerCase().indexOf(ctx.yo.toLowerCase()) >= 0;
    var simulada = ctx.prueba && /^RESPUESTA:/i.test(cuerpo);
    if (esMio && !simulada) continue;
    return { id: m.getId(), texto: cuerpo.replace(/^RESPUESTA:\s*/i, '') };
  }
  return null;
}

function pvLeerRespuestas_(ctx) {
  pvLeer_('Prospectos').forEach(function (p) {
    if (!p.Hilo || p.Estado === 'Baja' || p.Estado === 'Perdido' || p.Estado === 'Cerrado') return;
    var nuevo = pvNuevoMensaje_(p.Hilo, p.Leido, ctx);
    if (!nuevo) return;
    p.Leido = nuevo.id;
    pvMov_(p, 'Recibido', 'Mail', nuevo.texto);
    var opciones = pvJson(p.Opciones_demo, []);
    var l = pvLeerRespuesta(nuevo.texto, opciones);
    if (p.Auto_pausa && l.tipo !== 'baja') {
      // Chat pausado: no contesta, solo te avisa.
      ctx.avisos.push({ que: p.Nombre_Comercio + ' te escribió de nuevo (chat pausado, contestale vos).', texto: nuevo.texto });
      pvEscribir_('Prospectos', p);
      return;
    }
    var r = pvAplicarLectura(p, l, ctx.R, ctx.hoy);
    if (l.tipo === 'elige') {
      var o = opciones[l.indice];
      pvCrearEvento_(p, o.ini, ctx.R);
      var oLoc = pvLocal_('horarios', [o], p)[0];
      var conf = pvRellenar(pvR_(ctx, p).plantilla_confirmar, { cuando: oLoc.texto });
      if (pvMandar_(ctx, p, conf)) ctx.hechos.push(p.Nombre_Comercio + ': eligió ' + o.texto + '. Demo agendada en tu Calendar.');
      else ctx.avisos.push({ que: p.Nombre_Comercio + ' eligió ' + o.texto + '. La agendé, pero no pude confirmarle (tope de mails).', texto: '' });
    } else if (r.ofrecerHorarios) {
      var h = pvHuecosDeCalendar_(ctx.R);
      if (!h.length) { p.Auto_pausa = 'Sí'; ctx.avisos.push({ que: p.Nombre_Comercio + ' quiere ver la demo pero no encontré horarios libres.', texto: nuevo.texto }); }
      else {
        p.Opciones_demo = JSON.stringify(h);
        if (pvMandar_(ctx, p, pvMensajeHorarios(pvLocal_('horarios', h, p), pvR_(ctx, p)))) ctx.hechos.push(p.Nombre_Comercio + ': le interesa, le ofrecí ' + h.map(function (x) { return x.texto; }).join(', ') + '.');
      }
    } else if (r.escalar) ctx.avisos.push({ que: p.Nombre_Comercio + ': ' + r.que, texto: nuevo.texto });
    else ctx.hechos.push(p.Nombre_Comercio + ': ' + r.que);
    pvEscribir_('Prospectos', p);
  });
}

/** Seguimiento de 48 hs y recordatorio de la demo, solo por mail y solo a quien ya tiene hilo abierto. */
function pvMandarPendientes_(ctx) {
  pvLeer_('Prospectos').forEach(function (p) {
    if (!p.Hilo || !p.Email || p.Auto_pausa || ctx.enviados >= ctx.tope) return;
    if (pvEsEntrante_(p, ctx.R) && p.Estado === 'Contactado') return; // la secuencia de interesados se encarga
    var paso = pvPaso(p, pvOfertaDe(p.Rubro, ctx.of), pvR_(ctx, p), ctx.ahora);
    if (!paso || (paso.tipo !== 'seguimiento' && paso.tipo !== 'recordatorio')) return;
    if (paso.tipo === 'seguimiento' && !pvEnHorario(pvLocal_('ahora', ctx.ahora, p), ctx.R.horario_envio)) return;
    if (paso.tipo === 'recordatorio' && String(p.Notas || '').indexOf('auto:rec ' + ctx.hoy) >= 0) return;
    if (!pvMandar_(ctx, p, paso.mensaje)) return;
    if (paso.tipo === 'recordatorio') p.Notas = [p.Notas, 'auto:rec ' + ctx.hoy].filter(String).join(' · ');
    else pvAplicarEnvio(p, paso.tipo, ctx.hoy, ctx.R);
    pvEscribir_('Prospectos', p);
    ctx.hechos.push('Mandé ' + (paso.tipo === 'seguimiento' ? 'el seguimiento' : 'el recordatorio de la demo') + ' a ' + p.Nombre_Comercio + '.');
  });
}

/** ¿Es lunes a viernes dentro de horario_envio? */
function pvEnHorario(ahora, rango) {
  var m = String(rango || '9-19').match(/(\d{1,2})\D+(\d{1,2})/), h = Number(String(ahora).slice(11, 13));
  var dia = new Date(String(ahora).slice(0, 10) + 'T12:00:00Z').getUTCDay();
  return dia >= 1 && dia <= 5 && h >= Number(m ? m[1] : 9) && h < Number(m ? m[2] : 19);
}

/** Primeros mails a comercios nuevos con mail. Pocos por vuelta para que salgan repartidos en el día. */
function pvPrimerosContactos_(ctx) {
  if (pvNorm(ctx.R.primer_contacto_automatico) !== 'si') return;
  var hechos = pvLeer_('Movimientos_Ventas').filter(function (m) { return String(m.Fecha).slice(0, 10) === ctx.hoy && m.Canal === 'Mail auto (1er)'; }).length;
  var quedan = Math.min(Math.max(0, (ctx.R.tope_primeros_dia || 15) - hechos), 3);
  pvLeer_('Prospectos').forEach(function (p) {
    if (quedan <= 0 || ctx.enviados >= ctx.tope) return;
    if (p.Estado !== 'Nuevo' || p.Hilo || p.Baja_Solicitada === 'Sí' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.Email))) return;
    if (pvEsEntrante_(p, ctx.R)) return; // nos escribió primero: no recibe el mail en frío
    if (typeof mkPaisPermitido === 'function' && !mkPaisPermitido(p, mkReglas_(ctx.R))) return; // país sin permiso para frío
    if (!pvEnHorario(pvLocal_('ahora', ctx.ahora, p), ctx.R.horario_envio)) return; // horario del comercio
    if (pvNorm(ctx.R.investigar || 'Sí') === 'si' && !p.Investigado) return; // primero se investiga
    var paso = pvPaso(p, pvOfertaDe(p.Rubro, ctx.of), pvR_(ctx, p), ctx.ahora);
    if (!paso || paso.tipo !== 'contacto') return;
    if (!pvMandar_(ctx, p, paso.mensaje, 'Mail auto (1er)')) return;
    pvAplicarEnvio(p, 'contacto', ctx.hoy, ctx.R);
    pvEscribir_('Prospectos', p);
    quedan--;
    ctx.hechos.push('Mandé el primer mail a ' + p.Nombre_Comercio + '.');
  });
}

function pvMandar_(ctx, p, texto, canal, asunto) {
  if (ctx.enviados >= ctx.tope) return false;
  if (ctx.prueba && !ctx.yo) return false;
  if (p.Baja_Solicitada === 'Sí' || p.Estado === 'Baja') return false;
  var pie = ctx.R.firma + ' · Nodelico';
  if (typeof mkPie === 'function') { // Mail_Marketing.gs: la baja va en el pie con link, no se repite arriba
    pie = mkPie(p, ctx.R);
    var Rp = pvR_(ctx, p);
    if (Rp.linea_baja) texto = String(texto).replace('\n\n' + Rp.linea_baja, '');
  }
  var cuerpo = texto + '\n\n' + pie;
  var h = pvEnviarMail_(p, cuerpo, ctx.prueba, ctx.yo, asunto);
  p.Hilo = h.id; p.Leido = h.ultimo;
  ctx.enviados++;
  pvMov_(p, 'Enviado', canal || 'Mail auto', texto);
  return true;
}

function pvAvisar_(ctx) {
  var para = ctx.R.aviso_a || ctx.yo;
  if (!para) return;
  var cuerpo = ctx.avisos.map(function (a) { return '• ' + a.que + (a.texto ? '\n  Te escribió: "' + a.texto.slice(0, 300) + '"' : ''); }).join('\n\n');
  if (ctx.hechos.length) cuerpo += '\n\nLo que hice solo:\n' + ctx.hechos.map(function (h) { return '• ' + h; }).join('\n');
  cuerpo += '\n\nLos chats pausados no se contestan solos hasta que los resuelvas en el panel.';
  GmailApp.sendEmail(para, 'Nodelico ventas: ' + (ctx.avisos.length === 1 ? ctx.avisos[0].que : ctx.avisos.length + ' cosas para ver'), cuerpo);
}

/** Reglas con el trato del país del comercio (Mail_Marketing.gs). Sin ese archivo, las de siempre. */
function pvR_(ctx, p) { return typeof mkReglasPara === 'function' ? mkReglasPara(mkReglas_(ctx.R), p) : ctx.R; }
/** Hora del comercio u horarios de demo en su hora (Mail_Marketing.gs). Sin ese archivo, Buenos Aires. */
function pvLocal_(que, v, p) {
  if (que === 'ahora') return typeof mkAhoraLocal === 'function' ? mkAhoraLocal(v, p) : v;
  return typeof mkHorariosLocales === 'function' ? mkHorariosLocales(v, p) : v;
}

/** ¿Es un interesado que nos escribió primero? (Mail_Marketing.gs). Sin ese archivo, nadie lo es. */
function pvEsEntrante_(p, R) { return typeof mkEsEntrante === 'function' && mkEsEntrante(p, mkReglas_(R)); }

/** Saca la parte citada de un mail. */
function pvSinCitas(t) {
  var lineas = String(t || '').replace(/\r/g, '').split('\n'), out = [];
  for (var i = 0; i < lineas.length; i++) {
    var l = lineas[i];
    if (/^\s*>/.test(l)) break;
    if (/^(El|On)\s.+(escribió|wrote):?\s*$/i.test(l.trim())) break;
    if (/^-{2,}\s*(Mensaje original|Original Message)/i.test(l.trim())) break;
    out.push(l);
  }
  return out.join('\n').trim();
}

if (typeof module !== 'undefined') module.exports = { pvSinCitas: pvSinCitas };
