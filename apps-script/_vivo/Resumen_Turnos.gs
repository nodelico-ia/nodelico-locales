// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Resumen de cada noche para negocios con turnos
// Cómo le fue hoy + la agenda de mañana por profesional. Lo llama enviarResumenesDelDia().
// ════════════════════════════════════════════════════════════════════════════

function rtResumen_(sheetId, hoyIso) {
  const ss = SpreadsheetApp.openById(sheetId), D = tuDatos_(ss);
  const hoy = hoyIso || tuHoy_(), man = tuSumarDias_(hoy, 1);
  const turnos = nlLeer_(ss, 'Turnos').filter(r => r.ID).map(r => ({
    iso: tuIsoDe_(r.Fecha), hora: tuHora_(Math.max(tuMin_(r.Hora), 0)), dur: tuNum_(r['Duración (min)']) || 30,
    servicio: r.Servicio || '', prof: String(r.Profesional || '').trim(), nombre: r.Nombre || '',
    precio: tuNum_(r.Precio), estado: String(r.Estado || 'Confirmado'), notas: r.Notas || '', origen: r.Origen || ''
  }));
  // Hoy
  const deHoy = turnos.filter(t => t.iso === hoy);
  const llego = deHoy.filter(t => /lleg/i.test(t.estado)), novino = deHoy.filter(t => /no vino/i.test(t.estado)), cancel = deHoy.filter(t => /cancel/i.test(t.estado));
  const pend = deHoy.filter(t => /^confirmado$/i.test(t.estado));
  const ops = nlLeer_(ss, 'Opiniones').filter(r => r.ID && tuIsoDe_(r['Fecha y hora']) === hoy).map(r => ({ e: tuNum_(r.Estrellas), c: r.Comentario || '', p: r.Profesional || '' }));
  const nuevos = turnos.filter(t => t.iso > hoy && /p[aá]gina/i.test(t.origen)).length; // reservados online, a futuro
  // Mañana
  const O = tuOcupado_(ss, man, man), dia = tuDiaSemana_(man);
  const agenda = D.profes.map(p => {
    const ts = turnos.filter(t => t.iso === man && t.prof === p.nombre && !/cancel/i.test(t.estado)).sort((a, b) => a.hora < b.hora ? -1 : 1);
    const rangos = p.dias[dia] || [];
    const bloq = O.bloq.filter(b => b.p === 'Todos' || b.p === p.nombre);
    let libre = 0;
    rangos.forEach(r => { for (let m = r[0]; m < r[1]; m += 15) if (tuLibre_(O, man, p.nombre, m, m + 15)) libre += 15; });
    return { nombre: p.nombre, horario: rangos.map(r => tuHora_(r[0]) + '–' + tuHora_(r[1])).join(', '), turnos: ts, libreMin: libre, bloqueado: bloq.length > 0 };
  });
  const sinProf = turnos.filter(t => t.iso === man && !/cancel/i.test(t.estado) && D.profes.every(p => p.nombre !== t.prof));
  const totMan = agenda.reduce((s, a) => s + a.turnos.length, 0) + sinProf.length;
  return {
    local: D.cfg.nombre_local || ss.getName(), email: String(D.cfg.email_resumen || '').trim(),
    hoy: tuEtiqueta_(hoy), manana: tuEtiqueta_(man),
    hecho: { total: deHoy.length - cancel.length, llego: llego.length, novino: novino.map(t => t.nombre), cancel: cancel.length, pend: pend.length, plata: llego.reduce((s, t) => s + t.precio, 0) },
    caja: typeof cjResumenDia_ === 'function' ? cjResumenDia_(ss, hoy) : null, // Caja_Turnos.gs
    ops: ops, promedio: ops.length ? ops.reduce((s, o) => s + o.e, 0) / ops.length : 0, nuevosOnline: nuevos,
    agenda: agenda, sinProf: sinProf, totMan: totMan,
    plataMan: agenda.reduce((s, a) => s + a.turnos.reduce((x, t) => x + t.precio, 0), 0) + sinProf.reduce((x, t) => x + t.precio, 0)
  };
}

