// Prueba del botón "Pedido de app" en un panel mínimo con Playwright (api simulada): node pruebas/delivery_apps/prueba_navegador.js
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const src=fs.readFileSync('apps-script/Delivery_Apps.gs','utf8');
const css=eval(src.match(/var DA_CSS_ = (\[[\s\S]*?\]\.join\('\\n'\));/)[1]);
const cli=src.slice(src.indexOf('function daCliente_()'));
const pl=fs.readFileSync('apps-script/_vivo/Pagina_Local.gs','utf8');
const pick=n=>{const i=pl.indexOf('function '+n+'(');const j=pl.indexOf('\nfunction ',i+5);return pl.slice(i,j).split('\n')[0];};
const fns=['abrir','cerrar','val','seg','segVal','ligarSeg','esc','plata'].map(pick).join('\n');
const html=`<html><body><main><section class="tab on" id="t-ahora"><div class="acc"><button class="btn" id="nuevo-pd">+ Cargar pedido</button></div><div class="card"><div class="top"><span><span class="tipo">Pedido</span><br><span class="big">PedidosYa #48213 · Ana</span></span></div></div></section><section class="tab" id="t-numeros"><div id="nm"></div></section><nav><button data-t="numeros">Números</button></nav></main>
<div class="modal" id="modal"><div class="caja"><h3 id="m-t"></h3><div id="m-c"></div><p id="m-e"></p><button id="m-ok">Guardar</button></div></div>
<style>${css}.modal{display:none}.modal.on{display:block}</style>
<script>var MOD=null,CARTA=null,LOG=[];${fns}
function cargarAhora(){LOG.push('ahora')}
function api(o){LOG.push(o);if(o.accion==='salon_datos')return Promise.resolve({ok:true,carta:[{plato:'Muzzarella',precio:12000,hay:true},{plato:'Flan casero',precio:5000,hay:true}]});
if(o.op==='ver')return Promise.resolve({ok:true,apps:[{nombre:'PedidosYa',comision:25},{nombre:'Rappi',comision:28}],resumen:{dias:o.dias,apps:[{app:'PedidosYa',n:3,total:60000,comision:15000,neto:45000}],total:{n:3,total:60000,comision:15000},propios:{n:10,total:150000}}});
return Promise.resolve({ok:true,id:'P-1'})}
document.getElementById('m-ok').onclick=function(){MOD().then(function(r){if(r.ok)cerrar();else document.getElementById('m-e').textContent=r.error})};
var DA={numeros:true,apps:['PedidosYa','Rappi']};(${cli})();</script></body></html>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.setContent(html);await p.click('#nuevo-pd-app');await p.waitForTimeout(200);
await p.click('#da-pk button[data-i="0"][data-d="1"]');await p.click('#da-pk button[data-i="0"][data-d="1"]');
console.log('total',await p.inputValue('#da-t'),'com',await p.inputValue('#da-c'),await p.textContent('#da-neto'));
await p.click('#da-app button[data-v="Rappi"]');console.log('rappi com',await p.inputValue('#da-c'));
await p.fill('#da-nro','48213');await p.fill('#da-t','26000');await p.dispatchEvent('#da-t','input');console.log(await p.textContent('#da-neto'));
await p.click('#m-ok');await p.waitForTimeout(200);
const log=await p.evaluate(()=>LOG.filter(x=>x.op==='cargar'||x==='ahora'));console.log(JSON.stringify(log));
console.log('etiqueta',await p.textContent('.tipo'),await p.getAttribute('.tipo','class'));
await p.click('nav button');await p.waitForTimeout(300);console.log(await p.textContent('#da-num'));
console.log('errores',errs);await b.close();})();
