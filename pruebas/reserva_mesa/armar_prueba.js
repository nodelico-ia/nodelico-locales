const fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(require('path').join(__dirname,'../../apps-script/Reserva_Mesa.gs'),'utf8');
const ctx={EX_ACCIONES:undefined,console};vm.createContext(ctx);vm.runInContext(src,ctx);
const mock=`(function(){
var real=window.fetch;window.__RVR=[];
function dias(){var o=[],DS=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],L=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'],M=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],MM=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
for(var i=0;i<30;i++){var d=new Date(Date.now()+i*864e5),iso=d.toISOString().slice(0,10),w=d.getDay(),hs=[];if(w!==1){for(var m=720;m<=900;m+=30)hs.push({h:('0'+Math.floor(m/60)).slice(-2)+':'+('0'+m%60).slice(-2),m:m,t:'Mediodía'});for(m=1200;m<=1410;m+=30)hs.push({h:('0'+Math.floor(m/60)).slice(-2)+':'+('0'+m%60).slice(-2),m:m,t:'Noche'});}
if(i===0)hs=hs.filter(function(x){return x.m>1260});
o.push({iso:iso,d:i===0?'Hoy':i===1?'Mañana':DS[w],n:d.getDate(),mes:M[d.getMonth()],largo:L[w]+' '+d.getDate()+' de '+MM[d.getMonth()],cerrado:'',horarios:hs})}return o}
window.fetch=function(u,o){var b={};try{b=JSON.parse(o&&o.body||'{}')}catch(e){}
if(b.accion==='reserva_mesa_ver'){return real(u,{method:'POST',body:JSON.stringify({accion:'salon_plano',slug:'la-esquina',k:window.__K})}).then(function(r){return r.json()}).then(function(p){
var pl=window.__PLANO||p.plano;pl.items.forEach(function(x){if(x.tipo==='Mesa')x.reservable=!/barra/i.test(x.sector)});
if(window.__EXTRA)pl.items=pl.items.concat(window.__EXTRA);
var ds=dias(),d2=ds[2].iso;
var r={ok:true,nombre:'Cantina La Esquina',hoy:ds[0].iso,ahora:1250,dias:ds,plano:pl,ocupadas:[{f:d2,h:1260,m:2,p:4},{f:d2,h:1290,m:5,p:2}],abiertas:[],dur:90,cap:60,max:8,tol:15,holgura:3,wa:'5491100000000',direccion:'Av. Ficticia 123',mapa:''};
window.__RVR=r;return new Response(JSON.stringify(r))})}
if(b.accion==='reserva_mesa'){window.__RES=b;return new Promise(function(ok){setTimeout(function(){ok(new Response(JSON.stringify({ok:true,id:'R-PRUEBA',fecha:'Sábado 12 de diciembre',iso:b.fecha,hora:b.hora,personas:b.personas,mesa:b.mesa,sector:'Salón',tolerancia:15,dur:90,sena:null,nombre:'Cantina La Esquina',direccion:'Av. Ficticia 123',mapa:''})))},700)})}
return real(u,o)};
})();`;
const row='var p=document.querySelector(".pt-portada");if(p&&!document.querySelector(\'a[href="#reservar"]\')){var a=document.createElement("a");a.className="row pt-main";a.href="#reservar";a.innerHTML=\'<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="8" width="14" height="8" rx="2"/><path d="M8 5.5h8M8 18.5h8"/></svg></span><span class="rt"><b>Reservar mesa</b><small>Elegí tu mesa en el plano del local</small></span><span class="go">›</span>\';p.insertBefore(a,p.firstChild)}';
const out=mock+'\nvar st=document.createElement("style");st.textContent='+JSON.stringify(ctx.RVM_CSS_)+';document.head.appendChild(st);\n'+row+'\n('+ctx.rvmCliente_.toString()+')();\n"ok"';
fs.writeFileSync(require('path').join(__dirname,'prueba_en_pagina.js'),'// Generado por armar_prueba.js. Se pega en la consola de la página de La Esquina (antes: window.__K = código del panel) para ver la pantalla de reserva con el plano real y reservas simuladas. No escribe nada.\n'+out);console.log(out.length);
