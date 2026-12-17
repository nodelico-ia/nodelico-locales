// Teléfonos de Uruguay (09X XXX XXX → 5989XXXXXXX) sin cambiar los argentinos.
// Uso: node pruebas/uruguay/tel.test.js   Aplica apps-script/Uruguay_ganchos.json a una copia de apps-script/_vivo y prueba las funciones.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const RAIZ = path.join(__dirname, '..', '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uy-'));
fs.cpSync(path.join(RAIZ, 'apps-script/_vivo'), tmp, { recursive: true });
execFileSync('node', [path.join(RAIZ, 'pruebas/aplicar_ganchos.js'), path.join(RAIZ, 'apps-script/Uruguay_ganchos.json'), tmp], { stdio: 'ignore' });
const src = n => fs.readFileSync(path.join(tmp, n + '.gs'), 'utf8');
const tomar = (file, name) => { const s = src(file), i = s.indexOf('function ' + name + '('); let d = 0, j = s.indexOf('{', i); for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) break; } return eval('(' + s.slice(i, j + 1) + ')'); };
const fns = { alTel_: tomar('Alta', 'alTel_'), clTel_: tomar('Clases', 'clTel_'), botTel_: tomar('Bot', 'botTel_'), rvmTel_: tomar('Reserva_Mesa', 'rvmTel_'), ppWa_: tomar('Panel_Pro', 'ppWa_') };
const casos = [['099 123 456', '59899123456'], ['99123456', '59899123456'], ['+598 99 123 456', '59899123456'], ['091234567', '59891234567'],
  ['11 2345 6789', '5491123456789'], ['+54 9 11 2345 6789', '5491123456789'], ['351 456 7890', '5493514567890'], ['5491123456789', '5491123456789']];
let fallas = 0, total = 0;
for (const [k, fn] of Object.entries(fns)) for (const [e, s] of casos) { total++; const r = fn(e); if (r !== s) { fallas++; console.log('✗', k, e, '→', r, 'esperaba', s); } }
// Página de turnos (código dentro de un template: tiene que quedar \d en el navegador)
const linea = src('Turnos_Local').split('\n').find(l => l.includes("wa='598'+wa.slice(-8); if(wa.length===10)"));
const cod = linea.replace(/\\\\/g, '\\').match(/if\(\/\^0\?9.*?return\}/)[0];
const cliente = new Function('wa', 'var err={};' + cod + ' return err.textContent ? "error" : wa;');
for (const [e, s] of [['099123456', '59899123456'], ['59899123456', '59899123456'], ['1123456789', '5491123456789'], ['123', 'error']]) { total++; const r = cliente(e) === undefined ? 'error' : cliente(e); if (r !== s) { fallas++; console.log('✗ turnos', e, '→', r); } }
// Página del local: la tarjeta y la opinión aceptan números uruguayos
total++; if (!/\(549\\d\{10\}\|598\\d\{8\}\)/.test(src('Pagina_Local'))) { fallas++; console.log('✗ Pagina_Local sin regex uruguaya'); }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fallas ? fallas + ' de ' + total + ' fallaron' : total + ' pruebas OK');
process.exit(fallas ? 1 : 0);
