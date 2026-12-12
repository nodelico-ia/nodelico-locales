// ═══ Bot de WhatsApp (n8n) ═══════════════════════════════════════════════
// Un solo asistente para todos los locales. n8n llama a estas acciones con la clave BOT_CLAVE
// (Script Property; en n8n vive en una credencial). Todo lo que el bot hace pasa por acá,
// así valida lo mismo que la página: horarios, precios de la planilla, turnos libres.
//
// Acciones: bot_local, bot_reservar, bot_pedido, bot_disponible, bot_turno, bot_mis_turnos,
//           bot_cancelar_reserva, bot_derivar, bot_retomar.

const BOT_DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const BOT_PAUSA_HORAS = 12;

function botInterceptar_(e, b) {
  const acc = String(b.accion || '');
  if (!/^bot_/.test(acc)) return null;
  let r;
  const clave = nlProp_('BOT_CLAVE'), dada = String(((e && e.parameter) || {}).clave || b.clave || '');
  if (!clave || dada !== clave) r = { ok: false, error: 'Clave del bot inválida.' };
  else {
    try { r = botCanal_(acc, b) || botManejar_(acc, b); if (r && r.ok) botCanalDespues_(acc, b, r); if (typeof cbTrasBot_ === 'function') try { r = cbTrasBot_(acc, b, r) || r; } catch (x) { console.log('cbTrasBot_: ' + x); } }
    catch (err) { console.error(err && err.stack || err); r = { ok: false, error: 'Algo falló en el servidor: ' + String(err && err.message || err).slice(0, 120) }; }
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function botManejar_(acc, b) {
  if (acc === 'bot_local') return botLocal_(b);
  if (acc === 'bot_reactivar_lista') return reLista_(b); // Reactivador.gs (Nivel 3)
  const R = botRegistro_(b);
  if (!R) return { ok: false, error: 'No encontramos este local.' };
  if (acc === 'bot_derivar') return botDerivar_(R, b);
  if (acc === 'bot_retomar') { botPausa_(R.slug, botPk_(b), 0); return { ok: true }; }
  if (acc === 'bot_consulta' || acc === 'bot_reactivar_marcar') return reManejar_(acc, b, R); // Reactivador.gs
  if (R.rubro === 'turnos') {
    if (/^bot_clase/.test(acc) && typeof clBot_ === 'function') return clBot_(R, acc, b); // Clases.gs
    if (acc === 'bot_disponible') return botDisponible_(R, b);
    if (acc === 'bot_turno') return botTurno_(R, b);
    if (acc === 'bot_mis_turnos') return botMisTurnos_(R, b);
    if (acc === 'bot_carta_pdf') return mlBot_(acc, R, b); // lista de precios en PDF
  } else {
    if (acc === 'bot_reservar') return botReservar_(R, b);
    if (acc === 'bot_pedido') return botPedido_(R, b);
    if (acc === 'bot_mis_turnos') return botMisReservas_(R, b);
    if (acc === 'bot_cancelar_reserva') return botCancelarReserva_(R, b);
    if (acc === 'bot_carta_pdf' || acc === 'bot_envio') return mlBot_(acc, R, b);
  }
  return { ok: false, error: 'Esa acción no existe para este rubro.' };
}

// ── Registro de locales: busca por número de WhatsApp (phone_number_id de Meta) o por slug ──
function botLocales_() {
  const cache = CacheService.getScriptCache(), c = cache.get('bot_locales');
  if (c) return JSON.parse(c);
  const id = nlProp_('LOCALES_ID'), out = [];
  if (id) nlLeer_(SpreadsheetApp.openById(id), 'Locales').forEach(r => {
    const slug = String(r.Slug || '').toLowerCase().trim();
    if (!slug || !r.Planilla || /^no$/i.test(String(r.Activo || ''))) return;
    out.push({ slug, sheet: String(r.Planilla).trim(), cid: String(r.Comercio_ID || '').trim(),
      rubro: /^turnos$/i.test(String(r.Rubro || '').trim()) ? 'turnos' : 'restaurante',
      wa_id: String(r.WhatsApp_ID || '').trim(), ig_id: String(r.Instagram_ID || '').replace(/\D/g, ''), bot: tuSi_(r.Bot_activo), nombre: String(r.Nombre || r.Local || '').trim() });
  });
  cache.put('bot_locales', JSON.stringify(out), 300);
  return out;
}
function botRegistro_(b) {
  const L = botLocales_(), wa = String(b.wa_id || '').trim(), slug = String(b.slug || '').toLowerCase().trim();
  const ig = /^ig:/i.test(wa) ? wa.replace(/\D/g, '') : '';
  if (ig) return L.find(x => x.ig_id && x.ig_id === ig) || null;
  return (wa && L.find(x => x.wa_id && x.wa_id === wa)) || (slug && L.find(x => x.slug === slug)) || null;
}

// ── Pausa: cuando una persona del local toma la conversación, el bot no contesta por 12 horas ──
function botPausa_(slug, wa, horas) {
  const p = PropertiesService.getScriptProperties(), k = 'bp_' + slug + '_' + String(wa || '').replace(/\D/g, '');
  if (horas === undefined) { const v = +p.getProperty(k) || 0; return v > Date.now() ? v : 0; }
  if (!horas) { p.deleteProperty(k); return 0; }
  const all = p.getProperties(), ahora = Date.now();
  Object.keys(all).forEach(x => { if (/^bp_/.test(x) && +all[x] < ahora) p.deleteProperty(x); });
  const hasta = ahora + horas * 3600000; p.setProperty(k, String(hasta)); return hasta;
}

// ── Utilidades de fechas ──
function botAhora_() { return Utilities.formatDate(new Date(), NL_TZ, 'dd/MM/yyyy HH:mm'); }
function botIso_(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) return '';
  let y = m[3] ? +m[3] : +tuHoy_().slice(0, 4); if (y < 100) y += 2000;
  return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}
function botDdmm_(iso) { const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function botCalendario_(n) {
  const h = tuHoy_(), out = [];
  for (let i = 0; i < n; i++) { const d = tuSumarDias_(h, i); out.push((i === 0 ? 'hoy ' : i === 1 ? 'mañana ' : '') + BOT_DIAS[tuDiaSemana_(d)].toLowerCase() + ' ' + botDdmm_(d)); }
  return out.join(' · ');
}
function botNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
function botBuscarNombre_(lista, txt) {
  const t = botNorm_(txt); if (!t) return null;
  return lista.find(x => botNorm_(x) === t) || lista.find(x => botNorm_(x).indexOf(t) >= 0) || lista.find(x => t.indexOf(botNorm_(x)) >= 0) || null;
}
function botTel_(v) {
  let d = String(v || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10) d = '549' + d; else if (d.length === 12 && /^54(?!9)/.test(d)) d = '549' + d.slice(2);
  return d.slice(0, 15);
}
function botCfg_(ss) { const c = {}; nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) c[r.Clave] = r.Valor; }); return c; }
function botPagina_(slug) { return nlLinkLocal_(nlProp_('PUB_URL') || 'https://nodelico-ia.github.io/nodelico-locales/', slug); }

