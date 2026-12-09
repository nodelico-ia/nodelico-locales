// Nodelico · Extras del panel y la página (carta editable, horarios y feriados, números, carta en inglés).
// Lo llama altaInterceptar_ (Alta.gs) antes que el resto del web app. Todo valida el código del panel.

var EX_ACCIONES = { salon_foto: function (b) { return alFoto_(b); }, salon_plato: function (b) { return exPlato_(b); },
  salon_horario: function (b) { return exHorario_(b); }, salon_numeros: function (b) { return exNumeros_(b); } };

// Local de restaurante + código del panel. Devuelve { error } o { L, ss, cfg, slug }.
function exLocal_(b) {
  const slug = String(b.slug || '').toLowerCase().trim(), L = nlLocales_()[slug];
  if (!L) return { error: 'No encontré el local.' };
  const ss = SpreadsheetApp.openById(L.sheet), cfg = {};
  nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  const k = String(cfg.codigo_salon || '').trim();
  if (!k || String(b.k || '') !== k) return { error: 'El link del panel no es válido.' };
  return { L, ss, cfg, slug };
}
function exLista_(sh, nombreCol) {
  const h = sh.getRange(3, 1, 1, sh.getLastColumn()).getDisplayValues()[0], c = h.indexOf(nombreCol) + 1; if (!c) return null;
  const dv = sh.getRange(4, c).getDataValidation();
  return dv && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? dv.getCriteriaValues()[0] : null;
}
function exConLock_(f) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return f(); } finally { try { SpreadsheetApp.flush(); } catch (e) {} lk.releaseLock(); } }
function exMismo_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

// ── Carta: agregar, editar y quitar platos desde el panel ──
function exPlato_(b) {
  const c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  const sh = c.ss.getSheetByName('Menú'); if (!sh) return { ok: false, error: 'La planilla no tiene la pestaña Menú.' };
  const cats = exLista_(sh, 'Categoría') || [], etqs = exLista_(sh, 'Etiqueta') || [];
  const op = String(b.op || '');
  if (op === 'listas') return { ok: true, categorias: cats, etiquetas: etqs };
  return exConLock_(function () {
    const filas = nlLeer_(c.ss, 'Menú').filter(r => String(r.Plato || '').trim());
    const orig = alTxt_(b.original, 80), fila = orig ? filas.filter(r => exMismo_(r.Plato, orig))[0] : null;
    if (orig && !fila) return { ok: false, error: 'Ese plato ya no está en la carta. Actualizá la pantalla.' };
    if (op === 'borrar') {
      if (!fila) return { ok: false, error: 'Falta el plato.' };
      sh.deleteRow(fila.row_number);
      return { ok: true, borrado: fila.Plato };
    }
    if (op !== 'guardar') return { ok: false, error: 'Acción desconocida.' };
    const plato = alCapital_(alTxt_(b.plato, 80)); if (!plato) return { ok: false, error: 'Poné el nombre del plato.' };
    if (filas.some(r => exMismo_(r.Plato, plato) && (!fila || r.row_number !== fila.row_number))) return { ok: false, error: 'Ya hay un plato con ese nombre.' };
    const precio = alPrecio_(b.precio);
    if (precio === '' && String(b.precio || '').trim()) return { ok: false, error: 'Revisá el precio: solo números.' };
    const cat = cats.length ? alEnLista_(alTxt_(b.cat, 40) || cats[0], cats) : (alTxt_(b.cat, 40) || 'Principales');
    const etq = alTxt_(b.etiqueta, 40), obj = {
      'Categoría': cat, Plato: plato, 'Descripción': alTxt_(b.desc, 200), Precio: precio,
      Etiqueta: etq && etqs.length ? (etqs.indexOf(etq) >= 0 ? etq : '') : etq, Destacado: b.destacado === true
    };
    let row;
    if (fila) { row = fila.row_number; nlEscribirFila_(sh, nlEncabezados_(sh), row, obj); }
    else { obj.Disponible = true; row = nlAgregar_(c.ss, 'Menú', obj, 'Plato'); }
    return { ok: true, plato: plato, fila: row };
  });
}

