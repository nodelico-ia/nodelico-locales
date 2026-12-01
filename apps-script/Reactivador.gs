// ═══ Nivel 3 · Reactivador ════════════════════════════════════════════════
// Dos cosas, solo para locales con "reactivador" = Sí en Configuración y el bot prendido:
//   1. Seguimiento: quien preguntó precio por WhatsApp y no reservó, a las 48 h recibe un mensaje.
//   2. Volver: el cliente que no vuelve (turnos: según "Volver cada (días)" del servicio;
//      restaurantes: 30 días sin pedir) recibe una invitación.
// Cada mensaje trae baja fácil (BAJA). Nunca se le escribe a quien pidió la baja, a quien no dio
// consentimiento, a quien el bot tiene en pausa, ni dos veces en 30 días a la misma persona.
//
// Todo queda anotado en la pestaña "Reactivador" de la planilla del local (se crea sola).
// El envío lo hace n8n (workflow Nodelico_Reactivador): pide la lista, manda la plantilla aprobada
// por Meta y avisa qué salió. Acciones (con la clave del bot, como el resto de bot_*):
//   bot_consulta          { slug|wa_id, whatsapp, nombre, consulta }  → anota una consulta sin reserva
//   bot_reactivar_lista   { slug? }                                   → mensajes para hoy (no envía nada)
//   bot_reactivar_marcar  { slug, id, ok, error? }                    → anota que salió (o que falló)

const RE_HOJA = 'Reactivador';
const RE_COLS = ['ID', 'Fecha', 'Tipo', 'WhatsApp', 'Nombre', 'Motivo', 'Estado', 'Escrito', 'Resultado'];
const RE_ESPERA_H = 48, RE_VENCE_DIAS = 7, RE_ENTRE_DIAS = 30, RE_VOLVER_RESTO = 30, RE_TOPE = 15;
const RE_PLANTILLAS = { seguimiento: 'nodelico_seguimiento', volver: 'nodelico_volver', volver_resto: 'nodelico_volver_pedido' };

// En Bot.gs, botManejar_ llama a esto: bot_reactivar_lista antes de buscar el local (recorre todos),
// y bot_consulta / bot_reactivar_marcar después (necesitan el local).
function reManejar_(acc, b, R) {
  if (acc === 'bot_consulta') return reConsulta_(R, b);
  if (acc === 'bot_reactivar_marcar') return reMarcar_(R, b);
  return { ok: false, error: 'Esa acción no existe.' };
}

// ── Pestaña Reactivador (encabezados en la fila 3, como el resto de la planilla) ──
function reHoja_(ss) {
  let sh = ss.getSheetByName(RE_HOJA);
  if (!sh) {
    sh = ss.insertSheet(RE_HOJA);
    sh.getRange(1, 1).setValue('Reactivador · seguimientos y clientes que no vuelven').setFontWeight('bold').setFontSize(13);
    sh.getRange(2, 1).setValue('La completa el asistente. Estado: Pendiente, Escrito, Volvió, Reservó solo, Baja, Vencido o Falló. Podés pausar a alguien poniendo Estado = Pausado.').setFontColor('#646A71');
    sh.getRange(3, 1, 1, RE_COLS.length).setValues([RE_COLS]).setFontWeight('bold').setBackground('#2B2622').setFontColor('#FFFFFF');
    sh.setFrozenRows(3); sh.hideColumns(1);
    sh.setColumnWidths(2, RE_COLS.length - 1, 140); sh.setColumnWidth(6, 280);
  }
  return sh;
}
function reId_() { return 'RE-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd') + '-' + Math.random().toString(36).slice(2, 7).toUpperCase(); }
function reAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function reMs_(s) {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/);
  if (!m) return 0;
  // Hora argentina (UTC-3, sin horario de verano).
  return Date.UTC(+m[3], +m[2] - 1, +m[1], (+m[4] || 0) + 3, +m[5] || 0);
}

// ── bot_consulta: el bot la llama cuando alguien pregunta precio o disponibilidad y no reserva ──
function reConsulta_(R, b) {
  const wa = botTel_(b.whatsapp), consulta = String(b.consulta || '').trim().slice(0, 120);
  if (!wa || !consulta) return { ok: false, error: 'Falta el WhatsApp o la consulta.' };
  const ss = SpreadsheetApp.openById(R.sheet);
  if (!tuSi_(botCfg_(ss).reactivador)) return { ok: true, anotado: false }; // el local no tiene Nivel 3
  return botLock_(() => {
    reHoja_(ss);
    const previa = nlLeer_(ss, RE_HOJA).find(r => r.Tipo === 'Seguimiento' && r.Estado === 'Pendiente' && botTel_(r.WhatsApp) === wa);
    if (previa) { nlActualizar_(ss, RE_HOJA, 'ID', { ID: previa.ID, Motivo: consulta, Fecha: "'" + reAhora_() }, false); return { ok: true, id: previa.ID, actualizado: true }; }
    const id = reId_();
    nlAgregar_(ss, RE_HOJA, { ID: id, Fecha: "'" + reAhora_(), Tipo: 'Seguimiento', WhatsApp: "'" + wa, Nombre: String(b.nombre || '').trim(), Motivo: consulta, Estado: 'Pendiente' }, 'ID');
    return { ok: true, id };
  });
}