// ── bot_local: qué local es, si el bot está prendido y todo lo que necesita saber para contestar ──
function botLocal_(b) {
  const R = botRegistro_(b);
  if (!R) return { ok: true, existe: false };
  const wa = botTel_(b.whatsapp), pk = botPk_(b);
  const pedido = botBajaAlta_(R, b, pk);
  if (pedido && pedido.baja) return { ok: true, existe: true, slug: R.slug, rubro: R.rubro, activo: R.bot, pausado: true, pausado_hasta: '', canal: b.canal, aviso: pedido.aviso };
  const pausa = pk ? botPausa_(R.slug, pk) : 0;
  const ss = SpreadsheetApp.openById(R.sheet);
  const base = { ok: true, existe: true, slug: R.slug, rubro: R.rubro, activo: R.bot, pausado: !!pausa, canal: b.canal, aviso: pedido && pedido.aviso || '', tiene_contacto: !!wa,
    pausado_hasta: pausa ? Utilities.formatDate(new Date(pausa), NL_TZ, 'dd/MM HH:mm') : '' };
  if (typeof brModo_ === 'function') base.respuesta = brModo_(ss); // pausa humana o inmediata (ver "Velocidad de respuesta" al final)
  if (!R.bot || pausa) return base;
  if (wa && typeof reAnotar_ === 'function') try { reAnotar_(R, ss, wa, b); } catch (e) { console.log(e); } // Reactivador.gs (Nivel 3)
  if (wa && typeof imAnotar_ === 'function') try { imAnotar_(R, ss, wa, b); } catch (e) { console.log('im anotar: ' + e); } // Inmobiliaria.gs
  const x = R.rubro === 'turnos' ? botContextoTurnos_(R, ss) : botContextoResto_(R, ss);
  if (R.rubro === 'turnos' && typeof clBotContexto_ === 'function') try { clBotContexto_(ss, x, R.slug); } catch (e) { console.log('clases bot: ' + e); }
  if (wa) x.cliente = botCliente_(ss, wa, R.rubro);
  return Object.assign(base, x);
}

function botCliente_(ss, wa, rubro) {
  const c = nlLeer_(ss, 'Clientes').find(r => botTel_(r.WhatsApp) === wa);
  if (!c) return { conocido: false };
  const o = { conocido: true, nombre: String(c.Nombre || '').split(' ')[0] };
  if (rubro !== 'turnos' && c.Visitas) o.visitas = c.Visitas;
  return o;
}

