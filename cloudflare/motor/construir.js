// Arma motor/gas.js con el código de Apps Script tal como está en el editor (apps-script/_vivo, en el orden de orden.json)
// y worker.bundle.js (un solo archivo para pegar en el editor del Worker).
// Uso: node cloudflare/motor/construir.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '../..'), VIVO = path.join(RAIZ, 'apps-script/_vivo');
const orden = JSON.parse(fs.readFileSync(path.join(VIVO, 'orden.json'), 'utf8'));
const codigo = orden.map(f => '// ── ' + f + ' ──\n' + fs.readFileSync(path.join(VIVO, f), 'utf8')).join('\n;\n');
const huella = crypto.createHash('sha256').update(codigo).digest('hex').slice(0, 12);
// Servicios de Apps Script que el motor reemplaza (motor.js arma G con todos).
const SERVICIOS = ['SpreadsheetApp', 'PropertiesService', 'CacheService', 'LockService', 'Utilities', 'ScriptApp', 'ContentService', 'HtmlService', 'UrlFetchApp',
  'DriveApp', 'MailApp', 'GmailApp', 'Session', 'Logger', 'Calendar', 'CalendarApp', 'Sheets', 'DocumentApp', 'Maps', 'MimeType', 'LanguageApp', 'console'];
const gas = '// GENERADO por construir.js desde apps-script/_vivo (no editar a mano). Huella ' + huella + '.\n' +
  'export const GAS_HUELLA = ' + JSON.stringify(huella) + ';\n' +
  'export function crearGas(G) {\n  const { ' + SERVICIOS.join(', ') + ' } = G;\n' + codigo + '\n;\n  return { doPost, doGet };\n}\n';
fs.writeFileSync(path.join(__dirname, 'gas.js'), gas);
// Un solo archivo: worker.js + motor (sin import/export internos).
const sinModulos = s => s.replace(/^import .*$/mg, '').replace(/^export (?!default)/mg, '');
const partes = ['gas.js', 'motor.js', 'google.js', 'api.js'].map(f => sinModulos(fs.readFileSync(path.join(__dirname, f), 'utf8')));
const worker = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8').replace(/^import .*$/mg, '');
fs.writeFileSync(path.join(__dirname, '../worker.bundle.js'), '// GENERADO por cloudflare/motor/construir.js: worker.js + motor. Pegar este archivo en el editor del Worker.\n' + partes.join('\n') + '\n' + worker);
console.log('gas.js ' + (gas.length / 1e6).toFixed(2) + ' MB, huella ' + huella + '; worker.bundle.js listo');
