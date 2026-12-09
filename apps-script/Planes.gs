// ════════════════════════════════════════════════════════════════════════════
// Nodelico · Plan y servicios contratados por local (prefijo pl)
// Facu elige el plan (Página / Nivel 1 / 2 / 3) y los agregados al crear el link de alta
// (invitar.html) o después, para un local que ya existe. El panel del local muestra solo lo contratado.
//
// Dónde queda guardado:
//   - Invitaciones (Nodelico_Locales): columnas Plan y Servicios. Al usarse el link, el local la hereda.
//   - Locales (Nodelico_Locales): columnas Plan y Servicios. Vacío = local viejo: el panel muestra todo.
//   - Planilla del local, Configuración: reactivador (Sí/No) y, en restaurantes, mod_mesa (Sí/No).
//   - CRM Clientes_Activos: Paquete y Abono_Mensual (busca la fila por el link de la planilla).
//
// Acciones (todas entran por EX_ACCIONES, que Alta.gs ya atiende; no hace falta tocar otros archivos):
//   plan_ver      público  { slug }                       → { ok, plan, servicios | null }
//   pl_invitar    admin    { k, para, rubro, notas, plan, servicios } → igual que alta_invitar
//   pl_lista      admin    { k }                          → { ok, locales: [{ slug, plan, servicios }], catalogo }
//   pl_guardar    admin    { k, slug, plan, servicios }   → { ok }
// Qué esconde cada servicio en el panel lo decide panel.html (GitHub), así se ajusta sin deploy.
// ════════════════════════════════════════════════════════════════════════════

// nivel: con qué plan general se corresponde (decide qué funciones trae por defecto).
// solo: 'alq' = planes propios de administración de alquileres, por cantidad de contratos (Facu, 9/12/2026).
var PL_PLANES = [
  { k: 'pagina', n: 'Plan Página', precio: 45000, nivel: 'pagina' },
  { k: 'n1', n: 'Nivel 1 · Recepcionista IA', precio: 125000, nivel: 'n1' },
  { k: 'n2', n: 'Nivel 2 · Agendador y CRM', precio: 160000, nivel: 'n2' },
  { k: 'n3', n: 'Nivel 3 · Reactivador', precio: 220000, nivel: 'n3' },
  { k: 'aq0', n: 'Alquileres · Propietario (hasta 5 contratos)', precio: 15000, nivel: 'pagina', solo: 'alq', contratos: 5 },
  { k: 'aq1', n: 'Alquileres · Administración (hasta 40 contratos)', precio: 45000, nivel: 'pagina', solo: 'alq', contratos: 40 },
  { k: 'aq2', n: 'Alquileres · Administración + IA (hasta 100 contratos)', precio: 120000, nivel: 'n2', solo: 'alq', contratos: 100 },
  { k: 'aq3', n: 'Alquileres · Inmobiliaria completa (hasta 250 contratos)', precio: 180000, nivel: 'n3', solo: 'alq', contratos: 250 }
];
var PL_NIVELES = ['pagina', 'n1', 'n2', 'n3'];
// desde: el plan más bajo que lo trae. agregado: se suma aparte (precio por mes, o único si unico = true).
var PL_SERVICIOS = [
  { k: 'bot', n: 'Bot de WhatsApp e Instagram', d: 'Mensajes y Bot WhatsApp en el panel', desde: 'n1' },
  { k: 'asistente', n: 'Asistente del panel', d: 'Cargar cambios rápido escribiendo', desde: 'n2' },
  { k: 'reactivador', n: 'Reactivador de clientes', d: 'Seguimiento a 48 h y clientes que no vuelven', desde: 'n3' },
  { k: 'facturacion', n: 'Facturación electrónica ARCA', d: 'Pestaña Facturas y botón Facturar', desde: 'pagina' },
  { k: 'salon', n: 'Gestión del salón', d: 'Mesas, mozos y propinas, pedir y llamar al mozo por QR', agregado: true, precio: 45000, solo: 'resto' },
  { k: 'contratos50', n: '50 contratos más', d: 'Por encima del límite del plan de alquileres', agregado: true, precio: 15000, solo: 'alq' },
  { k: 'web', n: 'Web a medida', d: 'Diseño propio y dominio (pago único)', agregado: true, precio: 600000, unico: true }
];

function plOrden_(plan) { for (var i = 0; i < PL_PLANES.length; i++) if (PL_PLANES[i].k === plan) return i; return -1; }
function plNivel_(plan) { var o = plOrden_(plan); return o < 0 ? -1 : PL_NIVELES.indexOf(PL_PLANES[o].nivel); }