function botContextoResto_(R, ss) {
  const cfg = botCfg_(ss), si = v => tuSi_(v), hora = v => { const m = String(v || '').match(/(\d{1,2}):(\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; };
  const hoyIso = tuHoy_(), lineas = [];
  const hor = {}; nlLeer_(ss, 'Horarios').forEach(r => { if (r['Día']) hor[r['Día']] = r; });
  const semana = BOT_DIAS.slice(1).map(d => {
    const r = hor[d]; if (!r || !si(r.Abre)) return d + ': cerrado';
    const t = [['Mediodía desde', 'Mediodía hasta'], ['Noche desde', 'Noche hasta']].map(p => hora(r[p[0]]) && hora(r[p[1]]) ? hora(r[p[0]]) + ' a ' + hora(r[p[1]]) : '').filter(Boolean);
    return d + ': ' + (t.length ? t.join(' y ') : 'cerrado');
  });
  const fechas = nlLeer_(ss, 'Fechas_Especiales').map(r => ({ iso: tuIsoDe_(r.Fecha), que: r['Qué pasa'] || '', det: r.Detalle || '' }))
    .filter(f => f.iso && f.iso >= hoyIso && f.iso <= tuSumarDias_(hoyIso, 45)).map(f => botDdmm_(f.iso) + ': ' + f.que + (f.det ? ' (' + f.det + ')' : ''));
  const menu = nlLeer_(ss, 'Menú').filter(r => String(r.Plato || '').trim());
  const cats = {}; menu.forEach(r => { const c = String(r['Categoría'] || 'Otros'); (cats[c] = cats[c] || []).push(r); });
  const carta = Object.keys(cats).map(c => '*' + c + '*\n' + cats[c].map(r => '- ' + String(r.Plato).trim() + ' — ' + tuPlata_(tuNum_(r.Precio)) +
    (r['Descripción'] ? ' — ' + r['Descripción'] : '') + (r.Etiquetas ? ' [' + r.Etiquetas + ']' : '') + (si(r.Disponible) ? '' : ' (HOY NO HAY)')).join('\n')).join('\n');
  const espacios = nlLeer_(ss, 'Espacios').map(r => Object.keys(r).filter(k => k !== 'row_number' && r[k] !== '' && r[k] !== 'FALSE').map(k => k + ': ' + r[k]).join(', ')).filter(Boolean);
  const preguntas = nlLeer_(ss, 'Preguntas').map(r => { const ks = Object.keys(r).filter(k => k !== 'row_number' && k !== 'Comercio_ID'); return ks.map(k => r[k]).filter(Boolean).join(' → '); }).filter(Boolean);
  const pdd = cfg.plato_del_dia && String(cfg.novedades_fecha || '') === botDdmm_(hoyIso) ? cfg.plato_del_dia + (cfg.plato_del_dia_precio ? ' (' + tuPlata_(tuNum_(cfg.plato_del_dia_precio)) + ')' : '') : '';
  const aviso = cfg.aviso_del_dia && String(cfg.novedades_fecha || '') === botDdmm_(hoyIso) ? cfg.aviso_del_dia : '';
  lineas.push('LOCAL: ' + (cfg.nombre_local || R.slug) + (cfg.tipo_negocio ? ' (' + cfg.tipo_negocio + ')' : ''));
  if (cfg.direccion) lineas.push('Dirección: ' + cfg.direccion + (cfg.link_maps ? ' · Mapa: ' + cfg.link_maps : ''));
  if (cfg.instagram) lineas.push('Instagram: ' + cfg.instagram);
  lineas.push('Página con la carta y fotos: ' + botPagina_(R.slug));
  lineas.push('\nHORARIOS\n' + semana.join('\n'));
  if (fechas.length) lineas.push('\nFECHAS ESPECIALES\n' + fechas.join('\n'));
  if (pdd || aviso) lineas.push('\nHOY' + (pdd ? '\nPlato del día: ' + pdd : '') + (aviso ? '\nAviso: ' + aviso : ''));
  lineas.push('\nCARTA (precios en pesos; solo existe lo que está acá)\n' + (carta || 'Sin carta cargada.'));
  const mods = { reservas: si(cfg.mod_reservas), pedidos: si(cfg.mod_pedidos), consultas: si(cfg.mod_consultas ?? 'Sí') };
  if (mods.reservas) lineas.push('\nRESERVAS\nHasta ' + (tuNum_(cfg.reserva_max_personas) || 12) + ' personas por WhatsApp; grupos más grandes los ve el encargado.' +
    (tuNum_(cfg.reserva_anticipacion_horas) ? ' Con ' + tuNum_(cfg.reserva_anticipacion_horas) + ' h de anticipación como mínimo.' : '') +
    (tuNum_(cfg.reserva_tolerancia_min) ? ' Tolerancia: ' + tuNum_(cfg.reserva_tolerancia_min) + ' minutos.' : '') + (espacios.length ? '\nSectores: ' + espacios.join(' | ') : ''));
  if (mods.pedidos) lineas.push('\nPEDIDOS (delivery y retiro)\n' + [
    tuNum_(cfg.pedido_minimo) ? 'Pedido mínimo ' + tuPlata_(tuNum_(cfg.pedido_minimo)) + '.' : '',
    tuNum_(cfg.costo_envio) && !tuNum_(cfg.envio_por_km) ? 'Envío ' + tuPlata_(tuNum_(cfg.costo_envio)) + '.' : '',
    mlContexto_(cfg),
    cfg.zona_envio ? 'Zona de envío: ' + cfg.zona_envio + '.' : '',
    tuNum_(cfg.tiempo_estimado_min) ? 'Demora aproximada ' + tuNum_(cfg.tiempo_estimado_min) + ' minutos.' : '',
    cfg.medios_pago ? 'Medios de pago: ' + cfg.medios_pago + '.' : ''].filter(Boolean).join(' '));
  if (preguntas.length) lineas.push('\nPREGUNTAS FRECUENTES\n' + preguntas.join('\n'));
  if (typeof xtBotResto_ === 'function') xtBotResto_(ss, cfg, lineas); // Extras_Turnos.gs: promos y seña de reservas
  return {
    nombre: cfg.nombre_local || R.slug, asistente: cfg.nombre_asistente || '', tono: cfg.tono || '', emojis: cfg.emojis || '',
    bienvenida: cfg.bienvenida || '', palabras_derivar: cfg.palabras_derivar || '', tipo: cfg.tipo_negocio || 'Restaurante',
    variante: 'restaurante', modulos: mods, ahora: botAhora_(), calendario: botCalendario_(14), contexto: lineas.join('\n')
  };
}

function botVariante_(tipo) {
  const t = botNorm_(tipo);
  if (/barber/.test(t)) return 'barberia';
  if (/estetic|unas|manicur|pestan|cejas|depil|spa|cosmet|masaj|facial/.test(t)) return 'estetica';
  return 'peluqueria';
}
function botContextoTurnos_(R, ss) {
  const D = tuDatos_(ss), cfg = D.cfg, hoyIso = tuHoy_(), lineas = [];
  const cats = {}; D.servicios.forEach(s => { (cats[s.cat] = cats[s.cat] || []).push(s); });
  const servicios = Object.keys(cats).map(c => '*' + c + '*\n' + cats[c].map(s => '- ' + s.nombre + ' — ' + (s.desde ? 'desde ' : '') + tuPlata_(s.precio) + ' — ' + s.dur + ' min' +
    (s.desc ? ' — ' + s.desc : '') + (s.profes.length && s.profes.length < D.profes.length ? ' — lo hace: ' + s.profes.join(', ') : '') + (s.online ? '' : ' (este se coordina con el local, no se reserva por acá)')).join('\n')).join('\n');
  const profes = D.profes.map(p => '- ' + p.nombre + (p.esp ? ' (' + p.esp + ')' : '') + ': ' +
    BOT_DIAS.slice(1).map((d, i) => p.dias[i + 1] && p.dias[i + 1].length ? d.slice(0, 3).toLowerCase() + ' ' + p.dias[i + 1].map(r => tuHora_(r[0]) + '-' + tuHora_(r[1])).join(' y ') : '').filter(Boolean).join(', '));
  const fechas = nlLeer_(ss, 'Fechas_Especiales').map(r => ({ iso: tuIsoDe_(r.Fecha), r })).filter(f => f.iso && f.iso >= hoyIso && f.iso <= tuSumarDias_(hoyIso, 45))
    .map(f => botDdmm_(f.iso) + ': ' + (f.r.Motivo || 'cerrado') + (f.r.Profesional && !/^todos$/i.test(f.r.Profesional) ? ' (' + f.r.Profesional + ')' : '') + (f.r.Desde ? ' ' + f.r.Desde + '-' + (f.r.Hasta || '') : ''));
  lineas.push('LOCAL: ' + (cfg.nombre_local || R.slug) + (cfg.tipo_negocio ? ' (' + cfg.tipo_negocio + ')' : ''));
  if (cfg.direccion) lineas.push('Dirección: ' + cfg.direccion + (cfg.link_maps ? ' · Mapa: ' + cfg.link_maps : ''));
  if (cfg.instagram) lineas.push('Instagram: ' + cfg.instagram);
  lineas.push('Página para ver servicios, fotos y sacar turno: ' + botPagina_(R.slug));
  lineas.push('\nSERVICIOS (precios en pesos; solo existe lo que está acá)\n' + (servicios || 'Sin servicios cargados.'));
  lineas.push('\nPROFESIONALES Y HORARIOS\n' + (profes.join('\n') || 'Sin profesionales cargados.'));
  if (fechas.length) lineas.push('\nDÍAS O HORAS BLOQUEADOS\n' + fechas.join('\n'));
  if (D.cancha && typeof caBotContexto_ === 'function') lineas.push(caBotContexto_(D, ss)); // Canchas.gs
  if (D.lavadero && typeof lvBotContexto_ === 'function') lineas.push(lvBotContexto_(D, ss)); // Lavadero.gs
  if (typeof aqBotContexto_ === 'function') try { D.slug = R.slug; const aq = aqBotContexto_(D, ss); if (aq) lineas.push(aq); } catch (e) { console.log('aq bot: ' + e); } // Alquileres.gs
  lineas.push('\nREGLAS DE TURNOS\n' + [
    'Se reservan hasta ' + (tuNum_(cfg.turno_dias_adelante) || 21) + ' días adelante.',
    tuNum_(cfg.turno_anticipacion_horas) ? 'Con ' + tuNum_(cfg.turno_anticipacion_horas) + ' h de anticipación como mínimo.' : '',
    tuNum_(cfg.turno_cancelar_horas) ? 'Se puede cambiar o cancelar hasta ' + tuNum_(cfg.turno_cancelar_horas) + ' h antes, con el link que llega al reservar.' : 'Se puede cambiar o cancelar con el link que llega al reservar.',
    cfg.medios_pago ? 'Medios de pago: ' + cfg.medios_pago + '.' : '',
    cfg.turno_mensaje ? 'Mensaje del local para cada turno: ' + cfg.turno_mensaje : ''].filter(Boolean).join(' '));
  if (typeof xtBotContexto_ === 'function') try { D.cfg.__slug = R.slug; xtBotContexto_(ss, D, lineas); } catch (e) { console.log('xt bot: ' + e); } // Extras_Turnos.gs: seña, consentimiento, packs
  return {
    nombre: cfg.nombre_local || R.slug, asistente: cfg.nombre_asistente || '', tono: cfg.tono || '', emojis: cfg.emojis || '',
    bienvenida: cfg.bienvenida || '', palabras_derivar: cfg.palabras_derivar || '', tipo: cfg.tipo_negocio || '',
    variante: botVariante_(cfg.tipo_negocio || ''), modulos: { turnos: tuSi_(cfg.mod_turnos ?? 'Sí') },
    servicios: D.servicios.filter(s => s.online).map(s => s.nombre), profesionales: D.profes.map(p => p.nombre),
    ahora: botAhora_(), calendario: botCalendario_(14), contexto: lineas.join('\n')
  };
}

// ── Restaurante: reservas ──
function botHorarioDe_(ss, iso) {
  const hor = {}; nlLeer_(ss, 'Horarios').forEach(r => { if (r['Día']) hor[r['Día']] = r; });
  const r = hor[BOT_DIAS[tuDiaSemana_(iso)]]; if (!r || !tuSi_(r.Abre)) return [];
  return [['Mediodía desde', 'Mediodía hasta'], ['Noche desde', 'Noche hasta']].map(p => {
    const a = tuMin_(r[p[0]]), b = tuMin_(r[p[1]]); return a >= 0 && b >= 0 ? [a, b <= a ? b + 1440 : b] : null;
  }).filter(Boolean);
}
function botReservar_(R, b) {
  const ss = SpreadsheetApp.openById(R.sheet), cfg = botCfg_(ss);
  if (!tuSi_(cfg.mod_reservas)) return { ok: false, error: 'Este local no toma reservas por WhatsApp.' };
  const iso = botIso_(b.fecha), hora = tuMin_(b.hora), personas = parseInt(b.personas, 10) || 0;
  const nombre = String(b.nombre || '').replace(/[<>]/g, '').trim().slice(0, 60), wa = botTel_(b.whatsapp);
  if (!iso) return { ok: false, error: 'Falta la fecha (dd/mm).' };
  if (hora < 0) return { ok: false, error: 'Falta la hora (HH:mm).' };
  if (personas < 1) return { ok: false, error: 'Falta para cuántas personas.' };
  if (nombre.length < 2) return { ok: false, error: 'Falta el nombre para la reserva.' };
  const max = tuNum_(cfg.reserva_max_personas) || 12;
  if (personas > max) return { ok: false, derivar: true, error: 'Para más de ' + max + ' personas la reserva la arma el encargado.' };
  const hoy = tuHoy_(), dias = tuDiasEntre_(hoy, iso);
  if (dias < 0) return { ok: false, error: 'Esa fecha ya pasó.' };
  if (dias > 60) return { ok: false, error: 'Tomamos reservas hasta 60 días adelante.' };
  if (dias * 1440 + hora - tuAhoraMin_() < (tuNum_(cfg.reserva_anticipacion_horas) || 0) * 60) return { ok: false, error: 'Hace falta más anticipación para reservar a esa hora.' };
  const esp = nlLeer_(ss, 'Fechas_Especiales').find(r => tuIsoDe_(r.Fecha) === iso);
  if (esp && /cerrad/i.test(esp['Qué pasa'] || '')) return { ok: false, error: 'Ese día el local está cerrado' + (esp.Detalle ? ' (' + esp.Detalle + ')' : '') + '.' };
  const turnos = botHorarioDe_(ss, iso), dur = tuNum_(cfg.reserva_duracion_min) || 90;
  if (!turnos.some(t => hora >= t[0] && hora <= t[1] - 30)) return { ok: false, error: 'A esa hora el local no está abierto. Horario de ese día: ' + (turnos.map(t => tuHora_(t[0]) + ' a ' + tuHora_(t[1] % 1440)).join(' y ') || 'cerrado') + '.' };
  // Capacidad: suma de lugares de los sectores que se reservan contra las reservas que se pisan con este horario.
  const espacios = nlLeer_(ss, 'Espacios'), kCap = espacios.length ? Object.keys(espacios[0]).find(k => /capacidad|personas|lugares/i.test(k)) : '', kRes = espacios.length ? Object.keys(espacios[0]).find(k => /reserv/i.test(k)) : '';
  const kSec = espacios.length ? Object.keys(espacios[0]).find(k => /sector|espacio|nombre/i.test(k)) : '';
  const sectores = espacios.filter(r => !kRes || tuSi_(r[kRes])).map(r => String(r[kSec] || '').trim()).filter(Boolean);
  const cap = kCap ? espacios.filter(r => !kRes || tuSi_(r[kRes])).reduce((a, r) => a + tuNum_(r[kCap]), 0) : 0;
  return botLock_(() => {
    if (cap) {
      const usadas = nlLeer_(ss, 'Reservas').filter(r => r.ID && tuIsoDe_(r.Fecha) === iso && !/cancel|no vino/i.test(r.Estado || ''))
        .filter(r => { const h = tuMin_(r.Hora); return h >= 0 && Math.abs(h - hora) < dur; }).reduce((a, r) => a + (parseInt(r.Personas, 10) || 0), 0);
      if (usadas + personas > cap) return { ok: false, lleno: true, error: 'A esa hora ya no hay lugar para ' + personas + '. Probá media hora antes o después, u otro día.' };
    }
    const id = 'R-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
    const sector = botBuscarNombre_(sectores, b.sector) || 'Indistinto';
    const ocasion = botBuscarNombre_(['Cumpleaños', 'Aniversario', 'Trabajo', 'Otra'], b.ocasion) || '';
    nlAgregar_(ss, 'Reservas', { Comercio_ID: R.cid, ID: id, Fecha: botDdmm_(iso), Hora: tuHora_(hora), Nombre: nombre, WhatsApp: wa, Personas: personas,
      Sector: sector, 'Ocasión': ocasion, Estado: 'Confirmada', Recordatorio: 'Pendiente', Origen: botOrigen_(b), Notas: String(b.notas || '').slice(0, 300) }, 'ID');
    nlAvisar_({ slug: R.slug, cid: R.cid }, 'reserva_bot', { id, fecha: botDdmm_(iso), hora: tuHora_(hora), personas, nombre });
    return { ok: true, id, fecha: tuEtiqueta_(iso), hora: tuHora_(hora), personas, sector, tolerancia_min: tuNum_(cfg.reserva_tolerancia_min) || 0,
      direccion: cfg.direccion || '', mapa: cfg.link_maps || '', sena: typeof ppSenaReserva_ === 'function' ? ppSenaReserva_(cfg, personas) : null };
  });
}
function botMisReservas_(R, b) {
  const ss = SpreadsheetApp.openById(R.sheet), wa = botTel_(b.whatsapp), hoy = tuHoy_();
  const l = nlLeer_(ss, 'Reservas').filter(r => r.ID && botTel_(r.WhatsApp) === wa && tuIsoDe_(r.Fecha) >= hoy && !/cancel|no vino|lleg/i.test(r.Estado || ''))
    .map(r => ({ id: r.ID, fecha: tuEtiqueta_(tuIsoDe_(r.Fecha)), hora: r.Hora, personas: r.Personas, estado: r.Estado }));
  const p = nlLeer_(ss, 'Pedidos').filter(r => r.ID && botTel_(r.WhatsApp) === wa && !/entregado|cancel/i.test(r.Estado || '')).slice(-3)
    .map(r => ({ id: r.ID, pedido: r.Pedido, total: r.Total, entrega: r.Entrega, estado: r.Estado }));
  return { ok: true, reservas: l, pedidos_abiertos: p };
}
function botCancelarReserva_(R, b) {
  const ss = SpreadsheetApp.openById(R.sheet), wa = botTel_(b.whatsapp), id = String(b.id || '').trim();
  const r = nlLeer_(ss, 'Reservas').find(x => x.ID === id);
  if (!r || botTel_(r.WhatsApp) !== wa) return { ok: false, error: 'No encontré esa reserva a nombre de este número.' };
  if (/cancel/i.test(r.Estado || '')) return { ok: true, ya: true };
  botLock_(() => nlActualizar_(ss, 'Reservas', 'ID', { ID: id, Estado: 'Cancelada', Notas: ((r.Notas ? r.Notas + ' · ' : '') + 'Cancelada por WhatsApp ' + botAhora_()).slice(0, 300) }, false));
  nlAvisar_({ slug: R.slug, cid: R.cid }, 'reserva_cancelada', { id, fecha: r.Fecha, hora: r.Hora, nombre: r.Nombre });
  return { ok: true, id, fecha: r.Fecha, hora: r.Hora };
}

// ── Restaurante: pedidos para retirar o delivery (el precio sale siempre de la planilla) ──
function botPedido_(R, b) {
  const ss = SpreadsheetApp.openById(R.sheet), cfg = botCfg_(ss);
  if (!tuSi_(cfg.mod_pedidos)) return { ok: false, error: 'Este local no toma pedidos por WhatsApp.' };
  const entrega = /deliv|env[ií]o|casa|domic/i.test(String(b.entrega || '')) ? 'Delivery' : /ret|busc|paso/i.test(String(b.entrega || '')) ? 'Retiro' : '';
  const nombre = String(b.nombre || '').replace(/[<>]/g, '').trim().slice(0, 60), wa = botTel_(b.whatsapp), dir = String(b.direccion || '').trim().slice(0, 200);
  if (!entrega) return { ok: false, error: 'Falta si es para retirar o delivery.' };
  if (entrega === 'Delivery' && dir.length < 5) return { ok: false, error: 'Falta la dirección de entrega.' };
  if (nombre.length < 2) return { ok: false, error: 'Falta el nombre.' };
  const menu = {}; nlLeer_(ss, 'Menú').forEach(r => { if (String(r.Plato || '').trim()) menu[String(r.Plato).trim()] = r; });
  const platos = Object.keys(menu), lineas = [], faltan = [], noHay = [];
  let total = 0;
  (Array.isArray(b.items) ? b.items : []).slice(0, 30).forEach(it => {
    const n = botBuscarNombre_(platos, it.plato), cant = Math.max(0, Math.min(30, parseInt(it.cant || it.cantidad, 10) || 0));
    if (!cant) return;
    if (!n) { faltan.push(String(it.plato || '')); return; }
    if (!tuSi_(menu[n].Disponible)) { noHay.push(n); return; }
    total += mlPrecio_(menu[n], entrega) * cant; lineas.push(cant + ' x ' + n);
  });
  if (faltan.length) return { ok: false, error: 'No están en la carta: ' + faltan.join(', ') + '. Usá el nombre exacto de la carta.' };
  if (noHay.length) return { ok: false, error: 'Hoy no hay: ' + noHay.join(', ') + '.' };
  if (!lineas.length) return { ok: false, error: 'El pedido está vacío.' };
  const minimo = tuNum_(cfg.pedido_minimo);
  if (minimo && total < minimo) return { ok: false, error: 'El pedido mínimo es ' + tuPlata_(minimo) + ' y este suma ' + tuPlata_(total) + '.' };
  const promo = typeof ppDescuento_ === 'function' ? ppDescuento_(ss, lineas.join(', ')) : { descuento: 0, texto: '' };
  total = Math.max(0, total - promo.descuento);
  const ev = entrega === 'Delivery' ? mlEnvio_(cfg, dir) : { costo: 0 };
  if (ev.error) return { ok: false, error: ev.error };
  const envio = ev.costo;
  const medios = String(cfg.medios_pago || 'Efectivo, Transferencia, Mercado Pago').split(/[,;\/]| y /).map(s => s.trim()).filter(Boolean);
  const pago = botBuscarNombre_(['Efectivo', 'Transferencia', 'Mercado Pago'].filter(m => !medios.length || botBuscarNombre_(medios, m)), b.pago) || '';
  const id = 'P-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + Math.floor(Math.random() * 90 + 10);
  botLock_(() => nlAgregar_(ss, 'Pedidos', { Comercio_ID: R.cid, ID: id, 'Fecha y hora': botAhora_(), Nombre: nombre, WhatsApp: wa, Pedido: lineas.join(', '),
    Total: total + envio, Entrega: entrega, 'Dirección': entrega === 'Delivery' ? dir : 'Retira en el local', Pago: pago, Estado: 'Nuevo',
    Notas: ((b.canal === 'instagram' ? 'Por Instagram · ' : '') + String(b.nota || '').slice(0, 250) + (envio ? ' · Incluye envío ' + tuPlata_(envio) : '') + (promo.texto ? ' · ' + promo.texto : '')).replace(/^ · /, '') }, 'ID'));
  const link_pago = pago === 'Mercado Pago' ? mlLinkPago_(R, cfg, id, total + envio, lineas.join(', ')) : '';
  nlAvisar_({ slug: R.slug, cid: R.cid }, 'pedido_bot', { id, texto: lineas.join(', ') + ' · ' + tuPlata_(total + envio) + ' · ' + entrega });
  return { ok: true, id, lineas, subtotal: total, envio, total: total + envio, entrega, pago, promo: promo.texto || '', descuento: promo.descuento || 0,
    alias: pago === 'Transferencia' || pago === 'Mercado Pago' ? (cfg.alias_pago || '') : '', demora_min: tuNum_(cfg.tiempo_estimado_min) || 0, link_pago };
}

// ── Turnos: disponibilidad y reserva (usa el mismo código que la página) ──
function botServicio_(T, D, txt) { return botBuscarNombre_(D.servicios.filter(s => s.online).map(s => s.nombre), txt); }
function botDisponible_(R, b) {
  const T = { slug: R.slug, sheet: R.sheet, cid: R.cid }, ss = SpreadsheetApp.openById(R.sheet), D = tuDatos_(ss);
  const serv = botServicio_(T, D, b.servicio);
  if (!serv) return { ok: false, error: 'No encontré ese servicio. Opciones: ' + D.servicios.filter(s => s.online).map(s => s.nombre).join(', ') };
  const prof = b.profesional ? botBuscarNombre_(D.profes.map(p => p.nombre), b.profesional) : '';
  if (b.profesional && !prof && !/cualquiera|indistint|quien sea|da igual/i.test(String(b.profesional))) return { ok: false, error: 'No encontré a ' + b.profesional + '. Profesionales: ' + D.profes.map(p => p.nombre).join(', ') };
  const r = tuManejar_({}, { accion: 'tu_disponible', servicio: serv, profesional: prof || '' }, T).resp;
  if (!r.ok) return r;
  const desde = botIso_(b.fecha) || tuHoy_();
  const franja = String(b.franja || '').toLowerCase(), enFranja = h => { const m = tuMin_(h); return /ma[nñ]ana/.test(franja) ? m < 780 : /tarde/.test(franja) ? m >= 780 && m < 1140 : /noche/.test(franja) ? m >= 1140 : true; };
  const dias = r.dias.filter(d => d.iso >= desde).map(d => ({ fecha: d.label, iso: d.iso, horarios: d.slots.filter(s => enFranja(s.h)).map(s => s.h + (prof ? '' : ' (' + s.p + ')')) }))
    .filter(d => d.horarios.length);
  const pedido = botIso_(b.fecha);
  const out = (pedido ? dias.filter(d => d.iso === pedido).concat(dias.filter(d => d.iso > pedido).slice(0, 2)) : dias.slice(0, 3))
    .map(d => ({ fecha: d.fecha, iso: d.iso, horarios: d.horarios.slice(0, 12), mas: Math.max(0, d.horarios.length - 12) }));
  const S = D.servicios.find(s => s.nombre === serv);
  return { ok: true, servicio: serv, duracion_min: S.dur, precio: (S.desde ? 'desde ' : '') + tuPlata_(S.precio), profesional: prof || 'cualquiera',
    dia_pedido_libre: pedido ? out.some(d => d.iso === pedido) : null, dias: out, sena: S.sena ? tuPlata_(S.sena) : 0, requiere_consentimiento: !!S.cons };
}
function botTurno_(R, b) {
  const T = { slug: R.slug, sheet: R.sheet, cid: R.cid }, ss = SpreadsheetApp.openById(R.sheet), D = tuDatos_(ss);
  const serv = botServicio_(T, D, b.servicio);
  if (!serv) return { ok: false, error: 'No encontré ese servicio.' };
  const prof = b.profesional ? botBuscarNombre_(D.profes.map(p => p.nombre), b.profesional) || '' : '';
  const iso = botIso_(b.fecha); if (!iso) return { ok: false, error: 'Falta la fecha.' };
  const r = tuManejar_({}, { accion: 'tu_reservar', servicio: serv, profesional: prof, fecha: iso, hora: String(b.hora || ''), nombre: String(b.nombre || '').replace(/[<>]/g, ''),
    whatsapp: botTel_(b.whatsapp), notas: String(b.notas || '').slice(0, 250), consentimiento: typeof xtConsBot_ === 'function' ? xtConsBot_(b) : false }, T).resp;
  if (r.ok) { try { nlActualizar_(ss, 'Turnos', 'ID', { ID: r.id, Origen: botOrigen_(b) }, false); } catch (e) { console.log('Origen WhatsApp no aceptado: ' + e); } }
  return typeof xtBotTurno_ === 'function' ? xtBotTurno_(r, D, serv) : r;
}
function botMisTurnos_(R, b) {
  const ss = SpreadsheetApp.openById(R.sheet), wa = botTel_(b.whatsapp), hoy = tuHoy_();
  const L = { slug: R.slug, pub: nlProp_('PUB_URL') || '' };
  const l = nlLeer_(ss, 'Turnos').filter(r => r.ID && botTel_(r.WhatsApp) === wa && /confirm/i.test(r.Estado || '') && tuIsoDe_(r.Fecha) >= hoy)
    .map(r => ({ id: r.ID, fecha: tuEtiqueta_(tuIsoDe_(r.Fecha)), hora: r.Hora, servicio: r.Servicio, profesional: r.Profesional, link_cambiar_o_cancelar: tuLinkTurno_(L, r.ID) }));
  return { ok: true, turnos: l };
}

// ── Pasar a una persona: pausa el bot para ese cliente y deja el aviso ──
function botDerivar_(R, b) {
  const wa = botTel_(b.whatsapp), pk = botPk_(b); if (!pk) return { ok: false, error: 'Falta el número del cliente.' };
  const hasta = botPausa_(R.slug, pk, BOT_PAUSA_HORAS);
  nlAvisar_({ slug: R.slug, cid: R.cid }, 'derivar', { whatsapp: wa, nombre: String(b.nombre || '') + (b.canal === 'instagram' ? ' (por Instagram' + (wa ? '' : ', sin WhatsApp: respondele por el Instagram del local') + ')' : ''), motivo: String(b.motivo || '').slice(0, 300) });
  return { ok: true, pausado_hasta: Utilities.formatDate(new Date(hasta), NL_TZ, 'dd/MM HH:mm') };
}

function botLock_(f) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } }

// ── Configuración (correr una vez desde el editor) ──
// Crea la clave del bot si no existe y suma las columnas WhatsApp_ID y Bot_activo a Nodelico_Locales.
function botConfigurar() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('BOT_CLAVE')) p.setProperty('BOT_CLAVE', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8));
  const id = nlProp_('LOCALES_ID'); if (!id) throw new Error('Falta LOCALES_ID');
  const sh = SpreadsheetApp.openById(id).getSheetByName('Locales');
  const h = nlEncabezados_(sh);
  ['WhatsApp_ID', 'Bot_activo'].forEach(n => {
    if (h.indexOf(n) >= 0) return;
    const c = sh.getLastColumn() + 1; if (c > sh.getMaxColumns()) sh.insertColumnAfter(sh.getMaxColumns());
    sh.getRange(3, c - 1).copyTo(sh.getRange(3, c), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(3, c).setValue(n); h.push(n);
  });
  CacheService.getScriptCache().remove('bot_locales');
  console.log('Listo. La clave del bot está en Script Properties (BOT_CLAVE). Columnas: ' + h.filter(Boolean).join(', '));
}
// Marca los locales de demo con un número de prueba y el bot prendido (solo demos ficticias).
function botDemos() {
  const sh = SpreadsheetApp.openById(nlProp_('LOCALES_ID')).getSheetByName('Locales');
  const demo = { 'la-esquina': 'PRUEBA-ESQUINA', 'estudio-bruma': 'PRUEBA-BRUMA', 'barberia-fierro': 'PRUEBA-FIERRO' };
  const ss = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  Object.keys(demo).forEach(s => { const n = nlActualizar_(ss, 'Locales', 'Slug', { Slug: s, WhatsApp_ID: demo[s], Bot_activo: 'Sí' }, false); console.log(s + ' → ' + (n ? 'fila ' + n : 'NO ESTÁ')); });
  CacheService.getScriptCache().remove('bot_locales');
}