// ── Horarios de la semana y fechas especiales (feriados, vacaciones, eventos) ──
function exHorario_(b) {
  const c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  const ho = c.ss.getSheetByName('Horarios'), fe = c.ss.getSheetByName('Fechas_Especiales');
  if (!ho) return { ok: false, error: 'La planilla no tiene la pestaña Horarios.' };
  const op = String(b.op || 'ver');
  const ver = function () {
    const dias = nlLeer_(c.ss, 'Horarios').filter(r => AL_DIAS.indexOf(r['Día']) >= 0).map(r => ({
      dia: r['Día'], abre: /^(true|s[ií])$/i.test(r.Abre), d1: alHora_(r['Mediodía desde']), h1: alHora_(r['Mediodía hasta']),
      d2: alHora_(r['Noche desde']), h2: alHora_(r['Noche hasta']), delivery: /^(true|s[ií])$/i.test(r.Delivery)
    }));
    const hoy = Utilities.formatDate(new Date(), AL_TZ, 'yyyyMMdd');
    const fechas = fe ? nlLeer_(c.ss, 'Fechas_Especiales').map(r => {
      const m = String(r.Fecha || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (!m) return null;
      const iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
      return { fecha: iso, txt: String(r.Fecha), que: String(r['Qué pasa'] || ''), detalle: String(r.Detalle || ''), vieja: iso.replace(/-/g, '') < hoy };
    }).filter(Boolean).sort((x, y) => x.fecha < y.fecha ? -1 : 1) : [];
    return { ok: true, dias: dias, fechas: fechas.filter(f => !f.vieja), tipos: (fe && exLista_(fe, 'Qué pasa')) || ['Cerrado', 'Horario especial', 'Evento'] };
  };
  if (op === 'ver') return ver();
  return exConLock_(function () {
    if (op === 'guardar') {
      const h = nlEncabezados_(ho), filas = nlLeer_(c.ss, 'Horarios'), err = [];
      (Array.isArray(b.dias) ? b.dias : []).forEach(x => {
        const f = filas.filter(r => r['Día'] === x.dia)[0]; if (!f) return;
        const t = [[alHora_(x.d1), alHora_(x.h1)], [alHora_(x.d2), alHora_(x.h2)]];
        if (x.abre && !(t[0][0] && t[0][1]) && !(t[1][0] && t[1][1])) err.push(x.dia);
        nlEscribirFila_(ho, h, f.row_number, { Abre: !!x.abre, 'Mediodía desde': t[0][0], 'Mediodía hasta': t[0][1], 'Noche desde': t[1][0], 'Noche hasta': t[1][1], Delivery: !!x.abre && !!x.delivery, Notas: x.abre ? '' : 'Cerrado' });
      });
      if (err.length) return Object.assign(ver(), { aviso: 'Revisá el horario de: ' + err.join(', ') + '. Marcaste que abre pero falta la hora.' });
      return ver();
    }
    if (!fe) return { ok: false, error: 'La planilla no tiene la pestaña Fechas_Especiales.' };
    const m = String(b.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return { ok: false, error: 'Elegí la fecha.' };
    const igual = r => { const x = String(r.Fecha || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return x && +x[1] === +m[3] && +x[2] === +m[2] && +x[3] === +m[1]; };
    if (op === 'fecha_borrar') {
      const f = nlLeer_(c.ss, 'Fechas_Especiales').filter(igual)[0]; if (f) fe.deleteRow(f.row_number);
      return ver();
    }
    if (op === 'fecha_agregar') {
      const tipos = exLista_(fe, 'Qué pasa'), que = tipos ? alEnLista_(alTxt_(b.que, 30) || 'Cerrado', tipos) : (alTxt_(b.que, 30) || 'Cerrado');
      const obj = { Fecha: new Date(+m[1], +m[2] - 1, +m[3], 12), 'Qué pasa': que, Detalle: alTxt_(b.detalle, 120) };
      const f = nlLeer_(c.ss, 'Fechas_Especiales').filter(igual)[0];
      if (f) nlEscribirFila_(fe, nlEncabezados_(fe), f.row_number, obj); else nlAgregar_(c.ss, 'Fechas_Especiales', obj, 'Fecha');
      return ver();
    }
    return { ok: false, error: 'Acción desconocida.' };
  });
}

// ── Números del local: últimos N días contra los N anteriores ──
function exNumeros_(b) {
  const c = exLocal_(b); if (c.error) return { ok: false, error: c.error };
  const hoy = new Date(), anio = +Utilities.formatDate(hoy, AL_TZ, 'yyyy'), DIA = 864e5;
  const dias = Math.max(7, Math.min(90, parseInt(b.dias, 10) || 30)), desde = hoy.getTime() - dias * DIA, antes = desde - dias * DIA;
  // "27/11 01:18", "vie 27/11/2026" o "27/11/2026 13:00" → milisegundos (hora de Buenos Aires)
  const cuando = s => {
    const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?:\D+(\d{1,2}):(\d{2}))?/); if (!m) return 0;
    let y = m[3] ? +m[3] : anio, t = Date.UTC(y, +m[2] - 1, +m[1], (+m[4] || 0) + 3, +m[5] || 0);
    if (!m[3] && t > hoy.getTime() + DIA) t = Date.UTC(y - 1, +m[2] - 1, +m[1], (+m[4] || 0) + 3, +m[5] || 0);
    return t;
  };
  const plata = v => Number(String(v || '').replace(/[^0-9]/g, '')) || 0;
  const SEM = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const ped = nlLeer_(c.ss, 'Pedidos').filter(r => r.ID && !/cancel/i.test(r.Estado || ''));
  const resv = nlLeer_(c.ss, 'Reservas').filter(r => r.ID);
  const opin = nlLeer_(c.ss, 'Opiniones').filter(r => r.ID);
  const cli = nlLeer_(c.ss, 'Clientes').filter(r => r.WhatsApp);
  const en = (t, a, z) => t >= a && t < z;
  const resumenPedidos = (a, z) => { const p = ped.filter(r => en(cuando(r['Fecha y hora']), a, z)); return { n: p.length, total: p.reduce((s, r) => s + plata(r.Total), 0) }; };
  const pa = resumenPedidos(desde, Infinity), pb = resumenPedidos(antes, desde);
  const pedAhora = ped.filter(r => cuando(r['Fecha y hora']) >= desde);
  const platos = {}, porDia = [0, 0, 0, 0, 0, 0, 0], porHora = {}, porTipo = {};
  pedAhora.forEach(r => {
    String(r.Pedido || '').split(/,|\n| y (?=\d)/).forEach(x => {
      const m = x.trim().match(/^(\d+)\s*(?:x\s*)?(.+)$/i); const n = m ? +m[1] : 1, p = alCapital_((m ? m[2] : x).trim()).slice(0, 60);
      if (p) platos[p] = (platos[p] || 0) + n;
    });
    const t = cuando(r['Fecha y hora']), d = new Date(t - 3 * 36e5);
    porDia[d.getUTCDay()]++; const h = d.getUTCHours(); porHora[h] = (porHora[h] || 0) + 1;
    porTipo[r.Entrega || 'Otro'] = (porTipo[r.Entrega || 'Otro'] || 0) + 1;
  });
  const ra = resv.filter(r => en(cuando(r.Fecha), desde, hoy.getTime() + DIA)), rb = resv.filter(r => en(cuando(r.Fecha), antes, desde));
  const noVino = ra.filter(r => /no vino/i.test(r.Estado || '')).length, llego = ra.filter(r => /lleg/i.test(r.Estado || '')).length;
  const oa = opin.filter(r => cuando(r['Fecha y hora']) >= desde), prom = oa.length ? Math.round(oa.reduce((s, r) => s + (+r.Estrellas || 0), 0) / oa.length * 10) / 10 : 0;
  const nuevos = cli.filter(r => cuando(r['Primer contacto']) >= desde).length, vuelven = cli.filter(r => (+r.Visitas || 0) >= 2).length;
  return {
    ok: true, dias: dias,
    pedidos: { n: pa.n, total: pa.total, ticket: pa.n ? Math.round(pa.total / pa.n) : 0, antes: pb.n, totalAntes: pb.total, porTipo: porTipo },
    top: Object.keys(platos).map(k => ({ plato: k, n: platos[k] })).sort((x, y) => y.n - x.n).slice(0, 8),
    semana: SEM.map((d, i) => ({ dia: d, n: porDia[i] })),
    horas: Object.keys(porHora).map(h => ({ hora: +h, n: porHora[h] })).sort((x, y) => x.hora - y.hora),
    reservas: { n: ra.length, antes: rb.length, personas: ra.reduce((s, r) => s + (+r.Personas || 0), 0), noVino: noVino, llego: llego },
    opiniones: { n: oa.length, promedio: prom },
    clientes: { total: cli.length, nuevos: nuevos, vuelven: vuelven }
  };
}

// ── Carta en inglés: traducción automática con caché (la usa la página del local) ──
function exTraducir_(textos) {
  const lista = textos.map(t => String(t || '').trim()).filter((t, i, a) => t && a.indexOf(t) === i).slice(0, 400);
  if (!lista.length) return {};
  const cache = CacheService.getScriptCache(), clave = t => 'tr_en_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, t, Utilities.Charset.UTF_8));
  const claves = lista.map(clave), hay = cache.getAll(claves), out = {}, faltan = [];
  lista.forEach((t, i) => { if (hay[claves[i]] != null) out[t] = hay[claves[i]]; else faltan.push(t); });
  const nuevos = {};
  for (let i = 0; i < faltan.length; i += 40) {
    const grupo = faltan.slice(i, i + 40); let tr = [];
    try { tr = LanguageApp.translate(grupo.join('\n'), 'es', 'en').split('\n'); } catch (e) { tr = []; }
    if (tr.length !== grupo.length) tr = grupo.map(t => { try { return LanguageApp.translate(t, 'es', 'en'); } catch (e) { return ''; } });
    grupo.forEach((t, j) => { const v = String(tr[j] || '').trim(); if (v) { out[t] = v; nuevos[clave(t)] = v; } });
  }
  if (Object.keys(nuevos).length) cache.putAll(nuevos, 21600);
  return out;
}
// Textos fijos de la carta (no pasan por el traductor).
var EX_EN_FIJOS = { 'La carta': 'Menu', 'Sin stock hoy': 'Sold out today', 'Recomendado': 'Recommended', 'Plato del día': 'Dish of the day',
  'Precios en pesos. Pueden cambiar sin aviso.': 'Prices in Argentine pesos. They may change without notice.', 'Vegetariano': 'Vegetarian', 'Vegano': 'Vegan',
  'Sin TACC': 'Gluten free', 'Picante': 'Spicy', 'Para compartir': 'To share', 'Todos': 'All', 'Entradas': 'Starters', 'Principales': 'Mains', 'Pastas': 'Pasta',
  'Pizzas': 'Pizzas', 'Minutas': 'Quick dishes', 'Postres': 'Desserts', 'Bebidas': 'Drinks', 'Promos': 'Deals', 'Otros': 'Other' };
// Lo llama N_pagina: arma { texto en español: texto en inglés } para la carta de un local.
function exCartaEn_(menu, cfg) {
  if (/^no$/i.test(String(cfg.carta_ingles || ''))) return null;
  const t = [];
  menu.forEach(r => { t.push(r.Plato, r['Descripción'], r['Categoría']); });
  t.push(cfg.plato_del_dia);
  const fijos = EX_EN_FIJOS, pedir = t.filter(x => x && !fijos[String(x).trim()]);
  let tr = {}; try { tr = exTraducir_(pedir); } catch (e) { console.log('Traducción falló: ' + e); }
  return Object.assign({}, tr, fijos);
}

// ── Pruebas (solo lectura, contra la demo La Esquina) ──
function probarExtras() {
  const b = { slug: 'la-esquina', k: '41528f1e70' };
  Logger.log(JSON.stringify(exPlato_(Object.assign({ op: 'listas' }, b))));
  Logger.log(JSON.stringify(exHorario_(Object.assign({ op: 'ver' }, b))).slice(0, 1500));
  Logger.log(JSON.stringify(exNumeros_(Object.assign({ dias: 90 }, b))).slice(0, 1500));
  Logger.log(JSON.stringify(exTraducir_(['Milanesa napolitana con papas fritas', 'Flan casero con dulce de leche', 'Provoleta'])));
  Logger.log(JSON.stringify(exPlato_({ slug: 'la-esquina', k: 'mal', op: 'listas' })));
}

// Revisa que la página y el panel de la demo se armen y que su JavaScript no tenga errores de sintaxis.
function probarHtml() {
  [['pagina', { l: 'la-esquina', f: 'json' }], ['panel', { l: 'la-esquina', vista: 'salon', k: '41528f1e70', f: 'json' }]].forEach(x => {
    const out = JSON.parse(doGet({ parameter: x[1] }).getContent()), html = out.html || out.body || '';
    const scripts = (html.match(/<script>([\s\S]*?)<\/script>/g) || []).map(s => s.replace(/^<script>|<\/script>$/g, ''));
    let err = ''; scripts.forEach(s => { try { new Function(s); } catch (e) { err += e.message + ' | '; } });
    Logger.log(x[0] + ': ' + html.length + ' caracteres, ' + scripts.length + ' scripts, ' + (err || 'sin errores') + (x[0] === 'pagina' ? ' | idioma: ' + (html.indexOf('id="idioma"') > 0) + ' | filtros: ' + (html.indexOf('class="filtros"') > 0) : ' | horarios: ' + (html.indexOf('t-horarios') > 0)));
  });
}

// Prueba de escritura en un local ficticio: agrega, edita y quita un plato y una fecha; vuelve a guardar los horarios iguales.
function probarEscritura() {
  const slug = 'parrilla-el-ficticio', ss = SpreadsheetApp.openById(nlLocales_()[slug].sheet), cfg = {};
  nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  const b = o => Object.assign({ slug: slug, k: cfg.codigo_salon }, o), log = x => Logger.log(JSON.stringify(x).slice(0, 600));
  log(exPlato_(b({ op: 'guardar', original: '', plato: 'plato de prueba', cat: 'Postres', precio: '$ 4.500', desc: 'Ficticio', etiqueta: 'Vegano', destacado: true })));
  log(nlLeer_(ss, 'Menú').filter(r => r.Plato === 'Plato de prueba'));
  log(exPlato_(b({ op: 'guardar', original: 'Plato de prueba', plato: 'Plato de prueba 2', cat: 'Entradas', precio: '5000', desc: '', etiqueta: '', destacado: false })));
  log(nlLeer_(ss, 'Menú').filter(r => /^Plato de prueba/.test(r.Plato)));
  log(exPlato_(b({ op: 'guardar', original: '', plato: 'Plato de prueba 2', precio: '1' })));
  log(exPlato_(b({ op: 'borrar', original: 'Plato de prueba 2' })));
  log(nlLeer_(ss, 'Menú').filter(r => /^Plato de prueba/.test(r.Plato)).length);
  const v = exHorario_(b({ op: 'ver' })); log(v.dias);
  log(exHorario_(b({ op: 'guardar', dias: v.dias })).dias);
  log(exHorario_(b({ op: 'fecha_agregar', fecha: '2027-01-15', que: 'Cerrado', detalle: 'Prueba ficticia' })).fechas);
  log(exHorario_(b({ op: 'fecha_borrar', fecha: '2027-01-15' })).fechas);
}


// ── Galería "Nuestros trabajos" (peluquerías, estética, barberías) ──
// Fotos públicas en Drive: <carpeta Nodelico>/Galerías de trabajos (públicas)/<slug>. Las sube el dueño desde el panel.
function exGalCarpeta_(slug) {
  let raizId = nlProp_('GALERIA_FOLDER_ID');
  if (!raizId) { raizId = DriveApp.getFolderById(FOLDER_ID).createFolder('Galerías de trabajos (públicas)').getId(); PropertiesService.getScriptProperties().setProperty('GALERIA_FOLDER_ID', raizId); }
  const raiz = DriveApp.getFolderById(raizId), it = raiz.getFoldersByName(slug);
  return it.hasNext() ? it.next() : raiz.createFolder(slug);
}
function exGaleria_(slug) {
  const cache = CacheService.getScriptCache(), c = cache.get('gal_' + slug);
  if (c) return JSON.parse(c);
  const out = [];
  try {
    const raizId = nlProp_('GALERIA_FOLDER_ID');
    if (raizId) {
      const it = DriveApp.getFolderById(raizId).getFoldersByName(slug);
      if (it.hasNext()) { const fs = it.next().getFiles(); while (fs.hasNext()) { const f = fs.next(); if (!f.isTrashed()) out.push({ id: f.getId(), t: f.getDateCreated().getTime(), d: f.getDescription() || '' }); } }
    }
  } catch (e) { console.error(e); }
  out.sort((a, b) => b.t - a.t);
  const r = out.slice(0, 24).map(x => ({ id: x.id, url: 'https://lh3.googleusercontent.com/d/' + x.id + '=w900', d: x.d }));
  cache.put('gal_' + slug, JSON.stringify(r), 21600);
  return r;
}
function exGaleriaTu_(b, L) {
  const ss = SpreadsheetApp.openById(L.sheet), cfg = {};
  nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  const k = String(cfg.codigo_panel || '').trim();
  if (!k || String(b.k || '') !== k) return { ok: false, error: 'El link del panel no es válido.' };
  const op = String(b.op || 'ver'), cache = CacheService.getScriptCache();
  if (op === 'subir') {
    if (b.permiso !== true) return { ok: false, error: 'Antes de subir, confirmá que la persona está de acuerdo en que se publique.' };
    const m = String(b.foto || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/);
    if (!m) return { ok: false, error: 'La foto no llegó bien.' };
    const bytes = Utilities.base64Decode(m[1]);
    if (bytes.length > 1500000) return { ok: false, error: 'La foto es muy pesada.' };
    if (exGaleria_(L.slug).length >= 24) return { ok: false, error: 'Ya hay 24 fotos. Borrá alguna antes de subir otra.' };
    const f = exGalCarpeta_(L.slug).createFile(Utilities.newBlob(bytes, 'image/jpeg', 'trabajo-' + Utilities.formatDate(new Date(), NL_TZ, 'yyMMdd-HHmmss') + '.jpg'));
    const d = String(b.desc || '').replace(/[<>]/g, '').trim().slice(0, 80);
    if (d) f.setDescription(d);
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    cache.remove('gal_' + L.slug);
  } else if (op === 'borrar') {
    const id = String(b.id || '');
    if (!exGaleria_(L.slug).some(x => x.id === id)) return { ok: false, error: 'No encontré esa foto.' };
    const f = DriveApp.getFileById(id), carpeta = exGalCarpeta_(L.slug).getId(), ps = f.getParents();
    let suya = false; while (ps.hasNext()) if (ps.next().getId() === carpeta) suya = true;
    if (!suya) return { ok: false, error: 'No encontré esa foto.' };
    f.setTrashed(true);
    cache.remove('gal_' + L.slug);
  }
  return { ok: true, fotos: exGaleria_(L.slug) };
}


// PRUEBA (solo editor): sube una foto ficticia a la galería de la demo Estudio Bruma, la lista y la manda a la papelera.
function probarGaleria() {
  const L = Object.assign({ slug: 'estudio-bruma' }, tuLocales_()['estudio-bruma']);
  const k = '4ef2e4acd6';
  Logger.log('mala clave: ' + JSON.stringify(exGaleriaTu_({ k: 'x', op: 'ver' }, L)));
  Logger.log('sin permiso: ' + JSON.stringify(exGaleriaTu_({ k, op: 'subir', foto: 'data:image/jpeg;base64,AAAA' }, L)));
  const up = exGaleriaTu_({ k, op: 'subir', permiso: true, desc: 'Foto de prueba <b>', foto: 'data:image/jpeg;base64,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VoaBRRRQAUUUUAFFFFABRRRQAUUUUAFa/hmRU1QqxwXiKr7nIP8AIGsip7G5Nnew3GThGBbAySO/6ZpSV0KSujvaKRWV1DKwZWGQQcgilrlOUKKKKACiiigAooooAKKKKACiiigAooooA5vxXIpltowfnVWYj2OMfyNc/V/WrsXmpyOjbo0+RDx0H06jOT+NUK6YqyOmKsgoooqigooooAKKKKACiiigAooooAKKKKACiiigDrfD1+tzZLbuw82EYx3K9j/T8PeteuCsrySxuknjJ+U/MAcbh3Fdva3Md5bJcRE7HGRkYIrnnGzuc842dyaiiioICiiigAooooAKKKKACiiigAqjq9+un2TuGAlcYjHfPr+HX/8AXVySRYonkc4RFLMfQCuK1TUW1G7MnzCJeI0J6D/E1cI3ZcI3ZSoooroOgKKKKACiiigAooooAKKKKACiiigAooooAKKKKACtDSdWk02bBy8Dn50/qPf+dZ9FJq4mrnoEFxDdRCSCRZEPdT0+voakrg7K/uLCUvbvtzjcpGQ31rqtP1y1vgFYiGYnHlsevpg9/p1rCUGjCUGjSoooqCAooooAKKKKACmySJEheR1RB1ZjgCqd/q9rp6sHcPKBxEp5z7+nXvXLajqlxqL/ALxtsQbKRjov+J/+vVxg2XGDZZ1rWmvmMEBK26n6GQ+p9vb/ACMmiit0klZG6SSsgooopjCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKALdnqt7YgLDMdgOdjcr/wDW/CtSLxXKFPnWqO2eqMVGPxzWBRUuKZLimdSvimzKjdDOGxyAAQD+dL/wlNj/AM8rj/vlf8a5Wip9nEn2cToJPFblCI7RVfsWfcPywKzrvWr68DI8uyNuqRjA6Y+pH1NUKKpRSKUUgoooqigooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP/Z' }, L);
  Logger.log('subir: ' + JSON.stringify(up));
  const html = tuHtmlPagina_(tuDatos_(SpreadsheetApp.openById(L.sheet)), Object.assign({ api: 'x' }, L), null);
  Logger.log('pagina con fila: ' + (html.indexOf('#trabajos') >= 0) + ' / vista: ' + (html.indexOf('id="trabajos"') >= 0));
  const id = up.fotos && up.fotos[0] && up.fotos[0].id;
  Logger.log('borrar ajena: ' + JSON.stringify(exGaleriaTu_({ k, op: 'borrar', id: 'abc' }, L)));
  Logger.log('borrar: ' + JSON.stringify(exGaleriaTu_({ k, op: 'borrar', id }, L)));
}

// PRUEBA (solo editor): seguridad.
function probarSeguridad() {
  ['=IMPORTXML("x")', '@SUM(1)', '+A1', '- con papas', '+5491155550000', '-5', 'Juan', 12, ' =1+1'].forEach(x => Logger.log(JSON.stringify(x) + ' -> ' + JSON.stringify(nlSinFormula_(x))));
  const b = { slug: 'prueba-freno-' + Date.now(), accion: 'pedido' }; let r = null, n = 0;
  while (!r && n < 400) { r = nlFreno_(b); n++; }
  Logger.log('freno a los ' + n + ': ' + (r ? r.getContent() : 'nunca'));
  Logger.log('panel sin freno: ' + (nlFreno_({ slug: b.slug, accion: 'panel_agenda' }) === null));
}


// PRUEBA (solo editor): mesas que abre y cierra el mozo, en el local ficticio parrilla-el-ficticio.
function probarMesas() {
  const slug = 'parrilla-el-ficticio', L = nlLocales_()[slug], ss = SpreadsheetApp.openById(L.sheet), cfg = {};
  nlLeer_(ss, 'Configuración').forEach(r => { if (r.Clave) cfg[r.Clave] = r.Valor; });
  const mesas = nlLeer_(ss, 'Códigos de mesa'), plato = (nlLeer_(ss, 'Menú').filter(r => r.Plato && /true|s[ií]/i.test(String(r.Disponible)))[0] || {}).Plato;
  Logger.log('mod_mesa: ' + cfg.mod_mesa + ' · mesas: ' + mesas.map(r => r.Mesa + ':' + r['Código']).join(', ') + ' · plato: ' + plato);
  const P = b => { const r = nlManejar_({ query: {}, body: Object.assign({ slug }, b) }); return JSON.stringify(r && (r.resp || r)); };
  const k = String(cfg.codigo_salon || ''), mesa = +(mesas[0] || {}).Mesa || 1;
  Logger.log('cerrar: ' + P({ accion: 'salon_mesa', k, mesa, estado: 'cerrar' }));
  Logger.log('unirse con la mesa cerrada: ' + P({ accion: 'mesa_unirse', mesa }));
  Logger.log('pedido con la mesa cerrada: ' + P({ accion: 'pedido', mesa, comensal: 'Ana Prueba', items: [{ plato, cant: 1 }] }));
  Logger.log('abrir: ' + P({ accion: 'salon_mesa', k, mesa, estado: 'abrir' }));
  const u = JSON.parse(P({ accion: 'mesa_unirse', mesa })); Logger.log('unirse: ' + JSON.stringify(u));
  Logger.log('pedido sin nombre: ' + P({ accion: 'pedido', mesa, codigo: u.sesion, items: [{ plato, cant: 1 }] }));
  Logger.log('pedido Ana: ' + P({ accion: 'pedido', mesa, codigo: u.sesion, comensal: 'Ana Prueba', items: [{ plato, cant: 2 }] }));
  Logger.log('pedido Beto: ' + P({ accion: 'pedido', mesa, codigo: u.sesion, comensal: 'Beto Prueba', items: [{ plato, cant: 1 }] }));
  Logger.log('detalle: ' + P({ accion: 'mesa_detalle', mesa, codigo: u.sesion }));
  Logger.log('cuenta: ' + P({ accion: 'cuenta', mesa, codigo: u.sesion, pago: 'Efectivo', nota: 'PRUEBA' }));
  Logger.log('cerrar (cobrada): ' + P({ accion: 'salon_mesa', k, mesa, estado: 'cerrar' }));
  Logger.log('pedido con el código viejo: ' + P({ accion: 'pedido', mesa, codigo: u.sesion, comensal: 'Ana Prueba', items: [{ plato, cant: 1 }] }));
}
