// ─────────────────────────────────────────────────────────────
// Nodelico · Categorías por rubro e indicaciones por servicio (2/12/2026)
// - Cada local ve en Servicios › Categoría solo las categorías de su rubro
//   (antes la lista era una sola para todos: Fútbol, Pádel, Barbería...).
// - Adivina la categoría de los servicios nuevos o sin categoría.
// - Columnas opcionales en Servicios: "Antes de venir" y "Cuidados después".
//   Se muestran al cliente cuando confirma el turno.
// Ganchos: Alta.gs (catAplicar_ antes de escribir Servicios, catAdivinar_ por servicio)
//          Turnos_Local.gs (tuDatos_ lee antes/cuidados; la reserva usa catMensaje_).
// Solo editor: catMigrarTodo() aplica todo a la plantilla y a los locales de turnos.
// ─────────────────────────────────────────────────────────────
const CAT_RUBROS = [
  [/lavadero|lava ?autos|lavado de (autos|vehic|veh[ií]c)|car ?wash|detailing|est[eé]tica (vehicular|automotor)/i, ['Lavado', 'Tapizados', 'Detailing', 'Otro']],
  [/barber/i, ['Corte', 'Barba', 'Corte y barba', 'Color', 'Tratamientos', 'Otro']],
  [/cancha|complejo|p[aá]del|f[uú]tbol|tenis/i, ['Fútbol', 'Pádel', 'Tenis', 'Básquet', 'Otro']],
  [/clase|yoga|pilates|danza|gimnas|entrenam/i, ['Clases', 'Clases particulares', 'Evaluación', 'Masajes', 'Terapias', 'Otro']],
  [/masaj|terapi|kinesi|holist/i, ['Masajes', 'Terapias', 'Faciales', 'Corporales', 'Bienestar', 'Evaluación', 'Otro']],
  [/est[eé]tic|u[ñn]as|nail|pesta[ñn]|lash|ceja|depila|cosm[eé]t|\bspa\b|facial|belleza/i,
    ['Uñas', 'Pies', 'Cejas y pestañas', 'Faciales', 'Corporales', 'Depilación', 'Masajes', 'Maquillaje', 'Bienestar', 'Tratamientos', 'Otro']],
  [/pelu|hair|sal[oó]n/i, ['Corte', 'Color', 'Peinado', 'Tratamientos', 'Alisados', 'Novias y eventos', 'Uñas', 'Cejas y pestañas', 'Otro']]
];
// Orden importa: la primera regla que coincide (y que existe en la lista del rubro) gana.
const CAT_REGLAS = [
  ['Detailing', /detail|pulid|encerad|cer[aá]mic|tratamiento de pintura|ozono/], ['Tapizados', /tapiz|asiento|alfombr|butaca/], ['Lavado', /lavad|lavado|exterior|interior|aspirad|motor/],
  ['Pies', /pedicur|\bpies?\b|podolog/],
  ['Uñas', /u[ñn]as|manicur|esmalt|semiperm|kapping|gelific|\bgel\b|acr[ií]lic|esculpid|\bnails?\b|retirad|service.*(largo|u[ñn]a|gel)/],
  ['Cejas y pestañas', /ceja|pesta[ñn]|lifting|laminad|perfilad|\blash|brow|microblad/],
  ['Depilación', /depil|\bcera\b|l[aá]ser|descartable/],
  ['Corporales', /corporal|estr[ií]as|celulit|reductor|modelador|maderoterap|cavitaci|presoterap|espalda/],
  ['Faciales', /facial|limpieza|peeling|dermapl|microneedl|dermapen|acn[eé]|ros[aá]cea|plasma|col[aá]geno|\bhilos\b|rostro|labial|manchas|hydra|radiofrec/],
  ['Masajes', /masaj|drenaj|reflexolog|descontract/],
  ['Maquillaje', /maquill|make ?up/],
  ['Bienestar', /access|reiki|energ[eé]tic|holist|meditaci|biomagnet/],
  ['Corte y barba', /corte.*barba|barba.*corte/],
  ['Barba', /barba|afeit|perfilado de barba/],
  ['Color', /color|tintur|mecha|reflej|balayage|decolor|platin/],
  ['Alisados', /alisad|keratin|botox capilar|nanoplast/],
  ['Peinado', /peinad|brushing|recogid|ondas/],
  ['Novias y eventos', /novia|evento|15 a[ñn]os/],
  ['Tratamientos', /tratam|nutric|hidrat|capilar/],
  ['Corte', /corte/],
  ['Fútbol', /f[uú]tbol/], ['Pádel', /p[aá]del/], ['Tenis', /tenis/], ['Básquet', /b[aá]squet/],
  ['Clases particulares', /particular|individual/], ['Evaluación', /evaluaci/], ['Clases', /clase/]
];
function catNorm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }

// Lista de categorías del rubro, o null si el tipo de negocio no se reconoce (queda la lista general).
function catLista_(tipo) {
  const t = String(tipo || '');
  for (const [re, l] of CAT_RUBROS) if (re.test(t)) return l.slice();
  return null;
}

// Categoría sugerida para un servicio. Respeta la que vino si existe en el rubro.
function catAdivinar_(cat, nombre, tipo) {
  const lista = catLista_(tipo);
  if (!lista) return typeof alCatTurnos_ === 'function' ? alCatTurnos_(cat, nombre, tipo) : (cat || 'Otro');
  const a = catNorm_(cat), b = catNorm_(nombre);
  const igual = lista.filter(x => catNorm_(x) === a && x !== 'Otro')[0]; if (igual) return igual;
  for (const txt of [a, b]) {
    if (!txt) continue;
    for (const [k, re] of CAT_REGLAS) if (lista.indexOf(k) >= 0 && re.test(txt)) return k;
  }
  return 'Otro';
}

function catTipo_(ss) {
  const c = {}; nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) c[r.Clave] = r.Valor; });
  return String(c.tipo_negocio || '');
}
function catColServicios_(sh) {
  const h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  return h.indexOf('Categoría') + 1;
}

// Pone en Servicios › Categoría la lista del rubro (más las categorías que el local ya usa, para no romper nada).
function catAplicar_(ss, tipo) {
  const sh = ss.getSheetByName('Servicios'); if (!sh) return 'sin Servicios';
  tipo = tipo || catTipo_(ss);
  const base = catLista_(tipo); if (!base) return 'sin lista para "' + tipo + '"';
  const col = catColServicios_(sh); if (!col) return 'sin columna Categoría';
  const rg = sh.getRange(4, col, Math.max(1, sh.getMaxRows() - 3), 1);
  const usadas = rg.getDisplayValues().map(r => String(r[0]).trim()).filter(Boolean);
  const extra = usadas.filter((x, i) => usadas.indexOf(x) === i && base.indexOf(x) < 0);
  const lista = base.slice(0, -1).concat(extra, ['Otro']);
  rg.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(false).build());
  return lista.length + ' categorías';
}

// Completa las categorías vacías u "Otro" cuando hay una sugerencia clara. Devuelve los cambios.
function catCompletar_(ss, tipo) {
  const sh = ss.getSheetByName('Servicios'); if (!sh || sh.getLastRow() < 4) return [];
  tipo = tipo || catTipo_(ss);
  const h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0], cc = h.indexOf('Categoría'), cs = h.indexOf('Servicio');
  if (cc < 0 || cs < 0) return [];
  const n = sh.getLastRow() - 3, v = sh.getRange(4, 1, n, sh.getLastColumn()).getDisplayValues(), cambios = [];
  const col = v.map(r => {
    const actual = String(r[cc]).trim();
    if (!String(r[cs]).trim() || (actual && actual !== 'Otro')) return [actual];
    const nueva = catAdivinar_('', r[cs], tipo);
    if (nueva !== 'Otro' && nueva !== actual) { cambios.push(r[cs] + ' → ' + nueva); return [nueva]; }
    return [actual];
  });
  if (cambios.length) sh.getRange(4, cc + 1, n, 1).setValues(col);
  return cambios;
}