// Prueba del bot con datos ficticios (solo editor). Deja las pruebas canceladas.
function probarBot() {
  const W = '5491100000199', log = (t, o) => console.log(t + ': ' + JSON.stringify(o).slice(0, 900));
  const a = botManejar_('bot_local', { wa_id: 'PRUEBA-ESQUINA', whatsapp: W });
  log('local esquina', { rubro: a.rubro, variante: a.variante, activo: a.activo, mods: a.modulos, largo: (a.contexto || '').length });
  console.log(String(a.contexto || '').slice(0, 1500));
  ['PRUEBA-BRUMA', 'PRUEBA-FIERRO'].forEach(w => { const x = botManejar_('bot_local', { wa_id: w, whatsapp: W }); log('local ' + w, { slug: x.slug, rubro: x.rubro, variante: x.variante, servicios: (x.servicios || []).slice(0, 4), largo: (x.contexto || '').length }); });
  log('local inexistente', botManejar_('bot_local', { wa_id: 'NO-EXISTE' }));
  const man = tuSumarDias_(tuHoy_(), 1), d = botDdmm_(man).slice(0, 5);
  const r = botManejar_('bot_reservar', { slug: 'la-esquina', fecha: d, hora: '21:00', personas: 2, nombre: 'Prueba Bot', whatsapp: W, notas: 'Prueba del bot' });
  log('reservar', r);
  log('reservar 40 personas', botManejar_('bot_reservar', { slug: 'la-esquina', fecha: d, hora: '21:00', personas: 40, nombre: 'Prueba Bot', whatsapp: W }));
  log('reservar 04:00', botManejar_('bot_reservar', { slug: 'la-esquina', fecha: d, hora: '04:00', personas: 2, nombre: 'Prueba Bot', whatsapp: W }));
  const ss = SpreadsheetApp.openById(botRegistro_({ slug: 'la-esquina' }).sheet);
  const plato = nlLeer_(ss, 'Menú').find(x => String(x.Plato || '').trim() && tuSi_(x.Disponible));
  const p = botManejar_('bot_pedido', { slug: 'la-esquina', items: [{ plato: String(plato.Plato).toLowerCase(), cant: 2 }, { plato: 'Pizza de unicornio', cant: 1 }], entrega: 'retiro', nombre: 'Prueba Bot', whatsapp: W });
  log('pedido con plato inventado', p);
  const p2 = botManejar_('bot_pedido', { slug: 'la-esquina', items: [{ plato: String(plato.Plato).toLowerCase(), cant: 2 }], entrega: 'retiro', pago: 'efectivo', nombre: 'Prueba Bot', whatsapp: W, nota: 'Prueba del bot' });
  log('pedido', p2);
  log('mis reservas', botManejar_('bot_mis_turnos', { slug: 'la-esquina', whatsapp: W }));
  if (r.ok) log('cancelar reserva', botManejar_('bot_cancelar_reserva', { slug: 'la-esquina', id: r.id, whatsapp: W }));
  if (p2.ok) nlActualizar_(ss, 'Pedidos', 'ID', { ID: p2.id, Estado: 'Cancelado' }, false);
  // Turnos
  const B = botManejar_('bot_local', { slug: 'estudio-bruma' }), serv = B.servicios[0];
  const dsp = botManejar_('bot_disponible', { slug: 'estudio-bruma', servicio: serv.toLowerCase(), franja: 'tarde' });
  log('disponible ' + serv, dsp);
  log('disponible servicio raro', botManejar_('bot_disponible', { slug: 'estudio-bruma', servicio: 'tatuaje de dragón' }));
  const dia = dsp.dias && dsp.dias[0];
  if (dia) {
    const h = dia.horarios[0].split(' ')[0];
    const t = botManejar_('bot_turno', { slug: 'estudio-bruma', servicio: serv, fecha: dia.iso, hora: h, nombre: 'Prueba Bot', whatsapp: W, notas: 'Prueba del bot' });
    log('turno', t);
    log('mis turnos', botManejar_('bot_mis_turnos', { slug: 'estudio-bruma', whatsapp: W }));
    log('mismo horario otra vez', botManejar_('bot_turno', { slug: 'estudio-bruma', servicio: serv, fecha: dia.iso, hora: h, profesional: t.profesional, nombre: 'Prueba Dos', whatsapp: '5491100000198' }));
    if (t.ok) nlActualizar_(SpreadsheetApp.openById(botRegistro_({ slug: 'estudio-bruma' }).sheet), 'Turnos', 'ID', { ID: t.id, Estado: 'Cancelado', Notas: 'Prueba del bot (cancelada)' }, false);
  }
  // Pasar a una persona
  log('derivar', botManejar_('bot_derivar', { slug: 'barberia-fierro', whatsapp: W, nombre: 'Prueba Bot', motivo: 'Prueba' }));
  log('local en pausa', botManejar_('bot_local', { wa_id: 'PRUEBA-FIERRO', whatsapp: W }));
  log('retomar', botManejar_('bot_retomar', { slug: 'barberia-fierro', whatsapp: W }));
  log('local tras retomar', { pausado: botManejar_('bot_local', { wa_id: 'PRUEBA-FIERRO', whatsapp: W }).pausado });
}



