// Acceso a Google Sheets desde el Worker con la cuenta de servicio (solo lectura).
// Secreto del Worker GOOGLE_SA: el JSON de la clave de la cuenta de servicio (lo carga Facu en Cloudflare; nunca va al repo).
// La cuenta tiene que tener acceso de lector a las planillas (Motor.gs › mtCompartir).
let TOKEN = null; // { t, vence }

function b64url(bytes) { let s = ''; new Uint8Array(bytes).forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
const b64urlTxt = s => b64url(new TextEncoder().encode(s));

export async function googleToken(env) {
  if (TOKEN && TOKEN.vence > Date.now() + 120e3) return TOKEN.t;
  const sa = JSON.parse(env.GOOGLE_SA), ahora = Math.floor(Date.now() / 1000);
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const clave = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const cab = b64urlTxt(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64urlTxt(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }));
  const firma = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', clave, new TextEncoder().encode(cab + '.' + cuerpo)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + cab + '.' + cuerpo + '.' + firma });
  const j = await r.json(); if (!j.access_token) throw new Error('google token ' + r.status);
  TOKEN = { t: j.access_token, vence: Date.now() + (j.expires_in || 3600) * 1000 };
  return TOKEN.t;
}

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets/';
async function gget(env, url) {
  const r = await fetch(url, { headers: { authorization: 'Bearer ' + await googleToken(env) } });
  if (!r.ok) { const e = new Error('sheets ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
const rango = h => "'" + String(h).replace(/'/g, "''") + "'";

// Títulos, tamaños y zona horaria de la planilla.
export async function googleMeta(env, id) {
  const j = await gget(env, SHEETS_API + encodeURIComponent(id) + '?fields=' + encodeURIComponent('properties(title,timeZone,locale),sheets(properties(title,sheetId,gridProperties(rowCount,columnCount,frozenRowCount)))'));
  const hojas = {};
  (j.sheets || []).forEach(s => { const p = s.properties, g = p.gridProperties || {}; hojas[p.title] = { id: p.sheetId, filas: g.rowCount || 0, cols: g.columnCount || 0, congeladas: g.frozenRowCount || 0 }; });
  return { titulo: j.properties.title, tz: j.properties.timeZone, locale: j.properties.locale, hojas };
}
// Valores de varias pestañas en un pedido: como se ven (FORMATTED) o crudos (fechas como número de serie).
export async function googleValores(env, id, hojas, crudo) {
  if (!hojas.length) return {};
  const q = hojas.map(h => 'ranges=' + encodeURIComponent(rango(h))).join('&') + '&valueRenderOption=' + (crudo ? 'UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER' : 'FORMATTED_VALUE') + '&majorDimension=ROWS';
  const j = await gget(env, SHEETS_API + encodeURIComponent(id) + '/values:batchGet?' + q);
  const o = {}; (j.valueRanges || []).forEach((vr, i) => { o[hojas[i]] = vr.values || []; });
  return o;
}
