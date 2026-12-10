// Nodelico · Lecturas del panel desde Cloudflare (prefijo mt). Archivo nuevo al final (después de Extras.gs), sin ganchos.
// El Worker "nodelico-subdominios" corre las lecturas del panel (agenda, clientes, números, alquileres) con una copia de este mismo código
// y lee las planillas con una cuenta de servicio de Google (solo lectura). Lo que escribe o necesita algo más sigue viniendo acá.
// Acción mt_props (la llama el Worker cada 10 min, firmada con TURNOS_SECRETO):
//   - devuelve las Script Properties que no son secretas y los NOMBRES de las secretas (sus valores nunca salen de acá);
//   - guarda el mail de la cuenta de servicio (MT_CUENTA) y le da acceso de lector a Nodelico_Locales y a las planillas de los locales
//     que todavía no lo tienen (MT_COMPARTIDAS). Si una planilla no está compartida, el Worker la pide acá como siempre.
var MT_SECRETO = /TOKEN|SECRET|CLAVE|KEY|REFRESH|CRT|ADMIN|STATE|VAPID|PASS|^FE_|^BOT_/i;

function mtFirma_(ts) {
  return Utilities.computeHmacSha256Signature('mt_props|' + ts, tuSecreto_()).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}

function mtProps_(b) {
  const ts = +b.ts || 0;
  if (Math.abs(Date.now() - ts) > 5 * 60 * 1000 || String(b.firma || '') !== mtFirma_(ts)) return { ok: false, error: 'firma' };
  const pr = PropertiesService.getScriptProperties(), todas = pr.getProperties(), valores = {}, secretas = [];
  Object.keys(todas).forEach(function (k) { if (MT_SECRETO.test(k)) secretas.push(k); else if (!/^GC_E_|^MT_COMPARTIDAS$/.test(k)) valores[k] = todas[k]; });
  const cuenta = String(b.cuenta || '').trim();
  let compartidas = 0;
  if (/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(cuenta)) {
    if (todas.MT_CUENTA !== cuenta) { pr.setProperty('MT_CUENTA', cuenta); pr.deleteProperty('MT_COMPARTIDAS'); todas.MT_COMPARTIDAS = ''; }
    try { compartidas = mtCompartir_(cuenta, todas.MT_COMPARTIDAS || ''); } catch (e) { console.error('mtCompartir_ ' + (e && e.message)); }
  }
  return { ok: true, valores: valores, secretas: secretas, compartidas: compartidas };
}

// Lector para la cuenta de servicio en Nodelico_Locales y en cada planilla de Locales (solo las nuevas; hasta 40 por vez).
function mtCompartir_(cuenta, hechasTxt) {
  const hechas = hechasTxt ? hechasTxt.split(',') : [], ids = [nlProp_('LOCALES_ID')];
  try { nlLeer_(SpreadsheetApp.openById(nlProp_('LOCALES_ID')), 'Locales').forEach(function (r) { if (r.Planilla) ids.push(String(r.Planilla).trim()); }); } catch (e) {}
  let n = 0;
  ids.forEach(function (id) {
    if (!id || hechas.indexOf(id) >= 0 || n >= 40) return;
    try {
      const f = DriveApp.getFileById(id);
      if (!f.getViewers().some(function (u) { return u.getEmail() === cuenta; }) && !f.getEditors().some(function (u) { return u.getEmail() === cuenta; })) f.addViewer(cuenta);
      hechas.push(id); n++;
    } catch (e) { console.error('mtCompartir_ ' + id + ' ' + (e && e.message)); }
  });
  if (n) PropertiesService.getScriptProperties().setProperty('MT_COMPARTIDAS', hechas.join(','));
  return n;
}

if (typeof EX_ACCIONES !== 'undefined') EX_ACCIONES.mt_props = function (b) { return mtProps_(b || {}); };