// ═══ Instagram (DMs) ═════════════════════════════════════════════════════
// El mismo bot contesta los mensajes directos de Instagram del local. n8n manda el usuario como "ig<id>"
// (id de Instagram de esa persona) y el local como "ig:<id de la cuenta>" (columna Instagram_ID).
// Instagram no da el teléfono: para reservar, pedir o sacar turno el asistente pide un WhatsApp de contacto,
// avisa para qué se usa, y se guarda el vínculo Instagram → WhatsApp por 180 días (se borra con BAJA).
const BOT_IG_DIAS = 180;
function botCanal_(acc, b) {
  const u = String(b.whatsapp || '');
  if (!/^ig\d+$/i.test(u)) { b.canal = 'whatsapp'; return null; }
  b.canal = 'instagram'; b.ig_usuario = u.replace(/\D/g, '');
  const dado = botTel_(b.telefono), guardado = botIgTel_(b.ig_usuario);
  b.whatsapp = dado.length >= 11 ? dado : guardado;
  if (/^bot_(reservar|pedido|turno)$/.test(acc) && !b.whatsapp)
    return { ok: false, falta_whatsapp: true, error: 'Por Instagram hace falta un WhatsApp de contacto (para avisos de la reserva, el pedido o el turno). Pedíselo al cliente y contale que solo se usa para eso.' };
  if (/^bot_(mis_turnos|cancelar_reserva)$/.test(acc) && !b.whatsapp)
    return { ok: true, reservas: [], pedidos_abiertos: [], turnos: [], nota: 'Desde este Instagram todavía no hay nada a su nombre. Si reservó por otro lado, que te pase el WhatsApp que usó o escriba al WhatsApp del local.' };
  return null;
}
function botCanalDespues_(acc, b, r) {
  if (b.canal === 'instagram' && /^bot_(reservar|pedido|turno)$/.test(acc) && b.whatsapp)
    PropertiesService.getScriptProperties().setProperty('bi_' + b.ig_usuario, b.whatsapp + '|' + Date.now());
}
function botIgTel_(ig) {
  const v = String(PropertiesService.getScriptProperties().getProperty('bi_' + ig) || '').split('|');
  return v[0] && Date.now() - (+v[1] || 0) < BOT_IG_DIAS * 864e5 ? v[0] : '';
}
// Clave de la pausa: el WhatsApp, o el usuario de Instagram (prefijo 9 para no chocar con un teléfono).
function botPk_(b) { return b.canal === 'instagram' ? '9' + String(b.ig_usuario || '') : botTel_(b.whatsapp); }
function botOrigen_(b) { return b && b.canal === 'instagram' ? 'Instagram' : 'WhatsApp'; }
// BAJA (Ley 25.326): el bot deja de contestarle a esa persona por un año y borra el vínculo Instagram → WhatsApp.
// ALTA lo vuelve a prender. Las reservas y pedidos que ya hizo quedan en la planilla del local.
function botBajaAlta_(R, b, pk) {
  const t = botNorm_(b.texto).replace(/[^a-z ]/g, '').trim();
  if (!pk || !t) return null;
  if (/^(baja|stop|no me escriban mas|dar de baja)$/.test(t)) {
    botPausa_(R.slug, pk, 24 * 365);
    if (b.ig_usuario) PropertiesService.getScriptProperties().deleteProperty('bi_' + b.ig_usuario);
    try { nlAvisar_({ slug: R.slug, cid: R.cid }, 'derivar', { whatsapp: botTel_(b.whatsapp), nombre: String(b.nombre || '') + (b.canal === 'instagram' ? ' (Instagram)' : ''), motivo: 'Pidió la baja: el asistente no le contesta más. Si te escribe, atendelo vos.' }); } catch (e) { console.log(e); }
    return { baja: true, aviso: 'Listo, te dimos de baja: no te vamos a escribir más de forma automática y borramos tu contacto del asistente. Si querés volver, escribí ALTA.' };
  }
  if (t === 'alta' && botPausa_(R.slug, pk) > Date.now() + 30 * 864e5) { botPausa_(R.slug, pk, 0); return { baja: true, aviso: 'Listo, volviste a estar dado de alta. ¿En qué te puedo ayudar?' }; }
  return null;
}
// Correr una vez desde el editor: suma la columna Instagram_ID a Nodelico_Locales y le pone una cuenta
// ficticia a la demo La Esquina para las pruebas (la cuenta real se carga cuando exista la app de Meta).
function botIgConfigurar() {
  const ss = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), sh = ss.getSheetByName('Locales'), h = nlEncabezados_(sh);
  if (h.indexOf('Instagram_ID') < 0) {
    const c = sh.getLastColumn() + 1; if (c > sh.getMaxColumns()) sh.insertColumnAfter(sh.getMaxColumns());
    sh.getRange(3, c - 1).copyTo(sh.getRange(3, c), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(3, c).setValue('Instagram_ID');
  }
  const n = nlActualizar_(ss, 'Locales', 'Slug', { Slug: 'la-esquina', Instagram_ID: 'PRUEBA-IG-17840000000000001' }, false);
  CacheService.getScriptCache().remove('bot_locales');
  console.log('Columna Instagram_ID lista. La Esquina → ' + (n ? 'fila ' + n : 'NO ESTÁ'));
}


