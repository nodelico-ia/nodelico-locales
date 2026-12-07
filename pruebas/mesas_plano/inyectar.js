// Arma un script para probar el plano en un panel real sin tocar datos: salon_plano responde con datos de ejemplo.
// Uso: node pruebas/mesas_plano/inyectar.js > /tmp/iny.js  (después se pega en la consola del panel)
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../apps-script/Mesas_Plano.gs'), 'utf8');
const css = eval(src.match(/var MPL_CSS_ = (\[[\s\S]*?\]\.join\('\\n'\));/)[1]);
const cli = src.slice(src.indexOf('function mplCliente_()'));
const MOCK = {
  ok: true, ahora: '21:05', plano: null, mesas: [1, 2, 3, 4, 5, 6],
  espacios: [{ sector: 'Salón', mesas: 12, lugares: 44 }, { sector: 'Terraza', mesas: 6, lugares: 24 }, { sector: 'Barra', mesas: 0, lugares: 8 }],
  estados: {
    1: { abierta: true, desde: '20:20', min: 45, total: 23400, pedidos: 3, llamado: null, reservas: [], mozo: 'Julián', codigo: '4340' },
    2: { abierta: true, desde: '19:50', min: 75, total: 41200, pedidos: 5, llamado: { id: 'L1', pide: 'Cuenta', pago: 'Tarjeta', hora: '21:02' }, reservas: [], mozo: 'Julián', codigo: '3835' },
    3: { abierta: false, reservas: [] },
    4: { abierta: false, reservas: [{ id: 'R-0002', hora: '21:30', nombre: 'Martín', personas: 2, en: 25 }] },
    5: { abierta: true, desde: '20:45', min: 20, total: 9800, pedidos: 1, llamado: { id: 'L2', pide: 'Mozo', pago: '', hora: '21:04' }, reservas: [], mozo: 'Sofía', codigo: '6216' },
    6: { abierta: false, reservas: [] }
  },
  sinMesa: [{ id: 'R-0009', hora: '22:00', nombre: 'Grupo', personas: 6, sector: 'Salón' }], puedeEditar: true, puedeReservas: true, rol: 'Dueño'
};
process.stdout.write(`(function(){
var MOCK=${JSON.stringify(MOCK)};
var api0=window.api; window.api=function(o){ if(o.accion==='salon_plano'){ if(o.op==='guardar'){ MOCK.plano=o.plano; var r=JSON.parse(JSON.stringify(MOCK)); r.nuevas=[]; return Promise.resolve(r);} return Promise.resolve(JSON.parse(JSON.stringify(MOCK))); }
 if(['salon_mesa','salon_estado','salon_reservas'].indexOf(o.accion)>=0){ console.log('MP-PRUEBA',JSON.stringify(o)); return Promise.resolve({ok:true,mesa:o.mesa}); } return api0(o); };
var st=document.createElement('style'); st.textContent=${JSON.stringify(css)}; document.head.appendChild(st);
(${cli.replace(/\n}\s*$/, '\n}')})();
})();`);