// ── Sin depender de la IA: botLocal_ (Bot.gs) llama a esto con cada mensaje que llega.
// Si el mensaje pregunta precio, turno o lugar por algo concreto del local, queda anotado como consulta.
// Si después reserva, pide o saca turno, reElegir_ lo marca "Reservó solo" y no se le escribe.
const RE_INTENCION = /cuanto|precio|sale|cuesta|valor|turno|horario|lugar|disponib|reserv|mesa para|tenes para|hay para/;
function reTema_(texto, nombres) {
  const t = botNorm_(texto); if (!RE_INTENCION.test(t)) return '';
  let mejor = '', puntos = 0;
  nombres.forEach(n => {
    const pal = botNorm_(n).split(/[^a-z0-9]+/).filter(w => w.length > 3);
    const hits = pal.filter(w => t.indexOf(w) >= 0).length;
    if (hits && hits / pal.length >= 0.5 && hits > puntos) { puntos = hits; mejor = n; }
  });
  if (mejor) return mejor.charAt(0).toLowerCase() + mejor.slice(1);
  return /reserv|mesa para|lugar para/.test(t) ? 'una reserva' : '';
}
function reAnotar_(R, ss, wa, b) {
  if (!wa || !b || !b.texto || !tuSi_(botCfg_(ss).reactivador)) return;
  const nombres = R.rubro === 'turnos' ? nlLeer_(ss, 'Servicios').map(r => String(r.Servicio || '')).filter(Boolean)
    : nlLeer_(ss, 'Menú').map(r => String(r.Plato || r.Nombre || r['Ítem'] || '')).filter(Boolean);
  const tema = reTema_(b.texto, nombres);
  if (tema) reConsulta_(R, { whatsapp: wa, nombre: b.nombre || '', consulta: tema });
}

// ── Núcleo sin Google: decide a quién escribir hoy. Se prueba en pruebas/reactivador.test.js ──
// c = { ahora (ms), registro: [{ID, Fecha, Tipo, WhatsApp, Nombre, Motivo, Estado, Escrito}],
//       volvio(wa, desdeMs) → bool, bloqueado(wa) → bool, volver: [{wa, nombre, motivo, dias, servicio}], tope }
// Devuelve { enviar: [...], cambios: [{ID, Estado, Resultado?}] }
function reElegir_(c) {
  const enviar = [], cambios = [], escritoHace = {};
  c.registro.forEach(r => {
    const t = reMs_(r.Escrito); if (!t) return;
    const wa = botTel_(r.WhatsApp); escritoHace[wa] = Math.max(escritoHace[wa] || 0, t);
  });
  const reciente = wa => escritoHace[wa] && c.ahora - escritoHace[wa] < RE_ENTRE_DIAS * 864e5;

  // 1) Lo que ya se escribió: ¿volvió?
  c.registro.filter(r => r.Estado === 'Escrito').forEach(r => {
    const t = reMs_(r.Escrito), wa = botTel_(r.WhatsApp);
    if (c.volvio(wa, t)) cambios.push({ ID: r.ID, Estado: 'Volvió', Resultado: 'Reservó o pidió después del mensaje' });
    else if (c.ahora - t > 14 * 864e5) cambios.push({ ID: r.ID, Estado: 'Sin respuesta' });
  });

  // 2) Seguimientos pendientes
  c.registro.filter(r => r.Tipo === 'Seguimiento' && r.Estado === 'Pendiente').forEach(r => {
    const t = reMs_(r.Fecha), wa = botTel_(r.WhatsApp), edad = c.ahora - t;
    if (!t || !wa) return;
    if (c.volvio(wa, t)) return cambios.push({ ID: r.ID, Estado: 'Reservó solo' });
    if (c.bloqueado(wa)) return cambios.push({ ID: r.ID, Estado: 'Baja' });
    if (edad > RE_VENCE_DIAS * 864e5) return cambios.push({ ID: r.ID, Estado: 'Vencido' });
    if (edad < RE_ESPERA_H * 36e5 || reciente(wa)) return;
    if (enviar.length >= c.tope) return;
    enviar.push({ id: r.ID, tipo: 'seguimiento', wa, nombre: reNombre_(r.Nombre), motivo: r.Motivo });
    escritoHace[wa] = c.ahora;
  });

  // 3) Clientes que no vuelven. Si ya tiene una fila Pendiente (por ejemplo, n8n no llegó a mandarla) se reusa.
  const pendiente = {};
  c.registro.filter(r => r.Tipo === 'Volver' && r.Estado === 'Pendiente').forEach(r => {
    const wa = botTel_(r.WhatsApp), t = reMs_(r.Fecha);
    if (c.volvio(wa, t)) cambios.push({ ID: r.ID, Estado: 'Reservó solo' });
    else if (c.ahora - t > RE_VENCE_DIAS * 864e5) cambios.push({ ID: r.ID, Estado: 'Vencido' });
    else pendiente[wa] = r.ID;
  });
  c.volver.forEach(v => {
    const wa = botTel_(v.wa);
    if (!wa || reciente(wa) || enviar.length >= c.tope) return;
    if (c.bloqueado(wa)) { if (pendiente[wa]) cambios.push({ ID: pendiente[wa], Estado: 'Baja' }); return; }
    enviar.push({ id: pendiente[wa] || '', tipo: 'volver', wa, nombre: reNombre_(v.nombre), motivo: v.motivo, dias: v.dias, servicio: v.servicio || '' });
    escritoHace[wa] = c.ahora;
  });
  return { enviar, cambios };
}
function reNombre_(s) { const n = String(s || '').trim().split(/\s+/)[0] || ''; return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : ''; }