// ═══ Velocidad de respuesta · Cómo contesta el bot: con pausa humana o al instante ═══════════════
// Cada local elige en su planilla (Configuración › bot_respuesta):
//   - "Pausa humana" (por defecto): tarda entre 15 y 40 segundos, como alguien que lee y escribe desde el celular.
//   - "Inmediata": contesta apenas tiene la respuesta (unos segundos).
// Bot.gs la manda en bot_local como `respuesta` ('humana' | 'inmediata') y n8n (Preparar envío) calcula la espera.
// El control de precios (que no mande un precio que no esté en la planilla) está en n8n, nodo "Revisar respuesta".

const BR_OPCIONES = ['Pausa humana', 'Inmediata'];

function brModo_(ss) {
  let v = '';
  try { v = String(botCfg_(ss).bot_respuesta || ''); } catch (e) { console.log('bot_respuesta: ' + e); }
  return /inmediat|al instante|rapid/.test(botNorm_(v)) ? 'inmediata' : 'humana';
}

// Agrega la fila bot_respuesta a la Configuración de una planilla (si no está). Devuelve qué hizo.
function brMigrar_(ssOId) {
  const ss = typeof ssOId === 'string' ? SpreadsheetApp.openById(ssOId) : ssOId, sh = ss.getSheetByName('Configuración');
  if (!sh) return 'sin Configuración';
  const n = sh.getLastRow(), claves = sh.getRange(1, 1, n, 1).getValues().map(r => String(r[0]));
  if (claves.indexOf('bot_respuesta') >= 0) return 'ya estaba';
  let ref = claves.indexOf('nombre_local') + 1; if (ref < 4) ref = n; // fila "normal" para copiar el formato
  const row = n + 1; sh.insertRowsAfter(n, 1);
  sh.getRange(ref, 1, 1, 4).copyTo(sh.getRange(row, 1, 1, 4), { formatOnly: true });
  const c = sh.getRange(row, 3); c.clearDataValidations();
  sh.getRange(row, 1, 1, 4).setValues([['bot_respuesta', 'Velocidad de respuesta del bot', BR_OPCIONES[0],
    'Pausa humana: tarda entre 15 y 40 segundos, como una persona que escribe desde el celular. Inmediata: contesta en unos segundos.']]);
  c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(BR_OPCIONES, true).setAllowInvalid(false).build());
  sh.setRowHeight(row, 32);
  return 'fila agregada';
}

// Correr una vez desde el editor: suma la fila a las plantillas, las demos y todos los locales (restaurantes y turnos).
function migrarBotRespuestaTodo() {
  const ids = ['TURNOS_PLANTILLA_ID', 'TURNOS_DEMO_ID', 'BARBER_DEMO_ID', 'ESTETICA_DEMO_ID', 'CANCHA_DEMO_ID'].map(nlProp_)
    .concat([typeof AL_REST_PLANTILLA === 'string' ? AL_REST_PLANTILLA : ''])
    .concat(botLocales_().map(l => l.sheet)), vistos = {};
  ids.filter(Boolean).forEach(id => { if (vistos[id]) return; vistos[id] = 1; try { console.log(id + ' → ' + brMigrar_(id)); } catch (e) { console.log(id + ' → error: ' + e); } });
}

// Prueba rápida desde el editor (no cambia nada): qué modo tiene cada demo.
function probarBotRespuesta() {
  ['la-esquina', 'estudio-bruma', 'barberia-fierro'].forEach(s => {
    const R = botRegistro_({ slug: s }); if (!R) return console.log(s + ': no está');
    console.log(s + ' → ' + brModo_(SpreadsheetApp.openById(R.sheet)));
  });
}
