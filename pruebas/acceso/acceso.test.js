// Usuario y contraseña del panel (Acceso.gs) con planillas falsas y el código de Apps Script entero.
// node pruebas/acceso/acceso.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const { crear, libro, fmt } = require('../caja/mock');
const RAIZ = path.join(__dirname, '../..'), VIVO = path.join(RAIZ, 'apps-script/_vivo');
const orden = JSON.parse(fs.readFileSync(path.join(VIVO, 'orden.json'), 'utf8'));

const hoy = fmt(new Date(), 'X', 'yyyy-MM-dd'), dmy = i => i.split('-').reverse().join('/');
const H = (t, cols, rows) => [[t], ['ayuda'], cols].concat(rows);
const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
function libros() {
  const S1 = libro('S1', {
    'Configuración': H('Config', ['Clave', 'Qué es', 'Valor', 'Ayuda'], [['comercio_id', '', 'TURN-T', ''], ['nombre_local', '', 'Estudio Prueba', ''], ['tipo_negocio', '', 'Peluquería', ''], ['codigo_panel', '', 'DUENO12345', ''], ['mod_turnos', '', 'Sí', '']]),
    Profesionales: H('P', ['Profesional', 'Especialidad'].concat(dias, ['Activo', 'Comisión %', 'Código acceso']), [['Ana', 'Color'].concat(dias.map(_ => '10-19'), ['Sí', '40', '']), ['Beto', 'Corte'].concat(dias.map(_ => '10-19'), ['Sí', '30', 'BETO-CODIGO-123'])]),
    Servicios: H('S', ['Categoría', 'Servicio', 'Descripción', 'Duración (min)', 'Precio', 'Precio desde', 'Disponible', 'Online', 'Profesionales', 'Seña ($)'], [['Color', 'Color completo', '', '90', '30000', 'No', 'Sí', 'Sí', 'Ana', '5000'], ['Corte', 'Corte', '', '30', '12000', 'No', 'Sí', 'Sí', 'Todos', '']]),
    Turnos: H('T', ['Comercio_ID', 'ID', 'Fecha', 'Hora', 'Duración (min)', 'Servicio', 'Profesional', 'Nombre', 'WhatsApp', 'Precio', 'Estado', 'Origen', 'Notas'], [
      ['TURN-T', 'T-1', dmy(hoy), '10:00', '90', 'Color completo', 'Ana', 'Laura Prueba', '5491100000001', '30000', 'Llegó', 'Panel', ''],
      ['TURN-T', 'T-2', dmy(hoy), '11:00', '30', 'Corte', 'Beto', 'Juan Prueba', '5491100000002', '12000', 'Confirmado', 'Panel', '']]),
    Clientes: H('C', ['Comercio_ID', 'WhatsApp', 'Nombre', 'Visitas', 'Último turno', 'Profesional habitual', 'Alergias o cuidados', 'Preferencias', 'Baja'], []),
    Opiniones: H('O', ['ID', 'Fecha y hora', 'Estrellas', 'Comentario', 'Profesional', 'Estado'], []),
    Fechas_Especiales: H('F', ['Fecha', 'Profesional', 'Desde', 'Hasta', 'Motivo'], []),
    Lista_Espera: H('E', ['ID', 'Fecha alta', 'Nombre', 'WhatsApp', 'Servicio', 'Profesional', 'Cuándo le sirve', 'Estado', 'Notas'], [])
  });
  const LOC = libro('LOC', { Locales: H('L', ['Slug', 'Nombre', 'Planilla', 'Rubro', 'Tipo', 'Activo', 'Comercio_ID', 'Responsable', 'Email', 'Origen'], [
    ['prueba', 'Estudio Prueba', 'S1', 'Turnos', 'Peluquería', 'Sí', 'TURN-T', 'Marta Prueba', 'marta@prueba.test', 'Formulario']]) });
  return { S1, LOC };
}
const PROPS = { LOCALES_ID: 'LOC', API_URL: 'https://api.test/exec', PUB_URL: 'https://local.test/', PANEL_URL: 'https://local.test/panel.html', TURNOS_SECRETO: 'secreto-de-prueba-123', ALTA_ADMIN: 'ADMIN-PRUEBA' };
const B = libros(), mails = [];
const ctx = crear(orden.map(f => path.join(VIVO, f)), B, PROPS);
const salida = t => { const o = { t, getContent: () => o.t, setContent(x) { o.t = x; return o; }, setMimeType() { return o; }, setTitle() { return o; }, addMetaTag() { return o; }, setXFrameOptionsMode() { return o; } }; return o; };
ctx.ContentService = { MimeType: { JSON: 'J' }, createTextOutput: salida };
ctx.HtmlService = { XFrameOptionsMode: {}, createHtmlOutput: salida };
ctx.Sheets = {}; ctx.Session = { getScriptTimeZone: () => 'America/Argentina/Buenos_Aires' };
ctx.MailApp = { sendEmail: o => mails.push(o) };
const post = b => JSON.parse(ctx.doPost({ parameter: {}, postData: { contents: JSON.stringify(b) } }).t);
const get = q => ctx.doGet({ parameter: q }).t;
let n = 0; const t = (nombre, f) => { f(); n++; console.log('  ✓ ' + nombre); };
console.log('Usuario y contraseña del panel');

