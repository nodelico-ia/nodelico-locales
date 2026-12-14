// Intervalo de turnos (Turnos_Local.gs › tuPaso_, tuPrimerSlot_, tuDisponible_): node pruebas/horarios/intervalo.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../../apps-script/_vivo/Turnos_Local.gs'), 'utf8');
const fn = n => { const i = src.indexOf('function ' + n + '('); assert.ok(i >= 0, n); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const ctx = { tuNum_: v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; },
  tuAhoraMin_: () => 0, tuHoy_: () => '2030-01-07', tuDiaSemana_: () => 0, tuEtiqueta_: i => i,
  tuHora_: t => ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2) };
vm.createContext(ctx); vm.runInContext(['tuPaso_', 'tuPrimerSlot_', 'tuLibre_', 'tuDisponible_'].map(fn).join('\n'), ctx);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(ctx.tuPaso_({}) === 30 && ctx.tuPaso_({ turno_intervalo_min: '' }) === 30, 'sin valor: 30');
ok(ctx.tuPaso_({ turno_intervalo_min: 120 }) === 120 && ctx.tuPaso_({ turno_intervalo_min: '90' }) === 90, '90 y 120');
ok(ctx.tuPaso_({ turno_intervalo_min: 2000 }) === 30 && ctx.tuPaso_({ turno_intervalo_min: 102 }) === 100, 'fuera de rango y redondeo');
const D = paso => ({ cfg: { turno_intervalo_min: paso }, servicios: [{ nombre: 'Limpieza facial', dur: 120, profes: ['Eli'] }], profes: [{ nombre: 'Eli', dias: [[[9 * 60, 19 * 60]]] }] });
const O = { occ: { '2030-01-08|Eli': [[13 * 60, 15 * 60]] }, bloq: [] };
const hs = p => ctx.tuDisponible_(D(p), O, 'Limpieza facial', '', ['2030-01-08'])[0].slots.map(s => s.h).join(' ');
ok(hs(120) === '09:00 11:00 15:00 17:00', '2 h desde que abre: ' + hs(120));
ok(hs(180) === '09:00 15:00', '3 h: ' + hs(180));
ok(hs(60) === '09:00 10:00 11:00 15:00 16:00 17:00', '1 h igual que antes: ' + hs(60));
const D2 = { cfg: { turno_intervalo_min: 90 }, servicios: [{ nombre: 'X', dur: 60, profes: ['A'] }], profes: [{ nombre: 'A', dias: [[[10 * 60 + 15, 14 * 60]]] }] };
ok(ctx.tuDisponible_(D2, { occ: {}, bloq: [] }, 'X', '', ['2030-01-08'])[0].slots.map(s => s.h).join(' ') === '10:15 11:45', '90 min arranca a la hora que abre');
console.log(n + ' pruebas OK');
