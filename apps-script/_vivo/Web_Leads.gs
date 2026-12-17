// Nodelico · Consultas del formulario de nodelico.com → CRM (pestaña Prospectos, Estado "Nuevo").
// Lo llama EX_ACCIONES.lead_web (Extras.gs). Público: valida, limita y guarda lo mínimo (Ley 25.326).
function exLeadWeb_(b) {
  const d = (b && b.datos) || {};
  const t = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 120);
  if (t(d.web)) return { ok: true }; // campo trampa para bots
  const nombre = t(d.nombre, 80), negocio = t(d.negocio, 100), contacto = t(d.contacto, 100);
  if (!nombre || !negocio || !contacto) return { ok: false, error: 'Faltan datos.' };
  if (!/^(on|true|sí|si|1)$/i.test(t(d.consentimiento))) return { ok: false, error: 'Falta el consentimiento.' };
  const esMail = /@/.test(contacto);
  if (esMail ? !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contacto) : contacto.replace(/\D/g, '').length < 8) return { ok: false, error: 'El contacto no parece válido.' };

  // Límites: 1 por contacto cada 10 min y 40 por hora en total
  const cache = CacheService.getScriptCache(), kc = 'lw_' + Utilities.base64EncodeWebSafe(contacto.toLowerCase()).slice(0, 200);
  if (cache.get(kc)) return { ok: true };
  const hora = 'lw_h_' + Utilities.formatDate(new Date(), AL_TZ, 'yyyyMMddHH'), n = Number(cache.get(hora) || 0);
  if (n >= 40) return { ok: false, error: 'Muchas consultas juntas. Probá en un rato.' };

  return exConLock_(() => {
    const sh = SpreadsheetApp.openById(AL_CRM_ID).getSheetByName('Prospectos');
    if (!sh) return { ok: false, error: 'No encontré Prospectos.' };
    const cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const col = c => cab.indexOf(c), hoy = new Date();
    // Mismo formato de ID que el resto del CRM: P-aaaammdd-hhmmss
    const lista = c => { if (col(c) < 0) return null; const dv = sh.getRange(2, col(c) + 1).getDataValidation();
      return dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? dv.getCriteriaValues()[0] : null; };
    const enLista = (c, v) => { const l = lista(c); if (!l) return v; const x = l.filter(o => String(o).toLowerCase() === String(v).toLowerCase())[0]; return x || (l.indexOf('Otro') >= 0 ? 'Otro' : ''); };
    const sinF = v => typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
    const rubro = t(d.rubro, 60), plan = t(d.plan, 20), pais = t(d.pais, 60), idioma = t(d.idioma, 10);
    const o = {
      ID: 'P-' + Utilities.formatDate(hoy, AL_TZ, 'yyyyMMdd-HHmmss'), Fecha_Contacto: hoy, Nombre_Comercio: negocio,
      Rubro: rubro ? enLista('Rubro', rubro) : '', Zona_Barrio: pais, Estado: enLista('Estado', 'Nuevo'),
      Proximo_Seguimiento: hoy, Paquete_Ofrecido: plan ? enLista('Paquete_Ofrecido', plan) : '',
      Notas: ['Pidió demo desde nodelico.com', 'Contacto: ' + nombre, rubro ? 'Rubro: ' + rubro : '', plan ? 'Plan: ' + plan : '', idioma && idioma !== 'es' ? 'Idioma: ' + idioma : ''].filter(String).join(' · '),
      Origen_Dato: 'Formulario nodelico.com', Consentimiento: 'Sí, formulario web ' + Utilities.formatDate(hoy, AL_TZ, 'yyyy-MM-dd HH:mm'),
      Baja_Solicitada: 'No'
    };
    if (esMail) o.Email = contacto; else { o.WhatsApp = contacto; o.Telefono = contacto; }
    sh.appendRow(cab.map(c => (c in o ? sinF(o[c]) : '')));
    cache.put(kc, '1', 600); cache.put(hora, String(n + 1), 3600);
    try {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Nueva consulta web: ' + negocio,
        negocio + ' (' + (rubro || 'sin rubro') + ', ' + (pais || '-') + ')\nContacto: ' + nombre + ' · ' + contacto + '\nPlan: ' + (plan || '-') + '\n\nQuedó en Prospectos como ' + o.ID + '.');
    } catch (e) { console.error(e); }
    return { ok: true, id: o.ID };
  });
}

// Prueba con datos ficticios (correr a mano). Después borrar la fila "Negocio Ficticio Web".
function probarLeadWeb() {
  console.log(JSON.stringify(exLeadWeb_({ datos: { nombre: 'Persona Ficticia', negocio: 'Negocio Ficticio Web', rubro: 'Peluquerías', pais: 'Argentina', contacto: '5491100000999', consentimiento: 'on', plan: 'Nivel 2', idioma: 'es' } })));
}

// Registro de la acción (este archivo va después de Extras.gs en la lista).
if (typeof EX_ACCIONES !== 'undefined') EX_ACCIONES.lead_web = function (b) { return exLeadWeb_(b); };

// Baja de mails de un toque (nodelico.com/baja/?c=TOKEN). Lo llama EX_ACCIONES.baja_mail.
// El token lo genera el automático de ventas (Mail_Marketing.gs) y vive en Prospectos!Baja_Token.
// Solo marca la baja: no devuelve datos del prospecto (ni nombre ni mail).
function exBajaMail_(b) {
  const c = String((b && b.datos && b.datos.c) || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  if (c.length < 16) return { ok: false, error: 'Link incompleto.' };
  return exConLock_(() => {
    const sh = SpreadsheetApp.openById(AL_CRM_ID).getSheetByName('Prospectos');
    const cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const ct = cab.indexOf('Baja_Token'), cb = cab.indexOf('Baja_Solicitada'), cf = cab.indexOf('Fecha_Baja'), ce = cab.indexOf('Estado');
    if (ct < 0 || cb < 0) return { ok: true }; // todavía no hay mails con link: nada que hacer
    const n = sh.getLastRow() - 1; if (n < 1) return { ok: true };
    const tokens = sh.getRange(2, ct + 1, n, 1).getValues();
    const hoy = new Date();
    for (let i = 0; i < n; i++) {
      if (String(tokens[i][0]) !== c) continue;
      const fila = i + 2;
      sh.getRange(fila, cb + 1).setValue('Sí');
      if (cf >= 0) sh.getRange(fila, cf + 1).setValue(hoy);
      if (ce >= 0) sh.getRange(fila, ce + 1).setValue('Baja');
      try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Baja de mails: ' + sh.getRange(fila, cab.indexOf('Nombre_Comercio') + 1).getValue(), 'Pidió no recibir más mails desde el link. Quedó Baja_Solicitada = Sí en Prospectos (fila ' + fila + ').'); } catch (e) {}
      break;
    }
    return { ok: true }; // misma respuesta exista o no el token (no se puede adivinar quién está)
  });
}
if (typeof EX_ACCIONES !== 'undefined') EX_ACCIONES.baja_mail = function (b) { return exBajaMail_(b); };