// ── Datos de cada rubro para reElegir_ ──
function reContexto_(R, ss, cfg) {
  const ahora = Date.now(), clientes = nlLeer_(ss, 'Clientes'), bajas = {};
  clientes.forEach(r => {
    if (tuSi_(r.Baja) || /^(no|baja)$/i.test(String(r.Consentimiento || r['Acepta mensajes'] || '').trim())) bajas[botTel_(r.WhatsApp)] = 1;
  });
  const bloqueado = wa => !!bajas[wa] || botPausa_(R.slug, wa) > 0;
  const nombreDe = {}; clientes.forEach(r => { if (r.Nombre) nombreDe[botTel_(r.WhatsApp)] = r.Nombre; });
  let volvio, volver = [];
  if (R.rubro === 'turnos') {
    const turnos = nlLeer_(ss, 'Turnos');
    volvio = (wa, desde) => {
      const d = Utilities.formatDate(new Date(desde), NL_TZ, 'yyyy-MM-dd');
      return tuHistorial_(turnos, wa, '').some(t => t.iso >= d && !/cancel|no vino/i.test(t.estado));
    };
    const D = tuDatos_(ss), v = tuVolver_(ss, D);
    volver = (v.volver || []).map(x => ({ wa: x.wa, nombre: x.nombre, dias: x.hace, servicio: x.servicio,
      motivo: x.servicio + (x.prof ? ' con ' + x.prof : '') + ' · hace ' + x.hace + ' días (vuelve cada ' + x.cada + ')' }));
  } else {
    const pedidos = ppPedidos_(ss, 0).filter(p => p.wa && !p.cancelado), reservas = nlLeer_(ss, 'Reservas'), ult = {};
    pedidos.forEach(p => { ult[p.wa] = Math.max(ult[p.wa] || 0, p.t); });
    reservas.forEach(r => { const wa = botTel_(r.WhatsApp), t = reMs_(r.Fecha); if (wa && t && !/cancel|no vino/i.test(r.Estado || '')) ult[wa] = Math.max(ult[wa] || 0, t); });
    volvio = (wa, desde) => (ult[wa] || 0) >= desde - 6e4;
    const dias = +cfg.reactivador_dias || RE_VOLVER_RESTO;
    clientes.forEach(r => {
      const wa = botTel_(r.WhatsApp), u = ult[wa]; if (!wa || !u) return;
      const hace = Math.floor((ahora - u) / 864e5);
      if (hace >= dias && hace <= 180) volver.push({ wa, nombre: r.Nombre, dias: hace, motivo: 'Último pedido o reserva hace ' + hace + ' días' });
    });
    volver.sort((a, b) => a.dias - b.dias);
  }
  const registro = nlLeer_(ss, RE_HOJA).map(r => Object.assign(r, { Nombre: r.Nombre || nombreDe[botTel_(r.WhatsApp)] || '' }));
  return { ahora, registro, volvio, bloqueado, volver, tope: +cfg.reactivador_tope || RE_TOPE };
}