function rtHtml_(R, prueba) {
  const acc = '#8E5A6B', mut = '#6B625B';
  const fila = (a, b) => '<tr><td style="padding:6px 0;color:' + mut + '">' + a + '</td><td style="padding:6px 0;text-align:right;font-weight:600">' + b + '</td></tr>';
  const bloque = (t, c) => '<div style="margin:20px 0 0"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:' + acc + ';font-weight:700;margin-bottom:8px">' + t + '</div>' + c + '</div>';
  const horas = m => { const h = Math.floor(m / 60), r = m % 60; return (h ? h + ' h' : '') + (r ? (h ? ' ' : '') + r + ' min' : '') || '0 h'; };
  let h = '<div style="font-family:Helvetica,Arial,sans-serif;background:#F6F0EC;padding:24px"><div style="max-width:540px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #EDE3DD">';
  h += '<div style="background:#2B2622;color:#fff;padding:20px 22px"><div style="font-size:12px;opacity:.7">' + (prueba ? '[PRUEBA] ' : '') + 'Resumen del ' + R.hoy + '</div><div style="font-size:20px;font-weight:700;margin-top:4px">' + rsEsc_(R.local) + '</div>' +
    '<div style="font-size:14px;margin-top:10px;opacity:.9">Mañana: <b>' + R.totMan + ' turno' + (R.totMan === 1 ? '' : 's') + '</b>' + (R.plataMan ? ' · ' + rsPlata_(R.plataMan) + ' estimado' : '') + '</div></div><div style="padding:4px 22px 22px">';

  // Agenda de mañana
  let ag = '';
  R.agenda.forEach(a => {
    ag += '<div style="margin:0 0 14px"><table style="width:100%;border-collapse:collapse;border-bottom:1px solid #EDE3DD;margin-bottom:6px"><tr><td style="font-size:14px;font-weight:700;padding-bottom:4px">' + rsEsc_(a.nombre) + '</td>' +
      '<td style="color:' + mut + ';font-size:12px;text-align:right;padding-bottom:4px">' + (a.horario ? a.horario + (a.turnos.length ? ' · ' + horas(a.libreMin) + ' libres' : '') : 'No trabaja') + '</td></tr></table>';
    if (a.bloqueado) ag += '<div style="font-size:12px;color:' + mut + ';margin-bottom:4px">Tiene horarios bloqueados.</div>';
    ag += a.turnos.length ? a.turnos.map(t => '<div style="font-size:14px;line-height:1.5;margin:2px 0"><b style="display:inline-block;width:48px">' + t.hora + '</b>' + rsEsc_(t.servicio) + ' <span style="color:' + mut + '">· ' + rsEsc_(t.nombre) + '</span>' + (t.notas ? '<div style="margin-left:48px;font-size:12px;color:' + mut + '">' + rsEsc_(t.notas) + '</div>' : '') + '</div>').join('')
      : (a.horario ? '<div style="font-size:13px;color:' + mut + '">Sin turnos todavía. Tiene ' + horas(a.libreMin) + ' libres para ofrecer.</div>' : '');
    ag += '</div>';
  });
  if (R.sinProf.length) ag += '<div style="font-size:13px;padding:10px 12px;background:#FBEDEA;border-radius:10px">' + R.sinProf.length + ' turno(s) sin profesional asignado. Revisalos en el panel.</div>';
  h += bloque('Agenda de mañana · ' + R.manana, ag || '<div style="font-size:14px;color:' + mut + '">No hay profesionales cargados.</div>');

  // Cómo fue hoy
  const H = R.hecho;
  h += bloque('Cómo fue hoy', H.total || H.cancel ? '<table style="width:100%;border-collapse:collapse;font-size:14px">' +
    fila('Atendidos', H.llego + ' de ' + H.total) + (H.plata ? fila('Cobrado (estimado)', rsPlata_(H.plata)) : '') +
    (H.novino.length ? fila('No vinieron', H.novino.length) : '') + (H.cancel ? fila('Cancelados', H.cancel) : '') +
    (R.nuevosOnline ? fila('Turnos futuros sacados por la página', R.nuevosOnline) : '') + '</table>' +
    (H.pend ? '<div style="font-size:12px;color:' + mut + ';margin-top:6px">Quedaron ' + H.pend + ' turno(s) sin marcar como Llegó o No vino.</div>' : '') +
    (H.novino.length ? '<div style="font-size:12px;color:' + mut + ';margin-top:6px">No vinieron: ' + H.novino.map(rsEsc_).join(', ') + '. Puede valer la pena escribirles para reprogramar.</div>' : '')
    : '<div style="font-size:14px;color:' + mut + '">Hoy no hubo turnos.</div>');

  if (R.caja) { const C = R.caja; // Caja_Turnos.gs: lo cobrado de verdad
    h += bloque('Caja de hoy', '<table style="width:100%;border-collapse:collapse;font-size:14px">' + fila('Cobrado', rsPlata_(C.cobrado + C.propinas)) +
      Object.keys(C.porMedio).map(m => fila('&nbsp;&nbsp;' + rsEsc_(m), rsPlata_(C.porMedio[m]))).join('') + (C.propinas ? fila('Propinas (de los profesionales)', rsPlata_(C.propinas)) : '') +
      (C.productos ? fila('Productos vendidos', rsPlata_(C.productos)) : '') + (C.gastos ? fila('Gastos', rsPlata_(C.gastos)) : '') +
      fila('Cierre de caja', C.cerrada ? (C.dif ? (C.dif < 0 ? 'faltaron ' : 'sobraron ') + rsPlata_(Math.abs(C.dif)) : 'justo') : 'sin cerrar') + '</table>' +
      (C.sinCobrar ? '<div style="font-size:12px;color:' + mut + ';margin-top:6px">' + C.sinCobrar + ' turno(s) atendido(s) sin cobrar en el panel.</div>' : '')); }
  if (R.ops.length) h += bloque('Opiniones de hoy', '<table style="width:100%;border-collapse:collapse;font-size:14px">' + fila('Recibidas', R.ops.length) + fila('Promedio', R.promedio.toFixed(1).replace('.', ',') + ' ★') + '</table>' +
    R.ops.filter(o => o.e <= 3).map(o => '<div style="margin-top:8px;padding:10px 12px;background:#FBEDEA;border-radius:10px;font-size:13px">' + o.e + ' ★' + (o.p ? ' · ' + rsEsc_(o.p) : '') + (o.c ? '<br>“' + rsEsc_(o.c) + '”' : '') + '</div>').join(''));
  h += '</div></div><div style="max-width:540px;margin:10px auto 0;font-size:11px;color:#9A9089;text-align:center">Hecho con Nodelico</div></div>';
  return h;
}