// Servicios que trae un plan por defecto (sin agregados).
function plPorDefecto_(plan) {
  var o = plNivel_(plan); if (o < 0) return [];
  return PL_SERVICIOS.filter(function (s) { return !s.agregado && PL_NIVELES.indexOf(s.desde) <= o; }).map(function (s) { return s.k; });
}

// Limpia lo que llega del navegador: plan válido y servicios conocidos, sin repetidos.
function plLimpiar_(plan, servicios) {
  plan = String(plan || '');
  if (plOrden_(plan) < 0) return null;
  var conocidos = {}; PL_SERVICIOS.forEach(function (s) { conocidos[s.k] = 1; });
  var lista = Array.isArray(servicios) ? servicios : String(servicios || '').split(',');
  var vistos = {}, out = [];
  lista.forEach(function (x) { x = String(x || '').trim(); if (conocidos[x] && !vistos[x]) { vistos[x] = 1; out.push(x); } });
  return { plan: plan, servicios: out };
}

function plNombre_(plan) { var o = plOrden_(plan); return o < 0 ? '' : PL_PLANES[o].n; }

// Columna por nombre en la fila 3 de encabezados; la agrega al final si no está.
function plColumna_(sh, nombre) {
  var c = sh.getLastColumn(), h = sh.getRange(3, 1, 1, Math.max(c, 1)).getDisplayValues()[0], i = h.indexOf(nombre);
  if (i >= 0) return i + 1;
  sh.getRange(3, c + 1).setValue(nombre).setFontWeight('bold');
  return c + 1;
}

function plEscribir_(hoja, clave, valorClave, datos) {
  var lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), sh = lc.getSheetByName(hoja); if (!sh) return false;
  var cols = {}; Object.keys(datos).forEach(function (k) { cols[k] = plColumna_(sh, k); });
  var fila = (nlLeer_(lc, hoja).filter(function (r) { return String(r[clave]) === String(valorClave); })[0] || {}).row_number;
  if (!fila) return false;
  Object.keys(datos).forEach(function (k) { sh.getRange(fila, cols[k]).setValue(datos[k]); });
  return true;
}

// Plan de un local. null = local sin plan cargado (viejo): el panel muestra todo.
function plDe_(slug) {
  slug = String(slug || '');
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  var cache = CacheService.getScriptCache(), ck = 'pl_' + slug, c = cache.get(ck);
  if (c) return c === '-' ? null : JSON.parse(c);
  var lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID')), r = null;
  var loc = nlLeer_(lc, 'Locales').filter(function (x) { return x.Slug === slug; })[0];
  if (loc && loc.Plan) r = plLimpiar_(loc.Plan, loc.Servicios);
  if (!r && loc) {
    // Alta hecha con un link que traía plan: lo pasa al local la primera vez que se pide.
    var inv = nlLeer_(lc, 'Invitaciones').filter(function (x) { return x.Slug === slug && x.Plan; })[0];
    if (inv) {
      r = plLimpiar_(inv.Plan, inv.Servicios);
      if (r) try { plAplicar_(slug, r, loc); } catch (e) { console.log('plDe_ aplicar: ' + e); }
    }
  }
  cache.put(ck, r ? JSON.stringify(r) : '-', 600);
  return r;
}

// Guarda plan y servicios en Locales y los aplica en la planilla del local y en el CRM.
function plAplicar_(slug, r, loc) {
  plEscribir_('Locales', 'Slug', slug, { Plan: r.plan, Servicios: r.servicios.join(',') });
  CacheService.getScriptCache().remove('pl_' + slug);
  var tiene = function (k) { return r.servicios.indexOf(k) >= 0; };
  if (loc && loc.Planilla) {
    try {
      var ss = SpreadsheetApp.openById(loc.Planilla), cfg = { reactivador: tiene('reactivador') ? 'Sí' : 'No' };
      if (String(loc.Rubro) === 'Restaurante') cfg.mod_mesa = tiene('salon') ? 'Sí' : 'No';
      plConfig_(ss, cfg);
    } catch (e) { console.log('plAplicar_ planilla: ' + e); }
    try { plCrm_(loc.Planilla, r); } catch (e) { console.log('plAplicar_ CRM: ' + e); }
  }
}

