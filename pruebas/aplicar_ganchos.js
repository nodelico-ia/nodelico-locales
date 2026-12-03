// Aplica un archivo de ganchos ([archivo, antes, después]) a una carpeta con los .gs. Cada "antes" tiene que aparecer una sola vez.
// Uso: node pruebas/aplicar_ganchos.js apps-script/Proteger_Datos_ganchos.json /carpeta/con/los/.gs
const fs = require('fs'), [, , ganchos, dir] = process.argv;
for (const [f, a, b] of JSON.parse(fs.readFileSync(ganchos, 'utf8'))) {
  const p = dir + '/' + f + '.gs', v = fs.readFileSync(p, 'utf8'), n = v.split(a).length - 1;
  if (v.includes(b)) { console.log(f, 'ya estaba'); continue; }
  if (n !== 1) throw new Error(f + ': el texto aparece ' + n + ' veces');
  fs.writeFileSync(p, v.split(a).join(b)); console.log(f, 'OK');
}