// Manda el resumen de cada local de turnos. Devuelve la lista de enviados.
function rtEnviarTodos_(real, yo) {
  const enviados = [], L = tuLocales_();
  Object.keys(L).forEach(slug => {
    try {
      const R = rtResumen_(L[slug].sheet), para = real ? R.email : yo;
      if (!para) { console.log(slug + ': sin email_resumen, no se manda'); return; }
      MailApp.sendEmail({ to: para, name: 'Nodelico', subject: (real ? '' : '[PRUEBA] ') + 'Mañana ' + R.totMan + ' turno' + (R.totMan === 1 ? '' : 's') + ' · ' + R.local,
        htmlBody: rtHtml_(R, !real), body: R.local + ': hoy ' + R.hecho.llego + ' atendidos. Mañana ' + R.totMan + ' turnos.' });
      enviados.push(slug + ' → ' + (real ? para : 'cuenta Nodelico'));
    } catch (e) { console.error(slug + ': ' + e); }
  });
  return enviados;
}

// Ver el resumen de la demo en el log, sin mandar nada.
function probarResumenTurnos() { Logger.log(JSON.stringify(rtResumen_(nlProp_('TURNOS_DEMO_ID')))); }
// Mandar solo el de turnos ahora, a la cuenta de Nodelico.
function mandarResumenTurnosPrueba() { Logger.log(rtEnviarTodos_(false, Session.getEffectiveUser().getEmail()).join(', ') || 'ninguno'); }