// Escribe claves de Configuración (Clave en A, Valor en C); si la clave no está, la suma al final.
function plConfig_(ss, obj) {
  var sh = ss.getSheetByName('Configuración'); if (!sh) return;
  var n = sh.getLastRow(), claves = n > 3 ? sh.getRange(4, 1, n - 3, 1).getValues().map(function (x) { return String(x[0]); }) : [];
  Object.keys(obj).forEach(function (k) {
    var i = claves.indexOf(k);
    if (i >= 0) sh.getRange(4 + i, 3).setValue(obj[k]);
    else { sh.appendRow([k, '', obj[k]]); claves.push(k); }
  });
}

// CRM Clientes_Activos: Paquete (plan + agregados) y Abono_Mensual (sin pagos únicos).
function plCrm_(planillaId, r) {
  var sh = SpreadsheetApp.openById(AL_CRM_ID).getSheetByName('Clientes_Activos'); if (!sh) return;
  var v = sh.getDataRange().getDisplayValues(), h = v[0], cL = h.indexOf('Link_Sheet_Cliente'), cP = h.indexOf('Paquete'), cA = h.indexOf('Abono_Mensual');
  if (cL < 0 || cP < 0) return;
  var plan = PL_PLANES[plOrden_(r.plan)], abono = plan.precio, extras = [];
  PL_SERVICIOS.forEach(function (s) {
    if (!s.agregado || r.servicios.indexOf(s.k) < 0) return;
    extras.push(s.n); if (!s.unico) abono += s.precio;
  });
  for (var i = v.length - 1; i > 0; i--) {
    if (v[i][cL].indexOf(planillaId) < 0) continue;
    sh.getRange(i + 1, cP + 1).setValue(plan.n + (extras.length ? ' + ' + extras.join(' + ') : ''));
    if (cA >= 0) sh.getRange(i + 1, cA + 1).setValue(abono);
    return;
  }
}

function plCatalogo_() {
  return { planes: PL_PLANES.map(function (p) { return { k: p.k, n: p.n, precio: p.precio, solo: p.solo || '', contratos: p.contratos || 0, servicios: plPorDefecto_(p.k) }; }),
    servicios: PL_SERVICIOS.map(function (s) { return { k: s.k, n: s.n, d: s.d, agregado: !!s.agregado, precio: s.precio || 0, unico: !!s.unico, solo: s.solo || '' }; }) };
}

function plManejar_(acc, b) {
  b = b || {};
  if (acc === 'plan_ver') {
    var r = plDe_(b.slug);
    return { ok: true, plan: r ? r.plan : '', servicios: r ? r.servicios : null };
  }
  alAdmin_(b.k);
  if (acc === 'pl_invitar') {
    var lim = b.plan ? plLimpiar_(b.plan, b.servicios) : null;
    if (b.plan && !lim) return { ok: false, error: 'Elegí un plan válido.' };
    var o = alInvitar_(b);
    if (o && o.ok && lim) plEscribir_('Invitaciones', 'Código', o.codigo, { Plan: lim.plan, Servicios: lim.servicios.join(',') });
    return o;
  }
  if (acc === 'pl_lista') {
    var lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
    var locs = nlLeer_(lc, 'Locales').map(function (x) { return { slug: x.Slug, plan: x.Plan || '', servicios: x.Plan ? String(x.Servicios || '').split(',').filter(String) : null }; });
    var invs = nlLeer_(lc, 'Invitaciones').map(function (x) { return { codigo: x['Código'], plan: x.Plan || '', nombre: plNombre_(x.Plan) }; });
    return { ok: true, locales: locs, invitaciones: invs, catalogo: plCatalogo_() };
  }
  if (acc === 'pl_guardar') {
    var lim2 = plLimpiar_(b.plan, b.servicios);
    if (!lim2) return { ok: false, error: 'Elegí un plan válido.' };
    var lc2 = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
    var loc = nlLeer_(lc2, 'Locales').filter(function (x) { return x.Slug === String(b.slug || ''); })[0];
    if (!loc) return { ok: false, error: 'No encontré ese local.' };
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { plAplicar_(loc.Slug, lim2, loc); } finally { lock.releaseLock(); }
    return { ok: true, plan: lim2.plan, servicios: lim2.servicios };
  }
  return { ok: false, error: 'Acción desconocida' };
}

if (typeof EX_ACCIONES !== 'undefined') ['plan_ver', 'pl_invitar', 'pl_lista', 'pl_guardar'].forEach(function (a) {
  EX_ACCIONES[a] = function (b) { return plManejar_(a, b); };
});