const agendaDueno = post({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_agenda' });
const agendaBeto = post({ slug: 'prueba', k: 'BETO-CODIGO-123', accion: 'panel_agenda' });
let T = '', TB = '';
t('sin usuarios: el link de siempre sigue andando', () => { assert.ok(agendaDueno.ok, JSON.stringify(agendaDueno).slice(0, 200)); });
t('estado: el dueño con su link puede crear el usuario; otro código no', () => {
  const e = post({ accion: 'ac_estado', slug: 'prueba', k: 'DUENO12345' });
  assert.deepStrictEqual([e.ok, e.activo, e.dueno, e.demo, e.sugerido, e.email], [true, false, true, false, 'marta', 'marta@prueba.test']);
  assert.strictEqual(post({ accion: 'ac_estado', slug: 'prueba', k: 'BETO-CODIGO-123' }).dueno, false);
});
t('crear: pide contraseña segura y el link correcto', () => {
  assert.ok(/8 caracteres/.test(post({ accion: 'ac_crear', slug: 'prueba', k: 'DUENO12345', usuario: 'marta', clave: 'corta' }).error));
  assert.ok(/fácil/.test(post({ accion: 'ac_crear', slug: 'prueba', k: 'DUENO12345', usuario: 'marta', clave: '12345678' }).error));
  assert.ok(/no es válido/.test(post({ accion: 'ac_crear', slug: 'prueba', k: 'BETO-CODIGO-123', usuario: 'marta', clave: 'Salvia-2026!' }).error));
  const r = post({ accion: 'ac_crear', slug: 'prueba', k: 'DUENO12345', usuario: 'Marta', clave: 'Salvia-2026!' });
  assert.ok(r.ok && /^s1\.prueba\./.test(r.t) && r.rol === 'Dueño' && r.usuario === 'marta', JSON.stringify(r));
  T = r.t;
  const fila = B.LOC.getSheetByName('Accesos').v[3];
  assert.ok(!fila.join('|').includes('Salvia-2026!'), 'la contraseña no queda escrita');
  assert.ok(/^h1\$2000\$[0-9a-f]{16}\$[0-9a-f]{64}$/.test(fila[5]), fila[5]);
  const r2 = post({ accion: 'ac_crear', slug: 'prueba', k: 'DUENO12345', usuario: 'otro', clave: 'Salvia-2026!' }); assert.ok(r2.activo, 'no se crea dos veces ' + JSON.stringify(r2) + JSON.stringify(B.LOC.getSheetByName('Accesos').v));
});
t('con usuario: el link viejo ya no abre (pedidos y pantalla)', () => {
  const r = post({ slug: 'prueba', k: 'DUENO12345', accion: 'panel_agenda' });
  assert.deepStrictEqual([r.ok, r.acceso], [false, 'entrar']);
  assert.strictEqual(post({ slug: 'prueba', k: 'BETO-CODIGO-123', accion: 'panel_agenda' }).acceso, 'entrar');
  assert.ok(/Entrar/.test(get({ l: 'prueba', k: 'DUENO12345', vista: 'panel' })));
  assert.strictEqual(JSON.parse(get({ l: 'prueba', k: 'DUENO12345', vista: 'panel', f: 'json' })).acceso, 'entrar');
});
t('con el pase: mismos datos que antes', () => {
  assert.deepStrictEqual(post({ slug: 'prueba', k: T, accion: 'panel_agenda' }), agendaDueno);
});
t('la pantalla del panel trae el pase, no el código', () => {
  const h = get({ l: 'prueba', k: T, vista: 'panel' });
  assert.ok(h.length > 3000 && h.includes(T) && !h.includes('DUENO12345'), h.slice(0, 300));
});
t('pase de otro local, tocado o vencido: no entra', () => {
  assert.strictEqual(post({ slug: 'otro', k: T, accion: 'panel_agenda' }).ok, false);
  const p = T.split('.'); p[4] = (parseInt(p[4], 36) + 999999).toString(36);
  assert.strictEqual(post({ slug: 'prueba', k: p.join('.'), accion: 'panel_agenda' }).acceso, 'entrar');
  const v = T.split('.'); v[4] = (Math.floor(Date.now() / 1000) - 10).toString(36);
  assert.strictEqual(post({ slug: 'prueba', k: v.join('.'), accion: 'panel_agenda' }).acceso, 'entrar');
});
t('entrar: contraseña mal, bien, y sin saber el local', () => {
  assert.ok(/no coinciden/.test(post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'marta', clave: 'otra-cosa-1' }).error));
  assert.ok(/no coinciden/.test(post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'nadie', clave: 'otra-cosa-1' }).error));
  const r = post({ accion: 'ac_entrar', slug: 'prueba', usuario: ' MARTA ', clave: 'Salvia-2026!', recordar: true });
  assert.ok(r.ok && r.t && r.local === 'Estudio Prueba');
  const r2 = post({ accion: 'ac_entrar', usuario: 'marta', clave: 'Salvia-2026!', recordar: false });
  assert.ok(r2.ok && r2.slug === 'prueba' && r2.vence - Date.now() < 13 * 3600e3);
});
t('freno: 6 intentos mal seguidos bloquean 15 minutos', () => {
  for (let i = 0; i < 4; i++) post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'marta', clave: 'mal-' + i + 'xxxx' });
  assert.ok(/Demasiados/.test(post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'marta', clave: 'Salvia-2026!' }).error));
  ctx.CacheService.getScriptCache().remove('acf_en_prueba_marta');
});
t('usuarios y accesos: el dueño suma a Beto (profesional) y a Ana con acceso completo', () => {
  const eq = post({ accion: 'ac_equipo', slug: 'prueba', k: T });
  assert.deepStrictEqual([eq.ok, eq.tipo, eq.roles, eq.profesionales], [true, 'turnos', ['Acceso completo', 'Profesional'], ['Ana', 'Beto']]);
  const r = post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'nuevo', nombre: 'Beto', rol: 'Profesional', profesional: 'Beto', usuario: 'beto', clave: 'Tijera-2026' });
  assert.ok(r.ok && r.usuarios.length === 2 && r.profesionales.join() === 'Ana', JSON.stringify(r));
  assert.ok(/ya existe/.test(post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'nuevo', nombre: 'Beto 2', rol: 'Acceso completo', usuario: 'beto', clave: 'Tijera-2026' }).error));
  assert.ok(post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'nuevo', nombre: 'Ana Encargada', rol: 'Acceso completo', usuario: 'ana.prueba', clave: 'Color-2026x' }).ok);
});
t('Beto entra y ve solo lo suyo (igual que con su link de antes)', () => {
  const r = post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'beto', clave: 'Tijera-2026' });
  assert.ok(r.ok && r.rol === 'Profesional'); TB = r.t;
  assert.deepStrictEqual(post({ slug: 'prueba', k: TB, accion: 'panel_agenda' }), agendaBeto);
  assert.ok(/dueño/.test(post({ accion: 'ac_equipo', slug: 'prueba', k: TB }).error), 'Beto no ve los usuarios');
  const ra = post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'ana.prueba', clave: 'Color-2026x' });
  assert.deepStrictEqual(post({ slug: 'prueba', k: ra.t, accion: 'panel_agenda' }), agendaDueno);
});
t('apagar y prender a Beto corta y devuelve su acceso', () => {
  post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'activar', usuario: 'beto', activo: false });
  assert.strictEqual(post({ slug: 'prueba', k: TB, accion: 'panel_agenda' }).acceso, 'entrar');
  assert.ok(/apagado/.test(post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'beto', clave: 'Tijera-2026' }).error));
  post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'activar', usuario: 'beto', activo: true });
  assert.ok(post({ slug: 'prueba', k: TB, accion: 'panel_agenda' }).ok);
  assert.ok(/propio/.test(post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'activar', usuario: 'marta', activo: false }).error));
});
t('contraseña nueva para Beto: su pase viejo deja de andar', () => {
  assert.ok(post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'clave', usuario: 'beto', clave: 'Peine-2027' }).ok);
  assert.strictEqual(post({ slug: 'prueba', k: TB, accion: 'panel_agenda' }).acceso, 'entrar');
  assert.ok(post({ accion: 'ac_entrar', slug: 'prueba', usuario: 'beto', clave: 'Peine-2027' }).ok);
});
t('mi contraseña: el dueño la cambia y recibe un pase nuevo', () => {
  assert.ok(/actual/.test(post({ accion: 'ac_mi_clave', slug: 'prueba', k: T, actual: 'nop-nop-1', nueva: 'Nueva-Clave-9' }).error));
  const r = post({ accion: 'ac_mi_clave', slug: 'prueba', k: T, actual: 'Salvia-2026!', nueva: 'Nueva-Clave-9' });
  assert.ok(r.ok && r.t !== T);
  assert.strictEqual(post({ slug: 'prueba', k: T, accion: 'panel_agenda' }).acceso, 'entrar');
  T = r.t; assert.ok(post({ slug: 'prueba', k: T, accion: 'panel_agenda' }).ok);
});
t('olvidé mi contraseña: mail al dueño con link de una sola vez', () => {
  const e = post({ accion: 'ac_olvide', slug: 'prueba', usuario: 'beto' });
  assert.ok(e.equipo && mails.length === 0, 'al equipo no le manda mail');
  const r = post({ accion: 'ac_olvide', slug: 'prueba', usuario: 'marta' });
  assert.ok(r.ok && mails.length === 1 && mails[0].to === 'marta@prueba.test' && /m•+@prueba\.test/.test(r.msg), JSON.stringify(r));
  const link = mails[0].htmlBody.match(/href="([^"]+)"/)[1], rt = decodeURIComponent(link.split('#r=')[1]);
  assert.ok(link.startsWith('https://local.test/panel.html?l=prueba#r=r1.prueba.'));
  const ok = post({ accion: 'ac_restablecer', slug: 'prueba', r: rt, clave: 'Recuperada-77' });
  assert.ok(ok.ok && ok.t);
  assert.ok(/venció o ya se usó/.test(post({ accion: 'ac_restablecer', slug: 'prueba', r: rt, clave: 'Otra-vez-777' }).error));
  assert.strictEqual(post({ slug: 'prueba', k: T, accion: 'panel_agenda' }).acceso, 'entrar', 'el pase de antes ya no sirve');
  T = ok.t;
});
t('renovar el pase', () => {
  const r = post({ accion: 'ac_renovar', slug: 'prueba', k: T, recordar: true });
  assert.ok(r.ok && r.t && r.vence - Date.now() > 80 * 86400e3);
});
t('Nodelico entra desde Mis clientes (código de administrador)', () => {
  assert.ok(!post({ accion: 'ac_admin', slug: 'prueba', k: 'mal' }).ok);
  const r = post({ accion: 'ac_admin', slug: 'prueba', k: 'ADMIN-PRUEBA' });
  assert.deepStrictEqual(post({ slug: 'prueba', k: r.t, accion: 'panel_agenda' }), agendaDueno);
  PROPS.ALTA_ADMIN = 'ADMIN-NUEVO';
  assert.strictEqual(post({ slug: 'prueba', k: r.t, accion: 'panel_agenda' }).acceso, 'entrar', 'si cambia el código, se corta');
});
t('borrar un usuario', () => {
  const r = post({ accion: 'ac_guardar', slug: 'prueba', k: T, op: 'borrar', usuario: 'ana.prueba' });
  assert.ok(r.ok && !r.usuarios.some(u => u.usuario === 'ana.prueba'));
});
t('alta: valida usuario y contraseña antes de crear', () => {
  assert.ok(/ya existe/.test(ctx.acAltaValidar_({ usuario: 'marta', clave: 'Algo-seguro-1' })));
  assert.ok(/8 caracteres/.test(ctx.acAltaValidar_({ usuario: 'nuevo.local', clave: 'x' })));
  assert.strictEqual(ctx.acAltaValidar_({ usuario: 'nuevo.local', clave: 'Algo-seguro-1' }), '');
  assert.strictEqual(ctx.acAltaValidar_({}), '');
});
console.log(n + ' pruebas OK');