// ── bot_reactivar_lista: lo que n8n tiene que mandar hoy. Deja anotadas las filas nuevas como Pendiente ──
function reLista_(b) {
  const slug = String(b.slug || '').toLowerCase().trim(), out = [], resumen = [];
  botLocales_().filter(L => L.bot && L.wa_id && (!slug || L.slug === slug)).forEach(L => {
    try {
      const ss = SpreadsheetApp.openById(L.sheet), cfg = botCfg_(ss);
      if (!tuSi_(cfg.reactivador)) return;
      botLock_(() => {
        reHoja_(ss);
        const r = reElegir_(reContexto_(L, ss, cfg)), local = cfg.nombre_local || L.nombre || L.slug;
        r.cambios.forEach(x => nlActualizar_(ss, RE_HOJA, 'ID', x, false));
        r.enviar.forEach(m => {
          if (!m.id) { m.id = reId_(); nlAgregar_(ss, RE_HOJA, { ID: m.id, Fecha: "'" + reAhora_(), Tipo: 'Volver', WhatsApp: "'" + m.wa, Nombre: m.nombre, Motivo: m.motivo, Estado: 'Pendiente' }, 'ID'); }
          out.push(reMensaje_(L, local, m));
        });
        resumen.push({ slug: L.slug, local, mensajes: r.enviar.length, cambios: r.cambios.length });
      });
    } catch (e) { console.error(L.slug, e && e.stack || e); resumen.push({ slug: L.slug, error: String(e && e.message || e).slice(0, 120) }); }
  });
  return { ok: true, mensajes: out, resumen };
}

// Arma la plantilla de Meta (variables en orden) y el texto de vista previa.
function reMensaje_(L, local, m) {
  const nombre = m.nombre || 'de nuevo'; // sin nombre queda "Hola de nuevo, cómo va?"
  let plantilla, variables, texto;
  if (m.tipo === 'seguimiento') {
    plantilla = RE_PLANTILLAS.seguimiento; variables = [nombre, local, m.motivo];
    texto = 'Hola ' + nombre + ', cómo va? Te escribo de ' + local + ' por tu consulta de ' + m.motivo + '. Si querés, te paso los horarios libres de esta semana y te guardo uno. Si no querés que te escribamos, respondé BAJA.';
  } else if (L.rubro === 'turnos') {
    const serv = m.servicio ? m.servicio.charAt(0).toLowerCase() + m.servicio.slice(1) : 'último turno';
    plantilla = RE_PLANTILLAS.volver; variables = [nombre, String(m.dias), serv, local];
    texto = 'Hola ' + nombre + '! Ya pasaron ' + m.dias + ' días desde tu ' + serv + ' en ' + local + '. Si querés repetirlo, contestá este mensaje y te paso los horarios libres. Si no querés más recordatorios, respondé BAJA.';
  } else {
    plantilla = RE_PLANTILLAS.volver_resto; variables = [nombre, local];
    texto = 'Hola ' + nombre + '! Hace un tiempo que no te vemos por ' + local + '. Si se te antoja, contestá este mensaje y te tomamos el pedido o la reserva. Si no querés más mensajes, respondé BAJA.';
  }
  return { slug: L.slug, wa_id: L.wa_id, id: m.id, tipo: m.tipo, para: m.wa, plantilla, idioma: 'es_AR', variables, texto };
}

// ── bot_reactivar_marcar: n8n avisa si el mensaje salió ──
function reMarcar_(R, b) {
  const id = String(b.id || '').trim(); if (!id) return { ok: false, error: 'Falta el id.' };
  const ss = SpreadsheetApp.openById(R.sheet), ok = b.ok === true || b.ok === 'true';
  const fila = nlActualizar_(ss, RE_HOJA, 'ID', ok ? { ID: id, Estado: 'Escrito', Escrito: "'" + reAhora_() } : { ID: id, Estado: 'Falló', Resultado: String(b.error || '').slice(0, 120) }, false);
  if (ok && R.rubro === 'turnos') {
    const r = nlLeer_(ss, RE_HOJA).find(x => x.ID === id);
    if (r && r.Tipo === 'Volver') try { nlActualizar_(ss, 'Clientes', 'WhatsApp', { WhatsApp: botTel_(r.WhatsApp), 'Último aviso': Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy') }, false); } catch (e) { console.log(e); }
  }
  return { ok: !!fila };
}

// ── Para probar desde el editor: muestra qué saldría hoy para una demo, sin mandar nada ──
function probarReactivador() {
  const r = reLista_({ slug: 'salvia-estetica' });
  console.log(JSON.stringify(r, null, 2));
}
// Prende el Nivel 3 en las demos (Configuración › reactivador = Sí). No manda nada: el envío lo hace n8n.
function reactivadorDemos() {
  ['salvia-estetica', 'estudio-bruma', 'barberia-fierro', 'la-esquina'].forEach(slug => {
    const L = botLocales_().find(x => x.slug === slug); if (!L) return;
    const ss = SpreadsheetApp.openById(L.sheet);
    ['reactivador', 'reactivador_tope'].forEach((k, i) => nlActualizar_(ss, 'Configuración', 'Clave', { Clave: k, Valor: i ? 15 : 'Sí' }, true));
    reHoja_(ss);
  });
}