// Agrega las columnas "Antes de venir" y "Cuidados después" a Servicios si faltan.
const CAT_COLS_EXTRA = [['Antes de venir', 'Ej.: vení sin maquillaje. Se muestra al confirmar el turno.'], ['Cuidados después', 'Ej.: no mojar 24 h. Se muestra al confirmar el turno.']];
function catColumnas_(ss) {
  const sh = ss.getSheetByName('Servicios'); if (!sh) return 0;
  let h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0], n = 0;
  CAT_COLS_EXTRA.forEach(([t, nota]) => {
    if (h.indexOf(t) >= 0) return;
    const ult = h.filter(String).length;
    if (sh.getMaxColumns() <= ult) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
    sh.getRange(3, ult).copyTo(sh.getRange(3, ult + 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(3, ult + 1).setValue(t).setNote(nota);
    sh.getRange(4, ult + 1, Math.max(1, sh.getMaxRows() - 3), 1).clearDataValidations().setWrap(true);
    sh.setColumnWidth(ult + 1, 240);
    h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; n++;
  });
  return n;
}

// Mensaje de confirmación del turno con las indicaciones del servicio.
function catMensaje_(base, S) {
  let m = String(base || '').trim() || 'Te esperamos.';
  if (S && S.antes) m += '\n\nAntes de venir: ' + S.antes;
  if (S && S.cuidados) m += '\n\nDespués del turno: ' + S.cuidados;
  return m;
}

// Solo editor: aplica categorías por rubro, completa las que faltan y suma las columnas nuevas
// en la plantilla de turnos y en todos los locales de turnos. Idempotente.
function catMigrarTodo() {
  CacheService.getScriptCache().remove('tu_locales');
  const ids = {}, plantilla = nlProp_('TURNOS_PLANTILLA_ID');
  if (plantilla) ids[plantilla] = 'plantilla';
  Object.keys(tuLocales_()).forEach(slug => { ids[tuLocales_()[slug].sheet] = slug; });
  Object.keys(ids).forEach(id => {
    try {
      const ss = SpreadsheetApp.openById(id), tipo = catTipo_(ss);
      const col = catColumnas_(ss), val = ids[id] === 'plantilla' ? 'lista general' : catAplicar_(ss, tipo), camb = ids[id] === 'plantilla' ? [] : catCompletar_(ss, tipo);
      Logger.log(ids[id] + ' (' + tipo + '): ' + val + ', columnas nuevas ' + col + (camb.length ? ', categorías: ' + camb.join('; ') : ''));
    } catch (err) { Logger.log(ids[id] + ': ERROR ' + err); }
  });
}

// Solo editor: prueba sin escribir nada.
function probarCategorias() {
  const casos = [['Uñas', ['Gelificadas Largo 1-2', 'Service Largo 3-4', 'Retirado', 'Belleza de pies', 'Hilos de colágeno', 'Plasma Pen', 'Trat. Estrías (plasma pen)', 'Barras de Access', 'Facelift Energético', 'Limpieza espalda', 'Masajes Facial', 'Lifting']],
    ['Barbería', ['Corte y barba', 'Perfilado de barba', 'Corte']], ['Cancha / complejo', ['Pádel 1 hora']], ['Peluquería', ['Balayage', 'Alisado con keratina']], ['Otro', ['Cualquier cosa']]];
  casos.forEach(([tipo, ns]) => Logger.log(tipo + ': ' + JSON.stringify(catLista_(tipo)) + '\n  ' + ns.map(n => n + ' → ' + catAdivinar_('', n, tipo)).join(' | ')));
}
