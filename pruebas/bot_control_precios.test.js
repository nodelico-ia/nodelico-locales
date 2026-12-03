eval(require('fs').readFileSync('' + __dirname + '/../n8n/control_precios.js','utf8'));
const ctx = `CARTA
*Principales*
- Milanesa napolitana — $17.500 — De ternera
- Milanesa de pollo — $15.200
- Bife de lomo — $24.000
*Pastas*
- Sorrentinos de calabaza — $13.900 — Con salsa
- Ñoquis de papa — $9.800
*Postres*
- Flan casero — $4.200
*Bebidas*
- Agua — $2.500
- Coca Cola — $3.000
*Promos*
- Promo mediodía — $15.900 — Plato del día
Pedido mínimo $8.000. Envío $1.500. Seña $2.000. Martes 2x1. Segunda al 50%.`;
const casos = [['Los sorrentinos salen $12.000','fix 13.900'],['La napolitana está 17.500 pesos','ok'],['Dos sorrentinos y una napolitana te quedan $45.300','ok'],
['Tenemos bife de chorizo a $21.000','BLOQ'],['Sale 13,9 mil','ok'],['Somos 4 a las 21:30, te espero 15 minutos','ok'],['Hoy los sorrentinos están $9.000 por la promo','fix'],
['Los sorrentinos $13.900 y el envío $1.500, total $15.400','ok'],['El total con envío es $46.800','ok'],['Una coca sale $3.000','ok'],['Las milanesas arrancan en $15.200','ok'],
['El flan $3.900','fix'],['Con la segunda al 50% los sorrentinos te quedan $20.850','ok'],['La seña es de $2.000','ok'],['Tenemos risotto a $14.000','BLOQ']];
for (const [c,e] of casos) { const r = controlPrecios(c, ctx, []); console.log((r.bloqueado?'BLOQ':r.arreglado?'fix':'ok').padEnd(5), e.padEnd(10), c, '→', r.bloqueado ? '' : r.texto); }
for (const c of ['Los sorrentinos de verdura salen $13.000','Los sorrentinos de calabaza salen $13.000','El bife de lomo $22.000']) { const r = controlPrecios(c, ctx, []); console.log(r.bloqueado?'BLOQ':r.arreglado?'fix':'ok', c, '→', r.texto); }
